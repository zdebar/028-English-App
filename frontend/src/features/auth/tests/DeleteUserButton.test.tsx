import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  userId: 'u1' as string | null,
  handleLogout: vi.fn(),
  showToast: vi.fn(),
  saveCurrentThemeAsGuest: vi.fn(),
  deleteAllByUserId: vi.fn(),
  deleteUserLessons: vi.fn(),
  deleteUserLanguages: vi.fn(),
  deleteSyncRow: vi.fn(),
  rpc: vi.fn(),
  signOut: vi.fn(),
  reportError: vi.fn(),
  reportInfo: vi.fn(),
}));

vi.mock('@/features/auth/use-auth-store', () => ({
  useAuthStore: (
    selector: (state: {
      userId: string | null;
      handleLogout: typeof mocks.handleLogout;
    }) => unknown,
  ) => selector({ userId: mocks.userId, handleLogout: mocks.handleLogout }),
}));

vi.mock('@/features/toast/use-toast-store', () => ({
  useToastStore: (selector: (state: { showToast: typeof mocks.showToast }) => unknown) =>
    selector({ showToast: mocks.showToast }),
}));

vi.mock('@/features/theme/use-theme-store', () => ({
  useThemeStore: (
    selector: (state: {
      saveCurrentThemeAsGuest: typeof mocks.saveCurrentThemeAsGuest;
    }) => unknown,
  ) =>
    selector({
      saveCurrentThemeAsGuest: mocks.saveCurrentThemeAsGuest,
    }),
}));

vi.mock('@/database/models/user-items', () => ({
  default: {
    deleteByUserId: (...args: unknown[]) => mocks.deleteAllByUserId(...args),
  },
}));

vi.mock('@/database/models/metadata', () => ({
  default: {
    deleteSyncRow: (...args: unknown[]) => mocks.deleteSyncRow(...args),
  },
}));


vi.mock('@/database/models/user-lessons', () => ({
  default: { removeByUserId: (...args: unknown[]) => mocks.deleteUserLessons(...args) },
}));

vi.mock('@/database/models/user-languages', () => ({
  default: { removeByUserId: (...args: unknown[]) => mocks.deleteUserLanguages(...args) },
}));

vi.mock('@/config/supabase.config', () => ({
  supabaseInstance: {
    rpc: (...args: unknown[]) => mocks.rpc(...args),
    auth: {
      signOut: (...args: unknown[]) => mocks.signOut(...args),
    },
  },
}));

vi.mock('@/locales/cs', () => ({
  TEXTS: {
    deleteUserButtonTitle: 'Delete user',
    deleteUserModalText: 'Confirm delete',
    deleteUserSuccessToast: 'Delete success',
    deleteUserErrorToast: 'Delete error',
  },
}));

vi.mock('@/types/table.types', () => ({
  TableName: {
    UserItems: 'user_items',
    UserLessons: 'user_lessons',
  },
}));

vi.mock('@/features/logging/logging-handler', () => ({
  reportError: (...args: unknown[]) => mocks.reportError(...args),
  reportInfo: (...args: unknown[]) => mocks.reportInfo(...args),
}));

vi.mock('@/features/modal/ButtonWithModal', () => ({
  default: ({ disabled, onConfirm, children }: any) => (
    <button data-testid="button-with-modal" disabled={disabled} onClick={() => onConfirm?.()}>
      {children}
    </button>
  ),
}));

import DeleteUserButton from '../DeleteUserButton';

describe('DeleteUserButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.userId = 'u1';

    mocks.rpc.mockResolvedValue({ data: true, error: null });
    mocks.deleteAllByUserId.mockResolvedValue(0);
    mocks.deleteSyncRow.mockResolvedValue(true);
    mocks.saveCurrentThemeAsGuest.mockReturnValue(undefined);
    mocks.handleLogout.mockResolvedValue(undefined);
    mocks.signOut.mockResolvedValue({ error: null });
  });

  it('is disabled when user is not available', () => {
    mocks.userId = null;

    render(<DeleteUserButton />);

    expect((screen.getByTestId('button-with-modal') as HTMLButtonElement).disabled).toBe(true);
  });

  it('runs delete flow and shows success toast', async () => {
    render(<DeleteUserButton />);

    fireEvent.click(screen.getByTestId('button-with-modal'));

    await waitFor(() => {
      expect(mocks.saveCurrentThemeAsGuest).toHaveBeenCalled();
      expect(mocks.rpc).toHaveBeenCalledWith('hard_delete_user');
      expect(mocks.handleLogout).toHaveBeenCalledWith({
        skipSync: true,
        scope: 'local',
      });
      expect(mocks.showToast).toHaveBeenCalledWith('Delete success', 'success');
    });
  });

  it('shows error toast and logs error when delete function fails', async () => {
    mocks.rpc.mockResolvedValue({ error: { message: 'failed' } });

    render(<DeleteUserButton />);
    fireEvent.click(screen.getByTestId('button-with-modal'));

    await waitFor(() => {
      expect(mocks.showToast).toHaveBeenCalledWith('Delete error', 'error');
      expect(mocks.reportError).toHaveBeenCalledWith('Error deleting user', expect.any(Error));
    });
    expect(mocks.deleteAllByUserId).not.toHaveBeenCalled();
    expect(mocks.deleteSyncRow).not.toHaveBeenCalled();
    expect(mocks.handleLogout).not.toHaveBeenCalled();
    expect(mocks.saveCurrentThemeAsGuest).not.toHaveBeenCalled();
  });

  it('logs local cleanup failures but completes the confirmed remote deletion flow', async () => {
    mocks.deleteAllByUserId.mockRejectedValue(new Error('local cleanup failed'));

    render(<DeleteUserButton />);
    fireEvent.click(screen.getByTestId('button-with-modal'));

    await waitFor(() => {
      expect(mocks.showToast).toHaveBeenCalledWith('Delete success', 'success');
    });
    expect(mocks.reportError).toHaveBeenCalledWith(
      'Local account cleanup was incomplete',
      expect.anything(),
    );
    expect(mocks.handleLogout).toHaveBeenCalledWith({
      skipSync: true,
      scope: 'local',
    });
  });
});
