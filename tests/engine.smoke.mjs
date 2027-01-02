import { createInitialPieces, legalMovesFor, sameState, pairLog, turnContinues, evaluateBlockLanding, pickMissingSquares, pickBlackHoleSquares, pickMissingSquarePairs, missingSquaresKeepPath, initialPiecesFor, getPieceAt, blockedDiagonalShoves } from "../engine/rules.js";
import { findBestAiTurn, AI_DIFFICULTY, evaluatePosition, generateTurns } from "../engine/ai.js";
import { setBlackHoles, setMissingSquares, turnBudget, MAX_PIECES_PER_TURN, moveCost, maxStepsFor, setFirstTurnShort, FIRST_TURN_SHORT, FIRST_TURN_CUT, setOpeningTurn, OPENING_TURN } from "../engine/constants.js";
import { pieceCenter, makeRoundedBox, pivotFor } from "../engine/geometry.js";
import { BOARD_ROWS, BOARD_COLS, setActiveLaws, isSlideKey } from "../engine/constants.js";
import { ACTIVE_LAWS } from "../engine/constants.js";
import { placedOnBoard } from "../engine/rules.js";
import { groundCellsOf } from "../engine/shapes.js";
import { whyNotSlide } from "../engine/why-not.js";

const pieces = createInitialPieces();
console.log("pieces:", pieces.length, "board:", BOARD_ROWS + "x" + BOARD_COLS);

const cabeza = pieces.find((p) => p.id === "dark-cabeza");
const moves = legalMovesFor(pieces, cabeza);
console.log("dark-cabeza legal moves:", Object.keys(moves));

console.log("evaluatePosition(dark):", evaluatePosition(pieces, "dark"));

const turn = await findBestAiTurn(pieces, "dark", AI_DIFFICULTY.easy, 0, 0);
console.log("AI (easy) chosen turn:", turn && { pieceId: turn.pieceId, dirs: turn.dirs });

const geo = makeRoundedBox(0.8, 0.8, 0.8, 0.0625);
console.log("makeRoundedBox vertex count:", geo.attributes.position.count);

const pivot = pivotFor(pieces[0], "E");
console.log("pivotFor sample:", pivot.point.toArray(), pivot.angle);

console.log("pairLog([]):", pairLog([]));
console.log("sameState self-check:", sameState(pieces[0], pieces[0]));

// ---- Slide always costs TWO action points ----
// The AI's turn generator is the ground truth for the budget rule.
const slidePieces = [
  { id: "t", type: "turrito", owner: "dark", row: 3, col: 3, w: 1, h: 1, z: 2 },
  { id: "cd", type: "cabeza", owner: "dark", row: 0, col: 0, w: 1, h: 1, z: 2 },
  { id: "cl", type: "cabeza", owner: "light", row: 7, col: 7, w: 1, h: 1, z: 2 },
];

// A normal 2-point turn: a slide spends BOTH points, so it can only ever
// be a one-move turn — no slide+continue exists.
setActiveLaws({ slide: true, diagonalSlide: false, blackHoleSquares: false, cantileverPivot: false, splitMovement: false, threeActions: false });
const t2 = generateTurns(slidePieces, "dark");
const slideStop2 = t2.filter((t) => t.dirs.length === 1 && isSlideKey(t.dirs[0]));
const slideCont2 = t2.filter((t) => t.dirs.length >= 2 && t.dirs.some(isSlideKey));
console.log("[2-pt] slide-only turns:", slideStop2.length, "| slide+continue turns:", slideCont2.length);
if (slideStop2.length === 0) throw new Error("A single slide should be a valid 2-point turn");
if (slideCont2.length !== 0) throw new Error("In a 2-point turn a slide spends the whole turn — nothing should chain after it");

// A 3-point turn ("3 Actions"): a slide (2) leaves one point, so a slide
// then a single roll chains — and a roll then a slide too.
setActiveLaws({ slide: true, diagonalSlide: false, blackHoleSquares: false, cantileverPivot: false, splitMovement: false, threeActions: true });
const t3 = generateTurns(slidePieces, "dark");
const slideThenRoll = t3.filter((t) => t.dirs.length === 2 && isSlideKey(t.dirs[0]) && !isSlideKey(t.dirs[1]));
const noSlideSlide = t3.every((t) => t.dirs.filter(isSlideKey).length <= 1);
const noTripleAfterSlide = t3.every((t) => !(t.dirs.length === 3 && t.dirs.some(isSlideKey)));
console.log("[3-pt] slide-then-roll turns:", slideThenRoll.length);
if (slideThenRoll.length === 0) throw new Error("With 3 Actions a slide should leave one point for a follow-up roll");
if (!noSlideSlide) throw new Error("Two slides cost 4 points — impossible within a 3-point budget");
if (!noTripleAfterSlide) throw new Error("A slide costs 2, so a slide can never sit in a 3-move (3x1) turn");

// An Opa move (roll or slide) costs two points, so an Opa NEVER moves
// more than once in a turn — not even with a 3-point "3 Actions" budget.
// Its 2-point budget also lets it slide in a plain Slide game.
const opaPieces = [
  { id: "o", type: "opa", owner: "dark", row: 4, col: 4, w: 2, h: 2, z: 2 },
  { id: "cd", type: "cabeza", owner: "dark", row: 0, col: 0, w: 1, h: 1, z: 2 },
  { id: "cl", type: "cabeza", owner: "light", row: 9, col: 9, w: 1, h: 1, z: 2 },
];
setActiveLaws({ slide: true, diagonalSlide: false, blackHoleSquares: false, cantileverPivot: false, splitMovement: false, threeActions: false });
let opaTurns = generateTurns(opaPieces, "dark").filter((t) => t.pieceId === "o");
const opaPlainSlide = opaTurns.filter((t) => t.dirs.some(isSlideKey)).length;
const opaPlainMulti = opaTurns.filter((t) => t.dirs.length > 1).length;
console.log("[Opa] plain Slide — slide turns:", opaPlainSlide, "| multi-move turns:", opaPlainMulti);
if (opaPlainSlide === 0) throw new Error("A base-game Opa should be able to slide (2-point budget)");
if (opaPlainMulti !== 0) throw new Error("An Opa must never move more than once in a turn");
setActiveLaws({ slide: true, diagonalSlide: false, blackHoleSquares: false, cantileverPivot: false, splitMovement: false, threeActions: true });
opaTurns = generateTurns(opaPieces, "dark").filter((t) => t.pieceId === "o");
const opa3Multi = opaTurns.filter((t) => t.dirs.length > 1).length;
console.log("[Opa] Slide + 3 Actions — multi-move turns:", opa3Multi);
if (opa3Multi !== 0) throw new Error("Even with a 3-point budget, an Opa must never move more than once");
setActiveLaws({ slide: false, diagonalSlide: false, blackHoleSquares: false, cantileverPivot: false, splitMovement: false, threeActions: false });

// A Cabeza can NEVER crush another Cabeza — normally or via a wormhole.
// A block still crushes a lone enemy Cabeza.
setBlackHoles([]);
const cabA = { id: "dc", type: "cabeza", owner: "dark", row: 5, col: 5, w: 1, h: 1, z: 1 };
const cabB = { id: "lc", type: "cabeza", owner: "light", row: 5, col: 6, w: 1, h: 1, z: 1 };
const cabVsCab = Object.values(legalMovesFor([cabA, cabB], cabA)).filter((m) => m.crushes).length;
const blkVsCab = Object.values(legalMovesFor([{ id: "dt", type: "turrito", owner: "dark", row: 5, col: 5, w: 1, h: 1, z: 2 }, cabB], { id: "dt", type: "turrito", owner: "dark", row: 5, col: 5, w: 1, h: 1, z: 2 })).filter((m) => m.crushes && m.crushes.id === "lc").length;
console.log("[crush] Cabeza-onto-Cabeza crushes:", cabVsCab, "| block-onto-Cabeza crushes:", blkVsCab);
if (cabVsCab !== 0) throw new Error("A Cabeza must never be able to crush another Cabeza");
if (blkVsCab === 0) throw new Error("A block must still be able to crush a lone enemy Cabeza");
// Wormhole variant: a Cabeza whose ejection square holds an enemy Cabeza
// cannot enter that wormhole at all (no crush, no teleport onto it).
setActiveLaws({ slide: false, diagonalSlide: false, blackHoleSquares: true, cantileverPivot: false, splitMovement: false, threeActions: false });
setBlackHoles([{ row: 5, col: 4 }, { row: 4, col: 5 }]); // W entry ejects to (4,6)
const wormCab = { id: "dc2", type: "cabeza", owner: "dark", row: 5, col: 5, w: 1, h: 1, z: 1 };
const wormEnemy = { id: "lc2", type: "cabeza", owner: "light", row: 4, col: 6, w: 1, h: 1, z: 1 };
const wormCrush = Object.values(legalMovesFor([wormCab, wormEnemy], wormCab)).filter((m) => m.teleports && m.crushes).length;
if (wormCrush !== 0) throw new Error("A Cabeza must not wormhole-crush an enemy Cabeza at the ejection square");
setBlackHoles([]);
setActiveLaws({ slide: false, diagonalSlide: false, blackHoleSquares: false, cantileverPivot: false, splitMovement: false, threeActions: false });

