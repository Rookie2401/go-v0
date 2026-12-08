// @vitest-environment jsdom
/**
 * What the Great Library shows (the owner, 2026-12-07): only works that have been built into their own standalone application. Seven
 * entries: Biblia (the Bible in the original languages), the Bible in Spanish, in Hindi, in German and in Thai, Euclid's Elements, and
 * Homer. Other works and applications to come are left out; the whole catalogue is kept beside what is shown, and is not deleted.
 *
 * Here: the two files the application reads (data/gl-shown.json, data/gl-shown-shelves.json, written by scripts/great-library/build.mjs
 * from library-sources/shown.json; that they are current is asserted with the whole catalogue, in great-library-catalogue.test.ts), and
 * the screen as a reader meets it. A link is only ever to a work's own application, at an address that was checked; an application with
 * no recorded address is named and never linked; no App Store page is recorded, so none is shown.
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { forgetLibrary } from '../../packages/goreview/app/library/index';
import { loadCatalogue, loadShelves, pictureUrl } from '../../packages/goreview/app/library/data';
import { NO_FILTERS, entityFacts, filterChoices, isHeldOnly, matches, rowNote, settle, shelfSummary, workState } from '../../packages/goreview/app/library/logic';
import type { Catalogue, Shelves, Work } from '../../packages/goreview/app/library/model';
import { destroyRigs, flush, makeRig, type Rig } from './helpers';

const REPO = path.resolve(__dirname, '../..');
const read = (rel: string): string => fs.readFileSync(path.join(REPO, rel), 'utf8');
const json = <T>(rel: string): T => JSON.parse(read(rel)) as T;
const DATA = 'packages/goreview/app/library/data';
const SOURCES = 'packages/goreview/library-sources';

/** The seven, in the order of time the timeline sets them in: [entry, its name, its one application]. */
const SEVEN: readonly (readonly [string, string, string])[] = [
  ['homer', 'Homer', 'homer'],
  ['euclid', 'Euclid\'s Elements', 'euclid'],
  ['biblia', 'Biblia', 'biblia'],
  ['bible-spanish', 'Bible in Spanish', 'biblia-spanish'],
  ['bible-german', 'Bible in German', 'biblia-german'],
  ['bible-hindi', 'Bible in Hindi', 'biblia-hindi'],
  ['bible-thai', 'Bible in Thai', 'biblia-thai'],
];
const TRANSLATIONS = ['spanish', 'hindi', 'german', 'thai'] as const;

let catalogue: Catalogue;
let shelves: Shelves;
beforeAll(async () => {
  catalogue = await loadCatalogue();
  shelves = await loadShelves();
  window.scrollTo = (() => undefined) as typeof window.scrollTo;
  window.scrollBy = (() => undefined) as typeof window.scrollBy;
});
afterEach(() => { destroyRigs(); forgetLibrary(); });

const wait = async (cond: () => boolean, what: string, tries = 600): Promise<void> => {
  for (let i = 0; i < tries; i++) { if (cond()) return; await flush(1); }
  throw new Error(`timed out waiting for ${what}`);
};
const hashIs = (hash: string): Promise<void> => wait(() => window.location.hash === hash, `the address ${hash} (it is ${window.location.hash})`);
async function openLibrary(route = 'library'): Promise<Rig> {
  const rig = await makeRig({ signedIn: true });
  await rig.go(route);
  await wait(() => !!rig.root.querySelector('.gl-chronicle'), 'the timeline');
  return rig;
}
const application = (id: string) => catalogue.applications.find((a) => a.id === id)!;
const allWorks = (): Work[] => Object.values(shelves.shelves).flat();

// ───────────────────────────── the records ─────────────────────────────

