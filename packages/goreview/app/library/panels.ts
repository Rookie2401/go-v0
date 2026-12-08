/**
 * The Great Library: the three screens inside the gallery. An entry's own page, its shelf of works, and one work's page.
 * The first two follow Ecclesia's profile and shelf (components/library.tsx); the third is new: where Ecclesia opened a reader, the
 * Library says where the work can be read and hands the reader on. Every word shown comes from the catalogue (see logic.ts).
 */
import { directionOf, h, type Child } from '../dom';
import { glyph } from './glyphs';
import {
  NO_ADDRESS, aboutLabel, appName, clothOf, creditText, destinationAction, destinationFacts, editionLine, entityFacts, imageKindNote, kindLabel, languageName, nameParts,
  shelfLabels, shelfSummary, workFacts, workState,
} from './logic';
import type { Catalogue, Entity, LibraryImage, Work } from './model';

/** A link that leaves the Library: a new tab, with nothing passed to the page it opens. */
const OUT = { target: '_blank', rel: 'noopener noreferrer' } as const;

/** A name set word by word, so each word can fly between the timeline and the page. */
export function wordNodes(name: string): Child[] {
  return nameParts(name).map((part) => (part.word ? h('span', { class: 'gl-word' }, part.text) : part.text));
}

const hostOf = (url: string): string => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };

/** A picture's credit: what kind of picture it is, who made it and where it is from, and its licence. */
export function creditNodes(image: LibraryImage): Child[] {
  const kind = imageKindNote(image);
  return [
    kind ? `${kind} · ` : null,
    h('a', { href: image.source, ...OUT }, creditText(image)),
    ' · ',
    image.licenceUrl ? h('a', { href: image.licenceUrl, ...OUT }, image.licence) : image.licence,
  ];
}

export interface Panel { el: HTMLElement; title: HTMLElement }

// ── an entry's page ──────────────────────────────────────────────────────────────────────────────────────────────────

export function profilePanel(doc: Document, entity: Entity, catalogue: Catalogue, on: { openShelf(): void }): Panel & { explore?: HTMLElement } {
  const periodName = catalogue.periods.find((p) => p.id === entity.period)?.name ?? '';
  const title = h('h1', { tabindex: -1 }, ...wordNodes(entity.name));
  const image = entity.image ? catalogue.images[entity.image] : undefined;
  const house = catalogue.images[catalogue.defaultImage];
  const facts = entityFacts(entity, catalogue).map((f) => h('li', {}, h('b', {}, f.label), f.text));
  if (entity.introductionSource) {
    facts.push(h('li', {}, h('b', {}, 'Checked against'), h('a', { href: entity.introductionSource, ...OUT }, hostOf(entity.introductionSource))));
  }
  const explore = entity.works
    ? h('button', { type: 'button', class: 'gl-link', onclick: () => on.openShelf() }, shelfLabels(entity).open, glyph(doc, 'forward', 17))
    : undefined;
  const el = h('div', { class: 'gl-profile' },
    h('div', { class: 'gl-profile-title' },
      h('p', { class: 'gl-label' }, kindLabel(entity, periodName)),
      title,
      entity.nativeName
        ? h('p', { class: 'gl-native-name', lang: entity.nativeName.lang, dir: directionOf(entity.nativeName.lang) }, entity.nativeName.text)
        : null),
    h('div', { class: 'gl-profile-description' },
      h('p', { class: 'gl-label' }, aboutLabel(entity)),
      entity.introduction ? h('p', {}, entity.introduction) : null,
      entity.kind === 'event' && entity.contributions?.length ? h('ul', {}, ...entity.contributions.map((c) => h('li', {}, c))) : null,
      h('ul', { class: 'gl-facts' }, ...facts)),
    explore,
    entity.about
      ? h('a', { class: 'gl-link', href: entity.about.url, ...OUT }, `Read more at ${entity.about.label}`, glyph(doc, 'out', 16))
      : null,
    image
      ? h('span', { class: 'gl-credit gl-profile-credit' }, ...creditNodes(image))
      // an entry with no picture of its own stands before the Library's: said here, so that it is never taken for a picture of the entry
      : house ? h('span', { class: 'gl-credit gl-profile-credit' }, 'No picture of this entry is held. Behind the page, the Library’s own: ', ...creditNodes(house)) : null);
  return { el, title, explore };
}

// ── a shelf ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A book as Ecclesia binds it: cloth, a rule, the title, a seal. Decoration only: the title stands in words beside it. */
function cover(work: Work, index: number, size: 'compact' | 'large', top: string, foot: string): HTMLElement {
  const el = h('span', { class: `gl-cover gl-cover-${size}`, 'aria-hidden': 'true' },
    h('span', { class: 'gl-cover-top' }, top),
    h('span', { class: 'gl-cover-rule' }),
    h('span', { class: 'gl-cover-title', ...(work.titleLang ? { lang: work.titleLang } : {}) }, work.title),
    h('span', { class: 'gl-cover-seal' }, String.fromCharCode(0x2726)),
    h('span', { class: 'gl-cover-author' }, foot));
  el.style.setProperty('--cover', clothOf(index));
  return el;
}

