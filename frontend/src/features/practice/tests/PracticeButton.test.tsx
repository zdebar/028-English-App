import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/UI/buttons/StyledButton', () => ({
  default: ({ children, disabled, title, onClick }: any) => (
    <button data-testid="styled-button" disabled={disabled} title={title} onClick={onClick}>
      {children}
    </button>
  ),
}));

vi.mock('@/features/help/HelpText', () => ({
  default: ({ children, className }: any) => (
    <span data-testid="help-text" data-classname={className}>
      {children}
    </span>
  ),
}));

import ControlButton from '@/features/practice/buttons/ControlButton';
import RepeatButton from '@/features/practice/buttons/RepeatButton';

describe('PracticeButton', () => {
  it('passes disabled state to StyledButton', () => {
    render(<ControlButton icon={<span />} label="Audio" onClick={vi.fn()} disabled={true} />);

    const button = screen.getByTestId('styled-button') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it('calls onClick when button is clicked', () => {
    const handleClick = vi.fn();
    render(
      <ControlButton
        icon={<span />}
        label="Play"
        className="absolute bottom-0 right-4"
        onClick={handleClick}
        disabled={false}
      />,
    );

    fireEvent.click(screen.getByTestId('styled-button'));
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it('places the repeat help text below the button', () => {
    render(<RepeatButton onClick={vi.fn()} disabled={false} />);

    expect(screen.getByTestId('help-text').dataset.classname).toBe('absolute bottom-0 left-4');
  });
});
