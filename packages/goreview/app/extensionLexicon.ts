/**
 * The word charts for GoReview as a page of the GoLearn extension (`chrome-extension://<id>/review/index.html`), 2026-12-05.
 *
 * The owner: "Move the GoReview charts to the hugging face database". The extension's GoReview carries no lexicon/ folder any more. It asks
 * the extension's worker for each chart file, the way the reader's content script does (`golearn:lexicon-file`, one path such as
 * `el/ancient/manifest.json`). The worker reads the file from the Language Store, or from the learner's own dictionary address when that
 * has the charts, keeps it in its IndexedDB and serves the kept copy with no connection (packages/golearn-extension/src/background/lexicon.ts).
 * So a chart that was read once is there offline, and the reader and GoReview read the same charts.
 *
 * A file that cannot be had (no connection and nothing kept, or no such file) is an error here, with the worker's reason in it. The pack
 * facts then build nothing for the word (packFacts.ts): GoReview never makes a card from a chart it could not read.
 */
import type { ExtensionApi } from './localBinding';
import type { ShardSource } from './packFacts';

/** The message name is the extension's own (packages/golearn-extension/src/platform.ts `MSG.lexiconFile`); this page only sends it. */
const LEXICON_FILE = 'golearn:lexicon-file';

interface LexiconFileReply { ok?: unknown; data?: unknown; reason?: unknown }

/** The worker sends a file's bytes as base64 text (an extension message carries JSON only). */
export function base64ToBytes(text: string): Uint8Array {
  const binary = atob(text);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

/** A chart reader that asks the extension's worker. Paths are the pack facts' own (`lexicon/he/biblical/manifest.json`); the worker's begin after `lexicon/`. */
export function extensionLexiconSource(ext: ExtensionApi): ShardSource {
  const bytesOf = async (path: string): Promise<Uint8Array> => {
    let reply: LexiconFileReply | undefined;
    try { reply = (await ext.runtime.sendMessage({ type: LEXICON_FILE, path: path.replace(/^lexicon\//, '') })) as LexiconFileReply | undefined; }
    catch { reply = undefined; } // the worker was restarting, or the extension was reloaded under this page
    if (!reply || reply.ok !== true || typeof reply.data !== 'string') throw new Error(`${path}: ${typeof reply?.reason === 'string' ? reply.reason : 'no answer'}`);
    return base64ToBytes(reply.data);
  };
  return {
    async fetchJson(path) { return JSON.parse(new TextDecoder().decode(await bytesOf(path))) as unknown; },
    fetchBytes: bytesOf,
  };
}
