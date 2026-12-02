import { describe, expect, it } from 'vitest';
import type { PartOfSpeech } from '../../src/core';
import { analyzeHindiForm, inflectHindi, type HindiAnalyzeOptions, type HindiLemmaInfo } from '../../src/adapters/hindi/morphology';

// 2026-12-02 language-data audit. A feminine noun in the LETTER ई (after a vowel: मिठाई, कलाई, चटाई) makes its plural on the
// short letter (मिठाइयाँ, मिठाइयों). The table wrote these forms; the reader, going back from the form to the lemma, wrote the
// long vowel as the SIGN ी after a vowel (मिठा + ी), found no such word, and guessed the lemma मिठाइ. Every form below is one
// the pack's own table generates; Wiktionary's table of मिठाई lists मिठाइयाँ and मिठाइयों.
const NOUNS: Record<string, HindiLemmaInfo> = {
  मिठाई: { pos: 'NOUN', gender: 'f' }, कलाई: { pos: 'NOUN', gender: 'f' }, चटाई: { pos: 'NOUN', gender: 'f' }, लड़की: { pos: 'NOUN', gender: 'f' }, नदी: { pos: 'NOUN', gender: 'f' },
};
const OPTS: HindiAnalyzeOptions = {
  knownLemma: (lemma: string, pos?: PartOfSpeech) => lemma in NOUNS && (!pos || pos === 'NOUN'),
  lemmaInfo: (lemma: string, pos: PartOfSpeech) => (pos === 'NOUN' ? NOUNS[lemma] : undefined),
};
const first = (form: string) => analyzeHindiForm(form, OPTS)[0];

describe('Hindi: the plural of a feminine noun in the letter ई', () => {
  it('the table makes it on the short letter', () => {
    const forms = inflectHindi('मिठाई', 'NOUN', NOUNS['मिठाई']).map((x) => x.form);
    expect(forms).toEqual(expect.arrayContaining(['मिठाइयाँ', 'मिठाइयों']));
  });
  it('the reader gives the form back to its lemma', () => {
    for (const [form, lemma, number, kase] of [
      ['मिठाइयाँ', 'मिठाई', 'Plur', 'Dir'], ['मिठाइयां', 'मिठाई', 'Plur', 'Dir'], ['मिठाइयों', 'मिठाई', 'Plur', 'Obl'],
      ['कलाइयों', 'कलाई', 'Plur', 'Obl'], ['चटाइयाँ', 'चटाई', 'Plur', 'Dir'],
    ] as const) {
      const a = first(form);
      expect(a?.lemma, form).toBe(lemma);
      expect(a?.pos, form).toBe('NOUN');
      expect(a?.morph.Number, form).toBe(number);
      expect(a?.morph.Case, form).toBe(kase);
    }
  });
  it('every form the table generates for such a noun reads back as that noun', () => {
    for (const lemma of ['मिठाई', 'कलाई', 'चटाई']) {
      for (const g of inflectHindi(lemma, 'NOUN', NOUNS[lemma])) expect(analyzeHindiForm(g.form, OPTS).some((a) => a.lemma === lemma && a.pos === 'NOUN'), `${g.form} of ${lemma}`).toBe(true);
    }
  });
  it('a noun in the sign ी reads as before', () => {
    expect(first('लड़कियाँ')?.lemma).toBe('लड़की');
    expect(first('नदियों')?.lemma).toBe('नदी');
  });
});
