import config from '@/config/config';
import { supabaseInstance } from '@/config/supabase.config';
import { db } from '@/database/models/db';
import SyncMetadata from '@/database/models/metadata';
import { getSyncTimestamps, splitDeleted } from '@/database/sync/sync-helpers';
import type { AppDataSyncResult } from '@/database/state/data-types';
import { publishDataChanges } from '@/database/state/data-store';
import type { UserLessonType } from '@/types/generic.types';
import { SupabaseError } from '@/types/error.types';
import { TableName } from '@/types/table.types';
import { Entity } from 'dexie';
import type AppDB from './app-db';

const NULL_DATE = config.database.nullReplacementDate;

type UserLessonAPI = Readonly<{
  user_id: string;
  lesson_id: number;
  name: string;
  note: string | null;
  level_id: number;
  group_id: number | null;
  sort_order: number;
  deleted_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  updated_at: string;
}>;

type UserLessonExport = Pick<
  UserLessonAPI,
  'user_id' | 'lesson_id' | 'started_at' | 'completed_at' | 'updated_at'
>;

export default class UserLesson extends Entity<AppDB> implements UserLessonType {
  user_id!: string;
  id!: number;
  name!: string;
  note!: string | null;
  level_id!: number;
  group_id!: number | null;
  sort_order!: number;
  deleted_at!: string | null;
  started_at!: string;
  completed_at!: string | null;
  updated_at!: string;

  /** Returns the user's full local lesson projection. */
  static getByUserId(userId: string): Promise<UserLessonType[]> {
    return db.user_lessons.where('user_id').equals(userId).toArray();
  }

  /** Starts a lesson once, after confirming all its items remain eligible. */
  static async startIfEligible(
    userId: string,
    lessonId: number,
    itemIds: number[],
    startedAt: string = new Date().toISOString(),
  ): Promise<boolean> {
    const result = await db.transaction('rw', db.user_lessons, db.user_items, async () => {
      const lesson = await db.user_lessons.get([userId, lessonId]);
      if (!lesson || lesson.deleted_at) return { started: false, row: null };
      if (lesson.started_at !== NULL_DATE) {
        return { started: lesson.completed_at == null, row: null };
      }

      const items = await db.user_items
        .where('[user_id+item_id]')
        .anyOf(itemIds.map((itemId) => [userId, itemId]))
        .toArray();
      if (
        items.length !== itemIds.length ||
        items.some((item) =>
          item.lesson_id !== lessonId ||
          item.started_at !== NULL_DATE ||
          item.deleted_at !== NULL_DATE ||
          !item.is_cz_to_en_enabled,
        )
      ) {
        return { started: false, row: null };
      }

      const row = { ...lesson, started_at: startedAt, completed_at: null, updated_at: startedAt };
      await db.user_lessons.put(row);
      return { started: true, row };
    });

    if (result.row) {
      publishDataChanges(userId, { user_lessons: { upserted: [result.row] } });
    }
    return result.started;
  }

  /** Marks the user's lesson row complete. */
  static async completeLesson(
    userId: string,
    lessonId: number,
    completedAt: string = new Date().toISOString(),
  ): Promise<void> {
    const updatedRow = await db.transaction('rw', db.user_lessons, async () => {
      const lesson = await db.user_lessons.get([userId, lessonId]);
      if (!lesson || lesson.started_at === NULL_DATE) {
        throw new Error('Cannot complete a lesson that has not been started.');
      }
      if (lesson.completed_at != null) return null;

      const updated = { ...lesson, completed_at: completedAt, updated_at: completedAt };
      await db.user_lessons.put(updated);
      return updated;
    });

    if (updatedRow) {
      publishDataChanges(userId, { user_lessons: { upserted: [updatedRow] } });
    }
  }

