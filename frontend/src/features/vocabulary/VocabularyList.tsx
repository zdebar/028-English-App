import config from '@/config/config';
import { ARIA_TEXTS, TEXTS } from '@/locales/cs';
import DirectionToggle from '@/features/vocabulary/DirectionToggle';
import type { DisplayField } from '@/features/vocabulary/vocabulary.utils';
import type { UserItemLocal } from '@/types/user-item.types';
import CancelIcon from '@/components/UI/icons/CancelIcon';
import { CardHeader } from '@/components/UI/CardHeader';
import CardHeaderTitle from '@/components/UI/CardHeaderTitle';
import BilingualItemButton from '@/components/UI/buttons/BilingualItemButton';
import { DataState } from '@/components/UI/DataState';
import Card from '@/components/UI/Card';

type VocabularyListProps = Readonly<{
  filteredWords: UserItemLocal[];
  loading: boolean;
  visibleCount: number;
  displayField: DisplayField;
  searchTerm: string;
  setSearchTerm: (val: string) => void;
  setDisplayField: (val: DisplayField) => void;
  setVisibleCount: (val: number) => void;
  onSelect: (index: number) => void;
  onClose: () => void;
}>;

/**
 * VocabularyList component
 *
 * @param filteredWords - Array of vocabulary items to display.
 * @param visibleCount - Number of items currently visible.
 * @param displayField - Field to display ('czech' or 'target_text').
 * @param searchTerm - Current search input value.
 * @param setSearchTerm - Function to update the search term.
 * @param setDisplayField - Function to change the displayed field.
 * @param setVisibleCount - Function to update the number of visible items.
 * @param onSelect - Callback when a word is selected.
 * @param onClose - Callback to close the list view.
 * @returns The vocabulary list UI.
 */
export default function VocabularyList({
  filteredWords,
  loading,
  visibleCount,
  displayField,
  searchTerm,
  setSearchTerm,
  setDisplayField,
  setVisibleCount,
  onSelect,
  onClose,
}: VocabularyListProps) {
  const visibleItems = filteredWords.slice(0, visibleCount);
  const remainingCount = filteredWords.length - visibleCount;
  const hasWords = filteredWords.length > 0;

  return (
    <Card>
      <div className="flex flex-col gap-1">
        <CardHeader onClose={onClose}>
          <CardHeaderTitle>{TEXTS.vocabularyOverview}</CardHeaderTitle>
        </CardHeader>
        <DirectionToggle
          value={displayField}
          onChange={setDisplayField}
          className="h-button flex grow items-center border border-dashed"
        />
      </div>
      <div className="relative w-full py-1">
        <label htmlFor="vocabulary-search" className="sr-only">
          {TEXTS.enterPrompt}
        </label>
        <input
          id="vocabulary-search"
          name="vocabulary-search"
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder={TEXTS.enterPrompt}
          spellCheck={false}
          maxLength={32}
          className="h-input color-base w-full border border-dashed pr-8 pl-4 focus:outline-none"
        />
        {searchTerm && (
          <button
            type="button"
            className="hover:dark:bg-button-dark hover:bg-button-light absolute top-1/2 right-1 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-transparent"
            aria-label={ARIA_TEXTS.clearSearch}
            onClick={() => setSearchTerm('')}
          >
            <CancelIcon size={16} />
          </button>
        )}
      </div>
      <DataState loading={loading} hasData={hasWords} noDataMessage={TEXTS.noStartedVocabulary}>
        <div className="flex flex-col gap-1">
          {visibleItems.map((item, index) => (
            <BilingualItemButton
              key={item.item_id}
              item={item}
              leadingLanguage={displayField}
              onClick={() => onSelect(index)}
            />
          ))}
        </div>
        {remainingCount > 0 && (
          <button
            type="button"
            onClick={() => setVisibleCount(visibleCount + config.vocabulary.itemsPerBatch)}
            className="mt-2 w-full text-center font-bold hover:underline"
          >
            ... {TEXTS.more}
          </button>
        )}
      </DataState>
    </Card>
  );
}
