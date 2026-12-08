/**
 * The Great Library: where its records and pictures come from. The catalogue is two data files written by scripts/great-library/build.mjs;
 * each is its own chunk of the build, fetched when it is first needed and kept for the session. The pictures are the WebP files beside
 * them, named by the build with a hash, so a picture is fetched only when the timeline shows it.
 *
 * The two files read are those of what the Library shows (the owner, 2026-12-07): the works that have been built into their own standalone
 * application, named in packages/goreview/library-sources/shown.json. The whole catalogue stays beside them (data/gl-catalogue.json,
 * data/gl-shelves.json), built and checked as before, and is not part of the application.
 */
import { ART } from './art-index';
import { CATALOGUE_SCHEMA, type Catalogue, type Shelves, type Work } from './model';

let catalogue: Promise<Catalogue> | undefined;
let shelves: Promise<Shelves> | undefined;

const parse = <T extends { schema: number }>(text: string, what: string): T => {
  const data = JSON.parse(text) as T;
  if (data.schema !== CATALOGUE_SCHEMA) throw new Error(`The Library's ${what} is from another version of the application.`);
  return data;
};

/** The timeline's records. A failed fetch is forgotten, so "Try again" fetches again. */
export function loadCatalogue(): Promise<Catalogue> {
  catalogue ??= import('./data/gl-shown.json?raw').then((m) => parse<Catalogue>(m.default, 'catalogue')).catch((e) => { catalogue = undefined; throw e; });
  return catalogue;
}

/** Every shelf. Fetched after the timeline is on the page (see index.ts), so opening a shelf seldom waits. */
export function loadShelves(): Promise<Shelves> {
  shelves ??= import('./data/gl-shown-shelves.json?raw').then((m) => parse<Shelves>(m.default, 'shelves')).catch((e) => { shelves = undefined; throw e; });
  return shelves;
}

/**
 * For tests of the screen's machinery (a long shelf, a council, a historical reference): the records it is driven with, in place of the
 * two files; with nothing, the files again. The application never calls it.
 */
export function useRecords(records?: { catalogue: Catalogue; shelves: Shelves }): void {
  catalogue = records ? Promise.resolve(records.catalogue) : undefined;
  shelves = records ? Promise.resolve(records.shelves) : undefined;
}

export async function shelfOf(entity: string): Promise<Work[]> {
  return (await loadShelves()).shelves[entity] ?? [];
}

/** The address of a picture file of the catalogue (`gl-augustine.webp`), or undefined when the build does not carry it. */
export const pictureUrl = (file: string): string | undefined => (Object.hasOwn(ART, file) ? ART[file] : undefined);
