import { supabaseInstance } from '@/config/supabase.config';
import { db } from '@/database/models/db';
import SyncMetadata from '@/database/models/metadata';
import { getConcurrentKeys, getSyncTimestamps, splitDeleted } from '@/database/sync/sync-helpers';
import config from '@/config/config';
import { reportInfo } from '@/features/logging/logging-handler';
import { SupabaseError } from '@/types/error.types';
import { TableName } from '@/types/table.types';
import type { UserItemLocal } from '@/types/user-item.types';
import type { AppDataSyncResult } from '@/database/state/data-types';

type UserItemAPI = Omit<
  UserItemLocal,
  | 'is_vocabulary'
  | 'started_at'
  | 'deleted_at'
  | 'next_at_source_to_target'
  | 'mastered_at_source_to_target'
  | 'next_at_target_to_source'
  | 'mastered_at_target_to_source'
  | 'is_source_to_target_enabled'
  | 'is_target_to_source_enabled'
> & {
  is_vocabulary: boolean;
  started_at: string | null;
  deleted_at: string | null;
  next_at_source_to_target: string | null;
  mastered_at_source_to_target: string | null;
  next_at_target_to_source: string | null;
  mastered_at_target_to_source: string | null;
  is_source_to_target_enabled: boolean;
  is_target_to_source_enabled: boolean;
};

type UserItemExport = Pick<
  UserItemAPI,
  | 'user_id'
  | 'item_id'
  | 'progress_source_to_target'
  | 'started_at'
  | 'updated_at'
  | 'next_at_source_to_target'
  | 'mastered_at_source_to_target'
  | 'progress_target_to_source'
  | 'next_at_target_to_source'
  | 'mastered_at_target_to_source'
>;

const NULL_DATE = config.database.nullReplacementDate;

/** Pushes local changes, merges the remote response, and saves its sync cursor. */
export async function syncUserItemsFromRemote(userId: string, languageId: number): Promise<AppDataSyncResult> {
  const { lastSyncedAt, newSyncedAt } = await getSyncTimestamps(TableName.UserItems, userId, languageId);
  const localSnapshot = await getUserItems(userId, languageId);
  const localItems = localSnapshot
    .filter((item) => isWithinSyncWindow(item, lastSyncedAt, newSyncedAt))
    .map(convertLocalToExport);

  const updatedItems = await syncWithRemote(userId, languageId, localItems, lastSyncedAt, newSyncedAt);
  reportInfo(`Completed ${localItems.length} UserItems push to remote`);
  const { toUpsert, toDelete } = splitDeleted(updatedItems);
  let preservedConcurrentChanges = false;
  let rowsToUpsert: UserItemLocal[] = [];
  let deletedItemIds: number[] = [];

  await db.transaction('rw', db.user_items, db.metadata, async () => {
    const currentItems = await getUserItems(userId, languageId);
    const concurrentKeys = getConcurrentKeys(localSnapshot, currentItems, getUserItemKey);
    preservedConcurrentChanges = concurrentKeys.size > 0;

    if (toDelete.length > 0) {
      const keysToDelete = toDelete
        .filter((item) => !concurrentKeys.has(getUserItemKey(item)))
        .map((item) => [item.user_id, item.item_id] as [string, number]);
      deletedItemIds = keysToDelete.map(([, itemId]) => itemId);
      if (keysToDelete.length > 0) await db.user_items.bulkDelete(keysToDelete);
    }

    rowsToUpsert = toUpsert.filter((item) => !concurrentKeys.has(getUserItemKey(item)));
    if (rowsToUpsert.length > 0) await db.user_items.bulkPut(rowsToUpsert);
    if (!preservedConcurrentChanges) {
      await SyncMetadata.markAsSynced(TableName.UserItems, newSyncedAt, userId, languageId);
    }
  });

  if (preservedConcurrentChanges) {
    reportInfo('Preserved local UserItems changes made during synchronization.');
  }
  return {
    count: updatedItems.length,
    changes: { user_items: { upserted: rowsToUpsert, deleted: deletedItemIds } },
  };
}

function getUserItems(userId: string, languageId: number): Promise<UserItemLocal[]> {
  return db.user_items.where('[user_id+language_id]').equals([userId, languageId]).toArray();
}

async function syncWithRemote(
  userId: string,
  languageId: number,
  items: UserItemExport[],
  lastSyncedAt: string,
  newSyncedAt: string,
): Promise<UserItemLocal[]> {
  const { data, error } = await supabaseInstance.rpc('upsert_fetch_user_items', {
    p_user_id: userId,
    p_language_id: languageId,
    p_last_synced_at: lastSyncedAt,
    p_sync_until: newSyncedAt,
    p_user_items: items,
  });

  if (error) {
    throw new SupabaseError('Error fetching user_items with Supabase.', error, {
      itemCount: items.length,
      lastSyncedAt,
      newSyncedAt,
    });
  }
  if (!data?.length) return [];
  return (data as UserItemAPI[]).map(convertAPIToLocal);
}

function convertLocalToExport(localItem: UserItemLocal): UserItemExport {
  return {
    user_id: localItem.user_id,
    item_id: localItem.item_id,
    progress_source_to_target: localItem.progress_source_to_target,
    updated_at: localItem.updated_at,
    started_at: toRemoteDate(localItem.started_at),
    next_at_source_to_target: toRemoteDate(localItem.next_at_source_to_target),
    mastered_at_source_to_target: toRemoteDate(localItem.mastered_at_source_to_target),
    progress_target_to_source: localItem.progress_target_to_source,
    next_at_target_to_source: toRemoteDate(localItem.next_at_target_to_source),
    mastered_at_target_to_source: toRemoteDate(localItem.mastered_at_target_to_source),
  };
}

function convertAPIToLocal(apiItem: UserItemAPI): UserItemLocal {
  return {
    ...apiItem,
    is_vocabulary: apiItem.is_vocabulary ? 1 : 0,
    started_at: replaceNullDate(apiItem.started_at),
    next_at_source_to_target: replaceNullDate(apiItem.next_at_source_to_target),
    mastered_at_source_to_target: replaceNullDate(apiItem.mastered_at_source_to_target),
    next_at_target_to_source: replaceNullDate(apiItem.next_at_target_to_source),
    mastered_at_target_to_source: replaceNullDate(apiItem.mastered_at_target_to_source),
    progress_target_to_source: apiItem.progress_target_to_source ?? 0,
    is_source_to_target_enabled: apiItem.is_source_to_target_enabled ?? true,
    is_target_to_source_enabled: apiItem.is_target_to_source_enabled ?? true,
    deleted_at: replaceNullDate(apiItem.deleted_at),
  };
}

function isWithinSyncWindow(
  item: Pick<UserItemLocal, 'updated_at'>,
  lastSyncedAt: string,
  newSyncedAt: string,
): boolean {
  return item.updated_at > lastSyncedAt && item.updated_at <= newSyncedAt;
}

function getUserItemKey(item: Pick<UserItemLocal, 'user_id' | 'item_id'>): string {
  return `${item.user_id}:${item.item_id}`;
}

function toRemoteDate(value: string): string | null {
  return value === NULL_DATE ? null : value;
}

function replaceNullDate(value: string | null): string {
  return value ?? NULL_DATE;
}
