# The Language Store: the copy (2026-12-01)

The owner, 2026-12-01, after three rebuild trials showed that the existing data is sound and that rebuilding it gains nothing
for the languages that exist: "Then copy the languages. You have my permission to use every other chat if need be."

Design: `docs/ecosystem/LANGUAGE-STORE.md` (branch `docs/language-data-repository`). Trials:
`LANGUAGE-STORE-TRIAL-RU.md`, `LANGUAGE-STORE-TRIAL-KO-AR.md` (branch `trial/ru-chart-rebuild`).

## State

| Step | State |
| --- | --- |
| A local copy of every dictionary and word chart, checked byte for byte | **done**: `C:\Users\CJWal\dev\language-store` |
| Bundles for whole-language downloads, checked to give back the same bytes | **done** |
| The raw inputs gathered from the four projects they were in, with checksums | **done** (`sources/`) |
| How each data set is rebuilt, written down | **done** (`sources/README.md`); three charts re-run, the rest as recorded |
| Published to Hugging Face | **not done**: needs the owner's account and sign-in |
| The applications reading from it | **not done**: needs the published address |

Nothing live was changed. `public/dict`, `public/lexicon`, the extension build and the Pages site are as they were.

## What is in the folder

About 2.2 GB, 19,700 files, no folder with more than 2,049 files.

| Folder | Files | MB | What |
| --- | ---: | ---: | --- |
| `dict/<lang>/` | 18,640 | 656 | the 13 dictionaries in their HOSTED form (below) |
| `lexicon/<lang>/` | 912 | 245 | the word charts of ar, el, he, ko, ru, exactly as `public/lexicon/<lang>/` |
| `bundles/<lang>/` | about 90 | about 700 | the same files packed into parts of at most 48 MB, with an index per set |
| `checksums/<lang>.sha256` | 14 | 2 | the SHA-256 of every copied file |
| `rights/<lang>.md` | 14 | | source, licence and attribution of each data set, from its manifest |
| `sources/<lang>/` | 35 | 633 | the raw extracts (gzip), the three small files the chart builders also read, `SOURCE.json` |
| `catalogue.json`, `README.md` | 2 | | what the Store holds; the dataset card |

### The dictionaries are in their hosted form

The release manager pointed out (2026-12-01) that what the hosted applications read is not `public/dict` as it stands but the output
of the project's publisher, `dict:publish --full-shards gzip`, which packs the whole-entry shards (`full/f-xx.json.gz`, the
manifest says `gzip: true`) and changes nothing else: 687 MB where the source folder is 1,119 MB. The Store's `dict/` is that
output, made with the project's own tool into a scratch folder. Checked against the live Pages site (`origin/gh-pages:dict/`),
file by file: **18,196 files identical**. The rest: this PC's data is slightly ahead of what is live (a reverse index for de, es,
hi, sq and th, 181 files, that was never published; six manifests that differ by one flag or by spacing), and Hebrew's whole
entries are packed here and plain on Pages. Nothing that is live is missing from the Store.

### One change from the design: the layout mirrors `public/`

The design had one folder per language (`<lang>/dict/…`). The copy uses `dict/<lang>/…` and `lexicon/<lang>/…` instead, because
that is the shape the applications already read from a hosted address (`<base>dict/<lang>/manifest.json`,
`<base>lexicon/<lang>/<set>/…`; `packages/golearn-extension/src/background/gloss.ts`, `cleanFallbackUrl`). With this layout the
Store is read by giving GoLearn and GoReview its address and nothing else: no reader changes for single-word lookups. The address is
`https://huggingface.co/datasets/<owner>/<repository>/resolve/<revision>/`.

Bundles are not read by any application yet. Until they are, "Download for offline use" fetches a language file by file as it
does now (about 640 requests for German, 1,280 for Spanish), which is inside Hugging Face's 3,000 per five minutes for one
learner and not for a classroom behind one router.

## The checks that were run

