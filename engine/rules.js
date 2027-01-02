/* Core move/board rules for El Cabeza. Verified byte-for-byte identical
   between the Standard and Futuris theme sources before extraction — see
   build/scratch/. Pure logic: no React, no Three.js, no DOM. */

import { BOARD_ROWS, BOARD_COLS, ROLL_DIRS, STEP_DIRS, ACTIVE_LAWS, slideKey, otherExitKey, BLACK_HOLES, MISSING_SQUARES, SLIDE_COST, OPA_MOVE_COST, SHOVE_COST, maxPiecesPerTurn, moveCost, PIVOT_KEYS, PIVOT_HALF_KEYS } from "./constants.js";
import { rollVox, groundCellsOf, piecesClash, rollSweepClashes, anyOddShape, cubeCount, pivotCellOf, pivotPiece, pivotSweepClashes, caughtInNarrowArch, parseVox, voxKey } from "./shapes.js";

/* Dark's half of the opening setup, with columns expressed RELATIVE to
   the leftmost of the four columns the formation occupies, so the whole
   thing can be re-centred on a board of any width. At the 10-wide
   default the offset below works out to 3, reproducing the original
   hardcoded columns (3,4,5,6 / opa at 4) exactly. */
const DARK_SETUP = [
  { id: "dark-flaco", type: "flaco", row: 0, relCol: 0, w: 1, h: 2, z: 1 },
  { id: "dark-turrito", type: "turrito", row: 0, relCol: 1, w: 1, h: 1, z: 1 },
  { id: "dark-cabeza", type: "cabeza", row: 0, relCol: 2, w: 1, h: 1, z: 1 },
  { id: "dark-chato", type: "chato", row: 0, relCol: 3, w: 1, h: 2, z: 2 },
  { id: "dark-opa", type: "opa", row: 1, relCol: 1, w: 2, h: 2, z: 2 },
];

/* Light is the 180° rotation of Dark (row -> ROWS-row-h, col ->
   COLS-col-w), which is what makes the opening position rotationally
   symmetric at any board size rather than a second hand-placed table
   that would have to be re-derived per size. Listed in this order, and
   emitted after Dark's, purely to keep createInitialPieces' output
   array order byte-identical to the original hardcoded version — see
   the order assertion in tests/board-size.smoke.mjs. */
const LIGHT_ORDER = ["chato", "opa", "cabeza", "turrito", "flaco"];

const SETUP_WIDTH = 4; // columns Dark's formation spans

export function createInitialPieces() {
  return initialPiecesFor(BOARD_ROWS, BOARD_COLS);
}

// The standard opening for an explicit board size, independent of the live
// engine dimensions — e.g. to keep a setup-time random Black Hole / Missing
// Square off the opening pieces of a board that isn't applied yet.
export function initialPiecesFor(BOARD_ROWS, BOARD_COLS) {
  const colOffset = Math.floor((BOARD_COLS - SETUP_WIDTH) / 2);
  const dark = DARK_SETUP.map((p) => ({
    id: p.id,
    type: p.type,
    owner: "dark",
    row: p.row,
    col: p.relCol + colOffset,
    w: p.w,
    h: p.h,
    z: p.z,
  }));
  const light = LIGHT_ORDER.map((type) => {
    const d = dark.find((p) => p.type === type);
    return {
      id: "light-" + type,
      type,
      owner: "light",
      row: BOARD_ROWS - d.row - d.h,
      col: BOARD_COLS - d.col - d.w,
      w: d.w,
      h: d.h,
      z: d.z,
    };
  });
  return [...dark, ...light];
}

export function cellsOf(piece) {
  const cells = [];
  for (let r = piece.row; r < piece.row + piece.h; r++) {
    for (let c = piece.col; c < piece.col + piece.w; c++) cells.push([r, c]);
  }
  return cells;
}

export function getPieceAt(pieces, row, col) {
  return (
    pieces.find(
      (p) => row >= p.row && row < p.row + p.h && col >= p.col && col < p.col + p.w
    ) || null
  );
}

export function rollBlock(piece, dir) {
  const { row, col, w, h, z } = piece;
  // An odd-shaped piece (see engine/shapes.js) turns its cubes with it;
  // its bounding box moves exactly like a box's below.
  if (piece.vox) {
    const vox = rollVox(piece, dir);
    switch (dir) {
      case "E": return { ...piece, col: col + w, w: z, z: w, vox };
      case "W": return { ...piece, col: col - z, w: z, z: w, vox };
      case "S": return { ...piece, row: row + h, h: z, z: h, vox };
      case "N": return { ...piece, row: row - z, h: z, z: h, vox };
      default: return piece;
    }
  }
  switch (dir) {
    case "E":
      return { ...piece, col: col + w, w: z, z: w };
    case "W":
      return { ...piece, col: col - z, w: z, z: w };
    case "S":
      return { ...piece, row: row + h, h: z, z: h };
    case "N":
      return { ...piece, row: row - z, h: z, z: h };
    default:
      return piece;
  }
}

export function inBounds(piece) {
  return (
    piece.row >= 0 &&
    piece.col >= 0 &&
    piece.row + piece.h <= BOARD_ROWS &&
    piece.col + piece.w <= BOARD_COLS
  );
}

/* Whether a piece may stand where it is: wholly on the board, as always;
   or, with Stop past the edge (ACTIVE_LAWS.pivotStopPastEdge, under
   Cantilever pivot; the user's checklist picks, 2026-12-10: "Any raised
   part", "Any slide", rolls "May land partly out", pushes "Same as a
   slide"), with any part held up in the air out past the board's edge,
   as long as every cube standing on the board is on a square of it. Only
   where it ends up counts, not how it got there: every move (a swing, a
   slide, a roll, a push) asks this one question. A box stands on every
   square it covers, so only an odd shape can hang out; a cube out past
   the edge has nothing under it but air (a cube standing there would be
   off the board), so it never crushes, and nothing can land on it
   (only another piece's part out there can be in its way). */
