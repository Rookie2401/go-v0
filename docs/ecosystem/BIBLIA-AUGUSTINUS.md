# Biblia — the Augustine edition (Augustinus)

Built 2026-12-08 on branch `feat/biblia-augustinus`. Not published, not pushed, not merged.

The fifth edition of Biblia and the first that is not a Bible: the same app, the same code and the same look over Augustine's
*Confessiones* and *De civitate Dei* in Latin. It is a new kind of edition beside the translation editions (BIBLIA-EDITIONS.md): an
**author edition**, the works of one author in the language they were written in, read from a verified corpus. Biblia itself and the four
translation editions are unchanged in behaviour by it. The edition is written so that another author can follow (Aristotle in Greek is
expected next): an author edition is a descriptor in `src/edition.ts` plus the works' attribution, over the general converter `src/author.ts`.

It replaces, when the owner publishes it, the first Augustine reader (`C:\Users\CJWal\dev\augustinus\app`, built without access to Biblia or
GoLearn), whose corpus it reads. That reader and its site are not touched by this branch.

## The text and its licence

The owner's corpus (`C:\Users\CJWal\dev\augustinus\corpus`, the output of the Orthotext pipeline; `gather/PROVENANCE.md` there is the record).

| | Confessiones | De civitate Dei |
|---|---|---|
| Print edition | ed. Pius Knöll, CSEL 33, 1896 | ed. Emanuel Hoffmann, CSEL 40.1–2, 1899–1900 |
| Digital source | `OpenGreekAndLatin/csel-dev`, `data/stoa0040/stoa001/stoa0040.stoa001.opp-lat1.xml` | same repository, `data/stoa0040/stoa003/stoa0040.stoa003.opp-lat3.xml` |
| Revision | commit `2813e3a52b4206df0324299e5110e5bd0d95cee4` | same |
| Licence | CC BY-SA 4.0 | CC BY-SA 4.0 |
| Extent | 13 books, 278 chapters, 453 numbered sections | 22 books, 662 chapters and 4 prefaces (books 1, 5, 6, 7), each one unnumbered section |

What the licence asks, and where the edition does it:

- attribution and source: the line under every chapter and on the library page names both editions, the digital source and the licence
  (linked); the Sources page (`#/sources`) gives per work the edition, the source file, the commit and the licence; `data/la/SOURCES.json`
  travels with the text files (edition, repository, file, commit, checksum, CTS URN, licence, changes);
- changes indicated: per work the corpus's own statement of changes (its `work.json`, word for word), then the reader's own
  (`AUGUSTINUS_READER_CHANGES`: sentence division and layout, no wording changed, not endorsed by the licensor);
- share-alike: the JSON files the build writes are offered under the same licence (said on the Sources page and in `SOURCES.json`).

