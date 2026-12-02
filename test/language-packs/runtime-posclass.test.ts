import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createAdapterRegistry } from '../../src/adapters';
import { buildDictionary } from '../../src/dict';
import { createPackRuntime, germanManifest } from '../../packages/language-packs/src';
import { tmpDir, writeBuild } from '../dict/helpers';
import { BASE, diskFetch } from './helpers';

/**
 * The dictionary (Wiktionary) has no heading for an auxiliary, a subordinating conjunction or most determiners, and gives a contraction no part of
 * speech. A card of one of those classes must be led by the entry the dictionary files such words under, not by an unrelated word written the same.
 * Shapes taken from the German, Spanish and Nynorsk dictionaries (2026-12-02 audit); the lines are written here, not copied.
 */
const deNormalize = (s: string): string => createAdapterRegistry().get('de').normalize(s);
const line = (o: unknown): string => JSON.stringify(o);

const lines = [
  // wollen: the adjective "woollen" stands first in the source, the verb second
  line({ pos: 'adj', word: 'wollen', lang_code: 'de', senses: [{ glosses: ['woollen'] }] }),
  line({ pos: 'verb', word: 'wollen', lang_code: 'de', senses: [{ glosses: ['to want'] }] }),
  // dass-like: only an unrelated proper noun and a conjunction
  line({ pos: 'name', word: 'Ob', lang_code: 'de', senses: [{ glosses: ['a river in Russia'] }] }),
  line({ pos: 'conj', word: 'ob', lang_code: 'de', senses: [{ glosses: ['whether'] }] }),
  // alle: an adjective of its own, and in the determiner's class only a form of "all"
  line({ pos: 'adj', word: 'alle', lang_code: 'de', senses: [{ glosses: ['finished; gone'] }] }),
  line({ pos: 'det', word: 'alle', lang_code: 'de', senses: [{ glosses: ['inflection of all'], form_of: [{ word: 'all' }], tags: ['form-of'] }] }),
  line({ pos: 'det', word: 'all', lang_code: 'de', senses: [{ glosses: ['all'] }] }),
  // Rauchen: the noun is the gerund of a verb, and the verb has the meaning
  line({ pos: 'verb', word: 'rauchen', lang_code: 'de', senses: [{ glosses: ['to smoke'] }] }),
  line({ pos: 'noun', word: 'Rauchen', lang_code: 'de', senses: [{ glosses: ['gerund of rauchen'], form_of: [{ word: 'rauchen' }], tags: ['form-of', 'gerund'] }, { glosses: ['dative plural of Rauch'], form_of: [{ word: 'Rauch' }], tags: ['form-of', 'dative', 'plural'] }] }),
  line({ pos: 'noun', word: 'Rauch', lang_code: 'de', senses: [{ glosses: ['smoke'] }] }),
  // manche: the filed-under entry (pronoun) only points elsewhere; the adjective says what the word means
  line({ pos: 'adj', word: 'manche', lang_code: 'de', senses: [{ glosses: ['many'] }] }),
  line({ pos: 'pron', word: 'manche', lang_code: 'de', senses: [{ glosses: ['alternative form of manch einer'] }] }),
  // die: the determiner is only a form of der; the pronoun is a word of its own
  line({ pos: 'article', word: 'die', lang_code: 'de', senses: [{ glosses: ['inflection of der'], form_of: [{ word: 'der' }], tags: ['form-of'] }] }),
  line({ pos: 'pron', word: 'die', lang_code: 'de', senses: [{ glosses: ['who; that; which'] }] }),
  line({ pos: 'article', word: 'der', lang_code: 'de', senses: [{ glosses: ['the'] }] }),
  // a particle reading: the pronoun stands first in the source, an interjection second (the Hebrew dictionary's shape for a question word)
  // a negative particle: the adverb leads, not the unrelated noun before it
  line({ pos: 'noun', word: 'nit', lang_code: 'de', senses: [{ glosses: ['an egg of a louse'] }] }),
  line({ pos: 'adv', word: 'nit', lang_code: 'de', senses: [{ glosses: ['not'] }] }),
  line({ pos: 'pron', word: 'was', lang_code: 'de', senses: [{ glosses: ['what'] }] }),
  line({ pos: 'intj', word: 'was', lang_code: 'de', senses: [{ glosses: ['an expression of surprise'] }] }),
  // a root's entry has no part of speech, like a contraction, but describes no word (the Hebrew dictionary's shape)
  line({ pos: 'noun', word: 'vor', lang_code: 'de', senses: [{ glosses: ['front'] }] }),
  line({ pos: 'root', word: 'vor', lang_code: 'de', senses: [{ glosses: ['Forming words relating to precedence'] }] }),
  // a contraction has no part of speech in the source
  line({ pos: 'contraction', word: 'im', lang_code: 'de', senses: [{ glosses: ['in the'] }] }),
  line({ pos: 'name', word: 'IM', lang_code: 'de', senses: [{ glosses: ['initialism of Innenministerium'] }] }),
  // the lemma is a word of its own only as an adverb, and as a verb a form of a headword the dictionary cannot reach; the word on the page is
  // spelled like a form of another verb (the Hebrew dictionary's shape for שוב "again" / a form of שָׁב, read on the page as שָׁבָה)
  line({ pos: 'adv', word: 'wieder', lang_code: 'de', senses: [{ glosses: ['again'] }] }),
  line({ pos: 'verb', word: 'wieder', lang_code: 'de', senses: [{ glosses: ['inflection of wiedern'], form_of: [{ word: 'wiedern' }], tags: ['form-of'] }] }),
  line({ pos: 'verb', word: 'wiederte', lang_code: 'de', senses: [{ glosses: ['inflection of wiedertun'], form_of: [{ word: 'wiedertun' }], tags: ['form-of'] }] }),
  line({ pos: 'verb', word: 'wiedertun', lang_code: 'de', senses: [{ glosses: ['to capture'] }] }),
  // the lemma has no verb line at all: the word on the page is the only relation there is
  line({ pos: 'noun', word: 'tast', lang_code: 'de', senses: [{ glosses: ['a key'] }] }),
  line({ pos: 'verb', word: 'tastete', lang_code: 'de', senses: [{ glosses: ['inflection of tasten'], form_of: [{ word: 'tasten' }], tags: ['form-of'] }] }),
  line({ pos: 'verb', word: 'tasten', lang_code: 'de', senses: [{ glosses: ['to feel'] }] }),
];