export const stopPastEdge = () => !!(ACTIVE_LAWS.cantileverPivot && ACTIVE_LAWS.pivotStopPastEdge);
export function placedOnBoard(piece) {
  if (inBounds(piece)) return true;
  if (!piece.vox || !stopPastEdge()) return false;
  return groundCellsOf(piece).every(([r, c]) => r >= 0 && c >= 0 && r < BOARD_ROWS && c < BOARD_COLS);
}

/* Black Hole Squares LAW (SINGULARITY_DESIGN.md): BLACK_HOLES is either
   [] (law off), the two paired squares of one set, or the four of two
   sets (two mirrored pairs), as pickBlackHoleSets below placed them.
   blackHoleAt/holeExits are trivial when empty — .find on [] is always
   undefined — which is what keeps every caller below a no-op with the
   law off. */
export function blackHoleAt(row, col) {
  return BLACK_HOLES.find((b) => b.row === row && b.col === col) || null;
}
function otherBlackHole(square) {
  return BLACK_HOLES.length === 2 ? BLACK_HOLES.find((b) => b !== square) : null;
}
/* Which half of the board a square is in, -1 or 1: split across the
   middle, a square on the middle row of an odd board going by its
   column, so a square and its mirror are always on opposite sides. */
function sideOf(sq) {
  const r = 2 * sq.row - (BOARD_ROWS - 1);
  return r ? Math.sign(r) : Math.sign(2 * sq.col - (BOARD_COLS - 1));
}
/* Where a piece that drops into `hole` may come out. One set: the other
   hole. Two sets: either hole on the far side of the board (user: "only
   the 2 that are on the other side of the board, obviously"), the hole's
   own partner (its mirror) first: the plain move key's way out. The other
   set's is the key with the "-x" exit mark (constants.js). With
   holeAnyExit, the other set's hole on the same half as well, last: "-y"
   (user: "a toggle switch that allows them to exit from any of the three
   other black holes on the board"). */
export function holeExits(hole) {
  if (BLACK_HOLES.length <= 2) {
    const other = otherBlackHole(hole);
    return other ? [other] : [];
  }
  const far = BLACK_HOLES.filter((b) => b !== hole && sideOf(b) !== sideOf(hole));
  const mate = far.find((b) => b.row === BOARD_ROWS - 1 - hole.row && b.col === BOARD_COLS - 1 - hole.col);
  const ways = mate ? [mate, ...far.filter((b) => b !== mate)] : far;
  return ACTIVE_LAWS.holeAnyExit ? [...ways, ...BLACK_HOLES.filter((b) => b !== hole && !far.includes(b))] : ways;
}

/* Missing Squares TOPOLOGIES option: MISSING_SQUARES is either [] (off)
   or one to five rotationally-paired squares pickMissingSquares below
   placed (two to ten squares in all).
   Unlike a black hole there's no verdict object to build — a candidate
   whose footprint overlaps one at all is simply illegal, checked
   alongside inBounds at both chokepoints every move type funnels
   through (evaluateBlockLanding, translatedCandidate) below. */
function missingSquareAt(row, col) {
  return MISSING_SQUARES.some((m) => m.row === row && m.col === col);
}
/* Only the squares a piece actually stands on count — an odd-shaped
   piece's overhang may hang over a Missing Square (see engine/shapes.js).
   For a box that's its whole footprint, as always. */
export function overlapsMissingSquare(candidate) {
  if (!MISSING_SQUARES.length) return false; // the common case, checked at every node of an AI search
  if (!MISSING_SQUARES.some((m) => m.row >= candidate.row && m.row < candidate.row + candidate.h && m.col >= candidate.col && m.col < candidate.col + candidate.w)) return false;
  return groundCellsOf(candidate).some(([r, c]) => missingSquareAt(r, c));
}

/* A candidate's fate w.r.t. black holes: blocked outright, passes
   through untouched, or is redirected (wormhole entry) to the paired
   square (`teleportTo`; `exits` lists every hole it may come out of,
   two with two sets, see holeExits). ONLY a candidate whose ENTIRE
   footprint is exactly one cell, sitting exactly on a hole, can enter — "no partial/failed-entry" and
   "route around it" (the design doc's words for a multi-cell piece)
   cash out to: any overlap at all with a hole cell blocks a >1-cell
   footprint outright, since such a footprint can never coincide with a
   single hole-cell exactly, so it can never legally "enter." */
export function blackHoleVerdict(candidate) {
  // As with Missing Squares, only squares the piece stands on count: an
  // overhang may hang over a hole. And only a one-square piece can ever
  // enter — an odd-shaped piece never is one, even balanced on a single
  // cube, so it can never drop in.
  if (!BLACK_HOLES.length) return { blocked: false, teleportTo: null }; // no holes this game
  // (Neither hole inside the piece's box: nothing it stands on is a hole.)
  if (!BLACK_HOLES.some((b) => b.row >= candidate.row && b.row < candidate.row + candidate.h && b.col >= candidate.col && b.col < candidate.col + candidate.w)) {
    return { blocked: false, teleportTo: null };
  }
  const cells = groundCellsOf(candidate);
  const hit = cells.map(([r, c]) => blackHoleAt(r, c)).find(Boolean);
  if (!hit) return { blocked: false, teleportTo: null };
  if (cells.length === 1 && candidate.w === 1 && candidate.h === 1) {
    const exits = holeExits(hit);
    if (exits.length) return { blocked: false, teleportTo: exits[0], exits };
  }
  return { blocked: true, teleportTo: null };
}

/* The piece-occupancy-only half of landing legality, factored out of
   evaluateBlockLanding so a wormhole's teleport destination (itself a
   black hole cell — see evaluateBlockLanding below) can be checked
   against THIS, not the public function, and so never re-triggers
   blackHoleVerdict on the far end. Recursing into the public function
   there would detect "landing exactly on a hole cell" a second time and
   try to teleport back to where the piece just came from. */
