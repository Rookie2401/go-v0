// The Great Library: build the catalogue the application reads, from the sources under packages/goreview/library-sources/.
//
//   node scripts/great-library/build.mjs            write the catalogue
//   node scripts/great-library/build.mjs --check    write nothing; fail if the files on disk are not what the sources give
//
// Sources (each says where it came from; see docs/great-library/SOURCES.md):
//   ecclesia.json        Ecclesia's own timeline and works                 scripts/great-library/import-ecclesia.mjs
//   apps/*.json          the catalogue of each dedicated reading application scripts/great-library/import-apps.mjs
//   images.json          the pictures, each with the licence Commons records scripts/great-library/import-art.mjs
//   entities.json        the entries Ecclesia does not have                  reviewed by hand
//   introductions.json   introductions Ecclesia's records lack              reviewed by hand
//   ecosystem.json       periods, languages, applications, id maps          written by hand
//
// It writes
//   packages/goreview/app/library/data/gl-catalogue.json   the timeline: periods, languages, applications, pictures, entities
//   packages/goreview/app/library/data/gl-shelves.json     every entity's works, with editions and the places each can be read
// and keeps the block of THIRD-PARTY-NOTICES.md that credits the pictures.
//
// The rules it holds to:
//   a work is "readable" only when an application's own catalogue names it, and every address is built from that application's own id;
//   a date is the source's text, never computed; the year beside it only orders the timeline;
//   nothing is matched by guessing: the same person or work in two applications is joined only where ecosystem.json says so.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const CHECK = process.argv.includes('--check');
const S = 'packages/goreview/library-sources';
const OUT = 'packages/goreview/app/library/data';
const NOTICES = 'THIRD-PARTY-NOTICES.md';
const read = (file) => JSON.parse(fs.readFileSync(path.join(S, file), 'utf8'));
const fail = (message) => { console.error(`great-library build: ${message}`); process.exit(1); };

const ecclesia = read('ecclesia.json');
const eco = read('ecosystem.json');
const extra = read('entities.json').entities;
const introductions = read('introductions.json').introductions;
const pictures = read('images.json').images;
const apps = Object.fromEntries(['biblia', 'vetus', 'euclid', 'slovo', 'lisan', 'westerncanon'].map((id) => [id, read(`apps/${id}.json`)]));

const SCHEMA = 1;
const lang = (name) => eco.languageIds[name] ?? fail(`no language id for "${name}" in ecosystem.json`);
const application = (id) => eco.applications.find((a) => a.id === id) ?? fail(`no application "${id}" in ecosystem.json`);
const slug = (text) => text.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const tidy = (dates) => dates.replace(/\s+–\s+/g, '–');
const compact = (object) => Object.fromEntries(Object.entries(object).filter(([, v]) => v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0 && false)));

// ── periods ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const periodOf = (year) => (eco.periods.find((p) => (p.from === null || year >= p.from) && (p.to === null || year <= p.to)) ?? fail(`no period holds the year ${year}`)).id;

// ── works: one shelf per entity ──────────────────────────────────────────────────────────────────────────────────────
/** entity id → works, in the order they were added */
const shelves = new Map();
const shelve = (entity, work) => { if (!shelves.has(entity)) shelves.set(entity, []); shelves.get(entity).push(work); };
const workById = new Map();

// Ecclesia writes a stand-in sentence where its record has no description or biography; that is not shown as if it were one
const standIn = (text) => !text || /is listed in catalogue section|stand on this shelf|as it stands in the/i.test(text);

const edition = (e, role) => compact({
  role,
  language: lang(e.language),
  title: e.title,
  containedIn: e.containedIn, editor: e.editor, translator: e.translator, publisher: e.publisher, place: e.place, year: e.year,
  licence: e.licence, licenceUrl: e.licenceUrl, attribution: e.attribution, sourceUrl: e.sourceUrl,
});

const ecclesiaShelf = (entry) => eco.ecclesia.shelfUrl.replace('<entry>', entry);
const bookList = { biblia: new Map(apps.biblia.books.map((b) => [b.id, b])), vetus: new Map(apps.vetus.books.map((b) => [b.id, b])) };
const readAt = (app, id) => `${application(app).url}#/read/${id}/1`;

