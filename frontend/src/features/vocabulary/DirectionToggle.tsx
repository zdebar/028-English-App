import StyledButton from '@/components/UI/buttons/StyledButton';
import { TEXTS } from '@/locales/cs';
import type { DisplayField } from './vocabulary.utils';
import { useLanguageStore } from '@/features/languages/use-language-store';

type DirectionToggleProps = Readonly<{
  value: DisplayField;
  onChange: (value: DisplayField) => void;
  className?: string;
}>;

export default function DirectionToggle({
  value,
  onChange,
  className = '',
}: DirectionToggleProps) {
  const isCzech = value === 'czech';
  const targetLanguageName = useLanguageStore((state) =>
    state.languages.find((language) => language.language_id === state.activeLanguageId)?.name ??
    TEXTS.vocabularyTargetLanguageOption,
  );
  const currentLabel = isCzech ? TEXTS.vocabularyCzechOption : targetLanguageName;
  const accessibleLabel = `${TEXTS.translationDirection}: ${currentLabel}`;

  return (
    <div className={`border-none text-center ${className}`}>
      <StyledButton
        name="direction"
        type="button"
        title={accessibleLabel}
        aria-label={accessibleLabel}
        onClick={() => onChange(isCzech ? 'target_text' : 'czech')}
        className="h-full"
      >
        {currentLabel}
      </StyledButton>
    </div>
  );
}
