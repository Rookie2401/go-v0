# Trial: rebuilding the Russian word chart (2026-12-01)

The owner, 2026-12-01: "Run the one-day trial on Russian". The trial was offered as: rebuild one language's chart, change
nothing live, and count the differences, to turn the estimate for a complete rebuild into a measurement
(`docs/ecosystem/LANGUAGE-STORE.md` on branch `docs/language-data-repository`).

**Nothing live was changed.** Every output is in `C:\Users\CJWal\dev\tmp-mem\ru-trial\`. The live chart
(`public/lexicon/ru/standard/`), the analyser, its compiled core and its tests were only read. This branch
(`trial/ru-chart-rebuild`) is evidence, not for landing: it adds three trial scripts and three environment overrides to
the accuracy script.

## 1. What was run

| Step | What | Script |
| --- | --- | --- |
| A | The existing Russian builder, re-run on the same Wiktionary extract into a scratch folder | `scripts/ru-build-index.mts` |
| B | A **general** builder written for this trial: no Russian rule in it, only what the extract's structure says in any language, plus a declared table of normalisation and parts of speech | `scripts/trial/chart-general.mts` |
| C | The live chart against B's, lexeme by lexeme and form by form | `scripts/trial/chart-compare.mjs` |
| D | The Russian analyser's accuracy on hand-annotated text with each chart | `scripts/ru-eval-ud.mts` (chart folder from the environment) |
| E | The words in running text whose **first reading** changes, which is what a learner's history is filed under | `scripts/trial/first-reading-diff.mts` |
| F | Round 2: four more general rules, written after reading E's commonest changes; C, D and E again | `--round2` |

Input: `kaikki.org-dictionary-Russian.jsonl.gz`, SHA-256 `86a781a5…5345b3e`, the same file the live chart records.
Text for D and E: UD Russian-GSD test and PUD (1,601 sentences, 24,915 word tokens), used only to measure.

## 2. Results

### A. The existing builder reproduces the live chart exactly

468 of 468 files byte-identical; the three generated source files identical; 48 seconds. The only difference anywhere was
the input's folder name printed in `docs/russian/INDEX.md`. So a rebuild with the same builder and the same input is safe
and proves nothing new: the chart on this PC is what its builder makes.

### B and C. A general rebuild against the live chart

| | Live | General, round 1 | General, round 2 |
| --- | ---: | ---: | ---: |
| Lexemes (headword + part of speech) | 53,925 | 53,771 | 53,920 |
| Lexemes of the live chart also in the rebuild | | 53,702 (99.59 %) | 53,917 (99.99 %) |
| Lexemes only in live / only in the rebuild | | 223 / 69 | 8 / 3 |
| Shared lexemes whose headword is written differently | | 0 | 0 |
| Homograph entries (за́мок, замо́к: ids ending \|2, \|3) | 1,290 | 1,297 | 1,290 |
| Written forms | 923,009 | 904,291 | 905,047 |
| Live forms also in the rebuild | | 96.68 % | 96.77 % |
| Of forms in both: given to the same lexemes | | 99.81 % | 99.85 % |
| Of forms in both: same lexemes and the same grammatical labels | | 96.01 % | 96.03 % |
| Shared lexemes whose own features differ (gender, animacy, aspect, transitivity) | | 28.78 % | 28.71 % |
| Build time | 48 s | 32 s | 32 s |

What is behind the rows that do not match:

- **Forms only in live (about 30,000):** comparatives and superlatives read from an entry's head line (абрикоснее),
  forms reached through two pages, and words the live builder files under a different entry.
- **Forms only in the rebuild (about 11,900):** pre-1918 spellings (абрисъ), which the live builder leaves out on purpose.
- **Labels (4 % of shared forms):** mostly the label `canonical` that live keeps on a headword's own row, and
  alternative-spelling pages.
- **Lexeme features (29 %):** live reads gender and animacy from the head line's text when the entry's rows do not carry
  them, and records transitivity and reflexivity; the general rule takes only what the canonical row says.

### D. Accuracy of the same analyser on each chart

Over 24,292 scored tokens (GSD test + PUD). "Chart only" means the analyser's compiled-in core was not installed, so the
figure is the chart's own; the live chart gives the same figures with and without the core, because the core is a part
of it.

| Chart | Words read | First reading: lemma | Any reading: lemma | First reading: part of speech | Features |
| --- | ---: | ---: | ---: | ---: | ---: |
| Live | 94.02 % | **91.01 %** | 92.41 % | 89.97 % | 95.81 % |
| General, round 1, chart only | 93.63 % | 89.02 % | 91.17 % | 87.64 % | 95.08 % |
| General, round 1, with the compiled core kept | 93.76 % | 90.19 % | 92.31 % | 89.71 % | 95.91 % |
| General, round 2, chart only | 93.95 % | **90.34 %** | 92.29 % | 89.83 % | 95.13 % |
| General, round 2, with the compiled core kept | 93.95 % | 90.39 % | 92.33 % | 89.87 % | 95.89 % |

### E. Words in running text whose first reading changes

| | Round 1 | Round 2 |
| --- | ---: | ---: |
| Same first reading as live | 86.98 % | 91.15 % |
| Neither chart reads the word | 8.01 % | 7.87 % |
| **A different first reading** | **4.63 %** (1,153) | **0.77 %** (191) |
| Read by live, not by the rebuild | 0.39 % (96) | 0.07 % (18) |
| Read by the rebuild, not by live | 0 | 0.14 % (36) |

Round 1's changes were not spread over the vocabulary. Forty word forms account for 1,166 of the 1,249 changed or lost
readings (93 %), and they fall under four causes:

1. Prepositions whose headword the source writes with an optional letter, "с(о)", "к(о)", "в(о)": the general rule threw
   the headword away (с read as "north", 268 times).
2. Subordinating conjunctions (что, как, чтобы, когда, если): the source calls them all conjunctions; live splits them by
   how the treebank tags them.
3. Personal pronouns: each pronoun's page prints one shared table of all of them, so every form was given to every pronoun.
4. Abbreviations of names of several words (США): the general rule did not allow a headword with a space.

Round 2 added one general rule for each (the page's title is the lemma; a headword may be several words; conjunctions are
split by the treebank's counts; for a part of speech declared closed, a form's own page says whose form it is). About 40
lines. What remains after round 2 is mostly the pronouns again (128 of the 184 listed changes: the fourth rule only half
works), then head-line comparatives (раньше, выше, старше) and one new side effect: allowing headwords of several words let
"Braille alphabet" claim the single letters (г read as that instead of "gram", 19 times).

## 3. What this says

- **Identity survives a rebuild better than feared.** No shared lexeme's headword changed. After two rounds 99.99 % of live
  lexemes exist in the rebuild under the same headword and part of speech, and 8 are missing. A learner's history is at
  risk for well under one word in a hundred, and those words are a short, nameable list.
- **The differences are concentrated in the closed classes** (prepositions, conjunctions, pronouns), which are also the
  commonest words on any page. This is the part of a language that a table built from Wiktionary gets wrong and that a
  short hand-kept list gets right. It argues for a pack keeping a small closed-class list of its own, as data, beside the
  generated chart. The existing "compiled core" already plays that part: with it kept, round 1 alone was within 0.8 points.
- **A general builder is feasible, and cheap to start.** 282 lines, written and run inside this trial, reach 90.3 % against
  91.0 % with the same analyser. Each remaining difference is a rule of a few lines, found by reading the list in E.
- **The last point of accuracy is the long tail.** Gender and animacy from the head line, comparatives, the pronoun table,
  dated and erroneous cells: live's builder is 901 lines because of these. The general builder will need most of them, as
  general rules where they are general and as declared data where they are not.

## 4. What the trial did not do

- It did not run the Russian tests, goldens or the deck gate against a rebuilt chart: they read the live folder, which the
  trial would not touch.
- It did not rebuild the compiled core, the priors or the form priors from the general chart.
- It did not use a newer Wiktionary extract, so it says nothing about how much Wiktionary's own edits would change.
- It measured Russian only: the language whose chart was already built from this source by a careful, reproducible
  builder. Korean and Arabic have builders of 683 and 1,468 lines over a heavier analyser; the ten languages whose words
  are written into code have no chart at all. The trial is evidence for Greek, Hebrew and Russian and none for the rest.

## 5. What it does to the estimate

| | Before the trial | After |
| --- | --- | --- |
| The one general builder | 3 to 5 days | 2 to 3 days: a working first version exists; what is left is the long tail and a proper format |
| Russian's chart through it, to parity | about 2 days | about 1 day of rules, then 1 day for its tests, goldens and deck gate |
| Greek and Hebrew | 1 to 2 days each | unchanged (not measured; their analysers are the smallest) |
| Korean and Arabic | about 3 days each, could double | unchanged, and still the largest unknown |
| The ten languages with words in code | 2 to 3 days each | unchanged (not measured) |

The whole rebuild stays at about two to three weeks with sessions in parallel; the trial removes the fear that identities
would not survive, and it moves the builder and Russian to the low end.

## 6. One thing found on the way

The Russian extract is **not** in the shared `data/dictionaries` folder. Its only copy on this PC is inside the Russian
pack's worktree (`dev/go-v0-russian/data/dictionaries/`, 91 MB packed), with the treebanks beside it. Removing that
worktree would remove the only input the Russian chart can be rebuilt from. The raw inputs are spread over worktrees; this
is one more reason for the Language Store's `sources/` folder.

## 7. To run it again

```
R=C:/Users/CJWal/dev/go-v0-russian/data ; T=C:/Users/CJWal/dev/tmp-mem/ru-trial
npx vite-node --config scripts/vite.config.ts scripts/trial/chart-general.mts -- --in $R/dictionaries/kaikki.org-dictionary-Russian.jsonl.gz --priors $R/raw/ud-ru/ru_gsd-ud-train.conllu --out $T/general2/standard --date 2026-11-17 --round2
node --max-old-space-size=6000 scripts/trial/chart-compare.mjs public/lexicon/ru/standard $T/general2/standard $R/raw/ud-ru/ru_gsd-ud-test.conllu
RU_EVAL_UD_DIR=$R/raw/ud-ru RU_EVAL_CORE=none RU_EVAL_BASE=$T/general2/standard npx vite-node --config scripts/vite.config.ts scripts/ru-eval-ud.mts -- --treebank gsd-test,pud --index full --out $T/eval.md --json $T/eval.json
npx vite-node --config scripts/vite.config.ts scripts/trial/first-reading-diff.mts -- public/lexicon/ru/standard $T/general2/standard $R/raw/ud-ru/ru_gsd-ud-test.conllu $R/raw/ud-ru/ru_pud-ud-test.conllu
```
