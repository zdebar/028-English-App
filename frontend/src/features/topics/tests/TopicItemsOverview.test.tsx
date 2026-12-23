import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  playAudio: vi.fn(),
  showToast: vi.fn(),
  reportInfo: vi.fn(),
  reportError: vi.fn(),
  audioReadiness: new Map<string, boolean | null>(),
  userId: 'u1',
  topicId: '2',
  state: {
    items: [] as any[],
    itemsLoading: false,
    topic: { id: 2, name: 'Topic 2' } as any,
    topicLoading: false,
    topicError: null as Error | null,
  },
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  useLocation: () => ({ key: 'default' }),
  useParams: () => ({ topicId: mocks.topicId }),
}));

vi.mock('@/features/auth/use-auth-store', () => ({
  useAuthStore: (selector: (state: { userId: string | null }) => unknown) =>
    selector({ userId: mocks.userId }),
}));

vi.mock('@/features/toast/use-toast-store', () => ({
  useToastStore: Object.assign(
    (selector: (state: { showToast: typeof mocks.showToast }) => unknown) =>
      selector({ showToast: mocks.showToast }),
    { getState: () => ({ showToast: mocks.showToast }) },
  ),
}));

vi.mock('@/database/state/data-store', () => ({
  useDataPackage: (request: { topicId: number }) => ({
    userId: mocks.userId,
    status: mocks.state.topicLoading ? 'loading' : 'ready',
    error: mocks.state.topicError ?? null,
    data:
      request.topicId === 2 ? { topic: mocks.state.topic, items: mocks.state.items } : undefined,
  }),
}));

vi.mock('@/features/audio/use-audio-manager', () => ({
  useAudioManager: () => ({
    playAudio: mocks.playAudio,
    isAudioReady: (filename: string) => mocks.audioReadiness.get(filename) ?? null,
  }),
}));

vi.mock('@/database/models/user-items', () => ({
  default: {
    resetItemsByTopicId: vi.fn(),
  },
}));

vi.mock('@/features/logging/logging-handler', () => ({
  reportInfo: (...args: unknown[]) => mocks.reportInfo(...args),
  reportError: (...args: unknown[]) => mocks.reportError(...args),
}));

vi.mock('@/locales/cs', () => ({
  TEXTS: {
    notAvailable: 'Not available',
    loadingError: 'Loading error',
    resetProgressSuccessToast: 'Reset success',
    resetProgressErrorToast: 'Reset error',
    restartTopicDirectionTitle: 'Restart topic progress',
    restartDirectionProgressDescription: 'Reset one direction?',
    restartProgressCzToEn: 'Reset CZ to EN',
    restartProgressEnToCz: 'Reset EN to CZ',
    noTopicItems: 'No topic items',
    noAudio: 'No audio',
  },
  ARIA_TEXTS: {
    setVolume: 'Nastavit hlasitost',
    volumePercent: (value: number) => `Hlasitost: ${value}%`,
  },
}));

vi.mock('@/components/UI/DelayedNotification', () => ({
  default: ({ message }: any) => <div>{message}</div>,
}));

vi.mock('@/components/UI/Notification', () => ({
  default: ({ children }: any) => <div>{children}</div>,
}));

vi.mock('@/components/UI/buttons/CloseButton', () => ({
  default: ({ onClick }: any) => (
    <button data-testid="close-button" onClick={onClick}>
      close
    </button>
  ),
}));

