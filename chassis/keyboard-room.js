/* Room above the on-screen keyboard (user, with a phone's screen recording:
   "When renaming a preset or a ruleset and you click in the text field on a
   slab phone, the keyboard comes up but you can't type anything and you
   can't see anything because the keyboard is covering the text box. So, in
   these sorts of situations, the text box should slide up to where you can
   see what you're typing.").

   Every text field in the game, whatever it's on (the end-of-game card, the
   corner menu's card, the setup sheet, the Lab's read-out, the replay and
   save sheets, an online game's code): while one's being typed in and a
   keyboard's up, the card it's on slides up just enough that the field, and
   its own buttons if there's room, stand clear above the keyboard; the
   keyboard away or the field left, the card slides back. The card, not the
   page: the board stays where it was behind it. Installed once, by the
   chassis (ElCabeza3D.jsx), for every world.

   The game's nearly always in full screen, and there Chrome doesn't bring
   the field up, or not far enough (measured on CI's Android, Chrome 113,
   134 and 149: tests/android-keyboard.mjs): the page keeps its size, only
   the visual viewport's shortened, and in 133 and after by too little:
   the navigation bar's height is left off, and the bar of its own Chrome
   may lay over the keyboard (saved passwords, cards, addresses) isn't
   counted (FOOT); nothing moves till something's typed, and then to just
   under the keyboard's top. (Its
   VirtualKeyboard says nothing at all in full screen in 134 and 149, so
   it isn't asked.) So where the keyboard begins is taken from whoever
   says (seen):
     - the Android app (MainActivity.java, KEYBOARD_EVENT);
     - the browser's visual viewport (Chrome, Safari; a tab's is exact);
     - the page itself made shorter (Firefox, an old Android's app).
   And in full screen with no word from any of them a moment after a finger
   chose the field, it's taken to cover the lower part of the screen, as a
   phone's does (GUESS): a card higher than it need be, but never a field
   that can't be seen.

   And a finger's press is the button's it was on. In full screen, Android
   16's Chrome 134 makes the page 72 px shorter as a finger lands with the
   keyboard up (its bars', which don't show): the card stood 36 px higher,
   and the click, coming after, fell below Save and kept nothing (CI's
   emulator, run 52049444742). So the card's never slid from under a
   finger, nor before its click; and if it's moved all the same, the click
   goes to the button the finger came down on, or, moved just before it
   came, to the one that stood there when last looked at. */

export const KEYBOARD_EVENT = "el-cabeza:keyboard"; // detail { height }: CSS px of the page it covers, 0 when it's away
const MARGIN = 12;       // between what's kept in view and the keyboard, or the screen's top
const LEAST = 80;        // less than this isn't a keyboard (a browser's bar coming or going)
const FOOT = 104;        // what Chrome may leave off in full screen: the navigation bar (24 with gestures, 48 with buttons) and its own bar over the keyboard (48, and its shadow)
const LATE_MS = 700;     // a finger in a field and no word of a keyboard by then: GUESS
const GUESS = { tall: 0.46, wide: 0.3 }; // where one begins, of the screen's height (a phone upright; on its side)
const PART_MAX = 360;    // a field and its buttons, together, are no taller than this
const GLIDE = { duration: 240, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" };
const CLICK_MS = 700;    // the card let be for its click, once a finger's lifted (a few ms, as a rule; half a second seen)
const AIM_MS = 200;      // a finger landing this soon after the card slid was on its way to where things stood
const PRESSES = 'button, a[href], label, input, textarea, [role="button"], [role="switch"]';

const TYPED = /^(?:text|search|url|tel|email|password|number|)$/;
export const isTextField = (el) => !!el && el.nodeType === 1 && !el.readOnly && !el.disabled
  && (el.isContentEditable || el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && TYPED.test(el.type || "")));

/* What slides: the thing pinned to the screen that the field's on; a sheet
   over a backdrop, the sheet, not the backdrop. */
