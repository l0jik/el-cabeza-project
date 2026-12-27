/* Presets: a game's rules kept for another day (user: "let's just say we
   have a configuration and we end up finding that we like it and we want
   to save it as a preset ... I set up just a regular Cabeza game,
   perfectly regular standard rules, except I switched up to Flacco for
   1x3. I like it, but when I'm in the game, there's no way to save this
   for the future"; of the options, "Do A, C, and D").

   - Saved presets: named, kept on this device, and the same list in every
     world: Futuris's sphere's Saved presets (its CONFIGURATIONS) are these,
     so one kept anywhere is there everywhere. Kept from a game being
     played (the corner card's Save as preset, A; the end-of-game card's
     Keep these rules, C; the Lab's Rules line), from Cabeza Nova's sheet
     (a recent game's star, D) or from the sphere; used from the sheet and
     the sphere.
   - Recent: the last five games' rules, newest first, noted as each game
     begins (the chassis), shown on Cabeza Nova's sheet (D).

   A preset is a set of choices as rules-selections.js holds them: the
   pieces, the laws and Shoving's settings, the board. Not who's playing
   (the chassis keeps that).

   React-free, so it imports in plain Node for the smoke tests. */

import {
  PIECE_OPTIONS, LAW_OPTIONS, RULE_LAWS, DEFAULT_BOARD_DIM, MAX_MISSING_PAIRS,
  standardSelections, normalizeSelections, cloneSelections, effective, lawsForEngine, allLawsOn, totalPieces, boardLabel, mirrorCell, refreshSpots,
} from "./rules-selections.js";
import { DEFAULT_SHOVE, shoveFromLaws } from "../chassis/shove-settings.js";
import { t as inWords, tr, language } from "../chassis/i18n.js";

// The saved ones: the sphere's key, so its list and this are one.
export const PRESETS_KEY = "el-cabeza:configurations";
export const RECENT_KEY = "el-cabeza:recent-setups";
export const RECENT_MAX = 5;
export const NAME_MAX = 60;
// (A name filled in for them is no longer than this: room left to write more on the end of it.)
const SUGGEST_MAX = 40;

/* ------------------------------------------------------------ kept on this device */

const storage = () => { try { return typeof window !== "undefined" && window.localStorage ? window.localStorage : null; } catch (e) { return null; } };
function readList(key) {
  try { const s = storage(); const v = s ? JSON.parse(s.getItem(key) || "[]") : []; return Array.isArray(v) ? v : []; } catch (e) { return []; }
}
function writeList(key, list) {
  try { const s = storage(); if (!s) return false; s.setItem(key, JSON.stringify(list)); return true; } catch (e) { return false; }
}
// Who's listening for a change (the sheet, the cards): fn() on each.
const listeners = new Set();
export function onPresetsChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
const changed = () => listeners.forEach((fn) => { try { fn(); } catch (e) { /* its own trouble */ } });

/* ------------------------------------------------------------ the sphere's shape */

/* Futuris's sphere keeps its choices its own way ({ laws, matter, topologies,
   blackHole, missingSquare, shove }): to this shape and back, nothing lost. */
