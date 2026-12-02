// Thai: the word lists, the classifier table, the headword list and the orthography tables of src/adapters/thai, listed for
// scripts/store-grammar.mts. Thai does not inflect: the analyser's paradigm() answers `kind: none`, so there are no generated forms.
import type { PartOfSpeech } from '../../src/core';
import type { LexEntry } from '../../src/adapters/shared';
import { thLexicon } from '../../src/adapters/th';
import { CAST_NAMES } from '../../src/adapters/thai/names';
import { CLASSIFIER_ENTRIES, CLASSIFIER_ROWS } from '../../src/adapters/thai/classifiers';
import { CORE_ENTRIES, CORE_ROWS } from '../../src/adapters/thai/lexicon-core';
import { EVERYDAY_ENTRIES, EVERYDAY_ROWS } from '../../src/adapters/thai/lexicon-everyday';
import { BIBLE_ENTRIES, BIBLE_ROWS } from '../../src/adapters/thai/lexicon-bible';
import { LADDER_ENTRIES, LADDER_ROWS } from '../../src/adapters/thai/lexicon-ladder';
import { ANNOTATE_EXISTING, FUNCTION_ENTRIES, FUNCTION_ROWS } from '../../src/adapters/thai/function-words';
import type { ThaiRow } from '../../src/adapters/thai/entries';
import { THAI_DICTIONARY_ID, THAI_DICTIONARY_WORDS } from '../../src/adapters/thai/dictionary-words-data';
import { THAI_ORTH_EXCEPTIONS, THAI_ORTH_SETTLED, THAI_ORTH_SPLITS } from '../../src/adapters/thai/orth-exceptions';
import { PHRASE_UNITS } from '../../src/adapters/thai/phrases';
import type { ClosedRow, GrammarProvider, GrammarRow } from './types.mts';

const CLOSED_POS = new Set<string>(['PRON', 'ADP', 'CONJ', 'SCONJ', 'PART', 'AUX', 'DET', 'NUM', 'INTJ']);

const POS_OF: Readonly<Record<string, PartOfSpeech>> = {
  N: 'NOUN', V: 'VERB', A: 'ADJ', P: 'PROPN', D: 'ADV', I: 'INTJ', C: 'CLF', M: 'NUM', R: 'PRON', S: 'ADP', J: 'CONJ', T: 'PART', E: 'DET',
};