Said plainly on the Sources page and in `SOURCES.json` (`AUGUSTINUS_FACTS`, every one taken from the corpus's own records): the text is
corrected OCR of the printed volumes and still contains OCR errors; the spelling is the print's (consonantal u, unassimilated prefixes); two
words in De civitate Dei 1.7 are supplied in ⟨ ⟩ where the scanned page is damaged; the division into sentences is the reader's and not part
of the edition; nothing has been reviewed by a Latinist.

The build holds the Sources page to the corpus: if a work's `work.json` names another repository, file, commit, checksum, licence or statement
of changes than `src/augustinus.ts`, the build stops and says which.

## Where the corpus must be

The corpus is **not copied into this repository**. Every build and dev serve reads it from the folder the environment variable
`BIBLIA_AUGUSTINUS_CORPUS` names, or, when that is unset, from `../augustinus/corpus` relative to the repository root (on the owner's machine:
`C:\Users\CJWal\dev\augustinus\corpus`). It needs `confessiones/work.json`, `de-civitate-dei/work.json` and the `book-NN.json` files they list.
When the folder is missing the build stops before anything is assembled, with a message that names the folder and the variable.

For tests that must run without the corpus (GitHub CI has none) a small excerpt of real corpus text is committed under
`test/biblia/fixtures/augustinus/` (Confessiones 1.1–1.2; De civitate Dei 1, the preface and chapters 1–7; CC BY-SA 4.0, with a README).
The tests that need the whole corpus are skipped where it is absent.

## How the works become Biblia's books (`src/author.ts`)

| Biblia | Augustine | |
|---|---|---|
| library, top level | the work | Confessions · Confessiones; The City of God · De civitate Dei |
| division | a part of the work, titled only by its book range | Confessiones: Libri I–XIII. De civitate Dei: Augustine's five parts, Libri I–V, VI–X, XI–XIV, XV–XVIII, XIX–XXII. No descriptive titles |
| book | one liber | ids `Conf01`…`Conf13`, `Civ01`…`Civ22`; "Confessions, Book 1" · "Confessiones · Liber I" |
| chapter | the caput | `#/read/Civ01/7` is De civitate Dei 1.7; shown as "Caput VII"; cited as "The City of God 1.7" |
| verse (the reading unit) | the **sentence** | cut at build time from each section by the Latin analyser's own segmenter and, in the Confessiones, at every full stop too (below); numbered 1..n within the chapter |

- **The sentence number is the reader's own.** It keeps the place (`?v=`, the saved place of each book), names the unit in an event's source
  (`biblia:Civ01.7.3`) and bounds the once-per-unit exposure event. It is not a citation and is never shown: not in the text, not in "Resume" or
  "Continue reading" (which name the chapter), not on the card.
- **Where a sentence ends** is the Latin analyser's own segmenter's decision, and for the Confessiones a second cut over it, the work's
  `sentenceCut: 'full-stop'` in `src/augustinus.ts` (`cutAtFullStops` in `src/author.ts`). The reason is the print: Knöll's Confessiones
  begin a sentence in lower case after a full stop ("… non est numerus. et laudare te uult homo …"), and the segmenter, written for texts
  that capitalise, does not end a sentence at a full stop before a lower-case word; alone it gave "sentences" of 66 words on average and
  up to 390. The cut: inside each sentence of the segmenter a new one begins after . ? ! (with the closing quotation marks or brackets that
  follow) when a space and a letter of either case follow; not after a single letter and a full stop (an initial, a stray "s." of the
  OCR), not after a Roman numeral in capitals or a digit, not inside ⟨ ⟩. It is made in the edition's converter, never in the analyser, so
  every other reader of Latin is unchanged. De civitate Dei does **not** take it: Hoffmann capitalises the beginning of a sentence, and a
  full stop before a lower-case word there is nearly always a comma misread by the OCR or a word broken at a line end (figures and samples
  under "Measured"). The option is per work for that reason.
- **What is shown** is what the edition numbers: in the Confessiones the section number, on the first sentence of each section (`s` in the
  data; 1, 2, 3 as the CSEL prints them, or I, II, III, or none, by the Settings choice); in De civitate Dei nothing. The card cites a word
  by the edition's reference: "Confessions 1.2.2", "The City of God 1.7", "The City of God 1.pr".
- **A new section begins a paragraph** (`p`).
- **A chapter's printed heading** (the capitulum of De civitate Dei) is the edition's text: it stands above the chapter as a Psalm title does
  in the other editions (`d`, the superscription), its words tappable. The Confessiones have none.
- **A book's preface** (chapter `pr` in the corpus) is shown at the top of chapter 1, under the label "Praefatio"; the chapter proper then
  begins under the label "Caput I", before its own heading. Both labels are the reader's (`h`): set in the interface's small capitals, not
  tappable, with the title "A label of Augustinus, not of the edition". The preface's sentences are units like any other (numbered first).
- **Lines of verse** that Augustine quotes stand on lines of their own in the corpus (696 line breaks). The unit that begins such a line is
  marked `l`, and the edition's stylesheet keeps the break (`white-space: pre-line`).
- **Nothing is dropped or altered.** Joining a section's units again, with one space between them (or the line break where the corpus has
  one), must give back the section's text character for character; otherwise the build stops (`sectionUnits`). The brief asked for "single
  spaces"; the corpus's line breaks made the second separator necessary. A stretch without a letter (the full stop the corpus leaves alone
  on a line after a quoted verse, 25 times) is not a unit: it stays with the sentence before it.
- **The supplied letters** of De civitate Dei 1.7 (`⟨ill⟩e`, `⟨V⟩isitabo`) are printed as the corpus has them. For the analyser alone the
  marks are taken out (`withoutMarks`), so the word is read whole (`ille`, `Visitabo`) and recorded as `lemma:la:ille:PRON`,
  `lemma:la:visito:VERB`; cut at the marks it would be read as "ill" + "e" and "V" + "isitabo".

The data files are Biblia's own shape (`data/la/<BookId>.json`, `canon.json`), with three optional fields on a unit that only an author
edition uses (`s`, `l`, `h` in `src/usfm.ts`) and one on a canon row (`cite`, the words before the chapter number in a citation).

## What is the same, what differs