function pieceOccupancyVerdict(pieces, candidate) {
  // Every piece sharing a cube with the landing (see engine/shapes.js —
  // a piece sheltered under an overhang doesn't share one, so it's
  // neither a clash nor a crush).
  const hits = [];
  for (const p of pieces) {
    if (p.id !== candidate.id && piecesClash(candidate, p)) hits.push(p);
  }
  if (hits.length === 0) return { legal: true, crushes: null };
  // Landing on a lone enemy Cabeza is a crush ONLY when the moving piece
  // is a block — a Cabeza can never capture/crush another Cabeza (it wins
  // by reaching the far edge, not by landing on the enemy Cabeza). Without
  // the type guard a Cabeza stepping onto an enemy Cabeza — most easily
  // via a Black Hole Squares wormhole ejecting it right onto one — was
  // wrongly scored as a crush and a win. A Cabeza landing there is instead
  // illegal (so a wormhole whose exit holds an enemy Cabeza can't be
  // entered by a Cabeza at all), which falls through to the return below.
  if (
    hits.length === 1 &&
    hits[0].type === "cabeza" &&
    hits[0].owner !== candidate.owner &&
    candidate.type !== "cabeza"
  ) {
    return { legal: true, crushes: hits[0] };
  }
  return { legal: false, crushes: null };
}

/* `exit`: which hole a piece entering one comes out of (see holeExits):
   0, the partner, as with one set; 1, the other set's on the far half;
   2 (holeAnyExit), the other set's on the near half. A hole entry's
   verdict says how many ways out there are (`ways`), legal or not, so a
   caller knows to ask for the others. */
export function evaluateBlockLanding(pieces, candidate, travelDir, exit = 0) {
  if (!placedOnBoard(candidate)) return { legal: false, crushes: null };
  if (overlapsMissingSquare(candidate)) return { legal: false, crushes: null };
  const bh = blackHoleVerdict(candidate);
  if (bh.blocked) return { legal: false, crushes: null };
  if (bh.teleportTo) {
    // Wormhole entry: the piece is EJECTED one cell past the far hole,
    // on the same relative side it entered from — far hole minus its
    // unit direction of travel (a piece that went east into the near
    // mouth emerges on the west side of the far one). It never rests on
    // a hole square. The EJECTION square, not the hole itself, is what's
    // checked — for bounds and for plain piece occupancy (a lone enemy
    // Cabeza there is a legal crush only for a BLOCK entering; a Cabeza
    // can't crush a Cabeza, so pieceOccupancyVerdict makes that ejection
    // illegal). Off-board or blocked by a non-crushable piece there = the
    // entry is simply illegal, no partial entry. travelDir is [dr,dc]; a
    // caller reaching a wormhole always has it (see legalRolls/
    // translatedCandidate). Nor may it come out onto another hole (two
    // holes side by side: the placement keeps two sets' holes apart).
    const ways = bh.exits.length;
    const to = bh.exits[exit];
    if (!to) return { legal: false, crushes: null, ways };
    const [dr, dc] = travelDir;
    const eject = { ...candidate, row: to.row - dr, col: to.col - dc };
    if (!inBounds(eject) || overlapsMissingSquare(eject) || blackHoleAt(eject.row, eject.col)) return { legal: false, crushes: null, ways };
    const verdict = pieceOccupancyVerdict(pieces, eject);
    return verdict.legal ? { ...verdict, teleportsTo: { row: eject.row, col: eject.col }, ways } : { legal: false, crushes: null, ways };
  }
  return pieceOccupancyVerdict(pieces, candidate);
}

/* Random-but-fair placement shared by both paired-square features (Black
   Hole Squares and Missing Squares): a uniformly random empty cell,
   paired with its 180-degree rotation partner — the exact same point-
   symmetry createInitialPieces already uses for Dark/Light mirroring
   above (row -> rows-row-h, col -> cols-col-w), which is what
   "rotationally-symmetric locations relative to each other" means here.
   `avoid` is the OTHER feature's own resolved squares, if any — Black
   Hole Squares and Missing Squares are mutually exclusive per cell (a
   square that's simultaneously an impassable void and a wormhole mouth
   is undefined), so whichever of the two resolves second treats the
   first's placement as occupied too. Bounded retries rather than an
   exhaustive search: a board packed enough that no valid pair exists at
   all is exceedingly rare, and degrading to "the feature has no effect
   this game" ([]) is a reasonable fallback rather than something worth
   more engineering. */
function pickPairedSquares(pieces, rows, cols, avoid, attempts, rowAllowed = () => true, accept = () => true) {
  for (let i = 0; i < attempts; i++) {
    const r = Math.floor(Math.random() * rows);
    if (!rowAllowed(r, rows)) continue;
    const c = Math.floor(Math.random() * cols);
    const r2 = rows - 1 - r;
    const c2 = cols - 1 - c;
    if (r === r2 && c === c2) continue; // odd-dimension center coincidence -- can't hold two on one square
    if (getPieceAt(pieces, r, c) || getPieceAt(pieces, r2, c2)) continue;
    if (avoid.some((a) => (a.row === r && a.col === c) || (a.row === r2 && a.col === c2))) continue;
    const pair = [{ row: r, col: c }, { row: r2, col: c2 }];
    if (!accept(pair)) continue;
    return pair;
  }
  return [];
}

/* Black Holes may never sit in either side's back two rows (rows 0-1 and
   rows-2..rows-1). A row is allowed iff it's outside both bands — and since
   the mirror of an allowed row is also allowed, checking one cell suffices. */
export function blackHoleRowAllowed(r, rows) {
  return r >= 2 && r <= rows - 3;
}

/* One set: a mirrored pair. `existing`: holes already placed (a second
   set's pair goes in with them): the new pair stays a square clear of
   each all round, so no hole's way out is another hole. */
export function pickBlackHoleSquares(pieces, rows, cols, avoid = [], attempts = 200, existing = []) {
  const apart = (pair) => pair.every((p) => existing.every((e) => Math.max(Math.abs(e.row - p.row), Math.abs(e.col - p.col)) > 1));
  return pickPairedSquares(pieces, rows, cols, avoid.concat(existing), attempts, blackHoleRowAllowed, apart);
}

/* `sets` sets of black holes (1 or 2): `existing` (already placed, kept
   as they are) and fresh pairs until there are that many or no room is
   left. Every square, existing first. */
export function pickBlackHoleSets(pieces, rows, cols, sets = 1, avoid = [], existing = []) {
  const out = existing.slice();
  while (out.length < sets * 2) {
    const pair = pickBlackHoleSquares(pieces, rows, cols, avoid, 200, out);
    if (!pair.length) break;
    out.push(...pair);
  }
  return out;
}

