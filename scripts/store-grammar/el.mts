// Greek (el): what the analyser holds in code beside its installed charts, listed for scripts/store-grammar.mts.
//
// The big Wiktionary charts (public/lexicon/el/ancient, koine, modern) are already in the Language Store and are NOT listed here.
// In code the analyser holds: the compiled Koine core (MorphGNT readings: closed classes and the commonest New Testament lemmas),
// the Modern Greek σε + article contraction table and the Modern Greek abbreviation list.
import fs from 'node:fs';
import path from 'node:path';
import type { PartOfSpeech } from '../../src/core';
import { elAbbreviation } from '../../src/adapters/greek/abbreviations';
import { seContraction } from '../../src/adapters/greek/contractions';
import { KOINE_CORE } from '../../src/adapters/greek/generated/koine-core';
import { decodeMorphGnt } from '../../src/adapters/greek/morphgnt';
import type { ClosedRow, GrammarProvider, GrammarRow } from './types.mts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/** Parts of speech whose core rows hold every attested form (fixed words); the others are word-list rows with attested forms. */
const CLOSED_POS = new Set<string>(['ADP', 'PRON', 'DET', 'CONJ', 'SCONJ', 'PART', 'INTJ', 'ADV']);

interface CoreForm { form: string; features: Record<string, string>; count: number }

/** Every attested form of each lemma id of the core, with the features MorphGNT's code gives it. */
function coreForms(): Map<string, CoreForm[]> {
  const out = new Map<string, CoreForm[]>();
  for (const [key, rows] of Object.entries(KOINE_CORE.forms)) {
    const form = key.replace(/^\d+/, ''); // one key carries a homograph digit (1ἕνεκεν)
    for (const [lemmaId, code, count] of rows) {
      const list = out.get(lemmaId) ?? [];
      const features = decodeMorphGnt(code, lemmaId).morph;
      if (!list.some((f) => f.form === form && JSON.stringify(f.features) === JSON.stringify(features))) list.push({ form, features, count });
      out.set(lemmaId, list);
    }
  }
  return out;
}

/** The keys of the abbreviation tables (they are not exported), read from the file; every entry is then fetched through the analyser's own function. */
function abbreviationKeys(): string[] {
  const src = fs.readFileSync(path.join(ROOT, 'src/adapters/greek/abbreviations.ts'), 'utf8');
  return [...src.matchAll(/^\s*'([^']+)':\s*A\(/gmu)].map((m) => m[1]!);
}

