# The Great Library: implementation report

2026-12-05. Branch `feat/great-library`, from `master` at `a4c5f2516`. Not merged, not published.

## What was built

A new screen of GoReview, **The Great Library**, reached from a tile of its own on the GoReview home and at `#/library`. It is a historical
catalogue: a vertical timeline of 190 authors, texts, councils and textual traditions; a page for each; a shelf of works for each (1,413
works); and a page for each work that says where it can be read. 944 works lead to a dedicated GoLearn application; the other 469 are shown
as historical references and are never offered as something to read. The Library holds no text of any work and has no reader, account,
vocabulary, analyser or scheduler of its own.

It inherits Ecclesia's timeline: the same look, the same pictures, the same zoom from a name on the line to the author's page. It is part of
GoReview on the web and in the review build that the installable app and the native wrappers embed. It is left out of the browser extension.

## By phase

| Phase of the brief | Done |
| --- | --- |
| 1 Investigation | Ecclesia's timeline components, data and stylesheet read in its source; GoReview's shell, router, builds, service worker and audits read; each sibling application's catalogue and address scheme read |
| 2 Historical catalogue | the data model, three import scripts, the build script, six source files reviewed by hand, the two data files, 102 pictures with re-checked licences |
| 3 Visual migration | Ecclesia's timeline, camera, age menu, author page and shelf ported to GoReview's plain TypeScript and one scoped stylesheet |
| 4 GoReview integration | the home tile, the `library` route, in-screen addresses (`View.onParams`), the dark palette on the route, the service worker's picture cache, the extension build's stand-in |
| 5 Dedicated applications | eight applications with checked addresses; 1,356 destinations, each built from the application's own id |
| 6 Testing and refinement | 46 new tests and additions to two existing ones; three builds; the rights, accessibility-stylesheet, import-conformance and service-worker audits; a browser pass at two widths |
| 7 Migration assessment | [ECCLESIA-MIGRATION.md](ECCLESIA-MIGRATION.md) |

## Reused from Ecclesia

Ported from Ecclesia's source (`components/library.tsx`, `components/library-timeline-controls.tsx`, its timeline styles), from React to
GoReview's own small DOM helper, keeping names and measures where they carry over:

| Ecclesia | Great Library |
| --- | --- |
| `GreatLibrary`: the timeline, its stages (overview, profile, shelf) and the "camera" that zooms and slides between them | `index.ts`: `setStage`, `setZoom`, `aim`, `dockPin`, `placeSpine`, the 980 ms zoom and 880 ms slide and their easing |
| the word-by-word flight of a name from the line to the page heading, and home again | `index.ts`: `readTitle`, `wordBounds`, `fitTitleWords`, `firstLine`, `fly`, `arriveHome` |
| `TimelineArtwork`: the dimmed picture behind the page, with a focus point | `artwork.ts` (extended: cross-fade without a flash, preloading, failure keeps the old picture) |
| `TimelineHeading`, `TimelineEraMenu`: the pinned age cap and its jump menu | `menu.ts` (also used for the two filter menus) |
| the Holy Scripture cards at the head | `index.ts` (five traditions) |
| the author page: label, name, introduction, "Explore the works" | `panels.ts`: `profilePanel` |
| the shelf of bound books and its cloth colours | `panels.ts`: `shelfPanel`; `logic.ts`: `clothOf` |
| the rule for long dates (over 16 characters are set as a note) | `logic.ts`: `isLongDate`, `dateText` |
| the timeline stylesheet: palette, type, rules, markers, the docked line | `library.css`, every rule scoped under `.gl` |
| the catalogue, the portraits and their credits | copied by `import-ecclesia.mjs` and `import-art.mjs`; licences re-checked |

New for the Library, because Ecclesia has no equivalent: the page for a single work (Ecclesia opens its reader there); the discipline and
language filters and the search; the picture following the scroll; entries and works from seven other applications; addresses for every
state; the record of what kind of picture each picture is.

