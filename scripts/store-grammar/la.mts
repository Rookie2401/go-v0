// Latin: the word lists and closed classes of src/adapters/latin, listed for scripts/store-grammar.mts.
import type { PartOfSpeech } from '../../src/core';
import { CLOSED_ROWS } from '../../src/adapters/latin/closed-data';
import { COMPOUNDS, DEFECTIVE_ROWS, EXTRA_ADJS, EXTRA_ADVS, EXTRA_NOUNS, EXTRA_NUMERALS, EXTRA_PREPS, EXTRA_VERBS, HUNDREDS } from '../../src/adapters/latin/lexicon-extra';
import { ADJ_ROWS, ADV_ROWS, CONJ_ROWS, INTJ_ROWS, NOUN_ROWS, PREP_ROWS, PROPER_ROWS, VERB_ROWS } from '../../src/adapters/latin/lexicon-data';
import { FULL_LEXICON } from '../../src/adapters/latin/lexicon-full-data';
import { LS_LEXICON } from '../../src/adapters/latin/lexicon-ls-data';
import { NAMES_LEXICON } from '../../src/adapters/latin/lexicon-names-data';
import { latinLexicon, parseFeats } from '../../src/adapters/latin/lexicon';
import { loadLatinLexicon } from '../../src/adapters/latin/lexicon-load';
import { PRONOUN_BUILT, PRONOUN_TABLES, builtPronounCells, pronounCells } from '../../src/adapters/latin/morph-pronoun';
import type { Cell, ClosedRow as LaClosedRow } from '../../src/adapters/latin/types';
import type { ClosedRow, GrammarProvider, GrammarRow } from './types.mts';

/** The part of speech the analyser gives a conjunction row (ut, cum, si... are SCONJ; the list that decides is private to lexicon.ts). */
function conjPos(lemma: string): PartOfSpeech {
  return (latinLexicon().byLemma.get(lemma) ?? []).find((l) => l.kind === 'conj')?.pos ?? 'CONJ';
}

const clean = (o: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0)));

/** The seed rows, which are arrays (lexicon-data.ts / lexicon-extra.ts). */
function seedRows(): GrammarRow[] {
  const out: GrammarRow[] = [];
  const noun = (set: string, rows: ReadonlyArray<readonly [string, string, string, string, number]>): void => {
    for (const [lemma, gen, gender, gloss, count] of rows) out.push({ lemma, pos: 'NOUN', gloss, set, cls: clean({ gen, gender, count }) });
  };
  noun('seed-nouns', NOUN_ROWS);
  noun('extra-nouns', EXTRA_NOUNS);
  for (const [lemma, gen, gender, gloss, count, origin] of PROPER_ROWS) out.push({ lemma, pos: 'PROPN', gloss, set: 'seed-proper-names', cls: clean({ gen, gender, count, origin }) });
  const adj = (set: string, rows: ReadonlyArray<readonly [string, string, string, string, string, number, string?, string?]>): void => {
    for (const [lemma, type, fem, neut, gloss, count, cmpStem, supStem] of rows) out.push({ lemma, pos: 'ADJ', gloss, set, cls: clean({ type, fem, neut, count, cmpStem, supStem }) });
  };
  adj('seed-adjectives', ADJ_ROWS);
  adj('extra-adjectives', EXTRA_ADJS);
  const verb = (set: string, rows: ReadonlyArray<readonly [string, string, string, string, string, string, string, number]>): void => {
    for (const [lemma, inf, perf, sup, conj, kind, gloss, count] of rows) out.push({ lemma, pos: 'VERB', gloss, set, cls: clean({ inf, perf, sup, conj, kind, count }) });
  };
  verb('seed-verbs', VERB_ROWS);
  verb('extra-verbs', EXTRA_VERBS);
  const adv = (set: string, rows: ReadonlyArray<readonly [string, string, number]>): void => {
    for (const [lemma, gloss, count] of rows) out.push({ lemma, pos: 'ADV', gloss, set, cls: clean({ count }) });
  };
  adv('seed-adverbs', ADV_ROWS);
  adv('extra-adverbs', EXTRA_ADVS);
  for (const [lemma, cases, gloss, count] of [...PREP_ROWS, ...EXTRA_PREPS]) out.push({ lemma, pos: 'ADP', gloss, set: 'seed-prepositions', cls: clean({ cases, count }) });
  for (const [lemma, gloss, count] of CONJ_ROWS) out.push({ lemma, pos: conjPos(lemma), gloss, set: 'seed-conjunctions', cls: clean({ count }) });
  for (const [lemma, gloss, count] of INTJ_ROWS) out.push({ lemma, pos: 'INTJ', gloss, set: 'seed-interjections', cls: clean({ count }) });
  for (const [lemma, gloss, count] of EXTRA_NUMERALS) out.push({ lemma, pos: 'NUM', gloss, set: 'extra-numerals', cls: clean({ kind: 'I', count }) });
  // the analyser reads each hundred as the plural lemma (ducenti), a plural-only first and second declension numeral
  for (const [lemma, gloss] of HUNDREDS) out.push({ lemma: lemma.replace(/us$/, 'i'), pos: 'NUM', gloss, set: 'hundreds', cls: clean({ kind: 'P', listedAs: lemma }) });
  for (const c of COMPOUNDS) out.push({ lemma: c.lemma, pos: 'VERB', gloss: c.gloss, set: 'compound-verbs', cls: clean({ base: c.base, pres: c.pres, perf: c.perf, ppp: c.ppp, count: c.count }) });
  return out;
}

