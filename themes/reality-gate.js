/* The way into a game in any reality, after the story (user: the Lab's
   pages, Lluvia, Cromo, every reality, had no way to play the non-standard
   pieces, rules and boards; "every time you move to a new reality, there
   should just be two buttons... Standard Cabeza or Cabeza Nova").

   - The gate: two buttons, the same words everywhere, each reality
     drawing them in its own look (user). El Cabeza (named so since
     2026-12-01, user: "The game name is "El Cabeza" and the new version is
     "Cabeza Nova". Refer to them both only by these names.") begins the
     classic game at once: the five pieces, the standard 10x10 board, no changes.
     Cabeza Nova opens the sheet. "Other realities" under them is the way
     back to the switcher (realities.js).
   - The sheet: everything Nova's places offer (Tienda's order form,
     Futuris's sphere, the den's catalog), together in one simple scrolling
     menu: who's playing, the pieces, the rules, the board (its size,
     squares cut out, the black holes' place, a shuffled start). Reset
     and Play at the bottom. The choices are rules-selections.js's, applied
     by beginCustomGame, as those menus do; the last ones used are kept
     (this browser) for next time.

   Only after the story (storyOver), or through a world's ?nova link
   (rulesOpen, below). The chassis shows it (a theme's `realityGate`:
   { world, deferred?, when?, story? }) when a reality mounts with no game
   under way, and again from Change rules; a deferred one waits for
   openRealityGate() (Lluvia: after its descent). React through
   createElement, as the other overlays, so it imports in plain Node. */

import { usePivotGuide, useGuideHush, flashEl } from "./pivot-guide.js";
import { FitAlert, useFitAlert, fitProblemOf } from "./fit-alert.js";
import React from "react";
// (React's, each element's words in the player's language: chassis/i18n.js.)
import { createElement } from "../chassis/i18n-jsx/jsx-runtime.js";
// (Words in the player's language: chassis/i18n.js.)
import { t as inWords, tr } from "../chassis/i18n.js";
import { createPortal } from "react-dom";
import * as THREE from "three";
import { initialPiecesFor } from "../engine/rules.js";
import { makeRoundedBox, makePolycubeSmooth } from "../engine/geometry.js";
import { PIECE_SCALE, CABEZA_SCALE, DISC_DIAM, DISC_H } from "../engine/constants.js";
import { POSES, PieceViewer } from "./piece-showcase.js";
import {
  PIECE_OPTIONS, RULE_LAWS, HOLES_LAW, ARCO_SIZES, SIZES, BIG_ARMY, BIG_ARMY_NOTE, MAX_MISSING_PAIRS, MIN_BOARD_DIM, MAX_BOARD_DIM,
  defaultSelections, standardSelections, cloneSelections, normalizeSelections, totalPieces, toggleLaw, allLawsOn, setAllLaws, setShove, shoveNow, shoveShown, lawWarnings,
  beginCustomGame, fillSpots, randomizeSpots, refreshSpots, spotProblem, mirrorCell, missingCellsOf, holeCellsOf, boardLabel, clampDim, pieceTypeOf,
  holeSetsOf, setHoleSets, holeSpotsAfterTap, SPOT_PROBLEMS, holeSetsText, HOLE_ANY_EXIT, PIVOT_PAST_EDGE, HALF_START,
} from "./rules-selections.js";
import { WORLDS, createRealitiesMenu, goToWorld, REALITIES_VISIT_KEY } from "./realities.js";
import { shoveOf } from "../chassis/shove-settings.js";
import { sideNamesFor, sideLabel, sideDotStyle } from "./side-names.js";
import { readPresets, readRecent, savePreset, removePreset, rulesKey, onPresetsChange, readyToUse, suggestName, describeSetup, whenLabel, withName, NAME_MAX } from "./presets.js";

const h = createElement;

/* ------------------------------------------------------------ when */

const STORY_KEY = "el-cabeza:story";
export function storyOver() {
  // (Or come here from the realities menu this visit: realities.js goToWorld.)
  try { if (window.sessionStorage.getItem(REALITIES_VISIT_KEY) === "1") return true; } catch (e) { /* the record, then */ }
  try { const s = JSON.parse(window.localStorage.getItem(STORY_KEY) || "null"); return !!(s && s.ended); } catch (e) { return false; }
}
/* A link straight to a world's Cabeza Nova menu (user, of the Lab: "there
   is no way to access rules other than the standard game. What is a
   solution here?"; of the options, "Go with A + B", A being this): ?nova
   on the page of any world with the two buttons opens the menu as the
   world comes up, whatever the story, for testing and for sharing. The
   rules stay open for the rest of the visit (this tab), the two buttons
   and Change rules with them; the story itself is untouched (Other
   realities still waits for it), and Nova's own places, where the story
   decides (their gate's `story`), don't take it. Read once, by the first
   world that asks, and the word dropped from the address. */
export const NOVA_LINK_KEY = "el-cabeza:nova-link";
let novaLink = null; // this load came by the link (null: not read yet)
let novaLinkSheet = false; // ...and its menu is still to open
function readNovaLink() {
  if (novaLink !== null) return novaLink;
  novaLink = false;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has("nova")) {
      novaLink = novaLinkSheet = true;
      url.searchParams.delete("nova");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      try { window.sessionStorage.setItem(NOVA_LINK_KEY, "1"); } catch (e) { /* this load only, then */ }
    }
  } catch (e) { /* no address to read */ }
  return novaLink;
}
/* Whether the rules may be chosen here: the two buttons as a world comes
   up, and Change rules. After the story; or, but for a place of the
   story's (`gate.story`), this visit's ?nova link. */
export function rulesOpen(gate = null) {
  if (storyOver()) return true;
  if (gate && gate.story) return false;
  if (readNovaLink()) return true;
  try { return window.sessionStorage.getItem(NOVA_LINK_KEY) === "1"; } catch (e) { return false; }
}
/* The stage the gate opens on: Cabeza Nova's menu the first time after
   the link, the two buttons after that (or as asked). */
export function gateStage(asked = null) {
  if (asked) return asked;
  readNovaLink();
  if (novaLinkSheet) { novaLinkSheet = false; return "nova"; }
  return "choose";
}
export const GATE_EVENT = "el-cabeza:reality-gate";
// Opens the gate (a deferred one, or again): { stage: "choose" | "nova" }.
export function openRealityGate(detail = {}) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(GATE_EVENT, { detail }));
}

/* The switcher from anywhere: the realities menu over the page. `world`:
   this reality's id ("You are here"); `novaGo`: in Nova, its own places
   switch in place. */
export function openRealities(world, novaGo = null, onStay = null) {
  const w = WORLDS.find((x) => x.id === world);
  const open = () => createRealitiesMenu({
    current: w && w.nova ? w.nova : null, currentId: world,
    onPick: (pick) => goToWorld(pick, novaGo), onStay,
  });
  // A page may play something out first (setRealitiesPrelude: Parrish's
  // closing music, the painting fading), then open the menu.
  if (prelude) { prelude(open); return null; }
  return open();
}
let prelude = null;
// prelude(open): call open() when ready (once). null: none.
export function setRealitiesPrelude(fn) { prelude = fn; }
// A theme's corner button for it (the chassis's theme.cornerAction).
export const realitiesCorner = (world, novaGo = null) => () => (storyOver() ? { label: "Other realities", onClick: () => openRealities(world, novaGo) } : null);

/* ------------------------------------------------------------ the looks */

/* Each reality's way of drawing it, as CSS variables. The Lab's nine
   take their own design tokens (themes/lab/css.js puts them on the page). */