const cellOf = (c, random) => (c && Number.isInteger(c.row) && Number.isInteger(c.col) ? { row: c.row, col: c.col, random: !!random } : null);
export function fromSphere(sp) {
  const src = sp && typeof sp === "object" ? sp : {};
  const m = src.matter || {}, tp = src.topologies || {}, bh = src.blackHole || {}, ms = src.missingSquare || {};
  return normalizeSelections({
    counts: { ...(m.roster || {}) },
    laws: { ...(src.laws || {}) },
    shove: src.shove,
    rows: tp.rows, cols: tp.cols,
    missing: !!tp.missingSquares,
    missingCount: ms.count,
    missingSpots: (Array.isArray(ms.spots) ? ms.spots : []).map((p) => cellOf(p, p && p.random)).filter(Boolean),
    holeSets: bh.sets === 2 ? 2 : 1,
    holeSpots: [cellOf(bh.manual, bh.random), bh.second ? cellOf(bh.second, bh.second.random) : null].filter(Boolean),
    holeAnyExit: !!bh.anyExit,
    pivotPastEdge: !!src.pivotPastEdge,
    pivotStopPastEdge: !!src.pivotStopPastEdge,
    random: !!m.randomizeStart,
    halfStart: !!m.halfStart,
  });
}
export function toSphere(sel) {
  const s = normalizeSelections(sel);
  const [first, second] = s.holeSpots;
  return {
    laws: { ...s.laws },
    matter: { roster: { ...s.counts }, randomizeStart: !!s.random, halfStart: !!s.halfStart },
    topologies: { rows: s.rows, cols: s.cols, missingSquares: !!s.missing },
    blackHole: {
      manual: first ? { row: first.row, col: first.col } : null, random: !!(first && first.random), sets: s.holeSets,
      second: second ? { row: second.row, col: second.col, random: !!second.random } : null, anyExit: !!s.holeAnyExit,
    },
    missingSquare: { spots: s.missingSpots.map((p) => ({ row: p.row, col: p.col, random: !!p.random })), count: s.missingCount },
    shove: { ...s.shove },
    pivotPastEdge: !!s.pivotPastEdge,
    pivotStopPastEdge: !!s.pivotStopPastEdge,
  };
}

/* ------------------------------------------------------------ the same game */

/* What makes two sets of choices one game: what they change (effective),
   the squares rolled at random left out, since each game rolls its own,
   and those placed by hand in any order. */
export function rulesKey(sel) {
  const s = normalizeSelections(sel);
  const e = effective(s);
  const placed = (on, spots) => (on ? spots.filter((p) => !p.random).map(({ row, col }) => ({ row, col })).sort((a, b) => a.row - b.row || a.col - b.col) : []);
  e.missingSpots = placed(s.missing, s.missingSpots);
  e.holeSpots = placed(s.laws.blackHoleSquares, s.holeSpots);
  return JSON.stringify(e);
}
export const sameRules = (a, b) => rulesKey(a) === rulesKey(b);
let standardKey = "";
export const isStandardGame = (sel) => rulesKey(sel) === (standardKey || (standardKey = rulesKey(standardSelections())));
/* What the game's called by the rules it's played with (user, the title
   ringed in the corner of De Stijl on a phone: "If it's standard rules, it
   should say El Cabeza. If there are *any* non-standard rules or pieces
   being used, then it should say Cabeza Nova."). Standard: no law on (not
   Punto either), the five pieces, 10 x 10, no square cut out, no
   singularity, no shuffled start. Pieces set out by hand are El Cabeza's
   too, whose own button offers it. */
export const gameTitle = (sel) => (isStandardGame(sel) ? "El Cabeza" : "Cabeza Nova");

/* ------------------------------------------------------------ the game being played */

/* The game on the board as a set of choices, read off it: the laws as the
   engine has them, each kind of piece (the most either side has, so a
   piece taken doesn't make it one fewer; the pieces as the game began are
   best), the board's size, and its cut-out squares and black holes just
   where they are. What it can't see (a shuffled start) is left off.
   game: { laws, pieces, missing, holes, rows, cols }. */