// ---- Split Movement bank sizing ----
// turnBudget() is the whole-turn action-point bank the Split Movement law
// spends across up to MAX_PIECES_PER_TURN pieces: 2 normally, 3 with "3
// Actions". (The engine only sizes the bank/cap; the cross-piece spending
// itself is driven in the chassis for the human player.)
setActiveLaws({ slide: false, diagonalSlide: false, blackHoleSquares: false, cantileverPivot: false, splitMovement: true, threeActions: false });
if (turnBudget() !== 2) throw new Error("Split Movement alone is a 2-point bank");
setActiveLaws({ slide: false, diagonalSlide: false, blackHoleSquares: false, cantileverPivot: false, splitMovement: true, threeActions: true });
if (turnBudget() !== 3) throw new Error("Split Movement + 3 Actions is a 3-point bank");
if (MAX_PIECES_PER_TURN !== 2) throw new Error("At most two pieces may move in a turn");
console.log("[split] bank 2/3 and 2-piece cap OK");

// ---- The Punto law ----
// Off (the standard game), the game's first turn is a turn like any
// other. On, the game's first turn (constants.js OPENING_TURN marks
// which) is one action short: one action with 2 a turn (no Opa move,
// whose cost is two), two with 3; every turn after is whole. The
// computer's search takes it at its root only, and leaves the mark as it
// found it.
setActiveLaws({ slide: false, diagonalSlide: false, blackHoleSquares: false, cantileverPivot: false, splitMovement: false, threeActions: false, punto: false });
if (FIRST_TURN_CUT !== 1) throw new Error("The opener's first turn is one action short");
setFirstTurnShort(true);
if (turnBudget() !== 2 || maxStepsFor("turrito") !== 2) throw new Error("With the law off, the first turn is whole");
if (!generateTurns(createInitialPieces(), "dark").some((t) => t.dirs.length === 2)) throw new Error("...with two-action turns");
setActiveLaws({ punto: true });
if (turnBudget() !== 1 || maxStepsFor("turrito") !== 1 || maxStepsFor("cabeza") !== 1) throw new Error("A short first turn is one action");
if (Object.keys(legalMovesFor(createInitialPieces(), createInitialPieces().find((p) => p.id === "dark-opa"), maxStepsFor("opa"))).length !== 0) throw new Error("An Opa can't move in a one-action turn");
if (generateTurns(createInitialPieces(), "dark").some((t) => t.dirs.length !== 1)) throw new Error("Every first turn under the law is one action");
setActiveLaws({ threeActions: true });
if (turnBudget() !== 2 || maxStepsFor("flaco") !== 2) throw new Error("With 3 Actions the game's first turn is two actions");
setOpeningTurn(1);
if (turnBudget() !== 3 || maxStepsFor("flaco") !== 3) throw new Error("...the second the full three");
setOpeningTurn(2);
if (turnBudget() !== 3 || maxStepsFor("flaco") !== 3) throw new Error("...the third the full three");
setOpeningTurn(-1);
if (turnBudget() !== 3) throw new Error("...and unmarked, the full three");
setActiveLaws({ threeActions: false });
setOpeningTurn(1);
if (turnBudget() !== 2 || maxStepsFor("turrito") !== 2) throw new Error("With 2 actions the second turn is already whole");
setOpeningTurn(-1);
if (turnBudget() !== 2 || maxStepsFor("turrito") !== 2) throw new Error("After the opening the budget is whole again, the law on");
if (OPENING_TURN !== -1 || FIRST_TURN_SHORT) throw new Error("The marks read back");
{
  for (let i = 0; i < 4; i++) {
    const plan = await findBestAiTurn(createInitialPieces(), "dark", { ...AI_DIFFICULTY.easy, timeBudgetMs: 150, jitter: 3, openingJitter: 3, openingTurn: 0 }, 0, 0);
    if (!plan || (plan.steps ? plan.steps.length : plan.dirs.length) !== 1) throw new Error("The computer opening under the law plays one action: " + JSON.stringify(plan));
  }
  setActiveLaws({ threeActions: true });
  for (let i = 0; i < 4; i++) {
    const plan = await findBestAiTurn(createInitialPieces(), "dark", { ...AI_DIFFICULTY.easy, timeBudgetMs: 150, jitter: 3, openingJitter: 3, openingTurn: 0 }, 0, 0);
    const n = plan ? (plan.steps ? plan.steps.length : plan.dirs.length) : 0;
    if (!plan || n > 2) throw new Error("The computer's opening turn of a 3-action game under the law plays at most two actions: " + JSON.stringify(plan));
  }
  setActiveLaws({ threeActions: false });
  if (FIRST_TURN_SHORT) throw new Error("The search leaves the first-turn mark as it found it");
  setFirstTurnShort(true);
  const plan = await findBestAiTurn(createInitialPieces(), "light", { ...AI_DIFFICULTY.easy, timeBudgetMs: 150 }, 0, 1);
  if (!FIRST_TURN_SHORT) throw new Error("...and puts it back when it was on");
  setFirstTurnShort(false);
  if (!plan) throw new Error("the search still answers with the mark on outside it");
  setActiveLaws({ punto: false });
  let two = false;
  for (let i = 0; i < 6 && !two; i++) {
    const p = await findBestAiTurn(createInitialPieces(), "dark", { ...AI_DIFFICULTY.easy, timeBudgetMs: 150, jitter: 3, openingJitter: 3, openingTurn: 0 }, 0, 0);
    two = !!p && (p.steps ? p.steps.length : p.dirs.length) === 2;
  }
  if (!two) throw new Error("With the law off the computer's opening turn may use both actions");
}
setActiveLaws({ punto: false });
console.log("[punto] the Punto law: the opener's first turn one action short, the search's root alone OK");

// turnContinues is the single "is there another move?" rule the live game
// and AI both defer to. Board: an Opa plus a Turrito (both Dark) with the
// two Cabezas parked out of the way. Budget 3 (Split + 3 Actions).
setActiveLaws({ slide: false, diagonalSlide: false, blackHoleSquares: false, cantileverPivot: false, splitMovement: true, threeActions: true });
const contPieces = [
  { id: "o", type: "opa", owner: "dark", row: 4, col: 4, w: 2, h: 2, z: 2 },
  { id: "t", type: "turrito", owner: "dark", row: 1, col: 1, w: 1, h: 1, z: 2 },
  { id: "cd", type: "cabeza", owner: "dark", row: 0, col: 0, w: 1, h: 1, z: 2 },
  { id: "cl", type: "cabeza", owner: "light", row: 9, col: 9, w: 1, h: 1, z: 2 },
];
const contOpa = contPieces[0];
const contT = contPieces[1];
// Opa just rolled (used 2 of 3). It can't move again (its cheapest move is
// 2, only 1 left), but with Split Movement the Turrito can spend the last
// point — so the turn stays open.
if (turnContinues(contPieces, "dark", ["o"], contOpa, 2, 3, true) !== true)
  throw new Error("Split: after an Opa roll a different piece may still take the leftover point");
// Same position WITHOUT Split Movement: the Opa is done and no other piece
// may join, so the turn ends.
if (turnContinues(contPieces, "dark", ["o"], contOpa, 2, 3, false) !== false)
  throw new Error("Without Split Movement a spent Opa ends the turn");
// The 2-piece cap: two distinct pieces have already moved, so no third may
// start even though a point remains.
if (turnContinues(contPieces, "dark", ["o", "t"], contOpa, 2, 3, true) !== false)
  throw new Error("At most two distinct pieces may move, even with a point left");
// A spent bank always ends the turn, Split or not.
if (turnContinues(contPieces, "dark", ["o"], contOpa, 3, 3, true) !== false)
  throw new Error("A spent bank ends the turn");
// A piece that can still move itself keeps the turn open with or without Split.
if (turnContinues(contPieces, "dark", ["t"], contT, 1, 3, false) !== true)
  throw new Error("A piece with a legal move and points left continues its own turn");
console.log("[split] turnContinues: Opa+leftover, no-split, 2-piece cap, spent-bank OK");
setActiveLaws({ slide: false, diagonalSlide: false, blackHoleSquares: false, cantileverPivot: false, splitMovement: false, threeActions: false });