const LOOKS = {
  den: {
    backdrop: "rgba(20,12,6,0.58)", surface: "#F3E7CD", ink: "#2B1D12", muted: "#6B5843", accent: "#B4501A", accentInk: "#FFF4E2",
    line: "rgba(43,29,18,0.32)", lineW: "1.5px", radius: "8px", display: "'Fraunces', Georgia, serif", displayWeight: 800, body: "'Libre Franklin', 'Helvetica Neue', Arial, sans-serif",
    shadow: "0 24px 60px rgba(10,6,3,0.55)", glow: "none", case: "none", track: "0.01em", cellA: "#E3CDA2", cellB: "#B98A5B",
  },
  futuris: {
    backdrop: "rgba(2,4,8,0.62)", surface: "rgba(8,11,16,0.94)", ink: "#DDF6FF", muted: "#7FA3B8", accent: "#22E4FF", accentInk: "#02070B",
    line: "rgba(34,228,255,0.42)", lineW: "1px", radius: "3px", display: "'Chakra Petch', 'Barlow', sans-serif", displayWeight: 700, body: "'Chakra Petch', 'Barlow', sans-serif",
    shadow: "0 0 34px rgba(34,228,255,0.28), 0 20px 50px rgba(0,0,0,0.6)", glow: "0 0 10px rgba(34,228,255,0.75)", case: "uppercase", track: "0.14em", cellA: "#0E2230", cellB: "#081620",
  },
  store: {
    backdrop: "rgba(26,18,11,0.55)", surface: "#EFE6CD", ink: "#2E2118", muted: "#6E5D4A", accent: "#A33F33", accentInk: "#F7EEDB",
    line: "rgba(46,33,24,0.45)", lineW: "1.5px", radius: "2px", display: "'Bodoni Moda', Didot, Georgia, serif", displayWeight: 800, body: "'Libre Franklin', 'Franklin Gothic Medium', Arial, sans-serif",
    shadow: "0 24px 60px rgba(10,6,3,0.55)", glow: "none", case: "none", track: "0.01em", cellA: "#D8BD8E", cellB: "#9C6B45",
  },
  lluvia: {
    backdrop: "rgba(3,2,6,0.66)", surface: "rgba(10,7,16,0.95)", ink: "#F3ECFF", muted: "#B9B2C8", accent: "#FF3DBB", accentInk: "#FFF4FB",
    line: "rgba(255,61,187,0.5)", lineW: "1.5px", radius: "4px", display: "'Saira Extra Condensed', 'Saira Condensed', sans-serif", displayWeight: 800, body: "'Saira Condensed', system-ui, sans-serif",
    shadow: "0 0 30px rgba(255,61,187,0.3), 0 20px 50px rgba(0,0,0,0.6)", glow: "0 0 4px rgba(255,255,255,0.8), 0 0 12px #ff3dbb", case: "uppercase", track: "0.1em", cellA: "#1C1430", cellB: "#110B1F",
  },
  cromo: {
    backdrop: "rgba(5,5,6,0.62)", surface: "rgba(20,21,24,0.97)", ink: "#E9EAEC", muted: "#9A9DA3", accent: "#D4D8DE", accentInk: "#0B0B0C",
    line: "rgba(233,234,236,0.2)", lineW: "1px", radius: "3px", display: "'Michroma', 'Barlow', sans-serif", displayWeight: 400, body: "'Barlow', system-ui, sans-serif",
    shadow: "0 24px 60px rgba(0,0,0,0.6)", glow: "none", case: "uppercase", track: "0.16em", cellA: "#3A3C41", cellB: "#25262A",
  },
  plano: {
    backdrop: "rgba(6,18,42,0.6)", surface: "#1D4C8A", ink: "#EEF6FF", muted: "#A9C6EC", accent: "#EEF6FF", accentInk: "#0F2A52",
    line: "rgba(238,246,255,0.6)", lineW: "1.5px", radius: "0px", display: "'Architects Daughter', 'IBM Plex Mono', monospace", displayWeight: 400, body: "'IBM Plex Mono', 'DejaVu Sans Mono', monospace",
    shadow: "0 0 0 3px #1D4C8A, 0 0 0 4.5px rgba(238,246,255,0.55), 0 24px 60px rgba(4,12,30,0.6)", glow: "none", case: "uppercase", track: "0.08em", cellA: "#2A5D9E", cellB: "#163F75",
  },
  luna: {
    backdrop: "rgba(2,4,8,0.64)", surface: "rgba(13,17,24,0.97)", ink: "#E8ECF2", muted: "#9AA6B6", accent: "#FF7A1A", accentInk: "#0B0D12",
    line: "rgba(232,236,242,0.22)", lineW: "1px", radius: "6px", display: "'Jost', 'Futura', 'Century Gothic', sans-serif", displayWeight: 600, body: "'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif",
    shadow: "0 0 0 1px rgba(255,122,26,0.18), 0 24px 60px rgba(0,0,0,0.7)", glow: "none", case: "uppercase", track: "0.16em", cellA: "#8A8780", cellB: "#5F5C56",
  },
  // Noir: a title card, white on black, the one red of the HOTEL sign
  noir: {
    backdrop: "rgba(0,0,0,0.66)", surface: "rgba(14,14,15,0.97)", ink: "#ECECEC", muted: "#A2A2A2", accent: "#ECECEC", accentInk: "#0B0B0C",
    line: "rgba(236,236,236,0.4)", lineW: "1px", radius: "0px", display: "'Bebas Neue', 'Oswald', Impact, sans-serif", displayWeight: 400, body: "'Courier Prime', 'Courier New', monospace",
    shadow: "0 0 0 3px #0B0B0C, 0 0 0 4px rgba(236,236,236,0.35), 0 24px 60px rgba(0,0,0,0.75)", glow: "none", case: "uppercase", track: "0.14em", cellA: "#3A3A3A", cellB: "#1E1E1E",
  },
  // Ciudad: a street's name sign, white on the slate's blue, the city's white panels
  ciudad: {
    backdrop: "rgba(30,40,52,0.5)", surface: "#F4F4F0", ink: "#24313D", muted: "#5E6E7E", accent: "#2F4458", accentInk: "#FFFFFF",
    line: "rgba(36,49,61,0.22)", lineW: "1px", radius: "8px", display: "'Overpass', 'Arial Narrow', Arial, sans-serif", displayWeight: 800, body: "'Overpass', 'Helvetica Neue', Arial, sans-serif",
    shadow: "0 0 0 1px rgba(36,49,61,0.12), 0 24px 60px rgba(16,24,34,0.35)", glow: "none", case: "uppercase", track: "0.1em", cellA: "#BCBAB4", cellB: "#5A6A78",
  },
  parrish: {
    backdrop: "rgba(8,14,38,0.55)", surface: "#F6ECD6", ink: "#1D2C5E", muted: "#5A6A9A", accent: "#1D2C5E", accentInk: "#F2D293",
    line: "rgba(201,150,59,0.7)", lineW: "1px", radius: "2px", display: "'Cinzel', Georgia, serif", displayWeight: 700, body: "'Cormorant Garamond', Georgia, serif",
    shadow: "0 24px 60px rgba(8,14,38,0.55)", glow: "none", case: "uppercase", track: "0.08em", cellA: "#E8B75A", cellB: "#2348A8",
  },
  lab: {
    backdrop: "rgba(0,0,0,0.45)", surface: "var(--surface, #fff)", ink: "var(--panel-ink, #111)", muted: "var(--text-secondary, #555)",
    accent: "var(--accent-primary, #e63946)", accentInk: "var(--surface, #fff)", line: "var(--border-color, #111)", lineW: "var(--border-width, 1px)",
    radius: "var(--radius, 0px)", display: "var(--font-display, var(--font-body, system-ui))", displayWeight: "var(--display-weight, 800)", body: "var(--font-body, system-ui)",
    shadow: "var(--shadow, 0 20px 50px rgba(0,0,0,0.35))", glow: "none", case: "var(--label-case, none)", track: "var(--label-tracking, 0.04em)",
    cellA: "var(--board-surface, #ddd)", cellB: "var(--board-grid, #999)",
  },
};
const lookOf = (world) => LOOKS[world] || (String(world).startsWith("lab-") ? LOOKS.lab : String(world).startsWith("parrish") ? LOOKS.parrish : LOOKS.den);
// The too-many-pieces pop-up (fit-alert.js) in the same look; its warning
// in the look's accent, or where that's a grey or a white, a colour that
// warns and belongs (Noir's HOTEL red, the blueprint's yellow pencil).
const FIT_WARN = { futuris: "#FFB454", cromo: "#FFB454", plano: "#FFD27A", noir: "#E5392D", ciudad: "#C2412C", parrish: "#A33F33" };
const fitLookOf = (world) => {
  const L = lookOf(world);
  const key = LOOKS[world] ? world : String(world).startsWith("parrish") ? "parrish" : null;
  return {
    backdrop: L.backdrop, surface: L.surface, ink: L.ink, muted: L.muted, accent: L.accent, accentInk: L.accentInk, warn: FIT_WARN[key] || L.accent, line: L.line, lineW: L.lineW,
    radius: L.radius, display: L.display, displayWeight: L.displayWeight, body: L.body, caps: L.case, track: L.track, glow: L.glow, shadow: L.shadow,
  };
};
const varsOf = (L) => ({
  "--rg-backdrop": L.backdrop, "--rg-surface": L.surface, "--rg-ink": L.ink, "--rg-muted": L.muted, "--rg-accent": L.accent, "--rg-accent-ink": L.accentInk,
  "--rg-line": L.line, "--rg-line-w": L.lineW, "--rg-radius": L.radius, "--rg-display": L.display, "--rg-display-weight": L.displayWeight, "--rg-body": L.body,
  "--rg-shadow": L.shadow, "--rg-glow": L.glow, "--rg-case": L.case, "--rg-track": L.track, "--rg-cell-a": L.cellA, "--rg-cell-b": L.cellB,
});

