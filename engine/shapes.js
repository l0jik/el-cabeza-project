/* The shape system: pieces that aren't plain boxes (MATTER's Codo and
   Arco — see SINGULARITY_DESIGN.md, "MATTER — new piece types").

   A piece is still described by its bounding box — row/col (top-left
   square), w (columns), h (rows) and z (height, in cubes) — exactly as
   every box piece always has been. An odd-shaped piece ALSO carries
   `vox`: which unit cubes inside that box are actually solid, as a
   canonical string "x,y,l;x,y,l;…" where x is the column offset (0..w-1),
   y the row offset (0..h-1) and l the level above the board (0..z-1).
   A box piece has no `vox` at all and behaves exactly as it always has:
   every cube of its box is solid.

   Occupancy is three-dimensional: two pieces clash only if they share a
   cube. That single rule is what makes an overhang work — a Codo
   balanced on one cube leaves the square beside its foot free at ground
   level, so anything one cube tall can stand there under it; an Arco's
   opening likewise holds whatever fits it. It's also why a Cabeza under
   an overhang is sheltered rather than crushed: the overhang's cube sits
   above the Cabeza, never on it. Box pieces fill every level of their
   footprint from the ground up, so between boxes this reduces exactly to
   the old "footprints overlap" rule.

   Kept free of React/Three.js like the rest of engine/. */

import { PIECE_SCALE, SQUARE_SIZE } from "./constants.js";

// ---- the canonical cube-list encoding ----

const parseCache = new Map();

/* "x,y,l;…" -> [[x,y,l], …], cached (the same few shapes recur
   endlessly during an AI search). */
export function parseVox(vox) {
  let cubes = parseCache.get(vox);
  if (!cubes) {
    cubes = vox.split(";").map((s) => s.split(",").map(Number));
    parseCache.set(vox, cubes);
  }
  return cubes;
}

/* Canonical form: cubes sorted, so the same pose always yields the same
   string (sameState compares these directly). */
export function voxKey(cubes) {
  return cubes
    .map((c) => c.join(","))
    .sort()
    .join(";");
}

// ---- per-square level masks ----

/* For each square of the piece's footprint, a bitmask of which levels
   hold a cube there (bit 0 = on the board). A box's squares are all
   solid from the ground up — (1 << z) - 1. Cached per shape+box size
   for vox pieces; returned as a flat array indexed [y * w + x]. */
const maskCache = new Map();
function relativeMasks(piece) {
  const key = piece.vox;
  let masks = maskCache.get(key);
  if (!masks) {
    masks = new Array(piece.w * piece.h).fill(0);
    for (const [x, y, l] of parseVox(piece.vox)) masks[y * piece.w + x] |= 1 << l;
    maskCache.set(key, masks);
  }
  return masks;
}

/* The level mask of `piece` at board square (r, c) — 0 if it has no cube
   in that square's column (including squares outside its footprint). */
export function maskAt(piece, r, c) {
  const y = r - piece.row;
  const x = c - piece.col;
  if (y < 0 || x < 0 || y >= piece.h || x >= piece.w) return 0;
  if (!piece.vox) return (1 << piece.z) - 1;
  return relativeMasks(piece)[y * piece.w + x];
}

/* The squares where the piece actually touches the board (a cube at
   level 0). For a box that's its whole footprint; for an overhanging
   pose it's fewer. Missing Squares and Black Holes care about these,
   not about squares a cube merely hangs over. */
export function groundCellsOf(piece) {
  const out = [];
  for (let y = 0; y < piece.h; y++) {
    for (let x = 0; x < piece.w; x++) {
      if (maskAt(piece, piece.row + y, piece.col + x) & 1) out.push([piece.row + y, piece.col + x]);
    }
  }
  return out;
}

/* Do two pieces share any cube? Bounding boxes first (cheap), then the
   per-square level masks over their overlap. */
export function piecesClash(a, b) {
  const r0 = Math.max(a.row, b.row);
  const r1 = Math.min(a.row + a.h, b.row + b.h);
  if (r0 >= r1) return false;
  const c0 = Math.max(a.col, b.col);
  const c1 = Math.min(a.col + a.w, b.col + b.w);
  if (c0 >= c1) return false;
  if (!a.vox && !b.vox) return true; // two boxes: any footprint overlap is a clash
  for (let r = r0; r < r1; r++) {
    for (let c = c0; c < c1; c++) {
      if (maskAt(a, r, c) & maskAt(b, r, c)) return true;
    }
  }
  return false;
}

// ---- rolling ----

/* A roll tips the piece 90° over the bottom edge of its bounding box on
   the side it's rolling toward (the same edge a box has always pivoted
   on — see rollBlock/pivotFor). Each cube is carried rigidly:

     E: x' = l,         l' = w - 1 - x    (col += w)
     W: x' = z - 1 - l, l' = x            (col -= z)
     S: y' = l,         l' = h - 1 - y    (row += h)
     N: y' = z - 1 - l, l' = y            (row -= z)

   and the box's w/h and z swap on that axis, exactly as for a box. A
   bounding box is tight on every side, so the face that comes down
   always has at least one cube on the board: a piece can never end up
   floating. E then W (and S then N) is an exact inverse, which undo
   relies on. */
