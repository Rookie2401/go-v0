# The Great Library and GoLearn Ecclesia: migration assessment

As of 2026-12-05. Nothing of Ecclesia was deleted, moved or changed by this work. Ecclesia's source was read; that is all.

## In short

The Great Library takes over one of the things Ecclesia does: finding a work on a timeline of authors. It does not take over the other,
which is being the place where 551 of those works are read. Ecclesia is therefore still needed, as a dedicated reading application that the
Library leads to. **No part of Ecclesia can be retired yet**, and its acquired texts must be kept whatever is decided about its front page.

## What was carried over

| From Ecclesia | In the Great Library |
| --- | --- |
| The timeline: 149 entries with their dates, eras and order | all 149, unchanged, joined by 41 entries from the other applications |
| The works: 1,031 records with titles, dates, descriptions, editions, rights lines and status | all 1,031; 551 are linked back to Ecclesia's shelf as the place to read them |
| The portraits: 101, and the head picture | all 102, each licence checked again at Wikimedia Commons |
| Holy Scripture at the head of the timeline | kept; five traditions (the Greek New Testament now has a card, since Biblia holds it) |
| The look: espresso ground, ivory and antique gold, EB Garamond, fine rules, the dimmed picture behind the page | ported from Ecclesia's stylesheet |
| The zoom from a name on the timeline to the author's page, with the name travelling to become the heading | ported from `components/library.tsx` (see REPORT.md for the list) |
| The docked line and date beside an open entry; the shelf as bound books; the age menu | ported |
| Introductions | Ecclesia's own where it has one; 123 written for the Library where Ecclesia's record said only which section the entry is listed in |

## What is different

- The picture behind the timeline follows the row at the middle of the page as it scrolls (Ecclesia's follows the pointer).
- A work has a page of its own inside the Library (in Ecclesia, pressing a work opens the reader). The page says where the work can be read
  and under what edition and rights line, or that it is a historical reference.
- The timeline can be filtered by discipline and language, and searched.
- Seven ages across all of history replace Ecclesia's church-historical eras as the caps of the timeline; Ecclesia's era for an author is
  kept as the small label over the name.
- Every address inside the Library can be opened directly and is restored by the browser's Back.

## What Ecclesia has that the Library does not, and should not

The brief rules these out of the Library, and they are the reason Ecclesia continues:

- **The reader and the texts themselves.** The acquired library (over a thousand catalogued works, 561 of them with text, and 165 books of
  Scripture in several traditions) lives in Ecclesia's source and in the published texts repository. None of it is copied into GoReview.
- **Language help inside the reader** (the four-language integration and its bridge to GoLearn).
- **The Language Academy** (four courses on one engine).
- **The rights record of every edition** as the Orthotext protocol keeps it. The Library shows the rights line of an edition; the record of
  how each text was acquired and cleared stays with Ecclesia.

## Parity, feature by feature

| A reader could, on Ecclesia's timeline | In the Great Library | Parity |
| --- | --- | --- |
| see every author, text and council in order of time | yes, plus 41 more entries | yes |
| open an author's page with portrait, dates and introduction | yes | yes |
| open the author's shelf of works | yes | yes |
| see which works have text and which are bibliography only | yes ("Historical reference"; a switch shows only what can be read) | yes |
| open a work and read it | the work's page leads to Ecclesia's shelf, where the work is one more press away | **partial**: one step longer, because Ecclesia has no address for a single work |
| open a book of Scripture from the head of the timeline | the card opens the tradition's books; a book leads to Biblia or Vetus at chapter 1, and to Ecclesia's shelf | yes |
| come back to the same place on the timeline | yes | yes |

## What would have to be true before anything is retired

1. **Ecclesia gets an address for a single work** (and for a place within one). Then the Library's 551 destinations can open the work itself,
   and the one partial row above closes. This is a change in Ecclesia, not here.
2. **The owner uses the Library on the phone and the web** and confirms it does what Ecclesia's timeline did. The native app has not been
   tested (LIMITATIONS.md).
3. **Ecclesia's source has a second home.** At present the only copy of the source is one repository on one machine with no remote. That is a
   risk to the acquired texts whatever happens to the front page, and it should be settled before anything about Ecclesia is changed.

## What may be retired later, and what may not

After the three conditions above, and only on the owner's decision:

- **May be retired:** Ecclesia's own timeline as its front page. Ecclesia could then open at its reader or redirect its timeline addresses
  to the Library. The addresses `#great-library/<entry>/works` must keep working, or the Library's destinations must change first.
- **Must be kept:** Ecclesia's reader; every acquired text and its rights record; the texts repository; the Scripture editions; the language
  integration and the Academy; the import scripts and the Orthotext protocol documents; the published site, for as long as the Library links
  to it.
- **Not decided here:** whether Ecclesia's texts should one day be served by a different dedicated reader. That would be a new application,
  not part of GoReview (the brief forbids a second universal reader inside GoReview).

## Keeping the two in step

The Library holds a copy of Ecclesia's catalogue taken at Ecclesia's commit `a9186805`. After a text is added to Ecclesia:

```
node scripts/great-library/import-ecclesia.mjs --ecclesia <folder of the Ecclesia source>
node scripts/great-library/import-art.mjs --ecclesia <folder of the Ecclesia source>
node scripts/great-library/build.mjs
```

then the tests, and a rebuild of GoReview through the release manager.
