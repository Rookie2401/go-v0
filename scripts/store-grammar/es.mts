// Spanish: the word lists and closed classes of src/adapters/spanish (and the older hand list in src/adapters/es.ts), listed for scripts/store-grammar.mts.
import type { PartOfSpeech } from '../../src/core';
import { esLexicon } from '../../src/adapters/es';
import { E } from '../../src/adapters/shared';
import { annotationKey, parseRows, type EsRow } from '../../src/adapters/spanish/entries';
import { FUNCTION_ROWS } from '../../src/adapters/spanish/function-words';
import { OLD_CONTRACTIONS } from '../../src/adapters/spanish/historical';
import { COURSE_ROWS } from '../../src/adapters/spanish/lexicon-course';
import { ADJECTIVE_ROWS, PROPER_ROWS } from '../../src/adapters/spanish/lexicon-modifiers';
import { NOUN_ROWS } from '../../src/adapters/spanish/lexicon-nouns';
import { VERB_ROWS } from '../../src/adapters/spanish/lexicon-verbs';
import { REGIONAL_ROWS } from '../../src/adapters/spanish/regional';
import { IRREGULAR } from '../../src/adapters/spanish/verb-irregular';
import type { ClosedRow, GrammarProvider, GrammarRow } from './types.mts';

const CLOSED_POS = new Set<PartOfSpeech>(['DET', 'PRON', 'ADP', 'CONJ', 'SCONJ', 'NUM', 'PART']);
const clean = (o: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const featuresOf = (m: Record<string, string>): Record<string, string> | undefined => (Object.keys(m).length ? { ...m } : undefined);
const listedOf = (forms: ReadonlyArray<{ form: string; morph: Record<string, string> }>): NonNullable<GrammarRow['listed']> =>
  forms.map((f) => {
    const features = featuresOf(f.morph);
    return features ? { form: f.form, features } : { form: f.form };
  });

/** The older hand list of es.ts (not exported there): the first entries of the analyser's lexicon, up to its last one, treinta. */
function olderList(): typeof esLexicon.entries {
  const end = esLexicon.entries.findIndex((e) => e.lemma === 'treinta' && e.pos === 'NUM');
  if (end < 0) throw new Error('es provider: the end of the older hand list (treinta) was not found');
  return esLexicon.entries.slice(0, end + 1);
}
const oldKeys = (): Set<string> => new Set(olderList().map((e) => annotationKey(e.lemma, e.pos)));

const FILES: ReadonlyArray<[set: string, rows: string, file: string]> = [
  ['function-words', FUNCTION_ROWS, 'function-words'],
  ['verbs', VERB_ROWS, 'verbs'],
  ['nouns', NOUN_ROWS, 'nouns'],
  ['adjectives-adverbs-interjections', ADJECTIVE_ROWS, 'modifiers'],
  ['proper-nouns', PROPER_ROWS, 'proper'],
  ['regional', REGIONAL_ROWS, 'regional'],
  ['course', COURSE_ROWS, 'course'],
];

function parsed(rows: string, file: string): EsRow[] {
  const problems: string[] = [];
  const out = parseRows(rows, file, problems);
  if (problems.length) throw new Error(`es provider: ${problems.length} unreadable rows in ${file}: ${problems[0]}`);
  return out;
}

/** One text row as a list row, flagged when the analyser will not read it. */
function rowOf(r: EsRow, set: string, old: ReadonlySet<string>, seen: Set<string>): GrammarRow {
  const key = annotationKey(r.lemma, r.pos);
  const ignored = old.has(key) ? 'older-list-has-it' : seen.has(key) ? 'repeated-row' : undefined;
  seen.add(key);
  const row: GrammarRow = {
    lemma: r.lemma, pos: r.pos, gloss: r.gloss, set,
    cls: clean({
      gender: r.gender,
      varieties: r.varieties.length ? r.varieties : undefined,
      register: r.register.length ? r.register : undefined,
      ignoredByAnalyser: ignored,
    }),
  };
  if (r.forms) row.listed = listedOf(E(r.lemma, r.pos, r.gloss, r.forms).forms);
  return row;
}

const provider: GrammarProvider = {
  lang: 'es',
  sources: ['src/adapters/spanish', 'src/adapters/es.ts', 'packages/language-packs/src/packs/es.ts'],
  rights: [
    'The Spanish word lists (about 1,500 lemmas and the closed classes), word-form rules, phrase list and construction rules are owner-authored and AI-drafted (the pack\'s hand lexicon). No native speaker has checked them.',
    "The repository states no licence for them (see Licence above); the pack's manifest lists them as \"Owner-authored, AI-drafted; not reviewed by a native speaker\".",
    'The dictionary the pack also uses (Wiktionary\'s Spanish data via kaikki.org, CC BY-SA 4.0) is a separate layer; no table here is copied from it.',
  ],
  lexemes() {
    const rows: GrammarRow[] = [];
    // the older hand list: explicit forms, which the engine only adds to (its closed-class entries are in closed())
    for (const e of olderList()) {
      if (CLOSED_POS.has(e.pos) || (e.pos === 'ADV' && e.lemma === 'no')) continue;
      rows.push({
        lemma: e.lemma, pos: e.pos, gloss: e.gloss, set: 'older-hand-list',
        ...(e.notes ? { cls: { notes: e.notes } } : {}),
        listed: listedOf(e.forms),
      });
    }
    const old = oldKeys();
    const seen = new Set<string>();
    for (const [set, text, file] of FILES) {
      for (const r of parsed(text, file)) {
        // function-words.ts: its adverbs are word-list rows; every other row is a closed class (closed())
        if (set === 'function-words' && r.pos !== 'ADV') continue;
        rows.push(rowOf(r, set, old, seen));
      }
    }
    // the irregular verbs the generator knows by name: the base verb and the prefixes that build its relatives
    for (const [lemma, entry] of Object.entries(IRREGULAR)) {
      const aux = esLexicon.entries.some((e) => e.lemma === lemma && e.pos === 'AUX');
      rows.push({ lemma, pos: aux ? 'AUX' : 'VERB', set: 'irregular-verbs', cls: clean({ prefixes: entry.prefixes, paradigm: entry.build() as unknown as Record<string, unknown> }) });
    }
    return rows;
  },
  closed() {
    const out: ClosedRow[] = [];
    for (const e of olderList()) {
      if (!CLOSED_POS.has(e.pos) && !(e.pos === 'ADV' && e.lemma === 'no')) continue;
      for (const f of e.forms) out.push({ form: f.form, lemma: e.lemma, pos: e.pos, features: featuresOf(f.morph), gloss: e.gloss, set: 'older-hand-list-closed' });
    }
    const old = oldKeys();
    const seen = new Set<string>();
    for (const r of parsed(FUNCTION_ROWS, 'function-words')) {
      if (r.pos === 'ADV') continue;
      const key = annotationKey(r.lemma, r.pos);
      if (seen.has(key) || old.has(key)) continue; // the analyser reads only the first row of a lemma, and the older list wins
      seen.add(key);
      for (const f of E(r.lemma, r.pos, r.gloss, r.forms).forms) out.push({ form: f.form, lemma: r.lemma, pos: r.pos, features: featuresOf(f.morph), gloss: r.gloss, set: 'function-words' });
    }
    // older spellings of "de + pronoun" (deste = de este), held as fixed forms
    for (const [form, c] of Object.entries(OLD_CONTRACTIONS)) {
      out.push({ form, lemma: c.lemma, pos: 'PRON', features: { Contraction: c.modern }, gloss: c.gloss, set: 'old-contractions' });
    }
    return out;
  },
  notes: [
    'The older hand list of es.ts is not exported by that file; the provider takes it from the analyser\'s lexicon (its first entries, up to treinta). Its forms are stated forms (listed); the engine adds the rest.',
    'Rows of the text lists that the analyser skips (a lemma + part of speech already in the older list, or repeated inside the lists) are still listed, with cls.ignoredByAnalyser set; the analyser reads only the first.',
    'Regular verb conjugation, stem-change classes (verb-stem.ts), spelling changes (morph-orth.ts), noun and adjective plurals and feminines (morph-nominal.ts), and the prefixed relatives of the irregular verbs (mantener, componer ...) are rules in code, not tables: in source/ only. A verb that is in no list is conjugated by the same rules when its ending allows.',
    'Clitic attachment (morph-clitics.ts), the historical spelling rewrites and the table of old spellings (HISTORICAL_EXACT in historical.ts: fue with an accent, agora, ansi ...), the phrase list, constructions, sentence splitting, disambiguation and syntax are rules, not word tables: in source/ only. The old contractions (deste, della ...) are listed as closed forms.',
    'src/dict/compare-es.ts only reads the same word lists to compare them with the dictionary; it holds no grammar table of its own and is not in sources.',
    'irregular-verbs rows give the base verb\'s paradigm as built by verb-irregular.ts (stems and whole-form overrides by slot) in cls.paradigm.',
  ],
};

export default provider;
