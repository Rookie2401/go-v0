/* GoReview service worker (classic script). Built into dist-review/sw.js by packages/goreview/app/vite.config.ts --mode review,
 * which replaces the two tokens below: the build id (a hash of every shell file) and the list of files to precache.
 *
 *   shell        precached at install under "goreview-shell-<build id>": index, hashed assets, fonts, manifest, icons, config.json.
 *                Served cache-first (the cached index and its hashed assets are one consistent version); a new build installs
 *                beside it and WAITS: the page offers "Update ready - reload" and only then sends SKIP_WAITING.
 *   config.json  the kept copy at once, refreshed from the network for the next start (the network only when nothing is kept).
 *   dict/        the dictionary shards are NOT precached (hundreds of MB): cached on demand in DICT_CACHE ("goreview-dict-v2" since 2026-11-27, when the Russian and French full shards were republished gzipped; activation deletes an older one), capped. The hosted
 *                edition reads them from OUTSIDE the app (config.json assetBaseUrl: "../" for a dictionary tree beside the app, or since
 *                2026-12-02 the https address of the Language Store): that folder is outside this worker's scope, and its dict/ files are
 *                kept all the same (the third token below names it; until 2026-11-11 they were passed by, so the hosted app had no
 *                dictionary without a connection). Only <that folder>dict/ is kept from another origin; nothing else there is touched.
 *   assets/lang-*.js   one language's analyser (leanBuiltins.ts): NOT precached, fetched when the language is first used and then kept in a
 *                build-versioned cache, so a language that was used opens offline; one that was never used and has no connection fails to load
 *                (the app says so and offers to try again). The small shared chunk the language chunks import IS precached. A new build
 *                fetches, while it installs, its own chunks of the languages the build before it had kept (the fourth token lists them by
 *                language): an update applied later with no connection still opens those languages.
 *   assets/gl-*.webp   the Great Library's pictures (about 21 MB) are NOT precached, except the one at its head: each is fetched when the
 *                timeline first shows it and kept in "goreview-library-art-v1", which no activation deletes (a picture's name is a hash of
 *                its content). Without a connection a picture never shown stays away, and the Library is read without it.
 *   lexicon/     Hebrew and Greek indexes are NOT precached: shards and the Koine index are cached on demand in a build-versioned cache, capped.
 *   everything else  untouched: the Repository service (any origin, /sync, /vocabulary, /candidates, /me, /sessions ...) is NEVER
 *                cached, and a request that carries an Authorization header is never answered from a cache.
 */
'use strict';