const CSS = `
.rg-layer { position: fixed; inset: 0; z-index: 1500; display: flex; align-items: center; justify-content: center; box-sizing: border-box;
  padding: max(16px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom)); background: var(--rg-backdrop);
  font-family: var(--rg-body); color: var(--rg-ink); animation: rgIn 0.45s ease both; }
.rg-layer *, .rg-layer *::before, .rg-layer *::after { box-sizing: border-box; }
@keyframes rgIn { from { opacity: 0; } }
.rg-choose { width: min(420px, 100%); display: flex; flex-direction: column; gap: 12px; padding: 22px 18px 16px; background: var(--rg-surface);
  border: var(--rg-line-w) solid var(--rg-line); border-radius: var(--rg-radius); box-shadow: var(--rg-shadow); }
.rg-kicker { text-align: center; font: 600 12px/1.2 var(--rg-body); letter-spacing: 0.16em; text-transform: uppercase; color: var(--rg-muted); }
.rg-big { appearance: none; display: flex; flex-direction: column; align-items: flex-start; gap: 4px; width: 100%; min-height: 76px; padding: 14px 18px; cursor: pointer;
  border: var(--rg-line-w) solid var(--rg-line); border-radius: var(--rg-radius); background: transparent; color: var(--rg-ink); text-align: left;
  transition: transform 0.15s ease, box-shadow 0.15s ease, background-color 0.15s ease; }
.rg-big:hover { transform: translateY(-1px); box-shadow: 0 0 0 1px var(--rg-accent); }
.rg-big:active { transform: translateY(1px); }
.rg-big.rg-nova { background: var(--rg-accent); color: var(--rg-accent-ink); border-color: var(--rg-accent); }
.rg-big-t { font-family: var(--rg-display); font-weight: var(--rg-display-weight); font-size: clamp(22px, 5.4vw, 27px); line-height: 1.05;
  text-transform: var(--rg-case); letter-spacing: var(--rg-track); text-shadow: var(--rg-glow); }
.rg-big.rg-nova .rg-big-t { text-shadow: none; }
.rg-big-s { font: 400 14px/1.35 var(--rg-body); opacity: 0.82; }
.rg-link { appearance: none; align-self: center; min-height: 40px; padding: 0 12px; border: none; background: transparent; color: var(--rg-muted); cursor: pointer;
  font: 600 14px/1 var(--rg-body); letter-spacing: 0.04em; text-decoration: underline; text-underline-offset: 3px; }
.rg-layer button:focus-visible { outline: 2px solid var(--rg-accent); outline-offset: 2px; }
/* The sheet: up from the bottom on a phone, a panel on a wide screen. */
.rg-layer.rg-sheet-on { align-items: flex-end; padding-bottom: 0; }
@media (min-width: 700px) and (min-height: 560px) { .rg-layer.rg-sheet-on { align-items: center; padding-bottom: 16px; } }
.rg-sheet { width: min(600px, 100%); max-height: calc(100dvh - max(16px, env(safe-area-inset-top)) - 8px); display: flex; flex-direction: column;
  background: var(--rg-surface); border: var(--rg-line-w) solid var(--rg-line); border-radius: var(--rg-radius) var(--rg-radius) 0 0; box-shadow: var(--rg-shadow);
  animation: rgUp 0.42s cubic-bezier(.2,.8,.2,1) both; overflow: hidden; }
@media (min-width: 700px) and (min-height: 560px) { .rg-sheet { border-radius: var(--rg-radius); max-height: calc(100dvh - 32px); } }
@keyframes rgUp { from { transform: translateY(40px); opacity: 0; } }
.rg-head { display: grid; grid-template-columns: 44px minmax(0, 1fr) 44px; align-items: center; padding: 10px 8px 8px; border-bottom: var(--rg-line-w) solid var(--rg-line); }
.rg-head h2 { margin: 0; text-align: center; font-family: var(--rg-display); font-weight: var(--rg-display-weight); font-size: 22px; line-height: 1.1;
  text-transform: var(--rg-case); letter-spacing: var(--rg-track); text-shadow: var(--rg-glow); text-wrap: balance; }
.rg-icon { appearance: none; width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; border: none; background: transparent; color: var(--rg-ink); cursor: pointer; }
.rg-body { flex: 1 1 auto; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; padding: 4px 16px 18px; }
.rg-sec { padding: 14px 0 6px; border-bottom: 1px dashed var(--rg-line); }
.rg-sec:last-child { border-bottom: none; }
.rg-sec h3 { margin: 0 0 8px; font: 700 12px/1.2 var(--rg-body); letter-spacing: 0.16em; text-transform: uppercase; color: var(--rg-muted); }
/* A row's words take the room its control leaves, never less than their
   longest word; a control that won't fit beside them goes under them
   (user: a "Back 3 rows" button "overlapping the words 'pieces in'").
   Beside the words, the control sits at the right; under, at the left. */
.rg-row { display: flex; flex-wrap: wrap; align-items: center; column-gap: 10px; row-gap: 6px; min-height: 46px; padding: 3px 0; }
.rg-row > :first-child { flex: 1 1 0; min-width: min-content; }
.rg-row > :not(:first-child) { flex: 0 1 auto; max-width: 100%; }
.rg-name { font: 600 15px/1.25 var(--rg-body); }
.rg-piece-id { display: flex; align-items: center; gap: 10px; min-width: 0; }
.rg-pic { flex: none; width: 66px; height: 50px; display: flex; align-items: center; justify-content: center;
  border-radius: var(--rg-radius); background: radial-gradient(ellipse at 50% 60%, color-mix(in srgb, var(--rg-ink) 14%, transparent), transparent 70%); }
.rg-pic img { width: 66px; height: 50px; object-fit: contain; display: block; }
button.rg-pic { appearance: none; border: 0; padding: 0; color: inherit; font: inherit; cursor: zoom-in; }
button.rg-pic:disabled { cursor: default; }
button.rg-pic:focus-visible { outline: 2px solid var(--rg-accent); outline-offset: 2px; }
.rg-note { display: block; font: 400 12.5px/1.35 var(--rg-body); color: var(--rg-muted); margin-top: 2px; }
.rg-step { display: inline-flex; align-items: center; gap: 2px; }
.rg-step button { appearance: none; width: 40px; height: 40px; border: var(--rg-line-w) solid var(--rg-line); border-radius: var(--rg-radius); background: transparent; color: var(--rg-ink);
  font: 600 20px/1 var(--rg-body); cursor: pointer; }
.rg-step button:disabled { opacity: 0.3; cursor: default; }
.rg-step output { min-width: 34px; text-align: center; font: 700 17px/1 var(--rg-body); font-variant-numeric: tabular-nums; }
.rg-seg { display: flex; flex-wrap: wrap; gap: 6px; }
/* Who's playing: two columns, the computer's two sides one under the other
   in the right one (user: Computer plays Light in the right column, under
   Dark, not wrapped to the left). */
/* (Its two rows one height: with the sides' names, one can run to two
   lines where the other doesn't, "Computer plays Paper (light)" under
   "Computer plays Ink (dark)", and the pair had come out uneven.) */
.rg-seg.rg-opp { display: grid; grid-template-columns: auto auto; grid-auto-rows: 1fr; justify-content: start; }
.rg-seg.rg-opp button:nth-child(3) { grid-column: 2; }
.rg-seg button { appearance: none; min-height: 40px; padding: 0 12px; border: var(--rg-line-w) solid var(--rg-line); border-radius: var(--rg-radius); background: transparent;
  color: var(--rg-ink); font: 600 14px/1.15 var(--rg-body); cursor: pointer; }
/* (Chosen reads the way "on" does everywhere in the sheet, the switches
   and Play: in the look's accent, user.) */
.rg-seg button[aria-pressed="true"] { background: var(--rg-accent); color: var(--rg-accent-ink); border-color: var(--rg-accent); }
.rg-seg button:disabled { opacity: 0.4; cursor: default; }
/* (The track grows with its line, the same 48 x 28 inside every look, so
   the knob sits centred in it: drawn 50 x 30 for a 1px line, it sat low
   and ran out at the side under a thick one, De Stijl's 6px, user.) */
.rg-switch { appearance: none; position: relative; width: calc(48px + 2 * var(--rg-line-w)); height: calc(28px + 2 * var(--rg-line-w)); flex: none; border: var(--rg-line-w) solid var(--rg-line); border-radius: 999px; background: transparent; cursor: pointer; }
.rg-switch::after { content: ""; position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: var(--rg-muted); transition: transform 0.18s ease, background-color 0.18s ease; }
.rg-switch[aria-checked="true"] { background: var(--rg-accent); border-color: var(--rg-accent); }
.rg-switch[aria-checked="true"]::after { transform: translateX(20px); background: var(--rg-accent-ink); }
.rg-sub { padding: 2px 0 8px 12px; border-left: 2px solid var(--rg-line); margin: 0 0 6px 2px; display: flex; flex-direction: column; gap: 6px; }
.rg-warn { margin: 6px 0; padding: 8px 10px; border-left: 3px solid var(--rg-accent); font: 500 13px/1.35 var(--rg-body); }
.rg-total { font: 600 13px/1.3 var(--rg-body); color: var(--rg-muted); padding: 6px 0 2px; font-variant-numeric: tabular-nums; }
.rg-total.bad { color: var(--rg-accent); }
/* (Reset as wide as its word in the world's face, Play the rest: in a third
   of a phone's width De Stijl's wide Rubik Mono One ran out of its box
   into Play, user.) */
.rg-foot { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 10px; padding: 12px 16px max(12px, env(safe-area-inset-bottom));
  border-top: var(--rg-line-w) solid var(--rg-line); background: var(--rg-surface); }
.rg-btn { appearance: none; min-height: 52px; padding: 0 18px; border-radius: var(--rg-radius); cursor: pointer; font-family: var(--rg-display); font-weight: var(--rg-display-weight);
  font-size: 18px; text-transform: var(--rg-case); letter-spacing: var(--rg-track); white-space: nowrap; }
.rg-btn.plain { min-width: 96px; }
.rg-btn.plain { border: var(--rg-line-w) solid var(--rg-line); background: transparent; color: var(--rg-ink); }
.rg-btn.go { border: var(--rg-line-w) solid var(--rg-accent); background: var(--rg-accent); color: var(--rg-accent-ink); }
.rg-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.rg-btn[aria-disabled="true"] { opacity: 0.45; }
.rg-fit-line { grid-column: 1 / -1; appearance: none; min-height: 40px; padding: 4px 10px; border: var(--rg-line-w) solid var(--rg-accent); border-radius: var(--rg-radius); background: transparent;
  color: var(--rg-ink); font: 700 14px/1.25 var(--rg-body); text-align: left; cursor: pointer; }
.rg-small { appearance: none; min-height: 38px; padding: 0 12px; border: var(--rg-line-w) solid var(--rg-line); border-radius: var(--rg-radius); background: transparent;
  color: var(--rg-ink); font: 600 13.5px/1 var(--rg-body); cursor: pointer; }
/* The square picker. */
.rg-pick { position: fixed; inset: 0; z-index: 1510; display: flex; align-items: center; justify-content: center; padding: 12px; background: var(--rg-backdrop); }
.rg-pick-box { width: min(620px, 100%); max-height: calc(100dvh - 24px); overflow: auto; display: flex; flex-direction: column; gap: 10px; padding: 16px;
  background: var(--rg-surface); border: var(--rg-line-w) solid var(--rg-line); border-radius: var(--rg-radius); box-shadow: var(--rg-shadow); }
.rg-pick-box h3 { margin: 0; font-family: var(--rg-display); font-weight: var(--rg-display-weight); font-size: 20px; text-transform: var(--rg-case); letter-spacing: var(--rg-track); }
.rg-pick-box p { margin: 0; font: 400 13px/1.4 var(--rg-body); color: var(--rg-muted); }
.rg-side { text-align: center; font: 600 11px/1 var(--rg-body); letter-spacing: 0.14em; text-transform: uppercase; color: var(--rg-muted); }
.rg-grid { display: grid; margin: 0 auto; border: 3px solid var(--rg-line); touch-action: manipulation; }
.rg-cell { position: relative; padding: 0; border: none; margin: 0; cursor: pointer; display: flex; align-items: center; justify-content: center;
  font: 700 14px/1 var(--rg-body); color: var(--rg-ink); background: var(--rg-cell-a); }
.rg-cell.dk { background: var(--rg-cell-b); }
.rg-cell.piece::before { content: ""; position: absolute; width: 32%; height: 32%; border-radius: 50%; background: var(--rg-ink); opacity: 0.35; }
.rg-cell.banned { cursor: not-allowed; opacity: 0.45; }
.rg-cell .mk { position: relative; z-index: 1; color: var(--rg-accent); font-weight: 800; text-shadow: 0 0 2px var(--rg-surface); }
.rg-cell .mk.mirror { opacity: 0.5; }
.rg-cell .mk.rolled { outline: 1.5px dashed var(--rg-accent); outline-offset: 1px; padding: 0 2px; }
/* A black hole on the board to mark (user: as an O they were "kind of
   hard to see"): a black disc in a glowing ring, a hole and its partner in
   the same colour, the other set's pair in another. (Whether one was
   placed at random isn't drawn: a dashed ring said so, and was more
   puzzle than help, user. With two sets the buttons over the board say
   which pair a tap moves, the other pair dimmed.) */
.rg-cell .mk.bh, .rg-bh-key i, .rg-bh-status i { --bh: #FFB23F; --bh-glow: rgba(255,178,63,0.8); }
.rg-cell .mk.bh[data-set="2"], .rg-bh-key i[data-set="2"], .rg-bh-status i[data-set="2"] { --bh: #5CC8FF; --bh-glow: rgba(92,200,255,0.8); }
.rg-cell .mk.bh, .rg-bh-key i, .rg-bh-status i { border-radius: 50%; box-shadow: 0 0 7px 1px var(--bh-glow);
  background: radial-gradient(circle closest-side, #000 0 50%, #0B0B0E 57%, var(--bh) 64% 80%, rgba(0,0,0,0.85) 88%, transparent 100%); }
.rg-cell .mk.bh { width: 78%; height: 78%; opacity: 1; color: transparent; text-shadow: none; outline: none; padding: 0; transition: opacity 0.15s ease; }
.rg-cell .mk.bh.idle { opacity: 0.45; }
/* (The pair a tap places, user: "it's not clear which one you're
   selecting at any given time": its tab filled in its colour, a line
   saying so, and its two holes pulsing.) */
.rg-cell .mk.bh.live { animation: rg-bh-live 1.3s ease-in-out infinite; }
@keyframes rg-bh-live { 50% { box-shadow: 0 0 0 3px var(--bh), 0 0 16px 5px var(--bh-glow); } }
.rg-bh-status { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 1.4em; text-align: center; font: 700 14px/1.35 var(--rg-body); color: var(--rg-ink); }
.rg-bh-status i { display: inline-block; width: 16px; height: 16px; flex: none; }
.rg-bh-key { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; font: 600 12px/1.2 var(--rg-body); color: var(--rg-muted); }
.rg-bh-key button { --bh: #FFB23F; appearance: none; display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 14px; cursor: pointer;
  border: var(--rg-line-w) solid var(--rg-line); border-radius: var(--rg-radius); background: transparent; color: var(--rg-ink); font: 600 14px/1 var(--rg-body); }
.rg-bh-key button[data-set="2"] { --bh: #5CC8FF; }
.rg-bh-key button[aria-pressed="true"] { border-color: var(--bh); background: var(--bh); color: #14110C; box-shadow: 0 0 0 2px color-mix(in srgb, var(--bh) 40%, transparent), 0 0 12px var(--bh); }
.rg-bh-key button:focus-visible { outline: 2px solid var(--rg-accent); outline-offset: 2px; }
.rg-bh-key i { display: inline-block; width: 16px; height: 16px; flex: none; }
.rg-explain { margin: 0; font: 400 13px/1.45 var(--rg-body); color: var(--rg-ink); max-width: 62ch; }
.rg-pick-note { min-height: 1.35em; font: 600 13px/1.35 var(--rg-body); color: var(--rg-accent); }
.rg-pick-btns { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
/* Saved presets and Recent (Remembered): a star, the name and its line,
   Use; a recent one's star opens a name to keep it by. */
.rg-mem-id { display: flex; align-items: center; gap: 10px; min-width: 0; }
.rg-star { appearance: none; flex: none; width: 40px; height: 40px; display: inline-flex; align-items: center; justify-content: center; padding: 0; cursor: pointer;
  border: var(--rg-line-w) solid var(--rg-line); border-radius: var(--rg-radius); background: transparent; color: var(--rg-ink); font: 400 20px/1 var(--rg-body); }
.rg-star[aria-pressed="true"] { color: var(--rg-accent); border-color: var(--rg-accent); }
.rg-star:disabled { cursor: default; }
.rg-mem-sub { display: flex; flex-direction: column; gap: 6px; margin: 0 0 8px 50px; }
.rg-mem-line { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.rg-input { flex: 1 1 200px; min-width: 0; min-height: 40px; padding: 0 10px; border: var(--rg-line-w) solid var(--rg-line); border-radius: var(--rg-radius);
  background: transparent; color: var(--rg-ink); font: 600 15px/1.2 var(--rg-body); }
.rg-input:focus { outline: 2px solid var(--rg-accent); outline-offset: 1px; }
.rg-small.rg-go { background: var(--rg-accent); color: var(--rg-accent-ink); border-color: var(--rg-accent); }
.rg-mem-said { margin: 2px 0 6px; font: 600 13px/1.35 var(--rg-body); color: var(--rg-accent); }
/* The one the sheet's set to: lit, its Use filled ("✓ Selected"). */
.rg-mem-row { border-radius: var(--rg-radius); }
.rg-row.rg-now { margin: 0 -8px; padding: 3px 8px; background: color-mix(in srgb, var(--rg-accent) 14%, transparent); box-shadow: inset 0 0 0 var(--rg-line-w) var(--rg-accent); }
@media (prefers-reduced-motion: reduce) { .rg-layer, .rg-sheet { animation: none; } .rg-big, .rg-switch::after, .rg-cell .mk.bh { transition: none; }
  .rg-cell .mk.bh.live { animation: none; box-shadow: 0 0 0 3px var(--bh), 0 0 10px 2px var(--bh-glow); } }
`;
function ensureCss() {
  if (typeof document === "undefined" || document.querySelector("style[data-ec-reality-gate]")) return;
  const st = document.createElement("style"); st.setAttribute("data-ec-reality-gate", ""); st.textContent = CSS; document.head.appendChild(st);
}

