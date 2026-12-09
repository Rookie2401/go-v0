/**
 * The analysers Biblia reads with, by language: the very modules the GoLearn extension loads (its `analysers/<lang>.ts` re-export them), so
 * the unit ids Biblia records and paints are GoLearn's and GoReview's. The seven of Biblia and its translation editions are part of every
 * build, as they have always been. An analyser that only one edition needs is NOT: the Latin one, with its word list of several megabytes,
 * belongs to the Augustine edition's build alone, which installs it here before the app starts (latin.ts, from main.ts); Biblia's own
 * bundle and the translation editions' carry none of it.
 */
import type { LanguageAdapter } from '../../../src/core';
import { heAdapter } from '../../../src/adapters/he';
import { elAdapter } from '../../../src/adapters/el';
import { hiAdapter } from '../../../src/adapters/hi';
import { thAdapter } from '../../../src/adapters/th';
import { deAdapter } from '../../../src/adapters/de';
import { esAdapter } from '../../../src/adapters/es';
import { arcAdapter } from '../../../src/adapters/arc';
import type { BibliaLang } from './canon';

export type ReadLang = BibliaLang | 'arc';

const INSTALLED: Partial<Record<ReadLang, LanguageAdapter>> = { he: heAdapter, arc: arcAdapter, el: elAdapter, hi: hiAdapter, th: thAdapter, de: deAdapter, es: esAdapter };

/** Makes `adapter` the analyser of a language whose analyser is not part of every build (Latin). */
export function installAdapter(lang: ReadLang, adapter: LanguageAdapter): void { INSTALLED[lang] = adapter; }

export const hasAdapter = (lang: ReadLang): boolean => INSTALLED[lang] !== undefined;

/** The analyser of a language. Throws for one that was never installed: a build that reads Latin must install it first. */
export function adapterFor(lang: ReadLang): LanguageAdapter {
  const adapter = INSTALLED[lang];
  if (!adapter) throw new Error(`The ${lang} analyser is not part of this build.`);
  return adapter;
}