export function cardOf(field) {
  const doc = field.ownerDocument, win = doc.defaultView;
  let el = field, under = field;
  while (el && el !== doc.body && el !== doc.documentElement) {
    if (win.getComputedStyle(el).position === "fixed") {
      const r = el.getBoundingClientRect(), covers = r.width >= win.innerWidth - 2 && r.height >= win.innerHeight - 2;
      return covers ? under : el;
    }
    under = el;
    el = el.parentElement;
  }
  return under;
}
// What's to be seen of it: the field and its own buttons (Cancel and Save, Join), the smallest thing with both; or, those far off, the field.
export function partOf(field, card) {
  for (let el = field.parentElement; el && el !== card && card.contains(el); el = el.parentElement) {
    if (el.getBoundingClientRect().height > PART_MAX) break;
    if (el.querySelector("button")) return el;
  }
  return field;
}
// On a card that scrolls: that much of it scrolled into the card's own view (never the field out at its top).
function bringIn(field, card) {
  const win = field.ownerDocument.defaultView, part = partOf(field, card);
  for (let el = part.parentElement; el && card.contains(el); el = el.parentElement) {
    if (el.scrollHeight <= el.clientHeight + 1 || !/auto|scroll/.test(win.getComputedStyle(el).overflowY)) continue;
    const r = el.getBoundingClientRect(), p = part.getBoundingClientRect(), f = field.getBoundingClientRect();
    let by = 0;
    if (p.bottom + 6 > r.bottom) by = Math.min(p.bottom + 6 - r.bottom, f.top - r.top - 6);
    else if (p.top - 6 < r.top) by = p.top - 6 - r.top;
    if (by) el.scrollTop += by / (el.currentCSSZoom || 1);
  }
}
// A shift of its own that a card may have (the Lab's read-out puts itself in its corner by one): the slide goes on top of it.
function shiftOf(el) {
  const [x, y] = (el.style.translate || "").split(" ");
  return { was: el.style.translate, x: x || "0px", y: parseFloat(y) || 0 };
}
// How far down it stands by its translate, mid-glide too.
function downBy(el) {
  const t = el.ownerDocument.defaultView.getComputedStyle(el).translate;
  if (!t || t === "none") return 0;
  return parseFloat(t.split(" ")[1]) || 0;
}

