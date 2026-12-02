// The contract between scripts/store-grammar.mts and one language's provider (scripts/store-grammar/<lang>.mts).
//
// A provider only LISTS what the analyser holds: its word lists, row by row, and its closed classes. It generates nothing and
// decides nothing: the forms come from the analyser's own `paradigm()`, called by the runner, and the check against the analyser
// is the runner's too. A provider imports the analyser's tables; it never edits them.
import type { PartOfSpeech } from '../../src/core';

/** One row of a word list of the analyser. */
export interface GrammarRow {
  lemma: string;
  pos: PartOfSpeech;
  /** The meaning the list itself gives, when it gives one. */
  gloss?: string;
  /** Which list of the analyser the row is from (the export's name, or a plain-words name: 'nouns', 'ladder-verbs'). */
  set: string;
  /** The class data exactly as the list states it: gender, declension or conjugation class, principal parts, stem changes. JSON only. */
  cls?: Record<string, unknown>;
  /** Forms the list itself states for the row (an irregular verb's table), when it states any. */
  listed?: Array<{ form: string; features?: Record<string, string> }>;
}

/** One form of a closed class (articles, pronouns, prepositions, conjunctions, particles, auxiliaries held as fixed forms). */
export interface ClosedRow {
  form: string;
  lemma: string;
  pos: PartOfSpeech;
  features?: Record<string, string>;
  gloss?: string;
  set: string;
}

export interface GrammarProvider {
  /** The pack's language id ('sq', 'de', 'arc'). */
  lang: string;
  /** Files of the repository that hold the analyser's tables, relative to its root. Copied verbatim into source/. Globs are not read: name files or folders. */
  sources: string[];
  /** Markdown lines on where the grammar data comes from and under which licence (as THIRD-PARTY-NOTICES.md and the pack's manifest say). */
  rights: string[];
  /** Every word-list row of the analyser. */
  lexemes(): GrammarRow[] | Promise<GrammarRow[]>;
  /** Every closed-class form. */
  closed?(): ClosedRow[] | Promise<ClosedRow[]>;
  /**
   * Other spellings under which the analyser gives this row's lemma back, when its lemma convention differs from the list's
   * (Albanian: the list has `mirë`, the analyser answers `i mirë` for the articulated adjective). Only a difference of
   * convention belongs here, never a way to make a wrong reading pass. Each one is named in `notes`.
   */
  analysedLemmas?(row: { lemma: string; pos: PartOfSpeech; set: string; cls?: Record<string, unknown> }): string[];
  /** What the rows do not capture (rules that live only in code), in plain words. */
  notes?: string[];
  /**
   * At most this many rows are checked against the analyser, taken evenly through the list (every row still gets its forms).
   * Only for a list too large to check whole in reasonable time; the report says how many were checked.
   */
  verifySample?: number;
}
