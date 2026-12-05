// The Great Library: bring Ecclesia's pictures across, each with its rights re-checked at the source.
//
//   node scripts/great-library/import-art.mjs --ecclesia <folder of the Ecclesia source> [--only id,id] [--offline]
//
// Every picture on Ecclesia's timeline is a file from Wikimedia Commons, kept with a credit line and the address of its Commons page
// (lib/library-portraits.ts, lib/portraits/*.json, lib/corpus.ts). For each one this script
//   1. asks Commons for that file's own licence record (the API's extmetadata: licence name, licence address, whether Commons files it as
//      public domain, the artist and date as Commons gives them), and refuses a picture whose licence is not one the Library may ship:
//      public domain, CC0, CC BY or CC BY-SA. Nothing is taken on the credit line's word alone;
//   2. writes the picture as WebP, no wider or taller than 1500 px (it is shown dimmed behind text), under
//      packages/goreview/app/library/art/gl-<entry>.webp. The builds may carry only WebP pictures, each named in THIRD-PARTY-NOTICES.md;
//   3. records it in packages/goreview/library-sources/images.json: source page, credit, licence as checked, the day it was checked, the
//      point of the picture kept in view, and what kind of picture it is.
//
// The kind (a portrait from life, a later portrait, a manuscript, a photograph) is worked out from the dates: the years the picture is dated
// to in its credit line against the years of the person it shows (see kindOf below). Where the credit does not settle it the kind is
// "artwork" and nothing is claimed. packages/goreview/library-sources/ecosystem.json may correct a kind by hand (imageKinds).
//
// It needs the image library "sharp", which this repository does not carry: it is taken from Ecclesia's own node_modules.
// --offline skips the Commons check and keeps the licence already recorded in images.json (for re-encoding only).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const opt = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback; };
const flag = (name) => process.argv.includes(`--${name}`);
const ECCLESIA = opt('ecclesia');
const ONLY = opt('only')?.split(',');
const OFFLINE = flag('offline');
const SOURCES = 'packages/goreview/library-sources';
const ART = 'packages/goreview/app/library/art';
const RECORDS = path.join(SOURCES, 'images.json');
const MAX = 1500;
const TODAY = new Date().toISOString().slice(0, 10);
if (!ECCLESIA || !fs.existsSync(path.join(ECCLESIA, 'public', 'art'))) { console.error('Give --ecclesia <folder>: the Ecclesia source (it holds public/art).'); process.exit(2); }
const sharp = createRequire(path.join(path.resolve(ECCLESIA), 'package.json'))('sharp');

const ecclesia = JSON.parse(fs.readFileSync(path.join(SOURCES, 'ecclesia.json'), 'utf8'));
const previous = fs.existsSync(RECORDS) ? JSON.parse(fs.readFileSync(RECORDS, 'utf8')).images : {};
const wanted = [
  { id: 'gl-moses', entry: null, dates: null, artwork: ecclesia.defaultArtwork },
  ...ecclesia.entries.filter((e) => e.artwork).map((e) => ({ id: `gl-${e.id}`, entry: e.id, dates: e.dates, year: e.year, artwork: e.artwork })),
].filter((w) => !ONLY || ONLY.includes(w.id) || ONLY.includes(w.entry ?? ''));

