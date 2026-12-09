/**
 * An author edition's corpus on disk (Node only: the build, the tests and the measuring script; the app never imports this). The corpus is
 * the output of the owner's text pipeline and is NOT part of this repository: the build reads it from the folder named by the edition's
 * environment variable (`BIBLIA_AUGUSTINUS_CORPUS`), or, when that is unset, from the edition's fallback beside the repository
 * (`../augustinus/corpus`). A missing folder or file stops the build with a message that says where it looked.
 *
 * Layout read: `<corpus>/<work id>/work.json` and the `book-NN.json` files it lists.
 */
import fs from 'node:fs';
import path from 'node:path';
import { segmentLatinSentences } from '../../src/adapters/latin/orthography';
import type { AuthorLang } from './src/canon';
import { buildAuthorText, type AuthorInput, type AuthorText, type CorpusBook, type CorpusWork, type Segmenter } from './src/author';
import type { AuthorCorpus } from './src/edition';

/** The sentence segmenter of each author language: the analyser's own (`laAdapter.segmentSentences` is this function), imported without the analyser's word lists. */
export const SEGMENTERS: Record<AuthorLang, Segmenter> = { la: segmentLatinSentences };

/** Where the corpus of an author edition is: the folder its environment variable names, else its fallback relative to the repository root. */
export function corpusDir(author: AuthorCorpus, repoRoot: string, env: Record<string, string | undefined> = process.env): string {
  const named = env[author.corpus.env];
  return named ? path.resolve(repoRoot, named) : path.resolve(repoRoot, author.corpus.fallback);
}

const readJson = (file: string): unknown => {
  let text: string;
  try { text = fs.readFileSync(file, 'utf8'); } catch { throw new Error(`the corpus file ${file} is missing`); }
  try { return JSON.parse(text.replace(/^﻿/, '')); } catch (e) { throw new Error(`the corpus file ${file} is not JSON (${e instanceof Error ? e.message : String(e)})`); }
};

/** The files of every work of the edition, as the corpus has them. Throws, naming the folder and the variable, when the corpus is not there. */
export function readAuthorCorpus(author: AuthorCorpus, dir: string): Map<string, AuthorInput> {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    throw new Error(`The corpus of this edition was not found at ${dir}. It is not part of this repository: set ${author.corpus.env} to the folder that holds ${author.works.map((w) => `${w.id}/work.json`).join(' and ')} (by default ${author.corpus.fallback}, beside the repository).`);
  }
  const out = new Map<string, AuthorInput>();
  for (const w of author.works) {
    const folder = path.join(dir, w.id);
    const work = readJson(path.join(folder, 'work.json')) as CorpusWork;
    if (!work || typeof work !== 'object' || !Array.isArray(work.books) || !work.source) throw new Error(`${path.join(folder, 'work.json')} is not a work file of the corpus`);
    const books = work.books.map((b) => {
      if (typeof b.file !== 'string' || !/^[\w.-]+\.json$/.test(b.file)) throw new Error(`${path.join(folder, 'work.json')} names a book file “${String(b.file)}”`);
      return readJson(path.join(folder, b.file)) as CorpusBook;
    });
    out.set(w.id, { work, books });
  }
  return out;
}

/** The edition's text as Biblia reads it, from the corpus on disk (`excerpt`: the tests' fixture, which holds only the opening of each work). */
export function loadAuthorText(author: AuthorCorpus, dir: string, opts: { excerpt?: boolean } = {}): AuthorText {
  return buildAuthorText(author.works, author.lang, readAuthorCorpus(author, dir), SEGMENTERS[author.lang], { ...opts, ...(author.supplementMarks ? { supplementMarks: author.supplementMarks } : {}) });
}
