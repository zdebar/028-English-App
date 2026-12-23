import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  startLesson: vi.fn(),
  completeLesson: vi.fn(),
  saveInitialTrainingProgress: vi.fn(),
  applyPracticeProgress: vi.fn(),
  resetQuestionState: vi.fn(),
  renderStates: [] as Array<{ itemId: number | null; revealed: boolean }>,
  transitionEvents: [] as string[],
  packageData: null as any,
}));

vi.mock('@/config/config', () => ({
  default: {
    database: { nullReplacementDate: '1970-01-01T00:00:00.000Z' },
    practice: {},
  },
}));
vi.mock('@/database/models/user-lessons', () => ({
  default: {
    startIfEligible: (...args: unknown[]) => mocks.startLesson(...args),
    completeLesson: (...args: unknown[]) => mocks.completeLesson(...args),
  },
}));
vi.mock('@/database/models/user-items', () => ({
  default: {
    saveInitialTrainingProgress: (...args: unknown[]) => mocks.saveInitialTrainingProgress(...args),
    applyPracticeProgress: (...args: unknown[]) => mocks.applyPracticeProgress(...args),
  },
}));
vi.mock('@/database/state/data-store', () => ({
  useDataPackage: () => ({ userId: 'u1', status: 'ready', error: null, data: mocks.packageData }),
}));
vi.mock('@/features/practice/hooks/use-practice-card-state', () => ({
  usePracticeCardState: ({ currentItem, revealed, setRevealed }: any) => {
    mocks.renderStates.push({ itemId: currentItem?.item_id ?? null, revealed });
    return {
      resetQuestionState: () => {
        mocks.transitionEvents.push('reset');
        mocks.resetQuestionState();
        setRevealed(false);
      },
      czech: currentItem?.czech,
      targetText: revealed ? currentItem?.target_text : '\u00A0',
      audioDisabled: false,
      handleReveal: () => setRevealed(true),
      plusHint: vi.fn(),
      audioError: false,
      playAudio: vi.fn(),
      audioLoading: false,
      isPlaying: false,
    };
  },
}));
vi.mock('@/features/logging/logging-handler', () => ({ reportError: vi.fn() }));

import { useInitialTrainingDeck } from '../hooks/use-initial-training-deck';

const lesson = {
  id: 1,
  name: 'Lesson',
  note: null,
  level_id: 1,
  sort_order: 1,
  grammar_chunk_id: null,
  group_id: null,
  updated_at: '2026-01-01',
  deleted_at: null,
};
const items = [item(1), item(2)];
const initialData = {
  lesson,
  started: false,
  items,
  entries: items.map((value) => ({ item: value, note: null, grammar: null })),
  grammar: null,
  grammarGroup: null,
  groupNote: null,
  soundGroups: [],
};
const finalCardInitialData = {
  ...initialData,
  items: [items[0]],
  entries: [initialData.entries[0]],
};

