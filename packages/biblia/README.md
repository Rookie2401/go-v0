# Biblia — the Tanakh and the Greek New Testament, read through GoLearn

> **Recreated** from the owner's Biblia app (`C:\Users\CJWal\dev\biblia-v0`, live at rookie2401.github.io/biblia) on the Go parsing
> system (docs/PLAN14.md §6, P5). The TEXTS and their organisation are the Biblia app's; **none of its parsing code is here** — every
> word is read by the Go analysers (`adapter-he`, `adapter-el`), shown on the shared GoLearn card (with the Variants tab), and every
> lookup and self-mark is a Go Repository event, so what a learner reads in Biblia is input to GoReview.

## What it is

| part | state |
|---|---|
| texts | `public/data/he/<Book>.json` (39 books: the Miqra according to the Masorah text, CC BY-SA 4.0, with the Open Scriptures morphology per word, CC BY 4.0), `public/data/el/<Book>.json` (27 books: the SBL Greek New Testament, CC BY 4.0, with MorphGNT per word, CC BY-SA 3.0), `canon.json`, `SOURCES.json` — copied by `npm run biblia:import` from the Biblia app; git-ignored |
| organisation | Biblia's: Tanakh → Torah / Neviʾim / Ketuvim → book → chapters (Hebrew numerals); New Testament → Histories (Gospels, Acts) / Epistles (Paul, General, Revelation) → book → chapters (Greek numerals); the reader shows one chapter, every word tappable, verse numbers in the text's own numerals, Hebrew right-to-left with the choice full Masoretic / points only / consonants |
| parsing | `parseSelection` of the GoLearn parser with separate he / arc / el analysers; the full Biblical and Koine indexes (`public/lexicon/{he,el}/*.json`, built by `npm run he:build-biblical` / `el:build-koine`) extend the Hebrew and Greek cores; the Aramaic analyser uses the edition's OSHB `A` language codes and its `arc-bib` variety. Each Hebrew/Aramaic token in mixed verses keeps its own identity (`he-bib` or `arc-bib`), and Greek uses `el-koi`. |
| card | the shared GoLearn card (`packages/golearn-extension/src/popup/card.ts`): meaning, Go deeper (Form, Syntax, All forms, Meanings, Origin, Word structure), See full sentence, **Variants** (the word across the periods), the knowledge meter, Report |
| events | inside the GoLearn extension (this page served from `chrome-extension://…/biblia/`) the on-device Repository receives `SelectionLookedUp`, `AssistanceRequested`, `ItemMarked` … with `readerId: 'biblia'`, the tapped word's language (`he`, `arc` or `el`) and its period as `varietyId`; Aramaic words use an `arc` enrolment with `arc-bib`. GoReview's intake then sees them like any GoLearn lookup. Outside the extension the reader works but records nothing, and says so |

## What it is not (yet)

- No dictionary panel of its own: Biblia's BDB / Abbott-Smith HTML entries are not shown; the card's Meanings come from the analysers' glosses
  (BDB / Strong's short glosses for the Tanakh, including OSHB Aramaic readings; Dodson / Abbott-Smith / Strong's for the New Testament) until the he / el dictionaries exist.
- No search, vocabulary list or progress screens: vocabulary and knowledge live in the Repository and are shown by GoReview; Biblia keeps
  only the last position per device.
- Aligned source readings (the `w` column) supply per-token hints to the analyser. Its alternatives remain available; an unaligned word has no source hint.
- No Septuagint, no Vulgate (the Biblia app moved them to its companion Vetus); no audio beyond GoListen's device voices.

## Run

```
npm run biblia:import                       # copy the texts from the Biblia app (once)
npx vite -c packages/biblia/vite.config.ts  # development server (port 5199)
vite build -c packages/biblia/vite.config.ts                   # packages/biblia/dist
vite build -c packages/biblia/vite.config.ts --mode extension  # packages/golearn-extension/dist/biblia/ (after npm run ext:build)
npm run biblia:build-ext                    # the same; since 2026-10-23 npm run local:build no longer runs it (the extension links to the hosted edition instead)
BIBLIA_SERVICE_URL=https://go-v0.onrender.com npm run biblia:build-standalone   # packages/biblia/dist-standalone: the installable web app
```

