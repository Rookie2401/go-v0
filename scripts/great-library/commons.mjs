// The Great Library: what the picture imports ask of Wikimedia Commons, and which licences they take.
// Shared by import-art.mjs (Ecclesia's pictures) and import-commons-art.mjs (pictures taken from Commons for the Library itself).

/** A generic client name; nothing about this PC or its owner is sent. */
export const CLIENT = 'great-library-catalogue-build/1.0 (licence check of files in use)';

/** The first line of images.json, whichever import wrote it last. */
export const RECORDS_ABOUT = 'The pictures of the Great Library. Written by scripts/great-library/import-art.mjs (the pictures GoLearn Ecclesia has, origin "ecclesia") and scripts/great-library/import-commons-art.mjs (the pictures listed in commons-pictures.json, origin "commons"); each licence is the one Wikimedia Commons recorded for the file on the day named.';

export const plain = (html) => String(html ?? '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

export const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** The file's title as Commons names it ("File:Some picture.jpg"), from the address of its page. */
export const titleOf = (pageUrl) => decodeURIComponent(new URL(pageUrl).pathname.replace(/^\/wiki\//, '')).replace(/_/g, ' ');

/** The address of a file's page on Commons, from its title. */
export const pageOf = (title) => `https://commons.wikimedia.org/wiki/${encodeURI(title.replace(/ /g, '_')).replace(/\?/g, '%3F')}`;

/**
 * Commons' own record of each file: licence and authorship (and, when `width` is given, the address of a copy no wider than that).
 * Fifty files to a request (the API's limit), and when Commons says it is busy the script waits as long as it asks.
 */
export async function commons(pageUrls, { width } = {}) {
  const records = new Map();
  const titles = [...new Set(pageUrls.map(titleOf))];
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    const form = new URLSearchParams({ action: 'query', format: 'json', prop: 'imageinfo', iiprop: width ? 'extmetadata|url|size|mime' : 'extmetadata', titles: batch.join('|'), ...(width ? { iiurlwidth: String(width) } : {}) });
    let body;
    for (let attempt = 0; ; attempt += 1) {
      // a read, sent as a form because fifty file names do not fit an address
      const response = await fetch('https://commons.wikimedia.org/w/api.php', { method: 'POST', body: form, headers: { 'User-Agent': CLIENT } });
      if (response.ok) { body = await response.json(); break; }
      if (response.status !== 429 || attempt >= 8) throw new Error(`Commons answered ${response.status}`);
      const seconds = Math.min(120, Number(response.headers.get('retry-after')) || 30) + 3;
      console.error(`Commons is busy; waiting ${seconds} s`);
      await wait(seconds * 1000);
    }
    const renamed = new Map((body.query.normalized ?? []).map((n) => [n.to, n.from.replace(/_/g, ' ')]));
    for (const page of Object.values(body.query.pages)) {
      const info = page.imageinfo?.[0];
      // a file that is only on a Wikipedia (kept there under its own rules, often fair use) is not a file of Commons: Commons has no
      // record of it, so it gets none here and is not taken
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
        ...(width ? { url: info.url, thumb: info.thumburl ?? info.url, mime: info.mime, width: info.width, height: info.height } : {}),
      };
      records.set(page.title, record);
      if (renamed.has(page.title)) records.set(renamed.get(page.title), record);
    }
    if (i + 50 < titles.length) await wait(2000);
  }
  return records;
}

/** The licences the Library may ship, as Commons names them. Anything else stops the import of that picture. */
export function accept(c) {
  const name = c.licence.toLowerCase();
  if (/^(public domain|pd\b|pd-|cc0|cc-zero|no restrictions)/.test(name) || name === 'cc pd-mark 1.0' || /public domain mark/.test(name)) return { licence: /cc0|cc-zero/.test(name) ? 'CC0 1.0' : 'Public domain', licenceUrl: /cc0|cc-zero/.test(name) ? 'https://creativecommons.org/publicdomain/zero/1.0/' : c.licenceUrl };
  const cc = /^cc by(-sa)? (\d\.\d)/.exec(name);
  if (cc && c.licenceUrl) return { licence: c.licence.replace(/^cc/i, 'CC'), licenceUrl: c.licenceUrl.replace(/^http:/, 'https:') };
  return null;
}