/* Two holes too close for two sets: touching, sides or corners, so one's
   way out could be the other. (The hand-placed spots in the setup menus
   are held to it, as the random ones are.) */
export function holesTouch(a, b) {
  return Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col)) <= 1;
}

/* Is every square that ISN'T missing still reachable from every other
   (orthogonal steps, pieces ignored since they move)? Missing Squares may
   never wall off part of the board — every random pick and every hand
   pick in the sphere's picker is checked against this. */
export function missingSquaresKeepPath(missing, rows, cols) {
  const gone = new Set(missing.filter((m) => m.row >= 0 && m.row < rows && m.col >= 0 && m.col < cols).map((m) => m.row * cols + m.col));
  const open = rows * cols - gone.size;
  if (open <= 0) return false;
  let start = 0;
  while (gone.has(start)) start++;
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const i = queue.pop();
    const r = Math.floor(i / cols), c = i % cols;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const j = nr * cols + nc;
      if (gone.has(j) || seen.has(j)) continue;
      seen.add(j);
      queue.push(j);
    }
  }
  return seen.size === open;
}

/* Missing Squares' own placement — same rotational-pairing/random-
   fallback shape as pickBlackHoleSquares, kept as its own exported name
   (rather than callers reaching for pickPairedSquares directly) so a
   theme importing this reads "Missing Squares' placement function," not
   an internal implementation detail shared with a different feature.
   `existing` = missing squares already placed this game (up to five
   pairs are allowed): the new pair never lands on one, and never
   combines with them to wall off part of the board. */
export function pickMissingSquares(pieces, rows, cols, avoid = [], attempts = 200, existing = []) {
  return pickPairedSquares(
    pieces, rows, cols, avoid.concat(existing), attempts, () => true,
    (pair) => missingSquaresKeepPath(existing.concat(pair), rows, cols)
  );
}

/* Up to `count` pairs in total: `existing` (already-placed missing
   squares, kept as-is) plus fresh random pairs until the count is met or
   no legal spot remains. Returns every square, existing first. */
export function pickMissingSquarePairs(pieces, rows, cols, count, avoid = [], existing = []) {
  const out = existing.slice();
  while (out.length < count * 2) {
    const pair = pickMissingSquares(pieces, rows, cols, avoid, 200, out);
    if (!pair.length) break;
    out.push(...pair);
  }
  return out;
}

/* Shoving LAW. `mover` moving to `landing` runs into `hits`: the pieces
   in its way (sharing a cube with the landing). It pushes them instead of
   being blocked when:
   - its mass (cubes, engine/shapes.js cubeCount) is greater than the
     combined mass of everything in its way. So an Opa (8) pushes a
     standing Flaco (2), or a Turrito and a Cabeza side by side (1 + 1);
   - each of those pieces has room to go: every square it is pushed over
     is on the board, not a Missing Square and not taken by any other
     piece. A piece behind one being pushed blocks the shove (lines are
     never pushed), even if it is itself in the mover's way; unless
     ACTIVE_LAWS.shoveChain is set, when the line behind is pushed along
     too (shoveLine, below).
   Rolls shove only while ACTIVE_LAWS.shoveOnRolls is on (the law's
   setting: "slides and rolls", or "slides only"), and with
   ACTIVE_LAWS.shoveOwn off ("only opponents'") a shove, a slide's or a
   roll's, pushes only the other side's pieces: one of the mover's own in
   the way blocks the move.
   How far: a slide pushes exactly one square (`clearOfLanding` false). A
   roll pushes each piece just clear of where the roller lands
   (`clearOfLanding` true): a piece right against a rolling Opa goes two
   squares, one in the far half of its landing goes one.
   Into a Black Hole goes what may go in by itself: any piece standing on
   one square, whatever its height (user, 2027-01-02: "Any piece,
   regardless of height, that maintains 1-square footprint vertically can
   be pushed into a singularity."; until then only a Turrito or a Cabeza).
   It drops in and comes out one square past the paired hole, the same exit
   a wormhole move uses (with two sets, the hole's own partner: the pusher
   doesn't choose). Anything wider reaching a hole is blocked.
   Returns [{ id, row, col, teleports }], one per pushed piece, or null.
   Being pushed onto the far row never wins: only a Cabeza's own move
   does. */
function tryShove(pieces, mover, landing, hits, [dr, dc], clearOfLanding) {
  if (!hits.length) return null;
  // (Set to the opponent's pieces only: one of your own in the way blocks
  // the move, as without the law.)
  if (ACTIVE_LAWS.shoveOwn === false && hits.some((p) => p.owner === mover.owner)) return null;
  if (ACTIVE_LAWS.shoveChain) return shoveLine(pieces, mover, landing, hits, [dr, dc], clearOfLanding);
  const mass = hits.reduce((n, q) => n + cubeCount(q), 0);
  if (cubeCount(mover) <= mass) return null;
  const others = pieces.filter((p) => p.id !== mover.id);
  // The furthest a roll can have to push: its landing's depth along the move.
  const reach = clearOfLanding ? (dc ? landing.w : landing.h) : 1;
  const out = [];
  for (const q of hits) {
    let end = null;
    for (let k = 1; k <= reach && !end; k++) {
      const pos = { ...q, row: q.row + dr * k, col: q.col + dc * k };
      if (!placedOnBoard(pos) || overlapsMissingSquare(pos)) return null;
      const bh = blackHoleVerdict(pos);
      if (bh.blocked) return null;
      if (bh.teleportTo) {
        const eject = { ...q, row: bh.teleportTo.row - dr, col: bh.teleportTo.col - dc };
        if (!inBounds(eject) || overlapsMissingSquare(eject) || blackHoleAt(eject.row, eject.col)) return null;
        end = { pos: eject, teleports: true };
        break;
      }
      if (others.some((p) => p.id !== q.id && piecesClash(pos, p))) return null;
      if (!clearOfLanding || !piecesClash(pos, landing)) end = { pos, teleports: false };
    }
    if (!end) return null;
    out.push({ q, ...end });
  }
  // Where they end up: clear of the landing, of everything not pushed, and
  // of each other.
  for (let i = 0; i < out.length; i++) {
    const a = out[i].pos;
    if (piecesClash(a, landing) || others.some((p) => !hits.includes(p) && piecesClash(a, p))) return null;
    for (let j = i + 1; j < out.length; j++) if (piecesClash(a, out[j].pos)) return null;
  }
  return out.map((m) => ({ id: m.q.id, row: m.pos.row, col: m.pos.col, teleports: m.teleports }));
}