// rollVox results, cached: an AI search rolls the same few poses the
// same ways thousands of times.
// (Keyed by the cube string, then the box and direction as one number:
// no key string is built per call.)
const rollCache = new Map();
const DIR_INDEX = { N: 0, S: 1, E: 2, W: 3 };
export function rollVox(piece, dir) {
  const { w, h, z } = piece;
  let byShape = rollCache.get(piece.vox);
  if (!byShape) { byShape = new Map(); rollCache.set(piece.vox, byShape); }
  const key = ((w * 64 + h) * 64 + z) * 8 + (DIR_INDEX[dir] ?? 4);
  const hit = byShape.get(key);
  if (hit !== undefined && (DIR_INDEX[dir] !== undefined)) return hit;
  const out = rollVoxUncached(piece, dir);
  if (DIR_INDEX[dir] !== undefined) byShape.set(key, out);
  return out;
}
function rollVoxUncached(piece, dir) {
  const { w, h, z } = piece;
  const cubes = parseVox(piece.vox).map(([x, y, l]) => {
    switch (dir) {
      case "E": return [l, y, w - 1 - x];
      case "W": return [z - 1 - l, y, x];
      case "S": return [x, l, h - 1 - y];
      case "N": return [x, z - 1 - l, y];
      default: return [x, y, l];
    }
  });
  return voxKey(cubes);
}

/* Does rolling `piece` in `dir` sweep any of its cubes through another
   piece's cubes on the way? For two boxes this can never happen without
   the landing itself clashing (a tipping box stays inside the columns of
   its before/after footprints, which boxes fill from the ground up), so
   callers only run this when an odd shape is on the board. With an
   overhang in play it matters: a cube rising or coming down past an
   overhang, or a piece tipping out from under one.

   Each cube turns about the pivot edge in the roll's own vertical
   plane; it's sampled at intermediate angles (the endpoints are the
   start pose and the landing, both checked elsewhere) and tested
   against every cube of every other piece in the same plane with a
   separating-axis test, shrunk by a hair so cubes merely touching edge
   to edge don't count. `ignore` is a piece the landing is allowed to
   hit — the Cabeza being crushed. */
const SWEEP_SAMPLES = 8;
const SWEEP_EPS = 1e-3;

/* A roll's sweep, worked out once per shape, size and direction (an AI
   search rolls the same few poses thousands of times): each moving
   cube's lane and its place along the roll relative to the pivot, how
   far the swing reaches, and each cube's four corners at every sampled
   angle, kept as the products the turn is made of (du·cos and v·sin
   apart, du·sin + v·cos whole), so adding the pivot back at the board
   gives exactly the sums the turn always computed. */
const sweepCache = new Map();
function sweepOf(piece, dir) {
  let byShape = sweepCache.get(piece.vox || "");
  if (!byShape) { byShape = new Map(); sweepCache.set(piece.vox || "", byShape); }
  const key = ((piece.w * 64 + piece.h) * 64 + piece.z) * 8 + DIR_INDEX[dir];
  let sw = byShape.get(key);
  if (sw) return sw;
  const alongCols = dir === "E" || dir === "W";
  const pivotRel = dir === "E" ? piece.w : dir === "S" ? piece.h : 0;
  const sign = dir === "E" || dir === "S" ? -1 : 1;
  const laneOff = [];
  const du0s = [];
  const levels = [];
  const add = (x, y, l) => {
    laneOff.push(alongCols ? y : x);
    du0s.push((alongCols ? x : y) - pivotRel);
    levels.push(l);
  };
  if (piece.vox) parseVox(piece.vox).forEach(([x, y, l]) => add(x, y, l));
  else for (let y = 0; y < piece.h; y++) for (let x = 0; x < piece.w; x++) for (let l = 0; l < piece.z; l++) add(x, y, l);
  const n = laneOff.length;
  let reach = 0;
  for (let i = 0; i < n; i++) reach = Math.max(reach, Math.hypot(Math.max(Math.abs(du0s[i]), Math.abs(du0s[i] + 1)), levels[i] + 1));
  const terms = new Float64Array((SWEEP_SAMPLES - 1) * n * 12);
  for (let k = 1; k < SWEEP_SAMPLES; k++) {
    const phi = (sign * (Math.PI / 2) * k) / SWEEP_SAMPLES;
    const cs = Math.cos(phi);
    const sn = Math.sin(phi);
    for (let i = 0; i < n; i++) {
      const du0 = du0s[i];
      const l = levels[i];
      const o = ((k - 1) * n + i) * 12;
      // The cube's corners (u0, l), (u0 + 1, l), (u0 + 1, l + 1), (u0, l + 1).
      const corner = (j, du, v) => {
        terms[o + j * 3] = du * cs;
        terms[o + j * 3 + 1] = v * sn;
        terms[o + j * 3 + 2] = du * sn + v * cs;
      };
      corner(0, du0, l);
      corner(1, du0 + 1, l);
      corner(2, du0 + 1, l + 1);
      corner(3, du0, l + 1);
    }
  }
  // Which lanes (offsets from the piece's first) hold a moving cube.
  const laneHas = [];
  laneOff.forEach((off) => { laneHas[off] = true; });
  sw = { laneOff, laneHas, n, reach, terms };
  byShape.set(key, sw);
  return sw;
}

/* Does rolling `piece` in `dir` sweep any of its cubes through another
   piece's cubes on the way? For two boxes this can never happen without
   the landing itself clashing (a tipping box stays inside the columns of
   its before/after footprints, which boxes fill from the ground up), so
   callers only run this when an odd shape is on the board. With an
   overhang in play it matters: a cube rising or coming down past an
   overhang, or a piece tipping out from under one.

   Each cube turns about the pivot edge in the roll's own vertical
   plane; it's sampled at intermediate angles (the endpoints are the
   start pose and the landing, both checked elsewhere) and tested
   against every cube of every other piece in the same plane with a
   separating-axis test, shrunk by a hair so cubes merely touching edge
   to edge don't count. `ignore` is a piece the landing is allowed to
   hit — the Cabeza being crushed. */
