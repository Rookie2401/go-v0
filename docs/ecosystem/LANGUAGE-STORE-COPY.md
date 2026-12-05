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
| The grammar each analyser holds in code, copied beside the dictionaries | **done 2026-12-02**: `grammar/`, three revisions (see "The grammar copy") |
| The Scripture parsings and Scripture dictionaries, in the form Biblia reads | **done 2026-12-02**: `scripture/`, revision `51d635c9…` (see "The Scripture copy") |
| A dictionary for every language | Greek and Aramaic have none under `dict/`: see "The Scripture copy", last part |
| The reader (content script, worker, setup page) without any dictionary or word chart of its own | **built 2026-12-02**, branch `feat/extension-reads-store`: see "The reader carries nothing of its own". Landing and the shared build are the release manager's |
| The Pages copy of `dict/` removed | **transfer confirmed 2026-12-02**; the removal is a publish and is with the release manager |
| GoReview inside the extension without its own word charts (`review/lexicon`) | **built 2026-12-05**, branch `feat/goreview-charts-from-store`: see "GoReview in the extension carries no chart". Landing and the shared build are the release manager's |

`public/dict` and `public/lexicon` are as they were. The Pages site still has its `dict/` copy (the iPhone app and older installs
read it) until the release manager removes it on the owner's word of 2026-12-02.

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

## The Scripture copy (2026-12-02)

The owner, 2026-12-02: "Don't worry about the grammar tables right now. Complete the dictionaries. Keep the scripture parsings in
the hugging face. Keep it accessible for future work with biblia and keep it connected to aramaic, (with greek and hebrew given
the same treatment)". Uploaded by the release manager (`scripture/**` and the card only) as revision
`51d635c90349e8bcc4996c2c292bdce326b7ea9e`; four files of it were read back from that address and compared with the local copy.

`scripture/` (409 files, 59.1 MB), written by `scripts/store-scripture.mts`:

| Part | What |
| --- | --- |
| `he/`, `el/`, `canon.json` | The Hebrew Bible with its Aramaic chapters (39 books, 23,206 verses, 305,452 words, 4,821 of them Aramaic) and the Greek New Testament (27 books, 7,953 verses, 137,554 words), word by word, each word with its lemma and parsing. Copied unchanged from the Biblia build (`Rookie2401/biblia`, commit `5964b08c`) and laid out as the reader addresses its data (`data/he/<Book>.json`, `data/el/<Book>.json`), so a reader can be pointed at the folder in place of its own `data/`. |
| `lex/` | The Scripture dictionaries: 9,195 Hebrew and Aramaic entries (Brown-Driver-Briggs, Strong, the Open Scriptures index), 5,461 Greek entries (Abbott-Smith, Dodson, Strong). |
| `conc/`, `ctx/` | Where each lemma occurs; the Berean Standard Bible's rendering of each word in its place (public domain). |
| `arc/words.json` | The 4,828 Aramaic words the Go V0 analyser holds (`src/adapters/aramaic/seed.ts`), each with its place in `he/<Book>.json` and its dictionary key. This is the file the grammar copy left out; the owner's words above settled it. |
| `links.json` | The joins, measured. |

- How the parts are joined. A Hebrew or Aramaic word carries an Open Scriptures lemma chain; its last part (a Strong number, with
  a letter where one number is two words) is the key of the entry in `lex/he-*`. A Greek word carries its MorphGNT lemma, the
  key in `lex/gr-*`. The Go V0 word charts `lexicon/he/biblical-index.json` and `lexicon/el/koine-index.json` use the same keys.
- Measured: of the Hebrew Bible's words, 299,344 have a dictionary entry, 5,965 are a prefix with a pronoun (no entry by
  design), 143 have no reading in the Biblia build, none carries a key the dictionary lacks. Every Greek word has its entry.
  All 4,828 words of the Aramaic list are placed; 7 of them stand where `he/` has no reading, so the list supplies it. One
  Aramaic key has no dictionary entry (`4077`, "Mede"); it is named, not patched.
- Nothing was corrected and no source file was changed. The script refuses to run when Biblia's scripts or data, or go-v0's
  Aramaic adapter, differ from their commits, and it ends by reading the folder back.
