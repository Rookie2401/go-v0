# The Great Library: limitations

What the Library does not do, what was not checked, and every place a source disagrees with something shown. As of 2026-12-05.

## What is shown (2026-12-07)

- Only seven entries are shown (README, "What is shown"). The other 183 entries of the catalogue, and the links to GoLearn Ecclesia, Vetus,
  the Western Canon, Слово and Lisān, are kept in the repository and are in no build.
- Homer's application has no recorded public address, so the Library cannot open it: its three works are named and not linked.
- Euclid's Elements is one work with one link (the application's front page), as before; its thirteen books are not listed.
- Biblia's date on the timeline is part of each tradition's own date ("text fixed c. 7th–10th century AD" and "mid to late 1st century"),
  as much as a row has room for; it is ordered by the earlier of the two.
- The four translations have no picture. The names of their books in English are the edition's own list's.
- An address of an entry that is no longer shown (`#/library/augustine`) shows the timeline. Opened cold, the address bar keeps the old
  text; from inside the Library it is rewritten to `#/library`.
- The pictures of the entries that are not shown are still carried by the hosted build (unused, never fetched), so that the iPhone build
  20, which shows the whole catalogue and reads its pictures from the hosted site, keeps them.

## Not done

- **The installed iPhone app was not tested.** The Library was checked in a desktop browser at desktop and phone widths. Safe areas are
  handled in the stylesheet (`env(safe-area-inset-*)`), but the swipe back, the status bar and the home indicator have not been seen on a
  device. The review build that the native wrappers embed was built and passed its release check in developer mode.
- **No screen reader pass.** Names, roles, focus order and focus return are asserted in tests; the screen has not been listened to with
  VoiceOver or NVDA.
- **Reduced motion was not seen on a device.** The stylesheet rule and the script's check are tested; the setting itself was not switched on
  in a browser.
- **The timeline is drawn whole, not as a virtual list.** 190 rows are light enough to draw at once (the page opens from a 243 KB file), and
  drawing them all keeps find-in-page, the age menu and scroll restoration exact. A long shelf is drawn sixty works at a time. A hand-written
  virtual list becomes worth having at perhaps ten times the entries.
- **Not in the extension.** The copy of GoReview inside the browser extension has no Library; `#/library` there says where it is.
- **Behind the account.** On the hosted GoReview the Library is reached after sign-in, like every other screen. Nothing in it needs the
  account: opening it to visitors is a one-line change in the shell's router, left for the owner to decide.
- **Team Luna.** The brief asks for the existing Team Luna workflow "where available". No such workflow is defined in this repository or
  this environment; the work was done by one session with its own sub-agents for research and review.

## Destinations

- **No App Store links.** No listing is recorded for any application, so "View on App Store" is never shown. `Application.appStoreUrl`
  exists in the model for the day one is verified.
- **Ecclesia has no address for a single work.** The 551 works held by Ecclesia open the shelf they stand on in Ecclesia, and the button says
  "Open its shelf".
- **Слово and Lisān have no address for a single work.** Their 47 works open the application's front page, and the button says "Open Слово"
  or "Open Lisān" with the line "Opens the application: it has no address for a single work".
- **Opening an application leaves GoReview.** Each destination opens in a new tab; what the native app does with such a link has not been seen on a device. There is no
  "Open Application" deep link into an installed app because no application has a registered scheme or universal link recorded.
- **Applications not catalogued.** The Biblia translation editions (Hindi, Thai, German, Spanish), पाठ (Hindi Reader), ROMANCE and Sefer are
  not in the catalogue: they are language courses or private editions rather than libraries of works, or are not published. Lisān's
  open-licensed storybooks have no place on a timeline and are left out.
- **Links were sampled, not all opened.** Every application's address answered, and one work of each kind of address was opened in a
  browser. The 758 addresses for single works are built from each application's own ids, not opened one by one.

## Catalogue

- **Three entries have no introduction**, because no page was found to check one against: Pseudo-Pionius (the Life of Polycarp), the Harris
  Fragments on Polycarp, and Pseudo-Polycarp. Their pages say only what their records say.
- **Introductions were checked against Wikipedia only.** Each states only what its page states, but no second source was read.
- **Disciplines are an editorial filing.** Ecclesia's entries are filed from the section of Ecclesia's catalogue they stand in; the others by
  hand. A tenth discipline, "Grammar and Language", was added to the brief's nine for the Arabic grammarians.
- **The Western Canon's rights statements** are shown as that application records them; they were not re-examined.
- **20 entries have no picture** and stand before the Library's head picture (Rembrandt's Moses); they are named in SOURCES.md. 69 others
  were given a picture from Wikimedia Commons on 2026-12-07, with the same licence check. For these 20 no picture of the entry itself was
  found there that passed the checks: nothing at all for most (William Gurnall, the Second Helvetic Confession, the Formula of Concord, the
  Thirty-Nine Articles, the pseudonymous collections), only a very small or recent picture for the rest (Kāmil Kīlānī, Ibn Ṭufayl, Ibn
  Ājurrūm, the two later Baptist confessions), and for the Niceno-Constantinopolitan Creed an icon whose date and maker Commons does not
  record. Commons was searched through its API on one day; a picture may exist under a name the searches did not find.
