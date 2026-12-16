import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/locales/cs', () => ({
  TEXTS: {
    loadingMessage: 'Loading',
    notAvailable: 'Not available',
  },
}));

vi.mock('@/components/UI/buttons/CloseButton', () => ({
  default: ({ onClick }: any) => (
    <button data-testid="close-button" onClick={onClick}>
      close
    </button>
  ),
}));

import OverviewCard from '@/components/UI/OverviewCard';

describe('OverviewCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the title as a visible page heading and keeps only the close action in the header', () => {
    const onClose = vi.fn();

    render(
      <OverviewCard title="English title" onClose={onClose}>
        Content
      </OverviewCard>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'English title' })).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('close-button'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows a loading title when the screen title is not available yet', () => {
    render(<OverviewCard loading />);

    expect(screen.getByRole('heading', { level: 1, name: 'Loading' })).toBeTruthy();
  });
});
