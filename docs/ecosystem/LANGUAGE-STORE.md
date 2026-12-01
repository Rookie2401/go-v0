# The Language Store: every dictionary, and each language's grammar data, in one hosted place

Status: **DESIGN, for the owner's approval. Nothing here is built.** Written 2026-12-01 on master `38209f15`.

The owner, 2026-12-01: "I would prefer to have all dictionaries saved in a repository of unlimited storage and have GoLearn
retrieve its syntactal and grammatical information from that, so that creating new language plugins and improving existing
languages is easier." Asked where it should live: "Hugging Face". Asked how much to take on: "Design both first".

This page says what is true today (measured), what the store is, and the work in two phases. Section 7 lists the decisions
that are the owner's. Every figure was measured on this PC or on the live service on the day above; where something was
not checked, it says so.

## 0. A name, first

In this project "the Repository" already means something else: the learner's event history and its service
(`packages/repository-*`, `docs/ecosystem/REPOSITORY-*.md`, the Render service). To keep the two apart this page calls the
new thing **the Language Store** ("the Store"). The name is the owner's to change (decision 1).

## 1. What is true today

### 1.1 The data

| What | Where on this PC | Files | Size | In git |
| --- | --- | --- | --- | --- |
| Dictionaries, 13 languages (ar de es fr he hi ko la nb nn ru sq th) | `public/dict/<lang>/` | 18,640 | 1,119 MB | no |
| Word-form tables (ar, el, he, ko, ru) | `public/lexicon/<lang>/<set>/` | 912 | 245 MB (124 MB is one file, the Ancient Greek index) | no |
| The raw downloads they are built from (kaikki.org dumps and others) | `data/dictionaries/` | 7,700 | 3,840 MB | no |

- A dictionary is: `manifest.json` (id such as `kaikki-de@2026-09-28`, licence, source address and SHA-256, counts), about 256
  meaning files, `forms/` (the forms index), `full/` (whole entries) and `reverse/` (English to the language). German is 2,757
  files and 195 MB; the smallest, Nynorsk, is 257 files and 5 MB.
- Every dictionary is Wiktionary through kaikki.org, **CC BY-SA 4.0**. The word-form tables are the same, except Biblical
  Hebrew: morphology CC BY 4.0, text CC BY-SA 4.0, glosses public domain. All of it may be republished with attribution and
  under the same licence. Each manifest already carries its attribution line.
- **None of this is under version control anywhere.** The built files and the raw inputs exist on this PC; a built copy sits
  on the `gh-pages` branch. If this disk is lost, 3.8 GB of inputs and every build's exact state go with it.

### 1.2 Where the applications read it from

- **GoLearn (the extension)** looks for `dict/<lang>/` in three places, in order: an address the learner typed in
  (Diagnostics), the extension's own `app/` folder, then the hosted copy named in `app/config.json` (`dictionaryFallbackUrl`,
  today `https://rookie2401.github.io/go-v0/`). The extension's `app/dict` holds Albanian only, so every other language is
  read from the hosted copy. Each file fetched is kept in the browser; "Download for offline use" fetches a language's meaning
  files and forms index, four at a time, into the browser's database. (`src/background/gloss.ts`, `dictionaryDownload.ts`,
  `app/packInstall.ts`.)
- **GoReview inside the extension** carries a full second copy, `review/dict/` (all 13 languages, 18,634 files, about 1.1 GB),
  which GoLearn does not read.
- **GoReview on the web and on the iPhone** read `dict/` from the same GitHub Pages site (`GOREVIEW_ASSET_BASE`).
- **The word-form tables** for Arabic, Greek, Hebrew, Korean and Russian are copied into the extension (`dist/lexicon/`, 907
  files, 40 MB) and read from there by the analysers.
- So the plumbing for "read a language's data from an address" exists. What is missing is one place that holds everything,
  versions, and a way to say which version an application should use.

### 1.3 Why the present hosting cannot stay

GitHub's published limits for a Pages site: no larger than 1 GB, a soft limit of 100 GB of traffic a month, a deployment
that times out after ten minutes. The dictionaries alone are 1.12 GB. The site works today, but it is past the stated size,
and each new language adds 5 to 200 MB.

