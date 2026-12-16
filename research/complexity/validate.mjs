/* Checks on the study's own code, against the game's engine.

     node research/complexity/validate.mjs

   1. Whole-turn counts (lib.mjs countTurnPositions) against the game's
      own turn generator (engine/ai.js generateTurns), end positions
      deduplicated: never fewer, and any more only split turns the game
      allows and the AI's generator prunes (see lib.mjs).
   2. Sampled positions (samplePosition) against the engine's own tests:
      no two pieces sharing a cube (piecesClash), every piece where the
      engine lets it stand (placedOnBoard), nothing standing on a
      singularity, no Cabeza on its own goal row.
   3. A sample's last count recomputed by brute force with piecesClash.
   4. Random starts: legal and inside each side's starting area (the
      standard game: the game's own opening).
   5. (With --reach; slow.) Where a piece can get to on its own: under the
      18-piece setups' laws every square and pose the position count
      allows (so it needs no reachability limit); under the standard
      game's, the limits its count uses (an Opa on a quarter of the
      squares).

     node research/complexity/validate.mjs [--reach] [--board=19|10|std] */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BOARDS } from "./config.mjs";
import {
  mulberry32, configure, placeStart, randomTurn, countTurnPositions, applyMove, undoMove, positionPieces,
  samplePosition, posesOf, setOpeningTurn, stateKey, reachableStates, TYPES,
} from "./lib.mjs";
import { initialPiecesFor } from "../../engine/rules.js";
import { setOutPoses } from "../../engine/placement.js";
import { generateTurns } from "../../engine/ai.js";
import { placedOnBoard, blackHoleAt } from "../../engine/rules.js";
import { piecesClash, groundCellsOf } from "../../engine/shapes.js";
import { GOAL_ROW, BOARD_ROWS, BOARD_COLS } from "../../engine/constants.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const setupFile = process.env.COMPLEXITY_RESULTS ? path.join(process.env.COMPLEXITY_RESULTS, "setup.json") : path.join(HERE, "results", "setup.json");
const setup = JSON.parse(fs.readFileSync(setupFile, "utf8"));
let fails = 0;
const check = (ok, what) => { if (!ok) { fails++; console.log("  FAIL " + what); } return ok; };

function viaGenerateTurns(pieces, player) {
  const start = new Map(pieces.map((p) => [p.id, stateKey(p)]));
  const seen = new Set();
  for (const t of generateTurns(pieces, player)) {
    const steps = t.steps ? t.steps.map((s) => [s.piece, s.move]) : t.moves.map((m) => [t.piece, m]);
    const undos = steps.map(([pc, mv]) => [pc, applyMove(pieces, pc, mv)]);
    const parts = [];
    for (const id of start.keys()) { const p = pieces.find((q) => q.id === id); const s = p ? stateKey(p) : "X"; if (s !== start.get(id)) parts.push(id + "@" + s); }
    const k = parts.sort().join("|");
    if (k) seen.add(k);
    for (let i = undos.length - 1; i >= 0; i--) undoMove(pieces, undos[i][0], undos[i][1]);
  }
  return seen.size;
}

