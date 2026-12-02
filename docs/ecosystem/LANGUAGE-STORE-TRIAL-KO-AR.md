# Trial: rebuilding the Korean and Arabic word charts (2026-12-01)

The owner, 2026-12-01: "Run the same trial on Korean and Arabic", after the Russian trial
(`docs/ecosystem/LANGUAGE-STORE-TRIAL-RU.md`). Same method: re-run the existing builder, then rebuild the chart with a
general builder that holds no rule of the language, and count the differences.

**Nothing live was changed.** After every step the three live charts were compared again with the re-runs: Korean 27 of
27 files, Arabic 180 of 180, Russian 468 of 468 identical. Outputs are in `C:\Users\CJWal\dev\tmp-mem\ko-trial\` and
`ar-trial\`. This branch (`trial/ru-chart-rebuild`) is evidence, not for landing.

Who ran what: the coordinating session re-ran the two existing builders and checked every headline figure below with its
own runs; the general builders, comparisons and counts were written by two helper agents, one per language, working to a
written brief. Figures marked (h) are the helper's and were not re-run.

## 1. The existing builders reproduce the live charts

| | Files identical to live | Compiled core | Time |
| --- | --- | --- | --- |
| Korean (`ko-build-lexicon.mts`) | 27 of 27 | identical | 10 s |
| Arabic (`ar-build-index.mts`), default options | 20 of 180 | differs | 49 s |
| Arabic, with `--identities src/adapters/arabic/identities.json` | 180 of 180 | identical, and `preferences.ts` | 50 s |

The Arabic chart is only reproduced when its reviewed identities file is passed in. With the default options the keys,
rows and lemmas are the same (239,260 / 1,409,074 / 25,301) and the frequency counts differ. The command that made the
live chart is not written down as a command anywhere that was found; `docs/arabic/INDEX.md` names the file.

Inputs: Korean's extract is in the shared `data/raw/kaikki-ko/`. Arabic's is in another project,
`C:\Users\CJWal\dev\lisan-v0\data\dict\kaikki-arabic.jsonl` (519 MB), with its frequency list. Both match the SHA-256
their manifests record.

## 2. Korean

Korean's chart is not a table of forms. It is a **stem lexicon**: 37,048 headwords, each with a class and, for a verb or
adjective, a conjugation class; the analyser undoes the endings by rule. So the general builder
(`scripts/trial/ko-lexicon-general.mts`) builds a lexicon, from the same extract, using no Korean reading and none of the
reviewed inputs.

| | Live | Round 1 | Round 2 | Round 2 + conjugation class from live |
| --- | ---: | ---: | ---: | ---: |
| Entries | 37,048 | 37,830 | 37,891 | |
| Lexemes (headword + class) | 33,081 | 33,753 | 33,790 | |
| Live lexemes also in the rebuild | | 99.07 % | **99.50 %** | |
| Lexemes only in live / only in the rebuild | | 307 / 979 | 165 / 874 | |
| Shared headwords filed under a different set of classes | | 0.75 % | 0.76 % | |
| Shared lexemes whose homonym numbers differ | | 0.41 % | 0.38 % | |
| Shared entries whose gloss differs | | 38.7 % | 4.6 % | |
| Verbs and adjectives with the live conjugation class | | 9 of 4,848 | 10 of 4,869 | all |
| First reading has the right headword (strict), lexicon only | **91.03 %** | 90.21 % | **90.22 %** | 90.33 % |
| the same, with the existing compiled core kept | 91.03 % | 90.86 % | 90.76 % | 90.88 % |
| Words whose first reading differs from live | | 1.52 % | **1.50 %** | 1.29 % |
| Words live reads and the rebuild does not | | 0.84 % | 0.55 % | 0.55 % |
| Build time | 10 s | about 3 s | about 3 s | |

Accuracy: 21,945 scored words of UD Korean-Kaist, dev split, the same split `docs/korean/EVAL.md` uses. Changed
readings: all 2,287 sentences of the test split, 24,858 word tokens (h).

What the differences are (h, round 1, 588 changed or lost words):

1. **Supplement rows, 197.** Live has 152 entries added by hand that Wiktionary lacks or files otherwise (이러하다, 이제,
   파악). A builder that reads only the extract cannot have them.
2. **Reviewed homonym decisions, 122.** Of several entries spelled alike, which is the main one (월, 저) is a reviewed
   list of 778 sets.
3. **Other homonym numbering, 65**, some of it reached through gloss overrides the analyser's cues match.
4. **Conjugation class, 54.** The one piece of Korean reading that was measured by itself: worth 0.11 points of accuracy
   and 52 changed words (따르다 read as 따다).
5. Affix pages titled with a hyphen, contractions, bound nouns and the rest, about 150: round 2's five general rules
   (hyphen removed, the label `dependent` makes a bound noun, a contraction page is kept, the gloss is cut at the first
   comma, a set with one current entry has a main one).

Left at their defaults by the general builder: conjugation class (live fills 4,921), pronunciation (10,463), the X하다
flag (2,799), supplement rows (152), voice (133) and a few smaller ones. Only the conjugation class was measured alone.

Not explained: with the compiled core kept, round 2 scored 0.10 below round 1 (h).

## 3. Arabic

Arabic's chart is a table of forms, like Russian's. The general builder (`scripts/trial/ar-chart-general.mts`) is the
Russian one ported, with Arabic's own key, vowel and shard functions declared as data.

| | Live | Round 1 | Round 2 |
| --- | ---: | ---: | ---: |
| Lexemes (headword + part of speech) | 24,374 | 24,142 | 24,273 |
| Live lexemes also in the rebuild | | 98.84 % | **99.34 %** |
| Lexemes only in live / only in the rebuild | | 282 / 50 | 160 / 59 |
| Shared lexemes whose headword is written differently (vowels included) | | 0 | 0 |
| Homograph entries (ids ending \|2 …) | 927 | 902 | 927 |
| Written forms | 239,260 | 288,872 | 238,283 |
| Live forms also in the rebuild | | 98.48 % | 99.24 % |
| Of forms in both: given to the same lexemes | | 96.64 % | 98.30 % |
| Of forms in both: same lexemes and the same labels | | 64.58 % | 85.30 % |
| First lemma right, strict (670 words, the pack's own test set) | **91.9 %** | 90.0 % | **89.3 %** |
| Words whose first reading differs, the pack's test text (843 words) | | 5.58 % | 3.44 % |
| Words whose first reading differs, 23,353 words of classical prose | | 8.35 % | **4.60 %** |
| Build time | 50 s | 31 s | 30 s |

The pack's own test set is small (95 sentences) and its annotation is a machine's, so one word is 0.15 points; the
accuracy rows move by 13 to 17 words. For a count that means something, the coordinating session ran the first-reading
comparison over 776 sentences (23,353 words) of Ibn Khaldun's Muqaddima from the Lisān project's copy of Arabic
Wikisource: the last row but one.

What the differences are:

- Round 1's largest single cause was the definite article: 253,756 table cells are written with ال attached, which live
  files under the word without it. Round 2's rule 8 does the same from the source's own `definite` label.
- After round 2 the changes are **not concentrated** as Russian's were. The 22 commonest account for about 290 of 1,094
  changed or lost words; the rest is a long tail. Most are a choice between words written alike without vowels
  (ذكر "he mentioned" or "male"; أمر "matter" or "he passed"), and the choice is made by a count.
- Live's counts are not only frequencies: a reviewed list (`identities.json`, 866 keys) credits a shared spelling to its
  main word, and reviewed preferences (1,370 pairs) and gloss choices sit on top. The general builder used frequency
  alone. This is the same finding as Korean's in another form: what the rebuild lacks is reviewed data, not rules.
- Some changes go the rebuild's way (بني read by live as a pronoun, by the rebuild as "sons of"); nobody judged which
  side is right in each case, so 4.60 % is a count of differences, not of errors.
- 160 live lexemes are missing after round 2: entries whose headword row carries stray text, multi-word prepositions,
  participle entries live files as adjectives (h, not all examined).

## 4. The three languages side by side

| | Russian | Korean | Arabic |
| --- | ---: | ---: | ---: |
| Existing builder reproduces the live chart | yes | yes | yes, with its identities file |
| Live lexemes kept by the general rebuild (round 2) | 99.99 % | 99.50 % | 99.34 % |
| Shared headwords written differently | 0 | not applicable (keyed by spelling) | 0 |
| Accuracy, live → general rebuild alone | 91.01 → 90.34 | 91.03 → 90.22 | 91.9 → 89.3 (small set) |
| Words whose first reading changes (round 2) | 0.77 % | 1.50 % | 4.60 % |
| Where the remaining difference lies | a few function words | hand-added entries and reviewed homonym choices | reviewed choices between look-alike words |

## 5. What this says

- **All three charts can be rebuilt today, exactly, from files on this PC.** The risk is not the builders; it is that the
  inputs are scattered (Russian's in one worktree, Arabic's in another project) and one build command is unwritten.
- **Headwords survive.** In the two languages with form tables no shared headword is written differently, and over 99 %
  of lexemes are found again by a general builder in all three.
- **What a general builder cannot reproduce is the reviewed work**: Korean's 152 supplement rows, 778 homonym decisions and
  543 gloss overrides; Arabic's 866 identities, 1,370 preferences and its gloss choices. These are already data files in
  the repository. A general builder must take a pack's reviewed files as inputs, in one declared format, and then most of
  the measured difference should go. This was not measured: neither helper fed the reviewed files to the general builder.
- **The amount of language-specific reading is smaller than the size of the builders suggests.** Korean's conjugation
  class, the one such reading measured alone, is worth 0.11 points.
- **Arabic is the hard one**, as expected, but for a different reason than feared: not the form table, the ranking.

## 6. What it does to the estimate

| | Before these trials | After |
| --- | --- | --- |
| Korean's chart through a general builder | about 3 days, could double | about 2 days: the gap is reviewed data that already exists as files |
| Arabic's | about 3 days, could double | 3 to 4 days: the table is close after two rounds; carrying the reviewed ranking across and judging the 4.6 % is the work |
| The general builder itself | 2 to 3 days | 3 to 4 days: it also has to build a stem lexicon (Korean) and accept reviewed inputs |
| The ten languages whose words are in code | 2 to 3 days each | unchanged, still not measured |

The whole stays at about two to three weeks with sessions in parallel. The part with no evidence is now only the ten
languages that have no chart.

## 7. Not done

- No tests, goldens or deck gates were run on a rebuilt chart, in any language.
- No compiled core was rebuilt from a general chart.
- The reviewed files were not fed to the general builders.
- The same extracts were used; nothing is known about what a newer Wiktionary would change.
- The separate effect of each round-2 rule was not measured.

## 8. To run it again

Korean (`T=C:/Users/CJWal/dev/tmp-mem/ko-trial`):
```
npx vite-node --config scripts/vite.config.ts scripts/trial/ko-lexicon-general.mts -- --in data/raw/kaikki-ko/kaikki.org-dictionary-Korean.jsonl --priors data/raw/ud-ko/ko_kaist-ud-train.conllu --date 2026-11-25 --out $T/general2/standard --round2
node scripts/trial/ko-lexicon-compare.mjs public/lexicon/ko/standard $T/general2/standard
KO_EVAL_CORE=none KO_EVAL_LEXICON=$T/general2/standard npx vite-node --config scripts/vite.config.ts scripts/ko-eval.mts -- --split dev --mode adapter --data data/raw/ud-ko --out $T/eval-r2
npx vite-node --config scripts/vite.config.ts scripts/trial/ko-first-reading-diff.mts -- public/lexicon/ko/standard $T/general2/standard data/raw/ud-ko/ko_kaist-ud-test.conllu
```
Arabic (`A=C:/Users/CJWal/dev/tmp-mem/ar-trial`, `L=C:/Users/CJWal/dev/lisan-v0/data/dict`):
```
npx vite-node --config scripts/vite.config.ts scripts/trial/ar-chart-general.mts -- --in $L/kaikki-arabic.jsonl --freq $L/ar_50k.txt --out $A/general2/standard --date 2026-11-25 --round2
node --max-old-space-size=6000 scripts/trial/ar-chart-compare.mjs public/lexicon/ar/standard $A/general2/standard
AR_EVAL_CORE=none AR_EVAL_BASE=$A/general2/standard npx vite-node --config scripts/vite.config.ts scripts/ar-eval.mts -- --index full --analyzer sentence --fail-dir $A/fail --json $A/eval.json
npx vite-node --config scripts/vite.config.ts scripts/trial/ar-first-reading-diff.mts -- public/lexicon/ar/standard $A/general2/standard $A/muqaddima-sample.json
```
The existing builders, into scratch folders only (never without `--out`):
```
npx vite-node --config scripts/vite.config.ts scripts/ko-build-lexicon.mts -- --out $T/rerun/standard --core-out $T/rerun/core.ts --date 2026-11-25
npx vite-node --config scripts/vite.config.ts scripts/ar-build-index.mts -- --out $A/rerun/standard --core-out $A/rerun/core.ts --doc-out $A/rerun/INDEX.md --identities src/adapters/arabic/identities.json --preferences-out $A/rerun/preferences.ts --date 2026-11-25
```
