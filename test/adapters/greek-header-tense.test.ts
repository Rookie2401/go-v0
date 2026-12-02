/**
 * A Greek chart row takes its tense from its own labels and, failing that, from the table's header (2026-12-02 language-data audit). The header was
 * searched for tense names as pieces of text, so "imperfect" and "pluperfect" also counted as "perfect", and the Modern tables' aspect words
 * "imperfective" / "perfective" as "imperfect" / "perfect": 54,445 Ancient rows and 5,272 Modern rows carried two tenses (ἔλυον "imperfect or
 * perfect"). The tag shapes are those of the kaikki form indexes; the forms named in the comments are from the charts.
 */
import { describe, expect, it } from 'vitest';
import { elMorphFromTags } from '../../src/adapters/greek/tags';

describe('Greek chart header: a tense is a whole word', () => {
  it('Ancient: "imperfect" and "pluperfect" in a header are not also the perfect', () => {
    // ἔλυον
    expect(elMorphFromTags(['active', 'first-person', 'indicative', 'singular', 'table:imperfect']).Tense).toBe('Impf');
    // ἐλελύκη
    expect(elMorphFromTags(['active', 'first-person', 'indicative', 'singular', 'table:pluperfect']).Tense).toBe('Plup');
    expect(elMorphFromTags(['active', 'first-person', 'indicative', 'singular', 'table:Epic imperfect']).Tense).toBe('Impf');
    expect(elMorphFromTags(['active', 'first-person', 'indicative', 'singular', 'table:perfect']).Tense).toBe('Perf');
    expect(elMorphFromTags(['active', 'first-person', 'indicative', 'singular', 'table:future perfect']).Tense).toBe('FutPerf');
  });

  it('Modern: the aspect words of a header name no tense', () => {
    expect(elMorphFromTags(['active', 'first-person', 'indicative', 'singular', 'table:imperfective']).Tense).toBeUndefined();
    expect(elMorphFromTags(['active', 'first-person', 'indicative', 'singular', 'table:perfective']).Tense).toBeUndefined();
  });

  it('a header that names two tenses itself still gives both (ἄνωγα, a perfect with present meaning)', () => {
    expect(elMorphFromTags(['active', 'first-person', 'indicative', 'singular', 'table:Epic perfect present']).Tense).toBe('Pres,Perf');
  });
});

describe('Greek chart row: its own tense stands alone', () => {
  it('Modern: an imperfect, a present participle and a future filed under a header "perfect" keep their own tense', () => {
    // αγανακτούσα
    expect(elMorphFromTags(['active', 'first-person', 'imperfect', 'imperfective', 'indicative', 'singular', 'table:perfect']).Tense).toBe('Impf');
    expect(elMorphFromTags(['participle', 'passive', 'present', 'table:perfect']).Tense).toBe('Pres');
    expect(elMorphFromTags(['first-person', 'future', 'indicative', 'passive', 'perfective', 'singular', 'table:present']).Tense).toBe('Fut');
  });

  it('a row with no tense of its own still takes the header\'s, and the simple past under a header "perfect" is still the aorist', () => {
    expect(elMorphFromTags(['active', 'first-person', 'indicative', 'singular', 'table:Epic aorist']).Tense).toBe('Aor');
    expect(elMorphFromTags(['active', 'indicative', 'past', 'perfective', 'plural', 'third-person', 'table:perfect']).Tense).toBe('Aor');
    expect(elMorphFromTags(['active', 'dependent', 'first-person', 'indicative', 'perfective', 'plural', 'table:perfect']).Tense).toBeUndefined();
  });

  it('the header still gives the declension', () => {
    expect(elMorphFromTags(['nominative', 'singular', 'table:Attic declension-2']).Declension).toBe('2');
  });
});