- `scripts/store-verify.mjs`: 14 languages, 19,552 files, 901 MB. Every source file is in the copy and nothing else is; every
  copied file and its source have the listed SHA-256; every bundle part has its index's size and SHA-256; every file cut out of
  a bundle is byte for byte the copied file (19,547 files; the five whole indexes of Greek and Hebrew are single large files and
  are not bundled).
- `scripts/store-sources-copy.mjs`: each of the 13 dictionaries' inputs unpacks to the SHA-256 its dictionary manifest records.
  The two Greek extracts have no recorded checksum to compare with.
- `scripts/store-read-check.mts`: the applications' own readers, given the Store's folder as their hosted address (served from
  this machine), and then the original `public/` folder. One common word looked up in each of the 13 dictionaries through the pack
  runtime, for its meanings (`gloss`) and its whole entry (`entry`, read from the packed shards in the Store and the plain ones in
  `public/`), and two Russian forms through the chart's shard loader: the same answers from both, by the same 59 request paths
  (packed or plain apart), every one under `dict/` or `lexicon/`. The readers add a `?v=<revision>` query to shard addresses; that
  it is accepted by Hugging Face has to be checked on the published Store. The same script takes an https address, so it is the check to
  run against the published Store. Not checked this way: a real browser, the extension's own worker, the other four charts.

## Where the raw inputs were

| Input | Was in |
| --- | --- |
| German, Spanish, French, Hindi, Thai, both Norwegians | `dev/go-v0/data/dictionaries` |
| Hebrew, Korean, Greek, Ancient Greek | `dev/go-v0/data/raw/kaikki-*` |
| Albanian (with its tables expanded) | `dev/go-v0/data/research/kaikki` |
| Russian, and its treebank | `dev/go-v0-russian/data` (a pack's worktree) |
| Arabic, and its frequency list | `dev/lisan-v0/data/dict` (another application) |
| Latin | `dev/romance-v0/data/dict` (another application) |

## To build it again

```
P=C:/Users/CJWal/dev/tmp-mem/store/dict-published   # the hosted form, a NEW folder
npx vite-node --config scripts/vite.config.ts scripts/dict-publish.mts -- --src C:/Users/CJWal/dev/go-v0/public/dict --dest $P --full-shards gzip
node --max-old-space-size=8000 scripts/store-build.mjs --dict $P --lexicon C:/Users/CJWal/dev/go-v0/public/lexicon --out C:/Users/CJWal/dev/language-store --date 2026-12-01
node scripts/store-sources-copy.mjs --store C:/Users/CJWal/dev/language-store --dev C:/Users/CJWal/dev --dict $P
node scripts/store-recipes.mjs --store C:/Users/CJWal/dev/language-store --commit <commit>
node --max-old-space-size=8000 scripts/store-verify.mjs --store C:/Users/CJWal/dev/language-store --dict $P --lexicon C:/Users/CJWal/dev/go-v0/public/lexicon
npx vite-node --config scripts/vite.config.ts scripts/store-read-check.mts -- --store C:/Users/CJWal/dev/language-store --original C:/Users/CJWal/dev/go-v0/public
```
`store-build` replaces only its own outputs and leaves `sources/`. `scripts/store-sources.mjs` is the search that found the
inputs by checksum.

## What is left, in order

1. **The owner**: a Hugging Face account, and the upload tool signed in on this PC by the owner (no session reads or types the
   token). The account or organisation name decides the address.
2. **Publish** the folder to a public dataset repository (a publish: the release manager, on the owner's yes). Then read it back
   and compare every checksum; then set each language's `revision` in `catalogue.json` to the published commit.
3. **Point the applications at it**: `dictionaryFallbackUrl` in `packages/golearn-extension/app/config.json`, and GoReview's asset
   base, to the pinned address. One extension build and one web publish. Test in a real browser: a first lookup, an offline
   download, a lookup with the network off.
4. Then, as separate decisions of the owner's: the extension no longer carrying `review/dict` (1.1 GB); the applications reading
   bundles; the Pages copy of `dict/` removed.
