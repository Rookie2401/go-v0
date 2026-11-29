/** Build-time helper for the extension builds: every data index copied into the package is renamed (see src/dict/manifest-name.ts). */
import fs from 'node:fs';
import path from 'node:path';

export const EXTENSION_INDEX_MANIFEST = 'index-manifest.json';

/** Renames every `manifest.json` under `dir` (recursively) to `index-manifest.json`; returns how many were renamed. A missing folder is nothing to do. */
export function renameDataManifests(dir: string): number {
  if (!fs.existsSync(dir)) return 0;
  let n = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) n += renameDataManifests(p);
    else if (entry.isFile() && entry.name === 'manifest.json') { fs.renameSync(p, path.join(dir, EXTENSION_INDEX_MANIFEST)); n += 1; }
  }
  return n;
}
