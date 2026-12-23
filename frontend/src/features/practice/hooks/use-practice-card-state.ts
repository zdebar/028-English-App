import { useAudioManager } from '@/features/audio/use-audio-manager';
import type { AudioCacheSnapshot } from '@/features/audio/use-audio-loader';
import { isAudioPlayable } from '@/features/audio/audio.utils';
import { reportError } from '@/features/logging/logging-handler';
import type { UserItemLocal } from '@/types/user-item.types';
import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { NBSP, useHint } from './use-hint';
import type { AudioPlaybackResult } from '@/features/audio/use-audio-playback';

type UsePracticeCardStateOptions = {
  currentItem: UserItemLocal | null;
  audioFiles?: string[];
  audioCacheSnapshot?: AudioCacheSnapshot;
  revealed: boolean;
  isCompletion?: boolean;
  setRevealed: Dispatch<SetStateAction<boolean>>;
};

type PracticeAudioPhasesOptions = {
  currentItem: UserItemLocal | null;
  isTargetToSource: boolean;
  revealed: boolean;
  audioLoading: boolean;
  audioError: boolean;
  playAudio: () => Promise<AudioPlaybackResult>;
  attemptedAudioItem: { current: UserItemLocal | null };
  isCompletion: boolean;
  stopAudio: () => void;
};

export function usePracticeCardState({
  currentItem,
  audioFiles,
  audioCacheSnapshot,
  revealed,
  isCompletion = false,
  setRevealed,
}: UsePracticeCardStateOptions) {
  const isTargetToSource = currentItem?.review_direction === 'target_to_source';
  const attemptedAudioItem = useRef<UserItemLocal | null>(null);
  const { targetHinted, czechHinted, resetHint, plusHint } = useHint(
    currentItem?.czech,
    currentItem?.target_text,
  );
  const {
    playAudio: playAudioForFilename,
    stopAudio,
    cacheLookupComplete,
    isAudioReady,
    isAudioLoading,
    isPlaying,
  } = useAudioManager(getAudioInput(audioFiles, currentItem), audioCacheSnapshot);
  const { audioError, audioLoading } = getCurrentAudioStatus(
    currentItem,
    isAudioReady,
    isAudioLoading,
  );
  const playAudioInternal = useCallback(
    () => playAudioForFilename(currentItem?.audio ?? ''),
    [currentItem?.audio, playAudioForFilename],
  );

  const audioDisabled = isPracticeAudioDisabled(
    revealed,
    isTargetToSource,
    currentItem,
    isAudioReady,
  );
  usePracticeAudioPhases({
    currentItem,
    isTargetToSource,
    revealed,
    audioLoading,
    audioError,
    playAudio: playAudioInternal,
    attemptedAudioItem,
    isCompletion,
    stopAudio,
  });

  const czech = getPracticeCzech(currentItem, isTargetToSource, revealed, czechHinted);
  const targetText = getPracticeTargetText(
    currentItem,
    isTargetToSource,
    revealed,
    audioError,
    targetHinted,
  );
  const czechHintVisible = isTargetToSource && !revealed && czechHinted !== NBSP;

  const resetQuestionState = useCallback(() => {
    setRevealed(false);
    resetHint();
  }, [currentItem, resetHint, setRevealed]);

  const handleReveal = useCallback(() => {
    revealPracticeCard(
      isTargetToSource,
      revealed,
      audioError,
      playAudioInternal,
      setRevealed,
    );
  }, [audioError, isTargetToSource, playAudioInternal, revealed, setRevealed]);

  return {
    audioDisabled,
    cacheLookupComplete,
    audioError,
    audioLoading,
    czech,
    czechHintVisible,
    targetText,
    handleReveal,
    isPlaying,
    playAudio: playAudioInternal,
    playAudioByFilename: playAudioForFilename,
    isAudioReady,
    plusHint,
    pronunciation: getPronunciationText(currentItem, revealed),
    resetHint,
    resetQuestionState,
  };
}

