/**
 * The Great Library: the records of the catalogue.
 *
 * The Library is a catalogue, not a reader. It shows who wrote, what was written, when, in which language, and in which dedicated
 * application (if any) a work can be read. Six kinds of record are kept apart, joined by id, so that one work can have several editions,
 * several applications and several pictures without any of them being written twice:
 *
 *   Entity       a row of the timeline: an author, a work that stands on its own (an anonymous book, a creed), a council or other event,
 *                or a textual tradition (the Septuagint). Its `kind` decides the marker it is drawn with.
 *   Work         a book on an entity's shelf.
 *   Edition      one text of a work: the original or a translation, with the printed source and its rights line.
 *   Application  a dedicated reading application of the GoLearn family, with the address that was checked.
 *   Image        a picture with its source, credit and licence, and what kind of picture it is (a later portrait is not a contemporary one).
 *   Period       a stretch of years: the caps of the timeline. Structure only.
 *
 * Nothing here is typed into the application: the records are built by scripts/great-library/build.mjs from the sources under
 * packages/goreview/library-sources/ into data files beside this one. The whole catalogue is data/gl-catalogue.json and data/gl-shelves.json;
 * the application reads the two files of what is shown (data/gl-shown.json, data/gl-shown-shelves.json): the works that have been built
 * into their own standalone application (library-sources/shown.json). Both pairs have the shapes below. A year is a signed
 * whole number: 300 BC is -300 (there is no year 0; the catalogue never computes across it). A date a person reads is always the `dates`
 * text of the source ("c. 354–430", "anonymous homily, c. 120–160"); the number only orders the timeline and is never shown as if exact.
 */

export const CATALOGUE_SCHEMA = 1;

/** The marker a timeline row is drawn with. A `bible` is the Scriptures as one standalone application holds them: in the original, or in one translation. */
export type EntityKind = 'author' | 'work' | 'event' | 'collection' | 'bible';

/** How far the date that orders an entity can be trusted, said in the record so the screen never pretends to more. */
export type DateCertainty = 'exact' | 'approximate' | 'traditional' | 'disputed' | 'unknown';
/** What the ordering year is the year of. Authors stand at their birth, as on Ecclesia's timeline. */
export type DateBasis = 'birth' | 'death' | 'floruit' | 'composition' | 'publication' | 'event' | 'textual-tradition';

export type Discipline =
  | 'sacred-scripture' | 'theology' | 'philosophy' | 'mathematics' | 'natural-philosophy' | 'history'
  | 'literature' | 'rhetoric' | 'law-and-politics' | 'grammar';

export const DISCIPLINES: readonly { id: Discipline; name: string }[] = [
  { id: 'sacred-scripture', name: 'Sacred Scripture' },
  { id: 'theology', name: 'Theology' },
  { id: 'philosophy', name: 'Philosophy' },
  { id: 'mathematics', name: 'Mathematics' },
  { id: 'natural-philosophy', name: 'Natural Philosophy and Science' },
  { id: 'history', name: 'History' },
  { id: 'literature', name: 'Literature and Poetry' },
  { id: 'rhetoric', name: 'Rhetoric' },
  { id: 'law-and-politics', name: 'Law and Political Philosophy' },
  { id: 'grammar', name: 'Grammar and Language' },
];

/** A language of a work or an application: a short id and the name shown. */
export interface LanguageRef { id: string; name: string }

export interface Period {
  id: string;
  name: string;
  /** First year of the period (inclusive); `null` for "from the beginning". */
  from: number | null;
  /** Last year of the period (inclusive); `null` for "to the present". */
  to: number | null;
}

/** What a picture is of, and when it was made relative to its subject: said beside the credit. */
export type ImageKind =
  | 'contemporary-portrait' | 'later-portrait' | 'manuscript' | 'printed-page' | 'artifact' | 'place' | 'photograph' | 'artwork';

export interface LibraryImage {
  id: string;
  /** File name of the picture in the Library's art folder (art/gl-<entry>.webp). */
  src: string;
  alt: string;
  /** The credit line shown with the picture. */
  credit: string;
  /** Where the picture was taken from (the page that documents it). */
  source: string;
  licence: string;
  licenceUrl?: string;
  kind: ImageKind;
  /** The point of the picture kept in view when it is cropped: 0..1 from the left and from the top. */
  focus: { x: number; y: number };
  width: number;
  height: number;
}

