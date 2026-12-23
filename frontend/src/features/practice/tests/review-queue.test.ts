import { beforeEach, describe, expect, it, vi } from 'vitest';
import config from '@/config/config';
import type { PracticeDeckEntry, UserItemLocal } from '@/types/user-item.types';
import {
  answerCurrentReviewItem,
  createReviewQueue,
  extendReviewQueue,
  getCurrentReviewEntry,
  getRemainingReviewEntries,
} from '../review-queue';

const NULL_DATE = config.database.nullReplacementDate;
const NOW = '2026-01-01T12:00:00.000Z';

describe('review queue', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(NOW));
  });

  it('detects the initial valid stretch, including reset-ready items', () => {
    const queue = createReviewQueue([
      entry(1, '2026-01-01T10:00:00.000Z'),
      entry(2, '2026-01-01T13:00:00.000Z'),
      entry(3, NULL_DATE, { progress_source_to_target: 0 }),
    ], 'vocabulary');

    expect(queue.dueCount).toBe(2);
    expect(queue.sessionTotalCount).toBe(2);
    expect(getCurrentReviewEntry(queue)?.item.item_id).toBe(3);
  });

  it('replaces the answered item without creating a duplicate', () => {
    const queue = createReviewQueue([entry(1, '2026-01-01T10:00:00.000Z')], 'vocabulary');
    const updated = item(1, '2026-01-01T14:00:00.000Z');

    const result = answerCurrentReviewItem(queue, updated);

    expect(result?.hasNextItem).toBe(false);
    expect(queue.items).toHaveLength(1);
    expect(queue.items.map((entry) => entry.item.item_id)).toEqual([1]);
    expect(queue.completedCount).toBe(1);
  });

  it('does not reinsert mastered items', () => {
    const queue = createReviewQueue([entry(1, '2026-01-01T10:00:00.000Z')], 'vocabulary');
    const mastered = item(1, NULL_DATE, {
      progress_source_to_target: 0,
      mastered_at_source_to_target: NOW,
    });

    answerCurrentReviewItem(queue, mastered);

    expect(queue.items).toHaveLength(0);
    expect(getRemainingReviewEntries(queue)).toEqual([]);
  });

  it('orders a non-mastered copy by its updated next_at', () => {
    const queue = createReviewQueue([
      entry(1, '2026-01-01T10:00:00.000Z'),
      entry(2, '2026-01-01T16:00:00.000Z'),
    ], 'vocabulary');
    const updated = item(1, '2026-01-01T14:00:00.000Z');

    answerCurrentReviewItem(queue, updated);

    expect(getRemainingReviewEntries(queue).map((entry) => entry.item.item_id)).toEqual([1, 2]);
    expect(queue.items).toHaveLength(2);
  });

  it('admits newly valid items and updates the active progress count', () => {
    const queue = createReviewQueue([
      entry(1, '2026-01-01T10:00:00.000Z'),
      entry(2, '2026-01-01T13:00:00.000Z'),
    ], 'vocabulary');

    expect(queue.sessionTotalCount).toBe(1);
    vi.setSystemTime(new Date('2026-01-01T14:00:00.000Z'));
    extendReviewQueue(queue);

    expect(queue.dueCount).toBe(2);
    expect(queue.sessionTotalCount).toBe(2);
    expect(getCurrentReviewEntry(queue)?.item.item_id).toBe(1);
  });

  it('reinserts a due answer exactly once and increases the session total', () => {
    const queue = createReviewQueue([entry(1, '2026-01-01T10:00:00.000Z')], 'vocabulary');

    answerCurrentReviewItem(queue, item(1, '2026-01-01T11:00:00.000Z'));

    expect(queue.items.map((entry) => entry.item.item_id)).toEqual([1]);
    expect(queue.dueCount).toBe(1);
    expect(queue.sessionTotalCount).toBe(2);
  });
});

function entry(
  itemId: number,
  nextAt: string,
  overrides: Partial<UserItemLocal> = {},
): PracticeDeckEntry {
  return { item: item(itemId, nextAt, overrides), note: null, grammar: null };
}

function item(itemId: number, nextAt: string, overrides: Partial<UserItemLocal> = {}): UserItemLocal {
  return {
    user_id: 'u1',
    item_id: itemId,
    language_id: 1,
    czech: 'ahoj',
    czech_description: null,
    target_text: 'hello',
    pronunciation: '',
    audio: null,
    sort_order: itemId,
    progress_source_to_target: 1,
    progress_target_to_source: 1,
    is_source_to_target_enabled: true,
    is_target_to_source_enabled: true,
    note_id: null,
    lesson_id: 1,
    is_vocabulary: 1,
    started_at: '2026-01-01T00:00:00.000Z',
    deleted_at: NULL_DATE,
    updated_at: NOW,
    next_at_source_to_target: nextAt,
    mastered_at_source_to_target: NULL_DATE,
    next_at_target_to_source: nextAt,
    mastered_at_target_to_source: NULL_DATE,
    curriculum_sort_path: [1, 1, itemId],
    ...overrides,
  };
}
