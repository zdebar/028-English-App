import { describe, expect, it } from 'vitest';
import {
  selectPreparedInitialLesson,
  selectReviewArrays,
  selectReviewDeck,
  selectStartedGroups,
  selectTopicOverview,
} from '../data-selectors';
import { EMPTY_APP_DATA } from '../data-types';
import type { AppDataSnapshot } from '../data-types';
import type { UserLessonType } from '@/types/generic.types';
import type { GroupItemType, GroupType } from '@/types/table.types';
import type { UserItemLocal } from '@/types/user-item.types';

const NULL_DATE = '9999-12-31T23:59:59+00:00';

describe('central data selectors', () => {
  it('derives started topic overviews from one snapshot', () => {
    const snapshot = createSnapshot({
      groups: [createGroup({ id: 4, type: 'topic' })],
      group_items: [
        createMembership({ group_id: 4, item_id: 1 }),
        createMembership({ id: 2, group_id: 4, item_id: 2, sort_order: 2 }),
      ],
      user_items: [
        createItem({ item_id: 1, started_at: '2026-01-01T00:00:00.000Z' }),
        createItem({ item_id: 2, lesson_id: 2, started_at: '2026-01-01T00:00:00.000Z' }),
      ],
      user_lessons: [
        createUserLesson({ started_at: '2026-01-01T00:00:00.000Z' }),
        createUserLesson({ id: 2, started_at: '2026-01-01T00:00:00.000Z', deleted_at: '2026-01-02T00:00:00.000Z' }),
      ],
    });

    expect(selectTopicOverview(snapshot, 'u1').map(({ id }) => id)).toEqual([4]);
    expect(selectStartedGroups(snapshot, 'u1', 'topic')[0]?.examples.map(({ item_id }) => item_id)).toEqual([1]);
    expect(selectTopicOverview(snapshot, 'u2')).toEqual([]);
  });

  it('derives both review directions and builds a due deck from the arrays', () => {
    const snapshot = createSnapshot({
      user_lessons: [
        createUserLesson(),
        createUserLesson({ id: 2, deleted_at: '2026-01-01T00:00:00.000Z' }),
      ],
      user_items: [
        createItem({ item_id: 1, is_vocabulary: 1, next_at_source_to_target: NULL_DATE, progress_source_to_target: 0 }),
        createItem({ item_id: 2, is_vocabulary: 0, next_at_source_to_target: '2026-01-01T00:00:00.000Z' }),
        createItem({ item_id: 3, deleted_at: '2026-01-01T00:00:00.000Z' }),
        createItem({ item_id: 4, user_id: 'u2' }),
        createItem({ item_id: 5, lesson_id: 2 }),
      ],
    });

    const arrays = selectReviewArrays(snapshot, 'u1');
    expect(arrays.vocabulary.map(({ item_id, review_direction }) => [item_id, review_direction])).toEqual([
      [1, 'source_to_target'],
      [1, 'target_to_source'],
    ]);
    expect(arrays.grammar.map(({ item_id }) => item_id)).toEqual([2, 2]);

    const deck = selectReviewDeck({ ...snapshot, reviewArrays: arrays }, 'u1', 'vocabulary', 'source_to_target', '2026-01-02T00:00:00.000Z');
    expect(deck.entries.map(({ item }) => item.item_id)).toEqual([1]);
    expect(deck.reviewDirection).toBe('source_to_target');
  });

  it('prepares the next initial lesson and resolves its note from the snapshot', () => {
    const lesson = createUserLesson({
      id: 1,
      name: 'Lesson 1',
      level_id: 1,
      sort_order: 1,
    });
    const snapshot = createSnapshot({
      user_lessons: [lesson],
      notes: [{ id: 8, language_id: 1, name: 'Note', note: 'Content', deleted_at: null, sort_order: 1, updated_at: '2026-01-01' }],
      user_items: [createItem({ started_at: NULL_DATE, note_id: 8 })],
    });

    const prepared = selectPreparedInitialLesson(snapshot, 'u1');
    expect(prepared?.lesson).toEqual(lesson);
    expect(prepared?.entries[0]?.note?.name).toBe('Note');
  });
});

function createSnapshot(overrides: Partial<AppDataSnapshot> = {}): AppDataSnapshot {
  return { ...EMPTY_APP_DATA, ...overrides };
}

function createGroup(overrides: Partial<GroupType> = {}): GroupType {
  return {
    id: 1,
    language_id: 1,
    name: 'Group',
    note: null,
    sort_order: 1,
    deleted_at: null,
    updated_at: '2026-01-01T00:00:00.000Z',
    type: 'topic',
    sound_class: null,
    sound_category: null,
    ...overrides,
  };
}

function createMembership(overrides: Partial<GroupItemType> = {}): GroupItemType {
  return {
    id: 1,
    language_id: 1,
    group_id: 1,
    item_id: 1,
    sort_order: 1,
    updated_at: '2026-01-01T00:00:00.000Z',
    deleted_at: null,
    ...overrides,
  };
}

function createItem(overrides: Partial<UserItemLocal> = {}): UserItemLocal {
  return {
    user_id: 'u1',
    item_id: 1,
    language_id: 1,
    czech: 'ahoj',
    czech_description: null,
    target_text: 'hello',
    pronunciation: 'hello',
    audio: null,
    sort_order: 1,
    curriculum_sort_path: [1, 1, 1],
    progress_source_to_target: 0,
    progress_target_to_source: 0,
    is_source_to_target_enabled: true,
    is_target_to_source_enabled: true,
    note_id: null,
    lesson_id: 1,
    updated_at: '2026-01-01T00:00:00.000Z',
    is_vocabulary: 1,
    started_at: '2026-01-01T00:00:00.000Z',
    deleted_at: NULL_DATE,
    next_at_source_to_target: NULL_DATE,
    mastered_at_source_to_target: NULL_DATE,
    next_at_target_to_source: NULL_DATE,
    mastered_at_target_to_source: NULL_DATE,
    ...overrides,
  };
}

function createUserLesson(overrides: Partial<UserLessonType> = {}): UserLessonType {
  return {
    user_id: 'u1',
    id: 1,
    language_id: 1,
    name: 'Lesson',
    note: null,
    level_id: 1,
    group_id: null,
    sort_order: 1,
    deleted_at: null,
    started_at: NULL_DATE,
    completed_at: null,
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}