const provider: GrammarProvider = {
  lang: 'el',
  sources: [
    'src/adapters/el.ts',
    'src/adapters/greek/generated/koine-core.ts',
    'src/adapters/greek/abbreviations.ts',
    'src/adapters/greek/contractions.ts',
    'src/adapters/greek/morphgnt.ts',
    'src/adapters/greek/paradigm.ts',
    'src/adapters/greek/tags.ts',
    'src/adapters/greek/varieties.ts',
    'src/adapters/greek/index-store.ts',
    'packages/language-packs/src/packs/el.ts',
  ],
  rights: [
    'Koine core (koine-core.ts): MorphGNT (CC BY-SA 3.0, ed. James K. Tauber) over the SBL Greek New Testament. THIRD-PARTY-NOTICES.md states the text is CC BY 4.0 and the morphological parsing and lemmatisation CC BY-SA 3.0; the headword glosses are from Dodson, Abbott-Smith and Strong (public-domain lexicons, via the Biblia app). Septuagint figures are counts only. The Store carries forms and readings, no New Testament text.',
    'Wiktionary tables (Ancient and Modern Greek, via kaikki.org, CC BY-SA 4.0, Wiktionary contributors): they are the charts under public/lexicon/el and are not part of this export; THIRD-PARTY-NOTICES.md records them as normalised and sharded adaptations.',
    'The Modern Greek σε + article contractions and the abbreviation list are hand-written by the project; no licence line is stated for them in THIRD-PARTY-NOTICES.md or in the pack file.',
  ],
  lexemes() {
    const forms = coreForms();
    const rows: GrammarRow[] = [];
    for (const [id, l] of Object.entries(KOINE_CORE.lemmas)) {
      const [headword, gloss, pos, count, translit, labels, lxx] = l;
      if (CLOSED_POS.has(pos)) continue;
      rows.push({
        lemma: headword,
        pos: pos as PartOfSpeech,
        gloss,
        set: 'koine-core',
        cls: { id, variety: labels, translit, nt: count, lxx },
        listed: (forms.get(id) ?? []).map((f) => ({ form: f.form, features: f.features })),
      });
    }
    return rows;
  },
  closed() {
    const forms = coreForms();
    const out: ClosedRow[] = [];
    for (const [id, l] of Object.entries(KOINE_CORE.lemmas)) {
      const [headword, gloss, pos] = l;
      if (!CLOSED_POS.has(pos)) continue;
      for (const f of forms.get(id) ?? []) out.push({ form: f.form, lemma: headword, pos: pos as PartOfSpeech, features: { ...f.features, Variety: 'el-koi' }, gloss, set: 'koine-core-closed' });
    }
    for (const form of ['στο', 'στον', 'στη', 'στην', 'στου', 'στης', 'στους', 'στις', 'στα', 'στων']) {
      for (const a of seContraction(form) ?? []) {
        out.push({ form, lemma: 'σε', pos: 'ADP', features: { ...a.morph, Article: a.article, Variety: 'el-mod' }, gloss: 'in, at, to + the article (one written word)', set: 'modern-se-contractions' });
      }
    }
    const seen = new Set<string>();
    for (const k of abbreviationKeys()) {
      const a = elAbbreviation(k, k.toLowerCase(), true) ?? elAbbreviation(k, k, true);
      if (!a || seen.has(a.written)) continue;
      seen.add(a.written);
      out.push({ form: a.written, lemma: a.written, pos: a.pos as PartOfSpeech, features: { Abbr: 'Yes', Expansion: a.expansion, Variety: 'el-mod', ...(a.dot ? { DotRequired: 'Yes' } : {}), ...(a.title ? { Title: 'Yes' } : {}) }, gloss: a.gloss, set: 'modern-abbreviations' });
    }
    return out;
  },
  notes: [
    'Rows hold what the compiled code holds, not the language: the 461 lemmas of the compiled Koine core (the closed classes and the commonest New Testament words). The full Koine, Ancient (Attic, Homeric) and Modern charts are installed assets under public/lexicon/el and are already in the Store.',
    'Greek paradigm() is not generated: it reads the installed indexes (attested MorphGNT forms, Wiktionary table cells). The rows therefore put the attested forms in `listed` (each with MorphGNT-decoded features), and the runner finds whatever the installed indexes hold, which in a plain node run is the compiled core only. A paradigm for a lemma in no installed index is null.',
    'A plain node run installs only the compiled core (el.ts installs KOINE_CORE at import); the charts are loaded by a host. analyze() on a word outside the core therefore gives no reading, so the check cannot say anything about the chart-held Ancient or Modern words, and the agree figure is a statement about the core alone.',
    'Closed classes (articles, prepositions, pronouns, conjunctions, particles) and adverbs of the core are listed as fixed forms from the New Testament, with Variety el-koi; they are the forms MorphGNT attests, not a generated paradigm. ADV is listed as closed because the core holds it as fixed forms.',
    'Modern σε + article contractions (στο, στον ...) and the Modern abbreviation list (π.χ., κ.λπ. ...) are hand lists in code; the abbreviation table is not exported, so its keys are read from abbreviations.ts and each entry is fetched through elAbbreviation(). Abbreviation lemma is the written form (as the analyser answers); the expansion is in the features.',
    'Period (variety) is stated per row only where the table states it: core rows are el-koi. Sentence-period choice (analyze.ts), pronunciation, production checks and number words are rules in code only (source/).',
    'One core form key carries a homograph digit (1ἕνεκεν); the digit is dropped here.',
  ],
};

export default provider;
