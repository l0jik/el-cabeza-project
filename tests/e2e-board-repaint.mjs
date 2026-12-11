/* A board made another size once a world's up (a replay of a game on
   another board, a size picked at a gate, the Singularity) has its top
   painted again at that size wherever the painting holds anything square
   by square: Cromo's engraved grid, Lluvia's road paint, Futuris's goal
   rows. The chassis's resizeBoardPlate does it for a theme with
   boardTextureFollowsSize; Cromo lacked it (user, of a 12 x 12 game, the
   thin lines ringed in pink: "additional lines onto the surface of the
   board, some like white lines ... they're offset from the actual grid
   ... It's as if you combined the two boards somehow at some point").

   - Each world opens at 10 x 10, then plays back a game on a 12 x 14
     board (not square, so a mix-up of the two sides shows too): the
     board's that size, its top painted again (a new texture).
   - Cromo and Lluvia: along the middle of a row and of a column, the
     painting's lines (Cromo's grooves, on the rougher matte map;
     Lluvia's road paint) are as many as the board's grid lines, and
     each sits on one, within a few pixels; the old 10 x 10 painting,
     stretched over the new board, doesn't (the second grid the user
     saw), so the check can tell the two apart.

   node tests/e2e-board-repaint.mjs */
import { chromium } from "playwright";
import { encodeReplay, decodeReplay, checkReplay, VANILLA_LAWS } from "../engine/replay.js";
import { initialPiecesFor, legalMovesFor, sameState } from "../engine/rules.js";
import { setBoardDimensions, moveCost, SQUARE_SIZE } from "../engine/constants.js";

const ROWS = 12, COLS = 14;

/* A real game on that board to play back: one of dark's pieces moved two
   steps, made here from the engine so it always fits its rules. */
function replayCode() {
  setBoardDimensions(ROWS, COLS);
  const start = initialPiecesFor(ROWS, COLS);
  try {
    for (const piece of start.filter((p) => p.owner === "dark")) {
      const m = legalMovesFor(start, piece);
      for (const d1 of Object.keys(m)) {
        if (moveCost(m[d1]) !== 1) continue;
        const b1 = start.map((p) => (p.id === piece.id ? m[d1].candidate : p));
        const m2 = legalMovesFor(b1, b1.find((p) => p.id === piece.id), 1);
        for (const d2 of Object.keys(m2)) {
          if (moveCost(m2[d2]) !== 1 || sameState(m2[d2].candidate, piece)) continue;
          const code = encodeReplay({ rows: ROWS, cols: COLS, laws: { ...VANILLA_LAWS }, holes: [], missing: [], start, opener: "dark", turns: [[{ pieceId: piece.id, dir: d1 }, { pieceId: piece.id, dir: d2 }]], winner: null });
          const back = decodeReplay(`Replay code: ${code}`);
          const res = back && checkReplay(back);
          if (res && res.ok) return code;
        }
      }
    }
  } finally { setBoardDimensions(10, 10); }
  return null;
}

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--allow-file-access-from-files", "--enable-unsafe-swiftshader", "--use-gl=swiftshader"] });
let fails = 0, checks = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; console.log(`  ${ok ? "ok  " : "FAIL"} ${name}${!ok && detail ? " — " + detail : ""}`); };
const poll = async (fn, ms = 20000, step = 200) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn().catch(() => null);
    if (v) return v;
    if (Date.now() > end) return null;
    await new Promise((r) => setTimeout(r, step));
  }
};

/* The board's top as painted now, kept on the page (window.__repaint) so
   the painting from before a resize can be measured against the board
   after it. */
const topNow = (page, key) => page.evaluate((key) => {
  const t = window.__EC_TEST_THREE__ && window.__EC_TEST_THREE__();
  const slab = t && t.boardGroup && t.boardGroup.getObjectByName("ec-slab");
  const top = slab && Array.isArray(slab.material) ? slab.material[2] : null;
  if (!top || !top.map || !top.map.image) return null;
  window.__repaint = window.__repaint || {};
  window.__repaint[key] = { map: top.map.image, rough: top.roughnessMap ? top.roughnessMap.image : null };
  return { uuid: top.map.uuid, w: slab.geometry.parameters.width, d: slab.geometry.parameters.depth };
}, key);

/* The lines in a painting along the middle of a row (the grid's lines
   across) and of a column (its lines down), against where the board's
   grid lines are: a line, a run of pixels brighter than `thr` (channel
   R). */
