import Dexie from 'dexie';
import { db } from '@/database/models/db';
import type { GroupType as GroupRow, GroupTypeName } from '@/types/table.types';
import SyncEntityModel from './sync-entity-model';

/** IndexedDB model and queries for curriculum groups. */
export default class Groups extends SyncEntityModel implements GroupRow {
  id!: number;
  language_id!: number;
  type!: GroupTypeName;
  sound_class!: GroupRow['sound_class'];
  sound_category!: GroupRow['sound_category'];
  name!: string;
  note!: string | null;
  sort_order!: number;
  updated_at!: string;
  deleted_at!: string | null;

  static override readonly syncTable = db.groups as Dexie.Table<GroupRow, number>;
  static override readonly syncTableName = 'groups';
  static override readonly syncEntityName = 'groups';
  static override readonly syncSelect =
    'id, language_id, type, name, note, sort_order, sound_class, sound_category, updated_at, deleted_at';
}