const FREQ_LETTERS = new Set(['A', 'B', 'C', 'D', 'E', 'F']);
const lines = (text: string): string[][] => text.split('\n').filter((l) => l.length > 0).map((l) => l.split('\t'));
const freqOf = (x: string | undefined): Record<string, unknown> => (x === undefined || x === '' ? {} : FREQ_LETTERS.has(x) ? { freq: x } : { count: Number(x) });

/** One of the tab-separated lists (the line formats are those of lexicon.ts extend()). */
function tsvRows(set: string, text: string): GrammarRow[] {
  const out: GrammarRow[] = [];
  for (const f of lines(text)) {
    switch (f[0]) {
      case 'N': out.push({ lemma: f[1]!, pos: /^[A-Z]/.test(f[1]!) ? 'PROPN' : 'NOUN', gloss: f[5], set, cls: clean({ gen: f[2], gender: f[3], ...freqOf(f[4]) }) }); break;
      case 'V': out.push({ lemma: f[1]!, pos: 'VERB', gloss: f[8], set, cls: clean({ inf: f[2], perf: f[3], sup: f[4], conj: f[5], kind: f[6], ...freqOf(f[7]) }) }); break;
      case 'A': out.push({ lemma: f[1]!, pos: 'ADJ', gloss: f[6], set, cls: clean({ type: f[2], fem: f[3], neut: f[4], cmpStem: f[7], supStem: f[8], ...freqOf(f[5]) }) }); break;
      case 'D': out.push({ lemma: f[1]!, pos: 'ADV', gloss: f[3], set, cls: clean({ cmp: f[4], sup: f[5], degree: f[6], ...freqOf(f[2]) }) }); break;
      case 'R': out.push({ lemma: f[1]!, pos: 'ADP', gloss: f[4], set, cls: clean({ cases: f[2] ? [f[2]] : [], ...freqOf(f[3]) }) }); break;
      case 'C': out.push({ lemma: f[1]!, pos: conjPos(f[1]!), gloss: f[3], set, cls: clean({ ...freqOf(f[2]) }) }); break;
      case 'I': out.push({ lemma: f[1]!, pos: 'INTJ', gloss: f[3], set, cls: clean({ ...freqOf(f[2]) }) }); break;
      case 'M': out.push({ lemma: f[1]!, pos: 'NUM', gloss: f[4], set, cls: clean({ kind: f[2], ...freqOf(f[3]) }) }); break;
      case 'K': out.push({ lemma: f[1]!, pos: 'VERB', gloss: f[7], set, cls: clean({ base: f[2], pres: f[3], perf: f[4], ppp: f[5], ...freqOf(f[6]) }) }); break;
      default: break;
    }
  }
  return out;
}

