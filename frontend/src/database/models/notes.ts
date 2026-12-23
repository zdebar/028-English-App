import { db } from '@/database/models/db';
import { type NoteType } from '@/types/generic.types';
import { TableName } from '@/types/table.types';
import Dexie from 'dexie';
import SyncEntityModel from './sync-entity-model';

/**
 * Shared note lookup model.
 *
 * Notes are synced through the inherited `syncFromRemote` method. Lookups are
 * resolved from the current data package.
 */
export default class Notes extends SyncEntityModel implements NoteType {
  id!: number;
  language_id!: number;
  name!: string;
  note!: string;
  sort_order!: number | null;
  updated_at!: string;
  deleted_at!: string | null;

  static override readonly syncTable = db.notes as Dexie.Table<NoteType, number>;
  static override readonly syncTableName = TableName.Notes;
  static override readonly syncEntityName = 'notes';
  static override readonly syncSelect = 'id, language_id, name, note, sort_order, updated_at, deleted_at';
}
