import UserItem from '@/database/models/user-items';
import { db } from '@/database/models/db';
import { assertNonEmptyString } from '@/utils/assertions.utils';
import { publishDataChanges } from '@/database/state/data-store';
import type { AppDataChanges } from '@/database/state/data-types';
import config from '@/config/config';

/**
 * Atomically creates the anonymous-user progress fixture.
 *
 * @param userId Non-empty anonymous user id whose local progress should be simulated.
 * @param dateTime Shared ISO timestamp for every simulated item transition.
 * @returns Number of user items updated.
 */
export async function simulateUserProgress(
  userId: string,
  languageId: number,
  dateTime: string = new Date(Date.now()).toISOString(),
): Promise<number> {
  assertNonEmptyString(userId, 'userId');

  const result = await db.transaction(
    'rw',
    db.user_items,
    db.user_lessons,
    db.levels,
    async () => {
      const items = await UserItem.getSimulationCandidates(userId, languageId);
      const simulation = await UserItem.simulateData(items, dateTime);
      const startedLessonIds = [...new Set(items.map((item) => item.lesson_id))];
      const lessonIds = new Set(startedLessonIds);
      const lessonRows = await db.user_lessons.where('[user_id+language_id]').equals([userId, languageId]).toArray();
      const startedLessons = lessonRows
        .filter((lesson) =>
          lessonIds.has(lesson.id) && lesson.started_at === config.database.nullReplacementDate,
        )
        .map((lesson) => ({
          ...lesson,
          started_at: dateTime,
          updated_at: dateTime,
        }));
      if (startedLessons.length > 0) await db.user_lessons.bulkPut(startedLessons);
      return { ...simulation, startedLessons };
    },
  );

  const lessonChanges: AppDataChanges = result.startedLessons.length > 0
    ? { user_lessons: { upserted: result.startedLessons } }
    : {};
  publishDataChanges(userId, {
    user_items: { upserted: result.items },
    ...lessonChanges,
  });
  return result.count;
}
