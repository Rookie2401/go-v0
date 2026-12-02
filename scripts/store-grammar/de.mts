// German: the word lists and closed classes of src/adapters/german, listed for scripts/store-grammar.mts.
import type { PartOfSpeech } from '../../src/core';
import { parseRows, type DeRows } from '../../src/adapters/german/entries';
import { CLOSED_FORMS, CONTRACTIONS, FUNCTION_ROWS, PREPOSITIONS } from '../../src/adapters/german/function-words';
import { COURSE_ROWS } from '../../src/adapters/german/lexicon-course';
import { LADDER_ROWS } from '../../src/adapters/german/lexicon-ladder';
import { ADJECTIVE_ROWS, ADVERB_ROWS } from '../../src/adapters/german/lexicon-modifiers';
import { NOUN_ROWS } from '../../src/adapters/german/lexicon-nouns';
import { VERB_ROWS } from '../../src/adapters/german/lexicon-verbs';
import { IRREGULAR } from '../../src/adapters/german/morph-irregular';
import type { ClosedRow, GrammarProvider, GrammarRow } from './types.mts';

/** Everything a row states beyond its lemma, part of speech and meaning. */
function classOf(row: object): Record<string, unknown> {
  const { lemma: _lemma, pos: _pos, gloss: _gloss, ...rest } = row as Record<string, unknown>;
  return Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
}

/** The forms the paradigm table (morph-irregular.ts) writes out for sein, haben, werden, wissen, tun and the modal verbs. */
function listedOf(lemma: string): GrammarRow['listed'] {
  const p = IRREGULAR[lemma];
  if (!p) return undefined;
  const out: NonNullable<GrammarRow['listed']> = [{ form: p.inf, features: { slot: 'inf' } }];
  const six = ['1s', '2s', '3s', '1p', '2p', '3p'];
  for (const [key, list] of [['pres', p.pres], ['pret', p.pret], ['subj1', p.subj1], ['subj2', p.subj2]] as const) {
    list.forEach((form, i) => out.push({ form, features: { slot: `${key}.${six[i]}` } }));
  }
  if (p.imp) {
    out.push({ form: p.imp[0], features: { slot: 'imp.2s' } });
    out.push({ form: p.imp[1], features: { slot: 'imp.2p' } });
  }
  out.push({ form: p.part, features: { slot: 'part' } });
  if (p.presPart) out.push({ form: p.presPart, features: { slot: 'presPart' } });
  for (const [slot, forms] of Object.entries(p.alt ?? {})) for (const f of forms) out.push({ form: f.form, features: f.older ? { slot, older: 'true' } : { slot } });
  return out;
}

function rowsOf(set: string, rows: DeRows): GrammarRow[] {
  const out: GrammarRow[] = [];
  for (const n of rows.nouns) out.push({ lemma: n.lemma, pos: 'NOUN', gloss: n.gloss, set, cls: classOf(n) });
  for (const v of rows.verbs) out.push({ lemma: v.lemma, pos: 'VERB', gloss: v.gloss, set, cls: classOf(v), listed: listedOf(v.lemma) });
  for (const a of rows.adjectives) out.push({ lemma: a.lemma, pos: 'ADJ', gloss: a.gloss, set, cls: classOf(a) });
  for (const p of rows.plain) out.push({ lemma: p.lemma, pos: p.pos, gloss: p.gloss, set, cls: classOf(p) });
  return out;
}

const provider: GrammarProvider = {
  lang: 'de',
  sources: ['src/adapters/german', 'src/adapters/de.ts', 'packages/language-packs/src/packs/de.ts'],
  rights: [
    'The German word lists, paradigm rules and closed classes are the project\'s own hand-written work (the pack\'s hand lexicon),',
    'published here for reading and checking (see Licence above). They are machine-drafted and not checked by a native speaker.',
    'THIRD-PARTY-NOTICES.md names no third-party source for these tables, and the pack file (an experimental manifest) states no licence for',
    'them.',
  ],
  lexemes() {
    return [
      ...rowsOf('nouns', parseRows(NOUN_ROWS, 'lexicon-nouns')),
      ...rowsOf('verbs', parseRows(VERB_ROWS, 'lexicon-verbs')),
      ...rowsOf('adjectives', parseRows(ADJECTIVE_ROWS, 'lexicon-modifiers (adjectives)')),
      ...rowsOf('adverbs', parseRows(ADVERB_ROWS, 'lexicon-modifiers (adverbs)')),
      ...rowsOf('function-rows', parseRows(FUNCTION_ROWS, 'function-words')),
      ...rowsOf('course', parseRows(COURSE_ROWS, 'lexicon-course')),
      ...rowsOf('ladder', parseRows(LADDER_ROWS, 'lexicon-ladder')),
    ];
  },
  closed() {
    const out: ClosedRow[] = [];
    for (const f of CLOSED_FORMS) {
      const features: Record<string, string> = { ...(f.morph ?? {}) };
      if (f.cells) features.cells = f.cells.map((c) => `${c.c}.${c.g}${c.decl ? `.${c.decl}` : ''}`).join(' ');
      if (f.role) features.role = f.role;
      if (f.governsDecl) features.governsDecl = f.governsDecl;
      out.push({ form: f.form, lemma: f.lemma, pos: f.pos as PartOfSpeech, features, gloss: f.gloss, set: 'closed-forms' });
    }
    for (const p of PREPOSITIONS) out.push({ form: p.form, lemma: p.form, pos: 'ADP', features: { governs: p.cases.join(',') }, gloss: p.gloss, set: 'prepositions' });
    for (const c of CONTRACTIONS) {
      out.push({ form: c.form, lemma: c.preposition, pos: 'ADP', features: { contractionOf: `${c.preposition} + ${c.article}`, cell: `${c.cell.c}.${c.cell.g}` }, gloss: c.gloss, set: 'contractions' });
    }
    return out;
  },
  notes: [
    'Rows are the lists as written: the analyser merges them (a course row is dropped when a main row has the lemma; a duplicate is kept once), so a word can appear under two sets here with the same facts.',
    'Plain uninflected words (conjunctions, particles, numerals, names, interjections, adverbs) have a row but no paradigm; their closed-class rows with a role are in the function-rows set.',
    'The noun paradigm, comparison and verb conjugation are rules over the row (paradigm.ts, morph-*.ts); only the stated genitive, plural, principal parts and the nine fully written verbs of morph-irregular.ts (sein, haben, werden, wissen, tun, the modals) are data. Those nine are in `listed`, one slot name per form.',
    'Forms of a word in no list are guessed by ending (morph-guess.ts, morph-derived.ts); compound splitting (compounds.ts), separable-verb joining (morph-separable.ts), case narrowing (agreement.ts) and the sentence rules (syntax.ts, constructions.ts, sentence*.ts, production.ts) are code, in source/ only.',
    'Older spellings (historical.ts: daß/dass, th/t, c/k pairs and patterns) are a separate table relating old spelling to modern; they are in source/ only and have no row here.',
    'The verb prefixes and their separable / inseparable / dual kind (prefixes.ts) are a small table in source/ only.',
    'A closed row\'s `cells` feature lists every case.gender cell (g = p for plural; a decl suffix for an adjective-style ending) the form can stand for.',
  ],
};

export default provider;
