/* The complexity study's engine driver. Everything a game does goes
   through the game's own engine (engine/*.js), set up as config.mjs
   says; nothing here changes a rule. What the engine keeps private to
   the AI (its make/unmake and "does this crush end the game") is
   mirrored line for line below.

   - placeStart: each side at random, legally, in its own starting area.
   - stepsNow / randomTurn: the turn's legal single steps, and a random
     player that takes a uniform one at each point until its actions run
     out (a turn ending where it began, which the game voids, is drawn
     again).
   - countTurnPositions: the exact number of distinct positions a turn
     can end in (Arimaa's measure): every legal sequence of up to the
     turn's actions, split over up to its pieces, each end position
     counted once, the start itself not (no passing). Checked against the
     game's own turn generator (engine/ai.js generateTurns): the same
     counts, plus the few split turns the game allows and the AI's
     generator prunes (a piece stepping aside and back to let another
     through; chassis settleTurn voids only a one-piece turn back where it
     began).
   - aiTurn: the game's own AI (findBestAiTurn) with the arguments the
     game passes it (chassis/ElCabeza3D.jsx), its turn applied through the
     game's own turn generator.
   - samplePosition: one draw of Knuth's estimator of the number of legal
     positions. */
import {
  setBoardDimensions, setActiveLaws, setBlackHoles, setMissingSquares, PIECE_META, GOAL_ROW,
  turnBudget, maxPiecesPerTurn, moveCost, setOpeningTurn, ACTIVE_LAWS, withFullTurn, BOARD_ROWS, BOARD_COLS,
} from "../../engine/constants.js";
import { legalMovesFor, pickBlackHoleSets, placedOnBoard, blackHoleAt, initialPiecesFor } from "../../engine/rules.js";
import { setOutPoses } from "../../engine/placement.js";
import { piecesClash, groundCellsOf, maskAt, allPosesOf } from "../../engine/shapes.js";
import { PIECE_ORIENTATIONS } from "../../engine/anomaly.js";
import { findBestAiTurn, AI_DIFFICULTY, generateTurns, placeKey, canEndGame, cabezaInDanger, lastSearchInfo } from "../../engine/ai.js";
import { LAWS } from "./config.mjs";

export const TYPES = Object.keys(PIECE_META);
const ALL_OFF = {
  splitMovement: false, splitThree: false, slide: false, diagonalSlide: false, blackHoleSquares: false,
  cantileverPivot: false, pivotPastEdge: false, pivotStopPastEdge: false, threeActions: false, shoving: false,
  shoveOnRolls: true, shoveOwn: true, shoveChain: false, punto: false, holeAnyExit: false,
};

/* ---- a seeded random source, so a game can be drawn again exactly. The
   engine draws from Math.random (its singularity picker, the AI's
   jitter), so the runner points Math.random at this for each item. ---- */
