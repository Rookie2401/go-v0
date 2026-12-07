// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { destroyRigs, makeRig, until } from './helpers';

afterEach(() => { destroyRigs(); vi.restoreAllMocks(); });

it('opens the catalogue from GoReview, preserves the study entries, and offers only real reader links', async () => {
  const rig = await makeRig({ signedIn: true });
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  expect(rig.q('#entry-vocab')).toBeTruthy();
  (rig.q('#entry-great-library') as HTMLElement).click();
  await until(() => !!rig.root.querySelector('.gl-rail'), 'the catalogue');
  const picks = [...rig.root.querySelectorAll<HTMLButtonElement>('.gl-pick')];
  expect(picks.map((pick) => pick.querySelector('.gl-label')?.textContent)).toEqual(['The Bible', 'Homer', 'Euclid’s Elements']);
  expect(rig.root.querySelectorAll('.gl-row[data-kind]').length).toBe(3);

  picks[0].click();
  expect([...rig.root.querySelectorAll<HTMLAnchorElement>('.gl-launch')].map((a) => new URL(a.href).pathname)).toEqual([
    '/biblia/', '/biblia-spanish/', '/biblia-german/', '/biblia-hindi/',
  ]);
  (rig.q('.gl-detail .gl-back') as HTMLElement).click();
  expect(document.activeElement).toBe(picks[0]);

  picks[1].click();
  expect(rig.q('.gl-detail').textContent).toContain('No public reader link yet.');
  expect(rig.root.querySelector('.gl-launch')).toBeNull();
  (rig.q('.gl-detail .gl-back') as HTMLElement).click();

  picks[2].click();
  expect((rig.q('.gl-launch') as HTMLAnchorElement).href).toBe('https://rookie2401.github.io/euclid-elements/');
  (rig.q('.gl-detail .gl-back') as HTMLElement).click();
  (rig.q('.gl-timeline .gl-back') as HTMLElement).click();
  await until(() => !!rig.root.querySelector('#entry-great-library'), 'GoReview home');
});
