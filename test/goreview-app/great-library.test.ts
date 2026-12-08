// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { mountLibrary } from '../../packages/goreview/app/library/index';
import { createMemoryArea } from '../../packages/repository-sync/src';
import type { Session } from '../../packages/goreview/app/state';
import readers from '../../packages/goreview/app/library/data/standalone-readers.json';
import { destroyRigs, makeRig } from './helpers';
afterEach(() => { destroyRigs(); document.body.replaceChildren(); });
const titles = ['Biblia in the original languages', 'Spanish Biblia', 'Hindi Biblia', 'German Biblia', 'Thai Biblia', 'Euclid’s Elements'];
describe('released standalone Library', () => {
  it('groups the five Biblia editions first and links directly to each released reader', () => {
    const host = document.createElement('main');
    mountLibrary(host, { alive: () => true, onDispose() {} }, []);
    expect([...host.querySelectorAll('.reader-open h3')].map(e => e.textContent)).toEqual(titles);
    expect(host.querySelectorAll('section[aria-label="Biblia"] .reader-open')).toHaveLength(5);
    expect([...host.querySelectorAll<HTMLAnchorElement>('.reader-open')].map(a => a.href)).toEqual(readers.readers.map(r => r.url));
    expect(host.querySelectorAll('.reader-open img')).toHaveLength(6);
    expect(host.querySelectorAll('details summary')).toHaveLength(6);
    expect(host.textContent).not.toMatch(/Augustine|Herodotus|Bibliography only|Coming soon|Homer/);
  });
  it('keeps sibling destinations and normalises historical deep links to the released list', () => {
    const host = document.createElement('main');
    mountLibrary(host, { alive: () => true, onDispose() {} }, ['augustine', 'works']);
    expect(host.querySelector('h1')?.textContent).toBe('The Great Library');
    expect([...host.querySelectorAll('nav a')].map(a => a.textContent)).toEqual(['GoLearn', 'GoReview', 'The Great Library']);
    expect(host.querySelectorAll('.reader-open')).toHaveLength(6);
  });
  it('opens through the real mobile shell route', async () => {
    let session: Session | undefined;
    const rig = await makeRig({ mobile: { native: true, platform: 'ios', bridgeAvailable: true, area: createMemoryArea(),
      async getSession() { return session; }, async setSession(value) { session = value; }, async clearSession() { session = undefined; } } });
    expect((await rig.app.ctx.signIn({ email: 'ana@example.org', password: 'correct-horse-battery' })).ok).toBe(true);
    await rig.go('library');
    expect(rig.root.querySelectorAll('.reader-open')).toHaveLength(6);
    expect(rig.root.querySelector('h1')?.textContent).toBe('The Great Library');
  });
  it('does not render after navigation has disposed the screen', () => {
    const host = document.createElement('main');
    mountLibrary(host, { alive: () => false, onDispose() {} }, []);
    expect(host.childElementCount).toBe(0);
  });
});
