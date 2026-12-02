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
| Published to Hugging Face | **done 2026-12-02**: https://huggingface.co/datasets/GoLearn/language-store (below) |
| The applications reading from it | **done 2026-12-02**: GoLearn and the hosted GoReview (see "What is left", 3) |
| The extension without its own copy of the dictionaries | **done 2026-12-02** (see "What is left", 4): on master, and in the shared build `d81c791d23ee` |
| The grammar each analyser holds in code, copied beside the dictionaries | **done 2026-12-02**: `grammar/`, two revisions (see "The grammar copy") |

`public/dict` and `public/lexicon` are as they were; the Pages site keeps its `dict/` copy for the iPhone app and older installs.

## Published

The owner made the account (`Rookie56R`) and the organisation (`GoLearn`), signed the upload tool in themselves, chose the
organisation as the Store's owner, and, the release manager's session not being open, chose "You run it now" for the upload.

- Repository: public dataset `GoLearn/language-store`, licence tag cc-by-sa-4.0.
- **The data's revision: `24b7b982479578277329eb103245a65c08ff2794`** (25 commits of upload, 19,718 files). `catalogue.json` on
  `main` pins all 14 languages to it. `main` itself is two commits later (`c908165b`: the catalogue and the dataset card), which
  change no data.
- The address the applications are to be given:
  `https://huggingface.co/datasets/GoLearn/language-store/resolve/24b7b982479578277329eb103245a65c08ff2794/`

Read back and checked:

- `scripts/store-remote-verify.mjs`: every one of the 19,718 published files has the size and the content id of the local file
  (11,979 by SHA-256, 7,739 by git blob id), at the data's revision and again at `main`.
- `scripts/store-read-check.mts` against the published address: the same answers as from `public/` in all 13 dictionaries
  (meanings and whole entries) and the Russian chart, by the same request paths.
- The readers' `?v=<revision>` tag on a shard address is accepted (200, with `Access-Control-Allow-Origin` for an extension's
  origin), and so is a Cyrillic file name. Checked with the readers and with plain requests; **not** yet from a real browser
  or the extension's own worker.

Tool: `huggingface_hub` 2.5.0. Its commands are `hf repos create <id> --type dataset --public` and
`hf upload <id> <folder> . --type dataset` (a large folder is split into commits, and the same command resumes it).

## The grammar copy (2026-12-02)

The owner to the release manager, 2026-12-02: "copy every dictionary and every grammar table over to huggingface. Set aside one
chat to audit the information and find and address any grammatical mismatches or incompletions." Everything outside the Store
was in code (`src/adapters/<language>/`, `packages/language-packs/src`), so the copy was made in two steps, each its own
revision. Both were uploaded by the release manager (`grammar/**` and the card only) and read back with
`scripts/store-remote-verify.mjs` ("THE PUBLISHED STORE IS THE LOCAL STORE").

| Step | Revision | What |
| --- | --- | --- |
| 1 | `d4077faebb4b718e3104c92c9b9e342add77737c` | `grammar/<lang>/source/`: each analyser's own files, unchanged, for all 15 languages (the 14 of the Store and Biblical Aramaic): 520 files from master `ddace80d5c0b`, with `SOURCE.json`, `RIGHTS.md`, checksums, a catalogue. 568 files, 15.8 MB. |
| 2 | `edec11b4e18adaf4e44b9a6a9f823639fa936c72` | the tables written out as data: `inventory.json`, `lexemes-NNN.jsonl.gz`, `closed.json`, `verify.json`, `mismatches.jsonl.gz` per language. 731 files, 44.9 MB. |
| 3 | `393336be64b6aa20ae1ddb1931a794243d1bf1fc` | la, hi, el, nb, nn regenerated from master `29970036db68`, after the fixes of the 2026-12-02 language-data audit (Latin placeholder stems, the Hindi plural in ई, the Greek header tense, six Norwegian rows). The other ten languages are byte for byte as in step 2. Agreement: hi 95.14 → 95.81 %, la 95.40 → 95.43 %, nb 96.32 → 96.37 %, nn 96.97 → 97.01 %, el 95.04 % (unchanged). Read back with `store-remote-verify.mjs`: identical. |

- `dict/` and `lexicon/` did not change in either step, so the address the applications read (`24b7b982…`) is still right and
  no application was touched. No application reads `grammar/`.
