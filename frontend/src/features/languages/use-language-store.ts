import { create } from 'zustand';
import UserLanguage from '@/database/models/user-languages';
import { db } from '@/database/models/db';
import type { UserLanguageType } from '@/types/generic.types';
import { setActiveLanguageScope } from './active-language-scope';

const ACTIVE_LANGUAGE_KEY_PREFIX = 'active-language-v1:';

type LanguageStore = Readonly<{
  userId: string | null;
  languages: readonly UserLanguageType[];
  activeLanguageId: number | null;
  loading: boolean;
  error: Error | null;
  initialize: (userId: string | null) => Promise<void>;
  selectLanguage: (language: UserLanguageType) => void;
  setStartedLanguage: (language: UserLanguageType) => void;
}>;

export const useLanguageStore = create<LanguageStore>((set, get) => ({
  userId: null,
  languages: [],
  activeLanguageId: null,
  loading: false,
  error: null,

  initialize: async (userId) => {
    if (!userId) {
      const previousUserId = get().userId;
      if (previousUserId) setActiveLanguageScope(previousUserId, null);
      set({ userId: null, languages: [], activeLanguageId: null, loading: false, error: null });
      return;
    }
    if (get().userId === userId && get().loading) return;

    setActiveLanguageScope(userId, null);
    set({ userId, languages: [], activeLanguageId: null, loading: true, error: null });
    try {
      const cachedRows = await db.user_languages.where('user_id').equals(userId).toArray();
      if (get().userId !== userId) return;
      const cachedActiveLanguageId = resolveActiveLanguageId(userId, cachedRows);
      setActiveLanguageScope(userId, cachedActiveLanguageId);
      set({
        userId,
        languages: cachedRows,
        activeLanguageId: cachedActiveLanguageId,
        loading: true,
        error: null,
      });

      const languages = await UserLanguage.syncFromRemote(userId);
      if (get().userId !== userId) return;
      const activeLanguageId = resolveActiveLanguageId(userId, languages);
      setActiveLanguageScope(userId, activeLanguageId);
      set({ languages, activeLanguageId, loading: false, error: null });
    } catch (caughtError) {
      if (get().userId !== userId) return;
      set({
        loading: false,
        error: caughtError instanceof Error ? caughtError : new Error(String(caughtError)),
      });
    }
  },

  selectLanguage: (language) => {
    const userId = get().userId;
    if (!userId || !language.started) return;
    saveActiveLanguage(userId, language.language_code);
    setActiveLanguageScope(userId, language.language_id);
    set({ activeLanguageId: language.language_id });
  },

  setStartedLanguage: (language) => {
    const userId = get().userId;
    if (!userId || !language.started) return;
    saveActiveLanguage(userId, language.language_code);
    setActiveLanguageScope(userId, language.language_id);
    set((state) => ({
      activeLanguageId: language.language_id,
      languages: state.languages.map((row) => row.language_id === language.language_id ? language : row),
    }));
  },
}));

function resolveActiveLanguageId(userId: string, languages: readonly UserLanguageType[]): number | null {
  const savedLanguageCode = localStorage.getItem(getActiveLanguageKey(userId));
  const selected = languages.find((language) => language.language_code === savedLanguageCode && language.started);
  if (selected) return selected.language_id;

  const firstStarted = languages.find((language) => language.started);
  if (!firstStarted) return null;
  saveActiveLanguage(userId, firstStarted.language_code);
  return firstStarted.language_id;
}

function saveActiveLanguage(userId: string, languageCode: string): void {
  localStorage.setItem(getActiveLanguageKey(userId), languageCode);
}

function getActiveLanguageKey(userId: string): string {
  return `${ACTIVE_LANGUAGE_KEY_PREFIX}${userId}`;
}
