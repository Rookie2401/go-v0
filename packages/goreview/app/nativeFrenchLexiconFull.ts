/** Native GoReview replacement for french/lexicon-full.ts; the generated lemma table is fetched on first French use. */
import type { PartOfSpeech } from '../../../src/core';
import { normalizeFr } from '../../../src/adapters/french/orth';
import { fetchPublicReferenceText, parseFrenchStringTable } from './referenceData';

export const FR_FULL_SOURCE_ID = 'kaikki-fr@2026-10-30';
const POS_LIST = ['NOUN', 'VERB', 'ADJ', 'ADV', 'PROPN', 'INTJ'] as const;
const POS_BIT: Readonly<Record<string, number>> = { NOUN: 0, VERB: 1, ADJ: 2, ADV: 3, PROPN: 4, INTJ: 5 };
const GENDER_SHIFT = 6, DATED_SHIFT = 8, H_SHIFT = 14, PRON_BIT = 20;
const GENDER_NAME = [undefined, 'Masc', 'Fem', 'Fem,Masc'] as const;

let map: Map<string, number> | undefined;
let pending: Promise<void> | undefined;
let parseCount = 0;
const waiting: Array<() => void> = [];

function parse(data: Readonly<Record<string, string>>): Map<string, number> {
  parseCount++;
  const m = new Map<string, number>();
  for (let p = 0; p < POS_LIST.length; p++) {
    const pos = POS_LIST[p]!;
    const text = data[pos] ?? '';
    let i = 0;
    while (i < text.length) {
      let j = text.indexOf('\n', i);
      if (j < 0) j = text.length;
      let lemmaEnd = j, g = 0, flags = 0;
      for (let k = j - 1; k >= i && k >= j - 4; k--) {
        if (text.charCodeAt(k) === 33) {
          lemmaEnd = k;
          for (let q = k + 1; q < j; q++) { const c = text.charCodeAt(q); flags |= c === 112 ? 1 : c === 111 ? 2 : c === 104 ? 4 : 0; }
          break;
        }
      }
      if (lemmaEnd - 2 >= i && text.charCodeAt(lemmaEnd - 2) === 47) {
        const c = text.charCodeAt(lemmaEnd - 1);
        g = c === 109 ? 1 : c === 102 ? 2 : 3;
        lemmaEnd -= 2;
      }
      const key = normalizeFr(text.slice(i, lemmaEnd));
      i = j + 1;
      let mask = (m.get(key) ?? 0) | (1 << POS_BIT[pos]!);
      if (p === 0) mask |= g << GENDER_SHIFT;
      if (flags & 2) mask |= 1 << (DATED_SHIFT + p);
      if (flags & 4) mask |= 1 << (H_SHIFT + p);
      if (flags & 1) mask |= 1 << PRON_BIT;
      m.set(key, mask);
    }
  }
  return m;
}

export function loadFrenchLexicon(): Promise<void> {
  if (map) return Promise.resolve();
  pending ??= fetchPublicReferenceText('grammar/fr/source/src/adapters/french/lexicon-full-data.ts')
    .then(parseFrenchStringTable).then((data) => { map = parse(data); pending = undefined; for (const cb of waiting.splice(0)) cb(); })
    .catch((error: unknown) => { pending = undefined; throw error; });
  return pending;
}

export const frenchLexiconLoaded = (): boolean => map !== undefined;
export const frenchLexiconParseCount = (): number => parseCount;
export const frenchLexiconSize = (): number => map?.size ?? 0;
export function onFrenchLexiconLoaded(cb: () => void): void { if (map) cb(); else waiting.push(cb); }
const maskOf = (lemma: string): number => map?.get(normalizeFr(lemma)) ?? 0;

export function fullLemma(lemma: string, pos?: PartOfSpeech): boolean {
  const mask = maskOf(lemma);
  if (!mask) return false;
  if (pos === undefined) return (mask & 63) !== 0;
  const b = POS_BIT[pos];
  return b !== undefined && (mask & (1 << b)) !== 0;
}
export function fullGender(lemma: string): 'Masc' | 'Fem' | 'Fem,Masc' | undefined { return GENDER_NAME[(maskOf(lemma) >> GENDER_SHIFT) & 3]; }
export function fullFlags(lemma: string, pos: PartOfSpeech): { pronominal?: boolean; dated?: boolean; hAspire?: boolean } | undefined {
  const mask = maskOf(lemma);
  const b = POS_BIT[pos];
  if (b === undefined || !(mask & (1 << b))) return undefined;
  const out: { pronominal?: boolean; dated?: boolean; hAspire?: boolean } = {};
  if (pos === 'VERB' && mask & (1 << PRON_BIT)) out.pronominal = true;
  if (mask & (1 << (DATED_SHIFT + b))) out.dated = true;
  if (mask & (1 << (H_SHIFT + b))) out.hAspire = true;
  return out;
}
export function fullPosOf(lemma: string): PartOfSpeech[] {
  const mask = maskOf(lemma), out: PartOfSpeech[] = [];
  for (let p = 0; p < POS_LIST.length; p++) if (mask & (1 << p)) out.push(POS_LIST[p] as PartOfSpeech);
  return out;
}