/** A book of Scripture in Ecclesia ("masoretic-gen") → the same book in Biblia or Vetus, when that application lists it. */
function scriptureDestination(workId) {
  const m = /^(masoretic|septuagint|vulgate)-([0-9a-z]{3})$/.exec(workId);
  if (!m) return undefined;
  const [, tradition, code] = m;
  const rule = eco.scripture.traditions[tradition];
  const base = eco.scripture.bookIds[code];
  const candidates = [];
  if (tradition === 'septuagint' && eco.scripture.septuagintIds[code]) candidates.push(eco.scripture.septuagintIds[code]);
  if (base) { candidates.push(rule.id.replace('<id>', base)); if (rule.or) candidates.push(rule.or.replace('<id>', base)); }
  const id = candidates.find((c) => bookList[rule.app].has(c));
  if (!id) return undefined;
  const book = bookList[rule.app].get(id);
  return { book, destination: { app: rule.app, url: readAt(rule.app, id), opens: 'work', languages: [lang(book.lang)] } };
}

for (const w of ecclesia.works) {
  if (w.bundledSample) continue; // the passages bundled with Ecclesia's reader: the Library is a catalogue, not a reader
  const r = w.record;
  const held = [r.original, r.english].filter((e) => e && e.ingested);
  const destinations = [];
  if (w.readable) {
    destinations.push({
      app: 'ecclesia', url: ecclesiaShelf(w.entryId), opens: 'shelf',
      languages: [...new Set(held.map((e) => lang(e.language)))],
      note: w.label,
    });
  }
  const scripture = scriptureDestination(w.id);
  if (scripture) destinations.push(scripture.destination);
  const work = compact({
    id: w.id,
    entity: w.entryId,
    alsoOn: w.shelves?.length ? w.shelves : undefined,
    title: w.title,
    originalTitle: scripture && scripture.book.native && scripture.book.native !== w.title ? { text: scripture.book.native, lang: lang(scripture.book.lang) } : undefined,
    kind: r.kind === 'collection' ? 'collection' : 'work',
    partOf: r.partOf,
    composed: r.section === 'S' ? undefined : r.composed || undefined,
    originalLanguage: lang(r.originalLanguage ?? w.language),
    genre: w.genre,
    // Ecclesia's descriptions describe the sample passage its reader first carried, and its notes are the record of how a text was
    // found and imported: neither is a description of the work, so neither is copied. What is missing from a stored text is.
    availability: destinations.length ? 'readable' : 'reference',
    status: w.label,
    limitation: r.incomplete,
    editions: [r.original && r.original.ingested ? edition(r.original, 'original') : undefined, r.english && r.english.ingested ? edition(r.english, 'translation') : undefined].filter(Boolean),
    destinations,
  });
  workById.set(work.id, work);
  shelve(work.entity, work);
  for (const other of work.alsoOn ?? []) shelve(other, work);
}
// a part whose whole is not on the shelf stands on its own
for (const work of workById.values()) if (work.partOf && !workById.has(work.partOf)) delete work.partOf;

// the Greek New Testament: Biblia's 27 books
{
  const g = eco.scripture.greekNewTestament;
  for (const b of apps.biblia.books.filter((x) => x.lang === 'el')) {
    shelve(g.entity, {
      id: `gnt-${b.id.toLowerCase()}`, entity: g.entity, title: b.en, originalTitle: { text: b.native, lang: 'grc' }, kind: 'work',
      originalLanguage: 'grc', genre: 'Scripture', description: g.description.replace('<book>', b.en), availability: 'readable', status: 'Original text', editions: [],
      destinations: [{ app: 'biblia', url: readAt('biblia', b.id), opens: 'work', languages: ['grc'] }],
    });
  }
}

