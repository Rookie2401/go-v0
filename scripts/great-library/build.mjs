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
//   shown.json           which entries the application shows                 written by hand
//   apps/biblia-*.json   the book lists of Biblia's translation editions       scripts/great-library/import-bible-editions.mjs
//
// It writes
//   packages/goreview/app/library/data/gl-catalogue.json   the timeline: periods, languages, applications, pictures, entities
//   packages/goreview/app/library/data/gl-shelves.json     every entity's works, with editions and the places each can be read
//   packages/goreview/app/library/data/gl-shown.json          the same two files for the entries shown.json names: the ones the
//   packages/goreview/app/library/data/gl-shown-shelves.json  application reads (see "what the Library shows", below)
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

// ── what the Library shows ───────────────────────────────────────────────────────────────────────────────────────────
// The owner, 2026-12-07: only works that have been built into their own standalone application are shown, and nothing of the catalogue
// is deleted for it. So everything above is kept and still written (gl-catalogue.json, gl-shelves.json), and shown.json names the entries
// the application reads (gl-shown.json, gl-shown-shelves.json). An entry is made from the catalogue's own records wherever it has them;
// a work stands on a shown shelf only when its application holds it; every link is to that application alone; an application with no
// recorded address is named and never linked.
const shown = read('shown.json');
const shownApps = shown.applications.list;
for (const a of shownApps) if (eco.applications.some((x) => x.id === a.id)) fail(`shown.json records the application "${a.id}", which ecosystem.json already has`);
const standalone = (id) => shownApps.find((a) => a.id === id) ?? application(id);
const shownLang = (name) => shown.languageIds[name] ?? lang(name);
const fullEntity = (id) => entities.find((e) => e.id === id) ?? fail(`shown.json names the entry "${id}", which the catalogue does not have`);
const fullShelf = (id) => shelves.get(id) ?? fail(`shown.json names the shelf of "${id}", which has no works`);
const bibliaBook = new Map(apps.biblia.books.map((b) => [b.id, b]));
const shownShelves = new Map();
const shownEntities = [];
if (new Set(shown.entries.map((e) => e.id)).size !== shown.entries.length || new Set(shown.entries.map((e) => e.app)).size !== shown.entries.length) fail('shown.json names an entry or an application twice');

