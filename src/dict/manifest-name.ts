/**
 * The Chrome Web Store refuses a package with more than one file named `manifest.json`. The extension builds therefore ship every DATA index
 * (a dictionary's, forms', full's, reverse's and each lexicon set's `manifest.json`) as `index-manifest.json` (no leading underscore: Chrome reserves
 * those names). The hosted sites (GitHub Pages, a Repository or dictionary host) keep `manifest.json`.
 *
 * The decision is made from the URL being fetched, never from a global: one build reads both its own files and hosted ones.
 * A URL is "the extension's own" when it is not http(s) (a `chrome-extension://` address, or a relative path inside the extension). Only in an
 * extension build (the Vite define `__GOLEARN_EXTENSION_BUILD__`) is anything rewritten. Names kept on the device (storage keys, file ids) are unchanged.
 */
export const EXTENSION_INDEX_MANIFEST = 'index-manifest.json';

declare const __GOLEARN_EXTENSION_BUILD__: boolean | undefined;
const BUILT_FOR_EXTENSION = typeof __GOLEARN_EXTENSION_BUILD__ !== 'undefined' && __GOLEARN_EXTENSION_BUILD__ === true;

const HOSTED = /^https?:/i;

/**
 * The address to fetch for a data index: `…/manifest.json` becomes `…/index-manifest.json` when it is the extension's own file (and this is an extension build).
 * `ownFile` says the URL is the package's own although it is http (the content-script harness serves `dist/` over http); never set for a configured or hosted address.
 */
export function dataManifestUrl(url: string, extensionBuild: boolean = BUILT_FOR_EXTENSION, ownFile = false): string {
  if (!extensionBuild || (!ownFile && HOSTED.test(url))) return url;
  // the extension's own root manifest (chrome-extension://<id>/manifest.json, or a bare manifest.json) is the extension manifest, never a data index
  const rest = url.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, '').replace(/^\.?\//, '');
  if (!/^[^?#]*\/manifest\.json(?=[?#]|$)/.test(rest)) return url;
  return url.replace(/(^|\/)manifest\.json(?=[?#]|$)/, `$1${EXTENSION_INDEX_MANIFEST}`);
}

/** A `fetch` that asks for the extension's own data indexes by their packaged name; every other request goes through unchanged. */
export function withDataManifestNames(inner: typeof fetch, extensionBuild: boolean = BUILT_FOR_EXTENSION): typeof fetch {
  if (!extensionBuild) return inner;
  return ((input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string') return inner(dataManifestUrl(input, true), init);
    if (input instanceof URL) { const next = dataManifestUrl(input.href, true); return inner(next === input.href ? input : next, init); }
    return inner(input, init);
  }) as typeof fetch;
}