export interface Entity {
  id: string;
  kind: EntityKind;
  name: string;
  /** The small label over the name on the entry's page, where the record gives its own ("The Bible in translation"). */
  label?: string;
  /** The name in its own language and script, where a source gives one. */
  nativeName?: { text: string; lang: string };
  /** The date as written by the source: shown as it is. */
  dates: string;
  /** The year that orders the timeline. */
  year: number;
  certainty: DateCertainty;
  basis: DateBasis;
  period: string;
  /** The age or tradition the source files the entity under ("Early Church", "Reformation"): a label, not the timeline's structure. */
  era?: string;
  disciplines: Discipline[];
  /** Original languages of the entity's works, most frequent first. */
  languages: string[];
  /** One or two sentences for the entity's page. Absent when no source gives one: the page then says only what the records say. */
  introduction?: string;
  /** Where the introduction's facts were checked, when it was written for the Library. */
  introductionSource?: string;
  contributions?: string[];
  /** A page about the entity outside the Library (a council's article), from the source record. */
  about?: { label: string; url: string };
  image?: string;
  /** How many works stand on the shelf, and how many of them can be read in an application. */
  works: number;
  readable: number;
  /** Applications that hold at least one of the entity's works (to read at an address, or, with `readable` 0, with no recorded address). */
  apps: string[];
  /** Where the record came from: 'ecclesia' or 'ecosystem'. */
  origin: 'ecclesia' | 'ecosystem';
  /** Lower-case text the search looks in: the name, the dates, the era and the titles of the works. Built with the catalogue. */
  search: string;
}

export interface Edition {
  role: 'original' | 'translation';
  language: string;
  title: string;
  containedIn?: string;
  editor?: string;
  translator?: string;
  publisher?: string;
  place?: string;
  year?: number;
  licence?: string;
  licenceUrl?: string;
  /** The credit line the source requires to be shown with the text. */
  attribution?: string;
  sourceUrl?: string;
}

/** One place a work can be read: an application and the address that opens the work (or the application, where it has no address per work). */
export interface Destination {
  app: string;
  url: string;
  /** What the address opens: the work itself, the shelf it stands on, or the application's front page. */
  opens: 'work' | 'shelf' | 'application';
  /** Languages the work can be read in there. */
  languages: string[];
  /** A sentence on what is there, from the application's own records ("Complete bilingual text"). */
  note?: string;
}

/** `held`: a standalone application holds the work, and no public address is recorded for that application, so there is nothing to link to. */
export type WorkAvailability = 'readable' | 'reference' | 'held';

export interface Work {
  id: string;
  /** The entity whose shelf the work stands on first. */
  entity: string;
  /** Other entities on whose shelf it is shown as well. */
  alsoOn?: string[];
  title: string;
  /** The language of the title, when it is not English (a Russian work is listed under its Russian title). */
  titleLang?: string;
  originalTitle?: { text: string; lang: string };
  /** The author's name, where the work stands on a shelf that is not its author's. */
  author?: string;
  kind: 'work' | 'collection';
  /** The work on the same shelf that this one is a part of. */
  partOf?: string;
  /** The date of composition or publication as the source writes it. */
  composed?: string;
  /** The year that orders the shelf, when the source's date gives one. */
  year?: number;
  originalLanguage: string;
  /** The language the work is held in, when that is not its original language (a book of a translated Bible). */
  language?: string;
  genre?: string;
  description?: string;
  /** `readable`: at least one destination exists. `reference`: a historical record only. `held`: see `heldBy`. */
  availability: WorkAvailability;
  /** The applications that hold the work and have no recorded public address: named on the page, never linked. */
  heldBy?: string[];
  /** The source's own word for what it holds ("Complete bilingual text", "Bibliography only"). */
  status: string;
  /** What is missing from the stored text, in the source's words. */
  limitation?: string;
  editions: Edition[];
  destinations: Destination[];
}

export type Platform = 'web' | 'ios';

export interface Application {
  id: string;
  name: string;
  /** What the application is, in a sentence. */
  description: string;
  platforms: Platform[];
  /** The web address, when there is one that answered. */
  url?: string;
  /** The App Store page: present only when a listing is recorded. Never guessed. */
  appStoreUrl?: string;
  languages: string[];
  /** When and how the address was checked. */
  verified: { on: string; how: string };
}

/** The file the timeline is drawn from: everything but the shelves. */
export interface Catalogue {
  schema: number;
  /** A short hash of the content: the name the shelves and pictures are cached under. */
  version: string;
  periods: Period[];
  languages: LanguageRef[];
  applications: Application[];
  images: Record<string, LibraryImage>;
  /** The picture behind the head of the timeline. */
  defaultImage: string;
  /** The Scripture traditions (or, of what is shown, the Bibles) at the head of the timeline: entity ids. */
  scripture: string[];
  /** The line under "Holy Scripture", where the record gives its own; otherwise the traditions are counted. */
  scriptureCaption?: string;
  /** In chronological order. */
  entities: Entity[];
  counts: { entities: number; works: number; readable: number; images: number };
}

/** Every entity's shelf, by entity id: loaded after the timeline, when a shelf is first opened (or the browser is idle). */
export interface Shelves {
  schema: number;
  version: string;
  shelves: Record<string, Work[]>;
}
