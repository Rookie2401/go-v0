// The Great Library: copy Ecclesia's own catalogue into this repository. Reads Ecclesia; changes nothing there.
//
//   node scripts/great-library/import-ecclesia.mjs --ecclesia <folder of the Ecclesia source> [--out packages/goreview/library-sources/ecclesia.json]
//
// Ecclesia (GoLearn Ecclesia, the theological library) has no remote: its source is one folder on the owner's PC. Its timeline is built at
// run time from four things: the authors and works written into the app (lib/corpus.ts), the church councils (lib/library-councils.ts), the
// portraits (lib/library-portraits.ts) and the rights-checked catalogue the app fetches (public/library/catalogue.json), joined by the app's
// own code (lib/catalogue-adapter.ts, lib/orthotext.ts). This script runs THAT code, so what it writes is what Ecclesia shows: no record is
// typed again by hand and none is invented. It bundles the five modules with esbuild into a scratch file, imports it, and writes one JSON
// file of plain records: the timeline's entries with their portraits, and every work with its catalogue record (editions, rights status,
// credit lines). The sample passages bundled with Ecclesia's reader are left out: the Great Library is a catalogue, not a reader.
//
// The file it writes is the migrated copy the Library is built from (scripts/great-library/build.mjs). Run it again when Ecclesia's
// catalogue changes; the commit it was taken from is recorded in the file.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const opt = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const ECCLESIA = opt('ecclesia');
const OUT = opt('out', 'packages/goreview/library-sources/ecclesia.json');
if (!ECCLESIA || !fs.existsSync(path.join(ECCLESIA, 'lib', 'catalogue-adapter.ts'))) {
  console.error('Give --ecclesia <folder>: the Ecclesia source (it holds lib/catalogue-adapter.ts).');
  process.exit(2);
}
const git = (...args) => execFileSync('git', ['-C', ECCLESIA, ...args]).toString('utf8').trim();
const commit = git('rev-parse', 'HEAD');
const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
const committedAt = git('log', '-1', '--format=%cI');
if (git('status', '--porcelain', '--', 'lib', 'public/library/catalogue.json')) {
  console.error('Ecclesia has uncommitted changes under lib/ or in the catalogue: the copy would not match the commit it names. Commit or restore them there first.');
  process.exit(1);
}

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'great-library-'));
const bundle = path.join(scratch, 'ecclesia.mjs');
await build({
  stdin: {
    resolveDir: ECCLESIA,
    loader: 'ts',
    contents: `
      export { authors, works } from './lib/corpus.ts'
      export { mergeLibraryCatalogue, scriptureEra } from './lib/catalogue-adapter.ts'
      export { libraryCouncils } from './lib/library-councils.ts'
      export { libraryPortraits } from './lib/library-portraits.ts'
      export { bibleEditions, bibleFullTexts, mosesArtwork } from './lib/library-scripture.ts'
      export { onShelf, ORTHOTEXTS } from './lib/orthotext.ts'
    `,
  },
  bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'silent',
});
const E = await import(pathToFileURL(bundle).href);
fs.rmSync(scratch, { recursive: true, force: true });

const catalogue = JSON.parse(fs.readFileSync(path.join(ECCLESIA, 'public', 'library', 'catalogue.json'), 'utf8'));
// exactly the app's own join (components/ecclesia.tsx): the local authors with the councils, the local works with the four Scripture samples
const merged = E.mergeLibraryCatalogue(catalogue, [...E.authors, ...E.libraryCouncils], [...E.works, ...E.bibleEditions]);
const catalogueAuthor = new Map(catalogue.authors.map((a) => [a.id, a]));

// the timeline's own list (components/library.tsx, GreatLibrary): every author but the collective "Biblical Authors" sample entry, then the
// councils the catalogue does not already carry; a year in brackets after a name is dropped, as the timeline drops it
const councilIds = new Set(E.libraryCouncils.map((c) => c.id));
const entries = merged.authors
  .filter((a) => a.era !== 'Biblical Antiquity')
  .map((a) => {
    const record = catalogueAuthor.get(a.id);
    const council = councilIds.has(a.id) ? E.libraryCouncils.find((c) => c.id === a.id) : undefined;
    const artwork = a.artwork ?? E.libraryPortraits[a.id];
    return {
      id: a.id,
      name: a.name.replace(/\s+\(\d+(?:[–—-]\d+)?\)$/, ''),
      dates: a.dates,
      year: a.year,
      era: a.era,
      // Ecclesia's own marker: none for an author, "text" for a document that stands on the timeline in its own right, "council"
      timelineKind: council || a.timelineKind === 'council' ? 'council' : a.timelineKind ?? null,
      catalogueKind: record?.kind ?? (council ? 'council' : 'author'),
      section: record?.section ?? null,
      catalogueNo: record?.catalogueNo ?? null,
      biography: a.biography,
      contributions: a.contributions ?? [],
      ...(council ? { councilSource: council.source } : {}),
      ...(artwork ? { artwork } : {}),
    };
  })
  .sort((a, b) => a.year - b.year);

