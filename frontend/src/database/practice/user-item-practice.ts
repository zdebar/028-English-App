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
  if (direction === 'cz_to_en') return item.is_cz_to_en_enabled;
  return item.is_en_to_cz_enabled;
}

export function isInitialTrainingSkipped(
  item: Pick<UserItemLocal, 'started_at' | 'mastered_at_cz_to_en'>,
): boolean {
  return item.started_at === NULL_DATE && (item.mastered_at_cz_to_en ?? NULL_DATE) !== NULL_DATE;
}

export function applyPracticeProgress(
  item: UserItemLocal,
  outcome: PracticeOutcome,
  dateTime: string,
  options: Readonly<{ initialTraining?: boolean; direction?: ReviewDirection }> = {},
): UserItemLocal {
  if (options.initialTraining === true) return applyInitialTrainingProgress(item, outcome, dateTime);
  return applyReviewProgress(item, outcome, dateTime, options.direction ?? 'cz_to_en');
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

  changes.progress_en_to_cz = changes.progress_cz_to_en;
  changes.next_at_en_to_cz = changes.next_at_cz_to_en;
  changes.mastered_at_en_to_cz = changes.mastered_at_cz_to_en;
  return { ...item, ...changes };
}

function applyReviewProgress(
  item: UserItemLocal,
  outcome: PracticeOutcome,
  dateTime: string,
  direction: ReviewDirection,
): UserItemLocal {
  const currentProgress = direction === 'cz_to_en' ? item.progress_cz_to_en : item.progress_en_to_cz;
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
  const currentMasteredAt = direction === 'cz_to_en'
    ? original.mastered_at_cz_to_en
    : original.mastered_at_en_to_cz;
  const masteredAt = resolveMasteredAt(progress, currentMasteredAt, dateTime);

  if (direction === 'cz_to_en') {
    target.progress_cz_to_en = progress;
    target.next_at_cz_to_en = getNextAtForMastery(getNextAt(progress), masteredAt);
    target.mastered_at_cz_to_en = masteredAt;
    return;
  }
  target.progress_en_to_cz = progress;
  target.next_at_en_to_cz = getNextAtForMastery(getNextAt(progress), masteredAt);
  target.mastered_at_en_to_cz = masteredAt;
}

function initializeProgress(target: Partial<UserItemLocal>): void {
  const initialProgress = config.srs.initialTrainingProgress;
  target.progress_cz_to_en = initialProgress;
  target.next_at_cz_to_en = getNextAt(initialProgress);
  target.mastered_at_cz_to_en = NULL_DATE;
}

function setMastered(
  target: Partial<UserItemLocal>,
  dateTime: string,
  progress = 0,
  direction: ReviewDirection = 'cz_to_en',
): void {
  if (direction === 'cz_to_en') {
    target.progress_cz_to_en = progress;
    target.next_at_cz_to_en = NULL_DATE;
    target.mastered_at_cz_to_en = dateTime;
    return;
  }
  target.progress_en_to_cz = progress;
  target.next_at_en_to_cz = NULL_DATE;
  target.mastered_at_en_to_cz = dateTime;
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
