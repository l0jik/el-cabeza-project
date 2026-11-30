/* The board alone after a moment's stillness (user: "During gameplay, if
   the board is not touched for 4 seconds, all hover-over menus, navpads,
   or displays disappear. They fade out quickly. If the board is touched
   again to rotate it or anything, they will come back as per normal. This
   allows careful scrutiny or study of the current game state without
   distraction.").

   In a game, IDLE_MS with nothing pressed, moved, scrolled or typed: the
   page gets html.ec-idle, and every control and read-out resting over the
   board (IDLE_UI: the corners, the points, the turn's line and its Undo,
   the corner menu's tab, the world's title, the piece in the corner, the
   music, the phone's bar, the Lab's read-out and its bar of directions,
   the City's clock...) fades
   out quickly, and lets a press through to the board. The first touch
   anywhere brings them all straight back, and that touch does what it
   would have anyway (turns the view, picks a piece).

   Never while something's open or asking (KEEP_UP: a menu, a sheet, a
   question, the check alert, the tour, the result), nor in a story scene,
   which hides the game's controls itself: then it waits, and looks again
   a moment later. ElCabeza3D says when a game's in play (useIdleFade).

   A browser driven by a test (navigator.webdriver) has it only when the
   test asks, window.__EC_IDLE_MS__ (ms): a test that waits more than four
   seconds and then presses a corner would find it faded and let through.

   And on a touch screen, put away till asked back (user: "a 3-finger tap
   will toggle the UI on or off. It will time out automatically as before,
   but if I want it, it might off until it's turned back on again ...
   Let's make it a 4-finger tap."): a tap with four fingers puts the same
   controls away (html.ec-ui-off) and they stay away, whatever's touched,
   till another four-finger tap brings them back, timed out after four
   seconds' stillness again from then. In a game only: its end, or the
   next one's Begin, brings them back. (The four fingers are the board's
   no more than any other several: ElCabeza3D's manyFingers.)

   And from a keyboard, the H key (user: "Add a keyboard equivalent of the
   four-finger tap: the H key"): the same, H puts them away and they stay
   away, whatever the mouse does, till H again; Escape brings them back
   too, a way out for anyone who put them away by mistake. Not while
   typing in a field, with Ctrl, Cmd or Alt held, or as a held key
   repeats. The Lab's own H, Hide interface, is this one now
   (apps/lab.jsx). And never hidden (user: "we don't do hidden gestures"):
   the in-game menu's Hide controls · H (the dock's button, the menu ring
   and the phone bar's menu read it) puts them away too, saying how to
   bring them back (hideControls, below). */
import { useEffect } from "react";
import { t } from "./i18n.js";

export const IDLE_MS = 4000;

// What fades: by test id, and the few the chassis marks otherwise.
const IDLE_IDS = [
  "points-counter", "turn-status", "turn-buttons-float", "undo-move-float", "stop-here-float",
  "piece-card", "why-not", "why-not-pointer", "unused-points-note", "online-status",
  "room-view-corner", "focus-corner", "action-corner", "how-to-play", "dock-corner",
  "music-chip", "shell-bar", "shell-hint", "ciudad-time-chip", "toggle-hint",
];
export const IDLE_UI = [
  ...IDLE_IDS.map((id) => `[data-testid="${id}"]`),
  // (Closed: open, it's being read.)
  '[data-testid="corner-menu"]:not([data-open="true"])',
  '[data-testid="lab-hud"]:not([data-compact="open"])',
  // (The Lab's bar of directions, LAB 02 MONOLITH ‹ ›, apps/lab.jsx: user,
  // with it ringed after a four-finger tap, "the circled menu in red did
  // not disappear".)
  '[data-testid="lab-bar"]',
  "[data-masthead]", "[data-fullscreen-toggle]", "[data-dock-piece]",
];
export const IDLE_UI_CSS = `html:is(.ec-idle, .ec-ui-off) :is(${IDLE_UI.join(", ")}) {
  opacity: 0 !important; pointer-events: none !important; transition: opacity 0.35s ease !important;
}`;