export function rollSweepClashes(pieces, piece, dir, ignore = null) {
  const alongCols = dir === "E" || dir === "W";
  // Pivot position along the roll axis, in square units, and the turn's
  // sign: E/S tip toward increasing col/row (clockwise in the u/v plane
  // below), W/N toward decreasing.
  const pivot = dir === "E" ? piece.col + piece.w : dir === "W" ? piece.col : dir === "S" ? piece.row + piece.h : piece.row;
  const sign = dir === "E" || dir === "S" ? -1 : 1;
  const myLo = alongCols ? piece.row : piece.col;
  const myHi = myLo + (alongCols ? piece.h : piece.w) - 1;

  /* First a cheap look: is anything near enough to be in the way at all?
     Every moving cube stays within the piece's length along the roll of
     the pivot and below its height, so `reach` further down never exceeds
     this bound, and a piece it rules out the full test would rule out too.
     Most rolls (any box rolling with no odd shape beside it) end here,
     before a cube is looked at. */
  const bound = Math.hypot(alongCols ? piece.w : piece.h, piece.z || 1) + 1e-9;
  let near = false;
  for (const other of pieces) {
    if (other.id === piece.id || other === ignore || (Array.isArray(ignore) && ignore.includes(other))) continue;
    if (other.type === "cabeza" || (!piece.vox && !other.vox)) continue;
    const laneLo = alongCols ? other.row : other.col;
    const laneHi = laneLo + (alongCols ? other.h : other.w) - 1;
    if (laneHi < myLo || laneLo > myHi) continue;
    const uLo = alongCols ? other.col : other.row;
    const uHi = uLo + (alongCols ? other.w : other.h);
    if (uHi < pivot - bound - 1 || uLo > pivot + bound + 1) continue;
    near = true;
    break;
  }
  if (!near) return false;

  // The moving cubes (lane: the row for E/W, the column for N/S, each
  // cube travels in), worked out once per pose (sweepOf).
  const sw = sweepOf(piece, dir);
  const base = alongCols ? piece.row : piece.col;
  const laneHas = sw.laneHas;
  const reach = sw.reach;

  // Obstacle cubes of other pieces, grouped by lane, only in lanes a
  // moving cube uses and within reach of the pivot.
  const obstacles = new Map();
  for (const other of pieces) {
    if (other.id === piece.id || other === ignore || (Array.isArray(ignore) && ignore.includes(other))) continue;
    // Clearance (user rule): a Cabeza is lower than a cube, so every
    // swing passes over it; and a piece sheltered under an overhang or
    // in an opening only gets in the way if it reaches the underside.
    // And a piece one cube tall is risen over where it stands on the
    // roller's own side of the edge it tips over (the user's choice,
    // 2026-10-08: a Cruce tipping up onto its stem, a Flaco lying beside
    // the stem, couldn't stand up, its bar's end sweeping through the
    // Flaco). Beyond that edge, where the roller comes down, it's in the
    // way as ever (user: a Hombro came down onto a Cabeza through the
    // Turrito beside it, "it should have only been able to travel over
    // the Flaco"). A taller piece in the way, or anything on the landing,
    // still stops it.
    if (other.type === "cabeza") continue;
    const low = other.z <= 1;
    // Box against box can't clash mid-roll without the landing clashing
    // too (see above), so a box only needs checking against odd shapes.
    if (!piece.vox && !other.vox) continue;
    // Whole-piece reject before looking at cubes: it must share a lane
    // (row for E/W, column for N/S) with the roller and come within reach
    // of the pivot along the roll axis.
    const laneLo = alongCols ? other.row : other.col;
    const laneHi = laneLo + (alongCols ? other.h : other.w) - 1;
    if (laneHi < myLo || laneLo > myHi) continue;
    const uLo = alongCols ? other.col : other.row;
    const uHi = uLo + (alongCols ? other.w : other.h);
    if (uHi < pivot - reach - 1 || uLo > pivot + reach + 1) continue;
    // (The clearance test last: it walks the other piece's squares.)
    if (leavesClearance(piece, other)) continue;
    for (let y = 0; y < other.h; y++) {
      for (let x = 0; x < other.w; x++) {
        const lane = alongCols ? other.row + y : other.col + x;
        if (!laneHas[lane - base]) continue;
        const u = alongCols ? other.col + x : other.row + y;
        if (Math.abs(u + 0.5 - pivot) > reach + 1) continue;
        // (A one-cube piece's square on the roller's side: risen over.)
        if (low && (sign < 0 ? u < pivot : u >= pivot)) continue;
        const mask = maskAt(other, other.row + y, other.col + x);
        for (let l = 0; mask >> l; l++) {
          if (!((mask >> l) & 1)) continue;
          // (Flat: u, l, u, l, ... — no small array per cube.)
          let o = obstacles.get(lane);
          if (!o) obstacles.set(lane, (o = []));
          o.push(u, l);
        }
      }
    }
  }
  if (!obstacles.size) return false;

  const T = sw.terms;
  const n = sw.n;
  for (let k = 1; k < SWEEP_SAMPLES; k++) {
    for (let i = 0; i < n; i++) {
      const obs = obstacles.get(base + sw.laneOff[i]);
      if (!obs) continue;
      // The cube's four corners, turned about (pivot, 0).
      const o = ((k - 1) * n + i) * 12;
      const u0 = pivot + T[o] - T[o + 1], v0 = T[o + 2];
      const u1 = pivot + T[o + 3] - T[o + 4], v1 = T[o + 5];
      const u2 = pivot + T[o + 6] - T[o + 7], v2 = T[o + 8];
      const u3 = pivot + T[o + 9] - T[o + 10], v3 = T[o + 11];
      // The turned square's bounding box: most obstacles are nowhere
      // near it, and the full separating-axis test is only needed for
      // the ones this can't rule out.
      let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
      if (u0 < minU) minU = u0; if (u0 > maxU) maxU = u0; if (v0 < minV) minV = v0; if (v0 > maxV) maxV = v0;
      if (u1 < minU) minU = u1; if (u1 > maxU) maxU = u1; if (v1 < minV) minV = v1; if (v1 > maxV) maxV = v1;
      if (u2 < minU) minU = u2; if (u2 > maxU) maxU = u2; if (v2 < minV) minV = v2; if (v2 > maxV) maxV = v2;
      if (u3 < minU) minU = u3; if (u3 > maxU) maxU = u3; if (v3 < minV) minV = v3; if (v3 > maxV) maxV = v3;
      for (let j = 0; j < obs.length; j += 2) {
        const ou = obs[j], ol = obs[j + 1];
        if (maxU - SWEEP_EPS <= ou + SWEEP_EPS || ou + 1 - SWEEP_EPS <= minU + SWEEP_EPS) continue;
        if (maxV - SWEEP_EPS <= ol + SWEEP_EPS || ol + 1 - SWEEP_EPS <= minV + SWEEP_EPS) continue;
        if (turnedSquareHits(u0, v0, u1, v1, u2, v2, u3, v3, ou, ol)) return true;
      }
    }
  }
  return false;
}

