import config from '@/config/config';
import type AppDB from '@/database/models/app-db';
import { db } from '@/database/models/db';
import type {
  PracticeDeckItem,
  PracticeOutcome,
  UserItemLocal,
  CurriculumSortPath,
} from '@/types/user-item.types';
import type { ReviewDirection } from '@/types/practice.types';
import { Entity } from 'dexie';

import {
  applyPracticeProgress as applyUserItemPracticeProgress,
  isReviewDirectionEnabled,
} from '@/database/practice/user-item-practice';
import { syncUserItemsFromRemote } from '@/database/sync/user-items-sync';
import { assertNonEmptyString } from '@/utils/assertions.utils';
import { isInitiated } from '@/database/practice/user-item-progress';
import type { AppDataSyncResult } from '@/database/state/data-types';
import { publishDataChanges } from '@/database/state/data-store';

const NULL_DATE = config.database.nullReplacementDate;
const SIM_LESSON_COUNT = config.progress.simulationLessonCount;
const SIM_ITEM_PROGRESS = config.progress.simulationItemProgress;

/**
 * Local Dexie model and sync API for user-specific vocabulary and grammar item progress.
 *
 * Public API:
 * - Practice progress and resets.
 * - Maintenance: simulation data, local account deletion, and remote sync.
 *
 * Dates use the configured null replacement date locally and convert to null for remote sync.
 */
export default class UserItem extends Entity<AppDB> implements UserItemLocal {
  item_id!: number;
  user_id!: string;
  language_id!: number;
  czech!: string;
  czech_description!: string | null;
  target_text!: string;
  pronunciation!: string;
  audio!: string | null;
  is_vocabulary!: 0 | 1; // boolean represented as 0 or 1
  sort_order!: number;
  curriculum_sort_path!: CurriculumSortPath;
  note_id!: number;
  progress_source_to_target!: number;
  started_at!: string;
  updated_at!: string;
  deleted_at!: string;
  next_at_source_to_target!: string;
  mastered_at_source_to_target!: string;
  progress_target_to_source!: number;
  next_at_target_to_source!: string;
  mastered_at_target_to_source!: string;
  is_source_to_target_enabled!: boolean;
  is_target_to_source_enabled!: boolean;
  lesson_id!: number;

  // -- Practice progress persistence --

  /**
   * Persists practice progress for the provided items in one transaction.
   *
   * Missing, deleted, or already-mastered items are silently skipped.
   * Empty arrays are ignored.
   */
  static async savePracticeDeck(items: PracticeDeckItem[], direction: ReviewDirection = 'source_to_target'): Promise<void> {
    if (items.length === 0) return;

    const updatedItems = await db.transaction('rw', db.user_items, async () => {
      const updates: Array<{
        key: [string, number];
        changes: Partial<UserItemLocal>;
      }> = [];
      const updatedItems: UserItemLocal[] = [];
      const currentItems = await Promise.all(
        items.map((item) => db.user_items.get([item.user_id, item.item_id])),
      );

      for (const [index, item] of items.entries()) {
        const currentItem = currentItems[index];
        if (currentItem?.deleted_at !== NULL_DATE) continue;
        const currentMasteredAt = direction === 'source_to_target' ? currentItem.mastered_at_source_to_target : currentItem.mastered_at_target_to_source;
        if (currentMasteredAt !== NULL_DATE) continue;

        const changes = direction === 'source_to_target'
          ? {
              progress_source_to_target: item.progress_source_to_target,
              started_at: item.started_at,
              updated_at: item.updated_at,
              next_at_source_to_target: item.next_at_source_to_target,
              mastered_at_source_to_target: item.mastered_at_source_to_target,
            }
          : {
              progress_target_to_source: item.progress_target_to_source,
              started_at: item.started_at,
              updated_at: item.updated_at,
              next_at_target_to_source: item.next_at_target_to_source,
              mastered_at_target_to_source: item.mastered_at_target_to_source,
            };
        updates.push({
          key: [item.user_id, item.item_id],
          changes,
        });
        updatedItems.push({ ...currentItem, ...changes });
      }

      if (updates.length > 0) {
        await db.user_items.bulkUpdate(updates);
      }
      return updatedItems;
    });
    publishUserItemUpdates(updatedItems);
  }

  // -- User-item lookups and eligibility --

  /**
   * Reads every local user item row.
   *
   * @returns All rows from IndexedDB, including non-practice and deleted rows.
   */
  static getAll(): Promise<UserItemLocal[]> {
    return db.user_items.toCollection().toArray();
  }

  // -- Progress resets and account cleanup --

