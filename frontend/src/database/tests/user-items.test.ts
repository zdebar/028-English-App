import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserItemLocal } from '@/types/user-item.types';

const NULL_DATE = '9999-12-31T23:59:59+00:00';

const mocks = vi.hoisted(() => ({
  currentItems: [] as UserItemLocal[],
  userItemGet: vi.fn(),
  bulkUpdate: vi.fn(),
  bulkPut: vi.fn(),
  bulkDelete: vi.fn(),
  getSyncTimestamps: vi.fn(),
  splitDeleted: vi.fn(),
  markAsSynced: vi.fn(),
  rpc: vi.fn(),
}));

function createItemQuery() {
  return {
    equals: () => ({
      first: async () => mocks.currentItems[0],
      toArray: async () => mocks.currentItems,
    }),
    toArray: async () => mocks.currentItems,
  };
}

vi.mock('@/database/models/db', () => ({
  db: {
    user_items: {
      get: (...args: unknown[]) => mocks.userItemGet(...args),
      bulkUpdate: (...args: unknown[]) => mocks.bulkUpdate(...args),
      bulkPut: (...args: unknown[]) => mocks.bulkPut(...args),
      bulkDelete: (...args: unknown[]) => mocks.bulkDelete(...args),
      where: () => createItemQuery(),
    },
    transaction: async (...args: unknown[]) => {
      const callback = args.at(-1);
      if (typeof callback !== 'function') throw new Error('Missing transaction callback');
      return callback();
    },
  },
}));

vi.mock('@/config/supabase.config', () => ({
  supabaseInstance: { rpc: (...args: unknown[]) => mocks.rpc(...args) },
}));

vi.mock('@/database/models/metadata', () => ({
  default: { markAsSynced: (...args: unknown[]) => mocks.markAsSynced(...args) },
}));
vi.mock('@/database/sync/sync-helpers', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/database/sync/sync-helpers')>(),
  getSyncTimestamps: (...args: unknown[]) => mocks.getSyncTimestamps(...args),
  splitDeleted: (...args: unknown[]) => mocks.splitDeleted(...args),
}));

import UserItem, { resetUserItem } from '@/database/models/user-items';

function makeItem(overrides: Partial<UserItemLocal> = {}): UserItemLocal {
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
    next_at_source_to_target: '2026-01-01T00:00:00.000Z',
    mastered_at_source_to_target: NULL_DATE,
    next_at_target_to_source: NULL_DATE,
    mastered_at_target_to_source: NULL_DATE,
    curriculum_sort_path: [1, 1, 1],
    ...overrides,
  };
}