const only = (process.argv.find((a) => a.startsWith("--board=")) || "").slice(8);
for (const key of Object.keys(BOARDS)) {
  if (only && key !== only) continue;
  const board = BOARDS[key];
  const holes = setup.boards[key].singularities;
  configure(board, holes);
  Math.random = mulberry32(12345 + (key === "std" ? 777 : Number(key)));
  const standard = board.start === "standard";
  console.log(standard ? "the standard game (10 x 10):" : `${key} x ${key}:`);

  // 4. Starts.
  for (let n = 0; n < 50; n++) {
    const { pieces } = placeStart(board);
    if (standard) {
      const want = initialPiecesFor(board.rows, board.cols);
      check(JSON.stringify(pieces) === JSON.stringify(want), "start: not the game's own opening");
      for (let a = 0; a < pieces.length; a++) for (let b = a + 1; b < pieces.length; b++) check(!piecesClash(pieces[a], pieces[b]), `start: ${pieces[a].id} and ${pieces[b].id} clash`);
      continue;
    }
    for (const p of pieces) {
      const [r0, r1] = p.owner === "dark" ? [0, board.startRows] : [board.rows - board.startRows, board.rows];
      check(p.row >= r0 && p.row + p.h <= r1 && p.col >= 0 && p.col + p.w <= board.cols, `start: ${p.id} outside its area`);
      check(!groundCellsOf(p).some(([r, c]) => blackHoleAt(r, c)), `start: ${p.id} on a singularity`);
    }
    for (let a = 0; a < pieces.length; a++) for (let b = a + 1; b < pieces.length; b++) check(!piecesClash(pieces[a], pieces[b]), `start: ${pieces[a].id} and ${pieces[b].id} clash`);
    check(pieces.length === 36, "start: 36 pieces");
  }
  console.log("  starts: 50 checked");

  // 1. Whole-turn counts.
  let same = 0, more = 0, extra = 0;
  for (let g = 0; g < 12; g++) {
    const { pieces } = placeStart(board);
    let player = "dark";
    const stop = [0, 3, 12, 40, 90, 150][g % 6];
    let over = false;
    for (let t = 0; t < stop && !over; t++) {
      setOpeningTurn(t);
      try { over = !!randomTurn(pieces, player).ended; } finally { setOpeningTurn(-1); }
      if (!over) player = player === "dark" ? "light" : "dark";
    }
    if (over) continue;
    setOpeningTurn(stop);
    try {
      const mine = countTurnPositions(pieces, player).positions;
      const theirs = viaGenerateTurns(pieces, player);
      check(mine >= theirs, `turn count below the game's generator: ${mine} < ${theirs}`);
      if (mine === theirs) same++; else { more++; extra += mine - theirs; }
    } finally { setOpeningTurn(-1); }
  }
  console.log(`  whole-turn counts: ${same} the same as the game's generator, ${more} with ${extra} more (split turns it prunes)`);

  // 2 and 3. Positions.
  const byId = new Map(positionPieces(board).map((p) => [p.id, p]));
  const order = setup.boards[key].positionOrder.map((id) => byId.get(id));
  const reach = standard ? new Map(order.map((p) => [p.id, reachableStates(p.start)])) : null;
  const statesOf = reach ? (pc) => reach.get(pc.id) : null;
  for (let n = 0; n < 100; n++) {
    const r = samplePosition(order, statesOf);
    if (!check(!r.dead, "positions: a sample died")) continue;
    const ps = r.placed;
    for (const p of ps) {
      check(placedOnBoard(p), `positions: ${p.id} not where it may stand`);
      check(!groundCellsOf(p).some(([rr, cc]) => blackHoleAt(rr, cc)), `positions: ${p.id} on a singularity`);
      if (p.type === "cabeza") check(p.row !== GOAL_ROW[p.owner], `positions: ${p.id} on its goal row`);
    }
    for (let a = 0; a < ps.length; a++) for (let b = a + 1; b < ps.length; b++) check(!piecesClash(ps[a], ps[b]), `positions: ${ps[a].id} and ${ps[b].id} clash`);
    if (n < 5) {
      const last = order[order.length - 1], before = ps.slice(0, -1);
      let brute = 0;
      const where = statesOf ? statesOf(last).map((st) => ({ ...last, ...st }))
        : posesOf(last.type).flatMap((pose) => { const out = []; for (let row = -pose.h + 1; row < BOARD_ROWS; row++) for (let col = -pose.w + 1; col < BOARD_COLS; col++) out.push({ ...last, row, col, ...pose }); return out; });
      for (const cand of where) {
        const row = cand.row;
        if (!placedOnBoard(cand)) continue;
        if (last.type === "cabeza" && row === GOAL_ROW[last.owner]) continue;
        if (groundCellsOf(cand).some(([rr, cc]) => blackHoleAt(rr, cc))) continue;
        if (before.some((q) => piecesClash(cand, q))) continue;
        brute++;
      }
      check(brute === r.counts[r.counts.length - 1], `positions: last count ${r.counts[r.counts.length - 1]} vs brute force ${brute}`);
    }
  }
  console.log("  positions: 100 samples checked, 5 last counts recomputed");

  // 5. Where a piece gets to on its own (slow; --reach).
  if (process.argv.includes("--reach")) {
    const roster = standard ? order.filter((p) => p.owner === "dark") : TYPES.map((type) => ({ id: `dark-${type}`, type, owner: "dark" }));
    let all = 0, short = 0;
    for (const pc of roster) {
      // From a start where it may stand: its own in the standard game,
      // else its first set-out pose by the middle of the board.
      const pose = setOutPoses(pc.type)[0];
      const start = pc.start || { ...pc, row: Math.floor(BOARD_ROWS / 2), col: Math.floor(BOARD_COLS / 2), ...pose };
      const got = new Set(reachableStates(start).map((st) => stateKey(st)));
      let allowed = 0, missing = 0;
      for (const ps of posesOf(pc.type)) for (let row = -ps.h + 1; row < BOARD_ROWS; row++) for (let col = -ps.w + 1; col < BOARD_COLS; col++) {
        const cand = { ...pc, row, col, ...ps };
        if (!placedOnBoard(cand) || groundCellsOf(cand).some(([rr, cc]) => blackHoleAt(rr, cc))) continue;
        allowed++;
        if (!got.has(stateKey(cand))) missing++;
      }
      all++;
      if (missing) short++;
      if (standard || missing) console.log(`    ${pc.type}: reaches ${allowed - missing} of the ${allowed} places the count allows${standard && missing ? " (the standard game's count uses the " + (allowed - missing) + ")" : ""}`);
      if (!standard) check(!missing, `reach: ${pc.type} can't get to ${missing} of ${allowed} places the position count allows`);
    }
    console.log(`  reach: ${all} piece kinds walked, ${short} limited`);
  }
}
console.log(fails ? `${fails} check(s) failed` : "all checks passed");
process.exit(fails ? 1 : 0);