describe('what the Great Library shows: the records', () => {
  it('is what the application reads, and nothing of the whole catalogue is', () => {
    expect(read('packages/goreview/app/library/data.ts').match(/import\('[^']+'\)/g)).toEqual(["import('./data/gl-shown.json?raw')", "import('./data/gl-shown-shelves.json?raw')"]);
    expect(catalogue).toEqual(json<Catalogue>(`${DATA}/gl-shown.json`));
    expect(shelves).toEqual(json<Shelves>(`${DATA}/gl-shown-shelves.json`));
    expect(shelves.version).toBe(catalogue.version);
  });

  it('is exactly the seven entries the owner named, each with its own application and no other', () => {
    expect(catalogue.entities.map((e) => [e.id, e.name, ...e.apps])).toEqual(SEVEN.map((row) => [...row]));
    expect(catalogue.applications.map((a) => a.id).sort()).toEqual(SEVEN.map((row) => row[2]).sort());
    expect(Object.keys(shelves.shelves).sort()).toEqual(SEVEN.map((row) => row[0]).sort());
    expect(catalogue.entities.map((e) => e.year)).toEqual([...catalogue.entities.map((e) => e.year)].sort((a, b) => a - b));
    expect(catalogue.counts).toEqual({
      entities: 7,
      works: allWorks().length,
      readable: allWorks().filter((w) => w.availability === 'readable').length,
      images: Object.keys(catalogue.images).length,
    });
    for (const e of catalogue.entities) {
      const shelf = shelves.shelves[e.id]!;
      expect(shelf.length, e.id).toBeGreaterThan(0); // no entry is a placeholder: each has works its application holds
      expect(e.works, e.id).toBe(shelf.length);
      expect(e.readable, e.id).toBe(shelf.filter((w) => w.availability === 'readable').length);
      expect(new Set(shelf.map((w) => w.id)).size, e.id).toBe(shelf.length);
      expect(shelf.every((w) => w.entity === e.id), e.id).toBe(true);
      expect(catalogue.periods.some((p) => p.id === e.period), e.id).toBe(true);
      if (e.image) expect(pictureUrl(catalogue.images[e.image]!.src), e.id).toBeTruthy();
    }
  });

  it('links a work only to its own application, at an address under the one that was checked', () => {
    for (const e of catalogue.entities) {
      const app = application(e.apps[0]!);
      for (const w of shelves.shelves[e.id]!) {
        for (const d of w.destinations) {
          expect(d.app, w.id).toBe(app.id);
          expect(d.url.startsWith(app.url!), `${w.id}: ${d.url}`).toBe(true);
        }
        // a work is here because its application holds it: there is no historical reference among what is shown
        expect(w.availability, w.id).toBe(app.url ? 'readable' : 'held');
        expect(w.destinations.length > 0, w.id).toBe(!!app.url);
      }
    }
    for (const a of catalogue.applications) {
      if (a.url) expect(a.url, a.id).toMatch(/^https:\/\/rookie2401\.github\.io\/[a-z-]+\/$/);
      expect(a.verified.on, a.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(a.verified.how.length, a.id).toBeGreaterThan(20);
    }
    // the applications that are not standalone editions of one work are not named anywhere in what is shown
    const every = JSON.stringify([catalogue.applications, allWorks().flatMap((w) => [w.destinations, w.heldBy ?? []]), catalogue.entities.map((e) => e.apps)]);
    expect(every).not.toMatch(/westerncanon|"ecclesia"|"vetus"|"slovo"|"lisan"/);
    expect(JSON.stringify(allWorks().flatMap((w) => w.destinations.map((d) => d.url)))).not.toMatch(/westerncanon|#great-library|\/vetus\/|\/slovo\/|\/lisan\//);
  });

  it('records no App Store page for any of the seven, and so has none to show', () => {
    for (const a of catalogue.applications) expect(a.appStoreUrl, a.id).toBeUndefined();
    const text = read(`${DATA}/gl-shown.json`) + read(`${DATA}/gl-shown-shelves.json`);
    expect(text).not.toMatch(/appStoreUrl|apps\.apple\.com|testflight\.apple\.com|itunes\.apple\.com/i);
    expect(read(`${SOURCES}/shown.json`)).not.toMatch(/appStoreUrl|apps\.apple\.com|testflight\.apple\.com|itunes\.apple\.com/i);
  });

  it('names Homer’s application without an address: its works are held, never linked, and the words say so', () => {
    const app = application('homer');
    expect(app.url).toBeUndefined();
    expect(app.platforms).toEqual([]);
    const homer = catalogue.entities.find((e) => e.id === 'homer')!;
    expect(isHeldOnly(homer)).toBe(true);
    expect(shelves.shelves.homer!.map((w) => [w.title, w.availability, w.destinations.length, w.heldBy])).toEqual([
      ['Iliad', 'held', 0, ['homer']], ['Odyssey', 'held', 0, ['homer']], ['Homeric Hymns', 'held', 0, ['homer']],
    ]);
    expect(rowNote(homer, catalogue)).toBe('In its own application: no public address is recorded for it');
    expect(shelfSummary(homer)).toBe('3 works · held by an application of their own; no public address is recorded for it, so none can be opened from here');
    expect(workState(shelves.shelves.homer![0]!, catalogue)).toBe('Homer · no address');
    expect(entityFacts(homer, catalogue).find((f) => f.label === 'Held by')?.text).toBe('Homer');
    expect(entityFacts(homer, catalogue).some((f) => f.label === 'Read in')).toBe(false);
    // every other entry is read at an address
    for (const e of catalogue.entities.filter((x) => x.id !== 'homer')) {
      expect(isHeldOnly(e), e.id).toBe(false);
      expect(rowNote(e, catalogue), e.id).toBe('Read in its own application'); // each is named for its application
      expect(application(e.apps[0]!).name, e.id).toBe(e.name);
    }
  });

  it('takes every book of a translated Bible from that edition’s own list, with its own address, title and licence', () => {
    const biblia = json<{ books: { id: string; lang: string }[] }>(`${SOURCES}/apps/biblia.json`);
    for (const name of TRANSLATIONS) {
      const edition = json<{ language: string; text: { title: string; licence: string; licenceUrl?: string }; books: { id: string; en: string; native: string }[] }>(`${SOURCES}/apps/biblia-${name}.json`);
      const app = application(`biblia-${name}`);
      const shelf = shelves.shelves[`bible-${name}`]!;
      expect(shelf.length, name).toBe(66);
      expect(shelf.map((w) => [w.title, w.originalTitle?.text, w.destinations[0]!.url]), name)
        .toEqual(edition.books.map((b) => [b.en, b.native === b.en ? undefined : b.native, `${app.url}#/read/${b.id}/1`])); // Daniel is Daniel in Spanish: said once
      for (const w of shelf) {
        expect(w.language, w.id).toBe(edition.language);
        expect(w.status, w.id).toBe('Translation');
        expect(w.destinations, w.id).toHaveLength(1);
        expect(w.destinations[0]!.languages, w.id).toEqual([edition.language]);
        expect(w.editions, w.id).toHaveLength(1);
        expect(w.editions[0], w.id).toMatchObject({ role: 'translation', language: edition.language, containedIn: edition.text.title, licence: edition.text.licence });
      }
      // a book's original language is Biblia's record of the same book
      expect(shelf.map((w) => w.originalLanguage), name).toEqual(edition.books.map((b) => (biblia.books.find((x) => x.id === b.id)!.lang === 'he' ? 'he' : 'grc')));
      const entity = catalogue.entities.find((e) => e.id === `bible-${name}`)!;
      expect(entity.languages, name).toEqual([edition.language]);
      expect(entity.nativeName, name).toEqual({ text: edition.text.title, lang: edition.language });
      expect(entity.kind, name).toBe('bible');
    }
    // Biblia: the 39 books of the Hebrew Bible and the 27 of the Greek New Testament, at Biblia's own addresses
    const shelf = shelves.shelves.biblia!;
    expect(shelf.map((w) => w.destinations[0]!.url)).toEqual(biblia.books.map((b) => `https://rookie2401.github.io/biblia/#/read/${b.id}/1`));
    expect(shelf.filter((w) => w.originalLanguage === 'he').length).toBe(39);
    expect(shelf.filter((w) => w.originalLanguage === 'grc').length).toBe(27);
  });

  it('keeps the whole catalogue beside it: nothing was deleted to show less', () => {
    const whole = json<Catalogue>(`${DATA}/gl-catalogue.json`);
    const wholeShelves = json<Shelves>(`${DATA}/gl-shelves.json`);
    expect(whole.counts.entities).toBeGreaterThan(150);
    expect(Object.values(wholeShelves.shelves).flat().length).toBeGreaterThan(1000);
    expect(whole.applications.map((a) => a.id)).toEqual(expect.arrayContaining(['ecclesia', 'vetus', 'westerncanon', 'slovo', 'lisan']));
    // what is shown is made of the whole catalogue's own records wherever it has them: the same pictures, periods and (for Homer) the same entry
    for (const [id, image] of Object.entries(catalogue.images)) expect(whole.images[id], id).toEqual(image);
    expect(catalogue.periods).toEqual(whole.periods);
    const pick = (c: Catalogue) => { const e = c.entities.find((x) => x.id === 'homer')!; return [e.name, e.nativeName, e.dates, e.year, e.certainty, e.introduction, e.introductionSource, e.image]; };
    expect(pick(catalogue)).toEqual(pick(whole));
    for (const w of shelves.shelves.biblia!) expect(wholeShelves.shelves['masoretic-text']!.concat(wholeShelves.shelves['greek-new-testament']!).some((x) => x.id === w.id && x.title === w.title), w.id).toBe(true);
  });

  it('offers only filters that leave something on the line, and finds an entry by its application’s name or a book’s', () => {
    const shown = (f: Partial<typeof NO_FILTERS>): string[] => catalogue.entities.filter((e) => matches(e, { ...NO_FILTERS, ...f })).map((e) => e.id);
    const choices = filterChoices(catalogue);
    expect(choices.languages.map((l) => l.name)).toEqual(['Hebrew', 'Greek', 'German', 'Spanish', 'Hindi', 'Thai']);
    expect(choices.disciplines.map((d) => d.id)).toEqual(['sacred-scripture', 'mathematics', 'literature']);
    for (const l of choices.languages) expect(shown({ language: l.id }).length, l.id).toBeGreaterThan(0);
    for (const d of choices.disciplines) expect(shown({ discipline: d.id }).length, d.id).toBeGreaterThan(0);
    expect(shown({ language: 'es' })).toEqual(['bible-spanish']);
    expect(shown({ language: 'grc' })).toEqual(['homer', 'euclid', 'biblia']);
    expect(shown({ query: 'iliad' })).toEqual(['homer']);
    expect(shown({ query: 'schlachter' })).toEqual(['bible-german']);
    expect(shown({ query: 'augustine' })).toEqual([]);
    // an address of the wider Library that is not shown settles on the timeline
    expect(settle({ entity: 'augustine', panel: 'profile' }, catalogue)).toEqual({ panel: 'overview' });
  });
});

// ───────────────────────────── the screen ─────────────────────────────

describe('what the Great Library shows: the screen', () => {
  it('sets the seven on the timeline and the five Bibles at its head, and nothing else', async () => {
    const rig = await openLibrary();
    expect(rig.qa('.gl-row').map((r) => r.dataset.entity)).toEqual(SEVEN.map((row) => row[0]));
    expect(rig.qa('.gl-row [data-gl-label]').map((l) => l.textContent)).toEqual(SEVEN.map((row) => row[1]));
    expect(rig.qa('.gl-period').filter((p) => !p.hidden).map((p) => p.getAttribute('aria-label')))
      .toEqual(['The Ancient World', 'Classical Antiquity', 'Rome and the Early Church', 'The Modern Age']);
    const cards = rig.qa<HTMLButtonElement>('.gl-scripture-editions button');
    expect(cards.map((c) => c.dataset.entity)).toEqual(['biblia', 'bible-spanish', 'bible-hindi', 'bible-german', 'bible-thai']);
    expect(cards.map((c) => c.querySelector('strong')!.textContent)).toEqual(['Biblia', 'Bible in Spanish', 'Bible in Hindi', 'Bible in German', 'Bible in Thai']);
    expect(cards.map((c) => c.querySelector('span')!.textContent)).toEqual(['Hebrew · Greek', 'Spanish', 'Hindi', 'German', 'Thai']);
    expect(rig.q('.gl-scripture-caption').textContent).toBe('The Bible in the original languages and in four translations');
    // what a row is is said in words and drawn, not left to colour
    expect(rig.q('#gl-entry-bible-spanish').getAttribute('aria-label')).toBe('Bible in Spanish (a Bible)');
    expect(rig.q('#gl-entry-bible-spanish').querySelector('svg.gl-kind-icon')).toBeTruthy();
    expect(rig.q('#gl-entry-euclid').getAttribute('aria-label')).toBe('Euclid\'s Elements (a text)');
    expect(rig.q('#gl-entry-homer').getAttribute('aria-label')).toBe('Homer');
    expect(rig.q('.gl-row[data-entity="homer"] .gl-row-note').textContent).toBe('In its own application: no public address is recorded for it');
    expect(rig.q('.gl-row[data-entity="biblia"] .gl-row-note').textContent).toBe('Read in its own application');
    // a date keeps to its row: Biblia's is the two traditions' own words, as much of each as a row has room for
    expect(rig.q('.gl-row[data-entity="biblia"] .gl-row-date').textContent).toBe('Hebrew: text fixed c. 7th–10th century AD; Greek: mid to late 1st century');
    for (const e of catalogue.entities) expect(e.dates.length, e.id).toBeLessThanOrEqual(75);
    expect(rig.q('.gl-head-credit').textContent).toMatch(/Rembrandt/);
  });

  it('opens a translated Bible at its books, and a book at that edition’s own application', async () => {
    const rig = await openLibrary('library/bible-spanish');
    await wait(() => !!rig.root.querySelector('.gl-profile h1'), 'the entry');
    expect(rig.q('.gl-profile h1').textContent).toBe('Bible in Spanish');
    expect(rig.q('.gl-profile .gl-label').textContent).toBe('The Bible in translation');
    expect(rig.q('.gl-profile .gl-native-name').textContent).toBe('Santa Biblia — Reina Valera 1909');
    expect(rig.q('.gl-profile .gl-native-name').getAttribute('lang')).toBe('es');
    expect(rig.q('.gl-profile .gl-facts').textContent).toContain('Read inBible in Spanish');
    // no picture of the edition is held: the page says whose picture stands behind it
    expect(rig.q('.gl-profile .gl-credit').textContent).toMatch(/^No picture of this entry is held\./);
    rig.qa<HTMLButtonElement>('.gl-profile button').find((b) => b.textContent!.includes('Explore the books'))!.click();
    await hashIs('#/library/bible-spanish/works');
    await wait(() => rig.qa('.gl-list-row').length > 0, 'the books');
    expect(rig.qa('.gl-list-row').length).toBe(60);
    expect(rig.q('.gl-more').textContent).toBe('Show 6 more of 6');
    expect(rig.root.querySelector('.gl-toggle')).toBeNull(); // every book can be read: there is nothing to narrow
    expect(rig.q('.gl-list-row .gl-list-facts').textContent).toBe('Spanish');
    rig.q<HTMLButtonElement>('.gl-list-row').click();
    await hashIs('#/library/bible-spanish/works/bible-spanish-gen');
    expect(rig.q('.gl-work h1').textContent).toBe('Genesis');
    expect(rig.q('.gl-work .gl-work-original').textContent).toBe('Génesis');
    const links = rig.qa<HTMLAnchorElement>('.gl-work a.gl-read');
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['https://rookie2401.github.io/biblia-spanish/#/read/Gen/1']);
    expect(links[0]!.target).toBe('_blank');
    expect(links[0]!.rel).toBe('noopener noreferrer');
    expect(rig.q('.gl-work .gl-chips').textContent).toContain('Translation');
    expect(rig.q('.gl-work .gl-editions').textContent).toContain('Santa Biblia — Reina Valera 1909');
  });

  it('opens Biblia at its sixty-six books, and the Elements with one way to read it: its own application', async () => {
    const rig = await openLibrary();
    rig.q<HTMLButtonElement>('.gl-scripture-editions button[data-entity="biblia"]').click();
    await hashIs('#/library/biblia/works');
    await wait(() => rig.qa('.gl-list-row').length > 0, 'the books');
    expect(rig.q('.gl-shelf h1').textContent).toBe('Biblia');
    expect(rig.q('.gl-shelf-summary').textContent).toBe('66 works · all can be read in an application');
    await rig.go('library/euclid/works/wc-euclid-elements');
    await wait(() => !!rig.root.querySelector('.gl-work a.gl-read'), 'the Elements');
    expect(rig.q('.gl-work h1').textContent).toBe('Elements');
    expect(rig.q('.gl-work .gl-work-author').textContent).toBe('Euclid');
    expect(rig.qa<HTMLAnchorElement>('.gl-work a.gl-read').map((a) => a.getAttribute('href'))).toEqual(['https://rookie2401.github.io/euclid-elements/']);
    expect(rig.root.querySelector('.gl-work .gl-editions')).toBeNull();
  });

  it('names the Homer application on a work’s page and gives no link to it', async () => {
    const rig = await openLibrary('library/homer/works');
    await wait(() => rig.qa('.gl-list-row').length > 0, 'the shelf');
    expect(rig.qa('.gl-list-row').map((r) => [r.querySelector('.gl-list-title')!.textContent, r.dataset.availability, r.querySelector('.gl-list-state')!.textContent]))
      .toEqual([['Iliad', 'held', 'Homer · no address'], ['Odyssey', 'held', 'Homer · no address'], ['Homeric Hymns', 'held', 'Homer · no address']]);
    expect(rig.q('.gl-shelf-summary').textContent).toMatch(/no public address is recorded for it/);
    rig.q<HTMLButtonElement>('.gl-list-row').click();
    await hashIs('#/library/homer/works/wc-homer-iliad');
    expect(rig.q('.gl-work h1').textContent).toBe('Iliad');
    expect(rig.q('.gl-work .gl-work-head .gl-label').textContent).toBe('In its own application');
    expect(rig.q('.gl-work .gl-section-title').textContent).toBe('Where it is held');
    expect(rig.q('.gl-work .gl-destination-name').textContent).toBe('Homer');
    expect(rig.q('.gl-work .gl-destinations').textContent).toContain('no public address is recorded for it: the Library gives no link to it.');
    // no link of any kind on the work's page, and nothing that says it is a historical record or that it can be read
    expect(rig.qa('.gl-work a')).toEqual([]);
    expect(rig.q('.gl-work').textContent).not.toMatch(/Historical reference|Available to read|Read online|No GoLearn application holds/);
  });

  it('settles an address of an entry it no longer shows on the timeline, without an error', async () => {
    // opened cold at such an address (an old link): the timeline, with nothing opened
    const rig = await openLibrary('library/augustine/works');
    expect(rig.q('.gl').getAttribute('data-inside')).toBe('false');
    expect(rig.qa('.gl-row').length).toBe(7);
    expect(rig.root.querySelector('.gl-profile h1, .gl-shelf h1, .gl-work h1')).toBeNull();
    // and from inside the Library: back to the timeline's own address
    await rig.go('library/homer');
    await wait(() => rig.q('.gl').getAttribute('data-inside') === 'true', 'Homer');
    await rig.go('library/plato/works/no-such-work');
    await hashIs('#/library');
    expect(rig.q('.gl').getAttribute('data-inside')).toBe('false');
  });
});