vi.mock('@/components/UI/OverviewCard', () => ({
  default: ({ children, title, onClose }: any) => (
    <div>
      <h1>{title}</h1>
      <button data-testid="close-button" onClick={onClose}>
        close
      </button>
      {children}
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

vi.mock('@/components/UI/buttons/ListButton', () => ({
  ListButton: ({ onClick, children, disabled }: any) => (
    <button data-testid="item-button" onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
}));

vi.mock('@/features/help/HelpButton', () => ({
  default: ({ className }: { className?: string }) => (
    <div data-testid="help-button" className={className}>
      help
    </div>
  ),
}));

import TopicItemsOverview from '@/features/topics/TopicItemsOverview';
import UserItem from '@/database/models/user-items';

describe('TopicItemsOverview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.userId = 'u1';
    mocks.topicId = '2';
    mocks.state.items = [];
    mocks.state.itemsLoading = false;
    mocks.state.topic = { id: 2, name: 'Topic 2' };
    mocks.state.topicLoading = false;
    mocks.playAudio.mockReset();
    mocks.playAudio.mockResolvedValue(null);
    mocks.audioReadiness = new Map<string, boolean | null>();
  });

  it('renders not found state for invalid topic id', () => {
    mocks.topicId = 'x';

    render(<TopicItemsOverview />);

    expect(mocks.navigate).toHaveBeenCalledWith('/topics');
  });

  it('uses the topics fallback on close', () => {
    render(<TopicItemsOverview />);

    fireEvent.click(screen.getByTestId('close-button'));
    expect(mocks.navigate).toHaveBeenCalledWith('/topics', { replace: true });
  });

  it('renders czech and english values and plays audio on click', () => {
    mocks.state.items = [
      {
        item_id: 10,
        czech: 'pondeli',
        target_text: 'monday',
        audio: 'a.opus',
      },
    ];
    mocks.audioReadiness = new Map([['a.opus', true]]);

    render(<TopicItemsOverview />);

    fireEvent.click(screen.getByTestId('item-button'));

    expect(mocks.playAudio).toHaveBeenCalledWith('a.opus');
  });

  it('disables item play button when audio is not ready', () => {
    mocks.state.items = [
      {
        item_id: 10,
        czech: 'pondeli',
        target_text: 'monday',
        audio: 'a.opus',
      },
    ];
    mocks.audioReadiness = new Map([['a.opus', false]]);

    render(<TopicItemsOverview />);

    expect((screen.getByTestId('item-button') as HTMLButtonElement).disabled).toBe(true);
  });

  it('keeps an audio-backed item enabled while audio is loading', () => {
    mocks.state.items = [
      {
        item_id: 10,
        czech: 'pondeli',
        target_text: 'monday',
        audio: 'a.opus',
      },
    ];
    mocks.audioReadiness = new Map([['a.opus', null]]);

    render(<TopicItemsOverview />);

    expect((screen.getByTestId('item-button') as HTMLButtonElement).disabled).toBe(false);
  });

  it('shows error toast when audio playback fails', async () => {
    mocks.state.items = [
      {
        item_id: 10,
        czech: 'pondeli',
        target_text: 'monday',
        audio: 'a.opus',
      },
    ];
    mocks.audioReadiness = new Map([['a.opus', true]]);
    mocks.playAudio.mockResolvedValue(new Error('play failed'));

    render(<TopicItemsOverview />);

    fireEvent.click(screen.getByTestId('item-button'));

    await waitFor(() => {
      expect(mocks.showToast).toHaveBeenCalledWith('No audio', 'error');
    });
  });

  it('does not try to play audio when item has no audio filename', () => {
    mocks.state.items = [
      {
        item_id: 11,
        czech: 'unor',
        target_text: 'february',
        audio: null,
      },
    ];

    render(<TopicItemsOverview />);

    fireEvent.click(screen.getByTestId('item-button'));
    expect(mocks.playAudio).not.toHaveBeenCalled();
  });

  it('resets topic items in the selected direction and shows success toast', async () => {
    mocks.state.items = [
      {
        item_id: 10,
        czech: 'ahoj',
        target_text: 'hello',
        audio: null,
        is_source_to_target_enabled: true,
        is_target_to_source_enabled: true,
      },
    ];
    vi.mocked(UserItem.resetItemsByTopicId).mockResolvedValue(3);

    render(<TopicItemsOverview />);

    fireEvent.click(screen.getByRole('button', { name: 'Reset CZ to EN' }));

    await waitFor(() => {
      expect(UserItem.resetItemsByTopicId).toHaveBeenCalledWith('u1', 2, 'source_to_target');
      expect(mocks.reportInfo).toHaveBeenCalledWith(
        'Topic 2 source_to_target reset completed: 3 items reset.',
      );
      expect(mocks.showToast).toHaveBeenCalledWith('Reset success', 'success');
    });
  });

  it('shows a reset button for each enabled topic direction', () => {
    mocks.state.items = [{ item_id: 10, is_source_to_target_enabled: false, is_target_to_source_enabled: true }];

    render(<TopicItemsOverview />);

    expect(screen.queryByRole('button', { name: 'Reset CZ to EN' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Reset EN to CZ' })).toBeTruthy();
  });

  it('shows toast and logs error when reset fails', async () => {
    mocks.state.items = [
      {
        item_id: 10,
        czech: 'ahoj',
        target_text: 'hello',
        audio: null,
        is_source_to_target_enabled: true,
        is_target_to_source_enabled: true,
      },
    ];
    vi.mocked(UserItem.resetItemsByTopicId).mockRejectedValue(new Error('boom'));

    render(<TopicItemsOverview />);

    fireEvent.click(screen.getByRole('button', { name: 'Reset CZ to EN' }));

    await waitFor(() => {
      expect(mocks.showToast).toHaveBeenCalledWith('Reset error', 'error');
      expect(mocks.reportError).toHaveBeenCalledWith('Reset error', expect.any(Error));
    });
  });
});