var BUILD_ID = 'ab181f657903';
var PRECACHE = [
  "./",
  "./EB-Garamond-OFL.txt",
  "./THIRD-PARTY-NOTICES.md",
  "./assets/ar-B1Iqjo3L.js",
  "./assets/arc-DZc9asID.js",
  "./assets/athens-CGnxwDV8.webp",
  "./assets/bangkok-r3GWRAT9.webp",
  "./assets/berat-CFdUV1uK.webp",
  "./assets/cairo-DnQ4Vx4W.webp",
  "./assets/de-BM4Cmvup.js",
  "./assets/earth-C2ksqYf2.webp",
  "./assets/el-o2jKsPR0.js",
  "./assets/es-BQBFw-vS.js",
  "./assets/fonts/EB-Garamond-OFL.txt",
  "./assets/fonts/eb-garamond-latin-400-italic.woff2",
  "./assets/fonts/eb-garamond-latin-400.woff2",
  "./assets/fonts/eb-garamond-latin-600.woff2",
  "./assets/fonts/ecclesia/cormorantgaramond-OFL.txt",
  "./assets/fonts/ecclesia/cormorantgaramond-latin-ext-italic.woff2",
  "./assets/fonts/ecclesia/cormorantgaramond-latin-ext-normal.woff2",
  "./assets/fonts/ecclesia/cormorantgaramond-latin-italic.woff2",
  "./assets/fonts/ecclesia/cormorantgaramond-latin-normal.woff2",
  "./assets/fonts/ecclesia/inter-OFL.txt",
  "./assets/fonts/ecclesia/inter-latin-normal.woff2",
  "./assets/fonts/ecclesia/sourceserif4-OFL.txt",
  "./assets/fonts/ecclesia/sourceserif4-greek-italic.woff2",
  "./assets/fonts/ecclesia/sourceserif4-greek-normal.woff2",
  "./assets/fonts/ecclesia/sourceserif4-latin-ext-italic.woff2",
  "./assets/fonts/ecclesia/sourceserif4-latin-ext-normal.woff2",
  "./assets/fonts/ecclesia/sourceserif4-latin-italic.woff2",
  "./assets/fonts/ecclesia/sourceserif4-latin-normal.woff2",
  "./assets/fonts/greek/EB-Garamond-OFL.txt",
  "./assets/fonts/greek/eb-garamond-greek-400-italic.woff2",
  "./assets/fonts/greek/eb-garamond-greek-400-normal.woff2",
  "./assets/fonts/greek/eb-garamond-greek-600-normal.woff2",
  "./assets/fonts/greek/eb-garamond-greek-ext-400-italic.woff2",
  "./assets/fonts/greek/eb-garamond-greek-ext-400-normal.woff2",
  "./assets/fonts/greek/eb-garamond-greek-ext-600-normal.woff2",
  "./assets/fr-bMcXCsxG.js",
  "./assets/gl-moses-CrSC9FwP.webp",
  "./assets/go-globe-frame-D8kaNpyf.png",
  "./assets/go-globe-rim-CzbKbQV5.png",
  "./assets/go-globe-turn-Dop5YaWE.png",
  "./assets/go-logo-D1Qp-DDg.png",
  "./assets/he-CDT9jrOs.js",
  "./assets/hebrew-script-CnsZhqS-.js",
  "./assets/hi-DahJF875.js",
  "./assets/index-Ch0dogod.js",
  "./assets/jerusalem-YWyJNBCG.webp",
  "./assets/ko-D0iH2rNh.js",
  "./assets/la-CwaQG1iI.js",
  "./assets/languageChoices-DAe_9OyW.js",
  "./assets/library-CGa3hqpT.js",
  "./assets/moscow-CML-W2YG.webp",
  "./assets/nb-DD4vZ02j.js",
  "./assets/nn-BFIvrq7f.js",
  "./assets/norwegian-CE2nWb77.js",
  "./assets/oslo-CP39LCLT.webp",
  "./assets/paris-DVpSL5uL.webp",
  "./assets/registry-C-ZNsZR3.js",
  "./assets/rolldown-runtime-DK3Fl9T5.js",
  "./assets/roman-forum-BwyPrRQO.webp",
  "./assets/rothenburg-vv8nBX67.webp",
  "./assets/ru-DxlqbZCR.js",
  "./assets/segment-Bq1cMtpn.js",
  "./assets/seoul-Jhn7UhDE.webp",
  "./assets/shared-f3Tn5VdE.js",
  "./assets/sq-BV_-FP7T.js",
  "./assets/src-BhmRQ92X.js",
  "./assets/style-W0onk19o.css",
  "./assets/syntax-CGmPxLTF.js",
  "./assets/th-rN1l8MyH.js",
  "./assets/valle-de-angeles-BxOTzEvC.webp",
  "./assets/varanasi-D-p-TlCF.webp",
  "./config.json",
  "./icons/apple-touch-icon.png",
  "./icons/go-logo.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/icon.svg",
  "./index.html",
  "./manifest.webmanifest"
];
var ASSET_BASE = 'https://huggingface.co/datasets/GoLearn/language-store/resolve/24b7b982479578277329eb103245a65c08ff2794/';
var LANG_CHUNKS = {
  "albanian": [
    "./assets/lang-albanian-BE5vTq3L.js"
  ],
  "ar": [
    "./assets/lang-ar-3F3RZtp9.js"
  ],
  "arabic": [
    "./assets/lang-arabic-DskV609w.js"
  ],
  "aramaic": [
    "./assets/lang-aramaic-B5WkUau3.js"
  ],
  "de": [
    "./assets/lang-de-jOM7cf6Y.js"
  ],
  "el": [
    "./assets/lang-el-BdhrVLd3.js"
  ],
  "es": [
    "./assets/lang-es-CzuEg5bu.js"
  ],
  "fr": [
    "./assets/lang-fr-DdVvvkUT.js"
  ],
  "french": [
    "./assets/lang-french-CIGjcOcX.js",
    "./assets/lang-french-LVX0gXcx.js"
  ],
  "he": [
    "./assets/lang-he-C7uYUGOQ.js"
  ],
  "hebrew": [
    "./assets/lang-hebrew-Bsnip4qd.js",
    "./assets/lang-hebrew-apRjTzMX.js"
  ],
  "hi": [
    "./assets/lang-hi-CDKCAJTO.js"
  ],
  "hindi": [
    "./assets/lang-hindi-DyM6_O99.js"
  ],
  "ko": [
    "./assets/lang-ko-D8yN0xEf.js"
  ],
  "korean": [
    "./assets/lang-korean-C85yTfln.js"
  ],
  "la": [
    "./assets/lang-la-lck9Q_oz.js"
  ],
  "latin": [
    "./assets/lang-latin-BIDFCMcr.js",
    "./assets/lang-latin-BJ7z0hPp.js",
    "./assets/lang-latin-BVNDi284.js",
    "./assets/lang-latin-DuUtURpr.js"
  ],
  "nb": [
    "./assets/lang-nb-BmfglEZS.js"
  ],
  "nn": [
    "./assets/lang-nn-DDxmIypS.js"
  ],
  "norwegian": [
    "./assets/lang-norwegian-DJvV2uaO.js"
  ],
  "ru": [
    "./assets/lang-ru-CGeZA6qM.js"
  ],
  "sq": [
    "./assets/lang-sq-pKvuZqvs.js"
  ],
  "th": [
    "./assets/lang-th-PKk-XJpB.js"
  ],
  "thai": [
    "./assets/lang-thai-nIagJDQ-.js"
  ]
};