for (const entry of shown.entries) {
  const app = standalone(entry.app);
  if (app.url && !/^https:\/\/[^/]+\/.*\/$|^https:\/\/[^/]+\/$/.test(app.url)) fail(`the address of ${app.name} is not a secure address ending in "/": ${app.url}`);
  const heldBy = app.url ? undefined : [app.id];
  const works = [];
  let edition;
  for (const step of entry.shelf) {
    if (step.from) {
      if (!app.url && !step.works) fail(`"${entry.id}": ${app.name} has no address, so shown.json must name the works it holds`);
      for (const w of fullShelf(step.from)) {
        if (step.works && !step.works.includes(w.id)) continue;
        const destinations = w.destinations.filter((d) => d.app === app.id);
        if (app.url && !destinations.length) continue; // the application does not hold this work: it is not shown
        works.push(compact({
          id: w.id, entity: entry.id, title: w.title, titleLang: w.titleLang, originalTitle: w.originalTitle,
          author: step.authorFromEntity ? fullEntity(step.authorFromEntity).name : w.author,
          kind: w.kind, partOf: w.partOf, composed: w.composed, year: w.year, originalLanguage: w.originalLanguage, genre: w.genre, description: w.description,
          availability: app.url ? 'readable' : 'held', status: step.status ?? w.status,
          // the editions the catalogue records are those of the applications that are not shown; an application credits its own text itself
          editions: [], destinations: app.url ? destinations : [], heldBy,
        }));
      }
      for (const id of step.works ?? []) if (!works.some((w) => w.id === id)) fail(`"${entry.id}": shown.json names the work "${id}", which is not on the shelf of ${step.from}`);
    } else if (step.add) {
      if (app.url) fail(`"${entry.id}": a work is written by hand only for an application with no address; ${app.name} has one, so its works come from its own list`);
      for (const w of step.add) {
        works.push(compact({
          id: w.id, entity: entry.id, title: w.title, kind: w.kind, originalLanguage: w.originalLanguage,
          availability: 'held', status: w.status, editions: [], destinations: [], heldBy,
        }));
      }
    } else if (step.books) {
      if (step.books !== app.id || !app.url) fail(`"${entry.id}": the list of books is ${step.books}'s, the application is ${app.id}`);
      edition = read(`apps/${step.books}.json`);
      const language = shownLang(edition.language);
      const credit = [edition.text.copyright === edition.text.licence ? undefined : edition.text.copyright, edition.text.notice].filter(Boolean).join(' · ');
      for (const b of edition.books) {
        // the editions are Biblia's own application over another text, with Biblia's book ids: the original language of a book is Biblia's record of it
        const original = bibliaBook.get(b.id) ?? fail(`"${entry.id}": ${b.id} is not a book of Biblia's list, so its original language is not recorded`);
        works.push(compact({
          id: `${entry.id}-${b.id.toLowerCase()}`, entity: entry.id, title: b.en, originalTitle: b.native && b.native !== b.en ? { text: b.native, lang: language } : undefined,
          kind: 'work', originalLanguage: lang(original.lang), language, genre: 'Scripture', availability: 'readable', status: 'Translation',
          editions: [compact({
            role: 'translation', language, title: b.native, containedIn: edition.text.title,
            licence: edition.text.licence, licenceUrl: edition.text.licenceUrl, attribution: credit || undefined, sourceUrl: edition.text.source,
          })],
          destinations: [{ app: app.id, url: `${app.url}#/read/${b.id}/1`, opens: 'work', languages: [language] }],
        }));
      }
    } else fail(`"${entry.id}": a step of its shelf is none of "from", "add" and "books"`);
  }
  if (!works.length) fail(`"${entry.id}": nothing stands on its shelf`);
  if (new Set(works.map((w) => w.id)).size !== works.length) fail(`"${entry.id}": a work stands on its shelf twice`);
  for (const w of works) if (w.partOf && !works.some((x) => x.id === w.partOf)) delete w.partOf;
  for (const w of works) for (const d of w.destinations) if (d.app !== app.id || !d.url.startsWith(app.url)) fail(`"${w.id}" points outside ${app.name}: ${d.url}`);
  shownShelves.set(entry.id, works);

  const r = entry.record;
  const base = r.from ? fullEntity(r.from) : {};
  let dates = r.dates ?? base.dates;
  let year = r.year ?? base.year;
  let certainty = r.certainty ?? base.certainty;
  if (r.datesFromAuthor) { const a = fullEntity(r.datesFromAuthor); dates = `${a.name}, ${a.dates}`; year = a.year; certainty = a.certainty; }
  if (r.datesFrom) {
    const parts = r.datesFrom.map((d) => fullEntity(d.entity));
    // each part is words of that record's own date, as they stand there: nothing is reworded or computed
    for (const [i, d] of r.datesFrom.entries()) if (!parts[i].dates.includes(d.words)) fail(`"${entry.id}": "${d.words}" is not in the date of ${d.entity} ("${parts[i].dates}")`);
    dates = r.datesFrom.map((d) => `${d.as}: ${d.words}`).join('; ');
    year = Math.min(...parts.map((p) => p.year));
    certainty = parts.every((p) => p.certainty === parts[0].certainty) ? parts[0].certainty : 'approximate';
  }
  if (typeof dates !== 'string' || typeof year !== 'number' || !certainty) fail(`"${entry.id}": no date, year or certainty`);
  const nativeFrom = r.nativeNameFromWork && (fullShelf(r.nativeNameFromWork.shelf).find((w) => w.id === r.nativeNameFromWork.work) ?? fail(`"${entry.id}": no work "${r.nativeNameFromWork.work}"`));
  const nativeName = nativeFrom ? nativeFrom.originalTitle : edition ? { text: edition.text.title, lang: shownLang(edition.language) } : base.nativeName;
  const image = r.image ?? base.image;
  if (image && !images[image]) fail(`"${entry.id}": the picture ${image} is not a picture of the catalogue`);
  const name = r.name ?? base.name ?? fail(`"${entry.id}": no name`);
  const languages = most(works.flatMap((w) => (w.language ? [w.language] : w.destinations.length ? w.destinations.flatMap((d) => d.languages) : [w.originalLanguage])));
  const titles = works.flatMap((w) => [w.title, w.originalTitle?.text ?? '']);
  const search = [...new Set([name, nativeName?.text ?? '', dates, r.label ?? '', app.name, ...titles].flatMap((t) => [t.toLowerCase(), plain(t)]).filter(Boolean))].join(' · ');
  shownEntities.push(compact({
    id: entry.id, kind: r.kind ?? base.kind ?? fail(`"${entry.id}": no kind`), name, label: r.label, nativeName,
    dates, year, certainty, basis: r.basis ?? base.basis ?? fail(`"${entry.id}": no basis for its year`),
    introduction: r.introductionFromApplication ? app.description : edition ? `${edition.text.english}.` : base.introduction,
    introductionSource: r.introductionFromApplication || edition ? undefined : base.introductionSource,
    origin: 'ecosystem',
    period: periodOf(year),
    disciplines: r.disciplines ?? base.disciplines ?? fail(`"${entry.id}": no discipline`),
    languages,
    image,
    works: works.length,
    readable: works.filter((w) => w.availability === 'readable').length,
    apps: [app.id],
    search,
  }));
}
{
  const at = new Map(shownEntities.map((e, i) => [e.id, i]));
  shownEntities.sort((a, b) => a.year - b.year || at.get(a.id) - at.get(b.id));
  for (const id of shown.scripture.head) if (!at.has(id)) fail(`the head of the shown Library names "${id}", which is not shown`);
}
const shownWorks = [...shownShelves.values()].flat();
const shownApplications = shown.entries.map((e) => standalone(e.app));
const usedLanguages = new Set([...shownEntities.flatMap((e) => e.languages), ...shownApplications.flatMap((a) => a.languages), ...shownWorks.flatMap((w) => [w.originalLanguage, w.language ?? w.originalLanguage])]);
const shownImages = Object.fromEntries([...new Set(['gl-moses', ...shownEntities.map((e) => e.image).filter(Boolean)])].map((id) => [id, images[id]]));
const shownBody = {
  periods: eco.periods,
  languages: [...eco.languages.filter((l) => l.id !== 'other'), ...shown.languages, ...eco.languages.filter((l) => l.id === 'other')].filter((l) => usedLanguages.has(l.id)),
  applications: shownApplications,
  images: shownImages,
  defaultImage: 'gl-moses',
  scripture: shown.scripture.head,
  scriptureCaption: shown.scripture.caption,
  entities: shownEntities,
  counts: { entities: shownEntities.length, works: shownWorks.length, readable: shownWorks.filter((w) => w.availability === 'readable').length, images: Object.keys(shownImages).length },
};
for (const id of usedLanguages) if (!shownBody.languages.some((l) => l.id === id)) fail(`the shown Library uses the language "${id}", which neither ecosystem.json nor shown.json names`);
const shownShelfBody = Object.fromEntries([...shownShelves].sort(([a], [b]) => a.localeCompare(b)));
const shownVersion = crypto.createHash('sha256').update(JSON.stringify(shownBody)).update(JSON.stringify(shownShelfBody)).digest('hex').slice(0, 12);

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
  [path.join(OUT, 'gl-shown.json')]: JSON.stringify({ schema: SCHEMA, version: shownVersion, ...shownBody }) + '\n',
  [path.join(OUT, 'gl-shown-shelves.json')]: JSON.stringify({ schema: SCHEMA, version: shownVersion, shelves: shownShelfBody }) + '\n',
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
console.log(`  shown ${shownVersion}: ${shownBody.counts.entities} entries (${shownEntities.map((e) => e.name).join(', ')}), ${shownBody.counts.works} works (${shownBody.counts.readable} with an address); ${size('gl-shown.json')} and ${size('gl-shown-shelves.json')}`);
process.exit(stale ? 1 : 0);
