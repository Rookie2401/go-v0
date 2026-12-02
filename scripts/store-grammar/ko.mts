// Korean: the compiled core and the hand tables of src/adapters/korean, listed for scripts/store-grammar.mts.
// The big word chart (public/lexicon/ko/standard) is already in the Language Store and is not exported again here.
import type { PartOfSpeech } from '../../src/core';
import { KO_CORE } from '../../src/adapters/korean/generated/core';
import { koBareLemma, koEntryLemma, koSharedPos, type KoLexEntry } from '../../src/adapters/korean/index-store';
import { ENDINGS } from '../../src/adapters/korean/endings';
import {
  FUSED, KO_AUXILIARIES, KO_CONJUNCTIVE_ADVERBS, KO_COPULA, KO_EXISTENTIALS, KO_NEG_COPULA, KO_NEGATION_VERBS, PARTICLES,
} from '../../src/adapters/korean/particles';
import { KO_PHRASES } from '../../src/adapters/korean/phrases';
import type { ClosedRow, GrammarProvider, GrammarRow } from './types.mts';

/** Everything an entry states beyond its lemma, part of speech and gloss, under the entry's own field names. */
function classOf(e: KoLexEntry): Record<string, unknown> {
  const { lemma: _lemma, gloss: _gloss, ...rest } = e;
  return Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
}

/** Affixes and roots (XPN, XSN, XSV, XSA, XR) have no shared part of speech: they are word parts, exported as closed rows. */
const isAffix = (e: KoLexEntry): boolean => koSharedPos(e) === undefined;

/** The core's entries once each (a Sino-Korean word is also filed under its Hanja key: the same object). */
function coreEntries(): KoLexEntry[] {
  const seen = new Set<KoLexEntry>();
  const out: KoLexEntry[] = [];
  for (const key of Object.keys(KO_CORE.entries).sort()) {
    for (const e of KO_CORE.entries[key]!) {
      if (seen.has(e)) continue;
      seen.add(e);
      out.push(e);
    }
  }
  return out;
}

const rowOf = (set: string, e: KoLexEntry): GrammarRow => ({ lemma: koEntryLemma(e), pos: koSharedPos(e) as PartOfSpeech, gloss: e.gloss, set, cls: classOf(e) });
const rowsOf = (set: string, list: readonly KoLexEntry[]): GrammarRow[] => list.filter((e) => !isAffix(e)).map((e) => rowOf(set, e));

const str = (v: unknown): string => String(v);

function particleRows(): ClosedRow[] {
  const out: ClosedRow[] = [];
  for (const p of Object.values(PARTICLES)) {
    for (const f of p.forms) {
      const features: Record<string, string> = { ...p.morph, id: p.id, tag: p.tag, class: p.cls, after: f.after };
      if (p.hosts) features.hosts = p.hosts.join(',');
      out.push({ form: f.text, lemma: p.family, pos: p.tag === 'XSN' ? 'PART' : 'ADP', features, gloss: p.role, set: 'particles' });
    }
  }
  return out;
}

function endingRows(): ClosedRow[] {
  const out: ClosedRow[] = [];
  for (const e of ENDINGS) {
    const base: Record<string, string> = { ...e.morph, id: e.id, tag: e.tag, pred: e.pred };
    if (e.slot !== undefined) base.slot = str(e.slot);
    if (e.pending) base.pending = 'true';
    if (e.exist) base.exist = 'true';
    if (e.noHon) base.noHon = 'true';
    if (e.noFut) base.noFut = 'true';
    if (e.yo) base.yo = 'true';
    if (e.lit) base.lit = 'true';
    if (e.after) base.after = typeof e.after === 'string' ? e.after : e.after.join(',');
    if (e.moods) base.moods = e.moods.join(',');
    if (e.afterSyl) base.afterSyl = e.afterSyl;
    if (e.hostCls) base.hostCls = e.hostCls;
    if (e.conn) base.conn = e.conn;
    const seen = new Set<string>();
    const put = (form: string, how: Record<string, string>): void => {
      const k = `${form}\u0000${JSON.stringify(how)}`;
      if (seen.has(k)) return;
      seen.add(k);
      out.push({ form, lemma: e.cite, pos: 'PART', features: { ...base, ...how }, gloss: e.role, set: 'endings' });
    };
    for (const f of e.forms) {
      if (f.attach === 'cv') {
        for (const c of f.c ?? []) put(c, { attach: 'cv', after: 'consonant' });
        if (f.v !== undefined) put(f.v, { attach: 'cv', after: 'vowel' });
      } else {
        put(f.tail ?? '', f.onlyAfter ? { attach: f.attach, onlyAfter: f.onlyAfter } : { attach: f.attach });
      }
    }
  }
  return out;
}

