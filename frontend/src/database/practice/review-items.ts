import config from '@/config/config';
import type { ReviewDirection, ReviewKind } from '@/types/practice.types';
import type { UserItemLocal } from '@/types/user-item.types';

const NULL_DATE = config.database.nullReplacementDate;

export function isReviewItemCandidate(item: UserItemLocal, reviewKind: ReviewKind, direction: ReviewDirection = 'source_to_target'): boolean {
  return isActiveItem(item) &&
    isDirectionEnabled(item, direction) &&
    isDirectionUnmastered(item, direction) &&
    isProgressSchedulable(item, direction) &&
    matchesReviewKind(item, reviewKind);
}

function isActiveItem(item: UserItemLocal): boolean {
  return item.deleted_at === NULL_DATE && item.started_at !== NULL_DATE;
}

function isDirectionEnabled(item: UserItemLocal, direction: ReviewDirection): boolean {
  if (direction === 'source_to_target') return item.is_source_to_target_enabled !== false;
  return item.is_target_to_source_enabled !== false;
}

function isDirectionUnmastered(item: UserItemLocal, direction: ReviewDirection): boolean {
  if (direction === 'source_to_target') return item.mastered_at_source_to_target === NULL_DATE;
  return item.mastered_at_target_to_source === NULL_DATE;
}

function isProgressSchedulable(item: UserItemLocal, direction: ReviewDirection): boolean {
  if (direction === 'source_to_target') {
    return item.next_at_source_to_target !== NULL_DATE || item.progress_source_to_target === 0;
  }
  return item.next_at_target_to_source !== NULL_DATE || item.progress_target_to_source === 0;
}

function matchesReviewKind(item: UserItemLocal, reviewKind: ReviewKind): boolean {
  if (reviewKind === 'vocabulary') return item.is_vocabulary === 1;
  return item.is_vocabulary === 0;
}

export function isReviewItemDue(item: UserItemLocal, nowIso: string, direction: ReviewDirection = 'source_to_target'): boolean {
  return isReviewItemReadyAt(item, nowIso, direction);
}

export function isReviewItemReadyAt(item: UserItemLocal, nowIso: string, direction: ReviewDirection = 'source_to_target'): boolean {
  const nextAt = direction === 'source_to_target' ? item.next_at_source_to_target : item.next_at_target_to_source;
  const progress = direction === 'source_to_target' ? item.progress_source_to_target : item.progress_target_to_source;
  if (nextAt === NULL_DATE) {
    return progress === 0;
  }

  return (
    nextAt <= nowIso &&
    Number.isFinite(Date.parse(nextAt))
  );
}

export function isReviewItemFuture(item: UserItemLocal, nowIso: string, direction: ReviewDirection = 'source_to_target'): boolean {
  const nextAt = direction === 'source_to_target' ? item.next_at_source_to_target : item.next_at_target_to_source;
  return (
    nextAt !== NULL_DATE &&
    nextAt > nowIso &&
    Number.isFinite(Date.parse(nextAt))
  );
}