## Records migrated

| | Count |
| --- | --- |
| Timeline entries from Ecclesia | 149 of 149 |
| Timeline entries added from the other applications | 41 |
| Entries by kind | 139 authors, 35 texts, 9 councils, 7 traditions |
| Works from Ecclesia | 1,031 of 1,031 |
| Works in all, after joining the same work across applications | 1,413 |
| Works readable in an application | 944 |
| Works shown as historical reference | 469 |
| Pictures from Ecclesia | 102 of 102 (101 portraits and the head picture) |
| Introductions kept from Ecclesia or written and checked for the Library | 187 of 190 entries |

## Destinations verified

Every application's address answered on 2026-12-05. One work at each kind of address was opened in a browser the same day and showed the
work named:

| Application | Works linked | Opens | Opened and seen |
| --- | --- | --- | --- |
| GoLearn Ecclesia | 551 | the work's shelf | `#great-library/augustine/works`: Augustine's works |
| The Western Canon | 287 | the work | `#/work/augustine-confessions-en`: Confessions, trans. Pilkington |
| The Western Canon in the original | 280 | the work | `#/work/iliad-grc`: Ἰλιάς, Monro/Allen |
| Vetus | 124 | the book, chapter 1 | `#/read/PsLxx/1`: Ψαλμοί 1; `#/read/GenVulg/1`: Genesis 1 |
| Biblia | 66 | the book, chapter 1 | `#/read/John/1`: Κατὰ Ἰωάννην 1 |
| Слово | 33 | the application | the front page answered |
| Lisān | 14 | the application | the front page answered |
| Euclid's Elements | 1 | the application (one work) | the front page answered |

No App Store listing, bundle identifier or release date is recorded for any application; none is shown.

## Changed files

Changed:

| File | Change |
| --- | --- |
| `packages/goreview/app/app.ts` | the `library` route; a screen may take changes of address within itself (`handParams`); the Library draws its own heading |
| `packages/goreview/app/screens/view.ts` | `View.onParams` |
| `packages/goreview/app/screens/review.ts` | the tile on the home |
| `packages/goreview/app/styles.css` | the tile; the dark palette on the Library's routes |
| `packages/goreview/app/vite.config.ts` | pictures other than the head picture kept out of the precache; the extension build's swap (`withoutLibrary`) |
| `packages/goreview/app/public/sw.js` | pictures cached as they are seen, in their own capped cache |
| `THIRD-PARTY-NOTICES.md` | a section crediting every picture (written by the build script) |
| `test/goreview-app/pwa.test.ts` | the worker's third kind of cache write is asserted for what it is |
| `test/goreview-app/extension-build.test.ts` | the built extension page carries nothing of the Library |

Added:

| Path | What |
| --- | --- |
| `packages/goreview/app/library/` | the screen (11 TypeScript files, `library.css`), the generated `art-index.ts`, `data/` (2 files), `art/` (102 pictures, 11.8 MB), the development preview page |
| `packages/goreview/app/screens/library.ts` | the route's door |
| `packages/goreview/library-sources/` | the sources of the catalogue (11 files, 2.9 MB) |
| `scripts/great-library/` | `import-ecclesia.mjs`, `import-apps.mjs`, `import-art.mjs`, `build.mjs` |
| `test/goreview-app/great-library*.test.ts` | four test files |
| `docs/great-library/` | README, SOURCES, LIMITATIONS, ECCLESIA-MIGRATION and this report |

Nothing outside this repository was changed. Ecclesia's source, its published site and the texts repository were read only.

## Test results

On this branch, 2026-12-05:

