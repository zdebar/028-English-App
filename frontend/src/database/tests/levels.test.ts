import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  aggregateLevels,
  getLocalDateKeyFromUTC,
  getTodayLocalDateKey,
} from '@/database/models/levels';
import type { LevelType, UserLessonType } from '@/types/generic.types';
import type { UserItemLocal } from '@/types/user-item.types';

describe('level overview aggregation', () => {
  it('aggregates initiated counts while excluding unstarted items from started counts', () => {
    const levels = [{ id: 1, name: 'A1', sort_order: 1 }] as LevelType[];
    const lessons = [{
      id: 10,
      user_id: 'u1',
      level_id: 1,
      name: 'Lesson 1',
      note: null,
      group_id: null,
      sort_order: 1,
      deleted_at: null,
      started_at: '2026-07-27T08:00:00.000Z',
      completed_at: '2026-07-27T09:00:00.000Z',
      updated_at: '2026-07-27T09:00:00.000Z',
    }] as UserLessonType[];
    const items = [
      {
        item_id: 100,
        lesson_id: 10,
        progress_source_to_target: 2,
        started_at: '2026-07-27T08:00:00.000Z',
        deleted_at: '9999-12-31T23:59:59+00:00',
        mastered_at_source_to_target: '2026-07-27T09:00:00.000Z',
      },
      {
        item_id: 101,
        lesson_id: 10,
        progress_source_to_target: 0,
        started_at: '9999-12-31T23:59:59+00:00',
        deleted_at: '9999-12-31T23:59:59+00:00',
        mastered_at_source_to_target: '9999-12-31T23:59:59+00:00',
      },
      {
        item_id: 102,
        lesson_id: 10,
        progress_source_to_target: 0,
        started_at: '9999-12-31T23:59:59+00:00',
        deleted_at: '9999-12-31T23:59:59+00:00',
        mastered_at_source_to_target: '2026-07-27T09:00:00.000Z',
      },
    ] as UserItemLocal[];

    const result = aggregateLevels(items, lessons, levels, '2026-07-27');

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      initiatedCount: 2,
      startedCount: 1,
      startedTodayCount: 1,
      totalCount: 3,
    });
    expect(result[0].lessons[0]).toMatchObject({
      initiatedCount: 2,
      startedCount: 1,
      startedTodayCount: 1,
      totalCount: 3,
      isCompleted: true,
    });
    expect(result[0]).not.toHaveProperty('masteredCount');
    expect(result[0].lessons[0]).not.toHaveProperty('masteredTodayCount');
  });

  it('returns the current local date key', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-02-28T12:00:00.000Z'));

    expect(getTodayLocalDateKey()).toBe('2026-02-28');
  });

  it('converts a timestamp to a local date key', () => {
    expect(getLocalDateKeyFromUTC('2026-02-28T00:00:00.000Z')).toBe('2026-02-28');
  });
});

afterEach(() => {
  vi.useRealTimers();
});