export function selectionOfGame({ laws = {}, pieces = [], missing = [], holes = [], rows = DEFAULT_BOARD_DIM, cols = DEFAULT_BOARD_DIM } = {}) {
  const s = standardSelections();
  LAW_OPTIONS.forEach((l) => { s.laws[l.key] = !!laws[l.key]; });
  // (The engine's Split movement is on with three pieces too: lawsForEngine.)
  if (laws.splitThree) { s.laws.splitThree = true; s.laws.splitMovement = false; s.laws.threeActions = true; }
  s.shove = laws.shoving ? shoveFromLaws(laws) : { ...DEFAULT_SHOVE };
  const most = {};
  for (const owner of ["light", "dark"]) {
    const n = {};
    (pieces || []).forEach((p) => { if (p && p.owner === owner) n[p.type] = (n[p.type] || 0) + 1; });
    Object.entries(n).forEach(([k, c]) => { most[k] = Math.max(most[k] || 0, c); });
  }
  PIECE_OPTIONS.forEach((p) => { s.counts[p.key] = most[p.key] || 0; });
  s.rows = rows; s.cols = cols;
  // One square of each pair, the first of it listed (the spot its mirror
  // was made from), as put there by hand: the same board again.
  const pairsOf = (cells) => {
    const out = [], seen = new Set(), key = (c) => `${c.row},${c.col}`;
    (cells || []).forEach((c) => {
      if (!c || seen.has(key(c))) return;
      const m = mirrorCell(c.row, c.col, rows, cols);
      seen.add(key(c)); seen.add(key(m));
      out.push({ row: c.row, col: c.col, random: false });
    });
    return out;
  };
  const mp = pairsOf(missing), hp = pairsOf(holes);
  s.missing = mp.length > 0;
  s.missingCount = Math.max(1, Math.min(MAX_MISSING_PAIRS, mp.length || 1));
  s.missingSpots = mp.slice(0, MAX_MISSING_PAIRS);
  s.holeSets = hp.length >= 2 ? 2 : 1;
  s.holeSpots = s.laws.blackHoleSquares ? hp.slice(0, 2) : [];
  s.holeAnyExit = s.holeSets === 2 && !!laws.holeAnyExit;
  s.pivotPastEdge = !!laws.cantileverPivot && !!laws.pivotPastEdge;
  s.pivotStopPastEdge = !!laws.cantileverPivot && !!laws.pivotStopPastEdge;
  return normalizeSelections(s);
}

// The laws as the engine has them, Shoving's settings and the two-set
// exits with them.
const ENGINE_LAWS = [...LAW_OPTIONS.map((l) => l.key), "shoveOnRolls", "shoveOwn", "shoveChain", "holeAnyExit", "pivotPastEdge", "pivotStopPastEdge"];
/* Whether the choices a game began with are the game on the board (read
   off it): the same laws, board, pieces, and as many cut-out pairs and
   sets of black holes. */
function isGame(sel, read) {
  const a = effective(normalizeSelections(sel)), r = effective(read);
  const la = lawsForEngine(a), lr = lawsForEngine(r);
  if (ENGINE_LAWS.some((k) => !!la[k] !== !!lr[k])) return false;
  if (a.rows !== r.rows || a.cols !== r.cols) return false;
  if (PIECE_OPTIONS.some((p) => a.counts[p.key] !== r.counts[p.key])) return false;
  const pairs = (x) => (x.missing ? x.missingCount : 0), sets = (x) => (x.laws.blackHoleSquares ? x.holeSets : 0);
  return pairs(a) === pairs(r) && sets(a) === sets(r);
}
/* The rules of the game being played: the choices it began with (`begun`:
   beginCustomGame's, or the sphere's, as three.current.customSetup),
   while they're still the game on the board, so a shuffled start or
   squares to be rolled at random stay so; else the game read off the
   board (a carried game, the plain one, one begun some other way). */
export function setupOfGame(game, begun = null) {
  const read = selectionOfGame(game);
  if (begun && isGame(begun, read)) return normalizeSelections(cloneSelections(begun));
  return read;
}

/* ------------------------------------------------------------ saved presets */

/* A saved one as kept: { id, name, savedAt, sel, selections }, `sel` this
   shape, `selections` the sphere's (an older sphere reads only that, and
   kept only that: read through fromSphere). */
function entryOf(c) {
  if (!c || typeof c.name !== "string" || !c.name.trim()) return null;
  let sel = null;
  if (c.sel && typeof c.sel === "object") sel = normalizeSelections(c.sel);
  else if (c.selections && typeof c.selections === "object") sel = fromSphere(c.selections);
  if (!sel) return null;
  return { id: String(c.id || c.name), name: c.name.trim().slice(0, NAME_MAX), savedAt: Number(c.savedAt) || 0, sel, raw: c };
}
// Newest first.
export function readPresets() {
  return readList(PRESETS_KEY).map(entryOf).filter(Boolean).sort((a, b) => b.savedAt - a.savedAt);
}
/* Keeps `sel` under `name` (a name already kept, in any case, is
   replaced). `sphere`: the sphere's own shape of it, when it's the
   sphere's, kept as it is. Returns { entry, replaced }, or null when this
   browser won't keep anything. */