// Open or asking: the controls stay while any of these is up.
const KEEP_UP = [
  '[data-testid="dock-panel"][data-open="true"]', '[data-testid="corner-menu"][data-open="true"]',
  '[data-testid="lab-hud"][data-compact="open"]', '[data-testid="info-overlay"][data-open="true"]',
  '[data-testid="menu-fan"]', '[data-testid="sound-menu"]', '[data-testid="music-panel"]',
  '[data-testid="movelog-sheet"]', '[data-testid="saves-sheet"]', '[data-testid="replay-sheet"]',
  '[data-testid="online-panel"]', '[data-testid="end-turn-ask"]', '[data-testid="new-game-choice"]',
  '[data-testid="change-rules-ask"]', '[data-testid="check-alert"]', '[data-testid="tour-card"]',
  '[data-testid="victory-placard"]', '[data-testid="replay-speed-menu"]', '[data-testid="lab-panel"]',
].join(", ");
// A story scene has the screen (ElCabeza3D's STORY_SCENES): it hides the
// game's controls its own way.
const SCENES = [
  "html.ec-tv-visit", "html.ec-hall-scene", "html.ec-den-lock", "html.ec-home-card", "html.ec-settle",
  "html.ec-order-paper", "html.ec-commercial", "html.ec-summon", "html.ec-den-call",
];

// (Most of the sheets are always in the page, faded out or hidden till
// they're wanted: up is on the screen, seen.)
function shown(el) {
  if (!el.getClientRects().length) return false;
  for (let e = el; e && e.nodeType === 1 && e !== el.ownerDocument.documentElement; e = e.parentElement) {
    const cs = getComputedStyle(e);
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) < 0.05) return false;
  }
  return true;
}
function held(doc) {
  if ([...doc.querySelectorAll(KEEP_UP)].some(shown)) return true;
  const root = doc.documentElement;
  if (SCENES.some((s) => root.matches(s))) return true;
  try { return !!doc.querySelector(".den-trip, .den-ending, .td-clerk-layer"); } catch (e) { return false; }
}

/* The four-finger tap: four fingers down together, none of them moving
   far, all of them up again within FOUR_TAP_MS of the first touching
   (timed by the touches' own timestamps, as the board's two-finger tap
   is). A fifth finger, a slide, a hold or a touch the browser takes over
   (touchcancel) is no such tap. */
export const FOUR_TAP_MS = 600;
const FOUR_TAP_MOVE_PX = 28;
function fourFingerTaps(doc, onTap) {
  let tap = null; // { at, most, far, from: Map(id -> {x, y}) } while any finger is down
  const opts = { capture: true, passive: true };
  const start = (ev) => {
    if (!tap) tap = { at: ev.timeStamp, most: 0, far: false, from: new Map() };
    for (const t of ev.changedTouches) tap.from.set(t.identifier, { x: t.clientX, y: t.clientY });
    tap.most = Math.max(tap.most, ev.touches.length);
  };
  const move = (ev) => {
    if (!tap) return;
    for (const t of ev.changedTouches) {
      const f = tap.from.get(t.identifier);
      if (f && Math.hypot(t.clientX - f.x, t.clientY - f.y) > FOUR_TAP_MOVE_PX) tap.far = true;
    }
  };
  const end = (ev) => {
    if (!tap || ev.touches.length) return;
    const t = tap;
    tap = null;
    if (ev.type === "touchend" && t.most === 4 && !t.far && ev.timeStamp - t.at < FOUR_TAP_MS) onTap();
  };
  doc.addEventListener("touchstart", start, opts);
  doc.addEventListener("touchmove", move, opts);
  doc.addEventListener("touchend", end, opts);
  doc.addEventListener("touchcancel", end, opts);
  return () => {
    doc.removeEventListener("touchstart", start, opts);
    doc.removeEventListener("touchmove", move, opts);
    doc.removeEventListener("touchend", end, opts);
    doc.removeEventListener("touchcancel", end, opts);
  };
}

/* The H key and Escape (window, capture: before any other key's handler,
   so a menu's own Escape stopping the key doesn't keep this one from it).
   onH: H pressed; onEscape: Escape pressed while the controls are away.
   That Escape brings them back and that's all it does: the controls are
   what's missing, so it isn't also Focus turned off or a sheet shut (a
   second Escape does those). */
const typing = (el) => !!el && el.nodeType === 1 && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
function hKey(win, root, onH, onEscape) {
  const onKey = (e) => {
    if (e.key === "Escape") {
      if (root.classList.contains("ec-ui-off")) { e.stopImmediatePropagation(); onEscape(); }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing) return;
    if (typing(e.target) || typing(win.document.activeElement)) return;
    // (The key that says H; on a keyboard with no Latin letters, the key
    // where H is.)
    const k = e.key || "";
    if (k === "h" || k === "H" || (!/^[a-z]$/i.test(k) && e.code === "KeyH")) onH();
  };
  win.addEventListener("keydown", onKey, true);
  return () => win.removeEventListener("keydown", onKey, true);
}

