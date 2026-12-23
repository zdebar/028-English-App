import type { UserItemLocal } from '@/types/user-item.types';
import type { ReviewDirection } from '@/types/practice.types';
import {
  getEnabledReviewDirections,
  getReviewDirectionCodeLabel,
} from './review-directions.utils';
import DirectionResetButton from './DirectionResetButton';
import { TEXTS } from '@/locales/cs';
import type { JSX } from 'react';
import { useLanguageStore } from '@/features/languages/use-language-store';

type DirectionResetButtonsProps = Readonly<{
  items: readonly UserItemLocal[];
  onReset?: (direction: ReviewDirection) => Promise<void>;
  modalTitle: string;
  className?: string;
}>;

/** Displays reset actions for review directions enabled by at least one item. */
export default function DirectionResetButtons({
  items,
  onReset,
  modalTitle,
  className = '',
}: DirectionResetButtonsProps): JSX.Element | null {
  const targetLanguageCode = useLanguageStore((state) =>
    state.languages.find((language) => language.language_id === state.activeLanguageId)?.language_code ?? 'en',
  );
  if (!onReset) return null;

  const directions = getEnabledReviewDirections(items);
  if (directions.length === 0) return null;

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      {directions.map((direction) => (
        <DirectionResetButton
          key={direction}
          direction={direction}
          label={`${TEXTS.restartProgress}: ${getReviewDirectionCodeLabel(direction, targetLanguageCode)}`}
          modalTitle={modalTitle}
          modalText={TEXTS.restartDirectionProgressDescription}
          onReset={onReset}
        />
      ))}
    </div>
  );
}