Standalone edition (2026-10-22): `--mode standalone` builds the same site as an installable web app (docs/ecosystem/BIBLIA-STANDALONE.md,
plan in docs/ecosystem/BIBLIA-STANDALONE-PLAN.md). It adds `config.json` (the Repository address: the source `packages/biblia/config.json`
holds `http://127.0.0.1:8790`; `BIBLIA_SERVICE_URL`, https only or http on localhost / 127.0.0.1 with no query, fragment or credentials,
replaces it in the copy and anything else refuses to build), a web manifest, icons (the Biblia app's own), the iOS home-screen tags, the
marker `<meta name="biblia-edition" content="standalone">` that `main.ts` reads, and a service worker that precaches the shell only and
keeps each text and lexicon file the first time it is read, so a chapter once read works offline. `BIBLIA_OUT=<folder>` still puts any build
elsewhere. The default and extension builds carry none of these files. The edition is published to the `gh-pages` branch of
github.com/Rookie2401/biblia by the owner (commands in the document above). Test: `test/biblia/standalone-build.test.ts`.

Ancient Greek readings (2026-10-21): the Wiktionary Ancient Greek tables (Attic by default, Epic, Ionic, Koine …; 660,000 forms) are
too large to carry whole, so `npm run el:shard-ancient` cuts them into 130 gzip shards (12 MB, `public/lexicon/el/ancient/`, git-ignored)
and the reader fetches the shards of each chapter's words before rendering it (at most 48 shards kept; the period line says how many).
The Variants tab then shows Attic and Homeric rows for New Testament words; a paradigm shows what the loaded shards hold. The Modern Greek and
Modern Hebrew tables are shards too (`lexicon/el/modern`, `lexicon/he/modern`), loaded per chapter the same way, so the Modern rows are attested.

Inside the extension (2026-10-21 to 2026-10-23): `npm run local:build` used to end with the `--mode extension` build, so `dist/biblia/index.html`
shipped with the extension and opened from the setup app's reader screen, recording to the on-device Repository. That put 49 MB of
Scripture text inside the extension (test/audit/rights.dist objects to Scripture in the extension dist), so since 2026-10-23 the extension no
longer carries it: the reader screen's "Open Biblia" opens the hosted edition (`bibliaUrl` in `packages/golearn-extension/app/config.json`,
https://rookie2401.github.io/biblia/, published that day), where the learner signs in with the same GoLearn account. The `--mode extension`
build and the `'extension'` recorder mode still exist and work when built by hand; the GoReview iPhone app keeps its own bundled copy
(`BIBLIA_OUT`, recorder mode `'app'`).

Hindi edition (2026-11-21; docs/ecosystem/BIBLIA-HINDI.md): a separate system that works the same way (Biblia's own build is unchanged by it),
published at https://rookie2401.github.io/biblia-hindi/, over the Indian Revised Version (2019, CC BY-SA 4.0), built with
`--mode hi` / `--mode standalone-hi` (or `BIBLIA_EDITION=hi`) into `dist-hi/` / `dist-standalone-hi/`. `src/edition.ts` holds the only
differences (library tree, analyser, numerals, masthead, reading-size setting, preference prefix `biblia-hi:`); `src/irv.ts` reads the
committed USFM (`data/sources/hi/usfm`) at every build and serve, so there is no import step. Words are read by the hi analyser the GoLearn
extension uses on Hindi pages and recorded under the learner's Hindi enrolment (no variety). Everything it stores (sign-in, device id,
offline queue, settings) is kept under `biblia-hindi/` and its caches are `biblia-hindi-*`, so it never touches Biblia's on the shared
github.io origin. Test: `test/biblia/hindi.test.ts`.

```
npm run biblia:dev-hi                                                              # development server of the Hindi edition (port 5199)
BIBLIA_SERVICE_URL=https://go-v0.onrender.com npm run biblia:build-standalone-hi   # packages/biblia/dist-standalone-hi (13 MB)
```

Thai, German and Spanish editions (2026-11-21; docs/ecosystem/BIBLIA-EDITIONS.md): the same way, each its own system and site
(rookie2401.github.io/biblia-thai, /biblia-german, /biblia-spanish): the Biblica Open Thai Common Version 2025 (CC BY-SA 4.0), the Schlachter
Bible 1951 (CC BY 4.0) and the Reina-Valera 1909 (public domain), read by the general USFM reader `src/usfm.ts` (which the Hindi edition now uses
too) and described in `src/edition.ts`. `npm run biblia:dev-<id>` / `biblia:build-standalone-<id>` with id th, de or es. Test:
`test/biblia/editions.test.ts`.

Augustine edition (2026-12-08; docs/ecosystem/BIBLIA-AUGUSTINUS.md): the first AUTHOR edition, an author's works in the language they were
written in: the Confessiones and De civitate Dei in Latin (CSEL 33 and 40, CC BY-SA 4.0), the same app with the Latin analyser GoLearn uses,
recorded under the learner's Latin enrolment. Its text is not in this repository: the build reads the owner's corpus from the folder
`BIBLIA_AUGUSTINUS_CORPUS` names (default `../augustinus/corpus` beside the repository) and stops when it is missing. `src/author.ts` turns a
corpus book into Biblia's (a book = one liber, a chapter = its caput, the unit = the sentence, never shown as a number), `src/augustinus.ts`
holds the works and their attribution, `src/edition.ts` the edition (`augustinus`; storage `augustinus/`, caches `augustinus-*`). Only this
build carries the Latin analyser and its word list (`src/adapters.ts`, `src/latin.ts`). Test: `test/biblia/augustinus.test.ts`.

```
npm run biblia:dev-augustinus                                                               # development server (port 5199)
BIBLIA_SERVICE_URL=https://go-v0.onrender.com npm run biblia:build-standalone-augustinus    # packages/biblia/dist-standalone-augustinus
npm run biblia:measure-augustinus                                                           # analyser coverage and sentence lengths over the corpus
```

Tests: `npx vitest run test/biblia`.
