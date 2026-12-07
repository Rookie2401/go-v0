/** Native GoReview replacement for latin/lexicon-load.ts; the large source strings stay in the pinned remote store, not the IPA. */
import { fetchPublicReferenceText, parseQuotedStringExport } from './referenceData';
import { latinLexicon } from '../../../src/adapters/latin/lexicon';
import { installPriors } from '../../../src/adapters/latin/priors';
import { VULGATE_FORM_PRIORS } from '../../../src/adapters/latin/priors-vulgate';

const BASE = 'grammar/la/source/src/adapters/latin/';
let pending: Promise<number> | undefined;

async function value(file: string, name: string): Promise<string> {
  return parseQuotedStringExport(await fetchPublicReferenceText(BASE + file), name);
}

/** Resolves with the number of remote lexemes added (0 when already loaded); failures remain retryable. */
export function loadLatinLexicon(): Promise<number> {
  const lexicon = latinLexicon();
  if (lexicon.full) return Promise.resolve(0);
  pending ??= Promise.all([
    value('lexicon-full-data.ts', 'FULL_LEXICON'),
    value('lexicon-ls-data.ts', 'LS_LEXICON'),
    value('lexicon-names-data.ts', 'NAMES_LEXICON'),
    value('priors-data.ts', 'FORM_PRIORS'),
  ]).then(([full, ls, names, priors]) => {
    installPriors(priors + '\n' + VULGATE_FORM_PRIORS);
    return lexicon.extend(full) + lexicon.extend(ls) + lexicon.extend(names);
  }).catch((error: unknown) => { pending = undefined; throw error; });
  return pending;
}

export const latinLexiconLoaded = (): boolean => latinLexicon().full;
