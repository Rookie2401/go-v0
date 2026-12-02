// Hindi: the hand word lists and closed classes of src/adapters/hindi, listed for scripts/store-grammar.mts.
// The lists are text blocks (see src/adapters/hindi/entries.ts); the analyser parses them with parseRows and builds them with
// buildRows, and so does this provider, so that a row here is the row the analyser reads.
import type { PartOfSpeech } from '../../src/core';
import { buildRows, parseRows, type HiRow } from '../../src/adapters/hindi/entries';
import { FUNCTION_ROWS } from '../../src/adapters/hindi/lexicon-function';
import { NUMBER_TIME_ROWS } from '../../src/adapters/hindi/lexicon-numbers-time';
import { VERB_ROWS } from '../../src/adapters/hindi/lexicon-verbs';
import { NOUN_HOME_ROWS } from '../../src/adapters/hindi/lexicon-nouns-home';
import { NOUN_WORLD_ROWS } from '../../src/adapters/hindi/lexicon-nouns-world';
import { NOUN_FAITH_ROWS } from '../../src/adapters/hindi/lexicon-nouns-faith';
import { ADJECTIVE_ROWS } from '../../src/adapters/hindi/lexicon-modifiers';
import { COURSE_ROWS } from '../../src/adapters/hindi/lexicon-course';
import { VERB_MORE_ROWS } from '../../src/adapters/hindi/lexicon-more-verbs';
import { WORD_MORE_ROWS } from '../../src/adapters/hindi/lexicon-more-words';
import { EXTRA_MORE_ROWS } from '../../src/adapters/hindi/lexicon-more-extra';
import { FRAME_MORE_ROWS } from '../../src/adapters/hindi/lexicon-more-frames';
import { GAP_FREQUENT_ROWS, GAP_NAME_ROWS, GAP_NUMBER_ROWS, GAP_ROWS } from '../../src/adapters/hindi/lexicon-gap-words';
import { LADDER_FIX_ROWS } from '../../src/adapters/hindi/lexicon-ladder-fixes';
import type { ClosedRow, GrammarProvider, GrammarRow } from './types.mts';

/** The lists in the order hi.ts reads them, each under the name the analyser gives it. */
const LISTS: Array<[set: string, source: string]> = [
  ['function', FUNCTION_ROWS], ['numbers-time', NUMBER_TIME_ROWS], ['verbs', VERB_ROWS], ['nouns-home', NOUN_HOME_ROWS],
  ['nouns-world', NOUN_WORLD_ROWS], ['nouns-faith', NOUN_FAITH_ROWS], ['modifiers', ADJECTIVE_ROWS], ['course', COURSE_ROWS],
  ['more-verbs', VERB_MORE_ROWS], ['more-words', WORD_MORE_ROWS], ['more-extra', EXTRA_MORE_ROWS], ['more-frames', FRAME_MORE_ROWS],
  ['gap-words', GAP_ROWS], ['gap-frequent', GAP_FREQUENT_ROWS], ['gap-numbers', GAP_NUMBER_ROWS], ['gap-names', GAP_NAME_ROWS],
  ['ladder-fixes', LADDER_FIX_ROWS],
];

/** Closed classes: their rows go to closed(), every form with its features. */
const CLOSED_POS: ReadonlySet<PartOfSpeech> = new Set<PartOfSpeech>(['ADP', 'PRON', 'DET', 'CONJ', 'SCONJ', 'PART', 'INTJ']);

interface Built { set: string; row: HiRow; forms: Array<{ form: string; morph: Record<string, string> }> }

let cache: Built[] | undefined;
function built(): Built[] {
  if (cache) return cache;
  const out: Built[] = [];
  for (const [set, source] of LISTS) {
    for (const row of parseRows(source, set)) {
      // one row at a time: the lemma + part of speech repeats the analyser skips are kept here and named by `cls.homograph` where the list marks them
      const b = buildRows([row]);
      const entry = b.entries[0];
      if (entry) out.push({ set, row, forms: entry.forms.map((f) => ({ form: f.form, morph: f.morph as Record<string, string> })) });
    }
  }
  cache = out;
  return out;
}