// ---- Missing Squares TOPOLOGIES option: unlike Black Hole Squares,
// simply impassable — no wormhole, no teleport, no crush. A candidate
// whose footprint overlaps one at all is illegal, checked at both
// chokepoints every move type funnels through. ----
// A Cabeza step directly onto one is refused; other directions stay legal.
setMissingSquares([{ row: 5, col: 6 }]);
const missCab = { id: "mc", type: "cabeza", owner: "dark", row: 5, col: 5, w: 1, h: 1, z: 1 };
const missMoves = legalMovesFor([missCab], missCab);
if (missMoves.E) throw new Error("A Cabeza must not be able to step onto a Missing Square");
if (!missMoves.W) throw new Error("A Cabeza's other directions must stay legal near a Missing Square");
console.log("[missing squares] Cabeza step onto a missing square refused, others OK");

// A block's landing footprint overlapping one at all is illegal (any
// overlap, not just an exact single-cell match — unlike a black hole,
// which requires an exact 1-cell fit to redirect).
setMissingSquares([{ row: 3, col: 3 }, { row: 3, col: 4 }]);
const missBlock = { id: "mb", type: "chato", owner: "dark", row: 3, col: 3, w: 2, h: 1, z: 2 };
const missBlockVerdict = evaluateBlockLanding([], missBlock, [0, 1]);
if (missBlockVerdict.legal) throw new Error("A block landing on a Missing Square must be illegal");
const clearBlockVerdict = evaluateBlockLanding([], { ...missBlock, row: 6, col: 6 }, [0, 1]);
if (!clearBlockVerdict.legal) throw new Error("A block landing clear of any Missing Square must stay legal");
console.log("[missing squares] block landing overlap refused, clear landing OK");

// A wormhole must not eject a piece onto a Missing Square either — same
// "checked wherever a candidate is checked" reasoning as the crush test
// above, just for the ejection square instead of the hole itself.
setActiveLaws({ slide: false, diagonalSlide: false, blackHoleSquares: true, cantileverPivot: false, splitMovement: false, threeActions: false });
setBlackHoles([{ row: 5, col: 4 }, { row: 4, col: 5 }]); // W entry ejects to (4,6)
setMissingSquares([{ row: 4, col: 6 }]);
const wormMissCab = { id: "dc4", type: "cabeza", owner: "dark", row: 5, col: 5, w: 1, h: 1, z: 1 };
const wormMissMoves = legalMovesFor([wormMissCab], wormMissCab);
if (wormMissMoves.W) throw new Error("A wormhole must not eject a piece onto a Missing Square");
setBlackHoles([]);
setMissingSquares([]);
setActiveLaws({ slide: false, diagonalSlide: false, blackHoleSquares: false, cantileverPivot: false, splitMovement: false, threeActions: false });
console.log("[missing squares] wormhole ejection onto a missing square refused");

// pickMissingSquares' own avoid list (used to keep it off Black Hole
// Squares' cells when both are active — see themes/futuris-singularity.js's
// buildMissingSquaresPlacement) and its path guard: a 2x3 board has three
// mirror pairs, (0,0)/(1,2), (0,1)/(1,1) and (0,2)/(1,0). The middle pair
// would cut the board in two, and reserving the first must then leave
// only the third.
for (let i = 0; i < 50; i++) {
  const avoidedPair = pickMissingSquares([], 2, 3, [{ row: 0, col: 0 }]);
  const avoidedSet = new Set(avoidedPair.map((p) => `${p.row},${p.col}`));
  if (!(avoidedSet.has("0,2") && avoidedSet.has("1,0")))
    throw new Error(`pickMissingSquares must skip a reserved pair and a board-splitting pair, got ${JSON.stringify(avoidedPair)}`);
}
console.log("[missing squares] pickMissingSquares respects its avoid list");

// The path guard itself: missing squares may never wall any square off.
if (!missingSquaresKeepPath([], 3, 3)) throw new Error("an empty board keeps a path");
if (missingSquaresKeepPath([{ row: 0, col: 1 }, { row: 1, col: 1 }, { row: 2, col: 1 }], 3, 3))
  throw new Error("a full column of missing squares splits the board");
if (missingSquaresKeepPath([{ row: 0, col: 1 }, { row: 1, col: 0 }], 3, 3))
  throw new Error("a corner boxed in by two missing squares is walled off");
if (!missingSquaresKeepPath([{ row: 0, col: 1 }, { row: 2, col: 1 }], 3, 3))
  throw new Error("two missing squares with a gap between them keep a path");
console.log("[missing squares] path guard detects walled-off squares");

// Up to five pairs (ten squares): every square distinct, mirrored in
// pairs, off the opening pieces, and never walling off the board — down
// to the 6x6 minimum.
for (const [rows, cols] of [[6, 6], [8, 8], [7, 9], [20, 20]]) {
  const pieces = initialPiecesFor(rows, cols);
  for (let i = 0; i < 60; i++) {
    const count = 1 + (i % 5);
    const squares = pickMissingSquarePairs(pieces, rows, cols, count);
    if (squares.length !== count * 2) throw new Error(`expected ${count} pairs on ${rows}x${cols}, got ${squares.length / 2}`);
    const keys = new Set(squares.map((q) => `${q.row},${q.col}`));
    if (keys.size !== squares.length) throw new Error(`duplicate missing squares on ${rows}x${cols}`);
    for (let j = 0; j < squares.length; j += 2) {
      const [a, b] = [squares[j], squares[j + 1]];
      if (b.row !== rows - 1 - a.row || b.col !== cols - 1 - a.col) throw new Error("missing squares must come in mirrored pairs");
    }
    if (squares.some((q) => getPieceAt(pieces, q.row, q.col))) throw new Error("a missing square landed on an opening piece");
    if (!missingSquaresKeepPath(squares, rows, cols)) throw new Error(`missing squares walled off part of a ${rows}x${cols} board`);
  }
}
console.log("[missing squares] up to five mirrored pairs, off the pieces, always leaving a path");

// Black Holes never land in either side's back two rows (random placement),
// checked across board heights down to the 6-row minimum.
for (const rows of [6, 7, 10, 20]) {
  for (let i = 0; i < 200; i++) {
    const pair = pickBlackHoleSquares([], rows, 8);
    if (pair.length !== 2) throw new Error(`no black hole pair found on a ${rows}-row board`);
    for (const h of pair) if (h.row < 2 || h.row > rows - 3) throw new Error(`black hole in a back row: ${JSON.stringify(h)} on ${rows} rows`);
  }
}
console.log("[black holes] never placed in either side's back two rows");

// ---- AI Split Movement: with the law on, the AI's candidate turns
// include two-piece turns, and every one of them is a turn a human could
// legally play — replayed step by step on a fresh copy, each step is a
// legal move for its piece with the shared bank's remaining points, the
// bank is never overspent, at most two distinct pieces move, and both
// actually end up changed. Generating them never disturbs the position.
function replaySplit(start, turn, budget) {
  const board = start.map((p) => ({ ...p }));
  let used = 0;
  const moved = new Set();
  for (const st of turn.steps) {
    const q = board.find((p) => p.id === st.pieceId);
    if (!q) throw new Error(`split step names a missing piece ${st.pieceId}`);
    const move = legalMovesFor(board, q, budget - used)[st.dir];
    if (!move) throw new Error(`illegal split step ${st.pieceId} ${st.dir} after ${used} points: ${JSON.stringify(turn.steps.map((x) => x.pieceId + ":" + x.dir))}`);
    used += moveCost(move);
    moved.add(q.id);
    Object.assign(q, move.candidate);
    if (move.crushes) board.splice(board.findIndex((p) => p.id === move.crushes.id), 1);
  }
  if (used > budget) throw new Error(`split turn overspent the bank (${used} > ${budget})`);
  if (moved.size !== 2) throw new Error(`split turn moved ${moved.size} pieces`);
  return board;
}
for (const threeActions of [false, true]) {
  // Slides on alongside 3 Actions: a slide (2 points) then another piece's roll (1).
  setActiveLaws({ splitMovement: true, threeActions, slide: threeActions, diagonalSlide: false, blackHoleSquares: false, cantileverPivot: false });
  let position = createInitialPieces().map((p) => ({ ...p }));
  let player = "light";
  let splitSeen = 0;
  for (let ply = 0; ply < 12; ply++) {
    const before = JSON.stringify(position);
    const turns = generateTurns(position, player);
    if (JSON.stringify(position) !== before) throw new Error("generateTurns must leave the position exactly as it found it");
    for (const t of turns.filter((t) => t.steps)) {
      replaySplit(position, t, turnBudget());
      splitSeen++;
    }
    // Advance by a random non-terminal turn to reach varied positions.
    const pool = turns.filter((t) => !t.endsGame);
    if (!pool.length) break;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    position = pick.steps
      ? replaySplit(position, pick, turnBudget())
      : (() => {
          const b = position.map((p) => ({ ...p }));
          const q = b.find((p) => p.id === pick.pieceId);
          for (const mv of pick.moves) { Object.assign(q, mv.candidate); if (mv.crushes) b.splice(b.findIndex((p) => p.id === mv.crushes.id), 1); }
          return b;
        })();
    player = player === "light" ? "dark" : "light";
  }
  if (!splitSeen) throw new Error(`no two-piece turns generated with Split Movement on (threeActions=${threeActions})`);
  console.log(`[split movement] ${splitSeen} AI two-piece turns replayed legally (3 Actions + Slide ${threeActions ? "on" : "off"})`);
}
// Without the law, no two-piece turns at all.
setActiveLaws({ splitMovement: false, threeActions: false });
if (generateTurns(createInitialPieces().map((p) => ({ ...p })), "light").some((t) => t.steps))
  throw new Error("two-piece turns must only exist under Split Movement");
