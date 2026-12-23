import { useEffect } from 'react';
import { reportError } from '@/features/logging/logging-handler';
import { useAuthStore } from '@/features/auth/use-auth-store';
import { useLanguageStore } from './use-language-store';

type ActiveLanguage = Readonly<{
  languageId: number | null;
  languageCode: string | null;
}>;

/** Initializes the authenticated user's language state and exposes its active scope. */
export function useActiveLanguage(): ActiveLanguage {
  const userId = useAuthStore((state) => state.userId);
  const languageId = useLanguageStore((state) =>
    state.userId === userId ? state.activeLanguageId : null,
  );
  const languageCode = useLanguageStore((state) => {
    if (state.userId !== userId) return null;
    return state.languages.find((language) => language.language_id === state.activeLanguageId)
      ?.language_code ?? null;
  });

  useEffect(() => {
    void useLanguageStore.getState().initialize(userId).catch((error: unknown) => {
      reportError('Failed to initialize available languages', error);
    });
  }, [userId]);

  return { languageId, languageCode };
}