var SHELL_PREFIX = 'goreview-shell-';
var SHELL_CACHE = SHELL_PREFIX + BUILD_ID;
var DICT_CACHE = 'goreview-dict-v2'; // v1 -> v2 2026-11-27: dict/ru and dict/fr full shards became f-xx.json.gz, so a cached v1 manifest named files that are gone
var LEXICON_PREFIX = 'goreview-lexicon-';
var LEXICON_CACHE = LEXICON_PREFIX + BUILD_ID;
var LANG_PREFIX = 'goreview-lang-';
var LANG_CACHE = LANG_PREFIX + BUILD_ID;
// 400 until 2026-11-17: one cache serves every language, and it drops its oldest file first, however recently that file was read. The
// owner's Hindi recovery alone reads about 130 files, and German, Latin, Greek and Thai beside it overflowed 400, so the Hindi files
// were dropped and fetched again on every visit (some 130 requests over a phone's connection, any failure of which left the recovery
// incomplete). 3,000 files of about 40 KB is some 120 MB at most.
// The Great Library's pictures (assets/gl-<entry>-<hash>.webp). A picture's name is a hash of its content, so one cache serves every build
// and no activation deletes it; the oldest are dropped past the cap (the catalogue has about a hundred).
var ART_CACHE = 'goreview-library-art-v1';
var ART_FILE = /^assets\/gl-[a-z0-9-]+-[^/]+\.webp$/;
var ART_MAX_ENTRIES = 400;
var DICT_MAX_ENTRIES = 3000;
var DICT_MAX_BYTES = 3 * 1024 * 1024; // one shard larger than this is served but not kept

/** Paths of the Repository service. A request whose path from the scope root starts with one is never cached (nor is anything outside the scope). */
var SERVICE_PATH = /^\/?(sync|vocabulary|candidates|me|sessions|events|knowledge|units|enrolments|documents|corrections|reviews|writing|preferences|lookups|health|export)(\/|$)/;

