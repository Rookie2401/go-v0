/**
 * When do the rules and the dictionary's table agree on a cell? (2026-12-02 language-data audit, shared fault 2 of the 2026-11-17 summary.)
 * The merge called a cell "conflicted" when the dictionary listed the rules' form second, wrote it with Latin length marks, or wrote the word that
 * goes before it in its table. Measured on the card's "All forms" table: 16,947 of 33,060 cells of 231 German adjectives, 18,213 of 49,408 cells of
 * 495 Latin words, 1,237 of 12,925 cells of 215 Albanian verbs. The forms below are shapes from those tables.
 */
import { describe, expect, it } from 'vitest';
import { mergeParadigm } from '../../src/core/paradigm';

const base = (languageId: string) => ({ languageId, lemma: 'x', pos: 'NOUN' as const, kind: 'noun-declension' as const, notes: [], sources: [] });
const cell = (form: string, f: Record<string, string> = { Case: 'Gen', Number: 'Sing' }) => ({ features: f, form });
const only = (p: ReturnType<typeof mergeParadigm>) => p.cells[0];

describe('mergeParadigm: the sources agree when the dictionary lists the rules\' form', () => {
  it('whichever of its variants the dictionary lists first', () => {
    const p = mergeParadigm(base('de'), [cell('Programms')], [cell('Programmes'), cell('Programms')]);
    expect(only(p)).toMatchObject({ status: 'verified', form: 'Programmes', sources: ['generated', 'wiktionary'] });
    expect(only(p).alternatives).toContain('Programms');
    expect(p.status).toBe('verified');
  });

  it('and still disagree when no listed form is the rules\' form', () => {
    const p = mergeParadigm(base('de'), [cell('Programmen')], [cell('Programmes'), cell('Programms')]);
    expect(only(p)).toMatchObject({ status: 'conflicted', form: 'Programmes' });
    expect(only(p).alternatives).toEqual(['Programmen', 'Programms']);
  });
});

describe('mergeParadigm: the same word written differently is not a conflict', () => {
  it('the word that goes before the form in the dictionary\'s table (German article, Albanian particle)', () => {
    const weak = { Decl: 'Weak', Case: 'Nom', Number: 'Sing', Gender: 'Masc' };
    const de = mergeParadigm(base('de'), [cell('träge', weak)], [cell('der träge', weak)]);
    expect(only(de)).toMatchObject({ status: 'verified', form: 'der träge', alternatives: ['träge'] });
    const sq = mergeParadigm(base('sq'), [cell('krijoj')], [cell('të krijoj')]);
    expect(only(sq).status).toBe('verified');
  });

  it('but another word after the same first word is a conflict (German stimmte ab / stimme ab)', () => {
    expect(only(mergeParadigm(base('de'), [cell('stimmte ab')], [cell('stimme ab')])).status).toBe('conflicted');
    expect(only(mergeParadigm(base('de'), [cell('träger')], [cell('der träge')])).status).toBe('conflicted');
  });

  it('Latin length marks, and only in Latin', () => {
    const la = mergeParadigm(base('la'), [cell('proditoris')], [cell('prōditōris')]);
    expect(only(la)).toMatchObject({ status: 'verified', form: 'prōditōris', alternatives: ['proditoris'] });
    // an accent that tells two forms apart is never dropped
    expect(only(mergeParadigm(base('es'), [cell('hablo')], [cell('habló')])).status).toBe('conflicted');
    expect(only(mergeParadigm(base('la'), [cell('proditori')], [cell('prōditōris')])).status).toBe('conflicted');
  });
});

describe('mergeParadigm: what was already so stays so', () => {
  it('equal forms are verified with the rules\' form shown; one-sided cells keep their status', () => {
    const p = mergeParadigm(base('de'), [cell('Hauses'), cell('Haus', { Case: 'Nom', Number: 'Sing' })], [cell('Hauses'), cell('Häuser', { Case: 'Nom', Number: 'Plur' })]);
    expect(p.cells.map((c) => [c.form, c.status])).toEqual([['Hauses', 'verified'], ['Haus', 'generated'], ['Häuser', 'supported']]);
    expect(p.cells[0].alternatives).toBeUndefined();
  });
});
