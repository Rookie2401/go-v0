// Which files of the repository hold a language's grammar, and the verbatim copy of them into the Language Store
// (grammar/<lang>/source/). Shared by the snapshot (scripts/store-grammar-snapshot.mts) and the data export (scripts/store-grammar.mts).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PACKS } from '../../packages/language-packs/src';

export const ROOT = path.resolve(import.meta.dirname, '..', '..');

/** The analyser folder of each language under src/adapters/. */
export const ADAPTER_FOLDER: Readonly<Record<string, string>> = {
  sq: 'albanian', es: 'spanish', de: 'german', hi: 'hindi', th: 'thai', nb: 'norwegian', nn: 'norwegian', la: 'latin',
  he: 'hebrew', el: 'greek', arc: 'aramaic', ru: 'russian', fr: 'french', ko: 'korean', ar: 'arabic',
};
export const LANGS: readonly string[] = Object.keys(ADAPTER_FOLDER).sort();

/** Files beyond the pattern below that hold a language's tables. */
const EXTRA: Readonly<Record<string, readonly string[]>> = {
  el: ['packages/language-packs/src/alphabet-sprint/words/el-classical.ts'],
  he: ['packages/language-packs/src/alphabet-sprint/profiles/hebrew-script.ts'],
  arc: ['packages/language-packs/src/alphabet-sprint/profiles/hebrew-script.ts'],
  nb: ['packages/language-packs/src/alphabet-sprint/profiles/norwegian.ts'],
  nn: ['packages/language-packs/src/alphabet-sprint/profiles/norwegian.ts'],
  ko: ['src/dict/korean.ts', 'packages/language-packs/src/alphabet-sprint/letters-ko.ts'],
  th: ['packages/language-packs/src/alphabet-sprint/letters-thhi.ts'],
  hi: ['packages/language-packs/src/alphabet-sprint/letters-thhi.ts'],
  es: ['src/dict/compare-es.ts'],
};

/**
 * Files of an analyser's folder that are NOT copied, each with its reason (written into SOURCE.json).
 *   - Aramaic seed.ts lists every Aramaic word of Scripture in verse order with its reference: it is the running text. Its
 *     grammar (each lemma with its attested forms) is in the data export; the text itself is left for the owner to decide.
 *   - Arabic generated/deck-limits.ts is a list of analysis results from test sweeps, not a grammar table.
 */
export const LEFT_OUT: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  arc: { 'src/adapters/aramaic/seed.ts': 'every Aramaic word of Scripture in verse order with its reference (the running text); its lemmas and attested forms are in the data export' },
  ar: { 'src/adapters/arabic/generated/deck-limits.ts': 'analysis results from test sweeps, not a grammar table' },
};

export const posix = (p: string): string => p.split(path.sep).join('/');
export const sha256 = (data: Buffer | string): string => crypto.createHash('sha256').update(data).digest('hex');

export function listFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.isFile()) out.push(posix(path.relative(dir, full)));
    }
  };
  walk(dir);
  return out;
}

/**
 * Every file of the repository that holds the language's grammar: the analyser's folder and entry file, the pack's own files
 * (its statement of the language and its grammar tables), and the script tables (letters, practice words, the tutorial).
 * `more` adds what a provider names. A path that does not exist is left out, except one named in `more`, which is an error.
 */
export function sourcesFor(lang: string, more: readonly string[] = []): string[] {
  const folder = ADAPTER_FOLDER[lang];
  if (!folder) throw new Error(`${lang}: no analyser folder is recorded`);
  const lp = 'packages/language-packs/src';
  const candidates = [
    `src/adapters/${folder}`, `src/adapters/${lang}.ts`,
    `${lp}/packs/${lang}.ts`, `${lp}/packs/${lang}-grammar.ts`,
    `${lp}/alphabet-sprint/words/${lang}.ts`, `${lp}/alphabet-sprint/profiles/${lang}.ts`,
    `${lp}/tutorial/${lang}.ts`,
    ...(EXTRA[lang] ?? []),
  ];
  const out = new Set<string>();
  const add = (rel: string, required: boolean): void => {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) { if (required) throw new Error(`${lang}: the source ${rel} does not exist`); return; }
    if (fs.statSync(full).isDirectory()) for (const f of listFiles(full)) out.add(posix(path.join(rel, f)));
    else out.add(posix(rel));
  };
  for (const c of candidates) add(c, false);
  for (const m of more) add(m, true);
  return [...out].sort();
}

