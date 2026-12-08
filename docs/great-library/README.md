# The Great Library

*The great works of civilization, united through language.*

The Great Library is a screen of GoReview: a timeline of authors, texts, councils and textual traditions, each leading to its shelf of works
and, where one exists, to the dedicated GoLearn application in which a work can be read. It is a catalogue, not a reader. It takes over from
GoLearn Ecclesia's timeline as the way a reader finds a work; Ecclesia stays as one of the applications it leads to
([ECCLESIA-MIGRATION.md](ECCLESIA-MIGRATION.md)).

| | |
| --- | --- |
| Where it is | `#/library` in GoReview on the web and in the GoReview app; a tile of its own on the GoReview home |
| Where it is not | the copy of GoReview inside the browser extension (see "Builds") |
| What it shows | seven entries: the works built into their own standalone application (see "What is shown") |
| What it keeps | the whole catalogue: 190 entries, 1,413 works (944 readable in an application), 171 pictures, 8 applications |
| What it does not hold | any text of a work, any account, vocabulary, analyser or review schedule of its own |

Other documents: [SOURCES.md](SOURCES.md) (where every record and picture came from), [LIMITATIONS.md](LIMITATIONS.md) (what is not done, and
every place a source disagrees with a date shown), [ECCLESIA-MIGRATION.md](ECCLESIA-MIGRATION.md), [REPORT.md](REPORT.md) (the implementation
report).

## What is shown

The owner, 2026-12-07: the Library shows only works that have already been built into their own standalone application, like Biblia; other
works and applications to come are left out; what is shown is limited without deleting the underlying catalogue data. Seven entries today:

| Entry | Its application | Address |
| --- | --- | --- |
| Biblia (the Bible in the original languages) | Biblia | https://rookie2401.github.io/biblia/ |
| Bible in Spanish (Reina-Valera 1909) | Bible in Spanish | https://rookie2401.github.io/biblia-spanish/ |
| Bible in Hindi (Indian Revised Version 2019) | Bible in Hindi | https://rookie2401.github.io/biblia-hindi/ |
| Bible in German (Schlachter 1951) | Bible in German | https://rookie2401.github.io/biblia-german/ |
| Bible in Thai (Biblica Open Thai Common Version 2025) | Bible in Thai | https://rookie2401.github.io/biblia-thai/ |
| Euclid's Elements | Euclid's Elements | https://rookie2401.github.io/euclid-elements/ |
| Homer (Iliad, Odyssey, Homeric Hymns) | Homer | none recorded: named, not linked |

- `packages/goreview/library-sources/shown.json` is the list, written by hand, with the applications the whole catalogue does not have.
  To show another work, its standalone application must exist first; then add its application and its entry there and run the build.
- `scripts/great-library/build.mjs` still writes the whole catalogue (`data/gl-catalogue.json`, `data/gl-shelves.json`, unchanged by this)
  and now also what is shown (`data/gl-shown.json`, 28 KB, and `data/gl-shown-shelves.json`, 239 KB). The application reads the second pair
  only (`data.ts`); the first pair is kept in the repository and is in no build.
- An entry is made of the catalogue's own records wherever it has them (Homer is the catalogue's Homer; Biblia's books are the Masoretic
  Text's and the Greek New Testament's; the Elements is the catalogue's work). A work stands on a shown shelf only when its application
  holds it, and every link is to that application alone: the Western Canon's and Ecclesia's addresses for the same works are not shown.
- The books of the four translations are copied from each edition's own published site (`scripts/great-library/import-bible-editions.mjs`
  → `library-sources/apps/biblia-<name>.json`), with the title, copyright line and licence of its text. The year shown is the year in
  the edition's own title or copyright line.
- An address is linked only if it answered on the day recorded (all six did on 2026-12-07; `#/read/Gen/1` opened Genesis 1 in the Spanish
  edition and `#/read/Rev/1` Revelation 1 in the Thai). **No App Store page is recorded for any of the seven, so none is shown.**
- **Homer has no recorded public address** (built on the branch `feat/homer-reader-2026-12-05`, not on master, with no published site and
  no TestFlight build on that day). Its entry names the application and its works and gives no link; a work of its shelf is `held`, a
  third state beside `readable` and `reference`. When an address exists and has answered, record it in `shown.json` and the works become
  readable. The Homeric Hymns are named from the application's own README; nothing else about them is asserted.