describe('useInitialTrainingDeck', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.renderStates.length = 0;
    mocks.transitionEvents.length = 0;
    mocks.packageData = initialData;
    mocks.startLesson.mockResolvedValue(true);
    mocks.completeLesson.mockResolvedValue(undefined);
    mocks.saveInitialTrainingProgress.mockResolvedValue(undefined);
    mocks.applyPracticeProgress.mockImplementation((item) => ({
      ...item,
      started_at: '2026-08-23',
    }));
  });

  it('starts the first ordered phase and persists progress after a correct answer', async () => {
    const { result } = renderHook(() => useInitialTrainingDeck('u1'));
    await waitFor(() => expect(result.current.currentItem?.item_id).toBe(1));
    expect(mocks.startLesson).toHaveBeenCalledWith('u1', 1, [1, 2]);
    await act(async () => result.current.nextKnown());
    expect(mocks.saveInitialTrainingProgress).toHaveBeenCalledWith(expect.objectContaining({ item_id: 1 }));
    expect(mocks.applyPracticeProgress).toHaveBeenCalledWith(
      expect.anything(),
      'correct',
      expect.any(String),
      { initialTraining: true },
    );
    expect(mocks.saveInitialTrainingProgress).toHaveBeenCalledOnce();
  });

  it('resets reveal before showing the next audio-less item', async () => {
    const { result } = renderHook(() => useInitialTrainingDeck('u1'));
    await waitFor(() => expect(result.current.currentItem?.item_id).toBe(1));

    act(() => result.current.handleReveal());
    mocks.renderStates.length = 0;
    mocks.transitionEvents.length = 0;

    await act(async () => result.current.nextKnown());

    expect(result.current.currentItem?.item_id).toBe(2);
    expect(mocks.renderStates).not.toContainEqual({ itemId: 2, revealed: true });
    expect(mocks.transitionEvents[0]).toBe('reset');
  });

  it('completes after the single ordered phase', async () => {
    const { result } = renderHook(() => useInitialTrainingDeck('u1'));
    await waitFor(() => expect(result.current.currentItem?.item_id).toBe(1));

    await act(async () => result.current.nextKnown());
    await act(async () => result.current.nextKnown());

    await waitFor(() => expect(result.current.isComplete).toBe(true));
    expect(result.current.progressLabel).toBe('2/2');
    expect(mocks.saveInitialTrainingProgress).toHaveBeenCalledTimes(2);
  });

  it('retries incorrect items before completing the phase', async () => {
    const { result } = renderHook(() => useInitialTrainingDeck('u1'));
    await waitFor(() => expect(result.current.currentItem?.item_id).toBe(1));

    await act(async () => result.current.nextRepeat());
    expect(mocks.saveInitialTrainingProgress).not.toHaveBeenCalled();
    expect(mocks.applyPracticeProgress).not.toHaveBeenCalled();
    expect(result.current.currentItem?.item_id).toBe(2);

    await act(async () => result.current.nextKnown());
    expect(result.current.currentItem?.item_id).toBe(1);

    await act(async () => result.current.nextKnown());
    await waitFor(() => expect(result.current.isComplete).toBe(true));
    expect(mocks.saveInitialTrainingProgress).toHaveBeenCalledTimes(2);
    expect(mocks.saveInitialTrainingProgress.mock.calls.map(([item]) => item.item_id)).toEqual([2, 1]);
  });

  it('keeps an incorrect item eligible when the lesson is reopened', async () => {
    const first = renderHook(() => useInitialTrainingDeck('u1'));
    await waitFor(() => expect(first.result.current.currentItem?.item_id).toBe(1));
    await act(async () => first.result.current.nextRepeat());
    first.unmount();

    expect(mocks.saveInitialTrainingProgress).not.toHaveBeenCalled();
    expect(mocks.completeLesson).not.toHaveBeenCalled();
    mocks.packageData = { ...mocks.packageData, started: true };
    const resumed = renderHook(() => useInitialTrainingDeck('u1'));
    await waitFor(() => expect(resumed.result.current.currentItem?.item_id).toBe(1));
    await act(async () => resumed.result.current.nextKnown());
    expect(mocks.saveInitialTrainingProgress).toHaveBeenCalledOnce();
  });

  it('passes the initial-training skip option for CZ-to-EN', async () => {
    const { result } = renderHook(() => useInitialTrainingDeck('u1'));
    await waitFor(() => expect(result.current.currentItem?.item_id).toBe(1));

    await act(async () => result.current.completeCurrent());

    expect(mocks.applyPracticeProgress).toHaveBeenCalledWith(
      expect.anything(),
      'skip',
      expect.any(String),
      { initialTraining: true },
    );
  });

  it('keeps the final card visible while completion is being persisted', async () => {
    let resolveCompletion!: (value: number) => void;
    mocks.saveInitialTrainingProgress.mockReturnValue(
      new Promise((resolve) => {
        resolveCompletion = resolve;
      }),
    );
    mocks.packageData = finalCardInitialData;
    const { result, unmount } = renderHook(() => useInitialTrainingDeck('u1'));
    await waitFor(() => expect(result.current.currentItem?.item_id).toBe(1));

    let completionPromise: Promise<void> | undefined;
    act(() => {
      completionPromise = result.current.nextKnown();
    });
    act(() => {
      void result.current.nextKnown();
    });
    expect(result.current.isComplete).toBe(false);
    expect(result.current.currentItem?.item_id).toBe(1);
    expect(mocks.saveInitialTrainingProgress).toHaveBeenCalledOnce();

    await act(async () => {
      resolveCompletion(1);
      await completionPromise;
    });

    await waitFor(() => expect(result.current.isComplete).toBe(true));
    unmount();
  });

  it('keeps the final card and allows retry when completion persistence fails', async () => {
    mocks.saveInitialTrainingProgress
      .mockRejectedValueOnce(new Error('completion failed'))
      .mockResolvedValueOnce(undefined);
    mocks.packageData = finalCardInitialData;
    const { result } = renderHook(() => useInitialTrainingDeck('u1'));
    await waitFor(() => expect(result.current.currentItem?.item_id).toBe(1));

    await act(async () => result.current.nextKnown());

    expect(result.current.isComplete).toBe(false);
    expect(result.current.currentItem?.item_id).toBe(1);
    expect(result.current.error?.message).toBe('completion failed');

    await act(async () => result.current.nextKnown());

    await waitFor(() => expect(result.current.isComplete).toBe(true));
    expect(mocks.saveInitialTrainingProgress).toHaveBeenCalledTimes(2);
  });
});

function item(itemId: number) {
  return {
    user_id: 'u1',
    item_id: itemId,
    czech: `cz${itemId}`,
    czech_description: null,
    target_text: `en${itemId}`,
    pronunciation: '',
    audio: null,
    is_vocabulary: 1 as const,
    sort_order: itemId,
    curriculum_sort_path: [1, 1, itemId] as [number, number, number],
    note_id: null,
    lesson_id: 1,
    topic_id: -1,
    grammar_chunk_id: 0,
    progress_source_to_target: 0,
    progress_target_to_source: 0,
    is_source_to_target_enabled: true,
    is_target_to_source_enabled: true,
    started_at: '1970-01-01T00:00:00.000Z',
    updated_at: '2026-01-01',
    deleted_at: '',
    next_at_source_to_target: '1970-01-01T00:00:00.000Z',
    mastered_at_source_to_target: '',
    next_at_target_to_source: '',
    mastered_at_target_to_source: '',
  };
}