/** Copies the files, unchanged, to <dir>/source/<their path in the repository> and writes source/SOURCE.json. */
export function writeSource(lang: string, dir: string, commit: string, more: readonly string[] = []): Array<{ path: string; bytes: number; sha256: string }> {
  const dest = path.join(dir, 'source');
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  const leftOut = LEFT_OUT[lang] ?? {};
  const files = sourcesFor(lang, more).filter((rel) => !(rel in leftOut)).map((rel) => {
    const data = fs.readFileSync(path.join(ROOT, rel));
    const to = path.join(dest, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, data);
    return { path: rel, bytes: data.length, sha256: sha256(data) };
  });
  fs.writeFileSync(path.join(dest, 'SOURCE.json'), JSON.stringify({ repository: 'Rookie2401/go-v0', commit, files, ...(Object.keys(leftOut).length ? { leftOut } : {}) }, null, 2) + '\n');
  return files;
}

/** RIGHTS.md: what the pack's own manifest states (provenance, licences), then any lines a provider adds. Nothing is invented here. */
/**
 * The licence of the project's own work. The repository has no licence file, so nobody has been granted a licence to the
 * hand-written tables, and publishing them in a dataset whose card names CC BY-SA 4.0 must not grant one: only the owner can.
 * Every RIGHTS.md, grammar/README.md, catalogue.json and each data file carries this.
 */
export const OWN_WORK_LICENCE = "The parts of this folder that are the project's own work (the word lists, rules and tutorials that the rights lines call owner-authored, hand-written or the project's own, as files under source/ and as data written out from them) are copied from the public repository Rookie2401/go-v0 for reading and checking. They are NOT offered under this dataset's CC BY-SA 4.0 licence or under any other licence: all rights stay with the owner until the owner states a licence.";
export const OTHERS_LICENCE = 'Data taken from others keeps the licence that RIGHTS.md and grammar/THIRD-PARTY-NOTICES.md name for it.';
/** The short form, for a field of a data file. */
export const LICENCE_FIELD = "See RIGHTS.md. The project's own work in this file is published for reading and checking only, under no licence (not this dataset's CC BY-SA 4.0): all rights stay with the owner until the owner states a licence. Data taken from others keeps the licence RIGHTS.md names for it.";

export function writeRights(lang: string, dir: string, commit: string, providerLines: readonly string[] = []): void {
  const manifest = PACKS[lang];
  const lines = [`# Grammar tables: ${manifest?.identity.name ?? lang}`, '', '## Licence', '', OWN_WORK_LICENCE, '', OTHERS_LICENCE, ''];
  if (providerLines.length) lines.push('## Where the data comes from', '');
  if (providerLines.length) lines.push(...providerLines, '');
  if (manifest) {
    lines.push('## What the language pack states', '');
    lines.push(`Hand word list: ${manifest.lexical.handLexicon.ref}. Licence: ${manifest.lexical.handLexicon.licence}. Review: ${manifest.lexical.handLexicon.reviewStatus}.`, '');
    if (manifest.rights.provenance.length) lines.push('Provenance:', '', ...manifest.rights.provenance.map((p) => `- ${p}`), '');
    if (manifest.rights.licences.length) lines.push('Licences:', '', ...manifest.rights.licences.map((l) => `- ${l.resource}: ${l.licence}${l.notice ? ` (${l.notice})` : ''}`), '');
    lines.push(`Review status of the pack: ${manifest.rights.reviewStatus}.`, '');
  } else lines.push('No language pack states the rights of this data; see THIRD-PARTY-NOTICES.md.', '');
  lines.push(`The project's full notice is grammar/THIRD-PARTY-NOTICES.md (a copy of THIRD-PARTY-NOTICES.md at the same commit).`, '');
  lines.push(`Copied from the analyser's own files in Rookie2401/go-v0 at commit ${commit}. The files under source/ are those files, unchanged.`, '');
  fs.writeFileSync(path.join(dir, 'RIGHTS.md'), lines.join('\n'));
}

