/**
 * Room above the on-screen keyboard. While a text field is being typed in, the sheet it is on slides up far enough for the
 * field, and the buttons beside it, to stand clear of the keyboard; afterwards it slides back. The board behind stays put.
 *
 * From the original (chassis/keyboard-room.js), where it was measured on Android 14, 16 and 17 with Chrome 113, 134 and 149.
 * In full screen Chrome neither makes the page shorter nor brings the field up, and says of the keyboard too little. So its
 * edge is taken from whoever tells: the app, the browser's visual viewport, the page itself made shorter. If nobody does
 * and the page has the whole screen, it is taken to cover what a phone's keyboard covers: a sheet higher than need be, but
 * never a field out of sight.
 */
import { androidShell } from '../app/shell';

/** From the app: `detail.height`, in CSS px, is how much of the page the keyboard covers; 0 when it is away. */
export const KEYBOARD_EVENT = 'el-cabeza:keyboard';
/** Between what is kept in view and the keyboard, or the top of the screen. */
const MARGIN = 12;
/** Anything less is no keyboard but a browser's bar, coming or going. */
const LEAST = 80;
/** What Chrome may leave off in full screen: the navigation bar and a bar of its own over the keyboard. */
const FOOT = 104;
/** A finger in a field, and no word of a keyboard by then: guess. Where one begins, of the height of the screen. */
const LATE_MS = 700, GUESS = { tall: 0.46, wide: 0.3 };
/** A field and its buttons together are no taller than this. */
const PART_MAX = 360;
const GLIDE = { duration: 240, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' };
/** The sheet is let be this long after a finger lifts, for its click; and a finger that lands this soon after a slide was on its way to where things stood. */
const CLICK_MS = 700, AIM_MS = 200;
const PRESSES = 'button, a[href], label, input, textarea, [role="button"], [role="switch"]', TYPED = /^(?:text|search|url|tel|email|password|number|)$/;

const isTextField = (el: Element | null): boolean => {
  if (!el) return false;
  const f = el as HTMLInputElement;
  return !f.readOnly && !f.disabled && (f.isContentEditable || f.tagName === 'TEXTAREA' || (f.tagName === 'INPUT' && TYPED.test(f.type || '')));
};

/** What slides: the thing pinned to the screen that the field is on. If that is a backdrop over everything, the sheet on it. */
function cardOf(field: HTMLElement): HTMLElement {
  let under = field;
  for (let el: HTMLElement | null = field; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    if (getComputedStyle(el).position === 'fixed') {
      const r = el.getBoundingClientRect();
      return r.width >= innerWidth - 2 && r.height >= innerHeight - 2 ? under : el;
    }
    under = el;
  }
  return under;
}
/** What has to be seen of it: the smallest thing that holds the field and a button; or the field, where the buttons are far off. */
function partOf(field: HTMLElement, card: HTMLElement): HTMLElement {
  for (let el = field.parentElement; el && el !== card && card.contains(el); el = el.parentElement) {
    if (el.getBoundingClientRect().height > PART_MAX) break;
    if (el.querySelector('button')) return el;
  }
  return field;
}
/** On a sheet that scrolls, that much of it is scrolled into the sheet's own view; never the field out at the top. Where it was scrolled to is remembered, to tell it from a hand's scrolling. */
function bringIn(field: HTMLElement, card: HTMLElement, ours: Map<Element, number>): void {
  const part = partOf(field, card);
  for (let el = part.parentElement; el && card.contains(el); el = el.parentElement) {
    if (el.scrollHeight <= el.clientHeight + 1 || !/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
    const r = el.getBoundingClientRect(), p = part.getBoundingClientRect(), f = field.getBoundingClientRect();
    const by = p.bottom + 6 > r.bottom ? Math.min(p.bottom + 6 - r.bottom, f.top - r.top - 6) : p.top - 6 < r.top ? p.top - 6 - r.top : 0;
    if (Math.abs(by) < 1) continue;
    el.scrollTop += by;
    ours.set(el, el.scrollTop);
  }
}
/** How far down a sheet stands by its `translate`, in the middle of a slide too. */
const downBy = (el: HTMLElement): number => { const t = getComputedStyle(el).translate; return t && t !== 'none' ? parseFloat(t.split(' ')[1] ?? '0') || 0 : 0; };

/** Where a sheet is. One at the foot of the screen moves when the page gets shorter, one at its side only ends sooner. */
interface Lies { top: number; height: number }
const liesElsewhere = (a: Lies, b: Lies, by: number): boolean => Math.abs(a.top - b.top) > by || Math.abs(a.height - b.height) > by;
interface Press { el: HTMLElement | null; moved: boolean; at: number; on: HTMLElement; lay: Lies }
interface Spots { at: number; lay: Lies; old: boolean; all: { el: HTMLElement; r: DOMRect }[] }

/** Put up once, for the whole page. */
export function watchKeyboard(): void {
  const vv = window.visualViewport, now = () => performance.now();
  let field: HTMLElement | null = null, card: HTMLElement | null = null, lift = 0;
  /** How much of the page the app says is covered. */
  let told = 0, guess = false, late = 0, tick = 0, leaving = 0, touched = -1e9;
  /** The sheet's own list was moved by hand: it is left there until more is typed. */
  let scrolled = false;
  const ours = new Map<Element, number>();
  /** A finger's press on the sheet, and since when one is down there; until when the sheet is let be for its click. */
  let press: Press | null = null, holding = -1e9, calm = 0;
  /** Where everything that can be pressed stood when last looked at, and when the sheet last slid. */
  let spots: Spots | null = null, slid = -1e9;
  /** The page as it was before a keyboard. */
  let tall = innerHeight, wide = innerWidth;

  const whole = () => !!document.fullscreenElement || matchMedia('(display-mode: fullscreen)').matches;
  /** What can be seen of the page, and whether a keyboard has the rest. */
  const seen = (): { top: number; bottom: number; up: boolean } => {
    // Pinched larger, it is not the keyboard that shortens the view.
    const plain = vv && Math.abs(vv.scale - 1) < 0.02 ? vv : null, short = !!plain && innerHeight - plain.height > LEAST;
    let bottom = plain ? plain.offsetTop + plain.height : innerHeight, up = short || (innerWidth === wide && tall - innerHeight > LEAST);
    if (short && whole()) bottom -= FOOT;
    if (told > LEAST) { bottom = Math.min(bottom, innerHeight - told); up = true; }
    // Somebody does tell: from here on it is theirs to say, its going away too.
    if (up) guess = false;
    if (guess) { bottom = Math.round(innerHeight * (innerHeight > innerWidth ? GUESS.tall : GUESS.wide)); up = true; }
    return { top: plain ? Math.max(0, plain.offsetTop) : 0, bottom, up };
  };

  const slide = (el: HTMLElement, to: number): void => {
    const from = downBy(el);
    el.style.translate = to ? `0px ${-to}px` : '';
    lift = to;
    slid = now();
    if (Math.abs(from + to) >= 1 && !document.documentElement.classList.contains('calm')) el.animate([{ translate: `0px ${from}px` }, { translate: `0px ${-to}px` }], GLIDE);
  };
  const letGo = (): void => {
    if (card?.isConnected && lift) slide(card, 0);
    field = card = spots = null;
    ours.clear();
    lift = 0;
    guess = false;
    clearTimeout(late);
    clearInterval(tick);
    late = tick = 0;
  };
  const there = (): boolean => { if (field && (!field.isConnected || document.activeElement !== field)) letGo(); return !!field; };
  const place = (): void => {
    if (!there() || !field || !card) return;
    scrolled = false;
    // Never slid from under a finger, nor before its click: looked at again in a moment, by the tick.
    if (now() - holding < 3000 || now() < calm) return;
    const see = seen();
    if (!see.up) { if (lift) slide(card, 0); return; }
    // A sheet made shorter with the page has less of itself to show.
    bringIn(field, card, ours);
    const by = downBy(card), f = field.getBoundingClientRect(), p = partOf(field, card).getBoundingClientRect();
    // Clear already: a browser that brings the field up by itself would only pull the other way.
    if (lift && Math.abs(by + lift) < 1 && p.top >= see.top && p.bottom <= see.bottom - 2) return;
    // The field and its buttons if there is room for all of it; the field in any case.
    const all = Math.min(p.bottom - by + MARGIN - see.bottom, f.top - by - see.top - MARGIN), least = Math.min(f.bottom - by + 4 - see.bottom, f.top - by - see.top);
    const to = Math.round(Math.max(0, all, least));
    if (Math.abs(to - lift) >= 1) slide(card, to);
  };

  /**
   * Whoever knows of the keyboard says so soon after a finger is in the field. In full screen perhaps nobody does, and in the app nobody does at all
   * (seen on Android 14 and 16). There the pointer is not asked after either: Android 14's emulator would not call it a finger.
   */
  const wait = (): void => {
    clearTimeout(late);
    if (guess) return;
    late = window.setTimeout(() => {
      if (!field || seen().up || !(androidShell || (whole() && matchMedia('(pointer: coarse)').matches))) return;
      guess = true;
      place();
    }, LATE_MS);
  };
  /** Where things stand on the sheet, at rest. Moved by something other than a slide, the last look is kept once more, for a finger on its way. */
  const note = (): void => {
    if (!card || now() - slid < GLIDE.duration + 40) return;
    const lay = card.getBoundingClientRect();
    if (spots && spots.at > slid && !spots.old && liesElsewhere(lay, spots.lay, 3)) { spots.old = true; return; }
    spots = { at: now(), lay, old: false, all: [...card.querySelectorAll<HTMLElement>(PRESSES)].map((el) => ({ el, r: el.getBoundingClientRect() })) };
  };
  const take = (el: HTMLElement): void => {
    if (el !== field) {
      if (card?.isConnected && lift) slide(card, 0);
      if (innerHeight > tall || innerWidth !== wide) { tall = innerHeight; wide = innerWidth; }
      field = el;
      card = cardOf(el);
      lift = 0;
      bringIn(el, card, ours);
      // Lines come and go on a sheet, and the field may be taken away.
      if (!tick) tick = window.setInterval(() => { if (!there()) return; if (!scrolled) place(); note(); }, 250);
    }
    if (now() - touched < 1500) wait();
    place();
  };

  const pressed = (el: EventTarget | null, on: HTMLElement): HTMLElement | null => { const b = el instanceof Element ? el.closest<HTMLElement>(PRESSES) : null; return b && on.contains(b) ? b : null; };
  const down = (e: PointerEvent): void => {
    press = null;
    if (e.pointerType === 'mouse') return;
    touched = now();
    if (field && e.target === field) wait();
    if (!there() || !card) return;
    // Moved since it was last looked at, by the page or by a slide just now: the finger was after what stood there.
    const lay = card.getBoundingClientRect(), before = spots && liesElsewhere(lay, spots.lay, 3) && (spots.at > slid || now() - slid < AIM_MS) ? spots : null;
    const el = before ? before.all.find(({ r }) => e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom)?.el ?? null : pressed(e.target, card), inside = card.contains(e.target as Node);
    if (!el && !inside) return;
    press = { el, moved: !!before, at: now(), on: card, lay };
    holding = now();
    // Not a press beside the sheet, which would put it away.
    if (before && el && !inside) e.stopImmediatePropagation();
  };
  /** Chrome 134 makes a full-screen page 72 px shorter as a finger lands: the click then came to rest below the button. It goes to what the finger was on. */
  const click = (e: MouseEvent): void => {
    const p = press;
    if (!p || !e.isTrusted || !e.detail) return;
    press = null;
    calm = 0;
    if (now() - p.at > 5000 || !p.on.isConnected || (p.el && (!p.el.isConnected || p.el.contains(e.target as Node)))) return;
    if (!p.moved && !liesElsewhere(p.on.getBoundingClientRect(), p.lay, 3)) return;
    if (!p.el && !pressed(e.target, p.on)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (isTextField(p.el)) p.el?.focus(); else p.el?.click();
  };
  const size = (): void => { if (!field) { tall = innerHeight; wide = innerWidth; } place(); };

  document.addEventListener('focusin', (e) => { clearTimeout(leaving); const el = e.target as HTMLElement; if (isTextField(el)) take(el); else if (field) letGo(); });
  // A press on a button takes the cursor out of the field first: a moment, for it to land where it was made.
  document.addEventListener('focusout', () => { clearTimeout(leaving); leaving = window.setTimeout(() => { if (field && document.activeElement !== field) letGo(); }, 120); });
  document.addEventListener('pointerdown', down, true);
  document.addEventListener('pointerup', () => { if (holding > 0) { holding = -1e9; calm = now() + CLICK_MS; } }, true);
  document.addEventListener('pointercancel', () => { holding = -1e9; press = null; }, true);
  document.addEventListener('click', click, true);
  document.addEventListener('input', place);
  document.addEventListener('scroll', (e) => {
    const el = e.target as Element;
    if (card && el instanceof Element && card.contains(el) && Math.abs(el.scrollTop - (ours.get(el) ?? -9)) > 2) scrolled = true;
  }, true);
  document.addEventListener('fullscreenchange', size);
  window.addEventListener('resize', size);
  window.addEventListener(KEYBOARD_EVENT, (e) => { told = Math.max(0, Number((e as CustomEvent<{ height?: number }>).detail?.height) || 0); place(); });
  vv?.addEventListener('resize', place);
  vv?.addEventListener('scroll', place);
  if (isTextField(document.activeElement)) take(document.activeElement as HTMLElement);
}
