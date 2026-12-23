export interface SyncEntityType {
  id: number;
  name: string;
  note: string | null;
  sort_order: number;
  deleted_at: string | null;
}

export interface LessonType extends SyncEntityType {
  language_id: number;
  level_id: number;
  group_id: number | null;
}
export interface LevelType extends SyncEntityType {}

export interface NoteType extends Omit<SyncEntityType, 'sort_order'> {
  language_id: number;
  note: string;
  sort_order: number | null;
  updated_at: string;
}

export interface ProgressCountsType {
  startedCount: number;
  initiatedCount: number;
  startedTodayCount: number;
  totalCount: number;
}

export interface LessonOverviewType extends LessonType, ProgressCountsType {
  isCompleted: boolean;
}

export interface LevelOverviewType extends LevelType, ProgressCountsType {
  lessons: LessonOverviewType[];
}

export interface UserLessonType extends LessonType {
  user_id: string;
  started_at: string;
  completed_at: string | null;
  updated_at: string;
}

export interface UserLanguageType {
  user_id: string;
  language_id: number;
  language_code: string;
  name: string;
  sort_order: number;
  started_at: string | null;
  started: boolean;
  updated_at: string;
}