- Rights. Each data set keeps its own licence, read at its source on the day and quoted in `scripture/RIGHTS.md`: MAM text
  (CC BY-SA, via Sefaria), Open Scriptures readings (CC BY 4.0), SBLGNT (CC BY 4.0), MorphGNT (CC BY-SA 3.0), the dictionaries
  (public domain texts; Open Scriptures' transcription CC BY 4.0), the Berean renderings (public domain since 30 April 2023).
  The project's own 181 Hebrew and 94 Greek short glosses are published for reading and checking, under no licence, as in
  `grammar/`. The hold on the SBLGNT in the Ecclesia texts repository is a separate matter and stands.
- `dict/` and `lexicon/` did not change: the address the applications read (`24b7b982…`) is still right. No application reads
  `scripture/` yet; pointing Biblia at it is a later change of its own.
- **A dictionary for every language.** With `scripture/lex`, Biblical Hebrew, Aramaic and Koine Greek have full dictionary
  entries in the Store. Under `dict/` (the Wiktionary dictionaries of the applications) 13 of the Store's 14 languages have
  one; Greek has short meanings in its word charts only (33,174 Modern, 27,227 Ancient, 5,461 Koine lemmas). A Modern Greek
  `dict/el` was built with the standard pipeline into a scratch folder to see that it can be done: 84,824 entries, 32,658 full
  records, 916 files, 35.6 MB, and the Store builder gives the Greek word charts back byte for byte beside it. It is not in the
  Store: adding it changes `dict/`, the catalogue and the card, and is the owner's decision. Ancient Greek cannot be built that
  way today (the dictionary builder does not accept `grc`).
- Fix that waits for the next rebuild of the Store's Greek files (branch `feat/store-dict-el`): `rights/el.md` says the Koine
  index has the same source as the Wiktionary charts; it is MorphGNT over the SBLGNT.

## The reader carries nothing of its own (2026-12-02)

The owner, 2026-12-02: "I want every dictionary copied over to hugging face and once the transfer is confirmed, removed from
GitHub and the extension. Then rework the extension so that it pulls information from hugging face rather than its own
dictionary".

### The transfer, confirmed three ways (all read-only)

| Check | Result |
| --- | --- |
| Hugging Face against the local Store (`scripts/store-remote-verify.mjs`, revision `51d635c9…`) | 20,858 local files, 2.28 GB: every one published with the same size and content id (12,097 by SHA-256, 8,761 by git blob id) |
| The Pages copy against the Store (`scripts/store-pages-check.mjs`, `gh-pages` at `7b67961c5eac`) | 18,459 files, 648 MB under `dict/`: 18,196 are the same bytes in the Store; 256 (`dict/he/full/f-xx.json`) are the same bytes once the Store's `.json.gz` is inflated; the remaining 7 are manifests (`dict/{de,es,hi,la,sq,th}/manifest.json`, `dict/he/full/manifest.json`), where the Store has the hosted form's own or a later build's. Nothing on Pages is absent from the Store; the Store has 18,640 dictionary files |
| The setup page's old own copy on Pages (the same script with `--folder app/dict --in-store dict`) | 548 files, 20 MB under `app/dict/sq`, left there by publishes before 2026-11: 290 are the same bytes in the Store's `dict/sq`, 256 the same once inflated, 2 are manifests. Nothing is absent from the Store |
| This PC's working data (`public/dict`, `public/lexicon` of the main checkout) against the Store | every dictionary file is in the Store with the same bytes, or the same bytes once inflated (the whole-record files); the one file per language that differs is `<lang>/full/manifest.json` (the hosted form's own); `frequency.json` is left out by rule (de, es, hi, nb, sq, th). All 912 word-chart files are the same bytes (ar 180, el 188, he 49, ko 27, ru 468) |

The address the applications are pinned to (`24b7b982…`) was asked for the manifest of every chart set the reader uses
(`el/ancient`, `el/modern`, `he/biblical`, `he/modern`, `ru/standard`, `ko/standard`, `ar/standard`): each answers with the local
file's bytes, a shard with a Cyrillic name comes back the same bytes, and both the redirect and the file carry
`Access-Control-Allow-Origin` for an extension's origin.

### What the reader no longer carries

