// The Great Library: pictures taken from Wikimedia Commons for the entries Ecclesia has no picture for.
//
//   node scripts/great-library/import-commons-art.mjs --sharp-from <folder with node_modules/sharp> --cache <folder outside the repository>
//                                                     [--only entry,entry] [--offline]
//
// The pictures are chosen by hand and listed in packages/goreview/library-sources/commons-pictures.json: for each entry the file of
// Commons, a description of what the picture shows (alt), its credit line, what kind of picture it is and the point kept in view.
// For each one this script
//   1. asks Commons for that file's own licence record and refuses a picture whose licence is not one the Library may ship: public
//      domain, CC0, CC BY or CC BY-SA (the same rule as import-art.mjs; scripts/great-library/commons.mjs). A file that is only on a
//      Wikipedia, not on Commons, has no such record and is refused;
//   2. fetches a copy from Commons into --cache (kept there, so a second run fetches nothing), and writes it as WebP, no wider or taller
//      than 1280 px, under packages/goreview/app/library/art/gl-<entry>.webp;
//   3. records it in packages/goreview/library-sources/images.json beside Ecclesia's pictures, with `origin: "commons"`.
//
// The kind of each picture is stated by hand in the list, never worked out: most of these are ancient busts, manuscript leaves and title
// pages, whose dates a credit line does not settle. "artwork" claims nothing.
//
// It needs the image library "sharp", which this repository does not carry: --sharp-from names a folder whose node_modules has it (the
// Ecclesia source does). --offline skips Commons altogether: it re-encodes from --cache and keeps the licence already recorded.
// Afterwards run scripts/great-library/build.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { CLIENT, RECORDS_ABOUT, accept, commons, pageOf, wait } from './commons.mjs';

const opt = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback; };
const flag = (name) => process.argv.includes(`--${name}`);
const SHARP_FROM = opt('sharp-from');
const CACHE = opt('cache');
const ONLY = opt('only')?.split(',');
const OFFLINE = flag('offline');
const SOURCES = 'packages/goreview/library-sources';
const ART = 'packages/goreview/app/library/art';
const RECORDS = path.join(SOURCES, 'images.json');
const MAX = 1280; // Ecclesia's pictures are 1,500 px; these are 69 more for the same dimmed background, so they are kept lighter
// the kinds of picture the Library's model knows (packages/goreview/app/library/model.ts, ImageKind)
const KINDS = ['contemporary-portrait', 'later-portrait', 'manuscript', 'printed-page', 'artifact', 'place', 'photograph', 'artwork'];
const TODAY = new Date().toISOString().slice(0, 10);
if (!SHARP_FROM || !fs.existsSync(path.join(SHARP_FROM, 'node_modules', 'sharp'))) { console.error('Give --sharp-from <folder>: a folder whose node_modules holds "sharp".'); process.exit(2); }
if (!CACHE) { console.error('Give --cache <folder>: where the fetched files are kept (outside the repository).'); process.exit(2); }
if (!path.relative(process.cwd(), path.resolve(CACHE)).startsWith('..')) { console.error('--cache must be outside the repository.'); process.exit(2); }
const sharp = createRequire(path.join(path.resolve(SHARP_FROM), 'package.json'))('sharp');
fs.mkdirSync(CACHE, { recursive: true });

const list = JSON.parse(fs.readFileSync(path.join(SOURCES, 'commons-pictures.json'), 'utf8')).pictures;
const records = JSON.parse(fs.readFileSync(RECORDS, 'utf8'));
const previous = records.images;
// the entries there are: every one the catalogue's build makes (it does not depend on the pictures)
const known = new Set(JSON.parse(fs.readFileSync('packages/goreview/app/library/data/gl-catalogue.json', 'utf8')).entities.map((e) => e.id));

// the list itself is checked whole before anything is fetched
let wrong = 0;
const say = (text) => { console.error(text); wrong += 1; };
const seen = new Set();
for (const p of list) {
  if (!p.entry || !known.has(p.entry)) say(`UNKNOWN ENTRY ${p.entry}`);
  if (seen.has(p.entry)) say(`TWICE ${p.entry}`);
  seen.add(p.entry);
  if (previous[`gl-${p.entry}`] && previous[`gl-${p.entry}`].origin !== 'commons') say(`${p.entry} already has a picture from ${previous[`gl-${p.entry}`].origin}`);
  if (!/^File:.+\.(jpe?g|png|tiff?|webp)$/i.test(p.file ?? '')) say(`${p.entry}: "${p.file}" is not a picture file of Commons`);
  if (!p.alt?.trim() || !p.credit?.trim()) say(`${p.entry}: no alt or no credit`);
  if (!KINDS.includes(p.kind)) say(`${p.entry}: kind "${p.kind}" is not one of ${KINDS.join(', ')}`);
  if (p.focus && !(p.focus.x >= 0 && p.focus.x <= 1 && p.focus.y >= 0 && p.focus.y <= 1)) say(`${p.entry}: focus outside the picture`);
}
if (wrong) { console.error('Nothing imported.'); process.exit(1); }
const wanted = list.filter((p) => !ONLY || ONLY.includes(p.entry));

