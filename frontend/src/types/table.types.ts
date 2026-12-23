export const TableName = {
  Groups: 'groups',
  GroupItems: 'group_items',
  GroupRelations: 'group_relations',
  UserItems: 'user_items',
  UserLessons: 'user_lessons',
  UserLanguages: 'user_languages',
  Levels: 'levels',
  Notes: 'notes',
} as const;

export interface SyncEntityType {
  id: number;
  name: string;
  note: string | null;
  sort_order: number;
  deleted_at: string | null;
}

export type GroupTypeName = 'topic' | 'grammar' | 'sound' | 'pronunciation';

export type SoundClass = 'vowel' | 'consonant';

export type SoundCategory =
  | 'short_vowel'
  | 'long_vowel'
  | 'diphthong'
  | 'voiceless_consonant'
  | 'voiced_consonant'
  | 'other_consonant';

export interface GroupType extends SyncEntityType {
  language_id: number;
  type: GroupTypeName;
  updated_at: string;
  sound_class: SoundClass | null;
  sound_category: SoundCategory | null;
}

export interface GroupItemType {
  id: number;
  language_id: number;
  group_id: number;
  item_id: number;
  sort_order: number;
  updated_at: string;
  deleted_at: string | null;
}

export interface GroupRelationType {
  id: number;
  language_id: number;
  parent_group_id: number;
  child_group_id: number;
  relation_type: 'hierarchy' | 'detail' | 'contrast';
  sort_order: number;
  updated_at: string;
  deleted_at: string | null;
}

export type TableName = (typeof TableName)[keyof typeof TableName];