/** How many works a shelf sets out at once; a long shelf (Calvin has 138) is continued on request. */
export const SHELF_STEP = 60;

export interface ShelfState { readableOnly: boolean; shown: number }

export interface ShelfPanel extends Panel {
  /** The row of a work, when it is on the page: where focus returns from the work's own page. */
  rowOf(workId: string): HTMLElement | undefined;
}

export function shelfPanel(
  doc: Document, entity: Entity, works: readonly Work[], catalogue: Catalogue, state: ShelfState,
  on: { back(): void; openWork(work: Work): void },
): ShelfPanel {
  const labels = shelfLabels(entity);
  const title = h('h1', { tabindex: -1 }, entity.name);
  const list = h('div', { class: 'gl-list' });
  const more = h('button', { type: 'button', class: 'gl-more' }) as HTMLButtonElement;
  const byId = new Map(works.map((w) => [w.id, w]));
  const mixed = works.some((w) => w.availability === 'readable') && works.some((w) => w.availability !== 'readable');
  const toggle = h('button', { type: 'button', class: 'gl-toggle', 'aria-pressed': String(state.readableOnly) }, h('i', { 'aria-hidden': 'true' }), 'Only works that can be read');

  const row = (work: Work): HTMLElement => {
    const index = works.indexOf(work);
    const readable = work.availability === 'readable';
    return h('button', { type: 'button', class: 'gl-list-row', 'data-availability': work.availability, 'data-work': work.id, onclick: () => on.openWork(work) },
      cover(work, index, 'compact', '', ''),
      h('span', { class: 'gl-list-info' },
        h('span', { class: 'gl-list-title', ...(work.titleLang ? { lang: work.titleLang } : {}) }, work.title),
        h('span', { class: 'gl-list-facts' }, workFacts(work, catalogue, work.partOf ? byId.get(work.partOf) : undefined))),
      h('span', { class: 'gl-list-state' }, readable ? glyph(doc, 'book', 14) : null, workState(work, catalogue)));
  };

  function draw(): void {
    const visible = state.readableOnly ? works.filter((w) => w.availability === 'readable') : works;
    const shown = visible.slice(0, Math.max(SHELF_STEP, state.shown));
    list.replaceChildren(...shown.map(row));
    const left = visible.length - shown.length;
    more.hidden = left <= 0;
    more.textContent = left > 0 ? `Show ${Math.min(SHELF_STEP, left)} more of ${left}` : '';
  }
  more.addEventListener('click', () => {
    const first = list.children.length;
    state.shown = Math.max(SHELF_STEP, state.shown) + SHELF_STEP;
    draw();
    (list.children[first] as HTMLElement | undefined)?.focus({ preventScroll: true });
  });
  toggle.addEventListener('click', () => {
    state.readableOnly = !state.readableOnly;
    toggle.setAttribute('aria-pressed', String(state.readableOnly));
    draw();
  });
  draw();

  const el = h('div', { class: 'gl-shelf' },
    h('button', { type: 'button', class: 'gl-link gl-back', 'aria-keyshortcuts': 'ArrowLeft Escape', onclick: () => on.back() }, glyph(doc, 'back', 16), labels.back),
    h('p', { class: 'gl-label' }, labels.over),
    title,
    h('p', { class: 'gl-shelf-summary' }, shelfSummary(entity)),
    mixed ? h('div', { class: 'gl-shelf-tools' }, toggle) : null,
    list,
    more);
  return {
    el,
    title,
    rowOf(workId) {
      // a work further down a long shelf is set out first, so the reader returns to it
      const at = (state.readableOnly ? works.filter((w) => w.availability === 'readable') : works).findIndex((w) => w.id === workId);
      if (at >= Math.max(SHELF_STEP, state.shown)) { state.shown = at + 1; draw(); }
      return Array.from(list.children).find((c) => c.getAttribute('data-work') === workId) as HTMLElement | undefined;
    },
  };
}

/** A shelf or a work that is still being fetched, or could not be. */
export function waitingPanel(doc: Document, cls: 'gl-shelf' | 'gl-work', entity: Entity, state: 'loading' | 'failed', on: { back(): void; retry(): void }): Panel {
  const title = h('h1', { tabindex: -1 }, entity.name);
  const el = h('div', { class: cls },
    h('button', { type: 'button', class: 'gl-link gl-back', onclick: () => on.back() }, glyph(doc, 'back', 16), 'Back'),
    h('div', { class: 'gl-work-head' },
      title,
      state === 'loading'
        ? h('p', { class: 'gl-wait', role: 'status' }, 'Fetching the shelf…')
        : h('p', { class: 'gl-wait', role: 'alert' }, 'The shelf could not be fetched.',
            h('button', { type: 'button', class: 'gl-retry', onclick: () => on.retry() }, 'Try again'))));
  return { el, title };
}

