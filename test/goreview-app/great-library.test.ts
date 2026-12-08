// @vitest-environment jsdom
/**
 * The Great Library inside GoReview: its place on the home, its route in the shell, and the screen itself (the timeline, an entry's page,
 * its shelf, a work), driven the way a reader drives it.
 *
 * The screen is driven here with the whole catalogue (data/gl-catalogue.json, data/gl-shelves.json): the long shelves, the councils and the
 * historical references are what its machinery is for, and those records are kept. The application itself reads only what is shown, the
 * works built into their own standalone application; what a reader sees of those is in great-library-shown.test.ts.
 *
 * jsdom has no layout and no Web Animations: the Library then makes every change at once (index.ts: `camera`), which is also what a reader
 * who asked for reduced motion gets. What moves, and how, is checked in a browser (docs/great-library/README.md, "Testing").
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { parseHash } from '../../packages/goreview/app/app';
import { forgetLibrary } from '../../packages/goreview/app/library/index';
import {
  NO_FILTERS, OVERVIEW, dateText, destinationAction, destinationFacts, filterChoices, isLongDate, matches, nameParts, neighboursWithPictures,
  parentOf, routeOf, rowNote, settle, shelfSummary, viewOf, workState, imageKindNote, creditText,
} from '../../packages/goreview/app/library/logic';
import { loadCatalogue, loadShelves, pictureUrl, useRecords } from '../../packages/goreview/app/library/data';
import type { Catalogue, Shelves } from '../../packages/goreview/app/library/model';
import { LIBRARY_MOTTO } from '../../packages/goreview/app/library/tile';
import { destroyRigs, flush, makeRig, type Rig } from './helpers';

let catalogue: Catalogue;
let shelves: Shelves;
beforeAll(async () => {
  const whole = (file: string): unknown => JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../packages/goreview/app/library/data', file), 'utf8'));
  useRecords({ catalogue: whole('gl-catalogue.json') as Catalogue, shelves: whole('gl-shelves.json') as Shelves });
  catalogue = await loadCatalogue();
  shelves = await loadShelves();
  // jsdom announces these as "not implemented"; the Library only asks the window to move
  window.scrollTo = (() => undefined) as typeof window.scrollTo;
  window.scrollBy = (() => undefined) as typeof window.scrollBy;
});
afterAll(() => { useRecords(); });
afterEach(() => { destroyRigs(); forgetLibrary(); });

const wait = async (cond: () => boolean, what: string, tries = 600): Promise<void> => {
  for (let i = 0; i < tries; i++) { if (cond()) return; await flush(1); }
  throw new Error(`timed out waiting for ${what}`);
};
const hashIs = (hash: string): Promise<void> => wait(() => window.location.hash === hash, `the address ${hash} (it is ${window.location.hash})`);
const visibleRows = (rig: Rig): HTMLElement[] => rig.qa('.gl-row').filter((r) => !r.hidden);
const press = (key: string): void => { window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); };

async function openLibrary(route = 'library'): Promise<Rig> {
  const rig = await makeRig({ signedIn: true });
  await rig.go(route);
  await wait(() => !!rig.root.querySelector('.gl-chronicle'), 'the timeline');
  return rig;
}

// ───────────────────────────── the parts that touch no page ─────────────────────────────

describe('the Great Library: routes, filters and the words for a record', () => {
  it('reads an address into a view and writes it back the same', () => {
    expect(viewOf([])).toEqual(OVERVIEW);
    expect(viewOf(['augustine'])).toEqual({ entity: 'augustine', panel: 'profile' });
    expect(viewOf(['augustine', 'works'])).toEqual({ entity: 'augustine', panel: 'shelf' });
    expect(viewOf(['augustine', 'works', 'augustine-confessions'])).toEqual({ entity: 'augustine', panel: 'work', work: 'augustine-confessions' });
    expect(viewOf(['augustine', 'elsewhere'])).toEqual({ entity: 'augustine', panel: 'profile' });
    for (const params of [[], ['augustine'], ['augustine', 'works'], ['augustine', 'works', 'augustine-confessions']]) {
      expect(routeOf(viewOf(params))).toBe(['library', ...params].join('/'));
      expect(parseHash(`#/${routeOf(viewOf(params))}`)).toMatchObject({ id: 'library', params });
    }
  });

  it('steps back one screen at a time: a work to its shelf, a shelf to its entry, an entry to the timeline', () => {
    const work = viewOf(['augustine', 'works', 'x']);
    expect(parentOf(work)).toEqual({ entity: 'augustine', panel: 'shelf' });
    expect(parentOf(parentOf(work))).toEqual({ entity: 'augustine', panel: 'profile' });
    expect(parentOf(parentOf(parentOf(work)))).toEqual(OVERVIEW);
  });

  it('settles an address the catalogue cannot show on the nearest thing it can', () => {
    expect(settle({ entity: 'nobody', panel: 'profile' }, catalogue)).toEqual(OVERVIEW);
    expect(settle({ entity: 'council-trent', panel: 'shelf' }, catalogue)).toEqual({ entity: 'council-trent', panel: 'profile' }); // no documents catalogued
    expect(settle({ entity: 'augustine', panel: 'shelf' }, catalogue)).toEqual({ entity: 'augustine', panel: 'shelf' });
  });

  it('filters by discipline, by language and by a search that ignores accents and case', () => {
    const shown = (f: Partial<typeof NO_FILTERS>): string[] => catalogue.entities.filter((e) => matches(e, { ...NO_FILTERS, ...f })).map((e) => e.id);
    expect(shown({}).length).toBe(catalogue.entities.length);
    expect(shown({ discipline: 'mathematics' })).toEqual(['euclid', 'archimedes', 'ptolemy', 'isaac-newton']);
    expect(shown({ discipline: 'mathematics', language: 'la' })).toEqual(['isaac-newton']);
    expect(shown({ query: 'ILIAD' })).toEqual(['homer']);
    expect(shown({ query: 'jahiz' })).toContain('al-jahiz'); // typed without the diacritics of al-Jāḥiẓ
    expect(shown({ query: 'zzzz' })).toEqual([]);
    const choices = filterChoices(catalogue);
    expect(choices.disciplines.map((d) => d.id)).toContain('sacred-scripture');
    expect(choices.languages.map((l) => l.id)).not.toContain('other');
    for (const l of choices.languages) expect(shown({ language: l.id }).length, l.id).toBeGreaterThan(0); // no choice that empties the timeline
    for (const d of choices.disciplines) expect(shown({ discipline: d.id }).length, d.id).toBeGreaterThan(0);
  });

  it('shows a date as its source wrote it: plain years kept together, a date that needs words left to wrap', () => {
    expect(isLongDate('c. 354–430')).toBe(false);
    expect(dateText('c. 354–430')).toBe('c. 354–430');
    const long = 'anonymous homily, c. 120–160';
    expect(isLongDate(long)).toBe(true);
    expect(dateText(long)).toBe(long);
  });

  it('breaks a name into the words that are set and moved, keeping a hyphen with the half before it', () => {
    expect(nameParts('Augustine of Hippo').filter((p) => p.word).map((p) => p.text)).toEqual(['Augustine', 'of', 'Hippo']);
    expect(nameParts('Niceno-Constantinopolitan Creed').filter((p) => p.word).map((p) => p.text)).toEqual(['Niceno-', 'Constantinopolitan', 'Creed']);
    expect(nameParts('Augustine of Hippo').map((p) => p.text).join('')).toBe('Augustine of Hippo');
  });

  it('says where a work is read only from its destinations, and calls a work without one a historical reference', () => {
    const augustine = catalogue.entities.find((e) => e.id === 'augustine')!;
    expect(rowNote(augustine, catalogue)).toMatch(/^Read in /);
    expect(shelfSummary(augustine)).toBe('122 works · 44 can be read in an application');
    const trent = catalogue.entities.find((e) => e.id === 'council-trent')!;
    expect(rowNote(trent, catalogue)).toBe('');
    const reference = shelves.shelves.aquinas!.find((w) => w.id === 'aquinas-being-essence')!;
    expect(workState(reference, catalogue)).toBe('Historical reference');
    const readable = shelves.shelves.aquinas!.find((w) => w.availability === 'readable')!;
    for (const d of readable.destinations) {
      const app = catalogue.applications.find((a) => a.id === d.app);
      expect(destinationAction(d, app)).toMatch(/^(Read online|Open its shelf|Open .+)$/);
      if (d.opens !== 'work') expect(destinationFacts(d, catalogue)).toMatch(/Opens the (shelf|application)/); // never called a link to the work when it is not
    }
  });

  it('says what kind of picture a picture is, and fetches ahead only pictures that exist', () => {
    const kinds = new Set(Object.values(catalogue.images).map((i) => i.kind));
    expect(kinds.has('later-portrait')).toBe(true);
    const later = Object.values(catalogue.images).find((i) => i.kind === 'later-portrait')!;
    expect(imageKindNote(later)).toBe('A later portrait, not made from life');
    expect(imageKindNote({ ...later, kind: 'artwork' })).toBe('');
    // the licence is said once: the credit line is shown without the licence the record ends it with, which stands beside it as a link
    expect(creditText({ ...later, credit: 'Marble bust of Homer; British Museum. Photograph by A. Person, 2024, resized for display, CC BY-SA 4.0.' })).toBe('Marble bust of Homer; British Museum. Photograph by A. Person, 2024, resized for display');
    expect(creditText({ ...later, credit: 'Godfrey Kneller, Portrait of Isaac Newton, 1689, public domain' })).toBe('Godfrey Kneller, Portrait of Isaac Newton, 1689');
    expect(creditText({ ...later, credit: 'Marble bust of Herodotos, The Metropolitan Museum of Art, CC0' })).toBe('Marble bust of Herodotos, The Metropolitan Museum of Art');
    expect(creditText({ ...later, credit: 'Unknown artist, portrait (1783), public domain, Digitaler Portraitindex' })).toBe('Unknown artist, portrait (1783), public domain, Digitaler Portraitindex');
    expect(creditText({ ...later, credit: 'public domain' })).toBe('public domain');
    for (const image of Object.values(catalogue.images)) expect(creditText(image).length, image.id).toBeGreaterThan(10);
    const i = catalogue.entities.findIndex((e) => e.id === 'augustine');
    const ahead = neighboursWithPictures(catalogue.entities, i);
    expect(ahead.length).toBeGreaterThan(0);
    for (const id of ahead) expect(pictureUrl(catalogue.images[id]!.src), id).toBeTruthy();
    expect(pictureUrl('gl-nobody.webp')).toBeUndefined();
  });
});

// ───────────────────────────── its place in GoReview ─────────────────────────────

describe('the Great Library on the GoLearn home', () => {
  it('has a tile of its own beside GoReview, never inside it, that says what it is', async () => {
    const rig = await makeRig({ signedIn: true });
    // the GoReview home has no door to the Library (the owner, 2026-12-07: "The Great Library should not be nested inside GoReview")
    await rig.go('review');
    expect(rig.root.querySelector('#entry-library')).toBeNull();
    await rig.go('home');
    const tile = rig.q<HTMLAnchorElement>('#entry-library');
    expect(tile.tagName).toBe('A');
    expect(tile.getAttribute('href')).toBe('#/library');
    expect(tile.closest('section.library-entry')).toBeTruthy();
    // its peer on the same home: GoReview, a tile of the same kind, and nothing else
    expect(rig.qa('.golearn-home .library-tile').map((a) => [a.id, a.getAttribute('href')])).toEqual([['entry-review', '#/review'], ['entry-library', '#/library']]);
    expect(rig.q('#entry-review').textContent).toContain('GoReview');
    expect(rig.qa('main h1').map((h1) => h1.textContent)).toEqual(['GoLearn']);
    expect(tile.textContent).toContain('The Great Library');
    expect(tile.textContent).toContain(LIBRARY_MOTTO);
    expect(tile.style.getPropertyValue('--library-tile-image')).toMatch(/gl-moses/);
    // GoReview's own home and its vocabulary functions are as they were
    await rig.go('review');
    expect(rig.qa('#review-home .deck-tiles > .deck-tile').map((t) => t.dataset.deck)).toEqual(['current', 'review', 'saved']);
    expect(rig.qa('#review-home button').map((b) => b.id)).toEqual(['start-session', 'start-new', 'start-review']);
  });

  it('opens from the tile as a screen of GoReview: the same top bar, no page reload, its own heading', async () => {
    const rig = await makeRig({ signedIn: true });
    await rig.go('home');
    const header = rig.q('header').innerHTML;
    const shell = rig.q('main');
    window.location.hash = rig.q<HTMLAnchorElement>('#entry-library').getAttribute('href')!;
    await wait(() => !!rig.root.querySelector('.gl-chronicle'), 'the timeline');
    expect(rig.app.current()).toBe('library');
    expect(rig.q('main')).toBe(shell);
    expect(shell.getAttribute('data-route')).toBe('library');
    expect(rig.q('header').innerHTML).toBe(header);
    expect(rig.qa('main h1').map((h1) => h1.textContent)).toEqual(['The Great Library']);
    expect(rig.q('.gl-motto').textContent).toBe(LIBRARY_MOTTO);
  });

  it('is behind the account like the rest of the hosted GoReview', async () => {
    window.location.hash = '#/library';
    const rig = await makeRig();
    expect(rig.app.current()).toBe('signin');
    expect(rig.root.querySelector('.gl')).toBeNull();
  });
});

// ───────────────────────────── the screen ─────────────────────────────

describe('the Great Library timeline', () => {
  it('draws every entry once, in order of time, under its age, each with a marker for what it is', async () => {
    const rig = await openLibrary();
    const rows = rig.qa('.gl-row');
    expect(rows.map((r) => r.dataset.entity)).toEqual(catalogue.entities.map((e) => e.id));
    expect(rig.qa('.gl-period').filter((p) => !p.hidden).map((p) => p.getAttribute('aria-label'))).toEqual(catalogue.periods.map((p) => p.name));
    expect(new Set(rows.map((r) => r.dataset.kind))).toEqual(new Set(['author', 'work', 'event', 'collection']));
    // what a row is does not rest on colour: the kind is in the name a screen reader hears, and a drawn mark stands beside it
    const council = rig.q('#gl-entry-council-nicaea-i');
    expect(council.getAttribute('aria-label')).toBe('First Council of Nicaea (a council)');
    expect(council.querySelector('svg.gl-kind-icon')).toBeTruthy();
    expect(rig.q('#gl-entry-augustine').getAttribute('aria-label')).toBe('Augustine of Hippo');
    expect(rig.q('#gl-entry-augustine').querySelector('svg.gl-kind-icon')).toBeNull();
    // the date is the source's text
    const augustine = catalogue.entities.find((e) => e.id === 'augustine')!;
    expect(rig.q('.gl-row[data-entity="augustine"] .gl-row-date').textContent).toBe(dateText(augustine.dates));
    // no picture is an <img> the page waits for: the background is decoration, credited in words
    expect(rig.qa('.gl-chronicle img').length).toBe(0);
    expect(rig.q('.gl-head-credit').textContent).toMatch(/Rembrandt/);
    expect(rig.q('.gl-head-credit a').getAttribute('href')).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
    // with nothing filtered there is no count to announce and nothing to clear
    expect(rig.q('.gl-filter-count').hidden).toBe(true);
    expect(rig.q('.gl-filter-clear').hidden).toBe(true);
  });

  it('puts Holy Scripture at the head: five traditions, each a button', async () => {
    const rig = await openLibrary();
    const cards = rig.qa<HTMLButtonElement>('.gl-scripture-editions button');
    expect(cards.map((c) => c.dataset.entity)).toEqual(catalogue.scripture);
    expect(cards.map((c) => c.querySelector('strong')!.textContent)).toEqual(['Masoretic Text', 'Septuagint', 'Greek New Testament', 'Vulgate', 'Targums']);
  });

  it('changes what stands on the line when a discipline or a language is chosen, and gives everything back', async () => {
    const rig = await openLibrary();
    const [discipline, language] = rig.qa<HTMLButtonElement>('.gl-filter-trigger');
    expect(discipline!.getAttribute('aria-haspopup')).toBe('menu');
    discipline!.click();
    expect(discipline!.getAttribute('aria-expanded')).toBe('true');
    const items = rig.qa<HTMLButtonElement>('.gl-filter [role="menuitemradio"]').filter((i) => !i.closest('[inert]'));
    expect(items[0]!.textContent).toContain('All disciplines');
    expect(items[0]!.getAttribute('aria-checked')).toBe('true');
    items.find((i) => i.textContent!.includes('Mathematics'))!.click();
    expect(visibleRows(rig).map((r) => r.dataset.entity)).toEqual(['euclid', 'archimedes', 'ptolemy', 'isaac-newton']);
    expect(rig.q('.gl-filter-count').textContent).toBe(`4 of ${catalogue.entities.length} entries`);
    expect(rig.qa('.gl-period').filter((p) => !p.hidden).length).toBe(3); // an age with nothing to show is not shown
    expect(discipline!.getAttribute('aria-expanded')).toBe('false');
    expect(discipline!.textContent).toContain('Mathematics');

    language!.click();
    rig.qa<HTMLButtonElement>('.gl-filter [role="menuitemradio"]').filter((i) => !i.closest('[inert]')).find((i) => i.textContent!.includes('Latin'))!.click();
    expect(visibleRows(rig).map((r) => r.dataset.entity)).toEqual(['isaac-newton']);

    const clear = rig.q<HTMLButtonElement>('.gl-filter-clear');
    expect(clear.hidden).toBe(false);
    clear.click();
    expect(visibleRows(rig).length).toBe(catalogue.entities.length);
    expect(clear.hidden).toBe(true);
  });

  it('searches names and titles, says when nothing matches, and closing the search gives the timeline back', async () => {
    const rig = await openLibrary();
    const toggle = rig.q<HTMLButtonElement>('.gl-search-toggle');
    const input = rig.q<HTMLInputElement>('#gl-search');
    expect(input.tabIndex).toBe(-1); // closed: not a tab stop
    toggle.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(input.tabIndex).toBe(0);
    input.value = 'iliad';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(visibleRows(rig).map((r) => r.dataset.entity)).toEqual(['homer']);
    input.value = 'zzzz';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(visibleRows(rig)).toEqual([]);
    expect(rig.q('.gl-no-matches').hidden).toBe(false);
    expect(rig.q('.gl-filter-count').textContent).toBe(`0 of ${catalogue.entities.length} entries`);
    toggle.click();
    expect(visibleRows(rig).length).toBe(catalogue.entities.length);
    expect(rig.q('.gl-no-matches').hidden).toBe(true);
  });

  it('remembers its filter while GoReview stays open: leaving for another screen and coming back is coming back to the same timeline', async () => {
    const rig = await openLibrary();
    rig.qa<HTMLButtonElement>('.gl-filter-trigger')[0]!.click();
    rig.qa<HTMLButtonElement>('.gl-filter [role="menuitemradio"]').filter((i) => !i.closest('[inert]')).find((i) => i.textContent!.includes('Mathematics'))!.click();
    await rig.go('settings');
    expect(rig.root.querySelector('.gl')).toBeNull();
    await rig.go('library');
    await wait(() => !!rig.root.querySelector('.gl-chronicle'), 'the timeline again');
    expect(visibleRows(rig).map((r) => r.dataset.entity)).toEqual(['euclid', 'archimedes', 'ptolemy', 'isaac-newton']);
  });
});

describe('the Great Library: an entry, its shelf and a work', () => {
  it('goes from the timeline to an author, to the works, to one work, and back the same way, without ever drawing the screen again', async () => {
    const rig = await openLibrary();
    const gl = rig.q('.gl');
    const row = rig.q<HTMLButtonElement>('#gl-entry-augustine');
    row.focus();
    row.click();
    await hashIs('#/library/augustine');
    expect(gl.getAttribute('data-inside')).toBe('true'); // at once, before the shell has heard of the new address
    await wait(() => rig.q('main').getAttribute('data-route') === 'library/augustine', 'the shell to note the address');
    expect(rig.app.current()).toBe('library/augustine');
    expect(rig.q('.gl-profile h1').textContent).toBe('Augustine of Hippo');
    expect(document.activeElement).toBe(rig.q('.gl-profile h1'));
    expect(rig.q('.gl-content').hasAttribute('inert')).toBe(true); // the timeline beneath cannot be tabbed into
    expect(rig.q('.gl-row[data-entity="augustine"]').getAttribute('data-selected')).toBe('true');
    // the page says what its records say, and whose picture stands behind it
    const facts = rig.q('.gl-profile .gl-facts').textContent!;
    expect(facts).toContain('354');
    expect(facts).toContain('122 catalogued, 44 to read');
    expect(rig.q('.gl-profile .gl-credit').textContent).toMatch(/A later portrait, not made from life|A portrait from the sitter/);

    rig.qa<HTMLButtonElement>('.gl-profile button').find((b) => b.textContent!.includes('Explore the works'))!.click();
    await hashIs('#/library/augustine/works');
    await wait(() => rig.qa('.gl-list-row').length > 0, 'the shelf');
    expect(rig.q('.gl-track').getAttribute('data-panel')).toBe('shelf');
    expect(rig.q('.gl-shelf h1').textContent).toBe('Augustine of Hippo');
    expect(rig.qa('.gl-list-row').length).toBe(60); // a long shelf comes sixty at a time
    expect(rig.q('.gl-more').textContent).toBe('Show 60 more of 62');
    rig.q<HTMLButtonElement>('.gl-more').click();
    expect(rig.qa('.gl-list-row').length).toBe(120);
    const toggle = rig.q<HTMLButtonElement>('.gl-toggle');
    toggle.click();
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(rig.qa('.gl-list-row').length).toBe(44);
    expect(rig.qa('.gl-list-row').every((r) => r.dataset.availability === 'readable')).toBe(true);

    const first = rig.q<HTMLButtonElement>('.gl-list-row');
    const workId = first.dataset.work!;
    first.click();
    await hashIs(`#/library/augustine/works/${workId}`);
    expect(rig.q('.gl-track').getAttribute('data-panel')).toBe('work');
    const work = shelves.shelves.augustine!.find((w) => w.id === workId)!;
    expect(rig.q('.gl-work h1').textContent).toBe(work.title);
    expect(document.activeElement).toBe(rig.q('.gl-work h1'));
    const links = rig.qa<HTMLAnchorElement>('.gl-work a.gl-read');
    expect(links.map((a) => a.getAttribute('href'))).toEqual(work.destinations.map((d) => d.url));
    for (const a of links) {
      expect(a.target).toBe('_blank');
      expect(a.rel).toBe('noopener noreferrer');
      expect(a.getAttribute('aria-label')).toMatch(/opens in a new tab/);
    }

    // back, a step at a time (the Escape key; the browser's own Back does the same)
    press('Escape');
    await hashIs('#/library/augustine/works');
    expect(rig.q('.gl-track').getAttribute('data-panel')).toBe('shelf');
    expect(rig.q<HTMLButtonElement>('.gl-toggle').getAttribute('aria-pressed')).toBe('true'); // the shelf is as it was left
    expect(rig.qa('.gl-list-row').length).toBe(44);
    expect(document.activeElement).toBe(rig.q(`.gl-list-row[data-work="${workId}"]`));
    press('Escape');
    await hashIs('#/library/augustine');
    expect(rig.q('.gl-track').getAttribute('data-panel')).toBe('profile');
    press('Escape');
    await hashIs('#/library');
    expect(gl.getAttribute('data-inside')).toBe('false');
    expect(rig.q('.gl-content').hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(row); // set down on what was opened
    expect(rig.q('.gl')).toBe(gl); // one screen throughout: nothing was reloaded or drawn again
    expect(rig.qa('.gl-row').length).toBe(catalogue.entities.length);
    await wait(() => rig.q('main').getAttribute('data-route') === 'library', 'the shell to note the address');
  });

  it('opens straight at an address: an author, a shelf, a work; and settles an address it cannot show', async () => {
    const rig = await openLibrary('library/aquinas/works/aquinas-summa');
    await wait(() => !!rig.root.querySelector('.gl-work h1'), 'the work');
    expect(rig.q('.gl').getAttribute('data-inside')).toBe('true');
    expect(rig.q('.gl-track').getAttribute('data-panel')).toBe('work');
    expect(rig.q('.gl-work h1').textContent).toBe(shelves.shelves.aquinas!.find((w) => w.id === 'aquinas-summa')!.title);
    // the shell hands a new address to the screen that is already there
    const gl = rig.q('.gl');
    await rig.go('library/diognetus');
    expect(rig.q('.gl')).toBe(gl);
    expect(rig.q('.gl-profile h1').textContent).toBe('Epistle to Diognetus');
    // the Epistle to Diognetus has no picture (its one manuscript burned in 1870): the page says whose picture stands behind it, so it is not taken for his
    expect(rig.q('.gl-profile .gl-credit').textContent).toMatch(/^No picture of this entry is held\. Behind the page, the Library’s own: .*Rembrandt/);
    await rig.go('library/nobody-at-all');
    await hashIs('#/library');
    expect(gl.getAttribute('data-inside')).toBe('false');
    await rig.go('library/aquinas/works/no-such-work');
    await hashIs('#/library/aquinas/works');
    expect(rig.q('.gl-track').getAttribute('data-panel')).toBe('shelf');
    await rig.go('library/council-trent/works'); // a council with no documents catalogued has no shelf to open
    await hashIs('#/library/council-trent');
    expect(rig.q('.gl-profile h1').textContent).toBe('Council of Trent');
    expect(rig.qa('.gl-profile button').some((b) => /Explore/.test(b.textContent!))).toBe(false);
  });

  it('sets a reader down at the filters when the entry they leave is not on the filtered line', async () => {
    const rig = await openLibrary();
    rig.qa<HTMLButtonElement>('.gl-filter-trigger')[0]!.click();
    rig.qa<HTMLButtonElement>('.gl-filter [role="menuitemradio"]').filter((i) => !i.closest('[inert]')).find((i) => i.textContent!.includes('Mathematics'))!.click();
    await rig.go('library/augustine'); // by a link: Augustine is not among the mathematicians
    expect(rig.q('.gl-profile h1').textContent).toBe('Augustine of Hippo');
    press('Escape');
    await hashIs('#/library');
    await wait(() => rig.q('.gl').getAttribute('data-inside') === 'false', 'the timeline');
    expect(document.activeElement).toBe(rig.q('.gl-filter-clear'));
    expect(visibleRows(rig).length).toBe(4); // the filter is as it was
  });

  it('never offers a way to read a work that no application holds: it is shown as a historical reference, with a way on', async () => {
    const rig = await openLibrary('library/aquinas/works/aquinas-being-essence');
    await wait(() => !!rig.root.querySelector('.gl-work h1'), 'the work');
    expect(rig.qa('.gl-work a.gl-read')).toEqual([]);
    expect(rig.q('.gl-work').textContent).toContain('Historical reference');
    expect(rig.q('.gl-reference-note')).toBeTruthy();
    // not a dead end: the reader is shown what on this shelf can be read
    const on = rig.qa<HTMLButtonElement>('.gl-work button').find((b) => /See what can be read from this shelf \(1\)/.test(b.textContent!))!;
    on.click();
    await hashIs('#/library/aquinas/works');
    expect(rig.qa('.gl-list-row').map((r) => r.dataset.availability)).toEqual(['readable']);
  });

  it('opens a Scripture tradition straight at its books', async () => {
    const rig = await openLibrary();
    rig.q<HTMLButtonElement>('.gl-scripture-editions button[data-entity="septuagint-tradition"]').click();
    await hashIs('#/library/septuagint-tradition/works');
    await wait(() => rig.qa('.gl-list-row').length > 0, 'the books');
    expect(rig.q('.gl-shelf h1').textContent).toBe('The Septuagint');
    expect(rig.qa('.gl-list-row').length).toBe(shelves.shelves['septuagint-tradition']!.length);
    expect(rig.qa('.gl-list-row').every((r) => r.dataset.availability === 'readable')).toBe(true);
  });

  it('keeps no reader of its own, no account, no vocabulary and no scheduler: every way to read leaves for a dedicated application', async () => {
    const rig = await openLibrary('library/homer/works');
    await wait(() => rig.qa('.gl-list-row').length > 0, 'the shelf');
    rig.q<HTMLButtonElement>('.gl-list-row').click();
    await wait(() => !!rig.root.querySelector('.gl-work a.gl-read'), 'the work');
    const hosts = new Set(catalogue.applications.map((a) => new URL(a.url!).host));
    for (const a of rig.qa<HTMLAnchorElement>('.gl a[href]')) {
      const url = new URL(a.href);
      if (url.protocol === 'https:' && a.classList.contains('gl-read')) expect(hosts.has(url.host), a.href).toBe(true);
    }
    expect(rig.root.querySelector('.gl input:not(#gl-search), .gl form, .gl textarea')).toBeNull();
    expect(rig.q('.gl').textContent).not.toMatch(/% known|familiarity|difficulty/i);
  });
});