// The AI's actual pick under the law is a playable plan.
setActiveLaws({ splitMovement: true, threeActions: false });
{
  const start = createInitialPieces();
  const plan = await findBestAiTurn(start, "dark", { ...AI_DIFFICULTY.easy, timeBudgetMs: 400 }, 0, 10);
  if (!plan) throw new Error("the AI found no turn under Split Movement");
  if (plan.steps) replaySplit(start, plan, turnBudget());
  console.log(`[split movement] AI plan under the law is playable: ${JSON.stringify(plan.steps || plan.dirs)}`);
}
setActiveLaws({ splitMovement: false, threeActions: false });

// ---- Shoving LAW ----
// The rule: a piece rolling or sliding into pieces whose cubes, all
// together, are fewer than its own pushes them. A slide pushes them one
// square; a roll pushes them just past where it lands. Anything behind a
// pushed piece blocks (lines are never pushed); several pieces side by
// side in the way are all pushed. A shove costs 1 point more.
{
  const LAWS_OFF = { splitMovement: false, slide: false, diagonalSlide: false, blackHoleSquares: false, cantileverPivot: false, threeActions: false, shoving: false };
  const P = (id, type, row, col, w, h, z, owner = "dark") => ({ id, type, owner, row, col, w, h, z });
  const shoveCheck = (label, cond, detail) => { if (!cond) throw new Error(`[shoving] ${label}${detail ? " — " + detail : ""}`); };
  const moved = (m, id) => m && m.shoves && m.shoves.find((q) => q.id === id);
  const chato = P("ch", "chato", 4, 3, 1, 2, 2); // 4 cubes, rows 4-5
  const turrito = P("tu", "turrito", 4, 4, 1, 1, 1, "light"); // 1 cube, east of the Chato
  const opa = P("op", "opa", 4, 2, 2, 2, 2); // 8 cubes, rows 4-5, cols 2-3
  const standingFlaco = P("fl", "flaco", 4, 4, 1, 1, 2, "light"); // 2 cubes, as tall as the Opa
  let m;

  setActiveLaws({ ...LAWS_OFF, slide: true, threeActions: true });
  shoveCheck("without the law a slide into a piece is blocked", !legalMovesFor([chato, turrito], chato, 3)["slide-E"]);

  // Slides: exactly one square.
  setActiveLaws({ ...LAWS_OFF, slide: true, threeActions: true, shoving: true });
  m = legalMovesFor([chato, turrito], chato, 3)["slide-E"];
  shoveCheck("a slide into a lighter piece pushes it one square", m && m.shoves.length === 1 && moved(m, "tu").col === 5 && moved(m, "tu").row === 4, JSON.stringify(m));
  shoveCheck("a shoving slide costs 3 points", moveCost(m) === 3);
  shoveCheck("with only 2 points left it isn't offered", !legalMovesFor([chato, turrito], chato, 2)["slide-E"]);
  // Never diagonally (user), even with Diagonal slide on: a diagonal slide
  // into a lighter piece is just blocked; the open diagonal is still a slide.
  setActiveLaws({ ...LAWS_OFF, slide: true, diagonalSlide: true, threeActions: true, shoving: true });
  const corner = P("tc", "turrito", 3, 4, 1, 1, 1, "light"); // north-east of the Chato
  m = legalMovesFor([chato, corner], chato, 3);
  shoveCheck("a diagonal slide into a lighter piece doesn't shove", !m["slide-NE"], JSON.stringify(m["slide-NE"]));
  shoveCheck("...while the open diagonal is still a slide", !!m["slide-SE"] && !m["slide-SE"].shoves);
  // Diagonal slide on its own (user): the four corners, none of N/E/S/W.
  setActiveLaws({ ...LAWS_OFF, diagonalSlide: true, threeActions: true });
  {
    const alone = Object.keys(legalMovesFor([chato], chato, 3)).filter((k) => k.startsWith("slide-")).sort().join(" ");
    shoveCheck("Diagonal slide alone: corner to corner only", alone === "slide-NE slide-NW slide-SE slide-SW", alone);
  }
  setActiveLaws({ ...LAWS_OFF, slide: true, diagonalSlide: true, threeActions: true, shoving: true });
  // The board's X: the would-be diagonal shove is listed, and only it.
  let bd = blockedDiagonalShoves([chato, corner], chato, 3);
  shoveCheck("the blocked diagonal shove is listed for the board's X", bd.length === 1 && bd[0].dir === "NE" && bd[0].shoves[0].id === "tc", JSON.stringify(bd));
  shoveCheck("...not with 2 points left (it'd cost 3)", blockedDiagonalShoves([chato, corner], chato, 2).length === 0);
  bd = blockedDiagonalShoves([chato, P("hv", "opa", 2, 4, 2, 2, 2, "light")], chato, 3);
  shoveCheck("...nor a diagonal blocked by a heavier piece", bd.length === 0, JSON.stringify(bd));
  setActiveLaws({ ...LAWS_OFF, slide: true, threeActions: true, shoving: true });
  shoveCheck("...nor without Diagonal slide", blockedDiagonalShoves([chato, corner], chato, 3).length === 0);
  setActiveLaws({ ...LAWS_OFF, diagonalSlide: true, threeActions: true, shoving: true });
  shoveCheck("...and with Diagonal slide alone, still the X", blockedDiagonalShoves([chato, corner], chato, 3).length === 1);
  setActiveLaws({ ...LAWS_OFF, slide: true, threeActions: true, shoving: true });
  m = legalMovesFor([opa, standingFlaco], opa, 3)["slide-E"];
  shoveCheck("an Opa slides into a standing Flaco (as tall as it) and pushes it one square", m && moved(m, "fl").col === 5, JSON.stringify(m));
  shoveCheck("equal mass can't shove", !legalMovesFor([P("f1", "flaco", 4, 3, 1, 2, 1), P("f2", "flaco", 4, 4, 1, 2, 1, "light")], P("f1", "flaco", 4, 3, 1, 2, 1), 3)["slide-E"]);
  const flat = P("bk", "block2x3", 4, 2, 2, 2, 1); // 4 cubes, flat
  shoveCheck("height doesn't count: a flat piece pushes a taller, lighter one", !!legalMovesFor([flat, standingFlaco], flat, 3)["slide-E"]);
  shoveCheck("...and a tall piece can't push a lower, heavier one", !legalMovesFor([P("t", "flaco", 4, 3, 1, 1, 2), P("lo", "chato", 4, 4, 2, 2, 1, "light")], P("t", "flaco", 4, 3, 1, 1, 2), 3)["slide-E"]);
  shoveCheck("a line can't be pushed: a piece behind the pushed one blocks", !legalMovesFor([chato, turrito, P("t2", "turrito", 4, 5, 1, 1, 1)], chato, 3)["slide-E"]);
  // Side by side: everything in the way is pushed, if lighter all together.
  const tur = P("t1", "turrito", 4, 4, 1, 1, 1, "light"), cab = P("cb", "cabeza", 5, 4, 1, 1, 1);
  m = legalMovesFor([opa, tur, cab], opa, 3)["slide-E"];
  shoveCheck("a Turrito and a Cabeza side by side are both pushed one square", m && m.shoves.length === 2 && moved(m, "t1").col === 5 && moved(m, "cb").col === 5, JSON.stringify(m));
  shoveCheck("...but not if anything is behind either of them", !legalMovesFor([opa, tur, cab, P("x", "turrito", 5, 5, 1, 1, 1)], opa, 3)["slide-E"]);
  shoveCheck("masses add up: two Flacos side by side (2 + 2) aren't lighter than a Chato (4)",
    !legalMovesFor([chato, P("a", "flaco", 4, 4, 1, 1, 2, "light"), P("b", "flaco", 5, 4, 1, 1, 2, "light")], chato, 3)["slide-E"]);
  shoveCheck("nothing is pushed off the board", !legalMovesFor([P("ch", "chato", 4, 8, 1, 2, 2), P("tu", "turrito", 4, 9, 1, 1, 1, "light")], P("ch", "chato", 4, 8, 1, 2, 2), 3)["slide-E"]);
  setMissingSquares([{ row: 4, col: 5 }]);
  shoveCheck("nothing is pushed onto a Missing Square", !legalMovesFor([chato, turrito], chato, 3)["slide-E"]);
  setMissingSquares([]);
  m = legalMovesFor([chato, P("cf", "cabeza", 4, 4, 1, 1, 1)], chato, 3)["slide-E"];
  shoveCheck("a Cabeza can be shoved", moved(m, "cf"));

  // Black Holes: what stands on one square drops through, however tall; what lies over two is blocked.
  setActiveLaws({ ...LAWS_OFF, slide: true, threeActions: true, shoving: true, blackHoleSquares: true });
  setBlackHoles([{ row: 4, col: 5 }, { row: 7, col: 7 }]);
  m = legalMovesFor([chato, turrito], chato, 3)["slide-E"];
  shoveCheck("a shoved Turrito drops into a Black Hole and comes out past the pair", moved(m, "tu") && moved(m, "tu").teleports && moved(m, "tu").row === 7 && moved(m, "tu").col === 6, JSON.stringify(m));
  for (const [name, type, z] of [["Flaco", "flaco", 2], ["1×3 Block", "block1x3", 3]]) {
    m = legalMovesFor([chato, P("fs", type, 4, 4, 1, 1, z, "light")], chato, 3)["slide-E"];
    shoveCheck(`so does a standing ${name}`, moved(m, "fs") && moved(m, "fs").teleports && moved(m, "fs").row === 7 && moved(m, "fs").col === 6, JSON.stringify(m));
  }
  shoveCheck("a Flaco lying down can't be shoved into a Black Hole", !legalMovesFor([chato, P("fs", "flaco", 4, 4, 1, 2, 1, "light")], chato, 3)["slide-E"]);
  setBlackHoles([]);

  // Rolls: pushed just past where the roller lands.
  setActiveLaws({ ...LAWS_OFF, shoving: true, threeActions: true });
  m = legalMovesFor([opa, standingFlaco], opa, 3).E;
  shoveCheck("an Opa rolling into a standing Flaco pushes it just past its landing (2 squares)", m && moved(m, "fl").col === 6 && moved(m, "fl").row === 4, JSON.stringify(m));
  shoveCheck("...for 3 points (an Opa move 2, the shove 1)", moveCost(m) === 3);
  shoveCheck("...so not on a 2-point turn", !legalMovesFor([opa, standingFlaco], opa, 2).E);
  m = legalMovesFor([opa, P("far", "turrito", 4, 5, 1, 1, 1, "light")], opa, 3).E;
  shoveCheck("a piece in the far half of the landing goes 1 square, just past it", m && moved(m, "far").col === 6, JSON.stringify(m));
  m = legalMovesFor([opa, tur, cab], opa, 3).E;
  shoveCheck("an Opa rolling into a Turrito and a Cabeza side by side pushes both past its landing", m && m.shoves.length === 2 && moved(m, "t1").col === 6 && moved(m, "cb").col === 6, JSON.stringify(m));
  shoveCheck("a line inside the landing can't be pushed", !legalMovesFor([opa, P("l1", "turrito", 4, 4, 1, 1, 1, "light"), P("l2", "turrito", 4, 5, 1, 1, 1, "light")], opa, 3).E);
  shoveCheck("a piece where the pushed one must go blocks the roll", !legalMovesFor([opa, standingFlaco, P("bh", "turrito", 4, 6, 1, 1, 1)], opa, 3).E);
  shoveCheck("...one further on doesn't", !!legalMovesFor([opa, standingFlaco, P("bh", "turrito", 4, 7, 1, 1, 1)], opa, 3).E);
  const chatoTall = P("ct", "chato", 4, 3, 1, 1, 2); // 2 cubes standing, rolls E to cols 4-5
  m = legalMovesFor([chatoTall, P("t3", "turrito", 4, 4, 1, 1, 1, "light")], chatoTall, 2).E;
  shoveCheck("a shoving roll costs 2 points", m && moveCost(m) === 2 && moved(m, "t3").col === 6, JSON.stringify(m));
  const enemyCab = P("ec", "cabeza", 4, 4, 1, 1, 1, "light");
  m = legalMovesFor([chatoTall, enemyCab], chatoTall, 2).E;
  shoveCheck("a roll onto a lone enemy Cabeza is still a crush", m && m.crushes && !m.shoves, JSON.stringify(m));

  // Shoving's one setting: slides only. A roll into a lighter piece is
  // blocked as without the law; a slide still shoves; crushes are intact.
  setActiveLaws({ ...LAWS_OFF, slide: true, threeActions: true, shoving: true, shoveOnRolls: false });
  shoveCheck("slides only: the shoving roll isn't offered", !legalMovesFor([chatoTall, P("t3", "turrito", 4, 4, 1, 1, 1, "light")], chatoTall, 3).E);
  m = legalMovesFor([chato, turrito], chato, 3)["slide-E"];
  shoveCheck("slides only: a slide still shoves", m && moved(m, "tu").col === 5, JSON.stringify(m));
  m = legalMovesFor([chatoTall, enemyCab], chatoTall, 2).E;
  shoveCheck("slides only: a roll onto a lone enemy Cabeza is still a crush", m && m.crushes && !m.shoves, JSON.stringify(m));
  setActiveLaws({ ...LAWS_OFF, slide: true, shoving: true, threeActions: true, shoveOnRolls: true });
  // ...and which pieces a shove may push, a slide's or a roll's (user: "all
  // pieces or only opponents", for slides only as well). All, the default:
  // your own too.
  m = legalMovesFor([chatoTall, P("own", "turrito", 4, 4, 1, 1, 1)], chatoTall, 2).E;
  shoveCheck("all pieces (the default): a roll shoves your own lighter piece", m && moved(m, "own").col === 6, JSON.stringify(m));
  m = legalMovesFor([chato, P("os", "turrito", 4, 4, 1, 1, 1)], chato, 3)["slide-E"];
  shoveCheck("all pieces (the default): a slide shoves your own lighter piece", m && moved(m, "os").col === 5, JSON.stringify(m));
  // Only the opponent's: one of your own in the way blocks the move, a
  // roll's or a slide's; theirs are still pushed; a mix is blocked;
  // crushes intact.
  setActiveLaws({ ...LAWS_OFF, slide: true, threeActions: true, shoving: true, shoveOnRolls: true, shoveOwn: false });
  shoveCheck("opponents' only: a roll into your own lighter piece is blocked", !legalMovesFor([chatoTall, P("own", "turrito", 4, 4, 1, 1, 1)], chatoTall, 3).E);
  m = legalMovesFor([chatoTall, P("t3", "turrito", 4, 4, 1, 1, 1, "light")], chatoTall, 3).E;
  shoveCheck("opponents' only: a roll still shoves the opponent's", m && moved(m, "t3").col === 6, JSON.stringify(m));
  shoveCheck("opponents' only: yours and theirs side by side block the roll", !legalMovesFor([opa, P("o1", "turrito", 4, 4, 1, 1, 1), P("o2", "turrito", 5, 4, 1, 1, 1, "light")], opa, 3).E);
  shoveCheck("opponents' only: a slide into your own lighter piece is blocked too", !legalMovesFor([chato, P("os", "turrito", 4, 4, 1, 1, 1)], chato, 3)["slide-E"]);
  m = legalMovesFor([chato, turrito], chato, 3)["slide-E"];
  shoveCheck("opponents' only: a slide still shoves the opponent's", m && moved(m, "tu").col === 5, JSON.stringify(m));
  shoveCheck("opponents' only: yours and theirs side by side block the slide", !legalMovesFor([opa, P("o1", "turrito", 4, 4, 1, 1, 1), P("o2", "turrito", 5, 4, 1, 1, 1, "light")], opa, 3)["slide-E"]);
  m = legalMovesFor([chatoTall, enemyCab], chatoTall, 2).E;
  shoveCheck("opponents' only: a roll onto a lone enemy Cabeza is still a crush", m && m.crushes && !m.shoves, JSON.stringify(m));
  // ...with Slides only as well (the choice shows with it now).
  setActiveLaws({ ...LAWS_OFF, slide: true, threeActions: true, shoving: true, shoveOnRolls: false, shoveOwn: false });
  shoveCheck("slides only, opponents' only: a slide into your own is blocked", !legalMovesFor([chato, P("os", "turrito", 4, 4, 1, 1, 1)], chato, 3)["slide-E"]);
  m = legalMovesFor([chato, turrito], chato, 3)["slide-E"];
  shoveCheck("slides only, opponents' only: a slide shoves the opponent's", m && moved(m, "tu").col === 5, JSON.stringify(m));
  shoveCheck("slides only, opponents' only: a roll into the opponent's is still blocked", !legalMovesFor([chatoTall, P("t3", "turrito", 4, 4, 1, 1, 1, "light")], chatoTall, 3).E);
  // (The board's X for a diagonal: not for one into your own, which no
  // slide could push anyway.)
  setActiveLaws({ ...LAWS_OFF, slide: true, diagonalSlide: true, threeActions: true, shoving: true, shoveOwn: false });
  shoveCheck("opponents' only: no X for a diagonal into your own", blockedDiagonalShoves([chato, P("oc", "turrito", 3, 4, 1, 1, 1)], chato, 3).length === 0);
  shoveCheck("...still the X for the opponent's", blockedDiagonalShoves([chato, corner], chato, 3).length === 1);
  setActiveLaws({ ...LAWS_OFF, shoving: true, threeActions: true, shoveOnRolls: true, shoveOwn: true });

  // Pieces behind pushed along too (user: "allow you to push however many
  // blocks are in the path behind it, as long as the total number of cubes
  // is less than the pushing piece").
  const T = (id, row, col, owner = "light") => P(id, "turrito", row, col, 1, 1, 1, owner);
  setActiveLaws({ ...LAWS_OFF, slide: true, threeActions: true, shoving: true, shoveOnRolls: true, shoveOwn: true, shoveChain: true });
  m = legalMovesFor([chato, turrito, T("t2", 4, 5)], chato, 3)["slide-E"];
  shoveCheck("pieces behind pushed too: a slide pushes the whole line one square", m && m.shoves.length === 2 && moved(m, "tu").col === 5 && moved(m, "t2").col === 6, JSON.stringify(m));
  shoveCheck("...for 3 points, the same as one", m && moveCost(m) === 3);
  m = legalMovesFor([chato, turrito, T("t2", 4, 5), T("t3", 4, 6)], chato, 3)["slide-E"];
  shoveCheck("...a line of three Turritos (3 cubes) behind a Chato (4)", m && m.shoves.length === 3 && moved(m, "t3").col === 7, JSON.stringify(m));
  shoveCheck("...but not four (4 cubes, not fewer than the Chato's 4)", !legalMovesFor([chato, turrito, T("t2", 4, 5), T("t3", 4, 6), T("t4", 4, 7)], chato, 3)["slide-E"]);
  shoveCheck("...nor a Turrito with a Flaco behind it (1 + 2 + ...): a heavier line", !legalMovesFor([chato, turrito, P("f2", "flaco", 4, 5, 1, 1, 3, "light")], chato, 3)["slide-E"]);
  m = legalMovesFor([chato, turrito, T("gap", 4, 6), T("side", 5, 5)], chato, 3)["slide-E"];
  shoveCheck("...a piece a square further on, or beside the line, isn't pushed", m && m.shoves.length === 1 && !moved(m, "gap") && !moved(m, "side"), JSON.stringify(m));
  shoveCheck("...and the board's edge stops the whole line", !legalMovesFor([P("ce", "chato", 4, 7, 1, 2, 2), T("a", 4, 8), T("b", 4, 9)], P("ce", "chato", 4, 7, 1, 2, 2), 3)["slide-E"]);
  m = legalMovesFor([opa, tur, cab, T("x", 5, 5)], opa, 3)["slide-E"];
  shoveCheck("...side by side with one behind either: all three pushed", m && m.shoves.length === 3 && moved(m, "x").col === 6, JSON.stringify(m));
  // A flat L (4 cubes) wrapped round the Turrito: its arm starts west of
  // it, along the row above, and its foot is right behind it.
  const ell = { ...P("ell", "hombro", 3, 3, 3, 2, 1, "light"), vox: "0,0,0;1,0,0;2,0,0;2,1,0" };
  m = legalMovesFor([opa, T("tu", 4, 4), ell], opa, 3)["slide-E"];
  shoveCheck("...a piece wrapped round the one pushed, starting nearer, is pushed too", m && m.shoves.length === 2 && moved(m, "tu").col === 5 && moved(m, "ell").col === 4, JSON.stringify(m));
  // Rolls: the line goes just clear of the landing, each just clear of the one ahead.
  m = legalMovesFor([opa, T("l1", 4, 4), T("l2", 4, 5)], opa, 3).E;
  shoveCheck("a roll pushes a line inside its landing out past it", m && moved(m, "l1").col === 6 && moved(m, "l2").col === 7, JSON.stringify(m));
  m = legalMovesFor([opa, standingFlaco, T("bh", 4, 6)], opa, 3).E;
  shoveCheck("...and a piece where the pushed one must go is pushed on", m && moved(m, "fl").col === 6 && moved(m, "bh").col === 7, JSON.stringify(m));
  // Only opponents: every piece in the line must be the other side's.
  setActiveLaws({ shoveOwn: false });
  shoveCheck("only opponents: one of your own in the line blocks it", !legalMovesFor([chato, turrito, T("own2", 4, 5, "dark")], chato, 3)["slide-E"]);
  shoveCheck("...a line all theirs is pushed", !!legalMovesFor([chato, turrito, T("t2", 4, 5)], chato, 3)["slide-E"]);
  setActiveLaws({ shoveOwn: true });
  // A Turrito at the end of the line drops into a hole and comes out past its pair.
  setActiveLaws({ blackHoleSquares: true });
  setBlackHoles([{ row: 4, col: 6 }, { row: 7, col: 7 }]);
  m = legalMovesFor([chato, turrito, T("t2", 4, 5)], chato, 3)["slide-E"];
  shoveCheck("a Turrito at the end of the line drops through a hole", m && moved(m, "tu").col === 5 && moved(m, "t2").teleports && moved(m, "t2").row === 7 && moved(m, "t2").col === 6, JSON.stringify(m));
  m = legalMovesFor([chato, turrito, P("fh", "flaco", 4, 5, 1, 1, 2, "light")], chato, 3)["slide-E"];
  shoveCheck("...so does a standing Flaco", m && moved(m, "tu").col === 5 && moved(m, "fh").teleports && moved(m, "fh").row === 7 && moved(m, "fh").col === 6, JSON.stringify(m));
  shoveCheck("...one lying across it blocks the line", !legalMovesFor([chato, turrito, P("fh", "flaco", 4, 5, 1, 2, 1, "light")], chato, 3)["slide-E"]);
  setBlackHoles([]);
  setActiveLaws({ blackHoleSquares: false, shoveChain: false });
  shoveCheck("off again: a piece behind blocks, as ever", !legalMovesFor([chato, turrito, T("t2", 4, 5)], chato, 3)["slide-E"]);

  // The AI sees shoves (several pieces at once too), and applying/undoing
  // them restores the board exactly.
  setActiveLaws({ ...LAWS_OFF, slide: true, threeActions: true, shoving: true });
  const board = [{ ...opa }, { ...tur }, { ...cab, owner: "light", id: "lcb" }, P("dc", "cabeza", 0, 0, 1, 1, 1), P("lc", "cabeza", 9, 9, 1, 1, 1, "light")];
  const before = JSON.stringify(board);
  const turns = generateTurns(board, "dark");
  shoveCheck("the AI's candidate turns include a shove of two pieces", turns.some((t) => t.moves.some((mv) => mv.shoves && mv.shoves.length === 2)));
  shoveCheck("generating them leaves the board untouched", JSON.stringify(board) === before);
  const plan = await findBestAiTurn(board, "dark", { ...AI_DIFFICULTY.easy, timeBudgetMs: 300 }, 0, 10);
  shoveCheck("the AI still finds a turn with Shoving on", !!plan);
  // ...and set to push pieces behind too, a whole line.
  setActiveLaws({ shoveChain: true });
  const line = [{ ...opa }, { ...tur }, P("t5", "turrito", 4, 5, 1, 1, 1, "light"), P("dc", "cabeza", 0, 0, 1, 1, 1), P("lc", "cabeza", 9, 9, 1, 1, 1, "light")];
  const lineBefore = JSON.stringify(line);
  shoveCheck("...the AI's turns include a line shove, set to push pieces behind", generateTurns(line, "dark").some((t) => t.moves.some((mv) => mv.shoves && mv.shoves.some((q) => q.id === "t5"))));
  shoveCheck("...generating them leaves the board untouched", JSON.stringify(line) === lineBefore);
  shoveCheck("...and it still finds a turn", !!(await findBestAiTurn(line, "dark", { ...AI_DIFFICULTY.easy, timeBudgetMs: 300 }, 0, 10)));
  setActiveLaws({ ...LAWS_OFF, shoveOnRolls: true, shoveOwn: true, shoveChain: false });
  console.log("[shoving] lighter-in-total pieces pushed; slide 1, roll clear of landing; side by side yes, lines no (yes, the whole line, when pieces behind are pushed too); mass not height; holes, edges, Missing Squares; +1 point; crushes intact; slides only blocks the roll; opponents' only blocks a slide or roll into your own; AI sees it");
}

