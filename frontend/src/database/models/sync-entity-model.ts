import type AppDB from '@/database/models/app-db';
import { supabaseInstance } from '@/config/supabase.config';
import { db } from '@/database/models/db';
import SyncMetadata from '@/database/models/metadata';
import { getSyncTimestamps, splitDeleted } from '@/database/sync/sync-helpers';
import { SupabaseError } from '@/types/error.types';
import type { TableName } from '@/types/table.types';
import Dexie, { Entity } from 'dexie';
import type { AppDataChanges, AppDataSyncResult } from '@/database/state/data-types';

type SyncRow = { id: number; deleted_at: string | null };

interface SyncEntityModelStatic<T extends SyncRow> {
  syncTable: Dexie.Table<T, number>;
  syncTableName: TableName;
  syncEntityName: string;
  syncSelect: string;
}

/**
 * Base model for shared lookup tables synced from Supabase into IndexedDB.
 *
 * Subclasses provide the table, table name, entity label, and select list. The shared
 * `syncFromRemote` implementation handles date-based pulls, tombstones, and metadata updates.
 */
export default abstract class SyncEntityModel extends Entity<AppDB> {
  static readonly syncTable: Dexie.Table<SyncRow, number>;
  static readonly syncTableName: TableName;
  static readonly syncEntityName: string;
  static readonly syncSelect: string;

  /**
   * Synchronizes a shared lookup table from Supabase into IndexedDB using its stored timestamp.
   *
   * @returns Remote row count and the committed local changes.
   * @throws SupabaseError when the remote select fails.
   * @throws Error when metadata validation fails.
   */
  static async syncFromRemote<T extends SyncRow>(
    this: SyncEntityModelStatic<T>,
    languageId?: number,
  ): Promise<AppDataSyncResult> {
    const { lastSyncedAt, newSyncedAt } = await getSyncTimestamps(
      this.syncTableName,
      undefined,
      languageId,
    );
    let query = supabaseInstance
      .from(this.syncTableName)
      .select(this.syncSelect)
      .gt('updated_at', lastSyncedAt)
      .lte('updated_at', newSyncedAt);
    if (languageId !== undefined) query = query.eq('language_id', languageId);
    const { data, error } = await query;

    if (error) {
      throw new SupabaseError(`Failed to fetch ${this.syncEntityName} data from supabase`, error, {
        lastSyncedAt,
      });
    }

    const remoteItems = (data as unknown as T[] | null) ?? [];
    const { toUpsert, toDelete } = splitDeleted(remoteItems);

    await db.transaction('rw', this.syncTable, db.metadata, async () => {
      if (toDelete.length > 0) {
        await this.syncTable.bulkDelete(toDelete.map((item) => item.id));
      }
      if (toUpsert.length > 0) {
        await this.syncTable.bulkPut(toUpsert);
      }
      await SyncMetadata.markAsSynced(this.syncTableName, newSyncedAt, undefined, languageId);
    });

    return {
      count: remoteItems.length,
      changes: {
        [this.syncTableName]: {
          upserted: toUpsert,
          deleted: toDelete.map((item) => item.id),
        },
      } as AppDataChanges,
    };
  }
}
