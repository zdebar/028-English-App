import { useCallback, useState, type JSX } from 'react';
import config from '@/config/config';
import SigninButton from '@/features/auth/SigninButton';
import { simulateUserProgress } from '@/features/synchronization/simulate-data-service';
import { useToastStore } from '@/features/toast/use-toast-store';
import { reportError } from '@/features/logging/logging-handler';
import { TEXTS } from '@/locales/cs';
import { useAuthStore } from '../auth/use-auth-store';
import { useLocalStorageSync } from '@/hooks/use-local-storage-sync';
import { useSyncStore } from '@/features/synchronization/use-sync-store';
import { Modal } from '@/features/modal/Modal';
import { useLanguageStore } from '@/features/languages/use-language-store';

export default function SimulateDataButton(): JSX.Element | null {
  const showToast = useToastStore((s) => s.showToast);
  const [isLoading, setIsLoading] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const userId = useAuthStore((state) => state.userId);
  const activeLanguageId = useLanguageStore((state) => state.userId === userId ? state.activeLanguageId : null);
  const authLoading = useAuthStore((state) => state.loading);
  const isSynchronizing = useSyncStore((state) => state.isSynchronizing);
  const isSynchronized = useSyncStore((state) => state.isSynchronized);
  const storageKey = userId ? `simulate-data-v2-${userId}` : 'simulate-data-v2-guest';
  const [hasSimulatedData, setHasSimulatedData] = useLocalStorageSync<boolean>(storageKey, false);
  const isDisabled = authLoading || isSynchronizing || !isSynchronized || hasSimulatedData || activeLanguageId === null;

  const simulateData = useCallback(async () => {
    if (isLoading || isDisabled || !userId) return;
    setIsLoading(true);

    try {
      if (activeLanguageId === null) return;
      await simulateUserProgress(userId, activeLanguageId);
      setHasSimulatedData(true);
      showToast(TEXTS.simulateDataSuccessToast, 'success');
    } catch (err) {
      reportError('Simulate data failed', err);
      showToast(TEXTS.simulateDataErrorToast, 'error');
    } finally {
      setIsLoading(false);
    }
  }, [activeLanguageId, isDisabled, isLoading, setHasSimulatedData, showToast, userId]);

  if (!userId || hasSimulatedData) return null;

  return (
    <>
      <SigninButton
        disabled={isDisabled}
        isSignin={isLoading}
        onClick={() => setShowConfirmation(true)}
        title={TEXTS.simulateDataTooltip}
        label={TEXTS.simulateDataButton}
        signinLabel={TEXTS.simulateDataLoading}
      />
      <p className="p-2 text-sm">
        {TEXTS.simulateDataExplanation(config.progress.simulationLessonCount)}
      </p>
      {showConfirmation && (
        <Modal
          onConfirm={simulateData}
          onClose={() => setShowConfirmation(false)}
          ariaLabel={TEXTS.simulateDataModalTitle}
          confirmLabel={TEXTS.simulateDataConfirm}
        >
          <p className="font-bold">{TEXTS.simulateDataModalTitle}</p>
          <p>{TEXTS.simulateDataModalText(config.progress.simulationLessonCount)}</p>
        </Modal>
      )}
    </>
  );
}
