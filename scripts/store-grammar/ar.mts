// Arabic: what the analyser holds in code beside the big word chart (public/lexicon/ar/standard, which is already in the Language
// Store and is NOT exported again). The analyser has no paradigm(): its forms come from Wiktionary's tables (the compiled core here,
// the shards in the chart). So the rows below are the compiled core (one row per lemma, its forms in `listed`), the hand lists and
// tables of src/adapters/arabic, and the closed classes and clitics.
import type { PartOfSpeech } from '../../src/core';
import { AR_CORE } from '../../src/adapters/arabic/generated/core';
import { AR_PHRASES } from '../../src/adapters/arabic/generated/phrases';
import { AR_PREFERRED } from '../../src/adapters/arabic/generated/preferences';
import { AR_CLOSED, AR_PRIORS, arClosedGlossTable } from '../../src/adapters/arabic/closed';
import { AR_PRONOUNS, AR_PROCLITICS, ENCLITIC_PARTICLES } from '../../src/adapters/arabic/clitics';
import {
  AR_CONSTRUCT_HEADS, AR_DEMONSTRATIVES, AR_INNA_LEMMAS, AR_KANA_LEMMAS, AR_MOOD_PARTICLES, AR_NEGATION, AR_NUMBER_WORDS,
  AR_PERSONAL, AR_PREPOSITIONS_WITH_VERB, AR_RELATIVES, AR_SAFE_PARTICLES, AR_SAFE_PREPOSITIONS, AR_TEEN_UNITS, AR_VERB_PARTICLES,
} from '../../src/adapters/arabic/government';
import { AR_IDENTITIES } from '../../src/adapters/arabic/identities';
import { applyVocal } from '../../src/adapters/arabic/text';
import { arMorphFromTags } from '../../src/adapters/arabic/tags';
import { lexOf } from '../../src/adapters/arabic/index-store';
import glossChoices from '../../src/adapters/arabic/gloss-choices.json';
import preferencesReviewed from '../../src/adapters/arabic/preferences-reviewed.json';
import answerExclusions from '../../src/adapters/arabic/answer-exclusions.json';
import type { ClosedRow, GrammarProvider, GrammarRow } from './types.mts';

const POS = new Set<string>(['NOUN', 'PROPN', 'VERB', 'AUX', 'ADJ', 'ADV', 'PRON', 'DET', 'ADP', 'CONJ', 'SCONJ', 'PART', 'NUM', 'INTJ', 'CLF', 'PUNCT', 'X']);
const asPos = (p: string): PartOfSpeech => (POS.has(p) ? (p as PartOfSpeech) : 'X');
/** "<vocalized head>|<POS>" or "...|<POS>|2" -> head and part of speech. */
const splitId = (id: string): { head: string; pos: PartOfSpeech } => { const [head, pos] = id.split('|'); return { head: head ?? id, pos: asPos(pos ?? 'X') }; };

/** The compiled core: one row per lemma, with every form of its table (vocalized) and the labels of the form as the source gives them. */
function coreRows(): GrammarRow[] {
  const listed = new Map<number, Map<string, { form: string; features: Record<string, string> }>>();
  for (const [key, rows] of Object.entries(AR_CORE.forms)) {
    for (const [lemma, code, vocal] of rows) {
      const lemmaId = AR_CORE.lemmaIds[lemma]!;
      const tags = AR_CORE.codes[code]!;
      const pos = AR_CORE.lemmas[lemmaId]?.[2] ?? 'X';
      const form = applyVocal(key, vocal);
      const features = { ...arMorphFromTags(tags, pos), SourceTags: tags.split('|').join(',') };
      const per = listed.get(lemma) ?? new Map();
      per.set(`${form}\t${tags}`, { form, features });
      listed.set(lemma, per);
    }
  }
  return AR_CORE.lemmaIds.map((lemmaId, i) => {
    const [head, gloss, pos, lex, count, root] = AR_CORE.lemmas[lemmaId]!;
    const cls: Record<string, unknown> = { lemmaId, lexemeFeatures: lexOf(AR_CORE.lemmas[lemmaId]), frequencyEstimate: count };
    if (root) cls.root = root;
    if (lex) cls.lex = lex;
    return { lemma: head, pos: asPos(pos), gloss, set: 'core-lemmas', cls, listed: [...(listed.get(i)?.values() ?? [])] };
  });
}

