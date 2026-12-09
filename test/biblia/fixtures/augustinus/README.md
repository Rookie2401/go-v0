# Fixture: the opening of Augustine's two works, from the owner's corpus

A small excerpt of real corpus text, so that the tests of Biblia's Augustine edition (`test/biblia/augustinus.test.ts`) run where the whole
corpus is absent (GitHub CI has none). Nothing here was typed or corrected by hand.

| File | What it holds |
|---|---|
| `confessiones/book-01.json` | Confessiones, book 1, chapters 1–2 (sections 1.1.1 and 1.2.2) |
| `de-civitate-dei/book-01.json` | De civitate Dei, book 1: the preface (`pr`) and chapters 1–7 |
| `*/work.json` | the corpus's `work.json` of each work, with its `books` list cut down to book 1 and an `excerpt` note |

Chapters 1–7 of De civitate Dei are kept whole, not only 1 and 7: Biblia addresses a chapter by its place in the book, so chapter 7 is
chapter 7 only when 1–6 stand before it. Chapter 7 holds the two editorial supplements (`⟨ill⟩e`, `⟨V⟩isitabo`).

## Source and licence

Copied word for word (every chapter object identical to the corpus's) on 2026-12-08 from the corpus at `C:\Users\CJWal\dev\augustinus\corpus`
(repository commit `cbf6d4e`), which is adapted from the CSEL digital editions published by Open Greek and Latin
(`OpenGreekAndLatin/csel-dev`, commit `2813e3a52b4206df0324299e5110e5bd0d95cee4`):

- *Confessiones*, ed. Pius Knöll, CSEL 33 (1896);
- *De civitate Dei*, ed. Emanuel Hoffmann, CSEL 40 (1899–1900).

Licence: **CC BY-SA 4.0** (https://creativecommons.org/licenses/by-sa/4.0/). The corpus is an adaptation shared under the same licence, and so
is this excerpt. The corpus's changes to the source are stated in each `work.json` (`modifications`). The text is corrected OCR and still
contains OCR errors; the spelling is the print's (consonantal u); the letters inside ⟨ ⟩ in De civitate Dei 1.7 are supplied where the scanned
page is damaged.
