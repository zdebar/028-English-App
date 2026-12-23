import type { ReviewDirection } from '@/types/practice.types';
import type { UserItemLocal } from '@/types/user-item.types';

type DirectionSettings = Pick<UserItemLocal, 'is_source_to_target_enabled' | 'is_target_to_source_enabled'>;

/** Lists the directions available on at least one item. */
export function getEnabledReviewDirections(
  items: readonly DirectionSettings[],
): readonly ReviewDirection[] {
  const directions: readonly ReviewDirection[] = ['source_to_target', 'target_to_source'];
  return directions.filter((direction) =>
    items.some((item) => isDirectionEnabled(item, direction)),
  );
}

export function isDirectionEnabled(
  item: DirectionSettings,
  direction: ReviewDirection,
): boolean {
  if (direction === 'source_to_target') return item.is_source_to_target_enabled !== false;
  return item.is_target_to_source_enabled !== false;
}

/** Returns the visible source and target codes for one review direction. */
export function getReviewDirectionLanguageCodes(
  direction: ReviewDirection,
  targetLanguageCode: string,
): readonly [sourceCode: string, targetCode: string] {
  const targetCode = targetLanguageCode.toLocaleUpperCase('en');
  if (direction === 'source_to_target') return ['CZ', targetCode];
  return [targetCode, 'CZ'];
}

/** Formats a review direction as short language codes. */
export function getReviewDirectionCodeLabel(
  direction: ReviewDirection,
  targetLanguageCode: string,
): string {
  return getReviewDirectionLanguageCodes(direction, targetLanguageCode).join(' > ');
}