/** Everything a list states about a word beyond its lemma, part of speech and meaning. */
function classOf(r: HiRow): Record<string, unknown> {
  const c: Record<string, unknown> = {};
  if (r.gender) c.gender = r.gender;
  if (r.invariant) c.invariant = true;
  if (r.ergative !== undefined) c.ergative = r.ergative;
  if (r.causativeOf) c.causativeOf = r.causativeOf;
  if (r.also.length) c.also = r.also;
  if (r.homograph) c.homograph = r.homograph;
  if (r.register.length) c.register = r.register;
  if (r.domains.length) c.domains = r.domains;
  if (r.forms?.length) c.forms = r.forms;
  return c;
}

const provider: GrammarProvider = {
  lang: 'hi',
  sources: ['src/adapters/hindi', 'src/adapters/hi.ts', 'packages/language-packs/src/packs/hi.ts'],
  rights: [
    'The Hindi word lists, closed classes and paradigm rules are the project\'s own work: the pack\'s licence table states them as "Owner-authored, AI-drafted; not reviewed by a native speaker".',
    'No licence for this grammar data is stated in THIRD-PARTY-NOTICES.md or the pack file beyond that line; the Hindi dictionary the pack declares (kaikki-hi, Wiktionary via kaikki.org, CC BY-SA 4.0) is a separate resource and is not the source of these tables.',
    'Nothing here has been reviewed by a native speaker.',
  ],
  lexemes() {
    const rows: GrammarRow[] = [];
    for (const b of built()) {
      if (CLOSED_POS.has(b.row.pos)) continue;
      const g: GrammarRow = { lemma: b.row.lemma, pos: b.row.pos, gloss: b.row.gloss, set: b.set, cls: classOf(b.row) };
      if (b.row.forms?.length) g.listed = b.forms.map((f) => ({ form: f.form, features: f.morph }));
      rows.push(g);
    }
    return rows;
  },
  closed() {
    const out: ClosedRow[] = [];
    for (const b of built()) {
      // the closed parts of speech, and the verb "to be" and other auxiliaries, whose every form is listed by hand
      if (!CLOSED_POS.has(b.row.pos) && b.row.pos !== 'AUX') continue;
      for (const f of b.forms) out.push({ form: f.form, lemma: b.row.lemma, pos: b.row.pos, features: f.morph, gloss: b.row.gloss, set: b.set });
    }
    return out;
  },
  // the analyser answers in the spelling it was given: a form written with anusvara gives the lemma with anusvara, the list writes chandrabindu
  analysedLemmas: (row) => {
    const v = row.lemma.replace(/ँ(?=[क-हक़-य़])/gu, 'ं');
    return v !== row.lemma ? [v] : [];
  },
  notes: [
    'Lemma convention: the list may spell a nasal with chandrabindu before a consonant (chandrabindu: U+0901); the analyser answers in the spelling of the form it is given, often with anusvara (U+0902). The check counts the two as the same lemma. Proper names (PROPN rows) are read by the analyser as NOUN: that is a difference of part of speech, counted as a mismatch (lemma-other-pos), not hidden here.',
    'A list row states a lemma, part of speech, meaning, gender (nouns), tags and sometimes forms written out by hand; an inflected form of a noun, adjective or regular verb is made by the rules (morph-noun.ts, morph-verb.ts, paradigm.ts) and exists here only as the cells the analyser\'s paradigm() generates.',
    'Rows of closed classes (postpositions, pronouns, determiners, conjunctions, particles, interjections) are in closed.json with every listed form; they are not in the lexeme files. Auxiliaries (होना …) are in both.',
    'Two words spelled alike (हार#2) are two rows with the same lemma and part of speech; paradigm() is called with lemma and part of speech only, so both rows receive the same paradigm (the first listed gender wins unless a hint is given).',
    'Words outside the lists are read by guessing rules (morph-noun.ts, morph-verb-read.ts, morph-pronoun.ts, morph-wala.ts), ladder and neighbour rules (ladder-context.ts, noun-first.ts, disambiguate.ts, misreadings.ts), spelling and nukta relations (script.ts), phrases and constructions (phrase-data.ts, construction-*.ts): rules and phrase data, in source/ only, not tables here.',
    'Pronunciation, transliteration and registers are rule code (pronunciation.ts, orth-*.ts, translit.ts, registers.ts); they are not captured in the rows.',
  ],
};

export default provider;