// the Western Canon: the texts of one work (its original, its translations) are one work with several editions
const wcEntity = (author) => eco.westerncanon.authorEntity[author] ?? author;
{
  const families = new Map();
  for (const t of apps.westerncanon.works) {
    const name = t.group ?? t.commonTitle ?? t.title;
    const key = `${t.author}\n${name}`;
    if (!families.has(key)) families.set(key, { author: t.author, name, texts: [] });
    families.get(key).texts.push(t);
  }
  for (const f of families.values()) {
    const entity = wcEntity(f.author);
    const original = f.texts.find((t) => !t.translator);
    const originalLanguage = original?.language ?? eco.westerncanon.originalLanguage?.[f.author]?.[f.name]
      ?? fail(`Western Canon holds "${f.name}" (${f.author}) only in translation: name its original language in ecosystem.json (westerncanon.originalLanguage)`);
    const editions = f.texts.map((t) => compact({
      role: t.translator ? 'translation' : 'original', language: t.language, title: t.title,
      containedIn: t.edition ?? undefined, editor: t.editor ?? undefined, translator: t.translator ?? undefined,
      licence: t.licence ?? undefined,
    }));
    const destinations = f.texts.map((t) => {
      const site = t.editions.includes('en') ? 'en' : 'original';
      return compact({
        app: site === 'en' ? 'westerncanon' : 'westerncanon-original',
        url: eco.westerncanon.workUrl[site].replace('<id>', t.id), opens: 'work', languages: [t.language], note: t.meta ?? undefined,
      });
    });
    if (entity === eco.euclid.entity && f.name === eco.euclid.group) {
      destinations.unshift({ app: 'euclid', url: eco.euclid.url, opens: 'work', languages: ['grc'], note: 'The thirteen books in Greek, proposition by proposition' });
    }
    const hasOriginal = f.texts.some((t) => !t.translator && t.language !== 'en');
    const hasTranslation = f.texts.some((t) => t.translator);
    const status = hasOriginal && hasTranslation ? 'Original text and English translation' : hasOriginal ? 'Original text' : hasTranslation ? 'English translation' : 'English text';
    const same = eco.westerncanon.sameWork[f.author]?.[f.name];
    if (same) {
      const work = workById.get(same) ?? fail(`ecosystem.json joins "${f.name}" to Ecclesia's work "${same}", which does not exist`);
      if (work.availability !== 'readable') work.status = status;
      work.availability = 'readable';
      work.editions.push(...editions);
      work.destinations.push(...destinations);
      continue;
    }
    const titled = original && original.title !== f.name ? { text: original.title, lang: original.language } : undefined;
    shelve(entity, compact({
      id: `wc-${f.author}-${slug(f.name)}`, entity, title: f.name, originalTitle: titled, kind: 'work', originalLanguage,
      availability: 'readable', status, editions, destinations,
    }));
  }
}

// Слово and Lisān: neither has an address for a single work, so each link opens the application
for (const w of apps.slovo.works) {
  const entity = eco.slovo.authorEntity[w.author] ?? fail(`Слово names an author "${w.author}" that ecosystem.json does not`);
  shelve(entity, compact({
    id: `slovo-${w.slug}`, entity, title: w.title, titleLang: 'ru', kind: 'work', composed: w.year ? String(w.year) : undefined, year: typeof w.year === 'number' ? w.year : undefined,
    originalLanguage: 'ru', availability: 'readable', status: 'Original text', editions: [],
    destinations: [{ app: 'slovo', url: application('slovo').url, opens: 'application', languages: ['ru'] }],
  }));
}
for (const w of apps.lisan.works) {
  if (eco.lisan.skipped.includes(w.slug)) continue;
  const entity = eco.lisan.workEntity[w.slug] ?? fail(`Lisān holds "${w.slug}", which ecosystem.json neither places nor skips`);
  shelve(entity, compact({
    id: `lisan-${w.slug}`, entity, title: w.titleEn, originalTitle: { text: w.title, lang: 'ar' }, kind: 'work', composed: w.year ?? undefined,
    originalLanguage: 'ar', availability: 'readable', status: 'Original text', editions: [],
    destinations: [{ app: 'lisan', url: application('lisan').url, opens: 'application', languages: ['ar'] }],
  }));
}

// every destination names an application of the catalogue, at an address under that application's own
for (const [entity, works] of shelves) for (const w of works) for (const d of w.destinations) {
  const a = application(d.app);
  if (!d.url.startsWith(a.url)) fail(`"${w.id}" on the shelf of ${entity} points outside ${a.name}: ${d.url}`);
}