// ---------- Cantilever Pivot LAW ----------
{
  const LAWS_OFF = { splitMovement: false, slide: false, diagonalSlide: false, blackHoleSquares: false, cantileverPivot: false, threeActions: false, shoving: false };
  const ok = (label, cond, detail) => { if (!cond) throw new Error(`[pivot] ${label}${detail ? " — " + detail : ""}`); };
  const balanced = { id: "co", type: "codo", owner: "dark", row: 4, col: 4, w: 2, h: 1, z: 2, vox: "0,0,0;0,0,1;1,0,1" };
  const standing = { id: "co", type: "codo", owner: "dark", row: 4, col: 4, w: 2, h: 1, z: 2, vox: "0,0,0;0,0,1;1,0,0" };
  const tall = { id: "tu", type: "turrito", owner: "light", row: 5, col: 5, w: 1, h: 1, z: 2 };
  const keys = (ps, p) => Object.keys(legalMovesFor(ps, p)).filter((k) => k.startsWith("pivot-")).sort().join(",");
  const keys2 = (ps, p, left) => Object.keys(legalMovesFor(ps, p, left)).filter((k) => k.startsWith("pivot-")).sort().join(",");

  setActiveLaws(LAWS_OFF);
  ok("no pivots without the law", keys([balanced], balanced) === "");
  setActiveLaws({ ...LAWS_OFF, cantileverPivot: true });
  ok("a Codo balanced on one cube can pivot both ways", keys([balanced], balanced) === "pivot-ccw,pivot-cw", keys([balanced], balanced));
  ok("a standing Codo (two cubes down) can't pivot", keys([standing], standing) === "");
  ok("a box never pivots", keys([tall], tall) === "");
  ok("a 2-tall piece on the swept diagonal blocks that way only", keys([balanced, tall], balanced) === "pivot-ccw", keys([balanced, tall], balanced));
  const low = { ...tall, id: "cb", type: "cabeza", z: 1 };
  ok("a 1-tall piece never blocks (the arm passes over it)", keys([balanced, low], balanced) === "pivot-ccw,pivot-cw");
  const edge = { ...balanced, row: 0 }; // arm east on the top row: ccw would put it off the board
  ok("the arm can't end off the board", keys([edge], edge) === "pivot-cw", keys([edge], edge));
  const m = legalMovesFor([balanced], balanced)["pivot-cw"];
  ok("a pivot costs 1 point and crushes nothing", moveCost(m) === 1 && !m.crushes);
  const back = legalMovesFor([m.candidate], m.candidate)["pivot-ccw"].candidate;
  ok("pivoting back restores the piece exactly", sameState(back, balanced));
  const turns = generateTurns([balanced, { id: "dk", type: "cabeza", owner: "dark", row: 0, col: 0, w: 1, h: 1, z: 1 }, { id: "lk", type: "cabeza", owner: "light", row: 9, col: 9, w: 1, h: 1, z: 1 }], "dark");
  ok("the AI's turn list includes pivots, and a half turn both ways round",
    turns.some((t) => t.dirs.join() === "pivot-cw,pivot-cw") && turns.some((t) => t.dirs.join() === "pivot-ccw,pivot-ccw"));
  setActiveLaws(LAWS_OFF);
  console.log("[pivot] one-cube stance only; both ways; swept diagonal blocks; 1-tall never blocks; stays on board; 1 point; exact inverse; AI sees it");

  // Swing past the edge (user: of where the arm may stop, "b" (only on
  // the way round, stopping over the board), "but make it a toggleable
  // rules option. Off by default."): a quarter turn that would end off the
  // board goes on round, a half turn the long way, 2 points.
  setActiveLaws({ ...LAWS_OFF, cantileverPivot: true });
  ok("off (the default): still no swing past the edge", keys([edge], edge) === "pivot-cw", keys([edge], edge));
  setActiveLaws({ ...LAWS_OFF, cantileverPivot: true, pivotPastEdge: true });
  ok("on: at the edge, the half turn the long way round as well as the quarter turn", keys([edge], edge) === "pivot-ccw2,pivot-cw", keys([edge], edge));
  const half = legalMovesFor([edge], edge)["pivot-ccw2"];
  ok("...it stops over the board, its arm the other side of its cube (west)", half.candidate.row === 0 && half.candidate.col === 3 && half.candidate.w === 2 && half.candidate.h === 1 && half.quarters === 2, JSON.stringify(half.candidate));
  ok("...for 2 points, crushing nothing", moveCost(half) === 2 && !half.crushes);
  ok("...not with 1 point left", keys2([edge], edge, 1) === "pivot-cw", keys2([edge], edge, 1));
  const home = legalMovesFor([half.candidate], half.candidate)["pivot-cw2"];
  ok("...and back the same way round, exactly where it was", !!home && sameState(home.candidate, edge));
  ok("nothing new away from the edge", keys([balanced], balanced) === "pivot-ccw,pivot-cw", keys([balanced], balanced));
  const wall = { id: "fl", type: "flaco", owner: "light", row: 0, col: 3, w: 1, h: 1, z: 2 };
  ok("a 2-tall piece where it would stop blocks the half turn", keys([edge, wall], edge) === "pivot-cw", keys([edge, wall], edge));
  const under = { ...wall, z: 1, id: "tu2", type: "turrito" };
  ok("...a 1-tall one doesn't (the arm stops over it)", keys([edge, under], edge) === "pivot-ccw2,pivot-cw", keys([edge, under], edge));
  const corner = { ...balanced, row: 0, col: 0 }; // planted in the corner, arm east: the long way round ends west, off the board too
  ok("in the corner, a half turn that would still end off the board isn't one", keys([corner], corner) === "pivot-cw", keys([corner], corner));
  const cruce = { id: "cr", type: "cruce", owner: "dark", row: 0, col: 4, w: 3, h: 1, z: 2, vox: "1,0,0;0,0,1;1,0,1;2,0,1" };
  ok("a Cruce on its stem (the same turned half round) has no half turn", keys([cruce], cruce) === "", keys([cruce], cruce));
  setActiveLaws(LAWS_OFF);
  console.log("[pivot past the edge] off by default; on, the half turn the long way at the edge; 2 points; back the same way; blocked where it stops; never ends off the board; no empty half turn");
}

