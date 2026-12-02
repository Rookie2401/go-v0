// Hebrew: what the analyser holds in code beside its big charts (public/lexicon/he, already in the Language Store), listed for
// scripts/store-grammar.mts.
//   - the compiled Biblical core (src/adapters/hebrew/generated/biblical-core.ts): the Open Scriptures Hebrew Bible reading of every
//     attested form of 441 lemmas (the closed classes and the commonest words), each reading with the source's own morphology code
//   - the prefix table (oshb.ts PREFIXES)
//   - the hand table of prepositions with pronoun suffixes (pronominal.ts), read through the analyser's own function
import type { PartOfSpeech, RawToken } from '../../src/core';
import { BIBLICAL_CORE } from '../../src/adapters/hebrew/generated/biblical-core';
import type { HeFormRow } from '../../src/adapters/hebrew/index-store';
import { lemmaStem } from '../../src/adapters/hebrew/index-store';
import { PREFIXES, decodeOshb } from '../../src/adapters/hebrew/oshb';
import { PRONOMINAL_FORMS, pronominalReadings } from '../../src/adapters/hebrew/pronominal';
import type { ClosedRow, GrammarProvider, GrammarRow } from './types.mts';

type Listed = NonNullable<GrammarRow['listed']>;

/** The lemma classes the core holds for every attested form (function words); the rest are word lists with a paradigm. */
const CLOSED_POS = new Set<string>(['INTJ', 'PART', 'ADP', 'PRON', 'CONJ', 'SCONJ', 'ADV']);

/** Every reading the core gives to a form of this lemma id: the decoded features, the prefix chain and the source's own code. */
function readingsByLemma(): Map<string, Array<{ form: string; features: Record<string, string> }>> {
  const out = new Map<string, Array<{ form: string; features: Record<string, string> }>>();
  const forms = Object.keys(BIBLICAL_CORE.forms).sort();
  for (const form of forms) {
    for (const row of BIBLICAL_CORE.forms[form] as HeFormRow[]) {
      const [lemmaChain, code] = row;
      const d = decodeOshb(lemmaChain, code);
      const features: Record<string, string> = { ...d.morph, Code: code };
      const chain = lemmaChain.split('/').slice(0, -1).join('/');
      if (chain) features.Prefixes = chain;
      if (d.suffix) features.Suffix = Object.entries(d.suffix.morph).map(([k, v]) => `${k}=${v}`).join(',') || 'yes';
      if (d.aramaic) features.Language = 'Aramaic';
      const id = lemmaStem(lemmaChain);
      const list = out.get(id) ?? [];
      list.push({ form, features });
      out.set(id, list);
    }
  }
  return out;
}

