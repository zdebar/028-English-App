import type { GroupType } from './table.types';
import type { NoteType } from './generic.types';
import type { ReviewDirection } from './practice.types';

export type PracticeOutcome = 'correct' | 'incorrect' | 'skip' | 'repeat' | 'known' | 'easy';

export type CurriculumSortPath = readonly [
  levelSortOrder: number,
  lessonSortOrder: number,
  itemSortOrder: number,
];

export interface UserItemBase {
  user_id: string;
  item_id: number;
  language_id: number;
  czech: string;
  czech_description: string | null;
  target_text: string;
  pronunciation: string;
  audio: string | null;
  sort_order: number;
  progress_source_to_target: number;
  progress_target_to_source: number;
  is_source_to_target_enabled: boolean;
  is_target_to_source_enabled: boolean;
  note_id: number | null;
  lesson_id: number;
  updated_at: string;
}

export interface UserItemLocal extends UserItemBase {
  /** Set only on transient practice entries to identify the active review direction. */
  review_direction?: ReviewDirection;
  is_vocabulary: 0 | 1;
  started_at: string;
  deleted_at: string;
  next_at_source_to_target: string;
  mastered_at_source_to_target: string;
  next_at_target_to_source: string;
  mastered_at_target_to_source: string;
  curriculum_sort_path: CurriculumSortPath;
}

export type PracticeDeckItem = UserItemLocal;

export type ResolvedPracticeEntry<T extends UserItemLocal> = Readonly<{
  item: T;
  note: NoteType | null;
  grammar: (GroupType & { items: UserItemLocal[] }) | null;
}>;

export type PracticeDeckEntry = ResolvedPracticeEntry<PracticeDeckItem>;
