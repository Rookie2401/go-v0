/**
 * The Great Library: the parts that do not touch the page. Where a route leads, what a filter lets through, the words for a record.
 * Nothing here invents a fact: every sentence is put together from fields of the catalogue (model.ts).
 */
import { DISCIPLINES, type Application, type Catalogue, type Destination, type Edition, type Entity, type LibraryImage, type Work } from './model';

// ── routes ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Where the Library stands: on the timeline, on an entry's page, among its works, or on one work. */
export interface LibraryView {
  entity?: string;
  panel: 'overview' | 'profile' | 'shelf' | 'work';
  work?: string;
}

export const OVERVIEW: LibraryView = { panel: 'overview' };

/** `['augustine', 'works', 'confessions']` (the parts of `#/library/augustine/works/confessions`) → the view. Unknown shapes are the timeline. */
export function viewOf(params: readonly string[]): LibraryView {
  const [entity, works, work] = params.map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
  if (!entity) return OVERVIEW;
  if (works !== 'works') return { entity, panel: 'profile' };
  return work ? { entity, panel: 'work', work } : { entity, panel: 'shelf' };
}

export function routeOf(view: LibraryView): string {
  if (!view.entity || view.panel === 'overview') return 'library';
  const base = `library/${encodeURIComponent(view.entity)}`;
  if (view.panel === 'profile') return base;
  return view.panel === 'work' && view.work ? `${base}/works/${encodeURIComponent(view.work)}` : `${base}/works`;
}

/** One step back: a work to its shelf, a shelf to its entry, an entry to the timeline. */
export function parentOf(view: LibraryView): LibraryView {
  if (view.panel === 'work') return { entity: view.entity, panel: 'shelf' };
  if (view.panel === 'shelf') return { entity: view.entity, panel: 'profile' };
  return OVERVIEW;
}

export const sameView = (a: LibraryView, b: LibraryView): boolean => a.panel === b.panel && a.entity === b.entity && a.work === b.work;

/** A view the catalogue cannot show falls back to the nearest one it can: an unknown entry to the timeline, an entry without works to its page. */
export function settle(view: LibraryView, catalogue: Catalogue): LibraryView {
  if (view.panel === 'overview') return OVERVIEW;
  const entity = catalogue.entities.find((e) => e.id === view.entity);
  if (!entity) return OVERVIEW;
  if (view.panel !== 'profile' && entity.works === 0) return { entity: entity.id, panel: 'profile' };
  return view;
}

// ── filters ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Filters { discipline: string; language: string; query: string }
export const NO_FILTERS: Filters = { discipline: '', language: '', query: '' };

const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();

export function matches(entity: Entity, filters: Filters): boolean {
  if (filters.discipline && !entity.disciplines.includes(filters.discipline as Entity['disciplines'][number])) return false;
  if (filters.language && !entity.languages.includes(filters.language)) return false;
  const term = filters.query.trim().toLowerCase();
  if (!term) return true;
  return entity.search.includes(term) || entity.search.includes(fold(term));
}

export const isFiltered = (f: Filters): boolean => !!(f.discipline || f.language || f.query.trim());

/** The disciplines and languages that at least one entry has, in the catalogue's order: what the two menus offer. */
export function filterChoices(catalogue: Catalogue): { disciplines: { id: string; name: string }[]; languages: { id: string; name: string }[] } {
  const has = (pick: (e: Entity) => readonly string[]): Set<string> => new Set(catalogue.entities.flatMap((e) => [...pick(e)]));
  const d = has((e) => e.disciplines);
  const l = has((e) => e.languages);
  return {
    disciplines: DISCIPLINES.filter((x) => d.has(x.id)).map((x) => ({ id: x.id, name: x.name })),
    languages: catalogue.languages.filter((x) => l.has(x.id) && x.id !== 'other'),
  };
}

// ── dates ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Plain years ("c. 354–430") are set large beside the line; a date that needs words is set as a quieter note. (Ecclesia's rule.) */
export const isLongDate = (dates: string): boolean => dates.length > 16;
const NO_BREAK_SPACE = String.fromCharCode(0xa0);
/** Where plain years must break, they break after the dash, never inside "c. 220". */
export const dateText = (dates: string): string => (isLongDate(dates) ? dates : dates.replace(/ /g, NO_BREAK_SPACE));

/** What the record says about how sure its date is, in words; nothing for a date that is simply known. */
export function certaintyNote(entity: Entity): string {
  switch (entity.certainty) {
    case 'approximate': return 'approximate';
    case 'traditional': return 'the traditional dating';
    case 'disputed': return 'disputed';
    case 'unknown': return 'not established';
    default: return '';
  }
}

