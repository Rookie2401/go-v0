/**
 * The Great Library: a menu that drops from a quiet trigger. Ported from Ecclesia's TimelineEraMenu
 * (components/library-timeline-controls.tsx): the same keys, the same placement above or below, one menu open at a time.
 * It serves the caps of the ages (jump to an age) and the two filters (choose a discipline, a language).
 */
import { dropFrame, nextFrame } from './frames';
import { glyph } from './glyphs';

/** `count`: how many things the choice holds, shown small beside its name (a filter's choices). */
export interface MenuOption { id: string; name: string; current?: boolean; count?: number }

export interface MenuSpec {
  /** Class of the wrapper: `gl-era-control` or `gl-filter`. */
  wrapper: string;
  /** Class of the trigger: `gl-era-trigger` or `gl-filter-trigger`. */
  trigger: string;
  /** A small caption inside the trigger, before the value ("Discipline"). */
  caption?: string;
  /** The value the trigger shows. */
  value: string;
  /** What the list is, for assistive technology ("Jump to an age"). */
  label: string;
  /** `menuitem` for a jump, `menuitemradio` for a choice that stays. */
  role: 'menuitem' | 'menuitemradio';
  /** The options, asked for each time the menu opens. */
  options(): MenuOption[];
  onSelect(id: string): void;
}

export interface Menu {
  readonly el: HTMLElement;
  readonly trigger: HTMLButtonElement;
  setValue(text: string, active?: boolean): void;
  close(): void;
}

/** The menus of one screen: opening one closes the other. */
export interface MenuGroup { open?: Menu; closeAll(): void }
export const menuGroup = (): MenuGroup => {
  const group: MenuGroup = { closeAll() { group.open?.close(); } };
  return group;
};

let serial = 0;

export function createMenu(doc: Document, win: Window, group: MenuGroup, spec: MenuSpec): Menu {
  const id = `gl-menu-${++serial}`;
  const el = doc.createElement('div');
  el.className = spec.wrapper;

  const trigger = doc.createElement('button');
  trigger.type = 'button';
  trigger.className = spec.trigger;
  if (spec.trigger === 'gl-era-trigger') trigger.setAttribute('data-era-trigger', '');
  trigger.setAttribute('aria-haspopup', 'menu');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', id);
  if (spec.caption) { const c = doc.createElement('small'); c.textContent = spec.caption; trigger.append(c); }
  const value = doc.createElement('span');
  value.textContent = spec.value;
  trigger.append(value, glyph(doc, 'chevron', 13, 'gl-chevron'));

  const list = doc.createElement('div');
  list.id = id;
  list.className = 'gl-menu';
  list.setAttribute('role', 'menu');
  list.setAttribute('aria-label', spec.label);
  list.setAttribute('data-open', 'false');
  list.setAttribute('data-placement', 'below');
  list.setAttribute('aria-hidden', 'true');
  list.setAttribute('inert', '');
  el.append(trigger, list);

  let open = false;
  let frame = 0;
  const items = (): HTMLButtonElement[] => Array.from(list.querySelectorAll('button'));

  const place = (): void => {
    const rect = trigger.getBoundingClientRect();
    const below = win.innerHeight - Math.max(rect.bottom, 56) - 14;
    const above = rect.top - 70;
    const placement = below < 205 && above > below ? 'above' : 'below';
    list.setAttribute('data-placement', placement);
    list.style.maxHeight = `${Math.max(120, Math.min(310, placement === 'above' ? above : below))}px`;
  };
  const onPointerDown = (event: Event): void => { if (!el.contains(event.target as Node)) close(); };

  function fill(): void {
    list.replaceChildren(...spec.options().map((option) => {
      const item = doc.createElement('button');
      item.type = 'button';
      item.setAttribute('role', spec.role);
      item.tabIndex = -1;
      if (spec.role === 'menuitemradio') item.setAttribute('aria-checked', String(!!option.current));
      else if (option.current) item.setAttribute('aria-current', 'true');
      const name = doc.createElement('span');
      name.textContent = option.name;
      item.append(name);
      if (option.count !== undefined) {
        const count = doc.createElement('small');
        count.className = 'gl-count';
        count.textContent = String(option.count);
        name.append(count);
        if (option.count === 0) item.setAttribute('data-empty', '');
      }
      if (option.current) item.append(glyph(doc, 'check', 13));
      item.addEventListener('click', () => { close(); spec.onSelect(option.id); });
      return item;
    }));
  }

  function show(edge: 'first' | 'last'): void {
    if (open) return;
    group.open?.close();
    group.open = menu;
    open = true;
    fill();
    place();
    trigger.setAttribute('aria-expanded', 'true');
    list.setAttribute('data-open', 'true');
    list.removeAttribute('aria-hidden');
    list.removeAttribute('inert');
    win.addEventListener('resize', place);
    doc.addEventListener('pointerdown', onPointerDown);
    frame = nextFrame(win, () => {
      const all = items();
      (all.find((i) => i.hasAttribute('aria-current') || i.getAttribute('aria-checked') === 'true') ?? all[edge === 'last' ? all.length - 1 : 0])?.focus();
    });
  }

  function close(): void {
    if (!open) return;
    open = false;
    if (group.open === menu) group.open = undefined;
    dropFrame(win, frame);
    win.removeEventListener('resize', place);
    doc.removeEventListener('pointerdown', onPointerDown);
    trigger.setAttribute('aria-expanded', 'false');
    list.setAttribute('data-open', 'false');
    list.setAttribute('aria-hidden', 'true');
    list.setAttribute('inert', '');
  }

  trigger.addEventListener('click', () => { if (open) close(); else show('first'); });
  trigger.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    show(event.key === 'ArrowUp' ? 'last' : 'first');
  });
  el.addEventListener('keydown', (event) => {
    if (!open || event.defaultPrevented) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      // the Library's own Escape (one step back) must not also hear this one
      event.stopPropagation();
      close();
      trigger.focus({ preventScroll: true });
      return;
    }
    if (event.key === 'Tab') { win.setTimeout(close, 0); return; }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return;
    const all = items();
    if (!all.length) return;
    const at = all.indexOf(doc.activeElement as HTMLButtonElement);
    const next = event.key === 'Home' ? 0
      : event.key === 'End' ? all.length - 1
        : event.key === 'ArrowDown' ? (at < 0 ? 0 : (at + 1) % all.length)
          : (at < 0 ? all.length - 1 : (at - 1 + all.length) % all.length);
    event.preventDefault();
    all[next]!.focus();
  });

  const menu: Menu = {
    el,
    trigger,
    setValue(text, active) {
      value.textContent = text;
      if (active !== undefined) trigger.setAttribute('data-active', String(active));
    },
    close,
  };
  return menu;
}