- Scripts: `scripts/store-grammar-snapshot.mts` (step 1), `scripts/store-grammar.mts` with one provider per language in
  `scripts/store-grammar/<lang>.mts` (step 2), `scripts/store-grammar-finish.mjs` (the check of the folder, `grammar/README.md`,
  the card's lines). `grammar/README.md` in the Store describes the files and the row format.
- What step 2 is: a provider only lists what the analyser holds; the forms come from the analyser's own `paradigm()`; every
  generated form, every form a list states itself and every lemma is then given to the analyser alone and must come back as its
  own lemma and part of speech. A form that does not is named in `mismatches.jsonl.gz`. Nothing was corrected and no analyser
  was changed: the named mismatches are input for the language data audit.
- Agreement per language: sq 99.29 %, he 98.95 %, es 98.33 %, ru 97.92 %, de 97.56 %, nn 96.97 %, nb 96.32 %, ko 95.43 %,
  la 95.4 %, hi 95.14 %, el 95.04 %, fr 92.95 %, arc 79.98 %, th 63.62 %, ar 61.45 %. The last three are low for stated
  reasons that are not table errors: Arabic is checked with its compiled core and no word chart; an Aramaic dictionary
  headword the corpus never spells that way is unknown to an analyser of attested forms; a Thai headword of several words is
  read as its parts. For ar, el, he, ko and ru the check says nothing about words outside the compiled core.
- Left out, and named in `SOURCE.json`: `src/adapters/aramaic/seed.ts` (every Aramaic word of Scripture in verse order: running
  text, the owner's decision) and `src/adapters/arabic/generated/deck-limits.ts` (results of test sweeps, not a table).
- **Licence.** The repository has no licence file, so nobody has been granted a licence to the project's own hand-written
  tables, and a Creative Commons grant cannot be taken back. `grammar/` therefore says, in every `RIGHTS.md`, in its README,
  its catalogue, each `inventory.json` and `closed.json`, and in one paragraph of the card: the project's own work is copied
  for reading and checking, is NOT offered under the dataset's CC BY-SA 4.0 or any other licence, and all rights stay with the
  owner until the owner states a licence; data taken from others keeps its own licence. The wording is held once, in
  `scripts/store-grammar/sources.mts`. Open for the owner: the licence of those tables, and the rows that pair a lemma from a
  share-alike source (Wiktionary, Lewis & Short, MorphGNT) with forms made by the project's rules.
- Not done: no native speaker has reviewed any of it.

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

1. Done: the owner's account and sign-in.
2. Done: published, read back, every language pinned in the catalogue.
3. Done 2026-12-02 (owner: "Switch both now"): the applications read it. `dictionaryFallbackUrl` in
   `packages/golearn-extension/app/config.json` and the hosted GoReview's asset base are the pinned address (master `ddace80d`,
   extension build `ddace80d5c0b`, Pages `46f6d53e`). Checked in a browser by the release manager: the hosted GoReview's worker
   keeps Store dictionary files; French lookups from the Store pass. Not checked: an extension lookup with the network off, a
   German offline download, a signed-in review card. The iPhone app follows at its next build.
4. Done 2026-12-02 (owner: "It should stop"; landed by the release manager, shared build `d81c791d23ee`, `review/` 128 MB
   without `dict`, French lookups checked on it): the extension no longer carries `review/dict` (1.1 GB). The
   `--mode extension` build of GoReview copies no dictionary by default and writes the pinned Store address as its
   `assetBaseUrl`, as the Chrome Web Store package already did; `GOREVIEW_DICT=sq,de` still bundles named languages. What stays
   in the extension: the word charts (`lexicon/`, `review/lexicon/`), which the readers need before any lookup, and the
   Albanian dictionary of the setup page (`app/dict/sq`). What changes for the learner: GoReview inside the extension needs a
   connection to show a word's meaning (the extension's GoReview page has no offline worker of its own to keep the files), as
   it already did for everyone who installed the Chrome Web Store package.
5. Still separate decisions of the owner's: the applications reading bundles; the Pages copy of `dict/` removed; the licence
   of the project's own grammar tables; whether the Aramaic running text goes to the Store; the applications reading grammar
   as data (Phase 2).