function getCurrentAudioStatus(
  currentItem: UserItemLocal | null,
  isAudioReady: (audio: string) => boolean | null,
  isAudioLoading: (audio: string) => boolean,
): Readonly<{ audioError: boolean; audioLoading: boolean }> {
  if (!currentItem?.audio) return { audioError: false, audioLoading: false };

  const readiness = isAudioReady(currentItem.audio);
  return {
    audioError: readiness === false,
    audioLoading: isAudioLoading(currentItem.audio),
  };
}

function getAudioInput(
  audioFiles: string[] | undefined,
  currentItem: UserItemLocal | null,
): string | string[] | null {
  if (!audioFiles) return currentItem?.audio ?? null;
  if (!currentItem?.audio || audioFiles.includes(currentItem.audio)) return audioFiles;
  return [...audioFiles, currentItem.audio];
}

function getPracticeTargetText(
  item: UserItemLocal | null,
  isTargetToSource: boolean,
  revealed: boolean,
  audioError: boolean,
  targetHinted: string,
): string | undefined {
  if (!isTargetToSource) return getTargetText(item, revealed, targetHinted);
  if (revealed || !item?.audio?.trim() || audioError) return item?.target_text;
  return targetHinted;
}

function isPracticeAudioDisabled(
  revealed: boolean,
  isTargetToSource: boolean,
  currentItem: UserItemLocal | null,
  isAudioReady: (audio: string) => boolean | null,
): boolean {
  const shouldHideAudio = !revealed && !isTargetToSource;
  const audioUnavailable = !isAudioPlayable(currentItem?.audio, isAudioReady);
  return shouldHideAudio || audioUnavailable;
}

function getCzechText(currentItem: UserItemLocal | null): string | undefined {
  return currentItem?.czech;
}

function getTargetText(
  currentItem: UserItemLocal | null,
  revealed: boolean,
  targetHinted: string,
): string | undefined {
  return revealed ? currentItem?.target_text : targetHinted;
}

function getPronunciationText(currentItem: UserItemLocal | null, revealed: boolean): string {
  if (!revealed) return NBSP;
  return currentItem?.pronunciation || NBSP;
}

function getPracticeCzech(
  item: UserItemLocal | null,
  isTargetToSource: boolean,
  revealed: boolean,
  czechHinted: string,
): string | undefined {
  if (isTargetToSource && !revealed) return czechHinted;
  return getCzechText(item);
}

function stopAudioOnCompletion(isCompletion: boolean, stopAudio: () => void): void {
  if (isCompletion) stopAudio();
}

function revealPracticeCard(
  isTargetToSource: boolean,
  revealed: boolean,
  audioError: boolean,
  playAudio: () => Promise<AudioPlaybackResult>,
  setRevealed: Dispatch<SetStateAction<boolean>>,
): void {
  if (revealed) return;
  if (!isTargetToSource && !audioError) {
    playAudio().catch((error: unknown) => reportError('Failed to play practice audio', error));
  }
  setRevealed(true);
}

function usePracticeAudioPhases({
  currentItem,
  isTargetToSource,
  revealed,
  audioLoading,
  audioError,
  playAudio,
  attemptedAudioItem,
  isCompletion,
  stopAudio,
}: PracticeAudioPhasesOptions): void {
  useEffect(() => {
    if (!currentItem?.audio || !isTargetToSource || revealed || audioLoading || audioError) return;
    if (attemptedAudioItem.current === currentItem) return;
    attemptedAudioItem.current = currentItem;
    playAudio().catch((error: unknown) => reportError('Failed to play practice audio', error));
  }, [audioError, audioLoading, attemptedAudioItem, currentItem, isTargetToSource, playAudio, revealed]);

  useEffect(() => {
    stopAudioOnCompletion(isCompletion, stopAudio);
  }, [isCompletion, stopAudio]);
}
