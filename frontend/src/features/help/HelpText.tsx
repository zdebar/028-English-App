import { useHelpStore } from './use-help-store';
import type { HTMLAttributes, JSX } from 'react';

/**
 * HelpText component for displaying contextual hints.
 * Manages visibility based on the help store 'isHelpOpened' state.
 */
export default function HelpText(
  props: Readonly<HTMLAttributes<HTMLParagraphElement>>,
): JSX.Element | null {
  const { children, className = '', ...paragraphProps } = props;
  const isHelpOpened = useHelpStore((state) => state.isHelpOpened);

  if (!isHelpOpened) {
    return null;
  }

  return (
    <p
      {...paragraphProps}
      className={`font-headings text-help pointer-events-none absolute z-200 overflow-hidden px-2 text-xl font-bold text-ellipsis whitespace-nowrap ${className}`}
    >
      {children}
    </p>
  );
}
