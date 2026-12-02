# Language data audit: every dictionary against every grammar table, 2026-12-02

Ordered by the owner on 2026-12-02 ("set aside one chat to audit the information and find and address any grammatical mismatches or
incompletions"). Audited at master `ddace80d5`; this branch, `audit/language-data-2026-12-02`, holds only this document. Fourteen
languages and Biblical Aramaic.

**I am not a native speaker of any of these languages.** Every count below is a machine comparison of the app's own data against the
Wiktionary extracts on disk (kaikki.org). Where a statement about a language is not settled by that reference it is in the owner's list
(section 8), not fixed.

## 1. In short

**Found.**
- The dictionaries and the grammar tables agree far more often than not. In every language the large numbers are words the dictionary
  does not hold at all (Latin 20,402 of 52,039 table lemmas, Biblical Hebrew 3,881 of 9,629, Thai 686, Albanian 289, Hindi 231), not
  words the two describe differently. True contradictions are small: gender with no common value is 4 in German, 1 in Spanish, 7 in
  French, 26 in Hindi, 15 in Bokmål, 9 in Nynorsk, 4 in Albanian, 4 in Arabic, 41 in Biblical Hebrew, 207 in Latin, 0 in Russian.
- Five faults in shared code did more harm than any table row, and each is fixed on a branch (section 2), with two rule faults found
  through the tables' own round trip:
  1. the card's dictionary line was led by an unrelated word written the same whenever the reading was an auxiliary, a subordinating
     conjunction, a determiner or a contraction (German *wollen* "wool; woolen", Spanish *si* "abbreviation of Sinaloa");
  2. the dictionary builder threw away the meaning a "form of" sense carries (German *Lehrer* was only "a form of lehren", so the card
     said "to teach"; 949 German senses, 1,638 Russian);
  3. the "All forms" table marked cells as a conflict between the rules and the dictionary when there was none (half of every German
     adjective table, a third of every Latin table);
  4. the Greek charts gave 54,445 Ancient and 5,272 Modern verb rows two tenses (ἔλυον "imperfect or perfect");
  5. six rows of the Norwegian word lists repeated or contradicted an earlier row;
  6. the Latin word list carried the source's "no such stem" placeholder as if it were letters: *Adae* was read as the lemma "zzza",
     *collibuit* as "zzzet", and the table of *novi* listed "zzzo, zzzis, zzzit" (23 rows);
  7. the Hindi reader could not give the plural of a feminine noun in the letter ई back to its lemma (*मिठाइयाँ* was guessed as
     "मिठाइ"; *मिठाई*, *कलाई*, *चटाई* and every noun like them).
- Tables that are incomplete by design or by omission are listed per language (section 7): for example Albanian has no admirative
  imperfect (1,177 of 1,177 dictionary forms unread), Hindi no singular vocative in any of 1,703 noun tables, Korean generates four
  irregular verbs as regular, Thai cuts 4,785 dictionary headwords into pieces.
- Nearly every pack declares fewer grammatical features than its cards carry (Hindi 33 of 38 undeclared, Latin Number on 4.2 million
  cells, Arabic `Form` declared as I only).

**Fixed.** Seven branches, pushed, none on master (section 2). Only one needs data rebuilt: the dictionary-builder fix takes effect
when each `public/dict` is rebuilt. The Latin fix carries its regenerated word list in the commit; the chart and table fixes need no
data at all.

**Not checked.** Shared faults 8 (pronunciation lines), 12 (the state before the full lexicon loads) and 14 (the course's own sentences)
of the 2026-11-17 summary; any judgement of a reading by a speaker of the language; the two auditors' held-out sets (not opened);
dictionary senses themselves (whether Wiktionary's meaning is right). The card sample (section 4) counts what a machine can count:
blank cards, guesses, a dictionary line of another word class. It is not a hand count of wrong readings.

**Waits for the owner.** Section 8: one list, by language.

## 2. Fix branches

All branch off `audit/language-data-2026-12-02` (= master `ddace80d5`). Each was type-checked (`npx tsc -b`) and its tests run; the
deck gate (`packages/goreview/src/facts/deck-gate.ts`, `test/deck-audit`) is green on each.

| # | branch | tip | what it changes | files | tests run | data to rebuild |
|---|---|---|---|---|---|---|
| 1 | `fix/gloss-pos-classes` | `52efa9a75` | The card's dictionary line is led by the entry the dictionary files the reading under (auxiliary under verb, subordinating conjunction under conjunction, determiner under pronoun, a contraction with no word class), and a spelling that is only a form in the reading's class follows that relation | `packages/language-packs/src/runtime.ts`, new `test/language-packs/runtime-posclass.test.ts` (10 tests) | `test/language-packs test/deck-audit test/extension test/golearn-app test/dict`: 159 files passed, 3 skipped; 2,483 tests passed, 24 skipped, 1 todo | none (extension and GoReview bundles) |
| 2 | `fix/dict-formof-definitions` | `a80776211` | The dictionary builder keeps the meaning a "form of" sense goes on to give ("agent noun of lehren: one who teaches, teacher") | `src/core/review-meaning.ts`, `src/dict/map.ts`, `src/dict/full-format.ts`, new `test/dict/map-formof-meaning.test.ts` (7 tests) | `test/dict test/core test/deck-audit test/language-packs`: 52 files, 940 passed, 1 todo | **every `public/dict`**; then frequency ranks, full records and the Language Store copy |
| 3 | `fix/norwegian-table-rows` | `2cba9a6ee` | Six word-list rows that repeated or contradicted an earlier row, or held a placeholder, deleted | `src/adapters/norwegian/lexicon-adjectives-nb.ts`, `lexicon-verbs-nb.ts`, `lexicon-verbs-nn.ts` | `test/adapters/norwegian* test/language-packs test/deck-audit`: 35 files, 739 passed | none |
| 4 | `fix/greek-header-tense` | `25e704db6` | A Greek chart row has one tense: the header's tense is read as a whole word and the row's own tense wins | `src/adapters/greek/tags.ts`, new `test/adapters/greek-header-tense.test.ts` (6 tests) | the Greek adapter tests, `test/deck-audit`, `test/language-packs`: 32 files, 618 passed, 1 todo | none: the charts decode their labels when read |
| 5 | `fix/paradigm-false-conflicts` | `329e1a3ab` | The "All forms" table does not mark a cell as a conflict when the dictionary lists the rules' form as another variant, writes it with Latin length marks, or writes the article or particle before it | `src/core/paradigm.ts`, new `test/core/paradigm-merge-agreement.test.ts` (6 tests), `test/adapters/spanish-paradigm.test.ts` (one test that asserted the old conflict) | `test/core`, the enrich and paradigm tests, `test/deck-audit`, `test/goreview`: 160 files, 1,717 passed, 1 skipped, 1 todo, 1 failed (the Spanish test, updated in the commit; re-run with the new file: 29 passed) | none |
| 6 | `fix/latin-placeholder-stems` | `bf5078613` | The Latin word list never writes the source's "no such stem" placeholder as letters (*Adae* was the lemma "zzza"); a verb with no present stem has its perfect system only | `scripts/latin-build-full.mjs`, `src/adapters/latin/morph-verb.ts`, `src/adapters/latin/lexicon-full-data.ts` (regenerated by the builder), new `test/adapters/latin-placeholder-stems.test.ts` (9 tests) | the Latin adapter tests, `test/deck-audit`, `test/language-packs`: 32 files, 748 passed, 1 todo | none: the regenerated word list is in the commit |
| 7 | `fix/hindi-ii-plural-lemma` | `0c090800e` | The plural of a feminine noun in the letter ई (*मिठाइयाँ*) goes back to its lemma instead of a guess | `src/adapters/hindi/morph-noun.ts` (one line), new `test/adapters/hindi-noun-ii-after-vowel.test.ts` (4 tests) | the Hindi adapter tests, `test/deck-audit`, `test/language-packs`: 46 files, 1,739 passed, 1 todo | none |

What a learner will see change is listed per branch in section 5, and every changed first dictionary line of the card sample is in
appendix A.

## 3. Check 1: the dictionary against the grammar table, whole data set

### 3a. The dictionaries alone (`public/dict`)

| lang | keys | entries | entries that are only "form of" | form-of relations | target has no entry | target is itself only a form |
|---|---|---|---|---|---|---|
| ar | 26,628 | 33,142 | 7,255 | 11,131 | 262 | 138 |
| de | 344,252 | 357,750 | 256,702 | 505,445 | 545 | 7,599 |
| es | 770,608 | 808,278 | 686,260 | 721,630 | 1,107 | 29,186 |
| fr | 387,348 | 401,953 | 299,814 | 333,094 | 836 | 15,562 |
| he | 37,218 | 41,288 | 27,165 | 29,426 | 380 | 1,943 |
| hi | 35,814 | 38,635 | 13,071 | 20,332 | 22 | 56 |
| ko | 53,818 | 58,538 | 12,971 | 13,183 | 2,391 (2,370 hanja pointing at a hangul headword that is absent) | 10 |
| la | 981,316 | 997,266 | 943,114 | 1,107,466 | 1,287 | 235,960 |
| nb | 76,216 | 79,874 | 55,166 | 61,312 | 335 | 382 |
| nn | 58,079 | 61,827 | 34,936 | 39,284 | 1,174 | 288 |
| ru | 427,438 | 436,039 | 374,664 | 399,862 | 1,070 | 14,469 |
| sq | 87,913 | 91,271 | 77,067 | 116,862 | 162 | 63 |
| th | 17,505 | 20,254 | 17 | 24 | 2 | 0 |

Greek and Biblical Aramaic have no `public/dict`: their meanings come from the chart and the seed.
"Target is itself only a form": the reader follows one relation and finds no meaning (participle to participle to verb).
"Target has no entry": about a third is the builder's reading of the relation ("X and Y" kept as one headword: Latin 639, Nynorsk 347; a
gender letter left on the headword, "lunne m": Nynorsk 107, Latin 76, German 37, Hebrew 34, Bokmål 27); the rest are words Wiktionary
points at and does not have. Not fixed: see section 6, new fault C.

### 3b. Table and chart lemmas against the dictionary (every lemma the analyser can put on a card)

| lang | lemma+pos | no dictionary key | key is only a form-of | own entry only points elsewhere | pos differs (strict / loose) | gender compared → no common value | class compared → differs | aspect compared → differs | dictionary headwords the analyser never returns | closed-class headwords never returned |
|---|---|---|---|---|---|---|---|---|---|---|
| de | 3,607 | 68 | 51 | 13 | 27 / 103 | 1,398 → 4 | – | – | 76,325 of 79,899 | 290 of 507 |
| es | 1,818 | 29 | 14 | 10 | 8 / 27 | 858 → 1 | – | – | 89,962 of 92,057 | 87 of 275 |
| fr | 78,693 | 39 | 31 | 5 | 20 / 35 | 41,485 → 7 | – | – | 721 of 71,379 | 111 of 391 |
| hi | 2,975 | 231 | 34 | 43 | 31 / 83 | 1,532 → 26 | – | – | 16,136 of 18,981 | 85 of 285 |
| la | 52,039 | 20,402 | 4,420 | 1,924 | 911 / 407 | 14,038 → 207 | 18,086 → 81 | – | 14,804 of 37,671 | 154 of 464 |
| nb | 1,796 | 88 | 28 | 10 | 20 / 40 | 797 → 15 | – | – | 19,675 of 21,512 | 80 of 224 |
| nn | 731 | 36 | 9 | 68 | 7 / 34 | 254 → 9 | – | – | 19,101 of 19,964 | 209 of 318 |
| sq | 1,518 | 289 | 28 | 2 | 35 / 37 | 631 → 4 | – | – | 9,137 of 10,398 | 158 of 293 |
| th | 20,017 | 686 | 16 | 848 | 51 / 55 | – | – | – | 13 of 17,543 | 1 of 425 |
| ar | 24,407 | 105 | 18 | 5 | 40 / 28 | 12,644 → 4 (homonym-aware) | 6,752 → 11 | – | 115 of 21,238 | 21 of 301 |
| he Biblical | 9,629 | 3,881 | 306 (with pointers) | 6 | 955 / 422 | 2,505 → 41 | – | – | – | 0 |
| he Modern | 14,470 | 157 | 191 (with pointers) | 185 | 451 / 53 | – | – | – | 1,851 of 10,526 (both charts) | 0 |
| ko | 36,771 | 72 | 2 | 69 | 116 / 70 | – | 4,824 → 10 | – | 1,059 of 39,228 (500 after homonym digits are stripped) | 108 of 449 |
| ru | 53,925 | 56 | 8 | 28 | 1 / 15 | 29,075 → 0 | – | 11,944 → 8 | 4 of 49,666 | 1 of 331 |
| el Modern | 33,174 lemmas | 203 not in the extract | 2,780 pointer only | – | 244 | 8,541 of 19,349 nouns show no gender | – | – | 0 of 27,696 | – |
| el Ancient | 27,227 lemmas | 179 not in the extract | 2,415 pointer only | – | 58 | 14,664 of 15,674 nouns show no gender | – | – | 0 of 20,688 | – |
| arc | 744 (seed) | no dictionary; seed against the Hebrew Biblical chart: 14 of 712 ids differ | | | | | | | | |

How to read it
- "No dictionary key": the card shows the analyser's own meaning and no dictionary line.
- "Only a form-of" and "only points elsewhere": the card took the meaning of ANOTHER word after one hop. This is where German *Lehrer*
  "to teach" came from; branch 2 repairs that kind at the builder.
- "Never returned" for de es hi nb nn sq is the size of a small hand table, not a defect; for the chart languages (ru ar fr th) it is
  small and real.
- Greek is compared against the raw extracts, because the chart IS built from them: "0 of 27,696" is not an independent check.
- Known artefacts left in these counts: the loose pos column counts AUX/VERB, SCONJ/CONJ, DET/PRON and contractions, which Wiktionary
  has no headings for; gender is pooled over homographs in every column but "no common value"; Korean numbered homonyms.

## 4. Check 3: the card, through the real reader path

Each sentence of the deck-audit texts (the development, second development and held-out sentences each pack already ships; for Korean
and Arabic the pack's own sets only) was read with `parseSelection`, and every word's dictionary line was taken from the pack runtime's
`gloss`, as the card does. Counted by machine:

| set | sentences | words | blank card | reading is a guess | shown reading is not the analyser's first | confirmed, no dictionary line | meaning reached through a "form of" hop | first dictionary line of another word class (strict / after allowing the classes Wiktionary has no heading for) | first line changed by branch 1 | further first lines changed by branch 2 (rebuilt dictionary) |
|---|---|---|---|---|---|---|---|---|---|---|
| Nynorsk (`nn`) | 270 | 2,922 | 486 | 80 | 0 | 9 | 14 | 429 / 153 | 28 | – |
| Bokmål (`nb`) | 220 | 2,369 | 168 | 39 | 0 | 6 | 21 | 341 / 122 | 14 | – |
| Biblical Aramaic (`arc`) | 41 | 776 | 0 | 0 | 0 | no dictionary | – | – | – | – |
| Thai (`th`) | 212 | 2,976 | 24 | 43 | 0 | 11 | 0 | 330 / 92 | 55 | 0 |
| Greek (Modern, Ancient) (`el`) | 294 | 2,387 | 19 | 0 | 26 | no dictionary | – | – | – | – |
| Greek (Koine) (`el-koi`) | 61 | 1,082 | 73 | 0 | 0 | no dictionary | – | – | – | – |
| Albanian (`sq`) | 226 | 2,618 | 165 | 106 | 5 | 91 | 13 | 302 / 201 | 13 | – |
| Hebrew (Modern) (`he`) | 208 | 1,850 | 80 | 0 | 395 | 10 | 10 | 115 / 37 | 7 | – |
| Hebrew (Biblical) (`he-bib`) | 54 | 825 | 0 | 0 | 0 | 31 | 22 | 128 / 53 | 18 | – |
| Latin (`la`) | 274 | 2,346 | 0 | 1 | 0 | 2 | 11 | 250 / 31 | 26 | – |
| Hindi (`hi`) | 236 | 2,682 | 116 | 21 | 17 | 15 | 73 | 502 / 85 | 4 | 60 |
| Spanish (`es`) | 228 | 3,006 | 46 | 243 | 1 | 2 | 8 | 317 / 66 | 128 | 11 |
| German (`de`) | 220 | 2,721 | 12 | 136 | 2 | 1 | 12 | 324 / 82 | 30 | 14 |
| Russian (`ru`) | 270 | 2,691 | 4 | 0 | 4 | 0 | 0 | 53 / 0 | 17 | – |
| French (`fr`) | 270 | 4,130 | 0 | 18 | 0 | 0 | 2 | 348 / 83 | 12 | 0 |
| Korean (`ko`) | 180 | 705 | 0 | 1 | 0 | 3 | 0 | 39 / 19 | 1 | – |
| Arabic (`ar`) | 314 | 3,285 | 11 | 0 | 0 | 7 | 20 | 6 / 6 | 3 | – |

- "Reading is a guess": the analyser marked its reading unconfirmed (shared fault 3: the guesser). Spanish is worst, 243 of 3,006.
- "Shown reading is not the analyser's first": shared fault 1. Modern Hebrew is worst, 395 of 1,850.
- The last two columns are what the fixes change, counted on first lines only; every one is listed in appendix A.
- This is not a hand count of wrong readings. A reading the analyser confirms and the dictionary agrees with can still be wrong in its
  sentence, and only a speaker of the language can count that. The 2026-11-17 reports hold such hand counts for eleven languages.

## 5. What a learner will see change

**Branch 1 (card dictionary line).** The first dictionary line of a word read as an auxiliary, subordinating conjunction, determiner,
adposition or particle. Nothing else on the card moves: no analysis row changed in any language. The changes I would not call
improvements, so the owner can veto them: French *autre* (determiner) "other" → pronoun "another"; Bokmål *mange* "many" → "many a"
(through the headword *mang*); Thai *ว่า* verb "to say" → conjunction "as; like; as if"; Albanian *gjithë* adjective "whole, entire" →
pronoun "all, everybody"; Nynorsk *mykje* adjective → pronoun, same words; Biblical Hebrew *לָמָּה* (card lemma *מָה*, read as a
particle): the pronoun "what" → the adverb "why, for what reason", the dictionary's own entry for the spelling *למה* (1 word of the
sample; the plain word *מָה* keeps "what"); Modern Hebrew *אַי* "an island" → "not" (the reading is "where?": wrong before and after).
The Hebrew ones come from the dictionary being keyed without points (section 7.6), which this branch does not touch. All the others in
appendix A put the right word first. Two wider rules for particles were measured and dropped: letting a pronoun entry lead put Hebrew
*אֵת* "you" before the object marker (94 words); letting a pronoun or an adposition lead put Albanian *të* "you" before the particle
(127 words) and Hebrew *אֶל* "to" before *אַל* "not".

A guard was added in a second commit at the release manager's request. The first commit followed a "form of" line of the word as the
page spells it even when the lemma had such a line of its own: Biblical Hebrew *לָשׁוּב* (lemma *שׁוּב*) showed the pointer "to-infinitive
of שָׁב" and *שָׁבָה* "she returned" showed "to capture", the other verb written the same (3 words). Now the lemma's own line decides, and
those three show "again" as before. That line is still not the verb's meaning: the dictionary lists *שוב* as a form of *שָׁב*, and that
pointed spelling leads to "to return" only through one more step, which the reader does not take (follow-up, all 14 words of *שׁוּב* in
the sample).

**Branch 2 (dictionary builder), only after the dictionaries are rebuilt.** An entry whose only content was "form of X" and whose source
line goes on to say what the word means now has that meaning: the card shows "agent noun of lehren: one who teaches, teacher" where it
showed the verb's "to teach". Entries that gain their only own meaning: German 841, Spanish 284, French 254, Hindi 43, Bokmål 23,
Nynorsk 16, Albanian 14, Russian 1,372, Arabic 115, Korean 17, Hebrew 150, Latin 452, Thai 0. An entry that already had plain senses
keeps them first (*Essen* stays "meal"; "gerund of essen; eating" is added after). To flag: German adjectival nouns filed under the
masculine (*Erwachsene*: "adult, grown-up" → "female equivalent of Erwachsener: female adult").
For the review deck: a card whose only meaning is a cross-reference is held back by the deck gate (owner's rule, 2026-11-25). These
entries stop being such cards, so some words will enter the deck that were held; each has a real meaning in the dictionary's words.

**Branch 3 (Norwegian rows).** Nothing: 0 of 5,291 sampled words changed.

**Branch 4 (Greek tenses).** The form line of a Greek verb form that said two tenses says one: *ἔλυον* "imperfect or perfect" →
"imperfect". Ancient 53,465 rows, Modern 5,183 rows. Where the English line is written from the tense, it follows. In the card sample 16 of 2,387 words and 2 of 1,082 Koine words change their form line (*ήθελε* "imperfect or perfect active indicative, 3rd person singular" → "imperfect active indicative, 3rd person singular"); no English line changed.

**Branch 5 ("All forms" table).** Cells that were flagged as a disagreement between the rules and the dictionary and are not one lose
the flag. The forms printed in the cell are the same as before. See the table in section 6.

**Branch 6 (Latin placeholder stems).** A card that named the lemma "zzza", "zzzus", "zzzet", "zzzeo" or "zzz" names a word: *Adae* is
*Adam*, *collibuit* is *collibuit* "it pleases", *memordit* is *memordi* "bite". The "All forms" tables of *novi*, *gnovi*, *commemini*,
*conmemini*, *perodi* no longer list forms on "zzz" and hold the perfect system only; *deterius*, *uberius*, *ditius* and their
superlatives gain an adverb reading with a headword. *epos* and *expes*, which have one form only, are written as indeclinable: *epos*
is offered in every case and *expes* shows no case, where each used to show nominative (and accusative) only. In the card sample 0 of 2,346 Latin words change in any field: none of the affected words is in it.

**Branch 7 (Hindi plural).** The plural of a feminine noun in the letter ई has its noun as lemma, confirmed, where it had a guess:
*मिठाइयाँ* is *मिठाई*, not "मिठाइ". In the card sample 0 of 2,682 Hindi words change in any field: it holds no such plural.

## 6. Check 4: the fourteen shared faults of 2026-11-17, on today's master

| # | fault (2026-11-17) | today | measured |
|---|---|---|---|
| 1 | The card does not show the reading the analyser ranked first | holds | Genesis 1:1 *בָּרָא* still shows the Aramaic noun *בַּר*. Sample: Modern Hebrew 395 of 1,850 words, Greek 26, Hindi 17, Albanian 5, Russian 4, German 2, Spanish 1 |
| 2 | The "All forms" merge creates conflicts that do not exist, and merges the wrong entry | first half fixed on branch 5; second half holds | table below |
| 3 | The guesser invents lemmas | holds | *dreihundert* → verb "dreihundern", *radio* → "radiar", *cuidadosamente* → "cuidadosamentar". Guesses in the sample: Spanish 243, German 136, Albanian 106, Nynorsk 80, Thai 43, Bokmål 39 |
| 4 | The generated English meaning line | holds, one part fixed since | Spanish *hecho* "doing", Hindi *गया* "going", Latin *licet* "lawfuls", Koine *ἁγιασθήτω* "be koined form of ἁγίζω". Fixed since 11-17: the Modern Greek simple past (*είπε* "said", *Έγραψα* "I wrote"). Aramaic: 472 of 1,056 verb rows |
| 5 | The form line is not narrowed by the sentence | holds | *Angelus Domini*: nominative or vocative plural; *zwei Museen*: all four cases |
| 6 | One fixed reading for function words and homographs | holds | Thai *ที่*, *ผม*; Bokmål *siden* → noun *side*; Bokmål *voksen* → noun *voks* "wax" |
| 7 | Text typed without accents | holds | Spanish *anos* → "anus", *Manana* → verb "mananar" |
| 8 | Pronunciation and romanisation lines | not measured | |
| 9 | Numbers and abbreviations | holds | German *einundzwanzig* and *z. B.* blank; Hebrew *ש"ח* read as the number 308 |
| 10 | The dictionary line | partly fixed on branches 1 and 2 | still: Bokmål *fås* shows "few" (no reading; the line is another word's), German *ja* second sense "initialism of Junge Alternative für Deutschland". Fixed since 11-17: German *gekocht* leads with the verb |
| 11 | The frequency list is counted from the course's own texts | holds | Bokmål: 12,478 words, all from the course. Albanian: 49,043 of 74,643. German, Spanish, Hindi, Thai from "library" texts. No frequency list at all: Arabic, French, Hebrew, Korean, Latin, Nynorsk, Russian |
| 12 | The state before the full lexicon has loaded | not measured | |
| 13 | What the pack says is not what the card does | holds | The extension still does not load the Koine index (`LEXICON_SETS.el` = ancient + modern; Koine there is the compiled core of 461 lemmas). Thai pack text says "about 600 entries", the table has 1,700. Undeclared features: section 7, every language |
| 14 | The course's own sentences | not measured | |

**Fault 2, measured.** The card's merged table (`buildParadigm` in the extension) for a fixed-seed sample of up to 250 table lemmas per
word class:

| lang | pos | lemmas with a merged table (of sampled) | cells | verified | marked conflicted | of these: dictionary lists the rules' form as another variant | differ only in marks | differ only in a leading or last word | other | conflicted after branch 5 | lemmas where the table of ANOTHER entry was merged |
|---|---|---|---|---|---|---|---|---|---|---|---|
| de | NOUN | 247 of 250 | 1,948 | 1,798 | 50 | 42 | 0 | 0 | 8 | 37 (verified 1,811) | 9 |
| de | VERB | 245 of 250 | 9,150 | 8,797 | 109 | 57 | 12 | 26 | 14 | 48 (verified 8,858) | 0 |
| de | ADJ | 231 of 250 | 33,060 | 12,058 | 16,947 | 434 | 434 | 15,988 | 91 | 328 (verified 28,677) | 2 |
| es | NOUN | 249 of 250 | 580 | 260 | 2 | 2 | 0 | 0 | 0 | 2 (verified 260) | 2 |
| es | VERB | 249 of 250 | 17,178 | 16,809 | 112 | 106 | 6 | 0 | 0 | 6 (verified 16,915) | 0 |
| es | ADJ | 210 of 210 | 729 | 506 | 6 | 1 | 0 | 0 | 5 | 6 (verified 506) | 1 |
| hi | NOUN | 238 of 250 | 1,424 | 1,153 | 17 | 5 | 5 | 0 | 7 | 13 (verified 1,157) | 1 |
| hi | VERB | 236 of 250 | 10,384 | 7,778 | 10 | 0 | 0 | 0 | 10 | 10 (verified 7,778) | 0 |
| hi | ADJ | 176 of 250 | 731 | 426 | 0 | 0 | 0 | 0 | 0 | 0 (verified 426) | 8 |
| sq | NOUN | 190 of 250 | 2,918 | 2,344 | 90 | 12 | 8 | 8 | 62 | 82 (verified 2,352) | 2 |
| sq | VERB | 215 of 250 | 12,925 | 4,789 | 1,237 | 27 | 54 | 1,004 | 152 | 215 (verified 5,811) | 1 |
| sq | ADJ | 124 of 170 | 492 | 103 | 5 | 0 | 3 | 0 | 2 | 5 (verified 103) | 18 |
| la | NOUN | 146 of 250 | 1,754 | 194 | 1,390 | 30 | 1,265 | 0 | 95 | 133 (verified 1,451) | 21 |
| la | VERB | 185 of 250 | 29,358 | 1,870 | 14,094 | 135 | 13,538 | 12 | 409 | 556 (verified 15,408) | 7 |
| la | ADJ | 164 of 250 | 18,296 | 569 | 2,729 | 3 | 2,627 | 0 | 99 | 159 (verified 3,139) | 19 |
| he | NOUN | 206 of 250 | 1,373 | 0 | 7 | 5 | 0 | 0 | 2 | not re-run: no generated cells meet a dictionary cell | 27 |
| he | VERB | 167 of 250 | 4,227 | 0 | 0 | 0 | 0 | 0 | 0 | not re-run: no generated cells meet a dictionary cell | 24 |
| he | ADJ | 177 of 250 | 671 | 4 | 2 | 0 | 0 | 0 | 2 | not re-run: no generated cells meet a dictionary cell | 29 |
| ru | NOUN | 240 of 250 | 2,823 | 0 | 0 | 0 | 0 | 0 | 0 | not re-run: no generated cells meet a dictionary cell | 0 |
| ru | VERB | 243 of 250 | 6,078 | 0 | 0 | 0 | 0 | 0 | 0 | not re-run: no generated cells meet a dictionary cell | 0 |
| ru | ADJ | 241 of 250 | 5,857 | 0 | 0 | 0 | 0 | 0 | 0 | not re-run: no generated cells meet a dictionary cell | 0 |
| ar | NOUN | 241 of 250 | 7,178 | 0 | 0 | 0 | 0 | 0 | 0 | not re-run: no generated cells meet a dictionary cell | 0 |
| ar | VERB | 248 of 250 | 29,991 | 0 | 0 | 0 | 0 | 0 | 0 | not re-run: no generated cells meet a dictionary cell | 0 |
| ar | ADJ | 242 of 250 | 11,964 | 0 | 0 | 0 | 0 | 0 | 0 | not re-run: no generated cells meet a dictionary cell | 0 |

Russian and Arabic have no generated cells of their own (the chart is the dictionary's table), so nothing can conflict; Hebrew has 9.
"Another entry merged" is the second half of the fault and is not fixed: the table of a different word with the same spelling is merged
when the dictionary has no entry of the lemma's own (Latin 47 of 495 sampled, Hebrew 80 of 550, German 11 of 723).

### New shared faults (not in the 2026-11-17 summary)

| | fault | state |
|---|---|---|
| A | The runtime ordered a word's dictionary entries by exact word class only | fixed, branch 1 |
| B | The dictionary builder dropped the meaning a "form of" sense carries | fixed, branch 2 (needs rebuilds) |
| C | The builder reads a relation's target as written: "X and Y" stays one headword, a gender letter stays on it. Targets with no entry for that reason: Latin 715, Nynorsk 454, German 37, Hebrew 34, Bokmål 27 | not fixed: the relation would have to be split at build time, and whether "X and Y" names two headwords or one phrase is not always decidable from the text |
| D | Modern Hebrew: the card lands on another word's dictionary key (691 of 14,456 chart rows) | not fixed, owner question |
| E | Greek chart headers read as text pieces | fixed, branch 4 |
| F | Packs declare fewer features than their cards carry (every language but Russian) | not fixed: the lists are in section 7; declaring a feature is also writing its learner-facing name and explanation |
| G | Proper names are lower case on the card: Russian 4,519 headwords, French 1,004 | not fixed, owner question |
| H | Rebuilt dictionaries carry no frequency ranks until `library:frequency` is run again | note for the release manager |
| I | Latin: the source's "no such stem" placeholder written into word-list rows as letters (*Adae* read as the lemma "zzza") | fixed, branch 6 |
| J | Hindi: the plural of a feminine noun in the letter ई not given back to its lemma (*मिठाइयाँ* read as "मिठाइ") | fixed, branch 7 |

## 6b. Check 2 from the other side: the tables' own round trip (the Language Store's `verify.json`)

The Language Store session copied every grammar table to `C:\Users\CJWal\dev\language-store\grammar\<lang>\` and, for each language,
gave every generated form, every listed form and every lemma back to the analyser alone, with no sentence (commit `ddace80d5`, the
same master this audit read). Its `verify.json` and `mismatches.jsonl.gz` name every form that did not come back as its own lemma and
part of speech. That session reports and does not fix; I read its lists as input, wrote nothing there, and did not re-run them.

| language | analyser | forms checked | came back first | right reading given, not first | same lemma, another part of speech | another lemma only | not read at all | a phrase read as its parts | repeated rows |
|---|---|---|---|---|---|---|---|---|---|
| Arabic (`ar`) | Arabic 1 | 15,194 | 9,336 | 651 | 586 | 677 | 3,050 | 894 | 1,348 |
| Biblical Aramaic (`arc`) | Biblical Aramaic 2 | 4,321 | 3,456 | 105 | 24 | 7 | 728 | 1 | 283 |
| German (`de`) | German 9 | 32,328 | 31,539 | 523 | 258 | 8 | 0 | 0 | 507 |
| Greek (`el`) | Greek 1 | 2,519 | 2,394 | 3 | 0 | 6 | 116 | 0 | 0 |
| Spanish (`es`) | Spanish 12 | 24,727 | 24,313 | 354 | 0 | 60 | 0 | 0 | 23 |
| French (`fr`) | French 1 | 476,815 | 443,223 | 19,727 | 3,308 | 6,915 | 3,630 | 12 | 3,456 |
| Hebrew (`he`) | Hebrew 1 | 6,105 | 6,041 | 24 | 10 | 8 | 22 | 0 | 2 |
| Hindi (`hi`) | Hindi 6 | 27,266 | 25,940 | 495 | 214 | 542 | 75 | 0 | 2 |
| Korean (`ko`) | Korean 1 | 321,845 | 307,139 | 13,256 | 266 | 1,184 | 0 | 0 | 13 |
| Latin (`la`) | Latin 1 | 1,994,663 | 1,902,889 | 90,630 | 305 | 813 | 0 | 26 | 3,373 |
| Bokmål (`nb`) | Norwegian (Bokmål) 2 | 6,797 | 6,547 | 247 | 0 | 3 | 0 | 0 | 46 |
| Nynorsk (`nn`) | Norwegian (Nynorsk) 2 | 2,313 | 2,243 | 70 | 0 | 0 | 0 | 0 | 5 |
| Russian (`ru`) | Russian 1 | 15,966 | 15,634 | 260 | 0 | 19 | 53 | 0 | 75 |
| Albanian (`sq`) | Albanian 9 | 15,449 | 15,340 | 109 | 0 | 0 | 0 | 0 | 17 |
| Thai (`th`) | Thai 5 | 21,816 | 13,880 | 1,939 | 765 | 0 | 3 | 5,229 | 928 |

How to read it. A form that another word also spells can rightly come back as that other word first, so "not first" is a question
about ranking, not an error. The columns that can hold real faults are "another lemma only" and "not read at all": the table generates
a form its own analyser does not accept. That session's own cautions apply: Arabic, Greek, Hebrew, Korean and Russian were checked with
the compiled core only, without the chart the reader loads (most of Arabic's 3,050 and all of Greek's 116 unread forms are that); 728 of
Aramaic's 865 are headwords the corpus never spells that way; 5,229 of Thai's 7,939 are dictionary headwords of several words, which
the reader cuts into their parts by design.

What I took from the lists. "Checked" means given again to the card's own parser by me. Counts here are of the named mismatches,
closed-class words included, so they can be a little higher than the column above.

| language | what the lists show | count | checked | what was done |
|---|---|---|---|---|
| Latin | forms on the stem "zzz" (*zzzeam* from *commemini*, *zzzunt* from *novi*, *zzzis* from *epos*) | 616 forms, 9 lemmas | yes | **fixed, branch 6**: the source's "no such stem" placeholder was written into 23 rows as letters |
| Hindi | plural of a feminine noun in the letter ई read as a guessed lemma (*मिठाइयाँ* → "मिठाइ") | 366 noun forms | yes | **fixed, branch 7** for 186; the other 180 are older glide spellings the table lists (*जुलायी*): owner question |
| Bokmål | the row `nei-` (*nei-et*, *nei-s*) | 3 forms | yes | **fixed, branch 3** (the placeholder row deleted there) |
| Spanish | feminine person nouns generated from the masculine row and read as their own lemma (*hija* from *hijo* comes back as *hija*) | 70 forms | yes | not fixed: two conventions in one pack, shared owner question 6 |
| German | *Friede*, *Same* read as *Frieden*, *Samen*; *Email* as *E-Mail* | 8 forms | yes | not fixed: the table lists both spellings as lemmas and the reader keeps one; follow-up |
| Greek | *ἤρξατο* (table lemma *ἄρχω*) read as *ἄρχομαι*; *δεῖ* (table *δέω*) as *δεῖ* | 6 forms | no | not fixed: a choice of headword; follow-up |
| Hebrew | a verb's bare headword read as the noun or preposition written with the same consonants (*זָבַח* comes back as *זֶבַח*, *נָגַד* as *נֶגֶד*) | 8 lemmas | no | not fixed: the same family as the Modern wrong-word fault of section 7.6 (the pointing is not compared) |
| Russian | reflexive verbs read as the plain verb (*нестись* as *нести*, *носиться* as *носить*); abbreviations (*б.*, *в.*, *авг.*) not read back | 2 + about 55 | the two verbs | not fixed: follow-up. Five forms the list marks with ⟐ (*молоки*, a plural of *молоко*) are forms the source lists and the reader rightly does not know |
| Hindi | proper names read as common nouns (*दिल्लियाँ*, *संजयों*: plurals the table generates for names) | 358 forms | no | not fixed: the table generates plurals of names |
| Korean | bare stems listed as forms (*그러하*, *맞으*: not words) come back unknown; *2차적* comes back as *차적* | 1,389 | no | not fixed: an artefact of listing stems as forms, except the digit case, which belongs with the Korean pack's known limits |
| French | adverbs in -ment and feminine agent nouns coming back as another lemma (*simulatrices*); 3,630 unread forms that are nearly all proper names | 6,915 + 3,630 | no | not checked one by one: the largest list after Latin, sampled only |
| Latin | pluperfects of the -disco verbs (*addicisset*) not read back; forms of *novi* read as *nosco* | 261 forms | no | not fixed: follow-up |

Not examined beyond these samples: the 90,630 Latin, 19,727 French and 13,256 Korean forms whose right reading is given but not first.
Whether the first reading is the better one there depends on the sentence, which this check does not have.

## 7. Language by language

In the order of the 2026-11-17 ranking, worst first; Russian, French, Korean and Arabic (added since) follow. Each section was condensed by a helper from the measured results in `C:\Users\CJWal\dev\tmp-mem\data-audit\<code>\`; the lead auditor re-ran the headline counts. "The report" in these sections is the working report in that folder.

### 7.1 Norwegian Bokmål (`nb`) and Nynorsk (`nn`)

**Checks run.** Extraction gave 1,796 (lemma, pos) pairs from 1,844 rows for nb and 731 from 736 for nn; both equal the `lexiconFor` stats. Round trip: 1,795 of 1,796 (nb) and 731 of 731 (nn); the one failure is the placeholder verb row `nei-/1 = (placeholder)` at lexicon-verbs-nb.ts:353. Dictionary comparison, duplicate, paradigm, feature, closed-class and form-chart checks all ran. Not done: the real card path, the guesser, compounds, older spellings.

#### Dictionary against the grammar table

| Class | nb | nn | Examples (table vs dictionary) |
|---|---|---|---|
| Lemma with no dictionary key | 88 | 36 | names Kristus, Paulus, Jerusalem, Ola; church words leksjon, kyrkjelyd; verbs telefonere, spise |
| Key exists, only "form of" entries | 28 | 9 | not listed in the report |
| Key exists, only a pointer to another spelling | 10 | 68 | nn: the table lemma is the non-main spelling: jente to gjente, auge to auga, sommar to sumar, gje to gjeva, halde to halda |
| Part of speech differs (strict) | 20 | 7 | not listed in the report |
| Gender differs, true mismatch | 15 of 797 compared | 9 of 254 compared | nb table f, dictionary m: ånd, nåde, lov, stemme, rømme, bolle, utsikt, mamma, vinranke. nb table n, dictionary m: norsk, snacks, mynt, nynorsk. nb table m, dictionary n: drikke, øst. nn table f, dictionary m: nase, nåde, blome, sau, gong. nn table m, dictionary f: setning, historie, form. nn table n, dictionary m: mynt |
| Gender partial overlap | 229 | 27 | nb: 23 are table m against dictionary m/f. 177 are table f against dictionary m/f; the engine shows Fem,Masc for all 203 nb feminines by rule |
| Dictionary "form of" forms the analyser never returns | 823 of 5,018 (16.4 %) | 589 of 1,753 (33.6 %) | nb: 239 present participles (velgende); definite neuter plurals rommene, programmene, hjemmene (94); kjøkkener, fingrer; past skreiv, flaug. Excluding nonstandard and dialectal forms: 786 of 4,977 (nb), 371 of 1,528 (nn) |
| Forms read as the wrong lemma | not counted | not counted | nb: øyene, øyer, øya of øye read as `øy`; lager of lag read as `lage` |
| Table forms with no dictionary listing | 506 of 5,971 generated forms (8.5 %); 455 not dictionary keys; 264 lemmas | 362 of 2,049 (17.7 %); 262 not keys; 163 lemmas | nb: museumet, spiseskja, spiseskjen, spiseskjer, sykdomen, sykdomer, soveromet, sprøere, morsomere, dumere. nn: gje 8 of 11, trekkje 7 of 9; ADJ 160 of 535 |

The report calls the last row evidence, not proof: the dictionary lists only what has an entry (`kall` has no form-of entries, so `kallet` is not covered). Headword spelling differences and "form of" pointing at a missing headword were not measured.

#### The tables themselves
- Duplicate (lemma, pos) rows: 47 in nb (42 identical, 4 contradictory, 1 word listed in two tables), 5 in nn (4 identical, 1 contradictory).
- Contradictory duplicates: nb `svare` is class 2 (svarte/svart) in one row and class 1 in another; `gammel` has comparative eldre vs gamlere; `ung` and `glad` are similar. nn `hjelpe` has class s vs a. The lexicon keeps the first row and drops the second silently.
- No paradigm: 38 lemmas (nb), 37 (nn).
- Cells with two forms: 560 (nb), 130 (nn). Unmarked: 2 (nb: kafeen/kaféen, ble/blei) and 11 (nn: kne/kna, tek/tar, dradd/dratt, vi/me, ha/hava, vert/blir).
- Missing passive cell: 39 verbs (nb), 17 (nn).
- Listed as two lemmas: nb nyhet/nyheter, bønn/bønne.
- Contradictory forms: 0 in both.
- Features used but not declared: the pack declares only Gender, Definite, Tense. 30 of 37 key=value parts are undeclared in nb, 29 of 36 in nn. Undeclared keys: Number, VerbForm, Mood, Degree, Voice, PronType, Poss, Person, NumType, Case, Reflex, Polarity.
- Closed class: the table holds 150 (nb) and 111 (nn). Dictionary closed headwords the table never reaches: 80 (nb) and 209 (nn). No confirmed reading for 69 of 78 (nb) and 193 of 209 (nn): igjennom, utenpå, dog, hvorvidt, trass, enhver, hen, halvannet; nn korkje, framanfor, einannan. nn åt is read as ete/VERB.
- Irregular verbs: not reported separately.

#### The card (sample through the real reader path)
Bokmål: 220 sentences, 2,369 words. 168 blank (7.1 %), 39 guesses, 6 confirmed words with no dictionary line, 21 meanings reached through a "form of" hop. Nynorsk: 270 sentences, 2,922 words. 486 blank (16.6 %), 80 guesses, 9 with no dictionary line. After allowing for the word classes Wiktionary has no heading for, the first dictionary line is of another word class on 122 Bokmål and 153 Nynorsk words. Branch 1 changes the first line on 14 Bokmål and 28 Nynorsk words: *når*, *da*, *om* now lead with the conjunction; Nynorsk *ville* "a villa" becomes "want". One change is not clearly better: Bokmål *mange* (determiner) went from the adjective "many" to the headword *mang* "many a".

#### Fixed
Branch 3 (`fix/norwegian-table-rows`): the six rows that repeated an earlier row or held a placeholder are gone (Bokmål *glad*, *ung*, *gammel*, *svare/1*, *nei-/1 = (placeholder)*; Nynorsk *hjelpe/a*). The rows that stay are the ones the reader already used, and they agree with the dictionary (*svare*: svarte, svart; *gammel*: eldre, eldst; *hjelpe*: hjalp, hjelpt). Rows that contradict an earlier row: Bokmål 4 → 0, Nynorsk 1 → 0. Card sample: 0 of 5,291 words changed. The dictionary-builder fix (branch 2) gives 30 Bokmål and 17 Nynorsk senses back once the two dictionaries are rebuilt.

#### Left, and why
- The 15 nb and 9 nn gender mismatches: the report does not say which side is right.
- Whether the dictionary's 823 (nb) and 589 (nn) unreached forms are real forms: Wiktionary lists them, the analyser does not generate them.
- The 506 (nb) and 362 (nn) generated forms the dictionary lacks: the dictionary cannot confirm or deny them.
- Comparator artefacts that blur the counts: gender is unioned across homographs; no hyphen variant (epost / e-post); capitalised entries (Hans, Andre) compared with lower-case lemmas, so hans DET is ignored; nn `lemmaVariants` turns modal `ville` into `villa` (a noun); pointerOnly flags `disse` wrongly; the "current" filter misses glosses like "form removed with the spelling reform".

### 7.2 Biblical Aramaic (`arc`)

**Checks run.** The table is a seed of 4,828 rows, 712 lemma ids and 744 (lemma, pos) pairs. Extraction gave 744 pairs, equal to `arcLexiconLookup`. Round trip of citation forms: 216 of 744; 333 failures are legitimate (the citation form is not an attested surface), 11 return the lemma with another pos (כֵּן ADV to ADJ), 5 return other lemmas only. There is no dictionary (no public/dict/arc, `compare.mts` does not apply) and no `paradigm()` for arc, so the comparison is the seed against itself and against the Hebrew Biblical chart, which also holds Aramaic (2,061 form rows, 711 ids).

#### Dictionary against the grammar table
No dictionary exists, so none of the dictionary classes was measured. The seed against the Hebrew chart:

| Class | Count | Examples |
|---|---|---|
| Seed id the chart disagrees with | 14 of 712 | headword 12 (6 pointing only, 6 consonants): 4070 b מְדָר / מְדוֹר; 581 b אִנִּין / אִנּוּן; 8523 a תַּלְתִּי / תְּלִיתַי (report: check) |
| No chart row | 1 | 4077 מָדַי |
| Pos differs | 1 | 3964 מָא: chart PART, seed PRON |
| Gender differs | 0 | |
| Gloss text differs | 498 of 712 | different lexica |
| Rows with no gloss or lemma | 0 of 4,828 | |

#### The tables themselves
- Ids with more than one pos: 32 of 712. Lemma strings with more than one pos: 47 of 690. Ids with two lemma spellings: 1 (5665 עֲבֵד נְגוֹ / עֲבֵד נְגוֹא).
- Consonantal lemmas with several pointed spellings: 42 of 645, all different ids (different words).
- Rows whose pos contradicts the lemma id: 6. Dan 7:23 כָּל has verb code AVqi3fs but lemma 3606 "the whole". Dan 2:26 חֲזֵית has code ATr but lemma 2370 "to gaze upon". Dan 5:2 בִּטְעֵם has a noun code but verb id 2939 "to taste". Dan 6:20 בְּהַל, Ezra 4:22 נְזַק and Ezra 7:16 נְדַב follow the same pattern, so 4 NOUN lemma rows carry verb glosses (report: check).
- Closed class with several pos: דִּי SCONJ 286, CONJ 44, PRON 7, PART 7, ADJ 1; קְבֵל CONJ 23, ADP 6; כֹּל CONJ 22 (gloss "the whole"); הוּא and מָה PRON/PART. 76 closed-class rows in all.
- Contradictory duplicate pairs (different ids): סְתַר 5642 a (Pael, fem) and b (Peal, masc); שְׁוָה 7739 b (Hitpaal) and a (Peil).
- Same form, same lemma, two stems or genders: 4 (חָזֵה Hafel/Peal; יְדִיעַ Peal/Peil; שִׂים Peil/Peal; רְבִיעָאָה Fem/Masc). Same form in the same verse with contradictions: 0 of 16 groups.
- No paradigm for 608 inflecting pairs. Of 1,299 attested cells, 190 hold two or more spellings with no variant marking (מַלְכִין / מַלְכִים).
- Features not declared by the pack: VerbForm (934 forms), PronType 658, PartType 107, NumType 76, NounType 29, Polarity 21. Values not declared: Gender=Fem,Masc (82), Number=Dual (8), nine Binyan values (Peil, Hitpaal, Shafel, Hofal and others; 115 forms).
- Verb lemmas: 192, with 69 having more than one stem.
- English line on the card: `wordAnalysisFor` has no Aramaic branch, so the generic realiser reads Tense/Mood/Voice while the Aramaic morph carries Conj/Binyan. Perfect 392 of 392 shown as present ("They answer"); imperative 35 of 35 as a statement; passive participle 44 of 44 as "-ing"; Peil and Hofal (passive) 74 of 74 written active. Total 472 of 1,056 verb rows with English (44.7 %); 531 (50.3 %) have passive or reflexive stems. Real reader path, 300 random verb rows: 94 of 94 perfects non-past, 10 of 10 imperatives a statement, 18 of 19 passive participles "-ing".

#### The card (sample through the real reader path)
41 sentences (the bundled verses), 776 words: 0 blank, all confirmed. There is no dictionary line for any word (no Aramaic dictionary). The fault a learner meets is the English line: 472 of 1,056 verb rows are written in the wrong tense, mood or voice.

#### Fixed
Nothing. The English line needs an Aramaic branch in the meaning generator (perfect as past, imperative as command, the passive stems as passive). The grammar is not in doubt, but it is new code on every Aramaic verb card and it changes 472 lines a learner reads, so it is put to the owner (question below) and offered as follow-up work, not slipped in.

#### Left, and why
- The 6 pos-contradicting rows and 4 NOUN rows with verb glosses: only a reader of Aramaic can say whether the code or the lemma id is wrong.
- The 14 seed/chart headword disagreements: which spelling is right is not settled by either table.
- The 498 gloss differences are two lexica, not necessarily errors.
- The 333 round-trip misses are expected (citation forms are not attested surfaces).

Note: the adapter lists 1,145 entries because it keys by the whole lemma chain (l/5957 vs 5957); counts taken from it overstate by about 52 %. The numbers above use the 744 pairs.

### 7.3 Thai (`th`)

**Checks run.** Check 1 and check 2 ran over 20,017 rows: 1,700 hand rows plus 18,317 dictionary-layer rows built from 17,222 headwords (kaikki-th@2026-09-28, same id as the manifest). A round trip and a segmentation test over 13,366 multi-syllable headwords also ran. Gender, class and aspect were not compared. Classifier names inside dictionary sense text were not read, and tone-mark spellings were not decided.

#### Dictionary against the grammar table
| Class | Count | Examples |
|---|---|---|
| Lemma with no dictionary entry | 686 (hand rows only): 391 Bible names, 295 common words | ข้อย กิ๋น แหลง (regional); ใบหน้า สบายใจ นึกถึง (compounds); ซิม แชท (loans) |
| Differs from a dictionary key only in a tone mark (within the 686) | 12 | จ๊ะ/จ้ะ, แอ่ว/แอ๊ว, สาลี/สาลี่ |
| Entry only a "form of" | 16 (14 reach a meaning after one hop) | คณ → คณะ; วัจน, หัตถ lead to no meaning |
| Own entry only a pointer | 848 | กฏ misspelling of กฎ; กบฎ archaic form of กบฏ; เหรอ มั้ย ล่ะ เถอะ "alternative form of" other headwords |
| Part of speech differs | 51 strict, 55 loose | หิว, โกรธ, วันนี้, พรุ่งนี้ (Thai ADJ/VERB, ADV/NOUN convention) |
| Hand (lemma,pos) names a pos the dictionary list lacks for that word | 105 | ทรง AUX, โกรธ VERB, วันนี้ ADV |
| Dictionary headwords the analyser never returns | 13 of 17,543 | no examples in the report |
| Dictionary keys not in the table | 283: 85 with a space, 97 with a non-Thai character, 100 only pos X, 1 with U+200D | |
| Table words not in the dictionary | 0 | |

Same pos with a meaning: 19,209 of 20,017.

#### The tables themselves
- Duplicate rows: 0. Contradictory forms: 0. 53 lemmas have more than one pos.
- Classifiers: the table has no noun-to-classifier slot. Table names some, dictionary none: 47. Both, none in common: 4. Both, partly equal: 11. Both same: 9. Table none, dictionary lists some: 91 hand nouns and 1,448 dictionary-layer nouns. ครู นักเรียน ตำรวจ show none (dictionary: คน, คน, คน/นาย). ถ้วย gets itself where the dictionary says ใบ (ชาม, ขวด the same).
- Features: no candidate carries any morph key. The pack declares Class=Cl and nothing sets it. The paradigm shows 33 construction ids and the pack declares 1, so 32 are undeclared (future-ja on 5,473 rows, progressive-kamlang 3,769). The pack text says "about 600 entries"; the table has 1,700.
- Closed class: 484 rows; 1 unreached (และ/หรือ, cut in 3).
- Segmentation: 4,785 of 13,366 (35.8 %) headwords of 2+ syllables are cut into pieces when given alone (ผู้แทน → ผู้|แทน, รอคอย → รอ|คอย, เห็นแก่ตัว → เห็น|แก่|ตัว). The dictionary reading is unreachable for 4,784 of them. The report says this is deliberate in text.ts.
- Round trip: 14,855 of 20,017 (74.2 %). 5,140 failures are headwords cut into 2 to 10 tokens; 22 are Thai digits. 83 hand-row failures (81 Scripture names) are a probing artefact.

#### The card (sample through the real reader path)
212 sentences, 2,976 words: 24 blank, 43 guesses, 11 confirmed with no dictionary line. First dictionary line of another word class on 92 words after allowing for Wiktionary's headings. Branch 1 changes the first line on 55 words: *กำลัง* (auxiliary) "force; strength" becomes "preverbal auxiliary marking progressive or continuous aspect"; *เมื่อ* "classifier for a time" becomes "when"; *ต่าง* "a shoulder pole" becomes "each". Not clearly better: *ว่า* ("that") now leads with the conjunction "as; like; as if" where it led with the verb "to say".

#### Fixed
Branch 1 only. Branch 2 changes nothing in Thai (3 senses, none the only meaning of an entry). The pack and tutorial text still says the hand list has "about 600 entries" (it has 1,700): left, because the same sentence is pinned by the catalogue tests and is the owner's wording.

#### Left, and why
- The 12 tone-mark pairs: the report did not decide which side is right.
- Pointer-only 848 mixes variant spellings the reader follows with headwords that have no meaning; not separated.
- The classifier gap (91 hand nouns, 1,448 dictionary-layer nouns): sense text not read, so the dictionary may name more.
- The 295 common words with no key (regional, loans): Wiktionary does not settle them.

Note: none; report and check1.json agree.

### 7.4 Greek (`el`: Modern, Ancient, Koine)

**Checks run.** Charts: Modern 33,174 lemmas, 265,701 form keys, 523,185 rows; Ancient 27,227 / 660,208 / 993,307; Koine 5,461 / 18,056 / 19,315. Every check ran against the raw Wiktionary extracts (kaikki-el, kaikki-grc), because Greek has no built dictionary and `compare.mts` does not apply. Round trip on 500 lemmas per chart: Modern 92.4 %, Ancient 79.6 %, Koine 43.6 % (279 Koine lemmas are not themselves a New Testament form, which the report calls legitimate). Not done: no second dictionary, Koine glosses checked only for emptiness (0 empty), Biblia source not opened, no linguistic judgement, rendering of list-valued cells not seen.

#### Dictionary against the grammar table
Reference is the raw extract. Koine was not compared in these classes.

| Class | Modern | Ancient | Examples |
|---|---|---|---|
| Lemma with no meaning | 1,451 lemmas (2,737 rows) | 4,722 (27,192 rows) | causes, Modern / Ancient: form pointing at a form 950 / 1,378; same word under another pos 267 / 74 (Αβανθίς NOUN in the chart, PROPN in the extract); no extract entry 206 / 180 |
| Pointer only ("form of") | 2,780 lemmas (27,954 rows) | 2,415 (64,301 rows) | παραδίνω "alternative form of παραδίδω"; ἔρημος "Attic form of ἐρῆμος". The builder keeps only the first gloss of the first sense (23 Modern pointers have another real sense) |
| Part of speech differs | 244 (194 NOUN vs PROPN) | 58 | Αβανθίς |
| Lemma not in the extract | 203 | 179 | not listed |
| Accent-only spelling difference | 51 | 23 | αλευριά vs αλεύρια |
| Breve or macron headwords | not reported | 3,851 of 27,227 (14 %) | ᾰ̓γγέλλω beside ἀγγέλλω: 3,084 are meaning-less twins; 2,975 lookup-identity pairs have one spelling with a meaning and one without. The builder strips marks from `word` but not from form-of targets |
| Noun gender: extract states one, no chart row does | 8,541 of 19,349 nouns | 14,664 of 15,674 | αετός reads "nominative singular" with no gender |
| Noun lemmas that differ from the extract (gender from rows is polluted) | 547 | 26 | σκύλος m/n, because the diminutive row σκυλάκι is filed under it |
| Homograph entries merged into one lemma, keeping the first meaning | 151 groups | 229 groups | different gender: 27 (Modern), 34 (Ancient) |
| Extract headword with a meaning that the chart lacks | 0 of 27,696 | 0 of 20,688 | the report says this is not independent |

Koine: 93 of 19,315 rows have a pos that differs from their lemma row's; 69 lemmas occur under more than one pos. Same spelling across charts with disjoint pos sets: Modern/Ancient 82 of 2,251; Modern/Koine 28 of 1,002; Ancient/Koine 134 of 3,308 (δύο is NUM in Ancient, ADJ in Koine). Gender differs in 93, 35 and 51 of those (many true homographs).

#### The tables themselves
- (Fixed on branch 4, see "Fixed" below.) Tense tagging bug in `headerFeatures` (`h.includes('perfect')`): Ancient `Impf,Perf` on 39,646 rows and `Perf,Plup` on 13,819 (ἔλυον reads "imperfect or perfect"; ἐλελύκη "perfect or pluperfect"). Modern header "imperfective" gives `Impf,Perf` on 1,910 rows; 1,508 imperatives take a header tense.
- Modern past: fixed (0 of 38,037 `past` rows lack a tense). Open: 25,792 `perfective`+`dependent` rows (γράψω) have no tense and are labelled indicative; 5,272 verb rows carry two tenses; 53 `past` rows read as present.
- Junk form keys: Ancient 10,973 Latin-script keys (18,009 rows; adikoûsi reads ἀδικέω dative masc. plural). Modern key `-` carries 5,236 rows on 2,811 lemmas. Note text used as a key ("dependent (for simple past)") on 914 lemmas.
- Ancient εἶεν, εἶτε, εἶτον are forms of 1,065 verbs; εἶεν reads first as γίγνομαι "perfect middle/passive optative", and εἰμί is not first (report: check).
- Duplicates: 3,139 Ancient lookup-identity groups; 12 exact Modern repeats (chart plus hand abbreviation list).
- No paradigm: Modern 4,529 of 31,616, Ancient 9,397 of 26,046. Empty or `-` cells: 5,243 / 3,994. List-valued Case/Number/Person cells: 11,551 / 21,812. Cells with two forms, unmarked: 46,011 / 145,982.
- `paradigm()` does not filter by period: with all three charts installed a Koine lemma gains cells (+243,807 in total).
- Contradictory features: forms with a contradictory gender 40 Modern, 15 Ancient, 16 Koine. Forms shared by lemmas of one pos: 9,276 / 29,213.
- Participle headwords tagged VERB with case rows and no VerbForm: 8,769 Modern rows, 51,631 Ancient rows.
- Undeclared: Aspect (135,655 Modern rows), Degree, Adverbial, PronType, Definite, comma-list values.
- Closed class (330 Modern, 308 Ancient tested): 10 Modern thousand-numerals have no confirmed reading; 20 each have a first reading outside the allowed pos (συν, πλην read NOUN; μόνο ADJ; Ancient μήν NOUN, ὦ and ἦ VERB).
- Chart against the extract's own tables: 2,000 sampled lemmas per chart, 0 missing cells (37,030 and 174,801 compared). Faults lie in the extract content and the tag mapping.
- Koine loading, from the code: the extension does not load koine-index.json; Koine there is the compiled core (461 lemmas, 80.2 % of New Testament tokens). GoReview loads it only for el-koi. `createGreekShardLoader` has no Koine mode.

#### The card (sample through the real reader path)
Modern and Ancient sample: 294 sentences, 2,387 words, 19 blank, 0 guesses; in 26 words the reading shown is not the analyser's first. Koine sample: 61 sentences, 1,082 words, 73 blank (6.7 %). Greek has no dictionary line: the meaning is the chart's. Branch 4 changes the form line of 16 words of the first sample and 2 of the Koine sample, each from two tenses to one (*ήθελε* "imperfect or perfect active indicative" becomes "imperfect active indicative"; *Θέλω* "present or perfect" becomes "present"; Koine *ἔφερεν*, *ἤρχου* "imperfect or perfect" become "imperfect"). No English line and no lemma changed.

#### Fixed
Branch 4 (`fix/greek-header-tense`): a table header's tense is read as a whole word, and a row that names its own tense keeps that one. Rows with two tenses: Ancient 54,445 → 980, Modern 5,272 → 89. What is left is the source's own double labels (*ἄνωγα*, header "Epic perfect present": 581 rows; "imperfect pluperfect" 196). Modern imperatives that take a tense from the header: 1,029 → 881 (header "present": left, the traditional name of that imperative). The charts decode their labels when read, so no chart is rebuilt.

#### Lead auditor's notes
Not fixed, each for the owner or for follow-up work: the 25,792 Modern dependent forms (γράψω) shown as indicative with no tense; the junk form keys (10,973 Latin-script Ancient keys, the Modern key `-`); no noun gender on the card; the Koine index that the extension does not load (shared fault 13).

#### Left, and why
- Whether the 3,851 breve/macron Ancient headwords should be merged with their unmarked twins: needs a decision on spelling policy.
- Row-derived noun gender is polluted by diminutive rows: the extract is the only source and the chart cannot settle it.
- Whether Ancient εἶεν/εἶτε/εἶτον should be forms of εἰμί first: the report marks it "check".
- 2,080 Modern "differs otherwise" cases are inflated by extract strings carrying extra text (άλογο n & rare colloquial); not a true count.
- The tokenizer splits Α΄, ͵Α, ό,τι; the pointer detector is a text pattern, so pointer counts are approximate.

### 7.5 Albanian (`sq`)

**Checks run.** Check 1, check 1-extra and check 2 ran over 1,540 rows (1,518 distinct lemma,pos): 1,352 lexemes plus 188 closed-class lexemes, with 23,055 paradigm cells and 14,737 written forms. Counts equal the adapter's and sqIndexProblems() is empty. Round trip: 1,516 / 1,518 (vete PRON reads vetë; duhem VERB reads dua). Not run: class comparison, closed-class lemmas against dictionary tables, multi-word forms (16,534 verb, 149 noun skipped), the "check" items, guesser, Gheg, clitic clusters.

#### Dictionary against the grammar table
| Class | Count | Examples |
|---|---|---|
| Lemma with no dictionary key | 289 (277 of 288 distinct are headwords nowhere in the raw Wiktionary extract) | mur, student, kryesor, përmes, fort, studioj, Shkodër |
| Appears only as a form of a differently spelled entry | 11 | kamarier of kamerier, shëtis of shëtit, ide of hide |
| Entry only a "form of" | 28 | 28 participle adjectives point at the verb: i hapur → hap, i pasur → "kam, pata", i dashur → dua |
| Part of speech differs | 35 strict, 37 loose | bukur, lehtë, vështirë (table ADV, dictionary ADJ); mat VERB (dictionary noun "seacoast"); sa ADV (PRON); ndaj ADP (verb "to divide"); do PART (PRON "some") |
| Gender differs | 4 mismatch, 1 partial, of 631 | fëmijë (table m, dictionary f); mësuese (f, m); oborr (m, f); pasuri (f, canonical m); gotë (f, f/m) |
| Noun gender against the sq-noun template | 1 of 525 | |
| Headword spelling differs | 88 "other" (all articulated adjectives, artefact); 7 case only | shtunë / Shtunë |
| Plural differs or missing | 56 of 444 disagree; 40 nouns have no table plural where the dictionary lists one | gjak gjakra, mish mishra, çaj çajra, pranverë pranvera; kokë: table koka, dictionary kokë; luftë: lufta / luftëra |
| Definite form differs | 5 of 495 | kafe table kafeja / dictionary kafja; martë, enjte table marta, enjtja / dictionary "e marta", "e enjtja" |
| Aorist 1sg / participle differ | 3 of 229 / 2 of 230 | pres table prita, pritur / dictionary preva, prerë; thyej thyeva / theva; dridhem dridha, dridhur / drodha, dredhur |
| Dictionary verb-table forms with no analyser candidate | 2,512 of 7,863 | admirative imperfect 1,177 of 1,177 (punuakësha); admirative present 510 of 1,164; optative present 505 of 1,163 (hapsha); vowel-verb imperfect 23 of 47 (lë: lija, linte; vë: vija; zë: zija) |
| Dictionary noun-table forms with no candidate | 356 of 4,262 | ablative indefinite plural 88 of 499; definite nominative plural 82 of 502 |
| Closed headwords unreached with no confirmed reading | 124 of 153 | njëzetetre, tridhjetetre, gjashtëdhjeteshtatë; cilido, çëdo, ciladoqoftë, gjithkush; përmby, cuk, kënd; ndjerë, falë, ka (only VERB readings) |
| Dictionary headwords never returned | 9,137 of 10,398 | the table has 1,518 rows, so most of Wiktionary is outside it |

#### The tables themselves
- Duplicate rows: 22 (lemma,pos) pairs, 14 identical, 8 contradictory (nuse, arsye explicit forms; i verdhë, i mençur, i rëndësishëm, i parë feminine or plural; rregulloj, shqiptoj nonActive flag).
- Missing cells: 25 of 1,283 lemmas have no paradigm (PRON 14, ADJ 9, VERB 2). Empty cells 0. 22 verbs (lë, vë, zë, blej, fshij, kthej, arrij) have an imperative 2pl and no 2sg. 46 nouns (familje, mendje, grua, pallto, euro) lack indefinite genitive-dative and ablative singular.
- Two forms in one bundle, unmarked: 31 bundles in 9 lemmas (pjek poqa/pjeka, thërras thërrita/thirra, ngas, lindem, ne/neve, ju/juve, arsye).
- Contradictory written forms: 0.
- Undeclared: 4 feature key=values on forms: Poss=Yes (39 forms), Clitic=Yes (7), PronType=Ind (26), PronType=Neg (3). In paradigm cells VerbForm=Ger (278), Clitic=Yes (12).
- Articulated adjectives: 65 of 74 have a matching dictionary canonical, 9 none (i shkurtër, i ngushtë, i shpejtë, i lirë); 0 disagree.
- Irregular verbs (21 lemmas): 442 of 886 forms missing (50 %); regular (184): 2,070 of 6,977 (30 %). Worst: bie 46/64, lë 41/53, rregulloj 39/39, mund 36/37, pres 36/50, mbyt 36/58.

#### The card (sample through the real reader path)
226 sentences, 2,618 words: 165 blank (6.3 %), 106 guesses, 91 confirmed words with no dictionary line (8 with no meaning at all), 13 through a hop. Branch 1 changes the first line on 13 words (*gjithë*, determiner: adjective "whole, entire" becomes pronoun "all, everybody").

#### Fixed
Branches 1 and 5 only. Branch 5 removes the false conflict on the subjunctive, where the dictionary writes the particle (*të krijoj*) and the rules do not: conflicted verb cells in a 215-verb sample 1,237 → 215 (section 6, fault 2). Branch 2 gives 15 senses back after a rebuild.

#### Left, and why
- mësuese and oborr: the dictionary contradicts itself (sense gender vs its own template and definite), so Wiktionary does not settle them.
- pres: two verbs ("wait", "cut") may be mixed (prita, pritur vs preva, prerë); marked "check".
- Dictionary-side faults: rregulloj (all 39 forms spelled regulloj), përfundoj, vëlla and gju tables with label rows ("dialectal", "Calabria"), Gjermani and Mark with other words' forms, typo shkkëmbimi.
- Some dictionary "plural" rows are really definite forms (kufij / kufijt): check.
- mund: the dictionary table is a different verb (homograph).

Note: the report's table says "key only as form-of pointer 28" and closed-unreached "124 of 153". check1.json has formOnly 28 and pointerOnly 2, and closedUnreached 158 of 293 closed headwords; the JSON figures are different measures, both kept.

### 7.6 Hebrew (`he`: Modern and Biblical)

**Checks run.** Biblical chart: 9,200 lemma ids, 52,687 form keys, 56,967 readings. Modern chart: 14,456 lemma ids, 157,329 form keys, 188,693 readings. Dictionary: 41,288 entries. Extraction gave 24,099 rows (9,629 Biblical, 14,456 Modern, 14 hand rows). Round trip of lemma strings (500 per chart): Biblical 245 hit (49.0 %), Modern 437 (87.4 %); form-side round trip 665 of 665 Biblical, 799 of 799 Modern. All dictionary, duplicate, paradigm, feature and closed-class checks ran. Biblical Aramaic sits inside the Biblical chart (711 ids with an Aramaic reading, 702 Aramaic only) and is reported in the arc section. Not done: no meaning, pointing or gender judged by hand; no Biblical table to check cells against; no Modern lemma gender or aspect exists.

#### Dictionary against the grammar table

| Class | Biblical (of 9,629 rows) | Modern (of 14,470 rows) | Examples |
|---|---|---|---|
| No dictionary key | 3,881 (40.3 %) | 157 (1.1 %) | Biblical: הֹדוּ PROPN "India", סַרְגּוֹן PROPN "Sargon", שָׁדַף VERB "scorch, blight". Modern: ids built from non-words (51 with Latin letters, e.g. "יען with first-person singular personal pronoun as possessor") |
| Key has only form-of or pointer entries | 306 | 191 | Modern: defective-spelling ids pointing at the real entry; 108 get a meaning after one hop, 83 none |
| Same-pos entry with its own senses | 4,065 | 13,618 | |
| Other pos, loosely compatible (NOUN/PROPN) | 422 | 53 | |
| Other pos, incompatible | 955 | 451 | Biblical דָּל NOUN "door", dictionary ADJ "weak, poor"; רָמָה VERB "beguile", dictionary NOUN "highlands". Modern כִּפָּה NOUN (defective spelling of כיפה), dictionary VERB "to overturn" |
| Entry is itself only a pointer | 6 | 185 | |
| Headword differs only in vowel points | 898 of 4,269 | 3 of 13,621 | מִשְׁבֵּר vs מַשְׁבֵּר; נְכַס vs נֶכֶס; שָׁנֶה vs שָׁנָה, שֵׁנָה |
| Headword differs in dagesh / plene or defective / meteg | 14 / 12 / 2 | 0 / 0 / 0 | dagesh מִנְּזָר vs מִנְזָר; plene גֻּלָּה vs גּוֹלָה; meteg שִׁבֹּ֫לֶת vs שִׁבֹּלֶת |
| Headword identical | 3,326 (77.9 %) | 13,611 | |
| Same-pos record but no canonical form | 17 | 463 | Modern: acronyms, multi-word entries, names |
| Noun gender contradicts (chart m, dictionary f, or the reverse) | 41 of 2,505 compared | 0 (chart states none) | תַּרְשִׁישׁ m vs f; תֵּימָן f vs m. In the one sample checked, אִשָּׁה "an offering" (m) matched Wiktionary's "woman" (f): a homograph, not an error (report: check) |
| Gender partial overlap / no matched record | 102 / 633 | n/a | |
| Verb binyan: dictionary's `construction-*` tags include / contradict | 564 / 51 of 615 | n/a | לָחַשׁ read Hitpael, Piel; dictionary construction-pa'al. The report says a mismatch is partly expected, BDB roots cover many binyanim |
| Gloss shares no content word with the dictionary's first sense | 3,177 of 5,442 (58.4 %) | 928 of 14,077 (6.6 %) | Biblical בָּצֵק "swell" vs "dough"; תְּקֵף "grow strong" vs "to attack". Modern: 721 are because the chart gloss is itself a spelling pointer |
| Reader lands on a different word's key | 554 rows have a key with several same-pos records | 691 of 14,456 (280 skipped a right-pos entry of the id's own word) | עֹז NOUN gives "female goat"; רִגֵּל VERB "to spy" gives "foot, leg"; מְעֹרָב ADJ "mixed" gives "west" |
| Homograph ids pooled in one lemma | 554 | 912 (6.3 %) | Modern שִׁטֵּר and שָׁטַר are one VERB lemma |

Counts for "no key" split by pos (Biblical): PROPN 1,577, NOUN 1,489, VERB 614, ADJ 116. Of the 3,881, 900 have a same-pos key that matches once ו and י are deleted (an upper bound; includes false friends such as גַּף "wing" / גוף "body"); 2,219 have nothing. "Form of" pointing at a missing headword and dictionary headwords the analyser never returns were not measured for Hebrew.

#### The tables themselves
- Duplicate (lemma, pos): Biblical 705 groups (identical 108, gloss-only 311, contradictory 286: gender 81, binyan 205); Modern 638 groups (identical 2, gloss-only 628, contradictory 8, all period label). Biblical contradictions are mostly different words with one headword (אָהַל ids 166/167).
- Biblical reading pos differs from its lemma row's pos: 429 of 9,629 rows (1,742 tokens); כֵּן ADV 324 times (row PART), גַּם ADV 79 (row PART), מִן PRON 46 (row ADP).
- Missing cells: no paradigm Biblical 1,722 of 6,703 inflecting rows, Modern 3,665 of 11,948. Modern verb grids: 27 of 4,179 partial, 127 cells missing (יכל Fut has only 1/Sing; בִּקֵּשׁ Past only 3/Sing).
- Not-a-word cells in Modern: 3,653 of 157,329 form keys: 3,542 contain a space, 59 join two spellings with a backslash, 12 hold Latin table text ("אַל + Second person future tense" is on 2,076 verb lemmas), 1 key is "-" (445 verb lemmas).
- Two-form cells: Biblical 3,706 (3,870 variants are spelling, 514 another word-form per report); Modern 42,700, where possessed cells pool singular and plural (כַּלְבָּהּ with כַּלְבוֹתֶיהָ, כְּלָבֶיהָ).
- Contradictory forms: Biblical 1 noun form with both genders (חִתִּית), 68 forms read in two binyanim of one lemma (הֵחֵל Hifil/Nifal). Modern: none readable.
- Forms of several lemmas, same pos: Biblical 1,055 of 53,712, Modern 4,550 of 163,278.
- Modern chart structure: 5 lemma ids with a slash (ו/או|CONJ, אפק /אופק m|NOUN, ביער /בער|VERB, הועדף /העדף|VERB, מותן /מתן|NOUN) sit in no shard; 970 lemma rows have a spelling pointer as gloss, 115 an abbreviation pointer; 45 have an empty gloss; 1,605 contain a space.
- Invisible direction controls: 16 dictionary canonical forms carry them and the same 16 are printed as the card lemma (Modern).
- Undeclared features (readings): Biblical KEY VerbForm 24,607, PronType 179, NounType 489, NumType 487, PartType 178, Polarity 80; 18 Biblical binyan values (Polel 134, Hitpolel 98, Poel 69, Pilpel 46 and others); Aramaic KEY VerbForm 702 and 15 binyan values (Peal 359, Hafel 106, Pael 77); Modern KEY VerbForm 74,014, Poss 51,795, Polarity 2,076, Voice 1,640. Readings with no feature: Biblical 5,897 of 56,967, Modern 2,618 of 157,069. Ignored Modern labels include prefix 316, suffix 278, imperfect 111, vav-consecutive 111.
- Closed class: Biblical 270 lemma rows, Modern 334. No gap found: 0 of 225 current closed headwords unreached by key once the Modern index is installed; 3 are unreached by key and pos, all with a confirmed reading in an allowed pos.
- Chart against Wiktionary's own tables (Modern): 2,000 sampled lemmas, 67,792 cells, 0 missing.
- Irregular verbs: not reported separately.

#### The card (sample through the real reader path)
Modern: 208 sentences, 1,850 words, 80 blank (4.3 %); in 395 words (21 %) the reading shown is not the analyser's first, the largest such count of any language. Biblical: 54 sentences, 825 words, 0 blank, 31 with no dictionary line, 22 through a hop. Branch 1 changes the first dictionary line on 7 Modern and 18 Biblical words, nearly all because the entry of the reading's own word class now leads (*דָבַר*, verb: "thing" becomes "to speak"; *כָּפַר* "village" becomes "to cover"; *אַל* "god" becomes "not, do not"; *שֶׁבַע* "a female given name" becomes "seven").

#### Fixed
Branch 1 only. Branch 2 gives 167 senses back after a rebuild (150 entries had no other meaning).

#### Lead auditor's notes
The Modern wrong-word fault (*עֹז* "female goat" for "might") is not fixed. The dictionary is keyed by the unpointed spelling, the card asks for the defective spelling before the full one, and the first key with a meaning wins. The runtime already has a hook for telling the words of one key apart (`headMatches`, used by Arabic); giving Hebrew one would need the pointed headword compared with the chart's, and 898 Biblical headwords differ from the dictionary in pointing alone. That is a design decision with a linguistic judgement inside it: owner question below.

#### Left, and why
- The 898 Biblical "same letters, different vowel points" rows: 580 share no content word with any dictionary sense, so they may be different words. Only a Hebrew reader can tell.
- Biblical meaning mismatch (3,177 rows) is English word overlap against Modern Wiktionary; it is a lower bound of agreement, not a count of wrong meanings.
- The 900 plene/defective repair candidates include false friends; unsettled.
- Some dictionary canonical forms carry stray text ("רָקַד ." , "מְצוּדָה f."); the report gives no count.
- Biblical noun gender in the report is derived from form codes by the auditor, not stated by the chart.
- Comparator problems the report lists: the old `spellMarks` 12,922 figure and `viaVariant` 13,074 are artefacts; `posLoose` hides 422 name/noun disagreements; 343 dictionary entries have no pos.

Note: `compare.mts` run unchanged gives noKey 4,338 (combined, both charts); with the Modern index installed the report gives 4,038. The Biblical and Modern figures above come from the per-chart files (3,881 + 157 = 4,038).

### 7.7 Latin (`la`)

**Checks run.** Both checks ran. The analyser has 52,374 lexemes, 52,039 distinct (lemma,pos), from layers seed 1,924, full 38,300, Lewis & Short 12,053, names 97. Round trip 52,357 of 52,374 (17 failures: 7 -io verbs with a bad infinitive such as transpicio, praeicio; 4 L&S eo-compounds such as posteo; 4 lemma strings that are not words such as Isai., Beth-horon). Not run: no linguistic judgement; noKey rows were not looked up one by one; paradigm() returns only the first lexeme of a homograph pair.

#### Dictionary against the grammar table
- Of 52,039: ok 25,899. No dictionary entry (noKey) 20,402 (39.2 %): full layer 14,456 of 38,006, L&S 5,840 of 12,042, seed 48 of 1,474. Examples: Biblical names (Moab, Esau, Iuda); solemnitas and caeremonia (dictionary has sollemnitas, caerimonia); 786 reachable under a looser spelling.
- Only a "form of": 4,420 (residue adverb is a form of residuus; diverso of diversus; amissus of amitto). Pointer only: 1,924 (gleba "alternative form of glaeba", conluctor, adpertineo). The report says mostly Whitaker's variant spellings kept as lemmas.
- Part of speech differs: 911 strict, 407 loose. The report counts 1,318 splits: NOUN to ADJ 265, ADJ to NOUN 181, ADJ to VERB 137 (diiunctus, conprimens). The tables have no DET; the dictionary has 389.
- Gender: 14,038 compared, 207 mismatch, 270 partial. Examples: lanx (m vs f), Narbo (m vs f), Emmaus (m vs n).
- Class: 18,086 compared, 81 mismatch.
- Spelling: case 378, other 172. Macrons: of 24,217 matched rows 16,951 differ in vowel marks only (analyser lemma has none). 176 L&S lemmas and 2 names keep `j`.
- Dictionary headwords never returned: 14,804 of 37,671. Closed: 148 unreached; 93 no confirmed reading (egomet, ipsemet, quisnam), 30 read only as another pos (spe as spes, re as res).
- Dictionary table forms the analyser misses: 23,548 of 503,001 (4.7 %), across 4,195 of 4,807 verbs; the 60 verbs marked irregular 1,050 of 6,379. 3,948 2sg passive imperfect in -bare (ferēbāre); about 12,100 perfect-system forms (961 rows state no perfect part: obtexo, intraho); 1,242 archaic sigmatic forms (dīxō); possum, sum (siem), fero (tetul-) lose many. Nouns 2,269 of 119,758.
- Pack runtime gloss on 150 seeded rows per class: dictionary meaning for 0 of 150 noKey, 134 of 150 formOnly, 150 of 150 each of pointerOnly, posStrict, posLoose. Of 150 random rows 96 (64 %) got one.

#### The tables themselves
- Missing cells: 1 lemma of 48,391 has no paradigm; 0 empty cells; 0 nouns missing cells.
- Duplicates: 319 repeated (lemma,pos), all contradictory (Rebecca: m, indeclinable, no gloss in the full layer; f, declension-1 in the names layer).
- Two forms in one cell unmarked: 5,147 bundles in 221 lemmas (capio ceperis | capseris).
- Contradictory forms: 3,265.
- Undeclared features: the pack declares only Case and Gender. Undeclared: Number on 4,177,351 of 4,246,796 cells, Tense, Mood, Voice, Person, VerbForm, Degree, PronType, NumType, Reflex, Case=Loc.
- Closed class: tables hold 426 closed-class words, 0 DET.
- Placeholder lemmas on cards (zzza, zzzus, zzzet, zzzeo, zzz): fixed on branch 6, see "Fixed" below. Seed names Iordanem, Philisthinorum are inflected forms stored as lemmas. Names (Rebecca, Lia, Athenae) carry default gender m, no genitive, no gloss in the full layer.

#### The card (sample through the real reader path)
274 sentences, 2,346 words: 0 blank, 1 guess, 2 with no dictionary line, 11 through a hop. First dictionary line of another word class on 31 words after allowing for Wiktionary's headings. Branch 1 changes the first line on 26 words: *ut*, *cum*, *ne* as subordinating conjunctions now lead with the conjunction (*ut* "how? in what way?" becomes "how, that, so that").

#### Fixed
Branches 1, 5 and 6. Branch 6 (`fix/latin-placeholder-stems`): Whitaker's word list writes "zzz" where an entry has no such stem, and the builder wrote that placeholder into 23 rows as if it were letters. *Adae* was read as the lemma "zzza", *collibuit* as "zzzet", *memordit* as "zzzeo", *deterius* had a second reading "zzz"; the tables of *novi*, *gnovi*, *commemini*, *conmemini*, *perodi* listed 88 to 95 forms each on the stem "zzz" (zzzo, zzzis, zzzit), *epos* 10 of 13 and *expes* 115 of 122. The builder now builds a row only from the stems the entry has: a verb with no present stem is named by its perfect (*novi*, *memordi*; the impersonal by its third person, *collibuit*) and its table holds the perfect system only; *Adae* takes the nominative Whitaker states for it in the entry itself ("NOM S => Adam"); an adverb with no positive gives its comparative and superlative as headwords (*deterius*, *deterrime*). The word list was regenerated with the builder (it reproduced the committed file byte for byte before the change): 24 rows are removed and 25 written (the 23 that held the placeholder, the new row "Adam, Adae", and the indeclinable row "Adam", whose Vulgate count of 47 moves to the new row); no other row and no order changed, and no row holds the placeholder. Three things a learner could notice: *epos* and *expes* are now written as indeclinable (the row format has no way to say "nominative and accusative only"), so *epos* is offered in every case and *expes* shows no case; the two rows *multae* "many women" and *multi* "many men", which had no headword, are gone (the words are read through *multus* as before). Branch 5: in the "All forms" table the cells marked as a conflict in a 495-word sample fell from 18,213 to 848 (noun 1,390 → 133, verb 14,094 → 556, adjective 2,729 → 159); nearly all differed from the dictionary only by its length marks (*proditoris* / *prōditōris*). Branch 2 gives 493 senses back after a rebuild.

#### Left, and why
- 20,402 noKey rows: the report did not check them one by one.
- solemnitas against sollemnitas, caeremonia against caerimonia: the report marks "check".
- The 3,265 contradictory forms and 319 contradictory duplicates need a person to pick a side.
- The comparator reads only the first row of a repeated pair (32 gender and 20 class mismatches are cleared by a later row).

### 7.8 Hindi (`hi`)

**Checks run.** Check 1 (dictionary against table) and check 2 (table consistency) ran over 2,975 rows (2,947 lemmas) read from 17 word lists, with no chart. The analyser round trip passed 2,975 / 2,975. A reader-gloss probe and a nukta/chandrabindu fold probe also ran. Class and aspect comparisons did not run (vacuous for Hindi), and the reader probe used `forms=[lemma]` only.

#### Dictionary against the grammar table
| Class | Count | Examples |
|---|---|---|
| Lemma with no dictionary entry | 231 (7.8 %); 211 under no fold, 48 of those PROPN names | सिवा ADP, शरबत NOUN, घड़ा NOUN |
| Spelling only (dictionary has it under another spelling, card gets no meaning) | 20 | nukta (13): बुखार / बुख़ार, मुर्गा / मुर्ग़ा, कब्र / क़ब्र; chandrabindu vs anusvara (7): रँगना / रंगना, भाँजा / भांजा, गूँज / गूंज |
| Entry is only a "form of" | 34, all reach a meaning after one hop | no examples in the report |
| Own entry is only a pointer | 43 | no examples in the report |
| Part of speech differs | 83 loose, 31 strict | table ADP, dictionary ADV: पहले, बाद, ऊपर (21 rows); बीच, ओर, तरह ADP / NOUN |
| Gender: no common value | 26 of 1,532 compared (42 partial; dictionary silent 44) | गाल (table m, dictionary f), मटर (m, f), दोपहर (f, m), पतंग (f, m) |
| Headword spelling differs | 0 | the check always passes (artefact) |
| Class / aspect | not compared | |

When the pos does not match, the card shows another word's meaning: गिरा ADJ ("fallen") shows "sound, voice"; तला ADJ ("fried") shows "bottom"; सूखा NOUN ("drought") shows "dry".

The analyser cannot read the dictionary's own table forms. Verbs: 3,183 of 15,384 forms (20.7 %), all 452 verbs affected. Nouns: 246 of 5,310 (4.6 %), 213 only guesses for another lemma. The generator writes दवाइयाँ, जुलाइयाँ but analyze reads them as दवाइ?, जुलाइ?. Unreadable: नताइज, सवालात, अफ़सरान.

The report gives no count for "form of" pointing at a missing headword, and none for dictionary headwords the analyser never returns (check1.json has 16,136 of 18,981 keys, which the report treats as comparator-limited).

#### The tables themselves
- Missing cells: 0 empty cells. 3 of 2,749 lemmas have no paradigm (चाहिए, माँ, गेहूँ). Case=Voc x Number=Sing is missing from all 1,703 noun paradigms, although the layout has the cell and the paradigm note names it (लड़के!).
- Seven verb cells are missing from all 452 verbs: progressive करते-करते, feminine infinitive plural करनीं, four agentive -नेवाला forms, -इयो requests (करियो, दियो).
- Duplicate rows: 2 (lemma,pos) pairs listed twice, both #2 homographs (बिल identical but gloss; हार f "defeat" / m "necklace"). One pair differs only by nukta (राज / राज़).
- 998 lemmas have a cell with two unmarked forms (chandrabindu/anusvara, ए/ये, ई/यी, final nasal, मुझे/मुझको).
- Contradictory forms: only हार. 75 written forms belong to two verb lemmas (जाना, लगा). 3 lemmas have listed forms not in their paradigm (यही, वही, दीया).
- Used, not declared: the pack declares only Gender{Masc,Fem} and Case{Dir,Obl,Erg}. 33 of 38 key=value pairs on cards are undeclared (Number, VerbForm, Person, Mood, Tense, Voice, Polite, Aspect, PronType, Poss; Case=Voc 88 forms, Dat 24, Gen 6).
- Closed class: table 241 rows. Of 84 unreached dictionary closed headwords: 15 have a confirmed closed reading (वो, उसी, जिनमें); 9 only outside the set (सातों, तीनों, चारों NOUN; तले, सो as VERB); 7 only unconfirmed (पे, निनानवे, मानों); 47 no candidate (प्रति, यद्यपि, अतएव, इकत्तीस, अरब, खरब, काश, व); 6 hyphenated, split by the tokenizer.
- Irregular verbs: three irregular rows miss 30 of 120 forms (25 %), against 20.7 % for macro-only verbs.

#### The card (sample through the real reader path)
236 sentences, 2,682 words: 116 blank (4.3 %), 21 guesses, 15 with no dictionary line, 73 through a hop. Branch 1 changes the first line on 4 words (*अगर* "agarwood" becomes "if"). Branch 2, with the dictionary rebuilt, changes 60 more, all for the better: *मेरा* "I" becomes "genitive of मैं; my, mine", *हमारा* "we" becomes "genitive of हम; our", *चाहिए* "to want, desire" becomes "... should, ought to".

#### Fixed
Branches 1, 2 and 7. Branch 7 (`fix/hindi-ii-plural-lemma`): going back from a plural in -इयाँ / -इयों to its lemma, the reader wrote the long vowel as the sign ी even after a vowel (मिठा + ी), found no such word and guessed. One line in `src/adapters/hindi/morph-noun.ts` now writes the letter ई there, the inverse of what the table already does. Of the 366 noun forms the Language Store's round trip names as not giving back their lemma, 186 now do (184 as the first reading); the other 180 are older spellings with a written glide that the pack's own table lists and its reader does not accept (*जुलायी* for *जुलाई*, *जनतायेँ* for *जनताएँ*): left, owner question below. Not fixed either: the 20 words that miss their entry by a nukta or chandrabindu (the dictionary's keys keep those marks, so a repair is a change to how every Hindi key is built: owner question below).

#### Left, and why
- The 26 gender splits: the dictionary gender is a union over senses (21 of 42 partial are homographs, e.g. शाम, साल), so Wiktionary does not settle them.
- The 211 no-key lemmas: no reference; the 48 names and words like सिवा need a native check.
- Which spelling is wanted where two forms share a cell (chandrabindu or anusvara; मुझे or मुझको).
- The 47 closed headwords with no candidate: not judged.

Note: none; report and check1.json agree.

### 7.9 Spanish (`es`)

**Checks run.** Both checks ran over 1,818 (lemma,pos) rows (1,816 in tables plus 2 engine-only bases, satisfacer and asir; NOUN 866, VERB 358, ADJ 210). The round trip read 1,816 of 1,818. Class and aspect were not compared (0 compared). Not run: engine-derived lemmas are not in lemmas.jsonl; the noun check uses plural rows.

#### Dictionary against the grammar table
- Of 1,818: ok 1,740. No dictionary key 29.
- Entry only a "form of": 14 (13 reach a meaning after one hop). Pointer only: 10.
- Part of speech differs: 27 loose, 8 strict. The report says many are convention (AUX/VERB, SCONJ/CONJ, contractions).
- Wrong-sense dictionary line on closed-class and ambiguous lemmas: 35 rows. los DET shows "plural masculine or neuter pronoun"; les PRON "the (plural)"; lo PRON "neuter definite article"; al ADP "initialism of América Latina" first; creyente NOUN only adjective senses.
- Hop reaches another lemma's meaning: sobrina (analyser "niece", dictionary line "nephew"); peor ("worse" / "bad"); baleada empty; tu "apocopic form of tuyo" plus unrelated "Tren Urbano".
- Gender: 858 compared, 817 agree, 36 partial, 1 mismatch, 4 dictionary silent. Refined over 866 nouns: 21 partial, 1 disagree. naranja (table f, dictionary f fruit + m colour); final m / m + f; capital f / m + f; pez m / m + f. cliente, líder, testigo (table m/f, dictionary m only); policía (m/f against f only); moto (f against m "milestone").
- Spelling differs by capital letter only: 12 (proper nouns).
- Dictionary headwords never returned by the analyser: 89,962 of 92,057 (coverage, not an error). Closed ones: 87, of which 35 no candidate, 34 only unconfirmed guesses, 8 confirmed outside the closed set, 10 confirmed closed-class forms. Examples: ello read as ellar|VERB, demás as demar|VERB; aquél, ése, ídem, apud, maguer no candidate.
- Dictionary table forms the analyser misses: verbs 123 of 47,718 forms (38 non-combined, 17 verbs). acostar 7 (dictionary table mixes in acosto; analyser has only o>ue); haber habe, habed; huir huis, hui; elegir electo/electa, bendecir bendito/bendita read as other lemmas. Noun plurals 26 of 875 miss: 20 masculine plurals on a feminine record (hija → hijos, madre → padres), 6 capitalised or other (Navidad → navidades, Pascua → pascuas).

#### The tables themselves
- Missing cells: 0 empty cells. 1,439 of 1,439 inflecting lemmas have a paradigm. 5 lemmas lack 9 expected cells (haber 5 imperatives, caber 1, poder 1, no plural cell for espíritu, taxi).
- Duplicate rows: 0 of 1,716. Contradictory forms: 0 of 866 nouns.
- Two forms in one cell with no note: 7 (haber ha/hay, criar crié/crie, freír frito/freído).
- Shared forms: 87 forms belong to 2+ lemmas of the same pos (ser/ir, abuela/abuelo, casa/caso). The report calls it information.
- Features: the pack declares Gender, Number, Tense, Mood, Person, VerbForm. The lexicon uses 7 undeclared keys (PronType, Poss, Case, Polarity, Aspect, Definite, Polite). Generated cells use Variant (4,356), Variety=Voseo (1,087), Polite (724). No undeclared value of a declared key.
- Closed class: table 158 (PRON 37, DET 33, ADP 23, CONJ 9, SCONJ 7, NUM 49). éste reads only as ser|AUX.
- Irregular verbs: the 63 verbs on an analyser stem list agree with the dictionary's alternation class.

#### The card (sample through the real reader path)
228 sentences, 3,006 words: 46 blank, 243 guesses (8.1 %, the highest share: the guesser invents verbs), 2 with no dictionary line. Branch 1 changes the first line on 128 words: *los* and *una* as articles now show the article's meaning through *el* and *un* (they showed pronoun senses), *al* "initialism of América Latina" becomes "contraction of a + el", *si* "abbreviation of Sinaloa" becomes "if, whether". Branch 2 with the dictionary rebuilt changes 11 more.

#### Fixed
Branches 1 and 2 (382 senses; 284 entries had no other meaning).

#### Left, and why
- Gender on multi-sense nouns (naranja, pez, capital) needs a rule: one gender per lemma in the table, per sense in the dictionary.
- cliente, líder, testigo and policía: the report flags "check" for the dictionary gender.
- The 35 wrong-sense closed-class rows are Wiktionary content, not table errors.
- The report did no linguistic judgement; glosses were compared for about 16 words through the real reader.

### 7.10 German (`de`)

**Checks run.** Both checks ran. The table has 3,607 distinct (lemma,pos) from 4,010 raw rows (NOUN 1,468, VERB 847, ADJ 359). The round trip through the analyser read 3,607 of 3,607. Class was not compared (0 compared) because the class test never matches German tags. Not run: the 76,324 dictionary headwords the analyser never returns were not put through analyze.

#### Dictionary against the grammar table
- No dictionary entry (noKey): 68. 33 PROPN (Perez, Amminadab), 19 NOUN compounds, 10 VERB, 4 ADJ.
- Entry is only a "form of": 51. 12 agent nouns show the verb's meaning (Lehrer "to teach", Fahrer "to go at speed", Leser "to read"). Lehrerin has nothing.
- Only a pointer: 13.
- Part of speech differs: 27 strict, 103 loose. The report says 27 + 8 of the loose ones are convention (the dictionary has no SCONJ or AUX). Wrong-pos meaning: Vertrauen, Lachen, Erbarmen (NOUN) get the verb's gloss; nächst (ADJ) "besides, in addition to"; lieber (ADV) "dear"; gekocht "cooked, fucked".
- Gender: 1,398 compared, 1,314 agree, 62 partial, 4 mismatch. The 4 mismatches are adjectival nouns (Fremder filed under the masculine headword, table has Fremde).
- Inflection differs: 3 verb-class (verschieben: table weak, dictionary strong); 7 noun weak/not-weak (Autor, Elbe, Papagei); 5 genitives (Fahrstuhl: Fahrstuhles / Fahrstuhls; Same: Samens / Samen); 4 superlatives (spannend: table spannendest, dictionary am spannendsten); auxiliary differs for 69 verbs (stehen: table one, dictionary both); "no plural" in the table where the dictionary lists one, 84 of 148 (Blut, Gepäck, Polizei).
- Spelling differs by case only: 12. 7 of them come from a wrong-pos entry (Vertrauen, letzt, lieber).
- Dictionary headwords never returned by the analyser (closed class): 290 of 507. 176 no candidate (NUM 119, ADP 30, CONJ 13, PRON 9), 88 only unconfirmed, 8 confirmed outside the allowed set. Examples: zweiundzwanzig, hunderttausend; solch, via, insofern, ergo.
- Dictionary table forms the analyser misses: verbs 372 of 11,509 (3.23 %); nouns 88 of 4,675 (1.88 %), plus 241 only unconfirmed. Examples: strong preterites of bellen (12 of 25), melken (8 of 20), stehen and its separable compounds (5 of 22); erinner, erinnrest.

#### The tables themselves
- Missing cells: none. All 2,706 inflecting lemmas have a paradigm, 0 empty cells. 28 indeclinable adjectives (rosa, zwei, lila) lack a Pred cell. No paradigm for any of the 24 multi-form pronoun lemmas.
- Duplicate rows: 507 (lemma,pos) listed more than once. 436 identical, 36 contradictory (13 NOUN, 16 VERB, 7 ADJ), mostly lexicon-course.ts rows against the main lists. The merge keeps the main row.
- Two forms in one cell with no note: 1,749 cells in 1,183 lemmas (dative -e, genitive -es/-s, imperative mach/mache).
- Contradictory features: 6 form-lemma pairs with two genders (Lebtag, See, Erbe); 26 forms with two verb classes (hängen, schaffen). 1,309 forms are shared by 2+ lemmas of one pos (1,240 detached-prefix readings, 69 other).
- Undeclared features: the pack declares only Case and Gender. Undeclared keys on 45,421 form entries: Number (49,886), VerbForm, Person, Decl, Tense, Mood, Degree, PronType, Poss.
- Closed class: 8 confirmed outside the allowed set; words read as another pos (entsprechend read as entsprechen, voller as voll).
- Irregular verbs: strong/irregular/mixed verbs miss more table forms (252 of 5,912, 4.26 %) than weak ones (120 of 5,597, 2.14 %).

#### The card (sample through the real reader path)
220 sentences, 2,721 words: 12 blank, 136 guesses, 1 with no dictionary line. Branch 1 changes the first line on 30 words: *wollen* (auxiliary) "wool; woolen" becomes "to want", *alle* "finished; gone" becomes "all", *lieber* "dear" becomes the adverb through *gern*. Branch 2 with the dictionary rebuilt changes 14 more: *Lehrer* "to teach" becomes "agent noun of lehren: one who teaches, teacher", *Lehrerin* (no meaning) gets one, *Forscher* "to research" becomes "agent noun of forschen: researcher".

#### Fixed
Branches 1, 2 and 5. Branch 2: 949 senses, 841 entries that had no other meaning. Branch 5: the weak and mixed adjective cells, which the dictionary writes with the article (*der träge*), are no longer a conflict with the rules' *träge*: conflicted adjective cells in a 231-adjective sample 16,947 → 328 (nouns 50 → 37, verbs 109 → 48).

#### Lead auditor's notes
One class changes in a way the owner should see: adjectival nouns that the dictionary files under the masculine form. *Erwachsene* showed "adult, grown-up" (taken from *Erwachsener* by a hop); with branch 2 it shows the dictionary's own line for that spelling, "female equivalent of Erwachsener: female adult". The table's lemma is the neutral *Erwachsene*; the dictionary has no such neutral entry.

#### Left, and why
- Heide and Mosel gender, acht ADJ "eighth", and 11 course ADV interjections were only flagged. The report did no linguistic judgement.
- The 36 contradictory duplicates need someone to say which row is right.
- Table "no plural" against dictionary plural (84 of 148) is not settled by Wiktionary alone.
- Rank of the first candidate was not measured.

### 7.11 Russian (`ru`)

**Checks run.** Both checks ran. The word chart has 467 shards, 55,215 lemma ids, 923,009 forms, 1,457,710 rows. lemmas.jsonl has 53,925 (lemma,pos). Round trip 53,756 of 53,925 (99.69 %); all 169 failures are lemmas the tokenizer splits (106 with a space). Not run: no class (the chart has none), analytic futures not tested, no correctness judgement.

#### Dictionary against the grammar table
- No dictionary key: 56 chart lemmas in any ё/е spelling (замахивать, охлуп, белорусь).
- Only a form-of: 8. Pointer only: 28 (the report says artefact: derived nouns with their own gloss, бегун, пища).
- Part of speech differs: loose 15, strict 1. америка, россия, украина are NOUN in the chart and PROPN in the dictionary; сумасшедший NOUN vs ADJ.
- Spelling by case: 4,476. Proper names are lower case on the card: 4,519 headwords (PROPN 4,332, NOUN 136, ADJ 46): цейлон vs Цейлон, мандельштам vs Мандельштам, аббасид vs Аббасид. The chart's own head keeps the capital.
- Gender: 29,075 compared, 35 partial, 0 contradictory.
- Animacy on the canonical row: 15 of 25,993 differ (абаза chart anim/inan, dictionary inan; мариванна chart inan, dictionary anim/inan).
- Aspect on the canonical row: 8 mismatches of 11,944 compared in check 1 (the true-classes list says 10 of 11,655): вылазить chart pf, dictionary impf/pf; измерять impf vs impf/pf; изрезать pf vs pf/impf. All 366 `both` agree.
- Stress: 1 real difference in 50,917: каретный (chart ка́ретный, dictionary каре́тный). ё: none.
- Dictionary headwords never returned: 4 of 49,666. Closed: 1 of 331.
- Dictionary table against the chart (3,000 lemmas per pos): NOUN 2,757 of 2,868 lemmas without a difference (1 dictionary-only cell: чек acc.sg; chart-only: diminutives 1,286, opposite-sex declensions about 1,150, пешеход → пешеходка); VERB 2,414 of 2,976 (dictionary-only 9,916 analytic futures, dropped by design; chart-only 151,294 declined participles, passive -ся cells on the transitive verb in 560 lemmas: планировать → планировалась); ADJ 2,902 of 2,914 (chart-only 2,199 comparatives/superlatives). 106 multi-word nouns have a dictionary table the chart omits.

#### The tables themselves
- Missing cells: noun lemmas with no case cell and no indeclinable/plural-only tag 233 of 24,856; 30 nouns with a partial hole. Verbs: no past 84, no imperative 166, no present/future 111 (the report says the dictionary table lacks the cell too, or there is none). 263 adjectives have only a canonical cell.
- Duplicates: 1,161 (lemma,pos) with two or more ids: 703 identical, 458 contradictory (Gender 99, Animacy 240, Aspect 171): а n vs m; аба Inan vs Anim; аделаида.
- Two forms in one cell unlabelled: 59,192 cells in 29,174 lemmas (книгой / книгою). The dictionary does the same.
- Contradictory features: 9,312 forms are given to two ids of one lemma+pos with different Gender, Animacy or Aspect; 746 lemmas state two genders (Fem,Masc 695). 8,375 forms belong to 2+ lemmas of one pos.
- Aspect partners: 307 partner verbs have the same aspect as the verb; in 40 the partner has only that aspect (выворачиваться Imp → выворотиться Imp; вылезть Perf → вылазить Perf; дорыть Imp → дорывать Imp).
- Features: 0 undeclared among 36 key=value pairs and 13 keys. `Subcat` (9,520 lemmas) is not declared (information).
- Closed class: 406 closed lemma+pos. Of 364 dictionary closed headwords: no confirmed reading 2 (вкл., ихъ pre-1918); wrong pos 1 (ок. → INTJ); another lemma only 1 (им. → pronouns). 0 of 1,101 pronoun/determiner table forms missing.
- Pronoun: dictionary-only "other" cells are 41 in 2 lemmas (ея̈ carries the whole personal-pronoun table).

#### The card (sample through the real reader path)
270 sentences, 2,691 words: 4 blank, 0 guesses, 0 with no dictionary line; in 4 words the reading shown is not the analyser's first. Branch 1 changes the first line on 17 words (*как*, *когда*, *пока* as conjunctions).

#### Fixed
Branch 1; branch 2 gives 1,638 senses back after a rebuild (1,372 entries had no other meaning: the largest gain of any language).

#### Left, and why
- каретный stress and сумасшедший NOUN vs ADJ: the report marks "check".
- The chart merges two ids for мариванна and абаза: needs a person to choose.
- The 40 aspect partners with the same aspect: marked "check".
- Chart-only cells (diminutives, opposite-sex forms, participles) are not settled by the dictionary.

Note: the aspect mismatch count is 8 of 11,944 in the check-1 line and 10 of 11,655 in the true-classes list of the report. Both are in the JSON files: check1.json has 8 of 11,944, c1g.json (canonical-row check) has 10 of 11,655. They come from different runs.

### 7.12 French (`fr`)

**Checks run.** Both checks ran on two layers. The hand layer has 3,783 rows; the full layer has 78,650 entries (78,392 after folding case) and only vouches that a lemma exists (no meanings or tables). Check 1 covered 78,693 distinct (lemma,pos). Round trip: hand 3,782 of 3,783; 500 random rows 412 (82.4 %). Class and aspect: 0 compared. Not run: native judgement and in-sentence analysis. The noun check uses plural and feminine rows.

#### Dictionary against the grammar table
- Same pos found: 78,568 of 78,693. No dictionary key: 39 (hand 18, full 21). Hand examples: septante-un, huitante-deux, par-dessous, en-dessous.
- Only a form-of pointer: 31. Only "alternative form of": 5.
- Part of speech differs: strict 20 (hand 8, full 12), loose 35 (all hand). The report says 159 entries with an empty pos (au, aux, des, du, t) show as strict mismatch or pointer-only: artefact.
- Gender: 41,485 compared, 41,389 agree, 76 partial, 7 disjoint, 13 silent. 6 hand proper names disjoint: Bordeaux, Versailles, Alger, Abidjan (table m, dictionary f); Liège, Kinshasa (table f, dictionary m).
- Spelling by case: 1,004 (all full layer), other 3. Capitalised lemmas printed lower case (abbasside / Abbasside, api / API): 1,281 full rows.
- Dictionary headwords the analyser never returns: 721 of 71,379 (266 only unconfirmed, 219 no candidate). Closed: 111 of 391; of 89 tested alone, 75 no confirmed reading, 3 outside the allowed set (via, versus, quid, ô). Post-1990 numerals (sept-cents, douze-cents, dix-mille, nonante-et-un) and big numerals (septillion, trillion): none read.
- Dictionary table forms the analyser misses: 3,481 of 254,475 (1.4 %), 341 verbs of 7,095. By template: irregular 31 of 319 verbs, -er 214 of 6,328, -ir 28 of 335, -re 5 of 50, no paradigm 63 of 63. ouïr, inouïr, réouïr all 64; gésir 39 of 52; cueillir, accueillir, recueillir 11 of 46 each (cueillirai); harceler, modeler 14 of 50 each (harcelle); 63 hyphenated verbs (arc-bouter, court-circuiter) read nothing (2,210 of the 3,481). Nouns: 2,334 of 41,639 plural/feminine forms have no NOUN reading.
- Inflected forms listed as lemmas: 329 full VERB rows ("second-person singular present/imperfect subjunctive of X", 289 in -isses; abasourdisses, aimez, ayez).
- Full ADV, PROPN, INTJ rows rarely become a card lemma: ADV 274 of 3,005 (mortellement prints mortel/ADV); PROPN 185 of 8,289 (Lucifer reads lucifer/VERB); INTJ 26 of 305 (flûte reads NOUN).

#### The tables themselves
- Missing cells: no paradigm for full VERB 452 (289 in -isses, 36 hyphenated, 127 other), full ADJ 410, hand ADJ 1 (tout-puissant). Missing plural cell: 9 hand NOUN, 1,740 full NOUN (1,738 hyphenated; the paradigm note says compounds are not covered). Missing feminine cells: 22 full ADJ (bateau, bordeaux, inox). Missing imperative cells: pouvoir (hand), pouvoir and repouvoir (full). Empty cells 0.
- Duplicates: hand 0. Full: 211 identical, 70 contradictory (Ami f vs ami m). Cross-layer 37 of 3,484 contradict (h-aspiré 19, pronominal 19), 0 on gender.
- Two forms in one cell unmarked: 7 hand VERB, 35 full VERB (peux / puis, essaie / essaye, yeux / œils).
- Contradictory features: 21 hand forms carry both genders (mon, tour, livre, poste; the report says by design). 2,096 of 392,482 forms belong to 2+ lemmas of one pos.
- Undeclared: six keys reach cards (NumType, Poss, Number[psor], Stress, Reflex, Polite); one undeclared value PronType=Tot (tout).
- Closed class: tables hold 376 closed rows. Hand round trip: certain PRON read as DET and ADJ only.

#### The card (sample through the real reader path)
270 sentences, 4,130 words: 0 blank, 18 guesses, 0 with no dictionary line. Branch 1 changes the first line on 12 words: *si* "initialism of Système international" becomes "if, whether". Not clearly better: *autre* (determiner) adjective "other" becomes pronoun "another". Branch 2 with the dictionary rebuilt changes 0 more first lines (294 senses in the whole dictionary).

#### Fixed
Branches 1 and 2.

#### Left, and why
- The 329 inflected forms in the full layer need a decision on removal.
- Capital-letter lemmas (1,004): the report marks "check".
- The 6 proper-name gender splits: the report asks for a check.
- Class and aspect were not compared; no native judgement.

### 7.13 Korean (`ko`)

**Checks run.** Check 1, check 1-extra, check 2 and check 2f ran over 36,784 rows (36,771 distinct): 36,666 chart rows from 37,048 chart entries (49,082 keys, 26 shards) plus 118 hand particle rows. Check 2f compared generated paradigms with the dictionary's own tables (all 4,154 eligible lemmas, and a 2,000 sample). Round trip: 35,981 / 36,784 (97.82 %). Gender and aspect were not compared (Korean has neither); class was compared by an own check. The 568 glossless rows were not read one by one, and the real reader path was not run.

#### Dictionary against the grammar table
| Class | Count | Examples |
|---|---|---|
| Lemma with no dictionary entry | 72 | particles keyed `-에게` in Wiktionary give 39 of them |
| Numbered homonym with no entry of its own number | 520 (518 also have no chart gloss) | 고사² NOUN (dictionary only 고사, 고사¹); 개입²; 고비⁸, 고비¹⁰ |
| Entry only a "form of" | 2 | no examples in the report |
| Own entry only a pointer | 69 ("contraction of X") | no examples in the report |
| Part of speech differs | 116 strict, 70 loose | counters: 93 of 96 CLF rows get no pos from the dictionary (개월 "months; used as a count word"; 마리 "animals"; 닢); 댄스 CONJ gloss "dance" |
| Class (chart against dictionary tables) | 10 differ of 4,824 | 기다랗다, 가느다랗다, 널따랗다, 높다랗다, 잗다랗다, 좁다랗다, 짤따랗다 (chart H, dictionary headline regular 기다랗아 but its table says 기다래); 가엽다 (B); 떼짓다 (S); 캐묻다 (D) |
| No chart class | 10 | 그러다, 이러다, 어쩌다, 꿰다, 섧다 + five without a dictionary table |
| Dictionary headwords the analyser never returns | 1,059 of 39,228; 500 truly unreached after stripping homonym digits and hyphens | NOUN 330, VERB 63, ADJ 42, PART 28: 몰라요, 하세요, 놀라운; 食빵, 韓글; 쪼금, 쎈터 |

Other suspect chart rows: 야생 PRON no gloss (dictionary NOUN "the wild"); 편편하다 NOUN no gloss (dictionary ADJ); 내가 NOUN (PRON); 난 NOUN "亂: revolt" (dictionary's only entry is the pronoun); 한다, 했다 listed as VERB lemmas with no gloss and no key; AUX rows 싶다, 듯하다, 만하다, 아니다 against dictionary ADJ. 568 chart rows have no gloss (532 numbered).

#### The tables themselves
- Duplicate rows: 13 repeated lemma+pos, all identical; 0 contradictory.
- Missing cells: no paradigm for 9 lemmas (내, 네, 제, 내가, 네가, 내⁴, 제² bound allomorphs; 아심턔닣다, 짜굽다 refused). Empty cells 0. 191,775 layout cells missing, nearly all by design. 12 lemmas lack a slot present in 90 % or more of their category (계시다, 드시다, 잡수시다, 주무시다 by design; -뜨리다 7 plain cells; 2 adjectives).
- Two forms in one bundle with no note on the later ones: 271,839 bundles in 35,494 lemmas (먹느냐 | 먹니 | 먹냐; 해 | 하여; 가셨다 | 가시었다).
- Contradictory features: none for one lemma+pos. Spellings with 2+ lemmas of one pos: 2,474 of 32,827 (동 NOUN x14). Generated forms shared by 2+ lemmas: 25,242 of 470,748.
- Used, not declared (pack declares 24 keys): Slot, Stem, Nominalizer; values Honorific=No (342,889 cells), Tense=Fut (39,644), Number=Sing (38,054), Particle=none (2,928); analyser particle chains also+polite 16, by+or 12, subject+polite 8, plural+subject 6, 7 others. Declared, never seen: Complement.
- Closed class: 488 rows (DET 126, NUM 136, PRON 120, CONJ 50, ADP 52, PART 4). Of 108 unreached closed headwords: 84 confirmed closed reading; 13 no reading (-함줄라, -더라도, 데거, -버텀, -서꺼랑); 11 only another pos (-라 → 라/PROPN, -더니 → 덜다, -들 → 들다/NOUN, -다가 → 다/NOUN).
- Generated paradigm against dictionary table: all eligible lemmas 3,173 of 372,641 cells differ (0.85 %). In the 2,000 sample, 1,510 of 179,503, and one slot is 1,433 of them: formal-polite suggestion in the plain column (dictionary 핥으십시다, 추가하십시다, 누르십시다; adapter 핥읍시다, 추가합시다, 누릅시다).
- Irregular and class gaps: 그러다 (dictionary 그래 / 그랬다 / 그래서; adapter 그러 / 그렀다 / 그러서), 이러다, 어쩌다, 꿰다 generated as regular; 섧다 (설워 / 설우니 vs 섧어 / 섧으니; the ㄼ cluster is not in koShapeClasses); 아무렇다 (H) dictionary 아무래 / 아무랬다, adapter 아무레 / 아무렜다 (17 cells). Adjectives with a verb table: 고명하다, 서늘하다, 밭다 (고명한다 / 밭는다 vs 고명하다 / 밭다); 옹글다 옹근 / 옹그는; 모시다 모세요 / 모셔요. 55 dictionary cells have no adapter cell.

#### The card (sample through the real reader path)
180 sentences, 705 words (the pack's own development and held-out sentences, not the auditor's set, which was not opened): 0 blank, 1 guess, 3 with no dictionary line. Branch 1 changes the first line on 1 word.

#### Fixed
Branch 1; branch 2 gives 19 senses back after a rebuild. The irregular verbs generated as regular (*그러다*, *이러다*, *어쩌다*, *꿰다*, *섧다*) are not fixed: the dictionary's tables show the right forms, but giving each a class is a change to the chart's class data that the Korean pack's own gates and its auditor should see first.

#### Left, and why
- Which form is wanted in the plain suggestion slot (십시다 or ㅂ시다): both exist.
- Tense=Fut: the pack text says -겠- is never called the future and the analyser gives only Modality=Presumptive, so whether Tense=Fut should exist is a design call.
- 예뻤으냐 and similar bundles: marked "check" in the report.
- The 568 glossless chart rows and numerals composed by rule: not read.
- 13 closed headwords with no reading (-함줄라, 데거): the report does not settle whether they are real.

Note: the report says "pointer-only 69, form-only 2"; check1.json agrees (pointerOnly 69, formOnly 2).

### 7.14 Arabic (`ar`)

**Checks run.** Check 1 ran over 24,407 (lemma,pos) rows; a homonym-aware compare (ar-compare) covered 24,212 rows with key and pos found. The chart has 25,301 lemma ids, 239,260 keys and 1,409,074 rows (179 shards, equals the manifest). Check 2 ran on the table; check 2f compared 2,000 sampled lemmas (1,912 compared) with Wiktionary's tables. A round trip ran on 500 rows only: 477 (95.4 %). Real reader path and native-speaker judgement did not run. The held-out folder was not opened.

#### Dictionary against the grammar table
| Class | Count | Examples |
|---|---|---|
| Lemma with no dictionary key | 105 (22 carry the article) | التَّوْرَاة; تَأَسِّي, تَخَالَفَ |
| No same-pos record with that headword (16 more) | 16 | نَهَدَ\|VERB is a dictionary NOUN "breast"; تَشَادَّ\|VERB is a PROPN "Chad" |
| Entry only a "form of" | 18 | no examples in the report |
| Own entry only a pointer | 5 | تِلْكَ (key collides with unrelated entry طَلْق) |
| Part of speech differs | 40 strict, 28 loose | round trip: 17 of 23 failures are ADJ rows read only as NOUN (مَفْهُوم, قَاطِن, آخِر) |
| Gender contradicts (homonym-aware) | 4 of 12,644 | إِبْهَام (analyser f, dictionary m); رِجْل, نُون, سَلْوَى (analyser m, dictionary f) |
| Gender: analyser silent, dictionary has one | 70 | no examples in the report |
| Verb class differs | 11 of 6,752 | أَدْلَجَ, أَرْشَفَ, أَسْلَمَ (form-iq vs form-iv); حَاضَّ (form-iii vs form-i) |
| Headword spelling differs | exact in 23,906 of 24,212; rest mostly adapter rules | fatha before alif 127, initial-alif vowel 66+, final case vowel 10+1, dagger alif, alif wasla sign; hamza-seat-only 0, shadda-placement-only 0 |
| Dictionary canonical form carries headline text | 26 | أَبْقَى IV . |
| Dictionary headwords never returned | 115 of 21,238 | Hebrew-script headwords count here (14 of the closed ones) |
| Chart gloss and identity checks (gloss-choices.json) | 5 + 5 ids | بَعْض, غَيْر, قَبْل, كُلّ, نَحْن as PART name no such lexeme; زَوْج "husband" vs "one of a pair"; وَاحِد "one" vs "someone"; قَرْيَة lead gloss "an urban area or community" |
| Identity heads missing from the dictionary | 4 | تِلْكَ, أُولٰئِكَ, آن\|NOUN, اللَّذَيْنِ; ذَاهِب\|ADJ exists only as VERB; تزال is not a form of زَالَ\|VERB (check) |

#### The tables themselves
- Duplicate rows: 814 (lemma,pos) groups listed more than once: 782 identical, 32 contradictory (gender 24, class 7, decl 2). 954 further ids print the same (lemma,pos) as a listed row (27 pairs with different heads: بَاقٍ / بَاقِي).
- Cells with two or more forms: 80,652 of 1,291,906. 159 noun/adjective blocks lack part of the usual 12-cell pattern. Sample (f): 3,504 of 109,639 non-definite cells absent, incl. 1,161 passive verb cells.
- Contradictory features: 3,476 cells tagged both `diptote` and `triptote` (مَدِينَة plural); 2,680 both sound and broken plural; آدَم plural construct holds آدَمُ / آدَمُو / أَوَادِمُ. 199 keys give one card lemma contradictory facts (آتَى Form III against آتَى|2 Form IV).
- Declared, not enough: `Form` declared with only the value I; 16 values sit on about 483k rows (II to XIII, Iq to IVq). `Degree` (530 rows) not declared.
- Closed class: 21 unreached headwords: 16 no reading (14 Hebrew-script Judeo-Arabic); 2 read only as open class (آ, ت).
- Vocalisation: 52 open-class rows have no vowel marks (آب\|PROPN, جنان\|NOUN).

#### The card (sample through the real reader path)
314 sentences, 3,285 words (the pack's own sentences; the auditor's held-out set was not opened): 11 blank, 0 guesses, 7 with no dictionary line (5 with no meaning at all), 20 through a hop. Branch 1 changes the first line on 3 words.

#### Fixed
Branch 1; branch 2 gives 148 senses back after a rebuild (115 entries had no other meaning).

#### Left, and why
- Gender conflicts (إِبْهَام, رِجْل, نُون, سَلْوَى): no native judgement made; Wiktionary gender is unioned over homonyms.
- The 3,476 diptote+triptote cells: which tag is right was not decided.
- Whether the 22 article-bearing lemmas (التَّوْرَاة) should lose the article: a design call.
- Features added by sentence rules: not checked.
- The cell-completeness sample (f) is a sample, not the whole chart.

Note: check1.json shows genderMismatch 0 and genderPartial 108; the report's 4 contradictions come from the homonym-aware ar-compare, which I give above. check1.json also has spellMarks 24,232 (an artefact, the report says).

## 8. For the owner: one list

These are the questions the reference does not settle or that are a choice about the product. The shared ones first, then by language.

**Shared**

1. Branch 1 changes the first dictionary line of function words. Seven changes are not clear improvements (French *autre*, Bokmål
   *mange*, Thai *ว่า*, Albanian *gjithë*, Nynorsk *mykje*, Biblical Hebrew *לָמָּה* "what" → "why", Modern Hebrew *אַי*; section 5).
   Accept them with the rest, yes or no?
2. Branch 2 lets words into the review deck that were held because their only meaning was "form of X" (German *Lehrer*). Their card now
   reads "agent noun of lehren: one who teaches, teacher". Is that wording acceptable on a deck card, or should the pointer part be cut
   and only "one who teaches, teacher" shown?
3. German adjectival nouns (*Erwachsene*, *Fremde*, *Gläubige*, *Gefangene*): the table's lemma is the form in -e, the dictionary's
   headword is the masculine in -er. Which should the card's lemma be?
4. Every pack but Russian uses features it does not declare (the lists are in section 7). Declare them, which means writing a
   learner-facing name and explanation for each, or stop carrying them on cards?
5. The frequency lists of Bokmål and Albanian are counted from the course's own texts, and seven languages have none. Is an outside
   frequency source wanted?
6. Spanish person nouns: the table generates *hija*, *niñas*, *profesora* from the masculine row (*hijo*, *niño*, *profesor*), and the
   reader gives them their own feminine lemma (*hija*, *niña*, *profesora*). Seventy forms disagree with their own table this way.
   Which lemma should the card carry? (Section 6b.)

**Norwegian Bokmål (nb) and Nynorsk (nn)**

7. In nn the table lemma is often the non-main spelling (jente, auge, sommar, gje, halde). Should the table lemma become the main spelling (gjente, auga, sumar, gjeva, halda), yes or no?
8. Should the closed words with no confirmed reading (nb 69 of 78: igjennom, utenpå, dog, hvorvidt, trass, enhver) be added to the table, yes or no?
9. nb nyhet/nyheter and bønn/bønne are listed as two lemmas each. Merge into one lemma, yes or no?

**Biblical Aramaic (arc)**

10. Should Aramaic get its own English-line branch so perfects show as past, imperatives as commands and passives as passive (472 of 1,056 verb rows are affected), yes or no?
11. דִּי carries five parts of speech (SCONJ 286, CONJ 44, PRON 7, PART 7, ADJ 1). Reduce it to one main pos plus the rare readings, yes or no?
12. Dan 7:23 כָּל has a verb code (AVqi3fs) under the lemma "the whole". Is the lemma id right and the code wrong, yes or no (same question for the other five rows)?
13. Should the nine undeclared Binyan values (Peil, Hitpaal, Shafel, Hofal and others) be declared in the pack, yes or no?
14. Should variant spellings in one cell (מַלְכִין / מַלְכִים) be marked "also", as Hebrew does, yes or no?

**Thai (th)**

15. Should the rule in text.ts that keeps ICU's split stay, given 4,784 headwords such as ผู้แทน never reach their dictionary reading?
16. Should classifiers be added to the table, so ครู gets คน instead of none and ถ้วย gets ใบ instead of itself?
17. Should the pack declare the 32 undeclared construction ids (future-ja, progressive-kamlang), or should they leave the cards?
18. For จ๊ะ/จ้ะ, แอ่ว/แอ๊ว, สาลี/สาลี่, which spelling wins, the table's or the dictionary's?
19. Should the ADJ/VERB and ADV/NOUN pairs (หิว, โกรธ, วันนี้) count as agreement rather than mismatch?

**Greek (el: Modern, Ancient, Koine)**

20. Ancient has 3,851 headwords with breve or macron (ᾰ̓γγέλλω beside ἀγγέλλω). Should the marks be stripped from headwords and form-of targets everywhere, yes or no?
21. Should the Ancient and Modern cards show a noun gender taken from the extract when no chart row gives one (αετός shows none; 8,541 Modern and 14,664 Ancient nouns), yes or no?
22. Should the Latin-script keys (10,973 Ancient) and the `-` key (5,236 Modern rows) be dropped, yes or no?
23. Should `paradigm()` filter by period so a Koine lemma does not gain cells from the other charts, yes or no?
24. Should the extension load the Koine index, as GoReview does for el-koi (now only 461 core lemmas), yes or no?

**Albanian (sq)**

25. Should the admirative and optative forms be added to the generated verbs (admirative imperfect misses 1,177 of 1,177 dictionary forms, e.g. punuakësha)?
26. Should the 277 lemmas with no Wiktionary headword (mur, student, kryesor) stay in the table?
27. Should the 40 missing plurals be filled from the dictionary (gjak gjakra, mish mishra)?
28. For the 8 contradictory duplicates (i verdhë, rregulloj), which row wins?
29. Should compound numerals (njëzetetre) and -do pronouns (cilido) get closed-class rows or be generated by rule?
30. For the imperative, should the 22 verbs (lë, vë, zë) get a 2sg cell?

**Hebrew (he: Modern and Biblical)**

31. Biblical headwords come from BDB, Wiktionary has Modern pointing (נְפַל vs נָפַל; 898 rows). Should the card show the Wiktionary pointing when the letters agree, yes or no?
32. Modern עֹז NOUN reads "female goat" because the reader takes the first key with senses. Should it prefer the key of the id's own word first (691 rows affected), yes or no?
33. Modern defective-spelling ids (עז for עוז) share a headword with the real word. Should they be merged into the real lemma, yes or no?
34. 3,881 Biblical lemmas (names such as סַרְגּוֹן) have no dictionary entry. Should the card show the chart gloss alone for them, yes or no?
35. The key "אַל + Second person future tense" and "-" are table text on 2,076 and 445 verb lemmas. Drop them from the chart, yes or no?
36. Is אִשָּׁה "an offering" (m) a different word from אִשָּׁה "woman" (f), so the 41 gender contradictions are homographs, yes or no?
37. Should the 14 hand-table prepositions בְּ, לְ, אֶת match the dictionary's maqaf forms (בְּ־, לְ־, אֶת־), yes or no?

**Latin (la)**

38. Should inflected forms stored as lemmas (Iordanem, Philisthinorum) be removed or converted to their base? Remove or convert.
39. Should the 319 contradictory duplicates (Rebecca) keep the names-layer row? Yes or no.
40. Should the spelling follow the dictionary (sollemnitas, caerimonia) over the analyser (solemnitas, caeremonia)? Dictionary or analyser.
41. Should the tables get a DET class, as the dictionary has 389? Yes or no.
42. Should the 1,242 archaic sigmatic forms (dīxō) be added as recognised forms? Yes or no.

**Hindi (hi)**

43. Should Case=Voc x Sing be added to all 1,703 noun paradigms (the layout and note already name it; example लड़के!)?
44. Should the 20 spelling-only words (बुखार vs बुख़ार) be folded to the dictionary spelling, or keep the table spelling and add a variant?
45. Should ADP words the dictionary calls ADV (पहले, बाद, ऊपर) stay ADP, given the card then shows no wrong meaning?
46. Should the pack declare the 33 undeclared key=value pairs, or should the cards stop carrying them?
47. Should the -नेवाला agentive forms be tagged ADJ (as now, 1,808 forms returned as the lemma but ADJ) or as verb forms?
48. The table lists older spellings with a written glide (जुलायी, जनतायेँ, कुयेँ: 180 noun forms) that the reader does not accept. Should the reader accept them, or should the table stop listing them?

**Spanish (es)**

49. Should the table keep one gender per noun (naranja f), or list the dictionary's second gender for the colour sense (m)? One or two.
50. Should cliente, líder, testigo stay m/f in the table although the dictionary lists m only? Yes or no.
51. Should the closed words with no or unconfirmed reading (aquél, ése, ídem, ello, demás) get hand-written analyser entries? Yes or no.
52. Should the 20 masculine plurals on feminine records (hija → hijos) be added to the dictionary side, or ignored? Add or ignore.

**German (de)**

53. Should the 12 agent nouns that show only the verb's meaning (Lehrer "to teach") get their own noun gloss? Yes or no.
54. Should the dictionary's "am spannendsten" win over the table's "spannendest" for the 4 superlatives (spannend, wütend, anstrengend, ansteckend)? Yes or no.
55. Should "no plural" be dropped from the table for nouns where the dictionary lists a plural (Blut, Gepäck, Polizei)? Yes or no.
56. Should the 28 indeclinable adjectives (rosa, lila, zwei) get a Pred cell? Yes or no.
57. Should the 36 contradictory duplicate rows be resolved toward the main list (as the merge does now), or reviewed one by one?

**Russian (ru)**

58. Should proper names show their capital on the card (Цейлон, not цейлон)? Yes or no.
59. Should the 56 chart lemmas with no dictionary entry (замахивать, охлуп) stay? Keep or remove.
60. Should америка, россия, украина be PROPN as the dictionary says? Yes or no.
61. Should the 458 contradictory duplicate ids (аба Inan vs Anim) be settled by the dictionary's value? Yes or no.
62. Should the 40 same-aspect partners (вылезть Perf → вылазить Perf) be corrected? Yes or no.
63. Should the 9,916 analytic futures missing from the chart stay out by design? Yes or no.

**French (fr)**

64. Should the 329 full-layer VERB rows that are really inflected forms (aimez, ayez, abasourdisses) be dropped as lemmas? Yes or no.
65. Should capitalised lemmas (Abbasside, API) show their capital on the card? Yes or no.
66. Bordeaux, Versailles, Alger, Abidjan: the table says m, the dictionary says f. Which gender is right? m or f.
67. Should the post-1990 numerals (sept-cents, nonante-et-un) be added to the analyser? Yes or no.
68. Should the 63 hyphenated verbs (arc-bouter) get a paradigm? Yes or no.

**Korean (ko)**

69. Should 520 numbered homonyms (고사², 고비⁸) keep chart rows that have no dictionary entry of that number?
70. Should counters (개월, 마리, 닢) be kept as CLF although the dictionary gives them no pos?
71. In the suggestion slot, keep the adapter's ㅂ시다 forms (추가합시다) or use the dictionary's 십시다 forms (추가하십시다)?
72. Should 그러다 / 이러다 / 어쩌다 / 꿰다 get a class so they stop generating as regular (그러 / 그렀다 vs dictionary 그래 / 그랬다)?
73. Should the seven -다랗다 adjectives (기다랗다) keep class H although the dictionary headline is regular?
74. Should suspect rows such as 댄스 CONJ, 한다 and 했다 as lemmas be removed?

**Arabic (ar)**

75. Should `Form` be declared for II to XIII and Iq to IVq (the chart already carries them; the pack declares only I)?
76. Should the 22 lemmas carrying the article (التَّوْرَاة) be stored without it?
77. For مَدِينَة plural cells, keep diptote or triptote (3,476 cells carry both)?
78. Should the 5 gloss ids naming lexemes that do not exist (بَعْض|PART) be re-pointed to NOUN, ADV or PRON?
79. Should the 32 contradictory duplicate groups (gender 24, class 7, decl 2) be merged, and which row wins?

## 9. What was not checked

- Shared faults 8, 12 and 14 (pronunciation lines; the state before the full lexicon loads; the course's own sentences).
- Whether a reading is right in its sentence. No speaker of any of these languages looked at a card for this audit.
- Whether Wiktionary's own meaning, gender or table is right. Where the app and Wiktionary differ, the difference is listed; where the
  report could see that Wiktionary contradicts itself (Albanian *mësuese*, *oborr*) it says so.
- The auditors' held-out sets for Korean and Arabic (`tmp-mem\koaudit`, `tmp-mem\araudit`) were not opened; the Korean and Arabic card
  samples use the packs' own sentences.
- Greek against a second source: the Greek charts are built from the same extracts they were compared with.
- The 20,402 Latin and 3,881 Biblical Hebrew lemmas with no dictionary entry were counted, not read.
- Dictionary rebuilds for the eight languages whose source is not an uncompressed file in `data/dictionaries` (nb, nn, sq, ru, ar, ko,
  he, la): the gain from branch 2 was counted on the raw extracts with the builder's own rule, not measured on a rebuilt dictionary.
- The second half of shared fault 2 (the table of another entry merged) and new fault C were measured and not fixed.

## 10. Where the evidence is

All scripts and outputs are outside the repository, in `C:\Users\CJWal\dev\tmp-mem\data-audit\`:

- `lib\` the comparators: `dict.mts`, `dict-only.mts`, `compare.mts` (check 1); `card.mts`, `card-diff.mjs` (check 3); `conflict.mts`
  (fault 2); `el-tense.mts` (Greek tenses); `formof-tail.mts` (branch 2's gain per language); `assemble.mjs` (this document).
- `<code>\` per language: the extracted lemma list (`lemmas.jsonl`), `check1.json`, `check2.json`, the lists behind each count, and the
  working report (`AGENT-REPORT.md`; Hebrew `REPORT.md`).
- `card\` the card sample before any fix; `card-posfix7\` with branch 1 (`card-posfix4\`: its first commit, before the guard); `card-both3\` with branches 1 and 2 on rebuilt German, Spanish,
  French, Hindi and Thai dictionaries (`rebuild\public\dict\`, scratch builds, without frequency ranks); `card-nofix\` (branch 3),
  `card-greek\` (branch 4), `card-latin\` (branch 6), `card-hindi\` (branch 7). `lib\card-analysis-diff.mjs` compares every field of two
  runs.
- `conflict-before\`, `conflict-after\` fault 2 before and after branch 5; `el\tense-before.json`, `el\tense-after.json`.
- `la\zzz-before.json`, `la\zzz-after.json` (branch 6: the affected words and tables through the reader, `lib\la-zzz.mts`);
  `la\lexicon-full-data.committed.ts` (the word list as it was); `hi\plural-before.*`, `hi\plural-after.*` (branch 7: the Language Store's
  named Hindi forms through the reader, `lib\hi-plural.mts`); `lib\spot.mts` (single words through the card's parser).
- `C:\Users\CJWal\dev\language-store\grammar\<lang>\verify.json` and `mismatches.jsonl.gz`: the Language Store session's round trip
  (section 6b), read only.
- `faults\` the 2026-11-17 examples re-run on today's master.

Method notes. Mechanical extraction and comparison per language was done by helper agents on a cheaper model, each working from the same
comparator scripts; the lead auditor re-derived the headline counts from the result files and re-ran the Greek, Norwegian, German and
"form of" counts independently. Every fix was verified by the lead: type-check, the test folders named in section 2, and the card
sample before and after. Every test run finished with no failing test, except one existing Spanish test that asserted the old
behaviour branch 5 removes and was updated there. On a machine that other sessions were loading, several runs ended with vitest exit
code 1 from a worker "Timeout calling onTaskUpdate": that is the test runner's own messaging timing out, not a test.

## Appendix A. Every first dictionary line the fixes change in the card sample

"Words" is how many words of the sample carry that reading.

### Nynorsk (`nn`)

Branch 1 (runtime), 6 distinct readings:

| words | lemma | reading | the analyser's meaning | first dictionary line before | after |
|---|---|---|---|---|---|
| 12 | ville | AUX | will, want to | NOUN: a villa, large detached house | VERB: want |
| 8 | mykje | DET | much, a lot of | ADJ: a lot, much | PRON: a lot, much |
| 5 | når | SCONJ | when, whenever | ADV: when (at what time) | CONJ: when, whenever, every time (of regular occurrences) |
| 1 | viss | SCONJ | if | ADJ: certain | CONJ: if |
| 1 | slå på | VERB | switch on | NOUN: offal of fish | VERB: to beat, punch, hit |
| 1 | gå inn | VERB | go in | NOUN: yesterday (only used in the adverbial form i går) | VERB: walk, go. |

### Bokmål (`nb`)

Branch 1 (runtime), 6 distinct readings:

| words | lemma | reading | the analyser's meaning | first dictionary line before | after |
|---|---|---|---|---|---|
| 4 | da | SCONJ | when (a single past event) | ADV: then | CONJ: when |
| 4 | når | SCONJ | when, whenever | ADV: when (at what time) | CONJ: when, whenever, every time (of regular occurrences) |
| 2 | om | SCONJ | whether; if | ADP: around | CONJ: whether |
| 2 | mange | DET | many | ADJ: many | DET: many a; One out of many, many (times) (only the singular form of both the pronoun and |
| 1 | gå inn | VERB | go in | NOUN: yesterday (only used in the adverbial form i går) | VERB: To walk, go. |
| 1 | gå ut | VERB | go out | NOUN: yesterday (only used in the adverbial form i går) | VERB: To walk, go. |

### Thai (`th`)

Branch 1 (runtime), 6 distinct readings:

| words | lemma | reading | the analyser's meaning | first dictionary line before | after |
|---|---|---|---|---|---|
| 21 | ว่า | SCONJ | that (complementizer) | VERB: to say, to speak, to tell; to utter, to pronounce | CONJ: as; like; as if |
| 15 | เมื่อ | SCONJ | when (a point in time) | CLF: classifier for a time, times | CONJ: when |
| 9 | เพื่อ | SCONJ | in order to, for | ADP: for | CONJ: for; since; because |
| 7 | กำลัง | AUX | in the middle of (doing) | NOUN: force; strength; power; vigour | VERB: preverbal auxiliary marking progressive or continuous aspect |
| 2 | ต่าง | DET | different; each, every (as in ต่างคน) | NOUN: a shoulder pole carried by a beast of burden | PRON: each |
| 1 | ต่าง | DET |  | NOUN: a shoulder pole carried by a beast of burden | PRON: each |

### Albanian (`sq`)

Branch 1 (runtime), 2 distinct readings:

| words | lemma | reading | the analyser's meaning | first dictionary line before | after |
|---|---|---|---|---|---|
| 11 | gjithë | DET | all, whole | ADJ: whole, entire | PRON: all, everybody |
| 2 | vj | NOUN |  | ADV: last year | NOUN: year |

### Hebrew (Modern) (`he`)

Branch 1 (runtime), 4 distinct readings:

| words | lemma | reading | the analyser's meaning | first dictionary line before | after |
|---|---|---|---|---|---|
| 4 | רְחֹב | NOUN | broad open place, plaza | ADJ: wide (broad from side to side) | NOUN: width |
| 1 | שֶׁבַע | NUM | seven | PROPN: a female given name | NUM: seven |
| 1 | יָבֵשׁ | VERB | He was dry | ADJ: Dry, arid: not wet; lacking moisture or humidity. | VERB: to dry, to dry out: to cause to become dry |
| 1 | אַי | PART | where? | NOUN: an island | ADV: not |

### Hebrew (Biblical) (`he-bib`)

Branch 1 (runtime), 12 distinct readings:

| words | lemma | reading | the analyser's meaning | first dictionary line before | after |
|---|---|---|---|---|---|
| 5 | אַל | PART | do not (with a wish or command) | NOUN: god (a deity or supreme being; a supernatural, typically immortal, being with superi | ADV: not, do not |
| 2 | דָבַר | VERB | Speak! | NOUN: thing | VERB: to speak (say words) |
| 2 | דָבַר | VERB | He spoke | NOUN: thing | VERB: to speak (say words) |
| 1 | מָה | PART | what? how? why? | PRON: what | ADV: why, for what reason |
| 1 | דָבַר | VERB | to speak | NOUN: thing | VERB: to speak (say words) |
| 1 | שָׁרַת | VERB | ministering | NOUN: janitor | VERB: to serve |
| 1 | חָלַל | VERB | They polluted | NOUN: space, void (empty volume) | VERB: to desecrate, violate |
| 1 | דָבַר | VERB | I spoke | NOUN: thing | VERB: to speak (say words) |
| 1 | חָלַל | VERB | Pollute! | NOUN: space, void (empty volume) | VERB: to desecrate, violate |
| 1 | כָּפַר | VERB | He will cover | NOUN: village | VERB: to cover |
| 1 | אֵלֶּה | PRON | these | NOUN: A goddess. | PRON: this, this one. |
| 1 | נָסָה | VERB | He tested | X: Forming words relating to trial. | VERB: to try, to attempt |

### Latin (`la`)

Branch 1 (runtime), 3 distinct readings:

| words | lemma | reading | the analyser's meaning | first dictionary line before | after |
|---|---|---|---|---|---|
| 16 | ut | SCONJ | that, so that, as | ADV: how? in what way? | CONJ: how, that, so that, to, in order to, in order that; introduces the subject or object |
| 6 | cum | SCONJ | when, since, although | ADP: with, along with | CONJ: [with subjunctive] — when; after |
| 4 | ne | SCONJ | that not, lest | ADV: no; not | CONJ: that [undesirable outcome]; so that...not; in order not to; lest |

### Hindi (`hi`)

Branch 1 (runtime), 1 distinct readings:

| words | lemma | reading | the analyser's meaning | first dictionary line before | after |
|---|---|---|---|---|---|
| 4 | अगर | SCONJ | if | NOUN: agarwood | CONJ: if |

Branch 2 on top of branch 1 (rebuilt dictionary), 9 distinct readings:

| words | lemma | reading | the analyser's meaning | first dictionary line before | after |
|---|---|---|---|---|---|
| 28 | मेरा | DET | my | PRON: I (the first person personal singular pronoun) | PRON: genitive of मैं (ma͠i); my, mine |
| 11 | हमारा | DET | our | PRON: we: first-person plural personal pronoun, plural of मैं (ma͠i) | PRON: genitive of हम (ham); our |
| 7 | वे | PRON | those; they (far) | PRON: that | PRON: direct plural of वह (vah); they, those, he (honorific), she (honorific) |
| 4 | आपका | DET | your (polite) | PRON: ye, you (formal, polite and grammatically plural) | PRON: genitive of आप (āp); your |
| 4 | चाहिए | AUX | ought to, should; is needed | VERB: to want, desire | VERB: third-person plural present imperative of चाहना (cāhnā): should, ought to |
| 3 | इसका | DET | its, his, her (this one's) | DET: this | PRON: genitive singular of यह (yah); his, her, its |
| 1 | तुम्हारा | DET | your (familiar) | PRON: you, ye (mid-level formality and grammatically plural) | PRON: genitive of तुम (tum); your |
| 1 | उनका | DET | their; his, her (respectful) | PRON: that | PRON: genitive plural of वह (vah); their |
| 1 | उसका | DET | his, her, its (that one's) | PRON: that | PRON: genitive singular of वह (vah); his, her, its |

### Spanish (`es`)

Branch 1 (runtime), 8 distinct readings:

| words | lemma | reading | the analyser's meaning | first dictionary line before | after |
|---|---|---|---|---|---|
| 48 | los | DET | the | PRON: plural masculine or neuter pronoun | DET: masculine singular definite article; the |
| 36 | una | DET | a, an | PRON: one (an indefinite plural pronoun using a singular feminine item, used for females) | DET: an; a |
| 21 | al | ADP | to the (a + el) | PROPN: initialism of América Latina | X: contraction of a + el, literally “at the, to the” |
| 8 | si | SCONJ | if | PROPN: abbreviation of Sinaloa: a state of Mexico | CONJ: if, whether |
| 7 | cuando | SCONJ | when | ADV: when | CONJ: when |
| 4 | como | SCONJ | as, like; since | PROPN: Como (a city and comune, the capital of the province of Como, Lombardy) | CONJ: as (introducing a basis of comparison or equality) |
| 3 | mientras | SCONJ | while | ADV: meanwhile | CONJ: while, whilst, as (at the same time as) |
| 1 | recientar | VERB |  | ADJ: recent | VERB: to leaven |

Branch 2 on top of branch 1 (rebuilt dictionary), 2 distinct readings:

| words | lemma | reading | the analyser's meaning | first dictionary line before | after |
|---|---|---|---|---|---|
| 10 | lo | PRON | him, it (object pronoun); the (before an adjective) | DET: neuter definite article used only before nominalized adjectives: the, that which is | PRON: accusative of él and usted (when referring to a man), and a variant of ello in many |
| 1 | compañero | NOUN |  | NOUN: companion (someone with whom one spends time or keeps company) | NOUN: female equivalent of compañero (female) fellow, companion; (female) comrade; (female |

### German (`de`)

Branch 1 (runtime), 12 distinct readings:

| words | lemma | reading | the analyser's meaning | first dictionary line before | after |
|---|---|---|---|---|---|
| 10 | alle | DET | all; everyone; everything | ADJ: finished; gone | DET: all |
| 5 | lieber | ADV | rather; preferably | NOUN: dear | ADV: willingly; gladly; with pleasure; usually expressed verbally in English, with like, e |
| 3 | wollen | AUX | We want to | ADJ: wool; woolen, woollen | VERB: to want; to wish; to desire; to demand |
| 3 | nächst | ADJ | next | ADP: besides, in addition to | ADJ: near (in space or time or in an abstract sense), close, nearby |
| 2 | wollen | AUX | We wanted to | ADJ: wool; woolen, woollen | VERB: to want; to wish; to desire; to demand |
| 1 | letzt | ADJ | last | NOUN: only in fixed expressions | ADJ: last |
| 1 | wollen | AUX | I wanted to | ADJ: wool; woolen, woollen | VERB: to want; to wish; to desire; to demand |
| 1 | letzt | ADJ | last | NOUN: only in fixed expressions | NOUN: the last one (male or of unspecified gender) |
| 1 | wollen | AUX | I want to | ADJ: wool; woolen, woollen | VERB: to want; to wish; to desire; to demand |
| 1 | denn | PART | (modal particle) | CONJ: for; because; since | ADV: so, then, ever, but, now; used for emphasis or to express interest, surprise or doubt |
| 1 | wollen | AUX | to want to | ADJ: wool; woolen, woollen | VERB: to want; to wish; to desire; to demand |
| 1 | wollen | AUX | He, she, or it wants to | ADJ: wool; woolen, woollen | VERB: to want; to wish; to desire; to demand |

Branch 2 on top of branch 1 (rebuilt dictionary), 8 distinct readings:

| words | lemma | reading | the analyser's meaning | first dictionary line before | after |
|---|---|---|---|---|---|
| 5 | lieber | ADV | rather; preferably | ADV: willingly; gladly; with pleasure; usually expressed verbally in English, with like, e | ADV: comparative degree of gern; rather, better, by preference |
| 2 | Forscher | NOUN |  | VERB: to research | NOUN: agent noun of forschen: researcher |
| 2 | wenige | DET | few; little | ADV: less | ADJ: comparative degree of wenig: less, fewer |
| 1 | ermitteln | VERB |  | ADJ: determined | VERB: past participle of ermitteln: determined, ascertained |
| 1 | Schwimmen | NOUN | to swim | VERB: to swim (to use swimming motions to move in the water) | NOUN: gerund of schwimmen; swim, the act of swimming |
| 1 | Lehrerin | NOUN | teacher (female) | (none) | NOUN: agent noun of lehren: one who teaches, teacher, instructor, especially a school teac |
| 1 | Lehrer | NOUN | teacher | VERB: to teach (a class, a subject); to be a teacher | NOUN: agent noun of lehren: one who teaches, teacher, instructor, especially a school teac |
| 1 | Erwachsene | NOUN | adult | NOUN: adult, grown-up | NOUN: female equivalent of Erwachsener: female adult |

### Russian (`ru`)

Branch 1 (runtime), 3 distinct readings:

| words | lemma | reading | the analyser's meaning | first dictionary line before | after |
|---|---|---|---|---|---|
| 7 | как | SCONJ | like (in the same manner as / a similar manner to) | ADV: how (in what way, in what manner) (translated as "what" with some verbs) | CONJ: like (in the same manner as / a similar manner to); occasionally as |
| 5 | когда | SCONJ | when | ADV: when | CONJ: when |
| 5 | пока | SCONJ | so long as | ADV: for the present, for the time being | CONJ: so long as, while |

### French (`fr`)

Branch 1 (runtime), 3 distinct readings:

| words | lemma | reading | the analyser's meaning | first dictionary line before | after |
|---|---|---|---|---|---|
| 7 | si | SCONJ | if, whether | PROPN: initialism of Système international: SI | CONJ: if, whether |
| 3 | autre | DET | other, another | ADJ: other | PRON: another |
| 2 | meilleur | ADJ | better, best | NOUN: best | ADJ: good |

### Korean (`ko`)

Branch 1 (runtime), 1 distinct readings:

| words | lemma | reading | the analyser's meaning | first dictionary line before | after |
|---|---|---|---|---|---|
| 1 | 않다 | AUX | not (-지 않다) | ADJ: (adjective) auxiliary adjective used to negate the clause to which the main adjective | VERB: (verb) to not do something |

### Arabic (`ar`)

Branch 1 (runtime), 2 distinct readings:

| words | lemma | reading | the analyser's meaning | first dictionary line before | after |
|---|---|---|---|---|---|
| 2 | تِلْكَ | PRON | that (f. sg.) | PRON: that (f. sg.) | PRON: that (demonstrative pronoun) |
| 1 | مُغْلِق | ADJ |  | NOUN: lock, closure | VERB: to close, to shut |