// ── words for a record ───────────────────────────────────────────────────────────────────────────────────────────────

/** A name in the parts it is set and flown in: words, and the halves of a hyphenated word ("Niceno-" and "Constantinopolitan"). */
export function nameParts(name: string): { text: string; word: boolean }[] {
  return name.split(/(\s+)/).flatMap((part, index) => (
    index % 2 ? [{ text: part, word: false }] : (part.match(/[^-]+-?|-/g) ?? [part]).map((piece) => ({ text: piece, word: true }))
  )).filter((p) => p.text.length > 0);
}

/** The small label over an entry's name. */
export function kindLabel(entity: Entity, periodName: string): string {
  if (entity.label) return entity.label;
  if (entity.kind === 'bible') return 'Holy Scripture';
  if (entity.kind === 'event') return entity.origin === 'ecclesia' ? 'Church council' : 'Historical event';
  if (entity.kind === 'collection') return 'Textual tradition';
  if (entity.kind === 'work') return 'Historical text';
  return entity.era ?? periodName;
}

export function aboutLabel(entity: Entity): string {
  if (entity.kind === 'event') return 'The council';
  if (entity.kind === 'bible') return 'About this Bible';
  if (entity.kind === 'collection') return 'About this tradition';
  if (entity.kind === 'work') return 'About this text';
  return 'Life & work';
}

export function shelfLabels(entity: Entity): { open: string; back: string; over: string } {
  if (entity.kind === 'work') return { open: 'Explore the text', back: 'Back to the text', over: 'The text' };
  if (entity.kind === 'event') return { open: 'Explore the council’s documents', back: 'Back to the council', over: 'The documents of' };
  if (entity.kind === 'collection') return { open: 'Explore the books', back: 'Back to the tradition', over: 'The books of' };
  if (entity.kind === 'bible') return { open: 'Explore the books', back: 'Back to the Bible', over: 'The books of' };
  return { open: 'Explore the works', back: 'Back to the author', over: 'The works of' };
}