var scopePath = new URL(self.registration.scope).pathname;

function relativePath(url) {
  return url.pathname.indexOf(scopePath) === 0 ? url.pathname.slice(scopePath.length) : null;
}

// Where the dictionary is read from when that is not this app's own folder (the build writes it here from config.json assetBaseUrl):
//   - a folder of the same origin outside the scope ("../": the dictionary tree beside the app), or
//   - a folder on ANOTHER origin, https only (the Language Store, since 2026-12-02: docs/ecosystem/LANGUAGE-STORE-COPY.md). Until then
//     another origin was passed by; with the dictionaries hosted there, passing it by would leave the app with no meanings offline.
// Null when the dictionary is inside the scope (the bundled editions).
var outsideAsset = (function () {
  try {
    var u = new URL(ASSET_BASE || './', self.registration.scope);
    var p = u.pathname.charAt(u.pathname.length - 1) === '/' ? u.pathname : u.pathname + '/';
    if (u.origin === self.location.origin) return p.indexOf(scopePath) === 0 ? null : { origin: u.origin, path: p };
    return u.protocol === 'https:' ? { origin: u.origin, path: p } : null;
  } catch (e) { return null; }
}());

/**
 * A dictionary file under the outside asset folder: a plain GET with no credential, of `<asset folder>dict/...`, on that folder's
 * own origin. Nothing else outside the scope is touched: not another path of that origin, not any other origin.
 */
function isOutsideDictionary(request, url) {
  if (outsideAsset === null) return false;
  if (request.headers && request.headers.get('Authorization')) return false;
  return url.origin === outsideAsset.origin && url.pathname.indexOf(outsideAsset.path + 'dict/') === 0;
}

/** The languages an earlier build's cache holds chunks of (their names are assets/lang-<language>-<hash>.js). */
function keptLanguages() {
  return caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf(LANG_PREFIX) === 0 && k !== LANG_CACHE; }).map(function (k) {
      return caches.open(k).then(function (cache) { return cache.keys(); });
    }));
  }).then(function (lists) {
    var ids = {};
    lists.forEach(function (list) {
      list.forEach(function (r) {
        var m = /\/assets\/lang-([a-z]+)-[^/]+\.js$/.exec(new URL(typeof r === 'string' ? r : r.url, self.registration.scope).pathname);
        if (m) ids[m[1]] = true;
      });
    });
    return Object.keys(ids);
  });
}

/** This build's chunks of those languages, fetched into its own cache. Never fails the install: a chunk that could not be fetched is fetched when the language is next used. */
function carryLanguages() {
  return keptLanguages().then(function (ids) {
    var files = [];
    ids.forEach(function (id) { (LANG_CHUNKS[id] || []).forEach(function (f) { files.push(f); }); });
    if (!files.length) return undefined;
    return caches.open(LANG_CACHE).then(function (cache) {
      return Promise.all(files.map(function (f) { return cache.add(new Request(f, { cache: 'reload' })).catch(function () { return undefined; }); }));
    });
  }).catch(function () { return undefined; });
}

function isServiceRequest(request, url) {
  if (request.headers && request.headers.get('Authorization')) return true;
  var rel = relativePath(url);
  // outside the scope is never this app's file; inside it, the path from the scope root is what is tested (an app hosted at /me/ is not the service)
  return rel === null || SERVICE_PATH.test(rel);
}

