import config from '@/config/config';
import SyncMetadata from '@/database/models/metadata';
import type { TableName } from '@/types/table.types';

/** Protect local inserts, edits and deletions made while the RPC was in flight. */
export function getConcurrentKeys<T extends object>(
  snapshot: readonly T[],
  current: readonly T[],
  keyOf: (row: T) => string,
): Set<string> {
  const remaining = new Map(snapshot.map((row) => [keyOf(row), row]));
  const changed = new Set<string>();
  for (const row of current) {
    const key = keyOf(row);
    const before = remaining.get(key);
    if (before === undefined || !areSyncRowsEqual(before, row)) changed.add(key);
    remaining.delete(key);
  }
  for (const key of remaining.keys()) changed.add(key);
  return changed;
}

/**
 * Splits sync rows by deletion state.
 *
 * @param items Rows with a deleted_at marker.
 * @returns Rows with null or the configured null replacement date in toUpsert; all other rows in toDelete.
 */
export function splitDeleted<T extends { deleted_at: string | null }>(
  items: T[],
): { toUpsert: T[]; toDelete: T[] } {
  const toUpsert: T[] = [];
  const toDelete: T[] = [];
  items.forEach((item) => {
    if (item.deleted_at === null || item.deleted_at === config.database.nullReplacementDate) {
      toUpsert.push(item);
    } else {
      toDelete.push(item);
    }
  });
  return { toUpsert, toDelete };
}

/**
 * Resolves the stored sync checkpoint and a new timestamp for the current sync.
 *
 * @param tableName Table whose sync metadata should be read.
 * @param userId Required for user-specific tables and omitted for shared tables.
 * @returns The lower bound for remote changes and the new sync timestamp to persist after success.
 * @throws Error from metadata validation when userId usage does not match the table type.
 */
export async function getSyncTimestamps(
  tableName: TableName,
  userId?: string,
  languageId?: number,
): Promise<{ lastSyncedAt: string; newSyncedAt: string }> {
  const lastSyncedAt = await SyncMetadata.getSyncedAt(tableName, userId, languageId);
  const newSyncedAt = new Date().toISOString();
  return { lastSyncedAt, newSyncedAt };
}

// Two writes can share a timestamp. Compare all stored fields, including curriculum paths.
function areSyncRowsEqual<T extends object>(before: T, after: T): boolean {
  const keys = Object.keys(before) as (keyof T)[];
  if (keys.length !== Object.keys(after).length) return false;
  return keys.every((key) => Object.hasOwn(after, key) && areSyncValuesEqual(before[key], after[key]));
}

function areSyncValuesEqual(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (!Array.isArray(left) || !Array.isArray(right)) return false;
  return left.length === right.length && left.every((value, index) => value === right[index]);
}