// ---------- Stop past the edge: Cantilever pivot's third choice ----------
// (User's checklist, 2026-12-10: one setting with three choices; "Any
// raised part"; "Any slide"; rolls "May land partly out"; pushes "Same
// as a slide". Only where a piece ends up counts: every cube standing on
// the board must be on a square of it.)
{
  const LAWS_OFF = { splitMovement: false, slide: false, diagonalSlide: false, blackHoleSquares: false, cantileverPivot: false, threeActions: false, shoving: false, pivotPastEdge: false, pivotStopPastEdge: false };
  const STOP = { ...LAWS_OFF, cantileverPivot: true, pivotStopPastEdge: true };
  const ok = (label, cond, detail) => { if (!cond) throw new Error(`[stop past the edge] ${label}${detail ? " — " + detail : ""}`); };
  const ks = (ps, p, left) => Object.keys(legalMovesFor(ps, p, left)).sort().join(",");
  const edge = { id: "co", type: "codo", owner: "dark", row: 0, col: 4, w: 2, h: 1, z: 2, vox: "0,0,0;0,0,1;1,0,1" }; // on the top row, its arm east

  setActiveLaws({ ...LAWS_OFF, cantileverPivot: true });
  ok("Over the board (the default): no quarter turn out past the edge", ks([edge], edge) === "E,S,W,pivot-cw", ks([edge], edge));
  setActiveLaws({ ...STOP, pivotPastEdge: true });
  ok("Stop past the edge takes Swing past the edge's place", ACTIVE_LAWS.pivotPastEdge === false);
  ok("...the quarter turn out past the edge, and no half turn of its own", ks([edge], edge) === "E,S,W,pivot-ccw,pivot-cw", ks([edge], edge));
  const out = legalMovesFor([edge], edge)["pivot-ccw"];
  ok("...its arm stops out past the edge, the cube it stands on where it was", out.candidate.row === -1 && out.candidate.col === 4 && out.candidate.h === 2 && JSON.stringify(groundCellsOf(out.candidate)) === "[[0,4]]", JSON.stringify(out.candidate));
  ok("...for 1 point, crushing nothing", moveCost(out) === 1 && !out.crushes);
  const hang = out.candidate;
  ok("...and turns back to exactly where it was", sameState(legalMovesFor([hang], hang)["pivot-cw"].candidate, edge));

  setActiveLaws({ ...STOP, slide: true, diagonalSlide: true });
  ok("hanging out: slides along the edge and back in, diagonally too, never further out; tips back onto the board; turns", ks([hang], hang) === "S,pivot-ccw,pivot-cw,slide-E,slide-S,slide-SE,slide-SW,slide-W", ks([hang], hang));
  ok("...sliding along the edge, still hanging out", legalMovesFor([hang], hang)["slide-E"].candidate.row === -1);
  ok("...the roll back lands wholly on the board", (() => { const c = legalMovesFor([hang], hang).S.candidate; return c.row >= 0 && c.row + c.h <= BOARD_ROWS; })());
  const why = whyNotSlide([hang], hang, "N");
  ok("...further out, why not: the edge, marking where its cube would go", !!why && why.code === "edge" && why.hangs === true && JSON.stringify(why.cells) === "[[-1,4]]", JSON.stringify(why));
  const inside = { ...hang, row: 0 }; // its arm over row 0, its cube on row 1
  ok("a slide can carry the arm out past the edge", !!legalMovesFor([inside], inside)["slide-N"]);
  setActiveLaws({ ...LAWS_OFF, cantileverPivot: true, slide: true });
  ok("...not over the board (the default)", !legalMovesFor([inside], inside)["slide-N"]);
  setActiveLaws({ ...LAWS_OFF, pivotStopPastEdge: true, slide: true });
  ok("...nor with Cantilever pivot off", !legalMovesFor([inside], inside)["slide-N"] && !placedOnBoard(hang));

  // Rolls may land partly out: a Codo standing beside the edge square
  // rolls onto it, on one cube, its arm out past the edge.
  const standing = { id: "co", type: "codo", owner: "dark", row: 4, col: 7, w: 2, h: 1, z: 2, vox: "0,0,0;0,0,1;1,0,0" };
  setActiveLaws({ ...LAWS_OFF, cantileverPivot: true });
  ok("a roll ending partly out: not over the board", !legalMovesFor([standing], standing).E);
  setActiveLaws(STOP);
  const rolled = legalMovesFor([standing], standing).E;
  ok("...with Stop past the edge it lands on the edge square, its arm out past it", !!rolled && rolled.candidate.col === BOARD_COLS - 1 && JSON.stringify(groundCellsOf(rolled.candidate)) === `[[4,${BOARD_COLS - 1}]]`, JSON.stringify(rolled && rolled.candidate));
  // "Any raised part": a Rayo on two cubes, its upper pair reaching out.
  const rayo = { id: "ra", type: "rayo", owner: "dark", row: 4, col: 7, w: 3, h: 1, z: 2, vox: "0,0,0;1,0,0;1,0,1;2,0,1" };
  setActiveLaws({ ...STOP, slide: true });
  ok("a piece on two cubes may hang a raised end out past the edge", !!legalMovesFor([rayo], rayo)["slide-E"]);
  const flaco = { id: "fl", type: "flaco", owner: "dark", row: 4, col: BOARD_COLS - 2, w: 1, h: 1, z: 2 };
  ok("a box never hangs out (it stands on every square it covers)", !legalMovesFor([flaco], flaco).E);
  const cab = { id: "dk", type: "cabeza", owner: "dark", row: 0, col: 0, w: 1, h: 1, z: 1 };
  ok("a Cabeza never steps off", !legalMovesFor([cab], cab).N && !legalMovesFor([cab], cab).W);

  // Pushes as slides: onto the edge square, its arm going out; and along
  // the edge, hanging out.
  const codo = { id: "lc", type: "codo", owner: "light", row: 4, col: BOARD_COLS - 2, w: 2, h: 1, z: 2, vox: "0,0,0;0,0,1;1,0,1" };
  const opa = { id: "op", type: "opa", owner: "dark", row: 4, col: BOARD_COLS - 4, w: 2, h: 2, z: 2 };
  const SHOVE = { shoving: true, shoveOnRolls: true, shoveOwn: true, shoveChain: false };
  setActiveLaws({ ...LAWS_OFF, cantileverPivot: true, slide: true, ...SHOVE });
  ok("a push that would leave an arm out: not over the board", !legalMovesFor([opa, codo], opa)["slide-E"]);
  setActiveLaws({ ...STOP, slide: true, ...SHOVE });
  const pushOut = legalMovesFor([opa, codo], opa)["slide-E"];
  ok("...with Stop past the edge, onto the edge square, its arm out", !!pushOut && JSON.stringify(pushOut.shoves) === JSON.stringify([{ id: "lc", row: 4, col: BOARD_COLS - 1, teleports: false }]), JSON.stringify(pushOut && pushOut.shoves));
  const hung = { ...codo, col: BOARD_COLS - 1 };
  const above = { ...opa, row: 2, col: BOARD_COLS - 2 };
  const along = legalMovesFor([above, hung], above)["slide-S"];
  ok("...and along the edge, still hanging out", !!along && along.shoves && along.shoves[0].row === 5 && along.shoves[0].col === BOARD_COLS - 1, JSON.stringify(along && along.shoves));

  // Out past the edge, one piece's part can be in another's way: a Zurdo
  // balanced on the edge square, its arm bent round past the edge, and a
  // Codo whose arm would slide into it.
  const zurdo = { id: "zu", type: "zurdo", owner: "dark", row: 4, col: BOARD_COLS - 1, w: 2, h: 2, z: 2, vox: "0,0,0;0,0,1;1,0,1;1,1,1" };
  const lower = { id: "c2", type: "codo", owner: "light", row: 6, col: BOARD_COLS - 1, w: 2, h: 1, z: 2, vox: "0,0,0;0,0,1;1,0,1" };
  setActiveLaws({ ...STOP, slide: true });
  ok("a part out past the edge blocks another piece's part out there", !!legalMovesFor([lower], lower)["slide-N"] && !legalMovesFor([zurdo, lower], lower)["slide-N"]);

  // The computer player plays it too.
  setActiveLaws(STOP);
  const board = [edge, { id: "dk", type: "cabeza", owner: "dark", row: 0, col: 0, w: 1, h: 1, z: 1 }, { id: "lk", type: "cabeza", owner: "light", row: 9, col: 9, w: 1, h: 1, z: 1 }];
  const before = JSON.stringify(board);
  const turns = generateTurns(board, "dark");
  ok("the AI's turns include a quarter turn out past the edge, and no half-turn move", turns.some((t) => t.dirs[0] === "pivot-ccw") && !turns.some((t) => t.dirs.some((d) => /pivot-c?cw2/.test(d))));
  ok("...and it still finds a turn, leaving the board untouched", !!(await findBestAiTurn(board, "dark", { ...AI_DIFFICULTY.easy, timeBudgetMs: 300 }, 0, 10)) && JSON.stringify(board) === before);
  setActiveLaws(LAWS_OFF);
  ok("off again, nothing hangs out", !placedOnBoard(hang));
  console.log("[stop past the edge] quarter turns stop out there, no half turn of their own; slides along/in/out, tip back; rolls and pushes may leave a raised part out; any raised part, never a box or a Cabeza; parts out there block each other; AI sees it");
}