/* Shoving set to push the line behind (ACTIVE_LAWS.shoveChain): a piece
   in the way of one being pushed is pushed along too, and any in its way,
   and so on down the line. Taken nearest first along the push, each goes
   just clear of the landing and of those pushed ahead of it: on a slide
   one square, as the rest do; on a roll no further than the piece pushing
   it went. Everything pushed, all together, must still have fewer cubes
   than the mover, and set to only opponents every piece of the line must
   be the other side's. A pushed piece may not pass over one it doesn't
   push. The board's edge, a Missing Square, and a hole under a piece
   that stands on more than one square stop the whole move, as they stop a
   single shove; one that drops in comes out past the paired hole and pushes
   nothing there (anything where it comes out blocks the move). */
function shoveLine(pieces, mover, landing, hits, [dr, dc], clearOfLanding) {
  const reach = clearOfLanding ? (dc ? landing.w : landing.h) : 1;
  const limit = cubeCount(mover);
  // How far along the push a piece starts: its side facing the mover.
  const near = (p) => (dc > 0 ? p.col : dc < 0 ? -(p.col + p.w) : dr > 0 ? p.row : -(p.row + p.h));
  const others = pieces.filter((p) => p.id !== mover.id).sort((a, b) => near(a) - near(b));
  const hit = new Set(hits.map((q) => q.id));
  // Where the pushed must end clear of: the landing, and those pushed
  // ahead (a piece dropped through a hole has left the line).
  const placed = [landing];
  const out = [];
  const pushed = new Set();
  let mass = 0;
  // Nearest first, then round again for any piece that only a piece taken
  // after it runs into (one wrapped round it, an Arco over a Turrito or a
  // Codo's arm past it, starts nearer).
  for (let more = true; more; ) {
    more = false;
    for (const q of others) {
      if (pushed.has(q.id) || (!hit.has(q.id) && !placed.some((s) => piecesClash(q, s)))) continue;
      if (ACTIVE_LAWS.shoveOwn === false && q.owner === mover.owner) return null;
      mass += cubeCount(q);
      if (mass >= limit) return null;
      let end = null;
      const path = [];
      for (let k = 1; k <= reach && !end; k++) {
        const pos = { ...q, row: q.row + dr * k, col: q.col + dc * k };
        if (!placedOnBoard(pos) || overlapsMissingSquare(pos)) return null;
        const bh = blackHoleVerdict(pos);
        if (bh.blocked) return null;
        if (bh.teleportTo) {
          const eject = { ...q, row: bh.teleportTo.row - dr, col: bh.teleportTo.col - dc };
          if (!inBounds(eject) || overlapsMissingSquare(eject) || blackHoleAt(eject.row, eject.col)) return null;
          end = { pos: eject, teleports: true };
          break;
        }
        if (!placed.some((s) => piecesClash(pos, s))) end = { pos, teleports: false };
        else path.push(pos);
      }
      if (!end) return null;
      out.push({ q, path, ...end });
      pushed.add(q.id);
      more = true;
      if (!end.teleports) placed.push(end.pos);
    }
  }
  // Where they end up: clear of the landing, of everything not pushed, and
  // of each other; and nothing not pushed passed over on the way.
  const still = others.filter((p) => !pushed.has(p.id));
  for (let i = 0; i < out.length; i++) {
    const a = out[i].pos;
    if (piecesClash(a, landing) || still.some((p) => piecesClash(a, p))) return null;
    if (out[i].path.some((pos) => still.some((p) => piecesClash(pos, p)))) return null;
    for (let j = i + 1; j < out.length; j++) if (piecesClash(a, out[j].pos)) return null;
  }
  return out.map((m) => ({ id: m.q.id, row: m.pos.row, col: m.pos.col, teleports: m.teleports }));
}

/* A shove's result on the board: every pushed piece moved to where the
   push put it (move.shoves, from tryShove). */
export function applyShoves(pieces, shoves) {
  if (!shoves || !shoves.length) return pieces;
  const to = new Map(shoves.map((q) => [q.id, q]));
  return pieces.map((p) => (to.has(p.id) ? { ...p, row: to.get(p.id).row, col: to.get(p.id).col } : p));
}

/* A roll that runs into lighter pieces, with the Shoving LAW on. The
   landing must be fine apart from them: on the board, not on a Missing
   Square or a Black Hole mouth (no pushing and falling in at once). A
   lone enemy Cabeza isn't here: a roll onto one is a crush
   (evaluateBlockLanding), as always. */
function rollShove(pieces, piece, candidate, dir, sweep) {
  if (!placedOnBoard(candidate) || overlapsMissingSquare(candidate)) return null;
  const bh = blackHoleVerdict(candidate);
  if (bh.blocked || bh.teleportTo) return null;
  const hits = pieces.filter((p) => p.id !== piece.id && piecesClash(candidate, p));
  if (!hits.length) return null;
  const shoves = tryShove(pieces, piece, candidate, hits, STEP_DIRS[dir], true);
  if (!shoves) return null;
  if (sweep && rollSweepClashes(pieces, piece, dir, hits)) return null;
  return { candidate, crushes: null, shoves };
}

/* `remaining`: the points left this turn (legalMovesFor's). A push they
   can't pay for isn't worked out: withinBudget would only drop it. In the
   AI's turn listing most rolls are looked at with one point left, where a
   push (two points) never fits, and working each out anyway was about a
   quarter of a big board's listing (user: "Speed up the turn listing
   too"). */