const list = (items: readonly string[]): string => (items.length <= 2 ? items.join(' and ') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

export const appName = (catalogue: Catalogue, id: string): string => catalogue.applications.find((a) => a.id === id)?.name ?? id;
export const languageName = (catalogue: Catalogue, id: string): string => catalogue.languages.find((l) => l.id === id)?.name ?? id;

/** An entry whose works an application holds, with no address recorded for that application: there is nothing to read from the Library. */
export const isHeldOnly = (entity: Entity): boolean => !entity.readable && entity.apps.length > 0;

/** Said wherever an application is named and cannot be linked. */
export const NO_ADDRESS = 'no public address is recorded for it';

/** Under a name on the timeline: where its works can be read. Nothing for an entry that is a historical record only. */
export function rowNote(entity: Entity, catalogue: Catalogue): string {
  const own = entity.apps.length === 1 && appName(catalogue, entity.apps[0]!) === entity.name; // the entry is named for its application: not said twice
  if (isHeldOnly(entity)) return `In its own application${own ? '' : `, ${list([...new Set(entity.apps.map((a) => appName(catalogue, a)))])}`}: ${NO_ADDRESS}`;
  if (!entity.readable) return '';
  if (own) return 'Read in its own application';
  const names = [...new Set(entity.apps.map((a) => appName(catalogue, a).replace(/ in the original$/, '')))];
  return `Read in ${names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : list(names)}`;
}

export function shelfSummary(entity: Entity): string {
  const works = `${entity.works} ${entity.works === 1 ? 'work' : 'works'}`;
  if (isHeldOnly(entity)) return `${works} · held by an application of ${entity.works === 1 ? 'its' : 'their'} own; ${NO_ADDRESS}, so none can be opened from here`;
  if (!entity.readable) return `${works} · a historical record: none is held by a reading application yet`;
  if (entity.readable === entity.works) return `${works} · ${entity.works === 1 ? 'it can' : 'all can'} be read in an application`;
  return `${works} · ${entity.readable} can be read in an application`;
}

/** The facts of an entry's page, each from a field of its record. */
export function entityFacts(entity: Entity, catalogue: Catalogue): { label: string; text: string }[] {
  const note = certaintyNote(entity);
  const facts = [{ label: 'Dates', text: note ? `${entity.dates} (${note})` : entity.dates }];
  const languages = entity.languages.filter((l) => l !== 'other').map((l) => languageName(catalogue, l));
  if (languages.length) facts.push({ label: languages.length === 1 ? 'Language' : 'Languages', text: list(languages) });
  const disciplines = entity.disciplines.map((d) => DISCIPLINES.find((x) => x.id === d)?.name ?? d);
  if (disciplines.length) facts.push({ label: 'Filed under', text: disciplines.join(' · ') });
  if (entity.works) facts.push({ label: 'Works', text: entity.readable ? `${entity.works} catalogued, ${entity.readable} to read` : `${entity.works} catalogued` });
  if (entity.apps.length) facts.push({ label: isHeldOnly(entity) ? 'Held by' : 'Read in', text: list([...new Set(entity.apps.map((a) => appName(catalogue, a)))]) });
  return facts;
}

/** What kind of picture it is, in the words shown beside its credit; nothing where the record makes no claim. */
export function imageKindNote(image: LibraryImage): string {
  switch (image.kind) {
    case 'contemporary-portrait': return 'A portrait from the sitter’s lifetime';
    case 'later-portrait': return 'A later portrait, not made from life';
    case 'manuscript': return 'From a manuscript';
    case 'photograph': return 'A photograph';
    default: return '';
  }
}

/**
 * A picture's credit line as the screen shows it. The records end their line with the licence ("…, public domain", "…, CC BY-SA 4.0."),
 * and the screen gives the licence beside it as a link: so the line is shown without that ending, and the licence is said once.
 */
export function creditText(image: LibraryImage): string {
  return image.credit.replace(/[,.;]?\s*(?:public domain|CC0(?: 1\.0)?|CC BY(?:-SA)? \d\.\d)\.?\s*$/i, '').trim() || image.credit;
}

/** The line of small facts under a work's title in a list. */
export function workFacts(work: Work, catalogue: Catalogue, parent?: Work): string {
  return [work.composed, languageName(catalogue, work.language ?? work.originalLanguage), parent ? `in ${parent.title}` : '', work.kind === 'collection' ? 'A collection' : '']
    .filter(Boolean).join(' · ');
}

/** What stands at the right of a work's row: where it is read, or that it is a record only. */
export function workState(work: Work, catalogue: Catalogue): string {
  if (work.availability === 'held') return `${list((work.heldBy ?? []).map((a) => appName(catalogue, a)))} · no address`;
  if (work.availability !== 'readable') return 'Historical reference';
  const names = [...new Set(work.destinations.map((d) => appName(catalogue, d.app).replace(/ in the original$/, '')))];
  return names.length > 2 ? `${names[0]} and ${names.length - 1} more` : list(names);
}

/** The button of a destination: what pressing it does. Every address is one the catalogue was built with. */
export function destinationAction(destination: Destination, application: Application | undefined): string {
  if (destination.opens === 'work') return 'Read online';
  if (destination.opens === 'shelf') return 'Open its shelf';
  return `Open ${application?.name ?? 'the application'}`;
}

export function destinationFacts(destination: Destination, catalogue: Catalogue): string {
  const languages = destination.languages.map((l) => languageName(catalogue, l));
  const opens = destination.opens === 'work' ? '' : destination.opens === 'shelf' ? 'Opens the shelf this work stands on' : 'Opens the application: it has no address for a single work';
  // an application's own note already names the language of a single text ("Greek · Bekker")
  const inLanguages = languages.length && (!destination.note || languages.length > 1) ? `In ${list(languages)}` : '';
  return [destination.note, inLanguages, opens].filter(Boolean).join(' · ');
}

export function editionLine(edition: Edition, catalogue: Catalogue): string {
  const who = edition.translator ? `translated by ${edition.translator}` : edition.editor ? `edited by ${edition.editor}` : '';
  const printed = [edition.publisher, edition.place, edition.year ? String(edition.year) : ''].filter(Boolean).join(', ');
  return [edition.role === 'original' ? 'The original' : 'A translation', languageName(catalogue, edition.language), who, edition.containedIn, printed].filter(Boolean).join(' · ');
}

/** Ecclesia's cloth colours for a bound book, by a work's place on its shelf. */
const CLOTH = ['#704c3a', '#34473a', '#6d3f3d', '#344958', '#745b37', '#454239', '#523a4b'];
export const clothOf = (index: number): string => CLOTH[((index % CLOTH.length) + CLOTH.length) % CLOTH.length]!;

/** The entries on either side of one that have a picture: fetched ahead, so the background is ready when the reader arrives. */
export function neighboursWithPictures(entities: readonly Entity[], index: number, ahead = 2, behind = 1): string[] {
  const out: string[] = [];
  for (let i = index + 1, n = 0; i < entities.length && n < ahead; i++) if (entities[i]!.image) { out.push(entities[i]!.image!); n += 1; }
  for (let i = index - 1, n = 0; i >= 0 && n < behind; i--) if (entities[i]!.image) { out.push(entities[i]!.image!); n += 1; }
  return out;
}
