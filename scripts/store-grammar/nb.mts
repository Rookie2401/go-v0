// Norwegian Bokmål: the word lists and closed classes of src/adapters/norwegian (the nb standard), listed for scripts/store-grammar.mts.
import { NB_ADJECTIVES } from '../../src/adapters/norwegian/lexicon-adjectives-nb';
import { NB_FUNCTION_FORMS } from '../../src/adapters/norwegian/lexicon-function-nb';
import { NB_NOUNS_1 } from '../../src/adapters/norwegian/lexicon-nouns-nb-1';
import { NB_NOUNS_2 } from '../../src/adapters/norwegian/lexicon-nouns-nb-2';
import { NB_NAMES, NB_NOUNS_3 } from '../../src/adapters/norwegian/lexicon-nouns-nb-3';
import { NB_NOUNS_4 } from '../../src/adapters/norwegian/lexicon-nouns-nb-4';
import { NB_VERBS } from '../../src/adapters/norwegian/lexicon-verbs-nb';
import { norwegianProvider } from './norwegian-shared.mts';

export default norwegianProvider(
  'nb',
  {
    nouns: [['nouns-1', NB_NOUNS_1], ['nouns-2', NB_NOUNS_2], ['nouns-3', NB_NOUNS_3], ['nouns-4', NB_NOUNS_4]],
    names: NB_NAMES,
    verbs: NB_VERBS,
    adjectives: NB_ADJECTIVES,
    functionForms: NB_FUNCTION_FORMS,
  },
  {
    sources: ['src/adapters/norwegian', 'src/adapters/nb.ts', 'packages/language-packs/src/packs/nb.ts'],
    rights: [
      "The Bokmål word lists, paradigm rules and closed classes are the project's own work: written by a model (owner-authored, AI-drafted) from its own knowledge of Norwegian, and NOT checked by a native speaker or against Norsk ordbank / Ordbøkene.",
      'The pack manifest states the course word list and rules as "Owner-authored, AI-drafted; not reviewed by a native speaker". No table is copied from a third-party source.',
      "THIRD-PARTY-NOTICES.md and the pack file state no separate licence for these lists, so no licence is stated for them (see Licence above). The Bokmål dictionary the pack ships (kaikki-nb, Wiktionary, CC BY-SA 4.0) is not part of this export.",
    ],
    notes: [
      'Every row is machine-drafted and unreviewed; rows marked unverified (^ in the list) are cells the author was unsure of. The raw list line is kept in cls.row.',
      'The engine merges duplicate rows (same lemma and gender, or same verb or adjective lemma); this export lists every line, so a duplicated lemma appears twice here and once in the analyser.',
      'The two valid 2005 spellings bro / bru are one lemma in the analyser (NB_NOUN_VARIANTS in lexicon.ts); the variant forms come from the analyser, not from a row.',
      'A feminine noun has both paradigms (ei bok, boka and en bok, boken); the analyser marks its gender Fem,Masc.',
      'Rules that live only in code are not captured: compound splitting (compounds.ts), older spellings and Riksmål (historical.ts), particle verbs (units.ts), constructions (constructions.ts), the sentence layer (syntax.ts, context.ts), pronunciation and production checks, and name guessing for words outside the lists.',
      "Closed-class forms carry the analyser's own morph tags; a possessive's Number is the thing owned, as the analyser writes it.",
    ],
  },
);
