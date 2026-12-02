// Russian: what src/adapters/russian holds in code beside the Wiktionary form index (the sharded index in public/lexicon/ru/standard is
// already in the Language Store and is NOT exported here), listed for scripts/store-grammar.mts.
//
// The Russian analyser generates no paradigm (it has no paradigm()): the dictionary's table is the paradigm. So the compiled core's
// forms are given as `listed` forms of each row, with the features the analyser's own tag table (tags.ts) reads from the source's labels.
import type { PartOfSpeech } from '../../src/core';
import { RU_CORE } from '../../src/adapters/russian/generated/core';
import { RU_CLOSED, RU_PRONOUN_LEXEME } from '../../src/adapters/russian/closed';
import { RU_PREPOSITIONS } from '../../src/adapters/russian/government';
import { RU_MOTION_PAIRS } from '../../src/adapters/russian/motion';
import { ruFeaturesOfCode } from '../../src/adapters/russian/tags';
import { ruKey } from '../../src/adapters/russian/text';
import type { ClosedRow, GrammarProvider, GrammarRow } from './types.mts';

/** Parts of speech of the core's lemmas that are closed classes: they go to closed(), every other lemma to lexemes(). */
const CLOSED_POS: ReadonlySet<string> = new Set(['PRON', 'DET', 'ADP', 'CONJ', 'SCONJ', 'PART', 'NUM']);

/** The forms of each lemma (by its index in lemmaIds), in the core's own order. */
function formsByLemma(): Map<number, Array<{ form: string; code: string }>> {
  const byLemma = new Map<number, Array<{ form: string; code: string }>>();
  for (const form of Object.keys(RU_CORE.forms).sort()) {
    for (const row of RU_CORE.forms[form]!) {
      const list = byLemma.get(row[0]) ?? [];
      list.push({ form, code: RU_CORE.codes[row[1]]! });
      byLemma.set(row[0], list);
    }
  }
  return byLemma;
}

const coreRows = (): Array<{ id: string; head: string; gloss: string; pos: string; lex: string; count: number; partners?: string[]; forms: Array<{ form: string; code: string }> }> => {
  const byLemma = formsByLemma();
  return RU_CORE.lemmaIds.map((id, i) => {
    const l = RU_CORE.lemmas[id]!;
    return { id, head: l[0], gloss: l[1], pos: l[2], lex: l[3], count: l[4], ...(l[5] ? { partners: l[5] } : {}), forms: byLemma.get(i) ?? [] };
  });
};

function featuresOf(code: string, pos: string, lex: string): Record<string, string> {
  return ruFeaturesOfCode(code, pos, lex).morph;
}