export function legalRolls(pieces, piece, remaining = Infinity) {
  const out = {};
  // With an odd-shaped piece anywhere on the board, a roll must also not
  // sweep a cube through another piece on its way over (engine/shapes.js,
  // rollSweepClashes). A board of boxes never needs this check.
  const sweep = anyOddShape(pieces);
  for (const dir of ROLL_DIRS) {
    const candidate = rollBlock(piece, dir);
    const verdict = evaluateBlockLanding(pieces, candidate, STEP_DIRS[dir]);
    const move = rollMove(pieces, piece, dir, candidate, verdict, sweep, remaining);
    if (move) out[dir] = move;
    // Two sets of black holes: coming out of each of the other ways out
    // is a move of its own (otherExitKey).
    for (let exit = 1; exit < (verdict.ways || 0); exit++) {
      const other = evaluateBlockLanding(pieces, candidate, STEP_DIRS[dir], exit);
      if (other.legal && !(sweep && rollSweepClashes(pieces, piece, dir, other.crushes))) {
        out[otherExitKey(dir, exit)] = { candidate: { ...candidate, row: other.teleportsTo.row, col: other.teleportsTo.col }, crushes: other.crushes, teleports: true };
      }
    }
  }
  return out;
}

// One roll's move, or null (legalRolls).
function rollMove(pieces, piece, dir, candidate, verdict, sweep, remaining = Infinity) {
  if (verdict.legal && sweep && rollSweepClashes(pieces, piece, dir, verdict.crushes)) return null;
  // Rolls shove unless Shoving is set to slides only, and while the points
  // left pay for the roll and the push (see legalRolls).
  if (!verdict.legal && ACTIVE_LAWS.shoving && ACTIVE_LAWS.shoveOnRolls !== false && moveCost({ candidate }) + SHOVE_COST <= remaining) return rollShove(pieces, piece, candidate, dir, sweep);
  if (!verdict.legal) return null;
  // A wormhole roll ejects the piece one cell past the far hole (see
  // evaluateBlockLanding) — it never sits on either hole. teleportsTo
  // is the ejection square, and only ever set when the law is on.
  return verdict.teleportsTo
    ? { candidate: { ...candidate, row: verdict.teleportsTo.row, col: verdict.teleportsTo.col }, crushes: verdict.crushes, teleports: true }
    : { candidate, crushes: verdict.crushes };
}

/* Shared by Cabeza's own always-on step and the Slide LAW's general
   version below: a pure one-cell translate. Off a Black Hole Squares
   mouth this never crushes, landing only on a fully empty footprint —
   but SINGULARITY_DESIGN.md is explicit that a wormhole entry is
   "evaluated under the exact same landing-legality check every other
   move already uses," crush included, so that one case defers entirely
   to evaluateBlockLanding rather than a third reimplementation of it.
   cellsOf generalizes the emptiness check across any w x h, not just
   the single cell a 1x1 Cabeza needs; for a 1x1 candidate the two are
   the same check. */
/* `exit` 1 or 2: the way out of another hole than the partner (two sets;
   see holeExits), null unless the candidate drops into a hole. */
function translatedCandidate(pieces, piece, dr, dc, allowShove = false, exit = 0) {
  const candidate = { ...piece, row: piece.row + dr, col: piece.col + dc };
  if (!placedOnBoard(candidate)) return null;
  if (overlapsMissingSquare(candidate)) return null;
  const bh = blackHoleVerdict(candidate);
  if (bh.blocked) return null;
  if (exit && !bh.teleportTo) return null;
  if (bh.teleportTo) {
    const verdict = evaluateBlockLanding(pieces, candidate, [dr, dc], exit);
    if (!verdict.legal) return null;
    return {
      candidate: { ...candidate, row: verdict.teleportsTo.row, col: verdict.teleportsTo.col },
      crushes: verdict.crushes,
      teleports: true,
    };
  }
  const hits = pieces.filter((p) => p.id !== piece.id && piecesClash(candidate, p));
  if (hits.length === 0) return { candidate, crushes: null, teleports: false };
  // Shoving LAW: sliding into lighter pieces pushes them one square instead.
  if (allowShove) {
    const shoves = tryShove(pieces, piece, candidate, hits, [dr, dc], false);
    if (shoves) return { candidate, crushes: null, teleports: false, shoves };
  }
  return null;
}

/* Two sets of black holes: how many ways out the hole a 1x1 piece steps
   or slides onto has, 0 when it isn't a hole. (Only then are there other
   ways out to ask about, 1 to ways - 1.) */
const holeWaysAhead = (piece, dr, dc) => {
  if (BLACK_HOLES.length <= 2 || piece.w !== 1 || piece.h !== 1) return 0;
  const hole = blackHoleAt(piece.row + dr, piece.col + dc);
  return hole ? holeExits(hole).length : 0;
};

/* The Closed Corners LAW (ACTIVE_LAWS.closedCorners; user: "Add rules
   toggle switch for Cabeza pieces allowed / not allowed to move diagonally
   between pieces touching at their corners"). A Cabeza's diagonal step
   toward (dr, dc) crosses the corner where the two squares beside it
   meet; with a piece on each (any two, either side's: they touch at that
   corner) the step is refused, a step into a singularity there too. A
   piece is on a square when the Cabeza couldn't stand there for it (a
   cube at its own level: an Arco's span overhead isn't). The edge, a
   missing square and a singularity close nothing. Returns the two pieces,
   or null: the law off, a straight step, or a corner left open. */
export function closedCorner(pieces, piece, dr, dc) {
  if (!ACTIVE_LAWS.closedCorners || dr === 0 || dc === 0) return null;
  const on = (row, col) => {
    const body = { ...piece, row, col };
    for (const p of pieces) if (p.id !== piece.id && piecesClash(body, p)) return p;
    return null;
  };
  const a = on(piece.row + dr, piece.col);
  if (!a) return null;
  const b = on(piece.row, piece.col + dc);
  return b ? [a, b] : null;
}