const keyRow = (set: string, key: string, pos: PartOfSpeech, cls: Record<string, unknown>, gloss?: string): GrammarRow => ({ lemma: key, pos, set, gloss, cls: { key, ...cls } });
const keysOf = (set: string, keys: Iterable<string>, pos: PartOfSpeech): GrammarRow[] => [...keys].map((k) => keyRow(set, k, pos, {}));

function listRows(): GrammarRow[] {
  const out: GrammarRow[] = [];
  // government.ts
  for (const [k, v] of Object.entries(AR_MOOD_PARTICLES)) out.push(keyRow('mood-particles', k, 'PART', { ...v }, v.label));
  out.push(...keysOf('safe-particles', AR_SAFE_PARTICLES, 'PART'));
  for (const [k, v] of Object.entries(AR_VERB_PARTICLES)) out.push(keyRow('verb-particles', k, 'PART', { ...v }, v.label));
  for (const [k, v] of Object.entries(AR_NEGATION)) out.push(keyRow('negation-particles', k, 'PART', { ...v }, v.label));
  out.push(...keysOf('safe-prepositions', AR_SAFE_PREPOSITIONS, 'ADP'));
  out.push(...keysOf('prepositions-that-may-take-a-verb', AR_PREPOSITIONS_WITH_VERB, 'ADP'));
  out.push(...keysOf('construct-heads', AR_CONSTRUCT_HEADS, 'X'));
  out.push(...keysOf('inna-and-sisters', AR_INNA_LEMMAS, 'PART'));
  for (const [k, g] of Object.entries(AR_KANA_LEMMAS)) out.push(keyRow('kana-and-sisters', k, 'VERB', {}, g));
  for (const [k, v] of Object.entries(AR_NUMBER_WORDS)) out.push(keyRow('number-words', k, 'NUM', { ...v }));
  out.push(...keysOf('teen-units', AR_TEEN_UNITS, 'NUM'));
  for (const [k, v] of Object.entries(AR_PERSONAL)) out.push(keyRow('personal-pronouns', k, 'PRON', { ...v }));
  out.push(...keysOf('demonstratives', AR_DEMONSTRATIVES, 'PRON'));
  out.push(...keysOf('relatives', AR_RELATIVES, 'PRON'));
  // closed.ts: the hand priors and the reviewed hand glosses
  for (const [k, v] of Object.entries(AR_PRIORS)) out.push({ lemma: v.lemma, pos: asPos(v.pos[0] ?? 'X'), set: 'hand-priors', cls: { key: k, pos: [...v.pos] } });
  for (const [id, g] of arClosedGlossTable()) { const { head, pos } = splitId(id); out.push({ lemma: head, pos, gloss: g, set: 'closed-glosses', cls: { id } }); }
  // identities.json: which lexeme a bare spelling stands for (null: reviewed and balanced)
  for (const [k, v] of Object.entries(AR_IDENTITIES)) {
    if (v === null) out.push({ lemma: k, pos: 'X', set: 'identities', cls: { key: k, main: null } });
    else { const { head, pos } = splitId(v.replace(/^[^|]*?\+(?=[^+|]*\|)/, '').replace(/\+[^+|]*$/, '')); out.push({ lemma: head, pos, set: 'identities', cls: { key: k, main: v } }); }
  }
  // generated/preferences.ts and preferences-reviewed.json
  for (const [loser, winners] of Object.entries(AR_PREFERRED)) { const { head, pos } = splitId(loser); out.push({ lemma: head, pos, set: 'preferences', cls: { id: loser, preferredOver: [...winners] } }); }
  const rev = preferencesReviewed as { prefer: Record<string, string[]>; balanced: string[][] };
  for (const [loser, winners] of Object.entries(rev.prefer)) { const { head, pos } = splitId(loser); out.push({ lemma: head, pos, set: 'preferences-reviewed-prefer', cls: { id: loser, preferredOver: winners } }); }
  for (const pair of rev.balanced) { const { head, pos } = splitId(pair[0] ?? ''); out.push({ lemma: head, pos, set: 'preferences-reviewed-balanced', cls: { pair } }); }
  // gloss-choices.json, answer-exclusions.json
  for (const [id, kw] of Object.entries((glossChoices as { choices: Record<string, string[]> }).choices)) { const { head, pos } = splitId(id); out.push({ lemma: head, pos, set: 'gloss-choices', cls: { id, senseKeywords: kw } }); }
  for (const [id, ex] of Object.entries((answerExclusions as { exclude: Record<string, string[]> }).exclude)) { const { head, pos } = splitId(id); out.push({ lemma: head, pos, set: 'answer-exclusions', cls: { id, excluded: ex } }); }
  // generated/phrases.ts: the dictionary's multi-word headwords (the 34 proverbs are left out: they are sentences)
  const phrasePos: Record<string, PartOfSpeech> = { adj: 'ADJ', adv: 'ADV', conj: 'CONJ', intj: 'INTJ', noun: 'NOUN', num: 'NUM', prep: 'ADP', verb: 'VERB' };
  for (const [text, pos, gloss] of AR_PHRASES) {
    if (pos === 'proverb') continue;
    out.push({ lemma: text, pos: phrasePos[pos] ?? 'X', gloss, set: 'phrases', cls: { dictionaryPartOfSpeech: pos } });
  }
  return out;
}

