import { TEXTS } from '@/locales/cs';
import type { UserItemLocal } from '@/types/user-item.types';
import type { JSX } from 'react';
import { ListButton } from './ListButton';
import { useLanguageStore } from '@/features/languages/use-language-store';

type BilingualItemButtonProps = Readonly<{
  item: Pick<UserItemLocal, 'czech' | 'target_text' | 'pronunciation'>;
  onClick: () => void | Promise<void>;
  disabled?: boolean;
  className?: string;
  leadingLanguage?: 'czech' | 'target_text';
  showPronunciation?: boolean;
  forceSingleLine?: boolean;
  hideCzechOnNarrow?: boolean;
  title?: string;
}>;

/** A shared responsive Czech/target-language item row used by all item lists. */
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
  const targetLanguageName = useLanguageStore((state) =>
    state.languages.find((language) => language.language_id === state.activeLanguageId)?.name ??
    TEXTS.vocabularyTargetLanguageOption,
  );
  const targetLanguageCode = useLanguageStore((state) =>
    state.languages.find((language) => language.language_id === state.activeLanguageId)?.language_code ?? 'en',
  );
  const title = customTitle ?? getItemTitle(item, targetLanguageName);
  const canStackLanguages = shouldStackLanguages(showPronunciation, forceSingleLine);
  const stackedLanguageClassName = canStackLanguages
    ? 'bilingual-item-narrow:flex-none bilingual-item-narrow:w-full'
    : '';
  const czechText = (
    <span key="czech" className={getCzechTextClassName(hideCzechOnNarrow, stackedLanguageClassName)}>
      {item.czech}
    </span>
  );
  const targetText = (
    <span
      key="target"
      lang={targetLanguageCode}
      className={`min-w-0 flex-1 overflow-hidden text-left font-bold text-ellipsis whitespace-nowrap ${stackedLanguageClassName}`.trim()}
    >
      {item.target_text}
    </span>
  );
  const languageTexts = getLanguageTexts(leadingLanguage, czechText, targetText);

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

function getItemTitle(item: BilingualItemButtonProps['item'], targetLanguageName: string): string {
  return [
    `${TEXTS.czech}: ${item.czech}`,
    `${targetLanguageName}: ${item.target_text}`,
    getPronunciationTitle(item.pronunciation),
  ]
    .filter(Boolean)
    .join('\n');
}

function getLanguageTexts(
  leadingLanguage: 'czech' | 'target_text',
  czechText: JSX.Element,
  targetText: JSX.Element,
): JSX.Element[] {
  if (leadingLanguage === 'target_text') return [targetText, czechText];
  return [czechText, targetText];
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