const provider: GrammarProvider = {
  lang: 'ru',
  sources: [
    'src/adapters/russian',
    'src/adapters/ru.ts',
    'packages/language-packs/src/packs/ru.ts',
    'packages/language-packs/src/packs/ru-grammar.ts',
  ],
  rights: [
    'The compiled core (generated/core.ts), the tag table and the closed-class forms come from the Russian entries, inflection tables and form-of pages of Wiktionary, via kaikki.org (extract last modified 2026-10-30), CC BY-SA 4.0 (Wiktionary contributors); the core is an adaptation under the same licence.',
    'Form priors and priors (generated/form-priors.ts, priors.ts) are counts only from the Universal Dependencies Russian-GSD treebank, train split, CC BY-SA 4.0; no sentence is included.',
    'The verbs-of-motion table, the preposition table (government.ts), the hand closed-class forms and the pronoun features are hand-written (AI-drafted for the pack, not reviewed by a native speaker or a Russianist); THIRD-PARTY-NOTICES.md states no licence for them (see Licence above).',
  ],
  lexemes() {
    const out: GrammarRow[] = [];
    // the compiled core: every open-class lemma, with its forms as the source's labels give them
    for (const r of coreRows()) {
      if (CLOSED_POS.has(r.pos)) continue;
      const cls: Record<string, unknown> = { lemmaId: r.id, head: r.head, count: r.count };
      if (r.lex) cls.lex = r.lex;
      if (r.partners) cls.aspectPartners = r.partners;
      out.push({
        lemma: ruKey(r.head),
        pos: r.pos as PartOfSpeech,
        gloss: r.gloss,
        set: 'core-lemmas',
        cls,
        listed: r.forms.map((f) => ({ form: f.form, features: { ...featuresOf(f.code, r.pos, r.lex), sourceLabels: f.code } })),
      });
    }
    // government.ts: what each preposition governs
    for (const p of RU_PREPOSITIONS) {
      out.push({
        lemma: p.lemma, pos: 'ADP', set: 'preposition-government',
        cls: { variants: p.variants, mainCases: p.main, minorCases: p.minor, ...(p.contrast ? { contrast: p.contrast } : {}) },
      });
    }
    // motion.ts: the fourteen determinate / indeterminate pairs
    for (const p of RU_MOTION_PAIRS) {
      out.push({ lemma: p.determinate, pos: 'VERB', gloss: p.gloss, set: 'motion-pairs', cls: { kind: 'determinate', partner: p.indeterminate } });
      out.push({ lemma: p.indeterminate, pos: 'VERB', gloss: p.gloss, set: 'motion-pairs', cls: { kind: 'indeterminate', partner: p.determinate, ...(p.indeterminateAlt ? { alternativeSpelling: p.indeterminateAlt } : {}) } });
      if (p.reflexive) {
        out.push({ lemma: p.reflexive.determinate, pos: 'VERB', gloss: p.reflexive.gloss, set: 'motion-pairs', cls: { kind: 'determinate', reflexive: true, partner: p.reflexive.indeterminate } });
        out.push({ lemma: p.reflexive.indeterminate, pos: 'VERB', gloss: p.reflexive.gloss, set: 'motion-pairs', cls: { kind: 'indeterminate', reflexive: true, partner: p.reflexive.determinate } });
      }
    }
    // closed.ts: the lexeme features of the personal pronouns that the source's tables lack
    for (const [lemma, features] of Object.entries(RU_PRONOUN_LEXEME)) {
      out.push({ lemma, pos: 'PRON', set: 'pronoun-lexeme-features', cls: { features } });
    }
    return out;
  },
  closed() {
    const out: ClosedRow[] = [];
    for (const r of coreRows()) {
      if (!CLOSED_POS.has(r.pos)) continue;
      const lemma = ruKey(r.head);
      for (const f of r.forms) out.push({ form: f.form, lemma, pos: r.pos as PartOfSpeech, features: { ...featuresOf(f.code, r.pos, r.lex), sourceLabels: f.code }, gloss: r.gloss, set: 'core-closed-classes' });
    }
    for (const [form, entries] of Object.entries(RU_CLOSED)) {
      for (const e of entries) out.push({ form, lemma: e.lemma, pos: e.pos, features: e.morph, set: 'hand-closed-forms' });
    }
    return out;
  },
  notes: [
    'The Russian analyser has no paradigm(): the dictionary\'s inflection table is the paradigm. The rows therefore carry the compiled core\'s forms as `listed` forms (with the features tags.ts reads from the source\'s labels, and the raw labels as sourceLabels); no cell is generated, so the runner\'s form-by-form check tests each lemma\'s headword and its listed forms. Every row shows paradigm: null.',
    'Only the compiled core (1536 lemmas: the closed classes and the commonest words) is exported here. The full Wiktionary form index (public/lexicon/ru/standard, 467 shards) is already in the Language Store and is not exported again.',
    'The analyser reads that index through a loader the script does not prepare; without it a word outside the core gets a guessed ending reading or none, so a check against the analyser in a plain node run is reliable for core words only.',
    'Row lemma is the headword with its stress mark removed (ruKey); the headword with its stress is in cls.head. cls.lemmaId is the index\'s id (за́мок and замо́к differ only by a suffix: замок|NOUN, замок|NOUN|2).',
    'Closed-class lemmas of the core (PRON, DET, ADP, CONJ, SCONJ, PART, NUM) are in closed.json; open-class lemmas are rows (set core-lemmas). Fixed multi-word forms (the analytic future) are listed forms like any other.',
    'Left to source/ only: form priors (generated/form-priors.ts: for 593 ambiguous written forms, which reading the treebank prefers) and priors.ts (case/number and verb-form bundle counts) are counts keyed by form, not word lists; the verbs-of-motion prefixes and exceptions (motion.ts), government rules and sentence agreement (government.ts, sentence.ts), spelling rules (ё restoration, hyphenated words, guess.ts), numerals to words (numbers.ts), pronunciation and transliteration, constructions and phrases are rules or prose, not tables.',
    'The two groups preposition-government and motion-pairs repeat words that are also in the core; they carry the analyser\'s hand-written facts about them. Verb forms of the pairs are in the form index, not here.',
  ],
};

export default provider;