const closedFromRow = (row: LaClosedRow, set: string): ClosedRow[] => row.forms.map(([form, feats]) => ({ form, lemma: row.lemma, pos: row.pos, features: parseFeats(feats), gloss: row.gloss, set }));
const closedFromCells = (lemma: string, pos: PartOfSpeech, gloss: string, cells: readonly Cell[], set: string): ClosedRow[] =>
  cells.filter((c) => !c.periphrastic).map((c) => ({ form: c.form, lemma, pos, features: c.features, gloss, set }));

const provider: GrammarProvider = {
  lang: 'la',
  sources: ['src/adapters/latin', 'src/adapters/la.ts', 'packages/language-packs/src/packs/la.ts'],
  rights: [
    'The word lists are William Whitaker\'s Words (DICTLINE.GEN, free for any use; the kigawas/whitakers-words redistribution is MIT) and, for headwords Whitaker lacks, Lewis & Short, A Latin Dictionary (1879), Perseus TEI edition, CC BY-SA 4.0; the Lewis & Short glosses are shortened paraphrases.',
    'The closed classes, endings and paradigm logic are the project\'s own work, ported from its Romance app; the 146 Vulgate names come from Wiktionary name entries (CC BY-SA 4.0, via kaikki.org) plus hand-written rows. The counts only rank rows (occurrences in the public-domain Clementine Vulgate).',
    'The treebank form priors (Perseus AGLDT, CC BY-SA 3.0) are shipped in source/ only as form to reading counts, with no text. The licence of the pack\'s own tables beyond what docs/latin/ADAPTER.md states is not stated in THIRD-PARTY-NOTICES.md for Latin.',
  ],
  async lexemes() {
    // the full lexicon is also what registers the part of speech of each conjunction row, so load it first (idempotent)
    await loadLatinLexicon();
    return [
      ...seedRows(),
      ...tsvRows('whitaker-full', FULL_LEXICON),
      ...tsvRows('lewis-short', LS_LEXICON),
      ...tsvRows('vulgate-names', NAMES_LEXICON),
    ];
  },
  closed() {
    const out: ClosedRow[] = [];
    for (const row of CLOSED_ROWS) out.push(...closedFromRow(row, 'closed-rows'));
    for (const row of DEFECTIVE_ROWS) out.push(...closedFromRow(row, 'defective-verbs'));
    for (const lemma of Object.keys(PRONOUN_TABLES)) out.push(...closedFromCells(lemma, 'PRON', '', pronounCells(lemma) ?? [], 'pronoun-tables'));
    for (const spec of PRONOUN_BUILT) out.push(...closedFromCells(spec.lemma, 'PRON', spec.gloss, builtPronounCells(spec), 'pronoun-built'));
    return out;
  },
  notes: [
    'Rows state a lemma, its class and principal parts; the endings and stem rules (morph-noun.ts, morph-verb.ts, verb-tables.ts, morphology.ts, paradigm.ts) are code, in source/ only. The check calls the analyser\'s own paradigm().',
    'Adverbs formed from adjectives (clare, fortiter) and the comparative adverbs are built by rule and have no row; neither do prior and a few stand-alone comparatives.',
    'Words in no list are guessed by ending (guess.ts); proper names without a list row are built by rule. The sentence and agreement rules (syntax.ts, agreement.ts, constructions.ts, context.ts, sentence.ts) are code.',
    'The form priors (priors-data.ts, priors-vulgate.ts) decide which reading of an ambiguous written form comes first; they are rankings, not word lists, and have no rows. Gloss leads (gloss-data.ts) only reorder meanings.',
    'The seed list wins over the full list for a lemma in both (the analyser skips the later row), so some rows of the later sets are shadowed in the analyser; counts (count) are Vulgate occurrences, freq is Whitaker\'s letter A to F.',
    'A conjunction row\'s part of speech (SCONJ or CONJ) is taken from the analyser\'s own lexeme for it; a capitalised noun row of a full list is read as a proper noun, as the analyser does.',
    'PRONOUN_COMPOSITES (lexicon-extra.ts) is not read by the analyser and has no rows; the pronoun tables and built pronouns are listed as closed forms with the analyser\'s own cells.',
    'Hundreds are exported under the plural lemma the analyser uses (ducenti, listed as ducentus), cls.listedAs names the list spelling.',
  ],
};

export default provider;