### 1.4 The grammar: what is code today

Each language is an *adapter*: TypeScript compiled into the extension (`src/adapters/`, fifteen of them). A helper read all
fifteen; the table is its count, checked against the folder sizes.

| Language | Files / lines of code | How a word gets its reading | What is procedural |
| --- | --- | --- | --- |
| Greek (el) | 16 / 1,402 | lookup in the hosted form table, small rules on top | period by accents |
| Hebrew (he) | 17 / 1,849 | lookup in the form table, small rules | suffix and clitic splitting |
| Russian (ru) | 26 / 4,321 | lookup in the form table | a sentence layer (748 lines) |
| Arabic (ar) | 32 / 7,463 | lookup in the form table, a large rule layer | clitics, vocalisation, sentence (1,332) |
| Latin (la) | 32 / 7,337 | word lists written as TypeScript (about 3,600 lines of data) | little |
| Aramaic (arc) | 3 / 8,765 | one data file of 8,425 lines | almost none |
| Korean (ko) | 25 / 14,367 | form table plus heavy rules (7,305 lines are generated data) | segmentation, un-conjugation |
| Albanian (sq) | 42 / 9,091 | word lists in code plus hand-written rules | syntax, constructions |
| Spanish (es) | 25 / 7,279 | word lists in code plus rules | disambiguation, clitics, voseo |
| German (de) | 45 / 13,951 | word lists in code (about 4,200 lines) plus rules | compound splitting, syntax |
| French (fr) | 30 / 11,598 | word lists in code plus rules | disambiguation |
| Norwegian (nb, nn) | 32 / 7,622 | word lists in code plus rules | context |
| Hindi (hi) | 52 / 11,715 | word lists in code plus rules | syntax, disambiguation, pronunciation |
| Thai (th) | 21 / 6,153 | word lists in code plus rules | word segmentation, tone rules |

Three things follow.

1. **Much of the "code" is data wearing code's clothes**: word lists, paradigm tables, tag tables and one corpus seed, written
   as TypeScript arrays. The four languages added last (Greek, Hebrew, Russian, Arabic) already keep their words in hosted
   tables and are the smallest adapters.
2. **A pack's description is already plain data**: `PackManifest` (`packages/language-packs/src/manifest.ts`) holds the
   identity, varieties, grammar features with their explanations, constructions, validation cases, rights and the dictionary's
   address. It is written as TypeScript and compiled in, but nothing in it is logic.
3. **The sentence layers are real programs**: 700 to 1,500 lines per language of disambiguation, syntax, segmentation and
   clitic handling. They do not reduce to tables without loss.

Two more facts shape Phase 2:

- A pack already declares what kind of analyser it has: `adapter` (code) or `tokenize-only` (no code: the browser's own word
  splitter plus the dictionary). A language can run today with no adapter at all, at a lower level of help.
- **An extension may not fetch and run code.** Chrome's rules for Manifest V3 forbid remotely hosted code, and the Web Store
  rejects it. The extension's worker cannot even `import()` its own chunks. So "GoLearn retrieves its grammar from the Store"
  can only mean: the Store holds **data**, and code that is already inside the extension reads it.

## 2. The Store

