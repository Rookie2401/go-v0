// Norwegian (Bokmål `nb`, Nynorsk `nn`): one engine (src/adapters/norwegian), two written standards. This file holds what the
// two providers share; each language file passes its own standard's lists and exports only its own rows.
import type { PartOfSpeech } from '../../src/core';
import { parseAdjectiveRows } from '../../src/adapters/norwegian/adjectives';
import { parseNameRows, parseNounRows } from '../../src/adapters/norwegian/nouns';
import { parseVerbRows } from '../../src/adapters/norwegian/verbs';
import type { NoStandard, NoWordForm } from '../../src/adapters/norwegian/types';
import type { ClosedRow, GrammarProvider, GrammarRow } from './types.mts';

/** The rows of one list, one per non-comment line, each parsed alone by the engine's own parser. */
function lines(src: string): string[] {
  return src.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('//'));
}

const clean = (o: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

export interface NorwegianLists {
  /** [set name, source text] of the noun lists, in the engine's order. */
  nouns: Array<[string, string]>;
  names: string;
  verbs: string;
  adjectives: string;
  functionForms: readonly NoWordForm[];
}

export function norwegianProvider(std: NoStandard, lists: NorwegianLists, extra: Pick<GrammarProvider, 'sources' | 'rights' | 'notes'>): GrammarProvider {
  return {
    lang: std,
    ...extra,
    lexemes(): GrammarRow[] {
      const out: GrammarRow[] = [];
      for (const [set, src] of lists.nouns) {
        for (const row of lines(src)) {
          for (const n of parseNounRows(row, std)) {
            out.push({
              lemma: n.lemma, pos: 'NOUN', gloss: n.gloss, set,
              cls: clean({ row, gender: n.gender, pluralOnly: n.pluralOnly, massNoun: n.massNoun, alsoMasc: n.alsoMasc, plural: n.plural, definiteSingular: n.defSg.map((d) => d.form), definitePlural: n.defPl, unverified: n.unverified, register: n.register }),
            });
          }
        }
      }
      for (const row of lines(lists.names)) {
        for (const n of parseNameRows(row)) out.push({ lemma: n.lemma, pos: 'PROPN', gloss: n.gloss, set: 'names', cls: { row } });
      }
      for (const row of lines(lists.verbs)) {
        for (const v of parseVerbRows(row, std)) {
          out.push({
            lemma: v.lemma, pos: (v.aux ? 'AUX' : 'VERB') as PartOfSpeech, gloss: v.gloss, set: 'verbs',
            cls: clean({ row, class: v.cls, infinitives: v.infinitives, present: v.present, past: v.past, supine: v.supine, imperative: v.imperative, passive: v.passive, deponent: v.deponent, reflexive: v.reflexive, aux: v.aux, unverified: v.unverified, register: v.register }),
          });
        }
      }
      for (const row of lines(lists.adjectives)) {
        for (const a of parseAdjectiveRows(row, std)) {
          out.push({
            lemma: a.lemma, pos: 'ADJ', gloss: a.gloss, set: 'adjectives',
            cls: clean({ row, neuter: a.neuter, plural: a.plural, feminine: a.feminine, comparative: a.comparative, superlative: a.superlative, superlativeDefinite: a.superlativeDef, periphrastic: a.periphrastic, invariable: a.invariable, unverified: a.unverified, register: a.register }),
          });
        }
      }
      return out;
    },
    closed(): ClosedRow[] {
      return lists.functionForms.map((w) => ({ form: w.form, lemma: w.lemma, pos: w.pos, features: Object.keys(w.morph).length ? { ...w.morph } : undefined, gloss: w.gloss, set: 'function-words' }));
    },
  };
}