describe('UserItem', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.currentItems = [];
    mocks.userItemGet.mockResolvedValue(makeItem());
    mocks.bulkUpdate.mockResolvedValue(undefined);
    mocks.bulkPut.mockResolvedValue(undefined);
    mocks.bulkDelete.mockResolvedValue(undefined);
    mocks.getSyncTimestamps.mockResolvedValue({
      lastSyncedAt: '2025-01-01T00:00:00.000Z',
      newSyncedAt: '2026-02-01T00:00:00.000Z',
    });
    mocks.splitDeleted.mockImplementation((items: UserItemLocal[]) => ({
      toUpsert: items.filter((item) => item.deleted_at == null || item.deleted_at === NULL_DATE),
      toDelete: items.filter((item) => item.deleted_at != null && item.deleted_at !== NULL_DATE),
    }));
    mocks.markAsSynced.mockResolvedValue(undefined);
    mocks.rpc.mockResolvedValue({ data: [], error: null });
  });

  it('saves only CZ-to-EN practice fields in one bulk update', async () => {
    const item = makeItem({ item_id: 4, progress_source_to_target: 3 });
    mocks.userItemGet.mockResolvedValue(item);

    await UserItem.savePracticeDeck([item]);

    expect(mocks.bulkUpdate).toHaveBeenCalledWith([
      {
        key: ['u1', 4],
        changes: {
          progress_source_to_target: 3,
          started_at: item.started_at,
          updated_at: item.updated_at,
          next_at_source_to_target: item.next_at_source_to_target,
          mastered_at_source_to_target: item.mastered_at_source_to_target,
        },
      },
    ]);
  });

  it('preserves Czech descriptions from the remote item response', async () => {
    const apiItem = toApiItem(makeItem({ czech_description: 'Pozdrav' }));
    mocks.getSyncTimestamps.mockResolvedValue({
      lastSyncedAt: '2025-01-01T00:00:00.000Z',
      newSyncedAt: '2027-01-01T00:00:00.000Z',
    });
    mocks.rpc.mockResolvedValue({ data: [apiItem], error: null });

    await UserItem.syncFromRemote('u1', 1);

    expect(mocks.bulkPut).toHaveBeenCalledWith([
      expect.objectContaining({ czech_description: 'Pozdrav' }),
    ]);
  });

  it('applies review outcomes without changing EN-to-CZ state', () => {
    const item = makeItem({ progress_source_to_target: 2 });
    const updated = UserItem.applyPracticeProgress(
      item,
      'correct',
      '2026-02-01T00:00:00.000Z',
    );

    expect(updated.progress_source_to_target).toBe(3);
    expect(updated.started_at).toBe(item.started_at);
    expect(updated.progress_target_to_source).toBe(item.progress_target_to_source);
    expect(updated.next_at_target_to_source).toBe(item.next_at_target_to_source);
    expect(updated.mastered_at_target_to_source).toBe(item.mastered_at_target_to_source);
  });

  it('updates only EN-to-CZ review state when that direction is practiced', () => {
    const item = makeItem({ progress_source_to_target: 4, progress_target_to_source: 2 });
    const updated = UserItem.applyPracticeProgress(item, 'correct', '2026-02-01T00:00:00.000Z', {
      direction: 'target_to_source',
    });

    expect(updated.progress_source_to_target).toBe(4);
    expect(updated.progress_target_to_source).toBe(3);
    expect(updated.mastered_at_source_to_target).toBe(item.mastered_at_source_to_target);
    expect(updated.next_at_target_to_source).not.toBe(item.next_at_target_to_source);
  });

  it.each([
    ['repeat', 1],
    ['known', 3],
    ['easy', 6],
  ] as const)('applies the %s review rating progress delta', (rating, expectedProgress) => {
    const item = makeItem({ progress_source_to_target: 2 });
    const updated = UserItem.applyPracticeProgress(item, rating, '2026-02-01T00:00:00.000Z');

    expect(updated.progress_source_to_target).toBe(expectedProgress);
    expect(updated.mastered_at_source_to_target).toBe(NULL_DATE);
  });

  it('does not allow repeat rating to lower progress below zero', () => {
    const updated = UserItem.applyPracticeProgress(
      makeItem({ progress_source_to_target: 0 }),
      'repeat',
      '2026-02-01T00:00:00.000Z',
    );

    expect(updated.progress_source_to_target).toBe(0);
  });

  it('mirrors initial-training skip mastery and started state to both directions', () => {
    const dateTime = '2026-02-01T00:00:00.000Z';
    const updated = UserItem.applyPracticeProgress(
      makeItem({ started_at: NULL_DATE, progress_source_to_target: 2 }),
      'skip',
      dateTime,
      { initialTraining: true },
    );

    expect(updated).toMatchObject({
      started_at: dateTime,
      progress_source_to_target: 0,
      next_at_source_to_target: NULL_DATE,
      mastered_at_source_to_target: dateTime,
      progress_target_to_source: 0,
      next_at_target_to_source: NULL_DATE,
      mastered_at_target_to_source: dateTime,
    });
  });

  it('preserves a local change made during incremental synchronization', async () => {
    const snapshot = makeItem({ item_id: 1, updated_at: '2026-01-10T00:00:00.000Z' });
    const changedLocally = makeItem({
      item_id: 1,
      progress_source_to_target: 4,
      updated_at: '2026-01-20T00:00:00.000Z',
    });
    mocks.currentItems = [snapshot];
    mocks.rpc.mockImplementation(async () => {
      mocks.currentItems = [changedLocally];
      return { data: [toApiItem(snapshot, { progress_source_to_target: 2 })], error: null };
    });

    await UserItem.syncFromRemote('u1', 1);

    expect(mocks.rpc).toHaveBeenCalledWith(
      'upsert_fetch_user_items',
      expect.objectContaining({
        p_user_items: [expect.objectContaining({ item_id: 1, updated_at: snapshot.updated_at })],
      }),
    );
    expect(mocks.bulkPut).not.toHaveBeenCalled();
    expect(mocks.markAsSynced).not.toHaveBeenCalled();
    expect(mocks.currentItems).toEqual([changedLocally]);

    mocks.rpc.mockResolvedValue({ data: [], error: null });
    await UserItem.syncFromRemote('u1', 1);

    expect(mocks.rpc).toHaveBeenNthCalledWith(
      2,
      'upsert_fetch_user_items',
      expect.objectContaining({
        p_user_items: [expect.objectContaining({
          item_id: 1,
          updated_at: changedLocally.updated_at,
          progress_source_to_target: changedLocally.progress_source_to_target,
        })],
      }),
    );
  });

  it('preserves a newly created local row during date-based synchronization', async () => {
    const snapshot = makeItem({ item_id: 1, updated_at: '2026-01-10T00:00:00.000Z' });
    const createdDuringSync = makeItem({
      item_id: 2,
      updated_at: '2026-01-20T00:00:00.000Z',
    });
    mocks.currentItems = [snapshot];
    mocks.getSyncTimestamps.mockResolvedValue({
      lastSyncedAt: '2025-01-01T00:00:00.000Z',
      newSyncedAt: '2026-02-01T00:00:00.000Z',
    });
    mocks.rpc.mockImplementation(async () => {
      mocks.currentItems = [snapshot, createdDuringSync];
      return { data: [toApiItem(snapshot)], error: null };
    });

    await UserItem.syncFromRemote('u1', 1);

    expect(mocks.bulkDelete).not.toHaveBeenCalled();
    expect(mocks.bulkPut).toHaveBeenCalledWith([expect.objectContaining({ item_id: 1 })]);
    expect(mocks.markAsSynced).not.toHaveBeenCalled();
  });
});