const plain = (html) => String(html ?? '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const titleOf = (pageUrl) => decodeURIComponent(new URL(pageUrl).pathname.replace(/^\/wiki\//, '')).replace(/_/g, ' ');

/**
 * Commons' own record of each file: licence and authorship. Fifty files to a request (the API's limit), and when Commons says it is busy
 * the script waits as long as it asks. A generic client name; nothing about this PC or its owner is sent.
 */
async function commons(pageUrls) {
  const records = new Map();
  const titles = [...new Set(pageUrls.map(titleOf))];
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    const form = new URLSearchParams({ action: 'query', format: 'json', prop: 'imageinfo', iiprop: 'extmetadata', titles: batch.join('|') });
    let body;
    for (let attempt = 0; ; attempt += 1) {
      // a read, sent as a form because fifty file names do not fit an address
      const response = await fetch('https://commons.wikimedia.org/w/api.php', { method: 'POST', body: form, headers: { 'User-Agent': 'great-library-catalogue-build/1.0 (licence check of files already in use)' } });
      if (response.ok) { body = await response.json(); break; }
      if (response.status !== 429 || attempt >= 8) throw new Error(`Commons answered ${response.status}`);
      const seconds = Math.min(120, Number(response.headers.get('retry-after')) || 30) + 3;
      console.error(`Commons is busy; waiting ${seconds} s`);
      await wait(seconds * 1000);
    }
    const renamed = new Map((body.query.normalized ?? []).map((n) => [n.to, n.from.replace(/_/g, ' ')]));
    for (const page of Object.values(body.query.pages)) {
      const info = page.imageinfo?.[0];
      if (!info) continue;
      const m = info.extmetadata ?? {};
      const record = {
        title: page.title,
        licence: plain(m.LicenseShortName?.value),
        licenceUrl: m.LicenseUrl?.value ?? null,
        copyrighted: m.Copyrighted?.value ?? null,
        artist: plain(m.Artist?.value) || null,
        date: plain(m.DateTimeOriginal?.value) || null,
        usage: plain(m.UsageTerms?.value) || null,
      };
      records.set(page.title, record);
      if (renamed.has(page.title)) records.set(renamed.get(page.title), record);
    }
    if (i + 50 < titles.length) await wait(2000);
  }
  return records;
}

/** The licences the Library may ship, as Commons names them. Anything else stops the import of that picture. */
function accept(c) {
  const name = c.licence.toLowerCase();
  if (/^(public domain|pd\b|pd-|cc0|cc-zero|no restrictions)/.test(name) || name === 'cc pd-mark 1.0' || /public domain mark/.test(name)) return { licence: /cc0|cc-zero/.test(name) ? 'CC0 1.0' : 'Public domain', licenceUrl: /cc0|cc-zero/.test(name) ? 'https://creativecommons.org/publicdomain/zero/1.0/' : c.licenceUrl };
  const cc = /^cc by(-sa)? (\d\.\d)/.exec(name);
  if (cc && c.licenceUrl) return { licence: c.licence.replace(/^cc/i, 'CC'), licenceUrl: c.licenceUrl.replace(/^http:/, 'https:') };
  return null;
}