The reader is the content script, the background worker and the setup page. Until now it carried the Albanian dictionary
(`app/dict/sq`, about 550 files, 20 MB) and seven word-chart sets (`lexicon/`, 907 files, 40 MB), and exposed the charts
to every page as web-accessible resources. Now:

- `packages/golearn-extension/dist` after `npm run ext:build` and the options build: **53 files, 13.6 MB**, no `app/dict/`,
  no `lexicon/`; `web_accessible_resources` names the analyser chunks only.
- The Chrome Web Store package check (`scripts/extension-store-package.mjs`) refuses a package with any file under
  `app/dict/` or a top-level `lexicon/`, a manifest that exposes `lexicon`, or an `app/config.json` whose
  `dictionaryFallbackUrl` is not an absolute https address.
- The hosted setup page's build copies no dictionary by default either (`GOLEARN_APP_DICT` now defaults to none; the
  publishing workflow already set it empty).

### How it reads the Store

- **Dictionaries.** The worker looks for a language at the learner's own dictionary address when one is set, then at the
  address in `app/config.json` (`dictionaryFallbackUrl`: the Store at its pinned revision). The extension's own `app/` folder
  is no longer a location. The setup page installs from the same two places and says which it used.
- **Word charts.** The content script makes no network call, so it asks the worker for one chart file by path
  (`golearn:lexicon-file`, for example `ru/standard/manifest.json`). The worker (`src/background/lexicon.ts`) accepts only a
  file directly inside one of the seven known sets, finds the set at the same locations in the same order, fetches the file,
  keeps it in the worker's IndexedDB (`golearn-dictionary`) and answers with its bytes. A file read once is served with no
  connection afterwards. Kept files are tied to the address and the manifest they came from: another address or a rebuilt
  set replaces the set's files, and an address that cannot be reached leaves what is kept in use. Once per worker life the
  kept manifest is compared with the published one in the background.
- A page's own origin, referrer and content-security policy play no part: the request is the worker's.
- As for a dictionary, a signed-in learner's service address is asked before the Store (it may serve its own copy). It has no
  chart today, so the first read of a set costs one extra request that answers "not found"; when that service is asleep the
  first read waits up to 4 seconds for it. This happens once per set per device: afterwards the kept manifest says where the
  set is.

### What changes for the learner

- A first install, and the first reading of a language, need a connection for every language, Albanian included.
- The first page in Greek, Hebrew, Russian, Korean or Arabic fetches that page's chart shards from the Store before its
  first card; later pages with the same first letters read them from the device.
- "Download for offline use" keeps a language's dictionary; it does **not** yet fetch the word charts. A chart shard that
  was never read is not available offline: the reader then falls back to the words compiled into the analyser, as it does
  when a chart is missing.
- "Delete this device's data" removes the kept chart files with the kept dictionaries.
- What the Store's host can see: as with a dictionary shard, a chart request shows Hugging Face the device's network
  address and which shard was asked (a set and the first letters of a word, never the word, the page or the account). The
  request is the worker's and carries no cookie and no page address. Until now the charts were read from the extension's
  own files and no one saw these requests.

### Checked

- `npx tsc -b`; `test/extension`, `test/golearn-app`, `test/language-store`, `test/loading` (1,799 tests) and `test/audit`
  (1,210 tests) against the fresh build.
- A real browser (the Russian acceptance rig, `scripts/loadcheck/golearn/ru.mjs`, Brave, the rig's own server standing in for
  the Store): install from the hosted copy (30 checks), the reading language, twelve lookups with the expected lemma on each, marks kept across a page reload and a stopped worker, Active on a prose page and on a mixed page, and signed-in marks reaching a local service: every step run passed (1 to 4b, 7 to 10, 13). The rig's server handed the worker 42 dictionary files and 31 chart files (the Russian manifest and 30 shards); the page itself asked for none. First lookup 545 ms, second 179 ms.
