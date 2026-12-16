import config from '@/config/config';
import Dexie, { type EntityTable, type Table } from 'dexie';
import type AudioRecord from '@/database/models/audio-records';
import type UserItem from '@/database/models/user-items';
import type AudioMetadata from '@/database/models/audio-metadata';
import type SyncMetadata from '@/database/models/metadata';
import type Levels from '@/database/models/levels';
import type Notes from '@/database/models/notes';
import type UserLesson from '@/database/models/user-lessons';
import type { GroupType, GroupItemType, GroupRelationType, TableName } from '@/types/table.types';
import type { UserLessonType } from '@/types/generic.types';
import type { UserItemLocal } from '@/types/user-item.types';

const USER_ITEMS_SCHEMA =
  '[user_id+item_id], [user_id+is_vocabulary+started_at], [user_id+started_at], [user_id+updated_at], [user_id+lesson_id+is_vocabulary+started_at], [user_id+next_at_cz_to_en+mastered_at_cz_to_en+curriculum_sort_path], [user_id+next_at_en_to_cz+mastered_at_en_to_cz+curriculum_sort_path]';

type UserItemKey = [userId: string, itemId: number];
type MetadataKey = [tableName: TableName, userId: string];
type UserLessonKey = [userId: string, lessonId: number];
type MetadataRow = Pick<SyncMetadata, 'table_name' | 'synced_at' | 'user_id'>;

/**
 * Application IndexedDB wrapper built on Dexie.
 *
 * Declares the concrete tables used by the app and their schema.
 * Each table maps to a model class under `database/models` and is exposed
 * as an `EntityTable` for typed access throughout the frontend code.
 */
export default class AppDB extends Dexie {
  levels!: EntityTable<Levels, 'id'>;
  notes!: EntityTable<Notes, 'id'>;
  user_items!: Table<UserItem, UserItemKey, UserItemLocal>;
  audio_records!: EntityTable<AudioRecord, 'filename'>;
  audio_metadata!: EntityTable<AudioMetadata, 'archive_name'>;
  metadata!: Table<SyncMetadata, MetadataKey, MetadataRow>;
  user_lessons!: Table<UserLesson, UserLessonKey, UserLessonType>;
  groups!: EntityTable<GroupType, 'id'>;
  group_items!: EntityTable<GroupItemType, 'id'>;
  group_relations!: EntityTable<GroupRelationType, 'id'>;

  constructor() {
    super(config.database.dbName);

    this.version(1).stores({
      levels: 'id, sort_order',
      notes: 'id',
      user_items: USER_ITEMS_SCHEMA,
      audio_records: 'filename',
      audio_metadata: 'archive_name',
      metadata: '[table_name+user_id]',
      user_lessons: '[user_id+id]',
      groups: 'id, type, sort_order, updated_at',
      group_items: 'id, &[group_id+item_id], group_id, item_id, [group_id+sort_order], updated_at',
      group_relations: 'id, &[parent_group_id+child_group_id], parent_group_id, child_group_id, [parent_group_id+relation_type+sort_order], updated_at',
    });
  }
}
