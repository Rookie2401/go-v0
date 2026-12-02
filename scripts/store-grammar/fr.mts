// French: the word lists and closed classes of src/adapters/french, listed for scripts/store-grammar.mts.
import type { PartOfSpeech } from '../../src/core';
import { E } from '../../src/adapters/shared';
import { parseRows, type FrRow } from '../../src/adapters/french/entries';
import { FUNCTION_ROWS } from '../../src/adapters/french/function-words';
import { FR_FULL, FR_FULL_SOURCE } from '../../src/adapters/french/lexicon-full-data';
import { ADJECTIVE_ROWS, ADVERB_ROWS, PROPER_ROWS } from '../../src/adapters/french/lexicon-modifiers';
import { NOUN_ROWS } from '../../src/adapters/french/lexicon-nouns';
import { VERB_ROWS } from '../../src/adapters/french/lexicon-verbs';
import type { ClosedRow, GrammarProvider, GrammarRow } from './types.mts';

/** The same order the analyser reads its hand lists in (fr.ts ROW_FILES). */
const HAND_LISTS: ReadonlyArray<[set: string, text: string]> = [
  ['function-words', FUNCTION_ROWS], ['verbs', VERB_ROWS], ['nouns', NOUN_ROWS], ['adjectives', ADJECTIVE_ROWS], ['adverbs', ADVERB_ROWS], ['proper', PROPER_ROWS],
];
// function-words.ts rows of these parts of speech are closed classes: they go to closed(), every other row of the file to lexemes()
const CLOSED_POS: ReadonlySet<string> = new Set(['DET', 'ADP', 'PRON', 'PART', 'CONJ', 'SCONJ', 'NUM', 'INTJ']);

/** Everything a row states beyond lemma, part of speech and meaning. */
function classOf(r: FrRow): Record<string, unknown> {
  const cls: Record<string, unknown> = {};
  if (r.gender) cls.gender = r.gender;
  if (r.varieties.length) cls.varieties = r.varieties;
  if (r.register.length) cls.register = r.register;
  if (r.hAspire) cls.hAspire = true;
  if (r.aux) cls.aux = r.aux;
  if (r.pronominal) cls.pronominal = true;
  if (r.components) cls.components = r.components;
  if (r.forms) cls.forms = r.forms;
  return cls;
}

const formsOfRow = (r: FrRow): Array<{ form: string; features: Record<string, string> }> =>
  E(r.lemma, r.pos, r.gloss, r.forms ?? [r.lemma]).forms.map((f) => ({ form: f.form, features: f.morph }));

const handRows = (): Array<{ set: string; row: FrRow }> =>
  HAND_LISTS.flatMap(([set, text]) => parseRows(text, set).map((row) => ({ set, row })));

/** One line of lexicon-full-data: lemma [/g] [!flags]. */
function fullRows(): GrammarRow[] {
  const out: GrammarRow[] = [];
  for (const pos of Object.keys(FR_FULL) as Array<keyof typeof FR_FULL>) {
    for (const line of FR_FULL[pos].split('\n')) {
      if (!line) continue;
      const m = /^(.*?)(?:\/([mfb]))?(?:!([poh]+))?$/u.exec(line);
      if (!m) continue;
      const cls: Record<string, unknown> = {};
      if (m[2]) cls.gender = m[2] === 'b' ? 'both' : m[2];
      if (m[3]) cls.flags = {
        ...(m[3].includes('p') ? { pronominalOnly: true } : {}),
        ...(m[3].includes('o') ? { obsoleteOrDated: true } : {}),
        ...(m[3].includes('h') ? { hAspire: true } : {}),
      };
      out.push({ lemma: m[1]!, pos: pos as PartOfSpeech, set: 'lemma-list', cls });
    }
  }
  return out;
}

const provider: GrammarProvider = {
  lang: 'fr',
  sources: [
    'src/adapters/french', 'src/adapters/fr.ts', 'packages/language-packs/src/packs/fr.ts',
  ],
  rights: [
    'The French hand word lists (function words, verbs, nouns, adjectives, adverbs, proper names), the paradigm rules and the closed classes are the project\'s own machine-drafted work, not checked by a native speaker. The repository states no licence for them (see Licence above).',
    `The lemma list (lexicon-full-data.ts: ${Object.values(FR_FULL_SOURCE.entries).reduce((a, b) => a + b, 0).toLocaleString('en')} lemmas with part of speech, a noun's gender and three flags, no meanings) is taken from Wiktionary, via kaikki.org (${FR_FULL_SOURCE.id}, source file sha256 ${FR_FULL_SOURCE.sha256}), CC BY-SA 4.0. Attribution: Wiktionary contributors; processing: kaikki.org (Tatu Ylonen, Wiktextract).`,
    'The notices and the pack\'s rights block are in THIRD-PARTY-NOTICES.md and source/packages/language-packs/src/packs/fr.ts.',
  ],
  lexemes() {
    const rows: GrammarRow[] = [];
    for (const { set, row } of handRows()) {
      if (set === 'function-words' && CLOSED_POS.has(row.pos)) continue;
      const g: GrammarRow = { lemma: row.lemma, pos: row.pos, gloss: row.gloss, set, cls: classOf(row) };
      if (row.forms) g.listed = formsOfRow(row);
      rows.push(g);
    }
    rows.push(...fullRows());
    return rows;
  },
  closed() {
    const out: ClosedRow[] = [];
    for (const { set, row } of handRows()) {
      if (set !== 'function-words' || !CLOSED_POS.has(row.pos)) continue;
      for (const f of formsOfRow(row)) out.push({ form: f.form, lemma: row.lemma, pos: row.pos, features: f.features, gloss: row.gloss, set: 'function-words' });
    }
    return out;
  },
  notes: [
    'Two kinds of row: the hand lists carry meanings and, for a verb or function word that states them, the listed forms; the lemma list (set lemma-list) carries only lemma, part of speech, a noun\'s gender and flags (no meaning). A lemma may be in both.',
    'A regular verb, noun or adjective lists only its lemma: its other forms come from the engine rules (morphology.ts, verb-regular.ts, morph-nominal.ts, verb-irregular.ts families), which are code, in source/ only.',
    'function-words.ts rows of DET, ADP, PRON, PART, CONJ, SCONJ, NUM and INTJ are in closed.json; its AUX, VERB, ADV and ADJ rows are lexeme rows (an irregular verb\'s table is its listed forms).',
    'Elision, liaison, h aspiré, contractions, pronunciation, varieties (fr-CA etc.), sentence and construction rules are code, not tables.',
    'The check reads each form alone: a form that another word also spells (a verb form and a noun, être and avoir as AUX) may answer another lemma first.',
  ],
};

export default provider;
