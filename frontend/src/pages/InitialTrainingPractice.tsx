import DelayedNotification from '@/components/UI/DelayedNotification';
import Notification from '@/components/UI/Notification';
import { useAuthStore } from '@/features/auth/use-auth-store';
import { useQueryErrorToast } from '@/features/logging/use-query-error-toast';
import LessonTrainingOverviewCard from '@/features/practice/LessonTrainingOverviewCard';
import PracticeEmptyState from '@/features/practice/PracticeEmptyState';
import PracticeSessionCard from '@/features/practice/PracticeSessionCard';
import { useInitialTrainingDeck } from '@/features/practice/hooks/use-initial-training-deck';
import { usePracticeExitBlocker } from '@/features/practice/hooks/use-practice-exit-blocker';
import { TEXTS } from '@/locales/cs';
import { formatProgress } from '@/utils/progress.utils';
import { useCallback, useState, type JSX } from 'react';
import { useLoaderData, useNavigate } from 'react-router-dom';
import { ROUTES } from '@/config/routes.config';
import type { AudioCacheSnapshot } from '@/features/audio/use-audio-loader';

type InitialTrainingDeck = ReturnType<typeof useInitialTrainingDeck>;

function InitialTrainingContent({
  deck,
  introDismissed,
  dismissIntro,
}: Readonly<{
  deck: InitialTrainingDeck;
  introDismissed: boolean;
  dismissIntro: () => void;
}>): JSX.Element | null {
  if (deck.loading) return <DelayedNotification />;
  if (deck.isComplete) return null;

  if (deck.lesson && (!deck.hasContent || !introDismissed)) {
    return (
      <LessonTrainingOverviewCard
        lesson={deck.lesson}
        groupNote={deck.groupNote}
        items={deck.items}
        playAudio={deck.playAudioByFilename}
        isAudioReady={deck.isAudioReady}
        onContinue={deck.hasContent ? dismissIntro : () => void deck.completeEmptyLesson()}
      />
    );
  }

  if (deck.cacheLookupComplete === false) return <DelayedNotification />;
  if (!deck.currentItem) return <PracticeEmptyState />;

  return (
    <PracticeSessionCard
      note={deck.note}
      grammar={deck.practiceGrammar}
      soundGroups={deck.soundGroups}
      itemProgressLabel={formatProgress(deck.currentItem.progress_source_to_target) ?? ''}
      progressLabel={deck.progressLabel}
      revealed={deck.revealed}
      czech={deck.czech}
      czechDescription={deck.currentItem.czech_description}
      targetText={deck.targetText}
      pronunciation={deck.pronunciation}
      audio={deck.currentItem.audio}
      audioDisabled={deck.audioDisabled}
      handleReveal={deck.handleReveal}
      plusHint={deck.plusHint}
      nextRepeat={deck.nextRepeat}
      nextKnown={deck.nextKnown}
      completeCurrent={deck.completeCurrent}
      audioError={deck.audioError}
      playAudio={deck.playAudio}
      audioLoading={deck.audioLoading}
      isInitialTrainingPractice
    />
  );
}

export default function InitialTrainingPractice(): JSX.Element {
  const userId = useAuthStore((state) => state.userId);
  const navigate = useNavigate();
  const [introDismissed, setIntroDismissed] = useState(false);
  const handlePracticeComplete = useCallback(() => {
    void navigate(ROUTES.home, { replace: true });
  }, [navigate]);
  const audioCacheSnapshot = useLoaderData() as AudioCacheSnapshot;
  const deck = useInitialTrainingDeck(userId, handlePracticeComplete, audioCacheSnapshot);
  usePracticeExitBlocker(deck.finishPractice);
  useQueryErrorToast(deck.error, 'Failed to fetch initial training deck');

  if (!userId) {
    return <Notification>{TEXTS.notAvailable}</Notification>;
  }

  return (
    <InitialTrainingContent
      deck={deck}
      introDismissed={introDismissed}
      dismissIntro={() => setIntroDismissed(true)}
    />
  );
}
