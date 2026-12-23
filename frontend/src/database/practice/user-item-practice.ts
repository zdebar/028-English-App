import config from '@/config/config';
import type { ReviewDirection } from '@/types/practice.types';
import type { CurriculumSortPath, PracticeOutcome, UserItemLocal } from '@/types/user-item.types';

const NULL_DATE = config.database.nullReplacementDate;

/** Calculates the next SRS review timestamp for a progress level. */
export function getNextAt(progress: number): string {
  const interval = config.srs.intervals[progress];
  if (interval == null) return NULL_DATE;

  const randomFactor = 1 + config.srs.randomness * (getRandomUnitInterval() * 2 - 1);
  const randomizedInterval = Math.round(interval * randomFactor);
  return new Date(Date.now() + randomizedInterval * 1000).toISOString();
}

export function isReviewDirectionEnabled(item: UserItemLocal, direction: ReviewDirection): boolean {
  if (direction === 'source_to_target') return item.is_source_to_target_enabled;
  return item.is_target_to_source_enabled;
}

export function isInitialTrainingSkipped(
  item: Pick<UserItemLocal, 'started_at' | 'mastered_at_source_to_target'>,
): boolean {
  return item.started_at === NULL_DATE && (item.mastered_at_source_to_target ?? NULL_DATE) !== NULL_DATE;
}

export function applyPracticeProgress(
  item: UserItemLocal,
  outcome: PracticeOutcome,
  dateTime: string,
  options: Readonly<{ initialTraining?: boolean; direction?: ReviewDirection }> = {},
): UserItemLocal {
  if (options.initialTraining === true) return applyInitialTrainingProgress(item, outcome, dateTime);
  return applyReviewProgress(item, outcome, dateTime, options.direction ?? 'source_to_target');
}

export function compareCurriculumPaths(left: CurriculumSortPath, right: CurriculumSortPath): number {
  for (let index = 0; index < left.length; index += 1) {
    const difference = left[index] - right[index];
    if (difference !== 0) return difference;
  }
  return 0;
}

function applyInitialTrainingProgress(
  item: UserItemLocal,
  outcome: PracticeOutcome,
  dateTime: string,
): UserItemLocal {
  const changes: Partial<UserItemLocal> = {
    ...item,
    started_at: getStartedAt(item, dateTime),
    updated_at: dateTime,
  };

  if (outcome === 'skip') {
    setMastered(changes, dateTime);
  } else {
    initializeProgress(changes);
  }

  changes.progress_target_to_source = changes.progress_source_to_target;
  changes.next_at_target_to_source = changes.next_at_source_to_target;
  changes.mastered_at_target_to_source = changes.mastered_at_source_to_target;
  return { ...item, ...changes };
}

function applyReviewProgress(
  item: UserItemLocal,
  outcome: PracticeOutcome,
  dateTime: string,
  direction: ReviewDirection,
): UserItemLocal {
  const currentProgress = direction === 'source_to_target' ? item.progress_source_to_target : item.progress_target_to_source;
  const changes: Partial<UserItemLocal> = {
    ...item,
    started_at: getStartedAt(item, dateTime),
    updated_at: dateTime,
  };

  if (outcome === 'skip') {
    setMastered(changes, dateTime, currentProgress, direction);
  } else {
    const progressDelta = getReviewProgressDelta(outcome);
    setProgress(changes, item, Math.max(0, currentProgress + progressDelta), dateTime, direction);
  }
  return { ...item, ...changes };
}

function getReviewProgressDelta(outcome: PracticeOutcome): number {
  if (outcome === 'repeat' || outcome === 'incorrect') return config.srs.ratingProgressDelta.repeat;
  if (outcome === 'easy') return config.srs.ratingProgressDelta.easy;
  return config.srs.ratingProgressDelta.known;
}

function getStartedAt(item: UserItemLocal, dateTime: string): string {
  return item.started_at === NULL_DATE ? dateTime : item.started_at;
}

function setProgress(
  target: Partial<UserItemLocal>,
  original: UserItemLocal,
  progress: number,
  dateTime: string,
  direction: ReviewDirection,
): void {
  const currentMasteredAt = direction === 'source_to_target'
    ? original.mastered_at_source_to_target
    : original.mastered_at_target_to_source;
  const masteredAt = resolveMasteredAt(progress, currentMasteredAt, dateTime);

  if (direction === 'source_to_target') {
    target.progress_source_to_target = progress;
    target.next_at_source_to_target = getNextAtForMastery(getNextAt(progress), masteredAt);
    target.mastered_at_source_to_target = masteredAt;
    return;
  }
  target.progress_target_to_source = progress;
  target.next_at_target_to_source = getNextAtForMastery(getNextAt(progress), masteredAt);
  target.mastered_at_target_to_source = masteredAt;
}

function initializeProgress(target: Partial<UserItemLocal>): void {
  const initialProgress = config.srs.initialTrainingProgress;
  target.progress_source_to_target = initialProgress;
  target.next_at_source_to_target = getNextAt(initialProgress);
  target.mastered_at_source_to_target = NULL_DATE;
}

function setMastered(
  target: Partial<UserItemLocal>,
  dateTime: string,
  progress = 0,
  direction: ReviewDirection = 'source_to_target',
): void {
  if (direction === 'source_to_target') {
    target.progress_source_to_target = progress;
    target.next_at_source_to_target = NULL_DATE;
    target.mastered_at_source_to_target = dateTime;
    return;
  }
  target.progress_target_to_source = progress;
  target.next_at_target_to_source = NULL_DATE;
  target.mastered_at_target_to_source = dateTime;
}

function getNextAtForMastery(nextAt: string, masteredAt: string): string {
  return masteredAt !== NULL_DATE ? NULL_DATE : nextAt;
}

function resolveMasteredAt(progress: number, currentMasteredAt: string, dateTime: string): string {
  if (progress < config.srs.intervals.length) return currentMasteredAt;
  if (currentMasteredAt !== NULL_DATE) return currentMasteredAt;
  return dateTime;
}

function getRandomUnitInterval(): number {
  const randomValues = new Uint32Array(1);
  globalThis.crypto.getRandomValues(randomValues);
  return randomValues[0] / 2 ** 32;
}