/* squaresOverlap below for a roll's turned cube (no inset), with the
   corners passed one by one: the same arithmetic in the same order,
   without building arrays for every cube at every angle. */
function turnedSquareHits(u0, v0, u1, v1, u2, v2, u3, v3, ou, ol) {
  for (let a = 0; a < 4; a++) {
    const ax = a === 0 ? 1 : a === 1 ? 0 : a === 2 ? u1 - u0 : u3 - u0;
    const ay = a === 0 ? 0 : a === 1 ? 1 : a === 2 ? v1 - v0 : v3 - v0;
    let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity, d;
    d = u0 * ax + v0 * ay; if (d < aMin) aMin = d; if (d > aMax) aMax = d;
    d = u1 * ax + v1 * ay; if (d < aMin) aMin = d; if (d > aMax) aMax = d;
    d = u2 * ax + v2 * ay; if (d < aMin) aMin = d; if (d > aMax) aMax = d;
    d = u3 * ax + v3 * ay; if (d < aMin) aMin = d; if (d > aMax) aMax = d;
    d = (ou + 0) * ax + (ol + 0) * ay; if (d < bMin) bMin = d; if (d > bMax) bMax = d;
    d = (ou + 1) * ax + (ol + 0) * ay; if (d < bMin) bMin = d; if (d > bMax) bMax = d;
    d = (ou + 1) * ax + (ol + 1) * ay; if (d < bMin) bMin = d; if (d > bMax) bMax = d;
    d = (ou + 0) * ax + (ol + 1) * ay; if (d < bMin) bMin = d; if (d > bMax) bMax = d;
    const len = Math.hypot(ax, ay);
    if (aMax - SWEEP_EPS * len <= bMin + SWEEP_EPS * len || bMax - SWEEP_EPS * len <= aMin + SWEEP_EPS * len) return false;
  }
  return true;
}

// ---- pivoting (Cantilever Pivot LAW) ----

/* The one square a piece stands on, if it stands on exactly one — the
   cube it can pivot about. null for a piece with more ground contact
   (every box, and most poses of an odd shape). */
// (Each shape's planted cube, relative to its box, or null, worked out
// once: the same wherever the shape stands. The AI's turn listing asks
// this tens of thousands of times a turn; user: "Speed up the turn
// listing too".)
const plantedCache = new Map();
export function pivotCellOf(piece) {
  if (!piece.vox) return null;
  let rel = plantedCache.get(piece.vox);
  if (rel === undefined) {
    const cells = groundCellsOf({ ...piece, row: 0, col: 0 });
    rel = cells.length === 1 ? cells[0] : null;
    plantedCache.set(piece.vox, rel);
  }
  return rel ? { row: piece.row + rel[0], col: piece.col + rel[1] } : null;
}

/* The piece after a quarter turn about the vertical axis through its
   planted cube: "cw" or "ccw" as seen from above, looking down on the
   board with rows running down the screen (so cw takes an arm pointing
   east round to the south). Every cube keeps its level; the planted
   column turns in place. Returns the new bounding box and cubes.
   `quarters`: 2 for a half turn (Swing past the edge's, the long way
   round), the same quarter turn twice. */