export function watchKeyboard(win = typeof window !== "undefined" ? window : null) {
  if (!win || !win.document) return () => {};
  const doc = win.document, vv = win.visualViewport || null;
  let field = null, card = null, lift = 0;
  let own = null, put = "";   // the card's own shift, and what the slide last set
  let touched = -1e9;         // when a finger last pressed anything
  let app = 0;                // the app's word: how much of the page its keyboard covers
  let guess = false, late = 0, tick = 0, leaving = 0;
  let scrolled = false;       // the card's own list moved by hand: left where it's put till there's more typed
  let press = null;           // a finger's press on the card: what it was on, and where that stood
  let holding = -1e9, calm = 0; // a finger down on the card, since when; the card let be till then
  let spots = null, slid = -1e9; // what can be pressed on the card, where it stood when last looked at; when it was last slid
  let tall = win.innerHeight, wide = win.innerWidth; // the page as it was before a keyboard

  const inFull = () => !!doc.fullscreenElement || !!(win.matchMedia && win.matchMedia("(display-mode: fullscreen)").matches);
  const onTouch = () => !!(win.matchMedia && win.matchMedia("(pointer: coarse)").matches);

  // What of the page can be seen: { top, bottom, up }; up: a keyboard has the rest.
  const seen = () => {
    const ih = win.innerHeight, plain = vv && Math.abs(vv.scale - 1) < 0.02; // (pinched larger, it isn't the keyboard that shortens it)
    let top = plain ? Math.max(0, vv.offsetTop) : 0, bottom = plain ? vv.offsetTop + vv.height : ih;
    const short = !!plain && ih - vv.height > LEAST; // (the view of it shortened, the page not)
    let up = short || (win.innerWidth === wide && tall - ih > LEAST);
    if (short && inFull()) bottom -= FOOT;
    if (app > LEAST) { bottom = Math.min(bottom, ih - app); up = true; }
    if (up) guess = false; // (someone does say: theirs from here on, its going away too)
    if (guess) { bottom = Math.round(ih * (ih > win.innerWidth ? GUESS.tall : GUESS.wide)); up = true; }
    return { top, bottom, up };
  };

  // Set by the card itself since (put back in its corner as the screen changed): that's its own now, and it's not slid.
  const same = () => { if (card.style.translate !== put) { own = shiftOf(card); put = card.style.translate; lift = 0; } };
  const slide = (to) => {
    const z = card.currentCSSZoom || 1, from = downBy(card), at = own.y - to / z; // (drawn larger by zoom, as the Lab's rules are)
    card.style.translate = to ? `${own.x} ${at}px` : own.was;
    put = card.style.translate;
    lift = to;
    slid = win.performance.now();
    if (Math.abs(from - at) * z < 1 || !card.animate) return;
    if (win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    card.animate([{ translate: `${own.x} ${from}px` }, { translate: `${own.x} ${at}px` }], GLIDE);
  };
  const back = () => { if (card && card.isConnected) { same(); if (lift) slide(0); } };
  const letGo = () => {
    back();
    field = null; card = null; lift = 0; guess = false; spots = null;
    win.clearTimeout(late); win.clearInterval(tick);
    late = 0; tick = 0;
  };
  const there = () => { if (field && (!field.isConnected || doc.activeElement !== field)) letGo(); return !!field; };
  const place = () => {
    if (!there()) return;
    scrolled = false;
    const now = win.performance.now();
    if (now - holding < 3000 || now < calm) return; // (a finger on it: looked at again a moment after, by the tick)
    const see = seen();
    if (!see.up) { back(); return; }
    same();
    const z = card.currentCSSZoom || 1, by = (downBy(card) - own.y) * z;
    const f = field.getBoundingClientRect(), p = partOf(field, card).getBoundingClientRect();
    // (Clear already, with what it's slid by, a keyboard still up: let be. A
    // browser that brings the field into view itself does it by moving its
    // own view of the page a moment after, and the two would pull about.)
    if (lift && Math.abs(by + lift) < 1 && p.top >= see.top && p.bottom <= see.bottom - 2) return;
    // All of the group if there's room for it; if not, the field.
    let to = p.bottom - by + MARGIN - see.bottom;
    to = Math.min(to, f.top - by - see.top - MARGIN);
    to = Math.max(0, to, Math.min(f.bottom - by + 4 - see.bottom, f.top - by - see.top));
    to = Math.round(to);
    if (Math.abs(to - lift) >= 1) slide(to);
  };

  // A finger in a field: whoever knows of the keyboard says so soon; in full screen perhaps no one does.
  const wait = () => {
    win.clearTimeout(late);
    if (guess) return; // (a tap to move the cursor: it's still there)
    late = win.setTimeout(() => {
      if (!field || seen().up || !onTouch() || !inFull()) return;
      guess = true;
      place();
    }, LATE_MS);
  };
  const take = (el) => {
    if (el !== field) {
      back();
      if (win.innerHeight > tall || win.innerWidth !== wide) { tall = win.innerHeight; wide = win.innerWidth; }
      field = el; card = cardOf(el); lift = 0;
      own = shiftOf(card); put = card.style.translate;
      bringIn(field, card);
      if (!tick) tick = win.setInterval(() => { if (!there()) return; if (!scrolled) place(); note(); }, 250); // (a line come or gone on the card, the field taken away)
    }
    if (win.performance.now() - touched < 1500) wait();
    place();
  };

  const onIn = (e) => { win.clearTimeout(leaving); if (isTextField(e.target)) take(e.target); else if (field) letGo(); };
  // (A press on Save takes the cursor out of the field first: a moment, for the press to land where it was made.)
  const onOut = () => { win.clearTimeout(leaving); leaving = win.setTimeout(() => { if (field && doc.activeElement !== field) letGo(); }, 120); };
  // What can be pressed on the card and where it stands, at rest: { at (when), top, all }.
  const note = () => {
    const now = win.performance.now();
    if (!card || now - slid < GLIDE.duration + 40) return;
    const top = card.getBoundingClientRect().top;
    // (Moved, and not by the slide: where things stood is kept a look longer, for a finger on its way.)
    if (spots && spots.at > slid && !spots.old && Math.abs(top - spots.top) > 3) { spots.old = true; return; }
    spots = { at: now, top, all: [...card.querySelectorAll(PRESSES)].map((el) => ({ el, r: el.getBoundingClientRect() })) };
  };
  const pressOn = (el, on) => { const b = el && el.closest ? el.closest(PRESSES) : null; return b && on.contains(b) ? b : null; };
  const onDown = (e) => {
    press = null;
    if (e.pointerType === "mouse") return;
    const now = win.performance.now();
    touched = now;
    if (field && e.target === field) wait();
    if (!there()) return;
    // Moved since it was last looked at, by the page, or by the slide this moment: the finger's on what stood there.
    const top = card.getBoundingClientRect().top, moved = !!spots && Math.abs(top - spots.top) > 3 && (spots.at > slid || now - slid < AIM_MS);
    const was = moved ? spots.all.find(({ r }) => e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom) : null;
    const el = moved ? (was ? was.el : null) : pressOn(e.target, card);
    if (!el && !card.contains(e.target)) return;
    press = { el, moved, at: now, on: card, top };
    holding = now;
    if (moved && el && !card.contains(e.target)) e.stopImmediatePropagation(); // (no press outside the card, which would put it away)
  };
  const onUp = () => { if (holding > 0) { holding = -1e9; calm = win.performance.now() + CLICK_MS; } };
  const onCancel = () => { holding = -1e9; press = null; };
  const onClick = (e) => {
    const p = press;
    if (!p || !e.isTrusted || !e.detail) return; // (none of a finger's: passed on by this, or a key's)
    press = null; calm = 0;
    if (win.performance.now() - p.at > 5000 || !p.on.isConnected || (p.el && (!p.el.isConnected || p.el.contains(e.target)))) return;
    if (!p.moved && Math.abs(p.on.getBoundingClientRect().top - p.top) < 3) return; // (nothing's moved: as the browser has it)
    if (!p.el && !pressOn(e.target, p.on)) return; // (on nothing, and on nothing still)
    e.preventDefault(); e.stopImmediatePropagation();
    if (p.el) { if (isTextField(p.el)) p.el.focus(); else p.el.click(); }
  };
  const onSize = () => { if (!field) { tall = win.innerHeight; wide = win.innerWidth; } place(); };
  const onScroll = (e) => { if (card && e.target !== doc && card.contains(e.target)) scrolled = true; };
  const onApp = (e) => { app = Math.max(0, Number(e.detail && e.detail.height) || 0); place(); };

  doc.addEventListener("focusin", onIn);
  doc.addEventListener("focusout", onOut);
  doc.addEventListener("pointerdown", onDown, true);
  doc.addEventListener("pointerup", onUp, true);
  doc.addEventListener("pointercancel", onCancel, true);
  doc.addEventListener("click", onClick, true);
  doc.addEventListener("input", place);
  doc.addEventListener("scroll", onScroll, true);
  doc.addEventListener("fullscreenchange", onSize);
  win.addEventListener("resize", onSize);
  win.addEventListener(KEYBOARD_EVENT, onApp);
  if (vv) { vv.addEventListener("resize", place); vv.addEventListener("scroll", place); }
  if (isTextField(doc.activeElement)) take(doc.activeElement);
  return () => {
    letGo();
    win.clearTimeout(leaving);
    doc.removeEventListener("focusin", onIn);
    doc.removeEventListener("focusout", onOut);
    doc.removeEventListener("pointerdown", onDown, true);
    doc.removeEventListener("pointerup", onUp, true);
    doc.removeEventListener("pointercancel", onCancel, true);
    doc.removeEventListener("click", onClick, true);
    doc.removeEventListener("input", place);
    doc.removeEventListener("scroll", onScroll, true);
    doc.removeEventListener("fullscreenchange", onSize);
    win.removeEventListener("resize", onSize);
    win.removeEventListener(KEYBOARD_EVENT, onApp);
    if (vv) { vv.removeEventListener("resize", place); vv.removeEventListener("scroll", place); }
  };
}