const provider: GrammarProvider = {
  lang: 'ko',
  sources: [
    'src/adapters/korean',
    'src/adapters/ko.ts',
    'src/dict/korean.ts',
    'packages/language-packs/src/packs/ko.ts',
    'packages/language-packs/src/packs/ko-grammar.ts',
  ],
  rights: [
    'The compiled core of the stem lexicon (generated/core.ts) is taken from the Korean entries of Wiktionary via kaikki.org (extract of 2026-10-30, retrieved 2026-11-25), under CC BY-SA 4.0 (Wiktionary contributors; processed by kaikki.org). Only the part of speech, conjugation class, first gloss (at most 80 characters, a short reviewed gloss in place for the commonest words), Hanja, pronunciation respelling and homonym number are kept.',
    'The `n` count in each row is a count of the spelling from the UD Korean-Kaist treebank, train split (CC BY-SA 4.0): counts only, no sentence. They choose the core and order readings.',
    'The particle and ending tables, the closed predicates (copulas, existentials, auxiliaries, conjunctive adverbs), the fused pronouns and the fixed expressions are hand-written for this product ("machine-drafted", reviewed by no native speaker, per the pack\'s own provenance); THIRD-PARTY-NOTICES.md names no external licence for them, and the repository states none (see Licence above).',
    'The full word chart (public/lexicon/ko/standard) is already in the Language Store and is not part of this export.',
  ],
  lexemes() {
    const core = coreEntries().filter((e) => !isAffix(e));
    return [
      ...core.map((e) => rowOf('core', e)),
      ...rowsOf('closed-predicates', [KO_COPULA, KO_NEG_COPULA]),
      ...rowsOf('existentials', KO_EXISTENTIALS),
      ...rowsOf('auxiliaries', KO_AUXILIARIES),
      ...rowsOf('negation-verbs', KO_NEGATION_VERBS),
      ...rowsOf('conjunctive-adverbs', KO_CONJUNCTIVE_ADVERBS),
    ];
  },
  closed() {
    const out: ClosedRow[] = [];
    // affixes and roots of the core: word parts, never a word alone
    for (const e of coreEntries().filter(isAffix)) {
      out.push({ form: e.lemma, lemma: koEntryLemma(e), pos: 'X', features: Object.fromEntries(Object.entries(classOf(e)).map(([k, v]) => [k, str(v)])), gloss: e.gloss, set: 'core-affixes' });
    }
    out.push(...particleRows(), ...endingRows());
    // fused pronouns (내가 = 나 + 가): the contracted spelling, the word it is made of, the particle it contains
    for (const [form, f] of Object.entries(FUSED)) {
      out.push({
        form, lemma: f.pron, pos: f.tag === 'NP' ? 'PRON' : 'NOUN',
        features: { fusedParticle: f.particle, particleText: f.text, glossPattern: f.fp.source, pronSpan: f.pronSpan.join('-'), partSpan: f.partSpan.join('-'), tag: f.tag },
        set: 'fused-pronouns',
      });
    }
    // fixed expressions (a headword or a particle + verb frame): the displayed pattern only, never a sentence
    for (const p of KO_PHRASES) {
      out.push({ form: p.display, lemma: p.display, pos: 'X', features: { id: p.id, kind: p.kind, headword: String(p.headword), pattern: p.pattern.join(' '), second: p.second.join(',') }, gloss: p.gloss, set: 'phrases' });
    }
    return out;
  },
  // a homonym the sentence does not decide is answered with the bare headword (눈), not the numbered one (눈²)
  analysedLemmas: (row) => (koBareLemma(row.lemma) !== row.lemma ? [koBareLemma(row.lemma)] : []),
  notes: [
    'The rows are the compiled CORE only (the commonest headwords and every closed-class word of the stem lexicon, 7,257 entries). The full chart of 37,007 rows is in the Language Store already (lexicon/ko/standard) and is not repeated; a word outside the core has no paradigm here because the analyser reads its chart through a loader this script does not prepare. A word outside the core, or one the check meets as part of a form, may therefore be unknown to the analyser in this run: the check is reliable for core words, unreliable for anything that needs the chart.',
    'Lemma convention: a homonym that is not the main entry of its spelling is numbered with superscript digits (눈², koEntryLemma); the row carries that lemma and the headword is the same without the number. The analyser answers a homonym set it cannot decide with the bare headword, so the check also accepts the bare headword for a numbered row (analysedLemmas): a bare answer for a numbered row is therefore not proof that the right entry was chosen. `cls.hom` and `cls.set` (main, other, balanced) are the entry\'s own fields.',
    'Affixes and roots (XPN, XSN, XSV, XSA, XR) are in closed.json under the set core-affixes with part of speech X; the entry\'s own fields are in `features`.',
    'Endings are not whole words: each form is the allomorph that is attached (a tail such as 지, ㅆ, 다, a consonant or a vowel allomorph). The check will not find these alone as the lemma named by the cite; the attachment (bare, eu, aeo, cv) and host rules are in the features and in endings.ts and conjugate.ts. The pre-final and final endings of Korean Bible translations are marked lit.',
    'The Hangul arithmetic (syllable composition and decomposition), the stem alternations of the nine conjugation classes (R D B S H Reu Reo U Ha), vowel harmony, contraction and the order of endings in a chain exist only as code (conjugate.ts, hangul.ts, paradigm.ts, analyze.ts): source/ only.',
    'The numeral digit tables of particles.ts (Sino-Korean and native pieces) and the bound contractions (누 내 제 네) are module-private constants and are not listed here.',
    'The sentence layer (sentence.ts), the pins (pins.ts: regular expressions for hand corrections), the constructions (constructions.ts) and the pronunciation rules are rules, not tables; constructions and pins hold explanations or sentence-context patterns and are in source/ only.',
    'The pack file ko-grammar.ts holds grammar explanations in prose and is copied to source/ unchanged; it contains no Bible text.',
  ],
};

export default provider;
