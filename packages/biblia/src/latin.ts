/**
 * The Latin analyser for an author edition in Latin (Augustine): the module the GoLearn extension loads for Latin pages
 * (`golearn-extension/src/analysers/la.ts` re-exports the same `laAdapter`), so the form and lemma units are GoLearn's. Imported only by a
 * build that reads Latin (main.ts, behind the build's own constant) and by the tests: it is a chunk of that build, never of Biblia's.
 *
 * The analyser starts with a seed word list (the commonest words of the Vulgate); its full word list (Whitaker's Words, Lewis & Short as a
 * backstop, the Vulgate's names) is loaded here before the reader starts, as the extension loads it with the analyser. A page read before
 * that list had arrived would name a word by its form where it should name its lemma, so the reader waits for it. When it cannot be loaded
 * the reader still starts, with the seed list, and says so.
 */
import { laAdapter, loadLatinLexicon } from '../../../src/adapters/la';
import { setLexiconNotLoaded } from '../../golearn-extension/src/parser/registry';
import { installAdapter } from './adapters';

/** Installs the Latin analyser and loads its full word list. Resolves with a notice for the page when the full list could not be loaded. */
export async function installLatin(): Promise<string | undefined> {
  installAdapter('la', laAdapter);
  try { await loadLatinLexicon(); setLexiconNotLoaded('la', false); return undefined; } catch (e) {
    // the card then says why a word has no reading, instead of "not in the word list"
    setLexiconNotLoaded('la', true);
    return `The full Latin word list could not be loaded (${e instanceof Error ? e.message : String(e)}): only the commonest words are read, and the others show no meaning.`;
  }
}
