// Albanian: the word lists and closed classes of src/adapters/albanian, listed for scripts/store-grammar.mts.
import type { PartOfSpeech } from '../../src/core';
import { formsOf } from '../../src/adapters/albanian/function-build';
import { SQ_FUNCTION_WORDS } from '../../src/adapters/albanian/function-words';
import { SQ_BRIDGE_ADJECTIVES, SQ_BRIDGE_ADVERBS, SQ_BRIDGE_NOUNS, SQ_BRIDGE_VERBS, SQ_PLAN_LEXEMES } from '../../src/adapters/albanian/lexicon-ladder';
import { SQ_ADJECTIVES, SQ_ADVERBS } from '../../src/adapters/albanian/lexicon-modifiers';
import { SQ_NOUNS } from '../../src/adapters/albanian/lexicon-nouns';
import { SQ_VERBS } from '../../src/adapters/albanian/lexicon-verbs';
import type { SqLexeme } from '../../src/adapters/albanian/types';
import type { ClosedRow, GrammarProvider, GrammarRow } from './types.mts';

/** Everything a list states about a word beyond its lemma, part of speech and meaning. */
function classOf(lx: SqLexeme): Record<string, unknown> {
  const { lemma: _lemma, pos: _pos, gloss: _gloss, ...rest } = lx;
  return Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
}

const rowsOf = (set: string, list: readonly SqLexeme[]): GrammarRow[] => list.map((lx) => ({ lemma: lx.lemma, pos: lx.pos as PartOfSpeech, gloss: lx.gloss, set, cls: classOf(lx) }));

const provider: GrammarProvider = {
  lang: 'sq',
  sources: ['src/adapters/albanian', 'src/adapters/sq.ts', 'packages/language-packs/src/packs/sq.ts'],
  rights: [
    'The Albanian word lists, paradigm rules and closed classes are the project\'s own hand-written work (the pack\'s hand lexicon),',
    "and the repository states no licence for them (see Licence above). They were written against standard reference grammars of Albanian",
    'and checked against Wiktionary\'s inflection tables (CC BY-SA 4.0, via kaikki.org); no table is copied from a source.',
  ],
  lexemes() {
    return [
      ...rowsOf('nouns', SQ_NOUNS),
      ...rowsOf('adjectives', SQ_ADJECTIVES),
      ...rowsOf('adverbs', SQ_ADVERBS),
      ...rowsOf('verbs', SQ_VERBS),
      ...rowsOf('ladder-plan', SQ_PLAN_LEXEMES),
      ...rowsOf('ladder-bridge-nouns', SQ_BRIDGE_NOUNS),
      ...rowsOf('ladder-bridge-adjectives', SQ_BRIDGE_ADJECTIVES),
      ...rowsOf('ladder-bridge-adverbs', SQ_BRIDGE_ADVERBS),
      ...rowsOf('ladder-bridge-verbs', SQ_BRIDGE_VERBS),
    ];
  },
  closed() {
    const out: ClosedRow[] = [];
    for (const lx of SQ_FUNCTION_WORDS) {
      for (const f of formsOf(lx)) out.push({ form: f.form, lemma: lx.lemma, pos: lx.pos as PartOfSpeech, features: f.morph, gloss: lx.gloss, set: 'function-words' });
    }
    return out;
  },
  // the analyser names an articulated adjective (and an ordinal) with its article: i mirë, i parë
  analysedLemmas: (row) => (row.pos === 'ADJ' || row.pos === 'DET' ? [`i ${row.lemma}`] : []),
  notes: [
    'Lemma convention: the lists write an articulated adjective, ordinal or possessive without its article (mirë, parë, tij); the analyser answers with it (i mirë, i parë, i tij). The check counts the two as the same lemma.',
    'The linking article (i, e, të, së) is decided by rule from the noun it follows (function-article.ts): it has no row here.',
    'Verb forms of a verb that is in no list are guessed by ending (morph-verb-guess.ts); those rules are in source/ only.',
    'Gheg forms (gheg.ts), clitic clusters (clitics.ts) and the sentence rules (sentence-*.ts, syntax-*.ts) are rules, not tables: in source/ only.',
  ],
};

export default provider;