/* ------------------------------------------------------------ remembered */

const KEEP_KEY = "el-cabeza:nova-setup";
function readKept() {
  try { const v = JSON.parse(window.localStorage.getItem(KEEP_KEY) || "null"); return v ? normalizeSelections(v) : defaultSelections(); } catch (e) { return defaultSelections(); }
}
function keep(sel) { try { window.localStorage.setItem(KEEP_KEY, JSON.stringify(sel)); } catch (e) { /* not kept */ } }

/* ------------------------------------------------------------ bits */

const ICON_BACK = h("svg", { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
  h("path", { d: "M19 12H5" }), h("path", { d: "M11 6l-6 6 6 6" }));
function Stepper({ value, min, max, onChange, label, testid }) {
  return h("span", { className: "rg-step", role: "group", "aria-label": label },
    h("button", { type: "button", "aria-label": inWords("Fewer: {what}", { what: label }), "data-testid": testid && `${testid}-minus`, "data-stroke": strokeOf(`${label}-`), disabled: value <= min, onClick: () => onChange(value - 1) }, "−"),
    h("output", { "aria-live": "polite", "data-testid": testid && `${testid}-value` }, value),
    h("button", { type: "button", "aria-label": inWords("More: {what}", { what: label }), "data-testid": testid && `${testid}-plus`, "data-stroke": strokeOf(`${label}+`), disabled: value >= max, onClick: () => onChange(value + 1) }, "+"));
}
const Switch = ({ on, onClick, label, testid }) => h("button", { type: "button", role: "switch", className: "rg-switch", "aria-checked": on ? "true" : "false", "aria-label": label, "data-testid": testid, onClick });
/* Which of a painted theme's strokes a button wears (Parrish: four, so the
   buttons aren't all the same): fixed by the button's name, so it never
   changes under the finger. Themes without strokes ignore it. */
const strokeOf = (name) => { let n = 7; for (const ch of String(name || "")) n = (n * 31 + ch.charCodeAt(0)) >>> 0; return String(n % 4); };
const Seg = ({ label, children, className = "" }) => h("div", { className: `rg-seg${className ? " " + className : ""}`, role: "group", "aria-label": label }, children);
const segBtn = (key, on, text, onClick, testid, disabled = false) => h("button", { key, type: "button", "aria-pressed": on ? "true" : "false", "data-testid": testid, "data-stroke": strokeOf(testid || key), onClick, disabled }, text);

/* ------------------------------------------------------------ the square picker */

/* Marking the board by hand (as Tienda's order form and Futuris's sphere):
   squares cut out (X) or the black holes' place (O); each mark's 180°
   partner is filled in. Drawn from Dark's side, as the board faces. The
   black holes' square is marked and stays shown till Done (user: "press
   the square, see the one you've pressed, and then click done to
   confirm"): a tap elsewhere moves it. With two sets, one square for
   each, and the buttons over the board say which set a tap moves (a tap
   on a hole picks its set too). */
function SpotPicker({ sel, kind, onDone, onCancel, names = sideNamesFor(null) }) {
  const [draft, setDraft] = React.useState(() => cloneSelections(sel));
  const [note, setNote] = React.useState("");
  // (Two sets: the set a tap moves, 1 or 2.)
  const [aim, setAim] = React.useState(1);
  const { rows, cols } = draft;
  const isHole = kind === "hole";
  const spots = isHole ? draft.holeSpots : draft.missingSpots;
  const setSpots = (d, list) => { if (isHole) d.holeSpots = list; else d.missingSpots = list; };
  const count = isHole ? holeSetsOf(draft) : draft.missingCount;
  const pieces = React.useMemo(() => initialPiecesFor(rows, cols), [rows, cols]);
  const pieceAt = (r, c) => pieces.some((p) => r >= p.row && r < p.row + p.h && c >= p.col && c < p.col + p.w);
  // (The other feature's squares, not to be marked: a black hole's with
  // its set, the spots and their partners coming in pairs.)
  const other = new Map((isHole ? missingCellsOf(draft) : holeCellsOf(draft)).map((q, i) => [`${q.row},${q.col}`, Math.floor(i / 2) + 1]));
  React.useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); onCancel(); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
  const marks = new Map();
  spots.forEach((p, i) => {
    marks.set(`${p.row},${p.col}`, { spot: p, mirror: false, set: i + 1 });
    const m = mirrorCell(p.row, p.col, rows, cols);
    marks.set(`${m.row},${m.col}`, { spot: p, mirror: true, set: i + 1 });
  });
  // A black hole's mark: drawn, not lettered (the CSS above); with two
  // sets, the pair a tap places pulsing, the other dimmed.
  const holeMk = (set, more = "") => h("span", { className: `mk bh${more}${isHole && count === 2 ? (set === aim ? " live" : " idle") : ""}`, "data-set": set });
  const tap = (r, c) => {
    const at = marks.get(`${r},${c}`);
    if (at) {
      if (isHole) {
        // (A hole: its set is the one taps move now.)
        if (count === 2) setAim(at.set);
        setNote("");
        return;
      }
      const d = cloneSelections(draft);
      setSpots(d, spots.map((p) => (p === at.spot ? (p.random ? { ...p, random: false } : null) : p)).filter(Boolean));
      setDraft(d); setNote("");
      return;
    }
    if (other.has(`${r},${c}`)) { setNote(isHole ? "That square is cut out." : "That square is a singularity."); return; }
    // (A black hole's square: where the hole, or one of two, moves to.)
    const moved = isHole ? holeSpotsAfterTap(draft, r, c, count === 2 ? aim : 1) : null;
    const problem = isHole ? moved.problem : spotProblem(draft, kind, r, c, spots.filter(Boolean));
    if (problem) { setNote(SPOT_PROBLEMS[problem] || "Pick another square."); return; }
    const d = cloneSelections(draft);
    let list = spots.slice();
    if (isHole) list = moved.spots;
    else {
      if (list.length >= count) {
        const i = list.findIndex((p) => p.random);
        if (i < 0) { setNote(inWords(count === 1 ? "All {n} pair is marked. Unmark one, or add a pair." : "All {n} pairs are marked. Unmark one, or add a pair.", { n: count })); return; }
        list.splice(i, 1);
      }
      list.push({ row: r, col: c, random: false });
    }
    setSpots(d, list);
    setDraft(d); setNote("");
  };
  const maxW = Math.min((typeof window !== "undefined" ? window.innerWidth : 600) - 64, 560);
  const maxH = Math.max(160, (typeof window !== "undefined" ? window.innerHeight : 800) * 0.5);
  const cell = Math.max(14, Math.floor(Math.min(maxW / cols, maxH / rows)));
  const cells = [];
  for (let r = rows - 1; r >= 0; r--) {
    for (let c = cols - 1; c >= 0; c--) {
      const at = marks.get(`${r},${c}`);
      const cls = ["rg-cell", (r + c) % 2 ? "dk" : "lt"];
      if (pieceAt(r, c)) cls.push("piece");
      if (!at && isHole && spotProblem(draft, "hole", r, c) === "backRow") cls.push("banned");
      // (Two sets: the squares beside the other pair's holes, where the
      // pair being placed can't go, shaded too.)
      else if (!at && isHole && count === 2 && !other.has(`${r},${c}`) && holeSpotsAfterTap(draft, r, c, aim).problem === "near") cls.push("banned", "near");
      const how = at ? `${at.mirror ? " mirror" : ""}${at.spot.random && !isHole ? " rolled" : ""}` : "";
      const mark = at ? (isHole ? holeMk(at.set, how) : h("span", { className: `mk${how}` }, "X"))
        : other.has(`${r},${c}`) ? (isHole ? h("span", { className: "mk mirror" }, "X") : holeMk(other.get(`${r},${c}`), " mirror")) : null;
      cells.push(h("button", {
        key: `${r},${c}`, type: "button", className: cls.join(" "), "data-testid": `gate-cell-${r}-${c}`,
        "aria-label": inWords(!at ? "Row {r}, column {c}" : !isHole ? "Row {r}, column {c}, cut out" : count === 2 ? "Row {r}, column {c}, singularity of set {n}" : "Row {r}, column {c}, singularity", { r: r + 1, c: c + 1, n: at && at.set }),
        style: { width: cell, height: cell, fontSize: Math.max(10, cell * 0.55) }, onClick: () => tap(r, c),
      }, mark));
    }
  }
  const title = isHole ? "Place the singularities" : "Mark the squares to cut out";
  return h("div", { className: "rg-pick", "data-testid": "gate-picker", role: "dialog", "aria-modal": "true", "aria-label": title,
    onClick: (e) => { if (e.target === e.currentTarget) onCancel(); } },
    h("div", { className: "rg-pick-box" },
      h("h3", null, title),
      h("p", null, isHole
        ? count === 2
          ? "Choose a set, then tap a square: that set's singularity moves there, and its partner, turned half round, follows in the same colour. Tap a singularity to choose its set. Then Done. Not in either side's two back rows, nor beside the other set's singularities (those squares are shaded)."
          : "Tap a square for the singularity; its partner, turned half round, is marked for you. Tap another to move them, then Done. Not in either side's two back rows."
        : inWords(count === 1 ? "Tap up to {n} square; each one's partner, turned half round, is marked for you. Dashed marks were picked at random: tap one to keep it. Dots show where the pieces start." : "Tap up to {n} squares; each one's partner, turned half round, is marked for you. Dashed marks were picked at random: tap one to keep it. Dots show where the pieces start.", { n: count })),
      // (Two sets: which set a tap moves, the buttons in its colours.)
      isHole && count === 2 && h("div", { className: "rg-bh-key", role: "group", "aria-label": "The set a tap places", "data-testid": "gate-hole-key" },
        [1, 2].map((n) => h("button", { key: n, type: "button", "data-set": n, "aria-pressed": aim === n ? "true" : "false", "data-testid": `gate-hole-aim-${n}`, onClick: () => { setAim(n); setNote(""); } },
          h("i", { "data-set": n }), inWords("Set {n}", { n })))),
      isHole && count === 2 && h("div", { className: "rg-bh-status", "data-testid": "gate-hole-status", "data-set": aim },
        h("i", { "data-set": aim }), inWords(aim === 1 ? "Now placing Set {n} (amber): tap a square for its singularity." : "Now placing Set {n} (blue): tap a square for its singularity.", { n: aim })),
      h("div", { className: "rg-side" }, inWords("Far side · {side}", { side: names.light })),
      h("div", { className: "rg-grid", role: "grid", "aria-label": inWords("{board} board", { board: boardLabel(draft) }), style: { gridTemplateColumns: `repeat(${cols}, ${cell}px)` } }, cells),
      h("div", { className: "rg-side" }, inWords("Near side · {side}", { side: names.dark })),
      h("div", { className: "rg-pick-note", role: "status" }, note),
      h("div", { className: "rg-pick-btns" },
        h("button", { type: "button", className: "rg-small", "data-testid": "gate-picker-random", onClick: () => setDraft(randomizeSpots(cloneSelections(draft), kind)), "data-stroke": "0" }, "Random"),
        h("button", { type: "button", className: "rg-small", onClick: onCancel, "data-stroke": "3" }, "Cancel"),
        h("button", { type: "button", className: "rg-small", "data-testid": "gate-picker-done", onClick: () => onDone(fillSpots(cloneSelections(draft), kind)), "data-stroke": "2" }, "Done"))));
}

