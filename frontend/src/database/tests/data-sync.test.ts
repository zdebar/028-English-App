import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import config from '@/config/config';

const mocks = vi.hoisted(() => ({
  initDbMappings: vi.fn(),
  userItemSyncFromRemote: vi.fn(),
  userLessonSyncFromRemote: vi.fn(),
  groupsSyncFromRemote: vi.fn(),
  groupItemsSyncFromRemote: vi.fn(),
  groupRelationsSyncFromRemote: vi.fn(),
  levelsSyncFromRemote: vi.fn(),
  notesSyncFromRemote: vi.fn(),
  getSession: vi.fn(),
  mergeAppDataChanges: vi.fn((changes: unknown[]) => changes),
  publishDataChanges: vi.fn(),
}));

vi.mock('@/config/config', () => ({
  default: {
    sync: {},
    database: {
      nullReplacementDate: '9999-12-31T23:59:59+00:00',
    },
    audio: {
      archiveBucketName: 'archive-bucket',
    },
  },
}));

vi.mock('@/database/models/db-init', () => ({
  initDbMappings: (...args: unknown[]) => mocks.initDbMappings(...args),
}));

vi.mock('@/database/models/user-items', () => ({
  default: {
    syncFromRemote: (...args: unknown[]) => mocks.userItemSyncFromRemote(...args),
  },
}));

vi.mock('@/database/models/user-lessons', () => ({
  default: { syncFromRemote: (...args: unknown[]) => mocks.userLessonSyncFromRemote(...args) },
}));

vi.mock('@/database/models/groups', () => ({
  default: {
    syncFromRemote: (...args: unknown[]) => mocks.groupsSyncFromRemote(...args),
  },
}));

vi.mock('@/database/models/group-items', () => ({
  default: { syncFromRemote: (...args: unknown[]) => mocks.groupItemsSyncFromRemote(...args) },
}));

vi.mock('@/database/models/group-relations', () => ({
  default: { syncFromRemote: (...args: unknown[]) => mocks.groupRelationsSyncFromRemote(...args) },
}));

vi.mock('@/database/models/levels', () => ({
  default: {
    syncFromRemote: (...args: unknown[]) => mocks.levelsSyncFromRemote(...args),
  },
}));

vi.mock('@/database/models/notes', () => ({
  default: { syncFromRemote: (...args: unknown[]) => mocks.notesSyncFromRemote(...args) },
}));

vi.mock('@/database/models/db', () => ({
  db: {
    metadata: {},
    transaction: vi.fn(),
  },
}));

vi.mock('@/database/state/data-store', () => ({
  mergeAppDataChanges: (changes: unknown[]) => mocks.mergeAppDataChanges(changes),
  publishDataChanges: (userId: string, changes: unknown) => mocks.publishDataChanges(userId, changes),
}));

vi.mock('@/config/supabase.config', () => ({
  supabaseInstance: {
    auth: {
      getSession: (...args: unknown[]) => mocks.getSession(...args),
    },
  },
}));

import { dataSync, dataSyncBeforeSessionEnd } from '@/database/sync/data-sync';
import { getConcurrentKeys, splitDeleted } from '@/database/sync/sync-helpers';

describe('data synchronization', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.initDbMappings.mockResolvedValue(undefined);

    const noChanges = { count: 0, changes: {} };
    mocks.userItemSyncFromRemote.mockResolvedValue(noChanges);
    mocks.userLessonSyncFromRemote.mockResolvedValue(noChanges);
    mocks.groupsSyncFromRemote.mockResolvedValue(noChanges);
    mocks.groupItemsSyncFromRemote.mockResolvedValue(noChanges);
    mocks.groupRelationsSyncFromRemote.mockResolvedValue(noChanges);
    mocks.levelsSyncFromRemote.mockResolvedValue(noChanges);
    mocks.notesSyncFromRemote.mockResolvedValue(noChanges);
    mocks.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } }, error: null });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('dataSync runs date-based sync for each table', async () => {
    await dataSync('u1');

    expect(mocks.userItemSyncFromRemote).toHaveBeenCalledWith('u1');
    expect(mocks.userLessonSyncFromRemote).toHaveBeenCalledWith('u1');
    expect(mocks.groupsSyncFromRemote).toHaveBeenCalledWith();
    expect(mocks.groupItemsSyncFromRemote).toHaveBeenCalledWith();
    expect(mocks.groupRelationsSyncFromRemote).toHaveBeenCalledWith();
    expect(mocks.levelsSyncFromRemote).toHaveBeenCalledWith();
  });

  it('preserves both session-end errors in table order', async () => {
    const items = new Error('items failed');
    const lessons = new Error('lessons failed');
    mocks.userItemSyncFromRemote.mockRejectedValueOnce(items);
    mocks.userLessonSyncFromRemote.mockRejectedValueOnce(lessons);

    await expect(dataSyncBeforeSessionEnd('u1')).rejects.toMatchObject({
      name: 'AggregateError',
      message: 'Session end synchronization failed (UserItems, UserLessons)',
      errors: [items, lessons],
    });
  });

  it('publishes successful table deltas together when another table fails', async () => {
    const groupChanges = { groups: { upserted: [{ id: 4, name: 'Group' }], deleted: [5] } };
    mocks.groupsSyncFromRemote.mockResolvedValueOnce({ count: 1, changes: groupChanges });
    mocks.notesSyncFromRemote.mockRejectedValueOnce(new Error('notes sync failed'));

    await expect(dataSync('u1')).rejects.toThrow('Data synchronization error');

    expect(mocks.mergeAppDataChanges).toHaveBeenCalledWith([groupChanges]);
    expect(mocks.publishDataChanges).toHaveBeenCalledWith('u1', [groupChanges]);
  });

  it('dataSyncBeforeSessionEnd syncs only user stores', async () => {
    await dataSyncBeforeSessionEnd('u1');

    expect(mocks.userItemSyncFromRemote).toHaveBeenCalledWith('u1');
    expect(mocks.userLessonSyncFromRemote).toHaveBeenCalledWith('u1');
  });

  it('dataSyncBeforeSessionEnd does nothing when no auth session exists', async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });

    await dataSyncBeforeSessionEnd('u1');

    expect(mocks.userItemSyncFromRemote).not.toHaveBeenCalled();
  });

  it('protects concurrent edits, insertions and deletions even at identical timestamps', () => {
    const original = [1, 2, 3].map((id) => ({ id, value: 0, updated_at: 'same' }));
    const current = [original[0], { ...original[1], value: 1 }, { ...original[2], id: 4 }];
    const keys = getConcurrentKeys(original, current, (row) => String(row.id));
    expect(keys).toEqual(new Set(['2', '3', '4']));
  });

  it('splitDeleted splits records into upsert and delete groups', () => {
    const result = splitDeleted([
      { id: 1, deleted_at: null },
      { id: 2, deleted_at: '2026-03-04T00:00:00.000Z' },
      { id: 3, deleted_at: config.database.nullReplacementDate },
    ]);

    expect(result.toUpsert).toEqual([
      { id: 1, deleted_at: null },
      { id: 3, deleted_at: config.database.nullReplacementDate },
    ]);
    expect(result.toDelete).toEqual([{ id: 2, deleted_at: '2026-03-04T00:00:00.000Z' }]);
  });
});
