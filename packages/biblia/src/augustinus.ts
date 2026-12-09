/**
 * The Augustine edition's text: the Confessiones and De civitate Dei in Latin, from the owner's verified corpus (C:\Users\CJWal\dev\augustinus:
 * gather/PROVENANCE.md, corpus/<work>/work.json, orthotext/supplements.json). Every fact below is taken from those files; nothing is added.
 * The corpus is not copied into this repository: the build reads it from the folder `BIBLIA_AUGUSTINUS_CORPUS` names (author-files.ts) and
 * refuses to build when the corpus's own record of its source, revision, licence or changes differs from what is written here
 * (author.ts `buildAuthorText`), so the Sources page can never name another text than the one it shows.
 *
 * Licence of the text: CC BY-SA 4.0, stated in the TEI header of each source file. The corpus is an adaptation under the same licence, and so
 * are the JSON files the build writes from it (sentence division and layout only, no wording changed).
 */
import type { AuthorWork } from './author';

const REPO = 'OpenGreekAndLatin/csel-dev';
const COMMIT = '2813e3a52b4206df0324299e5110e5bd0d95cee4';
const LICENCE = 'CC BY-SA 4.0';
const LICENCE_URL = 'https://creativecommons.org/licenses/by-sa/4.0/';
/** The corpus's statement of changes (work.json `modifications`), common to both works. */
const CORPUS_CHANGES = 'Adapted from the source TEI: critical apparatus, footnotes, page and line furniture removed; lines rejoined; a small number of OCR errors corrected against a second witness (every change is logged in CORRECTIONS.json and FURNITURE-REMOVED.json). Wording and orthography otherwise follow the printed edition.';

export const AUGUSTINUS_WORKS: readonly AuthorWork[] = [
  {
    id: 'confessiones',
    prefix: 'Conf',
    title: 'Confessiones',
    english: 'Confessions',
    books: 13,
    parts: [[1, 13]],
    edition: 'Pius Knöll (ed.), Sancti Aureli Augustini Opera I.1, Corpus scriptorum ecclesiasticorum Latinorum 33, Prague / Vienna / Leipzig: Tempsky & Freytag, 1896',
    editionShort: 'ed. Knöll, CSEL 33, 1896',
    source: { repo: REPO, url: `https://github.com/${REPO}`, file: 'data/stoa0040/stoa001/stoa0040.stoa001.opp-lat1.xml', commit: COMMIT, sha256: '733d179607989d38524875d65788644aab32114dd76bbd5c0a143ea14911f07c', urn: 'urn:cts:latinLit:stoa0040.stoa001.opp-lat1' },
    licence: LICENCE,
    licenceUrl: LICENCE_URL,
    changes: CORPUS_CHANGES,
    // Knöll prints lower case after a full stop ("… non est numerus. et laudare te uult homo …"), where the Latin segmenter does not end a
    // sentence: this work is cut at every full stop too (owner, 2026-12-08; author.ts cutAtFullStops)
    sentenceCut: 'full-stop',
  },
  {
    id: 'de-civitate-dei',
    prefix: 'Civ',
    title: 'De civitate Dei',
    english: 'The City of God',
    books: 22,
    // Augustine's own five parts of the work
    parts: [[1, 5], [6, 10], [11, 14], [15, 18], [19, 22]],
    edition: 'Emanuel Hoffmann (ed.), Sancti Aureli Augustini Opera V.1–2, Corpus scriptorum ecclesiasticorum Latinorum 40.1–2, Prague / Vienna / Leipzig: Tempsky & Freytag, 1899–1900',
    editionShort: 'ed. Hoffmann, CSEL 40, 1899–1900',
    source: { repo: REPO, url: `https://github.com/${REPO}`, file: 'data/stoa0040/stoa003/stoa0040.stoa003.opp-lat3.xml', commit: COMMIT, sha256: 'ee65f8941721f4ccb9425ea90412581334c075238102986c9978fda503a716f4', urn: 'urn:cts:latinLit:stoa0040.stoa003.opp-lat3' },
    licence: LICENCE,
    licenceUrl: LICENCE_URL,
    changes: `${CORPUS_CHANGES} In 1.7, letters hidden by an ink blot on the scanned page are supplied inside angle brackets (⟨ill⟩e, ⟨V⟩isitabo) from the Teubner edition of Dombart.`,
  },
];

/** What this reader itself changed, beyond the corpus's own changes (the licence asks that changes be indicated). */
export const AUGUSTINUS_READER_CHANGES = 'For this reader each section is divided into sentences and laid out by the app; no wording, spelling or punctuation is changed. These changes are not endorsed by the original licensor.';

/** What a reader must know about this text, stated plainly (gather/PROVENANCE.md, the corpus README, orthotext/supplements.json). */
export const AUGUSTINUS_FACTS: readonly string[] = [
  'The text is corrected OCR of the printed volumes (machine-corrected and encoded at the University of Leipzig, 2014). It is not a proofread transcription and still contains OCR errors.',
  'The spelling is the print’s: consonantal u (uult, ciuitate) and unassimilated prefixes (adquiescere, inpedimento).',
  'Two words in De civitate Dei 1.7 are supplied in ⟨ ⟩ (⟨ill⟩e, ⟨V⟩isitabo): an ink blot on the scanned page hides the letters inside the marks, which follow Dombart’s Teubner edition (2nd ed., 1877).',
  'The division into sentences is the reader’s and is not part of the edition; the sentences carry no numbers of their own. The numbers shown in the Confessiones are the edition’s section numbers.',
  'Nothing here has been reviewed by a Latinist.',
];
