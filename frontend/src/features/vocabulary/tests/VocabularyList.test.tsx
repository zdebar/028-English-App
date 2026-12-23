import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/config/config', () => ({
  default: {
    vocabulary: {
      itemsPerBatch: 2,
    },
    loading: {
      dataStateDelayMs: 0,
    },
  },
}));

vi.mock('@/locales/cs', () => ({
  TEXTS: {
    vocabularyOverview: 'Vocabulary overview',
    enterPrompt: 'Search',
    noStartedVocabulary: 'No started vocabulary',
    more: 'and more words',
  },
}));

vi.mock('@/components/UI/buttons/ListButton', () => ({
  ListButton: ({ onClick, children, disabled }: any) => (
    <button data-testid="rect-btn" onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
}));

vi.mock('@/components/UI/buttons/CloseButton', () => ({
  default: ({ onClick }: any) => (
    <button data-testid="close-btn" onClick={onClick}>
      close
    </button>
  ),
}));

vi.mock('@/features/vocabulary/DirectionToggle', () => ({
  default: ({ onChange }: any) => (
    <button data-testid="direction-dd" onClick={() => onChange('target_text')}>
      direction
    </button>
  ),
}));

vi.mock('@/components/UI/DelayedNotification', () => ({
  default: ({ message }: any) => <>{message}</>,
}));

import VocabularyList from '@/features/vocabulary/VocabularyList';

describe('VocabularyList', () => {
  const setSearchTerm = vi.fn();
  const setDisplayField = vi.fn();
  const setVisibleCount = vi.fn();
  const onSelect = vi.fn();
  const onClose = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders words and calls onSelect with visible index', () => {
    render(
      <VocabularyList
        filteredWords={[
          { item_id: 1, czech: 'ahoj', target_text: 'hello' } as any,
          { item_id: 2, czech: 'auto', target_text: 'car' } as any,
        ]}
        loading={false}
        visibleCount={2}
        displayField="czech"
        searchTerm=""
        setSearchTerm={setSearchTerm}
        setDisplayField={setDisplayField}
        setVisibleCount={setVisibleCount}
        onSelect={onSelect}
        onClose={onClose}
      />,
    );

    fireEvent.click(screen.getAllByTestId('rect-btn')[0]);
    expect(onSelect).toHaveBeenCalledWith(0);

    fireEvent.click(screen.getByTestId('close-btn'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Vocabulary overview' })).toBeTruthy();
  });

  it('shows load more button and increases visible count', () => {
    render(
      <VocabularyList
        filteredWords={[
          { item_id: 1, czech: 'ahoj', target_text: 'hello' } as any,
          { item_id: 2, czech: 'auto', target_text: 'car' } as any,
          { item_id: 3, czech: 'dům', target_text: 'house' } as any,
        ]}
        loading={false}
        visibleCount={1}
        displayField="czech"
        searchTerm=""
        setSearchTerm={setSearchTerm}
        setDisplayField={setDisplayField}
        setVisibleCount={setVisibleCount}
        onSelect={onSelect}
        onClose={onClose}
      />,
    );

    fireEvent.click(screen.getByText(/and more words/i));
    expect(setVisibleCount).toHaveBeenCalledWith(3);
  });

  it('updates search and display field', () => {
    render(
      <VocabularyList
        filteredWords={[]}
        loading={false}
        visibleCount={1}
        displayField="czech"
        searchTerm=""
        setSearchTerm={setSearchTerm}
        setDisplayField={setDisplayField}
        setVisibleCount={setVisibleCount}
        onSelect={onSelect}
        onClose={onClose}
      />,
    );

    const searchInput = screen.getByPlaceholderText('Search');
    fireEvent.change(searchInput, { target: { value: 'abc' } });
    expect(setSearchTerm).toHaveBeenCalledWith('abc');

    fireEvent.click(screen.getByTestId('direction-dd'));
    expect(setDisplayField).toHaveBeenCalledWith('target_text');
  });
});
