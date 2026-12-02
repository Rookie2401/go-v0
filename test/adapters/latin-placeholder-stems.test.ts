import { describe, expect, it } from 'vitest';
import { FULL_LEXICON } from '../../src/adapters/latin/lexicon-full-data';
import { verbCells } from '../../src/adapters/latin/morph-verb';
import type { VerbRow } from '../../src/adapters/latin/types';

// 2026-12-02 language-data audit. Whitaker's DICTLINE writes "zzz" where an entry has no such stem (no present: "zzz zzz nov not";
// no nominative: "zzz Ad"). The builder wrote the placeholder into rows as if it were letters: "Adae" was read as the lemma "zzza",
// "collibuit" as "zzzet", and the table of novi listed "zzzo, zzzis, zzzit".
const rows = FULL_LEXICON.split('\n');
const row = (start: string): string | undefined => rows.find((r) => r.startsWith(start));

describe('Latin full lexicon: the "no such stem" placeholder of the source', () => {
  it('is in no row', () => {
    expect(rows.filter((r) => r.includes('zzz'))).toEqual([]);
  });
  it('a verb with a perfect system only has the perfect as its headword and no infinitive', () => {
    expect(row('V\tnovi\t')).toMatch(/^V\tnovi\t\tnovi\t\t3\tPERFDEF\t/);
    expect(row('V\tcommemini\t')).toMatch(/^V\tcommemini\t\tcommemini\t\t2\tPERFDEF\t/);
    expect(row('V\tmemordi\t')).toMatch(/^V\tmemordi\t\tmemordi\t\t2\tPERFDEF\t/);
  });
  it('an impersonal with no present stem is named by its third person perfect', () => {
    expect(row('V\tcollibuit\t')).toMatch(/^V\tcollibuit\t\tcollibui\tcollibitum\t2\tIMPERS\t/);
  });
  it('a noun takes the nominative the source states for it, and one with no stated nominative is left out', () => {
    expect(row('N\tAdam\tAdae\t')).toBeDefined();
    // zzz mult- (multae, "many women (pl.)"): the words stay readable through multus
    expect(rows.some((r) => r.includes('many women (pl.)'))).toBe(false);
  });
  it('a word with one form only is written as indeclinable', () => {
    expect(row('N\tepos\t')).toMatch(/^N\tepos\t\tn\t/);
    expect(row('A\texpes\t')).toMatch(/^A\texpes\tI\t\t\t/);
  });
  it('an adverb with no positive gives its comparative and superlative as headwords', () => {
    expect(row('D\tdeterius\t')).toMatch(/\tCmp$/);
    expect(row('D\tdeterrime\t')).toMatch(/\tSup$/);
  });
});

describe('Latin verb table: a verb with no present stem', () => {
  const novi = verbCells(['novi', '', 'novi', '', '3', 'PERFDEF', 'know', 0] as unknown as VerbRow);
  it('lists the perfect system and nothing built on a present stem', () => {
    const forms = novi.map((c) => c.form);
    expect(forms).toEqual(expect.arrayContaining(['novi', 'novit', 'noverat', 'noverit', 'novisse']));
    expect(novi.every((c) => c.form.startsWith('no'))).toBe(true);
    expect(novi.some((c) => c.features.Tense === 'Pres' || c.features.Tense === 'Imp' || c.features.Tense === 'Fut')).toBe(false);
  });
  it('keeps an impersonal to the third person singular', () => {
    const cells = verbCells(['collibuit', '', 'collibui', 'collibitum', '2', 'IMPERS', 'it pleases', 0] as unknown as VerbRow);
    expect(cells.map((c) => c.form)).toContain('collibuit');
    expect(cells.filter((c) => c.features.VerbForm === 'Fin').every((c) => c.features.Person === '3' && c.features.Number === 'Sing')).toBe(true);
    expect(cells.every((c) => c.form.startsWith('collib'))).toBe(true);
  });
  it('leaves a verb with a present stem as it was', () => {
    const forms = verbCells(['amo', 'amare', 'amavi', 'amatum', '1', 'TRANS', 'love', 0] as unknown as VerbRow).map((c) => c.form);
    expect(forms).toEqual(expect.arrayContaining(['amat', 'amabat', 'amabit', 'amavit', 'amare', 'amatus']));
  });
});