const linesIn = (page, key, which, thr, board) => page.evaluate(({ key, which, thr, board }) => {
  const canvas = window.__repaint && window.__repaint[key] && window.__repaint[key][which];
  if (!canvas) return null;
  const { rows, cols, S, w, d } = board;
  const W = canvas.width, H = canvas.height, g = canvas.getContext("2d");
  const runsOf = (vals) => {
    const runs = [];
    let s = -1;
    vals.forEach((v, i) => {
      if (v > thr) { if (s < 0) s = i; }
      else if (s >= 0) { runs.push((s + i - 1) / 2); s = -1; }
    });
    if (s >= 0) runs.push((s + vals.length - 1) / 2);
    return runs;
  };
  const measure = (n, along, span, px) => {
    // A row's (or column's) middle near the board's: half a square off a line.
    const mid = -n.other * S / 2 + (Math.floor(n.other / 2) - 0.5) * S;
    const at = Math.round(((mid + n.otherSpan / 2) / n.otherSpan) * n.otherPx);
    const data = along === "x" ? g.getImageData(0, at, W, 1).data : g.getImageData(at, 0, 1, H).data;
    const vals = [];
    for (let i = 0; i < data.length; i += 4) vals.push(data[i]);
    const runs = runsOf(vals);
    const want = [];
    for (let c = 0; c <= n.count; c++) want.push(((-n.count * S / 2 + c * S + span / 2) / span) * px);
    const off = want.map((x) => Math.min(...runs.map((r) => Math.abs(r - x))));
    return { lines: runs.length, want: want.length, worst: +Math.max(...off).toFixed(1) };
  };
  return {
    across: measure({ count: cols, other: rows, otherSpan: d, otherPx: H }, "x", w, W),
    down: measure({ count: rows, other: cols, otherSpan: w, otherPx: W }, "y", d, H),
  };
}, { key, which, thr, board });

const WORLDS = [
  // Cromo's grooves on its roughness map: matte (215) in the polished
  // stone (36 to 87).
  { world: "cromo", lines: { which: "rough", thr: 150, what: "the engraved grid" } },
  // Lluvia's road paint on its colour map: 100 and up where the paint is,
  // the asphalt and the drops' rings 91 at most.
  { world: "lluvia", opening: '[data-testid="lluvia-straight-to-board"]', lines: { which: "map", thr: 95, what: "the road paint" } },
  // Futuris's goal rows' wash: too faint to measure; painted again is it.
  { world: "futuris" },
];

const code = replayCode();
check(`a ${ROWS} x ${COLS} game to play back, made from the engine`, !!code);

for (const { world, opening, lines } of WORLDS) {
  if (!code) break;
  console.log(`${world}:`);
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 } });
  await ctx.addInitScript(() => { window.__EC_TEST_HOOKS__ = true; });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`file:///home/user/el-cabeza-project/dist/el-cabeza-${world}.html`);
  if (opening) { await page.locator(opening).click({ timeout: 60000 }); }
  const before = await poll(() => topNow(page, "before"), 60000, 300);
  check("open at 10 x 10, its top painted", !!before);
  if (!before) { await ctx.close(); continue; }
  const started = await poll(() => page.evaluate((c) => window.__EC_TEST_REPLAY__ && window.__EC_TEST_REPLAY__(c, 1), code), 20000, 500);
  const board = await poll(() => page.evaluate(({ r, c }) => { const b = window.__EC_TEST_BOARD__; return b && b.rows === r && b.cols === c ? b : null; }, { r: ROWS, c: COLS }), 20000, 200);
  check(`the ${ROWS} x ${COLS} game played back: the board that size`, !!started && !!board, JSON.stringify({ started, board: await page.evaluate(() => window.__EC_TEST_BOARD__) }));
  await page.waitForTimeout(500);
  const after = await topNow(page, "after");
  check("its top painted again for it", !!after && after.uuid !== before.uuid, JSON.stringify({ before: before.uuid, after: after && after.uuid }));
  if (lines && after) {
    const dims = { rows: ROWS, cols: COLS, S: SQUARE_SIZE, w: after.w, d: after.d };
    const now = await linesIn(page, "after", lines.which, lines.thr, dims);
    const fits = (m) => !!m && m.lines === m.want && m.worst <= 4;
    check(`${lines.what} on the board's own grid lines: ${now && now.across.lines} across and ${now && now.down.lines} down, for ${COLS + 1} and ${ROWS + 1} (${JSON.stringify(now)})`, !!now && fits(now.across) && fits(now.down));
    const old = await linesIn(page, "before", lines.which, lines.thr, dims);
    check(`...the 10 x 10 one stretched over it would be off them, a second grid (${JSON.stringify(old)})`, !!old && !(fits(old.across) && fits(old.down)));
  }
  check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}

await browser.close();
console.log(`\n${checks - fails}/${checks} passed`);
process.exit(fails ? 1 : 0);
