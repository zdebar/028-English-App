import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserItemLocal } from '@/types/user-item.types';

const sanitizeMock = vi.fn();
const audioMocks = vi.hoisted(() => ({
  playAudio: vi.fn(),
  isAudioReady: vi.fn((): boolean | null => true),
  loading: false,
  audios: [] as string[],
}));

vi.mock('dompurify', () => ({
  default: {
    sanitize: (...args: unknown[]) => sanitizeMock(...args),
  },
}));

vi.mock('@/locales/cs', () => ({
  TEXTS: {
    noNotesToDisplay: 'No notes',
    noAudio: 'No audio',
    restartGrammarTitle: 'Restart grammar',
    restartGrammarDescription: 'Restart grammar description',
    restartGrammarDirectionTitle: 'Restart grammar direction',
    restartDirectionProgressDescription: 'Reset only this direction?',
    restartProgressCzToEn: 'reset postupu cz to en',
    restartProgressEnToCz: 'reset postupu en to cz',
    directionCzToEn: 'Czech to English',
    directionEnToCz: 'English to Czech',
    pronunciationTitle: (value: string) => value,
  },
}));

vi.mock('@/features/audio/VolumeSlider', () => ({
  default: () => <div data-testid="volume" />,
}));

vi.mock('@/features/audio/use-audio-manager', () => ({
  useAudioManager: (audios: string[]) => {
    audioMocks.audios = audios;
    return {
      playAudio: audioMocks.playAudio,
      isAudioReady: audioMocks.isAudioReady,
      loading: audioMocks.loading,
    };
  },
}));

vi.mock('@/components/UI/OverviewCard', () => ({
  default: ({ title, children, className, onClose }: any) => (
    <div className={className}>
      <h1>{title}</h1>
      <button data-testid="header-close" onClick={onClose}>
        close
      </button>
      <div>{children}</div>
    </div>
  ),
}));

vi.mock('@/features/modal/ButtonWithModal', () => ({
  default: ({ children, onConfirm, className }: any) => (
    <button className={className} onClick={() => onConfirm?.()}>
      {children}
    </button>
  ),
}));

import GrammarDetailCard from '@/features/grammar/GrammarDetailCard';

const exampleItem: UserItemLocal = {
  user_id: 'user-1',
  item_id: 41,
  language_id: 1,
  czech_description: null,
  czech: 'já jsem',
  target_text: 'I am',
  pronunciation: 'aɪ æm',
  audio: 'i-am.opus',
  sort_order: 1,
  progress_source_to_target: 0,
  progress_target_to_source: 0,
  is_source_to_target_enabled: true,
  is_target_to_source_enabled: true,
  note_id: null,
  lesson_id: 1,
  updated_at: '2026-08-02T00:00:00.000Z',
  is_vocabulary: 0,
  started_at: '2026-08-02T00:00:00.000Z',
  deleted_at: '',
  next_at_source_to_target: '',
  mastered_at_source_to_target: '',
  next_at_target_to_source: '',
  mastered_at_target_to_source: '',
  curriculum_sort_path: [1, 1, 1],
};

describe('GrammarDetailCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sanitizeMock.mockImplementation((value: string) => value);
    audioMocks.playAudio.mockResolvedValue(null);
    audioMocks.isAudioReady.mockReturnValue(true);
    audioMocks.loading = false;
    audioMocks.audios = [];
  });

  it('renders sanitized grammar note when present', () => {
    sanitizeMock.mockReturnValue('<b>sanitized</b>');

    const { container } = render(
      <GrammarDetailCard
        grammar={{ kind: 'chunk', id: 1, name: 'Articles', note: '<script>x</script>' }}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText('Articles')).toBeTruthy();
    expect(sanitizeMock).toHaveBeenCalledWith('<script>x</script>');
    expect(container.innerHTML).toContain('<b>sanitized</b>');
  });

  it('renders the page heading and one body reset button per enabled direction', () => {
    const onReset = vi.fn().mockResolvedValue(undefined);
    const grammarItem = { ...exampleItem, is_target_to_source_enabled: false };
    render(
      <GrammarDetailCard
        grammar={{
          kind: 'group',
          id: 2,
          name: 'Articles',
          chunks: [{ id: 1, name: 'Articles', items: [grammarItem] }],
        }}
        onClose={vi.fn()}
        onReset={onReset}
      />,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Articles' })).toBeTruthy();
    expect(screen.queryByTestId('header-reset')).toBeNull();
    const resetCzToEn = screen.getByRole('button', { name: 'reset postupu cz to en' });
    expect(resetCzToEn.className).toContain('h-input');
    expect(resetCzToEn.className).toContain('w-full');
    expect(screen.queryByRole('button', { name: 'reset postupu en to cz' })).toBeNull();
    expect(screen.queryByText('Restart progress')).toBeNull();
    expect(screen.queryByTestId('help')).toBeNull();

    fireEvent.click(resetCzToEn);
    expect(onReset).toHaveBeenCalledWith(1, 'source_to_target');
  });

  it('loads and plays examples of a chunk detail', async () => {
    render(
      <GrammarDetailCard
        grammar={{
          id: 1,
          kind: 'chunk',
          name: 'To be',
          items: [exampleItem],
        }}
        onClose={vi.fn()}
      />,
    );

    const itemButton = screen.getByText('I am').closest('button');
    fireEvent.click(itemButton!);

    await waitFor(() => expect(audioMocks.playAudio).toHaveBeenCalledWith('i-am.opus'));
  });

  it('keeps audio-backed examples enabled while audio is loading', () => {
    audioMocks.loading = true;
    audioMocks.isAudioReady.mockReturnValue(null);

    render(
      <GrammarDetailCard
        grammar={{ kind: 'chunk', id: 1, name: 'To be', items: [exampleItem] }}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText('I am').closest('button')?.disabled).toBe(false);
  });

  it('disables an example after its audio fails to load', () => {
    audioMocks.loading = false;
    audioMocks.isAudioReady.mockReturnValue(false);

    render(
      <GrammarDetailCard
        grammar={{ kind: 'chunk', id: 1, name: 'To be', items: [exampleItem] }}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText('I am').closest('button')?.disabled).toBe(true);
  });
});