The same code: the library, the reader, the GoLearn card (`createCardUI`), lookups (`parseSelection` with the sentence as context), the
events (SelectionLookedUp, one EncounterRecorded per unit read, ItemMarked, assistance), the levels from `GET /knowledge`, the account and
sign-in, the offline queue, the sync status, place-keeping, Settings, the service worker. The reading path is the translation editions'
(`editionWords`, `renderEditionVerse`), not a second one.

Differs, because of the text:

- the library tree and the chapter word (Caput) with Roman numerals for books and chapters;
- the masthead line "Sancti Aureli Augustini" (the title wording of the CSEL volumes) over the heading "Opera", and the subtitle;
- the words of the pages where Biblia's speak of a Bible (`edition.wording`): "sentence(s)" for "verse(s)", "Sections" / "Section numbers"
  in Settings, the name "Augustinus" in the bars, on the account screen and in "About Augustinus";
- the numbers in the text, as above;
- Latin joins the languages Biblia can read (`la`): the analyser is `src/adapters/la.ts`, the module the GoLearn extension loads for Latin
  pages. Its full word list (3 MB) is not waited for: the library and the text are shown as soon as their data is there, and the list
  loads meanwhile. Until it has arrived no word is looked up and no level is asked for, so that nothing is named and recorded from the
  analyser's seed list alone: a tap made earlier shows "Loading the Latin word list…" and opens its card when the list is in. A list that
  cannot be loaded is said on the page, and the reader goes on with the seed list (`BibliaDeps.analyserReady`, `src/latin.ts`);
- type: EB Garamond, the face Biblia already ships for Latin script, 22 px by default ("Latin text size" in Settings), justified and
  hyphenated like the German and Spanish editions; no font of its own. Its few style rules are in
  `editions/augustinus/edition-augustinus.css`, which only this build links;
- the print's own letters: EB Garamond carries localised forms for Latin (OpenType `locl`) that a browser applies to anything marked
  `lang="la"`, and they DRAW every u as v ("Magnvs es, domine, et lavdabilis valde", "Capvt I") although the text says u (seen in a real
  browser, 2026-12-08). That would change the wording the reader sees, so the edition's stylesheet turns the feature off wherever Latin
  stands (`:lang(la)`, `.la`: the reading text and its word buttons, headings, labels, the library's native names, the masthead, the
  header line, the Settings sample), as the GoLearn card's own stylesheet does for the same face. Biblia's `styles.css` is untouched;
- storage: everything the page keeps is under `augustinus/` (preferences `augustinus:<name>`); its worker's caches are `augustinus-shell-*`
  and `augustinus-data-*`. The first Augustine reader kept `augustinus.resume.*` keys and no caches, so the two do not collide.

