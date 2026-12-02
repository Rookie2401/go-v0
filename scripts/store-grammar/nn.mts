// Norwegian Nynorsk: the word lists and closed classes of src/adapters/norwegian (the nn standard), listed for scripts/store-grammar.mts.
import { NN_ADJECTIVES } from '../../src/adapters/norwegian/lexicon-adjectives-nn';
import { NN_FUNCTION_FORMS } from '../../src/adapters/norwegian/lexicon-function-nn';
import { NN_NAMES, NN_NOUNS } from '../../src/adapters/norwegian/lexicon-nouns-nn';
import { NN_VERBS } from '../../src/adapters/norwegian/lexicon-verbs-nn';
import { norwegianProvider } from './norwegian-shared.mts';

export default norwegianProvider(
  'nn',
  {
    nouns: [['nouns', NN_NOUNS]],
    names: NN_NAMES,
    verbs: NN_VERBS,
    adjectives: NN_ADJECTIVES,
    functionForms: NN_FUNCTION_FORMS,
  },
  {
    sources: ['src/adapters/norwegian', 'src/adapters/nn.ts', 'packages/language-packs/src/packs/nn.ts'],
    rights: [
      "The Nynorsk word lists, paradigm rules and closed classes are the project's own work: written by a model (owner-authored, AI-drafted) from its own knowledge of Norwegian, and NOT checked by a native speaker or against Norsk ordbank / Ordbøkene.",
      'The pack manifest states the course word list and rules as "Owner-authored, AI-drafted; not reviewed by a native speaker". No table is copied from a third-party source.',
      "THIRD-PARTY-NOTICES.md and the pack file state no separate licence for these lists, so no licence is stated for them (see Licence above). The Nynorsk dictionary the pack ships (kaikki, Wiktionary, CC BY-SA 4.0) is not part of this export.",
    ],
    notes: [
      'Every row is machine-drafted and unreviewed; rows marked unverified (^ in the list) are cells the author was unsure of. The raw list line is kept in cls.row.',
      'The engine merges duplicate rows (same lemma and gender, or same verb or adjective lemma); this export lists every line, so a duplicated lemma appears twice here and once in the analyser.',
      'Nynorsk verbs with several infinitives (kaste / kasta; tenkje / tenke) are one row; the extra infinitives come from nnInfinitives() in verbs.ts and are listed in cls.infinitives.',
      'Rules that live only in code are not captured: compound splitting (compounds.ts), older spellings (historical.ts), particle verbs (units.ts), constructions, the sentence layer (syntax.ts, context.ts), pronunciation, and name guessing for words outside the lists.',
      "Closed-class forms carry the analyser's own morph tags.",
    ],
  },
);
