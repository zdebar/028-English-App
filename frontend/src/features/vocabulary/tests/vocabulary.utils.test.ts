import { describe, expect, it, vi } from 'vitest';

vi.mock('@/config/config', () => ({
  default: {
    database: {
      nullReplacementDate: '1970-01-01T00:00:00.000Z',
    },
  },
}));


import {
  compareCzechStrings,
  filterSortedWords,
  formatVocabularyDateTime,
  hasVocabularyDate,
} from '@/features/vocabulary/vocabulary.utils';

describe('vocabulary.utils', () => {
  it('recognizes missing and null-replacement vocabulary dates', () => {
    expect(hasVocabularyDate(undefined)).toBe(false);
    expect(hasVocabularyDate(null)).toBe(false);
    expect(hasVocabularyDate('1970-01-01T00:00:00.000Z')).toBe(false);
    expect(hasVocabularyDate('2026-02-28T14:20:00.000Z')).toBe(true);
  });

  it('formats a Czech numeric date with hours and minutes in the device timezone', () => {
    expect(formatVocabularyDateTime('2026-02-28T14:20:00')).toMatch(
      /^28\. 2\. 2026[, ]+14:20$/,
    );
  });

  it('returns empty text for missing, null-replacement, and invalid dates', () => {
    expect(formatVocabularyDateTime(undefined)).toBe('');
    expect(formatVocabularyDateTime(null)).toBe('');
    expect(formatVocabularyDateTime('1970-01-01T00:00:00.000Z')).toBe('');
    expect(formatVocabularyDateTime('invalid')).toBe('');
  });

  it('filterSortedWords filters by prefix from pre-sorted arrays and respects visibleCount', () => {
    const words = [
      { czech: 'Banán', target_text: 'Banana' },
      { czech: 'auto', target_text: 'Car' },
      { czech: 'Ahoj', target_text: 'Hello' },
    ] as any;

    const sortedByCzech = [...words].sort((a, b) => a.czech.localeCompare(b.czech));
    const czechResult = filterSortedWords(sortedByCzech, 'a', 'czech', 10);
    expect(czechResult.map((x: any) => x.czech)).toEqual(['Ahoj', 'auto']);

    const sortedByEnglish = [...words].sort((a, b) => a.target_text.localeCompare(b.target_text));
    const englishResult = filterSortedWords(sortedByEnglish, 'b', 'target_text', 10);
    expect(englishResult.map((x: any) => x.target_text)).toEqual(['Banana']);

    const limitedResult = filterSortedWords(sortedByCzech, 'a', 'czech', 1);
    expect(limitedResult).toHaveLength(1);
  });

  it('filters an extended English prefix when punctuation sorts before its matches', () => {
    const sortedByEnglish = [
      { target_text: 't-shirt' },
      { target_text: 'table' },
      { target_text: 'talk' },
      { target_text: 'tall' },
    ] as any;

    const singleLetterResult = filterSortedWords(sortedByEnglish, 't', 'target_text', 10);
    expect(singleLetterResult.map((item: any) => item.target_text)).toEqual([
      't-shirt',
      'table',
      'talk',
      'tall',
    ]);

    const extendedResult = filterSortedWords(sortedByEnglish, ' TA ', 'target_text', 10);
    expect(extendedResult.map((item: any) => item.target_text)).toEqual([
      'table',
      'talk',
      'tall',
    ]);
  });

  it('filterSortedWords handles Czech diacritics in search term', () => {
    const words = [
      { czech: 'čaj', target_text: 'tea' },
      { czech: 'cena', target_text: 'price' },
      { czech: 'čepice', target_text: 'cap' },
      { czech: 'dům', target_text: 'house' },
      { czech: 'dopis', target_text: 'letter' },
    ] as any;

    const sortedByCzech = [...words].sort((a, b) => a.czech.localeCompare(b.czech, 'cs'));

    const exactDiacritics = filterSortedWords(sortedByCzech, 'č', 'czech', 10);
    expect(exactDiacritics.map((x: any) => x.czech)).toEqual(['čaj', 'čepice']);

    const withoutDiacritics = filterSortedWords(sortedByCzech, 'c', 'czech', 10);
    expect(withoutDiacritics.map((x: any) => x.czech)).toEqual(['cena']);

    const dWords = filterSortedWords(sortedByCzech, 'd', 'czech', 10);
    expect(dWords.map((x: any) => x.czech)).toEqual(['dopis', 'dům']);
  });

  it('Czech locale sorting works for the whole word, not just first letter', () => {
    const words = ['ca', 'cb', 'čaj', 'čáp', 'da', 'ďas'];
    const sorted = [...words].sort(compareCzechStrings);

    expect(sorted).toEqual(['ca', 'cb', 'čaj', 'čáp', 'da', 'ďas']);
  });

  it('sorts diacritics after base letters for Czech words', () => {
    const words = ['ěra', 'eva', 'íra', 'ivan', 'čaj', 'citron', 'ďábel', 'darek'];
    const sorted = [...words].sort(compareCzechStrings);

    expect(sorted).toEqual(['citron', 'čaj', 'darek', 'ďábel', 'eva', 'ěra', 'ivan', 'íra']);
  });
});
