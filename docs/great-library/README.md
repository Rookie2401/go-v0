Current requirement: standalone readers only. See [the prepared change and Homer release blocker](STANDALONE-READERS.md). The timeline documentation below is historical and no longer describes the mounted Library screen.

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
| What it holds | 190 entries, 1,413 works (944 readable in an application), 171 pictures, 8 applications |
| What it does not hold | any text of a work, any account, vocabulary, analyser or review schedule of its own |

Other documents: [SOURCES.md](SOURCES.md) (where every record and picture came from), [LIMITATIONS.md](LIMITATIONS.md) (what is not done, and
every place a source disagrees with a date shown), [ECCLESIA-MIGRATION.md](ECCLESIA-MIGRATION.md), [REPORT.md](REPORT.md) (the implementation
report).

## How it is put together

```
packages/goreview/library-sources/     the sources of the catalogue (copied from the applications, or reviewed by hand)
scripts/great-library/                 import-ecclesia.mjs, import-apps.mjs, import-art.mjs, build.mjs
packages/goreview/app/library/
  data/gl-catalogue.json               the timeline (279 KB): periods, languages, applications, pictures, entities
  data/gl-shelves.json                 every entity's works, editions and destinations (1.4 MB), fetched after the timeline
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
- `great-library.test.ts`: routes, filters and wording; the home tile; the route in the shell; the timeline; the whole journey to a work and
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
