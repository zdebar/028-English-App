import { useState, useCallback } from 'react';

export const NBSP = '\u00A0';

/**
 * Hook for managing hint progression across two sections.
 *
 * @param lengthFirst - Maximum number of hints available for the first section
 * @param lengthSecond - Maximum number of hints available for the second section
 *
 * @returns Object containing:
 *   - `plusHint` - Callback to increment hint index
 *   - `targetHinted` - Current hint count for the selected target language
 *   - `czechHinted` - Current hint count for czech (0 to lengthSecond)
 *   - `index` - Current absolute hint index
 *   - `reset` - Callback to reset hint index to 0
 *
 * Usage:
 *  - `from Czech to target language` - reveal target text with hints
 *  - `from target language to Czech` - reveal target text, then Czech
 */
export function useHint(czech: string = '', targetText: string = '') {
  const [index, setIndex] = useState(0);

  const plusHint = useCallback(() => {
    setIndex((prev) => prev + 1);
  }, []);

  const targetRevealedLength = Math.min(index, targetText.length);
  const czechRevealedLength = Math.min(Math.max(index - targetText.length, 0), czech.length);

  const targetHinted = targetText.slice(0, targetRevealedLength) || NBSP;
  const czechHinted = czech.slice(0, czechRevealedLength) || NBSP;

  const resetHint = useCallback(() => {
    setIndex(0);
  }, []);

  return {
    plusHint,
    targetHinted,
    czechHinted,
    index,
    resetHint,
  };
}