What the recorder, the sync notice and the start-up tell the learner names this reader too ("Sign in to record what you read; until you do,
Augustinus is a reader only."): the name is passed in (`appName` in `src/repo.ts`, `src/syncStatus.ts`, `main.ts`) and is "Biblia" wherever
it is not given, so Biblia and the translation editions say what they always said. Not changed: the event's `readerId: 'biblia'`.

## GoLearn, the Repository, GoReview

- GoLearn: every Latin word is a button read by the la analyser; the language evidence is `{ languageId: 'la', basis: 'override' }` with no
  variety, as GoLearn records a Latin web page.
- Repository: the recorder enrols (or reuses) the learner's Latin enrolment the way the Hindi edition does its Hindi one
  (`src/repo.ts`: `languageId: 'la'`, script `Latn`, pack `pack:la`, version the analyser's). The service's `POST /enrolments` accepts any
  language and pack, so nothing in the Repository service had to change and no pack has to be installed first.
- GoReview: nothing changed there. It takes `languageId: 'la'` events from surface `biblia-reading` like any other.

## Build, test, measure

```
npm run biblia:dev-augustinus                                                               # serve (port 5199; --port to change)
BIBLIA_SERVICE_URL=https://go-v0.onrender.com npm run biblia:build-standalone-augustinus    # packages/biblia/dist-standalone-augustinus
npm run biblia:build-augustinus                                                             # packages/biblia/dist-augustinus, without the installable files
npx vitest run test/biblia/augustinus.test.ts
npm run biblia:measure-augustinus                                                           # the figures below, from the corpus
```

The build assembles its public folder in `packages/biblia/.edition-augustinus/` (git-ignored): `public/` without the original texts, its
manifest (from `edition.site`), its stylesheet, and `data/la/` (35 books, `canon.json`, `SOURCES.json`). Icons are Biblia's.

Only this build carries the Latin analyser and its word list: `main.ts` installs the analyser behind the build constant `__BIBLIA_LATIN__`
(`src/latin.ts`, `src/adapters.ts`) and lets the word list load in the background, so Biblia's own bundle and the translation editions'
contain none of it.

Sizes of `dist-standalone-augustinus`, built 2026-12-08: 10,408,543 bytes in 68 files.

| part | bytes | |
|---|---|---|
| `data/la/` | 2,805,252 | 35 books, `canon.json`, `SOURCES.json`; fetched a book at a time and kept once read |
| `assets/index-*.js` | 3,954,172 (1,159 kB gzipped) | the app, as in every edition (Biblia's own is 3,952,454) |
| `assets/latin-*.js` | 361,483 (106 kB gzipped) | the Latin analyser with its seed word list |
| `assets/lexicon-full-data-*.js`, `lexicon-ls-data-*.js`, `priors-data-*.js`, `lexicon-names-data-*.js` | 3,051,850 (987 kB gzipped) | the full Latin word list, loaded in the background after the page is shown |
| `assets/index-*.css`, `edition-augustinus.css` | 39,247 + 2,720 | Biblia's stylesheet, unchanged, and the edition's |
| fonts, icons, the rest | about 194,000 | Biblia's |

Everything outside `data/` is the shell, which the service worker precaches at install: about 7.6 MB (about 2.4 MB gzipped), against about 4.2 MB
for a translation edition. The difference is the Latin analyser and word list, which a learner reading offline needs.

Biblia's own build and the Spanish edition's, built before and after this work: every file identical except the app script (3,943,223 →
3,952,454 bytes: the author-edition code and this edition's descriptor, as each translation edition's descriptor is in every bundle) and the
hashes that follow from it; the stylesheet is byte-identical; neither contains any Latin analyser or word-list chunk.

## Measured on the corpus, 2026-12-08 (`npm run biblia:measure-augustinus`)

Analyser coverage, by the rule the GoLearn page scanner uses (`wordsOfText`: a reading in the word list at or above the parser's confidence
floor of 0.5), read sentence by sentence with the full word list loaded:

| | word tokens | with a creditable reading | |
|---|---|---|---|
| Confessiones | 78,828 | 77,835 | 98.74 % |
| De civitate Dei, text | 288,805 | 284,765 | 98.60 % |
| De civitate Dei, chapter headings | 8,915 | 8,715 | 97.76 % |
| both, headings included | 376,548 | 371,315 | 98.61 % |

5,233 tokens (2,140 different forms) have no creditable reading. The commonest: quam 1,359 (the analyser reads it, but its best reading has
confidence 0.44, under the floor, so the word is credited by its form only), dei 58, porphyrius 42, iudaeorum 35, s 33, plurimum 25,
prophetica 22, iudaei 21, lateque 20, iohannes 19, theologian 19, iudaeos 17, mundi 16, necessaria 16, creaturae 15, iniuste 15, inpletum 15,
superferebatur 15, naturae 14, diutius 13, qualicumque 13, qualiscumque 13, u 13, veneris 13, animi 12, phalech 12, prophetico 12,
quantacumque 12, quantalibet 12, quisnam 12, agar 11, argiuorum 11, carnis 11, haec 11, hebraei 11, praedicta 11, recta 11, secundum 11,
adsumsit 10, alypius 10. The list was not gone through word by word. It holds single letters (the one "s" looked at, "gaudebant!s o nimium" in
De civitate Dei 1.3, is debris of the OCR), names (porphyrius, iohannes, phalech, agar, alypius), forms in the print's spelling (inpletum,
adsumsit, argiuorum), and common forms that have a reading on the card but whose best reading falls under the floor where they stand (dei,
mundi, haec, secundum).

The print's spelling:

- consonantal u does not hide a word: the analyser folds u/v (and i/j) when it looks a form up, so `uult`, `ualde`, `ciuitate`, `Visitabo`
  are read, with the same **lemma** unit as the v spelling (`lemma:la:volo:VERB`, `lemma:la:valde:ADV`, `lemma:la:civitas:NOUN`,
  `lemma:la:visito:VERB`). The **form** unit follows the spelling (`form:la:uult`, not `form:la:vult`): 6.01 % of the tokens of the
  Confessiones and 6.78 % of De civitate Dei are forms a u/v-distinguishing edition would print otherwise; 99.2 % of those have a creditable
  lemma, so what a learner knows is shared through the lemma. For the rest (about 0.05 % of all tokens) knowledge of the form is not shared
  with a text in the other spelling. Nothing was changed for this; a fold of u/v in the form id would be a change to the Latin analyser's
  `normalize` for every reader of Latin, which is the owner's to decide.
- unassimilated prefixes: the full word list files some under the print's spelling as lemmas of their own (`inpedimento` →
  `lemma:la:inpedimentum:NOUN`, `adquiescere` → `lemma:la:adquiesco:VERB`, beside `impedimentum`, `acquiesco`). The word is read and has
  its meaning, but its lemma unit is not the assimilated spelling's. At most 0.57 % (Confessiones) and 1.17 % (De civitate Dei) of the tokens
  have a lemma beginning with such a prefix; the figure is an upper bound (it counts adsum and the like, which have no other spelling).

Sentence division as the edition ships it (the analyser's segmenter; in the Confessiones the full-stop cut over it). Every one of the 1,119
sections joins back into its text:

| | units | mean words | median | 90th percentile | over 100 words | over 200 | under 3 words | longest |
|---|---|---|---|---|---|---|---|---|
| Confessiones (segmenter + full-stop cut) | 3,485 | 22.6 | 18 | 44 | 28 | 2 | 53 | 251 |
| De civitate Dei (segmenter alone) | 10,133 | 28.5 | 23 | 55 | 144 | 4 | 66 | 367 |

The five longest: Confessiones 12.21.30 (251 words), 12.6.6 (213), 12.20.29 (194), 12.22.31 (188), 13.23.33 (184); De civitate Dei 4.11 (367),
11.33 (246), 7.30 (237), 22.23 (234), 1.9 (200). The whole-corpus test pins the unit counts (3,485 and 10,133): the unit numbers are places a
learner keeps and sources of recorded events, so once the edition is published a change of the cut renumbers them.

The other choice for each work, measured the same day and not shipped:

| | units | median | 90th percentile | over 100 | over 200 | under 3 words | longest |
|---|---|---|---|---|---|---|---|
| Confessiones, segmenter alone | 1,199 | 42 | 165 | 308 | 53 | 26 | 390 |
| De civitate Dei, with the full-stop cut | 10,851 | 21 | 52 | 116 | 3 | 120 | 367 |

Why the cut is the Confessiones' and not De civitate Dei's: the measuring script prints 15 of the cuts the rule adds in each work, chosen by
a seeded random draw. In the Confessiones (2,286 added cuts) all 15 fall between two sentences ("… misericordia tua ante oculos meos est. |
nam ego capior miserabiliter …"). In De civitate Dei (718 added cuts) about 13 of the 15 fall inside a sentence: a comma the OCR read as a
full stop ("… Et rex, inquit. | unus erit omnibus imperans …", "… In principio fecit Deus caelum. | et terram …") or a word broken at a
line end ("… naufra. | gio …"). Setting `sentenceCut: 'full-stop'` on De civitate Dei in `src/augustinus.ts` is one line if the owner
prefers it; it must be decided before the edition is published.

## What is not done

- Visual checks: the coordinator looked at the standalone build in a real browser on 2026-12-08 (the library, a chapter, a tap opening the
  card) and found the u-drawn-as-v fault described above, since fixed in the stylesheet; the fix itself, the verse lines, the labels and the
  narrow-phone header have not been looked at after it. The tests run in jsdom, which lays nothing out.
- Not published, no repository or Pages site made, nothing pushed; the first Augustine reader's site is as it was.
- The 2.5 MB of the main word list are parsed in one go when they arrive, which may hold the page for a moment while it is being read.
- Greek words in the text (20 sections) are shown but are not word buttons: the Latin tokenizer does not take Greek letters as a word.
- The card's meanings come from the analyser's word list (Whitaker's Words, Lewis & Short as a backstop); no dictionary panel, as in every
  Biblia edition. A word the analyser does not know shows "Not in the word list."
- The corpus's own limits remain: OCR errors, 13 unjoined line-end hyphens and the hyphens the source left in 22 chapter headings
  ("uasta- tione"), a full stop on a line of its own after some quoted verses. They are shown as the corpus has them.
- The Latin analyser was built for the Clementine Vulgate's spelling and is marked experimental by GoLearn; nothing has been reviewed by a
  Latinist.
- No icons of its own (Biblia's are used); the recorder's own messages still say "Biblia" in a few sentences (above).
- Not part of the GoReview iPhone app, Biblia's iPhone shell or the extension.