| Check | Result |
| --- | --- |
| `npx tsc -b` | clean |
| `node scripts/great-library/build.mjs --check` | the data files are current with their sources |
| the four Great Library test files | 46 tests, all pass |
| all of `test/goreview-app` with the rights, accessibility, conformance, offline and bundle audits | 103 files pass: 1,041 tests pass, 19 skipped (the rights audit of two extension folders that are not built in this worktree, `dist-store` and `dist-web`, and one design snapshot) |
| web build | built; the Library's screen, catalogue and shelves are three chunks outside the main script; 102 pictures emitted |
| review build | built in developer mode (a release build needs a committed tree) and passed `verifyReleaseArtifact`; the worker precaches the screen, the catalogue, the shelves and one picture |
| extension build | built; no Library file, code, style or picture in it |
| rights audit on the web build | pass: every picture named in the notices; 618 text files compared against the retired corpus and the 156 catalogued titles and authors, nothing unexplained |
| browser, 1280×800 and 375×812 | the list in README.md, all seen working; no console errors |

Two things found by the checks and put right before this report: the extension build at first still bundled the Library (the bundler did
not fold a flag across modules), now prevented by swapping the modules in the build; and the pictures were first indexed with
`import.meta.glob`, which GoReview's import audit forbids, now a generated index.

## Decisions taken that the owner may wish to change

1. **Left out of the browser extension.** About 12 MB of pictures; the extension was only just relieved of its dictionaries.
2. **Behind the account on the hosted GoReview**, like every other screen. Nothing in the Library needs the account.
3. **A work's page is a third screen**, sliding in beside the shelf, not a modal. Ecclesia has no work page to copy (it opens its reader).
4. **The picture follows the scroll**, and an entry with no picture stands before the Library's own (Rembrandt's Moses), with a line on its
   page saying so. 89 entries have no picture yet.
5. **A tenth discipline**, "Grammar and Language", for the Arabic grammarians.
6. **A swipe in either horizontal direction steps back.**
7. **The whole timeline is drawn at once**; long shelves come sixty at a time.
8. **The catalogue is available offline** in the installable app (1.6 MB precached); pictures are kept once seen.

## Limitations

In [LIMITATIONS.md](LIMITATIONS.md). The ones that matter most: not tested on the installed iPhone app or with a screen reader; Ecclesia,
Слово and Lisān have no address for a single work; no App Store links; 89 entries have no picture; introductions were checked against
Wikipedia only.

## Pictures from Wikimedia Commons (added 2026-12-07)

The owner said yes to both questions this report ended with (land it; add pictures). The branch was rebased on master and 69 of the 89
entries without a picture were given one from Wikimedia Commons, by the same rule as Ecclesia's: Commons' own licence record for the file,
read on the day, and only public domain, CC0, CC BY or CC BY-SA.

| | |
| --- | --- |
| Pictures now | 171 (102 from Ecclesia, 69 chosen on Commons); `art/` is 21.4 MB (was 11.8 MB) |
| Licences of the 69 | 53 public domain, 3 CC0 1.0, 13 CC BY-SA (ten 4.0, two 3.0, one 2.0) |
| Entries still without a picture | 20, named in SOURCES.md with the reason |
| New files | `packages/goreview/library-sources/commons-pictures.json` (the hand-written list), `scripts/great-library/import-commons-art.mjs`, `scripts/great-library/commons.mjs` (the Commons check, now shared with `import-art.mjs`) |
| Checked | every picture looked at after import; a new test holds the list, the records and the catalogue together; the figures in this report above this section are those of 2026-12-05 and were not rewritten |

The pictures were made no wider or taller than 1,280 px (Ecclesia's are 1,500 px) to keep the added weight down. They are fetched one at a
time as the timeline shows them, as before; nothing more is precached. The extension still carries none of it.

## Deployment status

**Not deployed.** The owner said yes to landing it on 2026-12-07. The work is on the branch `feat/great-library` (two commits on master
`0c702b995`), pushed for the release manager to land. Until the release manager does so it is not on `master`, not on the hosted GoReview and
not in an iPhone build. It is not in the extension by design.

Landing it changes `packages/goreview/**`, so the hosted review page and the next iPhone build would carry it. Both go through the release
manager and need the owner's yes.