- The pictures are unchanged: all 171 are still in the build's picture index (`art-index.ts`), so the names the hosted GoReview serves them
  under stay as they are. Four are used by what is shown (the Library's own, Homer, Euclid, the Leningrad Codex for Biblia); the four
  translations have none and stand before the Library's own, which the page says.
- The screen is the same screen (timeline, head, filters, an entry's page, its shelf, a work). A new kind of entry, `bible`, has its own
  words ("About this Bible", "Back to the Bible"); an entry may carry its own small label; a work may say the language it is held in.

## How it is put together

```
packages/goreview/library-sources/     the sources of the catalogue (copied from the applications, or reviewed by hand)
scripts/great-library/                 import-ecclesia.mjs, import-apps.mjs, import-bible-editions.mjs, import-art.mjs, build.mjs
packages/goreview/app/library/
  data/gl-shown.json                   what the application reads: the timeline of the entries shown (28 KB)
  data/gl-shown-shelves.json           their works, editions and destinations (239 KB), fetched after the timeline
  data/gl-catalogue.json               the whole catalogue's timeline (279 KB): kept, built and checked; in no build
  data/gl-shelves.json                 the whole catalogue's works (1.4 MB): kept, built and checked; in no build
  art/gl-<entry>.webp                  the pictures (21.4 MB), each fetched when its entry comes into view
  model.ts                             the records: Entity, Work, Edition, Destination, Application, LibraryImage, Period
  logic.ts                             routes, filters, the words for a record (touches no page)
  data.ts                              loads the two data files and resolves picture addresses
  index.ts                             the screen: timeline, camera, filters, the three inner screens
  panels.ts                            an entry's page, its shelf, a work's page
  artwork.ts                           the background: cross-fade, preloading, no flash
  menu.ts                              the age menu and the two filter menus
  glyphs.ts, frames.ts                 drawn marks; animation frames
  library.css                          the Library's stylesheet (Ecclesia's timeline, ported)
  tile.ts                              the tile on the GoReview home
  absent.ts                            what the extension build puts in place of the tile and the screen
  preview.html, preview.ts             a development page (no build includes it)
packages/goreview/app/screens/library.ts   the route's door in the shell
docs/great-library/                    these documents
test/goreview-app/great-library*.test.ts   the tests
```

### The records

Six kinds of record are kept apart and joined by id (`model.ts`): an **entity** is a row of the timeline (an author, a text that stands on its
own, a council or other event, a textual tradition); a **work** stands on an entity's shelf; an **edition** is one text of a work with its
printed source and rights line; an **application** is a dedicated reading application with the address that was checked; an **image** is a
picture with its source, credit, licence and what kind of picture it is; a **period** is a cap of the timeline and nothing more.

A work has a **destination** for each application that holds it. A destination says what its address opens: the work itself, the shelf the
work stands on, or only the application's front page. A work with no destination is a *historical reference* and is never offered as something
to read.

### The rules the build holds to

`scripts/great-library/build.mjs` writes the two data files and the pictures' block of `THIRD-PARTY-NOTICES.md`. Nothing is typed into the
application.

- A work is readable only when an application's own catalogue names it, and every address is built from that application's own id for it.
- A date is the source's text, shown as written ("c. 354–430", "anonymous homily, c. 120–160"). The year beside it only orders the timeline
  and is never shown as if exact. Each entity records how sure the date is (`certainty`) and what the year is the year of (`basis`).
- The same person or work in two applications is joined only where `ecosystem.json` says so. Nothing is matched by guessing.
- A picture is taken only with a licence that Wikimedia Commons itself records for the file as public domain, CC0, CC BY or CC BY-SA, read on
  a stated day. No picture is machine-generated.

`node scripts/great-library/build.mjs --check` writes nothing and fails if the files on disk are not what the sources give; the tests run it.

### The screen

The route is `#/library`, `#/library/<entry>`, `#/library/<entry>/works`, `#/library/<entry>/works/<work>`. The shell draws the Library once
and hands it every later address (`View.onParams` in `screens/view.ts`, `handParams` in `app.ts`), so moving between the timeline, an entry,
its shelf and a work never draws the screen again: the timeline stays where it was underneath.

- **The timeline.** One row per entity in order of time, under seven ages. The marker says what a row is (a round dot for an author, a diamond
  for a council or event, a small page for a text, a ringed dot for a tradition), a drawn mark stands beside the name of everything but an
  author (a temple, a scroll, a row of books), and the kind is in the name a screen reader hears. Nothing rests on colour alone.
- **The background.** The row at the middle of the page chooses the picture. A new picture is shown only once it has loaded, over the old one,
  which then fades; a picture that fails leaves the old one in place. The pictures of the next two entries and the previous one are fetched
  ahead. An entry with no picture stands before the Library's own picture, never before somebody else's portrait.
- **Opening an entry.** The timeline zooms on the name that was pressed and the name travels to become the page's heading (Ecclesia's
  transition, ported). The shelf and the work's page slide in beside it. Back is one step at a time: the browser's Back, the Escape or Left
  key, a swipe, or the link at the head of each screen. Returning restores the timeline's scroll position, the selected row, the picture, the
  filters, and on a shelf how far it had been opened and scrolled.
- **Filters.** Discipline and language menus and a search change what stands on the line itself; an age with nothing to show is not shown.
- **Reduced motion.** Every transition is inside `prefers-reduced-motion: no-preference`; with reduced motion, or in a browser without the
  Web Animations API, every change is made at once.

### Builds

| Build | The Library |
| --- | --- |
| web (`vite build -c packages/goreview/app/vite.config.ts`) | included; the screen, the catalogue and the shelves are separate chunks fetched on first use |
| review (`--mode review`: the installable web app and the native wrappers) | included; the service worker precaches the screen, catalogue and shelves and the one picture of the home tile; the other pictures are cached as they are seen (`goreview-library-art-v1`, 400 entries at most) |
| extension (`--mode extension`) | left out: the build swaps `library/tile.ts` and `library/index.ts` for `library/absent.ts` (`withoutLibrary` in `vite.config.ts`), so no Library code, stylesheet, data or picture is bundled |

## Doing things

Rebuild the catalogue after changing a source file:

```
node scripts/great-library/build.mjs
```

Refresh the copies of the applications' catalogues (each script reads another repository on this machine and changes nothing there):

```
node scripts/great-library/import-ecclesia.mjs --ecclesia <folder of the Ecclesia source>
node scripts/great-library/import-apps.mjs
node scripts/great-library/import-art.mjs --ecclesia <folder of the Ecclesia source>
node scripts/great-library/build.mjs
```

Look at the screen without an account: start GoReview's development server and open the preview page.

```
npx vite -c packages/goreview/app/vite.config.ts
```

then `http://localhost:5198/library/preview.html`.

## Testing

Automated (`npx vitest run test/goreview-app/great-library`, 46 tests, and one more in `extension-build.test.ts`):

- `great-library-catalogue.test.ts`: the data files are current with their sources; ids, order of time, periods; a date with "c." or a
  century is never filed as exact; every readable work has a destination under its application's checked address; no App Store page that
  was not found; no familiarity or difficulty score; every picture has a source page, credit, allowed licence, kind and a line in
  `THIRD-PARTY-NOTICES.md`.
- `great-library-css.test.ts`: the house rules of the accessibility audit applied to `library.css` (relative font sizes, motion only inside
  `no-preference`, the focus ring kept, every rule scoped to the Library, the page lock on the body).
- `great-library-shown.test.ts`: what the application reads is exactly the seven entries, each with its own application; a work is
  linked only to that application, at an address under the one checked; no App Store page; Homer named and never linked; every book of a
  translation from that edition's own list; the whole catalogue still beside it; and the screen as a reader meets the seven.
- `great-library.test.ts` (driven with the whole catalogue, which is where the long shelves, councils and references are): routes, filters and wording; the home tile; the route in the shell; the timeline; the whole journey to a work and
  back with focus and state restored; addresses opened directly and addresses that cannot be shown; a reference work offers no way to read;
  the Scripture cards; no reader, form or score of the Library's own.
- `great-library-extension.test.ts` and `extension-build.test.ts`: the stand-in, and that the built extension page carries nothing of the
  Library.

By hand in a browser (jsdom has no layout and no animation), last done 2026-12-05 at 1280×800 and 375×812 on the preview page:

1. The age caps pin under the top bar and the line runs through the dots; no sideways scrolling on a phone.
2. Scrolling changes the picture without a flash; an entry without a picture shows the Library's own.
3. Pressing an author zooms to the page; "Explore the works" slides to the shelf; a work slides in; Escape three times returns to the same
   scroll position with focus on the row; the browser's history length is unchanged by the round trip.
4. The top bar stays at the top while an entry is open.
5. A Scripture card opens its books directly; stepping back lands on the tradition's row.
6. The age menu jumps to an age; the discipline filter and the search change the line; "zzzz" shows the no-matches line.
7. Addresses opened directly: an author, a shelf, a work.
8. Each kind of destination opens the right place on the live sites (see REPORT.md).

Not yet done by hand: the installed iPhone app, a screen reader, and the reduced-motion setting of a real device (LIMITATIONS.md).