  /**
   * Resets one user item while preserving its started state.
   *
   * @param userId User id owning the item.
   * @param itemId Item id to reset.
   * @returns The reset item id.
   * @throws Error when no matching user item exists.
   */
  static async resetItemById(
    userId: string,
    itemId: number,
    dateTime: string = new Date().toISOString(),
    direction: ReviewDirection = 'source_to_target',
  ): Promise<number> {
    const item = await db.user_items.where('[user_id+item_id]').equals([userId, itemId]).first();
    if (!item) {
      throw new Error(`No user items found for item ID ${itemId}.`);
    }
    await resetItems([item], dateTime, direction);
    return itemId;
  }

  /**
   * Resets initiated items in a grammar group and its descendants.
   * @param userId Id of the user whose items should be reset.
   * @param grammarGroupId Id of the grammar group to reset.
   * @param direction Review direction to reset.
   * @param dateTime Timestamp to record for the reset.
   * @returns Number of reset items.
   */
  static async resetItemsByGrammarGroupId(
    userId: string,
    grammarGroupId: number,
    direction: ReviewDirection = 'source_to_target',
    dateTime: string = new Date().toISOString(),
  ): Promise<number> {
    const groupIds = await getGroupAndDescendantIds(grammarGroupId);
    const memberships = await db.group_items.where('group_id').anyOf(groupIds).toArray();
    const itemIds = [...new Set(memberships.map((membership) => membership.item_id))];
    if (itemIds.length === 0) return 0;
    const items = await db.user_items
      .where('[user_id+item_id]')
      .anyOf(itemIds.map((itemId) => [userId, itemId]))
      .toArray();
    return resetItems(
      items.filter(
        (item) =>
          item.deleted_at === NULL_DATE &&
          isInitiated(item) &&
          isReviewDirectionEnabled(item, direction),
      ),
      dateTime,
      direction,
    );
  }

  /** Resets initiated items assigned to one topic in one enabled review direction. */
  static async resetItemsByTopicId(
    userId: string,
    topicId: number,
    direction: ReviewDirection = 'source_to_target',
    dateTime: string = new Date().toISOString(),
  ): Promise<number> {
    const memberships = await db.group_items.where('group_id').equals(topicId).toArray();
    const itemIds = [
      ...new Set(
        memberships
          .filter((membership) => membership.deleted_at == null)
          .map((membership) => membership.item_id),
      ),
    ];
    if (itemIds.length === 0) return 0;
    const items = await db.user_items
      .where('[user_id+item_id]')
      .anyOf(itemIds.map((itemId) => [userId, itemId]))
      .toArray();
    return resetItems(
      items.filter(
        (item) =>
          item.deleted_at === NULL_DATE &&
          isInitiated(item) &&
          isReviewDirectionEnabled(item, direction),
      ),
      dateTime,
      direction,
    );
  }

  /**
   * Deletes all local item rows for an account being removed.
   *
   * @param userId User id whose local item rows should be deleted.
   */
  static async deleteByUserId(userId: string): Promise<void> {
    const deletedItemIds = await db.transaction('rw', db.user_items, async () => {
      const items = await db.user_items.where('user_id').equals(userId).toArray();
      await db.user_items.bulkDelete(items.map((item) => [userId, item.item_id]));
      return items.map((item) => item.item_id);
    });
    if (deletedItemIds.length > 0) {
      publishDataChanges(userId, { user_items: { deleted: deletedItemIds } });
    }
  }

  // -- Simulation fixture --

  /** Returns vocabulary rows from the first configured lessons in curriculum order. */
  static async getSimulationCandidates(userId: string, languageId: number): Promise<UserItemLocal[]> {
    assertNonEmptyString(userId, 'userId');

    const [items, lessons, levels] = await Promise.all([
      db.user_items.where('[user_id+language_id]').equals([userId, languageId]).toArray(),
      db.user_lessons.where('[user_id+language_id]').equals([userId, languageId]).toArray(),
      db.levels.toArray(),
    ]);
    const availableItems = items.filter(
      (item) => item.deleted_at === NULL_DATE && item.is_vocabulary === 1,
    );
    const lessonsWithVocabulary = new Set(availableItems.map((item) => item.lesson_id));
    const levelOrder = new Map(
      levels.filter((level) => !level.deleted_at).map((level) => [level.id, level.sort_order]),
    );
    const selectedLessons = lessons
      .filter((lesson) => !lesson.deleted_at && levelOrder.has(lesson.level_id))
      .filter((lesson) => lessonsWithVocabulary.has(lesson.id))
      .sort((left, right) =>
        (levelOrder.get(left.level_id) ?? Number.MAX_SAFE_INTEGER) -
          (levelOrder.get(right.level_id) ?? Number.MAX_SAFE_INTEGER) ||
        left.sort_order - right.sort_order ||
        left.id - right.id,
      )
      .slice(0, SIM_LESSON_COUNT);
    const lessonOrder = new Map(selectedLessons.map((lesson, index) => [lesson.id, index]));

    return availableItems
      .filter((item) => lessonOrder.has(item.lesson_id))
      .sort((left, right) =>
        (lessonOrder.get(left.lesson_id) ?? Number.MAX_SAFE_INTEGER) -
          (lessonOrder.get(right.lesson_id) ?? Number.MAX_SAFE_INTEGER) ||
        left.sort_order - right.sort_order ||
        left.item_id - right.item_id,
      );
  }

