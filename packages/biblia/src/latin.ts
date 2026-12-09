/**
 * The Latin analyser for an author edition in Latin (Augustine): the module the GoLearn extension loads for Latin pages
 * (`golearn-extension/src/analysers/la.ts` re-exports the same `laAdapter`), so the form and lemma units are GoLearn's. Imported only by a
 * build that reads Latin (main.ts, behind the build's own constant) and by the tests: it is a chunk of that build, never of Biblia's.
 *
 * The analyser starts with a seed word list (the commonest words of the Vulgate); its full word list (Whitaker's Words, Lewis & Short as a
 * backstop, the Vulgate's names; 3 MB) is loaded here in the background, as the extension loads it with the analyser. The reader does not
 * wait for it to show the library and the text (cutting the text into words needs no word list). But a word read before that list had
 * arrived would be named by its form where it should be named by its lemma, so the reader looks no word up and asks for no knowledge level
 * until the promise `installLatin` returns has settled (app.ts `analyserReady`): a tap made earlier waits for it. When the list cannot be
 * loaded the reader goes on with the seed list and says so.
 */
import { laAdapter, loadLatinLexicon } from '../../../src/adapters/la';
import { setLexiconNotLoaded } from '../../golearn-extension/src/parser/registry';
import { installAdapter } from './adapters';

/**
 * Installs the Latin analyser at once (before this function returns) and starts loading its full word list. The promise settles when the
 * list has loaded, with a notice for the page when it could not be; it never rejects.
 */
export async function installLatin(): Promise<string | undefined> {
  installAdapter('la', laAdapter);
  try { await loadLatinLexicon(); setLexiconNotLoaded('la', false); return undefined; } catch (e) {
    // the card then says why a word has no reading, instead of "not in the word list"
    setLexiconNotLoaded('la', true);
    return `The full Latin word list could not be loaded (${e instanceof Error ? e.message : String(e)}): only the commonest words are read, and the others show no meaning.`;
  }
}
