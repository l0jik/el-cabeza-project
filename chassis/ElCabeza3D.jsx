import React, { useRef, useEffect, useLayoutEffect, useState, useCallback } from "react";
import * as THREE from "three";

import {
  BOARD_ROWS, BOARD_COLS, SLAB_X, SLAB_Z, SLAB_MIN, SQUARE_SIZE, SLAB_THICKNESS, OFF_X, OFF_Z, PIECE_SCALE,
  DISC_DIAM, DISC_H, CABEZA_SCALE, GHOST_SCALE, GHOST_FADE_MS, ROLL_MS, SLIDE_MS,
  CAMERA_DAMPING, RESET_CAMERA_DAMPING, RESET_TRANSITION_MS,
  ORBIT_SENS_THETA, ORBIT_SENS_PHI, DRAG_DEAD_ZONE_PX, ZOOM_MIN, ZOOM_MAX_FOR_BOARD,
  PIECE_META, GOAL_ROW, STEP_DIRS, INVERSE_DIR, getBoardDimensions, setBoardDimensions, maxStepsFor, setActiveLaws, ACTIVE_LAWS,
  isSlideKey, slideKey, baseDirOfSlideKey, isPivotKey, pivotTurnOfKey, pivotQuartersOfKey, BLACK_HOLES, setBlackHoles as setActiveBlackHoles, moveCost, plainKeyOf,
  MISSING_SQUARES, setMissingSquares as setActiveMissingSquares,
  turnBudget, maxPiecesPerTurn, setOpeningTurn, withFullTurn,
} from "../engine/constants.js";
import {
  createInitialPieces, rollBlock, legalMovesFor, pairLog, sameState, turnContinues, applyShoves, blockedDiagonalShoves,
} from "../engine/rules.js";
import { findBestAiTurn, AI_DIFFICULTY, placeKey, cabezaThreats, crushLine, cabezaEscapes } from "../engine/ai.js";
import {
  pieceCenter, restingY, makeRoundedBox, makePolycubeSmooth, makePolycubeGeometry, rayHitBoardPlaneY0,
  boardVerticalOverlapFraction, clampVerticalTarget, pivotFor,
  setGhostLineTarget,
} from "../engine/geometry.js";
import { cubeCount, contactArea, rollDrop, pivotCellOf, pivotPiece, pivotArmPoint, maskAt, pressOffsets } from "../engine/shapes.js";
import { buildSlidePath, dispose as disposeSlidePath } from "./slide-path.js";
import { whyNotSlide, whyNoMove, whyNotCorner } from "../engine/why-not.js";
import { whyNotWords } from "./why-not.js";
import {
  startSetOut, place as setOutPlace, putBack as setOutPutBack, turn as setOutTurn, setHalf as setOutSetHalf, turnsWhileSettingOut,
  readiness as setOutReadiness, keep as setOutKeep, restore as setOutRestore, canRestore as setOutCanRestore,
  otherSide as setOutOther, targets as setOutTargets,
} from "../engine/placement.js";
import {
  loadStartByHand, saveStartByHand, loadOwnHalf, saveOwnHalf, loadLastSetOut, saveLastSetOut,
  benchSpots, setOutCorners, nearestAnchor, freeAnchors, anchorOnto, buildSetOutMarks, keepSame,
  pieceName as setOutPieceName, SET_OUT_ACCENT,
} from "./set-out.js";
import { RulesTabs, RulesCard, OPEN_RULES_EVENT, PLAY_ORIGINAL_EVENT, RULES_TABS, pieceCardInfo, pieceLesson } from "./RulesCards.jsx";
import FirstGameTour, { TourMarks, tourDone, markTourDone, TOUR_CARDS, TOUR_CHOOSE, tourChoiceGiven, TOUR_MENU, TOUR_BAR, TOUR_TONES, tourRingsHow, TOUR_RINGS_MORE } from "./FirstGameTour.jsx";
import { singularitySeen, onJourneyChange } from "../engine/journey.js";
// A theme's own way into focus (the den's lamps): { on }, or a toggle.
const FOCUS_EVENT = "el-cabeza:focus";
// (No press: a piece on its own squares. See pressRef.)
const PRESS_NONE = Object.freeze({ x: 0, z: 0 });
import MobileShell, { SIDE_MAX_H as SHELL_SIDE_MAX_H } from "./MobileShell.jsx";
import VolumeFader from "./VolumeFader.jsx";
import NowPlaying from "./NowPlaying.jsx";
import CornerMenu from "./CornerMenu.jsx";
import KeepRules from "./KeepRules.jsx";
import { useIdleFade, IDLE_UI_CSS, hideControls } from "./idle-fade.js";
import { watchKeyboard } from "./keyboard-room.js";
import { gameRules } from "./corner-menu.js";
import { RealityGate, storyOver, rulesOpen, gateStage, GATE_EVENT, openRealityGate, lookParts } from "../themes/reality-gate.js";
import { modelViews, FUTURIS_SHOWCASE } from "../themes/piece-showcase.js";
import { saveLastWorld } from "../themes/realities.js";
import { sideNamesOf, sideLabel, SIDE_NAMES as WORLD_SIDE_NAMES, DEFAULT_SIDE_NAMES } from "../themes/side-names.js";
import { RULE_LAWS, HOLES_LAW } from "../themes/rules-selections.js";
import { setupOfGame, noteRecent, gameTitle } from "../themes/presets.js";
import { gameRecord, encodeReplay, checkReplay, readPastedLog, VANILLA_LAWS } from "../engine/replay.js";
import { quality, createGovernor } from "./device-fit.js";
import { createShadowWatch } from "./shadow-watch.js";
// The picture gone (the context lost and not given back, or no WebGL at
// all): a card instead of the browser's white canvas (gl-watch.js).
import { watchGL, webglWorks, autoFullscreenOk, lossInfo } from "./gl-watch.js";
import PictureOut from "./PictureOut.jsx";
import { createPortal } from "react-dom";
import { fpsWanted, createFpsReadout } from "./fps-readout.js";
import { sideAt, sideAsItGoes } from "./turn-where.js";
import { collectSave, applySave, downloadSave, readSaveFile, cloudSave, cloudFetch, cloudRecord, restoreLink, restoreFromLink, takeRestoreNote, normalizeCode } from "./saves.js";
import { relayReady, relayUrl } from "./online-config.js";
import { soundElement } from "./sound-files.js";
import { IN_APP, appWakeLock } from "./in-app.js";
import { useLanguage, t, tr, trIn, rich, listOf, language } from "./i18n.js";
import { keepLastGame, lastGame, endedAgo } from "./last-game.js";
import LanguageBadge from "./LanguageBadge.jsx";
import { createRelayClient, takeJoinParam, joinLink, keepOnlineSession, savedOnlineSession, otherSide } from "./online.js";
// ?join=CODE (the link a host copies, chassis/online.js): the code, read
// once off the address, taken by the first chassis to mount.
let JOIN_PARAM = typeof window !== "undefined" ? takeJoinParam() : null;
// A link with ?restore=CODE (chassis/saves.js): the save fetched and put
// in place, and the page reloaded on it, before anything else is kept.
if (typeof window !== "undefined") restoreFromLink();
// A few seconds of 1974 mall muzak (archive.org, "Mall Music Muzak - Mall
// Of 1974", Third Floor Spending Spree, from 0:06, fading out), played when
// ABOUT's link returns to the original game. A file beside every page
// (build.js COMMON_FILES), no longer inlined in each (67 KB a page, user:
// "move forward with all", the efficiency review): fetched when INFO
// opens, ready by the time the link can be pressed.
const ORIGINAL_CUE_URL = "el-cabeza-original-cue.mp3";

/* Semantic Versioning (MAJOR.MINOR.PATCH), shared by both themes since
   it describes the game as a whole, not any one skin's own history.
   2.0.0 (2026-11-15, user: "the version should be updated"): 1.39.0 was
   the two-theme game of September; since, Nova's story and title screen,
   the worlds round it, three languages, saves in the cloud, a new game
   in all but its rules. From here: MINOR for something new, PATCH for
   fixes. (A save file's `version` says only what wrote it: chassis/
   saves.js FORMAT decides what loads.) */
const APP_VERSION = "2.0.0";

/* Builds a clamp() string with all three numbers scaled by a per-theme
   multiplier — used for the masthead's font-size (see its own comment
   at the h1 below). Scales the actual numbers, not a wrapping
   transform:scale(): the latter shrinks the clamp()'s own floor right
   along with everything else, which is exactly the bug a previous pass
   of this same masthead shipped (see ARCHITECTURE.md's "Known
   pitfalls"). floorPx/ceilingPx are bare px numbers, vw is a bare vw
   number; scale defaults to 1 for a theme with no opinion. */
/* Cantilever Pivot's move cue: a curved arrow floating just above the
   piece, sweeping round its planted cube from where the arm is now
   toward where the pivot would swing it — one per legal direction. The
   player taps the arrow itself. Returns the same { root, setOpacity,
   tick, dispose } shape a theme's buildMoveIndicator does, so the
   ghost fade/hover machinery drives it unchanged, plus `hit`: a fatter
   invisible tube along the same arc for the raycaster (floating above
   the board, it's nearer the camera than the roll markers under it, so
   a tap on the arrow always means the pivot).

   `center` is the planted cube's (x, z); angles are atan2(z, x) in the
   board's plane, and a clockwise pivot increases them (rows run +z). */
function buildPivotArrow({ center, radius, fromAngle, toAngle, y, color, tubeRadius, hitRadius, dir }) {
  const pad = 0.2; // radians of daylight at each end, so the two arrows read as two
  const span = toAngle - fromAngle;
  const a0 = fromAngle + Math.sign(span) * pad;
  const a1 = toAngle - Math.sign(span) * pad * 0.6;
  const at = (a) => new THREE.Vector3(center.x + radius * Math.cos(a), y, center.z + radius * Math.sin(a));
  const points = [];
  const SEGS = 16;
  for (let i = 0; i <= SEGS; i++) points.push(at(a0 + ((a1 - a0) * i) / SEGS));
  const curve = new THREE.CatmullRomCurve3(points);

  const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false });
  const root = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, tubeRadius, 8, false), material);
  root.add(shaft);
  // Arrowhead: a cone at the arc's end, pointing along the arc.
  const headLen = tubeRadius * 4;
  const head = new THREE.Mesh(new THREE.ConeGeometry(tubeRadius * 2.4, headLen, 16), material);
  const end = points[points.length - 1];
  const tangent = curve.getTangent(1).normalize();
  head.position.copy(end).addScaledVector(tangent, headLen / 2);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
  root.add(head);

  // Generous on purpose: a near miss beside a thin arrow used to land on
  // the roll marker underneath instead.
  const hit = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 16, hitRadius, 8, false),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  // midPoint: a point on the arc, for tests that tap the arrow.
  hit.userData = { dir, kind: "ghost", isCrush: false, isPivot: true, midPoint: at((a0 + a1) / 2) };

  let opacity = 0;
  const baseColor = new THREE.Color(color);
  const hotColor = baseColor.clone().lerp(new THREE.Color(0xffffff), 0.65);
  return {
    root,
    hit,
    // Marker fades run 0 -> 0.5 (idle) and up to 0.95 when hovered. The
    // arrow is thin, so it's drawn stronger than that with a slow breathe
    // at rest, and flares near-white and fully opaque under the pointer.
    setOpacity: (o) => { opacity = o; },
    tick: (now) => {
      const hot = Math.max(0, Math.min(1, (opacity - 0.5) / 0.45));
      material.opacity = Math.min(1, opacity * 1.5) * (hot > 0.5 ? 1 : 0.88 + 0.12 * Math.sin(now / 260));
      material.color.copy(baseColor).lerp(hotColor, hot);
    },
    dispose: () => {
      shaft.geometry.dispose();
      head.geometry.dispose();
      material.dispose();
      hit.geometry.dispose();
      hit.material.dispose();
    },
  };
}

function mastheadClamp(floorPx, vw, ceilingPx, scale) {
  const s = scale || 1;
  return `clamp(${floorPx * s}px, ${vw * s}vw, ${ceilingPx * s}px)`;
}

/* How low the view may be brought by a hand at `target` (world) with the
   board turned by -theta, in a room with a table under the board
   (freeCamera.solids, in the board's frame): the board's top over the
   board, the table's over the rest of it; -Infinity off them, or with no
   table. (panBy: user, "Keep the view above the tabletop".) */
function tableFloorAt(fc, target, theta) {
  if (!fc || typeof fc.solids !== "function") return -Infinity;
  const c = Math.cos(theta), sn = Math.sin(theta);
  const lx = target.x * c + target.z * sn, lz = -target.x * sn + target.z * c;
  let floor = Math.abs(lx) <= SLAB_X / 2 && Math.abs(lz) <= SLAB_Z / 2 ? 0 : -Infinity;
  for (const b of fc.solids()) if (lx >= b.x[0] && lx <= b.x[1] && lz >= b.z[0] && lz <= b.z[1]) floor = Math.max(floor, b.y[1]);
  return floor;
}

/* The middle of what's drawn of a model, its invisible hit shapes left
   out: its parts as they'll stand in the group they're about to join
   (none has a parent yet, so each one's own matrix is that). The dock
   piece turns about it (see the dock's mesh-building effect). */
function drawnMiddle(parts) {
  const box = new THREE.Box3(), part = new THREE.Box3();
  parts.forEach((p) => {
    if (!p) return;
    p.updateMatrixWorld(true);
    p.traverseVisible((o) => {
      if (!o.geometry) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (!mats.some((m) => m && m.visible !== false && m.colorWrite !== false)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      if (o.geometry.boundingBox.isEmpty()) return;
      box.union(part.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
    });
  });
  return box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
}

/* ------------------------------------------------------------------ */
/*  El Cabeza — 3D — shared chassis                                    */
/*                                                                     */
/*  This component is intentionally theme-agnostic: every visual/audio */
/*  decision is delegated to the `theme` prop (see ARCHITECTURE.md for */
/*  the full plugin contract). World axes: +x = columns, +z = rows      */
/*  (south), +y = up.                                                   */
/* ------------------------------------------------------------------ */

/* A two-finger tap and double-tap, over the board (its pointer effect)
   or anywhere else on the screen (the document's touch listener): a
   double-tap toggles full screen. */
const TWO_FINGER_TAP_MAX_MS = 300; // a two-finger contact shorter than this, with barely any movement, is a tap
const TWO_FINGER_TAP_MOVE_PX = 12; // max cumulative midpoint travel still counted as a tap, not a drag
const TWO_FINGER_DOUBLE_TAP_MS = 400; // max gap between two taps to count as a double-tap
// The first game's lessons look at a piece from this far off straight down
// (radians), so it reads as itself (frameTourPiece); its view of the whole
// board, a little less (frameTourBoard).
const TOUR_PHI = 0.6;
const TOUR_BOARD_PHI = 0.45;
// The crush card's close-up looks in lower, to see the roll (tourCrush).
const TOUR_CRUSH_PHI = 0.85;
// The other side's first move in the walkthrough, watched (user: "it
// happens too abruptly. The camera should slowly pan in to watch the
// opponent's piece move"): looked at from this low, the camera's slow glide
// in on it, the move begun as that ends, and the pause between its steps.
const TOUR_FOE_PHI = 0.72, TOUR_FOE_GLIDE_MS = 1800, TOUR_FOE_LEAD_MS = 2000, TOUR_FOE_STEP_MS = 900;
// The close-up's crush, once round: the copies in, the roll, held, out.
const TOUR_CRUSH_LOOP_MS = 3400, TOUR_CRUSH_ROLL_AT = 650, TOUR_CRUSH_ROLL_MS = 620, TOUR_CRUSH_OUT_AT = 2700;
// The goal card's Cabeza shown big, then put in its place (tourCabIntro):
// grown in, held till DOWN_AT, brought down, a hop as it lands; its tilt
// back (radians) while it's held, and how wide it's shown (of the room
// the card leaves, at most MAX_PX).
const TOUR_CAB_IN_MS = 450, TOUR_CAB_DOWN_AT = 2400, TOUR_CAB_DOWN_MS = 1150, TOUR_CAB_SETTLE_MS = 300;
const TOUR_CAB_TILT = 0.5, TOUR_CAB_MAX_PX = 260;
// Other realities (theme.cornerAction) waits this long for its second tap.
const ACTION_ARM_MS = 3000;
const AI_BEAT_MS = 500; // the AI's first step comes no sooner than this after its turn comes round (see the AI turn effect)
// The player took the page out of full screen themselves (the button or the
// two-finger double-tap): it stays out until they put it back.
let fullscreenDeclined = false;
// The stereo's running orders, one per medium (records, tapes), each
// shuffled once a visit (nextMusicTrack), so the pattern repeats.
const musicOrder = {};

/* Opponent settings (Human/AI side, AI difficulty, Human-vs-Human starting
   side) persist in this browser across page reloads, not just across New
   Game. Every read/write is guarded — storage can be blocked or throw (a
   private window, disabled site data), and the game must boot fine
   either way, just falling back to the defaults. */
const OPPONENT_PREFS_KEY = "el-cabeza:opponent";
// The points-left counter's on/off switch (see the dock's corner toggle).
// On unless the player has switched it off.
const SHOW_POINTS_KEY = "el-cabeza:show-points";
/* End turn with points left asks first, through a player's first game
   (user: "you still have action points left. Are you sure?"): kept once
   a game of theirs has finished or been ended. */
const END_TURN_COACHED_KEY = "el-cabeza:end-turn-coached";
function endTurnCoached() {
  try { return window.localStorage.getItem(END_TURN_COACHED_KEY) === "1"; } catch (e) { return false; }
}
function loadShowPoints() {
  try { return window.localStorage.getItem(SHOW_POINTS_KEY) !== "0"; } catch (e) { return true; }
}
function saveShowPoints(on) {
  try { window.localStorage.setItem(SHOW_POINTS_KEY, on ? "1" : "0"); } catch (e) { /* storage unavailable */ }
}
/* Per-channel sound switches (a theme opts in with soundChannels, e.g.
   Tienda's music / store / pieces), remembered per browser: { key: off }. */
const SOUND_CHANNELS_KEY = "el-cabeza:sound-channels";
function loadChannelsOff() {
  try { return JSON.parse(localStorage.getItem(SOUND_CHANNELS_KEY) || "{}") || {}; } catch (e) { return {}; }
}
/* ...now sliders (the user: "sliders instead of toggles to balance the
   sounds, a slide all the way to the left muting that channel"): each
   channel's level 0..1 ({ key: level }, 0 is off; a switch left off
   before carries over as 0), and "All sounds", a master level over them
   all (all the way left is the old mute). */
const SOUND_LEVELS_KEY = "el-cabeza:sound-levels";
const SOUND_MASTER_KEY = "el-cabeza:sound-master";
/* (The tour's quiet was once kept as the sound menu's own levels, the
   store's music at 0 and its sounds at 9%, and so silenced the store's later
   scenes, the clerk's among them; user: "There's no sound. Did you
   accidentally turn the sound off for this scene as well?". Those two given
   back where they're found together, once; the quiet's the store visit's
   alone now, tienda-audio setTourHush.) */
const TOUR_HUSH_UNDONE_KEY = "el-cabeza:tour-hush-undone";
function loadChannelLevels() {
  try {
    const saved = JSON.parse(localStorage.getItem(SOUND_LEVELS_KEY) || "null");
    if (saved && typeof saved === "object") {
      if (saved.music === 0 && saved.store === 0.09 && !localStorage.getItem(TOUR_HUSH_UNDONE_KEY)) {
        delete saved.music;
        delete saved.store;
        localStorage.setItem(SOUND_LEVELS_KEY, JSON.stringify(saved));
        localStorage.setItem(TOUR_HUSH_UNDONE_KEY, "1");
      }
      return saved;
    }
    const off = loadChannelsOff(), out = {};
    Object.keys(off).forEach((k) => { if (off[k]) out[k] = 0; });
    return out;
  } catch (e) { return {}; }
}
function saveChannelLevels(v) {
  try { localStorage.setItem(SOUND_LEVELS_KEY, JSON.stringify(v)); } catch (e) { /* storage blocked */ }
}
function hasSavedMasterLevel() {
  try { return localStorage.getItem(SOUND_MASTER_KEY) != null; } catch (e) { return false; }
}
function loadMasterLevel() {
  try { const v = parseFloat(localStorage.getItem(SOUND_MASTER_KEY)); return Number.isFinite(v) && v > 0 ? Math.min(1, v) : 1; } catch (e) { return 1; }
}
function saveMasterLevel(v) {
  try { localStorage.setItem(SOUND_MASTER_KEY, String(v)); } catch (e) { /* storage blocked */ }
}
// Hands the levels to a theme's sound (setChannelLevel; an older engine
// with only setChannelMuted gets on or off).
function applyChannelLevels(audio, channels, levels, master, secs) {
  if (!audio || !channels) return;
  channels.forEach((c) => {
    // (A channel may start lower than full until it's moved: its .level,
    // e.g. Parrish Watermark's soundtrack, kept low under the game. `secs`:
    // a fade, where the world's sound takes one, the store's.)
    const v = (levels[c.key] == null ? (c.level != null ? c.level : 1) : levels[c.key]) * master;
    if (audio.setChannelLevel) audio.setChannelLevel(c.key, v, secs);
    else if (audio.setChannelMuted) audio.setChannelMuted(c.key, v <= 0);
  });
}
/* The piece guide: the card that says what the chosen piece does (and,
   on a phone, the bar's "tap a piece / tap a marked square" tips). On
   unless the player has switched it off, once they know the game. */
const PIECE_GUIDE_KEY = "el-cabeza:piece-guide";
function loadPieceGuide() {
  try { return window.localStorage.getItem(PIECE_GUIDE_KEY) !== "0"; } catch (e) { return true; }
}
function savePieceGuide(on) {
  try { window.localStorage.setItem(PIECE_GUIDE_KEY, on ? "1" : "0"); } catch (e) { /* storage unavailable */ }
}
/* Why not: the note on a refused move (the X and its bubble), its own
   switch since 2026-11-02 (user: "the why it won't work should be its own
   separate setting, because if it's folded into Piece Guide, There's too
   much on the screen at one time"); it was the Piece guide's. On unless
   the player switches it off (user, 2026-11-11: "'Why Not? ' Should always
   be turned on by default. The user will need to disengage if they do not
   want it."): only its own switch, saved, turns it off. (Till then a
   player who'd switched the Piece guide off, and never this, had it off
   with the guide.) */
const WHY_NOT_KEY = "el-cabeza:why-not";
function loadWhyNot() {
  try { return window.localStorage.getItem(WHY_NOT_KEY) !== "0"; } catch (e) { return true; }
}
function saveWhyNot(on) {
  try { window.localStorage.setItem(WHY_NOT_KEY, on ? "1" : "0"); } catch (e) { /* storage unavailable */ }
}
/* How much two screen boxes ({ left, top, right, bottom }) overlap, px². */
const overlapArea = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
/* The check alert (user: against the computer, "if on the next turn they
   don't move their cabeza, they will lose the game ... something better
   for more amateur players"): a warning on your turn while the computer
   could crush your Cabeza on its next. On unless switched off. */
const CHECK_ALERT_KEY = "el-cabeza:check-alert";
function loadCheckAlert() {
  try { return window.localStorage.getItem(CHECK_ALERT_KEY) !== "0"; } catch (e) { return true; }
}
function saveCheckAlert(on) {
  try { window.localStorage.setItem(CHECK_ALERT_KEY, on ? "1" : "0"); } catch (e) { /* storage unavailable */ }
}
/* ?menulab: the menu lab's fly-out menus round the dock's piece, in place
   of its panel before a game (chassis/menu-lab.js, loaded only then). On
   for the tab once asked for; ?menulab=0 off. */
const MENU_LAB_KEY = "el-cabeza:menu-lab";
// (A test that drives the panel itself asks the piece for it, not Rings:
// tests/dock-helpers.mjs openDockPanel; with the test hooks on or not, as
// many of the tests that open the panel don't turn them on.)
const dockPanelWanted = () => typeof window !== "undefined" && !!window.__EC_DOCK_PANEL__;
function menuLabWanted() {
  try {
    const v = new URLSearchParams(window.location.search).get("menulab");
    if (v === "0" || v === "off") window.sessionStorage.removeItem(MENU_LAB_KEY);
    else if (v !== null) window.sessionStorage.setItem(MENU_LAB_KEY, "1");
    return window.sessionStorage.getItem(MENU_LAB_KEY) === "1";
  } catch (e) {
    return false;
  }
}
/* ?arrowlab: the slide-arrow lab, five ways to draw the arrow a drag
   lights on a piece it would slide, in place of the game's own
   (chassis/arrow-lab.js, loaded only then; user: "Slide drag indicator
   arrows should be more visible, like always on top... But let's test 5
   implementations to see the best way before making any changes"). On for
   the tab once asked for; ?arrowlab=0 off. */
const ARROW_LAB_KEY = "el-cabeza:arrow-lab";
function arrowLabWanted() {
  try {
    const v = new URLSearchParams(window.location.search).get("arrowlab");
    if (v === "0" || v === "off") window.sessionStorage.removeItem(ARROW_LAB_KEY);
    else if (v !== null) window.sessionStorage.setItem(ARROW_LAB_KEY, "1");
    return window.sessionStorage.getItem(ARROW_LAB_KEY) === "1";
  } catch (e) {
    return false;
  }
}
/* A move's sounds, the world's (its audio's playRollStart as the piece
   sets off, playLanding as it comes down), every move, the Cabeza's too.
   Where the pieces are wood (theme.woodPieces: the den, the store) a
   slide tips nothing and nothing comes down: the Cabeza's
   moves, which only ever slide (user: "Cabeza pieces should not have a
   tap or falling tone, as they are only slid ... the cabeza piece should
   not make a rolling tap noise when it moves"), and any piece's slide
   under the Slide laws (user: "make slid blocks glide quietly too"). They
   play the world's slide (playSlide, which a world may leave out, and
   then they're silent), never a roll's start or a landing's knock. Only
   there (user: "I do not want all worlds to have the exact same piece
   noises, only the ones that use the wooden pieces"): every other world
   keeps its own start and landing for every move, Parrish too (user:
   "Parrish should keep its own sounds"). Tests that set
   window.__EC_TEST_MOVE_SOUNDS__ = [] see each one asked for.
   A world whose pieces aren't wood but slide the same way says so with
   theme.slidesGlide (the Lab's Monolith: real stone, its slides a grind
   held for the glide, nothing struck; user: "real massive: thud / boom /
   scraping sounds"; and Cromo: recorded steel, a scrape held, user:
   "the sounds we currently have just sound too artificial"). */
const slidesOnly = (piece) => !!piece && !!PIECE_META[piece.type] && PIECE_META[piece.type].shape === "disc";
const slides = (piece, dir) => slidesOnly(piece) || (!!dir && isSlideKey(dir));
/* The way a drag on the chosen piece points, its net way on the screen
   (ux, uy): of the eight, the one it lines up with best, within ~60deg.
   A slide the rules allow ({ legal }: its entry), a diagonal shove they
   refuse ({ blocked }: its entry, the X), or, Why not on, any other way
   they refuse ({ refused }: its entry and reason); a near tie goes to the
   way they allow. (The refused diagonals were ranked with the allowed
   ways, and the other refused ways only looked at when none of those was
   within 60deg, so a diagonal 50deg off the drag won over the straight
   way it pointed at: user, an arch pushed straight ahead into a new piece
   with the other side's Cabeza beside it, 5 cubes against its 5, told "No
   pushing on a diagonal".) */
const DRAG_TIE = 0.03;
function dragWay(slideDrag, ux, uy) {
  if (!slideDrag) return null;
  let best = -Infinity, way = null;
  const consider = (d, kind, bonus) => {
    const dot = ux * d.dirX + uy * d.dirY;
    if (dot <= 0.5 || dot + bonus <= best) return;
    best = dot + bonus;
    way = { [kind]: d };
  };
  for (const d of slideDrag.dirs) consider(d, d.blocked ? "blocked" : "legal", d.blocked ? 0 : DRAG_TIE);
  for (const d of slideDrag.refused) consider(d, "refused", 0);
  return way;
}
/* What a drag back toward the start square points at: a slide the rules
   allow, or a diagonal shove's X (both the slide's gesture: { legal });
   a push they refuse, a piece in its way (a push Why not names:
   { refused }, its reason); else null. At a legal slide it's that slide;
   at a refused push, Undo Move and then Why not's note on the push
   (onMove). */
function slideThatWay(slideDrag, ux, uy) {
  const way = dragWay(slideDrag, ux, uy);
  if (!way) return null;
  if (way.legal || way.blocked) return { legal: true };
  const r = way.refused.reason;
  return r && ((r.pushed && r.pushed.length) || (r.blockers && r.blockers.length)) ? { refused: r } : null;
}
function noteMoveSound(kind, piece, played) {
  if (typeof window !== "undefined" && Array.isArray(window.__EC_TEST_MOVE_SOUNDS__)) window.__EC_TEST_MOVE_SOUNDS__.push({ kind, id: piece && piece.id, type: piece && piece.type, played });
}
/* Hold to end (user: "Let's go with solution D", of the five ways to stop
   a turn being ended by accident): with actions left, a tap on the piece
   that's moved no longer ends the turn (the second click of a double
   click on a move marker did, landing on the piece's square); a press
   held on it does, a ring filling round it, and a tap says so. Always
   (user, 2026-10-22: "Hold to End should be a default, always-on
   mechanic. The toggle is unnecessary"): its switch is gone from the
   dock and the phone's menu, and a setting kept from it is passed over.
   The End turn button stays as it is, a tap for whoever won't hold. */
const HOLD_END_MS = 650;
/* Till a hold has once been held to its end, it's the slow, big one
   that says what it does (user: "The first time that somebody wants to
   manually stop a piece and not use its second move, and you press and
   hold on it, it should last longer or be more prominent in some way,
   just to kind of teach them how it's done. First and only the first
   time."): HOLD_END_FIRST_MS, the ring larger and lit, two lines under
   it. Let go early and it's still to learn. */
const HOLD_END_FIRST_MS = 1500;
const HOLD_LEARNED_KEY = "el-cabeza:hold-to-end-learned";
let holdLearnedNow = false; // (if storage can't keep it, this visit does)
function holdLearned() {
  if (holdLearnedNow) return true;
  try { return window.localStorage.getItem(HOLD_LEARNED_KEY) === "1"; } catch (e) { return false; }
}
function markHoldLearned() {
  holdLearnedNow = true;
  try { window.localStorage.setItem(HOLD_LEARNED_KEY, "1"); } catch (e) { /* storage unavailable */ }
}
// With nothing saved, a theme's default opponent if it has one (the store:
// a new player gets the computer, and moves first, theme.defaultOpponent),
// else two players.
function loadOpponentPrefs(fallback = null) {
  const prefs = { aiPlayer: null, aiDifficulty: "medium", humanStartSide: "dark" };
  if (fallback) {
    if (fallback.aiPlayer === "dark" || fallback.aiPlayer === "light") prefs.aiPlayer = fallback.aiPlayer;
    if (Object.prototype.hasOwnProperty.call(AI_DIFFICULTY, fallback.aiDifficulty)) prefs.aiDifficulty = fallback.aiDifficulty;
    if (fallback.humanStartSide === "dark" || fallback.humanStartSide === "light") prefs.humanStartSide = fallback.humanStartSide;
  }
  try {
    const saved = JSON.parse(window.localStorage.getItem(OPPONENT_PREFS_KEY) || "null");
    if (saved && typeof saved === "object") {
      if (saved.aiPlayer === null || saved.aiPlayer === "dark" || saved.aiPlayer === "light") prefs.aiPlayer = saved.aiPlayer;
      if (Object.prototype.hasOwnProperty.call(AI_DIFFICULTY, saved.aiDifficulty)) prefs.aiDifficulty = saved.aiDifficulty;
      if (saved.humanStartSide === "dark" || saved.humanStartSide === "light") prefs.humanStartSide = saved.humanStartSide;
    }
  } catch (e) { /* storage unavailable — defaults */ }
  return prefs;
}
function saveOpponentPrefs(prefs) {
  try { window.localStorage.setItem(OPPONENT_PREFS_KEY, JSON.stringify(prefs)); } catch (e) { /* storage unavailable */ }
}

/* carry / carryRef: a game carried across a theme change (the Theme Lab,
   apps/lab.jsx, remounts the chassis with a new theme). carryRef.current
   is kept as a function returning a plain snapshot of the game (see
   snapshotGame near the end of the component); handing that snapshot
   back as `carry` on the next mount restarts the chassis on exactly that
   position, turn, history and log. The rules engine's own module state
   (board size, laws, holes, missing squares) lives in engine/ and is
   untouched by a remount, so only React state needs carrying. */
/* The dock's words by default (theme.dockWords overrides any of them). */
const DOCK_WORDS = {
  views: ["Player", "Top", "Room"],
  focus: "Focus",
  endGame: "End game",
  newGame: "New game",
  moveLog: "Move log",
  // The way into Watch a replay (a pasted move log, played back; watch,
  // since "Replay" read as playing it again: user, "Switch to watch").
  replay: "Watch a replay",
  plainRules: "Plain rules",
  nextGame: "Next game",
};

/* How well a light of colour `glow` shows on `ground` (#rrggbb each):
   the contrast (WCAG: 1 for none, 21 for black on white) the ground makes
   with the light drawn over it as strongly as the middle of the corner
   piece's pool of light is (55%), or null for anything else. (A dark
   colour's glow barely lifts a dark ground, though the colours alone
   may differ a good deal.) The corner piece's light after a game uses
   it (dockGlow in the component). */
function glowShows(glow, ground) {
  const rgb = (hex) => {
    const m = /^#([0-9a-f]{6})$/i.exec(String(hex || "").trim());
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  };
  const g = rgb(glow), b = rgb(ground);
  if (!g || !b) return null;
  const ch = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = (c) => 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2]);
  const x = lum(b.map((v, i) => v + 0.55 * (g[i] - v))), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/* The game's own things over the board in play, each by its test id: out
   of the way while a story scene has the screen (STORY_SCENES, below; the
   style is the component's). Anything new that floats over the board in a
   game belongs here (user, a phone screenshot of Undo move still up as the
   den's camera turned to the hallway: "There are other situations where
   some of the new menus are not disappearing during the first time
   playthrough when they need to"; Undo move and End turn, the hold's
   ring and its note, the end-turn question and the tour had never been
   added). The phone's bar is one of them, with its own Undo move and End
   turn; its menu isn't (the call's rows are read from it). */
const PLAY_UI = [
  "points-counter", "turn-buttons-float", "end-turn-ask", "hold-to-end", "hold-to-end-hint",
  "piece-card", "why-not", "why-not-pointer", "unused-points-note",
  "check-alert", "check-alert-recall", "dock-call-aura", "corner-menu",
  "tour-card", "tour-marks", "shell-bar", "shell-hint",
];
/* A story scene has the screen, each flagging itself on the page: a visit
   to the set, the book or the phone, and the hall (den-fx.js, den-hall.js);
   the den looking round as the set acts up, and held on it (den-fx.js
   lureLock); home from the trip, its card and the lamp to settle in by
   (den-fx.js); the order form glowing by the board (tienda-overlay.js);
   the set's commercial (engine/journey.js); Futuris's summons; the trip,
   the ending and the store's clerk. */
const STORY_SCENES = [
  "html.ec-tv-visit", "html.ec-hall-scene", "html.ec-den-lock", "html.ec-home-card", "html.ec-settle",
  "html.ec-order-paper", "html.ec-commercial", "html.ec-summon",
  "body:has(.den-trip, .den-ending, .td-clerk-layer)",
];
// (A rule a scene: a browser that can't read one scene's selector, :has()
// before it was everywhere, drops that rule alone, not every scene's.)
const PLAY_UI_ASIDE = STORY_SCENES.map((s) => `${s} :is(${PLAY_UI.map((id) => `[data-testid="${id}"]`).join(", ")}) {
  opacity: 0 !important; pointer-events: none !important; transition: opacity 0.4s ease !important;
}`).join("\n");

/* The chassis, if this browser will draw 3D at all (chassis/gl-watch.js):
   when it won't make a WebGL context (blocked after a graphics crash, or
   switched off), a card that says so, in the world's look, in place of the
   empty page a renderer that couldn't start left. */
export default function ElCabeza3D(props) {
  const [canDraw] = useState(webglWorks);
  if (!canDraw) return typeof document !== "undefined" ? createPortal(<PictureOut theme={props.theme} kind="none" />, document.body) : null;
  return <ElCabeza3DScene {...props} />;
}

function ElCabeza3DScene({ theme, initialMuted = false, onMutedChange, carry = null, carryRef = null, mobileShell = null, invertTilt = false, titleInfo = true, titleBadge = true, onLeave = null }) {
  // Drawn again, every word in it, when the player changes the language
  // (chassis/i18n.js; the game itself goes on as it was).
  useLanguage();
  /* The picture gone (chassis/gl-watch.js; the user's Moto G Stylus 5G:
     "There's something not right here."): the board's or the corner
     piece's WebGL context lost. At once the world's dark covers the
     browser's white canvas ("waiting": the browser usually gives it back
     within a moment); not given back, a card that loads the page again
     (PictureOut.jsx). Either goes by itself when the picture comes back. */
  const glRef = useRef({ board: null, dock: null });
  const [pictureOut, setPictureOut] = useState(null);
  const glState = (which, state) => {
    glRef.current[which] = state;
    const all = Object.values(glRef.current);
    setPictureOut(all.includes("stuck") ? "stuck" : all.includes("lost") ? "waiting" : null);
  };
  // Up and down the other way for a mouse (a page's choice: Big Glutts,
  // user; a finger always goes Futuris's way, grabLatch).
  const invertTiltRef = useRef(invertTilt);
  invertTiltRef.current = invertTilt;
  const C = carry && typeof carry === "object" ? carry : null;
  const carried = (key, fallback) => (C && C[key] !== undefined ? C[key] : typeof fallback === "function" ? fallback() : fallback);
  const opponentPrefsRef = useRef(null);
  if (opponentPrefsRef.current === null) opponentPrefsRef.current = loadOpponentPrefs(theme.defaultOpponent || null);
  const savedOpponent = opponentPrefsRef.current;
  const { COLORS, HEX, EDGE_RADIUS, modalBackdrop, modalSurface, canvasGradientStart, canvasGradientEnd } = theme;
  // What this theme calls the two sides ("Red" / "Blue" in De Stijl,
  // "Walnut" / "Ash" for the wooden set): every side the player reads.
  const SIDE_NAMES = sideNamesOf(theme);
  const sideName = (side) => SIDE_NAMES[side === "dark" ? "dark" : "light"];
  /* Display face for the masthead title and modal headers (Move Log,
     the intro panel, the end-of-game banner). Themes without their own
     opinion fall back to Standard's Fraunces — only Futuris currently
     overrides this, with Chakra Petch. */
  const titleFontFamily = theme.titleFontFamily || "'Fraunces', serif";
  /* The camera's pitch for the setup screen and Current Player View
     (radians from straight down). A theme set in a room (Tienda) can
     look a little lower, so the room shows behind the board. */
  const VIEW_PHI = theme.viewPitch ?? 0.86;
  // The rules cards' colours: the theme's own, with any overrides it
  // gives for text on the rules sheet (a bright accent can be too light
  // to read there).
  const RULES_COLORS = theme.rulesColors ? { ...COLORS, ...theme.rulesColors } : COLORS;

  /* Style helpers — nested here (not module-level) so they close
     over the theme's own COLORS/HEX rather than needing them passed
     as arguments at every call site. */
  const MINI_BUTTON_BASE = {
    fontFamily: "'IBM Plex Mono', monospace",
    fontSize: 10,
    letterSpacing: "0.1em",
    textTransform: "uppercase",
    padding: "6px 10px",
    cursor: "pointer",
    border: `1.5px solid ${COLORS.charcoal}`,
  };

  /* The fill for anything that stands for a side (its buttons, chips and
     dots). A theme can dress these in its own material (Tienda: the
     pieces' woodgrain, theme.sideSurface); otherwise the flat body
     colours. Returns { background, color, textShadow? }. */
  function sideFill(side) {
    const own = theme.sideSurface && theme.sideSurface(side);
    if (own) return own;
    const isDark = side === "dark";
    return { background: isDark ? COLORS.bodyDark : COLORS.bodyLight, color: isDark ? COLORS.bodyLight : COLORS.bodyDark };
  }

  /* Which of a row of side buttons is the current pick. Flat colours fade
     the others back; a material (theme.sideSurface) stays at full
     strength, so the wood always reads as its side, and the pick gets an
     ink ring instead. */
  function pickedMark(active) {
    if (!theme.sideSurface) return { opacity: active ? 1 : 0.35 };
    return { opacity: 1, boxShadow: active ? `0 0 0 2px ${COLORS.cream}, 0 0 0 3.5px ${COLORS.charcoal}` : "none" };
  }
  /* The sides' wood pictures (theme.sideSurface: each a small drawing of
     its own, made once) made while the page is idle after it opens, not
     the first time a button wears them: that was in the middle of the
     computer's first turn, a stall of its own on a slow phone. */
  useEffect(() => {
    if (!theme.sideSurface) return undefined;
    const warm = () => { try { theme.sideSurface("dark"); theme.sideSurface("light"); } catch (e) { /* flat colours then */ } };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(warm, { timeout: 5000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(warm, 2000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function playerButtonStyle(player) {
    const isDark = player === "dark";
    return {
      ...MINI_BUTTON_BASE,
      // bodyDark/bodyLight, not the raw charcoal/cream ink tokens —
      // Futuris's own charcoal/cream are inverted for its dark UI, which
      // would otherwise swap which player's button reads as filled-
      // dark vs filled-light. See the same fix on the move-log column
      // headers.
      ...sideFill(isDark ? "dark" : "light"),
    };
  }

  // A quiet text control in the dock (its links): small, underlined.
  function dockLinkStyle() {
    return {
      fontFamily: "'IBM Plex Mono', monospace",
      fontSize: 10.5,
      letterSpacing: "0.1em",
      textTransform: "uppercase",
      color: COLORS.charcoal,
      background: "transparent",
      border: "none",
      padding: "6px 2px",
      textDecoration: "underline",
      textUnderlineOffset: 3,
      textDecorationColor: COLORS.slateSoft,
      cursor: "pointer",
    };
  }
  function ghostButtonStyle() {
    return {
      ...MINI_BUTTON_BASE,
      background: "transparent",
      color: COLORS.slate,
      borderColor: COLORS.slateSoft,
    };
  }

  // Translucent version of a theme hex color, for the dock's glass
  // effect — backdropFilter's blur only reads through a background
  // that isn't fully opaque.
  function hexToRgba(hex, alpha) {
    const clean = hex.replace("#", "");
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  /* For a row of mutually-exclusive choices (opponent type, difficulty) —
     the selected option reads as filled/committed, the rest sit quiet. */
  function toggleButtonStyle(active) {
    // (A theme may name its own "chosen" colour, to match how it shows
    // anything on: the Lab's designs, their accent.)
    return active
      ? { ...MINI_BUTTON_BASE, background: COLORS.selected || COLORS.charcoal, color: COLORS.selectedInk || COLORS.cream, ...(COLORS.selected ? { borderColor: COLORS.selected } : null) }
      : ghostButtonStyle();
  }

  /* For the two compact "AI" opponent buttons — selected reuses the same
     filled player coloring as playerButtonStyle (Stop here uses it too),
     so a glance tells you which side, if any, is AI-controlled without
     needing the label to spell it out. Unselected keeps a hint of the
     color in the text rather than going fully neutral, since "AI" alone
     gives no other way to tell the two buttons apart at rest. */
  /* AI side buttons: pill-shaped, and fully colored for their side at ALL
     times — charcoal-filled/cream-text for Dark, cream-filled/charcoal-
     text-and-border for Light — not just when selected. That persistence
     is the point: a toggle button's fill appears and disappears with
     selection, so it can't double as "this is what Dark/Light actually
     looks like." Selection is communicated purely by opacity, applied at
     the call site, same as every other button in this row.
     The rounded shape is what keeps a solid-charcoal-filled Dark button
     from being visually interchangeable with Human-active — also solid
     charcoal, also cream text, but rectangular. Round reads as "a player-
     color chip" instead, echoing the small circular dots already used for
     exactly that purpose in the status bar and the move record's Dark/
     Light column headers — the same visual idea reused, not a new one. */
  /* The dock's online panel (chassis/online.js): a menu (host or join), the
     host's code and link while they wait, the guest's code to type, and
     where the game stands once it's on. */
  function renderOnlinePanel() {
    const o = online;
    const label = { fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", color: COLORS.slate };
    const line = { fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, lineHeight: 1.45, color: COLORS.slate, margin: 0 };
    const btn = (primary) => ({
      fontFamily: "'IBM Plex Mono', monospace", fontSize: 10.5, letterSpacing: "0.12em", textTransform: "uppercase",
      color: primary ? COLORS.cream : COLORS.charcoal, background: primary ? COLORS.charcoal : "transparent",
      border: `1.5px solid ${COLORS.charcoal}`, padding: "8px 11px", cursor: "pointer", flex: "1 1 0", minWidth: 0, whiteSpace: "nowrap",
    });
    const link = o && o.code ? joinLink(o.code) : "";
    const copy = (text, what) => {
      try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => setOnline((x) => (x ? { ...x, copied: what } : x)), () => {}); } catch (e) { /* no clipboard */ }
    };
    const back = () => { setOnlineView(null); setShowOpponentPicker(true); };
    const ready = relayReady();
    const row = (children) => <div style={{ display: "flex", gap: 6, alignItems: "stretch" }}>{children}</div>;
    let body;
    if (onlineView === "menu" || !o) {
      body = (
        <>
          {!ready && (
            <p data-testid="online-not-ready" style={line}>
              The online server isn’t set up yet: its address is a placeholder until it’s deployed (server/README.md).
            </p>
          )}
          {row(<>
            <button type="button" className="ec-btn" data-testid="online-host" disabled={!ready} onClick={hostOnline} style={{ ...btn(true), opacity: ready ? 1 : 0.45 }}>Host a game</button>
            <button type="button" className="ec-btn" data-testid="online-join-view" disabled={!ready} onClick={() => setOnlineView("join")} style={{ ...btn(false), opacity: ready ? 1 : 0.45 }}>Join with a code</button>
          </>)}
          <button type="button" className="ec-btn" data-testid="online-back" onClick={back} style={{ ...dockLinkStyle(), alignSelf: "flex-start" }}>Back</button>
        </>
      );
    } else if (o.status === "error") {
      body = (
        <>
          <p data-testid="online-error" style={{ ...line, color: "#b3261e" }}>{o.error}</p>
          {row(<>
            <button type="button" className="ec-btn" data-testid="online-again" onClick={() => { leaveOnline(); setOnlineView("menu"); setShowOpponentPicker(false); }} style={btn(false)}>Back</button>
          </>)}
        </>
      );
    } else if (o.role === "host") {
      body = (
        <>
          {o.status === "connecting" ? (
            <p data-testid="online-status" style={line}>Connecting to the server…</p>
          ) : (
            <>
              <div data-testid="online-code-row" style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
                <span style={label}>Game code</span>
                <span data-testid="online-code" style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 18, letterSpacing: "0.18em", color: COLORS.charcoal }}>{o.code}</span>
              </div>
              {row(<>
                <button type="button" className="ec-btn" data-testid="online-copy-link" onClick={() => copy(link, "link")} style={btn(false)}>{o.copied === "link" ? "Link copied" : "Copy a link"}</button>
                <button type="button" className="ec-btn" data-testid="online-copy-code" onClick={() => copy(o.code, "code")} style={btn(false)}>{o.copied === "code" ? "Code copied" : "Copy the code"}</button>
              </>)}
              <p data-testid="online-status" style={line}>
                {o.status === "gone" ? "The other player left." : o.status === "playing" ? "In play." : o.peer ? "The other player is here: Begin Game when ready." : "Waiting for the other player…"}
                {" "}{t("You play {mine}, first; they play {theirs}.", { mine: sideName(o.mySide), theirs: sideName(o.theirSide) })}
                {awaitingBegin && o.status !== "gone" && (
                  <>
                    {" "}
                    <button type="button" className="ec-btn" data-testid="online-swap" onClick={toggleStartingPlayer} style={{ ...dockLinkStyle(), padding: "0 2px", fontSize: 10 }}>Swap sides</button>
                  </>
                )}
              </p>
            </>
          )}
          {o.link === "down" && o.status !== "connecting" && <p data-testid="online-link" style={{ ...line, color: "#b3261e" }}>Your connection dropped; trying again…</p>}
          <button type="button" className="ec-btn" data-testid="online-leave" onClick={leaveOnline} style={{ ...dockLinkStyle(), alignSelf: "flex-start" }}>Leave</button>
        </>
      );
    } else {
      // the guest
      const joined = o.status === "waiting" || o.status === "playing" || o.status === "gone";
      body = joined ? (
        <>
          <p data-testid="online-status" style={line}>
            {o.status === "gone" ? "The other player left." : o.status === "playing" ? t("In play with {code}.", { code: o.code }) : t("Joined {code}. Waiting for the host to begin…", { code: o.code })}
            {" "}{t(o.status === "waiting" ? "You play {mine}; they play {theirs}, first." : "You play {mine}; they play {theirs}.", { mine: sideName(o.mySide), theirs: sideName(o.theirSide) })}
          </p>
          {o.link === "down" && <p data-testid="online-link" style={{ ...line, color: "#b3261e" }}>Your connection dropped; trying again…</p>}
          <button type="button" className="ec-btn" data-testid="online-leave" onClick={leaveOnline} style={{ ...dockLinkStyle(), alignSelf: "flex-start" }}>Leave</button>
        </>
      ) : o.status === "connecting" ? (
        <p data-testid="online-status" style={line}>{t("Joining {code}…", { code: o.code })}</p>
      ) : null;
    }
    // (the join view before any code's been sent)
    if (onlineView === "join" && (!o || (o.role === "guest" && o.status !== "connecting" && o.status !== "waiting" && o.status !== "playing" && o.status !== "gone"))) {
      body = (
        <>
          {o && o.status === "error" && <p data-testid="online-error" style={{ ...line, color: "#b3261e" }}>{o.error}</p>}
          {row(<>
            <input
              data-testid="online-code-input"
              value={joinCodeText}
              onChange={(e) => setJoinCodeText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") joinOnline(joinCodeText); }}
              placeholder="KQ7M3H"
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="characters"
              aria-label="The game code to join"
              style={{ flex: "1 1 0", minWidth: 0, fontFamily: "'IBM Plex Mono', monospace", fontSize: 14, letterSpacing: "0.16em", textTransform: "uppercase", color: COLORS.charcoal, background: COLORS.slateFaint, border: `1px solid ${COLORS.slateSoft}`, borderRadius: 4, padding: "7px 10px", outlineColor: COLORS.charcoal }}
            />
            <button type="button" className="ec-btn" data-testid="online-join" onClick={() => joinOnline(joinCodeText)} style={{ ...btn(true), flex: "0 0 auto" }}>Join</button>
          </>)}
          <button type="button" className="ec-btn" data-testid="online-back" onClick={() => { if (o) leaveOnline(); setOnlineView("menu"); setShowOpponentPicker(false); }} style={{ ...dockLinkStyle(), alignSelf: "flex-start" }}>Back</button>
        </>
      );
    }
    return (
      <div data-testid="online-panel" style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%", minWidth: 0 }}>
        <span style={label}>Online</span>
        {body}
      </div>
    );
  }

  function aiSideButtonStyle(side) {
    const isDark = side === "dark";
    return {
      fontFamily: "'IBM Plex Mono', monospace",
      fontSize: 10,
      letterSpacing: "0.1em",
      textTransform: "uppercase",
      padding: "6px 14px",
      cursor: "pointer",
      borderRadius: 999,
      border: `1.5px solid ${COLORS.charcoal}`,
      // bodyDark/bodyLight — see the comment on playerButtonStyle above.
      ...sideFill(isDark ? "dark" : "light"),
    };
  }

  const mountRef = useRef(null);
  const three = useRef({});
  const anim = useRef(null);
  // Keyed by piece id -> { pieceRef, mesh, shell }, so the "build pieces"
  // effect below can tell which pieces are untouched since the last render
  // (commitRef's setPieces calls keep the exact same object reference for
  // every piece the move didn't affect — see that function's own comment)
  // and skip disposing/rebuilding their mesh+shell entirely.
  const pieceMeshCacheRef = useRef(new Map());
  /* Interlocked odd shapes pressed together (engine/shapes.js
     pressOffsets; user, of two Arcos side by side flickering: "Press them
     together"). Each cache entry also carries press (how far its mesh and
     shell are drawn off its squares now) and pressTo (where they're
     going), eased between while nothing moves; a move takes the press off
     the pieces it moves as it begins (its animation works from their
     squares), and off those pressed to them, which let go with them
     (unpress), and the board's next build sets them again. The rest stay
     pressed all through it (user, of De Stijl's blue blocks, pressed into
     a red Arco, hopping a tenth of a square back onto their own squares
     each time the red Cabeza slid off across the board, and back after:
     "Do you see how the blue pieces wiggle when the red Cabeza moves?
     That must be fixed."). */
  const pressRef = useRef({ moving: false, last: 0, hooked: null });
  const commitRef = useRef(null);
  /* This turn's trail of positions (see commitRef): one entry per move
     made so far, holding the board and the turn's bookkeeping from just
     BEFORE that move. A move that recreates one of those boards rewinds
     the turn to it and refunds the points spent since. */
  const turnTrailRef = useRef([]);
  /* Always-fresh reference to beginMove, reassigned every render (same
     pattern as commitRef). Needed because the AI's continuation logic
     fires from a setTimeout — by the time that callback actually runs,
     a beginMove closure captured at the moment the timer was scheduled
     would still see the stale `busy: true` from the step that's still
     finishing, and its own guard would silently refuse to start the
     next roll. Reading beginMoveRef.current at call time instead always
     gets whatever render most recently ran. */
  const beginMoveRef = useRef(null);
  /* The board the test hooks move on (__EC_TEST_MOVE__, __EC_TEST_SPLIT_TO__),
     set beside beginMoveRef at every render, so a test's move is made on
     the board beginMove will check it against. The hooks themselves are
     made in an effect, which React may run a frame after it draws: a test
     reading the screen in between and moving at once would otherwise send
     a piece from where it stood before its last move (most likely why CI
     once dropped e2e-points' roll back after a roll: from the old square
     it runs off the board). */
  const testBoardRef = useRef(null);
  const stepInFlightRef = useRef(false); // (see snapshotGame)
  /* The AI's fully-decided turn for its current move, set once when it
     starts thinking and cleared the moment that turn ends for any
     reason (crush, goal, running out of steps, or the AI choosing to
     stop early). null whenever no AI turn is in flight. */
  const aiDirsRef = useRef(null);
  /* How many of the AI's own most recent consecutive turns moved its
     Cabeza — real history that findBestAiTurn has no other way to see,
     since it only ever looks at the current `pieces` snapshot. Fed into
     findBestAiTurn on every AI decision, then updated right after a
     turn is chosen (see the orchestration effect below); reset to 0 on
     New Game so a fresh game never inherits it from the last one. Only
     Hard difficulty actually reads this (see AI_DIFFICULTY), but it
     costs nothing to keep updated regardless of difficulty. */
  const aiCabezaStreakRef = useRef(0);
  // piece id -> consecutive AI turns it has moved in (see runAiSearch).
  const aiPieceStreaksRef = useRef({});
  // Where the AI's pieces stood at the start of each of its last few
  // turns ({ id: placeKey }), oldest first: putting a piece straight back
  // costs it a little (engine/ai.js backtrackBias).
  const aiPlacesRef = useRef([]);
  /* Lets a human queue their turn's second input (a continuation
     direction, or a "stop here") WHILE the first step's roll/slide
     animation is still playing, instead of that tap being silently
     dropped until the animation finishes — see beginMove (where this is
     populated) and onUp/the consuming effect below (where it's read).
     inFlightRef describes the step currently animating: the piece it
     belongs to, and — only when a further step is actually possible
     from the resulting position (not a crush/win, and under maxSteps)
     — the second-step candidates a tap can be matched against, computed
     the same way generateTurns/commitRef.current already would, just
     up front rather than waited on. null whenever no step is animating,
     or the one that is can't be continued anyway. pendingIntentRef is
     the single queued action such a tap resolved to (at most one: a
     turn is at most 2 steps, so there's never more than one "next"
     action to remember); consumed and cleared by the effect below the
     moment the animation it was waiting on actually commits. */
  const inFlightRef = useRef(null);
  const pendingIntentRef = useRef(null);
  /* cam.current holds where input WANTS the camera — set instantly and
     directly by drag, wheel, and pinch. The camera actually reads from
     cam.current.view, which chases those goals every frame at a fixed
     rate (see tick()). That separation is what removes the twitchiness:
     without it, every raw pointer sample was applied to the camera
     immediately, so any jitter in the input showed up immediately too. */
  const cam = useRef({
    theta: 0,
    phi: VIEW_PHI,
    radius: 17,
    target: new THREE.Vector3(0, 0, 0),
    view: { theta: 0, phi: VIEW_PHI, radius: 17, target: new THREE.Vector3(0, 0, 0) },
  });
  /* Current Player View / Top-Down View's own zoom radius, captured
     ONCE per game (see captureViewBaselines, called right when Begin
     Game is pressed) and reused by every later press of either button
     or gesture — never recomputed against whatever the window happens
     to measure at click time. Per feedback: resizing the browser
     window between two presses of the same button used to change its
     framing, because the fit itself (fitRadiusToBoard) measures
     against the LIVE canvas size every time it runs. These hold the
     one-time "absolute" answer instead; recenterView/topDownView read
     from here first and only fall back to a live fit if a ref is
     somehow still null (defensive — Begin Game always populates both
     before either button is ever reachable). Nulled out in handleReset
     so the NEXT game's Begin Game press captures its own fresh
     baseline rather than inheriting the previous game's. */
  const currentPlayerViewRadiusRef = useRef(null);
  const topDownViewRadiusRef = useRef(null);
  /* A performance.now() deadline: while now() is before this, tick()
     uses RESET_CAMERA_DAMPING instead of the normal CAMERA_DAMPING.
     Set once, in handleReset, right when the post-reset camera move
     is kicked off; 0 (its initial value) is always in the past, so
     normal interactive damping is what's active the rest of the time
     with no extra guard needed. */
  const resetTransitionUntilRef = useRef(0);
  /* A view jump (Current Player View, Top-Down View, the Room view: a
     two-finger flick or their buttons) glides there on an ease-in-out
     curve instead of the damping's lurch (user: "the camera should move
     more gracefully. It's a bit too abrupt"): the damping covers 60% of
     the way in the first tenth of a second. Armed by glideCamera(); the
     tick fills in from/to on its next frame and drops it if a finger or
     the wheel moves the goal meanwhile (the damping takes over from
     wherever the view is). */
  const glideRef = useRef(null);

  const [pieces, setPieces] = useState(() => carried("pieces", createInitialPieces));
  const [currentPlayer, setCurrentPlayer] = useState(() => carried("currentPlayer", savedOpponent.humanStartSide));
  const [selectedId, setSelectedId] = useState(() => carried("selectedId", null));
  const [hoveredId, setHoveredId] = useState(null);
  const [hoverShadow, setHoverShadow] = useState(null);
  const [stepsUsed, setStepsUsed] = useState(() => carried("stepsUsed", 0));
  const [turnSnapshot, setTurnSnapshot] = useState(() => carried("turnSnapshot", null));
  const [pendingNotation, setPendingNotation] = useState(() => carried("pendingNotation", []));
  /* Split Movement bookkeeping (both empty except during a Split turn):
     the distinct pieces that have already moved this turn (capped at
     MAX_PIECES_PER_TURN), and a piece-tagged record of every step taken so
     the move log can name each piece and undo can animate each piece's own
     moves in reverse. A normal one-piece turn leaves movedPieceIds with a
     single id and pendingSteps a single label group — identical output to
     before. Both reset wherever stepsUsed resets to 0. */
  const [movedPieceIds, setMovedPieceIds] = useState(() => carried("movedPieceIds", []));
  const [pendingSteps, setPendingSteps] = useState(() => carried("pendingSteps", []));
  const [log, setLog] = useState(() => carried("log", []));
  // (The log's length, for a theme counting the moves made: the den's hall.)
  const logRef = useRef(log);
  logRef.current = log;
  const [status, setStatus] = useState(() => carried("status", "playing"));
  // (For a theme's own clock: the den's hall, den-hall.js.)
  const statusRef = useRef(status);
  statusRef.current = status;
  /* Every completed turn, oldest first, each entry holding full state
     from immediately BEFORE that turn started plus what's needed to
     animate it backward: which piece moved, the direction sequence it
     took, and any piece it crushed (which has to be resurrected, since
     its mesh no longer exists once "build pieces" runs without it).
     Distinct from turnSnapshot, which only covers a turn still in
     progress and is cleared the instant that turn settles.

     This is what powers "Undo Turn": walk back through real game
     history, one full turn at a time, all the way to the start of the
     game if wanted, on either side, against a Human or an AI opponent.
     Captured at every point a turn actually completes (see endTurn,
     and the crush/goal branches in commitRef.current, which bypass
     endTurn entirely) and trimmed from the end as entries are
     consumed by an undo — this is real history, not a single-slot
     snapshot. */
  const [turnHistory, setTurnHistory] = useState(() => carried("turnHistory", []));
  /* A game replayed from a pasted move log (user: "a way to take a copied
     move log and have it replay a game"; engine/replay.js). null, or
     { rec, total, phase: "setup" | "play" | "done", playing, speed,
     untilTurn (Next turn: play up to there), stopAt (Stop, mid-turn: end
     the replay once that turn's played out), error }. The turns play
     through beginMove, as taps would, so the
     log, the history and undo build up as in a game played by hand.
     Where it's got to is the game's own: the turn is turnHistory's
     length (a replay starts from a fresh game), the step the turn's
     pendingSteps. While one plays the board takes no input, the
     computer doesn't move and nothing is refunded (a record never goes
     back to a board its turn already had). */
  const [replay, setReplay] = useState(null);
  // (Its end, too, until Play on: the computer waits while the last
  // position is looked at.)
  const replaying = !!replay;
  const replayingRef = useRef(false);
  replayingRef.current = replaying;
  /* Which turn of the game is being played (engine/constants.js
     OPENING_TURN: the turns settled so far), so that under the Punto law
     every budget read here (the dots, a second move, a hand-over, the
     hold) sees the opening's short turns: the first one action, the
     second two, the rest the full budget. A replayed record brings its
     own laws, so an old record without the law replays its full opening.
     Set as the render reads it, so the handlers and effects that follow
     agree with what's on screen; the computer's own search gets it
     through its config (openingTurn), at its root alone. */
  const openingTurn = status === "playing" ? turnHistory.length : -1;
  setOpeningTurn(openingTurn);
  // Its speeds (user: "a slowdown feature, like 0.75, 0.5"): the moves
  // themselves at that rate (the render loop's step), not only the pauses
  // between them.
  const REPLAY_SPEEDS = [0.5, 0.75, 1, 1.5, 2, 4];
  const replayRateRef = useRef(1);
  replayRateRef.current = replay && replay.phase === "play" ? replay.speed || 1 : 1;
  const [replaySpeedMenu, setReplaySpeedMenu] = useState(false);
  /* The corner menu's tab steps down under the replay's bar wherever the
     two would meet (user, on a phone: "the rules button is blocking the
     playback controls"): the px it then stands at, or null. */
  const replayBarRef = useRef(null);
  const [cornerBelow, setCornerBelow] = useState(null);
  // Its sheet (a pasted log in, what it holds, Replay), and the paste.
  const [showReplaySheet, setShowReplaySheet] = useState(false);
  const [replayText, setReplayText] = useState("");
  /* Save & carry (chassis/saves.js; user: "saves that survive clearing the
     browser or carry to another device"): the sheet, its word on what it
     last did, the code typed to restore, and the cloud code this browser
     holds. */
  const [showSavesSheet, setShowSavesSheet] = useState(false);
  const [savesNote, setSavesNote] = useState(null); // { text, kind: "ok" | "err" | "busy" }
  const [savesCodeText, setSavesCodeText] = useState("");
  const [cloudCode, setCloudCode] = useState(() => { const r = cloudRecord(); return r ? r.code : ""; });
  const savesFileRef = useRef(null);
  // Test-only mirror of the move log plus each turn's piece-tagged steps,
  // so e2e tests can read what a turn actually did (e.g. an AI Split
  // Movement turn moving two pieces) without parsing rendered text.
  useEffect(() => {
    if (typeof window !== "undefined") {
      window.__EC_TEST_LOG__ = log.map((e) => ({ player: e.player, notation: e.notation, mark: e.mark }));
      window.__EC_TEST_TURNS__ = turnHistory.map((h) => ({ player: h.currentPlayer, steps: (h.steps || []).map((st) => ({ pieceId: st.pieceId, dir: st.dir })) }));
    }
  }, [log, turnHistory]);
  // Test-only: when a test sets window.__EC_TEST_HOOKS__ before load, it
  // can place an arbitrary position during setup (e.g. an odd-shaped
  // piece next to a Cabeza) and read the live pieces back.
  useEffect(() => {
    if (typeof window === "undefined" || !window.__EC_TEST_HOOKS__) return;
    window.__EC_TEST_SET_PIECES__ = (list) => setPieces(list.map((p) => ({ ...p })));
    // The live scene (any theme), for tests that measure it.
    window.__EC_TEST_THREE__ = () => three.current;
    // Two paired black holes, as a Singularity game places them.
    window.__EC_TEST_SET_HOLES__ = (list) => { setActiveBlackHoles(list); setBlackHoles(list); };
    window.__EC_TEST_PIECES__ = pieces.map((p) => ({ ...p }));
    // Plays one move for a piece through the same path a click uses
    // (animation, commit, turn logic), and projects a piece's body to
    // screen pixels for tests that then click on it.
    window.__EC_TEST_MOVE__ = (id, dir) => {
      const { pieces, stepsUsed, selectedId } = testBoardRef.current;
      const piece = pieces.find((p) => p.id === id);
      // Under Split Movement, mid-turn, only the selected piece moves, as on
      // the board (a tap on another piece is what hands it the turn's
      // points, the piece limit and all: __EC_TEST_SPLIT_TO__).
      if (piece && stepsUsed > 0 && ACTIVE_LAWS.splitMovement && piece.id !== selectedId) return false;
      if (piece && beginMoveRef.current) beginMoveRef.current(piece, dir);
      return !!piece;
    };
    // Mid-turn under Split Movement, hand the turn's points to another
    // piece, as a tap on it does (the piece limit and all); false if not.
    window.__EC_TEST_SPLIT_TO__ = (id) => {
      const { pieces, stepsUsed, canTakeSplitPoints } = testBoardRef.current;
      const p = pieces.find((x) => x.id === id);
      if (!(stepsUsed > 0 && ACTIVE_LAWS.splitMovement && canTakeSplitPoints(p))) return false;
      setSelectedId(p.id);
      return true;
    };
    // Screen position of the centre of the cube at (row, col, level) —
    // for tapping a specific cube of an odd-shaped piece (its bounding-box
    // centre can fall in the notch of an L, where a tap rightly misses).
    window.__EC_TEST_CUBE_POS__ = (row, col, level = 0) => {
      const t = three.current;
      if (!t.boardGroup || !t.camera || !t.renderer) return null;
      const v = new THREE.Vector3((col + 0.5) * SQUARE_SIZE - OFF_X, (level + 0.5) * PIECE_SCALE, (row + 0.5) * SQUARE_SIZE - OFF_Z);
      t.boardGroup.localToWorld(v);
      v.project(t.camera);
      const r = t.renderer.domElement.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    };
    // Screen position of a Cantilever Pivot arrow ("pivot-cw"/"pivot-ccw").
    window.__EC_TEST_PIVOT_ARROW_POS__ = (dir) => {
      const t = three.current;
      const hit = t.ghostGroup && t.ghostGroup.children.find((c) => c.userData.kind === "ghost" && c.userData.dir === dir);
      if (!hit || !t.camera || !t.renderer) return null;
      const v = hit.userData.midPoint.clone();
      t.ghostGroup.localToWorld(v);
      v.project(t.camera);
      const r = t.renderer.domElement.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    };
    // The board square [row, col] under a point in the board's own space
    // (a move marker's), for tests of where a marker sits.
    window.__EC_TEST_SQUARE_OF__ = (p) => [Math.floor((p.z + OFF_Z) / SQUARE_SIZE), Math.floor((p.x + OFF_X) / SQUARE_SIZE)];
    // The move markers now showing (not those fading out): [{ dir,
    // sprites }]. (sprites: the cost badges were sprites over them, gone
    // since the user had them taken out entirely.)
    window.__EC_TEST_MARKERS__ = () => {
      const t = three.current;
      if (!t.ghostGroup) return [];
      return t.ghostGroup.children.filter((o) => o.userData.kind === "ghostLine" && !o.userData.fadingOut).map((o) => {
        let sprites = 0, light = 0;
        // (light: the brightest of its parts, as drawn now; a throb's.)
        o.traverse((c) => { if (c.isSprite) sprites++; if (c.material && typeof c.material.opacity === "number") light = Math.max(light, c.material.opacity); });
        return { dir: o.userData.dir, sprites, light: Math.round(light * 100) / 100 };
      });
    };
    // A piece's box on the screen (pieceScreenRect: the card and the note
    // keep off the chosen piece's).
    window.__EC_TEST_PIECE_RECT__ = (id) => pieceScreenRect(id);
    window.__EC_TEST_SCREEN_POS__ = (id) => {
      const t = three.current;
      const mesh = t.pieceGroup && t.pieceGroup.children.find((c) => c.userData.pieceId === id && c.userData.kind === "piece");
      if (!mesh || !t.camera || !t.renderer) return null;
      const v = new THREE.Vector3();
      mesh.getWorldPosition(v);
      v.project(t.camera);
      const r = t.renderer.domElement.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    };
    // Test-only: move the camera (theta, phi, radius) to look round a
    // theme's room, as a drag and a pinch would.
    window.__EC_TEST_CAM__ = (patch) => {
      if (patch) {
        const { target, snap, ...rest } = patch;
        Object.assign(cam.current, rest);
        if (Array.isArray(target)) cam.current.target.set(target[0], target[1], target[2]);
        // (snap: there at once, the view too, no easing.)
        if (snap) {
          const v = cam.current.view;
          v.theta = cam.current.theta; v.phi = cam.current.phi; v.radius = cam.current.radius; v.target.copy(cam.current.target);
        }
      }
      const c = cam.current, v = c.view;
      return {
        theta: c.theta, phi: c.phi, radius: c.radius, dollhouse: !!c.dollhouse, target: [c.target.x, c.target.y, c.target.z], roomLimit: roomLimitRef.current,
        // (Where the eased view has got to.)
        view: { theta: v.theta, phi: v.phi, radius: v.radius, target: [v.target.x, v.target.y, v.target.z] },
      };
    };
  }, [pieces, stepsUsed, selectedId, movedPieceIds]);
  /* React-visible copy of the Black Hole Squares LAW's current
     placement — engine/constants.js's own BLACK_HOLES is plain mutable
     module state, invisible to React's render cycle, same reason
     `pieces` is its own useState rather than being read off some
     engine-side array. Populated by finalizeSingularityBegin
     (themes/futuris-singularity.js) via the setter threaded through
     useSetupExtras below, alongside the constants.js copy every other
     consumer (rules.js, the AI worker) reads. */
  const [blackHoles, setBlackHoles] = useState(() => carried("blackHoles", []));
  /* Missing Squares TOPOLOGIES option — same cross-boundary React-state
     mirror of engine/constants.js's plain module state as blackHoles
     above (see its own comment), just for the impassable-void feature
     instead of the wormhole one. Populated by finalizeSingularityBegin
     via the setter threaded through useSetupExtras below. */
  const [missingSquares, setMissingSquares] = useState(() => carried("missingSquares", []));
  /* Snapshot of the specials (LAWS / MATTER / TOPOLOGY) chosen for the
     current game, captured by finalizeSingularityBegin (themes/futuris-
     singularity.js): the New Game card's line, the Plain rules link. null
     means a plain game. Cleared on New Game (handleReset). (The rules in
     play, for the corner menu, are read from the engine: rulesNow.) */
  const [currentVariants, setCurrentVariants] = useState(() => carried("currentVariants", null));
  /* On a real win with currentVariants set (a Singularity-originated
     game), New Game asks RETAIN vs RECONFIGURE instead of silently
     persisting — see handleNewGameClick below. */
  const [showNewGameChoice, setShowNewGameChoice] = useState(false);
  /* Which post-game overlay a blank board tap should bring back once
     dismissed — "placard" (the default; a real win always opens there
     first) or "choice" (the RETAIN/RECONFIGURE dialog, once New Game has
     been clicked from it). The two are treated as one conceptual
     "post-game overlay" with a single dismissed/shown toggle — see the
     board's own tap handler (search "post-game overlay tap-to-toggle")
     and handleNewGameClick. Never read while neither overlay can be
     showing (status !== "finished"), so it doesn't need resetting on a
     fresh game — the next win just overwrites it via the effect below. */
  const lastPostGameOverlayRef = useRef("placard");
  const [winner, setWinner] = useState(() => carried("winner", null));
  const [winReason, setWinReason] = useState(() => carried("winReason", ""));
  /* Opens automatically the moment a game ends (see the effect below),
     not on every render where status happens to already be "finished" —
     the dependency array means it only fires on the actual transition,
     so dismissing the placard (the X, backdrop click, or Escape) sticks
     until New Game, rather than being immediately forced open again. */
  const [showVictoryPlacard, setShowVictoryPlacard] = useState(() => carried("showVictoryPlacard", false));
  // A game carried in already finished keeps the placard as it was left.
  const carriedFinishRef = useRef(!!(C && C.status === "finished"));
  useEffect(() => {
    if (carriedFinishRef.current) { carriedFinishRef.current = false; return; }
    if (status === "finished") {
      lastPostGameOverlayRef.current = "placard";
      setShowVictoryPlacard(true);
    }
  }, [status]);
  /* "Move_Log Copied" feedback after handleCopyLog succeeds — persists
     rather than reverting, so re-opening the Move Log popup later in
     the same game still shows the confirmation from the last copy. */
  const [logCopied, setLogCopied] = useState(false);
  /* Same, for when handleCopyLog's clipboard attempt AND its fallback
     both fail — a visible signal on failure, not just the button
     silently staying at "Copy Move_Log" forever, which reads
     identically to the button being broken. Reverts on its own after a
     couple seconds, since a failure is worth retrying rather than
     permanently displaying. */
  const [logCopyFailed, setLogCopyFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  /* null = two-player. "dark"/"light" = that color is AI-controlled. */
  const [aiPlayer, setAiPlayer] = useState(() => carried("aiPlayer", savedOpponent.aiPlayer));
  /* Online play (chassis/online.js, server/relay.js; user: "implement
     online play against another person"): the other player at the far end
     of the relay. `online`: null, or { role: "host" | "guest", code,
     mySide, theirSide, status: "connecting" | "waiting" | "playing" |
     "gone" | "error", peer (the other player's on the line), link ("up" |
     "down": this side's own line), error, game (the host's setup) }. Their
     turns arrive as piece-tagged steps and are played here as the
     computer's plan is (the AI turn effect); yours go down the line as
     they settle (endTurn). */
  const [online, setOnline] = useState(null);
  const onlineRef = useRef(null);
  onlineRef.current = online;
  const onlineClientRef = useRef(null);
  const onlineQueueRef = useRef([]); // turns to play here, in order: { n, steps, side }
  const onlineTurnRef = useRef(0); // turns on the board so far, either side's (the relay's n)
  const onlineDrivenRef = useRef(false); // the turn being played came down the line
  const onlineHandlerRef = useRef(null);
  const [onlineTick, setOnlineTick] = useState(0);
  const [onlineView, setOnlineView] = useState(null); // the dock's online panel: "menu" | "host" | "join"
  const [joinCodeText, setJoinCodeText] = useState("");
  // The side that isn't yours to move: the computer's, or the other player's.
  const foeSide = aiPlayer || (online && online.theirSide) || null;
  /* Which of the opponent row's two sub-views is showing — decoupled
     from aiPlayer itself so the Back control can return to the
     Human/AI-side picker WITHOUT resetting the actual selection. Picking
     an AI side sets this false (collapsing to the Back+Difficulty
     view); Back sets it true again, leaving aiPlayer exactly as it was
     so the picker shows whichever side was actually chosen, still
     selected, letting a player go back purely to CONFIRM the choice
     rather than starting over. */
  // After a game: the opponent and difficulty for the next, folded under
  // one link ("Next game: ...") until asked for.
  const [nextOpen, setNextOpen] = useState(false);
  const [showOpponentPicker, setShowOpponentPicker] = useState(() => carried("showOpponentPicker", savedOpponent.aiPlayer === null));
  /* Null, or "dark"/"light" for ~1.3s right after that side is picked —
     drives the brief confirmation overlay over the dock panel (see its
     own render below) so picking an AI side reads as an obvious,
     unmistakable choice rather than a quiet toggle that only shows up
     as a state change in the collapsed Back+Difficulty row above it. */
  const [aiJustSelected, setAiJustSelected] = useState(null);
  useEffect(() => {
    if (!aiJustSelected) return;
    const timer = setTimeout(() => setAiJustSelected(null), 1300);
    return () => clearTimeout(timer);
  }, [aiJustSelected]);
  /* Which color moves first in Human vs Human games — toggled by
     re-clicking the already-selected Human button (see the opponent
     row below). Only read at New Game, when aiPlayer is guaranteed
     null (New Game always lands back in Human mode), so it never needs
     to be reconciled against an AI-opponent choice; AI games keep
     their existing fixed Dark-first behavior regardless of this. Left
     unreset by New Game itself — it's a standing preference, same as
     aiDifficulty. */
  const [humanStartSide, setHumanStartSide] = useState(() => carried("humanStartSide", savedOpponent.humanStartSide));
  const [aiDifficulty, setAiDifficulty] = useState(() => carried("aiDifficulty", savedOpponent.aiDifficulty));
  useEffect(() => {
    saveOpponentPrefs({ aiPlayer, aiDifficulty, humanStartSide });
  }, [aiPlayer, aiDifficulty, humanStartSide]);
  /* Easy, Medium and Hard always on one row with the Back arrow (user: a
     second row looks dumb). A theme's buttons can be wider than this
     row's own (Lab's designs: heavier borders, wider tracking), so the
     row fits itself: measured as laid out, and if anything has wrapped,
     a step at a time until it hasn't: the buttons' padding and tracking
     tightened; then the "Difficulty" word goes up over the three, with a
     thin line out either side across all of them, and the three take its
     place beside the arrow (user, of Parrish: "kind of like the umbrella
     for those three"; then "apply it to all the other themes that
     wrap"); then the buttons' text a little smaller, then smaller again.
     (Set on the elements themselves, !important, over any theme's own
     !important.) Again on any change of width, and whenever a font
     lands. A theme with diffLabelAbove (Parrish) has the word over the
     three at any width; any other gets it only where the row would wrap,
     and only at that width or narrower: given more room again, the word
     tries beside them once more. */
  const diffRowRef = useRef(null);
  const [diffAboveFor, setDiffAboveFor] = useState(null); // the theme the row's wrapped in (its word went up)
  const diffAboveAtRef = useRef(0); // the room it wrapped in
  const diffLabelAbove = !!theme.diffLabelAbove || diffAboveFor === theme;
  useLayoutEffect(() => {
    const row = diffRowRef.current;
    if (!row || showOpponentPicker) return undefined;
    const room = () => (row.parentElement || row).clientWidth;
    const fit = () => {
      const btns = Array.from(row.querySelectorAll("[data-ec-diff]")), label = row.querySelector("[data-ec-diff-label]");
      if (!btns.length) return;
      const set = (el, k, v) => (v == null ? el.style.removeProperty(k) : el.style.setProperty(k, v, "important"));
      const base = btns.map((b) => { set(b, "font-size", null); return parseFloat(getComputedStyle(b).fontSize) || 11; });
      const level = (n) => {
        btns.forEach((b, i) => {
          set(b, "padding-left", n >= 1 ? "5px" : null); set(b, "padding-right", n >= 1 ? "5px" : null);
          set(b, "letter-spacing", n >= 1 ? "0.02em" : null);
          set(b, "font-size", n >= 2 ? `${(base[i] * (n >= 3 ? 0.78 : 0.88)).toFixed(1)}px` : null);
        });
      };
      // The arrow and the three on one line (and the word, when it's beside
      // them): each overlaps the first top to bottom, as a wrapped one can't.
      const oneRow = () => {
        const kids = [row.querySelector("[data-ec-diff-back]"), diffLabelAbove ? null : label, ...btns].filter((k) => k && k.offsetParent !== null).map((k) => k.getBoundingClientRect());
        return kids.every((r) => r.top < kids[0].bottom - 2 && r.bottom > kids[0].top + 2);
      };
      // Beside: as they are, then tightened; past that, the word goes up.
      for (let n = 0; n <= (diffLabelAbove ? 3 : 1); n++) { level(n); if (oneRow()) { row.setAttribute("data-fit", `${diffLabelAbove ? "above-" : ""}${n}`); return; } }
      if (!diffLabelAbove) { diffAboveAtRef.current = room(); setDiffAboveFor(theme); return; }
      row.setAttribute("data-fit", "above-3");
    };
    fit();
    let ro = null;
    if (typeof ResizeObserver !== "undefined") {
      let w = room();
      ro = new ResizeObserver(() => {
        const now = room();
        if (now === w) return;
        w = now;
        if (diffAboveFor === theme && !theme.diffLabelAbove && now > diffAboveAtRef.current + 1) setDiffAboveFor(null);
        else fit();
      });
      ro.observe(row.parentElement || row);
    }
    let live = true;
    if (typeof document !== "undefined" && document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (live) fit(); });
    // A face fetched only once it's used (Parrish's Cinzel) can land after
    // fonts.ready: fit again whenever one does.
    const fonts = typeof document !== "undefined" && document.fonts && document.fonts.addEventListener ? document.fonts : null;
    if (fonts) fonts.addEventListener("loadingdone", fit);
    return () => { live = false; if (ro) ro.disconnect(); if (fonts) fonts.removeEventListener("loadingdone", fit); };
  }, [showOpponentPicker, aiDifficulty, aiPlayer, diffLabelAbove, theme]);
  const [aiThinking, setAiThinking] = useState(false);
  /* Every game — Human vs Human included — now needs an explicit Begin
     Game press before anything can move, not just an AI-opponent game.
     Nothing is allowed to act (not the AI, not a human click, not even
     Dark moving first) until the person presses it — see selectOpponent
     and handleReset, which both re-arm this to false, and the Begin
     Game button itself, which is the only thing that sets it true. */
  const [gameArmed, setGameArmed] = useState(() => carried("gameArmed", false));
  const awaitingBegin = !gameArmed;
  useEffect(() => { setNextOpen(false); }, [status, awaitingBegin]);
  /* The way into a game in a reality, after the story (theme.realityGate,
     themes/reality-gate.js): El Cabeza or Cabeza Nova, shown as the
     reality comes up with no game under way, or when asked (a deferred
     one: Lluvia, after its descent; a finished game's "change the
     rules"). Gone once a game begins. */
  const gateCfg = theme.realityGate || null;
  // The last world played after the story (Nova's page offers it first
  // on its realities menu: realities.js lastWorld), kept as a game begins.
  useEffect(() => {
    if (gameArmed && gateCfg && gateCfg.world && storyOver()) saveLastWorld(gateCfg.world);
  }, [gameArmed, gateCfg && gateCfg.world]);
  // (After the story, or this visit's ?nova link: rulesOpen. The link's
  // first opening is Cabeza Nova's menu itself: gateStage.)
  const [gate, setGate] = useState(() => (gateCfg && !gateCfg.deferred && !gameArmed && rulesOpen(gateCfg) && (!gateCfg.when || gateCfg.when()) && !JOIN_PARAM && !savedOnlineSession() ? { stage: gateStage(), n: 0 } : null));
  useEffect(() => {
    if (!gateCfg) return undefined;
    const on = (e) => { if (rulesOpen(gateCfg)) setGate({ stage: gateStage(e.detail && e.detail.stage), sel: (e.detail && e.detail.sel) || null, n: Date.now() }); };
    window.addEventListener(GATE_EVENT, on);
    return () => window.removeEventListener(GATE_EVENT, on);
  }, []);
  useEffect(() => {
    if (gameArmed && gate) setGate(null);
    if (typeof window !== "undefined" && window.__EC_TEST_HOOKS__) window.__EC_TEST_ARMED__ = gameArmed; // tests: a game under way
  }, [gameArmed]);
  /* Change rules (user: "Do we need to have a button in every game to
     allow toggling between standard game and Cabeza Nova rules?"; of the
     options, "Go with A + B", B being this). Where the two buttons are
     (after the story, or with the ?nova link), it brings them back: at
     the foot of the Rules card in a game (CornerMenu; the Lab's Rules
     line, through the setup extras' changeRules) and in the menu between
     games, where it takes the place of the old "Cabeza Nova" and "Plain
     rules" links (user, before: after Standard Cabeza "there's no way to
     go back, while still in that theme, to return to Cabeza Nova"). A
     game being played is asked about first (rulesAsk): new rules are a
     new game. */
  const rulesChoice = !!(gateCfg && rulesOpen(gateCfg));
  const [rulesAsk, setRulesAsk] = useState(false);
  function openRulesChoice() {
    setRulesAsk(false);
    if (!awaitingBegin) resetGame(false);
    openRealityGate({ stage: "choose" });
  }
  function askChangeRules() {
    if (isPlaying && !awaitingBegin) { setRulesAsk(true); return; }
    openRulesChoice();
  }
  // (Escape keeps playing.)
  useEffect(() => {
    if (!rulesAsk) return undefined;
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); setRulesAsk(false); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [rulesAsk]);

  /* Easter egg: clicking the "EL CABEZA" title (only the text itself,
     not the header around it) reveals a small INFO button that fades in
     next to it, stays for 4 seconds, then fades back out — see
     handleTitleClick below and infoBtnTimerRef. Clicking INFO opens the
     about-the-game overlay. */
  const [infoBtnVisible, setInfoBtnVisible] = useState(false);
  const [showInfoOverlay, setShowInfoOverlay] = useState(false);
  // The original game's cue, fetched as INFO opens (see ORIGINAL_CUE_URL).
  const originalCueRef = useRef(null);
  useEffect(() => {
    if (!showInfoOverlay || originalCueRef.current || typeof Audio === "undefined") return;
    try { const a = new Audio(); a.preload = "auto"; soundElement(ORIGINAL_CUE_URL, a); originalCueRef.current = a; } catch (e) { /* made when pressed, then */ }
  }, [showInfoOverlay]);
  /* The INFO overlay's tab: "about" (the game's history) or one of the
     rules cards (chassis/RulesCards.jsx). rulesFocus names a MOVES tile
     to scroll to when a card is opened from where a rule matters. */
  const [infoTab, setInfoTab] = useState("about");
  const [rulesFocus, setRulesFocus] = useState(null);
  const infoBtnTimerRef = useRef(null);

  /* --------------------- theme plugin wiring ---------------------- */
  /* Audio: every theme exports createAudio() returning the same fixed
     set of methods (see ARCHITECTURE.md) — Standard's are all no-ops,
     Futuris's is the real Web Audio engine. The chassis calls these
     unconditionally at the same game-event sites regardless of which
     theme is mounted. */
  const audioRef = useRef(null);
  if (!audioRef.current) {
    audioRef.current = theme.createAudio();
    // The unified app remounts this whole component (key={themeName})
    // on every theme switch, which would otherwise silently drop the
    // mute preference along with the rest of this component's state —
    // a fresh engine always starts unmuted internally regardless of
    // what initialMuted says, so that has to be applied explicitly
    // here, once, right when the engine is actually created.
    if (initialMuted) audioRef.current.setMuted(true);
    if (theme.soundChannels) applyChannelLevels(audioRef.current, theme.soundChannels, loadChannelLevels(), loadMasterLevel());
    else if (audioRef.current.setVolume && hasSavedMasterLevel()) audioRef.current.setVolume(loadMasterLevel());
  }

  /* Ambient visual FX (title flicker, VHS glitch, arcs, etc. — entirely
     theme-owned, see themes/futuris.js's mountAmbientEffects). Standard
     has nothing to attach, so its own mountAmbientEffects returns
     no-ops; the chassis never branches on which theme is active. */
  const ambientRef = useRef(null);

  /* Refs the chassis always creates and passes to theme.mountAmbientEffects
     — a theme with nothing to attach to a given ref simply never reads
     it. Kept in the chassis (not the theme) because these point at DOM
     nodes the chassis itself renders. */
  const titleRef = useRef(null);
  const titleWrapRef = useRef(null);
  // Inner sibling of titleWrapRef, holding just the h1/Info button —
  // themes' glitch effects (jitter, vertical-hold) that animate a CSS
  // `transform` on the masthead target THIS ref, not titleWrapRef.
  // titleWrapRef's own transform is React-controlled (its position/
  // scale for the setup vs. relocated-corner-badge states) and a CSS
  // animation on the SAME property completely overrides an inline
  // style for the animated element — so a jitter used to blow away
  // the corner badge's scale(0.3) for its own duration, snapping the
  // whole badge to full size and back and moving its actual clickable
  // area out from under the cursor. Splitting position and effects
  // across parent/child lets both transforms compose normally instead
  // of fighting over one property on one element.
  const titleFxRef = useRef(null);
  const turnHaloRef = useRef(null);
  const turnLabelRef = useRef(null);
  const cardRef = useRef(null);
  const moveLogScrollRef = useRef(null);
  const fxOverlayRef = useRef(null);

  /* ------------------- Dock piece (idle 3D preview) ------------------
     The dock has three views (dockView): "piece" (a small, always-
     spinning 3D render of that session's randomly-chosen Cabeza-set
     piece — one of the five real piece types, built with the exact
     same theme.buildPieceVisual()/engine proportions the real board
     uses, just standing alone in its own tiny scene), "panel" (today's
     actual controls), and "corner" (the same piece, shrunk and faded
     into a bottom-right watermark once a game is under way). A single
     click/tap on the piece opens "panel" right away in "piece" view;
     in "corner" view that same single click/tap still works, but so
     does a shorter hover/hold (see handleDockPieceHoverStart) so the
     tiny post-game watermark stays reachable without needing a precise
     click. Begin Game reverses that (panel
     -> piece -> corner, on a short delay so the remorph is visible
     before it relocates). A fresh game (awaitingBegin true again) snaps
     straight back to "piece" and re-rolls which piece/color represents
     the new session (see the dockSessionSeed effect below). */
  const [dockView, setDockView] = useState(() => (C && C.gameArmed ? "corner" : "piece")); // "piece" | "panel" | "corner"
  // The menu lab (?menulab, menu-lab.js), once loaded; the dock's own menu,
  // Rings (menu-fan.js), once loaded, and its loading; and where either's
  // moved the piece while it's out ({ x, y, scale }: up to the middle, or
  // into the corner; centre, raise: the corner piece brought out to it, or
  // raised in its corner), or null.
  const menuLabRef = useRef(null);
  const ringsRef = useRef(null);
  const ringsLoadRef = useRef(null);
  const ringsAgainRef = useRef(false);
  // Which of the two the player last had out ("rings", "panel": Online's
  // page, a test's): the one the menu comes back as (reopenDockMenu).
  const lastMenuRef = useRef("rings");
  const [dockShift, setDockShift] = useState(null);
  /* Put aside while a scene has the camera's head (the den's look round
     and its hold on the set, den-fx.js: helpers.dockAside): the piece
     minimized into its corner and deaf to taps till it's let go (user,
     of a tap on it opening the menu as the den looked round: "the 3D
     button should be probably minimized at that point"). */
  const [dockAside, setDockAside] = useState(false);
  const dockAsideRef = useRef(false);
  dockAsideRef.current = dockAside;
  /* Points-left counter (user-requested, off by default, remembered per
     browser): a row of dots at the bottom centre showing how many of the
     current player's actions this turn has left — filled for
     left, hollow for spent. Switched from the dock's corner, beside
     Sound. `pointsPulse` bumps when a free detour hands points back (see
     commitRef's turn trail), replaying a short flash on the counter. */
  const [showPoints, setShowPoints] = useState(loadShowPoints);
  const [showGuide, setShowGuide] = useState(loadPieceGuide);
  const togglePieceGuide = () => { const next = !showGuide; setShowGuide(next); savePieceGuide(next); };
  // Why not, its own switch (loadWhyNot): the note on a refused move.
  const [whyNotOn, setWhyNotOn] = useState(loadWhyNot);
  const toggleWhyNot = () => { const next = !whyNotOn; setWhyNotOn(next); saveWhyNot(next); };
  const [checkAlert, setCheckAlert] = useState(loadCheckAlert);
  const toggleCheckAlert = () => { const next = !checkAlert; setCheckAlert(next); saveCheckAlert(next); };
  // The check alert's switch in the dock (setup, and in play beside Focus):
  // Focus's own little pill. (Held back in a new player's first look at
  // the setup: locked, firstLook.)
  const checkSwitch = (testid, locked = false) => (
    <button
      className="ec-btn"
      role="switch"
      aria-checked={checkAlert}
      data-testid={testid}
      disabled={locked}
      {...(locked ? { "data-first-lock": "" } : null)}
      title="Check alert: a warning when the computer could crush your Cabeza on its next turn"
      onClick={(e) => { showToggleHint(e, checkAlert ? "Check alert: off." : "Check alert: on. A warning when the computer could crush your Cabeza on its next turn."); toggleCheckAlert(); }}
      style={{ ...dockLinkStyle(), display: "inline-flex", alignItems: "center", gap: 7, textDecoration: "none" }}
    >
      Check alert
      <span aria-hidden="true" style={{ width: 24, height: 14, borderRadius: 8, boxSizing: "border-box", position: "relative", flexShrink: 0, border: "1.5px solid currentColor", opacity: checkAlert ? 1 : 0.55, transition: "opacity 180ms ease" }}>
        <span style={{ position: "absolute", top: 1.5, left: checkAlert ? 11.5 : 1.5, width: 8, height: 8, borderRadius: "50%", background: "currentColor", transition: "left 180ms ease" }} />
      </span>
    </button>
  );
  // Hold to end: the ring while a press is held on the moved piece
  // (endHold: where it's drawn); the press itself (endHoldRef: its pointer,
  // where it went down, its timer, done once the turn's ended by it, its
  // lift then no tap); the note a tap gets instead (holdHint).
  const [endHold, setEndHold] = useState(null);
  const endHoldRef = useRef(null);
  const [holdHint, setHoldHint] = useState(null);
  // A turn once ended by holding (el-cabeza:hold-to-end-learned): the
  // floating End turn put away for good (below, endTurnFloat).
  const [holdKnown, setHoldKnown] = useState(holdLearned);
  const moveTapAtRef = useRef(0); // when a tap on a marker last set a piece moving
  function cancelEndHold() {
    const h = endHoldRef.current;
    if (h) clearTimeout(h.timer);
    endHoldRef.current = null;
    setEndHold(null);
  }
  useEffect(() => {
    if (!holdHint) return undefined;
    const id = setTimeout(() => setHoldHint(null), 4000);
    return () => clearTimeout(id);
  }, [holdHint]);
  /* The note on a refused move, Why not's (user, of a Cruce that
     wouldn't slide: "when attempting to make a move that's not allowed,
     for whatever reason, a pop-up should appear with an explanation";
     the pick, A1): an X on the square aimed at (the board's
     slideBlockGroup, the diagonal shove's X) and a bubble beside it
     saying why, tagged with the setting it belongs to. engine/why-not.js
     says which rule refused the move, chassis/why-not.js puts it in
     words. Only with Why not on (its own switch since the user's "they
     need to be separated out"; it was the Piece guide's), on your own
     turn. Up till a click or a tap outside it (user: "leave why not
     pop-up cards open until ... you click outside of it"), or Escape, or
     till it no longer fits (below). `at` is where the bubble points, in
     the board's own space (the X's middle, or the piece's top). */
  const [whyNot, setWhyNot] = useState(null);
  const whyNotXRef = useRef(false); // the X is the note's (not a drag's)
  const whyNotCardRef = useRef(null);
  const whyNotLineRef = useRef(null);
  // The X over board squares `cells`, `top` cube levels up: a square
  // across, on their middle (the diagonal shove's X too, while dragged).
  const placeBoardX = (cells, top) => {
    const x = three.current && three.current.slideBlockGroup;
    if (!x || !cells || !cells.length) return false;
    const rs = cells.map(([r]) => r), cs = cells.map(([, c]) => c);
    const r0 = Math.min(...rs), r1 = Math.max(...rs) + 1, c0 = Math.min(...cs), c1 = Math.max(...cs) + 1;
    x.position.set(((c0 + c1) / 2) * SQUARE_SIZE - OFF_X, (top || 0) * PIECE_SCALE + 0.08, ((r0 + r1) / 2) * SQUARE_SIZE - OFF_Z);
    x.scale.setScalar(Math.min(r1 - r0, c1 - c0) * SQUARE_SIZE * 0.8);
    x.visible = true;
    return true;
  };
  const hideWhyNot = () => {
    if (whyNotXRef.current) {
      whyNotXRef.current = false;
      const x = three.current && three.current.slideBlockGroup;
      if (x) x.visible = false;
    }
    setWhyNot(null);
  };
  // A refused move's reason (engine/why-not.js) for `piece`: shown, if
  // Why not is on and it's a moment for it. True when shown.
  const showWhyNot = (reason, piece) => {
    if (!reason || !piece || !whyNotOn || !isPlaying || tourStep || replaying || currentPlayer === foeSide || piece.owner !== currentPlayer) return false;
    const words = whyNotWords(reason, { mover: piece, sideName });
    const placed = placeBoardX(reason.cells, reason.top);
    whyNotXRef.current = placed;
    let at;
    if (placed) {
      const p = three.current.slideBlockGroup.position;
      at = { x: p.x, y: p.y, z: p.z };
    } else {
      const c = pieceCenter(piece);
      at = { x: c.x, y: (piece.z || 1) * PIECE_SCALE + 0.1, z: c.z };
    }
    // (The board and the side it was said on: a move, an undo or the
    // turn's end puts it away, below.)
    setWhyNot({ key: Date.now(), code: reason.code, pieceId: piece.id, title: words.title, body: words.body, at, board: pieces, side: currentPlayer });
    if (audioRef.current && audioRef.current.playBlocked) audioRef.current.playBlocked();
    return true;
  };
  /* The same, for a move just taken back instead (a drag back the way the
     piece came, at a push the rules refuse: onMove): titled so, its
     actions in the past (chassis/why-not.js `taken`), its X on the square
     the push aimed at; said to the board it was taken back to, with
     nothing chosen, so the undo itself doesn't put it away. */
  const showWhyNotTaken = (reason, piece, board) => {
    if (!reason || !piece || !whyNotOn || !isPlaying || tourStep || replaying || currentPlayer === foeSide || piece.owner !== currentPlayer) return false;
    const words = whyNotWords(reason, { mover: piece, sideName, taken: true });
    const placed = placeBoardX(reason.cells, reason.top);
    whyNotXRef.current = placed;
    const back = board.find((p) => p.id === piece.id) || piece;
    let at;
    if (placed) {
      const p = three.current.slideBlockGroup.position;
      at = { x: p.x, y: p.y, z: p.z };
    } else {
      const c = pieceCenter(back);
      at = { x: c.x, y: (back.z || 1) * PIECE_SCALE + 0.1, z: c.z };
    }
    setWhyNot({ key: Date.now(), code: reason.code, taken: true, pieceId: null, avoid: piece.id, title: words.title, body: words.body, at, board, side: currentPlayer });
    if (audioRef.current && audioRef.current.playBlocked) audioRef.current.playBlocked();
    return true;
  };
  // (For the pointer handlers, bound less often than this renders.)
  const whyNotRef = useRef(null);
  whyNotRef.current = { show: showWhyNot, showTaken: showWhyNotTaken, hide: hideWhyNot, placeX: placeBoardX, on: whyNotOn };
  // Switched off from the banner itself: a moment's note where it was.
  const [checkOffNote, setCheckOffNote] = useState(0);
  useEffect(() => {
    if (!checkOffNote) return undefined;
    const id = setTimeout(() => setCheckOffNote(0), 3600);
    return () => clearTimeout(id);
  }, [checkOffNote]);
  /* Focus (a theme with theme.focusMode: the den): the room goes dark and
     soft round the board, and the board floats, just the game. The theme
     draws it (its ambient setFocus); the ways in and out are here: the
     corner button, F (Escape leaves), the dock's switch, the phone menu's,
     and the theme's own (the den's lamps) through FOCUS_EVENT. Room
     View leaves it. */
  const focusable = !!theme.focusMode;
  /* The extras kept back until the Singularity's first visit (engine/
     journey.js; a theme opts in with lockExtrasUntilSingularity): while
     locked, the rules cards tell the classic game alone. */
  const [singularityVisited, setSingularityVisited] = useState(singularitySeen);
  useEffect(() => onJourneyChange(setSingularityVisited), []);
  const classicRules = !!theme.lockExtrasUntilSingularity && !singularityVisited;
  /* A standard game (El Cabeza, or simply nothing changed), under
     way or still to begin: no law on, only the classic five on the board,
     no cut squares or black holes. Its rules cards tell the classic game
     alone (user: the Moves card should never show a move that doesn't
     apply to it; before the game starts too). */
  const CLASSIC_TYPES = ["cabeza", "turrito", "opa", "flaco", "chato"];
  // (Opened on one of the extras on purpose, an order form's "How it
  // works ›" or a law on the order slip, the card shows them all, so the
  // one asked for is there.)
  const EXTRA_FOCUS = ["splitMovement", "splitThree", "slide", "diagonalSlide", "blackHoleSquares", "cantileverPivot", "threeActions", "shoving", "punto", "closedCorners", "shoveRoll", "shelter", "missing"];
  const standardGame = !["splitMovement", "slide", "diagonalSlide", "blackHoleSquares", "cantileverPivot", "threeActions", "shoving", "punto", "closedCorners"].some((k) => ACTIVE_LAWS[k])
    && pieces.every((p) => CLASSIC_TYPES.includes(p.type)) && !MISSING_SQUARES.length && !(blackHoles && blackHoles.length);
  const [focusMode, setFocusMode] = useState(false);
  const toggleFocus = () => setFocusMode((v) => !v);
  const [pointsPulse, setPointsPulse] = useState(0);
  /* The counter outlives the game it counted: once a game ends it freezes
     on that game's last turn ({ player, left } — the points the final
     turn had left, not a refilled counter) and stays up through the
     win/ended screens until a new game's setup begins. */
  const [pointsFinal, setPointsFinal] = useState(null);
  /* A short note when a player's turn ends with points still unspent
     (e.g. an Opa move costs 2 and an Opa moves once per turn, so a
     3-point turn leaves one point nothing can use). Shown whether or not
     the counter is on, then fades; { key, text } or null. */
  const [unusedNote, setUnusedNote] = useState(null);
  useEffect(() => {
    if (!unusedNote) return undefined;
    const id = setTimeout(() => setUnusedNote(null), 3600);
    // A press anywhere else clears it at once (a press on it opens the
    // "Your turn" rules card, see its onClick).
    const onDown = (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest('[data-testid="unused-points-note"]')) return;
      setUnusedNote(null);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => { clearTimeout(id); document.removeEventListener("pointerdown", onDown, true); };
  }, [unusedNote]);
  // Always-fresh reference to dockView, reassigned every render (same
  // pattern as commitRef/beginMoveRef) — read by the dock preview's own
  // mount-once render loop below to skip rendering while "panel" makes
  // that canvas fully invisible (opacity 0, see its own style below)
  // rather than adding dockView to that effect's deps, which would tear
  // down and rebuild the whole mini scene on every dock open/close.
  const dockViewRef = useRef(dockView);
  dockViewRef.current = dockView;
  // (The same for the theme, read by the dock preview's render: a theme
  // may paint the piece its own way, theme.createDockPainter.)
  const dockThemeRef = useRef(theme);
  dockThemeRef.current = theme;
  /* Phone layout (MobileShell.jsx). A page opts in with the mobileShell
     prop (Nova does) and chooses it (mobileShell.preferBar): the dock
     piece, dock panel and corner icons give way to a top bar, a bottom
     control bar and a menu sheet, and the camera frames the board in the
     space between them (viewInsetsRef, see resize in the scene effect).
     The page's choice decides on every screen: a phone once always got
     the bar, but the user wanted the floating piece's setup back there,
     so the switch between the two is offered everywhere (Nova opens with
     the floating piece and remembers a choice of the bar). */
  const shell = !!mobileShell && !!mobileShell.preferBar;
  const layoutSwitch = mobileShell && mobileShell.onLayoutChange ? mobileShell.onLayoutChange : null;
  const shellRef = useRef(shell);
  shellRef.current = shell;
  const viewInsetsRef = useRef(null);
  const shellBarRef = useRef(null);
  // "top" | "player": which of the two framed views the camera was last
  // sent to, for the shell's one view toggle.
  const [viewMode, setViewMode] = useState("top");
  const dockPieceMountRef = useRef(null);
  const dockPieceRef = useRef(null); // { scene, camera, renderer, pieceGroup, spin, velocity, dragging, bouncing }
  const dockDragRef = useRef({ dragging: false, lastX: 0, lastY: 0, lastT: 0 });
  // Fraction (0.4-1) of the dock frame this session's piece type/
  // orientation actually occupies — see the mesh-building effect
  // below, where it's computed from the piece's own true proportions.
  // Sizes the pointer-hit target (dockHitStyle), not the canvas.
  const [dockHitFraction, setDockHitFraction] = useState(1);
  // Post-Begin-Game, the dock lives as a small corner watermark rather
  // than the pre-game centered piece — opening it there is deliberately
  // gated behind a hover/hold (see handleDockPieceHoverStart) instead of
  // a click, so it can't be triggered by an incidental tap mid-play.
  const dockHoverTimerRef = useRef(null);
  const dockHeldRef = useRef(false);
  // Where the mouse last moved on the page, and where it was resting when
  // the piece took its corner (see handleDockPieceHoverStart).
  const lastPointerRef = useRef(null);
  const cornerRestRef = useRef(null);
  const restEnterRef = useRef(false); // an entering set aside (the mouse at rest), till it moves
  const pointerAtRest = useCallback((ev) => {
    const r = cornerRestRef.current;
    return !!r && Math.abs(ev.clientX - r.x) <= 2 && Math.abs(ev.clientY - r.y) <= 2;
  }, []);
  const clearDockHoverTimer = useCallback(() => {
    if (dockHoverTimerRef.current) {
      clearTimeout(dockHoverTimerRef.current);
      dockHoverTimerRef.current = null;
    }
  }, []);
  // (Put aside: a hover or hold already counting doesn't open it.)
  useEffect(() => { if (dockAside) clearDockHoverTimer(); }, [dockAside, clearDockHoverTimer]);

  /* One representative orientation per piece type — just enough to
     render a recognizable, correctly-proportioned standalone model;
     not the full board-placement orientation logic (that stays
     theme-owned for Anomaly). Kept here, theme-agnostic, because
     Standard has no orientation table of its own (no Anomaly button to
     need one) but still needs to render every piece shape in its dock. */
  const DOCK_PIECE_ORIENTATIONS = {
    cabeza: { w: 1, h: 1, z: 1 },
    turrito: { w: 1, h: 1, z: 1 },
    opa: { w: 2, h: 2, z: 2 },
    flaco: { w: 1, h: 1, z: 2 },
    chato: { w: 2, h: 2, z: 1 },
  };
  const DOCK_PIECE_TYPES = Object.keys(DOCK_PIECE_ORIENTATIONS);
  // The single largest dimension any dock piece can ever present (Opa,
  // Flaco, and Chato all tie at 2 units on their longest axis) — see
  // the mesh-building effect below, where this replaces normalizing
  // every piece type to the SAME apparent size regardless of which one
  // got rolled.
  const DOCK_PIECE_LARGEST_DIM = Math.max(
    DISC_DIAM,
    ...Object.values(DOCK_PIECE_ORIENTATIONS).map((o) => Math.max(o.w, o.h, o.z))
  );

  /* That session's randomly-chosen piece type, and which color sits
     closest to the viewer on the pre-game board (see the heading effect
     below) — both re-rolled once per fresh session, not on every
     render. dockSessionColor (for Human-vs-Human, where there's no
     single "your side" to match the dock to) is no longer its own
     independent roll: it's ALWAYS whichever color is NOT sitting near
     the viewer this session, so the dock piece reads as "the far
     side's" — the near/far split is the one thing actually decided at
     random, and the dock just follows it. In an AI-opponent game the
     dock's color instead tracks humanStartSide live (see the mesh-
     building effect below), so dockSessionColor is only ever actually
     used while aiPlayer is null. */
  const [dockSessionPieceType, setDockSessionPieceType] = useState(
    () => carried("dockSessionPieceType", () => DOCK_PIECE_TYPES[Math.floor(Math.random() * DOCK_PIECE_TYPES.length)])
  );
  // The side that moves first sits nearest the viewer on the pre-game
  // board (it used to be a random roll, which could show Light's pieces
  // nearest you under "First move: Dark").
  // Follows First move during setup only; frozen once a game begins, so
  // the dock piece's colour (the far side's, below) doesn't flip each turn.
  const [boardNearSide, setBoardNearSide] = useState(() => carried("boardNearSide", currentPlayer));
  const dockSessionColor = boardNearSide === "dark" ? "light" : "dark";
  // (Tests: a side picked for the dock piece, so each world's every piece
  // can be looked at; see __EC_TEST_DOCK__'s show.)
  const [dockTestSide, setDockTestSide] = useState(null);

  /* Orients the pre-game board to match boardNearSide the moment a fresh
     setup screen is shown — theta 0 is Dark-top/Light-bottom (Light
     near the viewer) and Math.PI is the reverse (see recenterView/
     topDownView's own comments on this same convention), so this just
     picks whichever heading puts boardNearSide at the bottom. Written
     directly to both cam.current and its eased view, not just the goal,
     so the very first frame already shows the rolled side near — a
     fresh setup screen should never visibly spin into place. */
  // Snapped only on arriving at a setup screen; switching First move
  // afterwards turns the board on the usual damping (toggleStartingPlayer).
  useEffect(() => {
    if (!awaitingBegin) return;
    const theta = currentPlayer === "dark" ? Math.PI : 0;
    cam.current.theta = theta;
    cam.current.view.theta = theta;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awaitingBegin]);
  useEffect(() => {
    if (awaitingBegin) setBoardNearSide(currentPlayer);
  }, [awaitingBegin, currentPlayer]);

  /* New Game straight on into the next game, set up as the last one was
     (user, in the den with the hall on its way: "...when you hit new game
     in this instance, the 3D floating piece should immediately minimize
     and the game should be active. I selected retain the settings too,
     so there's an issue here"): Retain Current Game Settings, in every
     world, and any New Game where the world asks for it (its ambient's
     newGameBegins: the den, the hall coming). Set by handleRetainSettings
     and handleNewGameClick: the dock stays in its corner and the title
     where it is, and once the board's set up the game begins as Begin
     would begin it (Manual placement: setting out first). */
  const beginNextRef = useRef(false);
  useEffect(() => {
    if (awaitingBegin) setDockView(beginNextRef.current ? "corner" : "piece");
  }, [awaitingBegin]);

  // A fresh session (New Game, or switching opponent type) re-rolls
  // which piece type the dock piece represents and which color sits
  // near the viewer, same moment it snaps back to "piece" above. The
  // very first mount already got its roll from the useState initializers
  // above, so this only fires on actual return-to-awaitingBegin transitions.
  const dockSessionMountedRef = useRef(false);
  useEffect(() => {
    if (!dockSessionMountedRef.current) {
      dockSessionMountedRef.current = true;
      return;
    }
    if (!awaitingBegin) return;
    setDockSessionPieceType(DOCK_PIECE_TYPES[Math.floor(Math.random() * DOCK_PIECE_TYPES.length)]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awaitingBegin]);

  const skipArmedDockRef = useRef(!!(C && C.gameArmed));
  useEffect(() => {
    if (awaitingBegin) return; // handled by the effect above instead
    beginNextRef.current = false; // (begun, whichever way)
    // A carried game is already under way: the dock is in its corner. (So
    // is one New Game went straight on into: beginNextRef above.)
    if (skipArmedDockRef.current) { skipArmedDockRef.current = false; return; }
    // Begin Game just fired: remorph back to the piece, then — once
    // that's had a moment to actually read as "the panel became the
    // piece again" — relocate it to the corner watermark. Cut from 900ms
    // per feedback that the whole hand-off read as sluggish; see
    // dockPieceStyle below for the matching cut to the move itself.
    setDockView("piece");
    const t = setTimeout(() => setDockView("corner"), 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameArmed]);

  // (handleDockPieceHoverStart: the mouse's last place, and as the piece
  // takes its corner, where it rests then; set before the browser can
  // report anything entering the piece there)
  useEffect(() => {
    const onMove = (e) => {
      if (e.pointerType === "touch") return;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      // moved off where it rested: from now on an entering is a hover
      const r = cornerRestRef.current;
      if (r && (Math.abs(e.clientX - r.x) > 2 || Math.abs(e.clientY - r.y) > 2)) cornerRestRef.current = null;
    };
    window.addEventListener("pointermove", onMove, { capture: true, passive: true });
    return () => window.removeEventListener("pointermove", onMove, { capture: true });
  }, []);
  useLayoutEffect(() => {
    if (dockView === "corner") cornerRestRef.current = lastPointerRef.current ? { ...lastPointerRef.current } : null;
  }, [dockView]);

  const prevDockViewRef = useRef(dockView);
  useEffect(() => {
    const prev = prevDockViewRef.current;
    prevDockViewRef.current = dockView;
    if (prev === dockView) return;
    if (dockView === "panel") { lastMenuRef.current = "panel"; audioRef.current.playDockOpen(); }
    else if (prev === "panel") { audioRef.current.playDockClose(); setSoundMenuAt(null); }
  }, [dockView]);

  // The panel — however it got opened, double-tapping the pre-game
  // piece or the mid-game corner watermark alike — can also be
  // dismissed by clicking anywhere outside it, a lighter-weight way out
  // than Begin Game (which still starts the game, not just closes the
  // panel). Returns to whichever non-panel view was showing before:
  // "piece" pre-game, "corner" once a game is under way.
  useEffect(() => {
    if (dockView !== "panel") return;
    const onPointerDown = (ev) => {
      // (The language list is the dock's own badge's, put on the page
      // itself: a language chosen from it leaves the panel open.)
      if (ev.target && ev.target.closest && ev.target.closest('[data-testid="sound-menu"], [data-testid="tour-card"], [data-testid="language-list"]')) return;
      if (cardRef.current && !cardRef.current.contains(ev.target)) {
        setDockView(awaitingBegin ? "piece" : "corner");
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [dockView, awaitingBegin]);

  // Bounces the piece (a quick decaying squash/stretch on its group
  // scale), the menu opening with it. Squashes
  // around the piece's own base scale (see pieceBaseScale in the
  // mesh-building effect below) rather than 1 — every piece type is
  // normalized to a consistent apparent size in this tiny preview, so
  // bouncing back to a bare 1 would visibly snap a smaller/larger piece
  // to the wrong size for one frame.
  // The piece tapped: with ?menulab the lab's menu, else Rings, the dock's
  // menu (out, or away again), else (not for now, or not loaded) the panel.
  const openDockMenu = () => {
    // (Not while it's put aside: a bounce begun just before still lands.)
    if (dockAsideRef.current) return;
    if (menuLabRef.current) { if (!menuLabRef.current.toggle()) setDockView("panel"); return; }
    if (!dockPanelWanted()) {
      if (ringsRef.current) { if (ringsRef.current.toggle()) return; }
      else if (ringsLoadRef.current) {
        ringsLoadRef.current.then(() => { if (!(ringsRef.current && ringsRef.current.toggle())) setDockView("panel"); });
        return;
      }
    }
    setDockView("panel");
  };
  // The menu put back where the player was (set out undone, back from the
  // bar to the tour): Rings, as soon as it may open (the effect that tells
  // it what's up does it), else (or if it was the panel they had out) the
  // panel.
  const reopenDockMenu = () => {
    if (lastMenuRef.current !== "panel" && !menuLabRef.current && !dockPanelWanted() && (ringsRef.current || ringsLoadRef.current)) { ringsAgainRef.current = true; return; }
    setDockView("panel");
  };
  /* (The dock's own menu out on the tap itself, the bounce alongside:
     usable on the first tap, nothing to wait through, the research behind
     Calm Rings said; it opened as the bounce settled, 260 ms on. A tap
     during the bounce, the menu away again. The lab's menus and the panel
     as before, the bounce done: they open over the piece, where the tap's
     own click would land.) */
  const triggerDockBounce = useCallback(() => {
    const state = dockPieceRef.current;
    if (!state || dockAsideRef.current) return;
    const quick = !menuLabRef.current && !dockPanelWanted() && !!ringsRef.current && ringsRef.current.toggle();
    if (state.bouncing) return;
    state.bouncing = true;
    const start = performance.now();
    const DUR = 260;
    const base = state.pieceBaseScale || 1;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / DUR);
      const s = 1 + Math.sin(t * Math.PI) * 0.24 * (1 - t);
      state.pieceGroup.scale.set((base / Math.sqrt(s)), base * s, (base / Math.sqrt(s)));
      if (t < 1) {
        requestAnimationFrame(tick);
      } else {
        state.pieceGroup.scale.set(base, base, base);
        state.bouncing = false;
        if (!quick) openDockMenu();
      }
    };
    requestAnimationFrame(tick);
  }, []);

  /* After a game, the corner piece calls (user: "When a game ends, and
     the user is using the regular, 3D button, have the minimized / badge
     version become highlighted whilst in the bottom-right corner, to help
     guide the user to open to see other options... in Noir, the badge
     size piece can become lost visually"): at full strength, not the
     corner's faint watermark, in a breathing pool of its world's light
     (the dockCallAura below), the piece itself glowing and now and then
     giving a little hop, till the dock's been opened. Not before the
     game's over, nor in the phone's bar layout (no corner piece there),
     nor while a replay plays; and once the dock's been opened after the
     game, not again till the next one's over. */
  const gameOver = status === "finished" || status === "ended";
  const [dockCallSeen, setDockCallSeen] = useState(false);
  useEffect(() => { if (!gameOver) setDockCallSeen(false); }, [gameOver]);
  useEffect(() => { if (gameOver && dockView === "panel") setDockCallSeen(true); }, [gameOver, dockView]);
  // (And while the first game's tour shows what the piece is for: its card
  // for it says "it glows like this", tourStep "menu", set below.)
  const [dockCallTour, setDockCallTour] = useState(false);
  const dockCall = !shell && dockView === "corner" && !dockAside && !replaying && ((gameOver && !dockCallSeen) || dockCallTour);
  // The hop: the squash and stretch of opening it, smaller, nothing
  // opened (its own flag: a tap meanwhile gets its bounce, which takes
  // the piece over).
  const nudgeDockPiece = useCallback(() => {
    const state = dockPieceRef.current;
    if (!state || state.bouncing || state.nudging || state.dragging) return;
    state.nudging = true;
    state.nudges = (state.nudges || 0) + 1; // (counted, for the tests: a slow renderer's frames can miss its peak)
    const start = performance.now();
    const DUR = 560;
    const base = state.pieceBaseScale || 1;
    const tick = (now) => {
      if (state.bouncing) { state.nudging = false; return; }
      const t = Math.min(1, (now - start) / DUR);
      const s = 1 + Math.sin(t * Math.PI * 2) * 0.16 * (1 - t);
      state.pieceGroup.scale.set(base / Math.sqrt(s), base * s, base / Math.sqrt(s));
      if (t < 1) requestAnimationFrame(tick);
      else { state.pieceGroup.scale.set(base, base, base); state.nudging = false; }
    };
    requestAnimationFrame(tick);
  }, []);
  useEffect(() => {
    if (!dockCall) return;
    if (typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // (Every other breath of the light, the first a moment after it's lit.)
    const first = setTimeout(nudgeDockPiece, 900);
    const every = setInterval(nudgeDockPiece, 4800);
    return () => { clearTimeout(first); clearInterval(every); };
  }, [dockCall, nudgeDockPiece]);

  // True when ev lands inside a box centered on the mount element,
  // sized to dockHitFraction of its full box — the actual per-piece
  // "trigger" hitbox (see the field comment on dockHitFraction). The
  // mount element itself (and its canvas) stay full-size/undistorted;
  // only which pointer events count as "on the piece" for OPENING the
  // dock shrinks or grows with it. Drag-to-spin deliberately still
  // works from anywhere on the full canvas — this only gates the
  // open-trigger checks below, not the drag physics.
  const isInsideDockHitbox = useCallback((ev) => {
    const rect = ev.currentTarget.getBoundingClientRect();
    // The piece's own outline (clipToPiece), when it's been worked out.
    const hull = dockPieceRef.current && dockPieceRef.current.hitHull;
    const el = ev.currentTarget;
    if (hull && hull.length >= 3 && el.clientWidth) {
      const sx = rect.width / el.clientWidth, sy = rect.height / el.clientHeight;
      const px = (ev.clientX - rect.left) / sx, py = (ev.clientY - rect.top) / sy;
      let inside = false;
      for (let i = 0, j = hull.length - 1; i < hull.length; j = i++) {
        const [xi, yi] = hull[i], [xj, yj] = hull[j];
        if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    }
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const halfW = (rect.width * dockHitFraction) / 2, halfH = (rect.height * dockHitFraction) / 2;
    return Math.abs(ev.clientX - cx) <= halfW && Math.abs(ev.clientY - cy) <= halfH;
  }, [dockHitFraction]);

  // Hovering the corner watermark (mouse) or holding it (touch, which
  // has no hover) for 0.5s opens the dock — see the field comment on
  // dockHoverTimerRef. This is IN ADDITION to a plain single click/tap
  // (see handleDockPiecePointerUp below), not instead of it — the
  // watermark is small, so a quick, deliberate hover/hold is offered as
  // an easier-to-land alternative to hitting its exact hitbox. No-ops
  // outside the "corner" view; a pointerup or pointerleave before the
  // timer fires cancels it (see handleDockPiecePointerUp below).
  // Deliberately NOT gated by isInsideDockHitbox: the corner watermark
  // is already small (100x88) and semi-transparent, so per-piece
  // hitbox precision belongs on the deliberate CLICK (see
  // isInsideDockHitbox) rather than this passive hover trigger —
  // shrinking an already-tiny hover target further for the smallest
  // piece types reintroduces exactly the "too small/sensitive"
  // complaint this gesture exists to avoid.
  //
  // A hover is the mouse brought onto the piece, not the piece arriving
  // under a mouse at rest: right after Begin Game the pointer still rests
  // on the button, and the piece slides to its corner under it. On a slow
  // machine (GitHub's software renderer, run 43) the browser can report
  // it entering once the piece is in its corner and the leaving more than
  // the 0.5 s later, and the dock opened by itself (a game then ended with
  // it open: no call after). So where the mouse was when the piece took
  // its corner is noted, and an entering there, the mouse not moved since,
  // starts nothing; moved over the piece, it does (dockHoverMoved below).
  const handleDockPieceHoverStart = useCallback((ev) => {
    if (dockView !== "corner" || dockHoverTimerRef.current) return;
    // (Rings or the lab's fan out, the piece brought out to it: no hover
    // reopening.)
    if ((menuLabRef.current && menuLabRef.current.isOpen()) || (ringsRef.current && ringsRef.current.isOpen())) return;
    if (ev && ev.type === "pointerenter" && ev.pointerType !== "touch" && pointerAtRest(ev)) { restEnterRef.current = true; return; }
    dockHoverTimerRef.current = setTimeout(() => {
      dockHoverTimerRef.current = null;
      // (A touch held till it opened: its lifting isn't a tap too, which
      // would put Rings straight away again.)
      dockHeldRef.current = !!dockDragRef.current.dragging;
      triggerDockBounce();
    }, 500);
  }, [dockView, triggerDockBounce, pointerAtRest]);
  // The mouse moving over the corner piece after its entering was set
  // aside (it rested where the piece arrived): now it's a hover. (Only
  // then: any other move over the piece, after spinning it, say, starts
  // nothing, as before.)
  const dockHoverMoved = useCallback((ev) => {
    if (!restEnterRef.current || dockView !== "corner" || dockHoverTimerRef.current || ev.pointerType === "touch" || pointerAtRest(ev)) return;
    restEnterRef.current = false;
    handleDockPieceHoverStart({ type: "pointermove", pointerType: ev.pointerType });
  }, [dockView, pointerAtRest, handleDockPieceHoverStart]);

  const handleDockPiecePointerDown = useCallback((ev) => {
    const state = dockPieceRef.current;
    if (!state) return;
    dockHeldRef.current = false;
    state.dragging = true;
    dockDragRef.current = { dragging: true, lastX: ev.clientX, lastY: ev.clientY, lastT: performance.now() };
    if (ev.currentTarget.setPointerCapture) {
      try { ev.currentTarget.setPointerCapture(ev.pointerId); } catch (e) {}
    }
    ev.currentTarget.style.cursor = "grabbing";
    // (a press is the player's own: an entering set aside is done with)
    restEnterRef.current = false;
    // Touch has no real hover, so pointerdown doubles as the start of
    // the corner watermark's hold-to-open timer (see
    // handleDockPieceHoverStart) — a no-op everywhere else.
    handleDockPieceHoverStart(ev);
  }, [handleDockPieceHoverStart]);

  const handleDockPiecePointerMove = useCallback((ev) => {
    const drag = dockDragRef.current;
    const state = dockPieceRef.current;
    if (!drag.dragging) dockHoverMoved(ev);
    if (!drag.dragging || !state) return;
    const now = performance.now();
    const dt = Math.max((now - drag.lastT) / 1000, 1 / 120);
    const dx = ev.clientX - drag.lastX;
    const dy = ev.clientY - drag.lastY;
    state.pieceGroup.rotation.y += dx * 0.012;
    state.pieceGroup.rotation.x += dy * 0.012;
    // "Speed physics": velocity tracks how fast the drag is actually
    // moving, not just how far — a quick flick keeps spinning briefly
    // after release, a slow drag doesn't.
    state.velocity.y = (dx * 0.012) / dt;
    state.velocity.x = (dy * 0.012) / dt;
    // A real drag (as opposed to the tiny jitter under a stationary
    // tap) shouldn't also count as half of a double-tap — see the
    // guard in handleDockPiecePointerUp.
    if (Math.abs(dx) + Math.abs(dy) > 4) state.draggedFar = true;
    drag.lastX = ev.clientX;
    drag.lastY = ev.clientY;
    drag.lastT = now;
  }, [dockHoverMoved]);

  const handleDockPiecePointerUp = useCallback((ev) => {
    const drag = dockDragRef.current;
    const state = dockPieceRef.current;
    drag.dragging = false;
    if (state) state.dragging = false;
    if (ev.currentTarget.style) ev.currentTarget.style.cursor = "grab";
    // A touch contact ending early (before the hover-hold timer below
    // fires) must not still open the dock later — see
    // handleDockPieceHoverStart.
    clearDockHoverTimer();
    // Single click/tap opens the dock in either "piece" (the pre-game
    // centered piece) or "corner" (the post-Begin-Game watermark) view,
    // but only when it actually lands on the piece's own hitbox (see
    // isInsideDockHitbox) — not anywhere on the fixed-size canvas
    // around it. The corner watermark ALSO opens via a shorter hover/
    // hold (see handleDockPieceHoverStart) for when landing that click
    // precisely is inconvenient mid-play; this is simply the other way
    // in, not a replacement for it. Skipped entirely if this pointer-up
    // ended an actual drag (see handleDockPiecePointerMove).
    const held = dockHeldRef.current;
    dockHeldRef.current = false;
    if ((!state || !state.draggedFar) && !held && isInsideDockHitbox(ev)) {
      triggerDockBounce();
    }
    if (state) state.draggedFar = false;
  }, [triggerDockBounce, clearDockHoverTimer, isInsideDockHitbox]);

  /* The pointer leaving the piece ends a drag and cancels a pending
     hover/hold — but it is NOT a tap, so it never opens the dock. (It used
     to share the pointer-up handler, open-on-tap included: right after
     Begin Game the panel folds back into the piece under a pointer still
     resting on the button, the piece then slides away to its corner, and
     that slide "left" the pointer inside the hitbox — reopening the dock
     the player had just closed.) */
  const handleDockPiecePointerLeave = useCallback((ev) => {
    const drag = dockDragRef.current;
    const state = dockPieceRef.current;
    restEnterRef.current = false;
    drag.dragging = false;
    if (state) {
      state.dragging = false;
      state.draggedFar = false;
    }
    if (ev.currentTarget.style) ev.currentTarget.style.cursor = "grab";
    clearDockHoverTimer();
  }, [clearDockHoverTimer]);

  // Mount-once: the dock piece's own tiny Three.js scene, entirely
  // independent of the main board's renderer/camera.
  useEffect(() => {
    const mount = dockPieceMountRef.current;
    if (!mount) return;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
    camera.position.set(0, 0.55, 3.4);
    camera.lookAt(0, 0, 0);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    mount.appendChild(renderer.domElement);
    renderer.domElement.dataset.testid = "dock-piece-canvas";
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.cursor = "grab";
    // (Lost: the same cover and card as the board's, glState.)
    const unwatchGL = watchGL(renderer.domElement, {
      onLost: () => glState("dock", "lost"),
      onBack: () => glState("dock", null),
      onStuck: () => glState("dock", "stuck"),
    });

    scene.add(new THREE.AmbientLight(0xffffff, 0.65));
    const key = new THREE.DirectionalLight(0xffffff, 1.15);
    key.position.set(3, 4, 3);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.3);
    fill.position.set(-3, 1.5, -2);
    scene.add(fill);

    const pieceGroup = new THREE.Group();
    scene.add(pieceGroup);

    function resize() {
      const w = mount.clientWidth, h = mount.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    const state = {
      scene, camera, renderer, pieceGroup,
      // Normalizes whichever piece type this session rolled to a
      // consistent apparent size in this tiny, fixed-camera preview —
      // see the mesh-building effect below, which sets this every time
      // it (re)builds the mesh. Defaults to 1 (the disc's own natural
      // size) until that effect has run at least once.
      pieceBaseScale: 1,
      // Baseline idle angular velocity per axis (rad/s) — re-wandered
      // continuously below rather than held fixed, so the idle spin
      // reads as "meandering" instead of a flat, predictable spin.
      spin: { x: 0.15, y: 0.22, z: 0.08 },
      velocity: { x: 0.15, y: 0.22, z: 0.08 },
      dragging: false,
      bouncing: false,
      draggedFar: false,
    };
    dockPieceRef.current = state;
    if (typeof window !== "undefined" && window.__EC_TEST_HOOKS__) window.__EC_TEST_DOCK__ = () => ({ state, pieceGroup, camera, mount, types: DOCK_PIECE_TYPES, show: (type, side) => { if (type) setDockSessionPieceType(type); setDockTestSide(side || null); } }); // tests: the dock piece's own scene, and any piece in it

    let raf;
    let last = performance.now();
    function tick(now) {
      raf = requestAnimationFrame(tick);
      // While the settings panel is open, this canvas sits at opacity 0
      // behind it (see its own style below) — fully invisible, but
      // still a real WebGL render every frame if left running, on top
      // of the main board's own full render loop happening at the same
      // time. Skipping both the physics step and the render call here
      // costs nothing visible (nobody can see it) and resumes cleanly:
      // dt is already clamped below, so however long "panel" was open
      // just becomes one ordinary clamped step once it closes.
      if (dockViewRef.current === "panel" || shellRef.current) {
        last = now;
        return;
      }
      // (Held to 30 a second with the board when the device can't keep
      // 60: device-fit.js. The tumble goes by the clock either way.)
      const gov = three.current.governorNow && three.current.governorNow();
      if (gov && gov.state().paced && now - last < 1000 / 30 - 5) return;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const t = now / 1000;
      state.spin.x = 0.15 + 0.1 * Math.sin(t * 0.13);
      state.spin.y = 0.22 + 0.12 * Math.sin(t * 0.09 + 1.3);
      state.spin.z = 0.08 + 0.08 * Math.sin(t * 0.17 + 2.6);
      if (!state.dragging) {
        // Decays whatever velocity a drag left behind back toward the
        // idle meander — slow enough that a real flick keeps spinning
        // for a while, rather than snapping back to idle in under a
        // second.
        const decay = Math.exp(-dt * 0.9);
        state.velocity.x = state.spin.x + (state.velocity.x - state.spin.x) * decay;
        state.velocity.y = state.spin.y + (state.velocity.y - state.spin.y) * decay;
        state.velocity.z = state.spin.z + (state.velocity.z - state.spin.z) * decay;
      }
      pieceGroup.rotation.x += state.velocity.x * dt;
      pieceGroup.rotation.y += state.velocity.y * dt;
      pieceGroup.rotation.z += state.velocity.z * dt;
      // (Held between paintings, the piece keeps the outline it was
      // painted with.)
      if (paintOrRender() !== "hold") clipToPiece();
    }
    raf = requestAnimationFrame(tick);

    /* A theme may draw the piece its own way, theme.createDockPainter
       (renderer, scene) -> { paint(renderer, scene, camera), dispose() }:
       Parrish paints it as it paints the board's pieces (user: "should
       look like the pieces on the board"). paint() returns true when it
       has drawn the frame, "hold" when it's holding the last one (stop-
       motion). Made for the theme it's in, and again if that changes. */
    let painter = null, painterTheme = null;
    function paintOrRender() {
      const th = dockThemeRef.current;
      if (th !== painterTheme) {
        if (painter) painter.dispose();
        painter = th && th.createDockPainter ? th.createDockPainter(renderer, scene) : null;
        painterTheme = th;
      }
      const done = painter && painter.paint(renderer, scene, camera);
      if (!done) renderer.render(scene, camera);
      return done || true;
    }

    /* The piece's own outline is its hit area. The canvas is a fixed
       frame sized for the largest piece (and larger than Opa itself), and
       every tap anywhere on it went to the piece, whatever piece it was:
       the user found the hitbox "still too large... all defaulting to the
       OPA hitbox size". Each frame the piece's points are projected to
       the screen, wrapped in their convex hull, grown a little (more for
       a finger), and the frame is clipped to that: a clip-path is where
       the browser delivers pointer events, so a tap beside the piece goes
       on to the board beneath, and the piece is always drawn inside its
       own hull. A drag keeps the pointer (captured) once it's begun.
       The points: every mesh's, sampled as they always were (up to 160
       a mesh), gathered once a piece in the piece's own frame, each
       place once (a merged box repeats every corner; only the piece as
       a whole turns and bounces, its parts don't move). Each frame
       they're projected into one reused array; those inside the
       octagon of the eight outermost (left, right, top, bottom and the
       four diagonals) can't be on the outline and are passed over
       (Akl-Toussaint), the rest wrapped as before; and the clip is only
       written again when it has moved half a pixel (it has 4 to 9 to
       spare). The same outline, exactly. It was every sampled point of
       every mesh, a new little array each, sorted, every frame: 8-9% of
       a frame in Luna and Noir, whose pieces are many meshes (user: "go
       ahead", the efficiency review). */
    const corner = new THREE.Vector3();
    const toScreen = new THREE.Matrix4();
    let src = null, srcFrom = [], n = 0;
    let scr = new Float64Array(0), order = [], lower = [], upper = [];
    let work = new Float64Array(0), applied = new Float64Array(0), appliedM = -1;
    const oct = new Int32Array(8);
    const coarse = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(pointer: coarse)") : null;
    const byXY = (a, b) => scr[2 * a] - scr[2 * b] || scr[2 * a + 1] - scr[2 * b + 1];
    const X = (j) => scr[2 * j], Y = (j) => scr[2 * j + 1];
    const cross = (o, a, b) => (scr[2 * a] - scr[2 * o]) * (scr[2 * b + 1] - scr[2 * o + 1]) - (scr[2 * a + 1] - scr[2 * o + 1]) * (scr[2 * b] - scr[2 * o]);
    function gather() {
      const inv = new THREE.Matrix4().copy(pieceGroup.matrixWorld).invert();
      const keys = new Set(), xyz = [];
      pieceGroup.traverse((o) => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        if (o.material && o.material.colorWrite === false) return;
        const pos = o.geometry.attributes.position;
        const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
        // (Parts merged into one mesh, themes/merge-static.js: still sampled each its own.)
        const parts = o.geometry.userData.parts || [pos.count];
        for (let p = 0, start = 0; p < parts.length; start += parts[p++]) {
          const step = Math.max(1, Math.floor(parts[p] / 160));
          for (let i = start; i < start + parts[p]; i += step) {
            corner.fromBufferAttribute(pos, i).applyMatrix4(m);
            const k = `${corner.x.toFixed(5)},${corner.y.toFixed(5)},${corner.z.toFixed(5)}`;
            if (!keys.has(k)) { keys.add(k); xyz.push(corner.x, corner.y, corner.z); }
          }
        }
      });
      src = Float64Array.from(xyz);
      n = xyz.length / 3;
      scr = new Float64Array(2 * n);
      work = new Float64Array(2 * n);
      applied = new Float64Array(2 * n);
      appliedM = -1;
      srcFrom = pieceGroup.children.slice();
    }
    function clipToPiece() {
      const w = mount.clientWidth, h = mount.clientHeight;
      if (!w || !h) return;
      pieceGroup.updateMatrixWorld(true);
      // (A new piece: its points gathered again.)
      const kids = pieceGroup.children;
      if (!src || kids.length !== srcFrom.length || kids.some((k, i) => k !== srcFrom[i])) gather();
      if (n < 3) return;
      toScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(pieceGroup.matrixWorld);
      // The eight outermost: x, x+y, y, y-x at their most, then least.
      for (let d = 0; d < 8; d++) oct[d] = 0;
      for (let i = 0; i < n; i++) {
        corner.set(src[3 * i], src[3 * i + 1], src[3 * i + 2]).applyMatrix4(toScreen);
        const x = ((corner.x + 1) / 2) * w, y = ((1 - corner.y) / 2) * h;
        scr[2 * i] = x; scr[2 * i + 1] = y;
        if (i === 0) continue;
        if (x > X(oct[0])) oct[0] = i;
        if (x + y > X(oct[1]) + Y(oct[1])) oct[1] = i;
        if (y > Y(oct[2])) oct[2] = i;
        if (y - x > Y(oct[3]) - X(oct[3])) oct[3] = i;
        if (x < X(oct[4])) oct[4] = i;
        if (x + y < X(oct[5]) + Y(oct[5])) oct[5] = i;
        if (y < Y(oct[6])) oct[6] = i;
        if (y - x < Y(oct[7]) - X(oct[7])) oct[7] = i;
      }
      // Those strictly inside the octagon go; the rest are sorted.
      order.length = 0;
      for (let i = 0; i < n; i++) {
        let inside = true;
        for (let d = 0; d < 8 && inside; d++) {
          const a = oct[d], b = oct[(d + 1) % 8];
          if (a === b) continue;
          if (cross(a, b, i) <= 1e-9) inside = false;
        }
        if (!inside) order.push(i);
      }
      const k0 = order.length;
      if (k0 < 3) return;
      // Andrew's monotone chain.
      order.sort(byXY);
      lower.length = 0; upper.length = 0;
      for (let k = 0; k < k0; k++) { const p = order[k]; while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
      for (let k = k0 - 1; k >= 0; k--) { const p = order[k]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
      const m = lower.length - 1 + upper.length - 1;
      let cx = 0, cy = 0;
      for (let k = 0; k < m; k++) { const p = k < lower.length - 1 ? lower[k] : upper[k - (lower.length - 1)]; cx += scr[2 * p]; cy += scr[2 * p + 1]; }
      cx /= m; cy /= m;
      // A little room round it: more for a finger than a mouse.
      const grow = coarse && coarse.matches ? 9 : 4;
      let moved = m !== appliedM;
      for (let k = 0; k < m; k++) {
        const p = k < lower.length - 1 ? lower[k] : upper[k - (lower.length - 1)];
        const x = scr[2 * p], y = scr[2 * p + 1], dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1;
        work[2 * k] = x + (dx / d) * grow;
        work[2 * k + 1] = y + (dy / d) * grow;
        if (!moved && (Math.abs(work[2 * k] - applied[2 * k]) > 0.5 || Math.abs(work[2 * k + 1] - applied[2 * k + 1]) > 0.5)) moved = true;
      }
      if (!moved) return;
      applied.set(work.subarray(0, 2 * m));
      appliedM = m;
      const hull = [];
      for (let k = 0; k < m; k++) hull.push([work[2 * k], work[2 * k + 1]]);
      state.hitHull = hull;
      const clip = `polygon(${hull.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(", ")})`;
      mount.style.clipPath = clip; mount.style.webkitClipPath = clip;
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      unwatchGL();
      if (painter) painter.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
    };
  }, []);

  // Builds (and rebuilds, whenever the session's chosen type/color or
  // the live opponent selection changes) the actual piece mesh — real
  // engine geometry (disc or rounded box, per PIECE_META) through the
  // current theme's own buildPieceVisual(), so whichever piece got
  // rolled for this session is genuinely proportional to how it reads
  // on the real board, not a bespoke decorative model. In an
  // AI-opponent game, color follows whichever side the human actually
  // plays live — the color aiPlayer does NOT control, never
  // humanStartSide (that's a Human-vs-Human-only preference, inactive
  // and not meaningful once an AI opponent is picked). In Human vs
  // Human there's no single "your side" either, so it stays whichever
  // color dockSessionColor derived as the OPPOSITE of this session's
  // randomly-rolled near side (see boardNearSide above).
  const dockTurnSide = !awaitingBegin && !winner ? currentPlayer : null;
  useEffect(() => {
    const state = dockPieceRef.current;
    if (!state) return;
    const { pieceGroup } = state;
    /* The piece it showed is freed a moment later, not now: its new
       piece (the other side's, at every change of turn) wears the same
       shader, and three.js lets a shader go with the last material
       wearing it, so freeing the old one first had the new one compile
       it all over again: the store's and the den's wood is a long one,
       a stall at every turn on a slow phone. */
    const stale = [];
    while (pieceGroup.children.length) stale.push(pieceGroup.children.pop());
    if (stale.length) setTimeout(() => stale.forEach((c) => { c.geometry && c.geometry.dispose(); c.material && c.material.dispose(); }), 1500);
    // During a game it's whoever's turn it is (user: "another visual
    // indicator ... as to whose turn it is"); before and after, as above.
    const side = dockTestSide || dockTurnSide || (aiPlayer !== null ? (aiPlayer === "dark" ? "light" : "dark") : dockSessionColor);
    const isDark = side === "dark";
    const meta = PIECE_META[dockSessionPieceType];
    const isDisc = meta.shape === "disc";
    const orientation = DOCK_PIECE_ORIENTATIONS[dockSessionPieceType];
    const geo = isDisc
      ? new THREE.CylinderGeometry(
          (DISC_DIAM * CABEZA_SCALE) / 2,
          (DISC_DIAM * CABEZA_SCALE) / 2,
          DISC_H * CABEZA_SCALE,
          40
        )
      : makeRoundedBox(
          orientation.w * PIECE_SCALE,
          orientation.z * PIECE_SCALE,
          orientation.h * PIECE_SCALE,
          EDGE_RADIUS
        );
    // w/h/z are required here even though `geo` above already has the
    // real dimensions baked in — both themes' buildPieceVisual() read
    // piece.w/h/z directly (not the geo argument) to build each piece's
    // separate outline/glow shell geometry. Omitting them silently
    // passed NaN into that second geometry (piece.w * PIECE_SCALE with
    // piece.w undefined), corrupting its bounding sphere.
    const fakePiece = {
      id: "dock-preview",
      type: dockSessionPieceType,
      owner: isDark ? "dark" : "light",
      w: orientation.w,
      h: orientation.h,
      z: orientation.z,
    };
    const { mesh, shell } = theme.buildPieceVisual({ piece: fakePiece, isDark, isDisc, geo, center: { x: 0, z: 0 }, y: 0 });
    // Turned about its own middle (user, the City: "rotating such that
    // it is attached to the exterior of a sphere, whereas the center of
    // gravity should be the center of the piece itself"). The worlds that
    // build their pieces up from the street (the City, Noir, Luna) stand
    // the model on the origin, so as it tumbled its middle swung round
    // the pivot, half its height away; the middle of what's drawn of it
    // is brought there instead, as the setup's 3D viewer does
    // (reality-gate's lookModel). The other worlds' models are centred
    // already (within 2% of their size), so for them this changes nothing.
    const middle = drawnMiddle([mesh, shell]);
    mesh.position.sub(middle);
    if (shell) shell.position.sub(middle);
    // Futuris's body is translucent with depthWrite:false (see
    // buildPieceVisual's own comment on the self-z-fighting bevel
    // bug this avoids), which also means its wireframe shell never
    // gets occluded by the body's own near faces — both the near AND
    // far edges of the box render at once as it tumbles here, reading
    // as a trapezoidal double-image rather than a normal opaque box
    // outline. A depth-only pre-pass (real depth, no color) restores
    // correct occlusion for the shell without reintroducing that bug:
    // color output isn't a factor, so near-coincident bevel seams
    // produce no visible artifact from it. No-ops for Standard, whose
    // piece material is fully opaque already.
    if (mesh.material.transparent && mesh.material.depthWrite === false) {
      const depthMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true }));
      depthMesh.position.copy(mesh.position);
      depthMesh.renderOrder = 0;
      pieceGroup.add(depthMesh);
    }
    pieceGroup.add(mesh, shell);

    // Per feedback, every piece type must render at its own TRUE
    // relative size (Opa correctly bigger than Turrito, etc.), not
    // normalized to a shared apparent size — this used to compute
    // ownMaxDim from whichever piece got rolled THIS session and scale
    // it to fill the same target every time, which is exactly what
    // erased the size difference between types. Basing baseScale on
    // the single LARGEST dimension across every possible dock piece
    // instead (a fixed constant, not per-session) means only the
    // biggest pieces (Opa/Flaco/Chato, tied at 2 units) ever reach the
    // dock's original comfortable-fit target size — the disc and
    // Turrito now render genuinely smaller within the same frame,
    // rather than being stretched to fill it. The frame was tuned
    // around the disc's own footprint, so some overlap with the board
    // when a large piece is showing is expected and fine per feedback
    // ("There can be some overlap with the game board...").
    const targetSize = DISC_DIAM * PIECE_SCALE; // the dock's frame size, not the Cabeza's
    const ownMaxDim = DOCK_PIECE_LARGEST_DIM * PIECE_SCALE;
    const baseScale = targetSize / ownMaxDim;
    state.pieceBaseScale = baseScale;
    if (!state.bouncing) pieceGroup.scale.set(baseScale, baseScale, baseScale);

    // Per feedback ("hit boxes should be appropriately sized for each
    // piece, custom to that piece's dimensions, not a generic one-
    // size-fits-all, largest to fit everything one"): the fraction of
    // the dock's fixed-size frame this specific piece type/orientation
    // actually occupies, now that sizing above is genuinely
    // proportional rather than every type filling the same footprint.
    // Drives the pointer-hit target's own size below (see
    // dockPieceStyle/dockHitStyle), not the canvas itself — the canvas
    // and its camera/aspect stay fixed so the render never distorts.
    //
    // HIT_TIGHTEN (0.7): even at fraction 1 (the largest piece types,
    // which exactly fill the frame's own longest axis), a square hit
    // target still leaves real slack in its own corners around a
    // rotating 3D piece's actual on-screen silhouette — per feedback
    // that the hitbox read as noticeably bigger than the piece itself,
    // regardless of which piece is showing. A first pass cut this 30%
    // (to 0.7) as an across-the-board guess and was still reported as
    // much too large — measuring the ACTUAL rendered alpha silhouette
    // pixel-by-pixel (getImageData on the dock canvas) rather than
    // guessing again showed why: even the largest piece type's real
    // on-screen width only ever reached ~0.42 of the frame — at the
    // old 0.7 that's a hitbox 65%+ wider than the piece actually is.
    // 0.4 lines up with that same measurement at both ends of the
    // range (the disc's own ~0.51 ratio * 0.4 ≈ 0.2, matching its
    // measured ~0.19-0.21 silhouette width; the largest pieces' 1.0
    // ratio * 0.4 = 0.4, matching their measured ~0.42). Still a
    // single shared width/height fraction, not a true per-axis fit
    // (the measured height ran a bit smaller than width throughout,
    // ~0.11-0.35 across the same pieces), so this errs slightly
    // generous vertically rather than any tighter than the real
    // silhouette on either axis.
    const HIT_TIGHTEN = 0.4;
    const ownFootprint = isDisc ? DISC_DIAM : Math.max(orientation.w, orientation.h, orientation.z);
    setDockHitFraction(HIT_TIGHTEN * Math.max(0.4, ownFootprint / DOCK_PIECE_LARGEST_DIM));
    if (state.renderer) state.renderer.domElement.dataset.side = side;
  }, [aiPlayer, dockSessionColor, dockSessionPieceType, theme, dockTurnSide, dockTestSide]);

  /* Mirrors the audio engine's own `windingDown` flag but at the
     component level: flips true once a win or a manual end fires, so
     ambient effects can stop re-arming themselves the same way the
     audio engine's own schedulers do. */
  const windingDownRef = useRef(false);

  /* Mirrors awaitingBegin into a ref for the same reason windingDownRef
     exists: a theme's ambient timers fire from setTimeout callbacks
     scheduled outside React's render cycle, so they need a live read of
     "is a game actually in progress right now" rather than whatever
     awaitingBegin closed over at schedule time. Kept in sync below. */
  const awaitingBeginRef = useRef(awaitingBegin);
  useEffect(() => {
    awaitingBeginRef.current = awaitingBegin;
  }, [awaitingBegin]);

  const [audioMuted, setAudioMuted] = useState(initialMuted);
  const soundChannels = theme.soundChannels && theme.soundChannels.length ? theme.soundChannels : null;
  const [channelLevels, setChannelLevels] = useState(loadChannelLevels);
  const [masterLevel, setMasterLevel] = useState(loadMasterLevel);
  const levelOf = (k) => {
    if (channelLevels[k] != null) return channelLevels[k];
    const c = soundChannels && soundChannels.find((x) => x.key === k);
    return c && c.level != null ? c.level : 1;
  };
  const channelsOff = {};
  if (soundChannels) soundChannels.forEach((c) => { channelsOff[c.key] = levelOf(c.key) <= 0; });
  // The dock's sound menu (only for a theme with soundChannels): where it
  // floats, fixed above the speaker button, or null while closed.
  const [soundMenuAt, setSoundMenuAt] = useState(null);
  /* The dock footer's icon switches (points, costs, piece guide, layout)
     say what they are in a tooltip, which a touch screen never shows: so
     a tap there (or anywhere a pointer can't hover) brings up a brief
     note over the switch saying what was just turned on or off. */
  const [toggleHint, setToggleHint] = useState(null); // { text, x, y, key }
  const toggleHintTimer = useRef(null);
  const lastPointerType = useRef("mouse");
  useEffect(() => {
    const onDown = (e) => { lastPointerType.current = e.pointerType || "mouse"; };
    window.addEventListener("pointerdown", onDown, true);
    return () => { window.removeEventListener("pointerdown", onDown, true); clearTimeout(toggleHintTimer.current); };
  }, []);
  const showToggleHint = (e, text) => {
    const noHover = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(hover: none)").matches;
    if (lastPointerType.current === "mouse" && !noHover) return; // the tooltip does it
    const el = e && e.currentTarget;
    if (!el || !el.getBoundingClientRect) return;
    const r = el.getBoundingClientRect();
    clearTimeout(toggleHintTimer.current);
    setToggleHint({ text, x: r.left + r.width / 2, y: r.top, key: Date.now() });
    toggleHintTimer.current = setTimeout(() => setToggleHint(null), 4400); // (two seconds longer, user: time to read it)
  };
  /* A theme with a stereo (theme.music: the den's record player and
     8-track): the music panel, and the track playing. While the panel is
     open the theme takes the camera over to the stereo (ambient
     setMusicFocus / cameraOverride), and back when it closes. */
  const music = theme.music || null;
  /* Every sheet put away at once, and is one up? For a theme's scene that
     takes the screen (the den's lure as the set blasts, den-fx.js:
     helpers.sheets): the music panel and chip, the sound menu, the rules,
     the move log, the end-turn question, the win placard (its board and
     New Game stay, as when it's tapped away), the phone's menu
     (MobileShell, ctl.shutMenu). */
  const [shutMenu, setShutMenu] = useState(0);
  const sheetsUpRef = useRef(false);
  const [musicPanel, setMusicPanel] = useState(false);
  const [musicNow, setMusicNow] = useState(null);
  // Paused from the now-playing chip: the track keeps its place.
  const [musicPaused, setMusicPaused] = useState(false);
  useEffect(() => {
    if (ambientRef.current && ambientRef.current.setMusicFocus) ambientRef.current.setMusicFocus(musicPanel);
    if (!musicPanel) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setMusicPanel(false); };
    // A click anywhere outside the panel puts it away (user: no close
    // button). A tap on the room itself only does that: it's swallowed,
    // so it doesn't also pick a piece or a square.
    let swallow = false;
    const onDown = (e) => {
      const t = e.target;
      if (t && t.closest && (t.closest('[data-testid="music-panel"]') || t.closest('[data-testid="sound-menu"]') || t.closest('[data-testid="music-chip"]'))) return;
      setMusicPanel(false);
      if (t && t.tagName === "CANVAS") { swallow = true; e.stopPropagation(); e.preventDefault(); }
    };
    const onUp = (e) => { if (swallow) { e.stopPropagation(); e.preventDefault(); } };
    const onClick = (e) => { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointerup", onUp, true);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown, true);
      // Let the swallowed tap's pointerup and click go by first.
      setTimeout(() => { document.removeEventListener("pointerup", onUp, true); document.removeEventListener("click", onClick, true); }, 400);
    };
  }, [musicPanel]);
  // (For the room itself to put a track on: the den's first visit,
  // through the same player as the music menu's, so the chip and the
  // turntable show it. See the ambient helpers' `music`.)
  const playTrackRef = useRef(null);
  const musicNowRef = useRef(null);
  musicNowRef.current = musicNow;
  const musicPlaying = (medium) => { if (ambientRef.current && ambientRef.current.setMusicPlaying) ambientRef.current.setMusicPlaying(medium); };
  function playTrack(track) {
    const a = audioRef.current;
    if (!a.playMusic) return;
    if (a.ensureStarted) a.ensureStarted();
    // Choosing a record means wanting to hear it: its channel comes back on.
    if (music.channel && channelsOff[music.channel]) toggleChannel(music.channel);
    if (a.playMusic(track, () => {
      // Then the next (user: never the same song twice running): the
      // medium's tracks in an order shuffled once a visit and played round
      // again from the top; at the level this one had.
      const next = nextMusicTrack(track);
      if (next) { playTrackRef.current(next); return; }
      setMusicNow(null); setMusicPaused(false); musicPlaying(null);
    }) === false) return;
    setMusicNow(track.id);
    setMusicPaused(false);
    musicPlaying(track.medium);
  }
  playTrackRef.current = playTrack;
  function nextMusicTrack(track) {
    // (Records and tapes each keep to their own, user: a record moves on
    // to another record, a tape to another tape; alone in its medium, a
    // track just ends.)
    const list = music ? music.tracks().filter((t) => t.medium === track.medium) : [];
    if (list.length < 2) return null;
    const ids = list.map((t) => t.id);
    let order = musicOrder[track.medium];
    if (!order || order.length !== ids.length || !ids.every((id) => order.includes(id))) {
      order = musicOrder[track.medium] = ids.slice();
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    }
    const i = order.indexOf(track.id);
    const nextId = order[(i + 1) % order.length];
    const next = list.find((t) => t.id === nextId);
    return next ? { ...next, level: track.level } : null;
  }
  function stopTrack() {
    if (audioRef.current.stopMusic) audioRef.current.stopMusic();
    setMusicNow(null);
    setMusicPaused(false);
    musicPlaying(null);
  }
  // The chip's pause: the needle up (the platter stops), and down again.
  function pauseTrack(pause) {
    const a = audioRef.current;
    if (!musicNow || !a.pauseMusic || !a.resumeMusic) return;
    const tr = music.tracks().find((t) => t.id === musicNow);
    if (pause) { a.pauseMusic(); musicPlaying(null); } else { a.resumeMusic(); musicPlaying(tr ? tr.medium : null); }
    setMusicPaused(!!pause);
  }
  /* The sound menu's now-playing strip (NowPlaying.jsx): the stereo's
     track (theme.music: the den), or whatever the theme's own sound says
     is on (audio.nowPlaying: Parrish's soundtrack, the store's tape). */
  const nowPlayingSource = {
    get: () => {
      const a = audioRef.current;
      if (music) {
        if (!musicNow) return null;
        const tr = music.tracks().find((t) => t.id === musicNow);
        const tm = a && a.musicTime ? a.musicTime() : null;
        return { title: tr ? tr.title : "Music", paused: musicPaused, ...(tm || {}) };
      }
      return a && a.nowPlaying ? a.nowPlaying() : null;
    },
    toggle: (pause) => {
      if (music) { pauseTrack(pause); return; }
      const a = audioRef.current;
      if (a && a.setNowPlayingPaused) a.setNowPlayingPaused(pause);
    },
    // Back (-1) and forward (1), where get() says `skips` (Parrish's
    // soundtrack: audio.skipNowPlaying).
    skip: (dir) => {
      const a = audioRef.current;
      if (!music && a && a.skipNowPlaying) a.skipNowPlaying(dir);
    },
  };
  function setChannelLevel(key, v, secs) {
    const next = { ...channelLevels, [key]: Math.max(0, Math.min(1, v)) };
    setChannelLevels(next);
    saveChannelLevels(next);
    // (A level chosen in the sound menu ends the tour's quiet.)
    if (tourHush) setTourMusic(true, 0.3);
    applyChannelLevels(audioRef.current, soundChannels, next, masterLevel, secs);
  }
  /* The music off, from the tour's first card (the store's clerk: "Don't
     like the music either? I can turn it off. My manager's at lunch."),
     faded out, and the store's own sounds with it down to 9% (user: "when
     if they choose to turn the music off, then the all other noises for
     that scene need to be reduced to 9%"; the pieces as they were); or
     both back. For that scene only: the store's engine holds it (a new one
     each visit, this component remounted with the world), the sound
     menu's saved levels untouched (user, of the clerk's scene on a later
     visit, silent: "Did you accidentally turn the sound off for this scene
     as well?"). */
  const [tourHush, setTourHush] = useState(false);
  function setTourMusic(on, secs = 1.6) {
    setTourHush(!on);
    const a = audioRef.current;
    if (a && a.setTourHush) a.setTourHush(!on, secs);
  }
  // On or off (the record player turning its channel back on).
  function toggleChannel(key) {
    const c = soundChannels && soundChannels.find((x) => x.key === key);
    setChannelLevel(key, levelOf(key) > 0 ? 0 : c && c.level != null ? c.level : 1);
  }
  // "All sounds": all the way left is the mute it always was; up from
  // there, every channel at its own level times this one.
  function setMasterSound(v) {
    v = Math.max(0, Math.min(1, v));
    if (v <= 0) {
      if (!audioMuted) toggleSound();
      return;
    }
    setMasterLevel(v);
    saveMasterLevel(v);
    applyChannelLevels(audioRef.current, soundChannels, channelLevels, v);
    // A theme with one sound (Cromo, Lluvia, the Lab): its volume.
    if (!soundChannels && audioRef.current.setVolume) audioRef.current.setVolume(v);
    if (audioMuted) toggleSound();
  }
  useEffect(() => {
    if (!soundMenuAt) return undefined;
    const onDown = (e) => {
      const t = e.target;
      if (t && t.closest && (t.closest('[data-testid="sound-menu"]') || t.closest('[data-testid="sound-button"]'))) return;
      setSoundMenuAt(null);
    };
    const onKey = (e) => { if (e.key === "Escape") setSoundMenuAt(null); };
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown, true); window.removeEventListener("keydown", onKey); };
  }, [soundMenuAt]);

  /* Audio must fall silent the instant this tab/window isn't the
     active, visible one, independent of the player's own mute
     preference above. Browsers do NOT auto-suspend a running
     AudioContext just because focus moves elsewhere on desktop (unlike
     some mobile lock-screen/background cases the theme's own
     visibilitychange listener already handles by resuming a suspended
     context) — without this, switching tabs or apps left the game
     fully audible to anyone in the room despite the game still
     "running" in the background. Forces the underlying engine silent
     on hide and restores it to whatever audioMuted actually is the
     moment the tab is visible again — never flips an unmuted
     preference to muted, or a muted one to unmuted, just suspends and
     resumes it around the hidden interval. */
  useEffect(() => {
    function onVisibilityChange() {
      audioRef.current.setMuted(document.visibilityState === "visible" ? audioMuted : true);
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [audioMuted]);

  /* Full Screen is theme-agnostic browser API — promoted to the
     chassis per ARCHITECTURE.md rather than routed through a theme
     hook, since every theme wants it and none of it depends on visual
     identity. */
  // How close a pinch or the wheel may bring the camera: closer where the
  // theme has a room to look round (theme.freeCamera).
  const zoomMin = (theme.freeCamera && theme.freeCamera.zoomMin) || ZOOM_MIN;
  // And how far out: a room may let the camera further back than the
  // board alone would (the store's zoomMax). Read at use, since the
  // board's own limit changes with its size.
  // (And never less than 1.8x the board's own fitted view: on a phone that
  // fit sits close to the fixed limit, and a pinch out barely moved,
  // user: "pinch zooming in works pretty well, but pinch zooming out...
  // just does not work very well". Measured on a phone in Futuris: start
  // 41.8, limit 53, against 12.8 at the closest.)
  const zoomMaxFor = () => Math.max(ZOOM_MAX_FOR_BOARD, (theme.freeCamera && theme.freeCamera.zoomMax) || 0, (cam.current.dollhouse && theme.freeCamera && theme.freeCamera.dollhouse && theme.freeCamera.dollhouse.radius) || 0, (lastBoardFitRadiusRef.current || 0) * 1.8);
  /* A room with walls and a ceiling (theme.freeCamera.room, a box in the
     board's frame): the camera stops at them instead of going through,
     sliding in along its line of sight to the target, and comes back out
     as the view turns away from a wall. roomLimitRef is how far out the
     box lets the camera go along the current view (Infinity: no room);
     a pinch or the wheel starts from there, so zooming out past a wall
     and back in doesn't have to wind back a distance you never saw. */
  const roomLimitRef = useRef(Infinity);
  /* And how near what's solid lets it come (theme.freeCamera.solids:
     applyCamera's solidOut), 0 where nothing's in the way: a pinch or the
     wheel starts from there too, so zooming back out from a piece the
     camera's stopped at answers at once. */
  const solidLimitRef = useRef(0);
  const zoomBase = () => Math.max(Math.min(cam.current.radius, roomLimitRef.current), solidLimitRef.current);
  const [isFullscreen, setIsFullscreen] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  /* The two-finger double-tap toggles full screen on every screen, not
     just over the board: the board's own gesture code (the pointer
     effect on the canvas, further down) only ever sees touches that
     land on the canvas, and whatever covers it (Tienda's box lid and
     order form, the dock, pop-ups, menus) kept the gesture from
     working there. This listens on the document for two-finger
     contacts that start anywhere else, with the same thresholds.
     Touch events rather than pointer events: an overlay that scrolls
     can take a two-finger contact over (pointercancel), but touchend
     still arrives, and it's one of the events that lets a page go
     full screen. `lastMultiTouchRef` notes when two fingers were last
     down, anywhere, for the first-tap full screen below. */
  const lastMultiTouchRef = useRef(0);
  const fullscreenAlwaysRef = useRef(false); // (see the full screen effect below)
  useEffect(() => {
    let gesture = null; // { at, start, last, travel } while a clean two-finger contact off the board is down
    let lastTapAt = 0;
    const midOf = (list) => ({ x: (list[0].clientX + list[1].clientX) / 2, y: (list[0].clientY + list[1].clientY) / 2 });
    const onBoard = (list) => {
      const canvas = three.current.renderer && three.current.renderer.domElement;
      return !!canvas && Array.from(list).some((t) => t.target instanceof Node && canvas.contains(t.target));
    };
    // Timed by the events' own timestamps (when the fingers touched),
    // as the board's gesture is, so a busy frame can't stretch a tap.
    const onStart = (ev) => {
      const n = ev.touches.length;
      if (n >= 2) lastMultiTouchRef.current = ev.timeStamp;
      if (n === 2 && !onBoard(ev.touches)) {
        const mid = midOf(ev.touches);
        gesture = { at: ev.timeStamp, start: mid, last: mid, travel: 0 };
      } else if (n !== 1) {
        gesture = null; // a third finger, or two with one on the board (the board's gesture)
      }
    };
    const onMoveTouch = (ev) => {
      if (!gesture || ev.touches.length !== 2) return;
      const mid = midOf(ev.touches);
      gesture.travel += Math.hypot(mid.x - gesture.last.x, mid.y - gesture.last.y);
      gesture.last = mid;
    };
    const onEnd = (ev) => {
      if (!gesture || ev.touches.length >= 2) return;
      const g = gesture;
      gesture = null;
      const now = ev.timeStamp;
      lastMultiTouchRef.current = now;
      if (ev.type !== "touchend" || now - g.at >= TWO_FINGER_TAP_MAX_MS || g.travel >= TWO_FINGER_TAP_MOVE_PX) return;
      if (now - lastTapAt < TWO_FINGER_DOUBLE_TAP_MS) {
        lastTapAt = 0;
        toggleFullscreen();
      } else {
        lastTapAt = now;
      }
    };
    const opts = { passive: true, capture: true };
    document.addEventListener("touchstart", onStart, opts);
    document.addEventListener("touchmove", onMoveTouch, opts);
    document.addEventListener("touchend", onEnd, opts);
    document.addEventListener("touchcancel", onEnd, opts);
    return () => {
      document.removeEventListener("touchstart", onStart, opts);
      document.removeEventListener("touchmove", onMoveTouch, opts);
      document.removeEventListener("touchend", onEnd, opts);
      document.removeEventListener("touchcancel", onEnd, opts);
    };
  }, []);

  /* Full screen by itself (every theme, unless fullscreenOnFirstTap is
     false). Browsers never let a page go full screen by itself, only from
     a tap, a click or a key, so it happens on the first one, wherever it
     lands, and the tap still does what it was for (the lid opens). A
     two-finger tap isn't a click, but should a browser make one of it,
     it's skipped (lastMultiTouchRef). */
  /* (Now every screen, user: "every screen should always automatically be
     maximized if possible", the button there to come back out. So it's
     not once a visit any more: any tap finds the page out of full screen
     puts it back, unless the player came out of it themselves with the
     button or the two-finger double-tap (fullscreenDeclined), until they
     go back in. A theme can still opt out: fullscreenOnFirstTap: false.) */
  /* (And the end of any touch, not only a click, user: a phone put to
     sleep and woken again had left full screen, as browsers do, and the
     first touch back, on Other realities, was a scroll, which never makes
     a click, so it stayed out. A browser may count a touch's end as the
     tap it needs; if not, nothing's lost. Not while other fingers are
     still down, or just after two.) */
  /* (Except in the store and the first game's tour, user: "These pages
     during the tutorial or in Tienda should always auto-maximize": there
     a tap puts it back even after the player came out themselves; the
     button still takes it out, till the next tap. fullscreenAlwaysRef:
     the world's setup extras' fullscreenAlways, or a tour under way.) */
  useEffect(() => {
    if (theme.fullscreenOnFirstTap === false) return undefined;
    function onClick(ev) {
      if (!ev.isTrusted || ev.timeStamp - lastMultiTouchRef.current < 600) return;
      if (ev.type === "touchend" && ev.touches && ev.touches.length) return;
      const own = ev.target instanceof Element && ev.target.closest("[data-fullscreen-toggle]");
      // (Not when it's full screen already as an app opened from a home
      // screen, Nova's manifest, or as the Android app: in-app.js.)
      if (IN_APP || (window.matchMedia && window.matchMedia("(display-mode: fullscreen)").matches)) return;
      // (Not on a device where the picture went out as the screen went
      // full size: gl-watch.js autoFullscreenOk.)
      if (!own && (!fullscreenDeclined || fullscreenAlwaysRef.current) && autoFullscreenOk() && !document.fullscreenElement && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    }
    document.addEventListener("click", onClick, true);
    document.addEventListener("touchend", onClick, true);
    return () => { document.removeEventListener("click", onClick, true); document.removeEventListener("touchend", onClick, true); };
  }, [theme]);

  /* The screen stays on while the game's on screen (user: a Pixel dimmed
     and slept mid-game; a web page has to ask, a Screen Wake Lock), but
     after ten minutes with no touch, click, key or wheel it's let go, so a
     phone left on a table still sleeps; the next touch asks again. The
     browser drops the lock when the page is hidden; coming back asks
     again. Where it isn't offered, nothing happens. */
  useEffect(() => {
    const nav = typeof navigator !== "undefined" ? navigator : null;
    // (In the Android app, the app keeps the screen on: in-app.js.)
    const wakeLock = (nav && nav.wakeLock) || appWakeLock();
    if (!wakeLock || typeof document === "undefined") return undefined;
    const IDLE_MS = typeof window.__EC_TEST_WAKE_IDLE_MS__ === "number" ? window.__EC_TEST_WAKE_IDLE_MS__ : 10 * 60 * 1000;
    let lock = null, asking = false, idle = false, timer = 0, gone = false;
    const ask = async () => {
      if (gone || lock || asking || idle || document.visibilityState !== "visible") return;
      asking = true;
      try {
        const l = await wakeLock.request("screen");
        if (gone || idle) { l.release().catch(() => {}); }
        else { lock = l; l.addEventListener("release", () => { if (lock === l) lock = null; }); }
      } catch (e) { /* refused (power saving, no permission): the phone's own timeout */ }
      asking = false;
    };
    const letGo = () => { if (lock) { const l = lock; lock = null; l.release().catch(() => {}); } };
    const touched = () => {
      idle = false;
      clearTimeout(timer);
      timer = setTimeout(() => { idle = true; letGo(); }, IDLE_MS);
      ask();
    };
    const onVisible = () => { if (document.visibilityState === "visible" && !idle) ask(); };
    const EV = ["pointerdown", "keydown", "wheel", "touchstart"];
    EV.forEach((ev) => window.addEventListener(ev, touched, { capture: true, passive: true }));
    document.addEventListener("visibilitychange", onVisible);
    if (window.__EC_TEST_HOOKS__) window.__EC_WAKE__ = () => ({ held: !!lock, idle });
    touched();
    return () => {
      gone = true;
      clearTimeout(timer);
      EV.forEach((ev) => window.removeEventListener(ev, touched, { capture: true }));
      document.removeEventListener("visibilitychange", onVisible);
      letGo();
    };
  }, []);

  /* Per feedback, the native right-click/long-press context menu must
     never appear ANYWHERE in the app, not just on the board (which
     already had its own contextmenu preventDefault — see the pointer-
     handling effect below — since right-click there doubles as a pan
     trigger). This one is document-wide and unconditional: it's the
     only thing standing between a right-click (or the equivalent
     context-menu key, Shift+F10, or a touch/pen long-press — browsers
     dispatch the same "contextmenu" event for all of them, regardless
     of platform or input method) and the native menu anywhere else on
     the page — the dock panel, buttons, the masthead, empty
     background. Mounted once for the component's whole lifetime, not
     tied to any other effect's dependencies. */
  useEffect(() => {
    const onContextMenu = (ev) => ev.preventDefault();
    document.addEventListener("contextmenu", onContextMenu);
    return () => document.removeEventListener("contextmenu", onContextMenu);
  }, []);

  function toggleFullscreen() {
    // (Not on the den's phone: its switch is gone then, and the two-finger
    // double tap and the double right-click do nothing either.)
    if (document.documentElement.classList.contains("ec-den-call")) return;
    if (document.fullscreenElement) {
      fullscreenDeclined = true;
      document.exitFullscreen && document.exitFullscreen().catch(() => {});
    } else if (document.documentElement.requestFullscreen) {
      fullscreenDeclined = false;
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }

  /* The masthead's three-phase lifecycle: full-size and opaque during
     setup; once Begin Game is pressed it fades toward "almost hidden"
     in place first, then — 2s later, its own separate beat — relocates
     to a small badge tucked behind the board in the upper-right. Resets
     the instant awaitingBegin goes true again (a fresh game/reset), so
     the next round gets the same entrance. */
  const [titleRelocated, setTitleRelocated] = useState(() => !!(C && C.gameArmed));
  useEffect(() => {
    if (awaitingBegin) {
      // (Not for a New Game going straight on: beginNextRef.)
      if (!beginNextRef.current) setTitleRelocated(false);
      return;
    }
    const t = setTimeout(() => setTitleRelocated(true), 2000);
    return () => clearTimeout(t);
  }, [awaitingBegin]);
  const mastheadPhase = awaitingBegin && !beginNextRef.current ? "setup" : titleRelocated ? "relocated" : "fading";
  /* No badge in play while titleBadge is off (Nova's page, till the story's
     been played through; user: "In the story mode, for a new player, the
     miniature masthead that floats off to the top right, keep that off,
     out of off screen for the entire duration of the tutorial and first
     playthrough."): after Begin the title fades right out, and its corner
     is above the top of the screen, where nothing can tap or hold it (the
     den's hold into Futuris goes where the title goes). Before a game it's
     the full title as ever; the phone bar's title is the bar's own. */
  const badgeAway = !titleBadge && !shell;
  // (Away, it doesn't glide: up and back down out of sight, only fading, so
  // the full title comes back for the next game where it stands.)
  const mastheadMoves = badgeAway ? "" : ", transform 1.1s ease, top 1.1s ease, right 1.1s ease";
  /* In play the title's badge, top right, clear of the corner menu's tab,
     top left (user, Cromo on a phone, its PARAMETERS plate over the "EL C":
     "the overlap on these items circled in red"): where the two would
     meet, the badge stays up top and comes down in size to fit the room
     beside the tab (user, of its stepping down under the tab instead: "I
     don't like what you did with the masthead badge. Push it back up, but
     just make it smaller when it's minimized to fit up there."). Measured,
     not guessed: the tab's width goes with the game (its laws, pieces,
     board) and the world's face (Cromo's Michroma, very wide), the
     badge's with the screen. The size in px, or null for its own. (The
     phone bar's title sits at the bar's left end, its own place.) */
  const [mastheadFit, setMastheadFit] = useState(null);
  /* Cabeza Nova, longer than El Cabeza, on the narrowest phones: where one
     line wouldn't fit beside the tab even at its smallest (8 px), its two
     words go one over the other, larger. */
  const [mastheadTwo, setMastheadTwo] = useState(false);
  const mastheadWidths = useRef({}); // its width for each px of its size, on one line and on two, for the name it's of
  const mastheadCheckRef = useRef(null); // (measures it now: the name or its lines changed)
  useEffect(() => {
    if (mastheadPhase !== "relocated" || shell) { setMastheadFit(null); setMastheadTwo(false); return undefined; }
    const check = () => {
      const tab = document.querySelector('[data-testid="corner-menu-tab"]'), title = titleRef.current;
      const now = title && parseFloat(getComputedStyle(title).fontSize);
      if (!tab || !title || !now) { setMastheadFit(null); return; }
      const a = tab.getBoundingClientRect(), b = title.getBoundingClientRect();
      // (At its own size, the clamp() below: its width and height go with
      // the size. Its right edge where it comes to rest, 18 in from the
      // screen's, whatever its move into the corner has reached.)
      const own = Math.min(52, Math.max(16, window.innerWidth * 0.028)), k = own / now;
      const two = title.textContent.includes("\n"), name = title.dataset.name;
      const per = mastheadWidths.current.name === name ? mastheadWidths.current : (mastheadWidths.current = { name });
      per[two ? "two" : "one"] = b.width / now;
      if (!per.one) { setMastheadTwo(false); return; } // (another name, on two lines still: on one first)
      const wide = per.one * own, tall = (b.height * k) / (two ? 2 : 1);
      const room = document.documentElement.clientWidth - 18 - (a.right + 10);
      // (They'd meet: the tab's band across the badge's, from its top at
      // 14, and the tab reaching the badge's left, with a little room.)
      const meet = a.width > 0 && a.top < 14 + tall && a.bottom > 14 && room < wide;
      const over = meet && room / per.one < 8;
      setMastheadTwo(over);
      setMastheadFit(meet ? Math.max(8, Math.min(own, Math.floor((room / (over ? per.two || per.one * 0.6 : per.one)) * 10) / 10)) : null);
    };
    check();
    mastheadCheckRef.current = check;
    // (Again as the tab comes, changes, or the screen or the faces do.)
    const iv = setInterval(check, 1000);
    window.addEventListener("resize", check);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(check).catch(() => {});
    return () => { clearInterval(iv); window.removeEventListener("resize", check); mastheadCheckRef.current = null; };
  }, [mastheadPhase, shell]);

  /* Pre-game framing: while awaiting Begin Game, the camera itself
     (not any DOM clipping — the render layer always stays full
     viewport, see the board's mount div below) pulls back just far
     enough that the board sits fully between the masthead's bottom
     edge and the dock's top edge, with real breathing room on both
     sides. Recomputed on resize/orientation change so it keeps fitting
     as the layout reflows; a settle timer covers the masthead's own
     fonts/animation still resolving their final size right after
     mount. Uses three.current.measureBoardPx (set up in the main
     scene effect) to bisect for the smallest radius — biggest, most
     legible board — whose on-screen height (including the tallest
     piece, so nothing pokes into the masthead/dock) still fits the
     gap; never overrides a game already in progress, and a manual
     wheel/pinch zoom during setup stays in effect until the next
     resize or the next fresh setup screen recomputes it again.

     On leaving setup (Begin Game pressed), the fit is undone — back to
     the normal gameplay default — UNLESS the player zoomed away from
     it manually first, in which case that manual choice carries into
     the game exactly as it always has, unaffected by this feature:
     the masthead and dock both shrink out of the way once play starts,
     so nothing still needs the board held back to fit between them. */
  const preGameFitRadiusRef = useRef(null);
  const preGameFitTargetYRef = useRef(null);
  // The last fitted radius, kept after play starts (the ref above is
  // cleared then): what "the board's own view" is on this screen, for
  // three.current.boardFitScale below.
  const lastBoardFitRadiusRef = useRef(null);
  useEffect(() => {
    if (!awaitingBegin) return;
    const GAP_PADDING_PX = shell ? 18 : 28;
    // The vertical-gap search alone leaves the board pinned edge-to-edge
    // on a narrow/tall viewport (a perspective camera's on-screen WIDTH
    // isn't part of that search at all) — per feedback/reference
    // screenshot, the setup board should keep real side margins too, so
    // this caps the board at 84% of the viewport's width (~8% margin
    // each side, matching the reference) as a second, independent
    // constraint on top of the gap fit.
    const MAX_BOARD_WIDTH_FRACTION = shell ? 0.9 : 0.84;
    // What this effect last set the camera to: once the player has moved
    // it (zoomed, panned, turned), a resize (on a phone, the browser's
    // bars sliding in and out as you drag) leaves it where they put it
    // instead of pulling it back to the fitted view.
    let fitted = null;
    // A theme that puts the camera somewhere itself (the den, back on the
    // board after the television) marks it placed; that counts as moved
    // too. Without it, a fit that hadn't landed yet (the page still laying
    // out after a remount, so nothing to compare against) took the next
    // resize as its cue and pulled the camera off the den's framing.
    cam.current.placed = false;
    const moved = () => {
      if (cam.current.placed) return true;
      if (!fitted) return false;
      const c = cam.current;
      return Math.abs(c.radius - fitted.radius) > 1e-6 || Math.abs(c.phi - fitted.phi) > 1e-6 || Math.abs(c.theta - fitted.theta) > 1e-6
        || Math.abs(c.target.x - fitted.x) > 1e-6 || Math.abs(c.target.z - fitted.z) > 1e-6 || Math.abs(c.target.y - fitted.y) > 1e-6 || !!c.dollhouse;
    };
    function recompute() {
      if (moved()) return;
      const titleEl = titleRef.current;
      const dockEl = shell ? shellBarRef.current : dockPieceMountRef.current;
      const measure = three.current.measureBoardPx;
      const measureBox = three.current.measureBoxPx;
      const mountSize = three.current.getMountSize && three.current.getMountSize();
      if (!titleEl || !dockEl || !measure || !mountSize) return;
      const gapTop = titleEl.getBoundingClientRect().bottom + GAP_PADDING_PX;
      // On its side the phone's bar is down the right edge, so the board
      // has the whole height below the title.
      const gapBottom = (shell && window.innerWidth > window.innerHeight && window.innerHeight <= SHELL_SIDE_MAX_H ? window.innerHeight - 8 : dockEl.getBoundingClientRect().top) - GAP_PADDING_PX;
      const gapHeight = gapBottom - gapTop;
      if (gapHeight < 40) return;
      const { theta, phi, target } = cam.current;
      // Fresh y=0, not the live target straight from cam.current: a
      // previous run of THIS SAME effect may have left target.y at a
      // nonzero vertical-centering offset (see below), and re-using
      // that stale offset as the radius search's own camera position
      // corrupts the measured span — on a fresh game's second
      // recompute (the 950ms settle pass), this collapsed the fit
      // straight to ZOOM_MIN, reading as the board suddenly zooming
      // in far too close right after New Game. The radius search
      // always wants a clean, uncentered baseline; only the dedicated
      // centering pass below should ever touch target.y.
      const radiusTarget = new THREE.Vector3(target.x, 0, target.z);
      let lo = ZOOM_MIN;
      let hi = ZOOM_MAX_FOR_BOARD;
      // A larger radius always reads as a smaller (or equal) on-screen
      // span, so this is a monotonic search: bisect for the smallest
      // radius whose span still fits, rather than the other direction.
      for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2;
        const m = measure(mid, phi, theta, radiusTarget);
        if (!m) return;
        if (m.span > gapHeight) lo = mid;
        else hi = mid;
      }
      // Second, independent bisection for the width margin — same
      // monotonic search, just against the board's on-screen WIDTH
      // (via measureBoxPx, which — unlike measureBoardPx above —
      // reports both axes) instead of its height.
      if (measureBox) {
        const ins = viewInsetsRef.current;
        const maxWidthPx = (ins ? mountSize.w - ins.left - ins.right : mountSize.w) * MAX_BOARD_WIDTH_FRACTION;
        const halfX = SLAB_X / 2, halfZ = SLAB_Z / 2;
        const corners = [[-halfX, -halfZ], [-halfX, halfZ], [halfX, -halfZ], [halfX, halfZ]];
        const heights = [0, 2 * PIECE_SCALE]; // same "tallest piece" reach as measureBoardPx's own TALLEST_PIECE_HEIGHT
        let wLo = ZOOM_MIN;
        let wHi = ZOOM_MAX_FOR_BOARD;
        for (let i = 0; i < 24; i++) {
          const mid = (wLo + wHi) / 2;
          const m = measureBox(mid, phi, theta, radiusTarget, corners, heights);
          if (!m) break;
          if (m.width > maxWidthPx) wLo = mid;
          else wHi = mid;
        }
        // Whichever constraint needs the bigger radius (more zoomed
        // out) wins — the other one still has slack to spare.
        hi = Math.max(hi, wHi);
      }
      cam.current.radius = hi;
      preGameFitRadiusRef.current = hi;
      lastBoardFitRadiusRef.current = hi;

      // Center the fitted board vertically within the SAME masthead-
      // to-dock gap, not just make it fit — a symmetric gapHeight
      // budget doesn't guarantee a viewport-centered render actually
      // lands in the middle of that specific band, since the masthead
      // and dock rarely take up equal space on screen. Solves for the
      // target.y (the camera's own pan/aim offset — see
      // measureBoardPx's own comment on why this must sample absolute
      // world heights to make target.y do anything at all) that puts
      // the board's on-screen vertical midpoint at the gap's midpoint.
      // The relationship between target.y and screen position is very
      // close to linear for a fixed radius/phi, so one secant step
      // plus a single refinement against the real projection is
      // enough — same numeric-over-closed-form philosophy as the rest
      // of this file's camera-fitting code.
      const desiredCenter = (gapTop + gapBottom) / 2;
      const probeTarget = new THREE.Vector3(target.x, 0, target.z);
      const m0 = measure(hi, phi, theta, probeTarget);
      if (m0) {
        const c0 = (m0.top + m0.bottom) / 2;
        const STEP = 2;
        probeTarget.y = STEP;
        const m1 = measure(hi, phi, theta, probeTarget);
        if (m1) {
          const c1 = (m1.top + m1.bottom) / 2;
          const slope = (c1 - c0) / STEP;
          if (Math.abs(slope) > 1e-6) {
            let ty = (desiredCenter - c0) / slope;
            probeTarget.y = ty;
            const mR = measure(hi, phi, theta, probeTarget);
            if (mR) {
              const cR = (mR.top + mR.bottom) / 2;
              ty += (desiredCenter - cR) / slope;
            }
            cam.current.target.y = ty;
            preGameFitTargetYRef.current = ty;
          }
        }
      }
      const c = cam.current;
      fitted = { radius: c.radius, phi: c.phi, theta: c.theta, x: c.target.x, y: c.target.y, z: c.target.z };
    }
    recompute();
    const settleTimer = setTimeout(recompute, 950);
    window.addEventListener("resize", recompute);
    // The phone bar changes height as setup options open (AI side,
    // level), which moves the space the board has to fit in.
    const barRo = shell && shellBarRef.current ? new ResizeObserver(recompute) : null;
    if (barRo) barRo.observe(shellBarRef.current);
    return () => {
      clearTimeout(settleTimer);
      window.removeEventListener("resize", recompute);
      if (barRo) barRo.disconnect();
      if (preGameFitRadiusRef.current != null && cam.current.radius === preGameFitRadiusRef.current) {
        cam.current.radius = 17;
      }
      if (preGameFitTargetYRef.current != null && cam.current.target.y === preGameFitTargetYRef.current) {
        cam.current.target.y = 0;
      }
      preGameFitRadiusRef.current = null;
      preGameFitTargetYRef.current = null;
    };
  }, [awaitingBegin, shell]);

  /* Move Log popup — a chassis-level feature (see ARCHITECTURE.md):
     generic post-game UI with no theme dependency, built once here
     rather than per theme. Replaces what used to be an inline Copy Log
     control in the record section. */
  const [showMoveLog, setShowMoveLog] = useState(false);
  // Per feedback, Copy Move_Log's confirmed state now resets on close
  // (was previously left standing so a later reopen still showed the
  // last copy's confirmation — the opposite of what's wanted here).
  const [moveLogExpanded, setMoveLogExpanded] = useState(false);
  function openMoveLog() {
    setShowMoveLog(true);
  }
  function closeMoveLog() {
    setShowMoveLog(false);
    setLogCopied(false);
    setLogCopyFailed(false);
    setMoveLogExpanded(false);
  }
  // Scrolling to (or near) the bottom of the still-collapsed (5-row)
  // list expands the window to fit 10 more rows. A small pixel
  // tolerance, not an exact max check, since a real scroll gesture
  // rarely lands on the precise boundary pixel. Once expanded, it
  // STAYS expanded for the rest of this popup's open session — per
  // feedback, scrolling back up to the top used to auto-collapse it
  // again, which read as the popup fighting the very scroll gesture
  // that had just been used to read further down the list. closeMoveLog
  // still resets this back to false for the NEXT time the popup opens.
  const MOVE_LOG_ROW_PX = 26;
  const MOVE_LOG_COLLAPSED_ROWS = 5;
  const MOVE_LOG_EXPANDED_ROWS = 15;
  function handleMoveLogScroll(e) {
    const el = e.currentTarget;
    if (!moveLogExpanded && el.scrollTop + el.clientHeight >= el.scrollHeight - 4) {
      setMoveLogExpanded(true);
    }
  }

  /* A theme's pre-game setup screen can need its own local state and
     handlers (Futuris's Singularity easter egg: a hover-hold reveal timer,
     an info popup) that call back into chassis state (Futuris's Anomaly
     button calls setPieces). Since renderSetupExtras is a plain
     function — not a component — it can't call useState/useRef itself
     without breaking React's rules of hooks the moment it's skipped on
     a render (e.g. once awaitingBegin goes false). useSetupExtras is a
     REAL hook instead, called here unconditionally on every render at
     a fixed position — safe despite the `theme.useSetupExtras ? ... :`
     guard because `theme` is a stable prop that never changes which
     branch it takes for the lifetime of a mounted instance. A theme
     with no setup-screen state of its own (Standard) doesn't export
     this hook at all, and gets `null` here.

     aiPlayer/selectOpponent/aiDifficulty/setAiDifficulty/AI_DIFFICULTY/
     busy/aiThinking/triggerBeginGame are exposed the same additive way
     `cam` was for the collapse camera work — real opponent-picker state
     and the real Begin Game trigger (see triggerBeginGame below), not a
     theme-local reimplementation, so a theme's own Opponent/AI/Begin
     Game controls (Futuris's Singularity summary menu) drive the exact
     same game-start path the dock's own buttons do. */
  const isPlaying = status === "playing";
  /* The check alert: against the computer, on your own turn, the enemy
     pieces that could crush your Cabeza on the computer's next turn
     (engine cabezaThreats), from the board as it stands, so it comes and
     goes as you move: a step out of reach clears it, a step into reach
     brings it up. [{ attacker, cabeza }] or null. */
  const youSide = aiPlayer ? (aiPlayer === "dark" ? "light" : "dark") : online && online.mySide ? online.mySide : null;
  /* A side's light for its Actions: its pieces' colour (theme.pointsGlow,
     themes/points-glow.js); where the world names one for you and one for
     the other player (theme.pointsGlowYou, the store's: the first game's
     tags, yours yellow, the computer's red), by whose it is. null: the
     side's accent. */
  const yoursOrTheirs = (side) => (theme.pointsGlowYou && youSide ? theme.pointsGlowYou[side === youSide ? "you" : "them"] : null);
  const pointsGlowOf = (side) => yoursOrTheirs(side) || (theme.pointsGlow && theme.pointsGlow[side]) || null;
  const checkThreats = React.useMemo(() => {
    // (Not while a replay plays: nobody's playing for real.)
    if (!checkAlert || !youSide || awaitingBegin || !isPlaying || winner || currentPlayer !== youSide || replaying) return null;
    const found = withFullTurn(() => cabezaThreats(pieces, youSide));
    return found.length ? found : null;
  }, [checkAlert, youSide, awaitingBegin, isPlaying, winner, currentPlayer, pieces, replaying]);
  if (typeof window !== "undefined" && window.__EC_TEST_HOOKS__) window.__EC_TEST_CHECK__ = () => checkThreats; // tests: the alert's reading
  /* Dismissed (user: "tap outside of it or swipe it away to dismiss it if
     you acknowledge and you want to keep moving forward ... You shouldn't
     have to simply turn it off"): a tap anywhere else, or a swipe on the
     card, puts the card and its marks away for this turn and these
     threats, the alert left on. A different threat (another piece in
     reach, another Cabeza), or the next turn's, brings it back. */
  const [checkDismissed, setCheckDismissed] = useState("");
  /* The turn held (user: "Check Alert was turned on, but it didn't trigger
     though it should've": their Cabeza's last step took it into reach, the
     turn went straight to the computer, and the alert, which reads the
     board on your own turn, never had a moment). A move that would end
     your turn with your Cabeza in reach doesn't hand it over: it waits,
     the alert up, till you take the turn back or end it anyway (user's
     pick, "Hold the turn"). { piece, notation, steps } for settleTurn, or
     null. Holding the moved piece (Hold to end) ends it too. */
  const [checkHold, setCheckHold] = useState(null);
  const checkHoldRef = useRef(null);
  checkHoldRef.current = checkHold;
  // (Over when the turn is: ended, taken back, or the game done.)
  useEffect(() => {
    if (checkHold && (!turnSnapshot || currentPlayer !== youSide || status !== "playing")) setCheckHold(null);
  }, [checkHold, turnSnapshot, currentPlayer, status, youSide]);
  const checkKey = checkThreats ? `${turnHistory.length}|${checkThreats.map((x) => `${x.attacker}>${x.cabeza}`).sort().join(",")}` : "";
  const checkHidden = !!checkThreats && checkKey === checkDismissed;
  // (Once the danger's past, a dismissal is forgotten: the same threat coming back later is news again.)
  useEffect(() => { if (!checkThreats && checkDismissed) setCheckDismissed(""); }, [checkThreats, checkDismissed]);
  const checkCardRef = useRef(null);
  const checkKeyRef = useRef("");
  checkKeyRef.current = checkKey;
  /* Quieted (user, of the "Show again" chip still up after the trip back
     to Big Glutts: "If this happens during a game, before the phone
     rings, it needs to be stopped or turned off"): a story's interruption
     (el-cabeza:check-quiet, the den's phone ringing and answered) puts the
     alert standing then away for good, card and chip; another threat, or
     the next turn's, is news again. Not while the turn's held (its card is
     the way on). */
  const [checkQuiet, setCheckQuiet] = useState("");
  useEffect(() => {
    const onQuiet = () => { const key = checkKeyRef.current; if (!key || checkHoldRef.current) return; setCheckDismissed(key); setCheckQuiet(key); };
    window.addEventListener("el-cabeza:check-quiet", onQuiet);
    return () => window.removeEventListener("el-cabeza:check-quiet", onQuiet);
  }, []);
  useEffect(() => { if (!checkThreats && checkQuiet) setCheckQuiet(""); }, [checkThreats, checkQuiet]);
  // The card goes the way it's sent (a swipe), or up and out (a tap elsewhere), then it's dismissed.
  const dismissCheck = (dx = 0, dy = -40) => {
    const el = checkCardRef.current, key = checkKeyRef.current;
    // (While the turn's held the card is the way on: it stays.)
    if (!key || checkHoldRef.current) return;
    if (!el || (typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) { setCheckDismissed(key); return; }
    el.style.transition = "transform 200ms ease-in, opacity 200ms ease-in";
    el.style.transform = `translate(calc(-50% + ${dx}px), ${dy}px)`;
    el.style.opacity = "0";
    setTimeout(() => setCheckDismissed(key), 200);
  };
  useEffect(() => {
    if (!checkThreats || checkHidden || typeof document === "undefined") return undefined;
    let down = null;
    const onDown = (e) => { const el = checkCardRef.current; down = { x: e.clientX, y: e.clientY, t: Date.now(), outside: !(el && el.contains(e.target)) }; };
    const onUp = (e) => {
      const d = down; down = null;
      if (!d || !d.outside) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 10 && Date.now() - d.t < 800) dismissCheck(0, -40);
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointerup", onUp, true);
    return () => { document.removeEventListener("pointerdown", onDown, true); document.removeEventListener("pointerup", onUp, true); };
  }, [checkThreats, checkHidden]);
  // A swipe on the card itself: it follows the finger, and off it goes past a short way (or a quick flick).
  const swipe = useRef(null);
  const onCheckDown = (e) => { swipe.current = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId, on: false }; };
  const onCheckMove = (e) => {
    const sw = swipe.current, el = checkCardRef.current;
    if (!sw || sw.id !== e.pointerId || !el || checkHoldRef.current) return;
    const dx = e.clientX - sw.x, dy = Math.min(0, e.clientY - sw.y);
    if (!sw.on && Math.hypot(dx, dy) > 8) { sw.on = true; try { el.setPointerCapture(e.pointerId); } catch (err) { /* gone */ } el.style.transition = "none"; el.style.animation = "none"; }
    if (sw.on) { el.style.transform = `translate(calc(-50% + ${dx}px), ${dy}px)`; el.style.opacity = String(Math.max(0.25, 1 - Math.max(Math.abs(dx), -dy) / 260)); }
  };
  const onCheckUp = (e) => {
    const sw = swipe.current, el = checkCardRef.current; swipe.current = null;
    if (!sw || !sw.on || !el) return;
    const dx = e.clientX - sw.x, dy = Math.min(0, e.clientY - sw.y), dt = Math.max(1, Date.now() - sw.t), far = Math.max(Math.abs(dx), -dy);
    if (far > 70 || (far > 24 && far / dt > 0.5)) {
      // off in the direction it was thrown, across or up
      if (Math.abs(dx) >= -dy) dismissCheck(Math.sign(dx) * (window.innerWidth || 800), 0);
      else dismissCheck(0, -260);
    } else { el.style.transition = "transform 180ms ease-out, opacity 180ms ease-out"; el.style.transform = "translate(-50%, 0)"; el.style.opacity = "1"; }
  };
  // The game as it's being played, for the corner menu and a theme's own
  // read-out (the Lab's): its laws, each side's pieces as it began (the
  // first turn's snapshot, so a piece taken doesn't change the count), the
  // board. Read fresh each render: the laws and the board's size are the
  // engine's, set as a game begins.
  const startPieces = turnHistory.length && turnHistory[0].pieces ? turnHistory[0].pieces : pieces;
  const rulesNow = gameRules(startPieces, missingSquares, blackHoles);
  /* The game's rules as choices, to keep as a preset (themes/presets.js;
     user: "we have a configuration and we end up finding that we like it
     and we want to save it as a preset"): the choices it began with,
     while they're the game on the board, else read off the board. Asked
     for when wanted (the corner card's Save as preset, the end-of-game
     card's Keep these rules, the Lab's Rules line), not every render. */
  const setupNowRef = useRef(null);
  setupNowRef.current = (from = startPieces) => {
    const t = three.current;
    return setupOfGame({ laws: ACTIVE_LAWS, pieces: from, missing: missingSquares, holes: blackHoles, rows: BOARD_ROWS, cols: BOARD_COLS }, t && t.singularityGameActive ? t.customSetup : null);
  };
  const setupNow = useCallback(() => setupNowRef.current(), []);
  /* Room at the top of the screen for something a world lays there: the
     Lab's read-out once a game's over, which on a phone lay over the
     board's far rows, the winning Cabeza's with them. The whole picture
     glides down, the board as large as it was, till it stands clear below
     `line` (px down the screen), or as near as the buttons along the foot
     let it (ROOM_FOOT). null: back where it was, at once unless `glide`
     says otherwise (the setup fits its own view to the screen meanwhile).
     The phone bar's room is its own (handleShellInsets). */
  const roomGlideRef = useRef(0);
  const boardBelow = useCallback((line, { glide = line != null } = {}) => {
    const t = three.current, ROOM_FOOT = 96;
    if (shellRef.current || !t.aimView || !t.boardGroup || !t.camera || !t.renderer) return;
    cancelAnimationFrame(roomGlideRef.current);
    // (Half the room is what the picture moves by: its middle is the middle of what's left.)
    const now = viewInsetsRef.current ? viewInsetsRef.current.top : 0;
    let to = 0;
    if (line != null) {
      const r = t.renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3();
      const ys = [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([x, z]) => {
        t.boardGroup.localToWorld(v.set((x * SLAB_X) / 2, 0, (z * SLAB_Z) / 2)).project(t.camera);
        return r.top + ((1 - v.y) / 2) * r.height - now / 2;
      });
      to = 2 * Math.max(0, Math.min(line - Math.min(...ys), r.bottom - ROOM_FOOT - Math.max(...ys)));
    }
    if (Math.abs(to - now) < 1.5) return;
    const set = (top) => { viewInsetsRef.current = top > 0.5 ? { top, right: 0, bottom: 0, left: 0 } : null; t.aimView(); };
    if (!glide || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) { set(to); return; }
    const t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / 700);
      set(now + (to - now) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) roomGlideRef.current = requestAnimationFrame(step);
    };
    step();
  }, []);
  useEffect(() => () => cancelAnimationFrame(roomGlideRef.current), []);
  // Where they may be kept: where the rules can be chosen (the two
  // buttons' worlds) and where the sphere keeps them (Futuris's Saved
  // presets are these: theme.savesPresets); not a replay, or online.
  const presetsHere = !replay && !online && (rulesChoice || !!theme.savesPresets);
  // Each game as it begins, its rules first among the recent ones (Cabeza
  // Nova's sheet lists the last five): not a game carried over from
  // before (noted when it began), a replay, or one online.
  const armedBeforeRef = useRef(gameArmed);
  useEffect(() => {
    const was = armedBeforeRef.current;
    armedBeforeRef.current = gameArmed;
    if (!gameArmed || was || replay || online) return;
    try { noteRecent(setupNowRef.current()); } catch (e) { /* not kept */ }
  }, [gameArmed]);
  // (Who you're playing, on the corner menu: the AI at its level, a second
  // player at the same screen, or someone online; nothing in a replay.)
  rulesNow.opponent = replay ? null : aiPlayer ? t("AI · {level}", { level: t(AI_DIFFICULTY[aiDifficulty].label) }) : online ? t("Online") : t("Human");
  /* The result said to you (user: "Since I won and I was Chrome, it should
     say you win, not Chrome wins. And I probably need to propagate this
     throughout the rest of the game globally."): against the computer or
     online, "win" or "lose", and the placard, the status line (with it
     Rings' header and the phone bar), the Lab's read-out and the move
     log's Result line say "You win" or "You lose". Two players at one
     screen and a replay keep the winner's name: there's no one "you". */
  const youResult = status === "finished" && winner && youSide && !replaying ? (winner === youSide ? "win" : "lose") : null;
  /* Who the winner beat, small, under the reason on the win placard, on the
     Lab's read-out and in the move log's Result line (user: "in small text
     underneath Ash wins, it should say against medium AI or whatever the
     case may have been"): the AI's level when the game had one, as the
     one beaten or as the one you lost to; two humans, an online game or a
     replay say nothing. */
  const winFoeNote = status === "finished" && winner && aiPlayer && !replaying
    ? t(winner === aiPlayer ? "To the {level} AI" : "Against the {level} AI", { level: (AI_DIFFICULTY[aiDifficulty] || {}).label || "chosen" })
    : null;
  // Placing pieces manually: its two choices (see "Place pieces manually" below), here so
  // the theme's own menus can be handed them.
  const [startByHand, setStartByHand] = useState(loadStartByHand);
  const [ownHalf, setOwnHalf] = useState(loadOwnHalf);
  const toggleStartByHand = (on) => { setStartByHand(on); saveStartByHand(on); };
  const toggleOwnHalf = () => { const on = !ownHalf; setOwnHalf(on); saveOwnHalf(on); };
  // Both as they are now, for a world's menus laying out an army to be
  // placed by hand (rules-selections.js placeOf): a New Game replays a
  // game's choices later, when these may have changed.
  const startPlaceRef = useRef(null);
  startPlaceRef.current = { byHand: startByHand, half: ownHalf };
  const startPlacement = useCallback(() => startPlaceRef.current, []);
  const setupExtras = theme.useSetupExtras ? theme.useSetupExtras({
    awaitingBegin, pieces, setPieces, audio: audioRef.current, three,
    aiPlayer, selectOpponent, aiDifficulty, setAiDifficulty, AI_DIFFICULTY,
    // (Begin, from a world's own menus: with Manual chosen, the set-out
    // first; and the choice itself, so those menus offer it too: the
    // store's order form, Lluvia's panels, Futuris's sphere.)
    busy, aiThinking, triggerBeginGame: beginOrSetOut,
    startByHand, onStartByHand: toggleStartByHand, ownHalf, onToggleOwnHalf: toggleOwnHalf, startPlacement,
    // Back to the setup, a game in play set aside (New Game's own reset;
    // the den's order paper, tienda-overlay.js).
    resetToSetup: () => handleReset(),
    // Which of the dock's views is showing ("piece" | "panel" | "corner"),
    // read only (Tienda's store nudges toward the piece, then Try a Demo Game).
    dockView,
    // Opens the dock's menu as a tap on its piece does (the store's "Try
    // it!" card); nothing with the phone's bar, whose menu is its own.
    openDock: () => { if (!shell && dockView === "piece") triggerDockBounce(); },
    // Black Hole Squares LAW: the chassis-local React state, threaded
    // through so finalizeSingularityBegin (themes/futuris-singularity.js)
    // can populate it with the same placement it hands to
    // engine/constants.js's setBlackHoles, for rendering (see the
    // holeGroup effect below) rather than a second computation.
    blackHoles, setBlackHoles,
    // Missing Squares TOPOLOGIES option: same reasoning/wiring as
    // blackHoles/setBlackHoles just above, for the impassable-void
    // feature (see the missingGroup effect below).
    missingSquares, setMissingSquares,
    // isPlaying: a game under way; currentVariants is the snapshot
    // finalizeSingularityBegin captures of the specials chosen for THIS
    // game (null = a plain game), cleared on New Game (handleReset).
    isPlaying, currentVariants, setCurrentVariants,
    // TOPOLOGIES board resize: finalizeSingularityBegin calls this to
    // apply the chosen board size before placing the roster/holes.
    applyBoardResize,
    // Read-only game facts for a theme's own HUD (the Theme Lab's
    // editorial layouts): whose turn, points spent of the budget, the
    // log, how it ended. Nothing here can change the game.
    game: {
      currentPlayer, stepsUsed, turnBudget: turnBudget(), log, status, winner, winReason,
      turns: turnHistory.length, selectedId, hoveredId, aiPlayer, awaitingBegin, busy,
      aiDifficulty, aiLevel: aiPlayer ? (AI_DIFFICULTY[aiDifficulty] || {}).label || null : null, winFoeNote, youResult,
      selectedType: (pieces.find((p) => p.id === selectedId) || {}).type || null,
      pieceCount: { dark: pieces.filter((p) => p.owner === "dark").length, light: pieces.filter((p) => p.owner === "light").length },
      rules: rulesNow,
    },
    // Change rules, for a world's own Rules line (the Lab's), as on the
    // corner menu's card: where the rules can be chosen, a game being
    // played asked about first (askChangeRules). null elsewhere.
    changeRules: rulesChoice && !replay && !online ? askChangeRules : null,
    // The game's rules as choices, for a world's own Rules line to keep
    // as a preset (the Lab's), as the corner menu's card does. null where
    // presets aren't kept.
    setupNow: presetsHere ? setupNow : null,
    // Room for a world's read-out over the board (the Lab's, a game over).
    boardBelow,
  }) : null;
  /* The first game, walked through (chassis/FirstGameTour.jsx; user: "We
     need to create a first-time player walkthrough tutorial"): offered by
     a world (theme.firstGameTour: its words, or a function of the setup
     extras giving them or nothing; the store's, before the game's
     bought), every game against the computer it's offered for (user:
     "Whenever you click play a demo game, it should always have the
     tutorial"); TOUR_KEY says it's been gone through once, after which it
     can be skipped (user: "only the very first time you go through the
     tutorial, you should not be able to skip it. If you ever subsequently
     go through the tutorial after hitting play a demo game, there should
     be a way to skip the tutorial"). tourStep: null; a card over the
     board, "welcome", "turn" or "board" (the computer waits while one's
     up); "pieces", your first turn, each piece you pick told and framed;
     "foe", the turn after. (Tests about the store's game, not its tour,
     keep it away: __EC_TEST_NO_TOUR__.) */
  const noTourForTests = typeof window !== "undefined" && !!window.__EC_TEST_HOOKS__ && !!window.__EC_TEST_NO_TOUR__;
  const tourOffer = theme.firstGameTour && !noTourForTests ? (typeof theme.firstGameTour === "function" ? theme.firstGameTour(setupExtras || {}) : theme.firstGameTour) : null;
  const tourOfferRef = useRef(null);
  tourOfferRef.current = tourOffer;
  const [tourStep, setTourStep] = useState(null);
  fullscreenAlwaysRef.current = !!(setupExtras && setupExtras.fullscreenAlways) || tourStep != null;
  const tourCardUp = tourStep === TOUR_CHOOSE || TOUR_CARDS.includes(tourStep) || TOUR_MENU.includes(tourStep) || tourStep === TOUR_BAR;
  // (While a card's up a tap on the board picks nothing: it's being shown.)
  const tourCardUpRef = useRef(false);
  tourCardUpRef.current = tourCardUp;
  const tourStepRef = useRef(null);
  tourStepRef.current = tourStep;
  const tourCamRef = useRef(null); // the view before the tour first turned the board
  const tourCardRef = useRef(null);
  const tourSawMineRef = useRef(false); // your turn has come round (the computer may open)
  const tourFoeBeforeRef = useRef(null); // the other side's pieces as its turn began
  /* A new player's first look at the dock's menu (user, 2026-10-19: "For
     a first-time player on a new game, the only buttons that can be
     pressed if they hit the 3D rotating piece menu is the ones that are
     circled in red": See the pieces and Try a Demo Game). While the first game
     a world walks through is still to come (tourOffer, TOUR_KEY), its
     setup is the one that game is played with: the rest of the menu (the
     opponent, the check alert, the start, the cart, the footer's links
     and switches) stays in sight, dimmed, and can't be pressed until
     that game's begun and the walkthrough's over or skipped. A world's
     own setup row hears it as firstLook (tienda.js: the cart), and so
     does the phone's bar. */
  // (A game the tour will walk through, waiting on Begin; the first look
  // only till the tour's been gone through once.)
  const tourPending = awaitingBegin && !!tourOffer && !!aiPlayer && !online && !replay;
  const firstLook = tourPending && !tourDone();
  /* That game is the basic game, whatever was set before it (user: "Steve
     should only be giving instructions in the tutorial about how to play
     the basic game. There should be no introduction of anything other
     than what's in the basic game. So no 3 moves per piece or anything
     like that ... we need to lock that down"): while it waits on Begin,
     no law, black hole or cut square, the 10 by 10 board and the standard
     opening, put back should anything else have come with the page (a
     replay's rules, a test's, a board left resized); and Begin sets
     nothing out by hand (startsByHand), a Manual start kept from another
     game or not. Every game the tour walks through (tourPending), the
     first and the ones after. */
  const startsByHand = startByHand && !tourPending;
  const isBasicGame = () => {
    const { rows, cols } = getBoardDimensions();
    if (rows !== 10 || cols !== 10 || BLACK_HOLES.length || MISSING_SQUARES.length) return false;
    if (Object.keys(VANILLA_LAWS).some((k) => !!ACTIVE_LAWS[k] !== !!VANILLA_LAWS[k])) return false;
    const key = (list) => list.map((p) => [p.id, p.type, p.owner, p.row, p.col, p.w, p.h, p.z].join(":")).sort().join("|");
    return key(pieces) === key(createInitialPieces());
  };
  useEffect(() => {
    if (!tourPending || setOutRef.current || isBasicGame()) return;
    setActiveLaws({ ...VANILLA_LAWS });
    setActiveBlackHoles([]);
    setBlackHoles([]);
    setActiveMissingSquares([]);
    setMissingSquares([]);
    setCurrentVariants(null);
    applyBoardResize(10, 10);
    setPieces(createInitialPieces());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourPending, pieces]);
  const firstLock = firstLook ? { "data-first-lock": "" } : null;
  const firstLockIcon = firstLook ? { "data-first-lock": "icon" } : null;
  /* The corner menu (chassis/CornerMenu.jsx): while a game is being
     played (not through Futuris's Singularity, nor where a theme says there's
     no game), in the look the theme names (theme.cornerMenu: a look's
     name, or a function of the setup extras giving one, { look, extra },
     or nothing, as the store does before the game's bought). The story's
     scenes hide it with the points (the style beside the points counter). */
  const cornerShown = isPlaying && !awaitingBegin && !!theme.cornerMenu && !(setupExtras && (setupExtras.noGame || (setupExtras.singularityPhase && setupExtras.singularityPhase !== "idle")));
  const cornerRaw = cornerShown ? (typeof theme.cornerMenu === "function" ? theme.cornerMenu(setupExtras || {}) : theme.cornerMenu) : null;
  const cornerMenu = cornerRaw ? (typeof cornerRaw === "string" ? { look: cornerRaw } : cornerRaw) : null;
  // (The world's own pieces, for each kind's picture on the corner menu's card.)
  const cornerPieceLook = React.useMemo(() => (theme.buildPieceVisual ? { buildPieceVisual: theme.buildPieceVisual, EDGE_RADIUS: theme.EDGE_RADIUS } : null), [theme]);
  // The Begin Game button's words, which a theme may change for where the
  // game is (Tienda's store: "Try a Demo Game", it isn't bought yet).
  const beginLabel = (theme.beginLabel && theme.beginLabel(setupExtras)) || "Begin Game";
  /* The dock's words, which a theme may say in its own voice (user: each
     menu with its own evocations), by the moment: in play the views and
     End game; after it a caption under the result, the one big button,
     and its quiet links. */
  const dockWords = { ...DOCK_WORDS, ...(theme.dockWords || {}) };
  // A theme may raise the corner controls over a full-screen layer of
  // its own (Futuris's SINGULARITY sphere), so they stay usable there.
  const cornerControlsZ = (setupExtras && setupExtras.cornerControlsZ) || 12;
  const noGame = !!(setupExtras && setupExtras.noGame);
  /* Still for four seconds in a game, the controls and read-outs over the
     board fade out, and a touch brings them back (user: "This allows
     careful scrutiny or study of the current game state without
     distraction"; chassis/idle-fade.js). Not before Begin, in a replay,
     through the walkthrough, or through Futuris's Singularity. The same
     game puts them away till asked back: four fingers, or the H key, or
     the menu's Hide controls (controlsHideable). */
  const controlsHideable = isPlaying && !awaitingBegin && !replaying && !tourStep && !noGame && !(setupExtras && setupExtras.singularityPhase && setupExtras.singularityPhase !== "idle");
  useIdleFade(controlsHideable);
  /* A name or a code being typed on a phone: what it's on slides up clear
     of the keyboard (user: "the text box should slide up to where you can
     see what you're typing"; chassis/keyboard-room.js). */
  useEffect(() => watchKeyboard(), []);
  // (The menu's Hide controls: the panel put away, the controls with it,
  // and the way back said.)
  const hideControlsNow = () => { if (dockView === "panel") setDockView("corner"); hideControls({ say: true }); };
  /* The dock panel's corner switches sit in the strip its bottom padding
     keeps for them. When the panel is taller than it may be (a small
     phone) it scrolls, and absolutely placed children stay where the
     unscrolled box ends, over the rows (user's screenshot: "Start the
     story over" under them). So they're lowered by however much the
     panel overflows, to the strip at the end of its content. */
  /* Only while it's open: reading its heights makes the browser lay the
     whole page out there and then, and this runs after every render (a
     roll's landing and the computer's turn re-render several times; on a
     slow phone that was the biggest single stall of a move). Closed, its
     switches aren't seen; it's measured again as it opens. */
  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el || dockView !== "panel") return;
    /* Measured with the strip where it rests. Lowered by an earlier
       overflow (the taller setup's, before Begin), it reached past the
       panel's end itself, counted as overflow, and stayed that much too
       low, the sides' names on the panel's edge (user's screenshot, the
       store on a phone: "Boundary / border margin issue"). */
    if (el.style.getPropertyValue("--ec-dock-overflow") !== "0px") el.style.setProperty("--ec-dock-overflow", "0px");
    const over = Math.max(0, el.scrollHeight - el.clientHeight);
    const v = `${over}px`;
    if (el.style.getPropertyValue("--ec-dock-overflow") !== v) el.style.setProperty("--ec-dock-overflow", v);
  });

  function handleTitleClick() {
    // (Not in the story: Nova's page turns it off till the story's over,
    // titleInfo; user, of the summons: "remove the info button or disable
    // it on the story".)
    if (titleInfo) {
      setInfoBtnVisible(true);
      // Re-clicking the title while the button is already showing just
      // restarts its 4-second clock, rather than letting an earlier timer
      // hide it out from under a still-fresh reveal.
      if (infoBtnTimerRef.current) clearTimeout(infoBtnTimerRef.current);
      infoBtnTimerRef.current = setTimeout(() => setInfoBtnVisible(false), 4000);
    }
    // Futuris's hidden SINGULARITY trigger: five masthead taps reveal the
    // invite (see useSetupExtras/handleMastheadTap in themes/futuris.js).
    // A no-op in Standard (no useSetupExtras -> setupExtras null), and
    // it coexists with the Info easter egg above — both react per tap.
    if (setupExtras && setupExtras.handleMastheadTap) setupExtras.handleMastheadTap();
  }

  // The masthead's click handler is bound NATIVELY (below) rather than as
  // a React onClick prop: Futuris splits "EL CABEZA" into per-letter <span>s
  // created imperatively (splitTitleIntoLetters), which are NOT in React's
  // fiber tree — so a React onClick on the title span never fires for a
  // click that lands on a letter (only on the bare spaces/padding). A
  // plain DOM listener on the title element catches native bubbling from
  // those letters just fine, which is what makes both the Info easter egg
  // and the five-tap Singularity reveal work no matter where on the word
  // the click actually lands.
  const handleTitleClickRef = useRef(handleTitleClick);
  handleTitleClickRef.current = handleTitleClick;
  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    const onClick = () => handleTitleClickRef.current();
    el.addEventListener("click", onClick);
    return () => el.removeEventListener("click", onClick);
  }, []);

  /* The choir (playMenu) and its closing tail (fadeOutMenu) belong to
     the ABOUT tab alone: the choir sounds when the rules open on ABOUT or
     the player switches to it, the tail when they close from ABOUT, and
     leaving ABOUT for another tab silences the choir (stopMenu). Every
     other open, close and tab change has its own small earcon instead
     (playRulesOpen / playRulesClose / playRulesTab — see themes/futuris.js).
     infoTabRef mirrors infoTab for the close cleanup, which runs after
     the state has moved on. */
  const infoTabRef = useRef(infoTab);
  infoTabRef.current = infoTab;
  // ABOUT always opens at its top (user), however far down it was left,
  // whether the panel opens on it or a tab switches to it.
  const infoBodyRef = useRef(null);
  useLayoutEffect(() => {
    if (showInfoOverlay && infoTab === "about" && infoBodyRef.current) infoBodyRef.current.scrollTop = 0;
  }, [showInfoOverlay, infoTab]);
  // ...and when it's asked for while it's already the tab showing (no
  // state changes then, so the effect above doesn't run).
  const aboutToTop = () => requestAnimationFrame(() => { if (infoBodyRef.current && infoTabRef.current === "about") infoBodyRef.current.scrollTop = 0; });
  // A theme can leave tabs out (theme.rulesTabsHidden: the store and the
  // den have no "This game"); a call for one opens the Quick card instead.
  const hiddenRulesTabs = theme.rulesTabsHidden || [];
  const shownTab = (tab) => (hiddenRulesTabs.includes(tab) ? "quick" : tab);
  function openRulesAt(tab, focus = null) {
    tab = shownTab(tab);
    setInfoTab(tab);
    setRulesFocus(focus);
    setShowInfoOverlay(true);
    if (tab === "about") { audioRef.current.playMenu(); aboutToTop(); }
    else audioRef.current.playRulesOpen();
  }
  function switchRulesTab(tab, focus = null) {
    tab = shownTab(tab);
    const from = infoTabRef.current;
    if (tab !== from) {
      if (tab === "about") audioRef.current.playMenu();
      else {
        if (from === "about") audioRef.current.stopMenu();
        audioRef.current.playRulesTab(Math.max(0, RULES_TABS.findIndex((t) => t.key === tab)));
      }
    }
    setInfoTab(tab);
    setRulesFocus(focus);
    if (tab === "about") aboutToTop();
  }

  function handleInfoButtonClick() {
    if (infoBtnTimerRef.current) clearTimeout(infoBtnTimerRef.current);
    setInfoBtnVisible(false);
    setShowInfoOverlay(true);
    // Fired synchronously from the real click, not from the effect
    // below reacting to showInfoOverlay flipping true — some browsers
    // only actually resume/build an AudioContext when that happens
    // inside the original user-gesture call stack, and a React effect
    // runs one tick later, outside it. That gap is almost certainly
    // why this "seems to fail more than works": most calls simply
    // landed silently on a still-suspended context. It opens on the tab
    // last shown, so the choir only when that's ABOUT.
    if (infoTabRef.current === "about") { audioRef.current.playMenu(); aboutToTop(); }
    else audioRef.current.playRulesOpen();
  }

  useEffect(() => {
    return () => {
      if (infoBtnTimerRef.current) clearTimeout(infoBtnTimerRef.current);
    };
  }, []);

  // Any part of the page (the corner menu, the sphere, the unused-points
  // note) opens a rules card through this one event (see RulesCards.jsx).
  useEffect(() => {
    const onOpen = (e) => {
      const d = (e && e.detail) || {};
      openRulesAt(d.tab || "quick", d.focus || null);
    };
    window.addEventListener(OPEN_RULES_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_RULES_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!showInfoOverlay) return;
    const onKey = (e) => {
      if (e.key === "Escape") setShowInfoOverlay(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showInfoOverlay]);

  // fadeOutMenu fires exactly once per close, regardless of which of
  // the two ways the Info overlay gets closed (Escape, backdrop
  // click) or whether the component unmounts while it's open — this
  // cleanup covers all three. playMenu itself now fires directly from
  // handleInfoButtonClick's own click handler, not from here reacting
  // to showInfoOverlay flipping true (see the comment there for why).
  useEffect(() => {
    if (!showInfoOverlay) return;
    return () => {
      if (infoTabRef.current === "about") audioRef.current.fadeOutMenu();
      else audioRef.current.playRulesClose();
    };
  }, [showInfoOverlay]);

  /* Escape dismisses whichever post-game overlay is currently showing —
     the placard, or the RETAIN/RECONFIGURE dialog it can hand off to
     (see handleNewGameClick) — treating the two as the one conceptual
     overlay the board's own tap-to-reopen handler does. */
  // Focus: the theme draws it; F toggles, Escape leaves (when no card is
  // open over the board, whose own Escape comes first); the theme's own
  // way in (the den's lamps) sends FOCUS_EVENT ({ on } or a toggle).
  useEffect(() => {
    if (ambientRef.current && ambientRef.current.setFocus) ambientRef.current.setFocus(focusMode);
    // Focus is on the game (user: the camera goes to the board as if
    // you're about to play): the lights going down bring the camera in to
    // the current player's view, as its button does.
    if (focusMode) recenterView();
    // The page's own furniture (the masthead) can go down with the lights.
    document.documentElement.classList.toggle("ec-lights-down", focusMode);
    return () => document.documentElement.classList.remove("ec-lights-down");
  }, [focusMode]);
  const focusKeysRef = useRef({});
  focusKeysRef.current = { focusable, focusMode, overlay: showInfoOverlay || showVictoryPlacard || showNewGameChoice };
  useEffect(() => {
    const onEvent = (e) => {
      if (!focusKeysRef.current.focusable) return;
      const d = (e && e.detail) || {};
      setFocusMode((v) => (typeof d.on === "boolean" ? d.on : !v));
    };
    const onKey = (e) => {
      const k = focusKeysRef.current;
      if (!k.focusable || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if ((e.key === "f" || e.key === "F") && !e.repeat) setFocusMode((v) => !v);
      else if (e.key === "Escape" && k.focusMode && !k.overlay) setFocusMode(false);
    };
    window.addEventListener(FOCUS_EVENT, onEvent);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener(FOCUS_EVENT, onEvent); window.removeEventListener("keydown", onKey); };
  }, []);

  useEffect(() => {
    if (!showVictoryPlacard && !showNewGameChoice) return;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setShowVictoryPlacard(false);
      setShowNewGameChoice(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showVictoryPlacard, showNewGameChoice]);

  function selectOpponent(value) {
    // (Human or the computer picked while online: the line's left.)
    if (onlineRef.current) leaveOnline();
    setAiPlayer(value);
    setGameArmed(false); // switching opponent type always re-requires Begin Game, Human included
  }

  /* ---- Online play (chassis/online.js, server/relay.js) ----
     The host opens a room on the relay and gets a six-letter code; the
     other player joins with it, or with the link that carries it
     (?join=CODE). The host's setup (rules, board, holes, missing squares,
     the pieces as set out, who opens; the host plays the opening side)
     goes over at Begin, and the other player's board begins on it. Each
     side's finished turn goes down the line as its piece-tagged steps,
     numbered; the relay keeps them, so a line that drops is resumed from
     where it was (and a reload, or Nova's change of world, picks the game
     up again: the session's kept in sessionStorage). Nobody judges a
     move but the same rules on both boards. */
  function onlineSetupPacket() {
    const b = getBoardDimensions();
    return {
      board: { rows: b.rows, cols: b.cols },
      laws: { ...ACTIVE_LAWS },
      holes: JSON.parse(JSON.stringify(BLACK_HOLES)),
      missing: JSON.parse(JSON.stringify(MISSING_SQUARES)),
      pieces: pieces.map((p) => ({ ...p })),
      opener: humanStartSide,
      hostSide: humanStartSide,
    };
  }
  function onlineSend(msg) { const c = onlineClientRef.current; return !!(c && c.send(msg)); }
  function sendOnlineTurn(steps) {
    onlineTurnRef.current += 1;
    onlineSend({ t: "turn", n: onlineTurnRef.current, steps: steps.map((st) => ({ pieceId: st.pieceId, dir: st.dir })) });
  }
  // A turn that ends the game (a crush, the goal) is recorded without
  // endTurn: the same send, from there, if it's yours and not one played
  // from the line.
  function sendOnlineTurnIfMine(steps) {
    const driven = onlineDrivenRef.current;
    onlineDrivenRef.current = false;
    const o = onlineRef.current;
    if (o && !driven && currentPlayer === o.mySide) sendOnlineTurn(steps);
  }
  // The host's setup put in place here (the engine's module state and the
  // chassis's own): a guest's board, before and at Begin.
  function applyOnlineSetup(g) {
    if (!g || typeof g !== "object") return;
    if (g.board && g.board.rows && g.board.cols) applyBoardResize(g.board.rows, g.board.cols);
    if (g.laws && typeof g.laws === "object") setActiveLaws({ ...VANILLA_LAWS, ...g.laws });
    if (Array.isArray(g.holes)) { setActiveBlackHoles(g.holes); setBlackHoles(g.holes); }
    if (Array.isArray(g.missing)) { setActiveMissingSquares(g.missing); setMissingSquares(g.missing); }
    if (Array.isArray(g.pieces) && g.pieces.length) setPieces(g.pieces.map((p) => ({ ...p })));
    if (g.opener === "dark" || g.opener === "light") { setCurrentPlayer(g.opener); setHumanStartSide(g.opener); }
  }
  // Turns from the relay, queued for the AI turn effect to play (each
  // numbered on from the last one here; a repeat is dropped).
  function queueOnlineTurns(list, sideOf) {
    let added = 0;
    (list || []).forEach((rec) => {
      if (!rec || rec.n !== onlineTurnRef.current + 1 || !Array.isArray(rec.steps) || !rec.steps.length) return;
      onlineTurnRef.current = rec.n;
      onlineQueueRef.current.push({ n: rec.n, steps: rec.steps, side: sideOf(rec) });
      added++;
    });
    if (added) setOnlineTick((t) => t + 1);
  }
  const onlineSideOf = (by, g, o) => {
    const hostSide = (g && g.hostSide) || (o && (o.role === "host" ? o.mySide : o.theirSide)) || "dark";
    return by === "host" ? hostSide : otherSide(hostSide);
  };
  // The host's Begin, arrived: this board set up as the host's and begun
  // (a finished game here is cleared first).
  function onlineBegin(g) {
    if (!awaitingBeginRef.current || statusRef.current !== "playing") resetGame(false);
    applyOnlineSetup(g);
    onlineQueueRef.current = [];
    onlineTurnRef.current = 0;
    onlineDrivenRef.current = false;
    setOnline((o) => (o ? { ...o, status: "playing", game: g || o.game } : o));
    setTimeout(() => { if (triggerBeginGameRef.current) triggerBeginGameRef.current(); }, 80);
  }
  function onOnlineMessage(m) {
    const o = onlineRef.current;
    switch (m.t) {
      case "hosted": {
        const st = { role: "host", code: m.code, mySide: humanStartSide, theirSide: otherSide(humanStartSide), status: "waiting", peer: false, link: "up", error: "" };
        setOnline(st);
        keepOnlineSession({ code: st.code, role: "host", mySide: st.mySide, theirSide: st.theirSide });
        break;
      }
      case "joined":
      case "resumed": {
        const g = m.game || null;
        const role = m.role || (o && o.role) || "guest";
        const hostSide = (g && g.hostSide) || (o && (role === "host" ? o.mySide : o.theirSide)) || "dark";
        const mySide = role === "host" ? hostSide : otherSide(hostSide);
        const st = { role, code: m.code, mySide, theirSide: otherSide(mySide), status: m.begun ? "playing" : "waiting", peer: !!m.peer, link: "up", error: "", game: g };
        setOnline(st);
        keepOnlineSession({ code: st.code, role, mySide, theirSide: st.theirSide });
        if (role === "guest") { setGate(null); setShowOpponentPicker(false); setOnlineView("join"); }
        else { setShowOpponentPicker(false); setOnlineView("host"); }
        if (role === "guest" && !m.begun) applyOnlineSetup(g);
        if (m.begun && awaitingBeginRef.current) onlineBegin(g);
        if (m.begun) queueOnlineTurns(m.turns, (rec) => onlineSideOf(rec.by, g, st));
        break;
      }
      case "setup": {
        if (!o || o.role !== "guest" || !awaitingBeginRef.current) break;
        const g = m.game || null;
        applyOnlineSetup(g);
        const hostSide = (g && g.hostSide) || o.theirSide;
        setOnline((x) => (x ? { ...x, game: g, mySide: otherSide(hostSide), theirSide: hostSide } : x));
        break;
      }
      case "begin": if (o && o.role === "guest") onlineBegin(m.game || null); break;
      case "turn": if (o) queueOnlineTurns([{ n: m.n, steps: m.steps }], () => o.theirSide); break;
      case "peer": {
        setOnline((x) => (x ? { ...x, peer: !!m.present, status: m.left ? "gone" : x.status } : x));
        // The other player left mid-game: the game ends here, as End game does.
        if (m.left) { keepOnlineSession(null); if (!awaitingBeginRef.current && statusRef.current === "playing") handleEndActiveGame(); }
        break;
      }
      case "error": {
        if (m.code === "turn-order") { onlineSend({ t: "resume", code: o && o.code, role: o && o.role, since: onlineTurnRef.current }); break; }
        setOnline((x) => ({ ...(x || { role: "guest" }), status: "error", error: m.message || "Something went wrong." }));
        if (m.code === "no-room" || m.code === "taken" || m.code === "full") {
          const c = onlineClientRef.current; if (c) c.close(); onlineClientRef.current = null;
          keepOnlineSession(null);
        }
        break;
      }
      default: break;
    }
  }
  onlineHandlerRef.current = onOnlineMessage;
  function onlineConnect(first) {
    const url = relayUrl();
    if (!url) { setOnline((x) => ({ ...(x || { role: "guest" }), status: "error", error: "The online server isn\u2019t set up yet." })); return; }
    if (onlineClientRef.current) onlineClientRef.current.close();
    const client = createRelayClient(url, {
      onOpen: (again) => {
        setOnline((x) => (x ? { ...x, link: "up" } : x));
        if (!again) { first(client); return; }
        const cur = onlineRef.current;
        if (cur && cur.code) client.send({ t: "resume", code: cur.code, role: cur.role, since: onlineTurnRef.current });
      },
      onMessage: (msg) => { if (onlineHandlerRef.current) onlineHandlerRef.current(msg); },
      onClose: () => setOnline((x) => (x ? { ...x, link: "down" } : x)),
    });
    onlineClientRef.current = client;
  }
  function hostOnline() {
    if (aiPlayer !== null) { setAiPlayer(null); setGameArmed(false); }
    setOnline({ role: "host", code: "", mySide: humanStartSide, theirSide: otherSide(humanStartSide), status: "connecting", peer: false, link: "down", error: "" });
    setOnlineView("host");
    setShowOpponentPicker(false);
    onlineConnect((c) => c.send({ t: "host", game: onlineSetupPacket() }));
  }
  function joinOnline(raw) {
    const code = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    setOnlineView("join");
    setShowOpponentPicker(false);
    if (code.length !== 6) { setOnline((x) => ({ ...(x || { role: "guest" }), status: "error", error: "A game code is six letters, like KQ7M3H." })); return; }
    if (aiPlayer !== null) { setAiPlayer(null); setGameArmed(false); }
    setOnline({ role: "guest", code, mySide: "light", theirSide: "dark", status: "connecting", peer: false, link: "down", error: "" });
    onlineConnect((c) => c.send({ t: "join", code }));
  }
  // The game this tab was in (a reload, a change of world): picked up again.
  function resumeOnline(saved) {
    setOnline({ ...saved, status: "connecting", peer: false, link: "down", error: "" });
    setShowOpponentPicker(false);
    setOnlineView(saved.role === "host" ? "host" : "join");
    onlineConnect((c) => c.send({ t: "resume", code: saved.code, role: saved.role, since: 0 }));
  }
  function leaveOnline() {
    const c = onlineClientRef.current;
    if (c) { c.send({ t: "leave" }); c.close(); }
    onlineClientRef.current = null;
    onlineQueueRef.current = [];
    onlineTurnRef.current = 0;
    onlineDrivenRef.current = false;
    keepOnlineSession(null);
    setOnline(null);
    setOnlineView(null);
    setJoinCodeText("");
    if (awaitingBeginRef.current) setShowOpponentPicker(true);
  }
  // Hosting, the opening side swapped (the status pill, the Human button):
  // you play it, the other player the other; they're told.
  useEffect(() => {
    const o = onlineRef.current;
    if (!o || o.role !== "host" || !awaitingBegin) return;
    if (o.mySide !== humanStartSide) {
      setOnline({ ...o, mySide: humanStartSide, theirSide: otherSide(humanStartSide) });
      keepOnlineSession({ code: o.code, role: "host", mySide: humanStartSide, theirSide: otherSide(humanStartSide) });
    }
    onlineSend({ t: "setup", game: onlineSetupPacket() });
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [humanStartSide]);
  // A link with a code, or the game this tab was in: joined, or resumed, at mount.
  useEffect(() => {
    const code = JOIN_PARAM;
    JOIN_PARAM = null;
    if (code) { joinOnline(code); return; }
    const saved = savedOnlineSession();
    if (saved) resumeOnline(saved);
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, []);
  // (This chassis unmounting, as Nova changes world: the line's closed; the
  // next one resumes the game from the session kept.)
  useEffect(() => () => { const c = onlineClientRef.current; if (c) c.close(); onlineClientRef.current = null; }, []);
  if (typeof window !== "undefined" && window.__EC_TEST_HOOKS__) {
    window.__EC_TEST_ONLINE__ = () => (online ? { ...online, queued: onlineQueueRef.current.length, turns: onlineTurnRef.current, link: onlineClientRef.current ? onlineClientRef.current.state() : "none" } : null);
  }

  /* The real Begin Game action, hoisted out of the button below so a
     theme-owned trigger (Futuris's Singularity summary menu) can fire the
     exact same game-start path as the dock's own button rather than a
     re-implementation that could drift from it. */
  // The board size the app booted at — restored on New Game so a resized
  // Singularity game doesn't leave every later game stuck at that size.
  const bootBoardRef = useRef(getBoardDimensions());

  /* Applies a TOPOLOGIES board-size choice for real (SINGULARITY_DESIGN.md
     Part 2). Only the 3D plate is size-specific; every other value (piece
     placement, picking math, camera fit) reads the live engine bindings,
     so setBoardDimensions + a plate rebuild + a camera refit is the whole
     job. Called only while still awaiting Begin (from
     finalizeSingularityBegin, before the roster/holes are placed, and
     from handleReset), so the board is hidden behind the sphere / not yet
     shown and the setup-framing effect is live to catch the refit. */
  // A hoisted function (not useCallback) so useSetupExtras above can
  // receive it — it's referenced there, earlier in the component body.
  function applyBoardResize(rows, cols) {
    const before = getBoardDimensions();
    const after = setBoardDimensions(rows, cols);
    // Test-only hook (see __EC_TEST_SINGULARITY__) — the live board size
    // isn't otherwise observable from the page after a mid-session resize.
    if (typeof window !== "undefined") window.__EC_TEST_BOARD__ = { rows: after.rows, cols: after.cols };
    if (after.rows === before.rows && after.cols === before.cols) return after;
    if (three.current && three.current.resizeBoardPlate) three.current.resizeBoardPlate();
    // The setup-framing effect refits on a window 'resize' — re-fit the
    // camera to the new plate without reaching into that effect's closure.
    if (typeof window !== "undefined") window.dispatchEvent(new Event("resize"));
    return after;
  }

  const triggerBeginGameRef = useRef(null);
  triggerBeginGameRef.current = triggerBeginGame;
  function triggerBeginGame() {
    // Online: the host's Begin sends the game as it stands (rules, board,
    // holes, pieces as set out, who opens); the other player's board
    // begins on it.
    const o = onlineRef.current;
    if (o && o.role === "host") {
      onlineQueueRef.current = [];
      onlineTurnRef.current = 0;
      onlineDrivenRef.current = false;
      onlineSend({ t: "begin", game: onlineSetupPacket() });
      setOnline({ ...o, status: "playing" });
    }
    audioRef.current.beginGameFadeIn();
    audioRef.current.playPowerOn();
    ambientRef.current && ambientRef.current.armOnBegin();
    setGameArmed(true);
    // A new player's first game against the computer, where the world
    // offers it: walked through (tourStep).
    if (tourOfferRef.current && aiPlayer && !onlineRef.current && !replaying && !log.length) {
      tourSawMineRef.current = false;
      tourFoeBeforeRef.current = null;
      tourCamRef.current = null;
      // (First the question, words or pictures, unless a link said:
      // FirstGameTour.jsx TOUR_CHOOSE.)
      setTourStep(tourChoiceGiven() ? "welcome" : TOUR_CHOOSE);
    }
    // Captures BOTH views' fixed baselines for the game that's about to
    // start, before actually applying one of them — see
    // captureViewBaselines' own comment for why this has to be eager.
    // Every game now opens in Top-Down View rather than Current Player
    // View, per feedback.
    captureViewBaselines();
    topDownView();
  }

  /* ---- Place pieces manually (user: "a toggle(?) / way to manually place
     pieces before the start of a match"; engine/placement.js has the
     rules, chassis/set-out.js the bench, the board's marks and what's
     kept). The setup's Starting position, Standard or Manual, and
     Anywhere in my half, are kept between games. With Manual, Begin (the
     dock's, the phone's, a world's own menus') sets out first: the dock
     and the title step aside, a banner takes the top, the camera tips
     over the board from your side, and your pieces can be dragged, or
     tapped and then a dot; one set on another of yours swaps into the
     squares it left if it fits there, or the other waits on the bench.
     The other side mirrors yours throughout (the computer always; two
     players too, the user's pick). The banner's Begin checks nothing's
     on the bench and no Cabeza can be crushed on the first move, keeps
     the set-out for Same as last time, and begins as Begin always has. */
  // (startByHand and ownHalf, and their toggles, are declared above the
  // theme's setupExtras, which hands them to a world's own menus.)
  // The set-out under way, or null: { so (engine/placement.js's), start
  // (as it began: Standard), hist (Undo), chosen (an id), note (the
  // banner's: { kind, ... }), danger (ids ringed in red), before (the
  // board before it began) and cam (the camera then: Back) }.
  const [setOut, setSetOut] = useState(null);
  const setOutRef = useRef(null);
  setOutRef.current = setOut;
  /* The game's name wherever it heads something, by the rules it's played
     with (user, the masthead's badge ringed: "If it's standard rules, it
     should say El Cabeza. If there are *any* non-standard rules or pieces
     being used, then it should say Cabeza Nova."; themes/presets.js
     gameTitle): the masthead, the rules card, the phone's menu, Plano's
     corner card. (Setting out by hand, a piece waiting off the board is
     still in the game: the pieces as they were before.) */
  const gameName = gameTitle(setupNowRef.current(setOut ? setOut.before : startPieces));
  rulesNow.title = gameName;
  // (The badge measured again beside the corner menu's tab: mastheadFit.)
  useLayoutEffect(() => { if (mastheadCheckRef.current) mastheadCheckRef.current(); }, [gameName, mastheadTwo]);

  /* The menu lab (?menulab; user: "Create 10 versions fully functional in
     a lab outside of the chat"): loaded when asked for, it takes the
     piece's tap before a game (triggerDockBounce) and presses the panel's
     own buttons; More opens the panel. Told when it can: before a game,
     the piece showing, nothing being set out. */
  const menuLabStateRef = useRef(null);
  const menuLabGameRef = useRef({});
  menuLabGameRef.current = { ai: aiPlayer, you: youSide, level: aiDifficulty };
  // What the lab and Rings are lent: the panel they read and press, the
  // piece they move, and the rest.
  const dockMenuHost = () => ({
    panel: () => cardRef.current,
    piece: () => dockPieceMountRef.current,
    openPanel: () => setDockView("panel"),
    shift: setDockShift,
    // (where the piece waits before a game: its foot 8 px up, 220 tall)
    home: () => ({ x: window.innerWidth / 2, y: window.innerHeight - 8 - 110 }),
    ai: () => menuLabGameRef.current.ai,
    // Who's who, for Rings in play: your side (null: two players here),
    // the computer's level in words, a side's name with its colour
    // ("Photon (dark)") where the name doesn't say it.
    you: () => menuLabGameRef.current.you,
    level: () => { const k = menuLabGameRef.current.level; return k && AI_DIFFICULTY[k] ? t(AI_DIFFICULTY[k].label) : ""; },
    sideLabel: (side) => (SIDE_NAMES.hint && SIDE_NAMES.hint[side] ? sideLabel(SIDE_NAMES, side) : t(sideName(side))),
    online: () => !!onlineRef.current,
    markSeen: () => setDockCallSeen(true),
    sideName: (side) => sideName(side),
    // A world's own settings, for Rings in every phase (theme.dockSettings;
    // none now: Cromo's board surface was one, till it was Shungite only).
    worldSettings: (phase) => (theme.dockSettings ? theme.dockSettings({ phase, audio: audioRef.current }) : null),
    // Leave game, where the page has a title screen to go to (Nova's:
    // apps/unified.jsx keeps the game and goes there). Null elsewhere.
    leave: onLeave ? () => onLeave() : null,
    colors: { paper: COLORS.cream, ink: COLORS.charcoal, line: COLORS.slateSoft },
    sounds: { open: () => audioRef.current.playDockOpen(), close: () => audioRef.current.playDockClose() },
  });
  // The slide-arrow lab (?arrowlab, arrow-lab.js), once loaded.
  const arrowLabRef = useRef(null);
  useEffect(() => {
    if (!arrowLabWanted()) return undefined;
    let gone = false;
    import("./arrow-lab.js").then(({ installArrowLab }) => {
      if (gone) return;
      arrowLabRef.current = installArrowLab({ three: () => three.current });
    }).catch(() => { /* (no lab: the game's own arrow) */ });
    return () => {
      gone = true;
      if (arrowLabRef.current) arrowLabRef.current.dispose();
      arrowLabRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!menuLabWanted()) return undefined;
    let gone = false;
    import("./menu-lab.js").then(({ installMenuLab }) => {
      if (gone) return;
      const lab = installMenuLab(dockMenuHost());
      menuLabRef.current = lab;
      if (menuLabStateRef.current) lab.update(menuLabStateRef.current);
    }).catch(() => { /* (no lab: the dock as ever) */ });
    return () => {
      gone = true;
      if (menuLabRef.current) menuLabRef.current.dispose();
      menuLabRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* The dock's menu (user, of the lab's five turning fans: "I like rings",
     then "Replace the dock everywhere"): Rings (menu-fan.js), out round
     the piece in place of the panel, in every world, before a game, in
     play (the corner piece) and after one; it reads and presses the
     panel's own buttons, so the panel stays (out of sight) as the one
     place the game's settings live, and opens itself only for Online's
     own page. Its own chunk, fetched as the page starts. ringsOpen: for
     the first-game tour's menu cards. Now Calm Rings (user, of the six
     ways to streamline it: "A, with B in play. Make all appropriate
     recommended changes that the research indicates."): a few wedges in
     fixed places and More for all of it, in play a quarter fan from the
     corner piece; Rings itself in the lab (?menulab=4.2). */
  const ringsStateRef = useRef(null);
  const [ringsOpen, setRingsOpen] = useState(false);
  useEffect(() => {
    let gone = false;
    ringsLoadRef.current = import("./menu-fan.js").then((m) => {
      if (gone) return;
      const r = m.fanMenu({ ...dockMenuHost(), onOpen: (open) => { if (open) lastMenuRef.current = "rings"; setRingsOpen(open); } }, { testid: "dock-menu" });
      ringsRef.current = { ...r, toggle: () => r.toggle(m.CALM), open: () => r.open(m.CALM) };
      const st = ringsStateRef.current;
      if (st) {
        r.update(st);
        if (ringsAgainRef.current && st.ready) { ringsAgainRef.current = false; r.open(m.CALM); }
      }
    }).catch(() => { /* (none: the panel as ever) */ });
    return () => {
      gone = true;
      if (ringsRef.current) ringsRef.current.dispose();
      ringsRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // (ready: the piece showing, the panel not open, nothing being set out,
  // no replay (and for the lab, no tour); the phase: before a game, in
  // play, after one. Rings asked back for (ringsAgainRef: set out undone,
  // back from the bar to the tour's menu cards) opens once it may.)
  useEffect(() => {
    const phase = awaitingBegin ? "setup" : isPlaying ? "play" : "over";
    const s = { ready: dockView !== "panel" && !setOut && !shell && !tourStep && !replaying, shell, phase };
    menuLabStateRef.current = s;
    if (menuLabRef.current) menuLabRef.current.update(s);
    const r = { ready: dockView !== "panel" && !setOut && !shell && !replaying, shell, phase };
    ringsStateRef.current = r;
    if (ringsRef.current) {
      ringsRef.current.update(r);
      if (ringsAgainRef.current && r.ready && !ringsRef.current.isOpen()) { ringsAgainRef.current = false; ringsRef.current.open(); }
    }
  }, [awaitingBegin, isPlaying, dockView, setOut, shell, tourStep, replaying]);
  const commitSetOut = (next) => { setOutRef.current = next; setSetOut(next); };
  // A press on a piece while setting out (its drag, or its tap), and
  // where a drag or the arrow keys would set the chosen piece.
  const setOutDragRef = useRef(null);
  const [setOutAim, setSetOutAim] = useState(null);
  const setOutAimRef = useRef(null);
  setOutAimRef.current = setOutAim;
  const setOutBannerRef = useRef(null);
  const setOutBarRef = useRef(null);
  // The bench's pieces, built as the world builds its own: by id.
  const benchCacheRef = useRef(new Map());
  // Begin with Manual: set out first, once the board a world's menu has
  // just set up is the board (its setPieces comes in the same moment).
  const [setOutPending, setSetOutPending] = useState(false);
  function beginOrSetOut() {
    if (onlineRef.current && onlineRef.current.role === "guest") return; // (the host begins)
    if (startsByHand && awaitingBegin && !setOutRef.current) setSetOutPending(true);
    else triggerBeginGame();
  }
  useEffect(() => {
    if (!setOutPending) return;
    setSetOutPending(false);
    if (awaitingBegin && !setOutRef.current) enterSetOut();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setOutPending]);
  // (A game begun some other way, or New Game: no set-out.)
  useEffect(() => {
    if (!awaitingBegin && setOutRef.current) { releaseSetOutDrag(); commitSetOut(null); setSetOutAim(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awaitingBegin]);
  // New Game going straight on (beginNextRef): the fresh board set up, a
  // frame on, Begin, as its button would; the dock kept in its corner.
  useEffect(() => {
    if (!awaitingBegin || !beginNextRef.current) return undefined;
    const id = requestAnimationFrame(() => {
      if (!beginNextRef.current) return;
      beginNextRef.current = false;
      if (!awaitingBeginRef.current || setOutRef.current) return;
      if (!startByHand) skipArmedDockRef.current = true;
      beginOrSetOut();
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awaitingBegin]);

  // Anywhere in my half, as a switch (the setup's, and the banner's).
  const halfSwitch = (testid, on, onToggle, short = false) => (
    <button
      className="ec-btn"
      role="switch"
      aria-checked={on}
      data-testid={testid}
      title="Anywhere in my half: your pieces can go anywhere up to the middle of the board, not just your back three rows"
      onClick={(e) => { showToggleHint(e, on ? "Anywhere in my half: off. Your pieces go in your back three rows." : "Anywhere in my half: on. Your pieces can go anywhere up to the middle of the board."); onToggle(); }}
      style={{ ...dockLinkStyle(), display: "inline-flex", alignItems: "center", gap: 7, textDecoration: "none", whiteSpace: "nowrap", flexShrink: 0 }}
    >
      {short ? "My half" : "Anywhere in my half"}
      <span aria-hidden="true" style={{ width: 24, height: 14, borderRadius: 8, boxSizing: "border-box", position: "relative", flexShrink: 0, border: "1.5px solid currentColor", opacity: on ? 1 : 0.55, transition: "opacity 180ms ease" }}>
        <span style={{ position: "absolute", top: 1.5, left: on ? 11.5 : 1.5, width: 8, height: 8, borderRadius: "50%", background: "currentColor", transition: "left 180ms ease" }} />
      </span>
    </button>
  );
  // The dock's Starting position row (the mock-ups' setup): Standard, or
  // Manual; with Manual, Anywhere in my half beside it.
  const startRow = (
    <div data-dock-role="start" {...firstLock} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: "6px 8px", marginTop: 8 }}>
      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", color: COLORS.slate, marginRight: 2, flexShrink: 0 }}>
        Start
      </span>
      {[{ v: false, label: "Standard", title: "The pieces start where the set puts them" }, { v: true, label: "Manual", title: "Place your pieces yourself before the game; the other side mirrors yours" }].map((o) => (
        <button
          key={o.label}
          className="ec-btn"
          data-testid={o.v ? "start-by-hand" : "start-standard"}
          aria-pressed={startByHand === o.v}
          disabled={firstLook}
          title={o.title}
          onClick={() => toggleStartByHand(o.v)}
          style={{ ...toggleButtonStyle(startByHand === o.v), padding: "6px 9px", letterSpacing: "0.06em", flexShrink: 0, cursor: "pointer" }}
        >
          {o.label}
        </button>
      ))}
      {startByHand && halfSwitch("set-out-half-setup", ownHalf, toggleOwnHalf)}
    </div>
  );

  // Who sets out: you, against the computer; with two players, the side
  // to move first (the near side), and the other mirrors it.
  const setOutSideNow = () => (aiPlayer ? setOutOther(aiPlayer) : currentPlayer);
  function enterSetOut() {
    const side = setOutSideNow();
    const so = startSetOut(pieces, side, ownHalf);
    const c = cam.current;
    commitSetOut({ so, start: so, hist: [], chosen: null, note: null, danger: null, before: pieces, cam: { theta: c.theta, phi: c.phi, radius: c.radius, target: c.target.clone(), dollhouse: !!c.dollhouse, placed: !!c.placed } });
    setPieces((prev) => keepSame(prev, so.pieces));
    setSetOutAim(null);
    setDockView("piece");
    try { audioRef.current.playSelect(); } catch (e) { /* audio not started */ }
    // (Framed once the banner's on the page.)
    requestAnimationFrame(() => requestAnimationFrame(() => frameSetOut(side)));
  }
  // Back to the setup: the board, the camera and the menu as they were.
  function cancelSetOut() {
    const s = setOutRef.current;
    if (!s) return;
    releaseSetOutDrag();
    commitSetOut(null);
    setSetOutAim(null);
    setPieces(s.before);
    const c = cam.current, v = s.cam;
    c.theta = v.theta; c.phi = v.phi; c.radius = v.radius; c.dollhouse = v.dollhouse;
    glideCamera();
    c.target.copy(v.target);
    // (The setup's own fit may take the camera on a resize again.)
    c.placed = v.placed;
    if (!shell) reopenDockMenu();
  }
  // One step of setting out: the board follows; Undo takes it back.
  function stepSetOut(next, extra = {}) {
    const s = setOutRef.current;
    if (!s || !next) return false;
    commitSetOut({ ...s, so: next, hist: [...s.hist, s.so].slice(-80), chosen: null, note: null, danger: null, ...extra });
    setPieces((prev) => keepSame(prev, next.pieces));
    setSetOutAim(null);
    return true;
  }
  const setOutFind = (s, id) => (s && id ? s.so.pieces.find((p) => p.id === id) || s.so.bench.find((p) => p.id === id) || null : null);
  const setOutOnBench = (s, id) => !!(s && id && s.so.bench.some((p) => p.id === id));
  // (Every way round it can stand, not only the shuffle's: placement.js setOutPoses.)
  const turnsOf = (p) => turnsWhileSettingOut(p);
  const setOutCue = (name, p) => { try { const a = audioRef.current; if (a[name]) a[name](p ? cubeCount(p) : undefined); } catch (e) { /* audio not started */ } };
  // A piece set down: the world's knock as it lands (where the pieces are
  // wood the Cabeza only ever slides: its slide, or nothing).
  function setDownSound(p) {
    if (!p) return;
    const a = audioRef.current;
    try {
      if ((theme.woodPieces || theme.slidesGlide) && slidesOnly(p)) { if (a.playSlide) a.playSlide(cubeCount(p), SLIDE_MS); }
      else a.playLanding(cubeCount(p), contactArea(p));
    } catch (e) { /* audio not started */ }
  }
  /* `id` set at row, col (a drop, a dot, the keys): whatever of yours it
     lands on swaps into the squares it left if it fits, or goes to the
     bench; the banner says which. */
  function setOutDrop(id, row, col) {
    const s = setOutRef.current;
    const p = setOutFind(s, id);
    if (!s || !p) return false;
    if (!setOutOnBench(s, id) && p.row === row && p.col === col) { commitSetOut({ ...s, chosen: null }); return false; }
    const next = setOutPlace(s.so, id, row, col);
    if (!next) { setOutCue("playBlocked"); return false; }
    const benched = next.bench.filter((q) => !s.so.bench.some((b) => b.id === q.id));
    const swapped = next.pieces.filter((q) => q.owner === s.so.side && q.id !== id && s.so.pieces.some((o) => o.id === q.id && (o.row !== q.row || o.col !== q.col)));
    const note = benched.length ? { kind: "benched", ids: benched.map((q) => q.id) } : swapped.length ? { kind: "swapped", id, ids: swapped.map((q) => q.id) } : null;
    stepSetOut(next, { note });
    setDownSound({ ...p, row, col });
    return true;
  }
  function setOutChoose(id) {
    const s = setOutRef.current;
    const p = setOutFind(s, id);
    if (!s || !p) return;
    setOutCue("playSelect", p);
    commitSetOut({ ...s, chosen: id, note: null, danger: null });
    setSetOutAim(null);
  }
  function setOutLetGo() {
    const s = setOutRef.current;
    if (!s || !s.chosen) return;
    setOutCue("playDeselect", setOutFind(s, s.chosen));
    commitSetOut({ ...s, chosen: null });
    setSetOutAim(null);
  }
  // The chosen piece (on the board) turned to its next way round.
  function setOutTurnChosen() {
    const s = setOutRef.current;
    if (!s || !s.chosen) return;
    const next = setOutTurn(s.so, s.chosen);
    if (!next) { setOutCue("playBlocked"); return; }
    const benched = next.bench.filter((q) => !s.so.bench.some((b) => b.id === q.id));
    stepSetOut(next, { chosen: s.chosen, note: benched.length ? { kind: "benched", ids: benched.map((q) => q.id) } : { kind: "turned", id: s.chosen } });
    setDownSound(next.pieces.find((q) => q.id === s.chosen));
  }
  // A tap on a piece of yours: choose it; the chosen one again: turn it
  // (or let it go, if it has one way round); another, with one chosen:
  // the chosen one set on it.
  function setOutTapPiece(id) {
    const s = setOutRef.current;
    if (!s) return;
    if (!s.chosen) { setOutChoose(id); return; }
    if (s.chosen === id) {
      if (!setOutOnBench(s, id) && turnsOf(setOutFind(s, id))) setOutTurnChosen();
      else setOutLetGo();
      return;
    }
    const other = s.so.pieces.find((q) => q.id === id);
    const chosen = setOutFind(s, s.chosen);
    const a = other && chosen ? anchorOnto(s.so, chosen.id, chosen, other) : null;
    if (a) setOutDrop(chosen.id, a.row, a.col);
    else setOutChoose(id);
  }
  function setOutUndo() {
    const s = setOutRef.current;
    if (!s || !s.hist.length) return;
    const prev = s.hist[s.hist.length - 1];
    commitSetOut({ ...s, so: prev, hist: s.hist.slice(0, -1), chosen: null, note: null, danger: null });
    setPieces((p) => keepSame(p, prev.pieces));
    setSetOutAim(null);
    if (prev.half !== ownHalf) { setOwnHalf(prev.half); saveOwnHalf(prev.half); }
    setOutCue("playDeselect");
  }
  // Standard: everything back as it began.
  function setOutStandard() {
    const s = setOutRef.current;
    if (!s) return;
    stepSetOut(setOutSetHalf(s.start, s.so.half));
    setOutCue("playSelect");
  }
  // Put it back: the piece on the bench that's chosen, or else the last
  // one put there, back on the squares it last stood on, if they're free.
  const setOutBackable = (s) => {
    if (!s || !s.so.bench.length) return null;
    const order = setOutOnBench(s, s.chosen) ? [s.chosen] : s.so.bench.map((q) => q.id).reverse();
    for (const id of order) { const next = setOutPutBack(s.so, id); if (next) return { id, next }; }
    return null;
  };
  function setOutPutItBack() {
    const b = setOutBackable(setOutRef.current);
    if (!b) return;
    stepSetOut(b.next);
    setDownSound(b.next.pieces.find((q) => q.id === b.id));
  }
  // Same as last time: the set-out the last game began with, if it suits
  // this board and these pieces.
  const lastSetOut = React.useMemo(() => (setOut ? loadLastSetOut() : null), [!!setOut]);
  const setOutLastOk = !!(setOut && lastSetOut && setOutCanRestore(lastSetOut, setOut.so));
  function setOutSameAsLast() {
    const s = setOutRef.current;
    const next = s && lastSetOut ? setOutRestore(lastSetOut, s.so) : null;
    if (!next) { setOutCue("playBlocked"); return; }
    if (next.half !== ownHalf) { setOwnHalf(next.half); saveOwnHalf(next.half); }
    stepSetOut(next);
    setOutCue("playSelect");
  }
  function setOutToggleHalf() {
    const s = setOutRef.current;
    const on = !(s ? s.so.half : ownHalf);
    setOwnHalf(on); saveOwnHalf(on);
    if (s) {
      const next = setOutSetHalf(s.so, on);
      const benched = next.bench.filter((q) => !s.so.bench.some((b) => b.id === q.id));
      stepSetOut(next, { note: benched.length ? { kind: "benched", ids: benched.map((q) => q.id) } : null });
    }
  }
  // Begin, from the banner: nothing left on the bench, and no Cabeza the
  // other side could crush with its first turn (the shuffle's own test);
  // the set-out kept for next time; then the game, as Begin begins it.
  function setOutBegin() {
    const s = setOutRef.current;
    if (!s) return;
    const r = setOutReadiness(s.so);
    if (!r.ok) {
      setOutCue("playBlocked");
      // (A Cabeza that could walk to the far row: it, and its mirror.)
      const danger = r.reason === "danger"
        ? [...new Set(["dark", "light"].flatMap((side) => withFullTurn(() => cabezaThreats(s.so.pieces, side)).flatMap((x) => [x.cabeza, x.attacker])))]
        : r.reason === "walk" ? r.ids.flatMap((id) => [id, id.replace(/^(dark|light)-/, (m, side) => `${side === "dark" ? "light" : "dark"}-`)])
        : null;
      commitSetOut({ ...s, chosen: r.reason === "bench" ? s.so.bench[0].id : null, note: { kind: r.reason }, danger });
      setSetOutAim(null);
      return;
    }
    saveLastSetOut(setOutKeep(s.so));
    releaseSetOutDrag();
    commitSetOut(null);
    setSetOutAim(null);
    setPieces((prev) => keepSame(prev, s.so.pieces));
    triggerBeginGame();
  }
  // A drag let go of: the meshes it carried back where they stand.
  function releaseSetOutDrag() {
    const d = setOutDragRef.current;
    setOutDragRef.current = null;
    if (d && d.meshes) d.meshes.forEach(({ obj, pos }) => obj.position.copy(pos));
  }
  /* The camera while setting out (the mock-ups: "the camera tips overhead
     while you set out, and back to its own when you Begin"): from your
     side, steeply down, the board and the bench filling the room under
     the banner (and above the phone's buttons); centred there the way the
     setup's own fit centres the board (target.y). */
  const SET_OUT_PHI = 0.42;
  function frameSetOut(side) {
    const t = three.current;
    const measure = t.measureBoxPx;
    const size = t.getMountSize && t.getMountSize();
    if (!measure || !size || !t.renderer || !setOutRef.current) return;
    const c = cam.current;
    const theta = side === "dark" ? Math.PI : 0;
    const phi = Math.min(theme.maxPitch ?? 1.25, SET_OUT_PHI);
    const rect = t.renderer.domElement.getBoundingClientRect();
    const banner = setOutBannerRef.current, bar = setOutBarRef.current;
    const top = Math.max(0, (banner ? banner.getBoundingClientRect().bottom : rect.top) - rect.top) + 12;
    const bottom = Math.min(size.h, (bar ? bar.getBoundingClientRect().top : rect.bottom) - rect.top) - 12;
    const room = Math.max(140, bottom - top);
    const maxW = size.w * (shell ? 0.96 : 0.9);
    const corners = setOutCorners(side);
    const heights = [0, 2 * PIECE_SCALE];
    const aim = new THREE.Vector3(0, 0, 0);
    let lo = ZOOM_MIN, hi = ZOOM_MAX_FOR_BOARD;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      const m = measure(mid, phi, theta, aim, corners, heights);
      if (!m) return;
      if (m.height <= room && m.width <= maxW) hi = mid;
      else lo = mid;
    }
    const want = (top + bottom) / 2;
    const middle = (m) => (m.top + m.bottom) / 2;
    let ty = 0;
    const m0 = measure(hi, phi, theta, aim, corners, heights);
    aim.y = 2;
    const m1 = measure(hi, phi, theta, aim, corners, heights);
    if (m0 && m1 && Math.abs(middle(m1) - middle(m0)) > 1e-3) {
      const slope = (middle(m1) - middle(m0)) / 2;
      ty = (want - middle(m0)) / slope;
      aim.y = ty;
      const mR = measure(hi, phi, theta, aim, corners, heights);
      if (mR) ty += (want - middle(mR)) / slope;
    }
    c.theta = theta; c.phi = phi; c.radius = hi; c.dollhouse = false;
    glideCamera();
    c.target.set(0, ty, 0);
    c.placed = true;
  }
  useEffect(() => {
    if (!setOut) return undefined;
    const side = setOut.so.side;
    const onResize = () => frameSetOut(side);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!setOut]);
  /* The board's pointer while setting out: the pointer effect hands each
     press, move, lift and tap here first (h: its pick, which aims the ray,
     and screenToBoardCell). A press on a piece of yours, on the board or
     the bench, is the set-out's: a drag carries it (the squares it would
     land on lit), a tap chooses it; a tap elsewhere with one chosen sets
     it on the nearest dot, or lets it go. Anything else is the view's. */
  const setOutPointerRef = useRef(null);
  setOutPointerRef.current = {
    down(ev, h) {
      const s = setOutRef.current;
      const t = three.current;
      if (!s || !t.pieceGroup) return false;
      h.pick(ev);
      const hitable = [...t.pieceGroup.children.filter((c) => c.userData.kind === "piece"), ...(t.benchGroup ? t.benchGroup.children.filter((c) => c.userData.kind === "bench-piece") : [])];
      const hit = t.raycaster.intersectObjects(hitable, false)[0];
      if (!hit) return false;
      const id = hit.object.userData.pieceId;
      const onBench = hit.object.userData.kind === "bench-piece";
      const p = onBench ? s.so.bench.find((q) => q.id === id) : s.so.pieces.find((q) => q.id === id && q.owner === s.so.side);
      if (!p) return false;
      const entry = (onBench ? benchCacheRef.current : pieceMeshCacheRef.current).get(id);
      const meshes = entry ? [entry.mesh, entry.shell].filter((o) => o && o.parent && o.parent !== entry.mesh).map((obj) => ({ obj, pos: obj.position.clone() })) : [];
      const spot = onBench ? benchSpots(s.so.bench, s.so.side).get(id) : null;
      const mid = spot ? { col: (spot.x + OFF_X) / SQUARE_SIZE, row: (spot.z + OFF_Z) / SQUARE_SIZE } : { row: p.row + p.h / 2, col: p.col + p.w / 2 };
      const cell = h.screenToBoardCell(ev);
      setOutDragRef.current = { pointerId: ev.pointerId, id, onBench, x0: ev.clientX, y0: ev.clientY, live: false, mid, off: cell ? { row: cell.row - mid.row, col: cell.col - mid.col } : { row: 0, col: 0 }, meshes, aim: null };
      return true;
    },
    move(ev, h) {
      const d = setOutDragRef.current, s = setOutRef.current;
      if (!d || !s || ev.pointerId !== d.pointerId) return false;
      const p = setOutFind(s, d.id);
      if (!p) return true;
      if (!d.live) {
        if (Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) <= DRAG_DEAD_ZONE_PX) return true;
        d.live = true;
        if (s.chosen || s.note || s.danger) commitSetOut({ ...s, chosen: null, note: null, danger: null });
        setOutCue("playSelect", p);
      }
      const cell = h.screenToBoardCell(ev);
      if (!cell) return true;
      // (From the bench the finger has it by the middle; on the board, by
      // where it was picked up.)
      const want = d.onBench ? cell : { row: cell.row - d.off.row, col: cell.col - d.off.col };
      const dx = (want.col - d.mid.col) * SQUARE_SIZE, dz = (want.row - d.mid.row) * SQUARE_SIZE;
      d.meshes.forEach(({ obj, pos }) => obj.position.set(pos.x + dx, pos.y + 0.3, pos.z + dz));
      const a = nearestAnchor(s.so, d.id, p, want);
      // (Carried well away from your rows, it sets down nowhere.)
      const aim = a && a.d <= 1.6 ? { ...p, row: a.row, col: a.col } : null;
      if (aim ? !d.aim || d.aim.row !== aim.row || d.aim.col !== aim.col : d.aim) { d.aim = aim; setSetOutAim(aim); }
      return true;
    },
    up(ev) {
      const d = setOutDragRef.current;
      if (!d || ev.pointerId !== d.pointerId) return false;
      releaseSetOutDrag();
      setSetOutAim(null);
      if (!d.live) setOutTapPiece(d.id);
      else if (d.aim) setOutDrop(d.id, d.aim.row, d.aim.col);
      else setOutCue("playDeselect", setOutFind(setOutRef.current, d.id));
      return true;
    },
    tap(ev, h) {
      const s = setOutRef.current;
      const p = setOutFind(s, s && s.chosen);
      if (!p) return;
      const cell = h.screenToBoardCell(ev);
      const free = freeAnchors(s.so, p.id, p);
      const a = cell && free.length ? nearestAnchor(s.so, p.id, p, cell, free) : null;
      if (a && a.d <= 0.75) setOutDrop(p.id, a.row, a.col);
      else setOutLetGo();
    },
    cancel() { releaseSetOutDrag(); setSetOutAim(null); },
  };
  // The keys (the mock-ups): the arrows move where the chosen piece would
  // go, Enter sets it there, R turns it, Escape lets it go.
  useEffect(() => {
    if (!setOut) return undefined;
    const onKey = (e) => {
      const s = setOutRef.current;
      if (!s || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const el = e.target;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      if (e.key === "Escape") { if (s.chosen) { e.preventDefault(); setOutLetGo(); } return; }
      const p = setOutFind(s, s.chosen);
      if (!p) return;
      if (e.key === "r" || e.key === "R") { e.preventDefault(); if (!setOutOnBench(s, p.id)) setOutTurnChosen(); return; }
      if (e.key === "Enter") {
        if (el && el.closest && el.closest("button")) return;
        const a = setOutAimRef.current;
        if (a) { e.preventDefault(); setOutDrop(p.id, a.row, a.col); }
        return;
      }
      const v = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
      if (!v) return;
      e.preventDefault();
      const list = setOutTargets(s.so, p.id);
      if (!list.length) return;
      const from = setOutAimRef.current || (setOutOnBench(s, p.id) ? null : p);
      if (!from) { const a0 = freeAnchors(s.so, p.id, p)[0] || list[0]; setSetOutAim({ ...p, row: a0.row, col: a0.col }); return; }
      // The step on the board that goes that way on the screen (the board
      // turns under the camera): a row or a column, whichever's nearer it.
      const t = three.current;
      const proj = (row, col) => {
        const w = new THREE.Vector3((col + p.w / 2) * SQUARE_SIZE - OFF_X, 0, (row + p.h / 2) * SQUARE_SIZE - OFF_Z);
        t.boardGroup.localToWorld(w);
        w.project(t.camera);
        return { x: w.x, y: -w.y };
      };
      const o = proj(from.row, from.col);
      const best = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dr, dc]) => {
        const q = proj(from.row + dr, from.col + dc);
        const len = Math.hypot(q.x - o.x, q.y - o.y) || 1;
        return { dr, dc, dot: ((q.x - o.x) * v[0] + (q.y - o.y) * v[1]) / len };
      }).sort((a, b) => b.dot - a.dot)[0];
      for (let k = 1; k <= Math.max(BOARD_ROWS, BOARD_COLS); k++) {
        const r = from.row + best.dr * k, c = from.col + best.dc * k;
        if (list.some((a) => a.row === r && a.col === c)) { setSetOutAim({ ...p, row: r, col: c }); return; }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!setOut]);
  // Tests: the set-out as it stands, and a board square's place on the
  // screen.
  if (typeof window !== "undefined" && window.__EC_TEST_HOOKS__) {
    window.__EC_TEST_SET_OUT__ = setOut
      ? { side: setOut.so.side, half: setOut.so.half, chosen: setOut.chosen, note: setOut.note && setOut.note.kind, danger: setOut.danger, bench: setOut.so.bench.map((p) => p.id), pieces: setOut.so.pieces.map((p) => ({ ...p })), undo: setOut.hist.length, aim: setOutAim && { row: setOutAim.row, col: setOutAim.col }, sameAsLast: setOutLastOk }
      : null;
    window.__EC_TEST_START_BY_HAND__ = startByHand;
    // New Game, as its button; and the board the game's record starts from
    // (the first turn's, or this first turn's own start while it's going).
    window.__EC_TEST_NEW_GAME__ = () => handleReset();
    // A close-up's model turned any way (piece-showcase.js modelViews): this
    // world's own (the gate's and its menus'), or Futuris's MATTER glass.
    window.__EC_TEST_LOOK_VIEWS__ = (type, views, size, which) => modelViews(which === "futuris" ? FUTURIS_SHOWCASE : lookParts({ buildPieceVisual: theme.buildPieceVisual, EDGE_RADIUS: theme.EDGE_RADIUS }), type, views, size);
    window.__EC_TEST_REPLAY_START__ = () => ((turnHistory[0] && turnHistory[0].pieces) || turnSnapshot || []).map((p) => ({ id: p.id, row: p.row, col: p.col }));
    // A square's middle, or a piece on the bench, on the screen.
    const toScreen = (x, z, y = 0) => {
      const t = three.current;
      if (!t.boardGroup || !t.camera || !t.renderer) return null;
      const v = new THREE.Vector3(x, y, z);
      t.boardGroup.localToWorld(v);
      v.project(t.camera);
      const r = t.renderer.domElement.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    };
    window.__EC_TEST_SQUARE_POS__ = (row, col) => toScreen((col + 0.5) * SQUARE_SIZE - OFF_X, (row + 0.5) * SQUARE_SIZE - OFF_Z);
    window.__EC_TEST_BENCH_POS__ = (id) => {
      const e = benchCacheRef.current.get(id);
      if (!e) return null;
      const w = new THREE.Vector3();
      e.mesh.getWorldPosition(w);
      const t = three.current;
      t.boardGroup.worldToLocal(w);
      return toScreen(w.x, w.z, w.y);
    };
  }

  /* The Human button does double duty: from an AI mode, it switches
     back to Human vs Human (same as selectOpponent(null) always did).
     Already IN Human mode, a re-click has nothing left to "select", so
     it instead toggles which color starts the next game — the button
     being disabled by the same lock condition as the rest of the row
     is what keeps this to "before a game begins". */
  function handleHumanButtonClick() {
    if (aiPlayer !== null) selectOpponent(null);
    else setHumanStartSide((prev) => (prev === "dark" ? "light" : "dark"));
  }

  /* Tapping the status pill during setup flips which side moves first —
     the same preference the Human button's re-click toggle writes, just
     reachable from the thing that actually SHOWS whose turn it is.

     Both pieces of state have to move together: currentPlayer is what
     the pill and its colour dot read, while humanStartSide is what New
     Game restores and what the pre-game camera framing and the dock
     piece's colour track. Setting only one would leave the pill
     disagreeing with the board underneath it. theta is written straight
     onto the camera GOAL (not the rendered view), so the board turns to
     face the new starting side on the usual damping rather than
     snapping — the same thing handleNewGame does. */
  function toggleStartingPlayer() {
    if (!awaitingBegin) return;
    const next = currentPlayer === "dark" ? "light" : "dark";
    setCurrentPlayer(next);
    setHumanStartSide(next);
    cam.current.theta = next === "dark" ? Math.PI : 0;
    audioRef.current.playSelect();
  }

  const turnLocked = stepsUsed > 0;
  /* The check alert's board and card (user: designs 2, 3 and 5 of the
     five shown): for each piece that has your Cabeza in reach, the line
     it would crush it by (crushLine: the ghost of its landing, the arc it
     takes, Show me's replay), and every square your Cabeza can still get
     to this turn, safe or not (cabezaEscapes: green or red). What it has
     left of the turn: all of it before anything's moved; the rest of its
     own move once it's begun; under Split Movement, the turn's points if
     it may still take them; else none. */
  const checkView = React.useMemo(() => {
    if (!checkThreats || checkHidden) return null;
    const lines = checkThreats.map(({ attacker, cabeza }) => ({ attacker, cabeza, steps: withFullTurn(() => crushLine(pieces, attacker, cabeza)) })).filter((l) => l.steps && l.steps.length);
    const cabIds = [...new Set(checkThreats.map((x) => x.cabeza))];
    const escapes = cabIds.flatMap((id) => {
      const cab = pieces.find((q) => q.id === id);
      if (!cab) return [];
      const left = !turnLocked ? maxStepsFor(cab.type)
        : selectedId === cab.id ? maxStepsFor(cab.type) - stepsUsed
        : ACTIVE_LAWS.splitMovement && canTakeSplitPoints(cab) ? turnBudget() - stepsUsed : 0;
      // (`left` is this turn's own, cut or not; the squares' safety is read against a full reply.)
      return withFullTurn(() => cabezaEscapes(pieces, id, left));
    });
    return { lines, escapes, cabIds };
  }, [checkThreats, checkHidden, pieces, turnLocked, selectedId, stepsUsed]);
  if (typeof window !== "undefined" && window.__EC_TEST_HOOKS__) window.__EC_TEST_CHECK_VIEW__ = () => checkView && { lines: checkView.lines.map((l) => ({ attacker: l.attacker, steps: l.steps.map((st) => st.dir) })), escapes: checkView.escapes };
  // Show me: a count, each press playing the line again.
  const [checkShow, setCheckShow] = useState(0);
  /* ...the camera brought round to watch it (frameCheckShow; user: "When
     check alerts pop up & Show Me is selected, move the camera to observe
     the animation, & when dismissed, return camera to original
     attitude"): where it was before the first press, kept until the card
     goes, put away or the danger past, and then glided back there. Not
     when a new game's set up or a replay starts (they frame their own
     view), nor once a view's been chosen meanwhile (glideCamera forgets
     it). */
  const checkCamRef = useRef(null);
  const checkUp = !!checkThreats && !checkHidden;
  useEffect(() => {
    if (checkUp) return;
    const saved = checkCamRef.current;
    checkCamRef.current = null;
    if (!saved || awaitingBegin || replaying) return;
    const c = cam.current;
    c.theta = saved.theta; c.phi = saved.phi; c.radius = saved.radius; c.target.copy(saved.target);
    if (saved.dollhouse) c.dollhouse = true;
    glideRef.current = {};
  }, [checkUp]);
  if (typeof window !== "undefined" && window.__EC_TEST_HOOKS__) window.__EC_TEST_CHECK_CAM__ = () => checkCamRef.current && { ...checkCamRef.current, target: checkCamRef.current.target.toArray() };
  /* True from the moment a game is begun (awaitingBegin cleared) until
     it concludes — the window where the Opponent row and the move
     record are hidden to declutter the board, and End Active Game
     relocates up next to Top-Down View. Reverts on its own the instant
     the game ends (isPlaying goes false), bringing both sections and
     the button's original spot back for reviewing the finished game
     and picking a new opponent — no separate state needed. */
  const declutter = !awaitingBegin && isPlaying;
  /* The corner controls (full screen, How to play) and the open dock
     panel share the bottom of the screen. On a phone the panel is
     nearly as wide as the screen, so it lands on top of them and they
     sit over its players line; on a wide screen the post-game panel
     (880px) can reach them too. While the open panel covers their spot
     they fade out, the way the points counter does, and come back the
     moment it closes. */
  const [viewportW, setViewportW] = useState(() => window.innerWidth);
  const [viewportH, setViewportH] = useState(() => window.innerHeight);
  useEffect(() => {
    const onResize = () => { setViewportW(window.innerWidth); setViewportH(window.innerHeight); };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  // The phone layout on its side (short and wide): the bar runs down the
  // right edge.
  const shellLandscape = shell && viewportW > viewportH && viewportH <= SHELL_SIDE_MAX_H;
  // The piece in its corner, on a computer's screen (a mouse, a wide
  // window): 75% larger, user: "The minimized 3D piece badge in the
  // bottom right corner, that needs to be enlarged just a little bit when
  // you're on desktop ... 75% of their current size. An additional, I
  // mean." Its box, its margins past the edges, the call's glow round it
  // and the tour's ring round it all by this (dockPieceStyle; the corner
  // fan follows the box it measures, menu-fan.js).
  const dockCornerK = viewportW >= 900 && !isCoarsePointer() ? 1.75 : 1;
  // The language badge (LanguageBadge): one of the dock's foot icons on a
  // computer; on a phone, whose foot row is full, at the end of the turn line.
  const langInFoot = !shell && viewportW >= 600;
  const dockPanelW = awaitingBegin ? Math.min(480, viewportW * 0.92) : declutter ? Math.min(560, viewportW * 0.92) : Math.min(880, viewportW * 0.96);
  /* A theme whose rules lie in the room (theme.rulesInRoom: the den's
     leaflet on the coffee table, a tap opens them) has no How to play
     in the corner; the Room view glass takes its place beside the
     full-screen button. */
  const rulesInRoom = !!theme.rulesInRoom;
  /* The corner's How to play ("?") only where the masthead can't be
     tapped for the same panel (user: redundant beside it). The masthead is
     on every page, so no theme asks for it now (theme.howToPlayCorner);
     without it the corner's icons sit in a row, as with rulesInRoom. */
  const noHowTo = rulesInRoom || !theme.howToPlayCorner;
  // (Not in the Android app, full screen already: in-app.js.)
  const fullScreenCorner = !IN_APP && typeof document !== "undefined" && !!(document.fullscreenEnabled || document.documentElement.requestFullscreen);
  // How to play's right edge: "?" only under 560px, the label beside it above.
  /* The bottom-left corner's buttons (full screen, How to play, Room view,
     Focus): in a row on a wide screen; on a phone (560 px or less across)
     stacked in a column, full screen at the foot (the user). Each one's
     place: { left, bottom }; the bottom also goes to the theme's CSS as
     --ec-corner-bottom (its card-style buttons sit 4 px higher). */
  const cornerStack = viewportW <= 560;
  // A theme's own corner action (theme.cornerAction(): { label, onClick }
  // or null; Nova's den after the story: Other realities).
  const cornerAction = theme.cornerAction ? theme.cornerAction() : null;
  /* It asks for a second tap (user: "Hitting the theme switcher button
     accidentally makes me realize it needs a double tap or countdown
     timer, too"): the first lights it and says to tap again, a ring round
     it running down ACTION_ARM_MS; a second tap inside that opens it;
     otherwise, or a tap anywhere else, or Escape, it goes back to sleep.
     actionArmed: when it was lit, 0 when it isn't. */
  const [actionArmed, setActionArmed] = useState(0);
  // (Read by the press itself, not the render's copy: a second tap close
  // behind the first can come before the render the first asked for.)
  const actionArmedRef = useRef(0);
  const disarmAction = () => { actionArmedRef.current = 0; setActionArmed(0); };
  // (Tests on a slow machine, where two clicks take seconds, may wait longer.)
  const armMs = () => (typeof window !== "undefined" && window.__EC_TEST_HOOKS__ && window.__EC_TEST_ARM_MS__) || ACTION_ARM_MS;
  useEffect(() => {
    if (!actionArmed) return undefined;
    const id = setTimeout(disarmAction, armMs());
    const away = (e) => { if (!(e.target && e.target.closest && e.target.closest("[data-ec-arm]"))) disarmAction(); };
    const onKey = (e) => { if (e.key === "Escape") disarmAction(); };
    document.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", onKey);
    return () => { clearTimeout(id); document.removeEventListener("pointerdown", away, true); window.removeEventListener("keydown", onKey); };
  }, [actionArmed]);
  const pressCornerAction = () => {
    if (!cornerAction) return;
    const at = actionArmedRef.current;
    if (at && performance.now() - at < armMs()) { disarmAction(); cornerAction.onClick(); return; }
    actionArmedRef.current = performance.now();
    setActionArmed(actionArmedRef.current);
  };
  const cornerSlots = [fullScreenCorner && "fs", !noHowTo && "howto", theme.freeCamera && theme.freeCamera.dollhouse && "room", theme.focusMode && "focus", cornerAction && "action"].filter(Boolean);
  const cornerPlace = (key) => {
    if (cornerStack) return { left: 18, bottom: 18 + 38 * Math.max(0, cornerSlots.indexOf(key)) };
    if (key === "fs") return { left: 18, bottom: 18 };
    if (key === "howto") return { left: fullScreenCorner ? 58 : 18, bottom: 18 };
    if (key === "room") return { left: noHowTo && fullScreenCorner ? 58 : 18, bottom: noHowTo ? 18 : 60 };
    if (key === "action") return { left: noHowTo ? (fullScreenCorner ? 98 : 58) + (theme.focusMode ? 40 : 0) : 18, bottom: noHowTo ? 18 : 144 };
    return { left: noHowTo ? (fullScreenCorner ? 98 : 58) : 18, bottom: noHowTo ? 18 : 102 };
  };
  const cornerStyle = (key) => { const c = cornerPlace(key); return { left: c.left, bottom: c.bottom, "--ec-corner-bottom": `${c.bottom}px` }; };
  const cornerControlsRight = cornerStack ? 56 + 8 : noHowTo ? (fullScreenCorner ? 96 : 56) + (theme.focusMode ? 40 : 0) + (cornerAction ? 40 : 0) + 8 : 170 + 8;
  const cornerControlsCovered = dockView === "panel" && (viewportW - dockPanelW) / 2 < cornerControlsRight;
  // The now-playing chip (theme.music): just above the corner controls,
  // stacked or in a row; on the phone shell, just above its bar.
  const MUSIC_CHIP_W = 214;
  // On a phone it's a single round pause button at the top of the corner
  // column (user): a tap pauses and it opens out (what's playing, the
  // volume, play); play and it folds back down.
  const musicChipCompact = cornerStack || shell;
  const musicChipBottom = 18 + 38 * (cornerStack ? Math.max(1, cornerSlots.length) : 1) + (cornerStack ? 4 : 6);
  const musicChipCovered = dockView === "panel" && (viewportW - dockPanelW) / 2 < 18 + MUSIC_CHIP_W;
  /* On a phone the chip stays a small round button until tapped; tapped,
     it opens out to the title and the volume slider, and a tap anywhere
     else folds it back (user: it stayed open over the dock's piece). */
  const [musicChipOpen, setMusicChipOpen] = useState(false);
  const musicChipRef = useRef(null);
  useEffect(() => {
    if (!musicChipOpen) return undefined;
    const away = (e) => { if (musicChipRef.current && !musicChipRef.current.contains(e.target)) setMusicChipOpen(false); };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [musicChipOpen]);
  /* Distinct from declutter above: declutter is specifically about
     hiding the Opponent row and Record section, true only during
     ACTIVE play. This is about whether a live action button sits up
     here next to Top-Down View at all — true for both "playing" (End
     Active Game) and the new "ended" state (Reset Game), but false
     once a game concludes via an actual win. A real win already gets
     its own reset control from the bottom Record row's New Game button
     and the victory placard; showing a second, differently-labeled
     button up here too in that case would just be redundant. */
  const showTopButton = !awaitingBegin && status !== "finished";

  const selectedPiece = pieces.find((p) => p.id === selectedId) || null;
  /* The piece card (see its render) closes on a press outside it. Off
     the board, or on an empty square before the turn has started, that
     press also lets go of the piece; once a step has been taken the
     piece stays selected (the turn is its), so only the card is put
     away, until another piece is picked or the turn moves on. */
  const [pieceCardDismissed, setPieceCardDismissed] = useState(false);
  useEffect(() => { setPieceCardDismissed(false); }, [selectedId, currentPlayer]);
  /* ...and its moves with it (user, in Neo-Brutalism: "If a piece is
     selected and you see ... possible movement locations, but then you
     decide you don't want to move that piece, you should be able to click
     out off the piece and then it will no longer show the potential move
     notifications"): mid-turn a press away from the turn's piece puts its
     markers out of sight too. It stays the turn's piece (End turn, Undo
     move, a hold on it, all as they were); a tap on it brings its moves
     back, as does a move, another piece, the next turn. */
  const [movesAway, setMovesAway] = useState(false);
  const movesAwayRef = useRef(false);
  movesAwayRef.current = movesAway;
  useEffect(() => { setMovesAway(false); }, [selectedId, currentPlayer, stepsUsed]);
  /* Where a piece is on the screen: its box, children and all (a City
     building rides on its piece), projected; null when it isn't there.
     The box, in the piece's own frame, kept per mesh (a new mesh comes
     with a piece that's changed). For the piece card and the refused
     move's note, which keep off the chosen piece. */
  const pieceBoxesRef = useRef(new WeakMap());
  const pieceScreenRect = (id) => {
    const t3 = three.current;
    if (!id || !t3 || !t3.pieceGroup || !t3.camera || !t3.renderer) return null;
    const mesh = t3.pieceGroup.children.find((c) => c.userData && c.userData.pieceId === id && c.userData.kind === "piece");
    if (!mesh) return null;
    let box = pieceBoxesRef.current.get(mesh);
    if (!box) {
      box = new THREE.Box3();
      mesh.updateWorldMatrix(true, true);
      const inv = new THREE.Matrix4().copy(mesh.matrixWorld).invert(), m = new THREE.Matrix4(), part = new THREE.Box3();
      mesh.traverse((o) => {
        const g = o.geometry;
        if (!g) return;
        if (!g.boundingBox) g.computeBoundingBox();
        if (!g.boundingBox || g.boundingBox.isEmpty()) return;
        box.union(part.copy(g.boundingBox).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)));
      });
      if (box.isEmpty()) return null;
      pieceBoxesRef.current.set(mesh, box);
    }
    const r = t3.renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(mesh.matrixWorld).project(t3.camera);
      if (v.z > 1) continue; // (behind the camera)
      const sx = r.left + (v.x * 0.5 + 0.5) * r.width, sy = r.top + (-v.y * 0.5 + 0.5) * r.height;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    return x1 > x0 && y1 > y0 ? { left: x0, top: y0, right: x1, bottom: y1 } : null;
  };
  /* The refused move's note (showWhyNot): put away when it no longer
     fits (another piece chosen, the turn over, a move made or undone,
     the game done, Why not switched off), at a click or a tap outside it,
     or Escape. Not by itself, and not by a press on the note (it takes
     the press: nothing under it is touched), a drag to turn the view, a
     pinch or the wheel: it stays up to be read while the board's looked
     round (user: "leave why not pop-up cards open until ... you click
     outside of it"). A click is a press let go within the board's own
     dead zone (DRAG_DEAD_ZONE_PX, as the board tells a tap from a drag),
     one finger, the main button; judged as it's let go, before the board
     takes the tap (which still does what it does: chooses a piece, moves
     one, opens a menu). While it's up, each frame keeps the bubble beside its X (the board
     may still be turning) and its pointer on it: on a computer to the
     X's right (left, if there's no room), on a phone above it, clear of
     the finger; and off the chosen piece (user: the guide's cards
     mustn't "cover up the piece that is currently selected"): where that
     side would cover it, the next side that doesn't. */
  useEffect(() => {
    if (whyNot && (whyNot.pieceId !== selectedId || whyNot.board !== pieces || whyNot.side !== currentPlayer || !isPlaying || !whyNotOn)) hideWhyNot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, currentPlayer, pieces, isPlaying, whyNotOn]);
  useEffect(() => {
    if (!whyNot) return undefined;
    const t3 = three.current;
    let down = null;
    const onDown = (e) => {
      // (A second finger: a pinch, no click.)
      if (down) { down.multi = true; return; }
      const card = whyNotCardRef.current;
      if (card && card.contains(e.target)) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      down = { id: e.pointerId, x: e.clientX, y: e.clientY, far: false, multi: false };
    };
    const onMove = (e) => {
      if (down && e.pointerId === down.id && Math.hypot(e.clientX - down.x, e.clientY - down.y) > DRAG_DEAD_ZONE_PX) down.far = true;
    };
    const onUp = (e) => {
      const d = down;
      if (!d || e.pointerId !== d.id) return;
      down = null;
      if (!d.far && !d.multi && Math.hypot(e.clientX - d.x, e.clientY - d.y) <= DRAG_DEAD_ZONE_PX) hideWhyNot();
    };
    const onCancel = (e) => { if (down && e.pointerId === down.id) down = null; };
    const key = (e) => { if (e.key === "Escape") hideWhyNot(); };
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointermove", onMove, { capture: true, passive: true });
    document.addEventListener("pointerup", onUp, true);
    document.addEventListener("pointercancel", onCancel, true);
    document.addEventListener("keydown", key, true);
    const v = new THREE.Vector3();
    const coarse = isCoarsePointer();
    const frame = () => {
      const card = whyNotCardRef.current, line = whyNotLineRef.current;
      if (!card || !t3 || !t3.camera || !t3.renderer || !t3.boardGroup) return;
      v.set(whyNot.at.x, whyNot.at.y, whyNot.at.z);
      t3.boardGroup.localToWorld(v);
      v.project(t3.camera);
      const rect = t3.renderer.domElement.getBoundingClientRect();
      const ax = rect.left + (v.x * 0.5 + 0.5) * rect.width, ay = rect.top + (-v.y * 0.5 + 0.5) * rect.height;
      const w = card.offsetWidth, h = card.offsetHeight, vw = window.innerWidth, vh = window.innerHeight, gap = coarse ? 52 : 46;
      // Each side of the X in the order it's wanted, kept on the screen;
      // the first clear of the chosen piece (and, the first two, of the
      // screen's edge: a computer's right, then left; a phone's above).
      const above = [ax - w / 2, ay - gap - h], below = [ax - w / 2, ay + gap];
      const right = [ax + gap, ay - h / 2], leftOf = [ax - gap - w, ay - h / 2];
      const sides = coarse ? [above, leftOf, right, below] : [right, leftOf, above, below];
      const fits = ([l, t]) => l >= 10 && t >= 10 && l + w <= vw - 10 && t + h <= vh - 10;
      const onScreen = ([l, t]) => [Math.max(10, Math.min(vw - w - 10, l)), Math.max(10, Math.min(vh - h - 10, t))];
      const pr = pieceScreenRect(whyNot.pieceId || whyNot.avoid); // (a taken-back move's: clear of the piece that went back)
      const clear = ([l, t]) => !pr || !overlapArea({ left: l, top: t, right: l + w, bottom: t + h }, { left: pr.left - 6, top: pr.top - 6, right: pr.right + 6, bottom: pr.bottom + 6 });
      const first = sides.find(fits) || sides[0];
      const [left, top] = onScreen(sides.filter(fits).find(clear) || sides.map(onScreen).find(clear) || first);
      card.style.left = `${Math.round(left)}px`;
      card.style.top = `${Math.round(top)}px`;
      card.style.visibility = "visible";
      if (line) {
        // From the card's nearest edge to the X.
        const px = Math.max(left + 12, Math.min(left + w - 12, ax)), py = Math.max(top + 12, Math.min(top + h - 12, ay));
        line.setAttribute("x1", px); line.setAttribute("y1", py); line.setAttribute("x2", ax); line.setAttribute("y2", ay);
        const dot = line.nextSibling;
        if (dot) { dot.setAttribute("cx", ax); dot.setAttribute("cy", ay); }
      }
    };
    if (t3 && t3.frameHooks) t3.frameHooks.add(frame);
    frame();
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointermove", onMove, { capture: true, passive: true });
      document.removeEventListener("pointerup", onUp, true);
      document.removeEventListener("pointercancel", onCancel, true);
      document.removeEventListener("keydown", key, true);
      if (t3 && t3.frameHooks) t3.frameHooks.delete(frame);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [whyNot]);
  // (Not while a refused move's note is up: one thing to read at a time;
  // user, of the two at once: "There's too much on the screen".)
  const pieceCardShown = showGuide && isPlaying && !!selectedPiece && selectedPiece.owner === currentPlayer && currentPlayer !== foeSide && !replaying && dockView !== "panel" && !pieceCardDismissed && !tourStep && !whyNot;
  /* The card sits above whatever corner buttons a theme stacks at the
     lower left (the den's lamp, room view and full screen; user: the card
     lay over them), measured as it shows and on a resize. */
  const [pieceCardBottom, setPieceCardBottom] = useState(66);
  // (Its spot when its own place would cover the chosen piece: below.)
  const [pieceCardSpot, setPieceCardSpot] = useState(null);
  const pieceCardSpotRef = useRef(null);
  pieceCardSpotRef.current = pieceCardSpot;
  useEffect(() => {
    if (!pieceCardShown) return undefined;
    const onDown = (ev) => {
      const tgt = ev.target;
      if (!tgt || !tgt.closest) return;
      if (tgt.closest('[data-testid="piece-card"]')) return;
      // Presses on the board itself are judged on release, by the tap
      // handler (a drag to turn the view is not a press outside).
      const canvas = three.current && three.current.renderer && three.current.renderer.domElement;
      if (canvas && (tgt === canvas || canvas.contains(tgt))) return;
      setPieceCardDismissed(true);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [pieceCardShown]);
  const hoveredPiece = pieces.find((p) => p.id === hoveredId) || null;
  const activePiece = selectedPiece || hoveredPiece;
  // (For the pointer handlers, which mustn't be re-bound by hover alone.)
  const activePieceRef = useRef(null);
  activePieceRef.current = activePiece;

  const maxSteps = activePiece ? maxStepsFor(activePiece.type) : 0;
  const stepsRemaining = activePiece
    ? maxSteps - (activePiece.id === selectedId ? stepsUsed : 0)
    : 0;

  const shadows =
    isPlaying &&
    !busy &&
    activePiece &&
    activePiece.owner === currentPlayer &&
    currentPlayer !== foeSide && // the AI moves without narrating its options on the board
    !replaying && // (nor does a replay)
    !(movesAway && activePiece.id === selectedId) && // (put away by a press elsewhere, mid-turn)
    stepsRemaining > 0
      ? legalMovesFor(pieces, activePiece, stepsRemaining)
      : {};
  // Slide moves are NOT drawn as persistent landing markers — they're
  // invoked by dragging the piece (see the drag-to-slide gesture in the
  // pointer effect), so only roll landings (and Cabeza's own steps, which
  // carry no isSlide flag) show as ghosts. This keeps the board from
  // being buried under a marker for every slide direction on top of every
  // roll.
  // (With two sets of black holes a slide into one shows where it comes
  // out too, each way out its own marker to tap, user: "the player's piece
  // will show the exit point at ... the 2 that are on the other side of
  // the board". A slide that lands where a roll does leaves it to the
  // roll's marker.)
  const holeSlides = BLACK_HOLES.length > 2
    ? Object.entries(shadows).filter(([, m]) => m.isSlide && m.teleports && !Object.values(shadows).some((r) => !r.isSlide && r.teleports && r.candidate.row === m.candidate.row && r.candidate.col === m.candidate.col))
    : [];
  const shadowEntries = [...Object.entries(shadows).filter(([, m]) => !m.isSlide), ...holeSlides];
  // (Stop here above the points row; see its button. Kept up through a
  // move's own animation, when the markers are briefly gone.)
  const stopHereFloat = !shell && isPlaying && turnLocked && currentPlayer !== foeSide && !replaying && (stepsRemaining > 0 || busy) && dockView !== "panel" && !(setupExtras && setupExtras.singularityPhase && setupExtras.singularityPhase !== "idle");
  /* The floating End turn, with the points showing, until a turn's been
     ended by holding the piece (user, of the button by Undo move, "Isn't
     this end turn button redundant now that we can long press on a
     piece?"; picked: "Hide it once you've ended a turn by holding. New
     players still see it."): from then on the hold is the way, and End
     turn stays in the menu's Game, the dock's panel and the phone's bar.
     Undo move stays where it is. */
  const endTurnFloat = stopHereFloat && showPoints && !holdKnown;
  /* Undo move (handleUndoMove): mid-turn, or between turns while the turn
     before can be opened again (not online, where a turn's gone down the
     line; and against the computer only once there's a turn of yours to
     reach back to). */
  const undoMoveBack = isPlaying && !turnLocked && !replaying && !online && !awaitingBegin && turnHistory.length > 0 && currentPlayer !== foeSide && (!foeSide || turnHistory.some((e) => e.currentPlayer !== foeSide));
  const canUndoMoveNow = isPlaying && !replaying && currentPlayer !== foeSide && (turnLocked || undoMoveBack);
  // (Out of the way of the note that a turn's actions went unused, a turn's end.)
  const undoMoveFloat = !shell && canUndoMoveNow && !unusedNote && dockView !== "panel" && !(setupExtras && setupExtras.singularityPhase && setupExtras.singularityPhase !== "idle");
  /* On a phone the corner's column (How to play, Room view, Focus, the
     theme's action) climbs behind the turn buttons, which sit centred at
     the foot and span most of the width: while they show, the column
     above full screen steps aside, as the corner does under the dock
     panel (user: the Other realities planet "showing up on the undo move
     button"). Full screen, at the foot below them, stays. */
  /* The first game's tour (tourStep, above): whose side you are; what the
     card says of the piece you've picked, and of where your turn stands. */
  const tourMine = aiPlayer ? (aiPlayer === "dark" ? "light" : "dark") : currentPlayer;
  const tourFoe = tourMine === "dark" ? "light" : "dark";
  const tourYours = tourStep === "pieces" && currentPlayer === tourMine && !!selectedPiece && selectedPiece.owner === tourMine;
  // (The walkthrough says "your opponent", not the side's name, user.)
  // (The basic game's lesson: its two actions, no law's extra moves.)
  const tourLesson = tourYours ? pieceLesson(selectedPiece, {}, PIECE_META[selectedPiece.type].name, 2, "your opponent") : null;
  const tourLeft = turnBudget() - stepsUsed;
  let tourStatus = null;
  if (tourYours) {
    // (How to end it then: the button and the hold, always both.)
    // (The hold alone, as the game is played; user: "Don't teach them
    // something that's not going to be used in the actual game".)
    if (turnLocked) tourStatus = tourLeft > 0 ? (tourLeft === 1 ? t("One action left: move it again, or hold the piece until its ring closes.") : t("{n} actions left: move it again, or hold the piece until its ring closes.", { n: tourLeft })) : null;
    else tourStatus = shadowEntries.length ? (isCoarsePointer() ? t("The arrows show every square it can reach: tap one to move it there.") : t("The arrows show every square it can reach: click one to move it there.")) : "It can't move from where it is just now: try another piece.";
  }
  /* What it lights up as it speaks (user: "Highlight the pieces as
     they're explained. Arrows to indicate stuff will be helpful"): on the
     board (tour3d, drawn into tourGroup below), a ring round each piece
     named, pulsing where it asks you to look, yours yellow and the other
     side's red, and the row you win on lit green. Over the screen (tour2d,
     FirstGameTour.jsx's TourMarks), a label by what's named with an arrow
     to it, an arrow for a move, a ring round a button it points out, and
     arrows round the board where it says the board turns. (A move's arrow
     is drawn on the screen, not the board: one up the board, seen from
     behind, was edge on, a stick.) Each card in turn: both sides; your
     Cabeza, an arrow to the row you win on, its head sliding along the
     row, end to end (anywhere on it wins: TourMarks' sweep); the other
     side's Cabeza; your
     blocks, named; the actions' lights; the board turning. Your first
     turn: the pieces that can move, named (those that can't, said so); a
     piece picked, an arrow to each square it can reach (and End turn,
     once it's moved and has an action left). The other side's turn: what
     it moved, an arrow from where it stood. */
  // (With the menu open, only the cards about what's in it: "panel", "foot".
  // In the control bar the dock's never shown.)
  const tourShown = !!tourStep && isPlaying && !awaitingBegin && !replaying && (dockView !== "panel" || shell || tourStep === "panel" || tourStep === "foot");
  useEffect(() => { setDockCallTour(tourShown && tourStep === "menu"); }, [tourShown, tourStep]);
  // (The goal card's Cabeza, while it's shown big and brought down: the
  // marks wait on it, below.)
  const [tourCabIntro, setTourCabIntro] = useState(false);
  // (Said on the page while it's up, html.ec-tour-up: a world's own words
  // wait for it, as the store's PA does, tienda-shopping.js.)
  useEffect(() => {
    if (!tourShown || typeof document === "undefined") return undefined;
    document.documentElement.classList.add("ec-tour-up");
    return () => document.documentElement.classList.remove("ec-tour-up");
  }, [tourShown]);
  const tourCanGo = React.useMemo(
    () => (tourStep === "pieces" ? new Set(pieces.filter((p) => p.owner === tourMine && Object.keys(legalMovesFor(pieces, p, Math.max(1, turnBudget()))).length).map((p) => p.id)) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tourStep, pieces, tourMine],
  );
  /* The crush, shown up close (user: "when says "or crush the opponent's
     Cabeza", it should cut to a zoomed-in example of this happening to
     illustrate"). Where: the empty stretch of board nearest the middle with
     room for a copy of the other side's Cabeza and, beside it to the west,
     a copy of one of your blocks (the Turrito, where there is one) that
     rolls east onto it; squares, holes and missing squares kept clear. */
  const tourCrushSite = React.useMemo(() => {
    if (tourStep !== "crush") return null;
    const foeCab = pieces.find((p) => p.owner === tourFoe && p.type === "cabeza");
    const mine = pieces.filter((p) => p.owner === tourMine && p.type !== "cabeza" && !p.vox);
    if (!foeCab || !mine.length) return null;
    const block = mine.find((p) => p.type === "turrito") || [...mine].sort((a, b) => cubeCount(a) - cubeCount(b))[0];
    const blocked = (r, c) => r < 0 || c < 0 || r >= BOARD_ROWS || c >= BOARD_COLS
      || pieces.some((p) => r >= p.row && r < p.row + p.h && c >= p.col && c < p.col + p.w)
      || BLACK_HOLES.some((b) => b.row === r && b.col === c) || MISSING_SQUARES.some((m) => m.row === r && m.col === c);
    const clear = (q) => { for (let r = q.row; r < q.row + q.h; r++) for (let c = q.col; c < q.col + q.w; c++) if (blocked(r, c)) return false; return true; };
    const midR = (BOARD_ROWS - 1) / 2, midC = (BOARD_COLS - 1) / 2;
    let best = null;
    for (let R = 0; R < BOARD_ROWS; R++) for (let C = 0; C < BOARD_COLS; C++) {
      const cab = { ...foeCab, id: "tour-crush-cabeza", row: R, col: C };
      const from = { ...block, id: "tour-crush-block", row: R - Math.floor((block.h - 1) / 2), col: C - block.w };
      const to = rollBlock(from, "E");
      if (!(to.row <= R && R < to.row + to.h && to.col <= C && C < to.col + to.w)) continue;
      if (!clear(cab) || !clear(from) || !clear(to)) continue;
      const d = Math.hypot(R - midR, C - 0.5 - midC);
      if (!best || d < best.d) best = { d, cab, from, to, cabId: foeCab.id, blockId: block.id, blockName: PIECE_META[block.type] ? PIECE_META[block.type].name : block.type };
    }
    return best;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourStep, pieces, tourMine]);
  /* The menu's cards (TOUR_MENU): what's in it in a game, top to bottom,
     and the buttons along its foot, left to right; each lit in turn, on
     the menu and on the card, which says them in this order. */
  const tourMenuRows = [
    !turnLocked && turnHistory.length > 0 && !online ? ["undo", '[data-testid="undo-turn"]'] : null,
    ["views", '[data-dock-role="views"]'],
    aiPlayer ? ["check", '[data-testid="check-alert-switch"]'] : null,
    ["end-game", '[data-testid="end-game"]'],
  ].filter(Boolean);
  const tourMenuFoot = [layoutSwitch ? "layout" : null, "why-not", "guide", "points", theme.hasAudio ? "sound" : null].filter(Boolean);
  const t3 = { rings: [], band: null };
  const t2 = { tags: [], arrows: [], boxes: [], orbit: null, avoid: ['[data-testid="points-counter"]', '[data-testid="stop-here-float"]', '[data-testid="undo-move-float"]', '[data-testid="shell-points"]', '[data-testid="corner-menu-tab"]', ...(tourOffer && tourOffer.clear ? [tourOffer.clear] : [])] };
  const tourBlocks = [], tourBoxed = [], tourMoved = [];
  if (tourStep) {
    const mineP = pieces.filter((p) => p.owner === tourMine), foeP = pieces.filter((p) => p.owner === tourFoe);
    const nameOf = (p) => (PIECE_META[p.type] ? PIECE_META[p.type].name : p.type);
    const at = (p) => ({ id: p.id, type: p.type, row: p.row, col: p.col, w: p.w, h: p.h, z: p.z });
    const ring = (p, tone, more) => t3.rings.push({ ...at(p), tone, ...more });
    // (Each label's icons too, for the tour in pictures: FirstGameTour.jsx's
    // TourMarks shows them in place of its words then.)
    const tag = (key, where, text, tone, side, icon) => t2.tags.push({ key, at: where, text, tone, ...(side ? { side } : {}), ...(icon ? { icon } : {}) });
    const myCab = mineP.find((p) => p.type === "cabeza"), foeCab = foeP.find((p) => p.type === "cabeza");
    const blocks = mineP.filter((p) => p.type !== "cabeza").sort((a, b) => cubeCount(a) - cubeCount(b));
    blocks.forEach((p) => tourBlocks.push(nameOf(p)));
    const goalRow = GOAL_ROW[tourMine];
    if (tourStep === "welcome") {
      mineP.forEach((p) => ring(p, "mine", { pulse: true }));
      foeP.forEach((p) => ring(p, "foe"));
      tag("mine", { pieces: mineP.map((p) => p.id) }, t("{side} · you", { side: sideName(tourMine) }), "mine", null, ["person"]);
      tag("foe", { pieces: foeP.map((p) => p.id) }, t("{side} · the computer", { side: sideName(tourFoe) }), "foe", null, ["computer"]);
    } else if (tourStep === "ways") {
      // Both, before each in turn: the row your Cabeza wins on, and theirs
      // to crush. (No arrow to the row here: it's the next card's, user:
      // "That should only be on the following slide, 3 of 8. 2 of 8 is
      // not necessary.")
      t3.band = { row: goalRow, tone: "goal" };
      if (myCab) {
        ring(myCab, "mine", { pulse: true });
        tag("way-1", { piece: myCab.id }, "1 · Your Cabeza across", "mine", null, ["n1"]);
      }
      // (User: it "should read, 'Crush opponent's Cabeza'".)
      if (foeCab) { ring(foeCab, "foe", { pulse: true }); tag("way-2", { piece: foeCab.id }, "2 · Crush opponent's Cabeza", "foe", null, ["n2"]); }
    } else if (tourStep === "goal") {
      t3.band = { row: goalRow, tone: "goal" };
      tag("goal", { row: goalRow }, "Opponent's back row · your goal", "goal", null, ["trophy"]);
      if (myCab) {
        ring(myCab, "mine", { pulse: true });
        // (Shown big first, its label going down with it into the ring;
        // the arrow once it's in its place.)
        if (tourCabIntro) tag("cabeza", { intro: true }, "Your Cabeza", "mine", "below", ["disc"]);
        else {
          t2.arrows.push({ key: "path", from: { piece: myCab.id }, to: { box: { type: "square", row: goalRow, col: myCab.col, w: 1, h: 1, z: 0 } }, sweep: { lo: 0, hi: BOARD_COLS - 1 }, tone: "goal", bend: 0.08 });
          tag("cabeza", { piece: myCab.id }, "Your Cabeza", "mine", null, ["disc"]);
        }
      }
    } else if (tourStep === "crush") {
      // The close-up: the copies named where they stand (tourCrush below).
      if (tourCrushSite) {
        ring(tourCrushSite.cab, "foe", { pulse: true });
        // (Set off to either side, so the block's label, following it as it rolls, never swaps sides.)
        tag("crush-cabeza", { box: tourCrushSite.cab }, "Opponent's Cabeza", "foe", "right", ["computer"]);
        tag("crush-block", { crush: "block", box: tourCrushSite.from }, t("Your {piece}", { piece: tourCrushSite.blockName }), "mine", "left", ["person"]);
      } else {
        if (foeCab) { ring(foeCab, "foe", { pulse: true }); tag("foe-cabeza", { piece: foeCab.id }, "Opponent's Cabeza · crush it", "foe", null, ["computer"]); }
        if (myCab) { ring(myCab, "mine"); tag("cabeza", { piece: myCab.id }, "Yours · keep it safe", "mine", null, ["person"]); }
      }
    } else if (tourStep === "blocks") {
      blocks.forEach((p) => { ring(p, "mine", { pulse: true }); tag(p.id, { piece: p.id }, nameOf(p), "mine", null, ["block"]); });
    } else if (tourStep === "turn") {
      const sel = shell ? '[data-testid="shell-points"]' : '[data-testid="points-counter"]';
      t2.boxes.push({ key: "actions", sel, tone: "mine" });
      tag("actions", { el: sel }, t("{n} actions a turn", { n: 2 }), "mine", "above", ["dots2"]);
    } else if (tourStep === "board") {
      t2.orbit = { tone: "mine", mouse: !isCoarsePointer() };
      tag("orbit", { orbit: true }, isCoarsePointer() ? "Drag to turn · pinch to zoom" : "Drag to turn · scroll to zoom", "mine", null, ["turn", "zoom"]);
    } else if (tourStep === "pieces" && currentPlayer === tourMine) {
      if (tourYours) {
        ring(selectedPiece, "mine");
        shadowEntries.forEach(([dir, m]) => { if (m.candidate) t2.arrows.push({ key: `move-${dir}`, from: { piece: selectedPiece.id }, to: { box: { ...at(selectedPiece), row: m.candidate.row, col: m.candidate.col, w: m.candidate.w, h: m.candidate.h, z: m.candidate.z } }, tone: "mine", bend: 0.2 }); });
      } else if (!selectedId) {
        mineP.forEach((p) => {
          const go = !!tourCanGo && tourCanGo.has(p.id);
          ring(p, go ? "mine" : "dim", { pulse: go });
          tag(p.id, { piece: p.id }, go ? nameOf(p) : t("{piece} · boxed in", { piece: nameOf(p) }), go ? "mine" : "dim", null, [go ? "tap" : "lock"]);
          if (!go) tourBoxed.push(p.type === "cabeza" ? { mine: true } : { name: nameOf(p) });
        });
      }
    } else if (tourStep === "foe" && currentPlayer === tourMine && tourFoeBeforeRef.current) {
      tourFoeBeforeRef.current.forEach((b) => {
        const now = foeP.find((p) => p.id === b.id);
        if (!now || (now.row === b.row && now.col === b.col && now.w === b.w && now.h === b.h && now.z === b.z)) return;
        tourMoved.push(nameOf(now));
        ring(b, "foe", { faint: true });
        ring(now, "foe", { pulse: true });
        t2.arrows.push({ key: `moved-${now.id}`, from: { box: at(b) }, to: { piece: now.id }, tone: "foe", bend: 0.18, trimEnd: true });
        tag(now.id, { piece: now.id }, t("Opponent's {piece}", { piece: nameOf(now) }), "foe", null, ["computer"]);
      });
    } else if (tourStep === "menu") {
      // The piece in the corner: its box runs past the screen's edges with
      // the piece in its middle, so the ring and the label go round the
      // piece (inset).
      t2.boxes.push({ key: "dock", sel: "[data-dock-piece]", inset: Math.round(26 * dockCornerK), tone: "mine" });
      tag("dock", { el: "[data-dock-piece]", inset: Math.round(26 * dockCornerK) }, isCoarsePointer() ? t("Tap to open your menu") : t("Click to open your menu"), "mine", "above", ["tap"]);
    } else if (tourStep === "panel" && ringsOpen) {
      // Calm Rings: the line over the corner fan, then its wedges; each
      // ringed in turn as its card lights its line.
      const how = tourRingsHow({ views: dockWords.views.length > 0, sound: tourMenuFoot.includes("sound") });
      how.forEach(([key, sel], i) => t2.boxes.push({ key, sel, tone: "mine", turn: i, of: how.length }));
    } else if (tourStep === "foot" && ringsOpen) {
      // Its More, which the card says holds the rest.
      t2.boxes.push({ key: "more", sel: TOUR_RINGS_MORE, tone: "mine" });
    } else if (tourStep === "panel") {
      // What's in it, each ringed in turn as its card lights its line.
      tourMenuRows.forEach(([key, sel], i) => t2.boxes.push({ key, sel: `[data-testid="dock-panel"] ${sel}`, tone: "mine", turn: i, of: tourMenuRows.length }));
    } else if (tourStep === "foot") {
      // The buttons along its foot, the same.
      tourMenuFoot.forEach((k, i) => t2.boxes.push({ key: `foot-${k}`, sel: `[data-testid="dock-panel"] [data-testid="${k === "sound" ? "sound-button" : `${k}-toggle`}"]`, tone: "mine", turn: i, of: tourMenuFoot.length }));
    } else if (tourStep === TOUR_BAR) {
      // The control bar along the foot (the screen's width: the ring
      // inside its edges) and its menu's button at the top right.
      t2.boxes.push({ key: "shell-bar", sel: '[data-testid="shell-bar"]', inset: 8, tone: "mine" });
      t2.boxes.push({ key: "shell-menu", sel: '[data-testid="shell-menu-button"]', tone: "mine" });
      tag("shell-menu", { el: '[data-testid="shell-menu-button"]' }, "The rest of the menu", "mine", "left", ["tap"]);
    }
  }
  const tour3dSig = tourShown ? JSON.stringify(t3) : "";
  const tour2dSig = tourShown ? JSON.stringify(t2) : "";
  const tour2d = React.useMemo(() => (tour2dSig ? JSON.parse(tour2dSig) : null), [tour2dSig]);
  // Where what it names is on the screen, as the camera has it (TourMarks
  // asks at each frame; the canvas's own place read once a frame, sync()).
  const tourPiecesRef = useRef(pieces);
  tourPiecesRef.current = pieces;
  // (The crush card's copies, while they're on the board, and the goal
  // card's Cabeza shown big: their labels follow them.)
  const tourCrushObjRef = useRef(null);
  const tourCabObjRef = useRef(null);
  const tourGeo = React.useMemo(() => {
    const v = new THREE.Vector3();
    let cr = null;
    const ready = () => { const t = three.current; return !!(t.boardGroup && t.camera && t.renderer); };
    const toScreen = (x, y, z) => {
      const t = three.current;
      v.set(x, y, z);
      t.boardGroup.localToWorld(v);
      v.project(t.camera);
      if (v.z > 1) return null; // (behind the camera)
      return { x: cr.left + ((v.x + 1) / 2) * cr.width, y: cr.top + ((1 - v.y) / 2) * cr.height };
    };
    const geo = {
      sync() { cr = ready() ? three.current.renderer.domElement.getBoundingClientRect() : null; },
      rect(at) {
        if (at.el) {
          const e = document.querySelector(at.el);
          if (!e) return null;
          const r = e.getBoundingClientRect();
          // (Less `inset` all round: the piece in the corner, in its box.)
          const k = at.inset || 0;
          return r.width && r.height ? { l: r.left + k, t: r.top + k, r: r.right - k, b: r.bottom - k } : null;
        }
        if (!cr || !ready()) return null;
        const box = { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity };
        const add = (x, y, z) => { const p = toScreen(x, y, z); if (!p) return; box.l = Math.min(box.l, p.x); box.r = Math.max(box.r, p.x); box.t = Math.min(box.t, p.y); box.b = Math.max(box.b, p.y); };
        const addBox = (x0, x1, z0, z1, h) => { for (const x of [x0, x1]) for (const z of [z0, z1]) { add(x, 0, z); if (h) add(x, h, z); } };
        const tall = (p) => (p.type === "square" ? 0 : PIECE_META[p.type] && PIECE_META[p.type].shape === "disc" ? DISC_H * CABEZA_SCALE : (p.z || 1) * PIECE_SCALE);
        const addPiece = (p) => {
          const c = pieceCenter(p);
          const disc = PIECE_META[p.type] && PIECE_META[p.type].shape === "disc";
          const hw = disc ? (DISC_DIAM * CABEZA_SCALE) / 2 : (p.w * PIECE_SCALE) / 2, hd = disc ? hw : (p.h * PIECE_SCALE) / 2;
          addBox(c.x - hw, c.x + hw, c.z - hd, c.z + hd, tall(p));
        };
        const obj = (at.crush && tourCrushObjRef.current && tourCrushObjRef.current[at.crush]) || (at.intro && tourCabObjRef.current);
        const ids = at.pieces || (at.piece ? [at.piece] : null);
        if (obj) {
          // (Each mesh's own box, as it stands now.)
          obj.updateWorldMatrix(true, true);
          obj.traverse((o) => {
            if (!o.isMesh || !o.visible) return;
            if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
            const bb = o.geometry.boundingBox;
            for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
              v.set(x, y, z).applyMatrix4(o.matrixWorld).project(three.current.camera);
              if (v.z > 1) continue;
              const px = cr.left + ((v.x + 1) / 2) * cr.width, py = cr.top + ((1 - v.y) / 2) * cr.height;
              box.l = Math.min(box.l, px); box.r = Math.max(box.r, px); box.t = Math.min(box.t, py); box.b = Math.max(box.b, py);
            }
          });
        } else if (ids) ids.forEach((id) => { const p = tourPiecesRef.current.find((q) => q.id === id); if (p) addPiece(p); });
        else if (at.box) addPiece(at.box);
        else if (at.row != null) {
          // (Up to the top of the tallest piece standing on it: a label
          // set off it clears them.)
          const high = Math.max(0, ...tourPiecesRef.current.filter((p) => p.row <= at.row && at.row < p.row + p.h).map(tall));
          addBox(-OFF_X, BOARD_COLS * SQUARE_SIZE - OFF_X, at.row * SQUARE_SIZE - OFF_Z, (at.row + 1) * SQUARE_SIZE - OFF_Z, high);
        }
        return Number.isFinite(box.l) ? box : null;
      },
      center() { return cr && ready() ? toScreen((BOARD_COLS * SQUARE_SIZE) / 2 - OFF_X, 0, (BOARD_ROWS * SQUARE_SIZE) / 2 - OFF_Z) : null; },
      corners() {
        if (!cr || !ready()) return null;
        const x0 = -OFF_X, x1 = BOARD_COLS * SQUARE_SIZE - OFF_X, z0 = -OFF_Z, z1 = BOARD_ROWS * SQUARE_SIZE - OFF_Z;
        const q = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => toScreen(x, 0, z));
        return q.every(Boolean) ? q : null;
      },
    };
    return geo;
  }, []);
  const tourSubscribe = useCallback((f) => {
    const hooks = three.current.frameHooks;
    if (!hooks) return () => {};
    const run = (now) => { tourGeo.sync(); f(now); };
    hooks.add(run);
    return () => hooks.delete(run);
  }, [tourGeo]);
  // The board's marks, drawn (and the pulsing ones pulsed, at each frame).
  useEffect(() => {
    const t = three.current;
    if (!t.tourGroup) return undefined;
    const group = t.tourGroup;
    clearFeatureGroup(group);
    if (!tour3dSig) return undefined;
    const v = JSON.parse(tour3dSig);
    const pulsing = [];
    const mat = (tone, opacity, pulse, hex) => {
      // (Not tone-mapped: the marks keep their own bright colours.)
      const m = new THREE.MeshBasicMaterial({ color: hex || TOUR_TONES[tone] || TOUR_TONES.mine, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      if (pulse) pulsing.push({ m, base: opacity });
      return m;
    };
    const HALO = 0x160e06;
    const rr = (hw, hd, r) => {
      r = Math.max(0, Math.min(r, hw, hd));
      const sh = new THREE.Shape();
      sh.moveTo(-hw + r, -hd);
      sh.lineTo(hw - r, -hd); sh.quadraticCurveTo(hw, -hd, hw, -hd + r);
      sh.lineTo(hw, hd - r); sh.quadraticCurveTo(hw, hd, hw - r, hd);
      sh.lineTo(-hw + r, hd); sh.quadraticCurveTo(-hw, hd, -hw, hd - r);
      sh.lineTo(-hw, -hd + r); sh.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
      return sh;
    };
    // A flat band round a footprint (half hw by hd, corners r), from o0 to
    // o1 beyond its edge; round a disc, a ring.
    const loop = (hw, hd, r, o0, o1, disc) => {
      let g;
      if (disc) g = new THREE.RingGeometry(hw + o0, hw + o1, 64);
      else { const sh = rr(hw + o1, hd + o1, r + o1); sh.holes.push(rr(hw + o0, hd + o0, r + o0)); g = new THREE.ShapeGeometry(sh, 8); }
      g.rotateX(-Math.PI / 2);
      return g;
    };
    const flat = (geo, m, order) => { const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = order; return mesh; };
    v.rings.forEach((s) => {
      const disc = PIECE_META[s.type] && PIECE_META[s.type].shape === "disc";
      const hw = disc ? (DISC_DIAM * CABEZA_SCALE) / 2 : (s.w * PIECE_SCALE) / 2, hd = disc ? hw : (s.h * PIECE_SCALE) / 2;
      const c = pieceCenter(s);
      const holder = new THREE.Group();
      holder.position.set(c.x, 0.03, c.z);
      const f = s.faint ? 0.45 : 1;
      holder.add(
        flat(loop(hw, hd, 0.12, 0.16, 0.42, disc), mat(s.tone, 0.24 * f, s.pulse), 4), // its glow
        flat(loop(hw, hd, 0.12, 0.035, 0.195, disc), mat(s.tone, 0.6 * f, false, HALO), 5), // a dark edge either side
        flat(loop(hw, hd, 0.12, 0.06, 0.17, disc), mat(s.tone, 0.96 * f, s.pulse), 6),
      );
      holder.userData = { kind: "tour-ring", pieceId: s.id, tone: s.tone, faint: !!s.faint, pulse: !!s.pulse };
      group.add(holder);
    });
    if (v.band) {
      const S = SQUARE_SIZE, W = BOARD_COLS * S;
      const holder = new THREE.Group();
      holder.position.set(W / 2 - OFF_X, 0.025, (v.band.row + 0.5) * S - OFF_Z);
      holder.add(
        flat(new THREE.PlaneGeometry(W - 0.12, S - 0.12).rotateX(-Math.PI / 2), mat(v.band.tone, 0.38, true), 4),
        flat(loop(W / 2 - 0.16, S / 2 - 0.16, 0.1, 0, 0.13, false), mat(v.band.tone, 0.6, false, HALO), 5),
        flat(loop(W / 2 - 0.14, S / 2 - 0.14, 0.1, 0, 0.09, false), mat(v.band.tone, 0.96, false), 6),
      );
      holder.userData = { kind: "tour-band", row: v.band.row };
      group.add(holder);
    }
    const still = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pulse = (now) => { const k = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(now / 230)); pulsing.forEach(({ m, base }) => { m.opacity = base * k; }); };
    const hooks = t.frameHooks;
    if (pulsing.length && !still && hooks) hooks.add(pulse);
    return () => { if (hooks) hooks.delete(pulse); clearFeatureGroup(group); };
  }, [tour3dSig]);
  function restoreTourCam() {
    const saved = tourCamRef.current;
    tourCamRef.current = null;
    if (!saved || awaitingBeginRef.current) return;
    const c = cam.current;
    c.theta = saved.theta; c.phi = saved.phi; c.radius = saved.radius; c.target.copy(saved.target);
    if (saved.dollhouse) c.dollhouse = true;
    glideRef.current = {};
  }
  // Over: the camera back where it was before the tour turned the board,
  // unless the tour ends with a piece of yours picked (keepView: it's
  // looking where you're playing).
  function endTour(keepView) {
    markTourDone();
    setTourStep(null);
    tourFoeBeforeRef.current = null;
    if (keepView) tourCamRef.current = null;
    restoreTourCam();
  }
  /* The room the tour's camera has: the screen less the bars and the
     turn's buttons, and less the card, whichever side of it is bigger
     (under it on a phone, beside it on a wide screen); `margin` more off
     its top and foot where there's room, for the labels. */
  function tourRegion(size, margin = 0) {
    const t = three.current;
    const ins = viewInsetsRef.current || { top: 0, right: 0, bottom: 0, left: 0 };
    const all = { l: ins.left + 12, r: size.w - ins.right - 12, t: ins.top + 12, b: size.h - ins.bottom - (shell ? 12 : 104) };
    let reg = all;
    const cardEl = tourCardRef.current;
    if (cardEl) {
      const cr = cardEl.getBoundingClientRect(), top = t.renderer.domElement.getBoundingClientRect();
      const under = { ...all, t: Math.max(all.t, cr.bottom - top.top + 10) };
      const beside = { ...all, l: Math.max(all.l, cr.right - top.left + 12) };
      const area = (g) => Math.max(0, g.r - g.l) * Math.max(0, g.b - g.t);
      reg = area(beside) > area(under) ? beside : under;
      if (reg.b - reg.t < 140 || reg.r - reg.l < 140) reg = all; // (no room either side: over the whole screen)
    }
    if (margin && reg.b - reg.t > 2 * margin + 200) reg = { ...reg, t: reg.t + margin, b: reg.b - margin };
    return reg;
  }
  /* The tour's view of the whole board (each card; your turn before a
     piece is picked; the other side's turn): from your side, a little
     lower than straight down so the pieces read as themselves, as big as
     it goes in the room the card leaves. Where the camera was before is
     kept, and put back when the tour's over (restoreTourCam), unless a
     view's been chosen meanwhile (glideCamera forgets it). */
  function frameTourBoard() {
    const t = three.current;
    const size = t.getMountSize && t.getMountSize();
    if (!t.camera || !t.renderer || !size) return;
    const c = cam.current;
    if (!tourCamRef.current) tourCamRef.current = { theta: c.theta, phi: c.phi, radius: c.radius, target: c.target.clone(), dollhouse: !!c.dollhouse };
    const x0 = -OFF_X, x1 = BOARD_COLS * SQUARE_SIZE - OFF_X, z0 = -OFF_Z, z1 = BOARD_ROWS * SQUARE_SIZE - OFF_Z;
    const high = Math.max(PIECE_SCALE, ...pieces.map((p) => (p.z || 1) * PIECE_SCALE));
    const theta = tourMine === "dark" ? Math.PI : 0;
    const phi = Math.min(theme.maxPitch ?? 1.25, TOUR_BOARD_PHI);
    const best = fitFootInRegion(theta, phi, [[x0, z0], [x1, z0], [x0, z1], [x1, z1]], high, tourRegion(size, 26), 0.97, zoomMin);
    c.theta = theta; c.phi = phi; c.radius = best.r; c.target.copy(best.target); c.dollhouse = false;
    glideRef.current = {};
  }
  /* The crush card's close-up: the copies and the square the block rolls
     to, from your side and lower than the cards' view, as close as they
     fill most of the room the card leaves; a cut, not a glide (user: "it
     should cut to a zoomed-in example"). The next card glides back out. */
  function cutToTourCrush(site) {
    const t = three.current;
    const size = t.getMountSize && t.getMountSize();
    if (!site || !t.camera || !t.renderer || !size) return;
    const c = cam.current;
    if (!tourCamRef.current) tourCamRef.current = { theta: c.theta, phi: c.phi, radius: c.radius, target: c.target.clone(), dollhouse: !!c.dollhouse };
    const { from, to, cab } = site;
    const r0 = Math.min(from.row, to.row, cab.row) - 0.6, r1 = Math.max(from.row + from.h, to.row + to.h, cab.row + cab.h) + 0.6;
    const c0 = Math.min(from.col, cab.col) - 0.7, c1 = Math.max(to.col + to.w, cab.col + cab.w) + 0.7;
    const foot = [[c0, r0], [c1, r0], [c0, r1], [c1, r1]].map(([cc, rr]) => [cc * SQUARE_SIZE - OFF_X, rr * SQUARE_SIZE - OFF_Z]);
    // (A block's corner rises as it rolls: room for that above it.)
    const high = Math.max(from.w, from.h, from.z) * 1.42 * PIECE_SCALE;
    const theta = tourMine === "dark" ? Math.PI : 0;
    const phi = Math.min(theme.maxPitch ?? 1.25, TOUR_CRUSH_PHI);
    const best = fitFootInRegion(theta, phi, foot, high, tourRegion(size, 24), 0.72, zoomMin);
    c.theta = theta; c.phi = phi; c.radius = best.r; c.target.copy(best.target); c.dollhouse = false;
    const v = c.view;
    v.theta = c.theta; v.phi = c.phi; v.radius = c.radius; v.target.copy(c.target);
    glideRef.current = null;
  }
  /* The lesson's camera (user: "it'll kind of zoom in on it a little
     bit"): the piece and every square it can move to now, with board round
     them, in the middle of the room the card leaves, as close as they fill
     three fifths of it, from a little lower than straight down so the
     piece reads as itself; the heading kept. */
  function frameTourPiece(piece) {
    const t = three.current;
    const size = t.getMountSize && t.getMountSize();
    if (!piece || !t.camera || !t.renderer || !size) return;
    const c = cam.current;
    if (!tourCamRef.current) tourCamRef.current = { theta: c.theta, phi: c.phi, radius: c.radius, target: c.target.clone(), dollhouse: !!c.dollhouse };
    const left = Math.max(1, turnBudget() - (turnLocked && selectedId === piece.id ? stepsUsed : 0));
    // A square of board round the piece and round every square it can go
    // to, and at least four squares across, so a piece hemmed in is still
    // seen where it stands.
    let r0 = piece.row - 1, r1 = piece.row + piece.h + 1, c0 = piece.col - 1, c1 = piece.col + piece.w + 1;
    let high = (piece.z || 1) * PIECE_SCALE;
    Object.values(legalMovesFor(pieces, piece, left)).map((m) => m.candidate).filter(Boolean).forEach((b) => {
      r0 = Math.min(r0, b.row - 1); r1 = Math.max(r1, b.row + b.h + 1);
      c0 = Math.min(c0, b.col - 1); c1 = Math.max(c1, b.col + b.w + 1);
      high = Math.max(high, (b.z || 1) * PIECE_SCALE);
    });
    // (The arcs over it reach a little higher.)
    high += 0.9;
    const grow = (a, b) => { const d = Math.max(0, 4 - (b - a)) / 2; return [a - d, b + d]; };
    [r0, r1] = grow(r0, r1); [c0, c1] = grow(c0, c1);
    const x0 = c0 * SQUARE_SIZE - OFF_X, x1 = c1 * SQUARE_SIZE - OFF_X;
    const z0 = r0 * SQUARE_SIZE - OFF_Z, z1 = r1 * SQUARE_SIZE - OFF_Z;
    const foot = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]];
    const phi = Math.min(theme.maxPitch ?? 1.25, TOUR_PHI);
    const reg = tourRegion(size);
    // In on it, always, a little (user: "it'll kind of zoom in on it a
    // little bit ... if they click on the OPA, it'll zoom in on the OPA"):
    // from the whole board as it fills the room the card leaves, seen from
    // here, a fifth of the way in at least, half at most (not right down on
    // it). It was no nearer than 0.62 of where the camera stood before the
    // tour, further out than the board's own view on a desktop or a
    // foldable with large text: no nearer at all there.
    const bx0 = -OFF_X, bx1 = BOARD_COLS * SQUARE_SIZE - OFF_X, bz0 = -OFF_Z, bz1 = BOARD_ROWS * SQUARE_SIZE - OFF_Z;
    const tallest = Math.max(PIECE_SCALE, ...pieces.map((p) => (p.z || 1) * PIECE_SCALE));
    const whole = fitFootInRegion(c.theta, phi, [[bx0, bz0], [bx1, bz0], [bx0, bz1], [bx1, bz1]], tallest, reg, 0.97, zoomMin).r;
    // In, never out: zoomed in closer already, it stays as close (user, of
    // a laptop, a piece picked in the store's tour: "it zooms way out from
    // the screen. It needs to be zoomed in").
    const near = Math.max(zoomMin, 0.5 * whole), far = Math.min(Math.max(near, 0.8 * whole), Math.max(zoomMin, c.radius));
    // Aimed from the distance it ends at (user, a piece picked: "the camera
    // zooms to where the board is and the selected piece is almost off the
    // screen to the right"). Aimed from the tour's own distance and left
    // nearer, what it framed slid off the room's middle, the further the
    // nearer it was, away from the card: from the left of a wide screen,
    // to its right edge. Too near for the piece and its moves to fit the
    // room, the piece itself in the middle of it.
    let best = fitFootInRegion(c.theta, phi, foot, high, reg, 0.6, Math.min(near, far), far);
    if (!best.inside) {
      const own = [[piece.col, piece.row], [piece.col + piece.w, piece.row], [piece.col, piece.row + piece.h], [piece.col + piece.w, piece.row + piece.h]];
      best = fitFootInRegion(c.theta, phi, own.map(([cc, rr]) => [cc * SQUARE_SIZE - OFF_X, rr * SQUARE_SIZE - OFF_Z]), (piece.z || 1) * PIECE_SCALE, reg, 0.6, best.r, best.r);
    }
    c.phi = phi; c.radius = best.r; c.target.copy(best.target); c.dollhouse = false;
    glideRef.current = {};
  }
  /* The other side's move, watched (user: "The camera should slowly pan in
     to watch the opponent's piece move so the user can see it happening
     rather than react after the move is almost completed"): the pieces it
     moves, where each step takes them, and board round them, as close as
     they fill most of the room the card leaves, from your side and lower
     than the lessons' look so the roll reads. `boxes`: every place
     they stand, before, between and after; `ms`, the glide. */
  function frameTourBoxes(boxes, ms) {
    const t = three.current;
    const size = t.getMountSize && t.getMountSize();
    if (!boxes.length || !t.camera || !t.renderer || !size) return;
    const c = cam.current;
    if (!tourCamRef.current) tourCamRef.current = { theta: c.theta, phi: c.phi, radius: c.radius, target: c.target.clone(), dollhouse: !!c.dollhouse };
    // (Half a square of board round them, three across at least: in close,
    // a phone's narrow screen being what it fits to.)
    let r0 = Infinity, r1 = -Infinity, c0 = Infinity, c1 = -Infinity, high = PIECE_SCALE;
    boxes.forEach((b) => {
      r0 = Math.min(r0, b.row - 0.5); r1 = Math.max(r1, b.row + b.h + 0.5);
      c0 = Math.min(c0, b.col - 0.5); c1 = Math.max(c1, b.col + b.w + 0.5);
      // (A block's corner rises as it rolls.)
      high = Math.max(high, Math.max(b.w, b.h, b.z || 1) * 1.42 * PIECE_SCALE);
    });
    const grow = (a, b) => { const d = Math.max(0, 3 - (b - a)) / 2; return [a - d, b + d]; };
    [r0, r1] = grow(r0, r1); [c0, c1] = grow(c0, c1);
    const foot = [[c0, r0], [c1, r0], [c0, r1], [c1, r1]].map(([cc, rr]) => [cc * SQUARE_SIZE - OFF_X, rr * SQUARE_SIZE - OFF_Z]);
    const phi = Math.min(theme.maxPitch ?? 1.25, TOUR_FOE_PHI);
    // (In close, as the crush card's example: only the world's own nearest.)
    const best = fitFootInRegion(c.theta, phi, foot, high, tourRegion(size, 24), 0.8, zoomMin);
    c.phi = phi; c.radius = best.r; c.target.copy(best.target); c.dollhouse = false;
    glideRef.current = { ms };
  }
  // Its turn as planned, played through on paper: where each step puts it.
  function tourPlanBoxes(planSteps) {
    let sim = pieces;
    const boxes = [];
    for (const st of planSteps) {
      const p = sim.find((q) => q.id === st.pieceId);
      if (!p) break;
      boxes.push(p);
      const m = legalMovesFor(sim, p)[st.dir];
      if (!m || !m.candidate) break;
      const moved = { ...p, ...m.candidate };
      sim = sim.map((q) => (q.id === p.id ? moved : q));
      boxes.push(moved);
    }
    return boxes;
  }
  // ...and once it's moved, what it moved, from where to where (the card
  // that says so is taller: the view fitted to what it leaves).
  function frameTourFoeMoved() {
    const before = tourFoeBeforeRef.current || [];
    const boxes = [];
    before.forEach((b) => {
      const now = pieces.find((p) => p.id === b.id);
      if (now && !(now.row === b.row && now.col === b.col && now.w === b.w && now.h === b.h && now.z === b.z)) boxes.push(b, now);
    });
    if (boxes.length) frameTourBoxes(boxes, 900);
    else frameTourBoard();
  }
  // Each step's view, a frame on (the card in its place first): the board,
  // or the piece you've picked in your first turn (again after each move
  // it makes). A piece of yours picked once that turn's over, the tour's
  // done (its own card says it from there).
  useEffect(() => {
    if (!tourStep) return undefined;
    if (tourStep === "foe" && currentPlayer === tourMine && selectedPiece && selectedPiece.owner === tourMine) { endTour(true); return undefined; }
    if (!tourShown) return undefined;
    const raf = requestAnimationFrame(() => {
      if (tourYours) frameTourPiece(selectedPiece);
      else if (tourStep === "crush" && tourCrushSite) cutToTourCrush(tourCrushSite);
      // (The other side's move: watched where it's played, then framed
      // from where to where.)
      else if (tourStep === "foe" && aiDirsRef.current && aiDirsRef.current.watched) return;
      else if (tourStep === "foe" && currentPlayer === tourMine && tourFoeBeforeRef.current) frameTourFoeMoved();
      // (The menu's cards: the board stays as it was.)
      else if (TOUR_MENU.includes(tourStep) || tourStep === TOUR_BAR) return;
      else if (!(tourStep === "pieces" && selectedId)) frameTourBoard();
    });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourStep, tourShown, selectedId, tourYours && turnLocked ? stepsUsed : -1, tourStep === "foe" ? currentPlayer : null]);
  /* The close-up's crush, played over and over while the card's up: copies
     of the pieces' own meshes (the world's own look) in a group of their
     own, at tourCrushSite. The two come in; the block rolls east onto the
     Cabeza's square about its edge, as the game's rolls go (pivotFor), and
     the Cabeza is pressed flat under it as it comes down; a red ring
     bursts from the square; held; both fade, and again. The real pieces,
     and the game, are never touched. */
  const tourCrushRef = useRef(null);
  useEffect(() => {
    const t = three.current;
    const site = tourShown && tourStep === "crush" ? tourCrushSite : null;
    if (!site || !t.boardGroup || !t.pieceGroup || !t.frameHooks) return undefined;
    const group = new THREE.Group();
    group.userData = { kind: "tour-crush" };
    group.position.copy(t.pieceGroup.position);
    group.quaternion.copy(t.pieceGroup.quaternion);
    group.scale.copy(t.pieceGroup.scale);
    // A copy of a piece's meshes moved from where it stands to `state` (the
    // same shape, the same way up, the same materials: a world's own
    // shaders, its wood, come along, and nothing new is compiled).
    const copyOf = (id, state) => {
      const real = pieces.find((p) => p.id === id);
      const parts = t.pieceGroup.children.filter((c) => c.userData.pieceId === id);
      if (!real || !parts.length) return null;
      const a = pieceCenter(real), b = pieceCenter(state);
      const root = new THREE.Group();
      parts.forEach((part) => {
        const c = part.clone(true);
        c.traverse((o) => { o.userData = { kind: "tour-crush" }; o.raycast = () => {}; });
        c.position.x += b.x - a.x;
        c.position.z += b.z - a.z;
        root.add(c);
      });
      return root;
    };
    const cabCopy = copyOf(site.cabId, site.cab), blockCopy = copyOf(site.blockId, site.from);
    if (!cabCopy || !blockCopy) return undefined;
    // The Cabeza pressed flat from its foot: it hangs in a holder on the board under its middle.
    const cc = pieceCenter(site.cab);
    const cabHolder = new THREE.Group();
    cabHolder.position.set(cc.x, 0, cc.z);
    cabCopy.position.set(-cc.x, 0, -cc.z);
    cabHolder.add(cabCopy);
    // The block turns about the edge it rolls over; inside that, it grows
    // and shrinks about its own foot.
    const pv = pivotFor(site.from, "E");
    const bc = pieceCenter(site.from);
    const blockHolder = new THREE.Group();
    blockHolder.position.copy(pv.point);
    const blockGrow = new THREE.Group();
    blockGrow.position.set(bc.x - pv.point.x, -pv.point.y, bc.z - pv.point.z);
    blockCopy.position.x -= bc.x;
    blockCopy.position.z -= bc.z;
    blockGrow.add(blockCopy);
    blockHolder.add(blockGrow);
    tourCrushObjRef.current = { block: blockCopy, cab: cabCopy };
    // The burst: a red ring flat on the square.
    const burstMat = new THREE.MeshBasicMaterial({ color: TOUR_TONES.foe, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const burst = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.5, 48).rotateX(-Math.PI / 2), burstMat);
    burst.position.set(cc.x, 0.05, cc.z);
    burst.renderOrder = 8;
    group.add(cabHolder, blockHolder, burst);
    t.boardGroup.add(group);
    const state = { loops: 0, phase: "in", roll: 0, press: 0 };
    tourCrushRef.current = state;
    const t0 = performance.now();
    const ease = (e) => (e < 0.5 ? 2 * e * e : 1 - Math.pow(-2 * e + 2, 2) / 2);
    const k01 = (v) => Math.max(0, Math.min(1, v));
    const frame = (now) => {
      const all = Math.max(0, now - t0), ms = all % TOUR_CRUSH_LOOP_MS;
      state.loops = Math.floor(all / TOUR_CRUSH_LOOP_MS);
      // in (grown up out of the board, a touch past full), held, out
      // (shrunk away): by scale, not fading, so they stay solid and their
      // shadows go with them
      const gin = k01(ms / 380), gout = k01((ms - TOUR_CRUSH_OUT_AT) / 330);
      const k = Math.max(0.0001, Math.min(1 + 2.2 * Math.pow(gin - 1, 3) + 1.2 * Math.pow(gin - 1, 2), 1 - gout * gout * (3 - 2 * gout)));
      blockGrow.scale.setScalar(k);
      // the roll
      const roll = k01((ms - TOUR_CRUSH_ROLL_AT) / TOUR_CRUSH_ROLL_MS);
      const e = ease(roll), sm = e * e * (3 - 2 * e);
      blockHolder.setRotationFromAxisAngle(pv.axis, pv.angle * e);
      blockHolder.position.copy(pv.point).addScaledVector(pv.dirVec, pv.residual * sm * sm);
      // pressed flat as the block comes down on it (its second half)
      const press = Math.pow(k01((roll - 0.55) / 0.45), 2);
      cabHolder.scale.set(k * (1 + 0.24 * press), k * Math.max(0.06, 1 - 0.94 * press), k * (1 + 0.24 * press));
      // the ring, as it lands
      const b = k01((ms - TOUR_CRUSH_ROLL_AT - TOUR_CRUSH_ROLL_MS) / 700);
      burst.scale.setScalar(0.7 + 1.7 * b);
      burstMat.opacity = b > 0 && b < 1 ? 0.95 * (1 - b) : 0;
      state.phase = ms < TOUR_CRUSH_ROLL_AT ? "in" : roll < 1 ? "roll" : ms < TOUR_CRUSH_OUT_AT ? "crushed" : "out";
      state.roll = roll;
      state.press = press;
    };
    t.frameHooks.add(frame);
    return () => {
      t.frameHooks.delete(frame);
      t.boardGroup.remove(group);
      burst.geometry.dispose();
      burstMat.dispose();
      tourCrushRef.current = null;
      tourCrushObjRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourCrushSite, tourShown, tourStep]);
  /* The goal card's Cabeza, shown big first (user, of "This disc is your
     Cabeza": "start it with an enlarged image of it and then have it zoom
     down back into where it belongs on the board to kind of really
     emphasize to them what it is that they're looking at"). As the card
     comes up, a copy of your Cabeza's own meshes (as the crush card's
     copies) grows in big in the middle of the room the card leaves, tipped
     back to show its rim and rocking a little, its label under it; then
     down it comes, shrinking and laying flat, into its ring on its square,
     a little hop as it lands; the real one (hidden till then) takes over,
     and the arrow to the row you win on is drawn from it. Each time the
     card comes up; not with reduced motion (the card as it was). */
  const tourCabRef = useRef(null);
  useEffect(() => {
    const t = three.current;
    const still = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cab = tourShown && tourStep === "goal" && !still ? pieces.find((p) => p.owner === tourMine && p.type === "cabeza") : null;
    if (!cab || !t.boardGroup || !t.pieceGroup || !t.frameHooks || !t.camera || !t.getMountSize) return undefined;
    const real = () => t.pieceGroup.children.filter((o) => o.userData.pieceId === cab.id);
    const parts = real();
    if (!parts.length) return undefined;
    // Its middle (in the pieces' own frame) and its width across (in the world).
    t.pieceGroup.updateWorldMatrix(true, true);
    const wb = new THREE.Box3();
    parts.forEach((o) => wb.expandByObject(o));
    const across = Math.max(0.05, wb.max.x - wb.min.x, wb.max.z - wb.min.z);
    const mid = t.pieceGroup.worldToLocal(wb.getCenter(new THREE.Vector3()));
    const group = new THREE.Group();
    group.userData = { kind: "tour-cab" };
    group.position.copy(t.pieceGroup.position);
    group.quaternion.copy(t.pieceGroup.quaternion);
    group.scale.copy(t.pieceGroup.scale);
    // The copy turns and grows about its middle (holder); inside, as it stands.
    const holder = new THREE.Group(), inner = new THREE.Group();
    inner.position.copy(mid).multiplyScalar(-1);
    const casters = [];
    parts.forEach((o) => {
      const c = o.clone(true);
      c.visible = true;
      c.traverse((x) => {
        x.userData = { kind: "tour-cab" };
        x.raycast = () => {};
        // (No shadow till it's nearly down: one cast from up near the camera only blots the board.)
        if (x.isMesh && x.castShadow) { casters.push(x); x.castShadow = false; }
      });
      inner.add(c);
    });
    holder.add(inner);
    holder.position.copy(mid);
    group.add(holder);
    t.boardGroup.add(group);
    parts.forEach((o) => { o.visible = false; });
    const state = { phase: "in", px: 0, realPx: 0, x: 0, y: 0, realX: 0, realY: 0 };
    tourCabRef.current = state;
    tourCabObjRef.current = holder;
    setTourCabIntro(true);
    const UP = new THREE.Vector3(0, 1, 0);
    const endW = new THREE.Vector3(), startW = new THREE.Vector3(), atW = new THREE.Vector3(), dir = new THREE.Vector3(), axis = new THREE.Vector3(), scr = new THREE.Vector3();
    const qG = new THREE.Quaternion(), qGi = new THREE.Quaternion(), qR = new THREE.Quaternion();
    const LAND_AT = TOUR_CAB_DOWN_AT + TOUR_CAB_DOWN_MS, END_AT = LAND_AT + TOUR_CAB_SETTLE_MS;
    // (Tests may slow it down to look at it: __EC_TEST_TOUR_CAB_SLOW__.)
    const slow = (typeof window !== "undefined" && window.__EC_TEST_HOOKS__ && window.__EC_TEST_TOUR_CAB_SLOW__) || 1;
    const t0 = performance.now();
    let done = false, shadows = false;
    const finish = () => {
      if (done) return;
      done = true;
      t.frameHooks.delete(frame);
      t.boardGroup.remove(group);
      real().forEach((o) => { o.visible = true; });
      tourCabRef.current = null;
      tourCabObjRef.current = null;
      setTourCabIntro(false);
    };
    function frame(now) {
      if (done) return;
      const ms = (now - t0) / slow;
      if (ms >= END_AT) { finish(); return; }
      const cam = t.camera, size = t.getMountSize();
      if (!size || !size.w || !size.h) return;
      // (A piece drawn again meanwhile is hidden too, till this one's down.)
      real().forEach((o) => { o.visible = false; });
      group.updateWorldMatrix(true, false);
      const tanH = Math.tan((cam.fov * Math.PI) / 360);
      // Where it comes down to: its own middle, in the world.
      endW.copy(mid);
      group.localToWorld(endW);
      const dEnd = cam.position.distanceTo(endW);
      // Where it's shown: the middle of the room the card leaves, a little
      // over halfway from the camera to its square, as wide as fits.
      const reg = tourRegion(size, 24);
      const cx = (reg.l + reg.r) / 2, cy = (reg.t + reg.b) / 2;
      dir.set((cx / size.w) * 2 - 1, 1 - (cy / size.h) * 2, 0.5).unproject(cam).sub(cam.position).normalize();
      const d0 = 0.55 * dEnd;
      startW.copy(cam.position).addScaledVector(dir, d0);
      const wantPx = Math.min(TOUR_CAB_MAX_PX, 0.42 * (reg.r - reg.l), 0.36 * (reg.b - reg.t));
      const s0 = Math.max(1, (wantPx * 2 * d0 * tanH) / (size.h * across));
      // How far through: grown in (a touch past full, as the crush card's
      // copies), held, brought down (eased both ways), a hop as it lands.
      let e = 0, grow = 1, hop = 0;
      if (ms < TOUR_CAB_IN_MS) {
        const u = ms / TOUR_CAB_IN_MS;
        grow = Math.max(0.0001, 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2));
        state.phase = "in";
      } else if (ms < TOUR_CAB_DOWN_AT) state.phase = "hold";
      else if (ms < LAND_AT) {
        const u = (ms - TOUR_CAB_DOWN_AT) / TOUR_CAB_DOWN_MS;
        e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        state.phase = "down";
      } else {
        e = 1;
        const u = (ms - LAND_AT) / TOUR_CAB_SETTLE_MS;
        hop = Math.sin(Math.PI * u) * (1 - u) * across * 0.16;
        state.phase = "settle";
      }
      if (!shadows && e > 0.6) { shadows = true; casters.forEach((x) => { x.castShadow = true; }); }
      // Placed: from where it's shown to its square, a little up as it lands.
      atW.copy(startW).lerp(endW, e).addScaledVector(UP, hop);
      // Tipped back about the screen's level (its near edge up, the rim
      // showing), the way it leans swinging slowly round, all of it gone
      // as it lies down.
      axis.set(1, 0, 0).applyQuaternion(cam.quaternion);
      axis.y = 0;
      if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0);
      axis.normalize().applyAxisAngle(UP, 0.45 * Math.sin((ms / 2600) * Math.PI * 2) * (1 - e));
      qR.setFromAxisAngle(axis, -TOUR_CAB_TILT * (1 - e));
      group.getWorldQuaternion(qG);
      qGi.copy(qG).invert();
      holder.quaternion.copy(qGi).multiply(qR).multiply(qG);
      holder.position.copy(atW);
      group.worldToLocal(holder.position);
      const s = (s0 + (1 - s0) * e) * grow;
      holder.scale.setScalar(s);
      group.updateMatrixWorld(true);
      // (For the tests: how big it shows, and where, against the real one.)
      const pxAt = (d) => (size.h / (2 * d * tanH)) * across;
      scr.copy(atW).project(cam);
      state.x = (scr.x + 1) * 0.5 * size.w; state.y = (1 - scr.y) * 0.5 * size.h;
      state.px = s * pxAt(cam.position.distanceTo(atW));
      scr.copy(endW).project(cam);
      state.realX = (scr.x + 1) * 0.5 * size.w; state.realY = (1 - scr.y) * 0.5 * size.h;
      state.realPx = pxAt(dEnd);
    }
    t.frameHooks.add(frame);
    return finish;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourShown, tourStep]);
  /* Its moments: your turn come round, then gone (the other side's turn,
     its pieces as it begins kept, to show what it moved; its card stays
     until it's put away, or a piece is picked on your next turn). A game
     ended, set aside or played back ends it too. */
  useEffect(() => {
    if (!tourStep) return;
    if (!isPlaying || awaitingBegin || replaying || onlineRef.current || !aiPlayer) { endTour(); return; }
    if (tourStep === "pieces") {
      if (currentPlayer === tourMine) tourSawMineRef.current = true;
      else if (tourSawMineRef.current) {
        tourFoeBeforeRef.current = pieces.filter((p) => p.owner === tourFoe).map((p) => ({ ...p }));
        setTourStep("foe");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourStep, currentPlayer, isPlaying, awaitingBegin, replaying, aiPlayer]);
  /* The menu's cards keep with the menu (TOUR_MENU): opened (a tap on the
     piece in the corner, or Open it), the card for what's inside; put
     away (a tap outside it), the card for the piece again. Moved to the
     control bar (its Control bar, shown for now: user, "there should be a
     way back, or just to have it show it temporarily while you're doing
     the tutorial"), the bar's own card; back in the classic dock (Back to
     the tour, or the bar's Use the classic dock), the card it was on, the
     menu open again. */
  useEffect(() => {
    const st = tourStepRef.current;
    const out = dockView === "panel" || ringsOpen;
    if (st === "menu" && out) setTourStep("panel");
    else if ((st === "panel" || st === "foot") && !out) setTourStep("menu");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dockView, ringsOpen]);
  const tourBarFromRef = useRef(null);
  useEffect(() => {
    if (shell && TOUR_MENU.includes(tourStep)) { tourBarFromRef.current = tourStep; setTourStep(TOUR_BAR); }
    else if (!shell && tourStep === TOUR_BAR) {
      const back = tourBarFromRef.current || "foot";
      if (back !== "menu") reopenDockMenu();
      setTourStep(back);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shell, tourStep]);
  if (typeof window !== "undefined" && window.__EC_TEST_HOOKS__) {
    window.__EC_TEST_TOUR__ = () => ({
      step: tourStep,
      framed: !!tourCamRef.current,
      saved: tourCamRef.current ? { theta: tourCamRef.current.theta, phi: tourCamRef.current.phi, radius: tourCamRef.current.radius } : null,
      mine: tourMine,
      marks: tourShown ? { rings: t3.rings.map((r) => ({ id: r.id, tone: r.tone, pulse: !!r.pulse, faint: !!r.faint })), band: t3.band, arrows: t2.arrows.map((a) => ({ key: a.key, tone: a.tone })), tags: t2.tags.map((g) => g.text), boxes: t2.boxes.map((b) => b.key), orbit: t2.orbit } : null,
      // (the crush card's close-up: where, and how far through its play)
      crush: tourCrushRef.current ? { ...tourCrushRef.current, cab: tourCrushSite && { row: tourCrushSite.cab.row, col: tourCrushSite.cab.col }, block: tourCrushSite && tourCrushSite.blockId } : null,
      // (the goal card's Cabeza shown big, while it is: phase, how wide it shows and where, and the real one's)
      cabIntro: tourCabRef.current ? { ...tourCabRef.current } : null,
    });
    window.__EC_TEST_TO_MOVE__ = () => currentPlayer; // (whose turn it is: "dark" or "light")
    // (The tour has no skip, user: "completely remove the skip the tutorial
    // button": a test that's about the game, not the tour, ends it here.)
    window.__EC_TEST_END_TOUR__ = () => { if (ringsRef.current) ringsRef.current.close(); if (dockView === "panel") setDockView("corner"); endTour(); };
    // (The rules in play: the laws, the board, its holes and cut squares.)
    window.__EC_TEST_RULES__ = () => ({ laws: { ...ACTIVE_LAWS }, board: getBoardDimensions(), holes: BLACK_HOLES.length, missing: MISSING_SQUARES.length, byHand: startByHand });
  }
  const cornerColumnUnderFloats = cornerStack && (endTurnFloat || undoMoveFloat);
  const cornerColumnCovered = cornerControlsCovered || cornerColumnUnderFloats;
  // (The piece card's place, measured below everything at the lower left.)
  useLayoutEffect(() => {
    if (!pieceCardShown || typeof document === "undefined") return undefined;
    const measure = () => {
      // (On a desktop the now-playing strip too, so the card sits above it;
      // on a phone the strip is the pause chip at the top of the column, and
      // it's the chip that climbs above the card, below.)
      const sel = '[data-testid="focus-corner"], [data-testid="room-view-corner"], [data-testid="action-corner"], [data-testid="dock-corner"], [data-testid="how-to-play"], [data-fullscreen-toggle], [data-testid="turn-buttons-float"]' + (cornerStack ? "" : ', [data-testid="music-chip"]');
      let top = Infinity;
      document.querySelectorAll(sel).forEach((el) => {
        const r = el.getBoundingClientRect();
        // (Only what's showing, at the lower left, where the card goes.)
        if (!r.width || !r.height || r.left > 260 || r.top < window.innerHeight * 0.45) return;
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) return;
        top = Math.min(top, r.top);
      });
      setPieceCardBottom(top === Infinity ? 66 : Math.max(66, Math.round(window.innerHeight - top + 10)));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [pieceCardShown, selectedId, endTurnFloat, undoMoveFloat, cornerStack]);
  /* On a phone the pause chip, at the top of the corner's column, climbs
     above the piece card while the card shows (user: the chip lay on the
     card's top corner), measured from the card as it shows and as it moves,
     and slides back down when the card goes. */
  const [musicChipLift, setMusicChipLift] = useState(0);
  useLayoutEffect(() => {
    // (Only while the card's in its own place at the lower left.)
    if (!cornerStack || shell || !pieceCardShown || pieceCardSpot || typeof document === "undefined") { setMusicChipLift(0); return undefined; }
    const measure = () => {
      const card = document.querySelector('[data-testid="piece-card"]');
      const r = card && card.getBoundingClientRect();
      const want = r && r.height ? Math.round(window.innerHeight - r.top + 8) : 0;
      setMusicChipLift(Math.max(0, want - musicChipBottom));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [cornerStack, shell, pieceCardShown, selectedId, pieceCardBottom, musicChipBottom, pieceCardSpot]);
  /* Where the piece card sits (user, of the 1×3 Block's card over the
     piece: "Piece guide cards will have to be moved so it doesn't cover up
     the piece that is currently selected"). In its own place at the lower
     left (pieceCardBottom) unless that covers the chosen piece on the
     screen (pieceScreenRect); then in the corner that covers it least,
     clear of the screen's own controls where it can be: the top left
     under the corner's tab first, then the right side's top and foot.
     Looked at a few times a second as the view moves (the frame hooks),
     and left where it is while it's clear, so it doesn't hop about; back
     in its own place when it next comes. pieceCardSpot: null (its own
     place), or { key, style }. */
  useEffect(() => {
    if (!pieceCardShown || shell || typeof document === "undefined") { setPieceCardSpot(null); return undefined; }
    const t3 = three.current;
    const EDGE = 18, PAD = 8;
    const BUSY = '[data-testid="corner-menu-tab"], [data-testid="ciudad-time-chip"], [data-testid="dock-corner"], [data-testid="turn-buttons-float"], [data-testid="points-counter"], [data-testid="check-alert"], [data-testid="check-alert-recall"], [data-testid="music-chip"], [data-testid="lab-hud"], [data-testid="action-corner"], [data-testid="how-to-play"], [data-testid="room-view-corner"], [data-testid="focus-corner"], [data-fullscreen-toggle]';
    let last = -1e9;
    const look = (now) => {
      if (now - last < 140) return;
      last = now;
      const card = document.querySelector('[data-testid="piece-card"]');
      const pr0 = card && pieceScreenRect(selectedId);
      if (!pr0) return;
      const pr = { left: pr0.left - PAD, top: pr0.top - PAD, right: pr0.right + PAD, bottom: pr0.bottom + PAD };
      // Clear where it is: it stays.
      if (!overlapArea(card.getBoundingClientRect(), pr)) return;
      const vw = window.innerWidth, vh = window.innerHeight, w = card.offsetWidth, h = card.offsetHeight;
      const taken = [];
      document.querySelectorAll(BUSY).forEach((el) => {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) return;
        taken.push(r);
      });
      // A corner's top: under what's at the top of the screen there (the
      // tab, the City's clock); its foot: above what's at the foot.
      const under = (x0, x1) => taken.reduce((y, r) => (r.right > x0 && r.left < x1 && r.top < vh * 0.25 && r.bottom < vh * 0.45 ? Math.max(y, r.bottom + 10) : y), 14);
      const over = (x0, x1) => taken.reduce((y, r) => (r.right > x0 && r.left < x1 && r.top > vh * 0.55 && r.bottom > vh * 0.75 ? Math.min(y, r.top - 10) : y), vh - 66);
      const L = [EDGE, EDGE + w], R = [vw - EDGE - w, vw - EDGE];
      const ownTop = vh - pieceCardBottom - h, tl = under(...L), tr = under(...R), br = over(...R);
      const spots = [
        { key: "own", style: null, rect: { left: L[0], right: L[1], top: ownTop, bottom: ownTop + h } },
        { key: "top-left", style: { left: EDGE, top: tl }, rect: { left: L[0], right: L[1], top: tl, bottom: tl + h } },
        { key: "top-right", style: { right: EDGE, top: tr }, rect: { left: R[0], right: R[1], top: tr, bottom: tr + h } },
        { key: "foot-right", style: { right: EDGE, bottom: vh - br }, rect: { left: R[0], right: R[1], top: br - h, bottom: br } },
      ];
      // (Covering the piece counts far more than covering a control; off
      // the screen's foot, not at all; the order breaks a tie.)
      const score = (sp, i) => (sp.rect.bottom > vh - 4 ? 1e12 : 0) + overlapArea(sp.rect, pr) * 1000 + taken.reduce((a, r) => a + overlapArea(sp.rect, r), 0) + i;
      let best = spots[0], bestScore = Infinity;
      spots.forEach((sp, i) => { const v = score(sp, i); if (v < bestScore) { best = sp; bestScore = v; } });
      const want = best.style ? { key: best.key, style: best.style } : null;
      const had = pieceCardSpotRef.current;
      if (JSON.stringify(want) !== JSON.stringify(had)) setPieceCardSpot(want);
    };
    if (t3 && t3.frameHooks) t3.frameHooks.add(look);
    // (And once as it shows, the board still or not.)
    const first = requestAnimationFrame(() => requestAnimationFrame(() => { last = -1e9; look(performance.now()); }));
    return () => { cancelAnimationFrame(first); if (t3 && t3.frameHooks) t3.frameHooks.delete(look); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pieceCardShown, shell, selectedId, pieceCardBottom]);

  /* ------------------------- scene setup ------------------------- */
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    scene.background = null;
    /* The frame's matrices are worked out once, in the loop below, before
       the shadow check (shadow-watch.js) and the drawing, rather than a
       second time inside render(). Nothing else draws this scene. */
    scene.autoUpdate = false;

    /* near raised 0.1 -> 1: a conservative fix for a reported depth-
       sort/z-fighting glitch (a piece briefly rendering in front of
       something it should be behind, most visible during board
       rotation) — nothing here ever needs the camera closer than
       ZOOM_MIN (9) to its target, so this loses no legitimate close-up
       range, while cutting the near:far ratio the depth buffer has to
       resolve by 10x, which is where the spare precision actually goes.
       Doesn't touch any piece material/geometry — see themes/standard.js
       for why that surface was deliberately left alone before. */
    const BASE_FOV = 42;
    const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 1, 200);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    // The device's tier caps the pixel ratio (device-fit.js): 2 on a
    // computer, 1.75 on a phone, 1.25 on the weakest.
    const fit = quality();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, fit.dprCap));
    renderer.shadowMap.enabled = true;
    /* The shadows are drawn when something casting them changes, not on
       every frame (shadow-watch.js). ?shadows=always draws them every
       frame, as before, to compare. */
    const shadowsAlways = typeof window !== "undefined" && /[?&]shadows=always(&|$)/.test(window.location.search);
    renderer.shadowMap.autoUpdate = shadowsAlways;
    const shadowsChanged = shadowsAlways ? null : createShadowWatch();
    /* Back to PCFSoftShadowMap after VSMShadowMap turned out to cost
       more than expected. The reasoning that led to VSM undersold what
       "once, in a separate pass" actually meant: that blur pass runs
       every frame the shadow map updates (Three.js defaults to
       recomputing it continuously), not a one-time setup cost — so
       pairing it with mapSize 4096 (4x the texels to blur) and
       blurSamples 16 (2x the samples per texel) meant a real,
       continuous per-frame cost, most visible exactly where it was
       reported: dragging the camera, which forces a fresh render every
       frame with nothing to amortize it against. PCF's softening is
       inline instead — a handful of extra samples taken at the exact
       point being shaded, during the render that's happening anyway —
       which is why it doesn't carry the same recurring full-texture
       cost. mapSize stays at 4096 below; that resolution bump is cheap
       under PCF specifically, since it's still just a depth-only
       render target, not the input to a per-frame blur pass. */
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    /* Tone mapping, added after measuring the actual rendered output
       during a roll: the light pieces' lit faces were reaching 255 —
       pure white, and BRIGHTER than the board's own 251 — while no
       tone mapping was configured at all. With NoToneMapping (the
       default) anything the lighting drives above 1.0 is simply
       clamped, so those faces weren't just bright, they were CLIPPED:
       a flat, featureless patch with no shading gradient across it.

       That matters for the deformation problem specifically. Smooth
       shading gradients across a face are the primary cue the eye
       uses to read a solid as rotating rather than changing shape.
       When the face presented to the key light blows out to a flat
       white patch that also matches the board's value, the piece
       loses both its shading cue AND its contrast against the
       background in the same instant, leaving only a thin outline —
       which is exactly the condition under which a geometrically
       correct rigid rotation reads as the object growing or
       deforming. A rough estimate of the top face's irradiance puts
       it near 1.2 against a ceiling of 1.0, so roughly the top 20% of
       the piece's tonal range was being thrown away.

       ACES filmic rolls highlights off smoothly instead of clamping
       them, so that range is preserved as gradient rather than
       flattened. Exposure is lifted slightly above 1 because ACES
       darkens midtones on its own; 1.15 keeps overall brightness
       close to what it was, with the change concentrated where it was
       needed (the highlights). Both lines revert cleanly together if
       the filmic look isn't wanted. */
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    mount.appendChild(renderer.domElement);
    renderer.domElement.dataset.testid = "board-canvas";
    renderer.domElement.style.display = "block";
    /* Chrome doesn't draw what's behind an opaque box over the page, but
       with a 3D picture it leaves out the box's mirror image instead, top
       for bottom, and the page shows through there: with a finished De
       Stijl's read-out at the top of a phone, the board's lower half; with
       the navigation bar at the foot, the strip along the top in the user's
       recording. (A bare page with a WebGL canvas and a box does it, any
       box from about 150 px a side, or a bar across the screen.) Only to a
       picture square-on to the screen: so
       it's turned by less than can be seen, 0.0015 px over a phone's
       height; no pixel changes by more than 1 in 255. */
    if (/Chrom(?:e|ium)\//.test(navigator.userAgent)) renderer.domElement.style.transform = "rotate(0.0001deg)";
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.cursor = "grab";
    /* Lost and given back (a phone's graphics restarting): three.js puts
       back everything it had uploaded, and the shadows are drawn again at
       once (their map comes back empty). Lost: the cover; not given back:
       the card (glState; chassis/gl-watch.js). */
    const unwatchGL = watchGL(renderer.domElement, {
      onLost: () => glState("board", "lost"),
      onBack: () => { renderer.shadowMap.needsUpdate = true; glState("board", null); },
      onStuck: () => glState("board", "stuck"),
    });

    /* Ambient light hits every face equally, so it is precisely what
       flattens a cube. Keep it low and let directional lights at
       differing azimuths give each vertical face its own value. None is
       axis-aligned with the grid — a light square-on to the board would
       shade two opposite faces identically.
       History on these two numbers: darkened 15% earlier, then raised
       5% here specifically to lighten shadows — ambient/hemisphere are
       the only lights that reach a square the key light can't see past
       an occluding piece, so they're the correct lever for shadow
       brightness specifically, as opposed to key intensity or shadow
       bias/radius, which would also change how bright the directly-lit
       faces look. Net effect versus the original values: ambient
       0.24 -> 0.2142 (-10.75%), hemisphere 0.34 -> 0.30345 (-10.75%). */
    /* All five lights below scaled down 10% together here — a uniform
       cut, not another shadow-specific lift like the ambient/hemisphere
       change earlier. This compresses the whole range: the brightest lit
       faces aren't as intense, so the shadows read as less severe by
       comparison even though their own absolute level isn't the thing
       being changed this time. Scaling every light by the same factor
       keeps the relative balance between them intact — that balance is
       what makes each face shade distinctly instead of flattening. */
    scene.add(new THREE.AmbientLight(theme.lights.ambient.color, theme.lights.ambient.intensity));
    const hemi = new THREE.HemisphereLight(theme.lights.hemi.sky, theme.lights.hemi.ground, theme.lights.hemi.intensity);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(theme.lights.key.color, theme.lights.key.intensity);
    key.position.set(9, 13, 5);
    key.castShadow = true;
    /* 4096, up from 2048 — this is a depth-only render pass (no
       shading, no textures sampled), so for a scene this simple —
       ten pieces and a board, not an open world — doubling it is a
       trivial GPU cost. Combined with the already-tight ±11 frustum
       below, this is real added texel density, not resolution spent
       on empty space the frustum doesn't even cover.
       Now by the device's tier (device-fit.js): 4096 on a computer,
       2048 on a phone (as the den and the store had: about 25 MB of
       graphics memory against 100), 1024 on the weakest. */
    key.shadow.mapSize.set(fit.shadowMap, fit.shadowMap);
    /* This light and its frustum stay fixed in world space now that the
       board (not the camera) is what turns — see boardGroup below. A
       square board spun to 45° has a bounding diagonal of roughly
       SLAB*sqrt(2) ≈ 16.1, half of that ≈ 8.1, comfortably inside this
       already-existing ±11 margin. Worth knowing before shrinking this:
       it needs to cover the board at every possible heading, not just
       the heading it happens to be at when this is being read. */
    /* Tightened from +/-11 to +/-9.5. This is free resolution, not a
       trade-off: the frustum only has to contain everything that
       casts or receives, and that works out to 9.05 — the slab's
       bounding circle as it rotates about Y (11.4 * sqrt(2) / 2 =
       8.06) plus what the tallest piece adds along the light
       direction (1.6 * sin(38.4 deg) = 0.99). +/-11 was covering
       ~2 units of empty space on every side and paying for it in
       texel size. At 4096 across, +/-11 gives 0.00537 world units per
       texel; +/-9.5 gives 0.00464, a 14% finer shadow map for
       nothing. That headroom is what makes the lower normalBias below
       safe. +/-9.5 keeps 0.45 units of margin over the 9.05
       requirement, so nothing clips. */
    key.shadow.camera.left = -9.5;
    key.shadow.camera.right = 9.5;
    key.shadow.camera.top = 9.5;
    key.shadow.camera.bottom = -9.5;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 40;
    key.shadow.bias = 0;
    /* Zero, not the original -0.0012 — and this is the value that
       actually matters for the white line at a piece's base.

       History worth keeping, because the two knobs below were confused
       with each other for several rounds. bias and normalBias were
       escalated together (-0.0012 -> 0, and 0.02 -> 0.15) while
       chasing that line, then both restored together once a separate
       z-fighting cause was found and fixed via the slab's
       polygonOffset. Restoring both brought the line straight back,
       even though the polygonOffset was UNCHANGED and if anything
       stronger — which isolates the cause cleanly: the line needs both
       the slab offset AND zero depth bias. The z-fighting diagnosis
       was real but only half the story.

       Mechanically these two do different jobs, which is why they
       should never be moved as a pair again. A negative depth bias is
       a flat offset applied to every shadow comparison, so it pushes
       a shadow away from its caster uniformly — classic peter-panning,
       and at a piece's base that reads as exactly this: a thin strip
       of lit board between the piece and where its shadow starts.
       Zero removes that gap. normalBias, below, offsets along the
       surface normal instead and is the correct tool for acne; it was
       the one at fault for shadows detaching at 0.15, not this. */
    key.shadow.normalBias = 0.004;
    /* Lowered from 0.02 after a white line reappeared at piece bases
       specifically when zoomed in with the board panned down.

       normalBias offsets the shadow lookup along the RECEIVING
       surface's normal. On the board that offset is vertical, and with
       the key light at (9, 13, 5) a vertical offset converts to a
       horizontal one at 0.79x — so the shadow retreats from the piece
       casting it by normalBias * 0.79. At 0.02 that is 0.0158 world
       units, about 1.5% of a board square, and it is a FIXED
       world-space distance: invisible at normal zoom because it is a
       fraction of a pixel, but magnified into a several-pixel band of
       fully-lit board once the camera is close. Panning down doesn't
       cause it; it just puts the piece bases where you're looking
       straight at them. Pixel-scanning the reported frames confirmed
       it — full board brightness (215-222) sitting between a piece's
       dark outline and the start of its own shadow.

       0.02 was also simply larger than the job needs. Against this
       shadow map (4096 over a 22-unit frustum, so 0.00537 units per
       texel) it was 3.7 texels of offset, where 1-2 texels is the
       usual range for suppressing acne. 0.008 is 1.5 texels — still
       comfortably in that range, and it cuts the gap by 60% to 0.0063
       units.

       With bias at 0, this still carries the anti-acne job alone. If
       speckle ever appears on lit surfaces (the Cabeza's curved
       cylinder is the likeliest place, since a flat depth bias handles
       continuously-varying normals poorly), raise THIS a little rather
       than reintroducing negative bias — negative bias detaches every
       shadow uniformly and would bring the original white line back
       with it. Note the direct trade-off, now that it is measured:
       every increase here widens the contact gap by 0.79x the amount
       added, so it is worth staying near the low end of what actually
       works.

       Lowered 0.008 -> 0.004 after measuring the remaining line
       directly. Pixel-scanning a close zoom showed the sequence
       piece(156) -> outline(128) -> SPIKE(198-202) -> shadowed
       board(176): a sliver ~25 levels brighter than the board around
       it, 1-2px at ~187 px per world unit, so ~0.008 world units.
       That matched this value's own horizontal shadow retreat
       (0.008 * 0.792 = 0.0063) closely enough to identify it as the
       dominant term — it is a shadow-map contact gap, which is why it
       only shows against shadow, the one place a lit sliver has
       contrast to stand out against. Halving this halves that retreat
       to 0.0032. Safe to go this low only because the shadow camera
       above was tightened at the same time: 0.004 is 0.86 texels at
       the new 0.00464 texel size, versus 0.74 at the old one. */
    /* 1.6, down from 3.5. With the shell now casting and normalBias at
       0.008, this became the dominant remaining term in the white line
       at piece bases. radius is a PCF blur measured in shadow-map
       texels: at 3.5 texels (3.5 * 0.00537 = 0.019 world units) the
       penumbra faded the shadow out before it reached the piece, so
       the board immediately under a piece read as fully lit. Measuring
       a reported frame put the lit gap at ~2px where the scale was
       ~112px per world unit — 0.018 units, matching the blur width
       almost exactly, and roughly 3x the normalBias contribution
       (0.0063). 1.6 texels is 0.0086 units, which brings the penumbra
       under the outline's own width so the shadow meets the piece.

       Why it only ever showed on LIGHT pieces: the gap is identical on
       both, but dark pieces use a mid-grey shell (0x6f6f6f) while
       light pieces use near-black charcoal, so only the light ones
       frame that lit gap at maximum contrast.

       Shadows are correspondingly crisper. If they now read as too
       hard, raise this back toward 2.5 rather than past it — every
       texel added here puts ~0.005 world units of lit board back
       between a piece and its shadow. */
    key.shadow.radius = 1.6;
    scene.add(key);

    /* Fill sits roughly perpendicular to the key in plan, so the two
       faces the key rakes get different values from each other. */
    const fill = new THREE.DirectionalLight(theme.lights.fill.color, theme.lights.fill.intensity);
    fill.position.set(-7, 5, 10);
    scene.add(fill);

    /* A dim back light keeps the two faces turned away from both from
       collapsing into the same silhouette-dark tone. */
    const back = new THREE.DirectionalLight(theme.lights.back.color, theme.lights.back.intensity);
    back.position.set(-5, 4, -11);
    scene.add(back);

    /* Board slab */
    const boardTex = theme.makeBoardTexture();
    boardTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const slabGeo = new THREE.BoxGeometry(SLAB_X, SLAB_THICKNESS, SLAB_Z);
    let slabMats = theme.buildSlabMaterials(boardTex);
    const slab = new THREE.Mesh(slabGeo, slabMats);
    slab.position.y = -SLAB_THICKNESS / 2;
    slab.receiveShadow = true;
    // Named for the same reason theme.makeGrid()'s own children are —
    // see the singularity board palette retune, reached via
    // boardGroup.getObjectByName("ec-slab").
    slab.name = "ec-slab";

    /* Built explicitly rather than from EdgesGeometry(slabGeo). The
       full box wireframe includes four vertical corner segments that
       run the slab's whole thickness and terminate at exactly y=0 —
       coplanar with the top face. Since three.js enables only
       GL_POLYGON_OFFSET_FILL, those lines never receive the top face's
       polygon offset, so once that face is pushed back they win the
       depth test and appear as short vertical lines through an opaque
       surface at each corner. That was the corner-line bug.

       The verticals are kept (they define the slab's silhouette from
       low camera angles) but stopped VERTICAL_GAP short of the top
       face instead of touching it, which removes the coplanarity
       without removing the visual edge. The top and bottom rings are
       unchanged: the top ring is meant to coincide with the top face's
       perimeter (that's the crisp board border) and reads correctly
       there.

       VERTICAL_GAP raised 0.012 -> 0.06 after the corner lines came
       back. The gap has to beat the top face's polygon offset in WORLD
       units, and that offset is not a fixed distance: polygonOffsetFactor
       multiplies the surface's depth SLOPE, which grows sharply as the
       board is viewed at a shallow angle. So the face is pushed back
       much further when the camera is low than when it is overhead, and
       0.012 only cleared the overhead case. At this camera distance the
       grazing-angle push works out around 0.03 world units, so 0.06
       carries roughly 2x margin across the pitch range. It is 16% of
       SLAB_THICKNESS, so the vertical stops just shy of meeting the top
       ring — not perceptible at play zoom, and only visible at all from
       low angles where the slab's side is in view.

       If this ever recurs, do NOT just raise this number again: the
       better lever is splitting the offset, dropping
       polygonOffsetFactor (the slope-scaled term that misbehaves at
       grazing angles) while raising polygonOffsetUnits (the constant
       term), since the gap this offset actually needs to cover — a
       piece's outline shell dipping below the board — is a roughly
       fixed world-space amount that does not depend on view angle. */
    const halfSlabX = SLAB_X / 2;
    const halfSlabZ = SLAB_Z / 2;
    const topY = SLAB_THICKNESS / 2;
    const botY = -SLAB_THICKNESS / 2;
    const VERTICAL_GAP = 0.06;
    const slabCorners = [
      [-halfSlabX, -halfSlabZ],
      [halfSlabX, -halfSlabZ],
      [halfSlabX, halfSlabZ],
      [-halfSlabX, halfSlabZ],
    ];
    /* The top ring specifically has been through two failed fixes for
       the SAME underlying tension before this one — worth reading if
       this ever needs touching again:

       1. A world-space Y offset (topY + 0.07, matching makeGrid's own
          gridLines/border margins) to stop it losing the depth test
          against the top face's own polygon-offset push. This worked
          for the depth test, but the offset perspective-foreshortens
          into a visibly floating line at grazing camera angles — small
          in world space, but on-screen size grows the more edge-on the
          view gets, since foreshortening compresses the surrounding
          depth cues while the vertical gap itself doesn't shrink.

       2. depthTest:false on a zero-offset ring — no foreshortening
          (nothing is geometrically displaced), but disabling the depth
          test means it also draws over opaque PIECES near the edge at
          completely ordinary angles, not just grazing ones, which is a
          more common and more objectionable bug than the one it fixed.

       Both failed for the same reason: LineBasicMaterial can't carry a
       real GPU polygon offset in WebGL — three.js only ever enables
       GL_POLYGON_OFFSET_FILL (filled polygons), never the LINE
       variant, so `polygonOffset` on a Line material is silently a
       no-op. That ruled out the standard, purpose-built tool for
       "two coincident surfaces, make THIS one win the depth test
       without moving it" — which is exactly this problem.

       The actual fix: render the top ring as a thin quad-frame MESH
       instead of a Line, positioned at EXACTLY topY (zero geometric
       offset — no foreshortening possible at any angle), with a real
       negative polygonOffset. Meshes get genuine hardware polygon
       offset support, so this wins the depth test against the
       coincident top face by a tiny, fixed NDC-depth bias — not a
       world-space displacement — while remaining fully depth-TESTED
       against everything else, so a piece that's actually in front of
       it (a real, much larger depth difference than this bias) still
       correctly occludes it. See buildTopRingFrame below. */
    const edgePts = [];
    for (let i = 0; i < 4; i++) {
      const [x1, z1] = slabCorners[i];
      const [x2, z2] = slabCorners[(i + 1) % 4];
      // bottom ring
      edgePts.push(x1, botY, z1, x2, botY, z2);
      // vertical, stopping short of the top face
      edgePts.push(x1, botY, z1, x1, topY - VERTICAL_GAP, z1);
    }
    const slabEdgeGeo = new THREE.BufferGeometry();
    slabEdgeGeo.setAttribute("position", new THREE.Float32BufferAttribute(edgePts, 3));
    const slabEdges = new THREE.LineSegments(
      slabEdgeGeo,
      new THREE.LineBasicMaterial({ color: HEX.charcoal, transparent: true, opacity: 0.45 })
    );
    slabEdges.position.copy(slab.position);
    slabEdges.name = "ec-slab-edges"; // so resizeBoardPlate can find/replace it

    /* Thin quad-frame mesh for the top ring — see the long comment
       above slabEdgeGeo for why this needs to be a Mesh (real polygon
       offset support) rather than a Line (silently no-op in WebGL).
       `y` is a LOCAL coordinate in the same space as topY/botY above;
       `position.copy(slab.position)` below lands it at world y=0,
       exactly coincident with the slab's own top face, matching how
       slabEdges' own top-ring-turned-bottom-ring math already works. */
    // Takes both half-extents, not one: the plate is only square at a
    // square board size, and a single value would draw the ring to the
    // wrong depth on every other one.
    function buildTopRingFrame(halfX, halfZ, y, width, color, opacity) {
      const innerX = halfX - width;
      const innerZ = halfZ - width;
      const outer = [
        [-halfX, -halfZ], [halfX, -halfZ],
        [halfX, halfZ], [-halfX, halfZ],
      ];
      const inn = [
        [-innerX, -innerZ], [innerX, -innerZ],
        [innerX, innerZ], [-innerX, innerZ],
      ];
      const positions = [];
      const indices = [];
      for (let i = 0; i < 4; i++) {
        const [ox1, oz1] = outer[i];
        const [ox2, oz2] = outer[(i + 1) % 4];
        const [ix1, iz1] = inn[i];
        const [ix2, iz2] = inn[(i + 1) % 4];
        const vi = i * 4;
        positions.push(ox1, y, oz1, ox2, y, oz2, ix2, y, iz2, ix1, y, iz1);
        indices.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        // A slope-scaled pull as well (as the check alert's marks have):
        // at a grazing angle the ring's and the top face's interpolated
        // depths, at the same pixel, drift apart by more than a few
        // fixed units, and with units alone the ring lost to the face
        // on some frames and not others, a border flickering on and off
        // as the view crept (user's video, Noir, whose ring is white;
        // reproduced here at a low view along the edge).
        polygonOffsetFactor: -1,
        // Negative pulls this surface's depth-buffer value CLOSER to
        // camera (the opposite direction from the top face's own +3,
        // which pushes IT back) — real hardware depth-test margin
        // against the coincident face, not a vertex displacement, so
        // it costs nothing in on-screen position at any camera angle.
        polygonOffsetUnits: -4,
      });
      return new THREE.Mesh(geo, mat);
    }
    const TOP_RING_WIDTH = 0.025;
    const topRing = buildTopRingFrame(halfSlabX, halfSlabZ, topY, TOP_RING_WIDTH, HEX.charcoal, 0.45);
    topRing.position.copy(slab.position);
    topRing.name = "ec-top-ring"; // so resizeBoardPlate can find/replace it

    const pieceGroup = new THREE.Group();
    const ghostGroup = new THREE.Group();
    // Black Hole Squares LAW obstacle markers — a distinct group from
    // pieceGroup/ghostGroup so its (re)population effect (keyed on the
    // chassis's own `blackHoles` React state, below) never has to sift
    // through real pieces or move indicators to find its own meshes.
    const holeGroup = new THREE.Group();
    // Missing Squares TOPOLOGIES markers — same reasoning, own group,
    // keyed on the chassis's own `missingSquares` React state below.
    const missingGroup = new THREE.Group();
    // The check alert's marks (a ring round a Cabeza in check, a line round
    // each piece that has it in reach): own group, keyed on checkThreats.
    const checkGroup = new THREE.Group();
    // The first game's tour's marks on the board (rings round the pieces
    // it speaks of, the row you win on, arcs for moves): own group, keyed
    // on the tour's step (tour3d).
    const tourGroup = new THREE.Group();

    // Slide LAW gesture cue — the slide's path lit up while the player
    // drags the selected piece toward a legal slide (see the drag-to-slide
    // handling in the pointer effect): an arrow on the board onto the
    // squares it would move into, each outlined, drawn over everything
    // (chassis/slide-path.js; user, of the slide-arrow lab's five: "go
    // with arrow 4, path"). The arrow it replaced sat at the piece's foot,
    // inside it, hidden behind tall pieces. Built per piece and way in
    // updateSlideArrow, hidden by default. A child of boardGroup so it
    // turns WITH the board.
    const slideArrowGroup = new THREE.Group();
    slideArrowGroup.visible = false;
    // Its counterpart: an X on the square a drag points at when that's a
    // diagonal slide that would shove (shoves are never diagonal, user:
    // "make the board show an X when a diagonal shove is blocked"). Two
    // crossed bars, a unit square across, scaled and placed per drag;
    // drawn over everything so the piece in the way can't hide it.
    const slideBlockGroup = new THREE.Group();
    {
      const xMat = new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.92, depthTest: false });
      for (const a of [Math.PI / 4, -Math.PI / 4]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.03, 0.13), xMat);
        bar.rotation.y = a;
        bar.renderOrder = 20;
        slideBlockGroup.add(bar);
      }
      slideBlockGroup.visible = false;
    }

    /* Everything that should turn together — the slab, the grid, every
       piece, every footprint indicator — lives under one group. Camera
       and lights are NOT children of it: the viewer and the lamp stay
       put in world space, and this group spins beneath them, which is
       what makes each piece's shadow sweep as its facing to the fixed
       light changes, the way a lazy Susan looks under a fixed lamp. */
    const boardGroup = new THREE.Group();
    const grid = theme.makeGrid();
    grid.name = "ec-grid"; // so resizeBoardPlate can find/replace it
    boardGroup.add(slab, slabEdges, topRing, grid, pieceGroup, ghostGroup, holeGroup, missingGroup, checkGroup, tourGroup, slideArrowGroup, slideBlockGroup);
    scene.add(boardGroup);

    const frameHooks = new Set();
    three.current = {
      scene,
      camera,
      renderer,
      boardGroup,
      pieceGroup,
      ghostGroup,
      holeGroup,
      missingGroup,
      checkGroup,
      tourGroup,
      slideArrowGroup,
      slideBlockGroup,
      // Functions run at each frame, the camera placed and before it's
      // drawn (the first game's tour keeps its words on the board by one).
      frameHooks,
      raycaster: new THREE.Raycaster(),
      pointer: new THREE.Vector2(),
      // Exposed so theme code reached later (the singularity board
      // palette retune) can retint the scene's own lighting in place —
      // key/fill/back are otherwise local consts, unreachable outside
      // this mount effect's own closure.
      lights: { key, fill, back },
      // How much farther the camera is than at the board's fitted view on
      // this screen (1 there, 2 zoomed out to twice the distance). The
      // Singularity sphere is scaled by it so it always has the size it
      // has at the fitted view (futuris-singularity.js fitSphereToScreen).
      boardFitScale: () => (lastBoardFitRadiusRef.current ? cam.current.view.radius / lastBoardFitRadiusRef.current : 1),
    };

    /* Rebuild the board plate (slab + edges + top ring + grid) at the
       CURRENT board dimensions, for when TOPOLOGIES resizes mid-setup
       (see applyBoardResize / finalizeSingularityBegin). Only the plate
       meshes are size-dependent — every camera/pick/piece value reads
       the live SLAB_X/OFF_X/BOARD_ROWS bindings, so those follow the new
       size on their own. Reuses this closure's own slabMats and
       buildTopRingFrame so the rebuilt plate is identical to the initial
       one, just at the new extent, and rescales the shadow frustum to
       cover a larger plate. Never runs for a default-size game. */
    three.current.resizeBoardPlate = () => {
      for (const nm of ["ec-slab", "ec-slab-edges", "ec-top-ring", "ec-grid"]) {
        const old = boardGroup.getObjectByName(nm);
        if (!old) continue;
        boardGroup.remove(old);
        old.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      }
      // A theme that paints anything square by square into the board
      // texture (Tienda's squares, Cromo's engraved grid, Lluvia's road
      // paint, the goal rows' tints) needs it painted again for the new
      // size; the old one would be stretched over the new plate, a second
      // grid off the real one. Only a texture with nothing of the board's
      // size in it (Luna's) keeps its own.
      if (theme.boardTextureFollowsSize) {
        const old = slabMats;
        const tex = theme.makeBoardTexture();
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        slabMats = theme.buildSlabMaterials(tex);
        const kept = new Set();
        slabMats.forEach((m) => ["map", "roughnessMap", "envMap"].forEach((k) => m[k] && kept.add(m[k])));
        old.forEach((m) => {
          ["map", "roughnessMap"].forEach((k) => { if (m[k] && !kept.has(m[k])) m[k].dispose(); });
          m.dispose();
        });
      }
      const newSlab = new THREE.Mesh(new THREE.BoxGeometry(SLAB_X, SLAB_THICKNESS, SLAB_Z), slabMats);
      newSlab.position.y = -SLAB_THICKNESS / 2;
      newSlab.receiveShadow = true;
      newSlab.name = "ec-slab";
      const hx = SLAB_X / 2, hz = SLAB_Z / 2, ty = SLAB_THICKNESS / 2, by = -SLAB_THICKNESS / 2;
      const VGAP = 0.06;
      const corners = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
      const ePts = [];
      for (let i = 0; i < 4; i++) {
        const [x1, z1] = corners[i], [x2, z2] = corners[(i + 1) % 4];
        ePts.push(x1, by, z1, x2, by, z2);
        ePts.push(x1, by, z1, x1, ty - VGAP, z1);
      }
      const eGeo = new THREE.BufferGeometry();
      eGeo.setAttribute("position", new THREE.Float32BufferAttribute(ePts, 3));
      const newEdges = new THREE.LineSegments(eGeo, new THREE.LineBasicMaterial({ color: HEX.charcoal, transparent: true, opacity: 0.45 }));
      newEdges.position.copy(newSlab.position);
      newEdges.name = "ec-slab-edges";
      const newRing = buildTopRingFrame(hx, hz, ty, TOP_RING_WIDTH, HEX.charcoal, 0.45);
      newRing.position.copy(newSlab.position);
      newRing.name = "ec-top-ring";
      const newGrid = theme.makeGrid();
      newGrid.name = "ec-grid";
      boardGroup.add(newSlab, newEdges, newRing, newGrid);
      // The shadow frustum was sized for the default plate; a bigger board
      // needs a wider one or its shadows clip. Its half-extent has to
      // cover the plate's bounding circle as it spins about Y, plus a
      // little margin (the same 9.05 -> 9.5 reasoning as the fixed value).
      const sMax = Math.max(SLAB_X, SLAB_Z);
      const half = Math.max(9.5, (sMax * Math.SQRT2) / 2 + 1.5);
      key.shadow.camera.left = -half;
      key.shadow.camera.right = half;
      key.shadow.camera.top = half;
      key.shadow.camera.bottom = -half;
      key.shadow.camera.updateProjectionMatrix();
    };

    /* Theme-owned ambient visual FX lifecycle — see ARCHITECTURE.md.
       `helpers.three` and `helpers.windingDownRef` let a theme's own
       schedulers read live scene state (e.g. picking two on-board piece
       meshes for an arc effect) without the chassis needing to know
       what any given theme's effects actually do. */
    ambientRef.current = theme.mountAmbientEffects(
      // dockPieceMountRef (the floating 3D setup piece) is handed in so a
      // theme's collapse can suck it into the funnel with the rest of the
      // chrome — see the Singularity's updateChromeSuction. cardRef (the
      // dock panel) is deliberately NOT sucked: it's hidden during setup,
      // and its opacity is React-owned, so animating it imperatively and
      // then clearing the inline value stranded the panel visible after
      // the game began (React never re-applies an unchanged opacity:0).
      { titleRef, titleWrapRef, titleFxRef, turnHaloRef, turnLabelRef, cardRef, dockPieceMountRef, fxOverlayRef },
      {
        three, cam, windingDownRef, awaitingBeginRef, audio: audioRef.current,
        moves: () => (logRef.current ? logRef.current.length : 0),
        // Is the game over (won, or ended), its board still there?
        over: () => statusRef.current !== "playing",
        // (The den's story: home from the closed store, the bulb's tap
        // settles in and the game begins, den-fx.js.)
        beginGame: () => { if (awaitingBeginRef.current && triggerBeginGameRef.current) triggerBeginGameRef.current(); },
        /* A theme's own camera move, glided (the store's gentle return to
           its opening view, tienda-fx.js): to { theta, phi, radius,
           target: [x, y, z] } over ms, eased in and out like the view
           jumps; a finger or the wheel takes over as ever. */
        glideTo: (to, ms) => {
          const c = cam.current;
          c.theta = to.theta; c.phi = to.phi; c.radius = to.radius;
          c.target.set(to.target[0], to.target[1], to.target[2]);
          c.dollhouse = false;
          glideRef.current = { ms };
          checkCamRef.current = null; // (its view, not Show me's way back)
        },
        music: music ? { tracks: () => music.tracks(), play: (track) => playTrackRef.current && playTrackRef.current(track), playing: () => !!musicNowRef.current } : null,
        // (The dock's menu counts: Rings, the lab's, the panel.)
        sheets: {
          up: () => sheetsUpRef.current || dockViewRef.current === "panel" || !!(ringsRef.current && ringsRef.current.isOpen()) || !!(menuLabRef.current && menuLabRef.current.isOpen()) || (typeof document !== "undefined" && document.documentElement.classList.contains("ec-shell-menu-open")),
          close: () => {
            setMusicPanel(false); setMusicChipOpen(false); setSoundMenuAt(null); setShowInfoOverlay(false);
            setShowMoveLog(false); setEndTurnAsk(null); setShowVictoryPlacard(false); setShutMenu((n) => n + 1);
            if (ringsRef.current && ringsRef.current.isOpen()) ringsRef.current.close();
            if (menuLabRef.current && menuLabRef.current.isOpen()) menuLabRef.current.close();
            if (dockViewRef.current === "panel") setDockView(awaitingBeginRef.current ? "piece" : "corner");
          },
        },
        /* The dock's piece put aside while the scene has the camera's head
           (the den's look round, its hold on the set: dockAside above),
           and back. */
        dockAside: (on) => setDockAside(!!on),
      }
    );

    /* ---- camera positioning ---- */
    /* Reads the DAMPED view, never the raw input goal — see cam.current
       above. Called once per frame from tick(), after the goal has been
       eased toward.
       The camera itself only ever has two real degrees of freedom now:
       pitch (phi, how steeply you're looking down) and distance
       (radius) — its compass bearing is permanently fixed, always due
       "south" of the target. What used to be the camera's orbit angle
       (theta) now drives boardGroup.rotation.y instead, so heading
       changes turn the board rather than moving the viewer. The
       negation is not arbitrary: rotating the scene by +a with a fixed
       camera produces the same image as the old camera-orbits-by-(-a)
       formula did, so this preserves the exact drag direction that was
       already tuned — if it ever feels backwards, this one sign is the
       whole fix. */
    /* How far along the view's line the camera can go before leaving
       the room's box (theme.freeCamera.room), or Infinity. The board turns
       by -theta about y, so the board's frame is the world turned by
       +theta: the target and the view's direction there. */
    function roomExit(theta, phi, target) {
      const room = theme.freeCamera && theme.freeCamera.room;
      if (!room) return Infinity;
      const c = Math.cos(theta), sn = Math.sin(theta);
      const a = [target.x * c + target.z * sn, target.y, -target.x * sn + target.z * c];
      const u = [Math.sin(phi) * sn, Math.cos(phi), Math.sin(phi) * c];
      const box = [room.x, room.y, room.z];
      let exit = Infinity;
      for (let i = 0; i < 3; i++) {
        const [lo, hi] = box[i];
        if (a[i] < lo || a[i] > hi) return Infinity; // the target's outside: leave it be
        if (u[i] > 1e-9) exit = Math.min(exit, (hi - a[i]) / u[i]);
        else if (u[i] < -1e-9) exit = Math.min(exit, (lo - a[i]) / u[i]);
      }
      return exit;
    }
    // The camera's distance from the target for a view: the radius, kept
    // inside the room (except in the Room view).
    function cameraDistance(theta, phi, radius, target, dollhouse) {
      if (!(theme.freeCamera && theme.freeCamera.room) || dollhouse) return radius;
      return Math.max(0.5, Math.min(radius, roomExit(theta, phi, target)));
    }
    three.current.cameraDistance = cameraDistance;
    /* What's solid to the camera in a room to look round (the store, the
       den: theme.freeCamera.solids, the table under the board, in the
       board's frame; user, of the store: "you can't zoom in through the
       board, through the pieces. That's ridiculous ... I like being able
       to zoom in a lot, but this is too much. Maybe we need to just be
       like right up on top of a piece, but not beyond"; chose "Stop at
       whatever's in front", in the den too): the pieces, the board's slab
       and the table. Coming in along the view's line the camera stops
       SOLID_CLEAR off the first it meets (the near plane, a unit ahead,
       cut what was nearer), and comes back in as the view turns away.
       The pieces only looked at near them (SOLID_NEAR). */
    const SOLID_CLEAR = 1.4, SOLID_NEAR = 18;
    const solidInv = new THREE.Matrix4(), solidM = new THREE.Matrix4(), solidPart = new THREE.Box3(), solidBox = new THREE.Box3();
    function solidBoxes(withPieces) {
      const list = [[-SLAB_X / 2, SLAB_X / 2, -SLAB_THICKNESS, 0, -SLAB_Z / 2, SLAB_Z / 2]];
      theme.freeCamera.solids().forEach((b) => list.push([b.x[0], b.x[1], b.y[0], b.y[1], b.z[0], b.z[1]]));
      if (!withPieces) return list;
      // (Each piece as it stands on the board, in the board's frame: what's
      // drawn of it, its decals and soft shadows left out.)
      solidInv.copy(boardGroup.matrixWorld).invert();
      for (const o of pieceGroup.children) {
        if (!o.visible || o.userData.pieceId == null) continue;
        solidBox.makeEmpty();
        o.traverseVisible((m) => {
          if (!m.geometry) return;
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          if (!mats.some((x) => x && x.visible !== false && x.colorWrite !== false && !(x.transparent && x.depthWrite === false))) return;
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          if (m.geometry.boundingBox.isEmpty()) return;
          solidM.multiplyMatrices(solidInv, m.matrixWorld);
          solidBox.union(solidPart.copy(m.geometry.boundingBox).applyMatrix4(solidM));
        });
        if (!solidBox.isEmpty()) list.push([solidBox.min.x, solidBox.max.x, solidBox.min.y, solidBox.max.y, solidBox.min.z, solidBox.max.z]);
      }
      return list;
    }
    // How far out along the view's line the camera must be, at least `r`,
    // to stand clear of all of it (the board turned by -theta: as roomExit).
    function solidOut(theta, phi, target, r) {
      const c = Math.cos(theta), sn = Math.sin(theta);
      const a = [target.x * c + target.z * sn, target.y, -target.x * sn + target.z * c];
      const u = [Math.sin(phi) * sn, Math.cos(phi), Math.sin(phi) * c];
      const boxes = solidBoxes(r < SOLID_NEAR);
      let out = r;
      for (let pass = 0; pass < 8; pass++) {
        let moved = false;
        for (const b of boxes) {
          let t0 = -Infinity, t1 = Infinity;
          for (let i = 0; i < 3 && t0 < t1; i++) {
            const lo = b[2 * i] - SOLID_CLEAR, hi = b[2 * i + 1] + SOLID_CLEAR;
            if (Math.abs(u[i]) < 1e-9) { if (a[i] < lo || a[i] > hi) t0 = Infinity; continue; }
            const p = (lo - a[i]) / u[i], q = (hi - a[i]) / u[i];
            t0 = Math.max(t0, Math.min(p, q));
            t1 = Math.min(t1, Math.max(p, q));
          }
          if (t0 < t1 && out > t0 && out < t1) { out = t1; moved = true; }
        }
        if (!moved) break;
      }
      return out;
    }
    // (Tests: what's solid to the camera, boxes in the board's frame.)
    if (typeof window !== "undefined" && window.__EC_TEST_HOOKS__) window.__EC_TEST_SOLIDS__ = () => (theme.freeCamera && typeof theme.freeCamera.solids === "function" ? solidBoxes(true) : []);
    // (Pushed out at once; let back in over a few frames, not in a jump.)
    let solidLast = 0;
    function applyCamera() {
      const { phi, radius, target, theta } = cam.current.view;
      const room = theme.freeCamera && theme.freeCamera.room;
      let r = radius;
      if (room) {
        const exit = roomExit(theta, phi, target);
        if (cam.current.dollhouse) {
          // The Room view: above the room, the roof off, the box set aside
          // until the camera (where it's going and where it is) is back
          // inside it, so coming back down never jumps.
          if (cam.current.radius <= exit && radius <= exit) cam.current.dollhouse = false;
          roomLimitRef.current = Infinity;
        } else {
          roomLimitRef.current = exit;
          r = cameraDistance(theta, phi, radius, target, false);
        }
      } else {
        roomLimitRef.current = Infinity;
        /* A Room view with no room to come back down into (the store's):
           over once the camera, where it's going and where it is, has
           been brought in from it, a quarter of the way (the store's
           opening view put it away too, tienda-fx). It stayed on in the
           store, so back at the board every drag tilted the Room view's
           way, and a view put back after the walkthrough or Show me
           brought it back (user's video of the store's first game: "the
           up-down tilt seems reversed"). */
        const dh = theme.freeCamera && theme.freeCamera.dollhouse;
        const near = dh ? 0.75 * dh.radius : Infinity;
        if (cam.current.dollhouse && cam.current.radius < near && radius < near) cam.current.dollhouse = false;
      }
      if (theme.freeCamera && typeof theme.freeCamera.solids === "function" && !cam.current.dollhouse) {
        const out = solidOut(theta, phi, target, r);
        const held = out > r + 1e-6 ? out : 0;
        // (Out at once; back in eased, should something have just let go.)
        if (held >= solidLast || !solidLast) solidLast = held;
        else solidLast = Math.max(r, solidLast + (held - solidLast) * 0.2);
        if (solidLast <= r + 1e-3) solidLast = 0;
        if (solidLast) r = solidLast;
        solidLimitRef.current = solidLast;
      } else {
        solidLimitRef.current = 0;
      }
      camera.position.set(target.x, target.y + r * Math.cos(phi), target.z + r * Math.sin(phi));
      camera.lookAt(target);
      boardGroup.rotation.y = -theta;
    }
    three.current.applyCamera = applyCamera;
    applyCamera();

    /* Lets the pre-game framing effect (outside this mount-once effect
       — it reacts to titleRef/dockPieceMountRef layout instead, see
       near the masthead state below) measure how tall the board reads
       on screen at a hypothetical radius, without disturbing the LIVE
       camera: tick() re-derives camera.position from cam.current.view
       every frame regardless, so a transient position/lookAt set here
       is overwritten on the very next frame and never actually renders.
       Includes the tallest real piece (Opa, h * PIECE_SCALE = 2 * 0.87)
       at every corner, not just the bare board plate, since a piece
       standing on the near or far edge is what would actually clip
       into the masthead or dock first. */
    const TALLEST_PIECE_HEIGHT = 2 * PIECE_SCALE;
    three.current.measureBoardPx = function (radius, phi, theta, target) {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (!w || !h) return null;
      camera.position.set(target.x, target.y + radius * Math.cos(phi), target.z + radius * Math.sin(phi));
      camera.lookAt(target);
      camera.updateMatrixWorld(true);
      const halfX = SLAB_X / 2, halfZ = SLAB_Z / 2;
      const cosT = Math.cos(-theta);
      const sinT = Math.sin(-theta);
      let minY = Infinity;
      let maxY = -Infinity;
      for (const x of [-halfX, halfX]) {
        for (const z of [-halfZ, halfZ]) {
          const rx = target.x + x * cosT + z * sinT;
          const rz = target.z + -x * sinT + z * cosT;
          // Absolute world Y (the board's real, fixed resting height and
          // the tallest piece above it) — NOT offset by target.y. The
          // board itself never moves; target.y is only ever the
          // camera's own pan/aim offset (see fitRadiusToBoard's sibling
          // measureBoxPx, which already takes heights as absolute
          // values for exactly this reason).
          // Adding target.y here used to translate the camera AND the
          // sampled points by the same amount, which cancels out in
          // the projection entirely — silently making target.y a
          // no-op for this function specifically, which is what let
          // the pre-game vertical-centering fix below appear to do
          // nothing until this was corrected.
          for (const y of [0, TALLEST_PIECE_HEIGHT]) {
            const v = new THREE.Vector3(rx, y, rz).project(camera);
            const py = (1 - (v.y * 0.5 + 0.5)) * h;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
          }
        }
      }
      return { top: minY, bottom: maxY, span: maxY - minY };
    };

    /* General-purpose sibling to measureBoardPx above, for fitting the
       camera to an arbitrary set of board-local (x,z) corners — used by
       fitRadiusToBoard (the SLAB's own corners), which both Current
       Player View and Top-Down View call to zoom to the whole board
       plate at their own respective pitch and margin/overflow. Returns
       BOTH the horizontal and vertical on-screen span, since a
       near-top-down view (Top-Down View's shallow phi) can be
       width-bound on a narrow viewport just as easily as a perspective
       view can be height-bound. */
    three.current.measureBoxPx = function (radius, phi, theta, target, corners, heights) {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (!w || !h) return null;
      camera.position.set(target.x, target.y + radius * Math.cos(phi), target.z + radius * Math.sin(phi));
      camera.lookAt(target);
      camera.updateMatrixWorld(true);
      const cosT = Math.cos(-theta);
      const sinT = Math.sin(-theta);
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const [x, z] of corners) {
        const rx = target.x + x * cosT + z * sinT;
        const rz = target.z + -x * sinT + z * cosT;
        for (const y of heights) {
          const v = new THREE.Vector3(rx, y, rz).project(camera);
          const px = (v.x * 0.5 + 0.5) * w;
          const py = (1 - (v.y * 0.5 + 0.5)) * h;
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
      }
      return { width: maxX - minX, height: maxY - minY, left: minX, right: maxX, top: minY, bottom: maxY };
    };
    three.current.getMountSize = function () {
      const w = mount.clientWidth, h = mount.clientHeight;
      return w && h ? { w, h } : null;
    };

    function resize() {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (!w || !h) return;
      /* No trailing `false` here: that argument tells three.js to skip
         setting the canvas's CSS width/height, leaving them driven by
         its width/height attributes instead — which setSize scales by
         devicePixelRatio for a sharp drawing buffer. Nothing else in
         this component sets the canvas's CSS size, so on any display
         where devicePixelRatio isn't exactly 1 (most screens today),
         the canvas was rendering at up to 2x its container's size and
         getting cropped to the top-left by this element's
         overflow: hidden — which reads as the board being shifted
         out of center, even though the camera was aiming at the exact
         center of its own (oversized) frame the whole time. */
      renderer.setSize(w, h);
      aimView();
    }
    /* Phone layout: the bars cover the top and bottom (or the right) of
       the screen, so the picture is centred in the space between them.
       setViewOffset renders a window of a larger virtual image whose
       centre sits at the middle of that space; the fov grows with the
       virtual image so a given camera distance still draws the board
       at the same size. (On its own too, the room changed and not the
       size: boardBelow.) */
    function aimView() {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (!w || !h) return;
      const ins = viewInsetsRef.current;
      if (ins) {
        const dx = (ins.left - ins.right) / 2, dy = (ins.top - ins.bottom) / 2;
        const fw = w + 2 * Math.abs(dx), fh = h + 2 * Math.abs(dy);
        camera.fov = 2 * Math.atan(Math.tan((BASE_FOV / 2) * (Math.PI / 180)) * (fh / h)) * (180 / Math.PI);
        camera.aspect = fw / fh;
        camera.setViewOffset(fw, fh, dx < 0 ? -2 * dx : 0, dy < 0 ? -2 * dy : 0, w, h);
      } else {
        camera.fov = BASE_FOV;
        camera.aspect = w / h;
        camera.clearViewOffset();
      }
      camera.updateProjectionMatrix();
    }
    resize();
    three.current.refreshViewport = resize;
    three.current.aimView = aimView;
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    // The frame-rate governor (device-fit.js). The den, the store and
    // Parrish make their own, with their own limits, and hand it over as
    // three.current.governor (theme.ownsPixelRatio); this loop runs
    // whichever there is.
    const governor = theme.ownsPixelRatio ? null : createGovernor(renderer, () => three.current.getMountSize(), fit, {
      key: typeof theme.cornerMenu === "string" ? theme.cornerMenu : "world",
      light: () => key,
    });
    const governorNow = () => governor || three.current.governor || null;
    three.current.governorNow = governorNow;

    /* The move markers' shaders compiled while the page is idle, a moment
       after it opens: a shader is compiled the first time something
       wearing it is drawn, and on a slow phone that's a stall, here at
       the first piece picked (its markers and their tap targets). One of
       each is built (a marker, a crush marker, a target), kept hidden in
       the scene, never drawn, and the scene compiled: three.js keeps a
       compiled shader for as long as anything wears it, and the real
       markers, built the same way, find theirs waiting. */
    let warmId = null;
    const warmShaders = () => {
      warmId = null;
      try {
        const holder = new THREE.Group();
        holder.visible = false;
        holder.userData.kind = "shader-warm";
        const hx = (SQUARE_SIZE * GHOST_SCALE) / 2;
        [false, true].forEach((isCrush) => {
          const ind = theme.buildMoveIndicator && theme.buildMoveIndicator({ cx: 0, cz: 0, hx, hz: hx, isCrush, dir: "N" });
          if (ind && ind.root) holder.add(ind.root);
        });
        holder.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })));
        scene.add(holder);
        renderer.compile(scene, camera);
      } catch (e) { /* (they'll compile when first drawn, as before) */ }
    };
    const idle = typeof window.requestIdleCallback === "function";
    warmId = idle ? window.requestIdleCallback(warmShaders, { timeout: 6000 }) : setTimeout(warmShaders, 2500);
    // ?fps: the readout (fps-readout.js).
    const readout = fpsWanted() ? createFpsReadout() : null;
    const aboutFrame = () => ({
      pixelRatio: renderer.getPixelRatio(), tier: fit.tier, shadowMap: key.castShadow ? key.shadow.mapSize.x : 0, shadowsAlways,
      paced: !!(governorNow() && governorNow().state().paced),
      calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
    });

    /* ---- render loop ---- */
    let raf;
    let last = performance.now();
    function tick(now) {
      // (Held to 30 a second on a device that can't keep 60 evenly: this
      // refresh is skipped, nothing drawn; device-fit.js.)
      const gov = governorNow();
      if (gov && gov.skip(now)) { raf = requestAnimationFrame(tick); return; }
      const workStart = readout ? performance.now() : 0;
      /* Clamped, not raw. The AI's move search runs synchronously and can
         block the main thread for hundreds of milliseconds — JS is
         single-threaded, so this loop simply can't tick at all while
         that's happening. The instant it finishes and starts the AI's
         first roll, the next frame's raw (now - last) would be the
         entire blocked duration, which is already bigger than the
         roll's whole 300ms — so the animation would complete on its
         first processed frame instead of playing. It wouldn't look
         unsmooth so much as not happen at all, just jump to the end.
         Capping dt at a generous 100ms (well above any normal frame,
         comfortably below any real animation's duration) fixes this
         and any other cause of a stalled frame the same way, not just
         this one call site. */
      const dt = Math.min(now - last, 100);
      last = now;

      const goal = cam.current;
      const view = goal.view;

      /* A room to look round (theme.freeCamera: the den, the store). The
         user wanted to move about the room, and panning when zoomed in
         felt far too tight: there the target may go anywhere within
         `reach` of the board's centre and between yMin and yMax, and the
         board may leave the screen (Current Player View and Top-Down View
         bring it back). Every other theme keeps the board-visibility
         clamp below, unchanged. */
      const freeCam = theme.freeCamera;
      if (freeCam) {
        const d = Math.hypot(goal.target.x, goal.target.z);
        if (d > freeCam.reach) {
          goal.target.x *= freeCam.reach / d;
          goal.target.z *= freeCam.reach / d;
        }
        goal.target.y = Math.min(freeCam.yMax, Math.max(freeCam.yMin, goal.target.y));
      } else {
        /* At least 20% of the board must always stay within the visible
           frame, at any pan position, any zoom level, any camera tilt,
           and any spin — a fixed, unconditional floor, not just a limit
           on how far a single drag can go. Enforced on the GOAL here,
           every frame, rather than only at the moment of a pan: radius
           and phi can change independently afterward (wheel, pinch,
           drag-to-tilt), and a pan that satisfied this at one zoom/tilt
           could otherwise become invalid at another without ever being
           re-checked.

           The two axes are each solved independently below, but their
           RESULTS are combined into one shared elliptical budget (see
           the joint scaling after the vertical solve) rather than kept
           as fully separate allowances. A real diagonal drag — the
           common case, not the exception — used to be able to walk
           each axis right up to its own independent 100% limit at the
           same time, and satisfying "board visible" on the horizontal
           axis alone and again on the vertical axis alone does not
           imply the board stays visible under BOTH offsets at once.
           Confirmed by instrumenting cam.current live during a
           diagonal alt-drag: horizontal landed exactly on its clamp
           boundary as intended, but vertical — evaluated as if
           horizontal were still zero — kept climbing drag after drag to
           several times the board's own half-extent, because a
           wide-open frustum at that tilt reports high "overlap" on the
           board's forward/back span regardless of how far the view has
           already drifted sideways. The board ended up almost entirely
           off-screen despite both individual checks reporting success.
           The elliptical coupling below is the fix: once horizontal has
           used up its own budget, vertical's independent limit is
           scaled toward zero by the same amount, and vice versa is left
           alone deliberately (horizontal keeps its full independent
           limit unconditionally, since it was already correct in
           isolation) — asymmetric, but minimal against a confirmed bug
           rather than a symmetric rewrite of code that already worked.

           HORIZONTAL (XZ): a circular clamp on the goal's distance from
           the board's own center, which is the origin — the board is
           square and centered there, so a symmetric radius is the
           natural fit.

           groundHalfSpan approximates the ground-plane distance from
           dead-center-of-view to the edge of the vertical FOV as if the
           camera were looking straight down (radius * tan(halfFOV)).
           That's the SMALLEST such span across the actual pitch range —
           a grazing view shows MORE ground in the far direction, not
           less — so applying it uniformly in every horizontal direction
           is deliberately conservative: it can be somewhat stricter than
           strictly necessary in some directions, but can never let the
           board go further off-screen than intended in any of them.

           maxPanDistance is solved from requiring the overlap between
           the board's own span and the visible span to be at least
           MIN_VISIBLE_FRACTION of the board's width:
           boardHalfExtent*(1-2*MIN_VISIBLE_FRACTION), plus the visible
           half-span itself.

           Raised from 0.2 to 0.5 per feedback that the board was still
           very easy to pan almost entirely out of view — confirmed via
           a real alt-drag test: at 0.2, a sustained pan left barely a
           sliver of the board in frame, which is exactly what "at least
           20% visible" actually permits, just far too permissive to feel
           like a floor at all. The vertical clamp below got the
           equivalent tightening (0.45/0.15 -> a uniform 0.75) in an
           earlier round of feedback; this axis was simply never brought
           up to match. 0.5 specifically because it's the value at which
           this formula's own boardHalfExtent term vanishes to exactly
           zero (1 - 2*0.5 = 0) rather than going negative — the clamp
           distance becomes purely groundHalfSpan, i.e. the visible
           window's center can never leave the board's own silhouette,
           which stays well-behaved at every zoom level without needing
           a separate floor on the result. Matching the vertical case's
           0.75 exactly was checked and would still stay positive across
           the real zoom range (barely — 0.6 world units at the closest
           zoom), but 0.5 leaves headroom against the same kind of edge
           case rather than sitting right at the boundary of it. */
        const MIN_VISIBLE_FRACTION = 0.5;
        /* Per feedback, no more than 25% of the board may ever be fully
           out of viewing range in the vertical direction, at ANY tilt
           angle — so both vertical floors are now 0.75 (== 25% max out
           of view), same value in both directions rather than the
           previous asymmetric 0.45/0.15 split, which still let up to
           85% of the board pan out of view toward the top. This calls
           the exact numerically-validated model below (clampVerticalTarget)
           at every phi, so the 75% floor holds across the whole tilt
           range, not just at whatever angles were spot-checked before. */
        const BOTTOM_MIN_VISIBLE_FRACTION = 0.75;
        const TOP_MIN_VISIBLE_FRACTION = 0.75;
        const halfFovRad = (camera.fov / 2) * (Math.PI / 180);
        /* groundHalfSpan below must stay safe regardless of which way the
           camera is currently oriented (theta) — a world-space XZ pan can
           land on screen as a purely sideways, purely depth-wise, or
           diagonal motion depending on heading, so "safe in every
           direction" has to mean safe against the narrower of the two
           on-screen axes. camera.fov is Three's VERTICAL fov; on a
           narrow/tall viewport (aspect < 1 — a phone held in portrait,
           the common case) the true horizontal fov is smaller than that,
           so deriving groundHalfSpan from the vertical fov alone silently
           permits far more pan than keeps the board's on-screen width
           within the guaranteed fraction. Confirmed against a captured
           mobile-portrait recording: a horizontal drag pushed the board
           fully off-screen despite this clamp, on a device narrow enough
           (aspect ~0.45) that the gap between the two fovs is large.
           Taking the smaller of the two keeps the circle conservative on
           any aspect ratio, the same way it's already deliberately
           conservative across the pitch range (see above). */
        const halfHFovRad = Math.atan(Math.tan(halfFovRad) * camera.aspect);
        const groundHalfSpan = goal.radius * Math.tan(Math.min(halfFovRad, halfHFovRad));
        const maxPanDistance = (SLAB_MIN / 2) * (1 - 2 * MIN_VISIBLE_FRACTION) + groundHalfSpan;
        /* Zoomed in, anywhere over the board (user, a video of Futuris on
           a phone: "when I am zoomed in, I want to move the board over ...
           with my two fingers trying to pull and it won't go"; picked:
           "When zoomed in, two fingers can take the view anywhere over the
           board, right up to its edges. The screen always stays over the
           board, so it still can't be pushed off. Zoomed out, the limit
           stays as it is today."). The circle is the visible half-span,
           which shrinks with the zoom: right in (ZOOM_MIN, a phone) it kept
           the view's middle within a square and a half of the board's.
           So the target may also be anywhere the screen stays over the
           board: the slab's own rectangle, turned with it (boardGroup.
           rotation.y = -theta), less the visible half-span each side.
           Close in that reaches the board's edges; once the screen shows
           more than about half the board it lies inside the circle, so
           zoomed out nothing changes. Outside both, the nearer of the two
           edges. */
        const panDist = Math.hypot(goal.target.x, goal.target.z);
        if (panDist > maxPanDistance) {
          const roomX = SLAB_X / 2 - groundHalfSpan, roomZ = SLAB_Z / 2 - groundHalfSpan;
          const cT = Math.cos(goal.theta), sT = Math.sin(goal.theta);
          const lx = goal.target.x * cT + goal.target.z * sT, lz = -goal.target.x * sT + goal.target.z * cT;
          const overBoard = roomX > 0 && roomZ > 0 && Math.abs(lx) <= roomX && Math.abs(lz) <= roomZ;
          if (!overBoard) {
            const panK = maxPanDistance / panDist;
            let toX = goal.target.x * panK, toZ = goal.target.z * panK;
            if (roomX > 0 && roomZ > 0) {
              const qx = Math.max(-roomX, Math.min(roomX, lx)), qz = Math.max(-roomZ, Math.min(roomZ, lz));
              if (Math.hypot(lx - qx, lz - qz) < panDist - maxPanDistance) { toX = qx * cT - qz * sT; toZ = qx * sT + qz * cT; }
            }
            goal.target.x = toX;
            goal.target.z = toZ;
          }
        }
        /* How much of the horizontal budget the current position already
           spends, 0 (dead center) to 1 (right at the circular clamp
           above) — fed into the vertical solve below to couple the two
           axes. maxPanDistance is 0 only in a degenerate zero-radius
           case that never occurs in practice, but the guard keeps this
           finite regardless. */
        const horizUsage =
          maxPanDistance > 0
            ? Math.min(1, Math.sqrt(goal.target.x * goal.target.x + goal.target.z * goal.target.z) / maxPanDistance)
            : 0;

        /* VERTICAL (Y): panBy's vertical drag component moves target
           along the camera's own tilted up-vector, not world-up, so it
           can carry target.y off the board's actual plane (y=0) — a
           failure mode the horizontal clamp above cannot see at all,
           since it only looks at x/z.

           This calls the exact, numerically-validated model (see
           boardVerticalOverlapFraction / clampVerticalTarget, defined
           near pivotFor) rather than a closed-form approximation. That
           matters here specifically: an earlier attempt at a simple
           formula (maxPanDistance / sin(phi), on the theory that a
           vertical drift's on-screen effect scales with sin(phi)) was
           checked against the real ray-plane geometry across a full
           radius/phi grid and failed EVERY test — panning down always
           reported 0% board visibility while the formula still called it
           safe, because it had no way to notice the camera itself
           descending to or below board level. The true relationship is
           asymmetric between panning up and down and doesn't reduce to
           one clean expression, which is exactly why this is solved
           numerically per-frame against the actual geometry (24
           bisection steps against a couple of trig calls each — trivial
           cost) instead of approximated.

           The required visible fraction is ALSO asymmetric, deliberately
           — confirmed by directly projecting the board's center to
           screen space: positive target.y moves the board toward the
           BOTTOM of frame, negative toward the TOP.

           TOP_MIN_VISIBLE_FRACTION (15%) replaces what used to be an
           artificial camera-height floor. That floor was a workaround
           for a genuine bug in rayHitBoardPlaneY0 (see its own comment):
           at near-top-down pitch with a sufficiently negative target.y,
           two failure modes that needed to be treated oppositely — a ray
           genuinely reaching the horizon, versus a ray whose camera has
           already passed below the board and is looking away from it —
           were being conflated, which could make the board register as
           100% visible while the camera looked directly away from it.
           With that fixed at the root, the camera is free to go to or
           below board level (confirmed acceptable), governed by nothing
           but this function's own, now-correct output — no artificial
           floor needed or present. BOTTOM_MIN_VISIBLE_FRACTION (45%)
           applies only to the bottom direction, unchanged from before. */
        const verticalMinFraction = goal.target.y > 0 ? BOTTOM_MIN_VISIBLE_FRACTION : TOP_MIN_VISIBLE_FRACTION;
        /* clampVerticalTarget(goal.target.y, ...) would only clamp when
           goal.target.y ITSELF already fails the visibility check — a
           no-op whenever it's still within its own independent bound,
           which is exactly the case a diagonal drag hits (see the joint
           elliptical comment above): vertical looks individually fine
           while horizontal is already maxed out. Probing with a value
           far outside any real range instead (same sign as the current
           target, since the two directions are asymmetric) finds the
           TRUE independent boundary regardless of where goal.target.y
           currently sits, so it can be scaled down by horizUsage below
           rather than only being checked in isolation. 1000 world units
           is far past anything boardVerticalOverlapFraction could ever
           call visible at any real radius/phi, and 0 is always the
           known-safe other end of the search per clampVerticalTarget's
           own invariant, so the bisection still converges correctly. */
        const verticalSign = goal.target.y >= 0 ? 1 : -1;
        const verticalMaxMag = Math.abs(
          clampVerticalTarget(verticalSign * 1000, goal.radius, goal.phi, halfFovRad, verticalMinFraction)
        );
        const verticalBudget = Math.sqrt(Math.max(0, 1 - horizUsage * horizUsage));
        const verticalAllowedMag = verticalMaxMag * verticalBudget;
        goal.target.y = verticalSign * Math.min(Math.abs(goal.target.y), verticalAllowedMag);
      }

      /* Ease the rendered camera toward wherever input currently wants it.
         1 - e^(-dt/1000 * damping) is frame-rate independent: the same
         visual catch-up speed whether the tab is doing 30fps or 120fps,
         rather than a per-frame constant that would feel different
         across devices. damping itself isn't always the same constant
         — see RESET_CAMERA_DAMPING above for why a reset briefly uses a
         slower one. */
      const g = glideRef.current;
      if (g && !g.to) {
        const wrapTo = (d) => ((d % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
        g.from = { theta: view.theta, phi: view.phi, radius: view.radius, target: view.target.clone() };
        g.to = { theta: goal.theta, phi: goal.phi, radius: goal.radius, target: goal.target.clone() };
        g.dTheta = wrapTo(goal.theta - view.theta);
        g.start = now;
        const turn = Math.abs(g.dTheta) / Math.PI, tilt = Math.abs(goal.phi - view.phi), reach = Math.abs(goal.radius - view.radius) / Math.max(1, view.radius);
        const slow = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        g.dur = slow ? 450 : g.ms || Math.min(1600, 900 + 450 * turn + 300 * tilt + 350 * Math.min(1, reach) + 10 * view.target.distanceTo(goal.target));
        // A half turn of the board lifts away a touch on the way round
        // (not on a theme's own gentle glide, glideTo below).
        g.lift = g.ms ? 0 : 0.06 * turn;
      } else if (g && (Math.abs(goal.theta - g.to.theta) > 1e-6 || Math.abs(goal.phi - g.to.phi) > 1e-6 || Math.abs(goal.radius - g.to.radius) > 1e-6 || goal.target.distanceToSquared(g.to.target) > 1e-8)) {
        glideRef.current = null;
      }
      if (glideRef.current) {
        const u = Math.min(1, (now - g.start) / g.dur);
        const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        view.theta = g.from.theta + g.dTheta * e;
        view.phi = g.from.phi + (g.to.phi - g.from.phi) * e;
        view.radius = (g.from.radius + (g.to.radius - g.from.radius) * e) * (1 + g.lift * Math.sin(Math.PI * u));
        view.target.lerpVectors(g.from.target, g.to.target, e);
        if (u >= 1) glideRef.current = null;
      }
      const damping = now < resetTransitionUntilRef.current ? RESET_CAMERA_DAMPING : CAMERA_DAMPING;
      // (Gliding: the damping stands still this frame.)
      const k = glideRef.current ? 0 : 1 - Math.exp((-dt / 1000) * damping);
      /* Theta accumulates without bound as the board is spun, so a
         plain (goal - view) difference could be several full turns —
         e.g. recentring after a long session would spin past the target
         several times before settling. Wrapping the difference into
         [-PI, PI) always takes the short way round instead. */
      const rawDiff = goal.theta - view.theta;
      const wrapped = ((rawDiff % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
      view.theta += wrapped * k;
      view.phi += (goal.phi - view.phi) * k;
      view.radius += (goal.radius - view.radius) * k;
      view.target.lerp(goal.target, k);
      applyCamera();

      // Reuses the exact same zoom bounds the camera clamp already
      // uses, so a theme's ambient audio can never disagree with what
      // "fully zoomed in" actually means. A no-op for a theme whose
      // audio doesn't react to zoom.
      audioRef.current.setZoom(Math.max(0, Math.min(1, (ZOOM_MAX_FOR_BOARD - view.radius) / (ZOOM_MAX_FOR_BOARD - ZOOM_MIN))));

      const a = anim.current;
      if (a) {
        a.elapsed += dt * replayRateRef.current;
        const t = Math.min(a.elapsed / a.duration, 1);
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        /* Residual eased separately from rotation, but — critically —
           on a curve that ARRIVES AT ZERO VELOCITY, same as rotation
           does. This is the fix for pieces appearing to spring or snap
           to a slightly longer shape just after landing.

           The residual is a horizontal "catch-up" slide needed only
           because a piece's own size (PIECE_SCALE) is deliberately
           smaller than the square grid it moves across (SQUARE_SIZE);
           it is roughly a third of a piece's own size, so how it
           arrives is very visible. It was moved off rotation's curve
           to concentrate it toward landing, which helped — but the
           curves used (t^3, then t^2) both have MAXIMUM velocity at
           t=1. Both endpoints reached 1, so the piece landed in the
           right place, but it was still travelling at full speed the
           instant the animation ended and then stopped dead. A
           velocity discontinuity along the direction of travel reads
           exactly as a snap to a longer shape at the moment of
           landing.

           That also explains why only rolling pieces showed it and the
           Cabeza never did: the Cabeza slides via lerpVectors on the
           rotation easing below, whose velocity decays to zero, and it
           has no residual at all. Only rolls carry one.

           smoothstep(t)^2 keeps the backloading exactly — it is 0.25
           at the midpoint, identical to t^2 — while its derivative at
           t=1 is 0, matching rotation's. Same distance, same
           destination, same duration, same late-weighting; the only
           thing that changes is that it decelerates into the landing
           instead of slamming into it. Any future curve here must
           satisfy f(0)=0, f(1)=1, and f'(1)=0. */
        const smoothstep = t * t * (3 - 2 * t);
        const residualE = smoothstep * smoothstep;

        // A piece being shoved (Shoving LAW) glides alongside.
        if (a.push) a.push.forEach((pu) => pu.carrier.position.lerpVectors(pu.from, pu.to, e));
        if (a.kind === "roll") {
          a.pivot.setRotationFromAxisAngle(a.axis, a.angle * e);
          a.pivot.position.copy(a.base).addScaledVector(a.dirVec, a.residual * residualE);
        } else {
          /* Flat glide, no vertical arc — the Cabeza slides rather than
             rolls, so it has no physical reason to lift off the board. */
          a.carrier.position.lerpVectors(a.from, a.to, e);
        }

        if (t >= 1) {
          const done = a.onComplete;
          anim.current = null;
          done && done();
        }
      }

      /* Ghost (move-indicator) opacity fades — a fixed GHOST_FADE_MS
         transition toward whatever userData.opacityTo currently is,
         driven by the same clamped `now` used everywhere else in this
         loop. Both directions are handled the same way: appearing
         (opacityFrom 0 -> a hot/cold target) and disappearing
         (whatever it currently is -> 0), and re-targeting mid-fade
         (hover moving to a different direction before the previous
         target was ever reached) works for free, since this always
         re-reads elapsed time against opacityStart rather than
         assuming a fade runs to completion uninterrupted. A handful of
         objects at most (one per legal-move direction), so this is
         cheap even though it runs every frame. The actual opacity
         value is applied via the theme's own setOpacity() — see
         theme.buildMoveIndicator — rather than touching .material
         directly, since Futuris's indicator is a multi-mesh Group with no
         single material of its own; indicator.tick() separately drives
         Futuris's own entrance-animation position/depth on top of this,
         entirely independent of the opacity fade. */
      if (ghostGroup) {
        for (let i = ghostGroup.children.length - 1; i >= 0; i--) {
          const c = ghostGroup.children[i];
          if (c.userData.kind !== "ghostLine") continue;
          const { opacityFrom, opacityTo, opacityStart, fadingOut, indicator } = c.userData;
          if (opacityStart === undefined) continue;
          const e = Math.min((now - opacityStart) / GHOST_FADE_MS, 1);
          const opacity = opacityFrom + (opacityTo - opacityFrom) * e;
          c.userData.currentOpacity = opacity;
          indicator.setOpacity(opacity);
          indicator.tick(now);
          if (fadingOut && e >= 1) {
            ghostGroup.remove(c);
            indicator.dispose();
          }
        }
      }

      ambientRef.current && ambientRef.current.tick(now);
      // A theme may take the camera for a moment (the den's stereo), after
      // the chassis has placed it and before the frame is drawn.
      if (ambientRef.current && ambientRef.current.cameraOverride) ambientRef.current.cameraOverride(camera, dt);

      // This frame's matrices, once (scene.autoUpdate is off), and then the
      // shadows drawn again only if a caster or a shadow light has changed.
      scene.updateMatrixWorld();
      const shadowDrawn = shadowsChanged ? shadowsChanged(scene, now) : true;
      if (shadowsChanged && shadowDrawn) renderer.shadowMap.needsUpdate = true;
      if (gov) gov.govern(now, shadowDrawn);

      if (frameHooks.size) {
        camera.updateMatrixWorld();
        frameHooks.forEach((f) => f(now));
      }

      // A theme may draw the frame itself (Nova's Futuris summons: the frame
      // through its shock waves), returning true when it has.
      if (!(ambientRef.current && ambientRef.current.render && ambientRef.current.render(renderer, scene, camera))) renderer.render(scene, camera);
      if (readout) readout.frame(now, performance.now() - workStart, shadowDrawn, aboutFrame);
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      if (warmId != null) { if (idle) window.cancelIdleCallback(warmId); else clearTimeout(warmId); }
      ro.disconnect();
      if (readout) readout.dispose();
      unwatchGL();
      renderer.dispose();
      if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
      ambientRef.current && ambientRef.current.dispose();
      audioRef.current.dispose();
    };
  }, []);

  /* ------------------------ build pieces ------------------------- */
  // Keyed diff, not a full tear-down/rebuild: a piece whose object
  // reference is unchanged since the last time this ran had nothing
  // about it change (see commitRef's own comment on why that identity
  // holds for every piece a move didn't touch), so its existing mesh+
  // shell are already correct and are left alone — no dispose, no
  // rebuild, no repositioning. Only a piece that is new, whose reference
  // changed (moved/grew/shrunk), or that no longer exists gets touched.
  // This must keep every invariant the rest of the file depends on:
  // exactly one mesh (userData.kind "piece") and one shell (userData.kind
  // "shell") per live piece id, both live children of t.pieceGroup once
  // this effect finishes, since animateStep (userData.pieceId lookups),
  // hit-testing (userData.kind === "piece") and hover/selection all read
  // pieceGroup's children directly rather than through this cache.
  useEffect(() => {
    const t = three.current;
    if (!t.pieceGroup) return;
    if (anim.current) return; // mid-animation the moving mesh is live

    const group = t.pieceGroup;
    const cache = pieceMeshCacheRef.current;
    const seen = new Set();

    const disposeEntry = (entry) => {
      group.remove(entry.mesh, entry.shell);
      entry.mesh.geometry.dispose();
      entry.mesh.material.dispose();
      entry.shell.geometry.dispose();
      entry.shell.material.dispose();
    };

    pieces.forEach((p) => {
      seen.add(p.id);
      const cached = cache.get(p.id);
      if (cached && cached.pieceRef === p) return; // untouched since last render

      if (cached) disposeEntry(cached);

      const meta = PIECE_META[p.type];
      const isDark = p.owner === "dark";
      const isDisc = meta.shape === "disc";
      const center = pieceCenter(p);
      const y = restingY(p);

      // An odd-shaped piece (engine/shapes.js) is one seamless solid
      // with the same rounded edges as a box piece (the cubes only
      // explain its size), in the same box-centered frame, so it
      // places and rolls identically.
      const geo = isDisc
        ? new THREE.CylinderGeometry(
            (DISC_DIAM * CABEZA_SCALE) / 2,
            (DISC_DIAM * CABEZA_SCALE) / 2,
            DISC_H * CABEZA_SCALE,
            40
          )
        : p.vox
          ? makePolycubeSmooth(p, PIECE_SCALE, EDGE_RADIUS)
          : makeRoundedBox(
              p.w * PIECE_SCALE,
              p.z * PIECE_SCALE,
              p.h * PIECE_SCALE,
              EDGE_RADIUS
            );

      // Everything about HOW a piece is materialized and outlined is
      // theme-owned (see ARCHITECTURE.md) — Standard and Futuris use
      // genuinely different rendering techniques here, not the same
      // function with different colors.
      const { mesh, shell } = theme.buildPieceVisual({ piece: p, isDark, isDisc, geo, center, y });
      group.add(mesh);
      group.add(shell);
      cache.set(p.id, { pieceRef: p, mesh, shell });
    });

    // Anything left in the cache but not in `pieces` was captured,
    // resurrected away, or otherwise removed from play — dispose it so
    // it doesn't leak, and drop it from the cache.
    cache.forEach((entry, id) => {
      if (!seen.has(id)) {
        disposeEntry(entry);
        cache.delete(id);
      }
    });

    // Interlocked odd shapes: how far each piece is pressed now (a new
    // mesh starts on its squares and eases there).
    const press = pressOffsets(pieces);
    const P = pressRef.current;
    P.moving = false;
    cache.forEach((e, id) => {
      e.press = e.press || PRESS_NONE;
      e.pressTo = press.get(id) || PRESS_NONE;
      if (e.pressTo.x !== e.press.x || e.pressTo.z !== e.press.z) P.moving = true;
    });
    if (P.hooked !== t.frameHooks) {
      P.hooked = t.frameHooks;
      t.frameHooks.add((now) => {
        const dt = P.last ? Math.min(0.1, Math.max(0, (now - P.last) / 1000)) : 1 / 60;
        P.last = now;
        if (!P.moving || anim.current) return;
        const k = 1 - Math.exp(-dt / 0.08);
        let still = true;
        pieceMeshCacheRef.current.forEach((e) => {
          const at = e.press || PRESS_NONE, to = e.pressTo || PRESS_NONE;
          let dx = to.x - at.x, dz = to.z - at.z;
          if (!dx && !dz) return;
          if (!e.mesh || e.mesh.parent !== group) return;
          if (Math.abs(dx) > 0.002 || Math.abs(dz) > 0.002) { dx *= k; dz *= k; still = false; }
          [e.mesh, e.shell].forEach((o) => { if (o) { o.position.x += dx; o.position.z += dz; } });
          e.press = { x: at.x + dx, z: at.z + dz };
        });
        if (still) P.moving = false;
      });
    }
  }, [pieces]);

  // (The press off the pieces a move moves, as it begins, and off any
  // pressed to them: any whose press the board without the movers would
  // change. See pressRef.)
  const unpress = (ids) => {
    const cache = pieceMeshCacheRef.current;
    const rest = pressOffsets([...cache.values()].map((e) => e.pieceRef).filter((p) => p && !ids.has(p.id)));
    cache.forEach((e, id) => {
      const to = e.pressTo || PRESS_NONE, left = rest.get(id) || PRESS_NONE;
      if (!ids.has(id) && Math.abs(to.x - left.x) < 1e-6 && Math.abs(to.z - left.z) < 1e-6) return;
      const at = e.press;
      if (at && (at.x || at.z)) [e.mesh, e.shell].forEach((o) => { if (o) { o.position.x -= at.x; o.position.z -= at.z; } });
      e.press = PRESS_NONE; e.pressTo = PRESS_NONE;
    });
  };

  /* Placing pieces manually: the bench's pieces, each built as the world
     builds its pieces, and the board's marks (chassis/set-out.js), in
     groups of the board's own so they turn with it. A piece on the bench
     keeps its mesh while it stays put there (a drag carries that mesh). */
  useEffect(() => {
    const t = three.current;
    if (!t.boardGroup) return;
    if (!t.setOutGroup) { t.setOutGroup = new THREE.Group(); t.setOutGroup.name = "ec-set-out"; t.boardGroup.add(t.setOutGroup); }
    if (!t.benchGroup) { t.benchGroup = new THREE.Group(); t.benchGroup.name = "ec-bench"; t.boardGroup.add(t.benchGroup); }
    clearFeatureGroup(t.setOutGroup);
    const s = setOut;
    const cache = benchCacheRef.current;
    const spots = s ? benchSpots(s.so.bench, s.so.side) : new Map();
    const dropEntry = (id) => {
      const e = cache.get(id);
      cache.delete(id);
      if (!e) return;
      [e.mesh, e.shell].forEach((o) => {
        if (!o) return;
        if (o.parent) o.parent.remove(o);
        o.traverse((x) => {
          if (x.geometry) x.geometry.dispose();
          if (x.material) (Array.isArray(x.material) ? x.material : [x.material]).forEach((m) => m.dispose());
        });
      });
    };
    const onBench = new Set();
    if (s) s.so.bench.forEach((p) => {
      onBench.add(p.id);
      const spot = spots.get(p.id);
      const key = `${p.w}x${p.h}x${p.z}|${p.vox || ""}|${spot.x.toFixed(3)},${spot.z.toFixed(3)}`;
      const had = cache.get(p.id);
      if (had && had.key === key) return;
      if (had) dropEntry(p.id);
      const isDisc = PIECE_META[p.type].shape === "disc";
      const geo = isDisc
        ? new THREE.CylinderGeometry((DISC_DIAM * CABEZA_SCALE) / 2, (DISC_DIAM * CABEZA_SCALE) / 2, DISC_H * CABEZA_SCALE, 40)
        : p.vox ? makePolycubeSmooth(p, PIECE_SCALE, EDGE_RADIUS) : makeRoundedBox(p.w * PIECE_SCALE, p.z * PIECE_SCALE, p.h * PIECE_SCALE, EDGE_RADIUS);
      const y = restingY(p);
      const { mesh, shell } = theme.buildPieceVisual({ piece: p, isDark: p.owner === "dark", isDisc, geo, center: { x: spot.x, y: (p.z * PIECE_SCALE) / 2, z: spot.z }, y });
      // (Not the board's: nothing that looks for the board's pieces finds
      // these.)
      mesh.userData = { ...mesh.userData, kind: "bench-piece", pieceId: p.id };
      if (shell && shell !== mesh) shell.userData = { ...shell.userData, kind: "bench-shell", pieceId: p.id };
      t.benchGroup.add(mesh);
      if (shell && shell !== mesh && !shell.parent) t.benchGroup.add(shell);
      cache.set(p.id, { key, mesh, shell });
    });
    [...cache.keys()].forEach((id) => { if (!onBench.has(id)) dropEntry(id); });
    if (!s) return;
    const chosen = setOutFind(s, s.chosen);
    const dragging = !!(setOutDragRef.current && setOutDragRef.current.live);
    buildSetOutMarks(t.setOutGroup, {
      side: s.so.side,
      half: s.so.half,
      benchSpots: spots,
      bench: s.so.bench,
      chosen: chosen ? { piece: chosen, where: setOutOnBench(s, chosen.id) ? "bench" : "board", spot: spots.get(chosen.id) } : null,
      dots: chosen && !dragging ? freeAnchors(s.so, chosen.id, chosen) : [],
      aim: setOutAim,
      danger: (s.danger || []).map((id) => s.so.pieces.find((q) => q.id === id)).filter(Boolean),
      words: { bench: (theme.setOutWords && theme.setOutWords.bench) || "Bench" },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setOut, setOutAim]);

  /* Black Hole Squares LAW obstacle markers — a small, theme-agnostic
     pair of primitives per hole (a dark sphere plus a glowing ring),
     distinct from a piece or a ghost so it reads as a fixed board
     feature rather than either. Rebuilt from scratch on every change:
     there are at most two of these ever, so the per-piece diff/cache
     the pieces effect above needs isn't worth replicating here. Reads
     the chassis's own `blackHoles` React state (populated by
     finalizeSingularityBegin via useSetupExtras), not
     engine/constants.js's BLACK_HOLES directly — that plain module
     state is invisible to React's render cycle, same reason `pieces`
     itself is a separate useState. */
  // Empties a board-feature group (black holes, missing squares): every
  // geometry and material in it, nested ones included. Textures are left
  // alone: a theme's visuals may share cached ones.
  function clearFeatureGroup(group) {
    while (group.children.length) {
      const c = group.children.pop();
      c.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
      });
    }
  }
  useEffect(() => {
    const t = three.current;
    if (!t.holeGroup) return;
    const group = t.holeGroup;
    clearFeatureGroup(group);
    const HOLE_RADIUS = 0.42;
    blackHoles.forEach((hole, index) => {
      const center = pieceCenter({ row: hole.row, col: hole.col, w: 1, h: 1, z: 0 });
      // A theme can dress the holes in its own world (Tienda: a brass-
      // ringed pocket); otherwise the neutral orb below.
      if (theme.buildBlackHoleVisual) { group.add(theme.buildBlackHoleVisual({ center, radius: HOLE_RADIUS, index })); return; }
      // A near-black glossy orb — an actual black hole, not the earlier
      // purple. A faint cool-grey emissive keeps it from vanishing into a
      // dark board while still reading as a void; a little metalness gives
      // the surface a subtle sheen at its edge.
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(HOLE_RADIUS, 32, 24),
        new THREE.MeshStandardMaterial({
          color: 0x07080b,
          emissive: 0x161b22,
          emissiveIntensity: 0.35,
          roughness: 0.22,
          metalness: 0.55,
        })
      );
      sphere.position.set(center.x, HOLE_RADIUS, center.z);
      sphere.castShadow = true;
      // A flat neutral "event horizon" ring reads as a portal rather than
      // a plain dark ball — a cool silver, no hue, so it sits in either
      // theme. Kept a plain primitive, not an animated shader.
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(HOLE_RADIUS * 1.18, HOLE_RADIUS * 0.075, 16, 40),
        new THREE.MeshStandardMaterial({
          color: 0x2a2f37,
          emissive: 0xaeb6c2,
          emissiveIntensity: 0.85,
          roughness: 0.3,
          metalness: 0.2,
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(center.x, 0.02, center.z);
      group.add(sphere, ring);
    });
  }, [blackHoles]);

  /* Missing Squares TOPOLOGIES markers, theme-agnostic, two parts per
     square and nothing ABOVE the board (a rising column read as too
     distracting in play):
     - On the square: a flush overlay whose 8x8 sub-tiles keep reshuffling
       through blacks, greys and silvers (a small shader, time-driven by
       this effect's own rAF loop) — "this cell isn't really there."
     - Below the board: ONE continuous square tube of semi-opaque black
       fading out with depth (alpha by height in the shader, not stacked
       segments), only visible when the camera is tilted under the board. */
  useEffect(() => {
    const t = three.current;
    if (!t.missingGroup) return;
    const group = t.missingGroup;
    clearFeatureGroup(group);
    const FOOT = SQUARE_SIZE * 0.96;
    const COLUMN_H = 21;
    const overlayMats = [];
    missingSquares.forEach((sq, idx) => {
      const center = pieceCenter({ row: sq.row, col: sq.col, w: 1, h: 1, z: 0 });
      // A theme can show the square gone in its own way (Tienda: a hole
      // cut through the wooden board); otherwise the static below.
      if (theme.buildMissingSquareVisual) { group.add(theme.buildMissingSquareVisual({ center, size: FOOT, index: idx })); return; }
      const overlayMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uSeed: { value: idx * 17.31 + 3.7 } },
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -6,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          uniform float uTime; uniform float uSeed; varying vec2 vUv;
          float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)) + uSeed) * 43758.5453); }
          void main(){
            vec2 cell = floor(vUv * 16.0);
            float h0 = hash(cell);
            // each sub-tile re-rolls on its own staggered beat (~0.8-1.8s)
            float beat = floor(uTime * (0.56 + h0 * 0.64) + h0 * 10.0);
            float v = hash(cell + beat * 1.37);
            // Mostly dark: ~60% black, ~36% dark grey, ~4% silver.
            vec3 black = vec3(0.012,0.012,0.016), grey = vec3(0.13,0.135,0.15), silver = vec3(0.5,0.52,0.56);
            vec3 col = v < 0.6 ? black : (v < 0.96 ? grey : silver);
            // thin dark seams between sub-tiles
            vec2 f = fract(vUv * 16.0);
            float seam = step(0.08, f.x) * step(0.08, f.y);
            col *= mix(0.35, 1.0, seam);
            gl_FragColor = vec4(col, 0.96);
          }`,
      });
      overlayMats.push(overlayMat);
      const overlay = new THREE.Mesh(new THREE.PlaneGeometry(FOOT, FOOT), overlayMat);
      overlay.rotation.x = -Math.PI / 2;
      overlay.position.set(center.x, 0.006, center.z);
      group.add(overlay);

      const tubeGeo = new THREE.CylinderGeometry(FOOT / Math.SQRT2, FOOT / Math.SQRT2, COLUMN_H, 4, 1, true);
      tubeGeo.rotateY(Math.PI / 4);
      const tube = new THREE.Mesh(
        tubeGeo,
        new THREE.ShaderMaterial({
          uniforms: { uH: { value: COLUMN_H } },
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          vertexShader: `uniform float uH; varying float vDepth; void main(){ vDepth = 0.5 - position.y / uH; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
          fragmentShader: `varying float vDepth; void main(){ float a = 0.72 * pow(1.0 - clamp(vDepth,0.0,1.0), 1.6); gl_FragColor = vec4(0.0,0.0,0.0,a); }`,
        })
      );
      tube.position.set(center.x, -SLAB_THICKNESS - COLUMN_H / 2, center.z);
      group.add(tube);
    });
    let raf = 0;
    if (overlayMats.length) {
      const start = performance.now();
      const loop = (now) => {
        const s = (now - start) / 1000;
        overlayMats.forEach((m) => { m.uniforms.uTime.value = s; });
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }
    // Test-only hook (see __EC_TEST_BOARD__'s own comment) — the live
    // placement isn't otherwise observable from the page once a real
    // game has begun.
    if (typeof window !== "undefined") window.__EC_TEST_MISSING_SQUARES__ = missingSquares;
    return () => cancelAnimationFrame(raf);
  }, [missingSquares]);

  /* The check alert on the board (user: designs 2 and 3 of the five
     shown, with 5's card): for each piece that has your Cabeza in reach, a
     ghost of it where it would land on the Cabeza and an arc from it to
     there (user: "I thought the Hombro could not land on the cabeza, but
     it could"); and every square your Cabeza can still get to this turn,
     green where it's out of reach, red where it isn't, its own square red.
     Plain primitives in every world, like the black holes' rings; they
     turn with the board. Show me (checkShow) plays each line: a ghost of
     the piece tumbling, sliding or turning, move by move, onto the
     Cabeza, as the board's own moves are animated.
     An attack of two moves or more (user, shown the same Chato attack
     drawn both ways: "Yes, build it") has a fainter ghost at every stop
     on the way and a hop for each move instead of one arc over it all:
     the route on the board, from any angle, where it turns, and the
     squares a piece of yours could block (the card's "or block its
     way"). Every ghost outlined, or a faint one melts into the red
     squares under it. */
  const CHECK_RED = 0xff3b30, CHECK_GREEN = 0x2ee59d;
  function checkGhostMesh(state, opacity, edges = 0) {
    const disc = PIECE_META[state.type].shape === "disc";
    const geo = disc
      ? new THREE.CylinderGeometry((DISC_DIAM * CABEZA_SCALE) / 2, (DISC_DIAM * CABEZA_SCALE) / 2, DISC_H * CABEZA_SCALE, 40)
      : state.vox ? makePolycubeSmooth(state, PIECE_SCALE, EDGE_RADIUS)
        : makeRoundedBox(state.w * PIECE_SCALE, state.z * PIECE_SCALE, state.h * PIECE_SCALE, EDGE_RADIUS);
    /* (Pulled toward the camera, so a ghost lying on a piece's own faces
       draws over them: Show me starts on the attacker itself, and a turn
       on the spot stops where it stands. At the same depth the two fought,
       the piece showing through the red in jagged patches; user's
       screenshot, Minimal Mono.) */
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: CHECK_RED, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
    const c = pieceCenter(state);
    mesh.position.set(c.x, restingY(state), c.z);
    mesh.renderOrder = 6;
    // (The outline traced on a sharp-cornered copy, as Futuris's pieces are:
    // the rounded one's edges turn too gently for EdgesGeometry to find.)
    if (edges && !disc) {
      const sharp = state.vox ? makePolycubeGeometry(state, PIECE_SCALE) : new THREE.BoxGeometry(state.w * PIECE_SCALE, state.z * PIECE_SCALE, state.h * PIECE_SCALE);
      const line = new THREE.LineSegments(new THREE.EdgesGeometry(sharp, 10), new THREE.LineBasicMaterial({ color: CHECK_RED, transparent: true, opacity: edges, depthWrite: false }));
      sharp.dispose();
      line.renderOrder = 7;
      mesh.add(line);
    }
    return mesh;
  }
  const checkShowRef = useRef(null);
  // (Each press plays once: not again when the board's next drawn.)
  const checkShownRef = useRef(0);
  useEffect(() => {
    const t = three.current;
    if (!t.checkGroup) return undefined;
    const group = t.checkGroup;
    clearFeatureGroup(group);
    if (!checkView) return undefined;
    // The safe squares: green out of reach, red in it; the Cabeza's own red.
    const square = (row, col, safe, opacity) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(SQUARE_SIZE * 0.9, 0.02, SQUARE_SIZE * 0.9), new THREE.MeshBasicMaterial({ color: safe ? CHECK_GREEN : CHECK_RED, transparent: true, opacity, depthWrite: false }));
      const c = pieceCenter({ row, col, w: 1, h: 1, z: 0 });
      m.position.set(c.x, 0.015, c.z);
      m.renderOrder = 4;
      m.userData = { kind: "check-square", safe, row, col };
      group.add(m);
    };
    checkView.cabIds.forEach((id) => { const p = pieces.find((q) => q.id === id); if (p) square(p.row, p.col, false, 0.5); });
    checkView.escapes.forEach((e) => square(e.row, e.col, e.safe, e.safe ? 0.42 : 0.3));
    // An arc with its head, from A down to B, `lift` over the higher end;
    // the last of a line full size, the hops before it slighter.
    const arc = (A, B, lift, last, data) => {
      const C = A.clone().lerp(B, 0.5); C.y = Math.max(A.y, B.y) + lift;
      const curve = new THREE.QuadraticBezierCurve3(A, C, B);
      const mat = new THREE.MeshBasicMaterial({ color: CHECK_RED, transparent: true, opacity: 0.9, depthWrite: false });
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, last ? 0.075 : 0.06, 8, false), mat);
      tube.renderOrder = 7;
      tube.userData = { kind: "check-arc", ...data };
      const head = new THREE.Mesh(last ? new THREE.ConeGeometry(0.2, 0.44, 20) : new THREE.ConeGeometry(0.16, 0.34, 20), mat);
      const dir = curve.getTangent(1).normalize();
      head.position.copy(B).addScaledVector(dir, -0.12);
      head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      head.renderOrder = 7;
      head.userData = { kind: "check-arc-head", ...data };
      group.add(tube, head);
    };
    const topOf = (s) => { const c = pieceCenter(s); return new THREE.Vector3(c.x, s.z * PIECE_SCALE + 0.12, c.z); };
    // The ghost of each landing; of each stop on the way there, fainter;
    // and the arc, or a hop for each move.
    checkView.lines.forEach((line) => {
      const n = line.steps.length;
      const ghost = checkGhostMesh(line.steps[n - 1].to, 0.34, 0.95);
      ghost.userData = { kind: "check-ghost", attacker: line.attacker };
      group.add(ghost);
      line.steps.slice(0, -1).forEach((st, i) => {
        const stop = checkGhostMesh(st.to, 0.2, 0.8);
        stop.userData = { kind: "check-stop", attacker: line.attacker, move: i + 1, row: st.to.row, col: st.to.col };
        group.add(stop);
      });
      const cab = pieces.find((q) => q.id === line.cabeza);
      if (!cab) return;
      const b = pieceCenter(cab), B = new THREE.Vector3(b.x, DISC_H * CABEZA_SCALE + 0.32, b.z);
      if (n === 1) {
        const A = topOf(line.steps[0].from);
        arc(A, B, 1.4 + 0.25 * A.distanceTo(B), true, { attacker: line.attacker, move: 1 });
        return;
      }
      line.steps.forEach((st, i) => {
        const A = topOf(st.from), E = i === n - 1 ? B : topOf(st.to);
        // (A turn on the spot goes nowhere: its stop's ghost says it.)
        if (i < n - 1 && Math.hypot(E.x - A.x, E.z - A.z) < 0.05) return;
        arc(A, E, 0.7 + 0.2 * A.distanceTo(E), i === n - 1, { attacker: line.attacker, move: i + 1 });
      });
    });
    // Show me: each line played as a ghost, move by move; then gone.
    checkShowRef.current = null;
    if (!checkShow || checkShow === checkShownRef.current || !checkView.lines.length) return undefined;
    checkShownRef.current = checkShow;
    // (Tests may slow it down, to see it between their slow frames.)
    const slow = (typeof window !== "undefined" && window.__EC_TEST_HOOKS__ && window.__EC_TEST_SHOW_SLOW__) || 1;
    const STEP_MS = ROLL_MS * 2 * slow, GAP_MS = 260 * slow, HOLD_MS = 1000 * slow;
    // (The still ghosts and the arcs stand aside while it plays.)
    const still = group.children.filter((c) => ["check-ghost", "check-stop", "check-arc", "check-arc-head"].includes(c.userData.kind));
    const showStill = (v) => still.forEach((c) => { c.visible = v; });
    showStill(false);
    const plays = checkView.lines.map((line) => ({ line, mesh: null, holder: null }));
    const total = Math.max(...plays.map((pl) => pl.line.steps.length));
    const show = { playing: true, step: 0, steps: total, waiting: true };
    checkShowRef.current = show;
    // (The ghost waits on the piece while the camera comes round to
    // watch, frameCheckShow's glide; not past 2.5 s.)
    const pressed = performance.now();
    let start = null;
    let raf = 0;
    const place = (pl, i, e) => {
      const st = pl.line.steps[i];
      if (!pl.mesh || pl.at !== i) {
        if (pl.holder) { group.remove(pl.holder); pl.mesh.geometry.dispose(); pl.mesh.material.dispose(); }
        pl.mesh = checkGhostMesh(st.from, 0.72);
        pl.mesh.userData = { kind: "check-show" };
        pl.at = i;
        pl.holder = new THREE.Object3D();
        if (st.kind === "roll") {
          const pv = pivotFor(st.from, st.dir);
          pl.pv = pv;
          pl.holder.position.copy(pv.point);
          pl.mesh.position.sub(pv.point);
        } else if (st.kind === "pivot") {
          const pc = pivotCellOf(st.from);
          const point = new THREE.Vector3((pc.col + 0.5) * SQUARE_SIZE - OFF_X, 0, (pc.row + 0.5) * SQUARE_SIZE - OFF_Z);
          pl.pv = { point, axis: new THREE.Vector3(0, 1, 0), angle: (pivotTurnOfKey(st.dir) === "cw" ? -Math.PI / 2 : Math.PI / 2) * pivotQuartersOfKey(st.dir), dirVec: new THREE.Vector3(), residual: 0 };
          pl.holder.position.copy(point);
          pl.mesh.position.sub(point);
        } else {
          const a = pieceCenter(st.from), b = pieceCenter(st.to);
          pl.pv = { slide: new THREE.Vector3(b.x - a.x, 0, b.z - a.z) };
        }
        pl.holder.add(pl.mesh);
        group.add(pl.holder);
      }
      const ease = e < 0.5 ? 2 * e * e : 1 - Math.pow(-2 * e + 2, 2) / 2;
      if (pl.pv.slide) pl.holder.position.copy(pl.pv.slide).multiplyScalar(ease);
      else {
        const sm = e * e * (3 - 2 * e);
        pl.holder.setRotationFromAxisAngle(pl.pv.axis, pl.pv.angle * ease);
        pl.holder.position.copy(pl.pv.point).addScaledVector(pl.pv.dirVec, pl.pv.residual * sm * sm);
      }
    };
    const loop = (now) => {
      if (start === null) {
        if (glideRef.current && now - pressed < 2500) {
          plays.forEach((pl) => place(pl, 0, 0));
          raf = requestAnimationFrame(loop);
          return;
        }
        start = now;
        show.waiting = false;
      }
      const ms = Math.max(0, now - start); // (a frame stamped just before the press)
      const i = Math.floor(ms / (STEP_MS + GAP_MS));
      const within = ms - i * (STEP_MS + GAP_MS);
      if (i < total) {
        show.step = i + 1;
        plays.forEach((pl) => { const n = pl.line.steps.length; place(pl, Math.min(i, n - 1), i < n ? Math.min(1, within / STEP_MS) : 1); });
        raf = requestAnimationFrame(loop);
        return;
      }
      // Landed on the Cabeza: held a moment, then faded away.
      const after = ms - total * (STEP_MS + GAP_MS), fade = Math.min(1, Math.max(0, (after - HOLD_MS) / 450));
      plays.forEach((pl) => { if (pl.mesh) pl.mesh.material.opacity = 0.72 * (1 - fade); });
      if (fade < 1) { raf = requestAnimationFrame(loop); return; }
      plays.forEach((pl) => { if (pl.holder) { group.remove(pl.holder); pl.mesh.geometry.dispose(); pl.mesh.material.dispose(); } });
      show.playing = false;
      showStill(true);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); show.playing = false; showStill(true); };
  }, [checkView, checkShow, pieces]);
  if (typeof window !== "undefined" && window.__EC_TEST_HOOKS__) window.__EC_TEST_CHECK_SHOW__ = () => checkShowRef.current && { ...checkShowRef.current };

  /* Feeds the current position's "tension" to the audio engine, purely
     atmospheric (reads pieces, never writes game state). Standard's
     theme has no computeTension, so this is a no-op for it — the
     optional-chaining guard is metadata about which hooks a theme
     declares, not a chassis branch on which theme is active. */
  useEffect(() => {
    if (theme.computeTension) audioRef.current.setTension(theme.computeTension(pieces));
  }, [pieces]);

  /* ------------------------ build ghosts ------------------------- */
  /* A content signature for the current landing set. Rebuilding on
     entry count alone was both flickery and wrong: hovering a different
     piece with the same number of legal moves would have left stale
     footprints on the board. */
  const shadowSig = shadowEntries
    .map(([dir, m]) => {
      const c = m.candidate;
      return `${dir}:${c.row},${c.col},${c.w},${c.h},${c.z},${c.vox || ""}${m.crushes ? "!" : ""}`;
    })
    .join("|");

  useEffect(() => {
    const t = three.current;
    if (!t.ghostGroup) return;

    const group = t.ghostGroup;
    /* Hit-planes (invisible raycast targets) are removed immediately,
       always — regardless of whether the visual line for the same
       direction is about to fade out below. They exist purely for
       picking, and a stale one left interactive during a fade would
       mean the board could still respond to clicking/hovering a target
       that no longer corresponds to the current selection or hover —
       exactly the class of bug this whole feature is fixing. */
    group.children
      .filter((c) => c.userData.kind === "ghost")
      .forEach((c) => {
        group.remove(c);
        c.geometry && c.geometry.dispose();
        c.material && c.material.dispose();
      });

    /* Existing ghostLines are never reused by matching `dir` across a
       shadowSig change — a "N" ghost for one piece and a "N" ghost for
       a different piece sit at entirely different candidate squares,
       so treating them as the same object would risk visibly snapping
       a line to a new position instead of cross-fading. Every existing
       line is retargeted to fade OUT here, unconditionally, and every
       entry below always creates a brand-new line to fade IN — a
       coincidental exact repeat would at worst cross-fade a line with
       an identical one sitting on top of it, which is invisible. */
    group.children
      .filter((c) => c.userData.kind === "ghostLine")
      .forEach((c) => setGhostLineTarget(c, 0, true));

    // Where each pivot arrow ends: the planted cube's centre and the
    // angle of the arm's end after the turn.
    const pivotEnd = (cand) => {
      const pc = pivotCellOf(cand);
      const arm = pivotArmPoint(cand);
      const center = {
        x: (pc.col + 0.5) * SQUARE_SIZE - OFF_X,
        z: (pc.row + 0.5) * SQUARE_SIZE - OFF_Z,
      };
      const ax = arm.col * SQUARE_SIZE - OFF_X - center.x;
      const az = arm.row * SQUARE_SIZE - OFF_Z - center.z;
      return { center, ax, az, toAngle: Math.atan2(az, ax) };
    };
    /* A piece that reaches out both ways alike lands on the same squares
       turned either way, so both arrows ended at the same spot and their
       heads met (user). Then each goes across one end of the piece
       instead (user: "one could be on the other side of the piece"): the
       clockwise one across one tip, the anticlockwise one across the
       other, each the way that tip would go. `tip`: the angle of the tip
       the clockwise arrow crosses (where its arm starts). */
    const pivotMoves = Object.fromEntries(shadowEntries.filter(([, m]) => m.isPivot).map(([d, m]) => [d, m]));
    let tip = null;
    if (pivotMoves["pivot-cw"] && pivotMoves["pivot-ccw"]) {
      const a = pivotEnd(pivotMoves["pivot-cw"].candidate).toAngle, b = pivotEnd(pivotMoves["pivot-ccw"].candidate).toAngle;
      if (Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 0.6) tip = a - Math.PI / 2;
    }

    shadowEntries.forEach(([dir, move]) => {
      // Cantilever Pivot: a curved arrow round the planted cube instead
      // of a square marker (see buildPivotArrow).
      if (move.isPivot) {
        const cand = move.candidate;
        const cw = pivotTurnOfKey(dir) === "cw";
        // (A half turn the long way round, Swing past the edge's: its arrow
        // goes half round, out over the edge it swings past.)
        const quarters = pivotQuartersOfKey(dir);
        const { center, ax, az } = pivotEnd(cand);
        const across = tip === null || quarters > 1 ? null : cw ? tip : tip + Math.PI;
        const toAngle = across === null ? pivotEnd(cand).toAngle : across + (cw ? Math.PI / 4 : -Math.PI / 4);
        const arrow = buildPivotArrow({
          center,
          radius: Math.hypot(ax, az),
          fromAngle: toAngle + (cw ? -Math.PI / 2 : Math.PI / 2) * quarters,
          toAngle,
          y: cand.z * PIECE_SCALE + 0.14,
          color: cand.owner === "dark" ? HEX.glowCyan : HEX.glowAmber,
          tubeRadius: SQUARE_SIZE * 0.1,
          hitRadius: SQUARE_SIZE * 0.42,
          dir,
        });
        group.add(arrow.hit);
        const marker = arrow;
        marker.root.userData = { dir, kind: "ghostLine", isCrush: false, indicator: marker };
        setGhostLineTarget(marker.root, 0.5, false);
        group.add(marker.root);
        return;
      }
      const cand = move.candidate;
      const isCrush = !!move.crushes;
      const cx = (cand.col + cand.w / 2) * SQUARE_SIZE - OFF_X;
      const cz = (cand.row + cand.h / 2) * SQUARE_SIZE - OFF_Z;

      /* Invisible hit target. A dashed line is a poor raycast target —
         thin, and full of gaps — so picking is done against a plane
         that is present but draws nothing. */
      const hit = new THREE.Mesh(
        new THREE.PlaneGeometry(
          cand.w * SQUARE_SIZE * GHOST_SCALE,
          cand.h * SQUARE_SIZE * GHOST_SCALE
        ),
        new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      hit.rotation.x = -Math.PI / 2;
      hit.position.set(cx, 0.02, cz);
      // (Its squares: a click on a piece standing on them is this move,
      // pick() below.)
      hit.userData = { dir, kind: "ghost", isCrush, cand: { row: cand.row, col: cand.col, w: cand.w, h: cand.h } };
      group.add(hit);

      /* Move-indicator visual: entirely theme-owned (see
         theme.buildMoveIndicator in themes/standard.js and
         themes/futuris.js) — Standard's own dashed square and Futuris's
         animated corner-bracket reticle are genuinely different
         objects, not the same shape recolored. The chassis only owns
         WHEN this fades in/out or brightens on hover (below), via the
         returned setOpacity(); everything about HOW it looks and
         animates is the theme's call. */
      const hx = (cand.w * SQUARE_SIZE * GHOST_SCALE) / 2;
      const hz = (cand.h * SQUARE_SIZE * GHOST_SCALE) / 2;
      const indicator = theme.buildMoveIndicator({ cx, cz, hx, hz, isCrush, dir });
      indicator.root.userData = { dir, kind: "ghostLine", isCrush, indicator };
      /* Starts invisible and is immediately targeted to fade up to its
         real (hot/cold) opacity — see the hover-emphasis effect just
         below, which computes that value the same way it always has.
         This is what makes a newly-hovered or newly-selected piece's
         indicators fade IN instead of appearing instantly. Futuris's own
         indicator additionally runs its own entrance animation on top
         of this opacity fade (see its tick()), driven independently. */
      setGhostLineTarget(indicator.root, isCrush ? 0.8 : 0.5, false);
      group.add(indicator.root);
    });
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [shadowSig]);

  /* Hover emphasis retargets the fade rather than setting opacity
     directly — sliding between footprints must not re-create meshes,
     and must not pop straight to the new value either, now that this
     is animated. Skips any line already fading out (from the effect
     above): its target is 0 regardless of hover state, since it no
     longer belongs to the current selection/hover at all. */
  useEffect(() => {
    const t = three.current;
    if (!t.ghostGroup) return;
    t.ghostGroup.children.forEach((c) => {
      if (c.userData.kind !== "ghostLine" || c.userData.fadingOut) return;
      const isHot = c.userData.dir === hoverShadow;
      const target = c.userData.isCrush ? (isHot ? 1 : 0.8) : isHot ? 0.95 : 0.5;
      if (c.userData.opacityTo !== target) setGhostLineTarget(c, target, false);
    });
  }, [hoverShadow, shadowSig]);

  /* --------------------------- moves ----------------------------- */
  const makeEntry = useCallback(
    (piece, dirs, mark) => ({
      player: piece.owner,
      notation: `${PIECE_META[piece.type].label}: ${dirs.join(".")}`,
      mark: mark || "",
    }),
    []
  );

  /* Log entry from piece-tagged steps (see pendingSteps). Consecutive
     steps by the same piece group under that piece's label, so a normal
     one-piece turn reads exactly like makeEntry ("T: N.E") while a Split
     Movement turn names each piece it moved ("O: N  ·  Ch: E"). `player`
     is passed explicitly because a Split turn moves two of that one
     player's pieces — there's no single "the piece" to read an owner off. */
  const makeStepEntry = useCallback((steps, mark, player) => {
    const groups = [];
    for (const s of steps) {
      const last = groups[groups.length - 1];
      if (last && last.pieceId === s.pieceId) last.dirs.push(s.dir);
      else groups.push({ pieceId: s.pieceId, label: s.label, dirs: [s.dir] });
    }
    return {
      player,
      notation: groups.map((g) => `${g.label}: ${g.dirs.join(".")}`).join("  ·  "),
      mark: mark || "",
    };
  }, []);

  const endTurn = useCallback((nextLog, turnEntry) => {
    // Online: your own turn, settled, goes down the line (one that came
    // down it, or was replayed after a reconnect, doesn't go back).
    const driven = onlineDrivenRef.current;
    onlineDrivenRef.current = false;
    if (turnEntry && onlineRef.current && !driven && turnEntry.currentPlayer === onlineRef.current.mySide) sendOnlineTurn(turnEntry.steps);
    if (turnEntry) setTurnHistory((prev) => [...prev, turnEntry]);
    setSelectedId(null);
    setHoveredId(null);
    setHoverShadow(null);
    setStepsUsed(0);
    setMovedPieceIds([]);
    setPendingSteps([]);
    setTurnSnapshot(null);
    setPendingNotation([]);
    setCurrentPlayer((prev) => (prev === "dark" ? "light" : "dark"));
    if (nextLog) setLog(nextLog);
  }, []);

  /* A piece that rolls out and back — E then W, N then S, or a Cabeza
     stepping out and returning — lands on exactly the square and
     orientation it started the turn in. That's not a move, it's the
     turn's starting position with extra steps spent getting nowhere, so
     it doesn't get logged and the turn does not pass. Every OTHER
     two-step combination (same direction twice, or mixing row/col axes
     via a diagonal-ish corner turn) genuinely changes at least one of
     row/col/w/h/z, so this check only ever fires on a true round trip —
     see rollBlock: E followed by W is the one pairing that's a literal
     algebraic inverse of itself. sameState itself now lives at module
     scope, alongside the other pure rules functions — the AI's turn
     generator (below) needs the exact same definition of "not a move"
     that the game engine enforces here, not a second copy that could
     drift out of sync with it. */
  function settleTurn(currentPieceState, notation, steps) {
    const origin = turnSnapshot && turnSnapshot.find((p) => p.id === currentPieceState.id);
    aiDirsRef.current = null; // whichever branch below runs, this turn is over
    pendingIntentRef.current = null; // and so is any queued continuation for it
    // Piece-tagged steps for the log/undo. Callers mid-commit pass the
    // up-to-date array (the just-committed move isn't in state yet); the
    // AI/Stop-here callers pass the settled pendingSteps. Fall back to a
    // single-piece record so any caller that omits it still logs sensibly.
    const turnSteps =
      steps && steps.length
        ? steps
        : notation.map((d) => ({ pieceId: currentPieceState.id, label: PIECE_META[currentPieceState.type].label, dir: d }));
    // The "rolled out and back" void only applies to a turn that touched a
    // SINGLE piece and left it exactly where it began (E then W). A genuine
    // multi-piece Split turn always changed the board, so it never voids —
    // and `currentPieceState` is that one piece's final state in the
    // single-piece case, so no stale board read is needed.
    const distinctMoved = new Set(turnSteps.map((s) => s.pieceId));
    const shovedSomething = turnSteps.some((s) => s.shoved);
    if (distinctMoved.size <= 1 && !shovedSomething && origin && sameState(origin, currentPieceState)) {
      setSelectedId(null);
      setHoveredId(null);
      setHoverShadow(null);
      setStepsUsed(0);
      setMovedPieceIds([]);
      setPendingSteps([]);
      setTurnSnapshot(null);
      setPendingNotation([]);
      return; // currentPlayer untouched, log untouched — as if this turn never happened
    }
    endTurn([...log, makeStepEntry(turnSteps, "", currentPlayer)], {
      pieces: turnSnapshot || pieces,
      currentPlayer,
      log,
      status: "playing",
      winner: null,
      winReason: "",
      pieceId: currentPieceState.id,
      dirs: notation,
      steps: turnSteps,
      crushedPiece: null,
      // (Where the turn stood before each of its moves, so Undo move can
      // open it again just short of its last: handleUndoMove.)
      trail: turnTrailRef.current,
    });
  }

  /* Commit runs after the animation lands, so board state and the
     rendered pose never disagree. */
  commitRef.current = (piece, dir, move) => {
    if (!turnSnapshot) turnTrailRef.current = []; // first move of a turn
    const notation = [...(piece.id === selectedId ? pendingNotation : []), dir];
    // Piece-tagged running record of the turn (see pendingSteps). It
    // accumulates across a Split turn the same way `notation` does — the
    // selection gate sets selectedId to the second piece before it moves,
    // so `piece.id === selectedId` carries the prior steps forward rather
    // than starting over.
    const stepsNext = [
      ...(piece.id === selectedId ? pendingSteps : []),
      // `shoved` marks a step that pushed another piece (Shoving LAW) — such
      // a turn always changed the board, even if the mover ends back home.
      {
        pieceId: piece.id, label: PIECE_META[piece.type].label, dir,
        ...(move.shoves ? { shoved: move.shoves.map((q) => q.id) } : {}),
        // A move that can't be undone by rolling back the other way — a
        // trip through a black hole, or a push — keeps where everything it
        // touched started, so undo can put it back exactly (reverseStep).
        ...(move.teleports || move.shoves
          ? {
              from: piece,
              teleports: !!move.teleports,
              ...(move.shoves ? { shovedFrom: move.shoves.map((q) => pieces.find((p) => p.id === q.id)).filter(Boolean) } : {}),
            }
          : {}),
      },
    ];
    // Distinct pieces moved this turn after this move — the Split Movement
    // 2-piece cap counts these, not the number of moves.
    const movedAfter = movedPieceIds.includes(piece.id) ? movedPieceIds : [...movedPieceIds, piece.id];
    let nextPieces = pieces.map((p) => (p.id === piece.id ? move.candidate : p));
    // Shoving LAW: every pushed piece lands where the push put it.
    if (move.shoves) nextPieces = applyShoves(nextPieces, move.shoves);

    if (move.crushes) {
      // Only a Cabeza can ever be `crushes` (see evaluateBlockLanding).
      // With MATTER's 2-Cabeza roster option, that's no longer always
      // game-ending, though \u2014 SINGULARITY_DESIGN.md's own asymmetry:
      // crushing one of a player's two Cabezas doesn't end the game,
      // only crushing the LAST one does. A normal one-Cabeza-per-side
      // game always has crushedOwnerHasCabezaLeft === false here (there
      // was only ever the one), so this generalizes the original
      // always-ends-the-game behavior rather than changing it.
      nextPieces = nextPieces.filter((p) => p.id !== move.crushes.id);
      const crushedOwnerHasCabezaLeft = nextPieces.some(
        (p) => p.type === "cabeza" && p.owner === move.crushes.owner
      );
      if (!crushedOwnerHasCabezaLeft) {
        setPointsFinal({ player: currentPlayer, left: Math.max(0, turnBudget() - ((piece.id === selectedId ? stepsUsed : 0) + moveCost(move))) });
        audioRef.current.playCapture();
        windingDownRef.current = true;
        audioRef.current.playWin();
        audioRef.current.playPowerOff(); // any game ending plays Begin Game's reverse, not just a manual End Active Game
        audioRef.current.beginFadeOut(3);
        setPieces(nextPieces);
        setLog([...log, makeStepEntry(stepsNext, "\u00d7", currentPlayer)]);
        sendOnlineTurnIfMine(stepsNext);
        setTurnHistory((prev) => [
          ...prev,
          {
            pieces: turnSnapshot || pieces,
            currentPlayer,
            log,
            status: "playing",
            winner: null,
            winReason: "",
            pieceId: piece.id,
            dirs: notation,
            steps: stepsNext,
            crushedPiece: move.crushes,
          },
        ]);
        setStatus("finished");
        setWinner(currentPlayer);
        setWinReason("Cabeza crushed");
        setSelectedId(null);
        setHoveredId(null);
        setHoverShadow(null);
        setStepsUsed(0);
        setMovedPieceIds([]);
        setPendingSteps([]);
        setTurnSnapshot(null);
        setPendingNotation([]);
        setBusy(false);
        aiDirsRef.current = null;
        return;
      }
      // The crushed side still has another Cabeza \u2014 this is a capture,
      // not a game-ender. Play the cue and fall through into the same
      // move-continuation tail any other successful roll uses below
      // (nextPieces already has the crushed piece removed).
      audioRef.current.playCapture();
    }

    if (piece.type === "cabeza" && move.candidate.row === GOAL_ROW[piece.owner]) {
      setPointsFinal({ player: currentPlayer, left: Math.max(0, turnBudget() - ((piece.id === selectedId ? stepsUsed : 0) + moveCost(move))) });
      windingDownRef.current = true;
      audioRef.current.playWin();
      audioRef.current.playPowerOff();
      audioRef.current.beginFadeOut(3);
      setPieces(nextPieces);
      setLog([...log, makeStepEntry(stepsNext, "\u2726", currentPlayer)]);
      sendOnlineTurnIfMine(stepsNext);
      setTurnHistory((prev) => [
        ...prev,
        {
          pieces: turnSnapshot || pieces,
          currentPlayer,
          log,
          status: "playing",
          winner: null,
          winReason: "",
          pieceId: piece.id,
          dirs: notation,
          steps: stepsNext,
          crushedPiece: null,
        },
      ]);
      setStatus("finished");
      setWinner(currentPlayer);
      setWinReason("Cabeza reached the far edge");
      setSelectedId(null);
      setHoveredId(null);
      setHoverShadow(null);
      setStepsUsed(0);
      setMovedPieceIds([]);
      setPendingSteps([]);
      setTurnSnapshot(null);
      setPendingNotation([]);
      setBusy(false);
      aiDirsRef.current = null;
      return;
    }

    // Cubes, not box volume (an odd shape weighs what it's made of), and
    // the face it came down on (how low a wood theme's knock is); and, a
    // roll, how far it fell going over (how hard the Monolith's stones
    // land; none for a pivot or a jump). Not a slide (the Cabeza's, or any
    // piece's) where the pieces are wood: nothing comes down (slides).
    if (!((theme.woodPieces || theme.slidesGlide) && (slidesOnly(piece) || move.isSlide))) {
      audioRef.current.playLanding(cubeCount(piece), contactArea(move.candidate), !move.isSlide && !isSlideKey(dir) && !isPivotKey(dir) && !move.teleports ? rollDrop(piece, move.candidate) : undefined);
      noteMoveSound("landing", piece, true);
    }

    /* A move that puts the board back exactly how it was earlier this
       turn (rolling out and back, pivoting there and back, a Split turn's
       second piece stepping home) costs nothing: the turn rewinds to that
       earlier point — points, notation and steps — as if the detour never
       happened. Back at the turn's start, the turn is simply open again.
       Human turns only: the AI never plans a detour, and its step-by-step
       replay counts on the points it planned with. A crush or a shove
       changes the board for good, so neither can be walked back. */
    const trail = turnTrailRef.current;
    if (currentPlayer !== foeSide && !replayingRef.current && !move.crushes && !move.shoves) {
      const sameBoard = (a, b) =>
        a.length === b.length && a.every((p) => { const q = b.find((x) => x.id === p.id); return q && sameState(p, q); });
      const k = trail.findIndex((e) => sameBoard(e.board, nextPieces));
      if (k >= 0) {
        const e = trail[k];
        turnTrailRef.current = trail.slice(0, k);
        setPointsPulse((n) => n + 1); // the points counter flashes the refund
        setPieces(nextPieces);
        setHoverShadow(null);
        if (k === 0) {
          setTurnSnapshot(null);
          setStepsUsed(0);
          setMovedPieceIds([]);
          setPendingSteps([]);
          setPendingNotation([]);
          setSelectedId(piece.id);
          setHoveredId(piece.id);
        } else {
          setStepsUsed(e.used);
          setMovedPieceIds(e.moved);
          setPendingSteps(e.steps);
          setPendingNotation(e.notation);
          setSelectedId(e.selected);
          setHoveredId(e.selected);
        }
        setBusy(false);
        return;
      }
    }
    turnTrailRef.current = [
      ...trail,
      {
        board: pieces,
        used: piece.id === selectedId ? stepsUsed : 0,
        moved: movedPieceIds,
        steps: piece.id === selectedId ? pendingSteps : [],
        notation: piece.id === selectedId ? pendingNotation : [],
        selected: piece.id,
      },
    ];

    setPieces(nextPieces);
    setTurnSnapshot(turnSnapshot || pieces);
    setPendingNotation(notation);
    setHoverShadow(null);

    // Split Movement: under the law, a turn's points are a shared bank
    // spendable across up to MAX_PIECES_PER_TURN distinct pieces — for the
    // human and the AI alike (the AI's plan names each step's piece; see
    // the AI orchestration effect, which hands a step to a second piece).
    const splitOn = !!ACTIVE_LAWS.splitMovement;

    // A Slide always costs TWO action points; a roll costs one (moveCost).
    // So in a normal 2-point turn a slide spends the whole turn, and with
    // "3 Actions Per Turn" it leaves exactly one point — a single follow-up
    // roll ("a slide and an additional roll"). Under Split Movement the
    // bank is the whole turn's (turnBudget), shared across pieces; the
    // per-piece budget equals it anyway (every piece's base is 2).
    const budget = splitOn ? turnBudget() : maxStepsFor(piece.type);
    const used = (piece.id === selectedId ? stepsUsed : 0) + moveCost(move);

    // Whether the turn ends now. A Black Hole Squares wormhole landing
    // (move.teleports) ends it regardless; otherwise the shared engine rule
    // (turnContinues) decides — the current piece keeps going while it has a
    // legal move and the bank isn't spent, and under Split Movement the turn
    // also stays open when a point remains, the 2-piece cap isn't reached,
    // and some other piece can move. Without Split Movement it reduces to
    // the original per-piece rule.
    const stop =
      move.teleports ||
      !turnContinues(nextPieces, currentPlayer, movedAfter, move.candidate, used, budget, splitOn);

    if (stop) {
      // Points left over that nothing could spend: say why, so the turn
      // ending doesn't look like a glitch (the player's own turns only).
      if (!move.teleports && used < budget && currentPlayer !== foeSide && !replayingRef.current) {
        const left = budget - used;
        const why =
          piece.type === "opa" && !splitOn
            ? "an Opa moves only once per turn"
            : splitOn && movedAfter.length >= maxPiecesPerTurn()
              ? maxPiecesPerTurn() === 3 ? "only three pieces can move per turn" : "only two pieces can move per turn"
              : "no move fits the actions left";
        setUnusedNote({ key: Date.now(), text: t(left > 1 ? "{n} actions unused: {why}" : "{n} action unused: {why}", { n: left, why }) });
      }
      // The check alert's last word (checkHold): your turn against the
      // computer ending with your Cabeza in its reach waits, the alert up,
      // set as it would be mid-turn so Take back (handleUndoTurn) and Hold
      // to end (handleStopHere) find the turn's steps.
      if (checkAlert && foeSide && currentPlayer !== foeSide && !replayingRef.current && withFullTurn(() => cabezaThreats(nextPieces, currentPlayer)).length) {
        setMovedPieceIds(movedAfter);
        setPendingSteps(stepsNext);
        setSelectedId(piece.id);
        setHoveredId(piece.id);
        setStepsUsed(used);
        setCheckDismissed(""); // (put away earlier this turn or not, it's up now)
        setCheckHold({ piece: move.candidate, notation, steps: stepsNext });
      } else settleTurn(move.candidate, notation, stepsNext);
    } else {
      setMovedPieceIds(movedAfter);
      setPendingSteps(stepsNext);
      setSelectedId(piece.id);
      setHoveredId(piece.id);
      setStepsUsed(used);
    }
    setBusy(false);
  };

  /* Animates one step from an explicit piece state. Kept separate from
     the rules so it can drive playback in either direction — forward for
     a move, inverted for an undo. On completion the parts are re-attached
     to the piece group with their world pose preserved, which is what
     lets steps be chained without a rebuild in between. */
  const animateStep = useCallback((state, key, onDone, shove = null) => {
    const t = three.current;
    // (The pieces it moves, the one moving and any it shoves, let go of a
    // press first, and those pressed to them: the move works from their
    // squares. Only those.)
    unpress(new Set([state.id, ...(shove || []).map((q) => q.id)]));
    // (Two sets of black holes: the other set's way out is the same
    // movement into the hole.)
    const dir = plainKeyOf(key);
    const parts = t.pieceGroup.children.filter((c) => c.userData.pieceId === state.id);
    /* Shoving LAW: each pushed piece (a shove can push several side by
       side) glides to where it's pushed over the same time as the move,
       on its own carrier (see `push` in the anim tick), and is handed
       back to the piece group when the move lands. */
    const push = [];
    (shove || []).forEach((q) => {
      const shovedParts = t.pieceGroup.children.filter((c) => c.userData.pieceId === q.id);
      const shovedState = q.state;
      if (!shovedParts.length || !shovedState) return;
      const from = pieceCenter(shovedState);
      const to = pieceCenter({ ...shovedState, row: q.row, col: q.col });
      const fromVec = new THREE.Vector3(from.x, 0, from.z);
      const carrier = new THREE.Object3D();
      carrier.position.copy(fromVec);
      t.boardGroup.add(carrier);
      shovedParts.forEach((c) => {
        c.position.sub(fromVec);
        carrier.add(c);
      });
      push.push({ carrier, parts: shovedParts, from: fromVec.clone(), to: new THREE.Vector3(to.x, 0, to.z) });
    });
    if (!parts.length) {
      onDone();
      return;
    }

    // A Slide (see legalSlideSteps/rules.js) is a pure translate for
    // ANY piece shape, not just Cabeza's own disc — its key carries the
    // "slide-" prefix precisely so this playback code, which only ever
    // sees a bare dir string, can tell it apart from a same-lettered
    // roll (STEP_DIRS and ROLL_DIRS share N/E/S/W).
    const isSlideMove = isSlideKey(dir);
    const baseDir = isSlideMove ? baseDirOfSlideKey(dir) : dir;

    /* The motion is starting right now, for exactly `duration` ms — the
       one moment a theme's own audio can sync a rolling/tumbling cue to
       the actual animation, as opposed to playLanding below (fired only
       once the animation completes, i.e. already too late to sound like
       it accompanied the motion itself). Same shape/kind distinction as
       the branch below: a translate (disc, or any Slide) uses SLIDE_MS
       rather than ROLL_MS, though both constants share one value today. */
    // (A slide, the Cabeza's or any piece's, where the pieces are wood:
    // the world's slide, if it has one, never a roll's start.)
    if ((theme.woodPieces || theme.slidesGlide) && slides(state, dir)) {
      const slide = audioRef.current.playSlide;
      if (slide) audioRef.current.playSlide(cubeCount(state), SLIDE_MS);
      noteMoveSound("slide", state, !!slide);
    } else {
      audioRef.current.playRollStart(cubeCount(state), PIECE_META[state.type].shape === "disc" || isSlideMove ? SLIDE_MS : ROLL_MS);
      noteMoveSound("rollStart", state, true);
    }

    /* Move-triggered ambient FX (weight lifting/landing glow, glitch
       bursts, landing shockwave) — entirely theme-owned. These
       properties only exist on three.current when a theme's own
       mountAmbientEffects put them there (see themes/futuris.js); the
       `&&` guards make every one of these calls a no-op for a theme
       that never sets them, same as the original per-theme sources
       did before this component was shared. */
    const accentColor = state.owner === "dark" ? HEX.glowCyan : HEX.glowAmber;
    const originCenter = pieceCenter(state);
    t.pulseSquare && t.pulseSquare(state.row, state.col, state.w, state.h, "release");
    // Per feedback, the Cabeza never gets this either (same reasoning
    // as the landing shockwave/particles below): it rolls as a low
    // disc rather than tumbling, so the burst's particles — spawned
    // right at its own center — read as stray specks appearing inside
    // its body as it rolls, rather than a burst beside/behind it like
    // every other piece shape shows.
    if (state.type !== "cabeza") {
      t.spawnGlitchBurst && t.spawnGlitchBurst(new THREE.Vector3(originCenter.x, 0, originCenter.z), HEX.structureEdge);
    }

    /* Reparented onto boardGroup, not scene: the temporary pivot/carrier
       must inherit the board's current rotation, or a piece mid-animation
       while the board is spun to some heading would ignore that heading
       entirely and animate as if the board were still at zero. attach()
       in bake() already accounts for whatever transform boardGroup has
       at completion time, since attach() preserves world pose across a
       reparent regardless of the new parent's transform.

       A later attempt tried explicitly snapping each part's rotation to
       (0,0,0) and position to freshly-computed values here, reasoning
       it would eliminate tiny floating-point drift from attach()'s
       matrix math. That was wrong, and visibly so: the mesh's actual
       geometry isn't rebuilt with the piece's new, post-roll dimensions
       until the next "build pieces" React cycle runs — the 90° pivot
       rotation IS the mechanism making the old, still-unswapped-
       dimension geometry visually read as the new orientation in the
       meantime. Zeroing that rotation stripped away the only thing
       making the shape correct, leaving a piece that looked flattened
       — a real, confirmed regression, reverted outright. Whatever is
       causing the edge-flash-near-landing artifact this was trying to
       fix, it isn't this. */
    const bake = (carrier, landingFootprint, landingCenter) => {
      carrier.updateMatrixWorld(true);
      parts.forEach((c) => t.pieceGroup.attach(c));
      t.boardGroup.remove(carrier);
      push.forEach((pu) => {
        pu.carrier.position.copy(pu.to);
        pu.carrier.updateMatrixWorld(true);
        pu.parts.forEach((c) => t.pieceGroup.attach(c));
        t.boardGroup.remove(pu.carrier);
      });
      if (landingFootprint) {
        t.pulseSquare && t.pulseSquare(landingFootprint.row, landingFootprint.col, landingFootprint.w, landingFootprint.h, "apply", accentColor);
        // Per Futuris's own design, the Cabeza never gets the landing
        // shockwave (or the landing-impact particle shed below) — it
        // rolls as a disc, not a tumbling polyhedron; every other
        // piece type still gets both.
        if (state.type !== "cabeza") {
          t.spawnLandingShockwave && t.spawnLandingShockwave(
            landingFootprint.row, landingFootprint.col, landingFootprint.w, landingFootprint.h, landingFootprint.z, accentColor
          );
          t.spawnLandingParticles && t.spawnLandingParticles(
            landingFootprint.row, landingFootprint.col, landingFootprint.w, landingFootprint.h, landingFootprint.z, accentColor
          );
        }
      }
      if (landingCenter && state.type !== "cabeza") {
        t.spawnGlitchBurst && t.spawnGlitchBurst(new THREE.Vector3(landingCenter.x, 0, landingCenter.z), accentColor);
      }
      onDone();
    };

    if (PIECE_META[state.type].shape === "disc" || isSlideMove) {
      const [dr, dc] = STEP_DIRS[baseDir];
      const landing = { ...state, row: state.row + dr, col: state.col + dc };
      const from = pieceCenter(state);
      const to = pieceCenter(landing);
      const fromVec = new THREE.Vector3(from.x, 0, from.z);

      const carrier = new THREE.Object3D();
      carrier.position.copy(fromVec);
      t.boardGroup.add(carrier);
      parts.forEach((c) => {
        c.position.sub(fromVec);
        carrier.add(c);
      });

      anim.current = {
        kind: "slide",
        carrier,
        from: fromVec.clone(),
        to: new THREE.Vector3(to.x, 0, to.z),
        elapsed: 0,
        duration: SLIDE_MS,
        push,
        onComplete: () => bake(carrier, landing, to),
      };
      return;
    }

    /* Cantilever Pivot: a quarter turn about the vertical axis through
       the planted cube — the same rigid-carrier animation a roll uses,
       turning about +Y instead of a bottom edge, with no residual slide.
       Seen from above with rows running down the screen, clockwise is a
       negative angle about +Y (x = column, z = row). */
    if (isPivotKey(dir)) {
      const turn = pivotTurnOfKey(dir);
      // (A half turn the long way round, Swing past the edge's: two quarter
      // turns in one swing, out past the board's edge and back over it,
      // given a little longer.)
      const quarters = pivotQuartersOfKey(dir);
      const landing = pivotPiece(state, turn, quarters);
      const landingCenter = pieceCenter(landing);
      const pc = pivotCellOf(state);
      const point = new THREE.Vector3((pc.col + 0.5) * SQUARE_SIZE - OFF_X, 0, (pc.row + 0.5) * SQUARE_SIZE - OFF_Z);
      const spin = new THREE.Object3D();
      spin.position.copy(point);
      t.boardGroup.add(spin);
      parts.forEach((c) => {
        c.position.sub(point);
        spin.add(c);
      });
      anim.current = {
        kind: "roll",
        pivot: spin,
        base: point.clone(),
        dirVec: new THREE.Vector3(),
        residual: 0,
        axis: new THREE.Vector3(0, 1, 0),
        angle: (turn === "cw" ? -Math.PI / 2 : Math.PI / 2) * quarters,
        elapsed: 0,
        duration: quarters > 1 ? ROLL_MS * 1.6 : ROLL_MS,
        push,
        onComplete: () => bake(spin, landing, landingCenter),
      };
      return;
    }

    const landing = rollBlock(state, dir);
    const landingCenter = pieceCenter(landing);
    const pv = pivotFor(state, dir);
    const pivot = new THREE.Object3D();
    pivot.position.copy(pv.point);
    t.boardGroup.add(pivot);
    parts.forEach((c) => {
      if (c.userData.kind === "shell") {
        /* Strip the at-rest +OUTLINE_T offset before this shell enters
           the roll. That offset is correct for a piece sitting still
           (see build-pieces, shell.position.set) — but this object
           already carries it from the moment the previous "build
           pieces" pass created it, and reparenting onto the pivot
           below would rotate that offset along with the piece for the
           whole animation. A rigidity simulation of this exact pivot
           math already proved what that does: the shell dips as far as
           -OUTLINE_T below the board, worse the closer the animation
           gets to landing — the original edge-flash bug this offset
           was reverted for once before. Restoring the offset at rest
           didn't reintroduce that bug at the FINAL frame (the shell is
           always discarded and rebuilt fresh once a roll completes),
           but it does reappear DURING the roll, since animateStep
           picks up whatever offset the shell already has at the
           moment the roll starts. Subtracting it here makes the shell
           enter the rotation symmetric — matching the mesh, safe
           through any rotation — and "build pieces" gives it back the
           correct offset fresh once this roll ends and rebuilds at
           rest. */
        c.position.y -= theme.outlineYOffset ?? 0;
      }
      c.position.sub(pv.point);
      pivot.add(c);
    });

    anim.current = {
      kind: "roll",
      pivot,
      base: pv.point.clone(),
      dirVec: pv.dirVec,
      residual: pv.residual,
      axis: pv.axis,
      angle: pv.angle,
      elapsed: 0,
      duration: ROLL_MS,
      push,
      onComplete: () => bake(pivot, landing, landingCenter),
    };
  }, []);

  const beginMove = useCallback(
    (piece, dir) => {
      if (!piece || anim.current || busy) return;
      // Only the side to move moves its own pieces. (A tap on a marker
      // left from the other side's piece, or a test's move, once played
      // the other side's piece on this side's points.)
      if (piece.owner !== currentPlayer) return;
      // The computer's side, or the other player's online, moves only by
      // its plan (aiDirsRef): never by a tap, a key or a test's move here.
      if (foeSide && piece.owner === foeSide && !aiDirsRef.current) return;
      const remainingBefore = maxStepsFor(piece.type) - (piece.id === selectedId ? stepsUsed : 0);
      const move = legalMovesFor(pieces, piece, remainingBefore)[dir];
      if (!move) return;

      const t = three.current;
      setBusy(true);
      stepInFlightRef.current = true;
      while (t.ghostGroup.children.length) t.ghostGroup.children.pop();

      // A fresh turn (this piece's first step) always starts with a
      // clean slate — any intent queued during a PREVIOUS turn's
      // animation has already either been consumed or is now moot.
      const isFirstStep = !(piece.id === selectedId && stepsUsed > 0);
      if (isFirstStep) pendingIntentRef.current = null;

      // Whether a second step could follow this one, and if so, what it
      // would be allowed to be — see inFlightRef's own field comment.
      // Computed up front, synchronously, from data this closure already
      // has, so a tap arriving mid-animation has something to match
      // against without waiting for the animation to actually finish.
      // A slide spends TWO points (moveCost); a further action can still
      // follow if the budget allows (e.g. a slide then a roll under 3
      // Actions). A wormhole (teleports) is terminal, as is a crush or a
      // Cabeza reaching goal.
      const usedAfter = (piece.id === selectedId ? stepsUsed : 0) + moveCost(move);
      const terminal =
        !!move.crushes ||
        !!move.teleports ||
        (piece.type === "cabeza" && move.candidate.row === GOAL_ROW[piece.owner]);
      const canContinue = !terminal && usedAfter < maxStepsFor(piece.type);
      if (canContinue) {
        let afterStep = pieces.map((p) => (p.id === piece.id ? move.candidate : p));
        if (move.crushes) afterStep = afterStep.filter((p) => p.id !== move.crushes.id);
        if (move.shoves) afterStep = applyShoves(afterStep, move.shoves);
        inFlightRef.current = {
          pieceId: piece.id,
          landing: move.candidate,
          // The follow-up set is budget-aware: with one point left it's
          // rolls only (a slide needs two).
          secondMoves: legalMovesFor(afterStep, move.candidate, maxStepsFor(piece.type) - usedAfter),
        };
      } else {
        inFlightRef.current = null;
      }

      animateStep(
        piece, dir, () => commitRef.current(piece, dir, move),
        move.shoves ? move.shoves.map((q) => ({ ...q, state: pieces.find((p) => p.id === q.id) })) : null
      );
    },
    [pieces, busy, selectedId, stepsUsed, animateStep, currentPlayer, foeSide]
  );
  beginMoveRef.current = beginMove;
  testBoardRef.current = { pieces, stepsUsed, selectedId, canTakeSplitPoints };

  /* Runs findBestAiTurn on a dedicated Worker thread (see engine/ai-
     worker.js and build/build.js's own comments on how it gets
     embedded) instead of the main one — a Hard-tier search can occupy
     a thread for its FULL time budget (up to 4.3s) in one synchronous
     stretch; findBestAiTurn's own yield-between-depths only ever gave
     other main-thread work a chance BETWEEN completed depths, never
     during the depth actually in progress, so the page (camera easing,
     ambient FX, any input) could still visibly lock up for a stretch
     right as a deep search ran. A real Worker removes the main thread
     from that path entirely. Mount-once: the worker's own lifetime
     matches this component instance's, not any single search. */
  const aiWorkerRef = useRef(null);
  const aiRequestsRef = useRef(new Map());
  const aiRequestIdRef = useRef(0);
  // The AI's search for the position it's to move in (see the AI turn
  // effect below): { key, startedAt, search }.
  const aiJobRef = useRef(null);
  useEffect(() => {
    const scriptEl = document.getElementById("ai-worker-src");
    if (!scriptEl || !scriptEl.textContent) return; // no bundled worker (e.g. running from source) — runAiSearch below falls back to in-thread
    const blob = new Blob([scriptEl.textContent], { type: "application/javascript" });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    worker.onmessage = (ev) => {
      const { requestId, turn, error } = ev.data;
      const pending = aiRequestsRef.current.get(requestId);
      if (!pending) return; // already handled, or this component instance is on its way out
      aiRequestsRef.current.delete(requestId);
      if (error) pending.reject(new Error(error));
      else pending.resolve(turn);
    };
    aiWorkerRef.current = worker;
    return () => {
      worker.terminate();
      URL.revokeObjectURL(url);
      aiWorkerRef.current = null;
    };
  }, []);
  function runAiSearch(pieces, aiPlayer, config, cabezaStreak, turnIndex, pieceStreaks, recentPlaces) {
    const worker = aiWorkerRef.current;
    if (!worker) return findBestAiTurn(pieces, aiPlayer, config, cabezaStreak, turnIndex, pieceStreaks, recentPlaces);
    const requestId = ++aiRequestIdRef.current;
    return new Promise((resolve, reject) => {
      aiRequestsRef.current.set(requestId, { resolve, reject });
      // `board` carries the current dimensions across the thread
      // boundary — the worker's own copy of engine/constants.js is a
      // separate module instance that this thread's setBoardDimensions()
      // can't reach. See engine/ai-worker.js.
      worker.postMessage({
        requestId, pieces, aiPlayer, config, cabezaStreak, turnIndex, pieceStreaks, recentPlaces,
        board: getBoardDimensions(),
        laws: ACTIVE_LAWS,
        // Same cross-boundary problem as `board`/`laws` above — the
        // worker's own module instance of constants.js needs the
        // current Black Hole Squares placement to search moves that
        // actually match what's on the real board (see engine/ai-worker.js).
        blackHoles: BLACK_HOLES,
        // Same cross-boundary problem, same fix, for Missing Squares'
        // placement (see engine/ai-worker.js).
        missingSquares: MISSING_SQUARES,
      });
    });
  }

  /* Drives the AI's entire turn from the outside, without commitRef.current
     needing to know AI exists at all. Two situations, both handled by
     the same effect since they share every guard:

     1. It just became the AI's turn (stepsUsed === 0, nothing queued):
        run the search, remember the whole chosen turn, and kick off its
        first step through the exact same beginMove a click would use.

     2. A step the AI already started just finished animating and the
        engine left the turn open (stepsUsed > 0, something queued):
        either continue to the AI's next queued direction, or — if the
        AI's plan only called for what's already been played, even
        though a second step is physically available — end the turn
        right there, the same way a human pressing "Stop here" would.

     Both branches defer through setTimeout + beginMoveRef/settleTurn
     rather than acting immediately: busy is still true from the step
     that just committed (state updates aren't visible synchronously
     within the same callback that triggered them), so calling beginMove
     directly here would hit its own guard and silently do nothing. The
     delay also happens to be exactly what keeps the AI's moves from
     feeling instant and robotic. */
  useEffect(() => {
    // (A replay plays both sides itself.)
    if (!isPlaying || busy || anim.current || awaitingBegin || replaying || tourCardUp) return;
    /* Online (chassis/online.js): the other player's turn, arrived down the
       line (or either side's, replayed after a reconnect), is played here
       exactly as the computer's plan below is: step by step through
       beginMove, then settled. */
    const queued = onlineRef.current ? onlineQueueRef.current[0] : null;
    const onlineDrives = !!queued && queued.side === currentPlayer;
    if (currentPlayer !== foeSide && !onlineDrives && !(aiDirsRef.current && aiDirsRef.current.online)) return;

    // The walkthrough's watched move: begun once the camera's in on it
    // (a run of this effect while it waits picks the wait up).
    const startWatched = (plan) => {
      if (aiDirsRef.current !== plan || !plan.leadUntil) return;
      plan.leadUntil = 0;
      const p = pieces.find((q) => q.id === plan.planSteps[0].pieceId);
      if (p) beginMoveRef.current(p, plan.planSteps[0].dir);
    };
    if (stepsUsed === 0 && aiDirsRef.current && aiDirsRef.current.leadUntil) {
      const plan = aiDirsRef.current;
      const lead = setTimeout(() => startWatched(plan), Math.max(0, plan.leadUntil - performance.now()));
      return () => clearTimeout(lead);
    }

    if (stepsUsed === 0 && !aiDirsRef.current) {
      if (onlineDrives) {
        const planSteps = queued.steps;
        const piece = pieces.find((p) => p.id === planSteps[0].pieceId);
        if (!piece) { onlineQueueRef.current.shift(); return; }
        // (Taken off the queue only as it starts: a re-run of this effect
        // before then just schedules it again.)
        const timer = setTimeout(() => {
          if (onlineQueueRef.current[0] !== queued) return;
          onlineQueueRef.current.shift();
          aiDirsRef.current = { planSteps, next: 1, online: true };
          onlineDrivenRef.current = true;
          beginMoveRef.current(piece, planSteps[0].dir);
        }, 150);
        return () => clearTimeout(timer);
      }
      setAiThinking(true);
      /* The search starts at once and the pause runs alongside it (user:
         "AI is spending too much time thinking on turn"): it used to wait
         500ms and then search, so every think was half a second longer
         than the search. The first step still waits until AI_BEAT_MS
         after the turn came round, so a quick search doesn't feel
         instant and robotic. The search belongs to the position (aiJobRef),
         not to this effect run: a run that only re-renders the same
         position picks up the search already going rather than starting
         another behind it on the worker. Runs on the AI worker thread
         (see runAiSearch above), so the main thread stays responsive
         throughout. `cancelled` stops a superseded run from acting on
         the answer — a Promise already in flight can't be called off. */
      const jobKey = `${aiPlayer}|${aiDifficulty}|${log.length}|${JSON.stringify(pieces)}`;
      let job = aiJobRef.current;
      if (!job || job.key !== jobKey) {
        const recentPlaces = {};
        for (const snap of aiPlacesRef.current) {
          for (const id in snap) (recentPlaces[id] || (recentPlaces[id] = [])).push(snap[id]);
        }
        job = { key: jobKey, startedAt: performance.now() };
        const args = [
          pieces,
          aiPlayer,
          // Which turn of the game it is playing (openingTurn, at the root of its search: short in the opening under the Punto law).
          { ...AI_DIFFICULTY[aiDifficulty], openingTurn },
          aiCabezaStreakRef.current,
          log.length, // turns played so far — drives the opening jitter boost
          aiPieceStreaksRef.current,
          recentPlaces,
        ];
        // A worker that fails searches here instead (the search, not the
        // position, kept: otherwise every later run would pick up the failure).
        job.search = runAiSearch(...args).catch(() => findBestAiTurn(...args));
        aiJobRef.current = job;
      }
      let cancelled = false;
      let timer = null;
      job.search.then((turn) => new Promise((resolve) => {
        timer = setTimeout(() => resolve(turn), Math.max(0, AI_BEAT_MS - (performance.now() - job.startedAt)));
      })).then((turn) => {
        if (cancelled) return;
        if (aiJobRef.current === job) aiJobRef.current = null;
        {
          const snap = {};
          for (const p of pieces) if (p.owner === aiPlayer) snap[p.id] = placeKey(p);
          aiPlacesRef.current = [...aiPlacesRef.current, snap].slice(-3);
        }
        setAiThinking(false);
        if (!turn) return; // no legal turn at all — shouldn't normally happen
        // The plan as piece-tagged steps: a Split Movement turn names each
        // step's piece; a normal turn is every dir on one piece. `next`
        // counts steps already started (not action points — a slide
        // spends two points but is one step).
        const planSteps = turn.steps || turn.dirs.map((dir) => ({ pieceId: turn.pieceId, dir }));
        aiDirsRef.current = { ...turn, planSteps, next: 1 };
        const piece = pieces.find((p) => p.id === planSteps[0].pieceId);
        if (piece) {
          const movesCabeza = planSteps.some((st) => {
            const q = pieces.find((p) => p.id === st.pieceId);
            return q && q.type === "cabeza";
          });
          aiCabezaStreakRef.current = movesCabeza ? aiCabezaStreakRef.current + 1 : 0;
          // Consecutive AI turns each piece has moved in (see the piece
          // repeat bias in engine/ai.js); a piece left alone drops out.
          const streaks = {};
          for (const st of planSteps) streaks[st.pieceId] = (aiPieceStreaksRef.current[st.pieceId] || 0) + 1;
          aiPieceStreaksRef.current = streaks;
          // The walkthrough's look at the other side's first turn (user:
          // "it happens too abruptly"): the camera glides in on the piece
          // and its way first, and the move begins as it gets there.
          if (tourStepRef.current === "foe") {
            const plan = aiDirsRef.current;
            plan.watched = true;
            plan.leadUntil = performance.now() + TOUR_FOE_LEAD_MS;
            frameTourBoxes(tourPlanBoxes(planSteps), TOUR_FOE_GLIDE_MS);
            timer = setTimeout(() => startWatched(plan), TOUR_FOE_LEAD_MS);
            return;
          }
          beginMoveRef.current(piece, planSteps[0].dir);
        }
      });
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }

    if (stepsUsed > 0 && aiDirsRef.current) {
      const plan = aiDirsRef.current;
      if (plan.next < plan.planSteps.length) {
        const step = plan.planSteps[plan.next];
        // A Split Movement step on a different piece: hand the turn's
        // remaining bank to it first (exactly what a human's mid-turn tap
        // on another own piece does), so the commit carries the shared
        // points and step record forward. The move itself fires after the
        // usual pause, by which time the selection has re-rendered into
        // beginMove.
        if (step.pieceId !== selectedId) {
          setSelectedId(step.pieceId);
          setHoveredId(step.pieceId);
        }
        const timer = setTimeout(() => {
          const piece = pieces.find((p) => p.id === step.pieceId);
          if (!piece) return;
          plan.next += 1;
          beginMoveRef.current(piece, step.dir);
        }, plan.watched ? TOUR_FOE_STEP_MS : 500);
        return () => clearTimeout(timer);
      }
      const lastId = plan.planSteps[plan.planSteps.length - 1].pieceId;
      const piece = pieces.find((p) => p.id === lastId);
      aiDirsRef.current = null;
      if (piece) settleTurn(piece, pendingNotation, pendingSteps);
    }
  }, [currentPlayer, aiPlayer, isPlaying, busy, stepsUsed, pieces, aiDifficulty, pendingNotation, pendingSteps, awaitingBegin, log, selectedId, replaying, onlineTick, tourCardUp]);

  /* Drains a human's queued continuation (see pendingIntentRef/onUp's
     busy branch above) the instant the step it was waiting on actually
     commits — mirrors the AI orchestration effect just above (same
     "busy/anim.current just cleared, act now" shape), but for a human's
     own already-decided next input instead of a fresh AI search. Only
     fires mid-turn (stepsUsed > 0); a turn that just settled already
     cleared pendingIntentRef itself (see settleTurn), so there's nothing
     left to drain once stepsUsed resets to 0. */
  useEffect(() => {
    if (busy || anim.current || !isPlaying || awaitingBegin || currentPlayer === foeSide || replayingRef.current) return;
    if (stepsUsed === 0) return;
    const intent = pendingIntentRef.current;
    if (!intent) return;
    pendingIntentRef.current = null;
    const piece = pieces.find((p) => p.id === intent.pieceId);
    if (!piece || piece.id !== selectedId) return;
    if (intent.kind === "stop") handleStopHere();
    else if (intent.kind === "hint") setHoldHint({ key: Date.now() });
    else if (intent.kind === "move") beginMoveRef.current(piece, intent.dir);
  }, [busy, stepsUsed, isPlaying, awaitingBegin, currentPlayer, aiPlayer, pieces, selectedId]);

  /* --------------------------- input ----------------------------- */
  // A gesture in progress, handed from one binding of the handlers below
  // to the next.
  const gestureKeepRef = useRef(null);
  useEffect(() => {
    const t = three.current;
    if (!t.renderer) return;
    const el = t.renderer.domElement;

    /* One input model. Touch fires BOTH pointer and touch events, so
       handling pinch on touchmove while rotate ran on pointermove meant
       a two-finger gesture rotated and zoomed at once from conflicting
       deltas — the artifacting. Tracking live pointers here makes the
       two gestures mutually exclusive. */
    const active = new Map();
    let dragging = false;
    /* Which way a drag turns and tilts the view. The turn: where you
       touch (turn-where.js; user, of three ways tried on a phone: "'C.
       Where you touch' seems the most correct option, but there's still
       the issue of reversal when crossing the vertical, mid-screen
       boundary"). The side of the board under the finger follows it, the
       far side begun above the board's middle on screen, the near side
       below; and once the finger's well into the other half, that side
       takes over (onMove), so it's always the side under the finger that
       follows. (Before: one way everywhere, the far side's, and the near
       side went against the finger along the bottom, user's video: "Are
       you sure you fixed the spin / turn??"; before that, a turntable kept
       from touch-down, which past the middle went against the finger.)
       Finger up tilts the view toward the horizon, down toward overhead;
       in the Room view (freeCamera.dollhouse: looking round a room from
       above, user) the tilt goes the other way. */
    const grab = { theta: 0, phi: 0 };
    function grabLatch(pointerType, clientY) {
      // A finger tilts as Futuris's does in every world, before a game as
      // in one (user: "that is the correct way they should all be when
      // playing the game"; then, of the story's first visit to the store,
      // before any game: "the XY spin axis is reversed"). The page's own
      // tilt (Big Glutts' the other way) is a mouse's. The Room view keeps
      // its own tilt.
      const futurisWay = pointerType === "touch";
      grab.theta = sideAt(three.current, el.getBoundingClientRect(), clientY);
      grab.phi = (cam.current.dollhouse ? 1 : -1) * (futurisWay ? 1 : invertTiltRef.current ? -1 : 1);
    }
    /* Stays false until cumulative pointer travel since the down event
       crosses DRAG_DEAD_ZONE_PX — see onMove. Every touch carries a few
       pixels of contact-point jitter even when the finger is meant to be
       held still, and without a dead zone that jitter was reaching
       cam.current directly, so the board visibly rotated on almost every
       tap. Below the threshold, moves are tracked (moved still
       accumulates, for wasDrag below) but never reach the camera at all. */
    let dragArmed = false;
    /* Latched at pointerdown when Option/Alt is held, and held for the
       whole gesture rather than re-read on every move. Re-reading would
       let the mode flip mid-drag if the key were released, which reads
       as the board jumping between panning and rotating. Latching means
       a gesture is decided the moment it starts and stays that way
       until release, which is what makes it feel predictable. */
    let altPanning = false;
    let moved = 0;
    /* This touch has had more than one finger down. Its last finger's
       lift is then no tap: it picked whatever piece or marker it lifted
       over (a pinch ending over a piece chose it; the four-finger tap
       that puts the controls away, idle-fade.js, chose the piece under
       the last finger up). */
    let manyFingers = false;
    let lastX = 0;
    let lastY = 0;
    let pinchDist = 0;
    // The pinch measured from where it began: its starting spread and the
    // distance the camera was at (see onMove).
    let pinchSpan0 = 0, pinchR0 = 0;
    let panAnchor = null;
    // (The board's point under a pinch's fingers as it began: groundUnder.)
    let pinchGround = null;
    /* Two-finger gesture recognition — a double-tap toggles full screen,
       a fast mostly-vertical swipe jumps to Current Player View (up) or
       Top-Down View (down) — layers on top of the pinch/pan handling
       above rather than replacing it: every two-finger contact still
       pinches and pans live exactly as before (see onMove), and is
       ADDITIONALLY classified as a tap or a swipe once it ends (see
       onUp), using the start time/position recorded here and in onDown.
       A genuine pinch-zoom or a slower deliberate pan naturally fails
       both the tap and swipe thresholds below and is simply left as the
       live pinch/pan it already performed — nothing needs to actively
       rule those out. */
    // The tap thresholds (TWO_FINGER_TAP_*, TWO_FINGER_DOUBLE_TAP_MS) are
    // at module level, shared with the rest of the screen's listener.
    /* A flick, not a pan: short, and still moving fast when the fingers
       lift. It was 700 ms with no speed asked, and a quick two-finger pan
       across the den (toward the fireplace) passed for a downswipe and
       snapped the view to Top-Down View (the user's video). A pan settles
       as you arrive where you meant to look; a flick is thrown. */
    const TWO_FINGER_SWIPE_MAX_MS = 350; // longer than this reads as a deliberate pan, not a flick
    const TWO_FINGER_SWIPE_MIN_PX = 70; // minimum net vertical travel to count as a swipe
    const TWO_FINGER_SWIPE_RELEASE_PX_MS = 0.7; // how fast it's still going over its last 100 ms
    let twoFingerStartTime = 0;
    let twoFingerStartMid = null; // null whenever the current gesture isn't a clean two-finger contact (see onDown)
    let twoFingerStartSpan = 0; // the fingers' spacing when it began: a swipe keeps it, a pinch doesn't
    let twoFingerTrail = []; // the midpoint's recent { t, x, y }: how fast it's going at the end
    let twoFingerLastMid = null;
    let twoFingerMoved = 0; // cumulative midpoint travel this gesture, for tap-vs-swipe
    let lastTwoFingerTapAt = 0; // wall-clock time of the previous qualifying tap, for double-tap detection
    /* Set at pointerdown when the contact starts directly on the
       currently mid-turn piece (turnLocked, hit.id === selectedId):
       the normalized on-screen direction from that piece's CURRENT
       position back to where it started this turn. onMove compares the
       gesture's own net drag direction against this — see "Undo Move"
       there — instead of orbiting the camera, for exactly this one
       gesture. null the rest of the time, which is what keeps every
       other drag (empty board, a different piece, a piece not yet
       moved) behaving exactly as before. */
    let undoDragTarget = null;
    let undoDownX = 0;
    let undoDownY = 0;
    /* Slide LAW drag gesture (see onDown/onMove/onUp): armed when a
       contact starts on the selected piece that hasn't acted yet this
       turn and has at least one legal slide. `dirs` are the on-screen
       unit directions toward each legal slide's adjacent cell (computed
       once at contact, since the board doesn't move during the drag);
       `chosen` is the slide key whose direction the net drag best matches,
       updated per move and committed on release. null the rest of the
       time, so no other gesture is affected. Mutually exclusive with
       undoDragTarget by turn state (undo is turnLocked, slide is not). */
    let slideDrag = null;
    let slideDownX = 0;
    let slideDownY = 0;
    /* Cantilever Pivot swipe: armed when a contact starts on one of the
       player's pieces that can pivot (the selected one, or any of theirs
       before the turn has started). A swipe ACROSS the arm — sideways to
       the line from the planted cube out to the arm, on screen — turns it
       that way round: the on-screen sense of the swipe is the pivot's
       (the camera always looks down on the board, so screen clockwise is
       board clockwise). The matching arrow lights up while the swipe
       points at it; release commits. `preferred` is false only when a
       Slide is also armed and the contact began nearer the planted base
       than the arm: grab the arm to swing it, grab the base to slide. */
    let pivotDrag = null;
    /* A drag outlives these handlers being bound again: each step the
       computer takes changes what they close over (pieces, busy, the
       turn), and a fresh binding started with no finger down, so a turn
       of the board under way stopped dead whenever the opponent moved
       (found checking every world's touch against Futuris's, user). The
       view's own gestures (fingers down, the turn and tilt latched, a
       pinch, a two-finger tap) are handed on from the binding before; a
       piece's drag is let go as ever (see the cleanup). */
    const kept = gestureKeepRef.current;
    gestureKeepRef.current = null;
    if (kept && kept.el === el) {
      lastTwoFingerTapAt = kept.lastTwoFingerTapAt;
      if (kept.view) {
        kept.view.active.forEach((v, id) => active.set(id, v));
        ({ dragging, dragArmed, altPanning, moved, lastX, lastY, pinchDist, pinchSpan0, pinchR0, panAnchor, pinchGround, twoFingerStartTime, twoFingerStartMid, twoFingerStartSpan, twoFingerTrail, twoFingerLastMid, twoFingerMoved } = kept.view);
        grab.theta = kept.view.grab.theta;
        grab.phi = kept.view.grab.phi;
      }
    }
    // Shows/hides the slide's path for the selected piece. dirKey is a
    // "slide-<DIR>" key or null to hide. `blocked` (an entry of
    // blockedDiagonalShoves) shows the X on its square instead of the
    // path: that way is a diagonal shove.
    function updateSlideArrow(dirKey, blocked = null) {
      const g = t.slideArrowGroup;
      if (!g) return;
      const x = t.slideBlockGroup;
      if (x) {
        x.visible = !!blocked;
        if (blocked) {
          const c = blocked.candidate;
          // On the landing's own square(s), above the tallest piece there.
          const pushed = pieces.filter((p) => blocked.shoves.some((q) => q.id === p.id));
          const top = Math.max(c.z, ...pushed.map((p) => p.z));
          x.position.set((c.col + c.w / 2) * SQUARE_SIZE - OFF_X, top * PIECE_SCALE + 0.08, (c.row + c.h / 2) * SQUARE_SIZE - OFF_Z);
          x.scale.setScalar(Math.min(c.w, c.h) * SQUARE_SIZE * 0.8);
        }
      }
      const piece = dirKey && !blocked ? pieces.find((p) => p.id === selectedId) : null;
      // (?arrowlab: one of the lab's five in its place, to compare.)
      const lab = arrowLabRef.current;
      if (lab) {
        g.visible = false;
        if (!piece) { lab.hide(); return; }
        const d = slideDrag && slideDrag.dirs.find((x) => x.key === dirKey);
        lab.show({ piece, dir: STEP_DIRS[baseDirOfSlideKey(dirKey)], candidate: (d && d.candidate) || null });
        return;
      }
      if (!piece) { g.visible = false; return; }
      // (Built once for the piece where it stands and the way it's
      // dragged; every move of the pointer after that only keeps it lit.)
      const key = `${piece.id}@${piece.row},${piece.col},${piece.w},${piece.h},${piece.z}|${dirKey}`;
      if (g.userData.key !== key) {
        g.children.slice().forEach(disposeSlidePath);
        const d = slideDrag && slideDrag.dirs.find((q) => q.key === dirKey);
        g.add(buildSlidePath(piece, STEP_DIRS[baseDirOfSlideKey(dirKey)], (d && d.candidate) || null));
        g.userData.key = key;
      }
      g.visible = true;
    }
    // Projects a boardGroup-local (x, z) point (piece centers are
    // stored in the board's own local space, since pieceGroup is a
    // child of boardGroup and turns with it) to CSS pixel coordinates,
    // for comparing on-screen drag direction against a piece's own
    // on-screen position.
    function worldToScreen(x, z, y = 0) {
      const v = new THREE.Vector3(x, y, z);
      t.boardGroup.localToWorld(v);
      v.project(t.camera);
      const rect = el.getBoundingClientRect();
      return { x: rect.left + (v.x * 0.5 + 0.5) * rect.width, y: rect.top + (-v.y * 0.5 + 0.5) * rect.height };
    }

    /* worldToScreen's inverse-ish counterpart, used ONLY for resolving a
       tap that arrives mid-animation (see onUp's busy branch below) —
       real ghost meshes don't exist yet at that point (beginMove clears
       them the instant a step starts), so there's nothing for the
       normal pick()/raycaster-vs-objects path to hit. This instead
       raycasts against the board's own (flat, always-present) surface
       plane and converts the hit into fractional board coordinates,
       independent of whatever meshes do or don't currently exist —
       exactly the row/col a real ghost for that square would occupy,
       just computed rather than picked. */
    function screenToBoardCell(ev) {
      const rect = el.getBoundingClientRect();
      t.pointer.set(
        ((ev.clientX - rect.left) / rect.width) * 2 - 1,
        -((ev.clientY - rect.top) / rect.height) * 2 + 1
      );
      t.raycaster.setFromCamera(t.pointer, t.camera);
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const hit = new THREE.Vector3();
      if (!t.raycaster.ray.intersectPlane(plane, hit)) return null;
      const local = t.boardGroup.worldToLocal(hit.clone());
      return { col: (local.x + OFF_X) / SQUARE_SIZE, row: (local.z + OFF_Z) / SQUARE_SIZE };
    }
    // Whether a (fractional) board cell falls within a candidate
    // piece-state's footprint — the same rectangle a real ghost's hit-
    // plane would cover for that candidate, just tested by containment
    // instead of by raycasting an actual mesh.
    function cellInFootprint(cell, cand) {
      return (
        cell.col >= cand.col && cell.col <= cand.col + cand.w &&
        cell.row >= cand.row && cell.row <= cand.row + cand.h
      );
    }

    function pick(ev, opts = {}) {
      const rect = el.getBoundingClientRect();
      t.pointer.set(
        ((ev.clientX - rect.left) / rect.width) * 2 - 1,
        -((ev.clientY - rect.top) / rect.height) * 2 + 1
      );
      t.raycaster.setFromCamera(t.pointer, t.camera);

      const ghostHits = t.raycaster.intersectObjects(
        t.ghostGroup.children.filter((c) => c.userData.kind === "ghost"),
        false
      );
      const pieceHits = t.raycaster.intersectObjects(
        t.pieceGroup.children.filter((c) => c.userData.kind === "piece"),
        false
      );
      const nearestGhost = ghostHits[0];
      const nearestPiece = pieceHits[0];

      /* opts.respectDepth is for HOVER only (see onMove) — whichever
         hit is genuinely nearer the camera wins, instead of a ghost
         always taking priority regardless of what's actually on top.
         That's what makes a previously-hovered piece's ghosts
         correctly clear the instant the cursor is actually over
         something else, including a crush target sitting right on the
         ghost's own square.

         The default (used by CLICK, below) deliberately keeps the
         older "ghost always wins" behavior instead. A ghost's
         hit-plane sits almost exactly on its candidate square
         (GHOST_SCALE = 0.94), and for a crush move that square is
         occupied by the piece about to be crushed — clicking directly
         on that piece is the natural way to confirm "crush this one",
         and it has to keep registering as hitting the ghost and
         executing the move, not as trying to select an enemy piece and
         silently doing nothing. Depth-correctness fixes a hover bug;
         it would break this if applied to clicking too. */
      if (opts.respectDepth) {
        if (nearestGhost && (!nearestPiece || nearestGhost.distance < nearestPiece.distance)) {
          return { type: "ghost", dir: nearestGhost.object.userData.dir };
        }
        if (nearestPiece) return { type: "piece", id: nearestPiece.object.userData.pieceId };
        return null;
      }

      /* ...but only for a marker in front of every piece the ray meets, or
         one a piece stands on (user, 2026-10-29: "let the piece you press
         win over a marker behind it"). In a tilted view the ray through a
         tall piece goes on to the board behind it, where a marker it hides
         lay: a second click on the picked piece played that hidden move
         (the store: a Chato on row 4 rolled to row 6), and a press on it
         never armed the slide drag (the drag turned the board). A piece in
         front is what was pressed: the picked one is itself, always;
         another standing on a marker's own squares (a crush's or a shove's
         target) is still that move, as a click on it always was, whether
         or not the ray reached the marker's plane under it; any other is
         itself. */
      if (nearestPiece && (!nearestGhost || nearestPiece.distance < nearestGhost.distance)) {
        const id = nearestPiece.object.userData.pieceId;
        const target = id !== selectedId ? markerUnder(id, ghostHits) : null;
        if (target) return { type: "ghost", dir: target.userData.dir };
        return { type: "piece", id };
      }
      if (nearestGhost) return { type: "ghost", dir: nearestGhost.object.userData.dir };
      return null;
    }

    // The marker whose squares a piece stands on (any of its cubes over
    // them): one the ray met first, else any. null for none.
    function markerUnder(id, hits) {
      const p = pieces.find((q) => q.id === id);
      if (!p) return null;
      const on = (g) => {
        const c = g.userData.cand;
        if (!c) return false;
        for (let r = Math.max(c.row, p.row); r < Math.min(c.row + c.h, p.row + p.h); r++) {
          for (let col = Math.max(c.col, p.col); col < Math.min(c.col + c.w, p.col + p.w); col++) {
            if (maskAt(p, r, col)) return true;
          }
        }
        return false;
      };
      const met = hits.find((h) => on(h.object));
      if (met) return met.object;
      return t.ghostGroup.children.find((g) => g.userData.kind === "ghost" && on(g)) || null;
    }

    // The two-finger midpoint's vertical speed over its last 100 ms (px/ms).
    function releaseSpeed(now) {
      const tr = twoFingerTrail.filter((p) => now - p.t <= 100);
      const pts = tr.length >= 2 ? tr : twoFingerTrail.slice(-2);
      if (pts.length < 2) return 0;
      const a = pts[0], b = pts[pts.length - 1];
      const dt = Math.max(1, b.t - a.t);
      return Math.abs(b.y - a.y) / dt;
    }

    function pinchSpan() {
      const pts = [...active.values()];
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }

    function pinchMid() {
      const pts = [...active.values()];
      return { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    }

    /* Translates the orbit target across the camera's own screen plane,
       so two fingers moving together (rather than apart) slide the whole
       board rather than rotating or zooming it. Distance scales with how
       far the camera already is, so panning feels the same whether
       zoomed in tight or pulled back. */
    /* Reads the camera's own matrix, not the board's — correct as-is
       even with a spinning board, since the camera (unlike boardGroup)
       never rotates with heading anymore. Panning always shifts the
       fixed viewer's own screen-relative aim point, independent of
       whatever heading the board currently happens to be at. */
    /* The point of the board's plane (y = the target's) under a screen
       point, as the GOAL view shows it (cam.current, not the eased view),
       the live camera's own projection copied (a phone's bars offset it).
       A pinch keeps the point first under the fingers there (user:
       "Pinch toward your fingers. The zoom closes in on the spot between
       your fingers, the way maps do"). Null when the line meets the plane
       too far off, or not at all (a view near the horizon). */
    const goalCam = new THREE.PerspectiveCamera();
    const goalRay = new THREE.Raycaster();
    const goalPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const goalNdc = new THREE.Vector2();
    function groundUnder(x, y) {
      const c = cam.current, { camera } = t;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const r = t.cameraDistance ? t.cameraDistance(c.theta, c.phi, c.radius, c.target, !!c.dollhouse) : c.radius;
      goalCam.position.set(c.target.x, c.target.y + r * Math.cos(c.phi), c.target.z + r * Math.sin(c.phi));
      goalCam.lookAt(c.target);
      goalCam.updateMatrixWorld(true);
      goalCam.projectionMatrix.copy(camera.projectionMatrix);
      goalCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      goalNdc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
      goalRay.setFromCamera(goalNdc, goalCam);
      goalPlane.constant = -c.target.y;
      const hit = goalRay.ray.intersectPlane(goalPlane, new THREE.Vector3());
      if (!hit || hit.distanceTo(goalCam.position) > 4 * Math.max(r, 1)) return null;
      return hit;
    }

    function panBy(dxPx, dyPx) {
      const { camera } = t;
      const dist =
        cam.current.radius * Math.tan((camera.fov / 2) * (Math.PI / 180));
      const scale = (2 * dist) / el.clientHeight;

      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);

      const tg = cam.current.target, y0 = tg.y, f0 = tableFloorAt(theme.freeCamera, tg, cam.current.theta);
      tg.addScaledVector(right, -dxPx * scale).addScaledVector(up, dyPx * scale);
      /* Over the table a hand never sinks the view below it (user, of the
         store: the zoom went "through the board, through the pieces";
         chose "Keep the view above the tabletop", in the den too): held at
         its top. A view set lower by the world itself (the store's opening
         shot looks from far off at a point inside the table) may be raised
         by a hand, not sunk further. Off the table, as low as ever. */
      const f = tableFloorAt(theme.freeCamera, tg, cam.current.theta);
      if (tg.y < f) tg.y = f0 > -Infinity && y0 < f0 ? Math.max(tg.y, y0) : f;
    }

    function onDown(ev) {
      // Audio must only ever start from the Begin Game button (see
      // beginGameFadeIn), never from an incidental camera-pan gesture
      // on the board before the game has begun. Once it has, this is
      // just a cheap suspended-context resume on later gestures.
      if (!awaitingBegin) audioRef.current.ensureStarted();
      /* A first finger (isPrimary) means no other is down: any still
         counted are ghosts, fingers whose lift never got here (a story
         scene's lock swallowing pointerup at the window as it began: the
         den's settle-in, started by the very tap that put the home card
         away). One left behind made every touch after it a second finger,
         so one finger panned and nothing could be played (user's video:
         "The single finger is panning everything"). They're let go first,
         as if cancelled. */
      if (ev.isPrimary) for (const id of [...active.keys()]) if (id !== ev.pointerId) onCancel({ pointerId: id });
      active.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      el.setPointerCapture && el.setPointerCapture(ev.pointerId);
      // (Fingers on the board, as counted here: a thumb resting on the
      // screen off the board, on a tablet's edge, leaves a tap a tap.)
      manyFingers = active.size > 1 || (manyFingers && !ev.isPrimary);

      if (active.size === 1) {
        dragging = true;
        dragArmed = false;
        grabLatch(ev.pointerType, ev.clientY);
        /* pointerType check is belt-and-braces: a touch contact won't
           carry altKey anyway, so excluding it here simply guarantees
           the touch paths below are reached in exactly the same states
           they were before this existed.

           Right-click (button 2) is a second, independent trigger for
           the exact same pan mode as Alt+left-click — both are decided
           right here, once, at the start of the gesture, into the same
           boolean. Nothing downstream (onMove's pan branch, onUp's
           click suppression, onCancel's cleanup) re-derives this from
           ev.altKey or ev.button again; they only ever read the
           latched value, so extending what sets it to true is the only
           change this needs — the rest of the pan behavior (including
           bypassing the drag dead zone in onMove) is inherited for
           free, identically to how Alt-drag already works. */
        altPanning = (!!ev.altKey || ev.button === 2) && ev.pointerType !== "touch";
        moved = 0;
        lastX = ev.clientX;
        lastY = ev.clientY;
        el.style.cursor = "grabbing";
        // Placing pieces manually: a press on a piece of yours (on the board or
        // the bench) is the set-out's, not the view's.
        if (!altPanning && setOutRef.current && setOutPointerRef.current.down(ev, { pick, screenToBoardCell })) {
          dragging = false;
          return;
        }

        // "Undo Move": dragging the piece that has already made a step
        // this turn back toward where it started undoes the turn, same
        // as clicking the Undo Move button — see the alignment check
        // in onMove. Only armed when a contact starts directly on that
        // exact piece, mid-turn, on the human's own turn.
        undoDragTarget = null;
        slideDrag = null;
        if (!altPanning && selectedId != null && !busy && !anim.current && currentPlayer !== foeSide && !awaitingBegin && !replayingRef.current) {
          const hit = pick(ev);
          if (hit && hit.type === "piece" && hit.id === selectedId) {
            if (turnLocked) {
              // "Undo Move": drag the already-moved piece back toward its
              // start-of-turn square (see onMove).
              const origin = turnSnapshot && turnSnapshot.find((p) => p.id === selectedId);
              const current = pieces.find((p) => p.id === selectedId);
              if (origin && current) {
                const originScreen = worldToScreen(pieceCenter(origin).x, pieceCenter(origin).z);
                const currentScreen = worldToScreen(pieceCenter(current).x, pieceCenter(current).z);
                const ddx = originScreen.x - currentScreen.x;
                const ddy = originScreen.y - currentScreen.y;
                const dlen = Math.hypot(ddx, ddy);
                if (dlen > 1) {
                  undoDragTarget = { dirX: ddx / dlen, dirY: ddy / dlen };
                  undoDownX = ev.clientX;
                  undoDownY = ev.clientY;
                }
              }
            }
            // Slide LAW drag — armed whenever the selected piece has a
            // legal slide AND at least SLIDE_COST points left this turn,
            // so it works BOTH on a not-yet-moved piece and AFTER a roll
            // (roll->slide, which the budget only allows under 3 Actions).
            // Deliberately not gated on turnLocked: it now coexists with
            // the undo-drag armed just above, and onMove disambiguates by
            // direction (a drag clearly toward the start square undoes;
            // any other direction snaps to a slide). Each legal slide's
            // on-screen direction is captured now, since the board holds
            // still through the drag.
            {
              const piece = pieces.find((p) => p.id === selectedId);
              // Budget-aware: a slide needs two points, so it's only
              // armable when the piece still has at least that many.
              const slideRemaining = piece ? maxStepsFor(piece.type) - stepsUsed : 0;
              const moves = piece ? legalMovesFor(pieces, piece, slideRemaining) : {};
              // With the diagonals a shove can't take (each drawn as an X
              // while the drag points at it; release does nothing).
              const blockedDiag = piece ? blockedDiagonalShoves(pieces, piece, slideRemaining) : [];
              const slideEntries = [
                ...Object.entries(moves).filter(([, m]) => m.isSlide),
                ...blockedDiag.map((b) => [slideKey(b.dir), { blocked: b }]),
              ];
              // With Why not on, every other way a slide could go here,
              // refused, and why (engine/why-not.js): the X while the drag
              // points that way, the note when it's let go there. (The
              // drag takes whichever way it lines up with best; a near
              // tie goes to a way the rules allow: dragWay.)
              const refused = piece && piece.type !== "cabeza" && whyNotRef.current.on
                ? Object.keys(STEP_DIRS)
                  .filter((dir) => !slideEntries.some(([key]) => baseDirOfSlideKey(key) === dir))
                  .map((dir) => ({ dir, reason: whyNotSlide(pieces, piece, dir, slideRemaining) }))
                  .filter((x) => x.reason)
                : [];
              if (piece && (slideEntries.length || refused.length)) {
                const pc = pieceCenter(piece);
                const originScreen = worldToScreen(pc.x, pc.z);
                const toward = (dir) => {
                  const [dr, dc] = STEP_DIRS[dir];
                  const adj = pieceCenter({ ...piece, row: piece.row + dr, col: piece.col + dc });
                  const a = worldToScreen(adj.x, adj.z);
                  const vx = a.x - originScreen.x;
                  const vy = a.y - originScreen.y;
                  const len = Math.hypot(vx, vy) || 1;
                  return { dirX: vx / len, dirY: vy / len };
                };
                const dirs = slideEntries.map(([key, m]) => ({ key, ...toward(baseDirOfSlideKey(key)), blocked: m.blocked || null, candidate: m.candidate || null, shoves: !!(m.shoves && m.shoves.length) }));
                slideDrag = { dirs, refused: refused.map((x) => ({ ...x, ...toward(x.dir) })), chosen: null, refusedPick: null, blockedKey: null, remaining: slideRemaining };
                slideDownX = ev.clientX;
                slideDownY = ev.clientY;
              }
            }
          }
        }
        pivotDrag = null;
        if (!altPanning && !busy && !anim.current && currentPlayer !== foeSide && !awaitingBegin && isPlaying && !replayingRef.current) {
          /* The piece under the finger, looking past the move markers (a
             selected piece's turn arrows lie over its arms, and their wide
             tap areas won the press, so grabbing an arm did nothing: user,
             the Hombro). Where it was pressed, too: the arm grabbed. */
          pick(ev); // (aims the ray at the press)
          const pieceHit = t.raycaster.intersectObjects(t.pieceGroup.children.filter((c) => c.userData.kind === "piece"), false)[0] || null;
          const piece = pieceHit ? pieces.find((p) => p.id === pieceHit.object.userData.pieceId) : null;
          if (piece && piece.owner === currentPlayer && (piece.id === selectedId || !turnLocked) && pivotCellOf(piece)) {
            const remaining = maxStepsFor(piece.type) - (piece.id === selectedId ? stepsUsed : 0);
            const moves = legalMovesFor(pieces, piece, remaining);
            const keys = Object.keys(moves).filter((k) => moves[k].isPivot);
            if (keys.length) {
              // Screen positions of the planted column and the arm, at the
              // arm's own height (that's what the player sees and grabs).
              const pc = pivotCellOf(piece);
              /* The arm: the cube pressed, if it's one off the planted
                 column (user: a Hombro on its stem has two arms, and the
                 middle of both, the arm point, is the empty corner between
                 them, so a drag across either arm read wrong); else the
                 arm point. */
              let arm = pivotArmPoint(piece);
              if (pieceHit && t.boardGroup) {
                const lp = t.boardGroup.worldToLocal(pieceHit.point.clone());
                const hc = Math.floor((lp.x + OFF_X) / SQUARE_SIZE), hr = Math.floor((lp.z + OFF_Z) / SQUARE_SIZE);
                if ((hr !== pc.row || hc !== pc.col) && hr >= piece.row && hr < piece.row + piece.h && hc >= piece.col && hc < piece.col + piece.w && maskAt(piece, hr, hc)) {
                  arm = { row: hr + 0.5, col: hc + 0.5 };
                }
              }
              const armY = (piece.z - 0.5) * PIECE_SCALE;
              const center = worldToScreen((pc.col + 0.5) * SQUARE_SIZE - OFF_X, (pc.row + 0.5) * SQUARE_SIZE - OFF_Z, armY);
              const armPos = worldToScreen(arm.col * SQUARE_SIZE - OFF_X, arm.row * SQUARE_SIZE - OFF_Z, armY);
              const nearArm = Math.hypot(ev.clientX - armPos.x, ev.clientY - armPos.y) < Math.hypot(ev.clientX - center.x, ev.clientY - center.y);
              pivotDrag = {
                pieceId: piece.id,
                keys,
                leverX: armPos.x - center.x,
                leverY: armPos.y - center.y,
                downX: ev.clientX,
                downY: ev.clientY,
                chosen: null,
                claimed: false,
                // (A drag armed only for the refused ways' note doesn't
                // stand in a pivot's way.)
                preferred: !slideDrag || !slideDrag.dirs.length || nearArm,
              };
            }
          }
        }
        /* Hold to end: a press on the piece that's moved this turn (or,
           while it's still on its way, on the square it's going to) ends
           the turn if it's held (holdDoneRef); the ring is drawn round the
           piece's middle. Moving off it (a drag, an undo, a slide, the
           camera), a second finger or letting go first: nothing ends. */
        if (endHoldRef.current) cancelEndHold();
        if (!altPanning && isPlaying && currentPlayer !== foeSide && !awaitingBegin && !replayingRef.current && selectedId != null) {
          let at = null;
          if (busy || anim.current) {
            const inFlight = inFlightRef.current, cell = inFlight && screenToBoardCell(ev);
            if (cell && cellInFootprint(cell, inFlight.landing)) at = inFlight.landing;
          } else if (turnLocked) {
            const hit = pick(ev);
            if (hit && hit.type === "piece" && hit.id === selectedId) at = pieces.find((p) => p.id === selectedId) || null;
          }
          if (at) {
            const pc = pieceCenter(at);
            const mid = PIECE_META[at.type] && PIECE_META[at.type].shape === "disc" ? (DISC_H * CABEZA_SCALE) / 2 : (at.z * PIECE_SCALE) / 2;
            const sp = worldToScreen(pc.x, pc.z, mid);
            // (Its time up, it ends at the next frame: a finger's moves
            // reach the page a frame at a time, so one that moved off
            // before then has let it go by then.)
            // (Tests may hold it longer, to picture it: __EC_TEST_HOLD_MS__.)
            // (The first, till one's held to its end: the slow one.)
            const first = !holdLearned();
            const ms = (window.__EC_TEST_HOOKS__ && window.__EC_TEST_HOLD_MS__) || (first ? HOLD_END_FIRST_MS : HOLD_END_MS);
            const hold = { id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, done: false, timer: 0, first };
            hold.timer = setTimeout(() => requestAnimationFrame(() => holdDoneRef.current(hold)), ms);
            endHoldRef.current = hold;
            setEndHold({ x: sp.x, y: sp.y, key: Date.now(), touch: ev.pointerType === "touch", ms, first });
          }
        }
      } else {
        // (A second finger: no hold, and a piece being set out let go of.)
        if (endHoldRef.current && !endHoldRef.current.done) cancelEndHold();
        if (setOutDragRef.current) setOutPointerRef.current.cancel();
        /* A second finger cancels the rotate outright rather than
           blending into it. */
        dragging = false;
        altPanning = false;
        pinchDist = active.size === 2 ? pinchSpan() : 0;
        pinchSpan0 = pinchDist; pinchR0 = active.size === 2 ? zoomBase() : 0;
        panAnchor = active.size === 2 ? pinchMid() : null;
        pinchGround = panAnchor ? groundUnder(panAnchor.x, panAnchor.y) : null;
        if (active.size === 2) {
          // A clean two-finger contact starts here — see the field
          // comments above for how this feeds the tap/swipe
          // classification in onUp.
          twoFingerStartTime = ev.timeStamp;
          twoFingerStartSpan = pinchSpan();
          twoFingerTrail = [{ t: ev.timeStamp, x: panAnchor.x, y: panAnchor.y }];
          twoFingerStartMid = panAnchor;
          twoFingerLastMid = panAnchor;
          twoFingerMoved = 0;
        } else {
          // A third (or more) simultaneous contact is no longer a
          // clean two-finger gesture — never classify it as a tap or
          // swipe (see onUp).
          twoFingerStartMid = null;
        }
      }
    }

    function onMove(ev) {
      if (active.has(ev.pointerId)) {
        active.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      }
      if (setOutDragRef.current && setOutPointerRef.current.move(ev, { pick, screenToBoardCell })) return;
      const eh = endHoldRef.current;
      if (eh && !eh.done && ev.pointerId === eh.id && Math.hypot(ev.clientX - eh.x0, ev.clientY - eh.y0) > DRAG_DEAD_ZONE_PX) cancelEndHold();

      if (active.size >= 2) {
        if (active.size === 2) {
          const d = pinchSpan();
          // (A room's: the spot between the fingers before this step's
          // zoom, to put back under them after it; below. The store and
          // the den, freeCamera.lift; the City, Noir and Luna keep the
          // pull along the ground.)
          const roomPull = !!(theme.freeCamera && theme.freeCamera.lift);
          const roomZoomAt = roomPull ? panAnchor : null;
          const roomZoomFrom = roomZoomAt ? groundUnder(roomZoomAt.x, roomZoomAt.y) : null;
          if (pinchSpan0 && d > 0) {
            /* Out (the fingers coming together) goes further than in, by
               the ratio's 1.8th power (user: zooming in worked, out hardly
               at all: in their video, close over the den's steps, fingers
               a thumb's width apart closing a little barely moved it; from
               there to the whole room is 18 times the distance). Measured
               from the pinch's start, not step by step: per step, a pan's
               jitter in the spread (one finger's move arriving before the
               other's) would ratchet outward. */
            const ratio = pinchSpan0 / d;
            cam.current.radius = Math.max(
              zoomMin,
              Math.min(zoomMaxFor(), pinchR0 * (ratio > 1 ? Math.pow(ratio, 1.8) : ratio))
            );
          }
          pinchDist = d;

          const mid = pinchMid();
          if (roomPull) {
            /* In a room to look round (theme.freeCamera.lift: the store,
               the den), the pull is the screen's again, as before the pinch
               kept the board under the fingers (user, the store: "the
               maximum vertical zoom / ceiling seems to be lower than
               before.... There is wall signage that can no longer be
               seen"; then, of the fixes offered, "Let's go with 1 and
               2"): two fingers drawn down lift the view up the walls to
               their signs (to freeCamera.yMax), as a mouse's right-drag
               does; along the ground it only slid. The zoom still closes
               in on the spot between the fingers: that spot's put back
               under them after each step's zoom, then the pull. */
            const after = roomZoomAt && groundUnder(roomZoomAt.x, roomZoomAt.y);
            if (roomZoomAt && roomZoomFrom && after) {
              cam.current.target.x += roomZoomFrom.x - after.x;
              cam.current.target.z += roomZoomFrom.z - after.z;
            }
            if (panAnchor) panBy(mid.x - panAnchor.x, mid.y - panAnchor.y);
          } else {
            /* The board's point first under the fingers kept under them,
               through the zoom just set and the pull together: the zoom
               closes in on it, and the board follows the fingers along the
               ground (the turn of the view kept). Where it can't be found
               (a line to the horizon), the screen-plane pull as before, for
               the rest of the pinch. */
            const under = pinchGround && groundUnder(mid.x, mid.y);
            if (under) {
              cam.current.target.x += pinchGround.x - under.x;
              cam.current.target.z += pinchGround.z - under.z;
            } else {
              pinchGround = null;
              if (panAnchor) panBy(mid.x - panAnchor.x, mid.y - panAnchor.y);
            }
          }
          panAnchor = mid;

          // Tracks how far the two-finger midpoint has actually
          // traveled this gesture, independent of the live pan above —
          // see TWO_FINGER_TAP_MOVE_PX in onUp, which uses this to tell
          // a held-still tap apart from an intentional drag.
          if (twoFingerLastMid) {
            twoFingerMoved += Math.hypot(mid.x - twoFingerLastMid.x, mid.y - twoFingerLastMid.y);
          }
          twoFingerLastMid = mid;
          twoFingerTrail.push({ t: ev.timeStamp, x: mid.x, y: mid.y });
          while (twoFingerTrail.length > 2 && ev.timeStamp - twoFingerTrail[0].t > 140) twoFingerTrail.shift();
        }
        return;
      }

      if (dragging) {
        const dx = ev.clientX - lastX;
        const dy = ev.clientY - lastY;
        moved += Math.abs(dx) + Math.abs(dy);
        lastX = ev.clientX;
        lastY = ev.clientY;

        if (pivotDrag && pivotDrag.preferred) {
          const tdx = ev.clientX - pivotDrag.downX;
          const tdy = ev.clientY - pivotDrag.downY;
          const len = Math.hypot(tdx, tdy);
          const lever = Math.hypot(pivotDrag.leverX, pivotDrag.leverY) || 1;
          let chosen = null;
          if (len > DRAG_DEAD_ZONE_PX) {
            // Sine of the angle between the arm and the swipe: near +-1 is
            // straight across the arm. Screen y runs down, so positive is
            // clockwise on screen.
            const across = (pivotDrag.leverX * tdy - pivotDrag.leverY * tdx) / (lever * len);
            if (Math.abs(across) > 0.55) {
              // (That way round: a quarter turn, or where only a half turn
              // the long way round goes that way, Swing past the edge's.)
              const way = across > 0 ? "cw" : "ccw";
              chosen = [`pivot-${way}`, `pivot-${way}2`].find((k) => pivotDrag.keys.includes(k)) || null;
            }
          }
          if (chosen && !pivotDrag.claimed) {
            // The swipe is a pivot: it owns the gesture from here on.
            pivotDrag.claimed = true;
            undoDragTarget = null;
            if (slideDrag) { slideDrag = null; updateSlideArrow(null); }
            setHoveredId(pivotDrag.pieceId);
          }
          if (pivotDrag.claimed) {
            if (chosen !== pivotDrag.chosen) setHoverShadow(chosen);
            pivotDrag.chosen = chosen;
            return;
          }
          // Not across the arm (yet): with nothing else armed, hold the
          // camera still rather than orbiting from under the finger.
          if (!slideDrag && !undoDragTarget) return;
        }

        if (undoDragTarget) {
          // Compares the gesture's NET drag (from the original
          // pointerdown, not this frame's delta) against the direction
          // captured at pointerdown, so a curved drag is judged by
          // where it ended up pointing overall, not each jittery step.
          const totalDx = ev.clientX - undoDownX;
          const totalDy = ev.clientY - undoDownY;
          const totalLen = Math.hypot(totalDx, totalDy);
          if (totalLen > DRAG_DEAD_ZONE_PX) {
            const dot = (totalDx / totalLen) * undoDragTarget.dirX + (totalDy / totalLen) * undoDragTarget.dirY;
            /* Back toward the start square: Undo Move, unless it points
               at a slide the rules allow, which it makes (a drag on the
               piece is the slide's gesture; user, after a roll, with 3
               actions, so 2 left for a slide: "I want to slide it, but
               it's just taking the drag as a reversal of the move I just
               made"). Pointing at a push they refuse (user, a Hombro
               rolled down round the other side's Cabeza, dragged back up
               into it: "my hombro cannot push the opponent's cabeza here.
               It keeps wanting to flip it back up"; after a move there's
               never 3 actions left for a slide and a push), the move's
               taken back and Why not's note then says why the push
               couldn't be made from there (user, of the choice: "It
               should undo your move and show the note"). The Undo Move
               button always undoes. */
            const way = dot > 0.55 ? slideThatWay(slideDrag, totalDx / totalLen, totalDy / totalLen) : null;
            if (dot > 0.55 && !(way && way.legal)) {
              // Within ~56 degrees of dead-on toward the origin square.
              const mover = way && way.refused ? pieces.find((p) => p.id === selectedId) : null;
              undoDragTarget = null;
              slideDrag = null;
              updateSlideArrow(null);
              dragging = false;
              handleUndoTurn(mover ? (board) => whyNotRef.current.showTaken(way.refused, mover, board) : null);
              return;
            }
          }
          // Not (yet) an undo. If a slide is ALSO armed (roll->slide),
          // let the slide block below claim a drag toward a non-origin
          // direction. Otherwise consume the gesture here so it never
          // falls through to camera-rotate while an undo-drag is live.
          if (!slideDrag) return;
        }

        if (slideDrag) {
          // Snap the net drag to the nearest legal slide direction and
          // light the arrow toward it; committed on release (onUp). Never
          // falls through to camera-rotate while this gesture is live.
          const totalDx = ev.clientX - slideDownX;
          const totalDy = ev.clientY - slideDownY;
          const totalLen = Math.hypot(totalDx, totalDy);
          let chosen = null;
          let blocked = null;
          let refusedPick = null;
          if (totalLen > DRAG_DEAD_ZONE_PX) {
            // The way it lines up with best (~60deg at most): a slide, a
            // refused diagonal shove's X, or a way the rules refuse (the
            // Piece guide's), its X on the square (dragWay).
            const way = dragWay(slideDrag, totalDx / totalLen, totalDy / totalLen);
            if (way && way.legal) chosen = way.legal.key;
            else if (way && way.blocked) { chosen = way.blocked.key; blocked = way.blocked.blocked; }
            else if (way && way.refused) refusedPick = way.refused;
          }
          // A blocked diagonal shows its X and commits nothing; so does a
          // refused way, its note said when it's let go (onUp).
          slideDrag.chosen = blocked ? null : chosen;
          slideDrag.blockedKey = blocked ? chosen : null;
          slideDrag.refusedPick = refusedPick;
          updateSlideArrow(chosen, blocked);
          if (refusedPick) whyNotRef.current.placeX(refusedPick.reason.cells, refusedPick.reason.top);
          return;
        }

        if (altPanning) {
          /* Same panBy the two-finger touch gesture uses, with the raw
             deltas passed through identically, so a mouse pan and a
             touch pan move the board the same distance in the same
             direction — the board follows the pointer. It writes to
             cam.current.target, the damped GOAL, so this inherits the
             render loop's existing easing and the pan feels like every
             other camera move rather than a separate mechanism.

             Intentionally ahead of the dragArmed dead zone below: that
             threshold exists to reject contact-point jitter from a
             finger meant to be held still, which cannot apply to a
             deliberate modifier-held mouse drag. Skipping it means the
             board tracks the cursor from the very first pixel of
             movement instead of swallowing the first ~10px. `moved`
             still accumulates, so the release path below still sees
             this as a drag and suppresses the click.

             Rotation (theta/phi) is never touched on this branch, and
             zoom/radius is not referenced at all, so a pan cannot
             disturb either. */
          panBy(dx, dy);
          return;
        }

        if (!dragArmed) {
          // Still inside the dead zone — this is contact-point jitter
          // from a held-still touch, not an intentional drag, so it
          // never reaches the camera. The first move that finally
          // crosses the threshold is swallowed too rather than applied
          // as a catch-up jump; rotation starts cleanly from wherever
          // the finger is the moment it's actually dragging.
          if (moved > DRAG_DEAD_ZONE_PX) dragArmed = true;
          return;
        }
        /* These only move the GOAL (cam.current); the render loop damps
           the actual view toward it every frame, which is what removes
           the raw, sample-for-sample twitchiness a direct 1:1 mapping had.
           Which way each goes: set at touch-down (grabLatch, above); the
           turn's, the side under the finger, taken over by the other once
           the finger's well into its half. */
        const follow = grab;
        follow.theta = sideAsItGoes(follow.theta, three.current, el.getBoundingClientRect(), ev.clientY);
        cam.current.theta += follow.theta * dx * ORBIT_SENS_THETA;
        /* Lower bound is a hair above zero rather than zero itself: at
           exactly vertical the view direction is parallel to the camera's
           up vector and lookAt has no defined roll, which snaps the view.
           Upper bound pulled in from 1.45 (~83deg, nearly edge-on) after
           it turned out reachable at all: Futuris's translucent pieces
           (depthWrite:false, an accepted trade-off — see buildPieceVisual's
           own comment on the rolling-piece z-fighting bug that traded
           for) sort by draw order rather than true depth at that shape,
           and a grazing enough view of several overlapping translucent
           pieces plus the grid produced a visibly wrong dark band, which
           Standard (opaque pieces) never showed at the identical angle —
           confirmed by removing slabEdges and the grid in turn and
           finding the artifact persisted in Futuris regardless, then
           checking Standard at the same angle and finding nothing.
           1.25 (~72deg) stays low/dramatic while keeping clear of the
           angles where that showed up in testing. */
        cam.current.phi = Math.max(
          0.012,
          Math.min(theme.maxPitch ?? 1.25, cam.current.phi + follow.phi * dy * ORBIT_SENS_PHI)
        );
        return;
      }

      /* The theme's things in the room that answer a tap (the den's rules
         leaflet and the box, the record player, the set) show it under
         the mouse, whenever it comes: a pointing hand, and whatever the
         theme shows of its own (sceneHover: the leaflet's "?"). A piece
         or a move marker under the mouse is the board's. */
      if (ambientRef.current && ambientRef.current.pickScene && ev.pointerType === "mouse" && !active.size) {
        const what = pick(ev) ? null : ambientRef.current.pickScene(t.raycaster);
        if (ambientRef.current.sceneHover) ambientRef.current.sceneHover(what);
        if (what) {
          el.style.cursor = "pointer";
          setHoverShadow((prev) => (prev === null ? prev : null));
          if (!turnLocked) setHoveredId((prev) => (prev === null ? prev : null));
          return;
        }
        if (el.style.cursor === "pointer") el.style.cursor = "grab";
      }

      if (busy || !isPlaying || currentPlayer === foeSide || awaitingBegin || replayingRef.current || tourCardUpRef.current) return;
      const hit = pick(ev, { respectDepth: true });
      if (hit && hit.type === "ghost") {
        el.style.cursor = "pointer";
        setHoverShadow((prev) => (prev === hit.dir ? prev : hit.dir));
        /* This was the actual bug: hitting a ghost returned here
           without ever touching hoveredId, so whatever piece was
           hovered before stayed hovered — and its whole preview stayed
           visible — for as long as the cursor remained anywhere inside
           that ghost's hit-plane, including areas the piece's own body
           doesn't cover. The fix isn't which hit wins (that's what
           respectDepth above already addresses, for when a DIFFERENT
           piece occludes a ghost) — it's that touching a ghost at all,
           on its own, was never a reason to keep hoveredId as it was.
           Only literal, direct contact with a piece's own mesh should
           keep its preview alive; leaving the piece for ANYTHING else
           — a different piece, empty board, or the piece's own ghost
           tiles — clears it, matching "leaving the piece, at all,
           should make the indicators disappear" exactly. Harmless to
           apply unconditionally (not just when nothing is selected):
           once a piece IS selected, hoveredId no longer affects what's
           shown at all, since selectedPiece already takes priority —
           see activePiece — so clearing it here has no visible effect
           in that case either way. */
        if (!turnLocked) setHoveredId((prev) => (prev === null ? prev : null));
        return;
      }
      setHoverShadow((prev) => (prev === null ? prev : null));

      if (hit && hit.type === "piece") {
        const p = pieces.find((x) => x.id === hit.id);
        const hoverable = !turnLocked && p && p.owner === currentPlayer;
        el.style.cursor = hoverable ? "pointer" : "grab";
        /* Resolves to the correct target every time a piece is hit —
           this piece if it's hoverable, otherwise null — rather than
           only ever setting hoveredId and silently leaving a stale
           value in place the rest of the time. That gap is what let a
           previously-hovered piece's ghosts keep showing after the
           mouse moved onto some other, non-hoverable piece. Guarded on
           !turnLocked to match the no-hit fallback below: once a piece
           is actually selected, hoveredId no longer affects what's
           shown (selectedPiece already takes priority — see
           activePiece), so there's nothing to correct while locked. */
        if (!turnLocked) {
          setHoveredId((prev) => {
            const next = hoverable ? p.id : null;
            return prev === next ? prev : next;
          });
        }
        return;
      }

      el.style.cursor = "grab";
      if (!turnLocked) setHoveredId((prev) => (prev === null ? prev : null));
    }

    function onUp(ev) {
      const eh = endHoldRef.current;
      const heldToEnd = !!(eh && eh.done && ev.pointerId === eh.id);
      if (eh && ev.pointerId === eh.id) { if (eh.done) endHoldRef.current = null; else cancelEndHold(); }
      const wasMulti = active.size >= 2;
      const wasMany = manyFingers;
      // Exactly two, not "two or more" — a third contact having ever
      // joined this gesture already nulled twoFingerStartMid in onDown,
      // so classification below only ever fires for a clean two-finger
      // contact dropping back to one (or zero) fingers.
      const wasExactlyTwo = active.size === 2;
      const twoFingerSpanNow = wasExactlyTwo ? pinchSpan() : 0;
      const wasAltPan = altPanning;
      active.delete(ev.pointerId);
      if (active.size === 0) manyFingers = false;
      // (The camera's room for a piece past the edge: a hand's change let go of.)
      if (active.size === 0) setTimeout(() => edgeFitApiRef.current && edgeFitApiRef.current.letGo(), 60);
      el.releasePointerCapture && el.releasePointerCapture(ev.pointerId);
      el.style.cursor = "grab";
      if (setOutDragRef.current && setOutPointerRef.current.up(ev)) {
        if (active.size === 0) { dragging = false; altPanning = false; }
        return;
      }

      /* Lifting one finger of a pinch must not resume a rotate from a
         stale anchor — that produced a jump. */
      if (active.size < 2) {
        pinchDist = 0;
        pinchSpan0 = 0;
        panAnchor = null;
        pinchGround = null;
      }
      if (active.size === 0) {
        dragging = false;
        altPanning = false;
      }

      /* Two-finger tap (toggles full screen on the SECOND qualifying
         tap within TWO_FINGER_DOUBLE_TAP_MS) and a fast, mostly-
         vertical two-finger swipe (Current Player View on an upswipe,
         Top-Down View on a downswipe) are classified right here, the
         moment a clean two-finger gesture drops back below two
         contacts — see the field comments where these are tracked, in
         onDown/onMove above. A genuine pinch-zoom or a slower two-
         finger pan simply fails both checks below and is left exactly
         as the live pinch/pan it already performed. */
      if (wasExactlyTwo && twoFingerStartMid) {
        // Timed by the touches' own timestamps, not when this handler got
        // to run: a busy frame (a heavy scene on a slow phone) delays the
        // handlers, not the fingers, and mustn't turn a tap into a hold.
        const elapsed = ev.timeStamp - twoFingerStartTime;
        const mid = twoFingerLastMid || twoFingerStartMid;
        const netDx = mid.x - twoFingerStartMid.x;
        const netDy = mid.y - twoFingerStartMid.y;

        if (elapsed < TWO_FINGER_TAP_MAX_MS && twoFingerMoved < TWO_FINGER_TAP_MOVE_PX) {
          const now = ev.timeStamp;
          if (now - lastTwoFingerTapAt < TWO_FINGER_DOUBLE_TAP_MS) {
            lastTwoFingerTapAt = 0;
            toggleFullscreen();
          } else {
            lastTwoFingerTapAt = now;
          }
        } else if (
          elapsed < TWO_FINGER_SWIPE_MAX_MS &&
          Math.abs(netDy) >= TWO_FINGER_SWIPE_MIN_PX &&
          Math.abs(netDy) > Math.abs(netDx) * 1.5 &&
          /* ...with the fingers' spacing about the same: a quick pinch
             with one finger still (the thumb at the bottom, the other
             going up) moves the midpoint half as far as the pinch, and
             was read as a swipe, snapping the view back to Current
             Player View in the middle of zooming out (the user, in the
             den: "you pinch too far, it just suddenly snaps back"). */
          Math.abs(twoFingerSpanNow - twoFingerStartSpan) < Math.max(40, twoFingerStartSpan * 0.25) &&
          releaseSpeed(ev.timeStamp) >= TWO_FINGER_SWIPE_RELEASE_PX_MS
        ) {
          // Screen-space Y grows downward, so a positive netDy is a
          // downswipe (-> Top-Down View) and a negative one is an
          // upswipe (-> Current Player View) — both of these already
          // re-center the pan target themselves (see snapToCenter), so
          // whatever this gesture's own live two-finger pan did to
          // cam.current.target is simply overwritten, not restored.
          if (netDy > 0) topDownView();
          else recenterView();
        }
        twoFingerStartMid = null;
      }

      if (wasMulti) return;
      // The last of several fingers: no tap, and nothing begun by the first
      // (a slide or pivot drag, an undo drag) goes on to commit.
      if (wasMany) {
        dragging = false;
        if (slideDrag) { slideDrag = null; updateSlideArrow(null); }
        if (pivotDrag && pivotDrag.claimed) setHoverShadow(null);
        pivotDrag = null;
        undoDragTarget = null;
        return;
      }

      const wasDrag = moved > DRAG_DEAD_ZONE_PX;
      dragging = false;

      // Placing pieces manually: a tap anywhere but on a piece of yours sets the
      // chosen piece at the dot nearest it, or lets it go.
      if (setOutRef.current) {
        if (!wasAltPan && !wasDrag) setOutPointerRef.current.tap(ev, { pick, screenToBoardCell });
        return;
      }

      // (The turn's been ended by holding the piece: this lift is no tap.)
      if (heldToEnd) {
        pivotDrag = null;
        if (slideDrag) { slideDrag = null; updateSlideArrow(null); }
        undoDragTarget = null;
        return;
      }

      /* Slide LAW: a drag that settled on a legal slide direction commits
         that slide on release. If none was chosen (drag went nowhere legal,
         or never left the dead zone), just clear the cue and fall through —
         a genuine tap still selects/deselects below. */
      if (pivotDrag) {
        const { chosen, pieceId, claimed } = pivotDrag;
        pivotDrag = null;
        if (claimed) {
          setHoverShadow(null);
          const piece = pieces.find((p) => p.id === pieceId);
          if (chosen && piece && !busy && !anim.current) beginMove(piece, chosen);
          return;
        }
      }
      if (slideDrag) {
        const { chosen, refusedPick, blockedKey, remaining } = slideDrag;
        slideDrag = null;
        updateSlideArrow(null);
        if (chosen && activePieceRef.current && !busy && !anim.current) {
          beginMove(activePieceRef.current, chosen);
          return;
        }
        // Let go toward a way the rules refuse (a diagonal shove's too):
        // the Piece guide says why, the X kept on the square.
        const piece = activePieceRef.current;
        if (piece && (refusedPick || blockedKey) && !busy && !anim.current) {
          const reason = refusedPick ? refusedPick.reason : whyNotSlide(pieces, piece, baseDirOfSlideKey(blockedKey), remaining);
          if (whyNotRef.current.show(reason, piece)) return;
        }
      }

      /* Post-game overlay tap-to-toggle: a real win's placard (or the
         RETAIN/RECONFIGURE dialog it can hand off to, see
         handleNewGameClick) dismisses on an outside/Escape tap so the
         finished board is free to inspect — this is the mirror gesture,
         bringing it back. Only reachable at all once the overlay is
         actually dismissed: while it's showing, its own full-screen
         backdrop intercepts every pointer event before one ever reaches
         here. Deliberately ANY tap on the board (piece or empty square,
         doesn't matter — no piece-selection logic runs post-game anyway,
         see the isPlaying check below), not just a miss. lastPostGame-
         OverlayRef (kept current by the win effect and
         handleNewGameClick) says which of the two it was. */
      /* A tap on one of the theme's things in the room (the den's record
         player or 8-track) opens the music panel, whenever it comes:
         setup, play, the AI's turn, after the game; one the theme handles
         itself (the den's television: ambient sceneTap) is its own. A
         piece or a move marker under the tap comes first: that tap is the
         board's. */
      if (!wasAltPan && !wasDrag && ambientRef.current && ambientRef.current.pickScene && !pick(ev)) {
        const what = ambientRef.current.pickScene(t.raycaster);
        if (what && ambientRef.current.sceneTap && ambientRef.current.sceneTap(what)) return;
        if (what) { setSoundMenuAt(null); setMusicPanel(true); return; }
      }
      if (!wasAltPan && !wasDrag && status === "finished") {
        if (lastPostGameOverlayRef.current === "choice") setShowNewGameChoice(true);
        else setShowVictoryPlacard(true);
        return;
      }

      /* wasAltPan is checked explicitly rather than leaning on wasDrag:
         a deliberate but very short pan can finish under the movement
         threshold, and without this it would fall through and
         select/deselect a piece on release. An Option/Alt drag is never
         a click. */
      // (A replay playing: the board is the replay's.)
      if (wasAltPan || wasDrag || !isPlaying || currentPlayer === foeSide || awaitingBegin || replayingRef.current || tourCardUpRef.current) return;

      /* A step is currently animating: real ghost meshes don't exist to
         pick() against (beginMove already cleared them), so a tap here
         is resolved against the PROJECTED next-step candidates instead
         (see inFlightRef/screenToBoardCell/cellInFootprint above) and
         queued rather than acted on immediately — the effect that
         drains pendingIntentRef fires the instant this step's own
         animation actually commits, no further tap required. Per
         feedback that a player who already knows their whole turn
         shouldn't have to wait for each roll to finish before
         indicating the next one. */
      if (busy || anim.current) {
        const inFlight = inFlightRef.current;
        if (inFlight) {
          const cell = screenToBoardCell(ev);
          if (cell) {
            if (cellInFootprint(cell, inFlight.landing)) {
              // Tapping the square the piece is headed for — same
              // gesture as tapping the piece itself once it's actually
              // there (see the turnLocked branch below): a tap doesn't
              // end the turn (Hold to end); once it's there, the note how
              // to; and none for the second click of a double click on
              // the marker that set it going (within half a second).
              if (performance.now() - moveTapAtRef.current > 500) pendingIntentRef.current = { pieceId: inFlight.pieceId, kind: "hint" };
            } else {
              for (const [dir2, move2] of Object.entries(inFlight.secondMoves)) {
                if (cellInFootprint(cell, move2.candidate)) {
                  pendingIntentRef.current = { pieceId: inFlight.pieceId, kind: "move", dir: dir2 };
                  break;
                }
              }
            }
          }
        }
        return;
      }

      // A piece is selected and the tap landed on a Missing Square: it can
      // never move there, so answer with a soft low "no" and keep the
      // selection, rather than silently deselecting.
      if (selectedId && MISSING_SQUARES.length) {
        const cell = screenToBoardCell(ev);
        if (cell && MISSING_SQUARES.some((m) => m.row === Math.floor(cell.row) && m.col === Math.floor(cell.col))) {
          audioRef.current.playBlocked && audioRef.current.playBlocked();
          return;
        }
      }
      const hit = pick(ev);
      const hitPiece = hit && hit.type === "piece" ? pieces.find((x) => x.id === hit.id) : null;
      /* Closed corners (user: "Add rules toggle switch for Cabeza pieces
         allowed / not allowed to move diagonally between pieces touching
         at their corners"): your Cabeza is chosen and the tap landed on
         the open square that rule alone keeps it from. A soft "no" and,
         with Why not on, its note (the X on the square, the two pieces
         named), the Cabeza still chosen, rather than the tap putting it
         down without a word (engine/why-not.js whyNotCorner). */
      if (!hit && selectedId && ACTIVE_LAWS.closedCorners) {
        const cab = pieces.find((p) => p.id === selectedId);
        const cell = cab && cab.type === "cabeza" && cab.owner === currentPlayer ? screenToBoardCell(ev) : null;
        if (cell) {
          const dr = Math.floor(cell.row) - cab.row, dc = Math.floor(cell.col) - cab.col;
          const dir = Math.abs(dr) === 1 && Math.abs(dc) === 1 ? Object.keys(STEP_DIRS).find((k) => STEP_DIRS[k][0] === dr && STEP_DIRS[k][1] === dc) : null;
          const reason = dir ? whyNotCorner(pieces, cab, dir, maxStepsFor(cab.type) - stepsUsed) : null;
          if (reason) {
            if (!whyNotRef.current.show(reason, cab) && audioRef.current.playBlocked) audioRef.current.playBlocked();
            return;
          }
        }
      }
      if (hit && hit.type === "ghost" && activePieceRef.current) {
        moveTapAtRef.current = performance.now();
        beginMove(activePieceRef.current, hit.dir);
      } else if (hitPiece && hitPiece.owner !== currentPlayer) {
        // One of the other side's pieces (not one to crush: its marker
        // takes the tap, above): a press away from yours, as on an empty
        // square (user: "click out off the piece").
        if (!turnLocked) setSelectedId(null);
        else { setPieceCardDismissed(true); setMovesAway(true); }
      } else if (hit && hit.type === "piece" && turnLocked && hit.id === selectedId) {
        // Its moves put away by a press elsewhere: a tap on it, back.
        if (movesAwayRef.current) { setMovesAway(false); setPieceCardDismissed(false); }
        // Tapping directly on the piece that's already made a step this
        // turn keeps the turn going and says how to end it (Hold to end):
        // holding the piece ends it (onDown), as End turn does.
        setHoldHint({ key: Date.now() });
      } else if (hit && hit.type === "piece" && turnLocked && ACTIVE_LAWS.splitMovement && currentPlayer !== foeSide) {
        // Split Movement: mid-turn, tapping a DIFFERENT own piece hands the
        // leftover bank to it (the "another piece can roll for one point"
        // case). Allowed only while a point remains and the 2-piece cap
        // isn't spent — a piece already counted this turn may be re-selected
        // to keep going, but no third distinct piece may join. The shared
        // bank (stepsUsed) and step record carry over untouched; only the
        // selection changes, so beginMove picks up the remaining points.
        const p = pieces.find((x) => x.id === hit.id);
        if (canTakeSplitPoints(p)) {
          audioRef.current.playSelect(cubeCount(p));
          setSelectedId(p.id);
          setHoveredId(p.id);
        }
      } else if (hit && hit.type === "piece" && !turnLocked) {
        const p = pieces.find((x) => x.id === hit.id);
        if (p && p.owner === currentPlayer) {
          const willSelect = selectedId !== p.id;
          willSelect ? audioRef.current.playSelect(cubeCount(p)) : audioRef.current.playDeselect(cubeCount(p));
          setSelectedId((prev) => (prev === p.id ? null : p.id));
          // A piece of yours with no move at all: Why not says why.
          if (willSelect) whyNotRef.current.show(whyNoMove(pieces, p, maxStepsFor(p.type)), p);
        }
      } else if (!hit && !turnLocked) {
        setSelectedId(null);
      } else if (!hit) {
        // Mid-turn the piece stays the turn's; the tap puts its card and
        // its moves away (a tap on it brings them back).
        setPieceCardDismissed(true);
        setMovesAway(true);
      }
    }

    function onCancel(ev) {
      if (endHoldRef.current && ev.pointerId === endHoldRef.current.id) { if (endHoldRef.current.done) endHoldRef.current = null; else cancelEndHold(); }
      if (setOutDragRef.current && ev.pointerId === setOutDragRef.current.pointerId) setOutPointerRef.current.cancel();
      active.delete(ev.pointerId);
      if (active.size === 0) setTimeout(() => edgeFitApiRef.current && edgeFitApiRef.current.letGo(), 60);
      if (active.size < 2) {
        pinchDist = 0;
        panAnchor = null;
        pinchGround = null;
        // An interrupted two-finger gesture must never be classified
        // as a tap or swipe on some later, unrelated release.
        twoFingerStartMid = null;
      }
      if (active.size === 0) {
        dragging = false;
        manyFingers = false;
        altPanning = false; // an interrupted gesture must not leave the board latched in pan mode
        // An interrupted slide drag must clear its cue and not commit.
        if (slideDrag) { slideDrag = null; updateSlideArrow(null); }
        pivotDrag = null; // an interrupted pivot swipe never commits
        // Likewise an interrupted undo-drag, so it can't resolve later.
        undoDragTarget = null;
      }
      el.style.cursor = "grab";
    }

    /* The wheel (a mouse's, or a trackpad's two-finger scroll or pinch,
       which the browser hands over as wheel events too) only ever zooms.
       It used to read a fast burst as a trackpad flick (down: Top-Down
       View, up: recentre), the touch screen's two-finger swipes; but a
       mouse wheel spun fast to zoom out is exactly such a burst, and on a
       mouse with smooth, accelerated scrolling (a Mac's) it comes as a
       stream of small steps, no notches to tell it by: the view jumped to
       Top-Down, closer in (the user, twice: "it stutters, and rezooms
       in"). No telling the two apart reliably, so no flick. A trackpad's
       two-finger tap is still read (the contextmenu event, below). */
    let edgeWheelTimer = null;
    function onWheel(ev) {
      ev.preventDefault();
      // (The camera's room for a piece past the edge: the wheel let go of.)
      clearTimeout(edgeWheelTimer);
      edgeWheelTimer = setTimeout(() => edgeFitApiRef.current && edgeFitApiRef.current.letGo(), 450);
      // In pixels whatever the browser reports in (Firefox: lines).
      const unit = ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? 800 : 1;
      const dy = ev.deltaY * unit;
      // By a share of the distance (a notch: about 9%), so a room can be
      // crossed in a few turns of the wheel, not dozens. A touchpad's pinch
      // comes as the wheel with Ctrl held, its steps about 100 for each
      // factor of e it pinches by: as the fingers go, as a phone's pinch.
      // And out goes 1.8 times as far as in, as a phone's pinch does (user,
      // of a laptop: "zooms in too far, but it doesn't zoom out far
      // enough. Why would the zoom be different than mobile?").
      const k = (ev.ctrlKey ? 0.01 : 0.0009) * (dy > 0 ? 1.8 : 1);
      cam.current.radius = Math.max(
        zoomMin,
        Math.min(zoomMaxFor(), zoomBase() * Math.exp(dy * k))
      );
    }

    /* Right-click is now a pan trigger (see onDown), so the browser's
       native context menu must never appear on this element at all —
       unconditionally, not just while a drag is in progress. preventDefault()
       on the contextmenu event itself is the standard, sufficient way
       to suppress it; it doesn't depend on which mouse button pattern
       or platform triggered the menu.

       It doubles as the trackpad's two-finger-tap gesture (see above):
       a second one arriving within TWO_FINGER_DOUBLE_TAP_MS of the
       first toggles full screen, the same trigger and the same window
       touch's own two-finger double-tap uses. */
    let lastContextMenuAt = 0;
    function onContextMenu(ev) {
      ev.preventDefault();
      const now = performance.now();
      if (now - lastContextMenuAt < TWO_FINGER_DOUBLE_TAP_MS) {
        lastContextMenuAt = 0;
        toggleFullscreen();
      } else {
        lastContextMenuAt = now;
      }
    }

    // The mouse gone off the canvas: nothing in the room is under it.
    function onLeave() {
      if (ambientRef.current && ambientRef.current.sceneHover) ambientRef.current.sceneHover(null);
    }

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onCancel);
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("contextmenu", onContextMenu);

    return () => {
      gestureKeepRef.current = {
        el,
        lastTwoFingerTapAt,
        view: active.size && !(undoDragTarget || slideDrag || pivotDrag)
          ? { active: new Map(active), dragging, dragArmed, altPanning, moved, lastX, lastY, pinchDist, pinchSpan0, pinchR0, panAnchor, pinchGround, twoFingerStartTime, twoFingerStartMid, twoFingerStartSpan, twoFingerTrail, twoFingerLastMid, twoFingerMoved, grab: { theta: grab.theta, phi: grab.phi } }
          : null,
      };
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onCancel);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("contextmenu", onContextMenu);
    };
  // (Not the hovered piece: read through activePieceRef. A hover coming
  // and going under a drag re-bound these handlers and dropped the drag
  // half-way: user, grabbing an arm to pivot it did nothing.)
  }, [pieces, currentPlayer, turnLocked, busy, isPlaying, beginMove, aiPlayer, awaitingBegin, selectedId, turnSnapshot, movedPieceIds, stepsUsed]);

  /* --------------------------- actions --------------------------- */
  /* With the standalone rotate buttons gone, this is the only reset
     affordance left, so it clears everything a drag or pinch could have
     changed: heading, pitch, distance, and any pan offset. */
  /* Snaps the pan target to board-center on both the input goal and the
     rendered view, bypassing the usual damping. Centering is a
     correction, not a camera move — it should be true the instant the
     button is pressed, not something that eases into place over the
     next few frames while a prior pan is still visibly off-center. */
  function snapToCenter() {
    cam.current.target.set(0, 0, 0);
    cam.current.view.target.set(0, 0, 0);
  }

  // The view jumps glide (see glideRef); the pan comes home with them.
  // (A view chosen while Show me has the camera stays: checkCamRef.)
  function glideCamera() {
    cam.current.target.set(0, 0, 0);
    glideRef.current = {};
    checkCamRef.current = null;
    tourCamRef.current = null;
  }

  /* Shared bisection core behind fitRadiusToBoard below: smallest
     radius, at the given heading/pitch, whose on-screen
     projection of an arbitrary set of board-local (x,z) corners still
     fits inside most of the viewport. Same technique as the pre-game
     masthead/dock framing above (see measureBoxPx). Returns null when
     the mount/measure helpers aren't ready yet — callers fall back to
     their own fixed radius in that case. */
  function fitRadiusToCorners(theta, phi, corners, heights, fitFraction = 0.82) {
    const measure = three.current.measureBoxPx;
    const getSize = three.current.getMountSize;
    if (!measure || !getSize) return null;
    const size = getSize();
    if (!size) return null;

    // Fit within most of the viewport, not edge-to-edge — leaves a
    // visible margin around the fitted box on every side, the same
    // spirit as the pre-game framing's own GAP_PADDING_PX. Callers that
    // want the fitted box to instead OVERFLOW the viewport (Current
    // Player View — see recenterView) pass a fraction above 1 here;
    // the bisection below is agnostic to which side of 1.0 this lands on.
    const ins = viewInsetsRef.current;
    const availW = (ins ? size.w - ins.left - ins.right : size.w) * fitFraction;
    const availH = (ins ? size.h - ins.top - ins.bottom : size.h) * fitFraction;
    // Must be a real THREE.Vector3, not a plain {x,y,z} object: camera
    // .lookAt() checks target.isVector3 and silently corrupts its own
    // matrix with NaN (via Vector3.set(target, undefined, undefined))
    // when that check fails, which is what made every measure() call
    // below return {width: -Infinity, height: -Infinity} — read by the
    // bisection as "always fits," collapsing the result straight to
    // ZOOM_MIN regardless of the box's real size. That was the actual
    // cause of both views reading as far too zoomed in.
    const target = new THREE.Vector3(0, 0, 0);

    let lo = ZOOM_MIN, hi = ZOOM_MAX_FOR_BOARD;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      const m = measure(mid, phi, theta, target, corners, heights);
      if (!m) return null;
      // Larger radius -> smaller on-screen size -> more likely to fit —
      // same monotonic bisection as measureBoardPx's own caller.
      if (m.width <= availW && m.height <= availH) hi = mid;
      else lo = mid;
    }
    return hi;
  }

  /* Smallest radius fitting the WHOLE board plate (the fixed SLAB
     footprint, same extent measureBoardPx uses) — both Top-Down View
     and Current Player View frame the entire board, not just wherever
     pieces happen to currently be clustered; they differ in pitch and
     in how much margin/overflow fitFraction asks for (see their own
     call sites). */
  function fitRadiusToBoard(theta, phi, fitFraction) {
    const halfX = SLAB_X / 2, halfZ = SLAB_Z / 2;
    const corners = [
      [-halfX, -halfZ], [-halfX, halfZ], [halfX, -halfZ], [halfX, halfZ],
    ];
    return fitRadiusToCorners(theta, phi, corners, [0, 2 * PIECE_SCALE], fitFraction);
  }

  // Standard media-query way to tell a touch-primary device (phone/
  // tablet) from a mouse/trackpad-primary one (laptop/desktop) — no
  // existing device-type check to reuse elsewhere in the chassis, so
  // this is intentionally the one place that needs it (see
  // captureViewBaselines' own desktop-only zoom-out).
  function isCoarsePointer() {
    return typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  }

  /* Computes and caches the ONE fit radius each of Current Player View
     and Top-Down View will use for the rest of this game — see the
     refs' own comment for why this exists (a resize between two
     presses of the same button used to reframe it, since the live fit
     re-measures the current canvas every time it runs). Called once,
     right when Begin Game is pressed (see its onClick), rather than
     lazily on first use of either button specifically so Top-Down
     View's own baseline is still pinned to game-start's window size
     even if the player never opens it until after a later resize.
     theta is irrelevant to the fit itself (a square board's corners
     measure identically at any 180°-symmetric heading), so 0 is used
     for both regardless of which side is actually about to move. */
  function captureViewBaselines() {
    const CURRENT_PLAYER_FIT_FRACTION = 1.1;
    const fittedCPV = fitRadiusToBoard(0, VIEW_PHI, CURRENT_PLAYER_FIT_FRACTION);
    // Per feedback, Current Player View reads too zoomed in specifically
    // on laptop/desktop — mobile was explicitly excluded. A 1.4x on the
    // fitted radius is a 40% reduction in zoom (farther away = less
    // zoomed in), baked into the captured baseline itself rather than
    // reapplied on every later read, since the baseline IS the fixed
    // answer for the rest of the game either way.
    const desktopZoomOutFactor = isCoarsePointer() ? 1 : 1.4;
    currentPlayerViewRadiusRef.current = Math.max(
      ZOOM_MIN,
      Math.min(ZOOM_MAX_FOR_BOARD, (fittedCPV ?? 12.5) * desktopZoomOutFactor)
    );
    const ZOOM_PCT = 0.7;
    const fallback = ZOOM_MAX_FOR_BOARD - ZOOM_PCT * (ZOOM_MAX_FOR_BOARD - ZOOM_MIN);
    // The phone layout already keeps the bars out of the fit, so the board
    // can nearly fill the space between them.
    topDownViewRadiusRef.current = fitRadiusToBoard(0, 0.012, shellRef.current ? 0.94 : undefined) ?? fallback;
  }

  /* The board's own framing, for a theme that has to put the camera
     back on the board by itself (the den, after the television's
     commercial): Current Player View's pitch and distance, square on to
     the board's centre. Read only; nothing is cached by asking. */
  three.current.boardView = () => {
    let radius = currentPlayerViewRadiusRef.current;
    if (radius == null) {
      const fitted = fitRadiusToBoard(0, VIEW_PHI, 1.1);
      radius = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX_FOR_BOARD, (fitted ?? 12.5) * (isCoarsePointer() ? 1 : 1.4)));
    }
    return { radius, phi: VIEW_PHI };
  };

  function recenterView() {
    /* Pitch and distance are still camera moves. Heading (theta) is now
       applied to the board's own rotation instead of the camera's orbit
       — see applyCamera — so setting it here spins the board to bring
       the current player's home edge toward the fixed viewer, rather
       than swinging the viewer around a fixed board. Either way, all
       three still glide through the render loop's damping; only
       centering (snapToCenter) is instant. */
    cam.current.theta = currentPlayer === "dark" ? Math.PI : 0;
    cam.current.phi = VIEW_PHI;
    setViewMode("player");
    // Reads the ONE radius captured at this game's Begin Game press
    // (see captureViewBaselines) rather than re-fitting live against
    // the current window size — per feedback, a resize between two
    // presses of this button should never change what it resets to.
    // The live-fit fallback only matters if this is somehow ever
    // reached before that capture has run once.
    if (currentPlayerViewRadiusRef.current == null) captureViewBaselines();
    cam.current.radius = currentPlayerViewRadiusRef.current;
    glideCamera();
    edgeFitRearm();
  }

  /* The Room view held off (user, of the zoom-out glass pressed on the
     den's telephone: "you keep hanging on to the receiver, but you're
     floating up. It doesn't make sense. That button should be unable to
     be clicked during the phone sequence"). While a story's moment holds
     it (el-cabeza:room-view-lock, { on, why }: the den's phone, from its
     first ring till the receiver's back down), the glass, the dock's Room
     view and the phone menu's are greyed and do nothing, `why` in their
     titles. With { down }, a camera up there already comes back down to
     the board (Current Player View). */
  const [roomLock, setRoomLock] = useState(null);
  const roomLockRef = useRef(null);
  const roomDownRef = useRef(null);
  roomDownRef.current = () => { if (cam.current.dollhouse) recenterView(); };
  useEffect(() => {
    const onLock = (e) => {
      const d = (e && e.detail) || {};
      roomLockRef.current = d.on ? d.why || "Not now" : null;
      setRoomLock(roomLockRef.current);
      if (d.on && d.down) roomDownRef.current();
    };
    window.addEventListener("el-cabeza:room-view-lock", onLock);
    return () => window.removeEventListener("el-cabeza:room-view-lock", onLock);
  }, []);

  /* The Room view (a theme with freeCamera.dollhouse: the den, the store):
     the user wanted "a dollhouse view... something that can just go to
     maximum zoom out". Up above the room at a slant, the ceiling and the
     near walls stepping aside, the whole room laid out; the heading as it
     is. Pinch, pan and turn from there as ever; zooming back in comes down
     into the room (applyCamera). */
  function roomView() {
    const d = theme.freeCamera && theme.freeCamera.dollhouse;
    if (!d || roomLockRef.current) return;
    setFocusMode(false);
    cam.current.dollhouse = true;
    cam.current.phi = d.phi;
    cam.current.radius = d.radius;
    setViewMode("room");
    glideCamera();
    edgeFitReset();
  }

  function topDownView(facePlayer = currentPlayer) {
    /* Same heading rule as Current Player View: snap to whichever of the
       two canonical facings — Dark-top/Light-bottom (0) or
       Light-top/Dark-bottom (π) — puts facePlayer's own edge toward the
       fixed viewer, never some arbitrary in-between angle left over
       from free dragging. Defaults to currentPlayer for the button's
       own click handler (unchanged behavior there), but takes an
       explicit override for handleReset: currentPlayer there is still
       the PREVIOUS game's value the instant this runs — setCurrentPlayer
       is async, so reading the closure directly would target whichever
       side finished last game, not whichever side (humanStartSide) the
       fresh one is actually about to start with. The render loop's
       existing shortest-path wrapping (see tick()) still animates the
       turn via whichever direction is shorter, so this never spins
       further than it has to to reach the correct side. Pitch is what
       actually distinguishes this button from Current Player View; zoom
       now fits the WHOLE board plate (see fitRadiusToBoard) — per
       feedback this view should always show the entire board, not
       zoom to wherever pieces currently happen to be clustered —
       falling back to the old fixed 70%-zoomed default only when
       there's nothing to fit against yet. */
    cam.current.theta = facePlayer === "dark" ? Math.PI : 0;
    cam.current.phi = 0.012; // matches the drag clamp's near-vertical limit
    setViewMode("top");
    // Reads the ONE radius captured at this game's Begin Game press
    // (see captureViewBaselines) — same reasoning as recenterView's
    // own comment: a resize between two presses must never change
    // what this button resets to.
    if (topDownViewRadiusRef.current == null) captureViewBaselines();
    cam.current.radius = topDownViewRadiusRef.current;
    glideCamera();
    edgeFitRearm();
  }

  /* The camera makes room for a piece out past the board's edge (Stop
     past the edge, Cantilever pivot's third choice; user, of an arm two
     squares out past the side of a phone's screen: "Yes, make the camera
     zoom out, But if the user chooses to manually zoom back in, it'll
     keep whatever zoom level they changed it to, as long as it wasn't
     like just an accidental touch. I don't know if it's just a slight or
     incremental that could have been interpreted as just an accident.
     You can keep it zoomed out to per your suggestion. However, if they
     choose to rotate the board or zoom in to where it's no longer able to
     be seen, then that's fine. They can leave it like that and then zoom
     out again manually.").
     After each move and resize (edgeFitCheck), every piece with a part
     past the board's edge is measured where the camera's headed: any of
     it off the screen (less the phone's bars), and the camera glides out,
     at the same heading, pitch and aim, just far enough to show it all;
     when nothing needs it any more (the pieces back over the board, or
     near enough to fit from where it was), back to where it was.
     Changed by hand meanwhile, a turn, a tilt, a pan, a pinch or the
     wheel past a slip's worth (EDGE_FIT_SLIP: a tenth of the distance,
     about 10 degrees round, 6 of tilt, half a square of pan) is the
     player's view (`mine`), left alone until no piece is past the edge
     or a view's chosen (Current Player View, Top-Down View:
     edgeFitRearm); a slip's worth, let go of, glides back to the zoomed
     out view (edgeFitLetGo). Not while the camera's somewhere of its own:
     the setup's framing, setting out, the Room view, Show me, the first
     game's tour. */
  const EDGE_FIT_SLIP = { radius: 0.1, theta: 0.17, phi: 0.1, target: 0.5 };
  const EDGE_FIT_MS = 900;
  const edgeFitRef = useRef({ before: null, auto: null, mine: false });
  const edgeFitPiecesRef = useRef(pieces);
  edgeFitPiecesRef.current = pieces;
  const edgeCamNow = () => { const c = cam.current; return { theta: c.theta, phi: c.phi, radius: c.radius, target: c.target.clone() }; };
  // How far `b` is from `a`, the most of the four ways against a slip's worth (over 1: more than a slip).
  const edgeCamOff = (a, b) => {
    const turn = Math.abs((((b.theta - a.theta) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
    return Math.max(Math.abs(b.radius / a.radius - 1) / EDGE_FIT_SLIP.radius, turn / EDGE_FIT_SLIP.theta,
      Math.abs(b.phi - a.phi) / EDGE_FIT_SLIP.phi, b.target.distanceTo(a.target) / EDGE_FIT_SLIP.target);
  };
  const edgePutCam = (v, ms) => {
    const c = cam.current;
    c.theta = v.theta; c.phi = v.phi; c.radius = v.radius; c.target.copy(v.target);
    glideRef.current = { ms };
  };
  function edgeFitReset() { edgeFitRef.current = { before: null, auto: null, mine: false }; }
  // Where the camera has to be, from `base`, for every piece in `out` to be on the screen: its distance, base's own when they already are (null: nothing to measure with yet).
  function edgeFitRadius(base, out) {
    const t = three.current;
    const measure = t.measureBoxPx, size = t.getMountSize && t.getMountSize();
    if (!measure || !size) return null;
    const ins = viewInsetsRef.current || { top: 0, right: 0, bottom: 0, left: 0 };
    // (A little room round it, so it doesn't sit against the screen's edge.)
    const M = 14;
    const reg = { l: ins.left + M, r: size.w - ins.right - M, t: ins.top + M, b: size.h - ins.bottom - M };
    const boxes = out.map((p) => {
      const x0 = p.col * SQUARE_SIZE - OFF_X, x1 = (p.col + p.w) * SQUARE_SIZE - OFF_X;
      const z0 = p.row * SQUARE_SIZE - OFF_Z, z1 = (p.row + p.h) * SQUARE_SIZE - OFF_Z;
      return { corners: [[x0, z0], [x1, z0], [x0, z1], [x1, z1]], heights: [0, p.z * PIECE_SCALE] };
    });
    const fits = (r) => boxes.every((b) => {
      const m = measure(r, base.phi, base.theta, base.target, b.corners, b.heights);
      return !m || (m.left >= reg.l && m.right <= reg.r && m.top >= reg.t && m.bottom <= reg.b);
    });
    if (fits(base.radius)) return base.radius;
    let lo = base.radius, hi = Math.max(base.radius, zoomMaxFor());
    if (!fits(hi)) return hi;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) hi = mid; else lo = mid;
    }
    return hi;
  }
  function edgeFitCheck() {
    const ef = edgeFitRef.current;
    const c = cam.current;
    if (awaitingBeginRef.current || setOutRef.current || c.dollhouse || checkCamRef.current || tourCamRef.current) return;
    const { rows, cols } = getBoardDimensions();
    const out = (edgeFitPiecesRef.current || []).filter((p) => p.row < 0 || p.col < 0 || p.row + p.h > rows || p.col + p.w > cols);
    // Moved by hand since it zoomed out, past a slip: the player's view.
    if (ef.auto && !ef.mine && edgeCamOff(ef.auto, edgeCamNow()) > 1) ef.mine = true;
    if (!out.length) {
      // Nothing out past the edge: back where it was, unless it's the player's view now.
      if (ef.auto && !ef.mine) edgePutCam(ef.before, EDGE_FIT_MS);
      edgeFitReset();
      return;
    }
    if (ef.mine) return;
    const base = ef.before || edgeCamNow();
    const r = edgeFitRadius(base, out);
    if (r == null) return;
    if (r <= base.radius * 1.001) {
      if (ef.auto) edgePutCam(base, EDGE_FIT_MS);
      edgeFitReset();
      return;
    }
    if (ef.auto && Math.abs(r / ef.auto.radius - 1) < 0.005 && edgeCamOff(ef.auto, edgeCamNow()) < 1e-3) return;
    edgePutCam({ ...base, target: base.target.clone(), radius: r }, EDGE_FIT_MS);
    edgeFitRef.current = { before: base, auto: edgeCamNow(), mine: false };
  }
  // A finger, the mouse or the wheel let go of: past a slip, the player's
  // view; a slip, back to the zoomed out view.
  function edgeFitLetGo() {
    const ef = edgeFitRef.current;
    if (!ef.auto || ef.mine) return;
    const off = edgeCamOff(ef.auto, edgeCamNow());
    if (off > 1) ef.mine = true;
    else if (off > 1e-3) edgePutCam(ef.auto, 500);
  }
  // A view chosen: the camera's own again, room made from there.
  function edgeFitRearm() {
    edgeFitReset();
    edgeFitCheck();
  }
  const edgeFitApiRef = useRef(null);
  edgeFitApiRef.current = { check: edgeFitCheck, letGo: edgeFitLetGo };
  useEffect(() => {
    const id = setTimeout(() => edgeFitApiRef.current.check(), 120);
    return () => clearTimeout(id);
  }, [pieces]);
  useEffect(() => {
    let id = null;
    const onResize = () => { clearTimeout(id); id = setTimeout(() => edgeFitApiRef.current.check(), 300); };
    window.addEventListener("resize", onResize);
    return () => { clearTimeout(id); window.removeEventListener("resize", onResize); };
  }, []);
  // (A new game, or a replay starting or done, frames its own view; then
  // a look, as the game's under way.)
  useEffect(() => {
    edgeFitReset();
    if (awaitingBegin) return undefined;
    const id = setTimeout(() => edgeFitApiRef.current.check(), 400);
    return () => clearTimeout(id);
  }, [awaitingBegin, replaying]);
  if (typeof window !== "undefined" && window.__EC_TEST_HOOKS__) {
    window.__EC_TEST_EDGE_FIT__ = () => {
      const ef = edgeFitRef.current, c = cam.current;
      const v = (x) => x && { radius: x.radius, theta: x.theta, phi: x.phi, target: x.target.toArray() };
      return { before: v(ef.before), auto: v(ef.auto), mine: ef.mine, cam: v(c), view: v(c.view) };
    };
  }

  /* The camera's distance and pan that bring a stretch of the board (foot:
     its corners, board x-z; high: how tall what's on it stands) as close
     as it fills `fill` of the region `reg` of the screen (px, the
     canvas's own) and stays inside it, seen from heading theta and pitch
     phi, no closer than lo0 and no further than hi0; its middle at the
     region's middle from the distance it ends at, as far as the pan's own
     limit lets it. { r, target, inside: all of it in the region there }.
     Show me (frameCheckShow) and the first game's lessons
     (frameTourPiece). */
  function fitFootInRegion(theta, phi, foot, high, reg, fill, lo0, hi0 = Infinity) {
    const t = three.current;
    const size = t.getMountSize();
    const n = foot.length;
    const mx = foot.reduce((sum, q) => sum + q[0], 0) / n, mz = foot.reduce((sum, q) => sum + q[1], 0) / n;
    const toWorld = (x, z, th) => [x * Math.cos(th) - z * Math.sin(th), x * Math.sin(th) + z * Math.cos(th)];
    // Where the box round it all lands on the screen, the camera as
    // tick() would place it there (a camera only borrowed: the next frame
    // puts it back).
    const pts = [];
    foot.forEach(([x, z]) => pts.push([x, 0, z], [x, high, z]));
    const cm = t.camera, v = new THREE.Vector3();
    const boxAt = (radius, target) => {
      const r = t.cameraDistance ? t.cameraDistance(theta, phi, radius, target, false) : radius;
      cm.position.set(target.x, target.y + r * Math.cos(phi), target.z + r * Math.sin(phi));
      cm.lookAt(target);
      cm.updateMatrixWorld(true);
      const b = { l: Infinity, r: -Infinity, t: Infinity, b: -Infinity };
      for (const [x, y, z] of pts) {
        const [wx, wz] = toWorld(x, z, theta);
        v.set(wx, y, wz).project(cm);
        const px = (v.x * 0.5 + 0.5) * size.w, py = (1 - (v.y * 0.5 + 0.5)) * size.h;
        b.l = Math.min(b.l, px); b.r = Math.max(b.r, px); b.t = Math.min(b.t, py); b.b = Math.max(b.b, py);
      }
      return b;
    };
    // The pan's own limit (tick(): the target within groundHalfSpan of the
    // board's centre; a theme with a room, its reach).
    const fc = theme.freeCamera;
    const half = (cm.fov / 2) * (Math.PI / 180);
    const clampPan = (target, radius) => {
      const lim = 0.98 * (fc ? fc.reach : radius * Math.tan(Math.min(half, Math.atan(Math.tan(half) * cm.aspect))));
      const d = Math.hypot(target.x, target.z);
      if (d > lim) { target.x *= lim / d; target.z *= lim / d; }
      return target;
    };
    // The target moving the box's middle to the room's (two Newton steps,
    // its pull on the screen measured).
    const midOf = (b) => [(b.l + b.r) / 2, (b.t + b.b) / 2];
    const want = [(reg.l + reg.r) / 2, (reg.t + reg.b) / 2];
    const centred = (radius) => {
      const [cx, cz] = toWorld(mx, mz, theta);
      const target = clampPan(new THREE.Vector3(cx, 0, cz), radius);
      for (let k = 0; k < 2; k++) {
        const m0 = midOf(boxAt(radius, target));
        const mX = midOf(boxAt(radius, target.clone().setX(target.x + 0.5)));
        const mZ = midOf(boxAt(radius, target.clone().setZ(target.z + 0.5)));
        const j00 = (mX[0] - m0[0]) / 0.5, j01 = (mZ[0] - m0[0]) / 0.5, j10 = (mX[1] - m0[1]) / 0.5, j11 = (mZ[1] - m0[1]) / 0.5;
        const det = j00 * j11 - j01 * j10;
        if (Math.abs(det) < 1e-6) break;
        const ex = want[0] - m0[0], ey = want[1] - m0[1];
        target.x += (ex * j11 - j01 * ey) / det;
        target.z += (j00 * ey - j10 * ex) / det;
        clampPan(target, radius);
      }
      return target;
    };
    // As close as it fills `fill` of the room (and stays inside it), and
    // not so close the board round it is lost.
    const FILL = fill;
    const inRoom = (b) => b.l >= reg.l && b.r <= reg.r && b.t >= reg.t && b.b <= reg.b;
    const at = (r) => { const target = centred(r); return { r, target, inside: inRoom(boxAt(r, target)) }; };
    let lo = lo0, hi = Math.min(zoomMaxFor(), hi0), best = null;
    // (Held nearer than the nearest it'd come: there, aimed from there.)
    if (lo >= hi) return at(hi);
    for (let i = 0; i < 16; i++) {
      const r = (lo + hi) / 2, target = centred(r), b = boxAt(r, target);
      const ok = b.r - b.l <= FILL * (reg.r - reg.l) && b.b - b.t <= FILL * (reg.b - reg.t) && inRoom(b);
      if (ok) { hi = r; best = { r, target, inside: true }; } else lo = r;
    }
    if (!best) best = at(hi);
    return best;
  }

  /* Show me's camera (user: "When check alerts pop up & Show Me is
     selected, move the camera to observe the animation, & when
     dismissed, return camera to original attitude"; checkCamRef keeps
     where it was, and the card going puts it back). The board turned so
     the attack runs across the screen (its long way, over every square
     the ghost touches), seen side on a little lower than play's pitch, as
     a tumble reads best (a turn on the spot alone: from higher up); of
     the two sides, the one with less of the board's pieces standing in
     the way, else the nearer. Then as close as it fills half the room
     left under the card (and between the phone's bars), centred there as
     far as the pan's own limit lets it. Show me's play waits for the
     camera to get there (its effect). */
  function frameCheckShow(view) {
    const t = three.current;
    const size = t.getMountSize && t.getMountSize();
    if (!view || !view.lines.length || !t.camera || !t.renderer || !size) return;
    const c = cam.current;
    if (!checkCamRef.current) checkCamRef.current = { theta: c.theta, phi: c.phi, radius: c.radius, target: c.target.clone(), dollhouse: !!c.dollhouse };
    // Each footprint's corners (board x-z) on the way, and how high the
    // ghost stands or tumbles.
    const foot = [];
    let high = 0, turnsOnly = true;
    view.lines.forEach((l) => l.steps.forEach((st) => {
      if (st.kind !== "pivot") turnsOnly = false;
      [st.from, st.to].forEach((s) => {
        const x0 = s.col * SQUARE_SIZE - OFF_X, z0 = s.row * SQUARE_SIZE - OFF_Z, x1 = x0 + s.w * SQUARE_SIZE, z1 = z0 + s.h * SQUARE_SIZE;
        foot.push([x0, z0], [x1, z0], [x0, z1], [x1, z1]);
        high = Math.max(high, Math.hypot(Math.max(s.w, s.h), s.z) * PIECE_SCALE);
      });
    }));
    const n = foot.length;
    const mx = foot.reduce((s, p) => s + p[0], 0) / n, mz = foot.reduce((s, p) => s + p[1], 0) / n;
    let sxx = 0, szz = 0, sxz = 0;
    foot.forEach(([x, z]) => { sxx += (x - mx) * (x - mx); szz += (z - mz) * (z - mz); sxz += (x - mx) * (z - mz); });
    // The long way's angle a on the board (the spread's principal axis):
    // the heading theta lays it across the screen where sin(a + theta) = 0.
    const a = 0.5 * Math.atan2(2 * sxz, sxx - szz);
    const wrap = (d) => ((d % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
    const phi = turnsOnly ? Math.min(VIEW_PHI, 0.8) : Math.min(theme.maxPitch ?? 1.25, Math.max(VIEW_PHI, 1.0));
    // (The board turned by theta: boardGroup.rotation.y = -theta.)
    const toWorld = (x, z, th) => [x * Math.cos(th) - z * Math.sin(th), x * Math.sin(th) + z * Math.cos(th)];
    const ids = new Set(view.lines.map((l) => l.attacker));
    // In the way: a piece in front of the attack (toward the camera, +z),
    // taller at its near face than the line of sight over it to the
    // ghost's foot.
    const inTheWay = (th) => {
      const w = foot.map(([x, z]) => toWorld(x, z, th));
      const x0 = Math.min(...w.map((p) => p[0])) - 0.5, x1 = Math.max(...w.map((p) => p[0])) + 0.5;
      const zc = w.reduce((s, p) => s + p[1], 0) / w.length;
      return pieces.reduce((sum, p) => {
        if (ids.has(p.id)) return sum;
        const pc = pieceCenter(p), [px, pz] = toWorld(pc.x, pc.z, th), d = pz - zc;
        if (px < x0 || px > x1 || d < 0.3 || d > 3.5) return sum;
        return sum + Math.max(0, p.z * PIECE_SCALE - 0.1 - Math.max(0, d - SQUARE_SIZE / 2) / Math.tan(phi));
      }, 0);
    };
    const sides = [-a, Math.PI - a].map((th) => c.theta + wrap(th - c.theta)).map((th) => ({ th, block: inTheWay(th), turn: Math.abs(th - c.theta) }));
    sides.sort((p, q) => (Math.abs(p.block - q.block) > 0.05 ? p.block - q.block : p.turn - q.turn));
    const theta = sides[0].th;
    // The room to show it in: under the card, between the phone's bars.
    const ins = viewInsetsRef.current || { top: 0, right: 0, bottom: 0, left: 0 };
    const cardEl = checkCardRef.current;
    const under = cardEl ? cardEl.getBoundingClientRect().bottom - t.renderer.domElement.getBoundingClientRect().top : 0;
    const reg = { l: ins.left + 12, r: size.w - ins.right - 12, t: Math.max(ins.top, under) + 12, b: size.h - ins.bottom - 12 };
    if (reg.b - reg.t < 160) reg.t = ins.top + 12; // (a phone on its side: no room under it)
    const best = fitFootInRegion(theta, phi, foot, high, reg, 0.5, Math.max(zoomMin, 11));
    c.theta = theta; c.phi = phi; c.radius = best.r; c.target.copy(best.target);
    // (Already there, a second press: no glide, so the play needn't wait.)
    const vw = c.view;
    if (Math.abs(wrap(vw.theta - theta)) > 0.01 || Math.abs(vw.phi - phi) > 0.01 || Math.abs(vw.radius - best.r) > 0.05 || vw.target.distanceTo(best.target) > 0.05) glideRef.current = {};
  }

  /* The phone layout reports the room its bars take (MobileShell.jsx) and
     the camera centres the board in what's left (see resize in the scene
     effect). A change mid-game — a phone turned on its side — measures the
     two framed views again and re-applies whichever one is showing. */
  const onShellInsetsRef = useRef(null);
  onShellInsetsRef.current = (ins) => {
    const prev = viewInsetsRef.current;
    if (!prev && !ins) return;
    if (prev && ins && ["top", "right", "bottom", "left"].every((k) => prev[k] === ins[k])) return;
    viewInsetsRef.current = ins;
    if (three.current.refreshViewport) three.current.refreshViewport();
    // Setup: the pre-game framing refits on a window resize.
    if (awaitingBegin) window.dispatchEvent(new Event("resize"));
    else {
      captureViewBaselines();
      if (viewMode === "top") topDownView();
      else if (viewMode === "room") roomView();
      else recenterView();
    }
  };
  const handleShellInsets = useCallback((ins) => onShellInsetsRef.current(ins), []);
  useEffect(() => {
    if (!shell) handleShellInsets(null);
  }, [shell, handleShellInsets]);

  function toggleSound() {
    const next = !audioMuted;
    setAudioMuted(next);
    audioRef.current.setMuted(next);
    if (onMutedChange) onMutedChange(next);
  }

  /* The game carried across a theme change (see carry/carryRef at the
     top). snapshotGame is what the next mount starts from; `settling` is
     true while a step is still animating or the AI is thinking, and the
     Theme Lab waits for it to clear before switching, so nothing is
     caught half-done. */
  function snapshotGame() {
    const c = cam.current;
    return {
      pieces, currentPlayer, selectedId, stepsUsed, turnSnapshot, pendingNotation,
      movedPieceIds, pendingSteps, log, status, turnHistory, blackHoles, missingSquares,
      currentVariants, winner, winReason, showVictoryPlacard, aiPlayer, showOpponentPicker,
      humanStartSide, aiDifficulty, gameArmed, dockSessionPieceType, boardNearSide,
      cam: { theta: c.theta, phi: c.phi, radius: c.radius, target: [c.target.x, c.target.y, c.target.z] },
      settling: !!(busy || aiThinking || anim.current || stepInFlightRef.current),
      // (Not carried, read by Nova as it keeps a game to come back to:
      // one online, a replay or the first game's tour isn't kept.)
      _online: !!onlineRef.current, _replaying: !!replay, _touring: !!tourStep,
    };
  }
  if (carryRef) carryRef.current = snapshotGame;
  /* A step in flight, from the moment it starts until the render with it
     landed (its commit) is done: until then this snapshot can still be
     the one from before it began (on a slow renderer a step can start,
     run and land between two renders, and the Theme Lab, switching then,
     carried the board from before the step with its point spent). */
  useEffect(() => {
    if (!busy && !anim.current) stepInFlightRef.current = false;
  }, [busy, pieces, stepsUsed]);
  // Starting from a carried game: the view as it was, the theme's own
  // in-game ambience and sound armed as if Begin Game had just been
  // pressed, but without replaying the opening.
  useEffect(() => {
    if (!C) return;
    if (C.gameArmed) {
      captureViewBaselines();
      ambientRef.current && ambientRef.current.armOnBegin();
      try { audioRef.current.beginGameFadeIn(); } catch (e) { /* audio not started yet */ }
    }
    if (C.gameArmed && !C.cam) topDownView(C.currentPlayer);
    if (C.cam) {
      const c = cam.current;
      c.theta = C.cam.theta; c.phi = C.cam.phi; c.radius = C.cam.radius;
      c.target.set(C.cam.target[0], C.cam.target[1], C.cam.target[2]);
      c.view.theta = c.theta; c.view.phi = c.phi; c.view.radius = c.radius; c.view.target.copy(c.target);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Split Movement, mid-turn: may this piece take the turn's points left?
     One of the player's own, a point left, a legal move with it, and
     either already moved this turn or under the piece limit (two, or
     three with Split Movement, 3 Pieces). */
  function canTakeSplitPoints(p) {
    const remaining = turnBudget() - stepsUsed;
    return !!p &&
      p.owner === currentPlayer &&
      remaining > 0 &&
      (movedPieceIds.includes(p.id) || movedPieceIds.length < maxPiecesPerTurn()) &&
      Object.keys(legalMovesFor(pieces, p, remaining)).length > 0;
  }
  // End turn, from the player's buttons: with points still to spend, in a
  // player's first game, it asks first (endTurnAsk, its dialog below).
  const [endTurnAsk, setEndTurnAsk] = useState(null);
  function handleEndTurnClick() {
    const left = Math.max(0, turnBudget() - stepsUsed);
    if (left > 0 && !endTurnCoached()) { setEndTurnAsk({ left }); return; }
    handleStopHere();
  }
  useEffect(() => {
    if (status === "finished" || status === "ended") {
      try { window.localStorage.setItem(END_TURN_COACHED_KEY, "1"); } catch (e) { /* this visit only */ }
    }
    if (status !== "playing") setEndTurnAsk(null);
  }, [status]);
  useEffect(() => { setEndTurnAsk(null); }, [currentPlayer]);
  // (Is a sheet up? Read by helpers.sheets, at the theme's mount above.)
  sheetsUpRef.current = !!(musicPanel || musicChipOpen || soundMenuAt || showInfoOverlay || showMoveLog || showReplaySheet || endTurnAsk || showVictoryPlacard);
  // A hold held to its end: the turn ends (or, the piece still on its way,
  // ends once it's there). Assigned each render, so the timer reads now.
  const holdDoneRef = useRef(null);
  holdDoneRef.current = (h) => {
    if (!h || h !== endHoldRef.current || h.done) return;
    h.done = true;
    if (h.first) { markHoldLearned(); setHoldKnown(true); }
    setEndHold(null);
    setHoldHint(null);
    try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { /* no vibration here */ }
    if (busy || anim.current) {
      const inFlight = inFlightRef.current;
      if (inFlight) pendingIntentRef.current = { pieceId: inFlight.pieceId, kind: "stop" };
    } else handleStopHere();
  };
  useEffect(() => {
    setHoldHint(null);
    if (endHoldRef.current && !endHoldRef.current.done) cancelEndHold();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPlayer, status]);
  function handleStopHere() {
    // Guards the human-facing entry point only — the AI's own orchestration
    // effect calls settleTurn directly, bypassing this, so its own
    // deliberate "stop after one step" still works during its turn.
    // busy/anim.current guard added to match handleUndoTurn right below —
    // without it, this button is visible and clickable during the SECOND
    // roll of a two-step turn (stepsUsed > 0 by then), and clicking it
    // ends the turn while that roll's own animation is still in flight,
    // before its own commit logic has had a chance to run.
    if (!selectedPiece || stepsUsed === 0 || busy || anim.current || currentPlayer === foeSide || awaitingBegin || replayingRef.current) return;
    // Settle against the piece that actually moved LAST this turn, not
    // whatever happens to be selected — under Split Movement the player may
    // have just selected a second piece without moving it yet, and
    // settleTurn's net-zero check keys off this piece's final state.
    const lastStep = pendingSteps[pendingSteps.length - 1];
    const lastMoved = (lastStep && pieces.find((p) => p.id === lastStep.pieceId)) || selectedPiece;
    settleTurn(lastMoved, pendingNotation, pendingSteps);
  }
  /* Replays a single recorded move key against `state` to get the piece
     state it landed on — used only by undo, which has nothing but the
     turn's own recorded key strings to work from (no move descriptor,
     no `.isSlide`). A Slide key is a pure translate for any piece
     shape; otherwise it's Cabeza's own translate (shape "disc") or an
     actual roll (rollBlock, which reorients w/h/z).

     Black Hole Squares: a piece can only ever be resting exactly on a
     hole square as the far end of a wormhole teleport — entering a
     hole always redirects AWAY from it (see blackHoleVerdict/
     rules.js), so `state` sitting on one here can never be a piece
     that's genuinely "at" that square. Reconstructing the near-mouth
     state at the OTHER hole first, then replaying the ordinary reverse
     transform from there, is what correctly undoes the teleport too —
     same invertibility this function already relies on for a plain
     roll/translate (see rollBlock's own comment on N/S/E/W inverting
     exactly), just anchored at the mouth the piece actually entered
     through rather than where it ended up. Only a 1x1 footprint can
     ever sit on a hole in the first place (a bigger one is blocked
     outright — see blackHoleVerdict), so that's the only case checked. */
  function nextStateAfterDir(state, key) {
    const dir = plainKeyOf(key);
    const farHole = state.w === 1 && state.h === 1
      ? BLACK_HOLES.find((b) => b.row === state.row && b.col === state.col)
      : null;
    const nearHole = farHole && BLACK_HOLES.find((b) => b !== farHole);
    const anchor = nearHole ? { ...state, row: nearHole.row, col: nearHole.col } : state;
    if (isSlideKey(dir)) {
      const [dr, dc] = STEP_DIRS[baseDirOfSlideKey(dir)];
      return { ...anchor, row: anchor.row + dr, col: anchor.col + dc };
    }
    if (isPivotKey(dir)) return pivotPiece(state, pivotTurnOfKey(dir), pivotQuartersOfKey(dir));
    if (PIECE_META[state.type].shape === "disc") {
      const [dr, dc] = STEP_DIRS[dir];
      return { ...anchor, row: anchor.row + dr, col: anchor.col + dc };
    }
    return rollBlock(anchor, dir);
  }

  /* Undoes one recorded step on the working board `stateOf` (id -> piece),
     then calls done. An ordinary roll/slide/pivot plays backwards. A trip
     through a black hole can't be played backwards (the piece would roll
     off from the far hole), so the piece jumps straight back to where it
     started; pushed pieces are put back the same way once the mover has
     rolled home. Both undo buttons use this. */
  function reverseStep(step, stateOf, done) {
    const state = stateOf.get(step.pieceId);
    if (!state) { done(); return; } // fail soft on malformed history
    const putBack = (after) => {
      if (step.shovedFrom) step.shovedFrom.forEach((q) => stateOf.set(q.id, q));
      setPieces((prev) => prev.map((p) => stateOf.get(p.id) || p));
      // Let the board rebuild the moved meshes before the next step animates.
      setTimeout(done, after);
    };
    if (step.teleports && step.from) {
      stateOf.set(step.pieceId, step.from);
      if (!((theme.woodPieces || theme.slidesGlide) && slides(step.from, step.dir))) audioRef.current.playLanding(cubeCount(step.from), contactArea(step.from));
      putBack(360);
      return;
    }
    const dir = INVERSE_DIR[step.dir];
    animateStep(state, dir, () => {
      stateOf.set(step.pieceId, step.from || nextStateAfterDir(state, dir));
      if (step.shovedFrom) putBack(80);
      else done();
    });
  }

  // (`then(board)`: called once the turn's taken back, with the board it
  // was taken back to: Why not's note on a refused push, onMove.)
  function handleUndoTurn(then = null) {
    if (!turnSnapshot || busy || anim.current || currentPlayer === foeSide || awaitingBegin || replayingRef.current) return;
    pendingIntentRef.current = null; // whatever was queued for this turn no longer applies

    const restore = () => {
      setPieces(turnSnapshot);
      setStepsUsed(0);
      setMovedPieceIds([]);
      setPendingSteps([]);
      setTurnSnapshot(null);
      setPendingNotation([]);
      setSelectedId(null);
      setHoveredId(null);
      setHoverShadow(null);
      setBusy(false);
      if (then) then(turnSnapshot);
    };

    if (pendingSteps.length === 0) {
      restore();
      return;
    }

    const t = three.current;
    setBusy(true);
    while (t.ghostGroup.children.length) t.ghostGroup.children.pop();
    setHoverShadow(null);

    /* Walk the turn backwards, inverting each recorded step ON ITS OWN
       piece — a Split Movement turn moved two pieces, so each piece's own
       moves are undone from that piece's current pose. Per-piece live state
       is tracked in `stateOf`, seeded from the board. */
    const stateOf = new Map(pieces.map((p) => [p.id, p]));

    const run = (i) => {
      if (i < 0) {
        restore();
        return;
      }
      reverseStep(pendingSteps[i], stateOf, () => run(i - 1));
    };

    run(pendingSteps.length - 1);
  }
  /* Undo move (user: "what do we have for an easy access to an undo move?
     ... I think we do need it, because sometimes a piece will have been
     moved and you don't know what it is, so you can't necessarily grab
     the piece and move it back"): the last move alone, played backwards,
     and the turn left where it stood just before it, its actions, its
     steps and the piece it was on (the turn's trail: the same record a
     move back onto an earlier board rewinds to). Mid-turn that's this
     turn's last move. Between turns it's the last move of the turn before
     (the computer's reply taken back first, as Undo turn walks back past
     it), that turn open again just short of it. A turn's only move taken
     back, it's at its start, as Undo turn leaves it. Undo turn still
     takes a whole turn. */
  function handleUndoMove() {
    if (busy || anim.current || awaitingBegin || replayingRef.current) return;
    if (!turnSnapshot) { handleUndoLastTurn({ lastMoveOnly: true }); return; }
    if (currentPlayer === foeSide) return;
    const trail = turnTrailRef.current;
    if (checkHoldRef.current) setCheckHold(null);
    if (pendingSteps.length <= 1 || trail.length !== pendingSteps.length) { handleUndoTurn(); return; }
    pendingIntentRef.current = null;
    const e = trail[trail.length - 1];
    const t = three.current;
    setBusy(true);
    while (t.ghostGroup.children.length) t.ghostGroup.children.pop();
    setHoverShadow(null);
    const stateOf = new Map(pieces.map((p) => [p.id, p]));
    reverseStep(pendingSteps[pendingSteps.length - 1], stateOf, () => {
      turnTrailRef.current = trail.slice(0, -1);
      setPieces(e.board);
      setStepsUsed(e.used);
      setMovedPieceIds(e.moved);
      setPendingSteps(e.steps);
      setPendingNotation(e.notation);
      setSelectedId(e.selected);
      setHoveredId(e.selected);
      setPointsPulse((n) => n + 1); // (the action given back, as a move back onto an earlier board does)
      setBusy(false);
    });
  }
  const undoMoveRef = useRef(null);
  undoMoveRef.current = canUndoMoveNow ? handleUndoMove : null;
  // (On a keyboard, Ctrl+Z or Cmd+Z: the same Undo move.)
  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.altKey || e.shiftKey || !(e.ctrlKey || e.metaKey) || (e.key !== "z" && e.key !== "Z")) return;
      const el = e.target;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      if (!undoMoveRef.current) return;
      e.preventDefault();
      undoMoveRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // The held turn (checkHold): ended as it stands, or taken back whole.
  function endHeldTurn() {
    const held = checkHoldRef.current;
    if (!held || busy || anim.current) return;
    setCheckHold(null);
    settleTurn(held.piece, held.notation, held.steps);
  }
  function takeBackHeldTurn() {
    if (!checkHoldRef.current || busy || anim.current) return;
    setCheckHold(null);
    handleUndoTurn();
  }
  // (The alert turned off while it holds a turn: the turn goes on over.)
  useEffect(() => { if (checkHold && !checkAlert) endHeldTurn(); });
  if (typeof window !== "undefined" && window.__EC_TEST_HOOKS__) window.__EC_TEST_CHECK_HOLD__ = () => !!checkHoldRef.current; // tests: a turn held
  // A replay's step back takes back exactly one turn, whoever played it
  // ({ fromReplay: true }); the buttons can't while a replay plays.
  function handleUndoLastTurn(opts) {
    const fromReplay = !!(opts && opts.fromReplay === true);
    // (Undo move between turns: the turn it lands on left open just short
    // of its last move, when the turn kept its trail; handleUndoMove.)
    const lastMoveOnly = !!(opts && opts.lastMoveOnly === true) && !fromReplay;
    if (turnHistory.length === 0 || busy || aiThinking || turnLocked || anim.current || awaitingBegin) return;
    if (onlineRef.current && !fromReplay) return; // (a turn sent down the line stays)
    if (replayingRef.current && !fromReplay) return;

    /* Collect the batch of entries to undo, most recent first. Against
       an AI opponent, keep walking past any entry the AI itself played
       — the point of this button is recovering from the HUMAN's own
       careless move, and landing on "it's the AI's turn again" without
       having touched the human's actual last decision wouldn't do
       that; it would just hand the human a turn they didn't ask to
       take back. Walking further back until an entry the human
       actually played is found means one click always lands at a
       point where it's genuinely the human's turn to decide again.
       Against a Human opponent (aiPlayer === null) every entry already
       satisfies this on the first check, so this reduces to a plain
       single-turn undo — there's no one to skip past. */
    const stack = [...turnHistory];
    const batch = [];
    while (stack.length > 0) {
      const entry = stack.pop();
      batch.push(entry);
      if (fromReplay || aiPlayer === null || entry.currentPlayer !== foeSide) break;
    }
    if (batch.length === 0) return;
    const target = batch[batch.length - 1]; // oldest entry in the batch — final restore target
    // Where that turn stood before its last move, for Undo move (a turn of
    // two moves or more, whose trail lines up with its steps).
    const shortOf = lastMoveOnly && target.status === "playing" && target.trail && target.steps && target.steps.length >= 2 && target.trail.length === target.steps.length
      ? target.trail[target.trail.length - 1]
      : null;

    const t = three.current;
    setBusy(true);
    setSelectedId(null);
    setHoveredId(null);
    setHoverShadow(null);
    while (t.ghostGroup.children.length) t.ghostGroup.children.pop();

    const finish = () => {
      // Undoing the winning move brings the game back to "playing" —
      // bring ambient audio/effects wind-down back with it, same as a
      // full reset (see handleReset).
      if ((windingDownRef.current || status !== "playing") && target.status === "playing") {
        windingDownRef.current = false;
        // true: unlike a brand-new game, undoing back into active play
        // has no Begin Game button ahead of it to restore volume
        // through — this caller needs the opposite default.
        audioRef.current.resetWindDown(true);
        ambientRef.current && ambientRef.current.restart();
      }
      if (shortOf) {
        // The turn open again, one move short: mid-turn, its piece chosen.
        setPieces(shortOf.board);
        setCurrentPlayer(target.currentPlayer);
        setLog(target.log);
        setStatus(target.status);
        setWinner(target.winner);
        setWinReason(target.winReason);
        setShowVictoryPlacard(false);
        setTurnSnapshot(target.pieces);
        setStepsUsed(shortOf.used);
        setMovedPieceIds(shortOf.moved);
        setPendingSteps(shortOf.steps);
        setPendingNotation(shortOf.notation);
        setSelectedId(shortOf.selected);
        setHoveredId(shortOf.selected);
        turnTrailRef.current = target.trail.slice(0, -1);
        aiDirsRef.current = null;
        setTurnHistory(stack);
        setBusy(false);
        return;
      }
      setPieces(target.pieces);
      setCurrentPlayer(target.currentPlayer);
      setLog(target.log);
      setStatus(target.status);
      setWinner(target.winner);
      setWinReason(target.winReason);
      setShowVictoryPlacard(false); // only ever auto-shown on finish, never auto-hidden
      setStepsUsed(0);
      setMovedPieceIds([]);
      setPendingSteps([]);
      setTurnSnapshot(null);
      setPendingNotation([]);
      aiDirsRef.current = null;
      setTurnHistory(stack); // whatever's left once the whole batch is removed
      setBusy(false);
    };

    /* Processes one batch entry's turn backward, then recurses to the
       next (older) one. workingPieces is threaded through explicitly,
       same reasoning as handleUndoTurn's run() above: mid-chain state
       updates exist to keep the THREE.js scene in sync via the
       "build pieces" effect, never to be read back as the source of
       truth for what happens next. */
    const processEntry = (idx, workingPieces) => {
      if (idx >= batch.length) {
        finish();
        return;
      }
      const entry = batch[idx];
      // Piece-tagged steps when the entry recorded them (a Split Movement
      // turn moved two pieces); otherwise the flat dirs on the single
      // recorded piece, so older/single-piece history still replays.
      const entrySteps =
        entry.steps && entry.steps.length
          ? entry.steps
          : (entry.dirs || []).map((d) => ({ pieceId: entry.pieceId, dir: d }));

      const animateBack = (basePieces) => {
        // Each step's inverse plays on ITS OWN piece, from that piece's
        // current pose — walked newest-first. Per-piece live state lives in
        // stateOf so two pieces' reversals don't clobber each other.
        const stateOf = new Map(basePieces.map((p) => [p.id, p]));
        // (Undo move: the turn it lands on, its last move only.)
        const upTo = shortOf && idx === batch.length - 1 ? entrySteps.length - 1 : 0;
        const runStep = (i) => {
          if (i < upTo) {
            processEntry(idx + 1, basePieces.map((p) => stateOf.get(p.id) || p));
            return;
          }
          reverseStep(entrySteps[i], stateOf, () => runStep(i - 1));
        };
        runStep(entrySteps.length - 1);
      };

      if (entry.crushedPiece) {
        /* The crushed piece's mesh was disposed the moment "build
           pieces" last ran without it — animateStep can't roll a piece
           back that has no mesh to find (see its own !parts.length
           guard, which would silently no-op). Add it back to React
           state first and let that same effect rebuild it, THEN
           animate the crushing piece's own reversal. The short delay
           is the same deferred-continuation pattern the AI
           orchestration effect already uses elsewhere in this file —
           a state update from synchronous code is reliably flushed
           and rendered before a setTimeout callback fires, so the
           rebuild is done well before this continues. */
        const withResurrected = [...workingPieces, entry.crushedPiece];
        setPieces(withResurrected);
        setTimeout(() => animateBack(withResurrected), 60);
      } else {
        animateBack(workingPieces);
      }
    };

    processEntry(0, pieces);
  }
  /* New Game (handleReset) now PERSISTS the previous game's Singularity
     setup — laws, board size, black holes, MATTER roster and the variants
     snapshot all carry into the next game instead of resetting to a vanilla
     one — so long as the ended game was Singularity-originated and the
     theme registered a replay (three.current.reapplySingularitySetup, set
     by finalizeSingularityBegin). The dedicated "Reset rules" control calls
     this with keepSingularity=false to force a clean vanilla game; a
     brand-new session (never through the sphere) has nothing to replay, so
     it starts vanilla regardless. */
  function handleReset() {
    resetGame(true);
  }
  function handleResetRules() {
    resetGame(false);
  }
  /* ABOUT's "The original El Cabeza" link: close INFO and set up a plain
     game with the basic rules only (no laws, standard board and pieces,
     no Black Holes or Missing Squares). It also announces itself as the
     window event PLAY_ORIGINAL_EVENT, so the sphere closes if it's open
     and Nova (apps/unified.jsx) switches back to the Standard theme. */
  function playOriginal() {
    // Played through a plain Audio element, not the theme's sound engine:
    // Standard's engine is silent, and in Nova this page's chassis is
    // replaced mid-cue when the theme switches back to Standard.
    if (!audioMuted && document.visibilityState === "visible") {
      try {
        const cue = originalCueRef.current || soundElement(ORIGINAL_CUE_URL);
        originalCueRef.current = null;
        cue.volume = 0.75;
        window.__EC_LAST_ORIGINAL_CUE__ = cue; // tests read this
        cue.play().catch(() => {});
      } catch (_) { /* no audio support: carry on silently */ }
    }
    setShowInfoOverlay(false);
    resetGame(false);
    window.dispatchEvent(new CustomEvent(PLAY_ORIGINAL_EVENT));
  }
  function resetGame(keepSingularity) {
    // (A set-out under way is done with: the fresh board is the setup's.)
    if (setOutRef.current) { releaseSetOutDrag(); commitSetOut(null); setSetOutAim(null); }
    const keepSingularityConfig =
      keepSingularity &&
      three.current &&
      three.current.singularityGameActive &&
      typeof three.current.reapplySingularitySetup === "function";

    // Vanilla-reset the Singularity state ONLY when not persisting it. When
    // persisting, the theme's reapplySingularitySetup (called below, in
    // place of the standard board/piece reset) re-establishes laws, board
    // size, black holes, roster, FX and the variants snapshot as they were.
    if (!keepSingularityConfig) {
      // A fresh game is never a Singularity game until proven otherwise —
      // snap the board palette/warp back to normal Futuris this same frame.
      if (three.current) {
        three.current.singularityGameActive = false;
        theme.deactivateSingularityBoardFx && theme.deactivateSingularityBoardFx(three.current);
      }
      // LAWS/black holes/variants are Singularity-game facts, not persistent
      // session settings — cleared here for a plain game (both the engine
      // module state read by rules.js/the AI worker and the chassis's own
      // React copies).
      setActiveLaws({ splitMovement: false, splitThree: false, slide: false, diagonalSlide: false, blackHoleSquares: false, cantileverPivot: false, threeActions: false, shoving: false, shoveOnRolls: true, shoveOwn: true, shoveChain: false, punto: false, holeAnyExit: false, pivotPastEdge: false, pivotStopPastEdge: false, closedCorners: false });
      setActiveBlackHoles([]);
      setBlackHoles([]);
      setActiveMissingSquares([]);
      setMissingSquares([]);
      // No captured variant snapshot: the Reset rules control (gated on
      // this) hides itself.
      setCurrentVariants(null);
    }
    // Invalidates both views' cached fit baselines — see the refs' own
    // comment. The NEXT Begin Game press (captureViewBaselines) recaptures
    // both fresh against whatever the window measures at that moment,
    // rather than this new game silently inheriting the previous one's.
    currentPlayerViewRadiusRef.current = null;
    topDownViewRadiusRef.current = null;
    // Undo a previous win's audio/visual wind-down, if any, so a new
    // game gets the ambient effects back rather than staying
    // permanently silent and static for the rest of the session.
    // "sfxOnly" restores one-off UI cues (dock open/close etc.)
    // immediately on the new setup screen, matching a fresh page load,
    // while keeping the ambient bed itself silent until Begin Game is
    // pressed again — see resetWindDown's own comment.
    if (windingDownRef.current) {
      windingDownRef.current = false;
      audioRef.current.resetWindDown("sfxOnly");
      ambientRef.current && ambientRef.current.restart();
    }
    /* If a roll or slide is mid-flight, force it to a clean stop before
       anything else. Without this: anim.current stays set through the
       setPieces call below, so the "build pieces" effect's own guard
       (mid-animation the moving mesh is live) skips its rebuild — but
       the interrupted animation is still running and will still reach
       its own completion callback moments later, which then calls
       commitRef.current using piece/move references captured back when
       THIS move began, before the reset. That splices one leftover
       piece, at a stale position, into what should have been a clean
       fresh board — not merely a visual gap, but New Game silently not
       actually resetting everything it claims to. Tearing the carrier
       down directly here (rather than just blocking the click) is what
       keeps New Game working as an immediate escape hatch regardless of
       what's happening on the board the instant it's pressed. */
    if (anim.current) {
      const t = three.current;
      const carrier = anim.current.pivot || anim.current.carrier;
      if (carrier && t.boardGroup) {
        carrier.children.forEach((c) => {
          c.geometry && c.geometry.dispose();
          c.material && c.material.dispose();
        });
        t.boardGroup.remove(carrier);
      }
      anim.current = null;
    }
    // Nothing's mid-step in a fresh game: a step torn down above never
    // reaches its commit, which is what would have cleared this (left set,
    // no piece could move again; a replay started then waited forever).
    setBusy(false);
    stepInFlightRef.current = false;
    if (keepSingularityConfig) {
      // Persist the Singularity setup: replay the exact laws/board/roster/
      // holes/variants/FX the ended game used (re-deriving a fresh, possibly
      // re-randomized opening). This stands in for the vanilla board resize
      // + createInitialPieces below.
      three.current.reapplySingularitySetup();
    } else {
      // Restore the board to the size the app booted at, so a resized
      // Singularity game doesn't leave every later game stuck at that size.
      // A no-op whenever the board is already that size, i.e. for every
      // normal game. Done before createInitialPieces so the fresh standard
      // layout is placed at the restored size.
      applyBoardResize(bootBoardRef.current.rows, bootBoardRef.current.cols);
      setPieces(createInitialPieces());
    }
    setCurrentPlayer(humanStartSide); // same opening side selecting an opponent pre-game already leaves in place
    setSelectedId(null);
    setHoveredId(null);
    setHoverShadow(null);
    setStepsUsed(0);
    setMovedPieceIds([]);
    setPendingSteps([]);
    setTurnSnapshot(null);
    setPendingNotation([]);
    setTurnHistory([]);
    setLog([]);
    setStatus("playing");
    setPointsFinal(null); // a new game: the old counter has nothing to say about it
    setWinner(null);
    setWinReason("");
    setShowVictoryPlacard(false);
    setLogCopied(false);
    setLogCopyFailed(false);
    setShowMoveLog(false);
    setReplay(null); // a new game ends a replay (Watch a replay sets one up after this)
    aiDirsRef.current = null;
    aiCabezaStreakRef.current = 0;
    aiPieceStreaksRef.current = {};
    aiPlacesRef.current = [];
    setAiThinking(false);
    // Opponent (Human / AI side) and AI difficulty carry over into every
    // new game, whichever reset path got here. The dock shows the
    // Back+Difficulty view for a kept AI opponent, the picker for Human.
    setShowOpponentPicker(aiPlayer === null && !onlineRef.current);
    // (Online, a new game: back to waiting for Begin.)
    setOnline((o) => (o && o.status === "playing" ? { ...o, status: "waiting" } : o));
    setGameArmed(false); // every fresh game — Human included — now waits on Begin Game
    resetTransitionUntilRef.current = performance.now() + RESET_TRANSITION_MS;
    // Faces the side about to move first, at the SAME oblique pitch
    // the setup screen always starts at (cam's own initial phi:0.86)
    // — NOT topDownView's near-vertical 0.012. This now goes back to
    // awaitingBegin's own pre-game framing effect (see it below,
    // watching [awaitingBegin]) to fit the radius/vertical centering
    // once the DOM has settled, the exact same path the very first
    // page load takes. Using topDownView here left phi at 0.012, which
    // that effect's bisection then (mis)used as if it were the normal
    // setup pitch, computing the fit for entirely the wrong camera
    // angle — this is what read as the board suddenly zooming in far
    // too close right after New Game.
    cam.current.theta = humanStartSide === "dark" ? Math.PI : 0;
    cam.current.phi = VIEW_PHI;
    snapToCenter();
  }

  /* Every New Game button (dock row, Move Log popup, Victory placard)
     routes through this instead of calling handleReset directly. A real
     win (status "finished", a winner) off a Singularity-originated game
     (currentVariants set — see finalizeSingularityBegin) asks RETAIN vs
     RECONFIGURE instead of silently persisting the rules; a manual end
     (status "ended", no winner) or a plain game keeps the old one-click
     behavior, since there's nothing to choose between. Reachable while
     the placard is still open (its own New Game button), so this closes
     it explicitly rather than leaving it stacked underneath the dialog —
     the same "close the one overlay before opening the next" pattern the
     placard's own Move Log button already uses. */
  function handleNewGameClick() {
    // Online: the host starts the next game; a guest whose host has left
    // is on their own again.
    if (online && online.role === "guest" && online.status !== "gone") return;
    if (online && online.status === "gone") leaveOnline();
    const t = three.current;
    const eligible =
      status === "finished" &&
      winner &&
      currentVariants &&
      t &&
      t.singularityGameActive &&
      typeof t.reconfigureSingularitySetup === "function";
    if (eligible) {
      setShowVictoryPlacard(false);
      lastPostGameOverlayRef.current = "choice";
      setShowNewGameChoice(true);
    } else {
      // (Where the world asks for it, straight on into the next game:
      // beginNextRef. Not online, where the host's Begin starts both.)
      const amb = ambientRef.current;
      if (!onlineRef.current && amb && amb.newGameBegins && amb.newGameBegins()) beginNextRef.current = true;
      handleReset();
    }
  }
  function handleRetainSettings() {
    setShowNewGameChoice(false);
    // The same game again: begun at once, not back at the setup
    // (beginNextRef; online, the host's Begin as ever).
    if (!onlineRef.current) beginNextRef.current = true;
    handleReset();
  }
  /* Vanilla-resets back to pre-game setup (same path "Reset rules"
     takes), then hands off to the theme's own reconfigureSingularitySetup
     — set on three.current by finalizeSingularityBegin alongside
     reapplySingularitySetup, closed over the real, structured selections
     of the game that just ended (not buildVariantsSnapshot's lossy
     display strings) — which jumps straight to the sphere UI
     pre-populated with them. Both calls are synchronous imperative
     three.js/bridge-object work, so there's no need to wait for
     resetGame's own React state updates to have committed first. */
  function handleReconfigureSettings() {
    setShowNewGameChoice(false);
    resetGame(false);
    const t = three.current;
    if (t && typeof t.reconfigureSingularitySetup === "function") t.reconfigureSingularitySetup();
  }

  /* Plain-text export of the move log, for copying out of the game
     entirely — e.g. pasting a completed game elsewhere for analysis.
     Reuses pairLog exactly as the display table does, so the exported
     text and what's on screen can never drift apart into two separate
     formats. One line per turn, minimal punctuation, for a person
     reading it; then, last, the game's replay code (engine/replay.js),
     which Watch a replay reads back exactly (the lines alone only say
     which kind of piece moved, not which one, nor the setup). Last so a
     code a chat app wraps over lines still reads to the end. */
  // The Move Log's column order: whoever opened this game first (the log's
  // first entry), or before any move, the side set to start.
  const logOpener = log.length ? log[0].player : humanStartSide;
  const logSides = logOpener === "light" ? ["light", "dark"] : ["dark", "light"];

  function handleCopyLog() {
    const rows = pairLog(log);
    const cell = (e) => `${e.notation}${e.mark ? " " + e.mark : ""}`;
    const name = sideName;
    // Whoever opened goes first on every line; a round the game ended in
    // the middle of just stops after the last move made.
    const lines = rows.map((row) => {
      const [a, b] = row.opener === "light" ? ["light", "dark"] : ["dark", "light"];
      const first = row[a] ? `${name(a)}: ${cell(row[a])}` : `${name(a)}: \u2014`;
      return row[b] ? `${row.n}. ${first} | ${name(b)}: ${cell(row[b])}` : `${row.n}. ${first}`;
    });
    const summary =
      status === "finished" && winner
        ? // (Yours: which side you were, the moves below going by sides.)
          (youResult ? t(youResult === "win" ? "Result: you win, as {side}" : "Result: you lose, as {side}", { side: sideName(youSide) }) : t("Result: {side} wins", { side: sideName(winner) }))
          + (winReason ? " \u2014 " + tr(winReason) : "") + (winFoeNote ? ", " + winFoeNote[0].toLowerCase() + winFoeNote.slice(1) : "")
        : status === "ended"
        ? t("Game ended manually, no winner")
        : "";
    const code = encodeReplay(gameRecord({ turnHistory, pieces: turnSnapshot || pieces, currentPlayer, status, winner }));
    const text = [summary, "", ...lines, "", `${t("Replay code (paste the whole log into Watch a replay):")} ${code}`].join("\n");
    if (typeof window !== "undefined" && window.__EC_TEST_HOOKS__) window.__EC_TEST_COPIED__ = text; // tests: what was copied

    function announce(ok) {
      if (ok) {
        setLogCopied(true);
      } else {
        setLogCopyFailed(true);
        setTimeout(() => setLogCopyFailed(false), 2500);
      }
    }

    /* execCommand("copy") fallback. Deprecated, but deliberately kept:
       it works by selecting real DOM text and asking the browser to
       copy the current selection, which generally only needs a user
       gesture — it doesn't depend on the clipboard-write permissions
       policy the modern async API requires, which is exactly the grant
       a sandboxed embed (this artifact's own iframe) may not have. */
    function fallbackCopy() {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        ta.style.top = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        return ok;
      } catch (e) {
        return false;
      }
    }

    /* The actual bug that made this button do nothing: navigator.clipboard
       can be undefined entirely in a sandboxed iframe (which is how this
       artifact runs) if clipboard-write isn't granted by the host's
       permissions policy — not merely reject, but be missing outright.
       Accessing .writeText on undefined throws SYNCHRONOUSLY, before any
       Promise exists, so a .catch() on the end of the chain never runs;
       the throw happens before that chain is even built. This whole
       attempt needs its own try/catch to see that failure at all, which
       the previous version didn't have. */
    try {
      navigator.clipboard.writeText(text).then(
        () => announce(true),
        () => announce(fallbackCopy())
      );
    } catch (e) {
      announce(fallbackCopy());
    }
  }

  /* --------------------------------------------- replay a game */
  /* Watch a replay (user: "a way to take a copied move log and have it
     replay a game"; its words say watch since the user's "Switch to
     watch", Replay having read as playing it again): a sheet takes a
     pasted move log, says what it reads (how many turns, the result, the
     rules), and Watch sets up the game's own start and plays it through
     on the board, both sides, with play/pause, a turn at a time, a turn
     back, speed, and stop.
     engine/replay.js reads the log and checks every move against the
     rules before anything moves. */
  function openReplaySheet() {
    setShowMoveLog(false);
    setShowVictoryPlacard(false);
    setShowReplaySheet(true);
  }
  function closeReplaySheet() {
    setShowReplaySheet(false);
  }
  function openSavesSheet() {
    setShowMoveLog(false);
    setShowVictoryPlacard(false);
    setShowReplaySheet(false);
    const note = takeRestoreNote();
    if (note) setSavesNote({ text: note, kind: /Couldn/.test(note) ? "err" : "ok" });
    setShowSavesSheet(true);
  }
  function closeSavesSheet() { setShowSavesSheet(false); }
  useEffect(() => {
    if (!showSavesSheet || typeof window === "undefined") return undefined;
    const onKey = (e) => { if (e.key === "Escape") setShowSavesSheet(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showSavesSheet]);
  // (The restore a link asked for failed, or landed: its word, when the
  // sheet's not open to take it.)
  useEffect(() => {
    const note = takeRestoreNote();
    if (note) setSavesNote({ text: note, kind: /Couldn/.test(note) ? "err" : "ok" });
  }, []);
  const savesVersion = APP_VERSION;
  function savesDownload() {
    try {
      const name = downloadSave(collectSave({ version: savesVersion }));
      setSavesNote({ text: t("Saved as {name}.", { name }), kind: "ok" });
    } catch (e) { setSavesNote({ text: e.message, kind: "err" }); }
  }
  function savesPickFile() { if (savesFileRef.current) { savesFileRef.current.value = ""; savesFileRef.current.click(); } }
  function savesLoadFile(file) {
    setSavesNote({ text: "Reading\u2026", kind: "busy" });
    readSaveFile(file).then((save) => {
      const n = applySave(save);
      setSavesNote({ text: t(n === 1 ? "Loaded {n} thing. Starting over on it…" : "Loaded {n} things. Starting over on it…", { n }), kind: "ok" });
      setTimeout(() => window.location.reload(), 600);
    }).catch((e) => setSavesNote({ text: e.message, kind: "err" }));
  }
  function savesCloudSave() {
    setSavesNote({ text: "Saving to the cloud\u2026", kind: "busy" });
    cloudSave(collectSave({ version: savesVersion })).then(({ code, updated }) => {
      setCloudCode(code);
      setSavesNote({ text: `${updated ? "Updated" : "Saved as"} ${code}.`, kind: "ok" });
    }).catch((e) => setSavesNote({ text: e.message, kind: "err" }));
  }
  function savesCloudRestore() {
    const code = normalizeCode(savesCodeText);
    if (!code) { setSavesNote({ text: "A code is eight letters, like ABCD-EFGH.", kind: "err" }); return; }
    setSavesNote({ text: t("Fetching {code}…", { code }), kind: "busy" });
    cloudFetch(code).then(({ save }) => {
      const n = applySave(save);
      setSavesNote({ text: t(n === 1 ? "Restored {n} thing from {code}. Starting over on it…" : "Restored {n} things from {code}. Starting over on it…", { n, code }), kind: "ok" });
      setTimeout(() => window.location.reload(), 600);
    }).catch((e) => setSavesNote({ text: e.message, kind: "err" }));
  }
  function savesCopy(text, what) {
    const done = () => setSavesNote({ text: t("{what} copied.", { what }), kind: "ok" });
    const fail = () => setSavesNote({ text: t("Couldn't copy; it's {code}", { code: text }), kind: "err" });
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fail);
      else fail();
    } catch (e) { fail(); }
  }
  // (Escape puts it away too.)
  useEffect(() => {
    if (!showReplaySheet || typeof window === "undefined") return undefined;
    const onKey = (e) => { if (e.key === "Escape") setShowReplaySheet(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showReplaySheet]);
  // A log names its sides as the world it was copied in did: this one's
  // names first, then every world's.
  const replayNames = React.useMemo(() => [SIDE_NAMES, ...Object.values(WORLD_SIDE_NAMES), DEFAULT_SIDE_NAMES], [SIDE_NAMES]);
  // What a pasted log, or the last game's kept code, holds: read, and
  // played through the rules first.
  const readReplay = (text) => {
    if (!text) return null;
    const rec = readPastedLog(text, replayNames);
    if (!rec || !rec.turns || !rec.turns.length) return { error: (rec && rec.error) || "No moves found. Paste a move log copied with Copy Move Log." };
    const res = checkReplay(rec);
    const total = res.ok ? res.turns : res.valid;
    const problem = !res.ok
      ? t("Turn {n} doesn't fit the rules ({why}).", { n: res.bad + 1, why: res.say ? t(...res.say) : res.error })
      : rec.error
        ? rec.error
        : null;
    if (!total) return { error: problem || "No moves found." };
    return { rec, total, problem, legacy: !!rec.legacy, codeDamaged: !!rec.codeDamaged, final: res.final };
  };
  const replayReading = React.useMemo(() => readReplay(replayText.trim()), [replayText, replayNames]);
  /* The last game finished on this device (chassis/last-game.js; user:
     "When a game ends and you pull this screen up, there should be a
     button there to say replay, game just played, or most recent game
     ..."; picked: a LAST GAME card at the top of the sheet, its button
     "Watch a replay of the last game", a line saying how it went). Read
     each time the sheet opens;
     a code that no longer reads at all shows no card. */
  const lastGameNow = React.useMemo(() => (showReplaySheet ? lastGame() : null), [showReplaySheet]);
  const lastReading = React.useMemo(() => (lastGameNow ? readReplay(lastGameNow.code) : null), [lastGameNow, replayNames]);
  const lastCard = lastGameNow && lastReading && !lastReading.error ? { game: lastGameNow, reading: lastReading } : null;
  const lastGameLine = (g) => [
    g.you ? t(g.you === "win" ? "You won" : "You lost") : t("{side} won", { side: sideName(g.winner) }),
    tr(g.why === "crush" ? "Cabeza crushed" : "Cabeza reached the far edge"),
    t(g.turns === 1 ? "{n} turn" : "{n} turns", { n: g.turns }),
  ].join(" \u00b7 ");
  const lastAgo = lastCard ? endedAgo(lastCard.game.at, language()) : null;
  /* A game won or lost here is kept as the last game, as it ends: not a
     replay playing out (a pasted game isn't yours, nor is the last one
     shown again), nor one ended by hand (End game: "ended"), nor one left
     for a New Game (never finished). The same game coming back finished
     (carried into another world) keeps its first time. */
  const lastStatusRef = useRef(status);
  useEffect(() => {
    const was = lastStatusRef.current;
    lastStatusRef.current = status;
    if (was === "finished" || status !== "finished" || !winner || replay || !turnHistory.length) return;
    let code;
    try {
      code = encodeReplay(gameRecord({ turnHistory, pieces: turnSnapshot || pieces, currentPlayer, status, winner }));
    } catch (e) { return; }
    const kept = lastGame();
    if (kept && kept.code === code) return;
    keepLastGame({ code, winner, why: winReason === "Cabeza crushed" ? "crush" : "goal", you: youResult, turns: turnHistory.length, at: Date.now() });
  }, [status]);
  // The rules a replayed game was played under, as a custom game's own
  // snapshot (the New Game card's line, Plain rules).
  function replayVariants(rec) {
    const groups = [];
    // (Cantilever pivot with the board's edge set to swing or stop past it
    // says so.)
    const laws = RULE_LAWS.filter((l) => rec.laws[l.key]).map((l) => (l.key === "cantileverPivot" && rec.laws.pivotStopPastEdge ? t("{law} (stops past the edge)", { law: l.name }) : l.key === "cantileverPivot" && rec.laws.pivotPastEdge ? t("{law} (swings past the edge)", { law: l.name }) : l.name));
    if (laws.length) groups.push({ key: "laws", label: "LAWS", items: laws, keys: RULE_LAWS.filter((l) => rec.laws[l.key]).map((l) => l.key) });
    const topo = [];
    if (rec.rows !== bootBoardRef.current.rows || rec.cols !== bootBoardRef.current.cols) topo.push(t("{cols} × {rows} board", { cols: rec.cols, rows: rec.rows }));
    if (rec.missing.length) topo.push(t(rec.missing.length === 2 ? "Missing squares ({n} pair)" : "Missing squares ({n} pairs)", { n: rec.missing.length / 2 }));
    // (With the board, as the menus set it; two sets say so.)
    if (rec.laws.blackHoleSquares) topo.push((rec.holes || []).length > 2 ? t(rec.laws.holeAnyExit ? "{law} (2 sets, exit from any other singularity)" : "{law} (2 sets)", { law: HOLES_LAW.name }) : HOLES_LAW.name);
    if (topo.length) groups.push({ key: "topologies", label: "TOPOLOGY", items: topo });
    return groups.length ? groups : null;
  }
  // What the sheet says the log holds.
  function replaySummary(r) {
    const turns = t(r.total === 1 ? "{n} turn" : "{n} turns", { n: r.total });
    const won = r.final && r.final.won;
    const result = won ? t("{side} wins ({why})", { side: sideName(won.winner), why: tr(won.why).toLowerCase() }) : t("not finished");
    const rules = replayVariants(r.rec);
    const ruleText = rules ? rules.map((g) => g.items.join(", ")).join(" · ") : "standard rules";
    return `${turns} · ${result} · ${ruleText}`;
  }

  function startReplay(reading) {
    if (!reading || !reading.total) return;
    const { rec } = reading;
    setShowReplaySheet(false);
    closeMoveLog();
    setShowVictoryPlacard(false);
    setShowNewGameChoice(false);
    // A plain new game first (its board, laws and holes undone, any move
    // in flight stopped), then this game's own setup over it.
    resetGame(false);
    applyBoardResize(rec.rows, rec.cols);
    setActiveLaws({ ...VANILLA_LAWS, ...rec.laws });
    setActiveBlackHoles(rec.holes);
    setBlackHoles(rec.holes);
    setActiveMissingSquares(rec.missing);
    setMissingSquares(rec.missing);
    setPieces(rec.start.map((p) => ({ ...p })));
    setCurrentPlayer(rec.opener);
    setCurrentVariants(replayVariants(rec));
    cam.current.theta = rec.opener === "dark" ? Math.PI : 0;
    setReplay({ rec, total: reading.total, phase: "setup", playing: true, speed: 1, untilTurn: null, stopAt: null });
  }
  if (typeof window !== "undefined" && window.__EC_TEST_HOOKS__) {
    // tests: replay a pasted text straight away, and read where it's got to.
    window.__EC_TEST_REPLAY__ = (text, speed = 1) => {
      const r = readPastedLog(text, replayNames);
      if (!r || !r.turns || !r.turns.length) return false;
      const res = checkReplay(r);
      startReplay({ rec: r, total: res.ok ? res.turns : res.valid });
      if (speed !== 1) setTimeout(() => setReplay((x) => (x ? { ...x, speed } : x)), 0);
      return true;
    };
    window.__EC_TEST_REPLAY_STATE__ = replay ? { phase: replay.phase, playing: replay.playing, speed: replay.speed, total: replay.total, turn: turnHistory.length } : null;
  }

  // Set up: once the fresh board is down, Begin Game, as its button would.
  useEffect(() => {
    if (!replay || replay.phase !== "setup" || !awaitingBegin) return undefined;
    const timer = setTimeout(() => {
      triggerBeginGameRef.current && triggerBeginGameRef.current();
      setReplay((r) => (r && r.phase === "setup" ? { ...r, phase: "play" } : r));
    }, 450);
    return () => clearTimeout(timer);
  }, [replay, awaitingBegin]);

  /* Plays it: each time the board is still (no step in flight), the next
     thing the record says, after a pause a person can follow. A turn's
     piece is picked up (selected) first, then moved; a Split Movement
     turn hands the points to its next piece the way a tap on it does; a
     turn that's still open after its last step ended on Stop here. A
     move the board won't make (it shouldn't: the record was checked)
     stops the replay there. */
  const REPLAY_TURN_MS = 650, REPLAY_PICK_MS = 380, REPLAY_STEP_MS = 320;
  useEffect(() => {
    const r = replay;
    if (!r || r.phase !== "play" || awaitingBegin || busy || anim.current) return undefined;
    const turn = turnHistory.length;
    const between = stepsUsed === 0 && pendingSteps.length === 0;
    if (r.stopAt !== null && turn >= r.stopAt && between) { setReplay(null); return undefined; }
    if (status !== "playing" || (turn >= r.total && between)) {
      setReplay({ ...r, phase: "done", playing: false, untilTurn: null });
      return undefined;
    }
    if (!(r.playing || (r.untilTurn !== null && turn < r.untilTurn) || r.stopAt !== null)) return undefined;
    const speed = r.speed || 1;
    const later = (fn, ms) => { const t = setTimeout(fn, ms / speed); return () => clearTimeout(t); };
    const steps = r.rec.turns[turn] || [];
    const at = pendingSteps.length;
    if (at >= steps.length) {
      const last = pendingSteps[pendingSteps.length - 1];
      return later(() => {
        const piece = last && pieces.find((p) => p.id === last.pieceId);
        if (piece) settleTurn(piece, pendingNotation, pendingSteps);
      }, REPLAY_STEP_MS);
    }
    const step = steps[at];
    const piece = pieces.find((p) => p.id === step.pieceId);
    // (Points left: the turn's so far, whichever piece spent them, as a
    // Split Movement hand-over carries them to the next piece.)
    if (!piece || piece.owner !== currentPlayer || !legalMovesFor(pieces, piece, maxStepsFor(piece.type) - stepsUsed)[step.dir]) {
      setReplay({ ...r, phase: "done", playing: false, untilTurn: null, error: t("Turn {n} couldn't be played here.", { n: turn + 1 }) });
      return undefined;
    }
    if (selectedId !== piece.id) {
      return later(() => { setSelectedId(piece.id); setHoveredId(piece.id); }, at === 0 ? REPLAY_TURN_MS : REPLAY_STEP_MS);
    }
    return later(() => beginMoveRef.current && beginMoveRef.current(piece, step.dir), at === 0 ? REPLAY_PICK_MS : REPLAY_STEP_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replay, awaitingBegin, busy, turnHistory, status, stepsUsed, pendingSteps, pendingNotation, pieces, currentPlayer, selectedId]);

  // The bar's controls. Between turns, or mid-turn: a pause stops after
  // the step in flight; a turn back waits for the board to be still.
  const replayMidTurn = stepsUsed > 0 || pendingSteps.length > 0;
  function replayTogglePlay() {
    setReplay((r) => (r && r.phase === "play" ? { ...r, playing: !r.playing, untilTurn: null } : r));
  }
  function replayStepTurn() {
    setReplay((r) => (r && r.phase === "play" ? { ...r, playing: false, untilTurn: turnHistory.length + 1 } : r));
  }
  function replayBack() {
    if (!replay || busy || anim.current || replayMidTurn || turnHistory.length === 0) return;
    setReplay((r) => (r ? { ...r, phase: "play", playing: false, untilTurn: null, error: null } : r));
    handleUndoLastTurn({ fromReplay: true });
  }
  function replaySpeed(speed) {
    setReplay((r) => (r ? { ...r, speed } : r));
    setReplaySpeedMenu(false);
  }
  useEffect(() => {
    if (!replaySpeedMenu) return undefined;
    const away = (e) => { if (!(e.target && e.target.closest && e.target.closest('[data-testid="replay-speed-menu"], [data-testid="replay-speed"]'))) setReplaySpeedMenu(false); };
    const esc = (e) => { if (e.key === "Escape") setReplaySpeedMenu(false); };
    document.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away, true); window.removeEventListener("keydown", esc); };
  }, [replaySpeedMenu]);
  useEffect(() => { if (!replay) setReplaySpeedMenu(false); }, [replay]);
  // Where the bar ends goes up on the page as --ec-replay-clear, for a
  // world's own things at the top to keep under it (the City's clock, the
  // store's price tag: top: max(their own, var(--ec-replay-clear, 0px))).
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!replay) { setCornerBelow(null); root.style.removeProperty("--ec-replay-clear"); return undefined; }
    const fit = () => {
      const bar = replayBarRef.current, tab = document.querySelector('[data-testid="corner-menu-tab"]');
      if (!bar) { setCornerBelow(null); return; }
      const b = bar.getBoundingClientRect(), clear = Math.round(b.bottom + 8);
      root.style.setProperty("--ec-replay-clear", `${clear}px`);
      if (!tab) { setCornerBelow(null); return; }
      const t = tab.getBoundingClientRect();
      // (Side by side, as on a wide screen, it stays where it is.)
      setCornerBelow(t.left < b.right && t.right > b.left ? clear : null);
    };
    fit();
    const raf = requestAnimationFrame(fit);
    window.addEventListener("resize", fit);
    const ro = typeof ResizeObserver !== "undefined" && replayBarRef.current ? new ResizeObserver(fit) : null;
    if (ro) ro.observe(replayBarRef.current);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", fit); if (ro) ro.disconnect(); root.style.removeProperty("--ec-replay-clear"); };
  }, [!!replay, !!cornerMenu]);
  // Stop: the game stays where it's got to, to play on from (a turn under
  // way is played out first: a turn can't be left half the record's).
  function replayStop() {
    if (!replay) return;
    if (replay.phase === "play" && (replayMidTurn || busy || anim.current)) {
      setReplay((r) => (r ? { ...r, playing: false, untilTurn: null, stopAt: turnHistory.length + 1 } : r));
      return;
    }
    setReplay(null);
  }

  /* Distinct from handleReset on purpose: this stops the game — no
     further moves, matching the same isPlaying gate every other
     interaction guard already checks — WITHOUT wiping pieces, the
     move log, or the opponent/difficulty settings. The board stays
     exactly as it stood, and status:"ended" is what brings the
     Opponent row and Record section back (see declutter, which keys
     off isPlaying and doesn't care which non-"playing" state this is)
     so the game just played is still there to review. Only actually
     pressing Reset Game (handleReset, unchanged) clears any of that.
     Guarded the same way Stop Here / Undo Turn already are — a click
     mid-animation is simply ignored rather than freezing a half-rolled
     piece. */
  function handleEndActiveGame() {
    if (!isPlaying || busy || anim.current) return;
    // Manually ending the game winds everything down just like a win
    // does (see the two windingDownRef sites in commitRef.current).
    windingDownRef.current = true;
    // Plays the reverse of Begin Game's power-on chime, immediately —
    // same as the power-on chime does on the way in — then rides the
    // fade-out below along with everything else.
    audioRef.current.playPowerOff();
    audioRef.current.beginFadeOut(2);
    setSelectedId(null);
    setHoveredId(null);
    setHoverShadow(null);
    setStepsUsed(0);
    setMovedPieceIds([]);
    setPendingSteps([]);
    setTurnSnapshot(null);
    setPendingNotation([]);
    // A pending AI "thinking" timer gets cleared automatically once
    // isPlaying flips (its own effect's cleanup handles that — see the
    // orchestration effect), but the timer never gets to run its own
    // setAiThinking(false) when that happens, so it's cleared here
    // explicitly to avoid a stuck "(AI) thinking…" status.
    setAiThinking(false);
    aiDirsRef.current = null;
    setPointsFinal({ player: currentPlayer, left: Math.max(0, turnBudget() - stepsUsed) });
    setStatus("ended");
  }

  const statusText = status === "finished"
    ? youResult ? t(youResult === "win" ? "You win · {why}" : "You lose · {why}", { why: winReason }) : t("{side} wins · {why}", { side: sideName(winner), why: winReason })
    : status === "ended"
    ? t("Game ended")
    : aiThinking
    ? t("{side} (AI) thinking…", { side: sideName(currentPlayer) })
    : online && isPlaying && online.status !== "gone" && !online.peer
    ? t("The other player is reconnecting…")
    : online && isPlaying && currentPlayer === online.theirSide
    ? t("{side} (online) to move…", { side: sideName(currentPlayer) })
    : activePiece && activePiece.owner === currentPlayer
    ? t(activePiece.type === "cabeza"
        ? stepsRemaining === 1 ? "{piece} · {n} step left" : "{piece} · {n} steps left"
        : stepsRemaining === 1 ? "{piece} · {n} roll left" : "{piece} · {n} rolls left", { piece: PIECE_META[activePiece.type].name, n: stepsRemaining })
    : t("{side} to move", { side: sideName(currentPlayer) });

  // One consistent property set across all three dockView values (no
  // switching between left/right or adding/removing properties) is
  // what lets every transition between them — piece <-> panel via
  // opacity/scale, piece <-> corner via left/bottom/size — actually
  // animate instead of snapping.
  // (The menu lab's fans bring the corner piece out to where it waits
  // before a game (dockShift.centre), or raise it in its corner.)
  // (Put aside, dockAside: in the corner whatever the view.)
  const dockPieceIsCorner = (dockView === "corner" || (dockAside && dockView === "piece")) && !(dockShift && dockShift.centre);
  const dockPieceRaised = !!(dockShift && dockShift.raise);
  /* The light it calls in (dockCall): its world's light for the side the
     piece shows (theme.worldLight, points-glow.js: the den's firelight,
     Futuris's own glows; else the side's Actions dots, else its accent),
     the side as the piece's mesh effect picks it.
     A light that hardly shows on the page (white on Swiss Design's
     white): then the world's other light, if it shows better (Swiss
     Design's red). A theme may name its own (theme.dockCallGlow:
     Parrish's ash, candlelight on its painting). */
  const dockShownSide = dockTurnSide || (aiPlayer !== null ? (aiPlayer === "dark" ? "light" : "dark") : dockSessionColor);
  const glowFor = (side) => yoursOrTheirs(side) || (theme.worldLight && theme.worldLight[side]) || pointsGlowOf(side) || (side === "dark" ? COLORS.accentDark : COLORS.accentLight) || (side === "dark" ? COLORS.bodyDark : COLORS.bodyLight);
  let dockGlow = theme.dockCallGlow || glowFor(dockShownSide);
  if (!theme.dockCallGlow) {
    const own = glowShows(dockGlow, COLORS.pageBg), other = glowFor(dockShownSide === "dark" ? "light" : "dark"), alt = glowShows(other, COLORS.pageBg);
    if (own !== null && alt !== null && own < 3 && alt > own) dockGlow = other;
  }
  const dockPieceStyle = {
    position: "fixed",
    // Corner offset scales with the piece's own size below (same ~1.18x
    // ratio kept at every size change) so it sits the same visual
    // distance in from the edge relative to its own footprint. Went
    // 118 -> 59 (halved) then, per feedback that read as "way too
    // small," back up to 177 (300% of that halved size — 50*3=150,
    // 150*1.18=177).
    // (Then 12px further right and 10 lower, user: "slightly more toward
    // the bottom right corner"; then right into it, user: "move it further
    // into the corner on all": the box's empty margin, round the piece,
    // past the edges, so the piece itself sits in the corner.)
    // (On a computer's screen all 1.75x, dockCornerK: 210x186 at
    // calc(100% - 189px), -18px.)
    left: dockPieceIsCorner ? `calc(100% - ${Math.round(108 * dockCornerK)}px)` : "50%",
    // Piece-view (pre-game) bottom lowered from 20 -> 8 per feedback that
    // it sat slightly too high; corner (post-game watermark) is unrelated
    // and keeps its own value. Corner size went 100x88 -> 50x44 (halved)
    // -> 150x132 (300% of the halved size) per feedback that the halved
    // size read as "way too small" — then cut 20% (150x132 * 0.8 =
    // 120x105.6) per feedback that the corner badge had grown too large
    // again. left's offset scales with it (~1.18x ratio kept at every
    // size change, see comment below) — 120 * 1.18 = 141.6, rounded.
    bottom: dockPieceIsCorner ? -Math.round(10 * dockCornerK) : 8, // (the corner was 18, then 8; now past the edge, see left)
    // On a narrow phone the pre-game piece narrows so its canvas stays
    // clear of the How to play button in the lower left (which ends
    // 87px in); the piece itself is centred and still fits.
    width: dockPieceIsCorner ? Math.round(120 * dockCornerK) : "min(260px, calc(100vw - 184px))",
    height: dockPieceIsCorner ? Math.round(106 * dockCornerK) : 220,
    // (Moved by the menu lab while its menu's out: dockShift.)
    transform: dockPieceIsCorner ? "translateX(0) scale(1)"
      : dockShift ? `translate(calc(-50% + ${dockShift.x || 0}px), ${dockShift.y || 0}px) scale(${dockShift.scale || 1})`
      : "translateX(-50%) scale(1)",
    // (theme.dockCornerOpacity: the den's dark room lost it at 0.35, user.
    // At full strength while it calls after a game: dockCall above.)
    opacity: dockView === "panel" ? 0 : dockPieceIsCorner && !dockCall && !dockPieceRaised ? (theme.dockCornerOpacity != null ? theme.dockCornerOpacity : 0.35) : 1,
    pointerEvents: dockView === "panel" || dockAside ? "none" : "auto",
    zIndex: dockPieceIsCorner && !dockPieceRaised ? 2 : 15,
    /* Position/size cut from 900ms linear-feeling ease to a shorter,
       snappier curve with a touch of overshoot — per feedback that the
       move into the corner read as "almost zero animation." A slower
       symmetric ease and a same-duration opacity fade running at the
       same time were masking each other: the piece was shrinking AND
       fading out over the exact span it was also supposed to visibly
       slide across the screen, so the fade ate the one cue that would
       have read as motion. Keyed on the DESTINATION being "corner"
       specifically (not on dockView, which would misfire for
       corner->panel — that transition needs the position move too, not
       just an opacity fade): arriving at the corner delays opacity so
       the piece stays fully visible while it actually moves and only
       dims once it's essentially arrived; every other transition (which
       never has this masking problem, since piece<->panel never
       actually moves position) keeps a quick, undelayed fade. */
    transition: dockPieceIsCorner
      ? "left 480ms cubic-bezier(0.34,1.56,0.64,1), bottom 480ms cubic-bezier(0.34,1.56,0.64,1), width 480ms cubic-bezier(0.34,1.56,0.64,1), height 480ms cubic-bezier(0.34,1.56,0.64,1), transform 480ms cubic-bezier(0.34,1.56,0.64,1), opacity 350ms ease 380ms"
      : "opacity 320ms ease, left 480ms cubic-bezier(0.34,1.56,0.64,1), bottom 480ms cubic-bezier(0.34,1.56,0.64,1), width 480ms cubic-bezier(0.34,1.56,0.64,1), height 480ms cubic-bezier(0.34,1.56,0.64,1), transform 480ms cubic-bezier(0.34,1.56,0.64,1)",
    touchAction: "none",
    cursor: "grab",
    ["--ec-dock-glow"]: dockGlow,
  };

  /* Phone layout: the title opens at the top of the screen (not 6vh down)
     and, once play starts, sits in the top bar's left end rather than
     fading to a corner watermark. */
  const shellMastheadStyle = !shell
    ? null
    : mastheadPhase === "relocated"
    ? { top: "calc(env(safe-area-inset-top, 0px) + 13px)", left: 16, right: "auto", transformOrigin: "top left", textAlign: "left", zIndex: 31, opacity: 0.92 }
    : shellLandscape
    ? { top: "calc(env(safe-area-inset-top, 0px) + 10px)", left: "calc((100vw - var(--ec-shell-side, 0px)) / 2)" }
    : { top: "calc(env(safe-area-inset-top, 0px) + 18px)" };

  /* Easy, Medium, Hard (beside the arrow, or under the word: diffLabelAbove). */
  const diffButtons = Object.entries(AI_DIFFICULTY).map(([key, cfg]) => (
    <button
      key={key}
      className="ec-btn"
      data-ec-diff={key}
      aria-pressed={aiDifficulty === key}
      disabled={busy || aiThinking || turnLocked || firstLook}
      onClick={() => setAiDifficulty(key)}
      style={{
        ...toggleButtonStyle(aiDifficulty === key),
        // Padding/letter-spacing trimmed from the shared
        // MINI_BUTTON_BASE default (6px 10px / 0.1em) just
        // here, not globally — this row is the one place
        // that needs the extra room to keep Easy/Medium/
        // Hard on one line; other buttons sharing that base
        // style elsewhere aren't tight on space and don't
        // need the same squeeze.
        padding: "6px 7px",
        letterSpacing: "0.05em",
        opacity: busy || aiThinking || turnLocked ? 0.5 : 1,
        cursor: busy || aiThinking || turnLocked ? "default" : "pointer",
        flexShrink: 0,
      }}
    >
      {cfg.label}
    </button>
  ));

  return (
    <div
      style={{
        /* dvh, not vh: accounts for mobile browsers showing/hiding
           their own address-bar chrome dynamically, so this is always
           the actual visible height, not occasionally too tall (vh on
           iOS Safari famously counts space the address bar is
           currently covering). Exactly this height, not just a
           minimum — see alignItems below for why. */
        height: "100dvh",
        width: "100%",
        display: "flex",
        /* stretch, not center: the card now fills this exact height
           (see its own flexDirection:"column" below) and its ONE
           flex-grow child — the canvas — absorbs whatever space is
           actually left after every other section's natural size is
           accounted for. That's what makes "maximize the playing
           area" and "reflow without clipping" the same mechanism
           instead of two separate problems: nothing here ever needs
           to shrink-to-fit-content vertically, so there's nothing left
           to clip. (This also retires the old "safe center" workaround
           for exactly that clipping failure mode — once nothing is
           sized by centering a taller-than-container box, that failure
           mode no longer exists to guard against.) overflowY stays on
           as the last-resort fallback for a genuinely impossible
           combination — every section at its natural size plus the
           canvas at its own minHeight floor still exceeding a very
           short viewport — where the whole page scrolls rather than
           anything clipping silently. */
        alignItems: "stretch",
        justifyContent: "center",
        overflowY: "auto",
        padding: "12px 16px",
        background: `linear-gradient(160deg, ${COLORS.pageBg} 0%, ${COLORS.pageBgDeep} 100%)`,
        fontFamily: "'IBM Plex Sans', sans-serif",
        boxSizing: "border-box",
      }}
    >
      {theme.renderGlobalDefs && theme.renderGlobalDefs()}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap');
        * { box-sizing: border-box; }
        /* Text selection off everywhere, not just on individual
           buttons — this is a game board, not a document, and a press-
           and-hold gesture (the dock piece's hover/hold, the masthead's
           multi-second hold-to-transition in the unified app) landing
           on ordinary text anywhere on the page must never trigger the
           browser's native word-select or, on iOS, its press-and-hold
           copy/lookup callout menu instead. A global rule here covers
           the whole document regardless of which component's <style>
           tag defines it — themes' own stylesheets and the unified
           app's overlay elements don't need their own copies, though a
           couple already had one for other reasons. But for what's
           typed in (a preset's name, a code, a pasted move log): there
           a word's to be picked and written over, and an iPhone takes
           no typing at all in a field that can't be selected. */
        * {
          -webkit-user-select: none;
          -moz-user-select: none;
          -ms-user-select: none;
          user-select: none;
          -webkit-touch-callout: none;
        }
        input, textarea, [contenteditable] {
          -webkit-user-select: text;
          -moz-user-select: text;
          user-select: text;
          -webkit-touch-callout: default;
        }
        .ec-btn:focus-visible { outline: 2px solid ${COLORS.slate}; outline-offset: 2px; }
        .ec-btn { transition: background-color 0.15s ease, color 0.15s ease; }
        @media (prefers-reduced-motion: reduce) { .ec-btn { transition: none !important; } }
        /* Pure-CSS hover-invert for the New Game / End Active Game
           button — replaces a prior onMouseEnter/onMouseLeave approach
           that mutated the DOM directly, which could desync from
           React's own style bookkeeping across the Begin Game <->
           New Game/End Active Game swap (same element position, no
           key) and leave a stale, mismatched style stuck in place. */
        .ec-btn-invert:hover { background: ${COLORS.charcoal}; color: ${COLORS.cream}; }
      `}</style>
      {theme.styleSheet && <style>{theme.styleSheet}</style>}

      {/* Board — a fixed full-viewport base layer, not another section
         boxed in alongside the title/buttons. Everything else (masthead,
         dock) floats above it at its own z-index. Both the outer layer
         and mountRef (the actual canvas-holding box the renderer sizes
         itself to) always span the full viewport — no windowing/framing
         of any kind, at any time. */}
      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 0,
          background: `radial-gradient(circle at 50% 35%, ${canvasGradientStart} 0%, ${COLORS.creamAlt} 70%, ${canvasGradientEnd} 100%)`,
        }}
      >
        <div
          ref={mountRef}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            overflow: "hidden",
          }}
        />
        {/* Generic FX-overlay slot, always mounted so a theme's own
           CSS/JS can decorate it (e.g. Futuris's scanline/static
           overlay) without the chassis knowing what any given theme
           puts here. Inert by construction for a theme that never
           styles it. */}
        <div
          ref={fxOverlayRef}
          className="ec-fx-overlay"
          aria-hidden="true"
          style={{ position: "absolute", inset: 0, opacity: 0, pointerEvents: "none" }}
        >
          <div className="ec-fx-overlay-inner" style={{ position: "absolute", inset: 0 }} />
        </div>
      </div>

      {/* Masthead — floats independently of the dock below. Three
         phases (see mastheadPhase above): full-size and opaque during
         setup; faded toward "almost hidden" in place once Begin Game
         is pressed; then, 2s later, shrunk and moved to a small badge
         tucked behind the board (z-index below it) in the upper-right,
         reading as a lingering logo rather than active UI. The same
         `transition` string across all three phases is what makes
         switching between them animate instead of jumping. */}
      <div
        ref={titleWrapRef}
        data-masthead={mastheadPhase}
        className={mastheadPhase === "relocated" ? "ec-masthead-relocated" : undefined}
        style={{ ...(
          mastheadPhase === "relocated"
            ? {
                position: "fixed",
                // (Up top always; smaller beside the corner menu's tab where they'd meet: mastheadFit.)
                top: badgeAway ? -400 : 14,
                right: 18,
                left: "auto",
                // Several passes of "too small"/"too big" feedback (0.3
                // -> 0.15 -> 0.45 -> a mobile-only 5x -> half that back
                // down -> a flat scale(0.4)) all read fine on a wide
                // desktop viewport and unreadably tiny on a narrow one —
                // because EVERY one of them was a transform:scale() on
                // this wrapper, which shrinks the h1's own font-size
                // clamp() *floor* right along with everything else
                // (its 20px minimum became 8px at 0.4x) — exactly the
                // narrow-viewport case the clamp's floor exists to
                // protect. No scale() here at all now; the h1 below
                // gets its OWN clamp() for this phase instead, with a
                // floor sized for legibility on its own terms rather
                // than inheriting a fraction of the (much larger)
                // pre-game floor. transformOrigin stays for the
                // fade/position transition group below, but there's no
                // actual scale in it to anchor.
                transformOrigin: "top right",
                // A faint watermark — except while the Info button it
                // holds is showing (a tap on the title reveals it for a
                // few seconds): the button lives inside this wrapper, so
                // at 0.22 it was all but invisible. Comes up quickly,
                // fades back at the usual pace.
                // (theme.mastheadBadgeOpacity: a world's own, e.g.
                // Parrish's 20% stronger, user.)
                opacity: badgeAway ? 0 : infoBtnVisible ? 0.9 : theme.mastheadBadgeOpacity != null ? theme.mastheadBadgeOpacity : 0.22,
                ...(badgeAway ? { pointerEvents: "none" } : null),
                /* "Behind the board" in spirit, not literal z-order —
                   the 3D canvas paints as one flat layer, so nothing
                   can sit behind its meshes while staying in front of
                   its own background. 1 (just above the board's own
                   zIndex 0, still well under the dock's 10) is the
                   practical equivalent: a small, faded watermark the
                   board reads as sitting in front of, rather than a
                   truly occluded logo. */
                zIndex: 1,
                transition: `opacity ${infoBtnVisible ? 0.3 : 1.1}s ease${mastheadMoves}`,
                textAlign: "center",
              }
            : {
                position: "fixed",
                top: "6vh",
                left: "50%",
                right: "auto",
                transform: "translateX(-50%) scale(1)",
                transformOrigin: "top center",
                opacity: mastheadPhase === "setup" || infoBtnVisible ? 1 : badgeAway ? 0 : 0.16,
                ...(badgeAway && mastheadPhase !== "setup" ? { pointerEvents: "none" } : null),
                zIndex: 20,
                transition: `opacity ${infoBtnVisible ? 0.3 : 1.1}s ease${mastheadMoves}`,
                textAlign: "center",
              }), ...shellMastheadStyle, ...(setOut ? { opacity: 0, pointerEvents: "none" } : {}) }}
      >
        {/* Plain (unpositioned) inner wrapper — see titleFxRef's own
           comment above for why the glitch effects animate THIS
           element's transform, not titleWrapRef's. The Info button's
           position:absolute still resolves against titleWrapRef (the
           nearest positioned ancestor), skipping straight past this
           div, so nothing about its placement changes. */}
        <div ref={titleFxRef}>
        {/* Hidden trigger: only a tight box around the glyphs themselves
            is clickable — deliberately no cursor/hover change, so
            there's no visual hint this does anything. The h1 itself is
            block-level and carries its own padding below the text for
            layout spacing, so the click handler goes on an inline span
            instead: an inline element's hit box only ever covers its
            actual text run, not the row or the padding around it. */}
        <h1
          style={{
            margin: 0,
            fontFamily: titleFontFamily,
            fontWeight: 600,
            /* Large and responsive to actual screen real estate now
               that it's not boxed into a ~780px card — scales from a
               readable floor on narrow phones up to a genuinely large
               display size on a wide desktop/fullscreen viewport. vw
               alone can't account for how wide "EL CABEZA" actually
               renders in a given font (Futuris's Chakra Petch runs wider
               per-character than Standard's Fraunces), so this pairs
               the vw scaling with a hard width ceiling on the wrapper
               below and lets the title wrap to two lines rather than
               overflow off-screen on any viewport/font combination
               narrower than expected. All three numbers cut 22% from
               their prior values (26/9/168) per feedback that the
               whole scale — especially the top end a wide/fullscreen
               viewport actually reaches — had grown too large. Cut a
               further 40% (all three numbers * 0.6) specifically
               while in full screen — a fullscreen viewport is where
               7vw actually reaches, and stays pinned near, the 131px
               ceiling, which read as oversized per feedback. Windowed
               play keeps the larger clamp — a prior pass had Standard
               opt into the smaller fullscreen-only formula even while
               windowed (theme.mastheadCompact, reasoning Standard's
               own display face, Fraunces, a serif, renders visually
               larger than Futuris's Chakra Petch at the exact same clamp
               values), but per feedback that read as the pre-game
               masthead being too small — both themes now share this
               one baseline formula.

               BUT per further feedback, the pre-game masthead
               specifically (mastheadPhase === "setup") must never
               shrink for fullscreen at all — the fullscreen-only
               smaller clamp only ever applies once a game is actually
               under way (the "fading" phase, before the corner-badge
               relocation), not before Begin Game is pressed. isFullscreen
               is checked at all only in that one remaining phase — see
               below for "relocated", which has its own dedicated
               clamp regardless of fullscreen.

               The tiny corner badge (mastheadPhase === "relocated")
               gets its OWN clamp() rather than a transform:scale() of
               this one: a scale() shrinks this formula's own 20px
               floor right along with everything else, so on a narrow
               phone (where 7vw is already near that floor) the badge
               came out at ~8px — illegible, and the actual bug behind
               "still very very small" even after several scale-factor
               passes. 16px is its own floor, sized for the badge's own
               legibility rather than inherited as a fraction of the
               much-larger pre-game floor; the vw slope and ceiling
               (2.8vw, 52px) still land at roughly 40% of the pre-game
               formula's own for a viewport wide enough to reach them.
               (Where it would meet the corner menu's tab, a narrow
               phone's, smaller still to fit beside it: mastheadFit.)

               theme.mastheadScale (see mastheadClamp) scales the
               REGULAR (non-relocated) formula's own numbers directly,
               same reasoning as the corner badge's dedicated clamp()
               just above: a transform:scale() here would shrink this
               formula's own floor right along with the rest, hitting
               the exact same narrow-viewport illegibility bug on any
               theme whose multiplier pushes it down instead of up.
               Applied per-theme (Futuris at 1.25 per feedback that its
               own regular masthead read small) rather than baked into
               the shared numbers, which both themes still default to
               unscaled (Standard has no mastheadScale export, so
               `|| 1`). */
            fontSize:
              mastheadPhase === "relocated"
                ? shell ? 21 : mastheadFit != null ? mastheadFit : "clamp(16px, 2.8vw, 52px)"
                : shellLandscape
                ? "clamp(20px, 9vh, 40px)"
                : mastheadPhase === "setup"
                  ? mastheadClamp(20, 7, 131, theme.mastheadScale)
                  : isFullscreen
                    ? mastheadClamp(12, 4.2, 79, theme.mastheadScale)
                    : mastheadClamp(20, 7, 131, theme.mastheadScale),
            lineHeight: 1.05,
            letterSpacing: "0.02em",
            color: COLORS.charcoal,
            paddingBottom: 8,
            /* nowrap, not a maxWidth-driven wrap: Futuris splits this text
               into one inline-block span per letter (see
               splitTitleIntoLetters in themes/futuris.js, for the raster-
               tear effect), and inline-block siblings are valid
               wrap points to a browser's line-breaker even mid-word —
               a width-based wrap safety net here reliably produced
               ugly, arbitrary mid-word breaks instead of a clean
               two-line fallback. Fitting reliably is the font-size
               formula's job instead (see above). (On two lines, the
               break is a line's own in the words: mastheadTwo.) */
            whiteSpace: mastheadTwo ? "pre" : "nowrap",
          }}
        >
          {/* (By the rules it's played with: gameName. A world with its own
              lettering draws the one data-name says: Parrish.) */}
          <span ref={titleRef} className="ec-title" data-name={gameName}>{mastheadTwo ? gameName.toUpperCase().replace(" ", "\n") : gameName.toUpperCase()}</span>
        </h1>
        <button
          className="ec-btn"
          data-testid="masthead-info"
          onClick={handleInfoButtonClick}
          style={{
            ...ghostButtonStyle(),
            // ghostButtonStyle's own size (fontSize 10, padding 6px
            // 10px) is MINI_BUTTON_BASE's shared dock-button size —
            // appropriate for the dock, but oversized sitting directly
            // under the masthead specifically, which no longer shares
            // MINI_BUTTON_BASE's own sizing scale. Scoped down here
            // only, not on the shared base (other buttons using it
            // still want the original size).
            // Enlarged per feedback ("almost imperceptible" once the
            // masthead shrinks into the top-right corner during play):
            // bigger still in that corner, where the title beside it is
            // small too.
            fontSize: mastheadPhase === "relocated" ? 11.5 : 10,
            padding: mastheadPhase === "relocated" ? "6px 12px" : "5px 10px",
            position: "absolute",
            top: "100%",
            right: 0,
            marginTop: 6,
            opacity: infoBtnVisible ? 1 : 0,
            pointerEvents: infoBtnVisible ? "auto" : "none",
            // The phone layout's menu has About; no pop-up button there.
            display: shell ? "none" : undefined,
            transition: "opacity 0.3s ease, background-color 0.15s ease, color 0.15s ease",
          }}
        >
          Info
        </button>
        </div>
      </div>

      {/* Full Screen toggle — the ONLY way to enter or exit full screen
         now (the dock's own "Full Screen" text button is gone; see the
         ghost-button row and declutter column above). A single small,
         permanently ghosted icon fixed to the bottom-left corner, out
         of the way of everything else, for players who need a click-
         based toggle but can't or don't want to use the two-finger
         double-tap gesture (see TWO_FINGER_DOUBLE_TAP_MS above).

         Same button, same position, same style in both states —
         entering and exiting are the same action from opposite sides,
         so this is one continuous control rather than a control that
         appears only once already in full screen. The glyph is the
         standard "maximize"/"minimize" diagonal-corner-arrows pair:
         identical configuration, just pointing outward (toward the
         corners — "expand") when not yet full screen, inward (toward
         center — "restore") once already there. Same opacity/transform
         transition timing as the masthead's own fade above, so it
         settles in rather than popping. */}
      {/* Points-left counter — see showPoints. Shown from Begin Game until
         the next game's setup begins (awaitingBegin): through the win/ended
         screens it holds the finished game's last turn (pointsFinal).
         Hidden while the dock panel is open (it would sit under it). */}
      {/* Out of the way while a cut-scene has the screen (user: the TV's
          commercial played with the points still showing): the game's own
          things (PLAY_UI) through every story scene (STORY_SCENES, each
          flagging itself on the page); Futuris's Singularity through its
          phase. Their own sheets hide the rest. On the den's phone the
          full-screen switch goes altogether, the corner's and the bar
          menu's (user: "When on the phone in your den, you should not be
          able to click the unmaximize button ... just remove it during
          that scene"; toggleFullscreen holds its shortcuts meanwhile); at
          the phone, the call included, the zoom-out glass and the light
          bulb go too, back with the view at the board (html.ec-den-phone,
          den-fx.js; user: "should just simply be removed from this phone
          scene as they cannot be used anyway"). */}
      <style>{`${PLAY_UI_ASIDE}
${IDLE_UI_CSS}
html.ec-den-call :is([data-testid="check-alert"], [data-testid="check-alert-recall"]) {
  opacity: 0 !important; pointer-events: none !important; transition: opacity 0.4s ease !important;
}
html.ec-den-call :is([data-fullscreen-toggle], [data-testid="shell-menu-fullscreen"]) { display: none !important; }
html.ec-den-phone :is([data-testid="room-view-corner"], [data-testid="focus-corner"]) { visibility: hidden !important; pointer-events: none !important; }`}</style>
      {!shell && showPoints && !awaitingBegin && (isPlaying || pointsFinal) && dockView !== "panel" && !(setupExtras && setupExtras.singularityPhase && setupExtras.singularityPhase !== "idle") && (() => {
        const budget = turnBudget();
        const final = isPlaying ? null : pointsFinal;
        const player = final ? final.player : currentPlayer;
        const left = final ? final.left : Math.max(0, budget - stepsUsed);
        /* Ember, breathing (user, from a page of mock-ups: a point you
           have glows, a spent one goes dark): each point a small lamp in
           the colour of the side's pieces (user: "action point counter
           colors reflect the pieces they are standing in for";
           pointsGlowOf: theme.pointsGlow, themes/points-glow.js, or the
           store's yours and theirs; else the side's accent), its glow slowly
           swelling and easing, a beat apart; a spent one is a cold dark
           bead with a faint rim. A thin darker rim of its own colour keeps a
           lit one readable on a pale plate (Orinoco's paper, Minimal Mono).
           Still for a reader who wants no motion. */
        const glow = pointsGlowOf(player) || (player === "dark" ? COLORS.accentDark : COLORS.accentLight) || (player === "dark" ? COLORS.bodyDark : COLORS.bodyLight);
        return (
          <div
            data-testid="points-counter"
            data-left={left}
            aria-label={t("{n} of {total} actions left", { n: left, total: budget })}
            style={{
              position: "fixed",
              left: "50%",
              bottom: 22,
              transform: "translateX(-50%)",
              zIndex: 12,
              pointerEvents: "none",
              display: "flex",
              alignItems: "center",
              gap: 12,
              fontFamily: "'IBM Plex Mono', monospace",
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: "0.16em",
              textTransform: "uppercase",
              // One line, at its own width: centred from the middle of the
              // screen, it was otherwise held to half the screen and broke
              // "Action points" over two lines (user, Parrish on a phone).
              whiteSpace: "nowrap",
              width: "max-content",
              color: COLORS.slate,
              ["--ec-ember"]: glow,
            }}
          >
            <style>{`@keyframes ecPointsRefund{0%{transform:scale(1.35);filter:brightness(1.8)}100%{transform:scale(1);filter:none}}
@keyframes ecEmberBreathe{0%,100%{box-shadow:0 0 0 1.5px color-mix(in srgb,var(--ec-ember) 55%,black),0 0 5px 1px var(--ec-ember),0 0 12px 2px color-mix(in srgb,var(--ec-ember) 40%,transparent)}50%{box-shadow:0 0 0 1.5px color-mix(in srgb,var(--ec-ember) 55%,black),0 0 8px 3px var(--ec-ember),0 0 22px 6px color-mix(in srgb,var(--ec-ember) 60%,transparent)}}
[data-testid="points-counter"] [data-filled="true"]{background:radial-gradient(circle at 38% 34%,color-mix(in srgb,var(--ec-ember) 45%,white) 0 16%,var(--ec-ember) 46%,color-mix(in srgb,var(--ec-ember) 72%,black) 100%);animation:ecEmberBreathe 2.6s ease-in-out infinite}
[data-testid="points-counter"] [data-filled="false"]{background:#2a221d;box-shadow:inset 0 1px 2px rgba(0,0,0,0.8),0 0 0 1.5px rgba(255,244,226,0.28)}
@media (prefers-reduced-motion: reduce){[data-testid="points-counter"] [data-filled="true"]{animation:none;box-shadow:0 0 0 1.5px color-mix(in srgb,var(--ec-ember) 55%,black),0 0 6px 2px var(--ec-ember),0 0 16px 4px color-mix(in srgb,var(--ec-ember) 50%,transparent)}}
@media (max-width: 600px){[data-testid="points-side"]{position:relative;display:inline-block}[data-testid="points-side"] .ec-pts-hint{position:absolute;left:50%;top:100%;transform:translateX(-50%);margin-top:3px;font-size:0.78em;letter-spacing:0.08em;white-space:nowrap}}`}</style>
            {/* Whose points (user: say whose turn it is, by name), the
                side's colour with it where the name doesn't say it (user:
                "add (dark) to the Photon · Actions bar too"): beside the
                name, or on a phone small under it (the bar's width as it
                was, clear of the corner piece; as the phone bar's side
                buttons have it). */}
            <span style={{ opacity: 0.9 }}><span data-testid="points-side">{tr(sideName(player))}{SIDE_NAMES.hint && SIDE_NAMES.hint[player] ? <span className="ec-pts-hint"> ({tr(SIDE_NAMES.hint[player])})</span> : null}</span> · Actions</span>
            <span key={pointsPulse} style={{ display: "flex", gap: 10, animation: pointsPulse ? "ecPointsRefund 0.6s ease-out" : "none" }}>
              {Array.from({ length: budget }, (_, i) => (
                <span
                  key={i}
                  data-filled={i < left ? "true" : "false"}
                  style={{
                    width: 14,
                    height: 14,
                    borderRadius: "50%",
                    boxSizing: "border-box",
                    display: "block",
                    // (A beat apart, so they breathe one after another.)
                    animationDelay: `${i * 0.25}s`,
                    transition: "background 0.4s ease, box-shadow 0.4s ease",
                  }}
                />
              ))}
            </span>
          </div>
        );
      })()}

      {/* Stop here, during play (user: ending a turn early meant tapping
         the piece again or finding Stop here in the dock's panel, which
         is folded away while you play). Just above the points row once a
         move of yours has been made and there's more you could do; the
         phone's bar has its own. */}
      {/* (End turn, user: "Stop here" read as stopping the piece there; and
          only with the points showing, an aid for whoever uses them.) */}
      {/* With it, Undo move (user: "add the undo move button beside end
          turn"): the step taken back, as the dock panel's does. */}
      {/* (Undo move whether the points show or not, and between turns too:
          the last move, easy to reach, user.) */}
      {(endTurnFloat || undoMoveFloat) && (
        <div
          data-testid="turn-buttons-float"
          /* (On a phone 10 px higher, clear of the full screen button at
              the foot of the corner's column: a world's wide buttons, the
              Parrish looks' brush strokes, reach it there.) */
          style={{ position: "fixed", left: "50%", bottom: showPoints ? (cornerStack ? 60 : 50) : (cornerStack ? 30 : 20), transform: "translateX(-50%)", zIndex: 12, display: "flex", gap: 10, alignItems: "center", whiteSpace: "nowrap" }}
        >
          {undoMoveFloat && (
            <button type="button" className="ec-btn" data-testid="undo-move-float" onClick={handleUndoMove} disabled={!!(busy || aiThinking)} style={{ ...playerButtonStyle(currentPlayer), whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 7 }}>
              {/* (The same side's colour as End turn, user; told apart by
                  their marks: a curving arrow back, a green tick.) */}
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
              </svg>
              Undo move
            </button>
          )}
          {endTurnFloat && (
            <button type="button" className="ec-btn" data-testid="stop-here-float" onClick={handleEndTurnClick} style={{ ...playerButtonStyle(currentPlayer), whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 7 }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#3FAE5A" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ filter: "drop-shadow(0 1px 0 rgba(0,0,0,0.35))" }}>
                <path d="M4.5 12.5 9.5 17.5 19.5 6.5" />
              </svg>
              End turn
            </button>
          )}
        </div>
      )}
      {endTurnAsk && (
        <div
          data-testid="end-turn-ask"
          role="alertdialog"
          aria-label="End turn?"
          onPointerDown={(e) => { if (e.target === e.currentTarget) setEndTurnAsk(null); }}
          style={{ position: "fixed", inset: 0, zIndex: 1500, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "rgba(10,8,6,0.35)" }}
        >
          <div
            className="ec-end-turn-ask"
            style={{
              width: "min(340px, 100%)", boxSizing: "border-box", padding: "20px 20px 16px", borderRadius: 10,
              background: COLORS.cream, color: COLORS.charcoal, border: `1px solid ${COLORS.slateSoft}`,
              boxShadow: "0 18px 50px rgba(0,0,0,0.35)", fontFamily: "'IBM Plex Sans', sans-serif", textAlign: "center",
            }}
          >
            <div style={{ fontSize: 17, fontWeight: 600, lineHeight: 1.3, marginBottom: 6 }}>
              {t(endTurnAsk.left > 1 ? "You still have {n} actions left." : "You still have {n} action left.", { n: endTurnAsk.left })}
            </div>
            <div style={{ fontSize: 14.5, lineHeight: 1.45, opacity: 0.85, marginBottom: 16 }}>{endTurnAsk.left > 1 ? "Are you sure you don't want to use them?" : "Are you sure you don't want to use it?"}</div>
            <div style={{ display: "flex", gap: 10 }}>
              <button type="button" className="ec-btn" data-testid="end-turn-ask-keep" onClick={() => setEndTurnAsk(null)} style={{ ...ghostButtonStyle(), flex: 1 }}>
                Keep playing
              </button>
              <button type="button" className="ec-btn" data-testid="end-turn-ask-end" onClick={() => { setEndTurnAsk(null); handleStopHere(); }} style={{ ...playerButtonStyle(currentPlayer), flex: 1 }}>
                End turn
              </button>
            </div>
          </div>
        </div>
      )}

      {/* The first game's tour (FirstGameTour.jsx): its card at the top
         (at the left on a wide screen), what it names marked over the
         board (put away with the dock's panel, as the piece card is). */}
      {tourShown && tour2d && <TourMarks marks={tour2d} geo={tourGeo} subscribe={tourSubscribe} cardRef={tourCardRef} raised={ringsOpen} />}
      {tourShown && (
        <FirstGameTour
          cardRef={tourCardRef}
          tour={{
            step: tourStep,
            C: COLORS,
            display: theme.titleFontFamily || "'Fraunces', serif",
            copy: tourOffer && typeof tourOffer === "object" ? tourOffer : null,
            mine: sideName(tourMine),
            foe: sideName(tourFoe),
            mineHint: SIDE_NAMES.hint ? SIDE_NAMES.hint[tourMine] : null,
            foeHint: SIDE_NAMES.hint ? SIDE_NAMES.hint[tourFoe] : null,
            // (For the tour in pictures, chassis/TourPictures.jsx: each
            // side's wood, and a picked piece: its shape, how often a turn
            // it moves and what that takes, where your turn stands.)
            mineSwatch: SIDE_NAMES.swatch ? SIDE_NAMES.swatch[tourMine] : null,
            foeSwatch: SIDE_NAMES.swatch ? SIDE_NAMES.swatch[tourFoe] : null,
            lessonPic: tourLesson ? { type: selectedPiece.type, w: selectedPiece.w, h: selectedPiece.h, z: selectedPiece.z, cost: tourLesson.cost, times: tourLesson.times, can: turnLocked || shadowEntries.length > 0, locked: turnLocked, left: tourLeft } : null,
            youFirst: currentPlayer === tourMine,
            // (A world with music on a channel of its own, the store's ceiling
            // speakers: whether it's heard, and its switch, for the first card.)
            music: soundChannels && soundChannels.some((c) => c.key === "music") ? { on: !audioMuted && masterLevel > 0 && levelOf("music") > 0 && !tourHush, set: setTourMusic } : null,
            hasOpa: pieces.some((p) => p.owner === tourMine && p.type === "opa"),
            dots: shell ? "The bar at the foot of the screen shows how many are left." : showPoints ? "The lights at the foot of the screen count how many are left." : null,
            touch: isCoarsePointer(),
            waiting: currentPlayer !== tourMine,
            lesson: tourLesson,
            status: tourStatus,
            blocks: tourBlocks,
            boxed: tourBoxed,
            moved: tourMoved,
            // The menu's (TOUR_MENU): there's a piece in the corner to open
            // it; inside, its rows in its own words; along its foot, which
            // buttons it has.
            menu: !shell,
            // (Rings, the dock's menu: its own cards inside it.)
            rings: ringsOpen,
            undo: tourMenuRows.some(([k]) => k === "undo") ? "Undo turn" : null,
            views: dockWords.views.slice(0, theme.freeCamera && theme.freeCamera.dollhouse ? 3 : 2),
            check: aiPlayer ? "Check alert" : null,
            endGame: dockWords.endGame,
            layout: tourMenuFoot.includes("layout"),
            sound: tourMenuFoot.includes("sound"),
            channels: !!soundChannels,
            next: () => {
              // (Open it: as a tap on the piece opens it, its bounce and all.)
              if (tourStep === "menu") { if (dockPieceRef.current) triggerDockBounce(); else setDockView("panel"); return; }
              // (Back to the tour from the bar: the classic dock again, the
              // layout kept as it was.)
              if (tourStep === TOUR_BAR) { if (layoutSwitch) layoutSwitch("dock", { preview: true }); return; }
              setTourStep((st) => (st === "foe" ? "menu" : st === "panel" ? "foot" : TOUR_CARDS[TOUR_CARDS.indexOf(st) + 1] || "pieces"));
            },
            // A step back (user: "small back button on the tutorial if
            // somebody goes forward and then they want to revisit a step
            // earlier"): the card before, from the second on; and from your
            // first turn to the last card, while nothing's been moved.
            back: TOUR_CARDS.indexOf(tourStep) > 0
              ? () => setTourStep((st) => (TOUR_CARDS.indexOf(st) > 0 ? TOUR_CARDS[TOUR_CARDS.indexOf(st) - 1] : st))
              : tourStep === "pieces" && currentPlayer === tourMine && !log.length && !stepsUsed && !busy
                ? () => { setSelectedId(null); setTourStep(TOUR_CARDS[TOUR_CARDS.length - 1]); }
                // (The menu's: back to the other side's move from the piece's
                // card; out of the menu from the card inside it.)
                : tourStep === "menu" ? () => setTourStep("foe")
                  : tourStep === "panel" ? () => { setTourStep("menu"); if (ringsRef.current) ringsRef.current.close(); setDockView("corner"); }
                    : tourStep === "foot" ? () => setTourStep("panel")
                      : null,
            // (Over with the menu open: it's put away too. Over from the
            // bar's card: the bar kept, as if chosen.)
            finish: () => { if (tourStep === TOUR_BAR && layoutSwitch) layoutSwitch("bar"); if (ringsRef.current) ringsRef.current.close(); if (dockView === "panel") setDockView("corner"); endTour(); },
            // (Skippable once it's been gone through: the first time, no.)
            skippable: tourDone(),
            skip: () => { if (tourStep === TOUR_BAR && layoutSwitch) layoutSwitch("bar"); if (ringsRef.current) ringsRef.current.close(); if (dockView === "panel") setDockView("corner"); endTour(); },
          }}
        />
      )}

      {/* Piece card: while it's your turn and a piece of yours is
         selected, a small card in the lower left says what it is, how it
         moves and what that costs in this game's rules (text from
         RulesCards.jsx, pieceCardInfo). "More" opens its MOVES tile. */}
      {pieceCardShown && !shell && (() => {
        const info = pieceCardInfo(selectedPiece, ACTIVE_LAWS, PIECE_META[selectedPiece.type].name);
        // (Moved off the chosen piece: pieceCardSpot; in with a short fade
        // where it goes.)
        return (
          <div
            key={pieceCardSpot ? pieceCardSpot.key : "own"}
            data-testid="piece-card"
            data-piece={selectedPiece.type}
            data-spot={pieceCardSpot ? pieceCardSpot.key : "own"}
            role="status"
            style={{
              position: "fixed",
              ...(pieceCardSpot ? pieceCardSpot.style : { left: 18, bottom: pieceCardBottom }),
              animation: pieceCardSpot ? "ecPieceCardMove 170ms ease both" : undefined,
              zIndex: 12,
              width: "min(250px, calc(100vw - 36px))",
              boxSizing: "border-box",
              padding: "10px 12px 9px",
              borderRadius: 8,
              background: COLORS.cream,
              border: `1px solid ${COLORS.slateSoft}`,
              boxShadow: "0 6px 18px rgba(0,0,0,0.18)",
              color: COLORS.charcoal,
              fontFamily: "'IBM Plex Sans', sans-serif",
              fontSize: 12.5,
              lineHeight: 1.45,
              pointerEvents: "auto",
            }}
          >
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, marginBottom: 3 }}>
              <span style={{ fontFamily: theme.titleFontFamily || "'Fraunces', serif", fontSize: 15, fontWeight: 600 }}>{info.name}</span>
              <button
                type="button"
                data-testid="piece-card-more"
                onClick={() => openRulesAt("moves", info.tile)}
                style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: COLORS.slate, font: "600 11.5px 'IBM Plex Sans', sans-serif" }}
              >
                More ›
              </button>
            </div>
            <div data-testid="piece-card-text">{info.text}</div>
            {pieceCardSpot && <style>{"@keyframes ecPieceCardMove{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){[data-testid=\"piece-card\"]{animation:none!important}}"}</style>}
          </div>
        );
      })()}

      {/* Hold to end (see endHoldRef): the ring round the piece filling
         while it's held, and by it what to do; drawn a moment after the
         press, so a quick tap or a drag never shows it. The first, till
         one's been held to its end (HOLD_END_FIRST_MS): slower, the ring
         larger and lit with a light breathing round it, and a second line
         saying what the ring's for. The words: under the ring for a mouse;
         over it for a finger, which hides what's under it (user: "This
         message should be moved to where it's not underneath your finger
         as you're holding it down because you can't read anything"), unless
         there's no room above; kept on the screen at its sides. */}
      {endHold && (() => {
        const f = !!endHold.first;
        const r = (endHold.touch ? 50 : 40) + (f ? 14 : 0), S = r + (f ? 18 : 8), w = f ? 7 : 5;
        const over = !!endHold.touch && endHold.y - S - 6 - (f ? 92 : 36) > 8;
        const onScreen = (n) => {
          if (!n) return;
          const b = n.getBoundingClientRect(), vw = window.innerWidth;
          const dx = b.left < 8 ? 8 - b.left : b.right > vw - 8 ? vw - 8 - b.right : 0;
          if (dx) n.style.marginLeft = `${Math.round(dx)}px`;
        };
        return (
          <div key={endHold.key} data-testid="hold-to-end" data-first={f ? "true" : "false"} aria-hidden="true" style={{ position: "fixed", left: endHold.x, top: endHold.y, width: 0, height: 0, zIndex: 14, pointerEvents: "none" }}>
            <style>{"@keyframes ecHoldFill{from{stroke-dashoffset:100}to{stroke-dashoffset:0}}@keyframes ecHoldIn{from{opacity:0}to{opacity:1}}@keyframes ecHoldBreathe{0%,100%{opacity:0.2;transform:scale(0.97)}50%{opacity:0.75;transform:scale(1.05)}}"}</style>
            <svg width={2 * S} height={2 * S} viewBox={`0 0 ${2 * S} ${2 * S}`} style={{ position: "absolute", left: -S, top: -S, overflow: "visible", animation: "ecHoldIn 140ms ease 90ms both", filter: f ? "drop-shadow(0 0 7px rgba(255,246,226,0.8))" : undefined }}>
              {f && <circle cx={S} cy={S} r={r + 10} fill="none" stroke={COLORS.cream} strokeWidth="2.5" style={{ transformOrigin: `${S}px ${S}px`, animation: "ecHoldBreathe 1000ms ease-in-out infinite" }} />}
              <circle cx={S} cy={S} r={r} fill="none" stroke={COLORS.charcoal} strokeOpacity="0.45" strokeWidth={w + 4} />
              <circle cx={S} cy={S} r={r} fill="none" stroke={COLORS.cream} strokeOpacity="0.35" strokeWidth={w} />
              <circle cx={S} cy={S} r={r} fill="none" stroke={COLORS.cream} strokeWidth={w} strokeLinecap="round" pathLength="100" strokeDasharray="100" transform={`rotate(-90 ${S} ${S})`} style={{ animation: `ecHoldFill ${endHold.ms}ms linear both` }} />
            </svg>
            <div ref={onScreen} data-testid="hold-to-end-words" data-over={over ? "true" : "false"} style={{ position: "absolute", left: 0, ...(over ? { bottom: S + 6 } : { top: S + 6 }), transform: "translateX(-50%)", whiteSpace: f ? "normal" : "nowrap", width: f ? "max-content" : undefined, maxWidth: f ? "min(80vw, 300px)" : undefined, textAlign: "center", padding: f ? "8px 14px 9px" : "6px 12px", borderRadius: f ? 14 : 999, background: COLORS.charcoal, color: COLORS.cream, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: f ? 14.5 : 13, fontWeight: 600, boxShadow: "0 4px 14px rgba(0,0,0,0.3)", animation: "ecHoldIn 160ms ease 160ms both" }}>
              Keep holding to end your turn
              {f && <div data-testid="hold-to-end-teach" style={{ marginTop: 3, fontSize: 12.5, fontWeight: 400, lineHeight: 1.35, opacity: 0.88 }}>When the ring closes, your turn ends. Let go to keep playing.</div>}
            </div>
          </div>
        );
      })()}
      {/* Why not's note on a refused move (showWhyNot): the
         bubble by the X, tagged with the setting it belongs to, and its
         pointer to the X. Placed at each frame (the effect by the piece
         card's); hidden until then. It takes a press on it (up till a
         click outside it): nothing under it is touched. */}
      {whyNot && (
        <>
          <svg aria-hidden="true" data-testid="why-not-pointer" style={{ position: "fixed", left: 0, top: 0, width: "100vw", height: "100vh", pointerEvents: "none", zIndex: 13, overflow: "visible" }}>
            <line ref={whyNotLineRef} x1="0" y1="0" x2="0" y2="0" stroke={COLORS.charcoal} strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="-20" cy="-20" r="4.5" fill={COLORS.charcoal} />
          </svg>
          <div
            key={whyNot.key}
            ref={whyNotCardRef}
            data-testid="why-not"
            data-code={whyNot.code}
            role="status"
            style={{
              position: "fixed",
              left: 0,
              top: 0,
              visibility: "hidden",
              zIndex: 14,
              width: "min(270px, calc(100vw - 32px))",
              boxSizing: "border-box",
              padding: "9px 12px 10px",
              borderRadius: 8,
              background: COLORS.cream,
              border: `1px solid ${COLORS.slateSoft}`,
              boxShadow: "0 8px 22px rgba(0,0,0,0.24)",
              color: COLORS.charcoal,
              fontFamily: "'IBM Plex Sans', sans-serif",
              fontSize: 12.5,
              lineHeight: 1.45,
              pointerEvents: "auto",
              cursor: "default",
              userSelect: "none",
              WebkitUserSelect: "none",
              WebkitTouchCallout: "none",
              touchAction: "none",
              animation: "ecWhyNotIn 160ms ease both",
            }}
          >
            <style>{"@keyframes ecWhyNotIn{from{opacity:0;transform:scale(0.96)}to{opacity:1;transform:none}}"}</style>
            <div data-testid="why-not-tag" style={{ display: "inline-block", marginBottom: 5, padding: "2px 6px 1px", borderRadius: 4, background: COLORS.charcoal, color: COLORS.cream, font: "700 9.5px/1.4 'IBM Plex Sans', sans-serif", letterSpacing: "0.08em", textTransform: "uppercase", whiteSpace: "nowrap" }}>Why not</div>
            <div data-testid="why-not-title" style={{ fontFamily: titleFontFamily, fontSize: 15, fontWeight: 600, lineHeight: 1.25, marginBottom: 2 }}>{whyNot.title}</div>
            <div data-testid="why-not-body">{whyNot.body}</div>
          </div>
        </>
      )}
      {/* ...and what a tap on it says instead of ending the turn. */}
      {holdHint && isPlaying && turnLocked && currentPlayer !== foeSide && !replaying && (() => {
        const left = Math.max(0, turnBudget() - stepsUsed);
        return (
          <div
            key={holdHint.key}
            data-testid="hold-to-end-hint"
            role="status"
            style={{
              position: "fixed",
              left: "50%",
              bottom: shell ? "calc(var(--ec-shell-bottom, 0px) + 10px)" : showPoints ? 98 : 26,
              transform: "translateX(-50%)",
              zIndex: 13,
              width: "max-content",
              maxWidth: "min(calc(100vw - 32px), 460px)",
              boxSizing: "border-box",
              padding: "9px 14px",
              borderRadius: 10,
              background: modalSurface,
              backdropFilter: "blur(12px)",
              WebkitBackdropFilter: "blur(12px)",
              border: `1px solid ${COLORS.slateSoft}`,
              boxShadow: "0 8px 24px rgba(0,0,0,0.3)",
              color: COLORS.charcoal,
              fontFamily: "'IBM Plex Sans', sans-serif",
              fontSize: 13.5,
              lineHeight: 1.4,
              textAlign: "center",
              pointerEvents: "none",
              animation: "ecHoldHint 4s ease both",
            }}
          >
            <style>{"@keyframes ecHoldHint{0%{opacity:0;transform:translate(-50%,6px)}8%{opacity:1;transform:translate(-50%,0)}82%{opacity:1}100%{opacity:0}}"}</style>
            {rich(left === 1 ? "A tap keeps your turn going ({n} action left). <b>Hold</b> the piece to end it." : "A tap keeps your turn going ({n} actions left). <b>Hold</b> the piece to end it.", { n: left })}
          </div>
        );
      })()}

      {/* Unused-points note — see unusedNote. Sits just above the points
         counter when that's on, in its place when it's off. */}
      {unusedNote && isPlaying && dockView !== "panel" && (
        <div
          key={unusedNote.key}
          data-testid="unused-points-note"
          role="status"
          // Tapping it opens the "Your turn" rules card.
          onClick={() => openRulesAt("turn")}
          style={{
            position: "fixed",
            left: "50%",
            bottom: shell ? "calc(var(--ec-shell-bottom, 0px) + 10px)" : showPoints ? 44 : 22,
            transform: "translateX(-50%)",
            zIndex: 12,
            pointerEvents: "auto",
            cursor: "pointer",
            whiteSpace: "nowrap",
            maxWidth: "calc(100vw - 32px)",
            overflow: "hidden",
            textOverflow: "ellipsis",
            fontFamily: "'IBM Plex Mono', monospace",
            fontSize: 11,
            letterSpacing: "0.04em",
            color: COLORS.slate,
            animation: "ecUnusedNote 3.6s ease forwards",
          }}
        >
          <style>{"@keyframes ecUnusedNote{0%{opacity:0}8%{opacity:0.85}75%{opacity:0.85}100%{opacity:0}}"}</style>
          {unusedNote.text} <span style={{ opacity: 0.7 }}>›</span>
        </div>
      )}

      {/* A replay's bar, across the top: where it's got to, and its
         controls (a turn back, play/pause, a turn on, speed, stop). At its
         end it says so, and Play on hands the board back. */}
      {replay && (() => {
        const turnNow = Math.min(turnHistory.length + (replayMidTurn ? 1 : 0), replay.total);
        const done = replay.phase === "done";
        const label = replay.phase === "setup"
          ? "Replay · setting up"
          : done
            ? replay.error || t("Replay · end · {n} of {total}", { n: turnHistory.length, total: replay.total })
            : t("Replay · turn {n} of {total}", { n: Math.max(1, turnNow), total: replay.total });
        const still = !busy && !anim.current;
        const icon = (d, label2, onClick, testid, disabled = false) => (
          <button
            type="button"
            className="ec-btn"
            data-testid={testid}
            aria-label={label2}
            title={label2}
            disabled={disabled}
            onClick={onClick}
            style={{
              width: 32, height: 32, flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center",
              borderRadius: "50%", border: "none", background: "transparent", color: COLORS.charcoal, padding: 0,
              cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.35 : 1,
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{d}</svg>
          </button>
        );
        return (
          <div
            ref={replayBarRef}
            data-testid="replay-bar"
            role="toolbar"
            aria-label="Replay"
            style={{
              position: "fixed",
              top: "calc(var(--ec-shell-top, env(safe-area-inset-top, 0px)) + 12px)",
              left: "50%",
              transform: "translateX(-50%)",
              // Over the title as it fades on its way to the corner (20);
              // with the speeds open, over the rules tab and a world's
              // own things at the top too (40, 41), so none hides one.
              // Still under every sheet and card that opens over the game.
              zIndex: replaySpeedMenu ? 42 : 21,
              display: "flex",
              alignItems: "center",
              gap: 2,
              maxWidth: "calc(100vw - 32px)",
              boxSizing: "border-box",
              padding: "4px 6px 4px 14px",
              borderRadius: 999,
              background: modalSurface,
              backdropFilter: "blur(12px)",
              WebkitBackdropFilter: "blur(12px)",
              border: `1px solid ${COLORS.slateSoft}`,
              boxShadow: "0 8px 24px rgba(0, 0, 0, 0.3)",
              color: COLORS.charcoal,
              fontFamily: "'IBM Plex Mono', monospace",
              fontSize: 11,
              letterSpacing: "0.08em",
            }}
          >
            <span data-testid="replay-status" style={{ textTransform: "uppercase", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0, marginRight: 6, fontVariantNumeric: "tabular-nums" }}>
              {label}
            </span>
            {icon(<path d="M6 5h2.4v14H6zM20 5v14L9.5 12z" />, "A turn back", replayBack, "replay-back", !still || replayMidTurn || turnHistory.length === 0 || replay.phase === "setup")}
            {!done && icon(
              replay.playing ? <path d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z" /> : <path d="M7 4.5v15L19.5 12z" />,
              replay.playing ? "Pause" : trIn("Play", "music"),
              replayTogglePlay,
              "replay-play",
              replay.phase !== "play"
            )}
            {!done && icon(<path d="M4 5v14l10.5-7zM15.6 5H18v14h-2.4z" />, "Next turn", replayStepTurn, "replay-step", replay.phase !== "play" || replay.playing)}
            {!done && (
              <button
                type="button"
                className="ec-btn"
                data-testid="replay-speed"
                aria-label={t("Speed: {n} times", { n: replay.speed })}
                aria-haspopup="menu"
                aria-expanded={replaySpeedMenu}
                title="Speed"
                onClick={() => setReplaySpeedMenu((v) => !v)}
                style={{ minWidth: 34, height: 32, flexShrink: 0, border: "none", background: "transparent", color: COLORS.charcoal, fontFamily: "'IBM Plex Mono', monospace", fontSize: 11.5, letterSpacing: "0.02em", cursor: "pointer", padding: "0 4px", fontVariantNumeric: "tabular-nums" }}
              >
                {replay.speed}×
              </button>
            )}
            {/* The speeds, slower and faster, under the bar. */}
            {!done && replaySpeedMenu && (
              <div
                data-testid="replay-speed-menu"
                role="menu"
                aria-label="Replay speed"
                style={{
                  position: "absolute", top: "calc(100% + 6px)", right: 8, display: "flex", gap: 2, padding: 4,
                  borderRadius: 14, background: modalSurface, backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
                  border: `1px solid ${COLORS.slateSoft}`, boxShadow: "0 8px 24px rgba(0, 0, 0, 0.3)",
                }}
              >
                {REPLAY_SPEEDS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    role="menuitemradio"
                    aria-checked={replay.speed === v}
                    data-testid={`replay-speed-${v}`}
                    onClick={() => replaySpeed(v)}
                    style={{
                      minWidth: 40, height: 32, borderRadius: 10, border: "none", cursor: "pointer", padding: "0 6px",
                      background: replay.speed === v ? COLORS.charcoal : "transparent", color: replay.speed === v ? COLORS.cream : COLORS.charcoal,
                      fontFamily: "'IBM Plex Mono', monospace", fontSize: 11.5, letterSpacing: "0.02em", fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {v}×
                  </button>
                ))}
              </div>
            )}
            {done ? (
              <button
                type="button"
                className="ec-btn"
                data-testid="replay-play-on"
                title="Hand the board back, to play on from here"
                onClick={() => setReplay(null)}
                style={{ height: 30, flexShrink: 0, marginLeft: 4, border: `1.5px solid ${COLORS.charcoal}`, borderRadius: 999, background: "transparent", color: COLORS.charcoal, fontFamily: "'IBM Plex Mono', monospace", fontSize: 10.5, letterSpacing: "0.12em", textTransform: "uppercase", padding: "0 12px", cursor: "pointer", whiteSpace: "nowrap" }}
              >
                {status === "playing" ? "Play on" : "Close"}
              </button>
            ) : (
              icon(<path d="M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19l5.6-5.6 5.6 5.6 1.4-1.4-5.6-5.6L19 6.4 17.6 5 12 10.6z" />, replay.stopAt !== null ? "Stopping after this turn" : "Stop the replay here", replayStop, "replay-stop", replay.stopAt !== null)
            )}
          </div>
        );
      })()}

      {/* Placing pieces manually: the banner across the top (the mock-ups'
          options 1 and 3), saying what to do now, with Begin; the set-out's
          own buttons under it, or on a phone in a bar along the bottom. In
          the world's own colours, as the check alert's card. */}
      {setOut && (() => {
        const s = setOut;
        const mine = s.so.side;
        // (A phone, the bar's or the floating piece's: the buttons along the
        // bottom.)
        const compact = shell || viewportW < 600;
        const chosen = setOutFind(s, s.chosen);
        const named = (id) => setOutPieceName(setOutFind(s, id) || (s.before || []).find((q) => q.id === id));
        const and = listOf;
        const mirrorer = aiPlayer ? "The computer" : sideName(setOutOther(mine));
        const n = s.note;
        let title, hint, tone = "plain";
        if (n && n.kind === "danger") {
          title = "A Cabeza could be crushed on the first move";
          hint = "Ringed in red: the Cabeza and what can reach it. Move one of them, then Begin.";
          tone = "danger";
        } else if (n && n.kind === "walk") {
          title = "A Cabeza could reach the far row on the first move";
          hint = "Ringed in red: the Cabezas that could walk there. Move yours back, or a piece into its way, then Begin.";
          tone = "danger";
        } else if (n && n.kind === "bench") {
          title = t("Your {piece} is still on the bench", { piece: named(s.chosen) });
          hint = "Begin waits until every piece is on the board: tap a dot to set it there, or drag it on.";
          tone = "warn";
        } else if (chosen && setOutOnBench(s, chosen.id)) {
          title = t("Place your {piece}", { piece: setOutPieceName(chosen) });
          hint = "Tap a dot to set it there, or drag it onto the board.";
        } else if (chosen) {
          title = t(n && n.kind === "turned" ? "Your {piece}, turned" : "Your {piece}: where to?", { piece: setOutPieceName(chosen) });
          hint = t("Tap a dot to move it there, or another of yours to set it there.") + (turnsOf(chosen) ? " " + t("Tap the {piece} again to turn it.", { piece: setOutPieceName(chosen) }) : "");
        } else if (n && n.kind === "benched") {
          title = t("Your {pieces} to the bench", { pieces: and(n.ids.map(named)) });
          hint = "Drag it back onto the board, or tap it, then a dot.";
        } else if (n && n.kind === "swapped") {
          title = t("Your {piece} and {pieces} swapped places", { piece: named(n.id), pieces: and(n.ids.map(named)) });
          hint = t("{who} swapped its pair too.", { who: mirrorer });
        } else if (s.so.bench.length) {
          title = t("Place your {piece}", { piece: setOutPieceName(s.so.bench[0]) });
          hint = "Drag it from the bench, or tap it, then a dot.";
        } else {
          title = "Drag a piece where you want it";
          hint = t("Or tap it, then a dot. Whatever it lands on waits on the bench until you place it. {who} mirrors every move.", { who: mirrorer });
        }
        const edge = tone === "danger" ? "#e5392d" : tone === "warn" ? "#e8862a" : `#${SET_OUT_ACCENT.toString(16).padStart(6, "0")}`;
        const label = { fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase" };
        const btn = (on = true) => ({ ...label, fontSize: 10.5, letterSpacing: "0.1em", minHeight: 34, padding: "7px 10px", borderRadius: 9, border: `1px solid ${COLORS.slateSoft}`, background: "transparent", color: COLORS.charcoal, cursor: on ? "pointer" : "default", opacity: on ? 1 : 0.42, whiteSpace: "nowrap", flexShrink: 0 });
        const backable = !!setOutBackable(s);
        const canTurn = !!chosen && !setOutOnBench(s, chosen.id) && turnsOf(chosen);
        const atStart = s.so === s.start || (s.so.bench.length === 0 && s.so.pieces.every((p) => { const q = s.start.pieces.find((x) => x.id === p.id); return q && q.row === p.row && q.col === p.col && q.w === p.w && q.h === p.h && q.z === p.z && (q.vox || "") === (p.vox || ""); }));
        const actions = (
          <>
            <button type="button" data-testid="set-out-undo" disabled={!s.hist.length} onClick={setOutUndo} title="Take back the last change" style={btn(!!s.hist.length)}>Undo</button>
            {s.so.bench.length > 0 && <button type="button" data-testid="set-out-put-back" disabled={!backable} onClick={setOutPutItBack} title="Put the piece from the bench back where it stood, if those squares are free" style={btn(backable)}>Put it back</button>}
            {canTurn && <button type="button" data-testid="set-out-turn" onClick={setOutTurnChosen} title="Turn it to its next way round (R)" style={btn()}>{trIn("Turn", "rotate")}</button>}
            <button type="button" data-testid="set-out-standard" disabled={atStart} onClick={setOutStandard} title="Every piece back where it began" style={btn(!atStart)}>Standard</button>
            {setOutLastOk && <button type="button" data-testid="set-out-same" onClick={setOutSameAsLast} title="Place them as your last game began" style={btn()}>Same as last time</button>}
            {halfSwitch("set-out-half", s.so.half, setOutToggleHalf, compact)}
            <button type="button" data-testid="set-out-back" onClick={cancelSetOut} title="Back to the game's setup" style={{ ...btn(), border: "none", textDecoration: "underline", textUnderlineOffset: 3 }}>Back</button>
          </>
        );
        return (
          <>
            <div
              ref={setOutBannerRef}
              data-testid="set-out-banner"
              role="region"
              aria-label="Place pieces manually"
              style={{
                position: "fixed",
                top: "calc(env(safe-area-inset-top, 0px) + 12px)",
                left: "50%",
                transform: "translateX(-50%)",
                zIndex: 13,
                width: compact ? "calc(100vw - 20px)" : "min(calc(100vw - 32px), 640px)",
                boxSizing: "border-box",
                padding: compact ? "10px 12px 11px" : "13px 16px 12px",
                borderRadius: 14,
                background: modalSurface,
                backdropFilter: "blur(12px)",
                WebkitBackdropFilter: "blur(12px)",
                border: `1px solid ${COLORS.slateSoft}`,
                borderLeft: `4px solid ${edge}`,
                boxShadow: "0 10px 30px rgba(0, 0, 0, 0.35)",
                color: COLORS.charcoal,
                fontFamily: "'IBM Plex Sans', sans-serif",
                fontSize: compact ? 12.5 : 13.5,
                lineHeight: 1.42,
              }}
            >
              <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                <div style={{ flex: "1 1 auto", minWidth: 0 }}>
                  <div style={{ ...label, fontSize: compact ? 9.5 : 10.5, color: edge === "#e5392d" ? edge : COLORS.slate, fontWeight: 700 }}>Before the game · Place pieces manually</div>
                  <div data-testid="set-out-title" style={{ fontFamily: titleFontFamily, fontWeight: 700, fontSize: compact ? 16 : 19, lineHeight: 1.15, marginTop: 4, textWrap: "balance" }}>{title}</div>
                  <div data-testid="set-out-hint" style={{ marginTop: 3, opacity: 0.78 }}>{hint}</div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5, flexShrink: 0 }}>
                  <button
                    type="button"
                    data-testid="set-out-begin"
                    onClick={setOutBegin}
                    title={s.so.bench.length ? "Every piece on the board first" : "Begin the game from here"}
                    style={{ ...label, fontWeight: 700, minHeight: compact ? 36 : 40, padding: compact ? "8px 14px" : "9px 20px", borderRadius: 10, border: `1.5px solid ${COLORS.charcoal}`, background: COLORS.charcoal, color: COLORS.cream, cursor: "pointer", opacity: s.so.bench.length ? 0.55 : 1 }}
                  >
                    Begin
                  </button>
                  {s.so.bench.length > 0 && <span data-testid="set-out-bench-count" style={{ ...label, fontSize: 9.5, letterSpacing: "0.08em", color: "#c0581c", fontWeight: 600 }}>{s.so.bench.length} on the bench</span>}
                </div>
              </div>
              {!compact && <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 10 }}>{actions}</div>}
            </div>
            {compact && (
              <div
                ref={setOutBarRef}
                data-testid="set-out-bar"
                style={{
                  position: "fixed",
                  bottom: "calc(env(safe-area-inset-bottom, 0px) + 10px)",
                  left: "50%",
                  transform: "translateX(-50%)",
                  zIndex: 13,
                  width: "calc(100vw - 20px)",
                  boxSizing: "border-box",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "8px 10px",
                  overflowX: "auto",
                  borderRadius: 14,
                  background: modalSurface,
                  backdropFilter: "blur(12px)",
                  WebkitBackdropFilter: "blur(12px)",
                  border: `1px solid ${COLORS.slateSoft}`,
                  boxShadow: "0 -6px 24px rgba(0, 0, 0, 0.25)",
                  color: COLORS.charcoal,
                  fontFamily: "'IBM Plex Sans', sans-serif",
                }}
              >
                {actions}
              </div>
            )}
          </>
        );
      })()}

      {/* The check alert's card (user: design 5 of the five shown, with 2's
         ghost and arc and 3's safe squares on the board), across the top:
         on your turn against the computer, while it could crush your Cabeza
         on its next turn. What's wrong (the piece by name), what to do (a
         green square, or its way blocked), Show me (its line played on the
         board, checkShow) and its own switch (user: "letting them know that
         they can turn this on and off"; the menu and the setup have it
         too). In the world's own colours. */}
      {checkThreats && !checkHidden && (() => {
        const lines = (checkView && checkView.lines) || [];
        const named = [...new Set(checkThreats.map((x) => {
          const p = pieces.find((q) => q.id === x.attacker);
          return p && PIECE_META[p.type] ? PIECE_META[p.type].name : null;
        }).filter(Boolean))];
        const kinds = new Set(lines.flatMap((l) => l.steps.map((st) => st.kind)));
        const verb = kinds.size === 1 && kinds.has("roll") ? "tumble onto" : kinds.size === 1 && kinds.has("slide") ? "slide onto" : "crush";
        const yours = pieces.filter((p) => p.type === "cabeza" && p.owner === youSide).length > 1 ? "a Cabeza of yours" : "your Cabeza";
        const esc = (checkView && checkView.escapes) || [];
        const advice = checkHold ? "Your turn waits: take it back and move another way, or end it as it is."
          : esc.some((e) => e.safe) ? "Move your Cabeza to a green square, or block its way."
            : esc.length ? "No square your Cabeza can reach this turn is safe: block its way if you can."
              : "Your Cabeza can't move again this turn: block its way if you can.";
        const label = { fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase" };
        return (
          <div
            key={checkKey}
            ref={checkCardRef}
            data-testid="check-alert"
            data-held={checkHold ? "true" : "false"}
            role="alert"
            title={checkHold ? "Take your turn back, or end it as it is" : "Swipe it away, or tap anywhere else, to put it away for this turn"}
            onPointerDown={onCheckDown}
            onPointerMove={onCheckMove}
            onPointerUp={onCheckUp}
            onPointerCancel={onCheckUp}
            style={{
              touchAction: "none",
              position: "fixed",
              top: "calc(var(--ec-shell-top, env(safe-area-inset-top, 0px)) + 12px)",
              left: "50%",
              transform: "translateX(-50%)",
              zIndex: 13,
              width: "min(calc(100vw - 32px), 460px)",
              boxSizing: "border-box",
              padding: "13px 14px 12px",
              borderRadius: 14,
              background: modalSurface,
              backdropFilter: "blur(12px)",
              WebkitBackdropFilter: "blur(12px)",
              border: `1px solid ${COLORS.slateSoft}`,
              borderLeft: "4px solid #e5392d",
              boxShadow: "0 10px 30px rgba(0, 0, 0, 0.35)",
              color: COLORS.charcoal,
              fontFamily: "'IBM Plex Sans', sans-serif",
              fontSize: 13.5,
              lineHeight: 1.42,
              animation: "ecCheckIn 0.35s ease both",
            }}
          >
            <style>{"@keyframes ecCheckIn{from{opacity:0;transform:translate(-50%,-8px)}to{opacity:1;transform:translate(-50%,0)}}@media (prefers-reduced-motion: reduce){[data-testid=\"check-alert\"]{animation:none!important}}"}</style>
            <div style={{ ...label, display: "flex", alignItems: "center", gap: 8, color: "#e5392d", fontWeight: 700 }}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3.5 2.5 20h19z" />
                <path d="M12 10v4.5M12 17.4v.1" />
              </svg>
              Check
            </div>
            <div data-testid="check-alert-text" style={{ marginTop: 7 }}>
              {named.length === 1 ? rich("The <b>{a}</b> can {verb} {yours} on the computer's next turn.", { a: named[0], verb, yours })
                : named.length === 2 ? rich("The <b>{a}</b> and the <b>{b}</b> can {verb} {yours} on the computer's next turn.", { a: named[0], b: named[1], verb, yours })
                  : t("Its pieces can crush {yours} on the computer's next turn.", { yours })}
            </div>
            <div data-testid="check-alert-advice" style={{ marginTop: 3, opacity: 0.75 }}>{advice}</div>
            <div style={{ display: "flex", alignItems: "stretch", gap: 10, marginTop: 11 }}>
              <button
                type="button"
                data-testid="check-alert-show"
                disabled={!lines.length}
                title="Play its move on the board"
                onClick={() => { frameCheckShow(checkView); setCheckShow((n) => n + 1); }}
                style={{ ...label, flex: 1, minHeight: 36, padding: "8px 10px", borderRadius: 9, border: `1.5px solid ${COLORS.charcoal}`, background: COLORS.charcoal, color: COLORS.cream, fontWeight: 600, cursor: lines.length ? "pointer" : "default", opacity: lines.length ? 1 : 0.5 }}
              >
                Show me {"▸"}
              </button>
              <button
                type="button"
                role="switch"
                aria-checked="true"
                data-testid="check-alert-off"
                title="Check alert: on. Turn it off here, or in the menu."
                onClick={() => { toggleCheckAlert(); setCheckOffNote(Date.now()); }}
                style={{ ...label, flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 7, minHeight: 36, padding: "8px 10px", borderRadius: 9, border: `1px solid ${COLORS.slateSoft}`, background: "transparent", color: COLORS.charcoal, cursor: "pointer" }}
              >
                Alert
                <span aria-hidden="true" style={{ width: 24, height: 14, borderRadius: 8, boxSizing: "border-box", position: "relative", flexShrink: 0, border: "1.5px solid currentColor" }}>
                  <span style={{ position: "absolute", top: 1.5, left: 11.5, width: 8, height: 8, borderRadius: "50%", background: "currentColor" }} />
                </span>
              </button>
            </div>
            {/* The turn held (checkHold): the two ways on. */}
            {checkHold && (
              <div style={{ display: "flex", alignItems: "stretch", gap: 10, marginTop: 10 }}>
                <button
                  type="button"
                  data-testid="check-alert-take-back"
                  title="Take this turn's moves back and move another way"
                  onClick={takeBackHeldTurn}
                  style={{ ...label, flex: 1, minHeight: 36, padding: "8px 10px", borderRadius: 9, border: "1.5px solid #e5392d", background: "#e5392d", color: "#fff", fontWeight: 600, cursor: "pointer" }}
                >
                  Take it back
                </button>
                <button
                  type="button"
                  data-testid="check-alert-end-turn"
                  title="End your turn as it is: the computer moves next"
                  onClick={endHeldTurn}
                  style={{ ...label, flex: 1, minHeight: 36, padding: "8px 10px", borderRadius: 9, border: `1.5px solid ${COLORS.charcoal}`, background: "transparent", color: COLORS.charcoal, fontWeight: 600, cursor: "pointer" }}
                >
                  End turn
                </button>
              </div>
            )}
          </div>
        );
      })()}
      {/* Put away, called back (user: "if a check alert is dismissed, but
          the user decides they want to view again before making their turn
          there needs to be a way to call it back"): a chip where the card
          was, while the same threat stands this turn; a tap brings the card
          back, marks and all. It goes with the danger, or the turn. */}
      {checkThreats && checkHidden && checkKey !== checkQuiet && (
        <button
          type="button"
          data-testid="check-alert-recall"
          title="Show the check alert again"
          aria-label="Check: show the alert again"
          onClick={() => setCheckDismissed("")}
          style={{
            position: "fixed",
            top: "calc(var(--ec-shell-top, env(safe-area-inset-top, 0px)) + 12px)",
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 13,
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            minHeight: 34,
            padding: "6px 13px 6px 10px",
            boxSizing: "border-box",
            borderRadius: 10,
            background: modalSurface,
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
            border: `1px solid ${COLORS.slateSoft}`,
            borderLeft: "4px solid #e5392d",
            boxShadow: "0 6px 18px rgba(0, 0, 0, 0.3)",
            color: "#e5392d",
            fontFamily: "'IBM Plex Mono', monospace",
            fontSize: 11,
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            fontWeight: 700,
            cursor: "pointer",
            animation: "ecCheckRecallIn 0.3s ease both",
          }}
        >
          <style>{"@keyframes ecCheckRecallIn{from{opacity:0;transform:translate(-50%,-6px)}to{opacity:1;transform:translate(-50%,0)}}@media (prefers-reduced-motion: reduce){[data-testid=\"check-alert-recall\"]{animation:none!important}}"}</style>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3.5 2.5 20h19z" />
            <path d="M12 10v4.5M12 17.4v.1" />
          </svg>
          Check
          <span style={{ color: COLORS.charcoal, fontWeight: 600 }}>Show again</span>
        </button>
      )}
      {checkOffNote > 0 && !checkAlert && (
        <div
          key={checkOffNote}
          data-testid="check-alert-note"
          role="status"
          style={{
            position: "fixed",
            top: "calc(var(--ec-shell-top, env(safe-area-inset-top, 0px)) + 12px)",
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 13,
            width: "max-content",
            maxWidth: "calc(100vw - 32px)",
            padding: "8px 12px",
            borderRadius: 8,
            background: modalSurface,
            border: `1px solid ${COLORS.slateSoft}`,
            boxShadow: "0 8px 24px rgba(0,0,0,0.3)",
            color: COLORS.charcoal,
            fontFamily: "'IBM Plex Sans', sans-serif",
            fontSize: 12.5,
            lineHeight: 1.35,
            textAlign: "center",
            pointerEvents: "none",
            animation: "ecUnusedNote 3.6s ease forwards",
          }}
        >
          <style>{"@keyframes ecUnusedNote{0%{opacity:0}8%{opacity:0.85}75%{opacity:0.85}100%{opacity:0}}"}</style>
          Check alert off. Turn it back on in the menu.
        </div>
      )}

      {!shell && !IN_APP && (document.fullscreenEnabled || document.documentElement.requestFullscreen) && (
        <button
          onClick={toggleFullscreen}
          data-fullscreen-toggle=""
          data-dim={focusMode ? "true" : "false"}
          aria-label={isFullscreen ? "Exit full screen" : "Enter full screen"}
          title={isFullscreen ? "Exit full screen" : "Enter full screen"}
          style={{
            position: "fixed",
            ...cornerStyle("fs"),
            zIndex: cornerControlsZ,
            width: 38,
            height: 38,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "transparent",
            border: "none",
            color: COLORS.slate,
            // (Faint, user: it stuck out; still there, and a hover lifts it.)
            opacity: cornerControlsCovered ? 0 : focusMode ? 0.12 : 0.22,
            pointerEvents: cornerControlsCovered ? "none" : "auto", visibility: cornerControlsCovered ? "hidden" : "visible",
            cursor: "pointer",
            transition: "opacity 0.5s ease, transform 1.1s ease",
          }}
          onMouseEnter={(e) => { if (!cornerControlsCovered) e.currentTarget.style.opacity = 0.8; }}
          onMouseLeave={(e) => { e.currentTarget.style.opacity = cornerControlsCovered ? 0 : focusMode ? 0.12 : 0.22; }}
        >
          {isFullscreen ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="4 14 10 14 10 20" />
              <polyline points="20 10 14 10 14 4" />
              <line x1="14" y1="10" x2="21" y2="3" />
              <line x1="3" y1="21" x2="10" y2="14" />
            </svg>
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 3 21 3 21 9" />
              <polyline points="9 21 3 21 3 15" />
              <line x1="21" y1="3" x2="14" y2="10" />
              <line x1="3" y1="21" x2="10" y2="14" />
            </svg>
          )}
        </button>
      )}

      {/* The Room view (a theme with freeCamera.dollhouse): a zoom-out
         glass above the full-screen button (beside it where the rules lie
         in the room and there's no How to play), any time, setup included:
         up over the room, the roof off, the whole of it below. (It was a
         little house, user: "It kind of makes people think, go home.
         That's not what this is ... it's to zoom up"; of six drawn, "Go
         with option 4, Zoom out".) Held off (roomLock: the den's phone,
         from the first ring till the receiver's back down): out of sight,
         not greyed (user, of it and the light bulb on the call: "should
         just simply be removed from this phone scene as they cannot be
         used anyway"; still disabled, its title saying why). */}
      {!shell && theme.freeCamera && theme.freeCamera.dollhouse && (
        <button
          type="button"
          data-testid="room-view-corner"
          data-active={viewMode === "room" ? "true" : "false"}
          data-dim={focusMode ? "true" : "false"}
          disabled={!!roomLock}
          onClick={roomView}
          aria-label={roomLock ? t("Zoom out: the Room view. {why}", { why: roomLock }) : "Zoom out: the Room view"}
          title={roomLock || "Zoom out: up over the whole room"}
          style={{
            position: "fixed", ...cornerStyle("room"), zIndex: cornerControlsZ, width: 38, height: 38,
            display: "flex", alignItems: "center", justifyContent: "center", background: "transparent", border: "none",
            color: COLORS.charcoal, opacity: cornerColumnCovered || roomLock ? 0 : viewMode === "room" ? 0.22 : focusMode ? 0.25 : 0.5,
            pointerEvents: cornerColumnCovered || roomLock ? "none" : "auto", visibility: cornerColumnCovered || roomLock ? "hidden" : "visible", cursor: viewMode === "room" ? "default" : "pointer", transition: "opacity 0.5s ease",
          }}
          onMouseEnter={(e) => { if (!cornerColumnCovered && !roomLock && viewMode !== "room") e.currentTarget.style.opacity = 1; }}
          onMouseLeave={(e) => { e.currentTarget.style.opacity = cornerColumnCovered || roomLock ? 0 : viewMode === "room" ? 0.22 : focusMode ? 0.25 : 0.5; }}
        >
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.6" />
            <path d="m15.5 15.5 5 5" />
            <path d="M7.4 10.5h6.2" />
          </svg>
        </button>
      )}

      {/* The theme's own corner action (theme.cornerAction): a ringed
         planet, the other realities; a second tap opens it (actionArmed:
         lit, a ring running down round it, and its words beside it). */}
      {!shell && cornerAction && (
        <div data-ec-arm="" style={{ position: "fixed", ...cornerStyle("action"), zIndex: cornerControlsZ, width: 38, height: 38, pointerEvents: "none", visibility: cornerColumnCovered ? "hidden" : "visible" }}>
          <style>{`@keyframes ecArmRun{from{stroke-dashoffset:0}to{stroke-dashoffset:113.1}}@keyframes ecArmIn{from{opacity:0;transform:translate(-6px,-50%)}to{opacity:1;transform:translate(0,-50%)}}@media (prefers-reduced-motion: reduce){[data-testid="action-corner-ring"] circle{animation:none!important}[data-testid="action-corner-confirm"]{animation:none!important}}`}</style>
          <button
            type="button"
            data-testid="action-corner"
            data-armed={actionArmed ? "true" : "false"}
            onClick={pressCornerAction}
            aria-label={actionArmed ? t(isCoarsePointer() ? "Tap again: {what}" : "Click again: {what}", { what: cornerAction.label }) : cornerAction.label}
            title={cornerAction.label}
            style={{
              position: "absolute", inset: 0, width: 38, height: 38,
              display: "flex", alignItems: "center", justifyContent: "center", background: "transparent", border: "none", padding: 0,
              color: COLORS.charcoal, opacity: cornerColumnCovered ? 0 : actionArmed ? 1 : focusMode ? 0.25 : 0.5,
              pointerEvents: cornerColumnCovered ? "none" : "auto", cursor: "pointer", transition: "opacity 0.5s ease",
            }}
            onMouseEnter={(e) => { if (!cornerColumnCovered) e.currentTarget.style.opacity = 1; }}
            onMouseLeave={(e) => { e.currentTarget.style.opacity = cornerColumnCovered ? 0 : actionArmed ? 1 : focusMode ? 0.25 : 0.5; }}
          >
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="5" />
              <ellipse cx="12" cy="12" rx="10.5" ry="3.6" transform="rotate(-22 12 12)" />
            </svg>
          </button>
          {actionArmed > 0 && (
            <>
              <svg key={`ring-${actionArmed}`} data-testid="action-corner-ring" width="38" height="38" viewBox="0 0 38 38" aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none", transform: "rotate(-90deg)" }}>
                <circle cx="19" cy="19" r="18" fill="none" stroke={COLORS.charcoal} strokeOpacity="0.18" strokeWidth="2" />
                <circle cx="19" cy="19" r="18" fill="none" stroke={COLORS.charcoal} strokeWidth="2" strokeLinecap="round" strokeDasharray="113.1" style={{ animation: `ecArmRun ${armMs()}ms linear both` }} />
              </svg>
              <span
                key={`words-${actionArmed}`}
                data-testid="action-corner-confirm"
                role="status"
                aria-live="polite"
                style={{
                  position: "absolute", left: 44, top: "50%", transform: "translate(0,-50%)", whiteSpace: "nowrap",
                  padding: "6px 10px", borderRadius: 6, background: COLORS.charcoal, color: COLORS.cream,
                  fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, fontWeight: 600, letterSpacing: "0.1em", textTransform: "uppercase",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.3)", animation: "ecArmIn 0.2s ease both",
                }}
              >
                {t(isCoarsePointer() ? "Tap again: {what}" : "Click again: {what}", { what: cornerAction.label })}
              </span>
            </>
          )}
        </div>
      )}

      {/* Focus (theme.focusMode): a circle in a frame of corners, beside
         the Room view glass; filled while it's on. */}
      {!shell && focusable && (
        <button
          type="button"
          data-testid="focus-corner"
          data-on={focusMode ? "true" : "false"}
          data-dim={focusMode ? "true" : "false"}
          onClick={toggleFocus}
          aria-pressed={focusMode}
          aria-label={focusMode ? "Leave focus" : "Focus on the board"}
          title={focusMode ? "Leave focus (F or Esc)" : "Focus: just the board (F)"}
          style={{
            position: "fixed", ...cornerStyle("focus"), zIndex: cornerControlsZ, width: 38, height: 38,
            display: "flex", alignItems: "center", justifyContent: "center", background: "transparent", border: "none",
            color: COLORS.charcoal, opacity: cornerColumnCovered ? 0 : focusMode ? 0.4 : 0.5,
            pointerEvents: cornerColumnCovered ? "none" : "auto", visibility: cornerColumnCovered ? "hidden" : "visible", cursor: "pointer", transition: "opacity 0.5s ease",
          }}
          onMouseEnter={(e) => { if (!cornerColumnCovered) e.currentTarget.style.opacity = 1; }}
          onMouseLeave={(e) => { e.currentTarget.style.opacity = cornerColumnCovered ? 0 : focusMode ? 0.4 : 0.5; }}
        >
          {/* A light bulb (the user): the room's lights on, it shines, rays
              all round; focus on, the lights are down: the bulb alone, out. */}
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 6.2a4.6 4.6 0 0 0-2.7 8.3c.6.5 1 1.1 1 1.8v.7h3.4v-.7c0-.7.4-1.3 1-1.8A4.6 4.6 0 0 0 12 6.2z" />
            <path d="M10.4 19.3h3.2M10.9 21.2h2.2" />
            {!focusMode && <path d="M12 1.6v2M5.1 4.4l1.4 1.4M18.9 4.4l-1.4 1.4M2.6 10.8h2M19.4 10.8h2M4.9 16.9l1.4-1.2M19.1 16.9l-1.4-1.2" />}
          </svg>
        </button>
      )}

      {/* Now playing (theme.music): while a record's on and the stereo's
         panel is away, a small chip to pause it or turn it down without
         going over to the stereo. The slider is the Music channel's own
         (the sound menu's), so all the way left is off; the title opens
         the stereo's panel. */}
      {music && musicNow && !musicPanel && (() => {
        const tr = music.tracks().find((t) => t.id === musicNow);
        const ch = music.channel;
        const vol = ch ? levelOf(ch) : 1;
        // Away under the dock's open panel (on a phone it would sit on the
        // panel's rows, seen through its frosted glass); in the phone
        // layout, under its open menu sheet (a rule below, on the page's
        // ec-shell-menu-open).
        const hidden = !shell && (musicChipCovered || (musicChipCompact && dockView === "panel"));
        const folded = musicChipCompact && !musicChipOpen;
        return (
          <div
            ref={musicChipRef}
            data-testid="music-chip"
            data-paused={musicPaused ? "true" : "false"}
            data-folded={folded ? "true" : "false"}
            data-dim={focusMode ? "true" : "false"}
            role="group"
            aria-label="Now playing"
            style={{
              position: "fixed",
              // In front of the floating dock piece (15): paused, the chip
              // opens out to its slider, which the spinning piece covered
              // on a phone before a game (user). A firmer shadow sets it
              // in front.
              zIndex: Math.max(cornerControlsZ, 16),
              ...(shell ? { left: 12, bottom: "calc(var(--ec-shell-bottom, 72px) + 8px)" } : { left: 18, bottom: musicChipBottom + musicChipLift }),
              width: folded ? 30 : musicChipCompact ? Math.min(MUSIC_CHIP_W, viewportW - 36) : MUSIC_CHIP_W,
              boxSizing: "border-box", height: musicChipCompact ? 30 : 32, overflow: "hidden",
              display: "flex", alignItems: "center", gap: 6, padding: folded ? "0 1px" : "0 10px 0 2px",
              background: modalSurface, border: `1px solid ${COLORS.slateSoft}`, borderRadius: 999,
              boxShadow: "0 4px 14px rgba(0,0,0,0.38), 0 1px 3px rgba(0,0,0,0.3)", color: COLORS.charcoal,
              fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12,
              opacity: hidden ? 0 : focusMode ? 0.4 : musicPaused ? 1 : 0.92,
              pointerEvents: hidden ? "none" : "auto", transition: "opacity 0.5s ease, width 0.28s ease, bottom 0.3s ease",
            }}
          >
            <style>{'html.ec-shell-menu-open [data-testid="music-chip"] { opacity: 0 !important; pointer-events: none !important; }'}</style>
            <button
              type="button"
              data-testid="music-chip-toggle"
              aria-label={folded ? "Now playing: pause or turn it down" : musicPaused ? "Play the music" : "Pause the music"}
              title={folded ? "Music" : musicPaused ? trIn("Play", "music") : "Pause"}
              onClick={() => { if (folded) setMusicChipOpen(true); else pauseTrack(!musicPaused); }}
              style={{ flex: "none", width: 26, height: 26, borderRadius: 999, border: "none", background: "transparent", color: "inherit", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                {musicPaused ? <path d="M7 4.5v15l12.5-7.5z" /> : <path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" />}
              </svg>
            </button>
            {!folded && (
            <button
              type="button"
              data-testid="music-chip-title"
              title="The stereo"
              onClick={() => setMusicPanel(true)}
              style={{ flex: 1, minWidth: 0, border: "none", background: "transparent", color: "inherit", cursor: "pointer", font: "inherit", padding: 0, textAlign: "left", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", opacity: musicPaused && !musicChipCompact ? 0.6 : 1 }}
            >{tr ? tr.title : "Music"}</button>
            )}
            {!folded && (
            <input
              type="range"
              data-testid="music-chip-volume"
              aria-label="Music volume"
              title="Music volume"
              min={0} max={100} step={1}
              value={Math.round(vol * 100)}
              onChange={(e) => { if (ch) setChannelLevel(ch, Number(e.target.value) / 100); }}
              style={{ flex: "none", width: 64, margin: 0, accentColor: COLORS.charcoal, cursor: "pointer" }}
            />
            )}
          </div>
        );
      })()}

      {/* How to play: always on screen, beside the full-screen button,
         so the rules are never more than one tap away. Opens the rules
         at the Quick card. Not where the rules lie in the room
         (rulesInRoom): there they're the leaflet on the table, nor while
         a theme asks it away (setupExtras.hideHowToPlay: Futuris's
         Singularity). */}
      {!shell && !noHowTo && !(setupExtras && setupExtras.hideHowToPlay) && (
      <button
        type="button"
        data-testid="how-to-play"
        data-dim={focusMode ? "true" : "false"}
        aria-label="How to play"
        title="How to play"
        onClick={() => openRulesAt("quick")}
        style={{
          position: "fixed",
          ...cornerStyle("howto"),
          zIndex: cornerControlsZ,
          height: 38,
          display: "flex",
          alignItems: "center",
          gap: 7,
          padding: "0 6px",
          background: "transparent",
          border: "none",
          color: COLORS.charcoal,
          opacity: cornerColumnCovered ? 0 : 0.6,
          pointerEvents: cornerColumnCovered ? "none" : "auto", visibility: cornerColumnCovered ? "hidden" : "visible",
          cursor: "pointer",
          fontFamily: "'IBM Plex Sans', sans-serif",
          fontSize: 12.5,
          fontWeight: 500,
          transition: "opacity 0.5s ease",
        }}
        onMouseEnter={(e) => { if (!cornerColumnCovered) e.currentTarget.style.opacity = 1; }}
        onMouseLeave={(e) => { e.currentTarget.style.opacity = cornerColumnCovered ? 0 : 0.6; }}
        onFocus={(e) => { if (!cornerColumnCovered) e.currentTarget.style.opacity = 1; }}
        onBlur={(e) => { e.currentTarget.style.opacity = cornerColumnCovered ? 0 : 0.6; }}
      >
        {/* On a narrow screen only the "?" shows, clear of the points
            counter at the bottom centre. */}
        <style>{"@media (max-width: 560px){.ec-howto-label{display:none}}"}</style>
        <span aria-hidden="true" style={{ width: 17, height: 17, borderRadius: "50%", border: "1.5px solid currentColor", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, boxSizing: "border-box" }}>?</span>
        <span className="ec-howto-label">How to play</span>
      </button>
      )}

      {/* Dock piece — an idle, physically-interactive 3D preview of the
         player's own Cabeza (see the effects above), standing in for
         the panel below whenever dockView isn't "panel". Always
         mounted — its own Three.js scene/render loop never tears down
         across a view switch, only this wrapper's position/size/
         opacity change — so the idle spin and any in-flight drag
         momentum are never reset by opening or closing the dock. */}
      <div
        ref={dockPieceMountRef}
        data-dock-piece=""
        onPointerDown={handleDockPiecePointerDown}
        onPointerMove={handleDockPiecePointerMove}
        onPointerUp={handleDockPiecePointerUp}
        onPointerLeave={handleDockPiecePointerLeave}
        onPointerEnter={handleDockPieceHoverStart}
        data-dock-call={dockCall ? "true" : undefined}
        style={shell || setOut ? { ...dockPieceStyle, display: "none" } : dockPieceStyle}
      />

      {/* After a game, the corner piece calling (dockCall above): a pool
         of its world's light breathing behind it, its own layer (the
         piece's frame is clipped to the piece's outline, which would cut
         a glow drawn there off at its edge), centred on the corner box
         (dockPieceStyle: 120x106 at calc(100% - 108px), -10px; on a
         computer's screen all 1.75x, dockCornerK, the glow too); and the
         piece glowing at its edge. Still, for a reader who wants no
         motion. Gone with the rest in a cut-scene (the rule above the
         points counter) and wherever there's no game. */}
      {dockCall && (
        <>
          <style>{`[data-testid="dock-call-aura"]{position:fixed;z-index:1;pointer-events:none;border-radius:50%;width:${Math.round(156 * dockCornerK)}px;height:${Math.round(156 * dockCornerK)}px;left:calc(100% - ${Math.round(126 * dockCornerK)}px);bottom:-${Math.round(35 * dockCornerK)}px;background:radial-gradient(circle,color-mix(in srgb,var(--ec-dock-glow) 62%,transparent) 0%,color-mix(in srgb,var(--ec-dock-glow) 30%,transparent) 34%,color-mix(in srgb,var(--ec-dock-glow) 10%,transparent) 54%,transparent 70%);animation:ecDockCallAura 2.4s ease-in-out infinite}
@keyframes ecDockCallAura{0%,100%{opacity:.5;transform:scale(.86)}50%{opacity:1;transform:scale(1.06)}}
[data-dock-piece][data-dock-call="true"] canvas{animation:ecDockCallHalo 2.4s ease-in-out infinite}
@keyframes ecDockCallHalo{0%,100%{filter:brightness(1.06) drop-shadow(0 0 1.5px var(--ec-dock-glow))}50%{filter:brightness(1.22) drop-shadow(0 0 4px var(--ec-dock-glow))}}
@media (prefers-reduced-motion: reduce){[data-testid="dock-call-aura"]{animation:none;opacity:.85}[data-dock-piece][data-dock-call="true"] canvas{animation:none;filter:brightness(1.12) drop-shadow(0 0 3px var(--ec-dock-glow))}}`}</style>
          <div data-testid="dock-call-aura" aria-hidden="true" style={{ ["--ec-dock-glow"]: dockGlow }} />
        </>
      )}

      {/* The dock — every non-board control, floating as one compact
         panel instead of a full-height card. Removing the canvas (now
         a fixed sibling above) and the masthead (now its own floating
         element above) from this element's children is the entire
         change: everything below still lays out exactly as it did
         inside the old card, it just now sizes to its own content
         instead of stretching to fill the viewport.
         Shorter but wider than its first version, per feedback, and
         only actually visible/interactive while dockView is "panel" —
         opening/closing crossfades against the dock piece above via
         the shared 320ms transition on opacity/scale, rather than the
         two ever being shown at literally the same instant. */}
      <div
        ref={cardRef}
        data-testid="dock-panel"
        data-open={dockView === "panel"}
        // (A new player's first look: all but See the pieces and Try a
        // Game held back, firstLook.)
        data-first-look={firstLook || undefined}
        style={{
          position: "fixed",
          left: "50%",
          bottom: 20,
          transform: `translateX(-50%) scale(${dockView === "panel" ? 1 : 0.92})`,
          // Per feedback, the pre-game panel (Sound/Full Screen/
          // Opponent/Anomaly/Begin Game only — see maxHeight's own
          // pre-game comment below) reads as unnecessarily wide at the
          // full gameplay/post-game width, which exists for the wider
          // status bar and Move Log content those states actually
          // have. Shared chassis markup, so this narrows it identically
          // for every theme. Fixed at 480px pre-game regardless of
          // aiPlayer now — the Opponent picker and Difficulty no longer
          // ever share one line (picking an AI side collapses the
          // former into a compact Back control, handing Difficulty the
          // freed space — see that row's own comment), so there is no
          // longer a wider "both on one line" case to make room for.
          // Widening it there used to also visibly resize the whole
          // dock the instant an AI side was picked, which read as an
          // unexplained jump per feedback — fixed by simply not doing
          // that anymore, not by re-deriving a new width. Mid-game
          // (declutter) is its own case too, per feedback — its content
          // (the status bar, the two view buttons, End Active Game) is
          // far sparser than the post-game Move Log panel that also
          // uses this "not setup" branch, and read as unnecessarily
          // large at the full 880px.
          width: awaitingBegin
            ? "min(480px, 92vw)"
            : "min(560px, 92vw)",
          /* Pre-game only: shrunk by roughly the row (button + its
             marginTop/paddingTop/border) that Begin Game and Futuris's
             Anomaly used to occupy on their own line below the Opponent
             row, before both moved up into it (see there). Every other
             state keeps the original cap — the post-game Move Log/New
             Game row still uses that same bottom row. */
          maxHeight: awaitingBegin ? "calc(42vh - 56px)" : "42vh",
          overflowY: "auto",
          zIndex: 10,
          opacity: dockView === "panel" ? 1 : 0,
          pointerEvents: dockView === "panel" ? "auto" : "none",
          // 500ms per feedback ("click outside...closing it, with .5
          // second fade-out") — was 320ms.
          transition: "opacity 500ms ease, transform 500ms ease",
          background: hexToRgba(COLORS.cream, 0.82),
          border: `1px solid ${COLORS.slateSoft}`,
          borderRadius: 14,
          boxShadow: "0 12px 48px rgba(0,0,0,0.35)",
          backdropFilter: "blur(16px)",
          WebkitBackdropFilter: "blur(16px)",
          // Extra bottom padding reserves a dedicated footer strip for
          // the Sound On/Off icon (see it near this div's own closing
          // tag) — every row above sits inside the ORIGINAL 16px
          // bottom padding same as before, so the icon's corner spot
          // never overlaps whichever row currently happens to end at
          // the panel's own right edge (e.g. Full Screen during
          // declutter), regardless of which rows are showing.
          // (A theme whose frame sits inside the panel's edge, the Parrish
          // looks' gold line 9px in, lifts the strip and everything in it
          // by --ec-dock-foot-lift, so the names and the switches clear
          // the line; user: "the bottom of the box should be extended
          // down a little bit further. The root words at the bottom seem
          // a bit cramped".)
          padding: theme.hasAudio ? "14px 20px calc(40px + var(--ec-dock-foot-lift, 0px))" : "14px 20px calc(16px + var(--ec-dock-foot-lift, 0px))",
          // The phone layout's bars replace the dock (MobileShell below).
          display: shell ? "none" : "flex",
          flexDirection: "column",
        }}
      >
        {/* What a new player's first look holds back (firstLock): in
           sight, faded, not to be pressed; the corner switches, quiet
           already, further. */}
        {firstLook && <style>{'[data-first-lock]{opacity:.32!important;pointer-events:none!important;cursor:default!important;transition:opacity .3s ease}[data-first-lock="icon"]{opacity:.16!important}'}</style>}

        {/* Brief, obtrusive confirmation the instant an AI side is
           picked — per feedback, the collapsed Back+Difficulty row
           above shows the choice was REGISTERED, but not clearly WHICH
           side, unless a player thinks to press Back and check. This
           sits on top of the whole panel (position:absolute, not a
           flex child, so it doesn't participate in — or disturb — the
           column layout of everything else in here) rather than
           quietly updating in place, then fades itself out on its own
           — see aiJustSelected's own comment for the timing. Uses
           playerButtonStyle's own bodyDark/bodyLight convention so
           "which side" reads instantly from color alone, the same cue
           every other player-color chip in this UI already uses. */}
        <div
          aria-hidden={aiJustSelected == null}
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 30,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(10, 12, 16, 0.55)",
            backdropFilter: "blur(3px)",
            WebkitBackdropFilter: "blur(3px)",
            borderRadius: 14,
            opacity: aiJustSelected ? 1 : 0,
            pointerEvents: "none",
            transition: aiJustSelected ? "opacity 160ms ease" : "opacity 500ms ease 250ms",
          }}
        >
          {aiJustSelected && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "12px 22px",
                borderRadius: 999,
                ...sideFill(aiJustSelected),
                boxShadow: "0 8px 28px rgba(0,0,0,0.4)",
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: "50%",
                  // The actual player color (dark piece = a dark dot,
                  // light piece = a light dot), not currentColor — that
                  // tracked the pill's TEXT color instead, which is
                  // chosen for contrast against the pill's own
                  // background and so is the opposite of the color this
                  // dot is supposed to represent (came out as a black
                  // dot for "Light" and a white dot for "Dark"). The
                  // pill's own background is this same player color, so
                  // a border in the (contrasting) text color keeps the
                  // dot visible as its own distinct shape rather than
                  // blending into the pill it sits on.
                  background: sideFill(aiJustSelected).background,
                  border: "1.5px solid currentColor",
                  boxSizing: "border-box",
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: 13,
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  whiteSpace: "nowrap",
                }}
              >
                AI Opponent: {sideName(aiJustSelected)}
              </span>
            </div>
          )}
        </div>

        {/* Status bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            /* Fixed height, not padding-driven. The Stop here / Undo turn
               buttons are taller than the status text, so without this
               the row would grow when they appeared mid-turn and shrink
               when the turn ended. That no longer risks shifting the
               whole page the way it used to (the card doesn't resize
               based on its own content anymore — see the flex
               architecture above), but it would still mean the canvas
               below quietly resizing on almost every turn as this row's
               height flickered, which is its own small distraction
               worth avoiding during normal play. */
            height: 36,
            padding: "0 14px",
            marginBottom: 6,
            border: `1px solid ${isPlaying ? COLORS.slateSoft : COLORS.charcoal}`,
            background: COLORS.creamAlt,
            boxSizing: "border-box",
            flexShrink: 0,
          }}
        >
          <div
            // Only a control while a game hasn't begun — mid-game this
            // is a plain readout again, and toggleStartingPlayer no-ops.
            role={awaitingBegin && !firstLook ? "button" : undefined}
            tabIndex={awaitingBegin && !firstLook ? 0 : undefined}
            data-testid="turn-status"
            // (Whose move, as the game says it, whatever the theme calls
            // the sides: for tests.)
            data-side={currentPlayer}
            title={awaitingBegin && !firstLook ? "Tap to switch which side moves first" : undefined}
            onClick={firstLook ? undefined : toggleStartingPlayer}
            onKeyDown={(e) => {
              if (!awaitingBegin || firstLook) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggleStartingPlayer();
              }
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              minWidth: 0,
              cursor: awaitingBegin && !firstLook ? "pointer" : "default",
              // Keeps the tap target a comfortable size without changing
              // the row's own fixed height or the text's position.
              alignSelf: "stretch",
              userSelect: "none",
            }}
          >
            <span
              ref={shell ? undefined : turnHaloRef}
              aria-hidden="true"
              style={{
                width: 13,
                height: 13,
                flexShrink: 0,
                borderRadius: "50%",
                // bodyDark/bodyLight, not the raw charcoal/cream ink
                // tokens — see the same fix on the move-log column
                // headers below for why (Futuris's charcoal/cream are
                // inverted for its own dark UI).
                background: sideFill(currentPlayer).background,
                border: `1.5px solid ${COLORS.charcoal}`,
              }}
            />
            <span
              ref={shell ? undefined : turnLabelRef}
              style={{
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: 11.5,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                color: COLORS.charcoal,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {statusText}
            </span>
          </div>
          <div
            style={{
              display: "flex",
              gap: 8,
              flexShrink: 0,
              /* Reserved width: these buttons appear and disappear mid-turn,
                 and without a fixed slot their arrival resizes the card and
                 shifts the canvas. Zero pre-game specifically — none of
                 Stop here/Undo move/Undo turn can ever render while
                 awaitingBegin (all three require a game already under
                 way or turn history to exist), so reserving 186px then
                 was pure dead space squeezing the turn-status text on
                 the left into truncating ("DARK TO MOVE" clipped to
                 "DAR…") on a narrow phone — confirmed via screenshot. */
              minWidth: awaitingBegin
                ? 0
                : isPlaying && turnLocked && currentPlayer !== foeSide
                ? 186
                : !turnLocked && turnHistory.length > 0
                ? (undoMoveBack ? 214 : 104)
                : 0,
              justifyContent: "flex-end",
              marginLeft: "auto",
            }}
          >
            {isPlaying && turnLocked && currentPlayer !== foeSide && !replaying && shadowEntries.length > 0 && (
              <button className="ec-btn" data-testid="end-turn-dock" onClick={handleEndTurnClick} style={playerButtonStyle(currentPlayer)}>
                End turn
              </button>
            )}
            {canUndoMoveNow && (
              <button className="ec-btn" data-testid="undo-move-dock" onClick={handleUndoMove} disabled={!!(busy || aiThinking)} style={ghostButtonStyle()}>
                Undo move
              </button>
            )}
            {!turnLocked && !awaitingBegin && !replaying && turnHistory.length > 0 && !online && (
              <button
                className="ec-btn"
                data-testid="undo-turn"
                onClick={handleUndoLastTurn}
                disabled={busy || aiThinking || !!anim.current}
                style={{
                  ...ghostButtonStyle(),
                  opacity: busy || aiThinking || anim.current ? 0.5 : 1,
                  cursor: busy || aiThinking || anim.current ? "default" : "pointer",
                }}
              >
                Undo turn
              </button>
            )}
          </div>
          {/* The language on a phone, at the line's end (langInFoot: on a
             computer it's among the foot icons). Its list opens upward. */}
          {!langInFoot && (
            <LanguageBadge
              ink={COLORS.charcoal}
              muted={COLORS.slate}
              surface={modalSurface}
              hair={COLORS.slateSoft}
              style={{ marginLeft: -6, marginRight: -8 }}
            />
          )}
        </div>

        {/* By the moment (user: the old panel was a relic, cluttered).
           After a game: one big button for the next game (the line in the
           theme's own voice over it is gone: flavour, user, below), and
           quiet links for the rest
           (the move log, plain rules after a custom game, and the next
           game's opponent folded under one link). In play and after: the
           camera views as one small segmented row, Focus beside them, and
           in play End game as a quiet link at its end. */}
        {!awaitingBegin && !declutter && (
          <div data-dock-moment="over" style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 4, flexShrink: 0 }}>
            {/* (No line in the world's own voice after a game any more,
               "Set in stone.", "Well played." and the rest; user: "I don't
               think this is an actual button. This looks like just flavor
               text. We don't need this. Remove it. If there's anything
               similar to this on any other board, if it's just there for
               flavor text, get rid of it." Only what's news: the other
               player gone from an online game.) */}
            {online && online.status === "gone" && (
              <div data-testid="dock-caption" data-dock-role="caption" style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontStyle: "italic", fontSize: 13, color: COLORS.slate, textAlign: "center", lineHeight: 1.3 }}>
                The other player left.
              </div>
            )}
            <button
              className="ec-btn"
              data-testid="new-game"
              data-dock-role="primary"
              title={online && online.role === "guest" && online.status !== "gone" ? "The host starts the next game" : "New game"}
              disabled={!!(online && online.role === "guest" && online.status !== "gone")}
              onClick={handleNewGameClick}
              style={{
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: 12.5,
                letterSpacing: "0.16em",
                textTransform: "uppercase",
                color: COLORS.cream,
                background: COLORS.charcoal,
                border: `1.5px solid ${COLORS.charcoal}`,
                padding: "12px 16px",
                width: "100%",
                cursor: "pointer",
              }}
            >
              {dockWords.newGame}
            </button>
            <div data-dock-role="links" style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", columnGap: 14, rowGap: 4 }}>
              <button className="ec-btn" data-testid="move-log" data-dock-role="link" title="Move log" onClick={openMoveLog} style={dockLinkStyle()}>
                {dockWords.moveLog}
              </button>
              {currentVariants && !rulesChoice && (
                <button className="ec-btn" data-testid="reset-rules" data-dock-role="link" title="Plain rules for the next game" onClick={handleResetRules} style={dockLinkStyle()}>
                  {dockWords.plainRules}
                </button>
              )}
              {rulesChoice && (
                <button className="ec-btn" data-testid="change-rules" data-dock-role="link" title="El Cabeza or Cabeza Nova for the next game" onClick={askChangeRules} style={dockLinkStyle()}>
                  Change rules
                </button>
              )}
              <button
                className="ec-btn"
                data-testid="next-game"
                data-dock-role="link"
                aria-expanded={nextOpen}
                title="Who plays the next game"
                onClick={() => setNextOpen((v) => !v)}
                style={dockLinkStyle()}
              >
                {dockWords.nextGame}: {aiPlayer ? t("You vs {level} AI", { level: AI_DIFFICULTY[aiDifficulty].label }) : "Human"} {nextOpen ? "\u25B4" : "\u25BE"}
              </button>
            </div>
          </div>
        )}
        {!awaitingBegin && (
          <div data-dock-role="view-row" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: declutter ? "space-between" : "center", gap: 8, marginTop: 10, flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div role="group" aria-label="Camera" data-dock-role="views" style={{ display: "inline-flex", border: `1.5px solid ${COLORS.slateSoft}`, borderRadius: 4, overflow: "hidden" }}>
                {[
                  { key: "player", label: dockWords.views[0], title: "Current player's view", on: recenterView, testid: "view-player" },
                  { key: "top", label: dockWords.views[1], title: "Top-down view", on: () => topDownView(), testid: "view-top" },
                  ...(theme.freeCamera && theme.freeCamera.dollhouse ? [{ key: "room", label: dockWords.views[2], title: roomLock ? t("Room view: {why}", { why: roomLock }) : "Room view: the whole room, the roof off", on: roomView, testid: "room-view", off: !!roomLock }] : []),
                ].map((v, i) => (
                  <button
                    key={v.key}
                    className="ec-btn"
                    data-testid={v.testid}
                    data-dock-role="view"
                    aria-pressed={viewMode === v.key}
                    title={v.title}
                    disabled={!!v.off}
                    onClick={v.on}
                    style={{
                      fontFamily: "'IBM Plex Mono', monospace",
                      fontSize: 10.5,
                      letterSpacing: "0.12em",
                      textTransform: "uppercase",
                      padding: "7px 11px",
                      border: "none",
                      borderLeft: i ? `1px solid ${COLORS.slateSoft}` : "none",
                      background: viewMode === v.key ? hexToRgba(COLORS.charcoal, 0.1) : "transparent",
                      color: COLORS.charcoal,
                      cursor: v.off ? "not-allowed" : "pointer",
                      opacity: v.off ? 0.4 : 1,
                    }}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
              {/* Focus: a switch beside the camera views (on a phone the
                 dock is the menu, so this is its way in). */}
              {focusable && (
                <button
                  className="ec-btn"
                  role="switch"
                  aria-checked={focusMode}
                  data-testid="focus-switch"
                  data-dock-role="focus"
                  title="Focus: the room dims, the board stays lit"
                  onClick={toggleFocus}
                  style={{ ...dockLinkStyle(), display: "inline-flex", alignItems: "center", gap: 7, textDecoration: "none" }}
                >
                  {dockWords.focus}
                  <span aria-hidden="true" style={{ width: 24, height: 14, borderRadius: 8, boxSizing: "border-box", position: "relative", flexShrink: 0, border: "1.5px solid currentColor", opacity: focusMode ? 1 : 0.55, transition: "opacity 180ms ease" }}>
                    <span style={{ position: "absolute", top: 1.5, left: focusMode ? 11.5 : 1.5, width: 8, height: 8, borderRadius: "50%", background: "currentColor", transition: "left 180ms ease" }} />
                  </span>
                </button>
              )}
              {/* Hide controls (user: "Add a keyboard equivalent of the
                 four-finger tap: the H key ... Make it findable, since we
                 don't do hidden gestures"): the board alone, everything
                 over it put away till H, Escape or four fingers bring it
                 back (chassis/idle-fade.js). The menu ring and the phone
                 bar's menu read it from here. */}
              {controlsHideable && (
                <button
                  className="ec-btn"
                  data-testid="hide-controls"
                  data-dock-role="hide"
                  title="The board alone: H, Esc or a four-finger tap brings the controls back"
                  onClick={hideControlsNow}
                  style={{ ...dockLinkStyle(), textDecoration: "none" }}
                >
                  {t("Hide controls")}{" \u00b7 H"}
                </button>
              )}
              {/* The check alert, in play against the computer. */}
              {declutter && aiPlayer && checkSwitch("check-alert-switch")}
            </div>
            {declutter && (
              <button className="ec-btn" data-testid="end-game" data-dock-role="link" title="End this game" onClick={handleEndActiveGame} style={dockLinkStyle()}>
                {dockWords.endGame}{" \u203A"}
              </button>
            )}
          </div>
        )}

        {/* Opponent settings — in setup, and after a game under "Next game" */}
        {!declutter && (awaitingBegin || nextOpen) && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-start",
            gap: 8,
            marginTop: 10,
            flexShrink: 0,
          }}
        >
          {/* Opponent selection is a two-state sequential flow, not a
             single crowded line: picking an AI side collapses the
             Human/AI-dark/AI-light picker into a compact Back control
             (curved arrow) and hands its freed space to Difficulty,
             rather than cramming both groups onto one row behind a
             horizontal scrollbar. Only one of the two branches below
             is ever mounted, so there's no width for either state to
             overflow — no overflowX/scroll needed. */}
          {/* gap trimmed 8 -> 5 per feedback that Easy/Medium/Hard could
             wrap onto a second line on a narrow real device (this
             sandbox's own test render, lacking network access to load
             the real IBM Plex Mono face, under-measures this row's
             true width — see the Difficulty buttons' own padding/
             letter-spacing trims below for the same reason: several
             small margin cuts here rather than chasing one exact
             pixel threshold that isn't reliably measurable locally). */}
          <div ref={diffRowRef} data-testid="opponent-row" {...firstLock} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 5, maxWidth: "100%" }}>
          {showOpponentPicker ? (
            <>
              <span
                style={{
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: 10,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  color: COLORS.slate,
                  marginRight: 2,
                  flexShrink: 0,
                }}
              >
                Opponent
              </span>
              <button
                className="ec-btn"
                // (Which of the three is the pick, for a theme's own way of
                // showing it and for screen readers.)
                data-opponent="human"
                aria-pressed={aiPlayer === null}
                disabled={busy || aiThinking || turnLocked || firstLook}
                onClick={handleHumanButtonClick}
                style={{
                  ...playerButtonStyle(humanStartSide),
                  /* Opacity reads the ACTUAL current selection now, not
                     just "always active" — reachable via Back with
                     aiPlayer still set to a chosen AI side, so this
                     needs to correctly show as NOT the current pick
                     in that case rather than always reading as active. */
                  ...pickedMark(aiPlayer === null),
                  flexShrink: 0,
                  cursor: busy || aiThinking || turnLocked ? "default" : "pointer",
                }}
              >
                Human
              </button>
              {[
                { label: "AI", value: "dark", side: "dark" },
                { label: "AI", value: "light", side: "light" },
              ].map((opt) => {
                const locked = busy || aiThinking || turnLocked || firstLook;
                const isActive = aiPlayer === opt.value;
                return (
                  <button
                    key={opt.value}
                    className="ec-btn"
                    data-opponent={`ai-${opt.value}`}
                    aria-pressed={isActive}
                    disabled={locked}
                    onClick={() => {
                      selectOpponent(opt.value);
                      setShowOpponentPicker(false);
                      setAiJustSelected(opt.value);
                    }}
                    style={{
                      ...aiSideButtonStyle(opt.side),
                      // Reads the current selection — see Human's own
                      // opacity comment just above for why this can no
                      // longer be a flat, always-inactive 0.35.
                      ...pickedMark(isActive),
                      cursor: locked ? "default" : "pointer",
                      flexShrink: 0,
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
              {/* Online (chassis/online.js): another person, over the game's
                 server. The panel below takes the row, as Difficulty does. */}
              <button
                className="ec-btn"
                data-opponent="online"
                aria-pressed={!!online}
                disabled={busy || aiThinking || turnLocked || firstLook}
                onClick={() => { setOnlineView(online ? (online.role === "host" ? "host" : "join") : "menu"); setShowOpponentPicker(false); }}
                style={{ ...ghostButtonStyle(), ...pickedMark(!!online), flexShrink: 0, cursor: busy || aiThinking || turnLocked ? "default" : "pointer" }}
              >
                Online
              </button>
            </>
          ) : onlineView ? (
            renderOnlinePanel()
          ) : (
            <>
              <button
                className="ec-btn"
                data-ec-diff-back=""
                aria-label="Back to opponent selection"
                title="Back to opponent selection"
                disabled={busy || aiThinking || turnLocked || firstLook}
                // Only shows the picker again — does NOT touch aiPlayer
                // (selectOpponent(null) used to, resetting the choice
                // back to Human). Per feedback, Back is for double-
                // checking which side you picked, not for undoing it;
                // the actual selection stays exactly as it was until
                // the player deliberately clicks a different option.
                onClick={() => setShowOpponentPicker(true)}
                style={{
                  ...ghostButtonStyle(),
                  flexShrink: 0,
                  width: 32,
                  height: 32,
                  padding: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: busy || aiThinking || turnLocked ? "default" : "pointer",
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="9 14 4 9 9 4" />
                  <path d="M20 20v-7a4 4 0 0 0-4-4H4" />
                </svg>
              </button>
              {diffLabelAbove ? (
                <div data-ec-diff-group="" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, minWidth: 0 }}>
                  <span
                    data-ec-diff-label=""
                    style={{
                      fontFamily: "'IBM Plex Mono', monospace",
                      fontSize: 10,
                      letterSpacing: "0.08em",
                      textTransform: "uppercase",
                      color: COLORS.slate,
                      margin: 0,
                      flexShrink: 0,
                      lineHeight: 1,
                      // A thin line out from either side, the width of
                      // the three (user: to show it covers all three).
                      alignSelf: "stretch",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      whiteSpace: "nowrap",
                    }}
                  >
                    <span aria-hidden="true" style={{ flex: "1 1 0", minWidth: 8, height: 1, background: "currentColor", opacity: 0.45 }} />
                    Difficulty
                    <span aria-hidden="true" style={{ flex: "1 1 0", minWidth: 8, height: 1, background: "currentColor", opacity: 0.45 }} />
                  </span>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 5 }}>
                    {diffButtons}
                  </div>
                </div>
              ) : (
                <>
                  <span
                    data-ec-diff-label=""
                    style={{
                      fontFamily: "'IBM Plex Mono', monospace",
                      fontSize: 10,
                      letterSpacing: "0.08em",
                      textTransform: "uppercase",
                      color: COLORS.slate,
                      margin: 0,
                      flexShrink: 0,
                    }}
                  >
                    Difficulty
                  </span>
                  {diffButtons}
                </>
              )}
            </>
          )}
          </div>

          {/* The check alert, against the computer (user: in the game's
              setup as well as the in-game menu). */}
          {aiPlayer && checkSwitch("check-alert-setup", firstLook)}

          {/* Starting position: Standard, or Manual (set out before the
              game; the other side mirrors yours). */}
          {awaitingBegin && startRow}

          {/* Begin Game (and, for a theme with setup extras of its own
              — Futuris's Anomaly button — that whole extras row) on its
              own line below Opponent/Difficulty, rather than crowding
              the same line — classier, and reads as "commit" only once
              the opponent configuration above it is settled. */}
          {awaitingBegin &&
            (() => {
              const beginGameButton = (
                <button
                  key="begin"
                  className="ec-btn"
                  data-dock-role="begin"
                  onClick={beginOrSetOut}
                  disabled={!!(online && online.role === "guest")}
                  style={{
                    ...playerButtonStyle(currentPlayer),
                    fontSize: 11,
                    letterSpacing: "0.14em",
                    padding: "9px 16px",
                    // A theme WITH extras (Futuris's Anomaly button) lays
                    // this out sharing a never-wrapping row evenly with
                    // its sibling there — see renderSetupExtras — so it
                    // needs the matching "1 1 0" flex, not a plain
                    // "1 0 auto" fill (which is for the OTHER branch:
                    // themes without extras, where this is the sole
                    // button in its own full-width wrapper below).
                    flex: theme.renderSetupExtras ? "1 1 0" : "1 0 auto",
                    minWidth: theme.renderSetupExtras ? 0 : undefined,
                  }}
                >
                  {online && online.role === "guest" ? "Waiting for the host\u2026" : startsByHand ? "Place my pieces" : beginLabel}
                </button>
              );
              const extras = theme.renderSetupExtras && theme.renderSetupExtras({ beginGameButton, ...setupExtras, firstLook });
              return extras || <div style={{ display: "flex", gap: 8, flexShrink: 0, width: "100%" }}>{beginGameButton}</div>;
            })()}
          {awaitingBegin && rulesChoice && !gate && (
            <div data-dock-role="links" style={{ display: "flex", justifyContent: "center", marginTop: 8 }}>
              <button className="ec-btn" data-testid="change-rules-setup" data-dock-role="link" title="El Cabeza or Cabeza Nova for this game" onClick={askChangeRules} disabled={firstLook} {...firstLock} style={dockLinkStyle()}>
                Change rules
              </button>
            </div>
          )}

        </div>
        )}

        {/* The speaker (it opens the volume faders, below) — per feedback, a small icon-only button tucked
           into the dock's own bottom-right corner instead of a text
           button competing for space in the centered rows above (which
           are re-centered/rebalanced automatically just by this no
           longer being one of their flex children). Absolutely
           positioned against cardRef itself (position:fixed already
           establishes a valid containing block), so it stays put
           regardless of which row layout is currently showing above
           it. The classic speaker glyph, with a diagonal slash added
           only in the muted state — recognizable in either theme
           without needing per-theme redesign. */}
        {theme.hasAudio && (
          <button
            data-testid="sound-button"
            data-dock-foot=""
            aria-haspopup="true"
            aria-expanded={!!soundMenuAt}
            disabled={firstLook}
            {...firstLockIcon}
            onClick={(e) => {
              // The sound popover: the volume, standing up (user: always a
              // slider, all the way down is off), and a theme's separate
              // channels beside it.
              if (soundMenuAt) { setSoundMenuAt(null); return; }
              const r = e.currentTarget.getBoundingClientRect();
              setSoundMenuAt({ right: Math.max(8, window.innerWidth - r.right - 6), bottom: window.innerHeight - r.top + 8 });
            }}
            aria-label={soundChannels ? "Sound" : "Volume"}
            title={soundChannels ? "Sound" : "Volume"}
            style={{
              position: "absolute",
              right: 8,
              bottom: "calc(8px + var(--ec-dock-foot-lift, 0px) - var(--ec-dock-overflow, 0px))",
              width: 30,
              height: 30,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "transparent",
              border: "none",
              color: COLORS.slate,
              opacity: 0.45,
              cursor: "pointer",
              transition: "opacity 0.2s ease",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.opacity = 0.85; }}
            onMouseLeave={(e) => { e.currentTarget.style.opacity = 0.45; }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              {audioMuted || (soundChannels && soundChannels.every((c) => channelsOff[c.key])) ? (
                <>
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </>
              ) : soundChannels && soundChannels.some((c) => channelsOff[c.key]) ? (
                // Some channels off: one wave, not two.
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              ) : (
                <>
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </>
              )}
            </svg>
          </button>
        )}
        {/* With no game under way (before one, or after), Watch a replay (a
           game already played, from its copied move log) in the footer
           strip, left, where the players' read-out goes during a game.
           Absolutely placed: in the panel's flow it moved Begin Game up to
           where the dock piece had been, so a second tap while the panel
           opened began the game. */}
        {(awaitingBegin || !isPlaying) && !replay && (
          <div
            data-dock-role="footer-links"
            {...firstLock}
            style={{
              position: "absolute",
              left: 16,
              bottom: "calc(8px + var(--ec-dock-foot-lift, 0px) - var(--ec-dock-overflow, 0px))",
              maxWidth: `calc(100% - ${(theme.hasAudio ? 76 : 44) + 64 + (layoutSwitch ? 32 : 0) + (langInFoot ? 32 : 0) + 20}px)`,
              display: "flex",
              alignItems: "baseline",
              gap: 10,
              minWidth: 0,
            }}
          >
            <button
              className="ec-btn"
              data-testid="replay-link"
              data-dock-role="link"
              title="Watch a replay from a copied move log"
              disabled={firstLook}
              onClick={openReplaySheet}
              style={{
                ...dockLinkStyle(),
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                minWidth: 0,
                flex: "0 1 auto",
                padding: "7px 2px",
              }}
            >
              {/* (Its short form where a language's runs long: es.js has
                 "Watch a replay [link]".) */}
              {trIn(dockWords.replay, "link")}
            </button>
            {/* ...and beside it, everything this browser keeps, carried
               (chassis/saves.js: a file, or the cloud). */}
            <button
              className="ec-btn"
              data-testid="open-saves"
              data-dock-role="link"
              title="Save your progress and settings to a file or the cloud, or restore them"
              disabled={firstLook}
              onClick={openSavesSheet}
              style={{
                ...dockLinkStyle(),
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                minWidth: 0,
                flex: "0 1 auto",
                padding: "7px 2px",
              }}
            >
              Save &amp; carry
            </button>
          </div>
        )}
        {/* Who's playing what — a quiet read-out in the dock's footer strip
           (the one Sound's icon sits in), never a control: the setup
           buttons already say it before the game, so this is for once
           it's under way (and after, for the game just played). Absolutely
           placed, so it never makes the dock any bigger. One side a line,
           so the computer's level always shows (user, on a phone: it read
           "Walnut: You | As…", cut off by the corner icons). */}
        {declutter && (
          <div
            data-testid="dock-players"
            style={{
              position: "absolute",
              left: 20,
              right: (theme.hasAudio ? 76 : 44) + 64 + (layoutSwitch ? 32 : 0) + (langInFoot ? 32 : 0),
              // (With the corner switches, into the strip at the end of the
              // panel's content when it scrolls: --ec-dock-overflow.)
              bottom: "calc(7px + var(--ec-dock-foot-lift, 0px) - var(--ec-dock-overflow, 0px))",
              fontFamily: "'IBM Plex Mono', monospace",
              // Larger and in the dock's own text colour per feedback
              // (was 9px slate at 0.75 — too dim and small to read).
              fontSize: 10.5,
              lineHeight: 1.3,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: COLORS.charcoal,
              opacity: 0.8,
              pointerEvents: "none",
            }}
          >
            {["dark", "light"].map((side) => (
              <div key={side} data-side={side} style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {t("{side}: {who}", { side: sideName(side), who: aiPlayer === side ? t("AI · {level}", { level: AI_DIFFICULTY[aiDifficulty].label }) : aiPlayer ? "You" : "Human" })}
              </div>
            ))}
          </div>
        )}
        {/* Points-left counter on/off — same quiet corner-icon treatment
           as Sound, just to its left (or in its place for a theme with
           no audio). The glyph is the counter itself: two filled dots and
           a hollow one, struck through while it's off. */}
        <button
          data-testid="points-toggle"
          data-dock-foot=""
          aria-pressed={showPoints}
          disabled={firstLook}
          {...firstLockIcon}
          onClick={(e) => {
            const next = !showPoints;
            setShowPoints(next);
            saveShowPoints(next);
            showToggleHint(e, next ? "Actions left: shown. The dots count the actions you have left this turn." : "Actions left: hidden.");
          }}
          aria-label={showPoints ? "Hide points left" : "Show points left"}
          title={showPoints ? "Hide points left" : "Show points left"}
          style={{
            position: "absolute",
            right: theme.hasAudio ? 40 : 8,
            bottom: "calc(8px + var(--ec-dock-foot-lift, 0px) - var(--ec-dock-overflow, 0px))",
            width: 30,
            height: 30,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "transparent",
            border: "none",
            color: COLORS.slate,
            opacity: showPoints ? 0.85 : 0.45,
            cursor: "pointer",
            transition: "opacity 0.2s ease",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.opacity = 0.85; }}
          onMouseLeave={(e) => { e.currentTarget.style.opacity = showPoints ? 0.85 : 0.45; }}
        >
          <svg width="18" height="16" viewBox="0 0 26 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="5" cy="12" r="3.2" fill="currentColor" />
            <circle cx="13" cy="12" r="3.2" fill="currentColor" />
            <circle cx="21" cy="12" r="3.2" />
            {!showPoints && <line x1="2" y1="20" x2="24" y2="4" />}
          </svg>
        </button>
        {/* The piece guide on/off: the card that says what the chosen
           piece does. The glyph is that card, a speech-bubble of text,
           struck through while it's off. */}
        <button
          data-testid="guide-toggle"
          data-dock-foot=""
          aria-pressed={showGuide}
          disabled={firstLook}
          {...firstLockIcon}
          onClick={(e) => { showToggleHint(e, showGuide ? "Piece guide: off." : "Piece guide: on. A card says what the chosen piece does."); togglePieceGuide(); }}
          aria-label={showGuide ? "Hide the piece guide" : "Show the piece guide"}
          title={showGuide ? "Hide the piece guide" : "Show the piece guide"}
          style={{
            position: "absolute",
            right: (theme.hasAudio ? 40 : 8) + 32,
            bottom: "calc(8px + var(--ec-dock-foot-lift, 0px) - var(--ec-dock-overflow, 0px))",
            width: 30,
            height: 30,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "transparent",
            border: "none",
            color: COLORS.slate,
            opacity: showGuide ? 0.85 : 0.45,
            cursor: "pointer",
            transition: "opacity 0.2s ease",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.opacity = 0.85; }}
          onMouseLeave={(e) => { e.currentTarget.style.opacity = showGuide ? 0.85 : 0.45; }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 5h16v10H10l-4 4v-4H4z" />
            <path d="M8 9h8M8 12h5" />
            {!showGuide && <line x1="3" y1="21" x2="21" y2="3" />}
          </svg>
        </button>
        {/* Why not on/off (its own since the user's "they need to be
           separated out"): the note on a refused move. The glyph, a
           question in a ring, struck through while it's off; left of the
           piece guide. */}
        <button
          data-testid="why-not-toggle"
          data-dock-foot=""
          aria-pressed={whyNotOn}
          disabled={firstLook}
          {...firstLockIcon}
          onClick={(e) => { showToggleHint(e, whyNotOn ? "Why not: off." : "Why not: on. When a move can't be made, an X on the square and a note say why."); toggleWhyNot(); }}
          aria-label={whyNotOn ? "Hide why a move can't be made" : "Show why a move can't be made"}
          title={whyNotOn ? "Hide why a move can't be made" : "Show why a move can't be made"}
          style={{
            position: "absolute",
            right: (theme.hasAudio ? 40 : 8) + 64,
            bottom: "calc(8px + var(--ec-dock-foot-lift, 0px) - var(--ec-dock-overflow, 0px))",
            width: 30,
            height: 30,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "transparent",
            border: "none",
            color: COLORS.slate,
            opacity: whyNotOn ? 0.85 : 0.45,
            cursor: "pointer",
            transition: "opacity 0.2s ease",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.opacity = 0.85; }}
          onMouseLeave={(e) => { e.currentTarget.style.opacity = whyNotOn ? 0.85 : 0.45; }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M9.6 9.6a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.7" />
            <path d="M12 17.1v.1" />
            {!whyNotOn && <line x1="3" y1="21" x2="21" y2="3" />}
          </svg>
        </button>
        {/* The language, left of Why not (on a phone it's in the turn
           line instead). Pressable at a first look too: a new player may
           need it before anything else. */}
        {langInFoot && (
          <LanguageBadge
            ink={COLORS.charcoal}
            muted={COLORS.slate}
            surface={modalSurface}
            hair={COLORS.slateSoft}
            style={{
              position: "absolute",
              right: (theme.hasAudio ? 40 : 8) + 96,
              bottom: "calc(8px + var(--ec-dock-foot-lift, 0px) - var(--ec-dock-overflow, 0px))",
            }}
          />
        )}
        {/* Nova's other layout (the control bar), offered on a desktop:
           the same quiet corner-icon treatment, left of the others. The
           glyph is the bar itself: a panel with a strip along its foot. */}
        {layoutSwitch && (
          <button
            data-testid="layout-toggle"
            data-dock-foot=""
            disabled={firstLook}
            {...firstLockIcon}
            // (In the first game's tour, shown for now, not kept: the bar's
            // own card says what it is and has the way back.)
            onClick={(e) => { if (TOUR_MENU.includes(tourStep)) { layoutSwitch("bar", { preview: true }); return; } showToggleHint(e, "Layout: the control bar. Switch back from its menu."); layoutSwitch("bar"); }}
            aria-label="Use the control bar layout"
            title="Use the control bar layout"
            style={{
              position: "absolute",
              right: (theme.hasAudio ? 40 : 8) + 96 + (langInFoot ? 32 : 0),
              bottom: "calc(8px + var(--ec-dock-foot-lift, 0px) - var(--ec-dock-overflow, 0px))",
              width: 30,
              height: 30,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "transparent",
              border: "none",
              color: COLORS.slate,
              opacity: 0.45,
              cursor: "pointer",
              transition: "opacity 0.2s ease",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.opacity = 0.85; }}
            onMouseLeave={(e) => { e.currentTarget.style.opacity = 0.45; }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <rect x="6" y="14.5" width="12" height="3" rx="1" fill="currentColor" stroke="none" />
            </svg>
          </button>
        )}
      </div>

      {/* The switch just tapped, in words (showToggleHint). */}
      {toggleHint && (
        <div
          key={toggleHint.key}
          data-testid="toggle-hint"
          role="status"
          style={{
            position: "fixed",
            left: Math.max(138, Math.min(toggleHint.x, (typeof window !== "undefined" ? window.innerWidth : 400) - 138)),
            bottom: (typeof window !== "undefined" ? window.innerHeight : 800) - toggleHint.y + 10,
            transform: "translateX(-50%)",
            zIndex: 1100,
            width: "max-content",
            maxWidth: 260,
            boxSizing: "border-box",
            padding: "8px 12px",
            background: modalSurface,
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
            border: `1px solid ${COLORS.slateSoft}`,
            borderRadius: 8,
            boxShadow: "0 8px 24px rgba(0,0,0,0.3)",
            color: COLORS.charcoal,
            fontFamily: "'IBM Plex Sans', sans-serif",
            fontSize: 12.5,
            lineHeight: 1.35,
            textAlign: "center",
            pointerEvents: "none",
            animation: "ec-toggle-hint 4.4s ease both",
          }}
        >
          <style>{"@keyframes ec-toggle-hint { 0% { opacity: 0; transform: translate(-50%, 6px); } 10% { opacity: 1; transform: translate(-50%, 0); } 80% { opacity: 1; } 100% { opacity: 0; } }"}</style>
          {toggleHint.text}
        </div>
      )}

      {/* The dock's sound menu (a theme with soundChannels): All sounds, and
         each channel on its own, e.g. music off with the pieces still
         knocking. Floats above the speaker button; a press outside it or
         Escape closes it. */}
      {theme.hasAudio && soundMenuAt && (
        <div
          data-testid="sound-menu"
          role="dialog"
          aria-label="Sound"
          style={{
            position: "fixed",
            right: soundMenuAt.right,
            bottom: soundMenuAt.bottom,
            zIndex: 1045,
            maxWidth: "calc(100vw - 16px)",
            boxSizing: "border-box",
            padding: "8px 0",
            background: modalSurface,
            // Blurs what's behind a see-through surface (Futuris's glass).
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
            border: `1px solid ${COLORS.slateSoft}`,
            borderRadius: 10,
            boxShadow: "0 12px 36px rgba(0,0,0,0.35)",
            color: COLORS.charcoal,
            fontFamily: "'IBM Plex Sans', sans-serif",
          }}
        >
          <NowPlaying source={nowPlayingSource} ink={COLORS.charcoal} muted={COLORS.slate} hair={COLORS.slateSoft} accent={COLORS.charcoal} font="'IBM Plex Sans', sans-serif" />
          {/* The faders, standing up, all the way down off: All sounds
             and each channel beside it like a mixing desk, or one Volume
             for a theme with a single sound. */}
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "center", gap: 2, padding: "6px 12px 4px", flexWrap: "wrap" }}>
            <VolumeFader
              label={soundChannels ? "All sounds" : "Volume"}
              testid="sound-all"
              level={audioMuted ? 0 : masterLevel}
              onLevel={setMasterSound}
              accent={COLORS.charcoal} color={COLORS.charcoal} muted={COLORS.slate}
            />
            {soundChannels && <span aria-hidden="true" style={{ alignSelf: "stretch", width: 1, margin: "4px 8px", background: COLORS.slateSoft }} />}
            {soundChannels && soundChannels.map((c) => (
              <VolumeFader
                key={c.key}
                label={c.label}
                hint={c.hint}
                testid={`sound-ch-${c.key}`}
                level={levelOf(c.key)}
                onLevel={(v) => setChannelLevel(c.key, v)}
                dim={audioMuted}
                accent={COLORS.charcoal} color={COLORS.charcoal} muted={COLORS.slate}
              />
            ))}
          </div>
          {music && (
            <button
              type="button"
              data-testid="sound-music"
              // The dock steps aside too, so the stereo the camera goes to is in view.
              onClick={() => { setSoundMenuAt(null); if (dockView === "panel") setDockView(awaitingBegin ? "piece" : "corner"); setMusicPanel(true); }}
              style={{
                width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "12px 14px 9px", marginTop: 6,
                background: "transparent", border: "none", borderTop: `1px solid ${COLORS.slateSoft}`,
                color: "inherit", textAlign: "left", cursor: "pointer", font: "inherit",
              }}
            >
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 14, fontWeight: 500 }}>Choose music</span>
                <span style={{ display: "block", fontSize: 11.5, color: COLORS.slate, marginTop: 1 }}>{musicNow ? "Playing on the stereo" : music.hint}</span>
              </span>
              <span aria-hidden="true" style={{ fontSize: 18, color: COLORS.slate }}>›</span>
            </button>
          )}
        </div>
      )}

      {/* The stereo's music (theme.music): a small panel, kept low and to
         the side so the stereo the camera has gone over to stays in view.
         Each source lists its tracks; a track plays at a tap, Stop stops
         it. Escape or a click anywhere outside it put it away (the camera
         comes back). */}
      {music && musicPanel && (
        <div
          data-testid="music-panel"
          role="dialog"
          aria-label={music.title}
          style={{
            position: "fixed",
            zIndex: 1046,
            ...(shell
              ? { left: 12, right: 12, bottom: "calc(var(--ec-shell-bottom, 72px) + 8px)" }
              : { right: 16, bottom: 16, width: "min(320px, calc(100vw - 32px))" }),
            maxHeight: "45vh",
            overflowY: "auto",
            boxSizing: "border-box",
            padding: "12px 0 8px",
            background: modalSurface,
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
            border: `1px solid ${COLORS.slateSoft}`,
            borderRadius: 10,
            boxShadow: "0 12px 36px rgba(0,0,0,0.35)",
            color: COLORS.charcoal,
            fontFamily: "'IBM Plex Sans', sans-serif",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", padding: "0 14px 6px 14px", minHeight: 30 }}>
            <span style={{ flex: 1, fontFamily: titleFontFamily, fontSize: 17, fontWeight: 600 }}>{music.title}</span>
          </div>
          {music.sources.map((src) => {
            const tracks = music.tracks().filter((tr) => tr.medium === src.key);
            return (
              <div key={src.key} style={{ borderTop: `1px solid ${COLORS.slateSoft}`, padding: "8px 0 4px" }}>
                <div style={{ padding: "0 14px 4px", fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", color: COLORS.slate }}>{src.label}</div>
                {tracks.length === 0 && (
                  <div data-testid={`music-empty-${src.key}`} style={{ padding: "4px 14px 8px", fontSize: 13, fontStyle: "italic", color: COLORS.slate }}>{src.empty}</div>
                )}
                {tracks.map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    data-testid={`music-track-${tr.id}`}
                    aria-pressed={musicNow === tr.id}
                    onClick={() => (musicNow === tr.id ? stopTrack() : playTrack(tr))}
                    style={{
                      width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "7px 14px",
                      background: musicNow === tr.id ? "rgba(58,36,21,0.08)" : "transparent", border: "none",
                      color: "inherit", textAlign: "left", cursor: "pointer", font: "inherit",
                    }}
                  >
                    <span aria-hidden="true" style={{ width: 14, fontSize: 12, color: COLORS.slate }}>{musicNow === tr.id ? "■" : "▶"}</span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 14, fontWeight: 500 }}>{tr.title}</span>
                      {tr.artist && <span style={{ display: "block", fontSize: 11.5, color: COLORS.slate }}>{tr.artist}</span>}
                    </span>
                  </button>
                ))}
              </div>
            );
          })}
          {musicNow && (
            <div style={{ padding: "6px 14px 2px" }}>
              <button type="button" data-testid="music-stop" onClick={stopTrack} style={{ padding: "6px 12px", borderRadius: 999, border: `1px solid ${COLORS.slateSoft}`, background: "transparent", color: "inherit", cursor: "pointer", font: "inherit", fontSize: 13 }}>Stop</button>
            </div>
          )}
        </div>
      )}

      {/* No game here (a theme's say, setupExtras.noGame: Nova's store
         after the story, where the game is nowhere to be seen): no title,
         no dock or its piece, no phone bar. */}
      {noGame && (
        <style>{'[data-masthead], [data-dock-piece], [data-testid="dock-panel"], [data-testid="dock-call-aura"] { display: none !important; }'}</style>
      )}

      {/* Phone layout (see MobileShell.jsx and the shell state above). */}
      {shell && !noGame && (
        <MobileShell
          ctl={{
            theme, COLORS,
            barRef: shellBarRef,
            onInsets: handleShellInsets,
            turnHaloRef, turnLabelRef,
            // A theme cinematic (Futuris's Singularity) has the screen: the bars
            // step aside, and once the screen has gone black the camera
            // gets the whole screen back (no visible shift mid-collapse).
            hidden: !!(setupExtras && setupExtras.singularityPhase && setupExtras.singularityPhase !== "idle") || !!setOut,
            fullFrame: !!(setupExtras && (setupExtras.singularityPhase === "blackout" || setupExtras.singularityPhase === "sphere")),
            // (Counted up: a theme's scene put every sheet away, helpers.sheets.)
            shutMenu,
            cue: (name) => { try { const f = audioRef.current["play" + name]; if (f) f.call(audioRef.current); } catch (e) { /* audio not started */ } },
            phase: awaitingBegin ? "setup" : isPlaying ? "playing" : "over",
            statusText, currentPlayer, winner, aiPlayer, aiThinking,
            aiTurn: isPlaying && currentPlayer === aiPlayer,
            selectedOwn: !!selectedPiece && selectedPiece.owner === currentPlayer,
            pieceInfo: showGuide && isPlaying && selectedPiece && selectedPiece.owner === currentPlayer && currentPlayer !== foeSide && !replaying && !tourStep
              ? { type: selectedPiece.type, ...pieceCardInfo(selectedPiece, ACTIVE_LAWS, PIECE_META[selectedPiece.type].name) }
              : null,
            showGuide,
            onToggleGuide: togglePieceGuide,
            showWhyNot: whyNotOn,
            onToggleWhyNot: toggleWhyNot,
            // Setup
            opponentLocked: busy || aiThinking || turnLocked,
            aiDifficulty, AI_DIFFICULTY,
            onToggleStart: toggleStartingPlayer,
            onSelectOpponent: selectOpponent,
            onSetDifficulty: setAiDifficulty,
            // Online (chassis/online.js): the panel's state and ways.
            online, onlineView,
            onlineCtl: { ready: relayReady(), host: hostOnline, join: joinOnline, leave: leaveOnline, view: setOnlineView, codeText: joinCodeText, setCodeText: setJoinCodeText, link: () => (online && online.code ? joinLink(online.code) : ""), names: SIDE_NAMES },
            onBegin: beginOrSetOut,
            setupActions: theme.shellSetupActions && setupExtras ? theme.shellSetupActions({ ...setupExtras, firstLook }) : [],
            // (A new player's first look at the setup: all but its own
            // actions' See the pieces and Begin held back.)
            firstLook,
            beginLabel: startsByHand ? "Place my pieces" : beginLabel,
            startByHand,
            onStartByHand: toggleStartByHand,
            ownHalf,
            onToggleOwnHalf: toggleOwnHalf,
            words: dockWords,
            noGame: !!(setupExtras && setupExtras.noGame),
            // Play
            canUndoMove: canUndoMoveNow,
            canStopHere: isPlaying && turnLocked && currentPlayer !== foeSide && !replaying && shadowEntries.length > 0,
            canUndoTurn: isPlaying && !turnLocked && !replaying && turnHistory.length > 0 && !online,
            // After a game ends its last turn can still be taken back (the
            // desktop dock's Undo turn does the same), from the menu.
            canUndoAfter: !isPlaying && !awaitingBegin && !replaying && turnHistory.length > 0 && !online,
            undoTurnBusy: !!(busy || aiThinking || anim.current),
            onUndoMove: handleUndoMove,
            onStopHere: handleEndTurnClick,
            onUndoTurn: handleUndoLastTurn,
            points: showPoints && isPlaying ? { left: Math.max(0, turnBudget() - stepsUsed), budget: turnBudget(), glow: pointsGlowOf(currentPlayer) } : null,
            pointsPulse,
            viewMode,
            onTopDown: () => topDownView(),
            onPlayerView: recenterView,
            onRoomView: theme.freeCamera && theme.freeCamera.dollhouse ? roomView : null,
            roomViewLock: roomLock,
            focusMode,
            onToggleFocus: focusable ? toggleFocus : null,
            // (Hide controls in the menu's View, in a game being played.)
            onHideControls: controlsHideable ? hideControlsNow : null,
            // Menu
            gameName,
            playersLine: ["dark", "light"]
              .map((side) => t("{side}: {who}", { side: sideName(side), who: aiPlayer === side ? t("AI ({level})", { level: AI_DIFFICULTY[aiDifficulty].label }) : aiPlayer ? "You" : online ? (side === online.mySide ? "You" : "Online") : "Human" }))
              .join("  \u00b7  "),
            onOpenRules: (tab, focus) => openRulesAt(tab, focus || null),
            rulesTabsHidden: hiddenRulesTabs,
            logCount: log.length,
            onOpenMoveLog: openMoveLog,
            onOpenReplay: openReplaySheet,
            onOpenSaves: openSavesSheet,
            onEndGame: handleEndActiveGame,
            endBusy: !!(busy || anim.current),
            onNewGame: handleNewGameClick,
            // (Where the rules can be chosen, Change rules between games
            // in their place: rulesChoice.)
            canResetRules: !!currentVariants && status !== "playing" && !rulesChoice,
            onResetRules: handleResetRules,
            canChangeRules: rulesChoice && (status !== "playing" || awaitingBegin),
            onChangeRules: askChangeRules,
            canFullscreen: !IN_APP && !!(document.fullscreenEnabled || document.documentElement.requestFullscreen),
            isFullscreen,
            onToggleFullscreen: toggleFullscreen,
            hasAudio: !!theme.hasAudio,
            muted: audioMuted,
            onToggleSound: toggleSound,
            soundChannels: soundChannels ? soundChannels.map((c) => ({ ...c, on: !channelsOff[c.key], level: levelOf(c.key), onLevel: (v) => setChannelLevel(c.key, v), onToggle: () => toggleChannel(c.key) })) : null,
            masterLevel: audioMuted ? 0 : masterLevel,
            onMasterLevel: setMasterSound,
            music: music ? { hint: musicNow ? "Playing on the stereo" : music.hint } : null,
            nowPlaying: nowPlayingSource,
            onOpenMusic: () => setMusicPanel(true),
            showPoints,
            onTogglePoints: () => { const next = !showPoints; setShowPoints(next); saveShowPoints(next); },
            checkAlert,
            onToggleCheckAlert: toggleCheckAlert,
            pageItems: [
              ...((mobileShell && mobileShell.menuItems) || []),
              // (A world's own settings, as Rings has them (theme.dockSettings;
              // none now, Cromo's surface was one), each a row; a tap, the
              // next choice.)
              ...((theme.dockSettings && theme.dockSettings({ audio: audioRef.current })) || []).filter((it) => it.type === "choice" && it.choices.length > 1).map((it) => {
                const next = it.choices[(Math.max(0, it.choices.findIndex((c) => c.on)) + 1) % it.choices.length];
                return { key: `world-${it.key}`, testid: `shell-menu-${it.key}`, label: `${it.name}: ${it.value}`, detail: t("Change to {what}", { what: next.label }), onClick: next.pick };
              }),
              ...(layoutSwitch ? [{ key: "layout", testid: "shell-menu-layout", label: "Use the classic dock", detail: "The floating piece", onClick: () => layoutSwitch("dock") }] : []),
            ],
            version: APP_VERSION,
          }}
        />
      )}

      {/* Move Log popup — chassis-level (see ARCHITECTURE.md), shown via
          the "Move Log" button above once a game has concluded. Copy
          Move_Log lives inside it, replacing the old inline Copy Log
          control that used to sit in the record row directly. */}
      <div
        onClick={closeMoveLog}
        style={{
          position: "fixed",
          inset: 0,
          background: modalBackdrop,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          boxSizing: "border-box",
          zIndex: 1050,
          opacity: showMoveLog ? 1 : 0,
          pointerEvents: showMoveLog ? "auto" : "none",
          transition: "opacity 0.3s ease",
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          data-testid="movelog-sheet"
          style={{
            position: "relative",
            width: "clamp(280px, 90%, 460px)",
            maxHeight: "80vh",
            overflowY: "auto",
            background: modalSurface,
            backdropFilter: "blur(6px)",
            border: `1px solid ${COLORS.slateSoft}`,
            boxShadow: "0 30px 70px rgba(36,24,10,0.35)",
            padding: "36px 26px 26px",
            boxSizing: "border-box",
          }}
        >
          <h2
            style={{
              margin: "0 0 14px",
              textAlign: "center",
              fontFamily: titleFontFamily,
              fontWeight: 600,
              fontSize: 19,
              letterSpacing: "0.04em",
              color: COLORS.charcoal,
            }}
          >
            MOVE LOG
          </h2>

          {/* Per feedback, 2 buttons directly under the MOVE LOG
              heading rather than one at the bottom of the sheet: left
              = Copy Move_Log, right = New Game (closes this popup and
              starts fresh in one action, rather than requiring the
              popup closed first). */}
          <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
            <button
              className="ec-btn ec-btn-invert"
              onClick={handleCopyLog}
              disabled={log.length === 0}
              style={{
                flex: "1 1 0",
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: 11,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: COLORS.charcoal,
                background: "transparent",
                border: `1.5px solid ${COLORS.charcoal}`,
                padding: "10px 12px",
                cursor: log.length === 0 ? "default" : "pointer",
                opacity: log.length === 0 ? 0.4 : 1,
              }}
            >
              {logCopied ? "Move Log Copied" : logCopyFailed ? "Copy Failed" : "Copy Move Log"}
            </button>
            <button
              className="ec-btn ec-btn-invert"
              onClick={() => {
                closeMoveLog();
                handleNewGameClick();
              }}
              style={{
                flex: "1 1 0",
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: 11,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: COLORS.charcoal,
                background: "transparent",
                border: `1.5px solid ${COLORS.charcoal}`,
                padding: "10px 12px",
                cursor: "pointer",
              }}
            >
              New Game
            </button>
          </div>
          {/* (The other way: a copied log back in, played back.) */}
          <button
            className="ec-btn"
            data-testid="open-replay"
            title="Paste a copied move log and play it back"
            onClick={openReplaySheet}
            style={{ ...dockLinkStyle(), display: "block", margin: "-6px auto 2px" }}
          >
            Watch a replay from a copied log
          </button>
          {/* (Everything this browser keeps, carried: a file, or the cloud.) */}
          <button
            className="ec-btn"
            data-testid="open-saves-log"
            title="Save your progress and settings to a file or the cloud, or restore them"
            onClick={openSavesSheet}
            style={{ ...dockLinkStyle(), display: "block", margin: "0 auto 14px" }}
          >
            Save &amp; carry
          </button>

          {log.length === 0 ? (
            <p
              style={{
                margin: "0 0 8px",
                textAlign: "center",
                color: COLORS.slate,
                fontStyle: "italic",
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: 12.5,
              }}
            >
              No moves yet.
            </p>
          ) : (
            <>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "28px 1fr 1fr",
                  gap: "0 10px",
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: 10.5,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  color: COLORS.slate,
                  paddingBottom: 6,
                  borderBottom: `1px solid ${COLORS.slateSoft}`,
                }}
              >
                <span>#</span>
                {/* bodyDark/bodyLight — see the comment on the same
                    pair in the dock's own inline table above. Whoever
                    opened the game gets the first column (see pairLog). */}
                {logSides.map((side) => (
                  <span key={side} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                    <span
                      aria-hidden="true"
                      style={{ width: 8, height: 8, borderRadius: "50%", background: sideFill(side).background, border: `1px solid ${COLORS.charcoal}` }}
                    />
                    {sideName(side)}
                  </span>
                ))}
              </div>
              <div
                ref={moveLogScrollRef}
                onScroll={handleMoveLogScroll}
                style={{
                  // 5 rows initially; scrolling to the bottom expands to
                  // fit 10 more (15 total), scrolling back to the top
                  // snaps it back to 5 — see handleMoveLogScroll.
                  maxHeight: MOVE_LOG_ROW_PX * (moveLogExpanded ? MOVE_LOG_EXPANDED_ROWS : MOVE_LOG_COLLAPSED_ROWS),
                  transition: "max-height 0.3s ease",
                  overflowY: "auto",
                  marginTop: 4,
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: 12.5,
                  lineHeight: 1.5,
                  color: COLORS.charcoal,
                }}
              >
                {pairLog(log).map((row, i, arr) => {
                  const isLast = i === arr.length - 1;
                  return (
                    <div
                      key={row.n}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "28px 1fr 1fr",
                        gap: "0 10px",
                        padding: "3px 0",
                        borderBottom: isLast ? "1px solid transparent" : `1px solid ${COLORS.slateFaint}`,
                      }}
                    >
                      <span style={{ color: COLORS.slate }}>{String(row.n).padStart(2, "0")}</span>
                      {logSides.map((side, k) => {
                        const e = row[side];
                        // The latest move made gets the highlight: the
                        // second cell once filled, else the first.
                        const latest = isLast && e && (k === 1 || !row[logSides[1]]);
                        return (
                          <span key={side} style={{ background: latest ? COLORS.slateFaint : "transparent" }}>
                            {e ? `${e.notation}${e.mark ? " " + e.mark : ""}` : k === 0 ? "—" : ""}
                          </span>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Watch a replay: paste a copied move log, see what it holds, play
          it back (see startReplay). Always mounted, like the Move Log
          popup, so it fades both ways; a tap outside closes it. */}
      <div
        onClick={closeReplaySheet}
        style={{
          position: "fixed",
          inset: 0,
          background: modalBackdrop,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          boxSizing: "border-box",
          zIndex: 1050,
          opacity: showReplaySheet ? 1 : 0,
          pointerEvents: showReplaySheet ? "auto" : "none",
          // (Hidden once faded, so its box and buttons take no keyboard focus.)
          visibility: showReplaySheet ? "visible" : "hidden",
          transition: showReplaySheet ? "opacity 0.3s ease" : "opacity 0.3s ease, visibility 0s linear 0.3s",
        }}
        aria-hidden={!showReplaySheet}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          data-testid="replay-sheet"
          role="dialog"
          aria-label="Watch a replay"
          style={{
            position: "relative",
            width: "clamp(280px, 90%, 460px)",
            maxHeight: "86vh",
            overflowY: "auto",
            background: modalSurface,
            backdropFilter: "blur(6px)",
            border: `1px solid ${COLORS.slateSoft}`,
            boxShadow: "0 30px 70px rgba(36,24,10,0.35)",
            padding: "32px 24px 24px",
            boxSizing: "border-box",
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <h2 style={{ margin: 0, textAlign: "center", fontFamily: titleFontFamily, fontWeight: 600, fontSize: 19, letterSpacing: "0.04em", color: COLORS.charcoal }}>
            WATCH A REPLAY
          </h2>
          {/* The last game finished here, a tap away (see lastGameNow). */}
          {lastCard && (
            <div data-testid="replay-last" style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10.5, letterSpacing: "0.16em", textTransform: "uppercase", color: COLORS.slate }}>
                Last game
              </div>
              <div data-testid="replay-last-line" style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 14, lineHeight: 1.4, color: COLORS.charcoal }}>
                {lastGameLine(lastCard.game)}
              </div>
              {lastAgo && (
                <div data-testid="replay-last-when" style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12, lineHeight: 1.4, color: COLORS.slate }}>
                  {lastAgo}
                </div>
              )}
              {lastCard.reading.problem && (
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11.5, lineHeight: 1.5, color: COLORS.slate }}>
                  {lastCard.reading.problem}
                </div>
              )}
              <button
                className="ec-btn"
                data-testid="replay-last-start"
                title="Watch the last game finished on this device, move by move"
                onClick={() => startReplay(lastCard.reading)}
                style={{
                  marginTop: 4,
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: 11,
                  lineHeight: 1.5,
                  // (Two even lines where it doesn't fit one, a phone's.)
                  textWrap: "balance",
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  color: COLORS.cream,
                  background: COLORS.charcoal,
                  border: `1.5px solid ${COLORS.charcoal}`,
                  padding: "10px 12px",
                  cursor: "pointer",
                }}
              >
                {/* (Watching it, not playing it again: user, "the phrasing
                    should be watch a replay of the last game".) */}
                {lastCard.reading.problem ? t("Watch a replay of {n} turns", { n: lastCard.reading.total }) : "Watch a replay of the last game"}
              </button>
            </div>
          )}
          {lastCard ? (
            <div data-testid="replay-or-paste" style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8, fontFamily: "'IBM Plex Mono', monospace", fontSize: 10.5, letterSpacing: "0.14em", textTransform: "uppercase", color: COLORS.slate }}>
              <span aria-hidden="true" style={{ flex: "1 1 0", height: 1, background: COLORS.slateSoft }} />
              <span>or paste a move log</span>
              <span aria-hidden="true" style={{ flex: "1 1 0", height: 1, background: COLORS.slateSoft }} />
            </div>
          ) : (
            <p style={{ margin: 0, textAlign: "center", fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, lineHeight: 1.45, color: COLORS.slate }}>
              Paste a move log copied with Copy Move Log. It plays back on the board, both sides, from the first move.
            </p>
          )}
          <label htmlFor="ec-replay-text" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Move log to watch</label>
          <textarea
            id="ec-replay-text"
            data-testid="replay-text"
            value={replayText}
            onChange={(e) => setReplayText(e.target.value)}
            placeholder={"Result: …\n\n1. " + sideName(logSides[0]) + ": T: N.E | " + sideName(logSides[1]) + ": F: S\n…\n\nReplay code: ECR1.…"}
            rows={6}
            spellCheck={false}
            autoComplete="off"
            style={{
              width: "100%",
              boxSizing: "border-box",
              resize: "vertical",
              minHeight: 110,
              fontFamily: "'IBM Plex Mono', monospace",
              fontSize: 12,
              lineHeight: 1.45,
              color: COLORS.charcoal,
              background: COLORS.slateFaint,
              border: `1px solid ${COLORS.slateSoft}`,
              borderRadius: 4,
              padding: "9px 10px",
              outlineColor: COLORS.charcoal,
            }}
          />
          <div data-testid="replay-reading" aria-live="polite" style={{ minHeight: 18, fontFamily: "'IBM Plex Mono', monospace", fontSize: 11.5, lineHeight: 1.5, color: COLORS.charcoal }}>
            {!replayReading ? (
              <span style={{ color: COLORS.slate }}>Nothing pasted yet.</span>
            ) : replayReading.error ? (
              <span data-replay-ok="no">{replayReading.say ? t(...replayReading.say) : replayReading.error}</span>
            ) : (
              <>
                <span data-replay-ok="yes">{replaySummary(replayReading)}</span>
                {replayReading.legacy && (
                  <span style={{ display: "block", color: COLORS.slate }}>
                    {replayReading.codeDamaged ? "Its replay code is damaged or cut short, so it's read from its moves, from the standard start." : "No replay code in it, so it's read from its moves, from the standard start."}
                  </span>
                )}
                {replayReading.problem && (
                  <span style={{ display: "block", color: COLORS.slate }}>
                    {replayReading.problem}{" "}{t(replayReading.total === 1 ? "The {n} turn before it can be watched." : "The {n} turns before it can be watched.", { n: replayReading.total })}
                  </span>
                )}
              </>
            )}
          </div>
          {log.length > 0 && status === "playing" && !replay && (
            <p style={{ margin: 0, fontFamily: "'IBM Plex Sans', sans-serif", fontStyle: "italic", fontSize: 12, color: COLORS.slate }}>
              Watching a replay ends the game on the board.
            </p>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            {typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.readText === "function" && (
              <button
                className="ec-btn ec-btn-invert"
                data-testid="replay-paste"
                onClick={() => {
                  try {
                    navigator.clipboard.readText().then((t) => { if (t) setReplayText(t); }, () => {});
                  } catch (e) { /* no clipboard here: paste into the box */ }
                }}
                style={{ flex: "1 1 0", fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: COLORS.charcoal, background: "transparent", border: `1.5px solid ${COLORS.charcoal}`, padding: "10px 12px", cursor: "pointer" }}
              >
                Paste
              </button>
            )}
            <button
              className="ec-btn"
              data-testid="replay-start"
              disabled={!replayReading || !!replayReading.error}
              onClick={() => startReplay(replayReading)}
              style={{
                flex: "1 1 0",
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: 11,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: COLORS.cream,
                background: COLORS.charcoal,
                border: `1.5px solid ${COLORS.charcoal}`,
                padding: "10px 12px",
                cursor: !replayReading || replayReading.error ? "default" : "pointer",
                opacity: !replayReading || replayReading.error ? 0.4 : 1,
              }}
            >
              {replayReading && !replayReading.error && replayReading.problem ? t("Watch {n} turns", { n: replayReading.total }) : "Watch"}
            </button>
          </div>
        </div>
      </div>

      {/* Save & carry (chassis/saves.js): a file, or the cloud (the game's
          own server, server/relay.js; a placeholder address until it's
          deployed, chassis/online-config.js). Same sheet as Replay's. */}
      <div
        data-testid="saves-backdrop"
        onClick={closeSavesSheet}
        style={{
          position: "fixed",
          inset: 0,
          background: modalBackdrop,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          boxSizing: "border-box",
          zIndex: 1050,
          opacity: showSavesSheet ? 1 : 0,
          pointerEvents: showSavesSheet ? "auto" : "none",
          visibility: showSavesSheet ? "visible" : "hidden",
          transition: showSavesSheet ? "opacity 0.3s ease" : "opacity 0.3s ease, visibility 0s linear 0.3s",
        }}
        aria-hidden={!showSavesSheet}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          data-testid="saves-sheet"
          role="dialog"
          aria-label="Save and carry"
          style={{
            position: "relative",
            width: "clamp(280px, 90%, 460px)",
            maxHeight: "86vh",
            overflowY: "auto",
            background: modalSurface,
            backdropFilter: "blur(6px)",
            border: `1px solid ${COLORS.slateSoft}`,
            boxShadow: "0 30px 70px rgba(36,24,10,0.35)",
            padding: "32px 24px 24px",
            boxSizing: "border-box",
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          {(() => {
            const label = { fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", color: COLORS.slate };
            const btn = (primary) => ({
              fontFamily: "'IBM Plex Mono', monospace",
              fontSize: 11,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: primary ? COLORS.cream : COLORS.charcoal,
              background: primary ? COLORS.charcoal : "transparent",
              border: `1.5px solid ${COLORS.charcoal}`,
              padding: "9px 12px",
              cursor: "pointer",
              flex: "1 1 0",
              minWidth: 0,
            });
            const cloud = relayReady();
            const link = cloudCode ? restoreLink(cloudCode) : "";
            return (
              <>
                <h2 style={{ margin: 0, textAlign: "center", fontFamily: titleFontFamily, fontWeight: 600, fontSize: 19, letterSpacing: "0.04em", color: COLORS.charcoal }}>
                  SAVE &amp; CARRY
                </h2>
                <p style={{ margin: 0, textAlign: "center", fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, lineHeight: 1.45, color: COLORS.slate }}>
                  Everything this browser keeps for the game: the story so far, your settings, your sound levels. Keep it safe from a cleared browser, or carry it to another device.
                </p>
                <div style={label}>A file</div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="ec-btn" data-testid="saves-download" onClick={savesDownload} style={btn(false)}>Download a save</button>
                  <button type="button" className="ec-btn" data-testid="saves-load" onClick={savesPickFile} style={btn(false)}>Load a save…</button>
                  <input
                    ref={savesFileRef}
                    data-testid="saves-file"
                    type="file"
                    accept="application/json,.json"
                    onChange={(e) => { const f = e.target.files && e.target.files[0]; if (f) savesLoadFile(f); }}
                    style={{ position: "absolute", width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
                    tabIndex={-1}
                    aria-hidden="true"
                  />
                </div>
                <div style={{ ...label, marginTop: 6 }}>The cloud</div>
                {!cloud ? (
                  <p data-testid="saves-cloud-note" style={{ margin: 0, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, lineHeight: 1.45, color: COLORS.slate }}>
                    The cloud isn’t set up yet: the game’s server has a placeholder address until it’s deployed. The file above works now.
                  </p>
                ) : (
                  <>
                    <div style={{ display: "flex", gap: 8, alignItems: "stretch" }}>
                      <button type="button" className="ec-btn" data-testid="saves-cloud-save" onClick={savesCloudSave} style={btn(true)}>
                        {cloudCode ? "Save to the cloud again" : "Save to the cloud"}
                      </button>
                    </div>
                    {cloudCode && (
                      <div data-testid="saves-cloud-code" style={{ display: "flex", flexDirection: "column", gap: 6, padding: "10px 12px", background: COLORS.slateFaint, border: `1px solid ${COLORS.slateSoft}`, borderRadius: 4 }}>
                        <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
                          <span style={label}>Your code</span>
                          <span data-testid="saves-code" style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 16, letterSpacing: "0.14em", color: COLORS.charcoal }}>{cloudCode}</span>
                        </div>
                        <div style={{ display: "flex", gap: 8 }}>
                          <button type="button" className="ec-btn" data-testid="saves-copy-code" onClick={() => savesCopy(cloudCode, "The code")} style={{ ...btn(false), padding: "7px 10px", fontSize: 10 }}>Copy the code</button>
                          <button type="button" className="ec-btn" data-testid="saves-copy-link" onClick={() => savesCopy(link, "The link")} style={{ ...btn(false), padding: "7px 10px", fontSize: 10 }}>Copy a link</button>
                        </div>
                        <span style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11.5, lineHeight: 1.4, color: COLORS.slate }}>
                          Type the code on another device, or open the link there. Anyone with the code can restore it.
                        </span>
                      </div>
                    )}
                    <div style={{ display: "flex", gap: 8, alignItems: "stretch" }}>
                      <input
                        data-testid="saves-code-input"
                        value={savesCodeText}
                        onChange={(e) => setSavesCodeText(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") savesCloudRestore(); }}
                        placeholder="ABCD-EFGH"
                        spellCheck={false}
                        autoComplete="off"
                        autoCapitalize="characters"
                        aria-label="A code to restore"
                        style={{ flex: "1 1 0", minWidth: 0, fontFamily: "'IBM Plex Mono', monospace", fontSize: 14, letterSpacing: "0.12em", textTransform: "uppercase", color: COLORS.charcoal, background: COLORS.slateFaint, border: `1px solid ${COLORS.slateSoft}`, borderRadius: 4, padding: "8px 10px", outlineColor: COLORS.charcoal }}
                      />
                      <button type="button" className="ec-btn" data-testid="saves-cloud-restore" onClick={savesCloudRestore} style={{ ...btn(false), flex: "0 0 auto" }}>Restore</button>
                    </div>
                  </>
                )}
                <div data-testid="saves-note" data-kind={savesNote ? savesNote.kind : "none"} aria-live="polite" style={{ minHeight: 18, fontFamily: "'IBM Plex Mono', monospace", fontSize: 11.5, lineHeight: 1.5, color: savesNote && savesNote.kind === "err" ? "#b3261e" : COLORS.charcoal }}>
                  {savesNote ? savesNote.text : <span style={{ color: COLORS.slate }}>Restoring replaces what this browser keeps.</span>}
                </div>
                <button type="button" className="ec-btn" data-testid="saves-close" onClick={closeSavesSheet} style={{ ...dockLinkStyle(), alignSelf: "center" }}>Close</button>
              </>
            );
          })()}
        </div>
      </div>

      {/* Hidden-page overlay: opened only via the INFO button revealed by
          clicking the title. Backdrop click and Escape both close it;
          clicking inside the sheet itself does not (stopPropagation).
          Always mounted (never conditionally rendered) so opacity can
          actually transition on the way in AND out — the same fade
          speed/pattern already used for the INFO button reveal itself,
          rather than a hard cut. Per feedback, no dedicated close ("X")
          button — click-outside is the only dismiss path. */}
      <div
        data-testid="info-overlay"
        data-open={showInfoOverlay ? "true" : "false"}
        onClick={() => setShowInfoOverlay(false)}
        style={{
          position: "fixed",
          inset: 0,
          background: modalBackdrop,
          display: "flex",
          // Phone layout: a sheet rising from the bottom edge, full width.
          alignItems: shell ? "flex-end" : "center",
          justifyContent: "center",
          padding: shell ? (shellLandscape ? "12px 12px 0" : "0") : 24,
          boxSizing: "border-box",
          // Above the SINGULARITY sphere's own overlays (2000-2300), since
          // the rules cards open from there too.
          zIndex: 2500,
          opacity: showInfoOverlay ? 1 : 0,
          pointerEvents: showInfoOverlay ? "auto" : "none",
          transition: "opacity 0.3s ease",
        }}
      >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "relative",
              width: shell ? "min(620px, 100%)" : "clamp(280px, 75%, 560px)",
              maxHeight: shell ? (shellLandscape ? "calc(100vh - 12px)" : "90vh") : "88vh",
              borderRadius: shell ? "22px 22px 0 0" : undefined,
              overflow: shell ? "hidden" : undefined,
              display: "flex",
              flexDirection: "column",
              background: modalSurface,
              backdropFilter: "blur(6px)",
              border: `1px solid ${COLORS.slateSoft}`,
              boxShadow: "0 30px 70px rgba(36,24,10,0.35)",
              boxSizing: "border-box",
            }}
          >
            {/* Masthead is pinned outside the scrolling body below so it
                stays put while the rest of the page scrolls — the body,
                not the header, owns overflowY and the available height. */}
            <div style={{ padding: shell ? "22px 20px 0" : "40px 34px 0", flexShrink: 0 }}>
              {shell && (
                <button
                  type="button"
                  className="ec-shell-iconbtn"
                  aria-label="Close the rules"
                  data-testid="info-close"
                  onClick={() => setShowInfoOverlay(false)}
                  style={{ position: "absolute", top: 12, right: 12, boxShadow: "none" }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" />
                  </svg>
                </button>
              )}
              <h2
                style={{
                  margin: "0 0 10px",
                  textAlign: "center",
                  fontFamily: titleFontFamily,
                  fontWeight: 600,
                  fontSize: 20,
                  letterSpacing: "0.04em",
                  color: COLORS.charcoal,
                }}
              >
                {/* (A world may draw its own lettering here: .ec-rules-title.) */}
                <span className="ec-rules-title" data-name={gameName}>{gameName.toUpperCase()}</span>
              </h2>
              <div
                style={{
                  width: 36,
                  height: 1,
                  background: COLORS.charcoal,
                  margin: "0 auto 18px",
                }}
              />
              <RulesTabs tab={infoTab} onTab={(k) => switchRulesTab(k)} C={RULES_COLORS} hidden={hiddenRulesTabs} />
            </div>

            <div data-testid="info-body" ref={infoBodyRef} style={{ overflowY: "auto", padding: shell ? "0 20px calc(24px + env(safe-area-inset-bottom, 0px))" : "0 34px 32px" }}>
            {infoTab !== "about" ? (
              <RulesCard
                tab={infoTab}
                focus={rulesFocus}
                onFocus={(k) => switchRulesTab("moves", k)}
                C={RULES_COLORS}
                budget={turnBudget()}
                classic={classicRules || (standardGame && !EXTRA_FOCUS.includes(rulesFocus))}
                reality={theme.realityName || null}
                game={{
                  laws: ACTIVE_LAWS,
                  rows: BOARD_ROWS,
                  cols: BOARD_COLS,
                  missing: MISSING_SQUARES.length,
                  holes: BLACK_HOLES.length,
                  newTypes: [...new Set(pieces.filter((p) => !["cabeza", "turrito", "opa", "flaco", "chato"].includes(p.type)).map((p) => PIECE_META[p.type].name))],
                }}
              />
            ) : (
            <>
            <div
              style={{
                fontFamily: "'IBM Plex Sans', sans-serif",
                fontSize: 14.5,
                lineHeight: 1.7,
                color: COLORS.charcoal,
              }}
            >
              <p style={{ margin: "0 0 16px" }}>
                In a parallel universe, this game is as famous as Checkers and
                as respected and cherished as Chess or Go. However, in our
                universe, by chance or misfortune, it has been relegated to
                the dustbin of history. Regardless of the reasons one might
                suggest to explain its obscurity, it remains ultimately
                ineffable how El Cabeza has languished in near-anonymity for
                almost 50 years.
              </p>

              <p
                style={{
                  margin: "0 0 16px",
                  fontStyle: "italic",
                  color: COLORS.slate,
                }}
              >
                It&rsquo;s not the game&rsquo;s fault&hellip;
              </p>

              <p style={{ margin: "0 0 16px" }}>
                El Cabeza is not an ancient game depicted on priceless artifacts
                from antiquity, nor does it trace its origins to a mysterious
                progenitor, yet it&rsquo;s entirely understandable to mistake
                it for such. The surprisingly rudimentary components coupled
                with the unremarkable square-grid playing field seem to
                foreshadow a mechanical, mundane exercise at best. But
                you&rsquo;re soon thrown off-balance at how quickly
                you&rsquo;ve become captivated by the emergent complexity
                hidden in plain sight&hellip;
              </p>

              <p style={{ margin: "0 0 16px" }}>
                Developed sometime prior to 1977 in Argentina by Enrique
                Lindenbaum and Jaime Poniachik, El Cabeza was never officially
                published for reasons unknown. It was, however, fully
                described in a 1987 issue of the Argentine gaming magazine{" "}
                <em>Revista Humor y Juegos</em>, with such vivid detail that
                one could believe it had actually been released. Yet, the
                article itself clarifies that El Cabeza had not yet been
                published, and to the current day still hasn&rsquo;t seen an
                official publication, however over the years DIY, physical
                versions have been produced by enthusiasts.
              </p>

              <p style={{ margin: "0 0 16px" }}>
                Each player commands five pieces: a small cube, a large cube,
                a small rectangular prism, a large rectangular prism, and a
                small disc, set up at opposite ends of a 10x10 board in a
                rotationally symmetrical arrangement. Only one piece moves
                per turn. To win, advance the disc, the Cabeza, to the
                opponent&rsquo;s back row, or use one of the
                other four pieces to land on, or &lsquo;crush,&rsquo; the
                opponent&rsquo;s Cabeza.
              </p>

              <p style={{ margin: 0 }}>
                The game&rsquo;s real novelty is in how the polyhedra move.
                Every piece rolls along its edges, one or two squares at a
                time, orthogonally, and may change direction between rolls
                &mdash; except the large cube, whose bulk allows only a
                single roll, covering two squares at once. The Cabeza alone
                can also move diagonally, up to two squares. The cubes roll
                predictably; the two prisms don&rsquo;t, tumbling erratically
                as they travel &mdash; and it&rsquo;s that contrast between
                the reliable and the erratic that keeps a fresh tactical
                puzzle arriving almost every turn.
              </p>

              {/* Not before the Singularity's first visit (the user): until
                 then there's nothing past the basic rules to set apart, and
                 saying so gives away that there is. */}
              {!classicRules && (
              <p
                data-testid="info-original-note"
                style={{
                  margin: "16px 0 0",
                  fontStyle: "italic",
                  color: COLORS.slate,
                }}
              >
                <button
                  type="button"
                  data-testid="play-original"
                  onClick={(e) => { e.stopPropagation(); playOriginal(); }}
                  style={{ all: "unset", cursor: "pointer", fontStyle: "italic", color: COLORS.charcoal, borderBottom: `1px solid ${COLORS.slateSoft}` }}
                >
                  The original El Cabeza
                </button>{" "}
                is played with its basic rules alone; everything from ANOMALY and SINGULARITY was added later.
              </p>
              )}
            </div>

            <div
              style={{
                width: 36,
                height: 1,
                background: COLORS.slateSoft,
                margin: "26px auto 14px",
              }}
            />
            <p
              style={{
                margin: 0,
                textAlign: "center",
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: 10.5,
                letterSpacing: "0.08em",
                color: COLORS.slate,
              }}
            >
              This digital implementation by Ted Ortmann, August 2026
              &middot; v{APP_VERSION}
            </p>
            {/* A world's recorded sounds, credited (theme.soundCredits: Noir's,
               one of them CC BY), under the line above, in its type. */}
            {theme.soundCredits && (
              <p
                data-testid="info-sound-credits"
                style={{
                  margin: "8px 0 0",
                  textAlign: "center",
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: 10,
                  lineHeight: 1.5,
                  letterSpacing: "0.04em",
                  color: COLORS.slate,
                }}
              >
                {theme.soundCredits}
              </p>
            )}
            {/* The disclaimer, last of all (user: "put the disclaimer at the
               bottom of the About tab"; their words for it: "This is an
               unofficial, non-commercial implementation and is not
               affiliated with or endorsed by them"): "them" named as the
               game's creators, the magazine that described it and whoever
               holds rights in it; others' music and recordings (the Parrish
               looks' songs, the sounds credited above) their owners'. */}
            <p
              data-testid="info-disclaimer"
              style={{
                margin: "14px auto 0",
                maxWidth: 480,
                textAlign: "center",
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: 10,
                lineHeight: 1.6,
                letterSpacing: "0.03em",
                color: COLORS.slate,
                textWrap: "pretty",
              }}
            >
              This is an unofficial, non-commercial implementation of El
              Cabeza, the game by Enrique Lindenbaum and Jaime Poniachik, and
              is not affiliated with or endorsed by them, by <em>Revista Humor
              y Juegos</em>, or by anyone holding rights in the original game.
              Music and recordings by others belong to their respective
              owners; no endorsement by them is implied.
            </p>
            </>
            )}
            </div>
          </div>
        </div>

      {/* Victory placard: opens automatically the instant a game ends
          (see the status-watching effect above). Same always-mounted +
          opacity-fade pattern as the info overlay, at 0.3s to match.
          Backdrop click or Escape dismiss it WITHOUT resetting the
          game — the finished board is still there to look at, and the
          bottom New Game / Begin button still works either way — so
          this is a convenience shortcut, not the only path forward.
          Per feedback, no dedicated close ("X") button — every
          overlay in the app closes by clicking outside it only,
          for graphical minimalism. */}
      <div
        onClick={() => setShowVictoryPlacard(false)}
        data-testid="victory-backdrop"
        data-open={showVictoryPlacard ? "true" : "false"}
        style={{
          position: "fixed",
          inset: 0,
          background: modalBackdrop,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          boxSizing: "border-box",
          zIndex: 1100,
          opacity: showVictoryPlacard ? 1 : 0,
          pointerEvents: showVictoryPlacard ? "auto" : "none",
          transition: "opacity 0.3s ease",
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          data-testid="victory-placard"
          style={{
            position: "relative",
            width: "min(90%, 400px)",
            background: COLORS.cream,
            border: `1px solid ${COLORS.slateSoft}`,
            boxShadow: "0 30px 70px rgba(36,24,10,0.35)",
            padding: "44px 32px 32px",
            boxSizing: "border-box",
            textAlign: "center",
          }}
        >
          <span
            aria-hidden="true"
            style={{
              display: "inline-block",
              width: 28,
              height: 28,
              borderRadius: "50%",
              // bodyDark/bodyLight — see the comment on playerButtonStyle.
              background: sideFill(winner).background,
              border: `2px solid ${COLORS.charcoal}`,
              marginBottom: 18,
            }}
          />

          <h2
            style={{
              margin: "0 0 10px",
              fontFamily: titleFontFamily,
              fontWeight: 600,
              fontSize: 34,
              letterSpacing: "0.02em",
              color: COLORS.charcoal,
            }}
          >
            {(youResult ? t(youResult === "win" ? "You win" : "You lose") : t("{side} wins", { side: sideName(winner) })).toUpperCase()}
          </h2>

          <p
            style={{
              margin: winFoeNote ? "0 0 7px" : "0 0 28px",
              fontFamily: "'IBM Plex Mono', monospace",
              fontSize: 11,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: COLORS.slate,
            }}
          >
            {winReason}
          </p>
          {/* Whom they beat (winFoeNote): the AI's level, smaller still. */}
          {winFoeNote && (
            <p
              data-testid="victory-foe"
              style={{
                margin: "0 0 28px",
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: 10,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                color: COLORS.slate,
                opacity: 0.78,
              }}
            >
              {winFoeNote}
            </p>
          )}

          <div style={{ display: "flex", gap: 8 }}>
            <button
              className="ec-btn ec-btn-invert"
              onClick={() => {
                // Opens the Move Log popup in place of this placard —
                // Copy Move Log now lives there instead of copying
                // directly from here (see the popup's own two buttons).
                setShowVictoryPlacard(false);
                openMoveLog();
              }}
              style={{
                flex: "1 1 0",
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: 11,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: COLORS.charcoal,
                background: "transparent",
                border: `1.5px solid ${COLORS.charcoal}`,
                padding: "10px 12px",
                cursor: "pointer",
              }}
            >
              Move Log
            </button>
            <button
              className="ec-btn"
              onClick={handleNewGameClick}
              style={{
                ...playerButtonStyle(winner),
                flex: "1 1 0",
                fontSize: 11,
                letterSpacing: "0.14em",
                padding: "10px 12px",
              }}
            >
              New Game
            </button>
          </div>
          {/* Keep these rules (chassis/KeepRules.jsx; the user's option C
              of keeping a game's rules as a preset): where they may be
              kept, a game that isn't the standard one. */}
          {presetsHere && !rulesNow.standard && <KeepRules setupNow={setupNow} open={showVictoryPlacard} colors={COLORS} />}
        </div>
      </div>

      {/* Change rules in a game being played: asked first, since new
          rules are a new game (askChangeRules). Change rules ends it and
          brings the two buttons; Keep playing, a tap beside the card or
          Escape leaves it as it was. In the world's look as the new-game
          card is (each theme's CSS hooks the card by its testid). */}
      {rulesAsk && (
        <div
          data-testid="change-rules-ask-backdrop"
          onClick={() => setRulesAsk(false)}
          style={{ position: "fixed", inset: 0, background: modalBackdrop, display: "flex", alignItems: "center", justifyContent: "center", padding: 24, boxSizing: "border-box", zIndex: 1150 }}
        >
          <div
            data-testid="change-rules-ask"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="ec-change-rules-title"
            onClick={(e) => e.stopPropagation()}
            style={{ position: "relative", width: "min(90%, 380px)", background: COLORS.cream, border: `1px solid ${COLORS.slateSoft}`, boxShadow: "0 30px 70px rgba(36,24,10,0.35)", padding: "28px 26px 24px", boxSizing: "border-box", textAlign: "center" }}
          >
            <h2 id="ec-change-rules-title" style={{ margin: "0 0 10px", fontFamily: titleFontFamily, fontWeight: 600, fontSize: 22, letterSpacing: "0.02em", color: COLORS.charcoal }}>
              Change the rules?
            </h2>
            <p style={{ margin: "0 0 20px", fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13.5, lineHeight: 1.5, color: COLORS.slate }}>
              This game ends, and you choose El Cabeza or Cabeza Nova for a new one.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <button
                className="ec-btn"
                data-testid="change-rules-yes"
                onClick={openRulesChoice}
                style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: COLORS.cream, background: COLORS.charcoal, border: `1.5px solid ${COLORS.charcoal}`, padding: "12px 12px", cursor: "pointer" }}
              >
                Change rules
              </button>
              <button
                className="ec-btn ec-btn-invert"
                data-testid="change-rules-no"
                autoFocus
                onClick={() => setRulesAsk(false)}
                style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: COLORS.charcoal, background: "transparent", border: `1.5px solid ${COLORS.charcoal}`, padding: "12px 12px", cursor: "pointer" }}
              >
                Keep playing
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Win -> New Game settings dialog: only ever shown by
          handleNewGameClick, and only for a real win off a
          Singularity-originated game (see its own gating comment) — a
          manual end or a plain game's New Game still resets in one
          click, with nothing here to choose between. Same
          always-mounted + opacity-fade + backdrop-click-dismiss pattern
          as the Move Log popup and Victory placard; sits above both
          (they're never open at the same time this is, but the z-index
          order still matters for the fade transitions crossing). */}
      <div
        data-testid="new-game-choice"
        onClick={() => setShowNewGameChoice(false)}
        style={{
          position: "fixed",
          inset: 0,
          background: modalBackdrop,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          boxSizing: "border-box",
          zIndex: 1150,
          opacity: showNewGameChoice ? 1 : 0,
          pointerEvents: showNewGameChoice ? "auto" : "none",
          transition: "opacity 0.3s ease",
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: "relative",
            width: "min(90%, 420px)",
            background: COLORS.cream,
            border: `1px solid ${COLORS.slateSoft}`,
            boxShadow: "0 30px 70px rgba(36,24,10,0.35)",
            padding: "36px 32px 32px",
            boxSizing: "border-box",
            textAlign: "center",
          }}
        >
          <h2
            style={{
              margin: "0 0 10px",
              fontFamily: titleFontFamily,
              fontWeight: 600,
              fontSize: 24,
              letterSpacing: "0.02em",
              color: COLORS.charcoal,
            }}
          >
            NEW GAME
          </h2>
          <p
            style={{
              margin: "0 0 22px",
              fontFamily: "'IBM Plex Mono', monospace",
              fontSize: 10.5,
              letterSpacing: "0.06em",
              color: COLORS.slate,
              lineHeight: 1.6,
            }}
          >
            {currentVariants && currentVariants.length
              ? currentVariants.map((g) => `${g.label}: ${g.items.join(", ")}`).join("  ·  ")
              : "No specials — standard rules."}
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <button
              className="ec-btn"
              onClick={handleRetainSettings}
              style={{
                ...playerButtonStyle(winner),
                fontSize: 11,
                letterSpacing: "0.14em",
                padding: "12px 12px",
              }}
            >
              Retain Current Game Settings
            </button>
            <button
              className="ec-btn ec-btn-invert"
              onClick={handleReconfigureSettings}
              style={{
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: 11,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: COLORS.charcoal,
                background: "transparent",
                border: `1.5px solid ${COLORS.charcoal}`,
                padding: "12px 12px",
                cursor: "pointer",
              }}
            >
              Reconfigure Game Settings
            </button>
          </div>
        </div>
      </div>

      {theme.renderExtraOverlays && theme.renderExtraOverlays(setupExtras && { ...setupExtras, firstLook })}
      {cornerMenu && <CornerMenu key={cornerMenu.look} look={cornerMenu.look} rules={rulesNow} extra={cornerMenu.extra || null} audio={audioRef.current} below={cornerBelow} onChangeRules={rulesChoice && !replay && !online ? askChangeRules : null} setupNow={presetsHere ? setupNow : null} pieceLook={cornerPieceLook} />}
      {gate && (
        <RealityGate
          key={gate.n}
          world={gateCfg.world}
          stage={gate.stage}
          sel={gate.sel}
          novaGo={gateCfg.novaGo || null}
          pieceLook={{ buildPieceVisual: theme.buildPieceVisual, EDGE_RADIUS: theme.EDGE_RADIUS }}
          onClose={() => setGate(null)}
          api={{
            // (Its El Cabeza and Play: with Manual chosen, the
            // set-out first; the sheet's own switch for it sets the same.)
            three, setPieces, setBlackHoles, setMissingSquares, setCurrentVariants, applyBoardResize, triggerBeginGame: beginOrSetOut,
            aiPlayer, selectOpponent, aiDifficulty, setAiDifficulty, AI_DIFFICULTY, busy, aiThinking,
            startByHand, onStartByHand: toggleStartByHand, ownHalf, onToggleOwnHalf: toggleOwnHalf, startPlacement,
          }}
        />
      )}
      {pictureOut && typeof document !== "undefined" && createPortal(<PictureOut theme={theme} kind="lost" waiting={pictureOut === "waiting"} info={pictureOut === "stuck" ? lossInfo() : null} />, document.body)}
    </div>
  );
}