const edition = (e) => (e ? {
  id: e.id, role: e.role, language: e.language, title: e.title,
  ...(e.containedIn ? { containedIn: e.containedIn } : {}),
  ...(e.editor ? { editor: e.editor } : {}),
  ...(e.translator ? { translator: e.translator } : {}),
  ...(e.publisher ? { publisher: e.publisher } : {}),
  ...(e.place ? { place: e.place } : {}),
  ...(e.year !== undefined && e.year !== null ? { year: e.year } : {}),
  ...(e.sourceUrl ? { sourceUrl: e.sourceUrl } : {}),
  ...(e.licence ? { licence: e.licence } : {}),
  ...(e.licenceUrl ? { licenceUrl: e.licenceUrl } : {}),
  ...(e.attribution ? { attribution: e.attribution } : {}),
  usPublicDomain: e.usPublicDomain ?? null,
  life70: e.life70 ?? null,
  verified: !!e.verified,
  ingested: !!e.ingested,
} : null);

const works = merged.works.map((w) => {
  const c = w.catalogue;
  const r = c?.canonical;
  return {
    id: w.id,
    entryId: w.authorId,
    ...(w.shelves?.length ? { shelves: w.shelves } : {}),
    title: w.title,
    ...(w.subtitle ? { subtitle: w.subtitle } : {}),
    description: w.description,
    language: w.language,
    genre: w.genre,
    tradition: w.tradition,
    subjects: w.subjects,
    // what Ecclesia's reader may open: a stored edition that is clear to ship. A work with no catalogue record is a sample bundled with the app.
    readable: c ? c.readable : true,
    label: c ? c.label : 'Sample in the app',
    bundledSample: !c,
    ...(c ? {
      record: {
        id: c.record.id,
        ...(c.record.id !== r.id ? { canonicalId: r.id } : {}),
        section: r.section, listedAs: r.listedAs, kind: r.kind, originalLanguage: r.originalLanguage,
        composed: r.composed, status: r.status,
        ...(r.statusBasis ? { statusBasis: r.statusBasis } : {}),
        ...(r.partOf ? { partOf: r.partOf } : {}),
        ...(r.bilingualComplete !== undefined ? { bilingualComplete: r.bilingualComplete } : {}),
        ...(r.notes ? { notes: r.notes } : {}),
        ...(r.incomplete ? { incomplete: r.incomplete } : {}),
        original: edition(r.original),
        english: edition(r.english),
      },
    } : {}),
  };
});

const out = {
  about: 'The catalogue of GoLearn Ecclesia, copied by scripts/great-library/import-ecclesia.mjs. Do not edit by hand: change Ecclesia and run the script again.',
  source: { application: 'GoLearn Ecclesia', branch, commit, committedAt, catalogueGeneratedAt: catalogue.generatedAt ?? null },
  counts: {
    entries: entries.length,
    works: works.length,
    readableWorks: works.filter((w) => w.readable).length,
    portraits: entries.filter((e) => e.artwork).length,
  },
  scriptureEra: E.scriptureEra,
  // the picture behind the head of Ecclesia's timeline, and the four Scripture cards there with the outside edition each links to
  defaultArtwork: E.mosesArtwork,
  scriptureCards: E.bibleEditions.map((w) => ({ id: w.id, title: w.title, language: w.language, onlineEdition: E.bibleFullTexts[w.id] })),
  orthotexts: E.ORTHOTEXTS,
  entries,
  works,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
console.log(`Ecclesia ${branch} ${commit.slice(0, 12)}: ${entries.length} timeline entries (${out.counts.portraits} with a portrait), ${works.length} works (${out.counts.readableWorks} readable) → ${OUT}`);