/* ------------------------------------------------------------ the pieces' pictures */

/* Each piece as this reality draws it (user: so people know what they're
   choosing, and in that theme's own look): built by the theme's own
   buildPieceVisual (as the board's and the dock's are), lit as the dock
   piece is, and taken at a three-quarter angle into a still. All of them
   in one short-lived WebGL context, released straight after (as Futuris's
   MATTER stills, piece-showcase.js). Light's pieces; the poses are the
   pieces' first starting ones (POSES). Sizes stay true to each other,
   only the smallest brought up a little to be seen. */
/* One piece as a world draws it (its own buildPieceVisual, Light's, or
   Dark's when asked), its middle at the origin (inside a group, so turning
   it turns it about its middle): the still's model, and the 3D viewer's. */
function lookModel(look, type, dark = false) {
  const pose = POSES[type], inner = new THREE.Group(), group = new THREE.Group();
  const isDisc = !!pose.disc;
  const edge = look.EDGE_RADIUS || 0.06;
  const owner = dark ? "dark" : "light", id = dark ? `pic-dark-${type}` : `pic-${type}`;
  const piece = isDisc ? { id, type, owner, w: 1, h: 1, z: 1 } : { id, type, owner, ...pose };
  const geo = isDisc
    ? new THREE.CylinderGeometry((DISC_DIAM * CABEZA_SCALE) / 2, (DISC_DIAM * CABEZA_SCALE) / 2, DISC_H * CABEZA_SCALE, 40)
    : pose.vox ? makePolycubeSmooth(piece, PIECE_SCALE, edge) : makeRoundedBox(pose.w * PIECE_SCALE, pose.z * PIECE_SCALE, pose.h * PIECE_SCALE, edge);
  const { mesh, shell } = look.buildPieceVisual({ piece, isDark: dark, isDisc, geo, center: { x: 0, z: 0 }, y: 0 });
  // (A see-through body that doesn't write depth: a depth pass first, so
  // its outline's far edges are hidden, as the dock does.)
  if (mesh.material && mesh.material.transparent && mesh.material.depthWrite === false) {
    const d = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false })); d.position.copy(mesh.position); d.renderOrder = 0; d.userData.ownMaterial = true; inner.add(d);
  }
  inner.add(mesh); if (shell) inner.add(shell);
  const box = new THREE.Box3().setFromObject(inner), c = new THREE.Vector3(), size = new THREE.Vector3();
  box.getCenter(c); box.getSize(size);
  inner.position.sub(c);
  group.add(inner);
  return { group, geo, radius: size.length() / 2 };
}
// Lit as the dock piece is.
function lookStage() {
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 0.65));
  const key = new THREE.DirectionalLight(0xffffff, 1.15); key.position.set(3, 4, 3); scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.3); fill.position.set(-3, 1.5, -2); scene.add(fill);
  return scene;
}
function lookRenderer(canvas, w, hgt) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(w, hgt, false); r.setClearColor(0x000000, 0);
  return r;
}
/* A setup's piece, large, in 3D, in its world's look (user: "3D blow up
   piece inspections in the setup for every page"): tapped from its
   picture, it grows out of it, turns slowly, turns any way under a drag,
   and goes back into the picture at a tap outside (Futuris's MATTER viewer,
   piece-showcase.js, with this world's piece, lights, colours and type). */
const LOOK_SKIN = {
  backdrop: "var(--rg-backdrop)",
  caption: { padding: "10px 16px 9px", background: "var(--rg-surface)", border: "var(--rg-line-w) solid var(--rg-line)", borderRadius: "var(--rg-radius)", boxShadow: "var(--rg-shadow)", color: "var(--rg-ink)" },
  title: { fontFamily: "var(--rg-display)", fontWeight: "var(--rg-display-weight)", fontSize: 21, letterSpacing: "var(--rg-track)", textTransform: "var(--rg-case)", color: "var(--rg-ink)", textShadow: "var(--rg-glow)" },
  detail: { fontFamily: "var(--rg-body)", fontSize: 13.5, color: "var(--rg-muted)" },
  hint: { fontFamily: "var(--rg-body)", fontSize: 10.5, letterSpacing: "0.14em", color: "var(--rg-muted)" },
};
// (Tests: this world's close-up parts, for piece-showcase.js modelViews.)
export const lookParts = (look) => ({ model: (t) => lookModel(look, t), stage: lookStage, makeGl: lookRenderer });
export function LookPieceViewer({ world, look, ...rest }) {
  return h(PieceViewer, { ...rest, model: (t) => lookModel(look, t), stage: lookStage, makeGl: lookRenderer, keepMaterials: true, skin: LOOK_SKIN, vars: varsOf(lookOf(world)) });
}
// Its state for a list: open(p, event) from a picture's tap; the viewer.
export function usePieceInspect(world, look) {
  const [inspect, setInspect] = React.useState(null);
  const open = (type, name, detail, e) => {
    const el = (e && e.currentTarget && (e.currentTarget.querySelector("img") || e.currentTarget)) || null;
    const r = el ? el.getBoundingClientRect() : null;
    setInspect({ type, name, detail: detail || null, rect: r && { left: r.left, top: r.top, width: r.width, height: r.height }, closing: false });
  };
  // (On the page itself, over everything: a list's sheet may be moving or
  // clipped, which would take a fixed layer with it.)
  const viewer = inspect && look && look.buildPieceVisual && typeof document !== "undefined" ? createPortal(h(LookPieceViewer, {
    world, look, type: inspect.type, name: inspect.name, detail: inspect.detail, fromRect: inspect.rect, closing: inspect.closing,
    onClose: () => setInspect((v) => v && { ...v, closing: true }), onClosed: () => setInspect(null),
  }), document.body) : null;
  return { open, viewer };
}
const pictures = new Map(); // `${world}|${type}` -> data URL
const PIC_W = 132, PIC_H = 100;
function piecePictures(world, look, types) {
  const todo = types.filter((t) => POSES[t] && !pictures.has(`${world}|${t}`));
  if (!todo.length || !look || !look.buildPieceVisual || typeof document === "undefined") return false;
  let renderer = null;
  try {
    const canvas = document.createElement("canvas");
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1); renderer.setSize(PIC_W, PIC_H, false); renderer.setClearColor(0x000000, 0);
    const scene = lookStage();
    const camera = new THREE.PerspectiveCamera(26, PIC_W / PIC_H, 0.05, 100);
    const built = todo.map((type) => { const { group, geo, radius } = lookModel(look, type); return { type, g: group, geo, r: radius }; });
    const rMax = Math.max(...built.map((b) => b.r));
    built.forEach(({ type, g, geo, r }) => {
      scene.add(g);
      const dist = (Math.max(r, rMax * 0.62) / Math.sin((camera.fov * Math.PI) / 360)) * 1.05;
      const az = 0.72, el = 0.48;
      camera.position.set(dist * Math.cos(el) * Math.sin(az), dist * Math.sin(el), dist * Math.cos(el) * Math.cos(az));
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
      pictures.set(`${world}|${type}`, canvas.toDataURL("image/png"));
      scene.remove(g);
      geo.dispose(); // (the theme's own materials and outlines may be shared with the board: left be)
    });
    return true;
  } catch (e) {
    return false;
  } finally {
    if (renderer) { renderer.dispose(); renderer.forceContextLoss(); }
  }
}
// (Other menus' rows use them too: Lluvia's city.)
export const piecePicture = (world, type) => pictures.get(`${world}|${type}`) || null;
export const piecePicturesReady = (world, look) => piecePictures(world, look, PICTURE_TYPES) || PICTURE_TYPES.every((t) => !POSES[t] || pictures.has(`${world}|${t}`));
const PICTURE_TYPES = ["cabeza", "turrito", "flaco", "chato", "opa", "block1x3", "block2x3", "arcoChico", "arcoAlto", "arcoAncho", "codo", "hombro", "cruce", "bota", "rayo", "zeta", "zurdo", "diestro"];

/* Each piece as a small isometric still (user, of a list of the pieces:
   "a little 3D, not fully 3D, just a maybe isometric view of each type of
   piece with its name"; "Let's just go with option 3", a picture for
   every piece on the board: the Lab's rules, themes/lab/hud.js). No
   perspective: seen down the board's diagonal, 35° from above, every
   edge parallel. Built by the world's own buildPieceVisual, Light's or
   Dark's (whichever reads on the page), lit as the stills above.

   Sizes true to each other among `types`: the largest fills its square
   (`height` px), the smallest brought up to `floor` of it to be seen.
   Each still is as tall as the others, its piece standing on the same
   line at the foot, and only as wide as its piece and a little room
   either side (the space between copies side by side). All of them in one
   short-lived WebGL context, released straight after; kept for the next
   time (key: the world's look). */
