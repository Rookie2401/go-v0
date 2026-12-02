// Biblical Aramaic: the analyser holds no grammar tables, only the attested OSHB readings (src/adapters/aramaic/seed.ts).
// Each lexeme is one headword of the analyser's own lexicon (lemma + Strong id + part of speech, as arc.ts builds it);
// its attested forms, with the features the analyser decodes from the source's morphology code, are given in `listed`.
import type { PartOfSpeech } from '../../src/core';
import { decodeOshb } from '../../src/adapters/hebrew/oshb';
import { heNormalize } from '../../src/adapters/hebrew/text';
import { ARAMAIC_SEED } from '../../src/adapters/aramaic/seed';
import type { GrammarProvider, GrammarRow } from './types.mts';

const provider: GrammarProvider = {
  lang: 'arc',
  // seed.ts is left out on purpose: it holds every Aramaic word of the Bible in order with its verse reference, i.e. the running text.
  sources: ['src/adapters/arc.ts', 'src/adapters/aramaic/meta.ts', 'packages/language-packs/src/packs/arc.ts'],
  rights: [
    'Aramaic morphology and lemmas are adapted from the Open Scriptures Hebrew Bible (OSHB) annotations, CC BY 4.0 (https://github.com/openscriptures/morphhb); the Westminster Leningrad Codex base text is public domain.',
    'Glosses come from the Open Scriptures HebrewLexicon Strong transcription and Lexical Index, CC BY 4.0 (not share-alike); Strong\'s original dictionary text is public domain.',
    'THIRD-PARTY-NOTICES.md states: the adaptations do not establish independently reviewed grammatical accuracy.',
  ],
  lexemes() {
    interface Acc { lemma: string; lemmaId: string; pos: PartOfSpeech; glosses: string[]; forms: Map<string, { form: string; features: Record<string, string> }>; codes: Set<string>; n: number }
    const acc = new Map<string, Acc>();
    for (const row of ARAMAIC_SEED) {
      const parsed = decodeOshb(row.lemmaId, row.morph);
      if (!parsed.aramaic) continue;
      const id = `${heNormalize(row.lemma)}\0${row.lemmaId}\0${parsed.pos}`;
      let e = acc.get(id);
      if (!e) { e = { lemma: row.lemma, lemmaId: row.lemmaId, pos: parsed.pos, glosses: [], forms: new Map(), codes: new Set(), n: 0 }; acc.set(id, e); }
      e.n++;
      e.codes.add(row.morph);
      if (row.glossStatus === 'external' && row.gloss.trim() && !e.glosses.includes(row.gloss.trim())) e.glosses.push(row.gloss.trim());
      const key = `${row.surface}\0${row.morph}`;
      if (!e.forms.has(key)) e.forms.set(key, { form: row.surface, features: { ...parsed.morph, SourceCode: row.morph } });
    }
    const out: GrammarRow[] = [];
    for (const e of acc.values()) {
      out.push({
        lemma: e.lemma, pos: e.pos, gloss: e.glosses.length ? e.glosses.join('; ') : undefined, set: 'attested-lexicon',
        cls: { lemmaId: e.lemmaId, sourceCodes: [...e.codes].sort(), frequency: e.n },
        listed: [...e.forms.values()],
      });
    }
    return out;
  },
  notes: [
    'The analyser generates no paradigms and no productive morphology: every row is a headword of the attested corpus, and its forms are the attested spellings (in `listed`), each with the features decoded from the OSHB code (SourceCode keeps the raw code). paradigm() does not exist, so rows have no generated cells.',
    'There are no closed-class tables: function words are ordinary attested rows. Prefixes and suffixes (conjunction, preposition, article, pronominal suffix) are cut by the source segmentation in the code, not listed.',
    'A surface may occur under several rows; unpointed look-up by consonants, the review flags on questioned occurrences, and the context alignment to verses are code and data in seed.ts/arc.ts only.',
    'seed.ts (the corpus itself, in verse order) is not in source/ because it is running Bible text.',
  ],
};

export default provider;
