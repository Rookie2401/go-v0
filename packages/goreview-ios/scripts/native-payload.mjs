import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const NATIVE_PAYLOAD_MANIFEST = 'goreview-native-payload-manifest.json';
export const PARENT_SOURCE_MANIFEST = 'goreview-release-manifest.json';
const sha256 = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const relative = (value) => value.split(path.sep).join('/');
const PINNED_REFERENCE_BASE = /^https:\/\/huggingface\.co\/datasets\/GoLearn\/language-store\/resolve\/[a-f0-9]{40}\/$/i;

function assertThinReferencePayload(payloadDir, files) {
  const bulk = files.filter(({ path: file }) => /^(?:dict|lexicon)\//.test(file) || /^biblia\/(?:data|lexicon)\//.test(file));
  if (bulk.length) throw new Error(`A native GoReview payload cannot embed bulk reference data: ${bulk.slice(0, 5).map((file) => file.path).join(', ')}`);
  // the Great Library's pictures are read from their hosted copies; only the one a tile of the home wears (gl-moses) is carried
  const pictures = files.filter(({ path: file }) => /^assets\/gl-(?!moses-)[a-z0-9-]+-[^/]+\.webp$/.test(file));
  if (pictures.length) throw new Error(`A native GoReview payload cannot embed the Great Library's pictures: ${pictures.slice(0, 5).map((file) => file.path).join(', ')}`);
  const config = JSON.parse(fs.readFileSync(path.join(payloadDir, 'config.json'), 'utf8'));
  if (typeof config.referenceDataBaseUrl !== 'string' || !PINNED_REFERENCE_BASE.test(config.referenceDataBaseUrl)
    || config.assetBaseUrl !== config.referenceDataBaseUrl) {
    throw new Error('A thin native payload requires matching assetBaseUrl and referenceDataBaseUrl values pinned to the Language Store.');
  }
  if (config.bibliaUrl !== './biblia/index.html') throw new Error('A thin native payload must retain the bundled Biblia reader shell.');
  const bibleRuntime = files.filter(({ path: file }) => /^biblia\/assets\/[^/]+\.js$/.test(file));
  if (!bibleRuntime.length || !bibleRuntime.some(({ path: file }) => fs.readFileSync(path.join(payloadDir, file), 'utf8').includes(config.referenceDataBaseUrl))) {
    throw new Error('The native Biblia shell is not configured to fetch from the same pinned Language Store.');
  }
}

/** CLI flags, never inherited environment defaults, choose the native preparation mode. */
export function resolveNativeBuildMode(args) {
  if (args.some((arg) => !['--release', '--developer'].includes(arg)) || (args.includes('--release') && args.includes('--developer'))) {
    throw new Error('Choose exactly one native preparation mode: --developer or --release.');
  }
  return args.includes('--release') ? 'release' : 'developer';
}

/** Apply the deterministic native-only config and PWA transforms after the parent web build is verified. */
export function transformNativeWebPayload(payloadDir, options = {}) {
  const configPath = path.join(payloadDir, 'config.json');
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  if (options.serviceUrl) config.serviceUrl = options.serviceUrl;
  if (options.referenceDataBaseUrl) {
    if (!PINNED_REFERENCE_BASE.test(options.referenceDataBaseUrl)) throw new Error('Native reference assets must use an immutable pinned Language Store URL.');
    config.assetBaseUrl = options.referenceDataBaseUrl;
    config.referenceDataBaseUrl = options.referenceDataBaseUrl;
  }
  config.bibliaUrl = options.bibliaUrl ?? './biblia/index.html';
  fs.writeFileSync(configPath, json(config));

  const htmlPath = path.join(payloadDir, 'index.html');
  let html = fs.readFileSync(htmlPath, 'utf8');
  html = html.replace(/<script>\s*[\s\S]*?serviceWorker\.register\(['"]\.\/sw\.js['"]\)[\s\S]*?<\/script>\s*/i, '');
  html = html.replace(/<link\s+rel="manifest"[^>]*>\s*/i, '');
  html = html.replace(/<meta\s+name="(?:apple-mobile-web-app-capable|mobile-web-app-capable|apple-mobile-web-app-status-bar-style|apple-mobile-web-app-title)"[^>]*>\s*/gi, '');
  html = html.replace(/<link\s+rel="apple-touch-icon"[^>]*>\s*/gi, '');
  fs.writeFileSync(htmlPath, html);
  fs.rmSync(path.join(payloadDir, 'sw.js'), { force: true });
  fs.rmSync(path.join(payloadDir, 'manifest.webmanifest'), { force: true });
  return [
    'Build and add the Biblia reader shell; fetch scripture and indexes from the immutable Language Store when needed.',
    'Set the bundled Repository URL for the selected build mode and add the Biblia home link.',
    'Remove browser PWA registration, manifest, worker, and browser-only metadata.',
  ];
}

function payloadFiles(root) {
  const files = [];
  const visit = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error(`Refusing a symlink in the native web payload: ${relative(path.relative(root, full))}`);
      if (entry.isDirectory()) visit(full);
      // Paths are recorded in NFC: the macOS build host can hand back decomposed names (Russian lexicon shards such as
      // "й.json.gz" become и + U+0306), which would otherwise fail a payload staged on Windows. The file is read by its real name.
      else if (entry.isFile() && entry.name !== NATIVE_PAYLOAD_MANIFEST) files.push({ path: relative(path.relative(root, full)).normalize('NFC'), full });
    }
  };
  visit(root);
  const seen = new Set();
  for (const file of files) {
    if (seen.has(file.path)) throw new Error(`Two native payload files share one normalized name: ${file.path}`);
    seen.add(file.path);
  }
  return files
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    .map((file) => ({ path: file.path, sha256: sha256(fs.readFileSync(file.full)) }));
}

/** Verify Capacitor copied the prepared payload byte-for-byte, then bind its empty Cordova compatibility shims. */
export function finalizeCapacitorPayload(sourceDir, nativeDir, options = {}) {
  const sourceManifest = verifyNativePayloadManifest(sourceDir, { requireRelease: options.requireRelease });
  const sourceFiles = sourceManifest.payloadFiles;
  const nativeFiles = payloadFiles(nativeDir);
  const nativeByPath = new Map(nativeFiles.map((file) => [file.path, file]));
  const sourceByPath = new Map(sourceFiles.map((file) => [file.path, file]));
  const missingOrChanged = sourceFiles.filter((file) => nativeByPath.get(file.path)?.sha256 !== file.sha256);
  const unexpected = nativeFiles.filter((file) => !sourceByPath.has(file.path));
  const generatedShims = ['cordova.js', 'cordova_plugins.js'];
  const validShims = unexpected.length === generatedShims.length
    && generatedShims.every((name) => unexpected.some((file) => file.path === name && file.sha256 === sha256(Buffer.alloc(0))));
  if (missingOrChanged.length || !validShims) {
    throw new Error('Capacitor sync changed the prepared web payload or added unexpected files; native payload was not finalized.');
  }
  const transformations = [
    ...(sourceManifest.transformations ?? []),
    'Capacitor sync adds empty cordova.js and cordova_plugins.js compatibility shims; both are included in the native payload hashes.',
  ];
  const manifest = createNativePayloadManifest(nativeDir, {
    mode: sourceManifest.buildMode,
    transformations,
  });
  verifyNativePayloadManifest(nativeDir, { requireRelease: options.requireRelease });
  return manifest;
}

function parentProof(root, manifestName = PARENT_SOURCE_MANIFEST) {
  const manifestPath = path.join(root, manifestName);
  const bytes = fs.readFileSync(manifestPath);
  const manifest = JSON.parse(bytes.toString('utf8'));
  if (manifest.schemaVersion !== 1 || manifest.product !== 'GoReview' || manifest.artifactKind !== 'embedded-web') {
    throw new Error('The native payload needs a supported GoReview source build manifest.');
  }
  if (sha256(json(manifest.sourceFiles)) !== manifest.sourceManifestSha256) throw new Error('The parent source manifest hash is invalid.');
  if (sha256(json(manifest.artifactFiles)) !== manifest.artifactManifestSha256) throw new Error('The parent artifact manifest hash is invalid.');
  if (manifest.compiledDependencyManifestSha256 && sha256(json(manifest.compiledDependencyFiles ?? [])) !== manifest.compiledDependencyManifestSha256) {
    throw new Error('The parent compiled-dependency manifest hash is invalid.');
  }
  return {
    manifestPath: relative(manifestName),
    manifestFileSha256: sha256(bytes),
    sourceManifestSha256: manifest.sourceManifestSha256,
    artifactManifestSha256: manifest.artifactManifestSha256,
    git: manifest.git,
    requiredCapabilities: manifest.requiredCapabilities,
    compiledSourceModules: manifest.compiledSourceModules,
    compiledDependencyFiles: manifest.compiledDependencyFiles ?? [],
    ...(manifest.compiledDependencyManifestSha256 ? { compiledDependencyManifestSha256: manifest.compiledDependencyManifestSha256 } : {}),
    releaseEligible: manifest.releaseEligible === true,
    buildMode: manifest.buildMode,
    referenceAssets: manifest.referenceAssets ?? 'local',
  };
}

/** Link the verified GoReview web build to its final transformed native payload. */
export function createNativePayloadManifest(payloadDir, options = {}) {
  const mode = options.mode;
  if (mode !== 'release' && mode !== 'developer') throw new Error('Native payload mode must be release or developer.');
  const parentBuild = parentProof(payloadDir, options.parentManifestName ?? PARENT_SOURCE_MANIFEST);
  if (mode === 'release' && (!parentBuild.releaseEligible || parentBuild.buildMode !== 'release' || parentBuild.git?.dirty)) {
    throw new Error('A release native payload requires a clean, release-eligible GoReview parent build.');
  }
  const files = payloadFiles(payloadDir);
  if (parentBuild.referenceAssets !== 'remote') throw new Error('A native GoReview payload requires a build configured for remote reference assets.');
  assertThinReferencePayload(payloadDir, files);
  const manifest = {
    schemaVersion: 1,
    product: 'GoReview',
    artifactKind: 'native-embedded-web-payload',
    buildMode: mode,
    releaseEligible: mode === 'release' && parentBuild.releaseEligible,
    parentBuild,
    transformations: options.transformations ?? [],
    payloadManifestSha256: sha256(json(files)),
    payloadFiles: files,
  };
  fs.writeFileSync(path.join(payloadDir, NATIVE_PAYLOAD_MANIFEST), json(manifest));
  return manifest;
}

export function verifyNativePayloadManifest(payloadDir, options = {}) {
  const manifestPath = path.join(payloadDir, NATIVE_PAYLOAD_MANIFEST);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.schemaVersion !== 1 || manifest.product !== 'GoReview' || manifest.artifactKind !== 'native-embedded-web-payload') {
    throw new Error('Unsupported native GoReview payload manifest.');
  }
  if (manifest.releaseEligible && (manifest.buildMode !== 'release' || !manifest.parentBuild?.releaseEligible || manifest.parentBuild?.git?.dirty)) {
    throw new Error('Native payload release eligibility contradicts the parent source state.');
  }
  if (options.requireRelease && !manifest.releaseEligible) throw new Error('Native payload is development-only and is not release-eligible.');
  if (manifest.parentBuild?.referenceAssets !== 'remote') throw new Error('A native GoReview payload requires a build configured for remote reference assets.');
  assertThinReferencePayload(payloadDir, payloadFiles(payloadDir));
  const actualParent = parentProof(payloadDir, manifest.parentBuild?.manifestPath ?? PARENT_SOURCE_MANIFEST);
  if (json(actualParent) !== json(manifest.parentBuild)) throw new Error('Native payload no longer matches its linked GoReview source build.');
  const actualFiles = payloadFiles(payloadDir);
  if (manifest.payloadManifestSha256 !== sha256(json(manifest.payloadFiles)) || json(actualFiles) !== json(manifest.payloadFiles)) {
    throw new Error('Native web payload integrity check failed.');
  }
  return manifest;
}