const isoPics = new Map(); // `${key}|${side}|${types}` -> { type: { url, w, h } }
const isoId = (key, types, dark) => `${key}|${dark ? "dark" : "light"}|${types.join(",")}`;
export const isoPicturesCached = (key, types, dark = false) => isoPics.get(isoId(key, types, dark)) || null;
export function isoPictures(key, look, types, { dark = false, height = 176, floor = 0.62 } = {}) {
  const id = isoId(key, types, dark);
  if (isoPics.has(id)) return isoPics.get(id);
  const todo = types.filter((t) => POSES[t]);
  if (!todo.length || !look || !look.buildPieceVisual || typeof document === "undefined") return null;
  let renderer = null;
  const built = [];
  try {
    const canvas = document.createElement("canvas");
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1); renderer.setClearColor(0x000000, 0);
    const scene = lookStage();
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
    cam.position.set(1, 1, 1).normalize().multiplyScalar(20);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    // Each model's outline as the camera sees it, from its own points.
    const v = new THREE.Vector3();
    todo.forEach((type) => {
      const m = lookModel(look, type, dark);
      m.group.updateMatrixWorld(true);
      let l = Infinity, r = -Infinity, b = Infinity, t = -Infinity;
      m.group.traverse((o) => {
        const pos = o.isMesh && o.visible && o.geometry && o.geometry.attributes.position;
        if (!pos) return;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
          if (v.x < l) l = v.x; if (v.x > r) r = v.x; if (v.y < b) b = v.y; if (v.y > t) t = v.y;
        }
      });
      built.push({ type, ...m, l, r, b, t, span: Math.max(r - l, t - b) });
    });
    const padY = Math.round(height * 0.06), padX = Math.round(height * 0.05), room = height - padY * 2;
    const k0 = room / Math.max(...built.map((m) => m.span)); // px a unit, the largest filling the square
    // A pale metal piece (Corporate Swiss's anodised blocks) is dark with
    // nothing round it to mirror: a plain bright room for it to.
    let env = null;
    const brightRoom = () => {
      if (env) return env;
      const c = document.createElement("canvas");
      c.width = 256; c.height = 128;
      const g = c.getContext("2d"), grd = g.createLinearGradient(0, 0, 0, 128);
      grd.addColorStop(0, "#ffffff"); grd.addColorStop(0.5, "#dfe3e8"); grd.addColorStop(1, "#7d838c");
      g.fillStyle = grd; g.fillRect(0, 0, 256, 128);
      const tex = new THREE.CanvasTexture(c);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.encoding = THREE.sRGBEncoding;
      const pm = new THREE.PMREMGenerator(renderer);
      env = pm.fromEquirectangular(tex).texture;
      pm.dispose(); tex.dispose();
      return env;
    };
    const paleMetal = (m) => {
      let pale = false;
      m.group.traverse((o) => {
        const mt = o.isMesh && !Array.isArray(o.material) && o.material;
        if (mt && mt.metalness >= 0.4 && mt.color && 0.2126 * mt.color.r + 0.7152 * mt.color.g + 0.0722 * mt.color.b >= 0.3) pale = true;
      });
      return pale;
    };
    const out = {};
    try {
      built.forEach((m) => {
        const k = Math.max(k0, (floor * room) / m.span);
        const w = Math.ceil((m.r - m.l) * k + padX * 2);
        renderer.setSize(w, height, false);
        cam.left = m.l - padX / k; cam.right = cam.left + w / k;
        cam.bottom = m.b - padY / k; cam.top = cam.bottom + height / k;
        cam.updateProjectionMatrix();
        const pale = paleMetal(m);
        scene.environment = pale ? brightRoom() : null;
        // (A pale metal with a room of its own to mirror, Cromo's chrome
        // and its dark studio, from this angle mirrors only the dark: it's
        // lent the bright room for its picture, its own given back after.)
        const lent = [];
        if (pale) m.group.traverse((o) => { const mt = o.isMesh && !Array.isArray(o.material) && o.material; if (mt && mt.envMap && mt.metalness >= 0.4) { lent.push([mt, mt.envMap]); mt.envMap = brightRoom(); } });
        scene.add(m.group);
        try { renderer.render(scene, cam); } finally { lent.forEach(([mt, e]) => { mt.envMap = e; }); }
        out[m.type] = { url: canvas.toDataURL("image/png"), w, h: height };
        scene.remove(m.group);
      });
    } finally {
      if (env) env.dispose();
    }
    isoPics.set(id, out);
    return out;
  } catch (e) {
    return null;
  } finally {
    built.forEach((m) => {
      // (Taken apart, so what a theme's piece cleans up when it's removed
      // is cleaned up; its own shared materials and outlines are left be.)
      m.group.traverse((o) => { if (o.material && o.userData.ownMaterial) o.material.dispose(); });
      const parts = []; m.group.traverse((o) => { if (o !== m.group) parts.push(o); });
      parts.reverse().forEach((o) => o.parent && o.parent.remove(o));
      m.geo.dispose();
    });
    if (renderer) { renderer.dispose(); renderer.forceContextLoss(); }
  }
}

/* ------------------------------------------------------------ remembered */

// A line with the player's own name for some rules in it, as they wrote
// it (a component's words aren't looked up again: chassis/i18n-jsx).
const Their = ({ text }) => text;

/* Saved presets and the last five games' rules, first in the sheet (user,
   of keeping a game's rules: "Do A, C, and D", D being this; "isn't there
   already a D? For some of them, at least?": the sheet came up with the
   last game's choices, and Futuris's sphere had Saved presets; these are
   now every world's, themes/presets.js). Each with Use: its choices into
   the sheet below, to play as they are or change (squares rolled at
   random rolled again). A recent one's star keeps it for good, under a
   name filled in to keep or change; a saved one's lets it go, asked
   first. onUse(sel, name). */
/* `now`: the sheet's choices as they are. The row they're the rules of
   is lit, its Use saying it's the one (user, of a preset used, with
   nothing on its row to say so: "If I select a preset, it should
   highlight the use button or something to indicate that that is what's
   currently selected on the screen. There's no feedback that indicates I
   chose that option, so if I go to play the game, I'm not sure which
   one, if any, I've selected."). Anything changed below, no row is: they
   are no longer any of these. The same rules kept and recent: both lit. */
function Remembered({ onUse, now }) {
  const [presets, setPresets] = React.useState(() => readPresets());
  const [recent, setRecent] = React.useState(() => readRecent());
  React.useEffect(() => onPresetsChange(() => { setPresets(readPresets()); setRecent(readRecent()); }), []);
  const [naming, setNaming] = React.useState(null); // { i, name }: a recent one being kept
  const [asking, setAsking] = React.useState(null); // a saved one's id: let it go?
  const [said, setSaid] = React.useState(null); // { text, key? }: what was just done, said (with a key, while the sheet's still set so)
  const nameRef = React.useRef(null);
  React.useLayoutEffect(() => {
    const input = nameRef.current;
    if (!naming || !input) return;
    try {
      input.focus({ preventScroll: true });
      const coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
      if (coarse) { const n = input.value.length; input.setSelectionRange(n, n); } else input.select();
    } catch (e) { /* as it is */ }
  }, [naming && naming.i]);
  if (!presets.length && !recent.length) return null;
  const savedKeys = new Map(presets.map((p) => [rulesKey(p.sel), p]));
  const nowKey = now ? rulesKey(now) : null;
  const isNow = (sel) => nowKey != null && rulesKey(sel) === nowKey;
  const use = (sel, name) => {
    const ready = readyToUse(sel);
    setSaid({ text: withName("Set to “{name}”: change anything below, or Play.", name), key: rulesKey(ready) });
    onUse(ready, name);
  };
  const keep = () => {
    const r = recent[naming.i];
    const done = r && savePreset(naming.name, r.sel);
    if (!done) { setSaid({ text: inWords("Couldn't save — this browser is blocking storage.") }); return; }
    setNaming(null);
    setSaid({ text: withName(done.replaced ? "Replaced “{name}”." : "Kept as “{name}”", done.entry.name) });
  };
  const letGo = (p) => { removePreset(p.id); setAsking(null); setSaid({ text: withName("“{name}” is no longer a saved preset.", p.name) }); };
  // (on: the sheet's set to its rules. Its Use stays a Use: pressed
  // again, the rules afresh, any squares placed at random placed again.)
  const row = (key, testid, star, name, note, onUseIt, on, extra = null) => h(React.Fragment, { key },
    h("div", { className: `rg-row rg-mem-row${on ? " rg-now" : ""}`, "data-testid": testid, "data-current": on ? "true" : "false" },
      h("span", { className: "rg-mem-id" }, star,
        h("span", { className: "rg-name" }, h(Their, { text: name }), h("span", { className: "rg-note" }, note))),
      h("button", { type: "button", className: `rg-small${on ? " rg-go" : ""}`, "aria-pressed": on ? "true" : "false", "data-testid": `${testid}-use`, "data-stroke": strokeOf(`${testid}-use`), onClick: onUseIt },
        on ? [h("span", { key: "c", "aria-hidden": "true" }, "\u2713 "), "Selected"] : "Use")),
    extra);
  const saved = presets.length ? h("section", { className: "rg-sec", "aria-label": "Saved presets", "data-testid": "gate-saved" },
    h("h3", null, "Saved presets"),
    presets.map((p, i) => row(p.id, `gate-saved-${i}`,
      h("button", { type: "button", className: "rg-star", "aria-pressed": "true", "aria-label": withName("Let go of “{name}”", p.name), "data-testid": `gate-saved-${i}-star`, "data-stroke": strokeOf(`star-${i}`), onClick: () => { setNaming(null); setAsking(asking === p.id ? null : p.id); } }, "\u2605"),
      p.name, describeSetup(p.sel), () => use(p.sel, p.name), isNow(p.sel),
      asking === p.id ? h("div", { className: "rg-mem-sub", "data-testid": "gate-let-go" },
        h("span", { className: "rg-note" }, h(Their, { text: withName("Let go of “{name}”? It's no longer a saved preset, in any world.", p.name) })),
        h("div", { className: "rg-mem-line" },
          h("button", { type: "button", className: "rg-small", "data-testid": "gate-let-go-keep", "data-stroke": "0", onClick: () => setAsking(null) }, "Keep it"),
          h("button", { type: "button", className: "rg-small rg-go", "data-testid": "gate-let-go-yes", "data-stroke": "2", onClick: () => letGo(p) }, "Let it go"))) : null))) : null;
  const recents = recent.length ? h("section", { className: "rg-sec", "aria-label": "Recent", "data-testid": "gate-recent" },
    h("h3", null, "Recent"),
    recent.map((r, i) => {
      const kept = savedKeys.get(rulesKey(r.sel)), name = kept ? kept.name : suggestName(r.sel);
      const star = kept
        ? h("button", { type: "button", className: "rg-star", "aria-pressed": "true", disabled: true, "aria-label": withName("Kept as “{name}”", kept.name), "data-testid": `gate-recent-${i}-star`, "data-stroke": strokeOf(`rstar-${i}`) }, "\u2605")
        : h("button", { type: "button", className: "rg-star", "aria-pressed": "false", "aria-label": "Keep these rules", "data-testid": `gate-recent-${i}-star`, "data-stroke": strokeOf(`rstar-${i}`), onClick: () => { setAsking(null); setNaming(naming && naming.i === i ? null : { i, name: suggestName(r.sel) }); } }, "\u2606");
      return row(`r${i}-${r.at}`, `gate-recent-${i}`, star, name, `${describeSetup(r.sel)} · ${whenLabel(r.at)}`, () => use(r.sel, name), isNow(r.sel),
        naming && naming.i === i ? h("div", { className: "rg-mem-sub", "data-testid": "gate-keep" },
          h("label", { className: "rg-note", htmlFor: "rg-keep-name" }, "Keep it as"),
          h("div", { className: "rg-mem-line" },
            h("input", { id: "rg-keep-name", ref: nameRef, className: "rg-input", type: "text", maxLength: NAME_MAX, value: naming.name, autoComplete: "off", spellCheck: false, enterKeyHint: "done", "data-testid": "gate-keep-name",
              onChange: (e) => setNaming({ i, name: e.target.value }), onKeyDown: (e) => { if (e.key === "Enter") { e.preventDefault(); keep(); } } }),
            h("button", { type: "button", className: "rg-small", "data-testid": "gate-keep-cancel", "data-stroke": "0", onClick: () => setNaming(null) }, "Cancel"),
            h("button", { type: "button", className: "rg-small rg-go", "data-testid": "gate-keep-save", "data-stroke": "2", onClick: keep }, "Keep"))) : null);
    }),
    h("span", { className: "rg-note" }, "Your last five games' rules. \u2606 keeps one for good, with a name.")) : null;
  return h(React.Fragment, null,
    // ("Set to ...": while it is.)
    said && (!said.key || said.key === nowKey) && h("p", { className: "rg-mem-said", role: "status", "data-testid": "gate-remembered-said" }, h(Their, { text: said.text })),
    saved, recents);
}