/** grammar/checksums/<lang>.sha256: every file of the language's folder. */
export function writeChecksums(lang: string, out: string): void {
  const dir = path.join(out, 'grammar', lang);
  const sums = listFiles(dir).map((f) => `${sha256(fs.readFileSync(path.join(dir, f)))}  grammar/${lang}/${f}`);
  fs.mkdirSync(path.join(out, 'grammar', 'checksums'), { recursive: true });
  fs.writeFileSync(path.join(out, 'grammar', 'checksums', `${lang}.sha256`), sums.join('\n') + '\n');
}

/** grammar/catalogue.json: one entry per language folder, read back from its own files; `data` is null until the data export has run for it. */
export function writeCatalogue(out: string): string[] {
  const base = path.join(out, 'grammar');
  const languages: Record<string, unknown> = {};
  for (const lang of fs.readdirSync(base).sort()) {
    const src = path.join(base, lang, 'source', 'SOURCE.json');
    if (!fs.existsSync(src)) continue;
    const s = JSON.parse(fs.readFileSync(src, 'utf8')) as { commit: string; files: Array<{ bytes: number }> };
    const files = listFiles(path.join(base, lang));
    const entry: Record<string, unknown> = {
      name: PACKS[lang]?.identity.name ?? lang,
      commit: s.commit,
      files: files.length,
      bytes: files.reduce((n, f) => n + fs.statSync(path.join(base, lang, f)).size, 0),
      source: { files: s.files.length, bytes: s.files.reduce((n, f) => n + f.bytes, 0) },
      data: null,
    };
    const inv = path.join(base, lang, 'inventory.json');
    if (fs.existsSync(inv)) {
      const i = JSON.parse(fs.readFileSync(inv, 'utf8')) as { rows: number; analyser: { version: string }; partsOfSpeech: Record<string, { cells: number }> };
      const v = JSON.parse(fs.readFileSync(path.join(base, lang, 'verify.json'), 'utf8')) as { formsChecked: number; agreePercent: number | null; mismatches: number; closedClasses: { forms: number } };
      entry.data = {
        analyser: i.analyser.version, rows: i.rows,
        generatedForms: Object.values(i.partsOfSpeech).reduce((a, b) => a + b.cells, 0), closedClassForms: v.closedClasses.forms,
        formsChecked: v.formsChecked, agreePercent: v.agreePercent, mismatches: v.mismatches,
      };
    }
    languages[lang] = entry;
  }
  const notices = path.join(ROOT, 'THIRD-PARTY-NOTICES.md');
  if (fs.existsSync(notices)) fs.copyFileSync(notices, path.join(base, 'THIRD-PARTY-NOTICES.md'));
  fs.writeFileSync(path.join(base, 'catalogue.json'), JSON.stringify({
    schema: 1,
    name: 'GoLearn Language Store: grammar tables',
    licence: { ownWork: OWN_WORK_LICENCE, others: OTHERS_LICENCE },
    note: 'What each analyser holds in code. source/ is the analyser\'s own files, unchanged. Where `data` is not null the tables are also written out as data: word lists with their classes and every generated form, closed classes, and a check of the forms against the analyser. The applications do not read this folder; dict/ and lexicon/ are what they read.',
    languages,
  }, null, 2) + '\n');
  return Object.keys(languages);
}
