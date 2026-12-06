// @vitest-environment jsdom
/**
 * Reader-level Aramaic identity regression. The canonical word controls and the recording path are exercised
 * against a committed excerpt of Biblia's edition data and source morphology, so it also runs in a clean checkout.
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createBibliaApp, type BibliaApp } from '../../packages/biblia/src/app';
import { hebrewNumeral } from '../../packages/biblia/src/canon';
import { HINDI_EDITION } from '../../packages/biblia/src/edition';
import { consonantal } from '../../src/adapters/hebrew/text';
import type { DataSource } from '../../packages/biblia/src/data';
import { apiRecorder, type Recorder } from '../../packages/biblia/src/repo';
import type { Enrolment } from '../../packages/repository-contract/src';
import type { RepositoryApi } from '../../packages/repository-service/src/api';
import type { GoEvent } from '../../packages/repository-contract/src';
import { formUnitId } from '../../packages/biblia/src/levels';
import { registerAllAnalysers } from '../support/analysers';
import { setBody, stubLayout } from '../extension/dom';

const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'aramaic-boundaries.json'), 'utf8')) as {
  canon: unknown[]; heBooks: Record<string, unknown>; hiCanon: unknown[]; hiBooks: Record<string, unknown>;
};
const localSource: DataSource = {
  async fetchJson(path) {
    if (path === 'data/canon.json') return fixture.canon;
    if (path === 'data/hi/canon.json') return fixture.hiCanon;
    const he = /^data\/he\/([A-Za-z]+)\.json$/.exec(path);
    if (he && fixture.heBooks[he[1]!]) return fixture.heBooks[he[1]!];
    const hi = /^data\/hi\/([A-Za-z]+)\.json$/.exec(path);
    if (hi && fixture.hiBooks[hi[1]!]) return fixture.hiBooks[hi[1]!];
    throw new Error(`no fixture for ${path}`);
  },
  async fetchBytes(path) { throw new Error(`no fixture bytes for ${path}`); },
};
function memoryRepository(): { recorder: Recorder & { identities: Array<[string, string]>; events: GoEvent[] }; events: GoEvent[]; identities: Array<[string, string]>; enrolments: Enrolment[]; created: Array<Record<string, unknown>> } {
  const events: GoEvent[] = [];
  const identities: Array<[string, string]> = [];
  const heEnrollment: Enrolment = { learnerId: 'test-learner', enrolmentId: 'enr:he:he-bib', languageId: 'he', varietyId: 'he-bib', scriptId: 'Hebr', packId: 'pack:he', packVersion: '1', goals: [], startedAt: '2026-12-06T00:00:00Z' };
  const enrolments: Enrolment[] = [heEnrollment];
  const created: Array<Record<string, unknown>> = [];
  const api = {
    async listEnrolments() { return { ok: true as const, status: 200, data: { enrolments: [...enrolments] } }; },
    async enrol(input: Record<string, unknown>) {
      created.push(input);
      const e: Enrolment = { learnerId: 'test-learner', enrolmentId: `enr:${String(input.languageId)}:${String(input.varietyId ?? '')}`, languageId: String(input.languageId), ...(input.varietyId ? { varietyId: String(input.varietyId) } : {}), scriptId: String(input.scriptId), packId: String(input.packId), packVersion: String(input.packVersion), goals: input.goals as Enrolment['goals'], startedAt: '2026-12-06T00:00:00Z' };
      enrolments.push(e);
      return { ok: true as const, status: 201, data: { enrolment: e } };
    },
    async appendEvents(batch: GoEvent[]) { events.push(...batch); return { ok: true as const, status: 200, data: { outcomes: [], stored: batch.length, duplicates: 0, head: events.length, projected: true } }; },
  } as unknown as RepositoryApi;
  const base = apiRecorder(api, async () => ({ learnerId: 'test-learner', deviceId: 'test-device' }));
  const recorder = { ...base, events, identities, async identity(lang: Parameters<Recorder['identity']>[0], varietyId: string) {
    identities.push([lang, varietyId]);
    return base.identity(lang, varietyId);
  } };
  return { recorder, events, identities, enrolments, created };
}

const ready = async (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 30));
let restore: () => void;
let app: BibliaApp | undefined;
beforeAll(() => registerAllAnalysers());
beforeEach(() => {
  restore = stubLayout(); setBody('<div id="app"></div>'); window.location.hash = '';
  window.scrollTo = () => undefined;
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 });
});
afterEach(() => { app?.destroy(); app = undefined; restore(); });

describe('Biblia reader Aramaic word identity', () => {
  it('taps the actual Aramaic tokens in canonical boundary verses, records arc / arc-bib through the card, and keeps Hebrew controls', async () => {
    const repository = memoryRepository();
    const recorder = repository.recorder;
    window.scrollTo = () => undefined;
    app = await createBibliaApp({ win: window, doc: document, source: localSource, recorder, now: () => new Date('2026-12-06T12:00:00Z') });

    // The token indices in Daniel 2:4 are deliberately split: the opening clause is Hebrew and the quoted reply is Aramaic.
    const chapters: Array<{ book: string; chapter: number; verses: Array<{ n: number; he?: number; arc?: number }> }> = [
      { book: 'Dan', chapter: 2, verses: [{ n: 3, he: 0 }, { n: 4, he: 0, arc: 4 }, { n: 5, arc: 0 }, { n: 23, arc: 0 }] },
      { book: 'Dan', chapter: 7, verses: [{ n: 28, arc: 0 }] },
      { book: 'Dan', chapter: 8, verses: [{ n: 1, he: 0 }] },
      { book: 'Ezra', chapter: 4, verses: [{ n: 7, he: 0 }, { n: 8, arc: 0 }] },
      { book: 'Ezra', chapter: 6, verses: [{ n: 18, arc: 0 }, { n: 19, he: 0 }] },
      { book: 'Ezra', chapter: 7, verses: [{ n: 11, he: 0 }, { n: 12, arc: 0 }, { n: 26, arc: 0 }, { n: 27, he: 0 }] },
      { book: 'Jer', chapter: 10, verses: [{ n: 10, he: 0 }, { n: 11, arc: 0 }, { n: 12, he: 0 }] },
      // Genesis 31:47 contains an Aramaic name among Hebrew words; metadata must win token by token.
      { book: 'Gen', chapter: 31, verses: [{ n: 47, he: 0, arc: 3 }] },
    ];

    for (const group of chapters) {
      await app.go(`#/read/${group.book}/${group.chapter}`);
      const prose = document.querySelector('.reader .prose')!;
      const editionBook = fixture.heBooks[group.book] as { chapters: Array<{ n: number; verses: Array<{ n: number; t: string }> }> };
      for (const point of group.verses) {
        const verse = prose.querySelector<HTMLElement>(`.verse[data-v="${point.n}"]`)!;
        expect(verse, `${group.book}.${group.chapter}.${point.n}`).toBeTruthy();
        const words = [...verse.querySelectorAll<HTMLButtonElement>('button.word')];
        const tapped = new Set<HTMLButtonElement>();
        if (point.he !== undefined) {
          const button = words[point.he]!;
          expect(button.lang).toBe('he');
          expect(button.closest('.verse')!.classList.contains('aramaic')).toBe(words.every((w) => w.lang === 'arc'));
          tapped.add(button);
        }
        if (point.arc !== undefined) {
          const button = words[point.arc]!;
          expect(button.lang, `${group.book}.${group.chapter}.${point.n} token ${point.arc}`).toBe('arc');
          tapped.add(button);
        }
        // Preserve the edition's exact printed wording and canonical verse number while assigning language per token.
        expect(verse.querySelector('.vn')?.textContent).toBe(hebrewNumeral(point.n));
        const sourceText = editionBook.chapters.find((c) => c.n === group.chapter)!.verses.find((v) => v.n === point.n)!.t;
        const displayed = verse.cloneNode(true) as HTMLElement;
        displayed.querySelector('.vn')?.remove(); displayed.querySelectorAll('.mark').forEach((m) => m.remove());
        expect(displayed.textContent).toBe(sourceText);
        for (const button of tapped) {
          button.click();
          await ready();
          expect(app.cardRoot()?.textContent).toContain(button.lang === 'arc' ? 'Aramaic' : 'Hebrew');
          if (button.lang === 'arc') {
            const variants = app.cardRoot()?.querySelector<HTMLButtonElement>('.variantsBtn');
            if (variants) {
              variants.click(); await ready();
              expect(app.cardRoot()?.querySelector('#panel-variants')?.textContent).toContain('Biblical Aramaic');
              expect(recorder.events.some((e) => e.kind === 'AssistanceRequested' && e.languageId === 'arc')).toBe(true);
            }
          }
          const selection = recorder.events.filter((e) => e.kind === 'SelectionLookedUp').at(-1)!;
          expect(selection.languageId).toBe(button.lang);
          expect(selection.producer.app).toBe('golearn-ext');
          expect((selection.payload as { readerId?: string }).readerId).toBe('biblia');
          expect((selection.payload as { language?: { varietyId?: string } }).language?.varietyId).toBe(button.lang === 'arc' ? 'arc-bib' : 'he-bib');
          const mark = app.cardRoot()?.querySelector<HTMLButtonElement>('[data-mark="known"]');
          expect(mark).toBeTruthy();
          mark!.click();
          await ready();
          const saved = recorder.events.filter((e) => e.kind === 'ItemMarked').at(-1)!;
          expect(saved.languageId).toBe(button.lang);
          expect(saved.enrolmentId).toBe(`enr:${button.lang}:${button.lang === 'arc' ? 'arc-bib' : 'he-bib'}`);
          expect(saved.subject.itemIds?.length).toBeGreaterThan(0);
          expect(saved.subject.itemIds?.every((id) => id.startsWith(`${button.lang === 'arc' ? 'lemma:arc:' : 'lemma:he:'}`) || id.startsWith(`form:${button.lang}:`))).toBe(true);
        }
      }
    }

    expect(recorder.identities).toContainEqual(['arc', 'arc-bib']);
    expect(recorder.identities).toContainEqual(['he', 'he-bib']);
    expect(recorder.events.some((e) => e.kind === 'EncounterRecorded' && e.languageId === 'arc')).toBe(true);
    expect(recorder.events.some((e) => e.kind === 'EncounterRecorded' && e.languageId === 'he')).toBe(true);
    expect(recorder.events.filter((e) => e.kind === 'SelectionLookedUp' && e.languageId === 'arc').length).toBeGreaterThan(8);
    expect(repository.created).toContainEqual(expect.objectContaining({ languageId: 'arc', varietyId: 'arc-bib', scriptId: 'Hebr', packId: 'pack:arc', packVersion: '2' }));
  }, 60_000);

  it('keeps source-word taps and exact transformed verse text in full, niqqud, and consonants views', async () => {
    const repository = memoryRepository();
    app = await createBibliaApp({ win: window, doc: document, source: localSource, recorder: repository.recorder, now: () => new Date('2026-12-06T12:00:00Z') });
    const views = ['full', 'niqqud', 'consonants'] as const;
    const targets = [
      { book: 'Dan', chapter: 2, verse: 4, aramaicIndices: [4] },
      { book: 'Dan', chapter: 2, verse: 23 }, // includes the paseq after לָךְ
      { book: 'Jer', chapter: 10, verse: 11, aramaicIndices: undefined },
      { book: 'Gen', chapter: 31, verse: 47, aramaicIndices: [3, 4] },
    ];
    for (const view of views) {
      await app.go('#/settings');
      document.querySelector<HTMLButtonElement>(`[aria-label="Hebrew marks"] [data-value="${view}"]`)!.click();
      for (const target of targets) {
        await app.go(`#/read/${target.book}/${target.chapter}`);
        const verse = document.querySelector<HTMLElement>(`.verse[data-v="${target.verse}"]`)!;
        const buttons = [...verse.querySelectorAll<HTMLButtonElement>('button.word')];
        const original = (fixture.heBooks[target.book] as { chapters: Array<{ n: number; verses: Array<{ n: number; t: string; w: Array<unknown> }> }> }).chapters
          .find((c) => c.n === target.chapter)!.verses.find((v) => v.n === target.verse)!;
        const expectedText = view === 'full' ? original.t
          : view === 'niqqud' ? original.t.replace(/[֑-ֽֿ֯׀ׅׄ]/g, '')
            : consonantal(original.t).replace(/־/g, ' ');
        const displayed = verse.cloneNode(true) as HTMLElement;
        displayed.querySelector('.vn')?.remove(); displayed.querySelectorAll('.mark').forEach((m) => m.remove());
        expect(displayed.textContent, `${target.book}.${target.chapter}.${target.verse} / ${view}`).toBe(expectedText);
        expect(buttons).toHaveLength(original.w.length);
        const aramaicIndices = target.aramaicIndices ?? original.w.map((w, i) => Array.isArray(w) && String(w[1]).startsWith('A') ? i : -1).filter((i) => i >= 0);
        for (let i = 0; i < original.w.length; i++) {
          const token = original.w[i];
          const morph = Array.isArray(token) ? String(token[1]) : '';
          if (morph.startsWith('A') || morph.startsWith('H')) expect(buttons[i]?.lang, `${target.book}.${target.verse} token ${i} / ${view}`).toBe(morph.startsWith('A') ? 'arc' : 'he');
        }
        for (const index of aramaicIndices) expect(buttons[index]?.lang, `${target.book}.${target.verse} token ${index} / ${view}`).toBe('arc');

        const tapIndices = target.book === 'Dan' && target.verse === 4 ? [0, 4]
          : target.book === 'Jer' ? [0]
            : target.book === 'Gen' ? [3, 4] : [];
        for (const index of tapIndices) {
          buttons[index]!.click(); await ready();
          expect(app.cardRoot()?.querySelector('.word')?.textContent?.normalize('NFC')).toBe(buttons[index]!.textContent?.normalize('NFC'));
          const selection = repository.events.filter((e) => e.kind === 'SelectionLookedUp').at(-1)!;
          expect(selection.languageId).toBe(buttons[index]!.lang);
          expect((selection.payload as { language?: { varietyId?: string } }).language?.varietyId).toBe(buttons[index]!.lang === 'arc' ? 'arc-bib' : 'he-bib');
          // The A-coded phrase in Gen 31:47 stays two independent source words even after maqaf is removed visually.
          if (target.book === 'Gen') {
            const selection = repository.events.filter((e) => e.kind === 'SelectionLookedUp').at(-1)!;
            expect(selection.languageId).toBe('arc');
            expect(selection.subject.itemIds?.length).toBeGreaterThan(0);
            expect(selection.subject.itemIds?.every((id) => id.startsWith('lemma:arc:') || id.startsWith('form:arc:'))).toBe(true);
            expect(selection.subject.itemIds).not.toContain(formUnitId('arc', 'יגרשהדותא'));
          }
        }
      }
    }
  }, 60_000);

  it('keeps the same Daniel reference in a translation edition Hindi', async () => {
    const repository = memoryRepository();
    app = await createBibliaApp({ win: window, doc: document, source: localSource, recorder: repository.recorder, edition: HINDI_EDITION, now: () => new Date('2026-12-06T12:00:00Z') });
    await app.go('#/read/Dan/2');
    const word = document.querySelector<HTMLButtonElement>('.verse[data-v="4"] button.word')!;
    expect(word.lang).toBe('hi');
    word.click(); await ready();
    expect(app.cardRoot()?.textContent).toContain('Hindi · Daniel 2:4');
    expect(repository.identities).toEqual([['hi', '']]);
    expect(repository.events[0]?.languageId).toBe('hi');
    expect((repository.events[0]?.payload as { language?: { varietyId?: string } }).language?.varietyId).toBeUndefined();
    expect(repository.created[0]).toMatchObject({ languageId: 'hi', packId: 'pack:hi' });
  });
});