// (A quarter turn's result for each shape and way round, relative to the
// box — offsets, size, turned shape — is the same wherever the shape
// stands: worked out once, in turnedPose, and placed.)
const pivotCache = { cw: new Map(), ccw: new Map() };
export function pivotPiece(piece, turn, quarters = 1) {
  if (quarters > 1) return pivotPiece(pivotPiece(piece, turn), turn, quarters - 1);
  const cache = pivotCache[turn];
  let t = cache && cache.get(piece.vox);
  if (!t) {
    t = turnedPose({ ...piece, row: 0, col: 0 }, turn);
    if (cache) cache.set(piece.vox, t);
  }
  return { ...piece, row: piece.row + t.row, col: piece.col + t.col, w: t.w, h: t.h, vox: t.vox };
}
function turnedPose(piece, turn) {
  const pc = pivotCellOf(piece);
  const cubes = parseVox(piece.vox).map(([x, y, l]) => {
    const dx = piece.col + x - pc.col;
    const dy = piece.row + y - pc.row;
    const [nx, ny] = turn === "cw" ? [-dy, dx] : [dy, -dx];
    return [pc.col + nx, pc.row + ny, l];
  });
  const col = Math.min(...cubes.map((c) => c[0]));
  const row = Math.min(...cubes.map((c) => c[1]));
  const w = Math.max(...cubes.map((c) => c[0])) - col + 1;
  const h = Math.max(...cubes.map((c) => c[1])) - row + 1;
  return { row, col, w, h, vox: voxKey(cubes.map(([c, r, l]) => [c - col, r - row, l])) };
}

/* Caught in a narrow Arco (user: "If a piece is captured or caught
   between a narrow arch, whether it's tall or short, it should not be
   allowed to rotate. If it is caught underneath a laying down wide arch,
   it should be allowed. This is a global rule."): a cube of the piece in
   the opening of an Arco Chico or an Arco Alto, standing or lying, any
   way up. The opening is what the arch's own box holds empty: the
   Chico's one square, the Alto's two in a line. Its legs hold whatever's
   in it, so it can't turn (legalPivots). The Arco Ancho's opening is two
   squares wide: a piece under it turns as it would anywhere. */
const NARROW_ARCOS = ["arcoChico", "arcoAlto"];
export function caughtInNarrowArch(pieces, piece) {
  for (const a of pieces) {
    if (a.id === piece.id || !a.vox || !NARROW_ARCOS.includes(a.type)) continue;
    const r0 = Math.max(a.row, piece.row), r1 = Math.min(a.row + a.h, piece.row + piece.h);
    const c0 = Math.max(a.col, piece.col), c1 = Math.min(a.col + a.w, piece.col + piece.w);
    if (r0 >= r1 || c0 >= c1) continue;
    let all = 0;
    for (let r = a.row; r < a.row + a.h; r++) for (let c = a.col; c < a.col + a.w; c++) all |= maskAt(a, r, c);
    if (!all) continue;
    const lo = 31 - Math.clz32(all & -all), hi = 31 - Math.clz32(all);
    const box = (2 ** (hi + 1) - 1) - (2 ** lo - 1); // (the arch's own levels, bottom to top)
    for (let r = r0; r < r1; r++) {
      for (let c = c0; c < c1; c++) if (maskAt(piece, r, c) & box & ~maskAt(a, r, c)) return true;
    }
  }
  return false;
}

/* Where a pivot's arm ends up: the bounding box of every square the
   piece covers other than its planted one. The move indicator for a
   pivot sits there — the square the player taps to swing the arm onto. */
export function pivotArmFootprint(piece) {
  const pc = pivotCellOf(piece);
  let r0 = Infinity, c0 = Infinity, r1 = -Infinity, c1 = -Infinity;
  for (let r = piece.row; r < piece.row + piece.h; r++) {
    for (let c = piece.col; c < piece.col + piece.w; c++) {
      if ((r === pc.row && c === pc.col) || !maskAt(piece, r, c)) continue;
      r0 = Math.min(r0, r); c0 = Math.min(c0, c); r1 = Math.max(r1, r); c1 = Math.max(c1, c);
    }
  }
  return { row: r0, col: c0, w: c1 - c0 + 1, h: r1 - r0 + 1 };
}

/* Where a pivot's arm is drawn and grabbed: the middle of its squares,
   or, when that lands on the planted cube (an arm reaching out both ways
   alike: the Cruce on its stem, user: "the head of an arrow indicating a
   turn" and no curve, the arrow had no radius), the middle of the
   farthest arm square instead. A point in board units: { row, col }, a
   square's centre at +0.5. */
export function pivotArmPoint(piece) {
  const pc = pivotCellOf(piece);
  const arm = pivotArmFootprint(piece);
  const pr = pc.row + 0.5, pcc = pc.col + 0.5;
  const r = arm.row + arm.h / 2, c = arm.col + arm.w / 2;
  if (Math.hypot(r - pr, c - pcc) >= 0.45) return { row: r, col: c };
  let best = null, bd = -1;
  for (let rr = piece.row; rr < piece.row + piece.h; rr++) {
    for (let cc = piece.col; cc < piece.col + piece.w; cc++) {
      if ((rr === pc.row && cc === pc.col) || !maskAt(piece, rr, cc)) continue;
      const d = Math.hypot(rr + 0.5 - pr, cc + 0.5 - pcc);
      if (d > bd + 1e-9) { bd = d; best = { row: rr + 0.5, col: cc + 0.5 }; }
    }
  }
  return best || { row: r, col: c };
}

