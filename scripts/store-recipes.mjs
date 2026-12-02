// Writes <store>/sources/README.md: how each dictionary and word chart of the Language Store is rebuilt from the inputs in sources/.
//   node scripts/store-recipes.mjs --store <language-store> --commit <the repository commit the scripts are read at>
// What is marked "re-run" was rebuilt on 2026-12-01 into a scratch folder and came out byte for byte the copy in this Store
// (docs/ecosystem/LANGUAGE-STORE-TRIAL-RU.md, LANGUAGE-STORE-TRIAL-KO-AR.md). What is marked "recorded" is the command the project
// documents; it was NOT re-run for this copy.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const STORE = opt('store'), COMMIT = opt('commit') ?? 'unknown';
if (!STORE || path.basename(path.resolve(STORE)) !== 'language-store') { console.error('--store must be the folder named language-store'); process.exit(1); }
const dir = path.join(STORE, 'sources');
if (!fs.existsSync(dir)) { console.error('run scripts/store-sources-copy.mjs first'); process.exit(1); }
const langs = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
const rows = [];
for (const l of langs) {
  const s = JSON.parse(fs.readFileSync(path.join(dir, l, 'SOURCE.json'), 'utf8'));
  for (const x of s.extracts) rows.push(`| \`${l}\` | \`${x.file}\` | ${(x.storedBytes / 1048576).toFixed(0)} | ${x.feeds.map((f) => `\`${f}\``).join(', ')} | \`${x.unpackedSha256.slice(0, 16)}…\` | ${x.recordedByTheBuiltData.startsWith('yes') ? 'yes' : x.recordedByTheBuiltData.startsWith('NO') ? 'NO' : 'none recorded'} |`);
}
const text = `# Sources and recipes

The raw inputs the Language Store's data was built from, gathered on 2026-12-01 from the four projects they were spread over, and
how each data set is rebuilt. The scripts are in the Go V0 repository (github.com/Rookie2401/go-v0) at commit \`${COMMIT}\`.
Each language's \`SOURCE.json\` gives every file's source address, sizes and SHA-256.

## Inputs

"Recorded" says whether the built data's own manifest records this content's SHA-256.

| Language | File | MB | Feeds | Unpacked SHA-256 | Recorded |
| --- | --- | ---: | --- | --- | --- |
${rows.join('\n')}

Not here: the Biblical Hebrew chart (\`lexicon/he/biblical\`) and the Koine Greek index are built from the Biblia application's data
(Open Scriptures Hebrew Bible morphology, MorphGNT), which is not copied into this Store.

## Word charts: re-run on 2026-12-01, byte for byte the copies here

Every command is run from the repository's root. \`<out>\` is a NEW folder: the builders' default output is the live chart.

**Russian** (\`lexicon/ru/standard\`, 468 files). The builder reads the packed extract.
\`\`\`
npx vite-node --config scripts/vite.config.ts scripts/ru-build-index.mts -- --in sources/ru/kaikki.org-dictionary-Russian.jsonl.gz --priors sources/ru/ru_gsd-ud-train.conllu --out <out>/standard --core-out <out>/core.ts --priors-out <out>/priors.ts --form-priors-out <out>/form-priors.ts --date 2026-11-17
\`\`\`

**Korean** (\`lexicon/ko/standard\`, 27 files). Unpack the extract first. The builder also reads the reviewed files
\`docs/korean/homonym-decisions.json\` and \`docs/korean/gloss-overrides.json\` from the repository, and writes \`docs/korean/INDEX.md\`
and \`docs/korean/homonyms.json\`.
\`\`\`
npx vite-node --config scripts/vite.config.ts scripts/ko-build-lexicon.mts -- --in <unpacked>/kaikki.org-dictionary-Korean.jsonl --priors sources/ko/ko_kaist-ud-train.conllu --out <out>/standard --core-out <out>/core.ts --date 2026-11-25
\`\`\`

**Arabic** (\`lexicon/ar/standard\`, 180 files). Unpack the extract first. WITHOUT \`--identities\` the frequency counts come out
different (160 of 180 files). The builder also reads \`src/adapters/arabic/gloss-choices.json\` and \`preferences-reviewed.json\`.
\`\`\`
npx vite-node --config scripts/vite.config.ts scripts/ar-build-index.mts -- --in <unpacked>/kaikki-arabic.jsonl --freq sources/ar/ar_50k.txt --out <out>/standard --core-out <out>/core.ts --doc-out <out>/INDEX.md --identities src/adapters/arabic/identities.json --preferences-out <out>/preferences.ts --date 2026-11-25
\`\`\`

## Recorded, not re-run for this copy

- Greek: \`npm run el:build-ancient\`, \`npm run el:build-modern\`, then \`npm run lexicon:shard\` (the whole indexes
  \`ancient-index.json\` and \`modern-index.json\` are cut into the sharded sets).
- Hebrew: \`npm run he:build-modern\`; \`npm run he:build-biblical\` (from the Biblia application's data); then \`npm run lexicon:shard\`.
- The thirteen dictionaries, per language \`xx\` (the pattern as the project's release manager records it, 2026-12-01):
  \`npm run dict:build -- --in <extract>.jsonl --lang xx\`, then \`npm run dict:build-full -- xx\`, then
  \`npm run dict:build-forms -- --langs xx\`, then \`npm run dict:build-reverse -- --langs xx\`. Albanian runs
  \`npm run sq:dict-expand\` first (the extract here is already the expanded one). Korean's exact ordered list is in the message of
  commit 4332fadd. Each dictionary's \`manifest.json\` records its input's SHA-256, line count and date.
- The hosted form in this Store's \`dict/\` is that output passed through the project's publisher, which packs the whole-entry
  shards (\`full/f-xx.json.gz\`, the manifest says \`gzip: true\`) and changes nothing else:
  \`npx vite-node --config scripts/vite.config.ts scripts/dict-publish.mts -- --src public/dict --dest <new folder> --full-shards gzip\`.
  This step WAS run for this copy (18,640 files, 687 MB from 1,119 MB), and 18,196 of its files are byte for byte the ones live on the
  project's GitHub Pages site on 2026-12-01.
`;
fs.writeFileSync(path.join(dir, 'README.md'), text);
console.log(`sources/README.md written (${rows.length} inputs, ${langs.length} languages)`);