// ── a work ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export function workPanel(
  doc: Document, entity: Entity, work: Work, index: number, catalogue: Catalogue,
  on: { back(): void; showReadable(): void },
): Panel {
  const readable = work.availability === 'readable';
  const held = work.availability === 'held';
  const title = h('h1', { tabindex: -1, ...(work.titleLang ? { lang: work.titleLang } : {}) }, work.title);
  const byline = [work.author ?? (entity.kind === 'author' ? entity.name : ''), work.composed].filter(Boolean).join(' · ');
  const chips = [languageName(catalogue, work.language ?? work.originalLanguage), work.genre, work.status].filter((c): c is string => !!c);

  const destinations = work.destinations.map((d) => {
    const application = catalogue.applications.find((a) => a.id === d.app);
    const action = destinationAction(d, application);
    const name = appName(catalogue, d.app);
    return h('div', { class: 'gl-destination' },
      h('div', {},
        h('div', { class: 'gl-destination-name' }, name),
        h('div', { class: 'gl-destination-facts' }, destinationFacts(d, catalogue) || application?.description || '')),
      h('a', { class: 'gl-read', href: d.url, ...OUT, 'aria-label': `${action}: ${work.title}, in ${name} (opens in a new tab)` }, action, glyph(doc, 'out', 15)));
  });

  // an application that holds the work and has no recorded address: its name and what it is, and no link
  const holders = (work.heldBy ?? []).map((id) => {
    const application = catalogue.applications.find((a) => a.id === id);
    return h('div', { class: 'gl-destination', 'data-unlinked': 'true' },
      h('div', {},
        h('div', { class: 'gl-destination-name' }, appName(catalogue, id)),
        application?.description ? h('div', { class: 'gl-destination-facts' }, application.description) : null,
        h('div', { class: 'gl-destination-facts' }, `The application is built, and ${NO_ADDRESS}: the Library gives no link to it.`)));
  });

  const editions = work.editions.map((e) => h('div', { class: 'gl-edition' },
    h('b', { lang: e.language }, e.title),
    h('span', {}, editionLine(e, catalogue)),
    e.licence || e.attribution
      ? h('small', {},
          e.licence ? (e.licenceUrl ? h('a', { href: e.licenceUrl, ...OUT }, e.licence) : e.licence) : null,
          e.licence && e.attribution ? ' · ' : null,
          e.attribution ?? null)
      : null));

  const el = h('div', { class: 'gl-work' },
    h('button', { type: 'button', class: 'gl-link gl-back', 'aria-keyshortcuts': 'ArrowLeft Escape', onclick: () => on.back() },
      glyph(doc, 'back', 16), entity.kind === 'author' ? `The works of ${entity.name}` : `Back to ${entity.name}`),
    cover(work, index, 'large', work.genre ?? 'The Great Library', work.author ?? entity.name),
    h('div', { class: 'gl-work-head' },
      h('p', { class: 'gl-label' }, readable ? 'Available to read' : held ? 'In its own application' : 'Historical reference'),
      title,
      work.originalTitle
        ? h('p', { class: 'gl-work-original', lang: work.originalTitle.lang, dir: directionOf(work.originalTitle.lang) }, work.originalTitle.text)
        : null,
      byline ? h('p', { class: 'gl-work-author' }, byline) : null,
      work.description ? h('p', { class: 'gl-work-description' }, work.description) : null),
    h('div', { class: 'gl-work-body' },
      h('div', { class: 'gl-chips' }, ...chips.map((c) => h('span', {}, c))),
      readable
        ? h('section', {},
            h('h2', { class: 'gl-section-title' }, 'Where to read it'),
            h('div', { class: 'gl-destinations' }, ...destinations))
        : held ? h('section', {},
            h('h2', { class: 'gl-section-title' }, 'Where it is held'),
            h('div', { class: 'gl-destinations' }, ...holders))
        : h('section', {},
            h('p', { class: 'gl-reference-note' },
              'No GoLearn application holds this work yet. It stands in the catalogue as a historical record: what was written, by whom and when.'),
            entity.readable
              ? h('button', { type: 'button', class: 'gl-link', onclick: () => on.showReadable() }, `See what can be read from this shelf (${entity.readable})`, glyph(doc, 'forward', 17))
              : null),
      work.limitation ? h('div', { class: 'gl-notes' }, h('strong', {}, 'What the stored text leaves out'), h('span', {}, work.limitation)) : null,
      editions.length
        ? h('section', {},
            h('h2', { class: 'gl-section-title' }, editions.length === 1 ? 'The edition held' : 'The editions held'),
            h('div', { class: 'gl-editions' }, ...editions))
        : null));
  return { el, title };
}