/* Does the pivot's swinging arm pass through another piece's cube on
   its way round? Each cube off the pivot column sweeps a quarter circle
   at its own level; it's sampled at intermediate angles (the start and
   end poses are checked elsewhere) against every other piece's cube at
   that same level, with the same separating-axis test the roll sweep
   uses — here in the board's plane (u = column, v = row). A one-square
   arm sweeps its destination square and the diagonal square between
   the two headings. Swinging over the board's edge is fine: it's air.

   Both cubes are measured at their drawn size (PIECE_SCALE of a square,
   centred in it), not as whole squares (user: a Rayo standing on one
   cube couldn't swing its arm west, with nothing in the way). A whole
   square's far corner swings out to 1.58 squares from the planted
   cube's centre, nicking the square two along by 0.08 — a piece
   standing there blocked the turn though nothing visibly touched. At
   drawn size the corner reaches 1.50 and the next cube starts at 1.57:
   what's blocked is exactly what you'd see collide. */
const DRAWN_INSET = (1 - PIECE_SCALE) / 2;
// The sampled angles' cosines and sines, for each way round (sign).
const PIVOT_TRIG = { 1: [], [-1]: [] };
for (const sg of [1, -1]) {
  for (let k = 1; k < SWEEP_SAMPLES; k++) {
    const phi = (sg * (Math.PI / 2) * k) / SWEEP_SAMPLES;
    PIVOT_TRIG[sg].push([Math.cos(phi), Math.sin(phi)]);
  }
}
// (Each shape's arm — its cubes but the planted one's, relative to its box
// — and the arm's reach from the planted cube, worked out once. Squares
// and half squares add and subtract exactly, so the reach is the very
// number measured from the board's squares.)
const armCache = new Map();
export function pivotSweepClashes(pieces, piece, turn) {
  const pc = pivotCellOf(piece);
  const cu = pc.col + 0.5;
  const cv = pc.row + 0.5;
  let shape = armCache.get(piece.vox);
  if (!shape) {
    const x0 = pc.col - piece.col, y0 = pc.row - piece.row;
    const rel = parseVox(piece.vox).filter(([x, y]) => x !== x0 || y !== y0);
    shape = { rel, reach: rel.length ? Math.max(...rel.map(([x, y]) => Math.hypot(x - x0, y - y0))) + 1 : 0 };
    armCache.set(piece.vox, shape);
  }
  const arm = shape.rel;
  if (!arm.length) return false;
  const reach = shape.reach;
  const sign = turn === "cw" ? 1 : -1;
  const trig = PIVOT_TRIG[sign];
  for (const other of pieces) {
    if (other.id === piece.id || other.type === "cabeza") continue; // lower than a cube: swung over
    if (other.row > cv + reach || other.row + other.h < cv - reach) continue;
    if (other.col > cu + reach || other.col + other.w < cu - reach) continue;
    for (let r = other.row; r < other.row + other.h; r++) {
      for (let c = other.col; c < other.col + other.w; c++) {
        const mask = maskAt(other, r, c);
        if (!mask) continue;
        for (const [x, y, l] of arm) {
          if (!((mask >> l) & 1)) continue;
          const ac = piece.col + x, ar = piece.row + y;
          // The arm cube at its drawn size, its corners as offsets from
          // the planted cube's centre.
          const a0 = ac + DRAWN_INSET, a1 = ac + 1 - DRAWN_INSET, b0 = ar + DRAWN_INSET, b1 = ar + 1 - DRAWN_INSET;
          const du0 = a0 - cu, du1 = a1 - cu, dv0 = b0 - cv, dv1 = b1 - cv;
          for (let k = 0; k < trig.length; k++) {
            const cs = trig[k][0];
            const sn = trig[k][1];
            // Rows run down the screen, so this turns (u, v) clockwise
            // as seen from above for a positive angle. Corners in the
            // order (a0, b0), (a1, b0), (a1, b1), (a0, b1).
            const u0 = cu + du0 * cs - dv0 * sn, v0 = cv + du0 * sn + dv0 * cs;
            const u1 = cu + du1 * cs - dv0 * sn, v1 = cv + du1 * sn + dv0 * cs;
            const u2 = cu + du1 * cs - dv1 * sn, v2 = cv + du1 * sn + dv1 * cs;
            const u3 = cu + du0 * cs - dv1 * sn, v3 = cv + du0 * sn + dv1 * cs;
            if (turnedSquareHitsInset(u0, v0, u1, v1, u2, v2, u3, v3, c, r, DRAWN_INSET)) return true;
          }
        }
      }
    }
  }
  return false;
}

/* squaresOverlap below for a pivot's turned cube (drawn in by `inset`),
   with the corners passed one by one: the same arithmetic in the same
   order, without building arrays at every angle. */
function turnedSquareHitsInset(u0, v0, u1, v1, u2, v2, u3, v3, ou, ol, inset) {
  const lo = inset, hi = 1 - inset;
  const bx0 = ou + lo, bx1 = ou + hi, by0 = ol + lo, by1 = ol + hi;
  for (let a = 0; a < 4; a++) {
    const ax = a === 0 ? 1 : a === 1 ? 0 : a === 2 ? u1 - u0 : u3 - u0;
    const ay = a === 0 ? 0 : a === 1 ? 1 : a === 2 ? v1 - v0 : v3 - v0;
    let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity, d;
    d = u0 * ax + v0 * ay; if (d < aMin) aMin = d; if (d > aMax) aMax = d;
    d = u1 * ax + v1 * ay; if (d < aMin) aMin = d; if (d > aMax) aMax = d;
    d = u2 * ax + v2 * ay; if (d < aMin) aMin = d; if (d > aMax) aMax = d;
    d = u3 * ax + v3 * ay; if (d < aMin) aMin = d; if (d > aMax) aMax = d;
    d = bx0 * ax + by0 * ay; if (d < bMin) bMin = d; if (d > bMax) bMax = d;
    d = bx1 * ax + by0 * ay; if (d < bMin) bMin = d; if (d > bMax) bMax = d;
    d = bx1 * ax + by1 * ay; if (d < bMin) bMin = d; if (d > bMax) bMax = d;
    d = bx0 * ax + by1 * ay; if (d < bMin) bMin = d; if (d > bMax) bMax = d;
    const len = Math.hypot(ax, ay);
    if (aMax - SWEEP_EPS * len <= bMin + SWEEP_EPS * len || bMax - SWEEP_EPS * len <= aMin + SWEEP_EPS * len) return false;
  }
  return true;
}