export function legalCabezaSteps(pieces, piece) {
  const out = {};
  for (const [dir, [dr, dc]] of Object.entries(STEP_DIRS)) {
    // (Closed Corners: not between two pieces touching at their corners.)
    if (closedCorner(pieces, piece, dr, dc)) continue;
    const move = translatedCandidate(pieces, piece, dr, dc);
    if (move) {
      out[dir] = move.teleports
        ? { candidate: move.candidate, crushes: move.crushes, teleports: true }
        : { candidate: move.candidate, crushes: null };
    }
    for (let exit = 1, ways = holeWaysAhead(piece, dr, dc); exit < ways; exit++) {
      const other = translatedCandidate(pieces, piece, dr, dc, false, exit);
      if (other) out[otherExitKey(dir, exit)] = { candidate: other.candidate, crushes: other.crushes, teleports: true };
    }
  }
  return out;
}

/* The Slide LAW (SINGULARITY_DESIGN.md): "move one open adjacent
   square without rolling/reorienting, as a full turn action" —
   available to every piece, old and new, once enabled, not just
   Cabeza. Same translate primitive as legalCabezaSteps (crush only via
   a wormhole entry), generalized over any footprint. Left as its own
   function rather than folded unconditionally into legalMovesFor:
   Cabeza already has this exact movement as its unconditional baseline
   and must not gain a redundant, identically-keyed duplicate of it.

   Two laws, each on its own (user: Diagonal slide "can be used by
   itself"): Orthogonal slide (ACTIVE_LAWS.slide) gives N/E/S/W, Diagonal
   slide (ACTIVE_LAWS.diagonalSlide) the four corners; both, all eight.
   Cabeza's own baseline stepping (legalCabezaSteps) is unchanged and
   still 8-directional; this divergence is intentional. */
const DIAGONAL_DIRS = Object.keys(STEP_DIRS).filter((d) => !ROLL_DIRS.includes(d));
export function legalSlideSteps(pieces, piece, remaining = Infinity) {
  const out = {};
  const dirs = [...(ACTIVE_LAWS.slide ? ROLL_DIRS : []), ...(ACTIVE_LAWS.diagonalSlide ? DIAGONAL_DIRS : [])];
  for (const dir of dirs) {
    const [dr, dc] = STEP_DIRS[dir];
    // Shoves are never diagonal (user), even with Diagonal slide on: a
    // diagonal slide into a piece is simply blocked. Nor is a push worked
    // out that the points left can't pay for (see legalRolls).
    const move = translatedCandidate(pieces, piece, dr, dc, !!ACTIVE_LAWS.shoving && (dr === 0 || dc === 0) && SLIDE_COST + SHOVE_COST <= remaining);
    if (move) {
      out[dir] = move.teleports
        ? { candidate: move.candidate, crushes: move.crushes, isSlide: true, teleports: true }
        : move.shoves
          ? { candidate: move.candidate, crushes: null, isSlide: true, shoves: move.shoves }
          : { candidate: move.candidate, crushes: null, isSlide: true };
    }
    for (let exit = 1, ways = holeWaysAhead(piece, dr, dc); exit < ways; exit++) {
      const other = translatedCandidate(pieces, piece, dr, dc, false, exit);
      if (other) out[otherExitKey(dir, exit)] = { candidate: other.candidate, crushes: other.crushes, isSlide: true, teleports: true };
    }
  }
  return out;
}

/* `remaining` is the piece's action-point budget left THIS TURN (default
   Infinity = a fresh piece / caller that doesn't track it). Costs gate
   what's offered: a Slide costs SLIDE_COST (2) for any piece, and EVERY
   Opa move (roll or slide) costs OPA_MOVE_COST (2) — so with only one
   point left, no slide is available, and an Opa (whose cheapest move is
   already two points) has NO legal move at all. That last part is what
   keeps an Opa to a single move per turn: after its first move spends two
   of the budget, it can never afford a second. */
/* Cantilever Pivot LAW (SINGULARITY_DESIGN.md): a piece standing on a
   single cube with the rest of it held out over the board — a Codo
   balanced on one cube — turns a quarter turn about that cube for one
   point ("pivot-cw" / "pivot-ccw"; a half turn is two quarter turns in
   the same direction, so the player picks which way it goes round).
   The new pose must be on the board and clear of every other piece's
   cubes, and the swinging arm mustn't pass through one on the way
   (pivotSweepClashes). The arm is held up in the air, so it never
   crushes: a Cabeza it swings over is sheltered, like any overhang.
   Caught in a narrow Arco's opening (a Chico or an Alto), it can't turn
   at all; under an Arco Ancho it can (user: "a global rule";
   caughtInNarrowArch).
   With Swing past the edge (ACTIVE_LAWS.pivotPastEdge; user, of where
   the arm may stop: "b", only on the way, "but make it a toggleable
   rules option. Off by default."): a quarter turn that would leave the
   arm out past the board's edge may go on round instead, a half turn the
   long way (PIVOT_HALF_KEYS, 2 points), out past the edge and back over
   the board, as long as it stops there clear of every piece and nothing
   on the board is in the way of either quarter of its swing.
   With Stop past the edge (the setting's third choice, stopPastEdge
   above), a quarter turn may simply stop with the arm out there: the
   cube it stands on doesn't move, so placedOnBoard always holds, and
   the half turn the long way round is two of these (no move of its own:
   setActiveLaws clears pivotPastEdge). Out past the edge the arm can
   still meet another piece's part out there, on the way or where it
   stops. */
export function legalPivots(pieces, piece) {
  const out = {};
  if (!ACTIVE_LAWS.cantileverPivot || !pivotCellOf(piece) || caughtInNarrowArch(pieces, piece)) return out;
  for (const turn of ["cw", "ccw"]) {
    const candidate = pivotPiece(piece, turn);
    if (!placedOnBoard(candidate)) {
      if (ACTIVE_LAWS.pivotPastEdge) {
        const half = pivotPastEdge(pieces, piece, turn, candidate);
        if (half) out[PIVOT_HALF_KEYS[turn]] = half;
      }
      continue;
    }
    if (pieces.some((p) => p.id !== piece.id && piecesClash(candidate, p))) continue;
    if (pivotSweepClashes(pieces, piece, turn)) continue;
    out[PIVOT_KEYS[turn]] = { candidate, crushes: null, isPivot: true };
  }
  return out;
}
// The half turn the long way round, through `mid` (the quarter turn out
// past the edge), or null. (A piece that's the same turned half round, a
// Cruce on its stem, would end where it began: no move.)
function pivotPastEdge(pieces, piece, turn, mid) {
  const candidate = pivotPiece(mid, turn);
  if (!inBounds(candidate)) return null;
  if (candidate.row === piece.row && candidate.col === piece.col && candidate.w === piece.w && candidate.h === piece.h && voxKey(parseVox(candidate.vox)) === voxKey(parseVox(piece.vox))) return null;
  if (pieces.some((p) => p.id !== piece.id && (piecesClash(candidate, p) || piecesClash(mid, p)))) return null;
  if (pivotSweepClashes(pieces, piece, turn) || pivotSweepClashes(pieces, mid, turn)) return null;
  return { candidate, crushes: null, isPivot: true, quarters: 2 };
}

