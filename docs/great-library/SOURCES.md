# The Great Library: sources

Every record of the catalogue is copied from an application's own catalogue or was checked by hand against a named page. The files are under
`packages/goreview/library-sources/`; each begins with an `about` line saying what it is.

## Records

| File | What it is | How it is made |
| --- | --- | --- |
| `ecclesia.json` | GoLearn Ecclesia's timeline and works: 149 entries, 1,031 works, with Ecclesia's own dates, introductions, editions and rights lines | `import-ecclesia.mjs`, from the Ecclesia source at commit `a9186805` (2026-11-11). Read only; nothing in Ecclesia is changed |
| `apps/biblia.json` | Biblia's books (66) | `import-apps.mjs`, from the application's source on this machine |
| `apps/vetus.json` | Vetus's books: the Septuagint and the Vulgate (124) | `import-apps.mjs` |
| `apps/euclid.json` | Euclid's Elements (1) | `import-apps.mjs` |
| `apps/westerncanon.json` | The Western Canon's works in both editions (287 in English, 280 in the original), with the rights statement the application records for each | `import-apps.mjs` |
| `apps/slovo.json` | Слово's works (33) | `import-apps.mjs` |
| `apps/lisan.json` | Lisān's works (14): titles only, from its corpus manifest | `import-apps.mjs` |
| `entities.json` | The 41 entries Ecclesia does not have (authors and collections of the other applications), and the name in its own script for three Ecclesia already has | written and reviewed by hand; dates and introductions checked on the page named in each record's `source` on 2026-12-05 |
| `introductions.json` | Introductions for 123 of Ecclesia's entries whose own record has none | written for the Library from the page named in each record's `source`, read 2026-12-05, reviewed by hand |
| `ecosystem.json` | Everything decided by hand: the seven periods, the languages, the applications and their checked addresses, which author of one application is which entry, the disciplines | written by hand |
| `commons-pictures.json` | The 69 pictures chosen on Wikimedia Commons for entries Ecclesia has no picture for: the file, what it shows, its credit line, its kind and the point kept in view | written and reviewed by hand, 2026-12-07; every picture was looked at after it was fetched |
| `images.json` | The pictures, each with the licence Commons records | `import-art.mjs` (Ecclesia's) and `import-commons-art.mjs` (the list above) |

The pages named as `source` in `entities.json` and `introductions.json` are all articles of the English Wikipedia (167 pages). An introduction
states only what its page states; where the page gives a different date from the one shown, the difference is recorded (`dateNote`) and listed
in [LIMITATIONS.md](LIMITATIONS.md). The date shown is always the application's own.

## Applications and their addresses

Each address answered on 2026-12-05. An address for a single work is built from the application's own id for that work; a sample of each
kind was opened in a browser the same day (REPORT.md).

| Application | Address | A work's address |
| --- | --- | --- |
| GoLearn Ecclesia | `https://rookie2401.github.io/` | the shelf the work stands on: `#great-library/<entry>/works` (Ecclesia has no address for one work) |
| Biblia | `https://rookie2401.github.io/biblia/` | `#/read/<book>/1` |
| Vetus | `https://rookie2401.github.io/vetus/` | `#/read/<book>/1` |
| Euclid's Elements | `https://rookie2401.github.io/euclid-elements/` | the application (it is one work) |
| The Western Canon | `https://rookie2401.github.io/westerncanon/` | `#/work/<work>` |
| The Western Canon in the original | `https://rookie2401.github.io/westerncanon/original/` | `#/work/<work>` |
| Слово | `https://rookie2401.github.io/slovo/` | the application only |
| Lisān | `https://rookie2401.github.io/lisan/` | the application only |

No App Store page is recorded for any of them, so none is shown. No bundle identifier, App Store id or release date appears anywhere in the
catalogue.

## Pictures

171 pictures. Every one is a file of Wikimedia Commons, and for each the import asked Commons for the file's own licence record and refused
anything but public domain, CC0, CC BY or CC BY-SA; nothing was taken on a credit line's word. As recorded: 133 public domain, 23 CC0 1.0,
10 CC BY-SA 4.0, 3 CC BY-SA 3.0, 1 CC BY-SA 2.0, 1 CC BY 4.0.

- **102 from Ecclesia** (`origin: "ecclesia"`, checked 2026-12-05): its 101 portraits and its timeline's head picture (Rembrandt, *Moses with
  the Ten Commandments*, 1659). `import-art.mjs`. 80 public domain, 20 CC0 1.0, 1 CC BY-SA 3.0, 1 CC BY 4.0.