/* Whether `other` sits wholly beneath `piece` without reaching its
   underside anywhere: every square `other` stands on is roofed by one of
   `piece`'s cubes, and `other`'s top stops below that roof. Such a piece
   never blocks `piece`'s roll, however the swing would geometrically
   pass (a Turrito in an Arco Alto's two-tall opening). One that fills
   the gap up to the underside (a Turrito under a Codo's arm, a standing
   1x2 in the Alto) does, on the moves that swing into it. */
function leavesClearance(piece, other) {
  for (let r = other.row; r < other.row + other.h; r++) {
    for (let c = other.col; c < other.col + other.w; c++) {
      const own = maskAt(other, r, c);
      if (!own) continue;
      const roof = maskAt(piece, r, c);
      if (!roof) return false; // not under the piece here
      const top = 32 - Math.clz32(own); // levels other fills: 0 .. top-1
      const underside = 31 - Math.clz32(roof & -roof); // lowest level of the roof
      if (top >= underside) return false; // reaches the underside (or worse)
    }
  }
  return true;
}

/* Separating-axis test between a turned square (its 4 corners) and
   the axis-aligned unit square [ou, ou+1] x [ol, ol+1] (drawn in by
   `inset` on every side), both shrunk by SWEEP_EPS so shared edges
   don't count as overlap. */
function squaresOverlap(corners, ou, ol, inset = 0) {
  const axes = [
    [1, 0],
    [0, 1],
    [corners[1][0] - corners[0][0], corners[1][1] - corners[0][1]],
    [corners[3][0] - corners[0][0], corners[3][1] - corners[0][1]],
  ];
  const lo = inset, hi = 1 - inset;
  const box = [[ou + lo, ol + lo], [ou + hi, ol + lo], [ou + hi, ol + hi], [ou + lo, ol + hi]];
  for (const [ax, ay] of axes) {
    let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity;
    for (const [px, py] of corners) { const d = px * ax + py * ay; if (d < aMin) aMin = d; if (d > aMax) aMax = d; }
    for (const [px, py] of box) { const d = px * ax + py * ay; if (d < bMin) bMin = d; if (d > bMax) bMax = d; }
    const len = Math.hypot(ax, ay);
    if (aMax - SWEEP_EPS * len <= bMin + SWEEP_EPS * len || bMax - SWEEP_EPS * len <= aMin + SWEEP_EPS * len) return false;
  }
  return true;
}

/* Whether any piece in play has an odd shape — the switch for the extra
   (costlier) roll-sweep check above. A game of box pieces never pays
   for it. */
export function anyOddShape(pieces) {
  for (const p of pieces) if (p.vox) return true;
  return false;
}

/* How many cubes a piece is made of — "bigger" for the Shoving law. A
   Cabeza counts as one. */
export function cubeCount(piece) {
  return piece.vox ? parseVox(piece.vox).length : piece.w * piece.h * piece.z;
}

/* How many squares a piece stands on: the cubes on its lowest level (a
   box, its footprint). What a landing sounds like follows this face (a
   1x3 on its side lands lower than on end; themes/wood-sfx.js). */
export function contactArea(piece) {
  return piece.vox ? parseVox(piece.vox).filter(([, , l]) => l === 0).length : piece.w * piece.h;
}

/* How far a piece's middle drops as it rolls over an edge, in cubes: it
   rises to half the diagonal of its end (the height it stood, the height
   it comes to lie, which is how far it reached the way it rolled) and
   falls to half its new height. A cube 0.21; a 1x1x2 tipped off its end
   0.62, stood up onto it 0.12; the 2x2x2 0.41. How hard the Monolith's
   stones land follows it (themes/lab/monolith-sounds.js). */
export function rollDrop(before, after) {
  const z0 = before.z || 1, z1 = after.z || 1;
  return (Math.hypot(z0, z1) - z1) / 2;
}

/* Every distinct way a cube-built piece can be turned: its cubes in all
   24 turns a solid has (turned over too, but never reflected: no piece
   becomes its mirror image), each set back against the corner, the same
   pose found twice kept once. [{ w, h, z, vox, ground }], vox canonical
   (voxKey), `ground` how many cubes it stands on. In first-found order. */