let checked = new Map();
if (!OFFLINE) {
  try { checked = await commons(wanted.map((p) => pageOf(p.file)), { width: 1920 }); } catch (error) { console.error(`The licences could not be checked: ${error.message}. Nothing imported.`); process.exit(1); }
}

/** One file from Commons into the cache. A copy about 1,920 px wide when Commons makes one, else the file itself. */
async function fetched(p, c) {
  const kept = path.join(CACHE, `${p.entry}${path.extname(p.file).toLowerCase()}`);
  const mark = `${kept}.from`;
  if (fs.existsSync(kept) && fs.existsSync(mark) && fs.readFileSync(mark, 'utf8') === c.title) return kept;
  for (const address of [...new Set([c.thumb, c.url])]) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await fetch(address, { headers: { 'User-Agent': CLIENT } });
      if (response.ok) {
        fs.writeFileSync(kept, Buffer.from(await response.arrayBuffer()));
        fs.writeFileSync(mark, c.title);
        await wait(1500);
        return kept;
      }
      if (response.status !== 429) break;
      const seconds = Math.min(120, Number(response.headers.get('retry-after')) || 30) + 3;
      console.error(`Commons is busy; waiting ${seconds} s`);
      await wait(seconds * 1000);
    }
  }
  return null;
}

fs.mkdirSync(ART, { recursive: true });
const images = { ...previous };
// a picture taken off the list goes: its record and its file
for (const [id, image] of Object.entries(previous)) {
  if (image.origin !== 'commons' || seen.has(image.entry) || ONLY) continue;
  delete images[id];
  fs.rmSync(path.join(ART, image.file), { force: true });
  console.log(`${id}: no longer on the list, removed`);
}
let refused = 0;
for (const p of wanted) {
  const id = `gl-${p.entry}`;
  let rights;
  let from;
  if (OFFLINE) {
    if (!previous[id]) { console.error(`NOT RECORDED ${id}: run without --offline first`); refused += 1; continue; }
    rights = { licence: previous[id].licence, licenceUrl: previous[id].licenceUrl ?? null, checked: previous[id].checked };
    from = path.join(CACHE, `${p.entry}${path.extname(p.file).toLowerCase()}`);
    if (!fs.existsSync(from)) { console.error(`NOT IN THE CACHE ${id}`); refused += 1; continue; }
  } else {
    const c = checked.get(p.file);
    if (!c) { console.error(`NOT CHECKED ${id}: Commons has no file ${p.file}`); refused += 1; continue; }
    const ok = accept(c);
    if (!ok) { console.error(`REFUSED ${id}: Commons gives the licence as "${c.licence}" (${c.licenceUrl ?? 'no address'})`); refused += 1; continue; }
    rights = { ...ok, checked: { on: TODAY, at: pageOf(c.title), commonsLicence: c.licence, commonsArtist: c.artist, commonsDate: c.date } };
    from = await fetched(p, c);
    if (!from) { console.error(`NOT FETCHED ${id}: Commons did not give the file`); refused += 1; continue; }
  }
  const file = `${id}.webp`;
  const out = await sharp(from).rotate().resize({ width: MAX, height: MAX, fit: 'inside', withoutEnlargement: true }).webp({ quality: 74, effort: 6 }).toFile(path.join(ART, file));
  images[id] = {
    file,
    entry: p.entry,
    alt: p.alt,
    credit: p.credit,
    source: pageOf(p.file),
    licence: rights.licence,
    ...(rights.licenceUrl ? { licenceUrl: rights.licenceUrl } : {}),
    kind: p.kind,
    focus: p.focus ?? { x: 0.5, y: 0.5 },
    width: out.width, height: out.height,
    origin: 'commons',
    checked: rights.checked,
  };
  console.log(`${id}: ${out.width}×${out.height}, ${(out.size / 1024).toFixed(0)} KB, ${rights.licence}, ${p.kind}`);
}
const sorted = Object.fromEntries(Object.entries(images).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(RECORDS, JSON.stringify({ about: RECORDS_ABOUT, images: sorted }, null, 1) + '\n');
const total = fs.readdirSync(ART).filter((f) => f.endsWith('.webp')).reduce((n, f) => n + fs.statSync(path.join(ART, f)).size, 0);
const mine = Object.values(sorted).filter((i) => i.origin === 'commons').length;
console.log(`${Object.keys(sorted).length} pictures recorded, ${mine} of them from this list; ${(total / 1048576).toFixed(1)} MB in ${ART}. ${refused ? `${refused} NOT imported (see above).` : 'None refused.'}`);
process.exit(refused ? 1 : 0);