describe('resetUserItem', () => {
  it('resets CZ-to-EN progress while preserving the start timestamp', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-02-28T08:00:00.000Z'));
    const item = makeItem({
      progress_source_to_target: 4,
      started_at: 'started',
      next_at_source_to_target: 'old-next',
      mastered_at_source_to_target: 'old-mastered',
      updated_at: 'old',
    });

    resetUserItem(item);

    expect(item).toMatchObject({
      progress_source_to_target: 0,
      started_at: 'started',
      next_at_source_to_target: '2026-02-28T08:00:00.000Z',
      mastered_at_source_to_target: NULL_DATE,
      updated_at: '2026-02-28T08:00:00.000Z',
    });
  });

  it('resets only EN-to-CZ progress', () => {
    const item = makeItem({
      progress_source_to_target: 4,
      next_at_source_to_target: 'cz-next',
      mastered_at_source_to_target: 'cz-mastered',
      progress_target_to_source: 3,
      next_at_target_to_source: 'en-next',
      mastered_at_target_to_source: 'en-mastered',
      updated_at: 'old',
    });

    resetUserItem(item, '2026-02-28T08:00:00.000Z', 'target_to_source');

    expect(item).toMatchObject({
      progress_source_to_target: 4,
      next_at_source_to_target: 'cz-next',
      mastered_at_source_to_target: 'cz-mastered',
      progress_target_to_source: 0,
      next_at_target_to_source: '2026-02-28T08:00:00.000Z',
      mastered_at_target_to_source: NULL_DATE,
      started_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-02-28T08:00:00.000Z',
    });
  });
});

afterEach(() => {
  vi.useRealTimers();
});

function toApiItem(item: UserItemLocal, overrides: Partial<UserItemLocal> = {}) {
  const merged = { ...item, ...overrides };
  return {
    ...merged,
    is_vocabulary: merged.is_vocabulary === 1,
    started_at: merged.started_at === NULL_DATE ? null : merged.started_at,
    deleted_at: merged.deleted_at === NULL_DATE ? null : merged.deleted_at,
    next_at_source_to_target: merged.next_at_source_to_target === NULL_DATE ? null : merged.next_at_source_to_target,
    mastered_at_source_to_target: merged.mastered_at_source_to_target === NULL_DATE ? null : merged.mastered_at_source_to_target,
  };
}