const clean = (o: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/** A row of one of the ThaiRow lists: [form, pos, gloss, extra?]. */
function rowsOf(set: string, list: readonly ThaiRow[]): GrammarRow[] {
  return list.map(([form, pos, gloss, extra]) => ({
    lemma: form, pos, gloss, set,
    cls: clean({ role: extra?.role, register: extra?.register, counts: extra?.counts, unit: extra?.unit, notes: extra?.notes }),
  }));
}

/** The hand seed list of th.ts is not exported: it is the first entries of the analyser's lexicon, before the six later lists. */
function seedEntries(): LexEntry[] {
  const later = CORE_ENTRIES.length + FUNCTION_ENTRIES.length + CLASSIFIER_ENTRIES.length + EVERYDAY_ENTRIES.length + BIBLE_ENTRIES.length + LADDER_ENTRIES.length;
  return thLexicon.entries.slice(0, thLexicon.entries.length - later);
}

const provider: GrammarProvider = {
  lang: 'th',
  sources: ['src/adapters/thai', 'src/adapters/th.ts', 'packages/language-packs/src/packs/th.ts'],
  rights: [
    'The Thai hand word lists (seed, core, everyday, function words, classifiers, Bible words and names, course ladder), the orthography exception tables and the phrase units are the project\'s own work, machine-drafted and not reviewed by a native speaker (the pack\'s manifest states this).',
    `The headword list (dictionary-words-data.ts, ${THAI_DICTIONARY_ID}) is Wiktionary via kaikki.org, CC BY-SA 4.0 (Wiktionary contributors; processed by kaikki.org, Tatu Ylonen, Wiktextract): only Thai-script headwords and parts of speech are kept, offered under the same licence.`,
    "The repository states no licence for the project's own lists (see Licence above), and THIRD-PARTY-NOTICES.md states no other third-party licence for the Thai analyser.",
  ],
  lexemes() {
    const rows: GrammarRow[] = [];
    // hand seed list (th.ts)
    for (const e of seedEntries()) {
      rows.push({ lemma: e.lemma, pos: e.pos, gloss: e.gloss, set: 'seed', cls: clean({ translit: e.translit, notes: e.notes }) });
    }
    rows.push(...rowsOf('core', CORE_ROWS));
    rows.push(...rowsOf('function-words', FUNCTION_ROWS));
    rows.push(...rowsOf('classifiers', CLASSIFIER_ROWS));
    rows.push(...rowsOf('everyday', EVERYDAY_ROWS));
    rows.push(...rowsOf('bible', BIBLE_ROWS));
    rows.push(...rowsOf('ladder', LADDER_ROWS));
    // roles and registers the function-words file adds to words the seed list holds
    for (const [lemma, pos, note] of ANNOTATE_EXISTING) {
      rows.push({ lemma, pos, set: 'function-words-annotations', cls: clean({ role: note.role, register: note.register, counts: note.counts }) });
    }
    // the dictionary headwords: one row per part of speech, the dictionary's first first
    for (const line of THAI_DICTIONARY_WORDS.split('\n')) {
      const tab = line.indexOf('\t');
      if (tab <= 0) continue;
      const word = line.slice(0, tab);
      [...line.slice(tab + 1)].forEach((code, k) => {
        const pos = POS_OF[code];
        if (pos) rows.push({ lemma: word, pos, set: 'dictionary-headwords', cls: { order: k + 1, dictionary: THAI_DICTIONARY_ID } });
      });
    }
    // cast names that are also everyday words (names.ts): the PROPN reading is chosen by context
    for (const n of [...CAST_NAMES].sort()) rows.push({ lemma: n, pos: 'PROPN', set: 'cast-names' });
    // phrase units (phrases.ts): listed multi-word units
    for (const [form, gloss, kind, alt] of PHRASE_UNITS) {
      rows.push({ lemma: form, pos: 'X', gloss, set: 'phrase-units', cls: clean({ kind, alternativeCuts: alt }) });
    }
    // orthography tables (orth-exceptions.ts): the respelling is the table's content
    for (const x of THAI_ORTH_EXCEPTIONS) rows.push({ lemma: x.surface, pos: 'X', set: 'orth-exceptions', cls: { respelling: x.respelling, note: x.note, split: THAI_ORTH_SPLITS[x.surface] } });
    for (const x of THAI_ORTH_SETTLED) rows.push({ lemma: x.surface, pos: 'X', set: 'orth-settled', cls: { respelling: x.respelling, split: THAI_ORTH_SPLITS[x.surface] } });
    return rows;
  },
  closed() {
    const out: ClosedRow[] = [];
    for (const [form, pos, gloss, extra] of FUNCTION_ROWS) {
      if (CLOSED_POS.has(pos)) out.push({ form, lemma: form, pos, gloss, set: 'function-words', features: clean({ role: extra?.role, register: extra?.register?.join(',') }) as Record<string, string> });
    }
    for (const e of seedEntries()) {
      if (CLOSED_POS.has(e.pos)) out.push({ form: e.lemma, lemma: e.lemma, pos: e.pos, gloss: e.gloss, set: 'seed' });
    }
    return out;
  },
  notes: [
    'Thai words do not inflect: paradigm() answers kind "none" with the constructions the word takes (paradigm.ts, constructions.ts) and no forms. Rows therefore have no generated forms; the check is that the analyser gives each headword back as its own lemma and part of speech.',
    'Row lists (seed, core, function-words, classifiers, everyday, bible, ladder) are exported as rows with role, register and "counts" (what a classifier counts) in cls. The classifier table is the classifiers set; the seed list is read from the front of the analyser\'s lexicon because th.ts does not export it.',
    'The orthography exception and settled tables are exported as rows (lemma = written word, pos X, cls = respelling, note and syllable split), not as closed-class rows: they are pronunciation tables with no part of speech. Phrase units are rows with pos X. Both are checked as words only if the analyser reads them as one.',
    'The headword list gives one row per part of speech; the analyser answers with the dictionary\'s first part of speech first, so a later part of speech may be reported as a mismatch of kind "another reading comes first".',
    'Not rows: the 33 constructions (constructions.ts) and sentence rules (syntax.ts), the spelling-to-sound rules (orthography.ts: syllables, class, vowel, tone), word cutting (text.ts, recut.ts, segmentations.ts) and the context rules in th.ts that choose between readings. They are rules in source/ only.',
  ],
};

export default provider;