const quarterUp = ([x, y, l]) => [-y, x, l]; // a quarter turn about the vertical
const quarterAcross = ([x, y, l]) => [x, -l, y]; // tipped over toward a row
const quarterAlong = ([x, y, l]) => [l, y, -x]; // tipped over toward a column
function settled(cubes) {
  const mx = Math.min(...cubes.map((c) => c[0])), my = Math.min(...cubes.map((c) => c[1])), ml = Math.min(...cubes.map((c) => c[2]));
  return cubes.map(([x, y, l]) => [x - mx, y - my, l - ml]);
}
function poseFromCubes(cubes) {
  const c = settled(cubes);
  return {
    w: Math.max(...c.map((q) => q[0])) + 1, h: Math.max(...c.map((q) => q[1])) + 1, z: Math.max(...c.map((q) => q[2])) + 1,
    vox: voxKey(c), ground: c.filter((q) => q[2] === 0).length,
  };
}
export function allPosesOf(vox) {
  const out = new Map();
  const queue = [parseVox(vox).map((c) => c.slice())];
  while (queue.length) {
    const cubes = queue.shift();
    const pose = poseFromCubes(cubes);
    if (out.has(pose.vox)) continue;
    out.set(pose.vox, pose);
    queue.push(cubes.map(quarterUp), cubes.map(quarterAcross), cubes.map(quarterAlong));
  }
  return [...out.values()];
}
// A pose given a quarter turn about the vertical, where it stands.
export function quarterTurnedPose(vox) {
  return poseFromCubes(parseVox(vox).map(quarterUp));
}

/* The same shape turned 180° about the vertical axis (x -> w-1-x,
   y -> h-1-y, levels unchanged) — how Light's copy of a piece mirrors
   Dark's in a rotationally symmetric opening (see generateAnomalySetup
   in themes/futuris.js, which mirrors positions the same way). */
export function mirrorVox(piece) {
  return voxKey(parseVox(piece.vox).map(([x, y, l]) => [piece.w - 1 - x, piece.h - 1 - y, l]));
}

/* Odd shapes pressed together where they interlock (user, of two Arcos
   lying side by side, one roof fighting the other: "Press them together
   ... Each piece slides about a tenth of a square toward the other, so
   each leg sits exactly in the other's gap"). Every piece is drawn at
   PIECE_SCALE about its own box's middle, so a cube at the edge of a wide
   shape is drawn shifted in toward that middle: an Arco's leg leans into
   its own opening. Where another piece's cube stands in that opening,
   shifted toward its own middle the other way, the two overlap (two Arco
   Chicos by a fifth of a square) and their faces fight. Each overlap is
   split between the two pieces, along the way it's smaller, so the cubes
   just touch: two Arco Chicos slide 0.093 toward each other, each leg
   into the middle of the other's opening. Box pieces take part as their
   cubes (a box in an Arco Ancho's opening, beside a leg, overlaps it).
   A drawing offset only, piece id -> { x, z } in world units (x along
   the columns, z along the rows), for the pieces that move: the squares
   are still the rules'. */
const PRESS_MAX = 0.3;
export function pressOffsets(pieces) {
  const S = PIECE_SCALE, Q = SQUARE_SIZE;
  const cubes = [], bySquare = new Map();
  pieces.forEach((p, i) => {
    if (!p || p.type === "cabeza" || !(p.w > 0 && p.h > 0 && p.z > 0)) return;
    let list = p.vox ? parseVox(p.vox) : null;
    if (!list) {
      list = [];
      for (let x = 0; x < p.w; x++) for (let y = 0; y < p.h; y++) for (let l = 0; l < p.z; l++) list.push([x, y, l]);
    }
    const mu = (p.col + p.w / 2) * Q, mv = (p.row + p.h / 2) * Q;
    for (const [x, y, l] of list) {
      const c = { i, col: p.col + x, row: p.row + y, l, u: mu + (x + 0.5 - p.w / 2) * S, v: mv + (y + 0.5 - p.h / 2) * S };
      cubes.push(c);
      const k = `${c.col},${c.row},${l}`;
      if (bySquare.has(k)) bySquare.get(k).push(c); else bySquare.set(k, [c]);
    }
  });
  // Each pair of other pieces' cubes on the same level, in squares side
  // by side or corner to corner, once.
  const pairs = [];
  for (const a of cubes) {
    for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) {
      const near = bySquare.get(`${a.col + dc},${a.row + dr},${a.l}`);
      if (near) for (const b of near) if (b.i > a.i) pairs.push([a, b]);
    }
  }
  const off = pieces.map(() => ({ x: 0, z: 0 }));
  for (let pass = 0; pass < 6; pass++) {
    let moved = false;
    for (const [a, b] of pairs) {
      const A = off[a.i], B = off[b.i];
      const du = a.u + A.x - (b.u + B.x), dv = a.v + A.z - (b.v + B.z);
      const ou = S - Math.abs(du), ov = S - Math.abs(dv);
      if (ou <= 1e-6 || ov <= 1e-6) continue;
      if (ou <= ov) {
        const sg = Math.sign(du) || Math.sign(a.col - b.col) || 1;
        A.x += (sg * ou) / 2; B.x -= (sg * ou) / 2;
      } else {
        const sg = Math.sign(dv) || Math.sign(a.row - b.row) || 1;
        A.z += (sg * ov) / 2; B.z -= (sg * ov) / 2;
      }
      moved = true;
    }
    if (!moved) break;
  }
  const out = new Map();
  const cap = (v) => Math.max(-PRESS_MAX, Math.min(PRESS_MAX, v));
  pieces.forEach((p, i) => {
    const o = off[i];
    if (p && (Math.abs(o.x) > 1e-6 || Math.abs(o.z) > 1e-6)) out.set(p.id, { x: cap(o.x), z: cap(o.z) });
  });
  return out;
}