- **The pictures chosen on Commons were chosen by one reader.** Each was looked at and its credit written from Commons' own description of
  the file; the museums' own records were not read. Where an identification is uncertain the credit says so. 14 of them are under CC BY-SA
  licences, which ask for the credit and licence that the screen and `THIRD-PARTY-NOTICES.md` give.
- **Several pictures show something near the entry, not the entry**, and say so: a diagram of the Trinity for the Athanasian Creed, a
  manuscript of a book ascribed to al-Jāḥiẓ, commentaries for al-Mutanabbī and Ibn Mālik, a leaf of the Codex Alexandrinus for Second
  Clement, a painting of Judas Maccabeus for 2 Maccabees, a later printing's title page for three confessions.
- **20 pictures are filed only as "artwork"**: their credit does not settle whether they were made in the subject's lifetime, so the screen
  makes no claim about them.
- **Ecclesia's catalogue is a copy** taken at Ecclesia's commit `a9186805` (2026-11-11). A work added to Ecclesia later appears in the
  Library only after `import-ecclesia.mjs` and `build.mjs` are run again.

## Where a source gives a different date

The timeline shows the application's own date. Where the page an introduction was checked against gives another, the difference is recorded
here and in the source file (`dateNote`). Nothing was changed to agree.

### Ecclesia's entries

| Entry | Shown | The page checked |
| --- | --- | --- |
| Papias of Hierapolis | c. 60–c. 130 | gives c. 65–c. 140 |
| Apostles' Creed | Old Roman form 2nd c.; received text 8th c. | gives the earliest known formula as 150–180 and the earliest appearance of the received text in Pirminius, written 710–714; also places development of the text in southern Gaul in the mid-5th century |
| Cyprian of Carthage | c. 200–258 | gives c. 210 for the birth |
| Apostolic Tradition | disputed attribution (Hippolytus?), c. 215 | says many scholars now argue for compilation c. 375–400 from earlier materials, possibly by a different Hippolytus |
| Hilary of Poitiers | c. 310–367 | gives born c. 298 |
| Leo the Great | c. 400–461 | gives born c. 391 |
| The Masoretic Text | text fixed c. 7th–10th century AD; the Leningrad Codex AD 1008/9 | gives the Leningrad Codex as 1009 |
| Bonaventure | c. 1217–1274 | gives born 1221 |
| Balthasar Hubmaier | c. 1480–1528 | gives born 1480 |
| Belgic Confession | 1561 | says de Brès drafted it in 1559, presented it to Philip II in 1562, and synods revised it in 1566 and 1618–19; does not give 1561 |
| William Gurnall | 1617–1679 | gives the birth as 1616 |
| John Flavel | c. 1630–1691 | gives c. 1627–1691 |
| Thomas Boston | 1677–1732 | gives the birth as 17 March 1676 |
| Baptist Orthodox Creed | 1678 | says it was drafted after a 1678 assembly and published in 1679 |

### The other entries

| Entry | Shown | Note |
| --- | --- | --- |
| Homer | fl. c. 8th century BC | the page says only "possibly born c. 8th century BC"; 750 BC is used for ordering only |
| Hesiod | fl. c. 700 BC | the page: generally thought active between 750 and 650 BC |
| Julius Caesar | 100–44 BC | the page: born 12 or 13 July 100 BC |
| The Greek New Testament | mid to late 1st century | no agreed date for the latest text; AD 50 is used for ordering only |
| Flavius Josephus | c. 37–c. 100 | the page's full text gives c. AD 36, its summary c. 37 |
| Plutarch | c. 46–c. 119 | the page gives only "before AD 50 – after 120" |
| The Muʿallaqāt | 6th century | no single date of composition; the compiler may be of the 8th century; 550 is used for ordering only |
| The Qurʾān | traditionally c. 609–632 | the page states about 23 years of revelation ending in 632; 609 is 632 less 23 and is not stated on the page |
| Ibn al-Muqaffaʿ | died c. 756/759 | the earlier year is used for ordering |
| The Thousand and One Nights | 8th century onward | a core translated into Arabic probably in the early 8th century, with layers added into the 13th and later |
| Abū al-ʿAlāʾ al-Maʿarrī | 973–1057 | the page gives months only |
| Thomas Aquinas | 1225–1274 | the page gives c. 1225 |
| Dante Alighieri | 1265–1321 | the page gives c. May 1265 |
| William Shakespeare | 1564–1616 | the birth date rests on the baptism |
| Isaac Newton | 1643–1727 | 4 January 1643 New Style is 25 December 1642 Old Style |
| Kāmil Kīlānī | 1897–1959 | the years agree across the pages seen; the days differ |
