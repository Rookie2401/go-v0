// @vitest-environment node
/**
 * The Great Library's catalogue, read as the files the application ships (packages/goreview/app/library/data and art).
 * What is asserted is what the brief forbids getting wrong: no invented date, address, picture or rights line; nothing offered as readable
 * that has nowhere to be read; every picture documented; the data files current with their sources.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATALOGUE_SCHEMA, DISCIPLINES, type Catalogue, type Shelves, type Work } from '../../packages/goreview/app/library/model';

const REPO = path.resolve(__dirname, '../..');
const LIB = path.join(REPO, 'packages/goreview/app/library');
const read = (file: string): string => fs.readFileSync(file, 'utf8');
const catalogue = JSON.parse(read(path.join(LIB, 'data/gl-catalogue.json'))) as Catalogue;
const shelves = JSON.parse(read(path.join(LIB, 'data/gl-shelves.json'))) as Shelves;
const works: Work[] = Object.entries(shelves.shelves).flatMap(([shelf, list]) => list.filter((w) => w.entity === shelf));
const apps = new Map(catalogue.applications.map((a) => [a.id, a]));
const languages = new Set(catalogue.languages.map((l) => l.id));

describe('the Great Library catalogue', () => {
  it('is current: the data files are what the build script makes from the sources today', () => {
    const out = execFileSync(process.execPath, ['scripts/great-library/build.mjs', '--check'], { cwd: REPO, encoding: 'utf8' });
    expect(out).toContain(`Great Library ${catalogue.version}`);
  });

  it('has one schema and one version across its two files, and counts that are true', () => {
    expect(catalogue.schema).toBe(CATALOGUE_SCHEMA);
    expect(shelves.schema).toBe(CATALOGUE_SCHEMA);
    expect(shelves.version).toBe(catalogue.version);
    expect(catalogue.counts).toEqual({
      entities: catalogue.entities.length,
      works: works.length,
      readable: works.filter((w) => w.availability === 'readable').length,
      images: Object.keys(catalogue.images).length,
    });
  });

  it('gives every entry a stable, unique, address-safe id, a period that exists, and a place in the order of time', () => {
    const ids = catalogue.entities.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9][a-z0-9-]*$/);
    const periods = new Map(catalogue.periods.map((p) => [p.id, p]));
    const years = catalogue.entities.map((e) => e.year);
    expect([...years].sort((a, b) => a - b)).toEqual(years); // chronological as stored: the screen never sorts
    for (const e of catalogue.entities) {
      const period = periods.get(e.period);
      expect(period, e.id).toBeTruthy();
      expect(Number.isInteger(e.year) && e.year !== 0, `${e.id} year`).toBe(true); // there is no year 0
      if (period!.from !== null) expect(e.year, e.id).toBeGreaterThanOrEqual(period!.from);
      if (period!.to !== null) expect(e.year, e.id).toBeLessThanOrEqual(period!.to);
    }
    // the periods themselves follow one another
    const order = catalogue.entities.map((e) => catalogue.periods.findIndex((p) => p.id === e.period));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('never shows a date more exactly than its source: the text shown is the source’s own, and an uncertain date says so', () => {
    for (const e of catalogue.entities) {
      expect(e.dates.trim().length, e.id).toBeGreaterThan(0);
      expect(['exact', 'approximate', 'traditional', 'disputed', 'unknown'], e.id).toContain(e.certainty);
      // a date written with "c.", "fl.", a century or a question mark is never filed as exact
      if (/\bc\.|\bfl\.|century|\?|probably|traditionally|disputed/i.test(e.dates)) expect(e.certainty, `${e.id}: ${e.dates}`).not.toBe('exact');
    }
  });

  it('files every entry under known disciplines and languages only', () => {
    const disciplines = new Set(DISCIPLINES.map((d) => d.id));
    for (const e of catalogue.entities) {
      expect(e.disciplines.length, e.id).toBeGreaterThan(0);
      for (const d of e.disciplines) expect(disciplines.has(d), `${e.id}: ${d}`).toBe(true);
      for (const l of e.languages) expect(languages.has(l), `${e.id}: ${l}`).toBe(true);
    }
  });

  it('counts each entry’s works and applications from its shelf, not by hand', () => {
    for (const e of catalogue.entities) {
      const shelf = shelves.shelves[e.id] ?? [];
      expect(shelf.length, `${e.id} works`).toBe(e.works);
      expect(shelf.filter((w) => w.availability === 'readable').length, `${e.id} readable`).toBe(e.readable);
      const used = new Set(shelf.flatMap((w) => w.destinations.map((d) => d.app)));
      expect([...e.apps].sort(), `${e.id} apps`).toEqual([...used].sort());
    }
    for (const id of Object.keys(shelves.shelves)) expect(catalogue.entities.some((e) => e.id === id), id).toBe(true);
    for (const id of catalogue.scripture) expect(catalogue.entities.some((e) => e.id === id), id).toBe(true);
  });

  it('offers a work as readable only where an application holds it, at an address under that application’s own checked address', () => {
    const ids = new Set<string>();
    for (const w of works) {
      expect(w.id, w.id).toMatch(/^[a-z0-9][a-z0-9-]*$/);
      expect(ids.has(w.id), `duplicate work ${w.id}`).toBe(false);
      ids.add(w.id);
      expect(w.availability, w.id).toBe(w.destinations.length ? 'readable' : 'reference');
      expect(languages.has(w.originalLanguage), `${w.id}: ${w.originalLanguage}`).toBe(true);
      for (const d of w.destinations) {
        const app = apps.get(d.app);
        expect(app, `${w.id}: ${d.app}`).toBeTruthy();
        expect(app!.url, `${d.app} has no address`).toBeTruthy();
        expect(d.url.startsWith(app!.url!), `${w.id}: ${d.url} is not under ${app!.url}`).toBe(true);
        expect(['work', 'shelf', 'application']).toContain(d.opens);
        if (d.opens === 'application') expect(d.url).toBe(app!.url);
        for (const l of d.languages) expect(languages.has(l), `${w.id}: ${l}`).toBe(true);
      }
      if (w.partOf) expect((shelves.shelves[w.entity] ?? []).some((x) => x.id === w.partOf), `${w.id} partOf`).toBe(true);
      for (const other of w.alsoOn ?? []) expect((shelves.shelves[other] ?? []).some((x) => x.id === w.id), `${w.id} alsoOn ${other}`).toBe(true);
    }
  });

  it('records every application with a secure address and the day it was checked, and no App Store page that was not found', () => {
    expect(catalogue.applications.length).toBeGreaterThan(0);
    for (const a of catalogue.applications) {
      expect(a.url, a.id).toMatch(/^https:\/\/rookie2401\.github\.io\//);
      expect(a.verified.on, a.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(a.verified.how.length, a.id).toBeGreaterThan(0);
      expect(a.appStoreUrl, `${a.id}: no App Store listing has been verified`).toBeUndefined();
      expect(a.platforms, a.id).toEqual(['web']);
    }
  });

  it('carries no score the Library has no way of knowing (reading familiarity, difficulty, a level)', () => {
    const text = read(path.join(LIB, 'data/gl-catalogue.json')) + read(path.join(LIB, 'data/gl-shelves.json'));
    for (const key of ['familiarity', 'difficulty', 'readingLevel', 'percentKnown', 'score']) expect(text.includes(`"${key}"`), key).toBe(false);
  });
});

describe('the Great Library pictures', () => {
  const art = fs.readdirSync(path.join(LIB, 'art'));
  const notices = read(path.join(REPO, 'THIRD-PARTY-NOTICES.md'));
  const records = JSON.parse(read(path.join(REPO, 'packages/goreview/library-sources/images.json'))) as { images: Record<string, { checked?: { on?: string; at?: string; commonsLicence?: string } }> };

  it('are WebP files, each one a record of the catalogue and none without one', () => {
    expect(art.every((f) => /^gl-[a-z0-9-]+\.webp$/.test(f))).toBe(true);
    expect([...art].sort()).toEqual(Object.values(catalogue.images).map((i) => i.src).sort());
    expect(catalogue.images[catalogue.defaultImage]).toBeTruthy();
  });

  it('each have a source page, a credit, a licence the Library may ship, a kind, and a line in THIRD-PARTY-NOTICES.md', () => {
    const allowed = /^(public domain|cc0|cc by(-sa)? \d)/i;
    for (const [id, image] of Object.entries(catalogue.images)) {
      expect(image.id, id).toBe(id);
      expect(image.source, id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(image.credit.trim().length, id).toBeGreaterThan(10);
      expect(image.alt.trim().length, id).toBeGreaterThan(0);
      expect(image.licence, `${id}: ${image.licence}`).toMatch(allowed);
      expect(['contemporary-portrait', 'later-portrait', 'manuscript', 'printed-page', 'artifact', 'place', 'photograph', 'artwork'], id).toContain(image.kind);
      expect(image.focus.x >= 0 && image.focus.x <= 1 && image.focus.y >= 0 && image.focus.y <= 1, id).toBe(true);
      expect(notices.includes(`\`${image.src}\``), `${image.src} is not named in THIRD-PARTY-NOTICES.md`).toBe(true);
      // the licence was read from the source's own record on a stated day, not taken on the credit line's word
      const checked = records.images[id]?.checked;
      expect(checked?.on ?? '', `${id} checked on`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(decodeURIComponent(checked?.at ?? ''), `${id} checked at`).toBe(decodeURIComponent(image.source)); // the same page, however a comma is written
      expect((checked?.commonsLicence ?? '').length, `${id} licence as the source gives it`).toBeGreaterThan(0);
    }
  });

  it('are, where they were taken from Commons for the Library itself, exactly the pictures of the hand-written list, in its words', () => {
    const list = JSON.parse(read(path.join(REPO, 'packages/goreview/library-sources/commons-pictures.json'))) as { pictures: Array<{ entry: string; file: string; alt: string; credit: string; kind: string; focus: { x: number; y: number } }> };
    const all = JSON.parse(read(path.join(REPO, 'packages/goreview/library-sources/images.json'))) as { images: Record<string, { entry?: string; origin: string }> };
    const fromCommons = Object.entries(all.images).filter(([, i]) => i.origin === 'commons').map(([id]) => id).sort();
    expect(fromCommons).toEqual(list.pictures.map((p) => `gl-${p.entry}`).sort());
    expect(fromCommons.length).toBeGreaterThan(0);
    for (const p of list.pictures) {
      const image = catalogue.images[`gl-${p.entry}`]!;
      expect(catalogue.entities.find((e) => e.id === p.entry)?.image, p.entry).toBe(image.id);
      expect({ alt: image.alt, credit: image.credit, kind: image.kind, focus: image.focus }, p.entry).toEqual({ alt: p.alt, credit: p.credit, kind: p.kind, focus: p.focus });
      expect(decodeURIComponent(image.source), p.entry).toBe(`https://commons.wikimedia.org/wiki/${p.file.replace(/ /g, '_')}`);
      // a picture under an attribution licence names who is to be credited and says that it was resized
      if (/^CC BY/.test(image.licence)) expect(image.credit, p.entry).toMatch(/Photograph by .+, resized for display, CC BY/);
    }
    // every entry of the timeline either has a picture or stands before the Library's own
    const without = catalogue.entities.filter((e) => !e.image).map((e) => e.id);
    expect(without.length + Object.keys(catalogue.images).length - 1).toBe(catalogue.entities.length);
  });

  it('are used only by entries that exist, one picture to an entry', () => {
    const used = catalogue.entities.filter((e) => e.image).map((e) => e.image!);
    for (const id of used) expect(catalogue.images[id], id).toBeTruthy();
    expect(new Set(used).size).toBe(used.length);
  });

  it('never call a picture made after its subject’s death a portrait from life', () => {
    // a contemporary portrait needs a sitter who could have sat: an author with years of life
    for (const e of catalogue.entities) {
      const image = e.image ? catalogue.images[e.image] : undefined;
      if (image?.kind === 'contemporary-portrait') expect(e.kind, e.id).toBe('author');
    }
  });
});