- The same rig with the build's own address left in place (`HOSTED_DICT=0`: the Language Store on Hugging Face, over the network): install, the twelve lookups and Active pass; first lookup 1,492 ms, second 121 ms.
- The Korean rig (`ko.mjs`, the rig's server as the Store): install, the chart asked by the worker once and not at all on
  English pages, twelve cards, Active on three pages, a mark, sync, a second browser on the same profile, Reading Analysis,
  a lookup with the service stopped, and a second profile with no account all pass. Its GoReview steps (2, 8, 12d to 12f) fail here only because this local build
  has no GoReview page in it; they need the release manager's full build.
- Not checked here: Arabic, Greek and Hebrew in a real browser (the Arabic rig was adapted but not re-run); a chart read with
  the network off after a restart, in a real browser (covered by unit tests only); the GoReview page inside the extension.

### What is still on GitHub, and why

- `dict/` on the Pages site (18,459 files, 648 MB) and the setup page's old `app/dict/` there (548 files, 20 MB): their
  removal is a publish, so it is with the release manager. The publishing workflow only adds `review/` and `app/` to the
  branch and removes nothing, so folders taken out by hand stay out (and `app/dict/` stays until it is taken out by hand).
  An installed iPhone build or an extension built before 2026-12-02 that still reads
  `https://rookie2401.github.io/go-v0/dict/` loses its dictionary on that day. The files stay in the branch's history unless
  the history is rewritten, so the repository does not get smaller by the removal alone.
- GoReview's own copy of the word charts (`review/lexicon`, about 40 MB) on Pages and in the iPhone edition. Inside the
  extension it is gone since 2026-12-05 (next section). The hosted copy and the iPhone edition still read their own folder,
  which holds two files made at build time that are not in the Store (`lexicon/el/koine-index.json.gz`,
  `lexicon/he/biblical/form-frequency.json.gz`).
- `public/dict` and `public/lexicon` on this PC are untouched: they are the working data the builders write and the Store
  is copied from, and they were never in the repository.

## GoReview in the extension carries no chart (2026-12-05)

The owner, 2026-12-05, to the release manager: "Move the GoReview charts to the hugging face database". It answers the
report that the store package held no dictionary but still bundled `review/lexicon` (909 files, 40.5 MB unzipped: ar, el,
he, ko, ru). Branch `feat/goreview-charts-from-store`.

### What was in `review/lexicon`, and where each part is now

| In the build | Files | In the Store |
| --- | ---: | --- |
| the shards of the seven sets (`ar/standard`, `el/ancient`, `el/modern`, `he/biblical`, `he/modern`, `ko/standard`, `ru/standard`) | 900 | the same bytes, under `lexicon/` (measured by the release manager on build `bbdd4c8967b6`) |
| each set's `index-manifest.json` | 7 | `manifest.json` of the set (the packaged name exists only because the Chrome Web Store allows one `manifest.json`) |
| `el/koine-index.json.gz` | 1 | `lexicon/el/koine-index.json`, the same index not gzipped (2.3 MB) |
| `he/biblical/form-frequency.json.gz` | 1 | not there as a file: it is counted from `lexicon/he/biblical-index.json` (5.1 MB), which is |

So nothing had to be uploaded and the pinned revision did not move: GoReview reads what the Store already holds.

### How it reads them

- The extension build of GoReview (`vite build -c packages/goreview/app/vite.config.ts --mode extension`) copies no
  `lexicon/` folder. `scripts/extension-store-package.mjs` refuses a package that has `review/lexicon/`, as it does for
  `review/dict/`.
- GoReview's page asks the extension's worker for each chart file, with the message the reader's content script already
  uses (`golearn:lexicon-file`; `packages/goreview/app/extensionLexicon.ts`). The worker reads the file from the learner's
  own dictionary address when that has the charts, else from the Store at its pinned revision, keeps it in its IndexedDB and
  answers with the bytes (`packages/golearn-extension/src/background/lexicon.ts`). The reader and GoReview therefore read
  the same charts, and a shard one of them read is already there for the other.
- Two whole indexes were added to what the worker may be asked for (`LEXICON_WHOLE_INDEXES` in
  `packages/golearn-extension/src/lexicon/sets.ts`): `el/koine-index.json` and `he/biblical-index.json`. Each is read
  where its language's set is read (`el/ancient`, `he/biblical`) and kept under that set's revision. No other loose file
  may be asked for; the 130 MB Ancient Greek index cannot.
- The Hebrew form table (how often each pointed form occurs, for a card's frequency) is counted in the page from the whole
  Biblical index by the function the builds use (`packages/goreview/app/hebrewFrequency.ts`). A test compares the two
  tables whole.
- The hosted GoReview and the iPhone edition are unchanged: they still carry `lexicon/` and read it from their own folder.
  Nothing switches them by a setting. Their service worker keeps chart files of its own origin only, so reading the Store
  there would need work in the worker first.

### What changes for the learner

- The package is smaller by 909 files and 40.5 MB (unzipped).
- The first Hebrew card with a form's frequency reads a 5.1 MB index once, and the first Koine Greek card a 2.3 MB index
  once (the build's own gzipped files were 0.4 and 0.5 MB). Both are kept on the device afterwards.
- A chart read once is served with no connection. With no connection and nothing kept, the worker answers "offline", the
  facts build nothing for the word, and GoReview reports a problem it can try again: no card is made from a chart it could
  not read.
- Not changed by this: a word's meaning in the extension's GoReview is read from the Store by the page itself and is not
  kept by the worker (see "What is left", 4). A card whose meaning comes from the dictionary still needs a connection or
  the browser's own cache.

### Checked

- `npx tsc -b`; the worker's chart tests (`test/extension/background.lexicon.test.ts`, 21), the package check
  (`test/extension/store-package.test.ts`, 14), the extension build of GoReview (`test/goreview-app/extension-build.test.ts`).
- `test/goreview-app/extension-lexicon.test.ts`: the whole chain except the network. GoReview's facts, its chart reader, the
  worker's real chart service with an IndexedDB, and a "Store" serving this repository's `public/lexicon` (the Store is a
  byte-for-byte copy of it). A Hebrew word seen in Biblia gets its card with the same frequency rank as the build's own
  table gives; a new worker with no connection builds the same card from what was kept; with nothing kept no card is built;
  the Koine index installs from the Store's whole file.
- A real browser: the Korean rig's review gate (`node scripts/loadcheck/golearn/ko.mjs <dist> <out> gate`, Brave, the rig's
  server as the Store) on a build with no `review/lexicon`. GoReview offered Korean and built its two cards from the marked
  words, none from the held ones; the page requested no chart file; the worker answered the page's messages for the Korean
  manifest, the whole Hebrew index (5.1 MB) and the Koine index (2.3 MB), and refused `el/ancient-index.json` (step 12g).
- The four acceptance rigs in full on the same build, each with the rig's server as the Store: Russian 11 steps passed of
  11 (step 15: GoReview builds a Russian card and takes a grade); Korean 19 of 19 (its GoReview steps 2, 8 and 12d to 12g
  among them); Arabic 33 passed and one failed (I4: an Arabic review card is shown); French 17 of 18. The two failures are
  not of this change. Arabic H1 looks up `ٱلْعَٰلَمِينَ` on `ar-pages/quran-style.html`, which has held
  `لِلْعَٰلَمِينَ` since `741176fac`, so the rig finds no such word to select (the other five words of the step read). French
  8b is the extension's own reload in headless Brave, recorded as failing in `docs/french/BROWSER-RUN.md`.
- The pinned revision (`24b7b982…`) answers for every file GoReview asks: the set manifests, `lexicon/el/koine-index.json`
  and `lexicon/he/biblical-index.json` (5,137,798 bytes, the local size); the two build-derived names are 404 there, as
  expected.
- Not checked: a Hebrew or Greek card in a real browser (unit tests and the message check above only); GoReview's page
  against the real Store over the network (the reader's run of 2026-12-02 read it through the same worker).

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
5. Built 2026-12-02 (owner: "removed from GitHub and the extension"), branch `feat/extension-reads-store`: the reader carries
   no dictionary and no word chart and reads both from the Store (see "The reader carries nothing of its own"). The Pages
   copy of `dict/` is confirmed to be in the Store; removing it is the release manager's publish. Left: word charts in
   "Download for offline use".
5a. Built 2026-12-05 (owner: "Move the GoReview charts to the hugging face database"), branch
   `feat/goreview-charts-from-store`: GoReview inside the extension carries no `review/lexicon` and asks the worker (see
   "GoReview in the extension carries no chart"). Left: the hosted GoReview and the iPhone edition still carry theirs.
6. Still separate decisions of the owner's: the applications reading bundles; the licence
   of the project's own grammar tables; the applications reading grammar as data (Phase 2); a Modern Greek dictionary under
   `dict/` (built in scratch, see "The Scripture copy"); Biblia reading `scripture/` from the Store.