const provider: GrammarProvider = {
  lang: 'he',
  // the big charts under public/lexicon/he are in the Store already and are not named here
  sources: ['src/adapters/hebrew', 'src/adapters/he.ts', 'packages/language-packs/src/packs/he.ts'],
  rights: [
    'The compiled Biblical core is a cut of the Open Scriptures Hebrew Bible (OSHB) morphology of the Tanakh, aligned to the Miqra according to the Masorah: morphology CC BY 4.0 (github.com/openscriptures/morphhb); the text it was aligned to CC BY-SA 4.0 (via Sefaria); glosses from Brown-Driver-Briggs, Strong\'s and the Open Scriptures lexical index (public domain). Every row is the source\'s own reading of a word of the Bible, not an analysis made here. This is what the pack file (packs/he.ts) states.',
    'THIRD-PARTY-NOTICES.md states OSHB only in its Biblical Aramaic entry (OSHB annotations CC BY 4.0; Westminster Leningrad Codex base text public domain; HebrewLexicon CC BY 4.0, not share-alike); it has NO separate entry for the Hebrew core, the Modern Hebrew Wiktionary tables or the Hebrew dictionary. That gap is not filled here.',
    'The table of prepositions with pronoun suffixes (pronominal.ts) and the prefix table are owner-authored and AI-drafted, not reviewed by a native speaker (as the file and the pack say). Only forms and features are exported, no verse text.',
  ],
  lexemes() {
    const byLemma = readingsByLemma();
    const rows: GrammarRow[] = [];
    // lemma ids in numeric order where they are numbers, so the output is stable
    const ids = Object.keys(BIBLICAL_CORE.lemmas).sort((a, b) => (parseInt(a, 10) - parseInt(b, 10)) || (a < b ? -1 : a > b ? 1 : 0));
    for (const id of ids) {
      const [headword, gloss, pos, count, translit] = BIBLICAL_CORE.lemmas[id]!;
      if (CLOSED_POS.has(pos)) continue; // listed under closed()
      const listed: Listed = (byLemma.get(id) ?? []).map((r) => ({ form: r.form, features: r.features }));
      rows.push({ lemma: headword, pos: pos as PartOfSpeech, gloss, set: 'biblical-core-lemmas', cls: { lemmaId: id, tokenCount: count, ...(translit ? { transliteration: translit } : {}) }, listed });
    }
    return rows;
  },
  closed() {
    const out: ClosedRow[] = [];
    const byLemma = readingsByLemma();
    const ids = Object.keys(BIBLICAL_CORE.lemmas).sort((a, b) => (parseInt(a, 10) - parseInt(b, 10)) || (a < b ? -1 : a > b ? 1 : 0));
    for (const id of ids) {
      const [headword, gloss, pos] = BIBLICAL_CORE.lemmas[id]!;
      if (!CLOSED_POS.has(pos)) continue;
      for (const r of byLemma.get(id) ?? []) out.push({ form: r.form, lemma: headword, pos: pos as PartOfSpeech, features: r.features, gloss, set: 'biblical-core-closed' });
    }
    for (const [code, p] of Object.entries(PREFIXES)) {
      out.push({ form: p.lemma, lemma: p.lemma, pos: p.pos, features: { ...(p.morph ?? {}), PrefixCode: code }, gloss: p.gloss, set: 'attachable-prefixes' });
    }
    // the hand table: each spelling is read by the analyser's own function (unpointed text), so lemma, features and meaning are the table's
    for (const form of [...PRONOMINAL_FORMS].sort()) {
      const token: RawToken = { surface: form, start: 0, end: form.length, isWord: true, normalized: form };
      for (const c of pronominalReadings(token, form, false)) {
        out.push({ form, lemma: c.lemma ?? form, pos: (c.pos ?? 'ADP') as PartOfSpeech, features: { ...c.morph }, gloss: c.gloss, set: 'prepositions-with-pronoun-suffix' });
      }
    }
    return out;
  },
  notes: [
    'The Biblical core is attested forms, not generated paradigms: heParadigm() reads the installed indexes and returns only the cells a source holds ("attested": true). `listed` holds every reading the core has for the lemma, as the source wrote it: the form as written (with its attached prefixes, which are part of the form), the features decoded from the OSHB code, the code itself (Code), the prefix chain (Prefixes) and the suffix (Suffix). The same form can appear in several rows.',
    'Only the core is exported here: 441 lemmas (the closed classes and the commonest Biblical words, about 68 % of the Tanakh tokens). The full Biblical index and the whole Modern Hebrew index are the charts already in the Store.',
    'Lemma ids (cls.lemmaId) are the source\'s own numbers (Strong\'s-style); two lemmas can share a headword (for example two entries of אַיִן).',
    'Lemmas whose part of speech is INTJ, PART, ADP, PRON, CONJ, SCONJ or ADV are exported only as closed-class forms (set biblical-core-closed), with every attested reading; the rest are rows.',
    'Pronominal suffixes on nouns, verbs and prepositions in the Bible are in the source\'s code (Suffix) on the form; the table of suffix endings itself is code in oshb.ts (decodeOshbSegment) and in source/ only. The table of prepositions with pronoun suffixes (14 prepositions, 9 persons) is exported as closed forms; it is read for UNPOINTED text only (a pointed form is the Tanakh index\'s).',
    'Rules that exist only as code: peeling the prefixes וְ בְּ לְ כְּ מִ הַ שֶׁ הֲ off a form (analyze.ts), matching an unpointed word to pointed forms through its consonants, the Modern Hebrew readings from Wiktionary tables (not here), the choice of the period of a sentence, verb component cutting (form-analysis.ts) and the English of a form (word-analysis.ts).',
  ],
};

export default provider;