One public dataset repository on Hugging Face (the owner's choice), for example `golearn/language-store`.

### 2.1 What was checked on the live service (2026-12-01)

- A file address of the form `https://huggingface.co/datasets/<owner>/<repo>/resolve/<revision>/<path>` answers a request
  from an extension's origin with `Access-Control-Allow-Origin`, redirects once (twice for a large file) and serves the bytes
  with `Access-Control-Allow-Origin: *` and byte ranges. So the extension can read it **with no new permission**, as it reads
  GitHub Pages now. Tested with a public dataset and a `chrome-extension://` origin; not yet tested from a real extension.
- `<revision>` may be a branch (`main`) or an exact commit. A commit address never changes its content.
- **Rate limit**: the response headers state 3,000 file requests per five minutes for a visitor who is not signed in, counted
  per network address. Hugging Face's documentation gives the same figure and says it may change.
- Storage for public repositories is described by Hugging Face as generous and "best-effort", not as a fixed number. Their
  recommendations, as found in their documentation and forum (not all on the current page), are fewer than 100,000 files
  per repository and fewer than 10,000 per folder. The Store would start at about 20,000
  files and 1.4 GB (5.2 GB with the raw inputs). It is not literally unlimited; it is far above anything this project needs.

### 2.2 The rate limit decides the shape

A dictionary is thousands of small files. One learner pressing "Download for offline use" makes about 640 requests for
German today (514 meaning files and 129 of the forms index) and about 1,280 for Spanish. Three learners behind one router
downloading Spanish in the same five minutes pass 3,000 and are refused; so does one download that includes the whole
entries of a large language. So the Store holds each language **twice**:

- **loose files**, as now, for looking up one word (one or two requests, kept on the device afterwards);
- **bundles**: the same files packed into a few large ones (target: under twenty per language, each under 50 MB), which
  "Download for offline use" and a new installation fetch instead. A bundle is a plain concatenation with an index, read by
  code already in the application: no new format to trust, no unpacking library.

### 2.3 Layout

```
catalogue.json                      the languages, and for each the revision an application should use
<lang>/pack.json                    the pack's description (Phase 2; today's PackManifest as JSON)
<lang>/dict/...                     exactly today's public/dict/<lang>/
<lang>/lexicon/<set>/...            exactly today's public/lexicon/<lang>/<set>/
<lang>/bundles/<name>.bin + index   the same files packed for a whole-language download
<lang>/grammar/...                  Phase 2: word lists, paradigm and tag tables, rules
<lang>/RIGHTS.md                    source, licence, attribution, what was changed
sources/<lang>/...                  the raw inputs, with their checksums (decision 6)
README.md                           the dataset card: what this is, the licences, how it is built
```

Keeping `dict/` and `lexicon/` exactly as they are on disk means the applications' readers do not change in Phase 1: only
the address they are given does.

### 2.4 Versions

- Hugging Face keeps history the way git does. An application never reads `main` for data. It reads `catalogue.json` from
  `main` (one small request, at most once a day), which says, per language, the **exact commit** to read from and the lowest
  application version that understands it. Every data address then names that commit.
- Publishing an improved Hindi dictionary is therefore: upload, check, then change one line of the catalogue. Until that line
  changes nobody sees the upload. Putting the line back is the rollback.
- A file kept on a device is kept under its commit, so a device never mixes two versions of one dictionary (today the
  dictionary's own `id` does this job for the offline download; the commit does it for everything).
- The catalogue also carries each file set's size and SHA-256, so an application can check what it fetched.

### 2.5 Rights

Each language folder states its sources, licences and attribution, taken from the manifests that already hold them; the
dataset card lists them all and is tagged CC BY-SA 4.0. The project's rights gate (`scripts/rights-gate.mts`) runs before
any upload. Nothing that is not already published on the Pages site goes up in Phase 1. Anything with a licence that is not
open (none today) stays out.

### 2.6 Who publishes

Uploading is a publish. It goes through the release manager, on the owner's yes, like every other publish. The owner creates
the Hugging Face account and signs the upload tool in on this PC; no session reads, types or stores the token.

## 3. Phase 1: move the data, change nothing about grammar

**Outcome.** Every dictionary and word-form table is in the Store, versioned and backed up. GoLearn, GoReview (extension,
web, iPhone) read from it. A dictionary can be improved or a language's data added without rebuilding an application.

**Steps.**

1. `scripts/store-build.mts`: from `public/dict` and `public/lexicon`, write the Store tree, the bundles, the per-language
   `RIGHTS.md`, and `catalogue.json` with sizes and checksums. Deterministic: the same inputs give the same bytes.
2. `scripts/store-verify.mts`: fetch a published revision back and compare every checksum; look up a fixed list of words
   per language through the real reader.
3. Applications: a small `store` module shared by GoLearn and GoReview that reads the catalogue, builds addresses from the
   pinned commit, and reads loose files or a bundle. GoLearn's third place becomes the Store (the learner's own address and
   the extension's folder stay first and second). "Download for offline use" and the pack install use bundles.
4. The extension stops carrying `review/dict` (about 1.1 GB) and, if the owner agrees (decision 4), `lexicon/` (40 MB): a
   language's word-form table is fetched as a bundle when the language is downloaded, then kept.
5. The Pages copy stays where it is, unchanged, for the installed versions that still point at it, until the owner says to
   remove it (decision 5).
6. Publish (release manager), then one extension build and one web publish. The iPhone app follows in its next build.

**What a learner notices.** Nothing, when online. A language's first word still needs a connection, as now. "Download for
offline use" becomes faster (a few large files instead of hundreds). If decision 4 is yes, Arabic, Greek, Hebrew, Korean and
Russian need their download to finish before they analyse offline, where today the table ships inside the extension.

**What does not change.** The analysers, the cards, the learner's Repository, the Render service, Biblia.

**Size of the work.** One build script, one verify script, one shared module, the two applications' readers, the offline
download, tests, and the publish. About a week of sessions, most of it tests and the real-browser check.

**Risks.**
- Hugging Face refuses or slows requests (rate limit, an outage). The learner's own address and the kept files still work;
  the Pages copy can stay as a second hosted place for as long as it is kept.
- Two redirects per file make a first lookup a little slower than Pages. Not measured from a real extension yet.
- The 124 MB Ancient Greek index is one file. It is fine for the Store; it is already a problem for a phone and is not made
  better or worse by this.

## 4. Phase 2: grammar as data

**Outcome.** A language's description, its words and its tables live in the Store. One engine inside the applications reads
them. A language whose needs fit the engine is added, or improved, by publishing data: no extension release, no Web Store
review. Code stays only for what cannot be data.

### 4.1 Four layers, and what happens to each

| Layer | What it is | Today | In Phase 2 |
| --- | --- | --- | --- |
| A. The pack's description | names, varieties, features and their explanations, constructions, validation cases, rights | plain objects compiled in | `pack.json` in the Store; read at run time |
| B. Words | hand word lists, form tables, frequency, closed-class words | half in the Store's future home already (el, he, ru, ar, ko), half written as TypeScript (sq, de, es, fr, hi, th, nb, nn, la, arc) | all in the Store |
| C. Word-level rules | paradigms, endings, clitic tables, tag tables, spelling normalisation | functions and tables in each adapter | tables in the Store, interpreted by the engine, where a language's rules are regular enough |
| D. Sentence-level logic | disambiguation by neighbours, syntax, segmentation, compound splitting | 700 to 1,500 lines of program per language | **stays code**, shipped with the application as named modules a pack may ask for |

### 4.2 The engine

A third kind of analyser beside the two that exist:

- `tokenize-only` (exists): the browser's word splitter and the dictionary.
- **`table`** (new): everything from the Store. Word splitting and normalisation as the pack declares them; a word's readings
  from the language's form table; the order of readings from frequency and from declared rules of a fixed, small kind
  ("after one of these words prefer this case"); features named and explained from `pack.json`. No code of its own.
- `adapter` (exists): a language's own code. Adapters stay for the languages that need layer D, and read their layer B
  and C data from the Store instead of carrying it.

The engine interprets data. It never evaluates text as code, checks every file against a schema before use, and refuses a
pack that asks for an engine version it does not have. A pack's `pack.json` names the engine version it needs, so an old
installation ignores a pack it cannot read instead of misreading it.

### 4.3 What adding a language becomes

1. Run one builder on the language's kaikki.org dump: dictionary, forms index, form table, frequency.
2. Write `pack.json`: the features and their explanations, the varieties, the validation cases.
3. Run the gates (validation cases, the deck gate, the rights gate). Publish to the Store; point the catalogue at it.
4. The language appears in every installed application, at the level "experimental, unreviewed", with the `table` analyser.

Code is written only if the language needs layer D (a script without spaces, heavy clitics, compounds), and that code ships
with the next application release as a module the pack then names.

### 4.4 What to expect of a table-only language, honestly

The measured first-reading lemma accuracy of the two packs built most nearly this way is 90.7 % for Russian and 92.3 % for
French, on Universal Dependencies test sets, and both have a sentence layer on top. A table-only language should be expected
somewhat below that. It will be useful for reading; it will not match a language with a hand-built sentence layer, and its
card should say so, as the pack levels already do.

### 4.5 Order of work

1. **Descriptions out** (layer A): every pack's manifest becomes `pack.json`; the compiled-in copy becomes a fallback for
   offline first run. Small, safe, and it makes explanations editable without a release.
2. **Words out** (layer B): the ten languages' embedded word lists and the Aramaic seed move to the Store. The extension's
   analyser chunks shrink (they total about 10 MB today).
3. **The `table` analyser and the general builder**, proved on a language the project does not have yet (decision 7), added
   end to end with no application release.
4. **Rules out** (layer C), one language at a time, where a language's owner judges the tables can carry it.
5. Layer D stays. If two or three languages turn out to need the same module (a dictionary-driven segmenter, a table-driven
   clitic splitter), it becomes a shared module with its tables in the Store.

Steps 1 to 3 are about two weeks of sessions. Step 4 is open-ended and per language.

### 4.6 Risks

- **Other sessions own packs.** Korean and Arabic are landing now; every pack has goldens and audits. Steps 2 and 4 change
  where each pack's data lives and must go through each pack's owner and the release manager, one language at a time, with
  that language's goldens unchanged as the test.
- **A bad data release reaches every device at once.** The catalogue pins commits, a release is checked by reading it back
  before the catalogue moves, and one line rolls it back. The compiled-in fallback keeps a first run working offline.
- **The line between "regular enough for tables" and "needs code" is a judgment.** The design does not promise that any
  existing language loses its adapter.

## 5. What this does not do

- It does not move the learner's data, which stays in the Repository.
- It does not make the applications depend on a connection more than now, except as decision 4 says.
- It does not put Biblia's or Ecclesia's texts in the Store.
- It does not let anyone but the project publish to the Store.

## 6. Checks that would have to pass

- The Store's files, read back from a published revision, match the build byte for byte.
- GoLearn in a real browser: a first lookup, an offline download and a lookup with the network off, for one small and one
  large language, from the Store only.
- A network that refuses the Store: lookups of kept words work; a new word says "offline" as it does now.
- The same lookups give the same answers as today for a fixed word list in every language (the data did not change).
- Phase 2: every existing language's goldens unchanged after its data moves; the new language passes its validation cases
  and the deck gate on a device that has never had an application update.

## 7. Decisions that are the owner's

1. **The name.** "Language Store" is proposed, because "Repository" is taken.
2. **The Hugging Face account and repository name**, and that it is public. (It must be public for the applications to read
   it without a key.)
3. **Does the extension still carry any dictionary?** Proposed: none. It is 1.1 GB smaller; a language's first word needs
   a connection, as it already does for every language but Albanian.
4. **Do the word-form tables leave the extension too?** Proposed: yes, fetched when the language is downloaded. The cost is
   that five languages no longer analyse offline before that download finishes.
5. **How long the GitHub Pages copy stays** as a second place. Proposed: until the installed versions that point at it have
   been replaced, then removed.
6. **Do the raw inputs (3.8 GB) go into the Store?** Proposed: yes, in `sources/`. It is the only backup they would have,
   and it lets anyone rebuild a dictionary.
7. **Which new language proves Phase 2**, and approval of Phase 2's steps 1 to 3.
8. **That uploads go through the release manager**, on the owner's yes each time.

## 8. Sources for the outside facts

- GitHub Pages limits: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
- Hugging Face storage: https://huggingface.co/docs/hub/storage-limits
- Hugging Face rate limits: https://huggingface.co/docs/hub/rate-limits (and the `RateLimit-Policy` header observed
  2026-12-01: `"fixed window";"resolvers";q=3000;w=300`)