export function savePreset(name, sel, { sphere = null, at = Date.now() } = {}) {
  const nm = String(name || "").trim().slice(0, NAME_MAX) || suggestName(sel);
  const s = normalizeSelections(cloneSelections(sel));
  const list = readList(PRESETS_KEY);
  const i = list.findIndex((c) => c && typeof c.name === "string" && c.name.trim().toLowerCase() === nm.toLowerCase());
  const id = i >= 0 && list[i].id ? list[i].id : `c${at.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const raw = { id, name: nm, savedAt: at, selections: sphere ? JSON.parse(JSON.stringify(sphere)) : toSphere(s), sel: s };
  if (i >= 0) list[i] = raw; else list.push(raw);
  if (!writeList(PRESETS_KEY, list)) return null;
  changed();
  return { entry: entryOf(raw), replaced: i >= 0 };
}
export function removePreset(id) {
  const list = readList(PRESETS_KEY);
  const next = list.filter((c) => !c || String(c.id || c.name) !== String(id));
  if (next.length === list.length) return false;
  const ok = writeList(PRESETS_KEY, next);
  if (ok) changed();
  return ok;
}
// The saved one these choices are, if any.
export function presetOf(sel) {
  const key = rulesKey(sel);
  return readPresets().find((p) => rulesKey(p.sel) === key) || null;
}

/* ------------------------------------------------------------ recent games */

// { sel, at }, newest first.
export function readRecent() {
  return readList(RECENT_KEY)
    .map((r) => (r && r.sel && typeof r.sel === "object" ? { sel: normalizeSelections(r.sel), at: Number(r.at) || 0 } : null))
    .filter(Boolean).slice(0, RECENT_MAX);
}
// A game begun with these choices: first in the list, once.
export function noteRecent(sel, at = Date.now()) {
  const s = normalizeSelections(cloneSelections(sel));
  const key = rulesKey(s);
  const list = [{ sel: s, at }, ...readRecent().filter((r) => rulesKey(r.sel) !== key)].slice(0, RECENT_MAX);
  if (writeList(RECENT_KEY, list)) changed();
  return list;
}

/* A preset or a recent game made ready to play, in the sheet: the
   squares it rolled at random rolled again (each game its own); the
   ones placed by hand stay. */
export function readyToUse(sel) {
  return refreshSpots(normalizeSelections(cloneSelections(sel)));
}

/* ------------------------------------------------------------ what to call it */

const STD = Object.fromEntries(PIECE_OPTIONS.map((p) => [p.key, p.def]));
const NAMES = Object.fromEntries(PIECE_OPTIONS.map((p) => [p.key, p.name]));
// A law's name, short, for a preset's name.
const LAW_SHORT = {
  slide: "Orthogonal slide", diagonalSlide: "Diagonal slide", shoving: "Shoving", cantileverPivot: "Cantilever pivot",
  threeActions: "3 actions per turn", splitMovement: "Split movement", splitThree: "Split movement", punto: "Punto",
  closedCorners: "Closed corners",
};
const some = (n, key) => (n === 1 ? tr(NAMES[key]) : inWords("{n} {piece}", { n, piece: NAMES[key] }));
// What its pieces are, against the classic five: "1×3 Block for Flaco".
function piecesPart(s) {
  const fewer = PIECE_OPTIONS.filter((p) => s.counts[p.key] < STD[p.key]), more = PIECE_OPTIONS.filter((p) => s.counts[p.key] > STD[p.key]);
  if (!fewer.length && !more.length) return "";
  if (fewer.length === 1 && more.length === 1) {
    const out = STD[fewer[0].key] - s.counts[fewer[0].key], inn = s.counts[more[0].key] - STD[more[0].key];
    if (out === inn) return inWords("{these} for {those}", { these: some(inn, more[0].key), those: some(out, fewer[0].key) });
  }
  const changes = [
    ...more.map((p) => (STD[p.key] ? inWords("{n} {piece}", { n: s.counts[p.key], piece: p.name }) : `+${some(s.counts[p.key], p.key)}`)),
    ...fewer.map((p) => (s.counts[p.key] ? inWords("{n} {piece}", { n: s.counts[p.key], piece: p.name }) : inWords("no {piece}", { piece: p.name }))),
  ];
  if (changes.length > 2) { const n = totalPieces(s); return inWords(n === 1 ? "{n} piece" : "{n} pieces", { n }); }
  return changes.join(", ");
}
/* A name for a set of choices, said the way a player would (filled in
   for them to keep or change): "El Cabeza"; "Cabeza Nova · 1×3 Block for
   Flaco"; "Shoving, Split movement · 12 × 12"; "All rules". (The game
   named only as El Cabeza or Cabeza Nova, user: "The game name is "El
   Cabeza" and the new version is "Cabeza Nova". Refer to them both only
   by these names."; and by the rules, as the title is: gameTitle.) */
export function suggestName(sel) {
  const s = normalizeSelections(sel);
  if (isStandardGame(s)) return gameTitle(s);
  const lawsOn = RULE_LAWS.filter((l) => s.laws[l.key] && l.key !== "punto" && !(l.key === "threeActions" && s.laws.splitThree));
  const parts = [];
  if (allLawsOn(s)) parts.push(inWords("All rules"));
  else if (lawsOn.length) {
    const named = lawsOn.slice(0, 2).map((l) => tr(LAW_SHORT[l.key] || l.name)).join(", ");
    parts.push(lawsOn.length > 2 ? `${named} +${lawsOn.length - 2}` : named);
  } else parts.push(gameTitle(s));
  const pcs = piecesPart(s);
  if (pcs) parts.push(pcs);
  if (s.rows !== DEFAULT_BOARD_DIM || s.cols !== DEFAULT_BOARD_DIM) parts.push(boardLabel(s));
  if (s.missing) parts.push(inWords("missing squares"));
  if (s.laws.blackHoleSquares) parts.push(inWords("singularities"));
  if (s.halfStart) parts.push(inWords("anywhere in your half"));
  else if (s.random) parts.push(inWords("shuffled start"));
  // (Punto alone: the classic game but for it.)
  if (parts.length === 1 && !lawsOn.length && s.laws.punto) parts.push(tr("Punto"));
  while (parts.length > 1 && parts.join(" · ").length > SUGGEST_MAX) parts.pop();
  const name = parts.join(" · ");
  return name.length > SUGGEST_MAX ? `${name.slice(0, SUGGEST_MAX - 1).trimEnd()}…` : name;
}
// The laws as the corner menu counts them (the two Split movements one).
const lawCount = (s) => { const l = s.laws; return [l.slide, l.diagonalSlide, l.shoving, l.cantileverPivot, l.splitMovement || l.splitThree || l.threeActions, l.punto, l.closedCorners].filter(Boolean).length; };
/* The line under a name: "2 laws · 6 pieces · 10 × 10", as the corner
   menu's tab sums a game up; the classic game, "The classic game". */
export function describeSetup(sel) {
  const s = normalizeSelections(sel);
  if (isStandardGame(s)) return inWords("The classic game");
  const n = lawCount(s), pcs = totalPieces(s);
  return [n ? inWords(n === 1 ? "{n} law" : "{n} laws", { n }) : inWords("No laws"), inWords(pcs === 1 ? "{n} piece" : "{n} pieces", { n: pcs }), boardLabel(s)].join(" · ");
}
/* A line with a preset's name in it, in the player's language, the name
   as they wrote it: not looked up as the line's own words are (one named
   "Play" stays "Play"). Shown where nothing looks it up again (a
   component of its own; data-said in a page's HTML). */
export const withName = (line, name) => inWords(line).split("{name}").join(String(name));
// When: "Today", "Yesterday", or the day ("Nov 27").
export function whenLabel(at, now = Date.now()) {
  if (!at) return "";
  const day = (ms) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const days = Math.round((day(now) - day(at)) / 86400000);
  if (days <= 0) return inWords("Today");
  if (days === 1) return inWords("Yesterday");
  try { return new Date(at).toLocaleDateString(language() === "en" ? "en-US" : language(), { month: "short", day: "numeric" }); } catch (e) { return new Date(at).toDateString().slice(4, 10); }
}