function installed(): string {
  const root = tmpDir('go-posclass-');
  writeBuild(path.join(root, 'dict'), buildDictionary(lines, { lang: 'de', normalize: deNormalize, date: '2026-12-02' }), 'de');
  return root;
}
const first = async (lemma: string, pos: string, forms?: string[]) => {
  const rt = createPackRuntime(germanManifest(), { fetch: diskFetch(installed()), baseUrl: BASE });
  const g = await rt.gloss(lemma, pos, forms);
  return { gloss: g?.senses[0]?.gloss, pos: g?.senses[0]?.pos, via: g?.via?.lemma };
};

describe('PackRuntime.gloss leads with the entry the dictionary files the reading under', () => {
  it('an auxiliary is led by the verb, a subordinating conjunction by the conjunction', async () => {
    expect(await first('wollen', 'AUX')).toEqual({ gloss: 'to want', pos: 'VERB', via: undefined });
    expect(await first('ob', 'SCONJ')).toEqual({ gloss: 'whether', pos: 'CONJ', via: undefined });
  });

  it('the exact part of speech still leads, and a reading with no near class keeps the source order', async () => {
    expect(await first('wollen', 'ADJ')).toEqual({ gloss: 'woollen', pos: 'ADJ', via: undefined });
    expect((await first('wollen', 'NOUN')).gloss).toBe('woollen');
  });

  it('a form of a headword in the reading\'s class is followed before another word class is shown', async () => {
    expect(await first('alle', 'DET')).toEqual({ gloss: 'all', pos: 'DET', via: 'all' });
    expect(await first('alle', 'ADJ')).toEqual({ gloss: 'finished; gone', pos: 'ADJ', via: undefined });
  });

  it('a relation that names the same spelling keeps the meaning of the word under that key (the gerund Rauchen is not Rauch)', async () => {
    expect(await first('rauchen', 'NOUN')).toEqual({ gloss: 'to smoke', pos: 'VERB', via: undefined });
  });

  it('a form in the reading\'s own part of speech is followed before a word of the filed-under class is shown', async () => {
    expect(await first('die', 'DET')).toEqual({ gloss: 'the', pos: 'DET', via: 'der' });
    expect(await first('die', 'PRON')).toEqual({ gloss: 'who; that; which', pos: 'PRON', via: undefined });
  });

  it('a filed-under entry that only points elsewhere does not lead a word with a meaning', async () => {
    expect((await first('manche', 'DET')).gloss).toBe('many');
  });

  it('an interjection does not lead a particle reading, and the description of a root does not lead an adposition', async () => {
    expect((await first('was', 'PART')).gloss).toBe('what');
    expect((await first('vor', 'ADP')).gloss).toBe('front');
  });

  it('a particle is led by the adverb the dictionary files it under, not by a noun written the same', async () => {
    expect((await first('nit', 'PART')).gloss).toBe('not');
  });
  it('a contraction (no part of speech in the source) leads an adposition card', async () => {
    expect((await first('im', 'ADP')).gloss).toBe('in the');
  });

  it('what the dictionary says of the lemma is not replaced by another word the page form happens to spell', async () => {
    // the lemma's own line (a form of a headword that cannot be reached) decides: the page form's headword "to capture" is not shown
    expect(await first('wieder', 'VERB', ['wieder', 'wiederte'])).toEqual({ gloss: 'again', pos: 'ADV', via: undefined });
    // with no such line under the lemma, the page form's relation is followed as before
    expect(await first('tast', 'VERB', ['tast', 'tastete'])).toEqual({ gloss: 'to feel', pos: 'VERB', via: 'tasten' });
  });
});