// ---- The move log pairs rounds in play order ----
// Light opening must not leave a "—" in Dark's slot on round 1 (it read as
// a skipped turn); a Light-opened log pairs Light-then-Dark.
{
  const e = (player, notation) => ({ player, notation });
  const lightFirst = pairLog([e("light", "a"), e("dark", "b"), e("light", "c"), e("dark", "d"), e("light", "x")]);
  if (lightFirst.length !== 3) throw new Error("Light-opened log: expected 3 rounds, got " + lightFirst.length);
  if (lightFirst[0].opener !== "light" || lightFirst[0].light.notation !== "a" || lightFirst[0].dark.notation !== "b") throw new Error("Light-opened round 1 should be Light a, Dark b");
  if (lightFirst[2].light.notation !== "x" || lightFirst[2].dark) throw new Error("A round the game ended in should hold only the opener's move");
  const darkFirst = pairLog([e("dark", "a"), e("light", "b"), e("dark", "c")]);
  if (darkFirst.length !== 2 || darkFirst[0].opener !== "dark" || darkFirst[0].light.notation !== "b" || darkFirst[1].light) throw new Error("Dark-opened log pairs Dark-then-Light, unchanged");
  console.log("[log] rounds pair from whoever opened");
}

console.log("\nSMOKE TEST PASSED");
