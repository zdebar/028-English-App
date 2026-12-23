import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getAudioMock = vi.fn();

class MockAudio {
  src = '';
  volume = 1;
  currentTime = 0;
  play = vi.fn().mockResolvedValue(undefined);
  pause = vi.fn();
  load = vi.fn();
  removeAttribute = vi.fn((attribute: string) => {
    if (attribute === 'src') this.src = '';
  });

  addEventListener() {}

  removeEventListener() {}
}

const audioInstances: MockAudio[] = [];

vi.mock('@/config/config', () => ({
  default: {
    practice: { audioDelay: 300 },
  },
}));

vi.mock('@/database/models/audio-records', () => ({
  default: {
    getByFilename: (...args: unknown[]) => getAudioMock(...args),
  },
}));

vi.mock('@/features/logging/logging-handler', () => ({
  reportError: vi.fn(),
}));

import type { UserItemLocal } from '@/types/user-item.types';
import { usePracticeCardState } from '../hooks/use-practice-card-state';

const failedAudioItem = createItem(1, 'missing.opus', 'missing');
const nextAudioItem = createItem(2, 'next.opus', 'next');

describe('usePracticeCardState audio transitions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    audioInstances.length = 0;
    vi.stubGlobal(
      'Audio',
      class extends MockAudio {
        constructor(src?: string) {
          super();
          this.src = src ?? '';
          audioInstances.push(this);
        }
      },
    );
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn().mockReturnValue('blob://audio-url'),
      revokeObjectURL: vi.fn(),
    });
  });

  it('keeps the next CZ-to-EN item hidden after the previous audio failed', async () => {
    getAudioMock.mockImplementation((filename: string) => {
      if (filename === failedAudioItem.audio) return Promise.resolve(null);
      return Promise.resolve({ audioBlob: new Blob(['next']) });
    });

    const renders: Array<{ itemId: number; english: string | undefined }> = [];
    const setRevealed = vi.fn();
    const { result, rerender } = renderHook(
      ({ item, revealed }: { item: UserItemLocal; revealed: boolean }) => {
        const state = usePracticeCardState({
          currentItem: item,
          revealed,
          setRevealed,
        });
    renders.push({ itemId: item.item_id, english: state.targetText });
        return state;
      },
      { initialProps: { item: failedAudioItem, revealed: true } },
    );

    await waitFor(() => expect(result.current.audioError).toBe(true));
    renders.length = 0;

    rerender({ item: nextAudioItem, revealed: false });

    expect(renders[0]).toEqual({ itemId: nextAudioItem.item_id, english: '\u00A0' });
    expect(
      renders.some(({ itemId, english }) => itemId === nextAudioItem.item_id && english === 'next'),
    ).toBe(false);

    await waitFor(() => expect(result.current.audioLoading).toBe(false));

    expect(result.current.targetText).toBe('\u00A0');
  });
});

function createItem(itemId: number, audio: string, english: string): UserItemLocal {
  return {
    user_id: 'u1',
    item_id: itemId,
    language_id: 1,
    czech: 'ahoj',
    czech_description: null,
    target_text: english,
    pronunciation: '',
    audio,
    is_vocabulary: 1,
    sort_order: itemId,
    curriculum_sort_path: [1, 1, itemId],
    note_id: null,
    progress_source_to_target: 0,
    progress_target_to_source: 0,
    is_source_to_target_enabled: true,
    is_target_to_source_enabled: true,
    started_at: '2026-01-01',
    updated_at: '2026-01-01',
    deleted_at: '9999-01-01',
    next_at_source_to_target: '2026-01-01',
    mastered_at_source_to_target: '9999-01-01',
    next_at_target_to_source: '9999-01-01',
    mastered_at_target_to_source: '9999-01-01',
    lesson_id: 1,
  };
}