- **69 chosen on Commons for the Library** (`origin: "commons"`, checked 2026-12-07), for entries Ecclesia has no picture for.
  `import-commons-art.mjs`, from the hand-written list `commons-pictures.json`. 53 public domain, 3 CC0 1.0, 10 CC BY-SA 4.0, 2 CC BY-SA 3.0,
  1 CC BY-SA 2.0. See "The pictures chosen on Commons" below.

Each record in `images.json` keeps the Commons page, the credit, the licence and its address, the artist and date as Commons gives them, the
day it was checked, the size, and the point kept in view when the picture is cropped. Each picture is named, with its credit and licence, in
`THIRD-PARTY-NOTICES.md` (the section "The Great Library: pictures", written by `build.mjs`), which travels with every build.

What kind of picture each of Ecclesia's is, is worked out from dates: the years the picture is dated to against the years of the person it
shows. 18 are portraits from the sitter's lifetime, 47 are later portraits, 6 are from manuscripts, 11 are photographs, and 20 are filed only
as "artwork" because the credit does not settle it; for those nothing is claimed. The kind of each picture chosen on Commons is stated by hand
in the list (below). The screen says "A later portrait, not made from life" beside the credit
of a later portrait.

No picture was generated by a machine, and none was edited beyond resizing (Ecclesia's no wider or taller than 1,500 px, the others 1,280 px)
and conversion to WebP.

### The pictures chosen on Commons

How each was chosen (2026-12-07): the lead picture of the entry's English Wikipedia article was taken as the first candidate, and Commons was
searched where that gave nothing or gave something unsuitable. A candidate was dropped when it did not show the entry itself (a navigation
picture, a portrait of Athanasius for the anonymous Athanasian Creed), when it was too small to show, when it was a recent work whose own
copyright is not settled by the photograph's licence (a modern statue of al-Mutanabbī, a modern bust of Ibn Khaldūn, a 1909 illustration by an
artist who died in 1966, drawings of 1961, a postage stamp of 1968), when it had been coloured or altered by its uploader, or when a third
party disputes the photograph (the Chandos portrait of Shakespeare; the engraving of the First Folio is shown). Every picture taken was then
looked at, and three credit lines were corrected from what the title pages themselves read (the 1646 second impression of the London
confession, the Edinburgh reprint of the Westminster Confession, the Schøyen Collection's caption of its Targum).

What they are: 22 manuscript leaves and miniatures, 11 title pages of first or early printings, 14 later portraits (ancient busts made
centuries after their subject, later paintings and engravings, two imagined portraits by Kahlil Gibran), 2 portraits from the sitter's
lifetime (Newton by Kneller, Dostoevsky by Perov), 1 photograph (Tolstoy, 1908) and 19 filed as "artwork": ancient busts whose date against
the sitter's life the record does not settle, and paintings and frescoes of councils and events. A bust or relief whose identification is
uncertain says so in its credit ("perhaps of Hesiod", "perhaps Plutarch", "thought to show Polybius", "a figure thought to be al-Ḥarīrī").
A picture that is not of the entry itself says what it is: the Athanasian Creed has a 13th-century diagram of the Trinity; al-Jāḥiẓ has a
manuscript of a book ascribed to him; al-Mutanabbī and Ibn Mālik have manuscripts of commentaries on their works; Second Clement has a leaf
of the Codex Alexandrinus, which holds both letters of Clement.

The 14 pictures under a CC BY-SA licence are photographs of ancient sculpture and of one fresco and one title page; each credit names the
photographer and says the picture was resized.

20 entries still have no picture and are shown before the Library's head picture: the Epistle of Barnabas, the Shepherd of Hermas, the Epistle
to Diognetus, the Apostolic Tradition, the four pseudonymous collections (Pseudo-Clement, Pseudo-Ignatius, Pseudo-Pionius, Pseudo-Polycarp),
the Harris Fragments, the Niceno-Constantinopolitan Creed, the Muʿallaqāt, Ibn Ṭufayl, Ibn Ājurrūm, the Thirty-Nine Articles, the Second
Helvetic Confession, the Formula of Concord, William Gurnall, the Second London Baptist Confession, the Baptist Orthodox Creed and Kāmil
Kīlānī. For each, Commons had no picture of the entry itself that passed the checks above (LIMITATIONS.md).