  /** Pushes local progress and applies the server's lesson-content projection. */
  static async syncFromRemote(userId: string): Promise<AppDataSyncResult> {
    const { lastSyncedAt, newSyncedAt } = await getSyncTimestamps(TableName.UserLessons, userId);
    const localSnapshot = await this.getByUserId(userId);
    const localRowsToPush = localSnapshot
      .filter((row) => row.started_at !== NULL_DATE)
      .filter((row) => isWithinSyncWindow(row.updated_at, lastSyncedAt, newSyncedAt))
      .map(convertLocalToExport);

    const { data, error } = await supabaseInstance.rpc('upsert_fetch_user_lessons', {
      p_user_id: userId,
      p_last_synced_at: lastSyncedAt,
      p_sync_until: newSyncedAt,
      p_user_lessons: localRowsToPush,
    });
    if (error) {
      throw new SupabaseError('Failed to sync user lessons with Supabase', error, {
        lastSyncedAt,
        newSyncedAt,
        pushedRows: localRowsToPush.length,
      });
    }

    const remoteRows = (data ?? []) as UserLessonAPI[];
    const { toUpsert, toDelete } = splitDeleted(remoteRows);
    const localByKey = new Map(localSnapshot.map((row) => [getUserLessonKey(row), row]));
    const changes = await db.transaction('rw', db.user_lessons, db.metadata, async () => {
      const currentRows = await this.getByUserId(userId);
      const currentByKey = new Map(currentRows.map((row) => [getUserLessonKey(row), row]));
      const concurrentKeys = new Set<string>();

      for (const [key, current] of currentByKey) {
        const snapshot = localByKey.get(key);
        if (!snapshot || !areUserLessonsEqual(snapshot, current)) concurrentKeys.add(key);
      }
      for (const key of localByKey.keys()) {
        if (!currentByKey.has(key)) concurrentKeys.add(key);
      }

      const rowsToDelete = toDelete.filter((row) => !concurrentKeys.has(getAPIUserLessonKey(row)));
      const rowsToUpsert = toUpsert
        .filter((row) => !concurrentKeys.has(getAPIUserLessonKey(row)))
        .map(convertAPIToLocal);

      if (rowsToDelete.length > 0) {
        await db.user_lessons.bulkDelete(rowsToDelete.map((row) => [userId, row.lesson_id]));
      }
      if (rowsToUpsert.length > 0) await db.user_lessons.bulkPut(rowsToUpsert);
      if (concurrentKeys.size === 0) {
        await SyncMetadata.markAsSynced(TableName.UserLessons, newSyncedAt, userId);
      }

      return {
        upserted: rowsToUpsert,
        deleted: rowsToDelete.map((row) => getAPIUserLessonKey(row)),
      };
    });

    return {
      count: remoteRows.length,
      changes: { user_lessons: changes },
    };
  }

  /** Removes every local lesson row belonging to a deleted account. */
  static async removeByUserId(userId: string): Promise<void> {
    const rows = await db.transaction('rw', db.user_lessons, async () => {
      const existing = await this.getByUserId(userId);
      await db.user_lessons.bulkDelete(existing.map((row) => [userId, row.id]));
      return existing;
    });
    if (rows.length > 0) {
      publishDataChanges(userId, { user_lessons: { deleted: rows.map(getUserLessonKey) } });
    }
  }
}

function convertLocalToExport(row: UserLessonType): UserLessonExport {
  return {
    user_id: row.user_id,
    lesson_id: row.id,
    started_at: row.started_at,
    completed_at: row.completed_at,
    updated_at: row.updated_at,
  };
}

function convertAPIToLocal(row: UserLessonAPI): UserLessonType {
  return {
    user_id: row.user_id,
    id: row.lesson_id,
    name: row.name,
    note: row.note,
    level_id: row.level_id,
    group_id: row.group_id,
    sort_order: row.sort_order,
    deleted_at: row.deleted_at,
    started_at: row.started_at ? new Date(row.started_at).toISOString() : NULL_DATE,
    completed_at: row.completed_at ? new Date(row.completed_at).toISOString() : null,
    updated_at: new Date(row.updated_at).toISOString(),
  };
}

function getUserLessonKey(row: UserLessonType): string {
  return `${row.user_id}:${row.id}`;
}

function getAPIUserLessonKey(row: UserLessonAPI): string {
  return `${row.user_id}:${row.lesson_id}`;
}

function areUserLessonsEqual(left: UserLessonType, right: UserLessonType): boolean {
  return left.name === right.name &&
    left.note === right.note &&
    left.level_id === right.level_id &&
    left.group_id === right.group_id &&
    left.sort_order === right.sort_order &&
    left.deleted_at === right.deleted_at &&
    left.started_at === right.started_at &&
    left.completed_at === right.completed_at &&
    left.updated_at === right.updated_at;
}

function isWithinSyncWindow(updatedAt: string, lastSyncedAt: string, newSyncedAt: string): boolean {
  return updatedAt > lastSyncedAt && updatedAt <= newSyncedAt;
}
