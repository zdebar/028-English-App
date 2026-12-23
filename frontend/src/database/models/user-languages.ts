import type AppDB from '@/database/models/app-db';
import { db } from '@/database/models/db';
import { publishDataChanges } from '@/database/state/data-store';
import type { UserLanguageType } from '@/types/generic.types';
import { SupabaseError } from '@/types/error.types';
import { supabaseInstance } from '@/config/supabase.config';
import { Entity } from 'dexie';

type UserLanguageAPI = Omit<UserLanguageType, 'started'>;

export default class UserLanguage extends Entity<AppDB> implements UserLanguageType {
  user_id!: string;
  language_id!: number;
  language_code!: string;
  name!: string;
  sort_order!: number;
  started_at!: string | null;
  started!: boolean;
  updated_at!: string;

  static async getByUserId(userId: string): Promise<UserLanguageType[]> {
    return db.user_languages.where('user_id').equals(userId).toArray();
  }

  /** Refreshes the flattened language catalog and the active user's start state. */
  static async syncFromRemote(userId: string): Promise<UserLanguageType[]> {
    const { data, error } = await supabaseInstance.rpc('fetch_user_languages', {
      p_user_id: userId,
    });
    if (error) {
      throw new SupabaseError('Failed to fetch available user languages.', error, { userId });
    }

    const rows = ((data ?? []) as UserLanguageAPI[]).map((row) => ({
      ...row,
      started: row.started_at !== null,
    }));
    const existingRows = await this.getByUserId(userId);
    const languageIds = new Set(rows.map((row) => row.language_id));
    const deleted = existingRows
      .filter((row) => !languageIds.has(row.language_id))
      .map((row) => row.language_id);

    await db.transaction('rw', db.user_languages, async () => {
      if (deleted.length > 0) {
        await db.user_languages.bulkDelete(deleted.map((languageId) => [userId, languageId]));
      }
      if (rows.length > 0) await db.user_languages.bulkPut(rows);
    });

    if (rows.length > 0 || deleted.length > 0) {
      publishDataChanges(userId, {
        user_languages: { upserted: rows, deleted },
      });
    }
    return rows;
  }

  /** Records the user's first confirmed start of a language. */
  static async startForUser(userId: string, languageId: number): Promise<UserLanguageType> {
    const { data, error } = await supabaseInstance.rpc('start_user_language', {
      p_language_id: languageId,
    });
    if (error) {
      throw new SupabaseError('Failed to start the selected language.', error, { userId, languageId });
    }

    const apiRow = (Array.isArray(data) ? data?.[0] : data) as UserLanguageAPI | null;
    if (!apiRow || apiRow.user_id !== userId || apiRow.language_id !== languageId) {
      throw new Error('The server did not confirm the selected language start.');
    }
    const row: UserLanguageType = { ...apiRow, started: apiRow.started_at !== null };
    await db.user_languages.put(row);
    publishDataChanges(userId, { user_languages: { upserted: [row] } });
    return row;
  }

  /** Removes the flattened language rows belonging to a deleted account. */
  static async removeByUserId(userId: string): Promise<void> {
    const rows = await this.getByUserId(userId);
    if (rows.length === 0) return;

    await db.user_languages.bulkDelete(rows.map((row) => [userId, row.language_id]));
    publishDataChanges(userId, {
      user_languages: { deleted: rows.map((row) => row.language_id) },
    });
  }
}
