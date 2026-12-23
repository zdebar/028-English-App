import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  getItemCandidates: vi.fn(),
  simulateItems: vi.fn(),
  getUserLessons: vi.fn(),
  updateUserLessons: vi.fn(),
  publishDataChanges: vi.fn(),
}));

vi.mock('@/database/models/db', () => ({
  db: {
    user_items: { name: 'user_items' },
    user_lessons: {
      name: 'user_lessons',
      where: () => ({ equals: () => ({ toArray: (...args: unknown[]) => mocks.getUserLessons(...args) }) }),
      bulkPut: (...args: unknown[]) => mocks.updateUserLessons(...args),
    },
    levels: { name: 'levels' },
    transaction: (...args: unknown[]) => mocks.transaction(...args),
  },
}));

vi.mock('@/database/models/user-items', () => ({
  default: {
    getSimulationCandidates: (...args: unknown[]) => mocks.getItemCandidates(...args),
    simulateData: (...args: unknown[]) => mocks.simulateItems(...args),
  },
}));

vi.mock('@/database/state/data-store', () => ({
  publishDataChanges: (...args: unknown[]) => mocks.publishDataChanges(...args),
}));

import { simulateUserProgress } from '@/features/synchronization/simulate-data-service';

describe('simulateUserProgress', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.transaction.mockImplementation(async (...args: unknown[]) => {
      const callback = args.at(-1) as () => Promise<unknown>;
      return callback();
    });
    mocks.getItemCandidates.mockResolvedValue([{ item_id: 1, lesson_id: 10 }]);
    mocks.simulateItems.mockResolvedValue({ count: 400, items: [{ item_id: 1, lesson_id: 10 }] });
    mocks.getUserLessons.mockResolvedValue([{
      user_id: 'u1', id: 10, name: 'Lesson', note: null, level_id: 1, group_id: null,
      sort_order: 1, deleted_at: null, started_at: '9999-12-31T23:59:59+00:00',
      completed_at: null, updated_at: '2026-07-01T00:00:00.000Z',
    }]);
  });

  it('updates items atomically', async () => {
    await expect(
      simulateUserProgress('u1', 1, '2026-07-17T12:00:00.000Z'),
    ).resolves.toBe(400);

    expect(mocks.transaction).toHaveBeenCalledWith(
      'rw',
      expect.objectContaining({ name: 'user_items' }),
      expect.objectContaining({ name: 'user_lessons' }),
      expect.objectContaining({ name: 'levels' }),
      expect.any(Function),
    );
    expect(mocks.getItemCandidates).toHaveBeenCalledWith('u1', 1);
    expect(mocks.simulateItems).toHaveBeenCalledWith(
      [{ item_id: 1, lesson_id: 10 }],
      '2026-07-17T12:00:00.000Z',
    );
    expect(mocks.updateUserLessons).toHaveBeenCalledWith([
      {
        user_id: 'u1',
        id: 10,
        name: 'Lesson',
        note: null,
        level_id: 1,
        group_id: null,
        sort_order: 1,
        deleted_at: null,
        started_at: '2026-07-17T12:00:00.000Z',
        completed_at: null,
        updated_at: '2026-07-17T12:00:00.000Z',
      },
    ]);
    expect(mocks.publishDataChanges).toHaveBeenCalledWith('u1', {
      user_items: { upserted: [{ item_id: 1, lesson_id: 10 }] },
      user_lessons: {
        upserted: [{
          user_id: 'u1',
          id: 10,
          name: 'Lesson',
          note: null,
          level_id: 1,
          group_id: null,
          sort_order: 1,
          deleted_at: null,
          started_at: '2026-07-17T12:00:00.000Z',
          completed_at: null,
          updated_at: '2026-07-17T12:00:00.000Z',
        }],
      },
    });
  });
});
