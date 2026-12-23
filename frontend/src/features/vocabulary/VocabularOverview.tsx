import UserItem from '@/database/models/user-items';
import { useAuthStore } from '@/features/auth/use-auth-store';
import { runProgressReset } from '@/features/practice/run-progress-reset';
import { useVocabulary } from './use-vocabulary';
import { useCallback } from 'react';
import VocabularyDetailCard from './VocabularyDetailCard';
import VocabularyList from './VocabularyList';
import { ROUTES } from '@/config/routes.config';
import { useRouteClose } from '@/routing/use-route-close';
import { useQueryErrorToast } from '@/features/logging/use-query-error-toast';
import type { AudioCacheSnapshot } from '@/features/audio/use-audio-loader';

/**
 * VocabularyOverview component
 *
 * @returns The vocabulary overview UI with list and detail card functionality.
 */
export default function VocabularyOverview({
  audioCacheSnapshot,
}: Readonly<{ audioCacheSnapshot?: AudioCacheSnapshot }> = {}) {
  const userId = useAuthStore((state) => state.userId);
  const closeRoute = useRouteClose(ROUTES.overviews);

  const {
    loading,
    error,
    visibleCount,
    setVisibleCount,
    searchTerm,
    setSearchTerm,
    displayField,
    setDisplayField,
    selectedWord,
    setSelectedWord,
    filteredWords,
    notes,
    soundGroups,
  } = useVocabulary(userId);

  useQueryErrorToast(error, 'Failed to fetch vocabulary overview');

  // -- HANDLERS  --
  const handleResetUserItem = useCallback(async (direction: 'source_to_target' | 'target_to_source' = 'source_to_target') => {
    const itemId = selectedWord?.item_id;
    if (typeof itemId !== 'number' || !userId) {
      return;
    }
    await runProgressReset(
      userId,
      () => UserItem.resetItemById(userId, itemId, new Date().toISOString(), direction),
      {
        successLog: (resetItemId) => `Vocabulary item reset completed: item ${resetItemId}.`,
        errorContext: 'Reset User Item Error',
      },
    );
  }, [selectedWord, userId]);

  const handleSelectWord = useCallback(
    (index: number) => {
      if (index < 0 || index >= filteredWords.length) {
        return;
      }

      setSelectedWord(filteredWords[index]);
    },
    [filteredWords, setSelectedWord],
  );

  if (selectedWord === null) {
    return (
      <VocabularyList
        filteredWords={filteredWords}
        loading={loading}
        visibleCount={visibleCount}
        displayField={displayField}
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
        setDisplayField={setDisplayField}
        setVisibleCount={setVisibleCount}
        onSelect={handleSelectWord}
        onClose={closeRoute}
      />
    );
  }

  return (
    <VocabularyDetailCard
      selectedWord={selectedWord}
      audioCacheSnapshot={audioCacheSnapshot}
      notes={notes}
      soundGroups={soundGroups}
      onClose={() => setSelectedWord(null)}
      onReset={handleResetUserItem}
    />
  );
}