export function legalMovesFor(pieces, piece, remaining = Infinity) {
  if (piece.type === "cabeza") return legalCabezaSteps(pieces, piece);
  // An Opa's cheapest move is two points; with fewer left it can't move.
  if (piece.type === "opa" && remaining < OPA_MOVE_COST) return {};
  // (A half turn the long way round costs 2: offered only with 2 left.)
  const pivots = legalPivots(pieces, piece);
  for (const k of Object.keys(pivots)) if (moveCost(pivots[k]) > remaining) delete pivots[k];
  const rolls = { ...legalRolls(pieces, piece, remaining), ...pivots };
  if (!(ACTIVE_LAWS.slide || ACTIVE_LAWS.diagonalSlide) || remaining < SLIDE_COST) return withinBudget(rolls, remaining);
  // Prefixed keys (see slideKey/constants.js): a block piece's roll and
  // slide can legally coexist in the same cardinal direction (e.g. "E"
  // rolls it a full square-and-a-bit away while "slide-E" just nudges
  // it one cell), so the two dicts are merged rather than either
  // overwriting the other.
  const out = { ...rolls };
  for (const [dir, move] of Object.entries(legalSlideSteps(pieces, piece, remaining))) out[slideKey(dir)] = move;
  return withinBudget(out, remaining);
}

/* The diagonals a slide can't take only because shoves are never diagonal
   (user): the slide would push a lighter piece with room to go, as an
   orthogonal one does, and the points are there. The board draws an X on
   that square while the player drags toward it (user: "make the board
   show an X when a diagonal shove is blocked"). A diagonal blocked any
   other way (a heavier piece, the edge) isn't listed. Each entry is
   { dir, candidate, shoves }: where the slide would have landed, and who
   it would have pushed. */
export function blockedDiagonalShoves(pieces, piece, remaining = Infinity) {
  if (!ACTIVE_LAWS.diagonalSlide || !ACTIVE_LAWS.shoving || piece.type === "cabeza") return [];
  const out = [];
  for (const [dir, [dr, dc]] of Object.entries(STEP_DIRS)) {
    if (dr === 0 || dc === 0) continue;
    const move = translatedCandidate(pieces, piece, dr, dc, true);
    if (move && move.shoves && moveCost({ ...move, isSlide: true }) <= remaining) out.push({ dir, candidate: move.candidate, shoves: move.shoves });
  }
  return out;
}

// Drops any move costing more than the points left — only ever bites
// on a shove (Shoving LAW's +1) now that every other cost is already
// gated above.
function withinBudget(moves, remaining) {
  if (!ACTIVE_LAWS.shoving || remaining === Infinity) return moves;
  const out = {};
  for (const [dir, move] of Object.entries(moves)) if (moveCost(move) <= remaining) out[dir] = move;
  return out;
}

/* Whether `player`'s turn stays open after `currentPieceState` just moved,
   spending `used` of the turn's `budget`-point bank. This is the single
   rule the live game and the AI's own turn shape both defer to for "is
   there another move to make."

   Without Split Movement (`split` false) a turn is one piece: it continues
   only while that piece still has a legal move and the bank isn't spent —
   exactly the original per-piece rule. With Split Movement it ALSO stays
   open when a point remains, fewer than MAX_PIECES_PER_TURN DISTINCT pieces
   have moved, and some OTHER eligible piece can still move — that's the
   leftover point a different piece may spend (an Opa rolls for two, then
   another piece rolls for the third). `movedPieceIds` is the distinct
   pieces already moved this turn, currentPieceState included. A wormhole
   teleport is turn-ending and handled by the caller, so it never reaches
   here. */
export function turnContinues(pieces, player, movedPieceIds, currentPieceState, used, budget, split) {
  if (used >= budget) return false;
  const remaining = budget - used;
  const currentCanContinue =
    Object.keys(legalMovesFor(pieces, currentPieceState, remaining)).length > 0;
  if (!split) return currentCanContinue;
  if (currentCanContinue) return true;
  if (movedPieceIds.length >= maxPiecesPerTurn()) return false;
  return pieces.some(
    (q) =>
      q.owner === player &&
      !movedPieceIds.includes(q.id) &&
      Object.keys(legalMovesFor(pieces, q, remaining)).length > 0
  );
}

/* One row per full round, in play order: whoever opened the game (the
   first entry's player) fills a row's first move, the other side its
   second. Rows still carry `dark` / `light`, plus `opener`, so a table
   can put the opener's column first. A game Light opens used to show a
   "—" in Dark's column on row 1, which read as a skipped turn. */
export function pairLog(entries) {
  const opener = entries.length ? entries[0].player : "dark";
  const rows = [];
  let current = null;
  for (const entry of entries) {
    if (entry.player === opener || !current) {
      if (current) rows.push(current);
      current = { n: rows.length + 1, opener, dark: null, light: null };
      current[entry.player] = entry;
    } else {
      current[entry.player] = entry;
      rows.push(current);
      current = null;
    }
  }
  if (current) rows.push(current);
  return rows;
}

/* Same "not a move" check the game engine enforces in settleTurn — kept
   at module scope so both places read one definition, not two that
   could quietly drift apart. */
export function sameState(a, b) {
  return a.row === b.row && a.col === b.col && a.w === b.w && a.h === b.h && a.z === b.z && (a.vox || "") === (b.vox || "");
}