const provider: GrammarProvider = {
  lang: 'ar',
  sources: [
    'src/adapters/ar.ts',
    'src/adapters/arabic/generated/core.ts',
    'src/adapters/arabic/generated/phrases.ts',
    'src/adapters/arabic/generated/preferences.ts',
    'src/adapters/arabic/closed.ts',
    'src/adapters/arabic/clitics.ts',
    'src/adapters/arabic/government.ts',
    'src/adapters/arabic/identities.ts',
    'src/adapters/arabic/identities.json',
    'src/adapters/arabic/gloss-choices.json',
    'src/adapters/arabic/preferences-reviewed.json',
    'src/adapters/arabic/answer-exclusions.json',
    'src/adapters/arabic/tags.ts',
    'src/adapters/arabic/index-store.ts',
    'src/adapters/arabic/text.ts',
    'packages/language-packs/src/packs/ar.ts',
    'packages/language-packs/src/packs/ar-grammar.ts',
  ],
  rights: [
    'The forms, vowels, roots and glosses of the compiled core, the phrases and the preference and gloss tables derived from them come from Wiktionary\'s Arabic entries, conjugation and declension tables and form-of pages, via kaikki.org (extract of 2026-09-22), under CC BY-SA 4.0 (Wiktionary contributors; processing by Wiktextract). THIRD-PARTY-NOTICES.md states they are an adaptation under the same licence.',
    'The frequency estimates in the core come from hermitdave/FrequencyWords, the Arabic list ar_50k (CC BY-SA 4.0), and only order readings.',
    'The closed classes, clitics, government tables, reviewed identities, preferences and gloss choices are written for this project, machine-drafted and not reviewed by a native speaker or an Arabist; the licence of these hand-written tables is not stated separately in THIRD-PARTY-NOTICES.md or the pack\'s rights block (see Licence above).',
    'The Quranic Arabic Corpus morphology, CAMeL Tools data, the UD Arabic PADT treebank and Lane\'s Lexicon are not used.',
  ],
  lexemes() {
    return [...coreRows(), ...listRows()];
  },
  closed() {
    const out: ClosedRow[] = [];
    for (const entries of Object.values(AR_CLOSED)) {
      for (const e of entries) {
        const features: Record<string, string> = { ...e.morph };
        if (e.role) features.Role = e.role;
        if (e.governs) features.Governs = e.governs;
        if (e.formOf) features.FormOf = e.formOf;
        if (e.suffix) features.Suffix = e.suffix;
        if (e.fusedOf) features.FusedOf = e.fusedOf;
        out.push({ form: e.form, lemma: e.lemma, pos: e.pos, features, gloss: e.gloss, set: 'closed-classes' });
      }
    }
    for (const c of Object.values(AR_PROCLITICS)) out.push({ form: c.vocalized, lemma: c.lemma, pos: c.pos, features: { Id: c.id, Kind: c.kind, Role: c.role }, gloss: c.gloss, set: 'proclitics' });
    for (const p of AR_PRONOUNS) out.push({ form: p.vocalized, lemma: p.vocalized, pos: 'PRON', features: { ...p.morph, Attached: 'Yes', Object: p.object ? 'Yes' : 'No', Possessive: p.possessive ? 'Yes' : 'No' }, gloss: p.english, set: 'attached-pronouns' });
    for (const k of ENCLITIC_PARTICLES) out.push({ form: k, lemma: k, pos: 'PART', features: { TakesAttachedPronoun: 'Yes' }, set: 'particles-taking-pronouns' });
    return out;
  },
  notes: [
    'The Arabic analyser generates no paradigm (it has no paradigm() function): its forms are the rows of Wiktionary\'s tables. Every row therefore has paradigm null; the compiled core\'s forms are in `listed` for the 1676 core lemmas, with the features the analyser\'s own tag reader (tags.ts) makes of the source\'s labels, and the labels themselves under SourceTags.',
    'The big word chart (public/lexicon/ar/standard, every other lemma and form) is already in the Language Store and is not exported again. The core is a selection: it marks keys it holds only in part, and the full list of forms of a word outside it is in that chart.',
    'The listed forms are not checked by the runner (it only calls paradigm()); the check covers each row\'s lemma alone, read by the analyser with the core installed and no chart loaded. A key the core flags as partial is not credited without its shard, so some core lemmas read as undecided or as another word in this check; that is the analyser being cautious, not a table error.',
    'Lists made of bare keys (mood-particles, safe-particles, safe-prepositions, construct-heads, number-words, personal-pronouns, demonstratives, relatives, kana-and-sisters, teen-units) hold unvowelled spellings as the analyser keys them, with part of speech approximated (construct-heads: X). Their lemma is the key, so the check finds many of them under another vocalized lemma.',
    'Identities: the lemma of a row is the head of the reading the list names; the key (a bare spelling), the full value (it may carry attached letters such as ف+ or +ي) and null (reviewed and balanced; lemma = the spelling, part of speech X) are in cls.',
    'Not exported as rows: the list of prepositions built from closed.ts (AR_PREPOSITIONS, derived), the 34 proverbs of generated/phrases.ts (sentences), deck-limits.ts (generated from test-sweep fixtures of the repository), and the rules that exist only as code: clitic segmentation and what each clitic allows (clitics.ts), stem restoration, pattern guessing (guess.ts), the sentence rules (sentence.ts, syntax.ts, constructions.ts), numbers, dialect detection, transliteration.',
    'Closed-class features carry the table\'s own extra fields as Role, Governs, FormOf, Suffix and FusedOf (the contract has no other place for them). The attached pronouns are written as the analyser\'s table writes them, with a leading tatweel (ـهُ), and are not words that stand alone: the check reports them as unknown or other-lemma.',
    'The pack\'s grammar file (ar-grammar.ts) is generated from tags.ts and constructions.ts; it is in source/ for reference.',
  ],
};

export default provider;
