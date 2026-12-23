import { useState, type ChangeEvent, type JSX } from 'react';
import { useAuthStore } from '@/features/auth/use-auth-store';
import { Modal } from '@/features/modal/Modal';
import { TEXTS } from '@/locales/cs';
import UserLanguage from '@/database/models/user-languages';
import { useLanguageStore } from './use-language-store';
import type { UserLanguageType } from '@/types/generic.types';

export default function LanguageSelector(): JSX.Element {
  const userId = useAuthStore((state) => state.userId);
  const languages = useLanguageStore((state) => state.userId === userId ? state.languages : []);
  const activeLanguageId = useLanguageStore((state) => state.userId === userId ? state.activeLanguageId : null);
  const selectLanguage = useLanguageStore((state) => state.selectLanguage);
  const setStartedLanguage = useLanguageStore((state) => state.setStartedLanguage);
  const [pendingLanguage, setPendingLanguage] = useState<UserLanguageType | null>(null);

  const handleChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const languageId = Number(event.currentTarget.value);
    const language = languages.find((row) => row.language_id === languageId);
    if (!language) return;
    if (language.started) {
      selectLanguage(language);
      return;
    }
    setPendingLanguage(language);
  };

  const confirmStart = async () => {
    if (!userId || !pendingLanguage) return;
    const language = await UserLanguage.startForUser(userId, pendingLanguage.language_id);
    setStartedLanguage(language);
    setPendingLanguage(null);
  };

  return (
    <>
      <label className="flex flex-col gap-1 px-4">
        <span className="text-center text-sm font-bold">{TEXTS.learningLanguage}</span>
        <select
          aria-label={TEXTS.learningLanguage}
          className="h-input color-base rounded-sm border border-current bg-transparent px-3"
          value={activeLanguageId ?? ''}
          onChange={handleChange}
        >
          <option value="">{TEXTS.chooseLanguage}</option>
          {languages.map((language) => (
            <option key={language.language_id} value={language.language_id}>
              {language.name}
            </option>
          ))}
        </select>
      </label>
      {pendingLanguage && (
        <Modal
          ariaLabel={TEXTS.startLanguageTitle}
          onClose={() => setPendingLanguage(null)}
          onConfirm={confirmStart}
        >
          <h2>{TEXTS.startLanguageTitle}</h2>
          <p>{TEXTS.startLanguagePrompt(pendingLanguage.name)}</p>
        </Modal>
      )}
    </>
  );
}