/* The controls put away from elsewhere: the in-game menu's Hide controls
   (the dock's button, the menu ring, the phone bar's menu), the Lab's
   panel. Only while a game's in play (useIdleFade on): else nothing, and
   false. `say`: the way back said for a moment, as it's not been seen
   (H or Esc on a keyboard, four fingers on a touch screen). */
let controls = null; // { put(off) } while a game's in play
export const CONTROLS_EVENT = "el-cabeza:controls"; // detail { can, off }
const told = (off) => { try { window.dispatchEvent(new CustomEvent(CONTROLS_EVENT, { detail: { can: !!controls, off: !!off } })); } catch (e) { /* none listening */ } };
export const controlsCanHide = () => !!controls;
export const controlsHidden = () => typeof document !== "undefined" && document.documentElement.classList.contains("ec-ui-off");
export function hideControls({ say = false } = {}) {
  if (!controls) return false;
  controls.put(true);
  if (say) sayWayBack(document);
  return true;
}
export function showControls() { if (controls) controls.put(false); }
let note = null;
function sayWayBack(doc) {
  if (note) note.remove();
  const touch = !!(window.matchMedia && window.matchMedia("(hover: none) and (pointer: coarse)").matches);
  const el = doc.createElement("div");
  el.setAttribute("data-testid", "controls-hidden-note");
  el.setAttribute("role", "status");
  // (In the player's language already: the page's lookup leaves it be.)
  el.setAttribute("data-said", "");
  el.textContent = touch ? t("Controls hidden. Tap with four fingers to bring them back.") : t("Controls hidden. Press H or Esc to bring them back.");
  el.style.cssText = "position:fixed;left:50%;bottom:max(28px, calc(env(safe-area-inset-bottom) + 16px));transform:translateX(-50%);z-index:1200;max-width:calc(100vw - 32px);box-sizing:border-box;"
    + "padding:10px 18px;border-radius:999px;background:rgba(14,14,16,0.84);color:#fff;font:600 14px/1.35 system-ui, -apple-system, 'Segoe UI', sans-serif;text-align:center;pointer-events:none;"
    + "opacity:0;transition:opacity 0.3s ease;";
  doc.body.appendChild(el);
  note = el;
  requestAnimationFrame(() => { el.style.opacity = "1"; });
  setTimeout(() => { el.style.opacity = "0"; }, 3000);
  setTimeout(() => { el.remove(); if (note === el) note = null; }, 3400);
}

/* While `on` (a game being played: not before its Begin, nor a replay,
   nor the walkthrough), the stillness is timed, and a four-finger tap or
   the H key puts the controls away or brings them back (Escape brings
   them back); off, the controls are up and stay up. */
export function useIdleFade(on) {
  useEffect(() => {
    if (!on || typeof document === "undefined") return undefined;
    const asked = typeof window.__EC_IDLE_MS__ === "number" ? window.__EC_IDLE_MS__ : null;
    const ms = asked != null ? asked : typeof navigator !== "undefined" && navigator.webdriver ? 0 : IDLE_MS;
    const doc = document, root = doc.documentElement;
    let timer = 0;
    const fade = () => {
      timer = 0;
      if (held(doc)) { arm(); return; }
      root.classList.add("ec-idle");
    };
    const arm = () => { if (!(ms > 0)) return; clearTimeout(timer); timer = setTimeout(fade, ms); };
    const wake = () => { root.classList.remove("ec-idle"); arm(); };
    const EVENTS = ["pointerdown", "pointermove", "wheel", "keydown", "touchstart"];
    if (ms > 0) EVENTS.forEach((e) => window.addEventListener(e, wake, { capture: true, passive: true }));
    arm();
    // (Away, they stay away: the touches, the mouse and the keys that
    // wake them above are nothing to ec-ui-off. Back, they're up and the
    // clock starts again.)
    const put = (off) => {
      const was = root.classList.contains("ec-ui-off");
      if (off) root.classList.add("ec-ui-off");
      else { root.classList.remove("ec-ui-off"); if (note) { note.remove(); note = null; } if (was) wake(); }
      if (was !== !!off) told(off);
    };
    const toggle = () => put(!root.classList.contains("ec-ui-off"));
    controls = { put };
    told(false);
    const stopTaps = fourFingerTaps(doc, toggle);
    const stopKeys = hKey(window, root, toggle, () => put(false));
    return () => {
      clearTimeout(timer);
      if (ms > 0) EVENTS.forEach((e) => window.removeEventListener(e, wake, { capture: true }));
      stopTaps();
      stopKeys();
      controls = null;
      if (note) { note.remove(); note = null; }
      root.classList.remove("ec-idle", "ec-ui-off");
      told(false);
    };
  }, [on]);
}
