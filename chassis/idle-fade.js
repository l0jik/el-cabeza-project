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
   no more than any other several: ElCabeza3D's manyFingers.) */
import { useEffect } from "react";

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

/* While `on` (a game being played: not before its Begin, nor a replay,
   nor the walkthrough), the stillness is timed, and a four-finger tap
   puts the controls away or brings them back; off, the controls are up
   and stay up. */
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
    // (Away, they stay away: the touches that wake them above are
    // nothing to ec-ui-off. Back, they're up and the clock starts again.)
    const stopTaps = fourFingerTaps(doc, () => {
      if (root.classList.contains("ec-ui-off")) { root.classList.remove("ec-ui-off"); wake(); }
      else root.classList.add("ec-ui-off");
    });
    return () => {
      clearTimeout(timer);
      if (ms > 0) EVENTS.forEach((e) => window.removeEventListener(e, wake, { capture: true }));
      stopTaps();
      root.classList.remove("ec-idle", "ec-ui-off");
    };
  }, [on]);
}
