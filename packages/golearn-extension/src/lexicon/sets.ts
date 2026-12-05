/**
 * The word charts (sharded form indexes) the extension reads, by language: `lexicon/<lang>/<set>/` in the Language Store. Kept apart from
 * prepare.ts so the background worker can name the sets without linking the analysers' shard loaders.
 */

/** The sets per language, in the order they are loaded. */
export const LEXICON_SETS: Readonly<Record<string, readonly string[]>> = { el: ['el/ancient', 'el/modern'], he: ['he/biblical', 'he/modern'], ru: ['ru/standard'], ko: ['ko/standard'], ar: ['ar/standard'] };

/** Every set, as `<lang>/<set>`. */
export const LEXICON_SET_IDS: ReadonlySet<string> = new Set(Object.values(LEXICON_SETS).flat());

/** A file name inside a set's folder: one path segment, no query, no escape, nothing hidden. Shard names may be in any script (Russian's are Cyrillic). */
const FILE_NAME = /^[^/\\?#%\u0000-\u001f]{1,120}$/u;

/**
 * The whole (unsharded) indexes GoReview reads beside the sets (2026-12-05, when its own review/lexicon left the extension): the Koine
 * Greek index, which has no sharded set, and the Biblical Hebrew index, from which it counts how often each form occurs. Both lie directly
 * in `lexicon/<lang>/`. Each is read from the location of the set named here and kept under that set's revision, so a new address or a
 * rebuilt set reads it again.
 */
export const LEXICON_WHOLE_INDEXES: Readonly<Record<string, string>> = { 'el/koine-index.json': 'el/ancient', 'he/biblical-index.json': 'he/biblical' };

/** Where a chart file lies: the set whose location serves it and its name there; `whole` is the path under `lexicon/` of a whole index beside the sets. */
export interface LexiconPath { set: string; name: string; whole?: string }

/**
 * `el/ancient/s-al.json.gz` → the set and the file name; `el/koine-index.json` → the set it is read with, its name and `whole`.
 * Undefined for anything that is not a file directly inside a known set or one of the whole indexes named above.
 */
export function parseLexiconPath(path: unknown): LexiconPath | undefined {
  if (typeof path !== 'string' || path.length > 200) return undefined;
  if (Object.hasOwn(LEXICON_WHOLE_INDEXES, path)) return { set: LEXICON_WHOLE_INDEXES[path], name: path.slice(path.indexOf('/') + 1), whole: path };
  const parts = path.split('/');
  if (parts.length !== 3) return undefined;
  const set = `${parts[0]}/${parts[1]}`;
  const name = parts[2];
  if (!LEXICON_SET_IDS.has(set) || !FILE_NAME.test(name) || name.startsWith('.')) return undefined;
  return { set, name };
}