/** The year a picture was made, as its credit line gives it: a year, a span of years (its end), or a century (its last year). */
function madeIn(credit) {
  const text = credit.replace(/[–—]/g, '-');
  // a year in brackets after the work's title is the year of the work; the first one in the line is the one meant
  const years = [...text.matchAll(/\b(?:c\.\s*)?(\d{3,4})(?:\s*-\s*(\d{2,4}))?\b/g)].map((m) => {
    const from = Number(m[1]);
    let to = m[2] ? Number(m[2]) : from;
    if (m[2] && m[2].length < m[1].length) to = Number(m[1].slice(0, m[1].length - m[2].length) + m[2]);
    return { from, to };
  }).filter((y) => y.from >= 100 && y.from <= 2030);
  if (years.length) return years[0];
  const century = /\b(\d{1,2})(?:st|nd|rd|th)[- ]century\b/i.exec(text);
  if (century) return { from: (Number(century[1]) - 1) * 100 + 1, to: Number(century[1]) * 100 };
  const word = /\b(eleven|twelf|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)th[- ]century\b/i.exec(text);
  if (word) { const n = ['eleven', 'twelf', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'].indexOf(word[1].toLowerCase()) + 11; return { from: (n - 1) * 100 + 1, to: n * 100 }; }
  return null;
}

/** The years a person lived, from the timeline's own date line ("c. 354–430"); undefined for a text or a council. */
function lifespan(dates) {
  if (!dates) return undefined;
  const m = /^(?:c\.\s*)?(\d{2,4})\s*[–-]\s*(?:c\.\s*)?(\d{2,4})$/.exec(dates.trim());
  return m ? { born: Number(m[1]), died: Number(m[2]) } : undefined;
}

const corrections = JSON.parse(fs.readFileSync(path.join(SOURCES, 'ecosystem.json'), 'utf8')).imageKinds ?? {};

/**
 * What kind of picture it is. Nothing is claimed that the credit line does not support:
 *   a photograph of a person is from life, whatever its date;
 *   a picture is "contemporary" only when the whole span of years it is dated to falls within the subject's life (or the year after);
 *   it is "later" when it was made after the subject's death; a year that is only the year of the book a picture was printed in makes it
 *   "later" only when that is more than a century after the death (the picture may be older than the book);
 *   anything else (no year, or a span such as "17th century" that overlaps the life) is "artwork": a picture, with no claim either way.
 */
function kindOf(w) {
  if (corrections[w.id]) return corrections[w.id].kind;
  const credit = w.artwork.credit;
  const text = `${credit} ${w.artwork.alt}`.toLowerCase();
  if (/manuscript|miniature|menologion|illuminat|folio|codex/.test(text)) return 'manuscript';
  const life = lifespan(w.dates);
  if (/\bphotograph(er|ic)?\b/i.test(credit) && life && life.died >= 1840) return 'photograph';
  const made = madeIn(credit);
  if (!life || !made) return 'artwork';
  const reprinted = /\bpublished\b|\breproduced\b|\brecorded in\b|\bbiography\b|\bin [A-Z][^,]*\(\d{4}\)/.test(credit);
  if (made.from > life.died + 1) return !reprinted || made.from > life.died + 100 ? 'later-portrait' : 'artwork';
  if (made.to <= life.died + 1 && made.from >= life.born) return 'contemporary-portrait';
  return 'artwork';
}

fs.mkdirSync(ART, { recursive: true });
const images = { ...previous };
let checked = new Map();
if (!OFFLINE) {
  try { checked = await commons(wanted.map((w) => w.artwork.url)); } catch (error) { console.error(`The licences could not be checked: ${error.message}. Nothing imported.`); process.exit(1); }
}
let refused = 0;
for (const w of wanted) {
  const a = w.artwork;
  const from = path.join(ECCLESIA, 'public', a.src.replace(/^\//, ''));
  if (!fs.existsSync(from)) { console.error(`MISSING FILE ${w.id}: ${from}`); refused += 1; continue; }
  let rights;
  if (OFFLINE) {
    if (!previous[w.id]) { console.error(`NOT RECORDED ${w.id}: run without --offline first`); refused += 1; continue; }
    rights = { licence: previous[w.id].licence, licenceUrl: previous[w.id].licenceUrl ?? null, checked: previous[w.id].checked };
  } else {
    const c = checked.get(titleOf(a.url));
    if (!c) { console.error(`NOT CHECKED ${w.id}: Commons has no file ${titleOf(a.url)}`); refused += 1; continue; }
    const ok = accept(c);
    if (!ok) { console.error(`REFUSED ${w.id}: Commons gives the licence as "${c.licence}" (${c.licenceUrl ?? 'no address'})`); refused += 1; continue; }
    rights = { ...ok, checked: { on: TODAY, at: `https://commons.wikimedia.org/wiki/${encodeURI(c.title.replace(/ /g, '_')).replace(/\?/g, '%3F')}`, commonsLicence: c.licence, commonsArtist: c.artist, commonsDate: c.date } };
  }
  const file = `${w.id}.webp`;
  const out = await sharp(from).rotate().resize({ width: MAX, height: MAX, fit: 'inside', withoutEnlargement: true }).webp({ quality: 74, effort: 6 }).toFile(path.join(ART, file));
  images[w.id] = {
    file,
    ...(w.entry ? { entry: w.entry } : {}),
    alt: a.alt,
    credit: a.credit,
    source: a.url,
    licence: rights.licence,
    ...(rights.licenceUrl ? { licenceUrl: rights.licenceUrl } : {}),
    kind: kindOf(w),
    focus: a.focus ?? { x: 0.5, y: 0.5 },
    width: out.width, height: out.height,
    origin: 'ecclesia',
    checked: rights.checked,
  };
  console.log(`${w.id}: ${out.width}×${out.height}, ${(out.size / 1024).toFixed(0)} KB, ${rights.licence}, ${images[w.id].kind}`);
}
const sorted = Object.fromEntries(Object.entries(images).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(RECORDS, JSON.stringify({
  about: 'The pictures of the Great Library. Written by scripts/great-library/import-art.mjs; each licence is the one Wikimedia Commons recorded for the file on the day named.',
  images: sorted,
}, null, 1) + '\n');
const total = fs.readdirSync(ART).filter((f) => f.endsWith('.webp')).reduce((n, f) => n + fs.statSync(path.join(ART, f)).size, 0);
console.log(`${Object.keys(sorted).length} pictures recorded; ${(total / 1048576).toFixed(1)} MB in ${ART}. ${refused ? `${refused} NOT imported (see above).` : 'None refused.'}`);
process.exit(refused ? 1 : 0);
