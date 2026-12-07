// @vitest-environment jsdom
import fs from 'node:fs';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createBibliaApp, type BibliaApp } from '../../packages/biblia/src/app';
import type { DataSource } from '../../packages/biblia/src/data';
import type { Recorder } from '../../packages/biblia/src/repo';
import { referenceStartupError } from '../../packages/biblia/src/startupError';
import { registerAllAnalysers } from '../support/analysers';
import { setBody, stubLayout } from '../extension/dom';

const DATA = 'packages/biblia/public/data';
let restore: () => void;
let app: BibliaApp | undefined;

beforeAll(() => registerAllAnalysers());
beforeEach(() => { restore = stubLayout(); setBody('<div id="app"></div>'); window.location.hash = ''; });
afterEach(() => { app?.destroy(); app = undefined; restore(); });

const recorder: Recorder = {
  mode: 'extension',
  async identity() { return { learnerId: 'L1', enrolmentId: 'E1', deviceId: 'D1' }; },
  async record() { return { ok: true }; },
};

// The canon and the books are generated and untracked: every case here reads them, so the file is left out where they are absent (CI).
describe.skipIf(!fs.existsSync(DATA + '/canon.json'))('thin native Biblia startup', () => {
  it('does not request book or language indexes until a Bible book is selected', async () => {
    const requested: string[] = [];
    const source: DataSource = {
      remoteReferences: true,
      async fetchJson(path) {
        requested.push(path);
        const file = path.startsWith('lexicon/') ? `public/${path}` : `${DATA}/${path.replace(/^data\//, '')}`;
        return JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
      },
    };
    app = await createBibliaApp({ win: window, doc: document, source, recorder, now: () => new Date() });
    expect(requested).toEqual(['data/canon.json']);

    await app.go('#/read/Gen/1');
    expect(requested).toContain('data/he/Gen.json');
    expect(requested).toContain('lexicon/he/biblical-index.json');
    expect(requested).toContain('lexicon/he/modern/manifest.json');
    expect(requested.some((path) => path.startsWith('lexicon/el/'))).toBe(false);
    expect(document.querySelector('.reader')).not.toBeNull();
  });

  it('shows a retry action instead of a reader backed by bundled seed data when references fail', async () => {
    let fail = true;
    const source: DataSource = {
      remoteReferences: true,
      async fetchJson(path) {
        if (path.startsWith('lexicon/') && fail) { fail = false; throw new Error('offline'); }
        const file = path.startsWith('lexicon/') ? `public/${path}` : `${DATA}/${path.replace(/^data\//, '')}`;
        return JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
      },
    };
    app = await createBibliaApp({ win: window, doc: document, source, recorder, now: () => new Date() });
    await app.go('#/read/Gen/1');
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('Language reference data could not be loaded');
    const retry = document.querySelector('button')!;
    expect(retry.textContent).toBe('Retry');
    retry.click();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(document.querySelector('[role="alert"]')).toBeNull();
    expect(document.querySelector('.reader')).not.toBeNull();
  });

  it('recovers from an uncached canon failure and offers both retry and a return to GoReview', async () => {
    let failCanon = true;
    const invalidations: string[] = [];
    const source: DataSource = {
      remoteReferences: true,
      async fetchJson(path) {
        if (path === 'data/canon.json' && failCanon) { failCanon = false; throw new Error('offline'); }
        const file = path.startsWith('lexicon/') ? `public/${path}` : `${DATA}/${path.replace(/^data\//, '')}`;
        return JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
      },
      async invalidate(path) { invalidations.push(path); },
    };
    const deps = { win: window, doc: document, source, recorder, now: () => new Date() };
    await expect(createBibliaApp(deps)).rejects.toThrow('offline');
    expect(invalidations).toContain('data/canon.json');
    Object.defineProperty(window, 'Capacitor', { configurable: true, value: { isNativePlatform: () => true } });
    let retryAttempt: Promise<void> | undefined;
    const page = referenceStartupError(document, window, new Error('offline'), () => {
      retryAttempt = createBibliaApp(deps).then((created) => { app = created; });
    });
    document.getElementById('app')!.replaceChildren(page);
    // Exercise the same user action as main.ts; the real caller reloads the web view to retry initialization.
    expect(page.querySelector('[role="alert"]')?.textContent).toContain('Check your connection and retry');
    expect(page.querySelector('a')?.getAttribute('href')).toBe('../index.html#/review');
    page.querySelector('button')!.click();
    await retryAttempt;
    expect(failCanon).toBe(false);
    expect(app?.route).toBe('library');
    expect(document.querySelector('#app')).not.toBeNull();
  });
});