self.addEventListener('install', function (event) {
  // no skipWaiting here: an update waits until the learner taps "Update ready - reload"
  event.waitUntil(
    caches.open(SHELL_CACHE).then(function (cache) {
      return cache.addAll(PRECACHE.map(function (p) { return new Request(p, { cache: 'reload' }); }));
    }).then(carryLanguages)
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return (k.indexOf(SHELL_PREFIX) === 0 && k !== SHELL_CACHE) || (k.indexOf(LEXICON_PREFIX) === 0 && k !== LEXICON_CACHE) || (k.indexOf(LANG_PREFIX) === 0 && k !== LANG_CACHE) || (k.indexOf('goreview-dict-') === 0 && k !== DICT_CACHE);
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function cachedShell(request) {
  return caches.open(SHELL_CACHE).then(function (cache) { return cache.match(request, { ignoreSearch: true }); });
}

function navigationFallback() {
  return cachedShell('./index.html').then(function (r) { return r || cachedShell(scopePath + 'index.html'); });
}

// The kept copy answers at once and the network refreshes it for the next start (2026-11-09): the app waits for config.json before it
// shows anything, and a phone on a weak signal waited seconds for it on every launch. Only without a kept copy does the network answer.
function configFromCache(event, request) {
  var refresh = fetch(request).then(function (response) {
    if (response && response.ok) {
      var copy = response.clone();
      return caches.open(SHELL_CACHE).then(function (cache) { return cache.put(request, copy); }).then(function () { return response; });
    }
    return response;
  });
  return cachedShell(request).then(function (kept) {
    if (kept) {
      var quiet = refresh.catch(function () { return undefined; });
      if (event.waitUntil) event.waitUntil(quiet);
      return kept;
    }
    return refresh.catch(function () { return Response.error(); });
  });
}

function trim(cache) {
  return cache.keys().then(function (keys) {
    var extra = keys.length - DICT_MAX_ENTRIES;
    return Promise.all(keys.slice(0, Math.max(0, extra)).map(function (k) { return cache.delete(k); }));
  });
}

function dictOnDemand(request, cacheName) {
  return caches.open(cacheName || DICT_CACHE).then(function (cache) {
    return cache.match(request).then(function (hit) {
      if (hit) return hit;
      return fetch(request).then(function (response) {
        var size = Number(response.headers.get('content-length') || 0);
        if (response.ok && response.status === 200 && (!size || size <= DICT_MAX_BYTES)) {
          cache.put(request, response.clone()).then(function () { return trim(cache); });
        }
        return response;
      });
    });
  });
}

/** A picture of the Great Library: the precached one (its head, which the home's tile also wears) from the shell, any other kept once it has been shown. */
function artOnDemand(request) {
  return cachedShell(request).then(function (shell) {
    if (shell) return shell;
    return caches.open(ART_CACHE).then(function (cache) {
      return cache.match(request).then(function (hit) {
        if (hit) return hit;
        return fetch(request).then(function (response) {
          if (response.ok && response.status === 200) {
            cache.put(request, response.clone()).then(function () { return cache.keys(); }).then(function (keys) {
              return Promise.all(keys.slice(0, Math.max(0, keys.length - ART_MAX_ENTRIES)).map(function (k) { return cache.delete(k); }));
            });
          }
          return response;
        });
      });
    });
  });
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url);
  if (isOutsideDictionary(request, url)) { event.respondWith(dictOnDemand(request)); return; } // the dictionary outside the app: beside it, or the Language Store
  if (url.origin !== self.location.origin) return;       // any other request to another origin (the service, a speech proxy): the network, untouched
  if (isServiceRequest(request, url)) return;            // never cached, never answered from a cache
  var rel = relativePath(url);
  if (rel === null) return;                              // outside this app's scope

  if (request.mode === 'navigate') {
    event.respondWith(navigationFallback().then(function (r) { return r || fetch(request); }));
    return;
  }
  if (rel === 'config.json') { event.respondWith(configFromCache(event, request)); return; }
  if (rel.indexOf('dict/') === 0) { event.respondWith(dictOnDemand(request)); return; }
  if (rel.indexOf('lexicon/') === 0) { event.respondWith(dictOnDemand(request, LEXICON_CACHE)); return; }
  if (/^assets\/lang-[a-z]+-[^/]+\.js$/.test(rel)) { event.respondWith(dictOnDemand(request, LANG_CACHE)); return; }
  if (ART_FILE.test(rel)) { event.respondWith(artOnDemand(request)); return; }
  event.respondWith(cachedShell(request).then(function (r) { return r || fetch(request); }));
});
