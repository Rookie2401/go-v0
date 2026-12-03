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

/** `el/ancient/s-al.json.gz` → the set and the file name; undefined for anything that is not a file directly inside a known set. */
export function parseLexiconPath(path: unknown): { set: string; name: string } | undefined {
  if (typeof path !== 'string' || path.length > 200) return undefined;
  const parts = path.split('/');
  if (parts.length !== 3) return undefined;
  const set = `${parts[0]}/${parts[1]}`;
  const name = parts[2];
  if (!LEXICON_SET_IDS.has(set) || !FILE_NAME.test(name) || name.startsWith('.')) return undefined;
  return { set, name };
}