// ── entities ─────────────────────────────────────────────────────────────────────────────────────────────────────────
function certaintyOf(dates) {
  if (/disput/i.test(dates)) return 'disputed';
  if (/not established|unknown/i.test(dates)) return 'unknown';
  if (/tradition|attributed|ascribed|under the name/i.test(dates)) return 'traditional';
  if (/c\.|century|probably|\?|\/|late|early|\bfl\b|d\./i.test(dates)) return 'approximate';
  return 'exact';
}
const most = (values) => [...values.reduce((m, v) => m.set(v, (m.get(v) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1]).map(([v]) => v);
const plain = (text) => text.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();

function finish(base) {
  const works = shelves.get(base.id) ?? [];
  const disciplines = eco.disciplines.entries[base.id] ?? (base.section && eco.disciplines.ecclesiaSections[base.section]) ?? (base.origin === 'ecclesia' ? eco.disciplines.ecclesiaDefault : fail(`no discipline for "${base.id}" in ecosystem.json`));
  const languages = most(works.map((w) => w.originalLanguage)).filter((l, _, all) => l !== 'other' || all.length === 1);
  const picture = pictures[`gl-${base.id}`] ? `gl-${base.id}` : undefined;
  const titles = works.flatMap((w) => [w.title, w.originalTitle?.text ?? '']);
  const search = [...new Set([base.name, base.nativeName?.text ?? '', base.dates, base.era ?? '', ...titles].flatMap((t) => [t.toLowerCase(), plain(t)]).filter(Boolean))].join(' · ');
  const { section, ...entity } = base;
  return compact({
    ...entity,
    period: periodOf(base.year),
    disciplines,
    languages,
    image: picture,
    works: works.length,
    readable: works.filter((w) => w.availability === 'readable').length,
    apps: most(works.flatMap((w) => w.destinations.map((d) => d.app))),
    search,
  });
}

const entities = [];
for (const e of ecclesia.entries) {
  const kind = eco.ecclesia.collections.includes(e.id) ? 'collection' : e.timelineKind === 'council' ? 'event' : e.timelineKind === 'text' ? 'work' : 'author';
  const own = !standIn(e.biography);
  const written = introductions[e.id];
  const lifespan = /^(?:c\.\s*)?\d{2,4}(?:\/\d)?\s*[–-]/.test(e.dates);
  entities.push(finish(compact({
    id: e.id, kind, name: e.name,
    nativeName: extra[e.id]?.nativeName,
    dates: e.dates, year: e.year,
    certainty: certaintyOf(e.dates),
    basis: kind === 'event' ? 'event' : kind === 'collection' ? 'textual-tradition' : kind === 'work' ? 'composition' : lifespan ? 'birth' : 'floruit',
    era: e.era,
    introduction: own ? e.biography : written?.text,
    introductionSource: own ? undefined : written?.source,
    contributions: own && e.contributions.length ? e.contributions : undefined,
    about: e.councilSource ? { label: new URL(e.councilSource).hostname.replace(/^www\./, ''), url: e.councilSource } : undefined,
    origin: 'ecclesia',
    section: e.section,
  })));
}
for (const [id, x] of Object.entries(extra)) {
  if (x.alsoIn) { if (!entities.some((e) => e.id === id)) fail(`entities.json says Ecclesia has "${id}"; it does not`); continue; }
  if (entities.some((e) => e.id === id)) fail(`"${id}" is in entities.json and in Ecclesia: mark it "alsoIn" or give it another id`);
  if (x.datesFrom === 'westerncanon') {
    const author = apps.westerncanon.authors.find((a) => wcEntity(a.id) === id) ?? fail(`"${id}" takes its dates from the Western Canon, which has no such author`);
    if (tidy(author.dates) !== x.dates || author.year !== x.year) fail(`"${id}": entities.json no longer gives the Western Canon's own dates (${author.dates}, ${author.year})`);
  }
  const kind = eco.lisan.kinds[id] ?? (id === eco.scripture.greekNewTestament.entity ? eco.scripture.greekNewTestament.kind : 'author');
  entities.push(finish(compact({
    id, kind, name: x.name, nativeName: x.nativeName, dates: x.dates, year: x.year, certainty: x.certainty,
    basis: kind === 'collection' ? 'textual-tradition' : x.basis,
    introduction: x.introduction, introductionSource: x.source, origin: 'ecosystem',
  })));
}
for (const id of shelves.keys()) if (!entities.some((e) => e.id === id)) fail(`works stand on the shelf of "${id}", which is not an entry of the timeline`);
const order = new Map(entities.map((e, i) => [e.id, i]));
entities.sort((a, b) => a.year - b.year || order.get(a.id) - order.get(b.id));
for (const id of eco.scripture.head) if (!order.has(id)) fail(`the head of the timeline names "${id}", which is not an entry`);

// ── pictures ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const images = {};
for (const [id, p] of Object.entries(pictures)) {
  if (!fs.existsSync(path.join('packages/goreview/app/library/art', p.file))) fail(`the picture ${p.file} is recorded but is not in app/library/art`);
  if (!p.licence || !p.source || !p.credit || !p.checked?.on) fail(`the picture ${id} has no checked licence, source or credit`);
  images[id] = compact({ id, src: p.file, alt: p.alt, credit: p.credit, source: p.source, licence: p.licence, licenceUrl: p.licenceUrl, kind: p.kind, focus: p.focus, width: p.width, height: p.height });
}
if (!images['gl-moses']) fail('the picture behind the head of the timeline (gl-moses) is missing');

// ── write ────────────────────────────────────────────────────────────────────────────────────────────────────────────
const allWorks = new Set([...shelves.values()].flat());
const body = {
  periods: eco.periods,
  languages: eco.languages.filter((l) => entities.some((e) => e.languages.includes(l.id)) || eco.applications.some((a) => a.languages.includes(l.id))),
  applications: eco.applications,
  images,
  defaultImage: 'gl-moses',
  scripture: eco.scripture.head,
  entities,
  counts: { entities: entities.length, works: allWorks.size, readable: [...allWorks].filter((w) => w.availability === 'readable').length, images: Object.keys(images).length },
};
const shelfBody = Object.fromEntries([...shelves].sort(([a], [b]) => a.localeCompare(b)));
const version = crypto.createHash('sha256').update(JSON.stringify(body)).update(JSON.stringify(shelfBody)).digest('hex').slice(0, 12);
// The pictures by name, each written out: the build gives every file a name with a hash of its content, and only a file named here can be
// asked for. Written out rather than globbed, because GoReview's builds glob nothing (test/audit/conformance.imports.test.ts).
const pictureFiles = Object.values(images).map((i) => i.src).sort();
const artIndex = [
  '// Written by scripts/great-library/build.mjs from packages/goreview/library-sources/images.json. Do not edit by hand.',
  '// The address of each picture of the Great Library in this build, by its file name in art/.',
  'export const ART: Readonly<Record<string, string>> = {',
  ...pictureFiles.map((f) => `  '${f}': new URL('./art/${f}', import.meta.url).href,`),
  '};',
  '',
].join('\n');
const files = {
  [path.join(OUT, 'gl-catalogue.json')]: JSON.stringify({ schema: SCHEMA, version, ...body }) + '\n',
  [path.join(OUT, 'gl-shelves.json')]: JSON.stringify({ schema: SCHEMA, version, shelves: shelfBody }) + '\n',
  [path.join('packages/goreview/app/library', 'art-index.ts')]: artIndex,
};

// the pictures' credits in the notice file every build carries: one row a picture, between two marks
const BEGIN = '<!-- great-library-pictures:begin (written by scripts/great-library/build.mjs; do not edit by hand) -->';
const END = '<!-- great-library-pictures:end -->';
const cell = (text) => String(text).replace(/\|/g, '\\|');
const rows = Object.values(pictures).map((p) => `| \`${p.file}\` | ${cell(p.credit)} | [Wikimedia Commons](${p.source.replace(/\(/g, '%28').replace(/\)/g, '%29')}) | ${p.licenceUrl ? `[${cell(p.licence)}](${p.licenceUrl})` : cell(p.licence)} |`);
const block = [
  BEGIN,
  '## The Great Library: pictures',
  '',
  'The pictures behind the timeline of the Great Library (GoReview). Each is a file of Wikimedia Commons, resized and re-encoded as WebP; the licence is the one Commons recorded for the file on the day it was checked (`packages/goreview/library-sources/images.json`). Photographs of works under a Creative Commons licence are credited to the photographer in the credit column.',
  '',
  '| File | Credit | Source | Licence |',
  '| --- | --- | --- | --- |',
  ...rows,
  END,
].join('\n');
const notices = fs.readFileSync(NOTICES, 'utf8');
const nextNotices = notices.includes(BEGIN)
  ? notices.slice(0, notices.indexOf(BEGIN)) + block + notices.slice(notices.indexOf(END) + END.length)
  : notices.replace(/\s*$/, '\n\n') + block + '\n';
files[NOTICES] = nextNotices;

let stale = 0;
for (const [file, text] of Object.entries(files)) {
  const now = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  if (now === text) continue;
  if (CHECK) { console.error(`${file} is not what the sources give: run  node scripts/great-library/build.mjs`); stale += 1; continue; }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}
const size = (file) => `${(Buffer.byteLength(files[path.join(OUT, file)]) / 1024).toFixed(0)} KB`;
console.log(`Great Library ${version}: ${body.counts.entities} entries, ${body.counts.works} works (${body.counts.readable} readable), ${body.counts.images} pictures; catalogue ${size('gl-catalogue.json')}, shelves ${size('gl-shelves.json')}`);
process.exit(stale ? 1 : 0);
