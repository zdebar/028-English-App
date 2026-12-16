import type { UserItemLocal } from '@/types/user-item.types';
import type { ReviewDirection } from '@/types/practice.types';
import { getEnabledReviewDirections } from './review-directions.utils';
import DirectionResetButton from './DirectionResetButton';
import { TEXTS } from '@/locales/cs';
import type { JSX } from 'react';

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
  if (!onReset) return null;

  const directions = getEnabledReviewDirections(items);
  if (directions.length === 0) return null;

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      {directions.map((direction) => (
        <DirectionResetButton
          key={direction}
          direction={direction}
          label={getDirectionResetLabel(direction)}
          modalTitle={modalTitle}
          modalText={TEXTS.restartDirectionProgressDescription}
          onReset={onReset}
        />
      ))}
    </div>
  );
}

function getDirectionResetLabel(direction: ReviewDirection): string {
  return direction === 'cz_to_en' ? TEXTS.restartProgressCzToEn : TEXTS.restartProgressEnToCz;
}