export function mulberry32(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.state = () => a;
  return next;
}
export function seedOf(...parts) {
  let h = 2166136261;
  for (const ch of parts.join("|")) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---- the board, laws and singularities ---- */
// (A board's own laws: every one on for the 18-piece setups, every one
// off for the standard game; see config.mjs.)
export function configure(board, holes) {
  setBoardDimensions(board.rows, board.cols);
  setActiveLaws({ ...ALL_OFF, ...(board.laws || LAWS) });
  setBlackHoles(holes || []);
  setMissingSquares([]);
}
// One set, placed by the game's own picker (pickBlackHoleSets: a square
// outside both sides' back two rows and its mirror through the centre).
export function pickSingularities(board, sets) {
  configure(board, []);
  return pickBlackHoleSets([], board.rows, board.cols, sets);
}

/* ---- the start ---- */
const onHole = (p) => groundCellsOf(p).some(([r, c]) => blackHoleAt(r, c));
function placeSide(side, board) {
  const [r0, r1] = side === "dark" ? [0, board.startRows] : [board.rows - board.startRows, board.rows];
  for (let attempt = 1; attempt <= 1000; attempt++) {
    const placed = [];
    let ok = true;
    for (const type of shuffle(TYPES.slice())) {
      const opts = [];
      for (const pose of setOutPoses(type)) {
        for (let row = r0; row + pose.h <= r1; row++) {
          for (let col = 0; col + pose.w <= board.cols; col++) {
            const cand = { id: `${side}-${type}`, type, owner: side, row, col, ...pose };
            if (onHole(cand) || placed.some((q) => piecesClash(cand, q))) continue;
            opts.push(cand);
          }
        }
      }
      if (!opts.length) { ok = false; break; }
      placed.push(pick(opts));
    }
    if (ok) return { pieces: placed, attempts: attempt };
  }
  throw new Error(`could not place ${side}`);
}
// Could either side end the game on its first turn (the game's own test,
// generateAnomalySetup: endingLine and the Cabeza's danger, a full turn)?
export function quickEnd(pieces) {
  return withFullTurn(() =>
    canEndGame(pieces, "dark") || canEndGame(pieces, "light") || cabezaInDanger(pieces, "light") || cabezaInDanger(pieces, "dark"));
}
// The standard game opens as the game does: rules.js initialPiecesFor.
const standardStart = (board) => initialPiecesFor(board.rows, board.cols).map((p) => ({ ...p }));
export function placeStart(board) {
  if (board.start === "standard") return { pieces: standardStart(board), redraws: 0, attempts: 0 };
  let redraws = 0, attempts = 0;
  for (;;) {
    const d = placeSide("dark", board), l = placeSide("light", board);
    attempts += d.attempts + l.attempts;
    const pieces = [...d.pieces, ...l.pieces];
    if (!quickEnd(pieces)) return { pieces, redraws, attempts };
    redraws++;
  }
}

/* ---- make/unmake, as engine/ai.js applyMove/undoMove ---- */
export function applyMove(pieces, piece, move) {
  const prevFields = { row: piece.row, col: piece.col, w: piece.w, h: piece.h, z: piece.z, vox: piece.vox };
  const c = move.candidate;
  piece.row = c.row; piece.col = c.col; piece.w = c.w; piece.h = c.h; piece.z = c.z; piece.vox = c.vox;
  let removedIndex = -1;
  if (move.crushes) { removedIndex = pieces.indexOf(move.crushes); pieces.splice(removedIndex, 1); }
  let shoved = null;
  if (move.shoves) {
    shoved = [];
    for (const sh of move.shoves) {
      const q = pieces.find((p) => p.id === sh.id);
      if (!q) continue;
      shoved.push({ piece: q, row: q.row, col: q.col });
      q.row = sh.row; q.col = sh.col;
    }
  }
  return { prevFields, removed: move.crushes || null, removedIndex, shoved };
}
export function undoMove(pieces, piece, undo) {
  const p = undo.prevFields;
  piece.row = p.row; piece.col = p.col; piece.w = p.w; piece.h = p.h; piece.z = p.z; piece.vox = p.vox;
  if (undo.shoved) for (const sh of undo.shoved) { sh.piece.row = sh.row; sh.piece.col = sh.col; }
  if (undo.removed) pieces.splice(undo.removedIndex, 0, undo.removed);
}
// engine/ai.js crushEndsGame: a crush ends the game if the crushed side
// has no other Cabeza (one a side here, so always).
const crushEndsGame = (pieces, crushed) =>
  !pieces.some((p) => p.type === "cabeza" && p.owner === crushed.owner && p.id !== crushed.id);

/* ---- a turn, step by step ---- */
// Every legal single step for `player`: any own piece the split allows
// (one already moved this turn, or a new one while the cap isn't reached;
// without split, only the piece already moving), any of its legal moves
// within the actions left.
export function stepsNow(pieces, player, used, moved, budget) {
  const remaining = budget - used;
  if (remaining <= 0) return [];
  const split = ACTIVE_LAWS.splitMovement;
  const out = [];
  for (const q of pieces) {
    if (q.owner !== player) continue;
    if (moved.size && !moved.has(q.id) && (!split || moved.size >= maxPiecesPerTurn())) continue;
    const moves = legalMovesFor(pieces, q, remaining);
    for (const dir in moves) out.push({ piece: q, dir, move: moves[dir] });
  }
  return out;
}
// What a step does to the game: the mover's Cabeza onto its goal row
// wins, a crush of the last Cabeza wins; a wormhole ends the turn.
export function stepEnds(pieces, st) {
  const m = st.move;
  const goal = !m.crushes && st.piece.type === "cabeza" && m.candidate.row === GOAL_ROW[st.piece.owner];
  const crush = !!m.crushes && crushEndsGame(pieces, m.crushes);
  return { goal, crush, terminal: goal || crush || !!m.teleports };
}
export const stateKey = (p) => `${p.row},${p.col},${p.w},${p.h},${p.z},${p.vox || ""}`;
const positionSnapshot = (pieces) => new Map(pieces.map((p) => [p.id, stateKey(p)]));
const samePosition = (pieces, snap) => pieces.length === snap.size && pieces.every((p) => snap.get(p.id) === stateKey(p));

/* A random legal turn. Returns { steps, stepOptions: [legal steps at
   each point], ended: null | "goal" | "crush" | "stuck", redrawn }. */
export function randomTurn(pieces, player) {
  const budget = turnBudget();
  let redrawn = 0;
  for (let tries = 0; tries < 100; tries++) {
    const before = positionSnapshot(pieces);
    const moved = new Set(), undos = [], stepOptions = [];
    let used = 0, ended = null;
    for (;;) {
      const opts = stepsNow(pieces, player, used, moved, budget);
      if (!opts.length) break;
      stepOptions.push(opts.length);
      const st = pick(opts);
      const end = stepEnds(pieces, st);
      undos.push([st.piece, applyMove(pieces, st.piece, st.move)]);
      moved.add(st.piece.id);
      used += moveCost(st.move);
      if (end.goal) { ended = "goal"; break; }
      if (end.crush) { ended = "crush"; break; }
      if (st.move.teleports) break;
    }
    if (!undos.length) return { steps: 0, stepOptions, ended: "stuck", redrawn };
    // A one-piece turn back where it began is void in the game (chassis
    // settleTurn); a longer one never ends at the start (it needs 4 steps).
    if (ended || !samePosition(pieces, before)) return { steps: undos.length, stepOptions, ended, redrawn };
    for (let i = undos.length - 1; i >= 0; i--) undoMove(pieces, undos[i][0], undos[i][1]);
    redrawn++;
  }
  return { steps: 0, stepOptions: [], ended: "stuck", redrawn };
}

/* The exact number of distinct end-of-turn positions. */
export function countTurnPositions(pieces, player, limitMs = Infinity) {
  const budget = turnBudget();
  const start = positionSnapshot(pieces);
  const seen = new Set();
  const touched = new Map(); // id -> how many steps of the walk touch it
  const moved = new Set();
  const deadline = performance.now() + limitMs;
  let nodes = 0, timedOut = false, wins = 0;
  const byId = new Map(pieces.map((p) => [p.id, p]));
  const keyNow = () => {
    const parts = [];
    for (const id of touched.keys()) {
      const p = pieces.includes(byId.get(id)) ? byId.get(id) : null;
      const s = p ? stateKey(p) : "X";
      if (s !== start.get(id)) parts.push(id + "@" + s);
    }
    return parts.sort().join("|");
  };
  const touch = (id, d) => { const n = (touched.get(id) || 0) + d; if (n) touched.set(id, n); else touched.delete(id); };
  const walk = (used) => {
    if (timedOut) return;
    if ((++nodes & 1023) === 0 && performance.now() > deadline) { timedOut = true; return; }
    for (const st of stepsNow(pieces, player, used, moved, budget)) {
      const end = stepEnds(pieces, st);
      const firstForQ = !moved.has(st.piece.id);
      const ids = [st.piece.id, ...(st.move.shoves || []).map((s) => s.id), ...(st.move.crushes ? [st.move.crushes.id] : [])];
      const undo = applyMove(pieces, st.piece, st.move);
      if (firstForQ) moved.add(st.piece.id);
      ids.forEach((id) => touch(id, 1));
      const k = keyNow();
      if (k && !seen.has(k)) { seen.add(k); if (end.goal || end.crush) wins++; }
      if (!end.terminal) walk(used + moveCost(st.move));
      ids.forEach((id) => touch(id, -1));
      if (firstForQ) moved.delete(st.piece.id);
      undoMove(pieces, st.piece, undo);
    }
  };
  walk(0);
  return { positions: seen.size, winning: wins, nodes, timedOut };
}

/* ---- the game's own AI, as the game calls it ---- */
export function newAiMemory() {
  return { streak: { dark: 0, light: 0 }, pieceStreaks: { dark: {}, light: {} }, places: { dark: [], light: [] } };
}
export function aiConfig(spec, turnNo) {
  const base = AI_DIFFICULTY[spec.tier];
  return { ...base, ...(spec.timeBudgetMs ? { timeBudgetMs: spec.timeBudgetMs } : {}), openingTurn: turnNo };
}
// One AI turn: plan, then play it through the game's own turn generator.
// Returns { ended, ms, depth, ids, cabeza }.
export async function aiTurn(pieces, player, spec, turnNo, mem) {
  const recentPlaces = {};
  for (const snap of mem.places[player]) for (const id in snap) (recentPlaces[id] || (recentPlaces[id] = [])).push(snap[id]);
  const t0 = performance.now();
  const plan = await findBestAiTurn(pieces, player, aiConfig(spec, turnNo), mem.streak[player], turnNo, mem.pieceStreaks[player], recentPlaces);
  const ms = performance.now() - t0;
  const depth = lastSearchInfo.depth || 0;
  { const snap = {}; for (const p of pieces) if (p.owner === player) snap[p.id] = placeKey(p); mem.places[player] = [...mem.places[player], snap].slice(-3); }
  if (!plan) return { ended: "stuck", ms, depth, ids: [], cabeza: false };
  setOpeningTurn(turnNo);
  let turns;
  try { turns = generateTurns(pieces, player); } finally { setOpeningTurn(-1); }
  const keyOfPlan = plan.steps ? plan.steps.map((s) => s.pieceId + ":" + s.dir).join(",") : plan.pieceId + ":" + plan.dirs.join(">");
  const turn = turns.find((t) => (t.steps ? t.steps.map((s) => s.piece.id + ":" + s.dir).join(",") : t.piece.id + ":" + t.dirs.join(">")) === keyOfPlan);
  if (!turn) throw new Error("the AI's turn is not among the legal turns: " + keyOfPlan);
  const steps = turn.steps ? turn.steps.map((s) => [s.piece, s.move]) : turn.moves.map((m) => [turn.piece, m]);
  const ids = new Set();
  let cabeza = false, ended = null;
  for (const [pc, mv] of steps) {
    const end = stepEnds(pieces, { piece: pc, move: mv });
    ids.add(pc.id);
    if (pc.type === "cabeza") cabeza = true;
    applyMove(pieces, pc, mv);
    if (end.goal) ended = "goal";
    else if (end.crush) ended = "crush";
  }
  mem.streak[player] = cabeza ? mem.streak[player] + 1 : 0;
  { const next = {}; for (const id of ids) next[id] = (mem.pieceStreaks[player][id] || 0) + 1; mem.pieceStreaks[player] = next; }
  return { ended, ms, depth, ids: [...ids], cabeza };
}

/* ---- the number of positions: Knuth's sequential estimator ----
   The 36 pieces are placed one by one in a fixed order (biggest first).
   For each, every legal (pose, square) is counted given the ones already
   down, and one is drawn at random; the product of the counts is an
   unbiased estimate of the number of legal arrangements (Knuth 1975).
   Poses: every way a piece can be turned (allPosesOf: every rotation of
   a shaped piece, balanced ones included, since rolls and pivots reach
   them all; a box's distinct orientations). Legal: where the engine lets
   a piece stand (placedOnBoard: on the board, or with Stop past the edge
   a raised part out past it), no shared cube with another piece (the
   engine's piecesClash, done on a grid of the same level masks), nothing
   standing on a singularity, no Cabeza on its own goal row (that game is
   over). The side to move doubles it (analyze.mjs). */
export function posesOf(type) {
  const curated = PIECE_ORIENTATIONS[type] || setOutPoses(type);
  if (curated.length && curated[0].vox) return allPosesOf(curated[0].vox).map(({ w, h, z, vox }) => ({ w, h, z, vox }));
  return curated.map(({ w, h, z }) => ({ w, h, z }));
}
const cubesOf = (type, pose) => pose.vox ? pose.vox.split(";").length : pose.w * pose.h * pose.z;
export function positionPieces(board = null) {
  const list = [];
  if (board && board.roster === "standard") for (const p of standardStart(board)) list.push({ id: p.id, type: p.type, owner: p.owner, start: p });
  else for (const side of ["dark", "light"]) for (const type of TYPES) list.push({ id: `${side}-${type}`, type, owner: side });
  const size = (t) => Math.max(...posesOf(t).map((p) => cubesOf(t, p)));
  return list.sort((a, b) => size(b.type) - size(a.type) || (a.id < b.id ? -1 : 1));
}
const PAD = 5;
function poseCells(pose) {
  // Squares the pose covers (offsets) with their level masks, and which
  // of them it stands on.
  const probe = { row: 0, col: 0, ...pose };
  const cells = [];
  for (let y = 0; y < pose.h; y++) for (let x = 0; x < pose.w; x++) {
    const m = maskAt(probe, y, x);
    if (m) cells.push([y, x, m]);
  }
  return cells;
}
export function samplePosition(order, statesOf = null) {
  const rows = BOARD_ROWS, cols = BOARD_COLS;
  const W = cols + 2 * PAD, H = rows + 2 * PAD;
  const grid = new Int32Array(W * H);
  const counts = [];
  const placed = [];
  let log10 = 0;
  for (const pc of order) {
    const opts = [];
    // (The standard game: only the squares and poses the piece can reach.)
    if (statesOf) for (const st of statesOf(pc)) {
      if (pc.type === "cabeza" && st.row === GOAL_ROW[pc.owner]) continue;
      // (The pose alone: poseCells measures from the square it's given.)
      const cells = poseCells({ w: st.w, h: st.h, z: st.z, ...(st.vox ? { vox: st.vox } : {}) });
      let free = true;
      for (const [y, x, m] of cells) {
        if (grid[(st.row + y + PAD) * W + (st.col + x + PAD)] & m) { free = false; break; }
        if ((m & 1) && blackHoleAt(st.row + y, st.col + x)) { free = false; break; }
      }
      if (free) opts.push([{ ...pc, ...st }, cells]);
    }
    else for (const pose of posesOf(pc.type)) {
      const cells = poseCells(pose);
      for (let row = -pose.h + 1; row < rows; row++) {
        for (let col = -pose.w + 1; col < cols; col++) {
          const cand = { ...pc, row, col, ...pose };
          if (!placedOnBoard(cand)) continue;
          if (pc.type === "cabeza" && row === GOAL_ROW[pc.owner]) continue;
          let free = true;
          for (const [y, x, m] of cells) {
            if (grid[(row + y + PAD) * W + (col + x + PAD)] & m) { free = false; break; }
            if ((m & 1) && blackHoleAt(row + y, col + x)) { free = false; break; }
          }
          if (free) opts.push([cand, cells]);
        }
      }
    }
    counts.push(opts.length);
    if (!opts.length) return { log10: -Infinity, counts, dead: true };
    log10 += Math.log10(opts.length);
    const [cand, cells] = pick(opts);
    placed.push(cand);
    for (const [y, x, m] of cells) grid[(cand.row + y + PAD) * W + (cand.col + x + PAD)] |= m;
  }
  return { log10, counts, dead: false, placed };
}
// The same count with nothing else on the board, each piece alone: the
// product of these is a bound that ignores pieces getting in each other's way.
export function aloneCounts(order, statesOf = null) {
  return order.map((pc) => {
    if (statesOf) return statesOf(pc).filter((st) => !(pc.type === "cabeza" && st.row === GOAL_ROW[pc.owner])).length;
    let n = 0;
    for (const pose of posesOf(pc.type)) {
      for (let row = -pose.h + 1; row < BOARD_ROWS; row++) for (let col = -pose.w + 1; col < BOARD_COLS; col++) {
        const cand = { ...pc, row, col, ...pose };
        if (!placedOnBoard(cand)) continue;
        if (pc.type === "cabeza" && row === GOAL_ROW[pc.owner]) continue;
        if (groundCellsOf(cand).some(([r, c]) => blackHoleAt(r, c))) continue;
        n++;
      }
    }
    return n;
  });
}

/* Where a piece can get to on its own, from where it stands: every square
   and pose its moves reach on an otherwise empty board (the engine's own
   legalMovesFor, under the laws in force). Under the standard game's
   rolls alone this is less than everywhere: a 2 x 2 x 2 Opa rolls two
   squares at a time, so it keeps to a quarter of the squares, and the
   other boxes have their own such limits; the position count of the
   standard game draws from these. (With slides on, the 18-piece setups'
   pieces reach every square and pose, which validate.mjs checks.) */
export function reachableStates(start) {
  const key = (p) => `${p.row},${p.col},${p.w},${p.h},${p.z},${p.vox || ""}`;
  const first = { row: start.row, col: start.col, w: start.w, h: start.h, z: start.z, ...(start.vox ? { vox: start.vox } : {}) };
  const seen = new Map([[key(first), first]]);
  const queue = [first];
  const budget = turnBudget();
  for (let k = 0; k < queue.length; k++) {
    const at = { ...start, ...queue[k] };
    if (!at.vox) delete at.vox;
    const moves = legalMovesFor([at], at, budget);
    for (const dir in moves) {
      const c = moves[dir].candidate;
      const st = { row: c.row, col: c.col, w: c.w, h: c.h, z: c.z, ...(c.vox ? { vox: c.vox } : {}) };
      const kk = key(st);
      if (!seen.has(kk)) { seen.set(kk, st); queue.push(st); }
    }
  }
  return [...seen.values()];
}

export { setOpeningTurn, turnBudget, AI_DIFFICULTY, piecesClash };