  /** Replaces progress on simulation candidates with one deterministic fixture. */
  static async simulateData(
    items: UserItemLocal[],
    dateTime: string,
  ): Promise<Readonly<{ count: number; items: UserItemLocal[] }>> {
    const simulatedItems = items.map((item) => {
      return {
        ...item,
        progress_source_to_target: SIM_ITEM_PROGRESS,
        started_at: dateTime,
        updated_at: dateTime,
        next_at_source_to_target: dateTime,
        mastered_at_source_to_target: NULL_DATE,
      };
    });

    await db.user_items.bulkPut(simulatedItems);
    return { count: simulatedItems.length, items: simulatedItems };
  }

  // -- Remote sync and practice mutations --

  /** Pushes local progress and merges remote item updates. */
  static syncFromRemote(userId: string, languageId: number): Promise<AppDataSyncResult> {
    return syncUserItemsFromRemote(userId, languageId);
  }

  /** Applies one CZ-to-EN practice outcome. */
  static applyPracticeProgress(
    item: UserItemLocal,
    outcome: PracticeOutcome,
    dateTime: string,
    options: {
      initialTraining?: boolean;
      direction?: ReviewDirection;
    } = {},
  ): UserItemLocal {
    return applyUserItemPracticeProgress(item, outcome, dateTime, options);
  }

  /** Persists the mirrored progress produced by one answer in initial training. */
  static async saveInitialTrainingProgress(item: UserItemLocal): Promise<void> {
    await db.transaction('rw', db.user_items, async () => {
      const updatedCount = await db.user_items.update([item.user_id, item.item_id], {
        progress_source_to_target: item.progress_source_to_target,
        next_at_source_to_target: item.next_at_source_to_target,
        mastered_at_source_to_target: item.mastered_at_source_to_target,
        progress_target_to_source: item.progress_target_to_source,
        next_at_target_to_source: item.next_at_target_to_source,
        mastered_at_target_to_source: item.mastered_at_target_to_source,
        started_at: item.started_at,
        updated_at: item.updated_at,
      });
      if (updatedCount !== 1) throw new Error('The trained item no longer exists locally.');
    });
    publishUserItemUpdates([item]);
  }
}

async function getGroupAndDescendantIds(groupId: number): Promise<number[]> {
  const relations = await db.group_relations
    .filter((relation) => relation.relation_type !== 'contrast' && !relation.deleted_at)
    .toArray();
  const childIdsByParent = new Map<number, number[]>();
  for (const relation of relations) {
    const children = childIdsByParent.get(relation.parent_group_id) ?? [];
    children.push(relation.child_group_id);
    childIdsByParent.set(relation.parent_group_id, children);
  }

  const visited = new Set<number>();
  const pending = [groupId];
  while (pending.length > 0) {
    const currentId = pending.pop();
    if (currentId == null || visited.has(currentId)) continue;
    visited.add(currentId);
    pending.push(...(childIdsByParent.get(currentId) ?? []));
  }
  return [...visited];
}

async function resetItems(items: UserItemLocal[], dateTime: string, direction: ReviewDirection = 'source_to_target'): Promise<number> {
  if (items.length === 0) return 0;

  const updatedItems = await db.transaction('rw', db.user_items, async () => {
    const updatedItems = items.map((item) => {
      const updatedItem = { ...item };
      resetUserItem(updatedItem, dateTime, direction);
      return updatedItem;
    });
    await db.user_items.bulkPut(updatedItems);
    return updatedItems;
  });
  publishUserItemUpdates(updatedItems);
  return updatedItems.length;
}

function publishUserItemUpdates(items: readonly UserItemLocal[]): void {
  if (items.length === 0) return;
  const userId = items[0]?.user_id;
  if (!userId) return;
  publishDataChanges(userId, { user_items: { upserted: items } });
}

/** Resets one item's progress in the selected review direction. */
export function resetUserItem(
  item: UserItemLocal,
  dateTime: string = new Date().toISOString(),
  direction: ReviewDirection = 'source_to_target',
): void {
  if (direction === 'target_to_source') {
    item.next_at_target_to_source = dateTime;
    item.mastered_at_target_to_source = NULL_DATE;
    item.updated_at = dateTime;
    item.progress_target_to_source = 0;
    return;
  }
  item.next_at_source_to_target = dateTime;
  item.mastered_at_source_to_target = NULL_DATE;
  item.updated_at = dateTime;
  item.progress_source_to_target = 0;
}
