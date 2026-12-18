import { TEXTS } from '@/locales/cs';
import type { UserItemLocal } from '@/types/user-item.types';
import type { JSX } from 'react';
import { ListButton } from './ListButton';

type BilingualItemButtonProps = Readonly<{
  item: Pick<UserItemLocal, 'czech' | 'english' | 'pronunciation'>;
  onClick: () => void | Promise<void>;
  disabled?: boolean;
  className?: string;
  leadingLanguage?: 'czech' | 'english';
  showPronunciation?: boolean;
  forceSingleLine?: boolean;
  hideCzechOnNarrow?: boolean;
  title?: string;
}>;

/** A shared responsive Czech/English item row used by all item lists. */
export default function BilingualItemButton({
  item,
  onClick,
  disabled = false,
  className = '',
  leadingLanguage = 'czech',
  showPronunciation = false,
  forceSingleLine = false,
  hideCzechOnNarrow = false,
  title: customTitle,
}: BilingualItemButtonProps): JSX.Element {
  const title = customTitle ?? getItemTitle(item);
  const canStackLanguages = shouldStackLanguages(showPronunciation, forceSingleLine);
  const stackedLanguageClassName = canStackLanguages
    ? 'bilingual-item-narrow:flex-none bilingual-item-narrow:w-full'
    : '';
  const czechText = (
    <span key="czech" className={getCzechTextClassName(hideCzechOnNarrow, stackedLanguageClassName)}>
      {item.czech}
    </span>
  );
  const englishText = (
    <span
      key="english"
      className={`min-w-0 flex-1 overflow-hidden text-left font-bold text-ellipsis whitespace-nowrap ${stackedLanguageClassName}`.trim()}
    >
      {item.english}
    </span>
  );
  const languageTexts = getLanguageTexts(leadingLanguage, czechText, englishText);

  return (
    <ListButton
      flexibleHeight
      className={`@container/bilingual-item px-4 py-2 ${className}`}
      title={title}
      disabled={disabled}
      onClick={() => void onClick()}
    >
      <div
        className={`flex w-full gap-3 overflow-hidden ${canStackLanguages ? 'bilingual-item-narrow:flex-col bilingual-item-narrow:gap-1' : ''}`}
      >
        {languageTexts}
        {getPronunciationText(showPronunciation, item.pronunciation)}
      </div>
    </ListButton>
  );
}

function getCzechTextClassName(
  hideCzechOnNarrow: boolean,
  stackedLanguageClassName: string,
): string {
  const narrowRowClass = hideCzechOnNarrow ? 'pronunciation-list-narrow:hidden' : '';
  return `min-w-0 flex-1 overflow-hidden text-left text-ellipsis whitespace-nowrap ${stackedLanguageClassName} ${narrowRowClass}`.trim();
}

function getPronunciationTitle(pronunciation: string): string {
  if (!pronunciation) return '';
  return TEXTS.pronunciationTitle(pronunciation);
}

function getItemTitle(item: BilingualItemButtonProps['item']): string {
  return [
    `${TEXTS.czech}: ${item.czech}`,
    `${TEXTS.english}: ${item.english}`,
    getPronunciationTitle(item.pronunciation),
  ]
    .filter(Boolean)
    .join('\n');
}

function getLanguageTexts(
  leadingLanguage: 'czech' | 'english',
  czechText: JSX.Element,
  englishText: JSX.Element,
): JSX.Element[] {
  if (leadingLanguage === 'english') return [englishText, czechText];
  return [czechText, englishText];
}

function shouldStackLanguages(showPronunciation: boolean, forceSingleLine: boolean): boolean {
  return !showPronunciation && !forceSingleLine;
}

function getPronunciationText(
  showPronunciation: boolean,
  pronunciation: string,
): JSX.Element | null {
  if (!showPronunciation || !pronunciation) return null;
  return (
    <span className="min-w-0 flex-1 overflow-hidden text-left text-ellipsis whitespace-nowrap">
      {pronunciation}
    </span>
  );
}

