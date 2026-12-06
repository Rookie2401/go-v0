import { describe, expect, it } from 'vitest';
import { canonicalAramaicVerse, languageOfHeToken, verseIsAramaic } from '../../packages/biblia/src/data';

describe('Biblia original-language boundaries', () => {
  it('uses the edition morphology to split Daniel 2:4 at the actual word boundary', () => {
    expect(languageOfHeToken('Dan', 2, 4, 'HNcmsa')).toBe('he');
    expect(languageOfHeToken('Dan', 2, 4, 'ANcmsa')).toBe('arc');
    expect(verseIsAramaic({ n: 4, t: '', w: [['x', 'HNcmsa'], ['y', 'ANcmsa']] }, 'Dan', 2)).toBe(false);
  });

  it('covers the canonical Aramaic spans and keeps their neighboring verses Hebrew', () => {
    for (const [book, chapter, verse] of [
      ['Dan', 2, 5], ['Dan', 7, 28], ['Ezra', 4, 8], ['Ezra', 6, 18], ['Ezra', 7, 12], ['Ezra', 7, 26], ['Jer', 10, 11],
    ] as const) expect(canonicalAramaicVerse(book, chapter, verse)).toBe(true);
    for (const [book, chapter, verse] of [
      ['Dan', 2, 3], ['Dan', 8, 1], ['Ezra', 4, 7], ['Ezra', 6, 19], ['Ezra', 7, 11], ['Ezra', 7, 27], ['Jer', 10, 10], ['Jer', 10, 12], ['Gen', 31, 47],
    ] as const) expect(canonicalAramaicVerse(book, chapter, verse)).toBe(false);
  });

  it('uses code metadata for Aramaic phrases outside the long canonical spans', () => {
    expect(languageOfHeToken('Gen', 31, 47, 'ANcmsa')).toBe('arc');
    expect(languageOfHeToken('Gen', 31, 47, 'HNcmsa')).toBe('he');
    expect(languageOfHeToken('Jer', 10, 11, undefined)).toBe('arc');
    expect(languageOfHeToken('Dan', 8, 1, undefined)).toBe('he');
  });
});