/* ------------------------------------------------------------ the sheet */

function NovaSheet({ api, initial, onBack, onPlay, world, pieceLook }) {
  const [sel, setSel] = React.useState(() => normalizeSelections(cloneSelections(initial || readKept())));
  // The pieces' pictures, once the sheet is up (not to hold up its slide).
  const [, setPicsReady] = React.useState(0);
  React.useEffect(() => {
    const id = setTimeout(() => { if (piecePictures(world, pieceLook, PICTURE_TYPES)) setPicsReady((n) => n + 1); }, 450);
    return () => clearTimeout(id);
  }, []);
  const picOf = (key) => pictures.get(`${world}|${pieceTypeOf(key)}`) || null;
  // A picture's tap: the piece large, in 3D (user).
  const inspect = usePieceInspect(world, pieceLook);
  const [picker, setPicker] = React.useState(null); // null | "missing" | "hole"
  const change = (fn) => setSel((s) => { const n = cloneSelections(s); fn(n); return n; });
  const total = totalPieces(sel), bigArmy = total > BIG_ARMY;
  const { aiPlayer, selectOpponent, aiDifficulty, setAiDifficulty, AI_DIFFICULTY, busy, aiThinking, startByHand, onStartByHand, ownHalf, onToggleOwnHalf } = api || {};
  // Too many pieces for the board: why, and the pop-up that says so
  // (fit-alert.js; user: "there needs to be a pop-up"). Placed by hand,
  // they need only fit where they may be placed.
  const fitProblem = fitProblemOf(sel, { byHand: !!startByHand, half: !!ownHalf }), fits = !fitProblem;
  const narrowest = fits ? null : fitProblem.need;
  const [fitOpen, showFit, hideFit] = useFitAlert(fits);
  const warnings = lawWarnings(sel);
  // Pivot on with no Codo, Rayo or Zeta: the warning flashes, then the
  // three flash where they sit (pivot-guide.js).
  const pivotHush = useGuideHush();
  const showPivots = usePivotGuide(warnings.some((w) => w.key === "cantileverPivot"), { warnSel: '[data-testid="gate-law-warning-cantileverPivot"]', rowSel: (k) => `[data-testid="gate-piece-${k}"]`, quiet: pivotHush.quiet });
  const locked = !!(busy || aiThinking);
  const names = sideNamesFor(world); // what this world calls its two sides
  const resize = (rows, cols) => change((n) => { n.rows = clampDim(rows); n.cols = clampDim(cols); refreshSpots(n); });
  const canPlay = fits && total > 0 && sel.counts.cabeza > 0;

  // Each side with a dot of its pieces' colour, and what that colour is
  // where the name doesn't say (user): "Computer plays Photon (dark)".
  const plays = (side) => h(React.Fragment, null, h("span", { "aria-hidden": "true", style: sideDotStyle(names, side) }), inWords("Computer plays {side}", { side: sideLabel(names, side) }));
  const opponent = selectOpponent && AI_DIFFICULTY ? h("section", { className: "rg-sec", "aria-label": "Who's playing" },
    h("h3", null, "Who's playing"),
    h(Seg, { label: "Opponent", className: "rg-opp" },
      segBtn("h", aiPlayer == null, "Human", () => !locked && selectOpponent(null), "gate-opponent-human", locked),
      segBtn("d", aiPlayer === "dark", plays("dark"), () => !locked && selectOpponent("dark"), "gate-opponent-dark", locked),
      segBtn("l", aiPlayer === "light", plays("light"), () => !locked && selectOpponent("light"), "gate-opponent-light", locked)),
    aiPlayer != null && h("div", { className: "rg-row" },
      h("span", { className: "rg-name" }, "How well it plays"),
      h(Seg, { label: "How well the computer plays" }, Object.entries(AI_DIFFICULTY).map(([k, cfg]) => segBtn(k, aiDifficulty === k, cfg.label, () => setAiDifficulty(k), `gate-skill-${k}`, locked))))) : null;

  const pieces = h("section", { className: "rg-sec", "aria-label": "Pieces" },
    h("h3", null, "Pieces, each side"),
    PIECE_OPTIONS.map((p) => h(React.Fragment, { key: p.key },
      h("div", { className: "rg-row rg-piece", "data-testid": `gate-piece-${p.key}` },
        h("span", { className: "rg-piece-id" },
          h("button", { type: "button", className: "rg-pic", "data-testid": `gate-inspect-${p.key}`, "aria-label": inWords("{piece} in 3D", { piece: p.name }), title: inWords("See the {piece} in 3D", { piece: p.name }), disabled: !picOf(p.key), onClick: (e) => inspect.open(pieceTypeOf(p.key), p.name, p.def ? "In the classic game" : p.note, e) },
            picOf(p.key) ? h("img", { src: picOf(p.key), alt: "", "data-testid": `gate-pic-${p.key}` }) : null),
          h("span", { className: "rg-name" }, p.name, p.def ? h("span", { className: "rg-note" }, "In the classic game") : p.note ? h("span", { className: "rg-note" }, p.note) : null)),
        h(Stepper, { value: sel.counts[p.key], min: p.min, max: p.max, label: p.name, testid: `gate-count-${p.key}`, onChange: (v) => change((n) => { n.counts[p.key] = v; }) })))),
    // As many as fit (BIG_ARMY_NOTE once it's a big army).
    h("div", { className: "rg-total", "data-testid": "gate-total" }, inWords(total === 1 ? "{n} piece a side." : "{n} pieces a side.", { n: total })),
    bigArmy && h("div", { className: "rg-note", "data-testid": "gate-big-army" }, BIG_ARMY_NOTE),
    !fits && h("div", { className: "rg-warn", "data-testid": "gate-fit" },
      narrowest ? inWords("These pieces need a board at least {n} wide. Widen it below.", { n: narrowest }) : "These pieces won't set out on any board. Take some off."));

  // Every law at once, first thing in the sheet (user: "a switch ... at
  // the top of all custom setting menus to turn all laws on").
  const allRules = h("section", { className: "rg-sec", "aria-label": "All rules" },
    h("div", { className: "rg-row" },
      h("span", { className: "rg-name" }, "All rules", h("span", { className: "rg-note", "data-testid": "gate-all-laws-note" }, "Every rule under Rules below, on or off at once.",
        allLawsOn(sel) && warnings.some((w) => w.key === "cantileverPivot") ? " Cantilever pivot needs a Codo, Hombro, Cruce, Bota, Rayo, Zeta, Zurdo or Diestro: add one under Pieces." : "")),
      h(Switch, { on: allLawsOn(sel), label: "All rules", testid: "gate-all-laws", onClick: () => { pivotHush.hush(); change((n) => setAllLaws(n, !allLawsOn(n))); } })));

  const rules = h("section", { className: "rg-sec", "aria-label": "Rules" },
    h("h3", null, "Rules"),
    RULE_LAWS.map((l) => h(React.Fragment, { key: l.key },
      h("div", { className: "rg-row" },
        h("span", { className: "rg-name" }, l.name, h("span", { className: "rg-note" }, l.note)),
        h(Switch, { on: sel.laws[l.key], label: l.name, testid: `gate-law-${l.key}`, onClick: () => change((n) => toggleLaw(n, l.key)) })),
      l.key === "shoving" && sel.laws.shoving && h("div", { className: "rg-sub" },
        shoveShown(sel).map((s) => h(Seg, { key: s.key, label: s.name }, s.options.map((o) => segBtn(String(o.value), shoveOf(sel.shove)[s.key] === o.value, o.name, () => change((n) => setShove(n, s.key, o.value)),
          s.key === "onRolls" ? `gate-shove-${o.value ? "rolls" : "slides"}` : s.key === "own" ? `gate-shove-${o.value ? "all" : "opponents"}` : `gate-shove-${o.value ? "line" : "block"}`)))),
        h("span", { className: "rg-note", "data-testid": "gate-shove-now" }, shoveNow(sel))),
      // Cantilever pivot's own switch, Swing past the edge (user: "make it
      // a toggleable rules option. Off by default."), under it while it's on.
      l.key === "cantileverPivot" && sel.laws.cantileverPivot && h("div", { className: "rg-sub" },
        h("div", { className: "rg-row" },
          h("span", { className: "rg-name" }, PIVOT_PAST_EDGE.name, h("span", { className: "rg-note", "data-testid": "gate-pivot-edge-note" }, PIVOT_PAST_EDGE.off, h("br"), PIVOT_PAST_EDGE.on)),
          h(Switch, { on: !!sel.pivotPastEdge, label: PIVOT_PAST_EDGE.name, testid: "gate-pivot-edge", onClick: () => change((n) => { n.pivotPastEdge = !n.pivotPastEdge; }) }))))),
    warnings.map((w) => h("div", { key: w.testid, className: "rg-warn", "data-testid": `gate-${w.testid}`, ...(w.key === "cantileverPivot" ? { onClick: showPivots, style: { cursor: "pointer" }, title: "Show me" } : {}) }, w.text)));

  const board = h("section", { className: "rg-sec", "aria-label": "Board" },
    h("h3", null, "Board"),
    h("div", { className: "rg-row" },
      h("span", { className: "rg-name" }, "Size", h("span", { className: "rg-note" }, inWords("{board} squares", { board: boardLabel(sel) }))),
      h(Seg, { label: "Quick sizes" }, SIZES.map((n) => segBtn(n, sel.rows === n && sel.cols === n, `${n}×${n}`, () => resize(n, n), `gate-size-${n}`)))),
    h("div", { className: "rg-row" }, h("span", { className: "rg-name" }, "Width", h("span", { className: "rg-note" }, "Across a home row")),
      h(Stepper, { value: sel.cols, min: MIN_BOARD_DIM, max: MAX_BOARD_DIM, label: "Board width", testid: "gate-cols", onChange: (v) => resize(sel.rows, v) })),
    h("div", { className: "rg-row" }, h("span", { className: "rg-name" }, "Length", h("span", { className: "rg-note" }, "From one side to the other")),
      h(Stepper, { value: sel.rows, min: MIN_BOARD_DIM, max: MAX_BOARD_DIM, label: "Board length", testid: "gate-rows", onChange: (v) => resize(v, sel.cols) })),
    h("div", { className: "rg-row" },
      h("span", { className: "rg-name" }, "Shuffled start", h("span", { className: "rg-note" }, "The pieces set out in a random order.")),
      h(Switch, { on: sel.random, label: "Shuffled start", testid: "gate-random", onClick: () => change((n) => { n.random = !n.random; }) })),
    // Anywhere in your half (user: "an option to allow pieces ... anywhere
    // on your side of the board"): where the game sets them out.
    h("div", { className: "rg-row" },
      h("span", { className: "rg-name" }, HALF_START.name, h("span", { className: "rg-note" }, HALF_START.note)),
      h(Switch, { on: !!sel.halfStart, label: HALF_START.name, testid: "gate-half-start", onClick: () => change((n) => { n.halfStart = !n.halfStart; }) })),
    // Place pieces manually (user, here on a phone: "Where in the settings menu
    // do you have the option of placing your pieces by hand? I don't see
    // that anywhere."): the setup's Starting position, the same one the
    // dock's and the phone bar's Start row set (the chassis keeps it), so
    // Play sets your pieces out first. With it, how far up they may go.
    onStartByHand && h("div", { className: "rg-row" },
      h("span", { className: "rg-name" }, "Place pieces manually", h("span", { className: "rg-note" }, "Place your pieces yourself before the game; the other side mirrors yours.")),
      h(Switch, { on: !!startByHand, label: "Place pieces manually", testid: "gate-by-hand", onClick: () => onStartByHand(!startByHand) })),
    onStartByHand && startByHand && h("div", { className: "rg-sub" },
      h("div", { className: "rg-row" }, h("span", { className: "rg-name" }, "Pieces in"),
        h(Seg, { label: "Where your pieces may be placed" },
          segBtn("rows", !ownHalf, "Back 3 rows", () => { if (ownHalf) onToggleOwnHalf(); }, "gate-by-hand-rows"),
          segBtn("half", !!ownHalf, "My half", () => { if (!ownHalf) onToggleOwnHalf(); }, "gate-by-hand-half")))),
    h("div", { className: "rg-row" },
      h("span", { className: "rg-name" }, "Missing squares", h("span", { className: "rg-note" }, "Pairs of squares cut out of the board.")),
      h(Switch, { on: sel.missing, label: "Missing squares", testid: "gate-missing", onClick: () => change((n) => { n.missing = !n.missing; if (n.missing) fillSpots(n, "missing"); }) })),
    sel.missing && h("div", { className: "rg-sub" },
      h("div", { className: "rg-row" }, h("span", { className: "rg-name" }, "Pairs"),
        h(Stepper, { value: sel.missingCount, min: 1, max: MAX_MISSING_PAIRS, label: "Pairs cut out", testid: "gate-missing-count", onChange: (v) => change((n) => { n.missingCount = v; n.missingSpots = n.missingSpots.slice(0, v); fillSpots(n, "missing"); }) })),
      h("div", { className: "rg-row" }, h("span", { className: "rg-note" }, "Random unless you mark them."),
        h("button", { type: "button", className: "rg-small", "data-testid": "gate-mark-missing", onClick: () => setPicker("missing"), "data-stroke": "0" }, "Mark them"))),
    // Black hole squares: a law to the engine, a feature of the board to a
    // player, so set here with the board, under Missing squares (user).
    h("div", { className: "rg-row" },
      h("span", { className: "rg-name" }, HOLES_LAW.name, h("span", { className: "rg-note" }, HOLES_LAW.note)),
      h(Switch, { on: sel.laws.blackHoleSquares, label: HOLES_LAW.name, testid: "gate-holes", onClick: () => change((n) => toggleLaw(n, "blackHoleSquares")) })),
    sel.laws.blackHoleSquares && h("div", { className: "rg-sub" },
      // One set or two (user: "add the option to increase the number of
      // black hole sets to 2"): with two, a piece dropping into one comes
      // out of either hole on the far side, its pick.
      h("div", { className: "rg-row" },
        h("span", { className: "rg-name" }, "Sets"),
        h(Seg, { label: "Sets of singularities" },
          segBtn("1", holeSetsOf(sel) === 1, "1", () => change((n) => setHoleSets(n, 1)), "gate-hole-sets-1"),
          segBtn("2", holeSetsOf(sel) === 2, "2", () => change((n) => setHoleSets(n, 2)), "gate-hole-sets-2"))),
      // How they work, as they're set (user: "an explanation on the setup
      // page for the two black holes, how they work").
      h("p", { className: "rg-explain", "data-testid": "gate-hole-explain" }, holeSetsText(sel)),
      // Two sets: out of any of the other three holes, not only the far
      // half's two (user: "a toggle switch").
      holeSetsOf(sel) === 2 && h("div", { className: "rg-row" },
        h("span", { className: "rg-name" }, HOLE_ANY_EXIT.name, h("span", { className: "rg-note", "data-testid": "gate-hole-any-note" }, HOLE_ANY_EXIT.off, h("br"), HOLE_ANY_EXIT.on)),
        h(Switch, { on: !!sel.holeAnyExit, label: HOLE_ANY_EXIT.name, testid: "gate-hole-any", onClick: () => change((n) => { n.holeAnyExit = !n.holeAnyExit; }) })),
      h("div", { className: "rg-row" },
        h("span", { className: "rg-note" }, sel.holeSpots.length && sel.holeSpots.every((p) => !p.random) ? "Placed by hand." : sel.holeSpots.some((p) => !p.random) ? "Placed by hand and at random." : "Placed at random."),
        h("button", { type: "button", className: "rg-small", "data-testid": "gate-place-holes", onClick: () => setPicker("hole"), "data-stroke": "1" }, "Place them"))));

  return h(React.Fragment, null,
    h("div", { className: "rg-sheet", "data-testid": "gate-sheet", role: "dialog", "aria-modal": "true", "aria-label": "Cabeza Nova" },
      h("div", { className: "rg-head" },
        h("button", { type: "button", className: "rg-icon", "aria-label": "Back", "data-testid": "gate-sheet-back", onClick: onBack }, ICON_BACK),
        h("h2", null, "Cabeza Nova"),
        h("span", null)),
      h("div", { className: "rg-body" }, h(Remembered, { onUse: (s) => setSel(normalizeSelections(s)), now: sel }), allRules, opponent, pieces, rules, board),
      h("div", { className: "rg-foot" },
        // (Why Play is off, by Play: a tap brings the pop-up.)
        !fits && h("button", { type: "button", className: "rg-fit-line", "data-testid": "gate-fit-line", onClick: showFit }, "Too many pieces for this board", " \u203a"),
        h("button", { type: "button", className: "rg-btn plain", "data-testid": "gate-reset", onClick: () => setSel(defaultSelections()), "data-stroke": "3" }, "Reset"),
        // (Greyed while the pieces won't fit, but it answers: the pop-up.)
        h("button", {
          type: "button", className: "rg-btn go", "data-testid": "gate-play", "data-fits": fits ? "true" : "false", disabled: fits && !canPlay, "aria-disabled": canPlay ? undefined : "true",
          onClick: () => { if (!fits) { showFit(); return; } if (!canPlay) return; keep(sel); onPlay(sel); }, "data-stroke": "2",
        }, "Play"))),
    picker && h(SpotPicker, { sel, kind: picker, names, onCancel: () => setPicker(null), onDone: (d) => { setSel(d); setPicker(null); } }),
    fitOpen && fitProblem && h(FitAlert, {
      problem: fitProblem, look: fitLookOf(world), testid: "gate-fit-alert", onClose: hideFit,
      onWiden: (n) => resize(sel.rows, n),
      // Or anywhere in their half: the game's (placing by hand, they go
      // where you put them), or yours.
      onHalfStart: startByHand ? null : () => change((n) => { n.halfStart = true; }),
      onPlaceInHalf: onStartByHand ? () => { if (!startByHand) onStartByHand(true); if (!ownHalf) onToggleOwnHalf(); } : null,
      // (To the pieces: their count and the line under them, flashed.)
      onTakeOut: () => {
        hideFit();
        const at = document.querySelector('[data-testid="gate-total"]');
        if (at) at.scrollIntoView({ block: "center", behavior: window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        setTimeout(() => flashEl(document.querySelector('[data-testid="gate-fit"]'), 2), 350);
      },
    }),
    inspect.viewer);
}

/* ------------------------------------------------------------ the gate */

/* `api`: the chassis's own setters and game start (as a theme's setup
   extras get them). `world`: this reality's id (realities.js). `stage`:
   "choose" (the two buttons) or "nova" (the sheet, with `sel`).
   `novaGo`: in Nova, its own places switch in place. `pieceLook`: the
   theme's { buildPieceVisual, EDGE_RADIUS }, for the pieces' pictures.
   onClose(): it's done. */
export function RealityGate({ api, world, stage: initialStage = "choose", sel: initialSel = null, novaGo = null, pieceLook = null, onClose }) {
  ensureCss();
  const [stage, setStage] = React.useState(initialStage);
  const [hidden, setHidden] = React.useState(false);
  const w = WORLDS.find((x) => x.id === world);
  const reopen = (s) => openRealityGate({ stage: "nova", sel: s });
  // (The standard game: no law, the first-turn handicap included.)
  const standard = () => { onClose(); beginCustomGame(standardSelections(), api, null); };
  const play = (sel) => { onClose(); beginCustomGame(sel, api, reopen); };
  // (The menu over it; back to the buttons if you stay, or pick where
  // you already are.)
  const realities = () => {
    setHidden(true);
    openRealities(world, novaGo ? (to, pick) => { setHidden(false); novaGo(to, pick); } : null, () => setHidden(false));
  };
  return h("div", {
    className: `rg-layer${stage === "nova" ? " rg-sheet-on" : ""}`, "data-testid": "reality-gate", "data-world": world, "data-stage": stage,
    style: { ...varsOf(lookOf(world)), display: hidden ? "none" : undefined },
  },
  stage === "choose"
    ? h("div", { className: "rg-choose", role: "dialog", "aria-label": "How to play" },
      w && h("div", { className: "rg-kicker" }, w.name),
      h("button", { type: "button", className: "rg-big", "data-testid": "gate-standard", onClick: standard },
        h("span", { className: "rg-big-t" }, "El Cabeza"),
        h("span", { className: "rg-big-s" }, "The classic game: five pieces each, the standard 10x10 board.")),
      h("button", { type: "button", className: "rg-big rg-nova", "data-testid": "gate-nova", onClick: () => setStage("nova") },
        h("span", { className: "rg-big-t" }, "Cabeza Nova"),
        h("span", { className: "rg-big-s" }, "Every piece, rule and board. Set it up, then play.")),
      // (The other realities are the story's to open: not through the
      // ?nova link.)
      storyOver() && h("button", { type: "button", className: "rg-link", "data-testid": "gate-realities", onClick: realities }, "Other realities"))
    : h(NovaSheet, { api, initial: initialSel, onBack: () => setStage("choose"), onPlay: play, world, pieceLook }));
}
