import { describe, expect, it } from 'vitest';
import { meaningAfterCrossReference, isCrossReferenceOnly } from '../../src/core/review-meaning';
import { entryFromKaikki } from '../../src/dict/map';
import { mapFullLine } from '../../src/dict/full-format';

/**
 * A "form of" sense that goes on to say what the word itself means keeps that meaning (2026-12-02 language-data audit: the German dictionary had
 * Lehrer only as "a form of lehren", so the card showed "to teach"). The shapes are those of the kaikki.org extract; the lines are written here.
 */
const id = (s: string) => s.toLowerCase();
const de = (senses: unknown[], word = 'Lehrer', pos = 'noun') => entryFromKaikki({ word, pos, lang_code: 'de', senses }, id, 'de')[0];

describe('meaningAfterCrossReference', () => {
  it('gives the meaning that follows the headword', () => {
    expect(meaningAfterCrossReference('agent noun of lehren: one who teaches, teacher')).toBe('one who teaches, teacher');
    expect(meaningAfterCrossReference('female equivalent of Ehegatte: married woman, wife')).toBe('married woman, wife');
    expect(meaningAfterCrossReference('comparative degree of gut; better')).toBe('better');
    expect(meaningAfterCrossReference('dative singular of वह (vah); to him, her, it')).toBe('to him, her, it');
  });

  it('is undefined for a bare pointer, a transliteration or gloss of the headword in brackets, a grammar label, and "see X"', () => {
    for (const g of [
      'plural of Haus',
      'instrumental singular of вертуха́й (vertuxáj)',
      'feminine of دَائِر (dāʔir, “revolving; on-going, current”)',
      'verbal noun of حَلَّ (ḥalla, “to be permitted”) (form I)',
      'inflection of gehen: first-person singular present',
      'infinitive of 가다 (gada, “to go”): see 가다 (gada), -어 (-eo).',
      'one who teaches',
      '',
    ]) expect(meaningAfterCrossReference(g), g).toBeUndefined();
  });

  it('agrees with isCrossReferenceOnly wherever it finds a meaning', () => {
    for (const g of ['agent noun of lehren: one who teaches, teacher', 'diminutive of ratón; a little mouse']) {
      expect(meaningAfterCrossReference(g)).toBeDefined();
      expect(isCrossReferenceOnly(g)).toBe(false);
    }
  });
});

describe('the dictionary mapper keeps a meaning carried by a form-of sense', () => {
  const agent = { glosses: ['agent noun of lehren: one who teaches, teacher'], tags: ['agent', 'form-of', 'masculine'], form_of: [{ word: 'lehren', extra: 'one who teaches, teacher' }] };

  it('as a sense beside the relation, when it is the only meaning', () => {
    const e = de([agent]);
    expect(e.formOf).toEqual([{ lemma: 'lehren', tags: ['agent', 'form-of', 'masculine'] }]);
    expect(e.glosses).toEqual(['agent noun of lehren: one who teaches, teacher']);
    expect(e.senses?.map((s) => s.gloss)).toEqual(['agent noun of lehren: one who teaches, teacher']);
  });

  it('after the plain senses, which keep the short view to themselves', () => {
    const e = de([{ glosses: ['gerund of essen; eating'], tags: ['form-of', 'gerund'], form_of: [{ word: 'essen' }] }, { glosses: ['meal'] }, { glosses: ['food'] }], 'Essen');
    expect(e.glosses).toEqual(['meal', 'food']);
    expect(e.senses?.map((s) => s.gloss)).toEqual(['meal', 'food', 'gerund of essen; eating']);
    expect(e.formOf).toEqual([{ lemma: 'essen', tags: ['form-of', 'gerund'] }]);
  });

  it('and leaves a bare relation, and a relation with sub-glosses, a relation only', () => {
    const e = de([{ glosses: ['plural of Haus'], tags: ['form-of', 'plural'], form_of: [{ word: 'Haus' }] }, { glosses: ['inflection of hausen:', 'first-person singular present'], tags: ['form-of'], form_of: [{ word: 'hausen' }] }], 'Häuser');
    expect(e.senses).toBeUndefined();
    expect(e.glosses).toEqual([]);
    expect(e.formOf?.map((f) => f.lemma)).toEqual(['haus', 'hausen']);
  });

  it('the full record keeps the same sense', () => {
    const rec = mapFullLine({ word: 'Lehrer', pos: 'noun', lang_code: 'de', senses: [agent] }, id, 'de').record;
    expect(rec?.s?.map((s) => s.g)).toEqual(['agent noun of lehren: one who teaches, teacher']);
    const plural = mapFullLine({ word: 'Häuser', pos: 'noun', lang_code: 'de', senses: [{ glosses: ['plural of Haus'], tags: ['form-of'], form_of: [{ word: 'Haus' }] }] }, id, 'de');
    expect(plural.skipped).toBe('no-senses');
  });
});
