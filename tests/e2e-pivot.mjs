/* Cantilever Pivot LAW in the real game (Futuris): a Codo balanced on one
   cube turns a quarter turn about it for one point (engine: legalPivots
   in rules.js, pivotPiece / pivotSweepClashes in shapes.js; chassis:
   the spin animation in animateStep and nextStateAfterDir for undo).
   The law is switched on at boot through window.__EC_LAWS__, positions
   are placed and moves played through the test-only hooks
   (window.__EC_TEST_HOOKS__).

   1. The arm's swing is blocked by a 2-tall piece on the diagonal it
      sweeps (clockwise), and free the other way (counter-clockwise),
      where it swings over an enemy Cabeza that stays sheltered. Only
      the free way gets a curved arrow, and tapping it plays the pivot.
   1b. Pivoting back refunds the point (a move that recreates an earlier
      position this turn rewinds the turn — chassis commit's trail).
   1c. A swipe across the arm pivots it the way the swipe goes.
   2. Undo move turns it back.
   3. Two quarter turns the same way make a half turn in one turn, and
      the move log records both.
   4. An AI opponent plays a turn with the law on and a balanced Codo.
   5. Rolling a piece out and back also costs nothing.
   6. Swing past the edge (user: "make it a toggleable rules option. Off
      by default"): on the top row with its arm east, the way round to the
      north would leave the arm off the board; with the option on, that
      way is a half turn the long way round instead (its arrow goes half
      round, out over the edge), tapped it swings out past the edge and
      stops with its arm west, for 2 points (the turn), logged as
      pivot-ccw2, and Undo move takes it back; with the option off there's
      no way round to the north at all.
   7. Stop past the edge, the setting's third choice (user's checklist,
      2026-12-10): the same Codo's way round to the north is a plain
      quarter turn (no half turn of its own), and tapped its arm stops out
      past the edge, for 1 point; Undo move takes it back. Played out, the
      turn ends with it out there (logged as pivot-ccw), and a next turn
      slides it along the edge, still hanging out. */
import { chromium } from "playwright";
import { openDockPanel } from "./dock-helpers.mjs";

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--allow-file-access-from-files"] });
let failures = 0;
const check = (l, c, d) => { if (!c) failures++; console.log(`  ${c ? "ok  " : "FAIL"} ${l}${!c && d ? " — " + d : ""}`); };
const FILE = "file:///home/user/el-cabeza-project/dist/el-cabeza-futuris.html";

// Balanced on the cube at row 4, col 4; its arm is held up over (4,5).
const BALANCED = { id: "dark-codo", type: "codo", owner: "dark", row: 4, col: 4, w: 2, h: 1, z: 2, vox: "0,0,0;0,0,1;1,0,1" };
const position = [
  { id: "dark-cabeza", type: "cabeza", owner: "dark", row: 0, col: 4, w: 1, h: 1, z: 1 },
  BALANCED,
  // 2-tall, on the square the clockwise swing (east -> south) sweeps.
  { id: "light-turrito", type: "turrito", owner: "light", row: 5, col: 5, w: 1, h: 1, z: 2 },
  { id: "light-cabeza", type: "cabeza", owner: "light", row: 9, col: 5, w: 1, h: 1, z: 1 },
  // Under where the counter-clockwise swing (east -> north) ends.
  { id: "light-cabeza-1", type: "cabeza", owner: "light", row: 3, col: 4, w: 1, h: 1, z: 1 },
];

async function openPage(laws = { cantileverPivot: true }) {
  const page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/ERR_CERT|ERR_CONNECTION/.test(m.text())) errs.push(m.text()); });
  await page.addInitScript((laws) => { window.__EC_TEST_HOOKS__ = true; window.__EC_LAWS__ = laws; }, laws);
  await page.goto(FILE);
  await page.waitForTimeout(1500);
  return { page, errs };
}
const statusText = (page) => page.evaluate(() => {
  const s = [...document.querySelectorAll("span")].find((el) => /to move|left$/i.test(el.textContent || ""));
  return s ? s.textContent : "";
});
const codoOf = async (page) => (await page.evaluate(() => window.__EC_TEST_PIECES__)).find((p) => p.id === "dark-codo");
const same = (a, b) => a && a.row === b.row && a.col === b.col && a.w === b.w && a.h === b.h && a.vox === b.vox;

{
  const { page, errs } = await openPage();
  await page.evaluate((ps) => window.__EC_TEST_SET_PIECES__(ps), position);
  await page.waitForTimeout(300);
  await openDockPanel(page);
  await page.locator("button", { hasText: /Begin Game|Try a Demo Game/ }).click();
  await page.waitForTimeout(1200);

  // ---- 1. blocked one way, free the other ----
  await page.evaluate(() => window.__EC_TEST_MOVE__("dark-codo", "pivot-cw"));
  await page.waitForTimeout(900);
  check("clockwise is blocked: the arm would sweep through the 2-tall Turrito", same(await codoOf(page), BALANCED), JSON.stringify(await codoOf(page)));

  // Played the way a player does it: tap the Codo, then tap its
  // curved arrow. Only the unblocked way round gets an arrow.
  // Tap the planted column's lower cube: the Codo's bounding-box centre
  // is the inner corner of its L, where a tap can slip through the notch.
  // The camera eases into the player's view after Begin Game, so if it's
  // still moving, re-measure and tap again until the arrow appears.
  let arrows = { cw: null, ccw: null };
  for (let attempt = 0; attempt < 4 && !arrows.ccw; attempt++) {
    const codoPos = await page.evaluate(() => window.__EC_TEST_CUBE_POS__(4, 4, 0));
    await page.mouse.click(codoPos.x, codoPos.y);
    await page.waitForTimeout(900);
    arrows = await page.evaluate(() => ({ cw: window.__EC_TEST_PIVOT_ARROW_POS__("pivot-cw"), ccw: window.__EC_TEST_PIVOT_ARROW_POS__("pivot-ccw") }));
  }
  check("selecting the balanced Codo shows a curved arrow only for the way it can turn", !arrows.cw && !!arrows.ccw, JSON.stringify(arrows));
  const pivotMark = (await page.evaluate(() => window.__EC_TEST_MARKERS__())).find((b) => b.dir === "pivot-ccw");
  check("the pivot arrow is one of the move markers, no cost badge on it (gone, user)", !!pivotMark && pivotMark.sprites === 0, JSON.stringify(pivotMark));
  await page.screenshot({ path: "/tmp/e2e-pivot-arrow.png" });
  if (arrows.ccw) await page.mouse.click(arrows.ccw.x, arrows.ccw.y);
  await page.waitForTimeout(400);
  await page.screenshot({ path: "/tmp/e2e-pivot-mid.png" });
  await page.waitForTimeout(1000);
  const quarter = await codoOf(page);
  check("counter-clockwise turns it a quarter turn: arm now held over the square to the north",
    same(quarter, { row: 3, col: 4, w: 1, h: 2, vox: "0,0,1;0,1,0;0,1,1" }), JSON.stringify(quarter));
  const ps = await page.evaluate(() => window.__EC_TEST_PIECES__);
  check("the enemy Cabeza under the arm is sheltered, not crushed", ps.some((p) => p.id === "light-cabeza-1" && p.row === 3 && p.col === 4));
  await page.screenshot({ path: "/tmp/e2e-pivot-quarter.png" });

  // ---- 1b. turning back costs nothing: the turn rewinds ----
  await page.evaluate(() => window.__EC_TEST_MOVE__("dark-codo", "pivot-cw"));
  await page.waitForTimeout(1400);
  check("pivoting back puts it where it started", same(await codoOf(page), BALANCED), JSON.stringify(await codoOf(page)));
  check("...and refunds the point: the Codo stays selected with both rolls left, nothing logged, no turn in progress",
    /2 rolls left/i.test(await statusText(page)) && (await page.evaluate(() => (window.__EC_TEST_LOG__ || []).length)) === 0 &&
      (await page.locator("button", { hasText: /^Undo move$/ }).count()) === 0,
    await statusText(page));

  // ---- 1c. the swipe: across the arm, the way it should turn ----
  // Start on the Codo and swipe toward where the counter-clockwise arrow
  // curves (its midpoint is across the arm, on that side).
  // (Still selected after the refund, so its arrows are up.)
  // Start the swipe on the arm itself (grab the arm and swing it).
  const start = await page.evaluate(() => window.__EC_TEST_CUBE_POS__(4, 5, 1));
  const target = await page.evaluate(() => window.__EC_TEST_PIVOT_ARROW_POS__("pivot-ccw"));
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(start.x + ((target.x - start.x) * 1.4 * i) / 8, start.y + ((target.y - start.y) * 1.4 * i) / 8);
    await page.waitForTimeout(30);
  }
  await page.mouse.up();
  await page.waitForTimeout(1500);
  check("swiping across the arm pivots it that way round",
    same(await codoOf(page), { row: 3, col: 4, w: 1, h: 2, vox: "0,0,1;0,1,0;0,1,1" }), JSON.stringify(await codoOf(page)));

  // ---- 2. undo ----
  // Undo move lives in the menu dock, which folds away during play.
  await openDockPanel(page);
  await page.locator("button", { hasText: /^Undo move$/ }).click();
  await page.waitForTimeout(1600);
  check("Undo move turns it back to where it started", same(await codoOf(page), BALANCED), JSON.stringify(await codoOf(page)));

  // ---- 3. a half turn: two quarter turns in one turn ----
  await page.evaluate(() => window.__EC_TEST_MOVE__("dark-codo", "pivot-ccw"));
  await page.waitForTimeout(1400);
  await page.evaluate(() => window.__EC_TEST_MOVE__("dark-codo", "pivot-ccw"));
  await page.waitForTimeout(1600);
  const half = await codoOf(page);
  check("two counter-clockwise quarter turns make a half turn: arm now to the west",
    same(half, { row: 4, col: 3, w: 2, h: 1, vox: "0,0,1;1,0,0;1,0,1" }), JSON.stringify(half));
  const log = await page.evaluate(() => window.__EC_TEST_LOG__ || []);
  check("the move log records both quarter turns", log.length === 1 && /pivot-ccw\.pivot-ccw/.test(log[0].notation), JSON.stringify(log));
  check("the half turn used the whole turn (Plasma to move)", /plasma to move/i.test(await statusText(page)), await statusText(page));

  // ---- 5. rolling out and back costs nothing either ----
  await page.evaluate(() => window.__EC_TEST_MOVE__("light-turrito", "E"));
  await page.waitForTimeout(1400);
  await page.evaluate(() => window.__EC_TEST_MOVE__("light-turrito", "W"));
  await page.waitForTimeout(1400);
  const tu = (await page.evaluate(() => window.__EC_TEST_PIECES__)).find((p) => p.id === "light-turrito");
  check("a Turrito rolled east then back west is where it started, with both rolls still to spend",
    tu.row === 5 && tu.col === 5 && tu.z === 2 && /2 rolls left/i.test(await statusText(page)) &&
      (await page.evaluate(() => (window.__EC_TEST_LOG__ || []).length)) === 1,
    JSON.stringify(tu) + " " + (await statusText(page)));
  await page.evaluate(() => window.__EC_TEST_MOVE__("light-turrito", "E"));
  await page.waitForTimeout(1400);
  await page.evaluate(() => window.__EC_TEST_MOVE__("light-turrito", "E"));
  await page.waitForTimeout(1400);
  check("...and two more rolls then end the turn", /photon to move/i.test(await statusText(page)), await statusText(page));
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
  await page.close();
}

// ---- 4. the AI plays with the law on ----
{
  const { page, errs } = await openPage();
  await openDockPanel(page);
  const aiBtn = page.locator('[data-testid="dock-panel"] button', { hasText: /^AI$/ }).first();
  if (await aiBtn.count()) { await aiBtn.click(); await page.waitForTimeout(300); }
  const easy = page.locator('[data-testid="dock-panel"] button', { hasText: /^Easy$/i }).first();
  if (await easy.count()) { await easy.click(); await page.waitForTimeout(200); }
  await page.evaluate((ps) => window.__EC_TEST_SET_PIECES__(ps), position);
  await page.waitForTimeout(300);
  await page.locator("button", { hasText: /Begin Game|Try a Demo Game/ }).click();
  let turns = [];
  for (let i = 0; i < 40 && !turns.length; i++) {
    await page.waitForTimeout(400);
    turns = await page.evaluate(() => window.__EC_TEST_TURNS__ || []);
  }
  check("the AI (Dark) completed a turn with the pivot law on", turns.length > 0 && turns[0].player === "dark", JSON.stringify(turns[0]));
  const codo = await codoOf(page);
  check("its Codo still has its 3 cubes", !!codo && codo.vox.split(";").length === 3, JSON.stringify(codo));
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
  await page.close();
}

// ---- 6. Swing past the edge ----
{
  // On the top row, arm east over (0,5): the way round to the north would
  // leave the arm off the board.
  const EDGE = { id: "dark-codo", type: "codo", owner: "dark", row: 0, col: 4, w: 2, h: 1, z: 2, vox: "0,0,0;0,0,1;1,0,1" };
  const edgePosition = [
    { id: "dark-cabeza", type: "cabeza", owner: "dark", row: 1, col: 0, w: 1, h: 1, z: 1 },
    EDGE,
    { id: "light-cabeza", type: "cabeza", owner: "light", row: 9, col: 5, w: 1, h: 1, z: 1 },
  ];
  const begin = async (page) => {
    await page.evaluate((ps) => window.__EC_TEST_SET_PIECES__(ps), edgePosition);
    await page.waitForTimeout(300);
    await openDockPanel(page);
    await page.locator("button", { hasText: /Begin Game|Try a Demo Game/ }).click();
    await page.waitForTimeout(1200);
  };
  const arrowsOf = async (page, keys) => {
    let a = {};
    for (let attempt = 0; attempt < 4 && !Object.values(a).some(Boolean); attempt++) {
      const at = await page.evaluate(() => window.__EC_TEST_CUBE_POS__(0, 4, 0));
      await page.mouse.click(at.x, at.y);
      await page.waitForTimeout(900);
      a = await page.evaluate((ks) => Object.fromEntries(ks.map((k) => [k, window.__EC_TEST_PIVOT_ARROW_POS__(k)])), keys);
    }
    return a;
  };
  {
    const { page, errs } = await openPage({ cantileverPivot: true });
    await begin(page);
    const a = await arrowsOf(page, ["pivot-cw", "pivot-ccw", "pivot-ccw2"]);
    check("Swing past the edge off (the default): at the top edge only the way round to the south", !!a["pivot-cw"] && !a["pivot-ccw"] && !a["pivot-ccw2"], JSON.stringify(a));
    check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
    await page.close();
  }
  {
    const { page, errs } = await openPage({ cantileverPivot: true, pivotPastEdge: true });
    await begin(page);
    const a = await arrowsOf(page, ["pivot-cw", "pivot-ccw", "pivot-ccw2"]);
    check("on: the way to the south a quarter turn, the way to the north a half turn the long way round (an arrow each)", !!a["pivot-cw"] && !a["pivot-ccw"] && !!a["pivot-ccw2"], JSON.stringify(a));
    await page.screenshot({ path: "/tmp/e2e-pivot-edge-arrow.png" });
    if (a["pivot-ccw2"]) await page.mouse.click(a["pivot-ccw2"].x, a["pivot-ccw2"].y);
    await page.waitForTimeout(500);
    await page.screenshot({ path: "/tmp/e2e-pivot-edge-mid.png" });
    await page.waitForTimeout(1600);
    const after = await codoOf(page);
    check("tapped, it swings out past the edge and stops over the board, its arm west", same(after, { row: 0, col: 3, w: 2, h: 1, vox: "0,0,1;1,0,0;1,0,1" }), JSON.stringify(after));
    const log = await page.evaluate(() => window.__EC_TEST_LOG__ || []);
    check("...logged as the half turn the long way round", log.length === 1 && /pivot-ccw2/.test(log[0].notation), JSON.stringify(log));
    check("...for 2 points: the whole turn (Plasma to move)", /plasma to move/i.test(await statusText(page)), await statusText(page));
    await openDockPanel(page);
    await page.locator("button", { hasText: /^Undo move$/ }).click();
    await page.waitForTimeout(2000);
    check("Undo move swings it back the same way round", same(await codoOf(page), EDGE), JSON.stringify(await codoOf(page)));
    check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
    await page.close();
  }
}

// ---- 7. Stop past the edge ----
{
  const EDGE = { id: "dark-codo", type: "codo", owner: "dark", row: 0, col: 4, w: 2, h: 1, z: 2, vox: "0,0,0;0,0,1;1,0,1" };
  const HUNG = { row: -1, col: 4, w: 1, h: 2, vox: "0,0,1;0,1,0;0,1,1" };
  const { page, errs } = await openPage({ cantileverPivot: true, pivotStopPastEdge: true, slide: true });
  await page.evaluate((ps) => window.__EC_TEST_SET_PIECES__(ps), [
    { id: "dark-cabeza", type: "cabeza", owner: "dark", row: 1, col: 0, w: 1, h: 1, z: 1 },
    EDGE,
    { id: "light-cabeza", type: "cabeza", owner: "light", row: 9, col: 5, w: 1, h: 1, z: 1 },
  ]);
  await page.waitForTimeout(300);
  await openDockPanel(page);
  await page.locator("button", { hasText: /Begin Game|Try a Demo Game/ }).click();
  await page.waitForTimeout(1200);
  let a = {};
  for (let attempt = 0; attempt < 4 && !Object.values(a).some(Boolean); attempt++) {
    const at = await page.evaluate(() => window.__EC_TEST_CUBE_POS__(0, 4, 0));
    await page.mouse.click(at.x, at.y);
    await page.waitForTimeout(900);
    a = await page.evaluate((ks) => Object.fromEntries(ks.map((k) => [k, window.__EC_TEST_PIVOT_ARROW_POS__(k)])), ["pivot-cw", "pivot-ccw", "pivot-ccw2"]);
  }
  check("Stop past the edge: both ways round are quarter turns, the north one out past the edge (an arrow each, no half turn)", !!a["pivot-cw"] && !!a["pivot-ccw"] && !a["pivot-ccw2"], JSON.stringify(a));
  if (a["pivot-ccw"]) await page.mouse.click(a["pivot-ccw"].x, a["pivot-ccw"].y);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: "/tmp/e2e-pivot-stop.png" });
  check("tapped, its arm stops out past the edge, the cube it stands on where it was", same(await codoOf(page), HUNG), JSON.stringify(await codoOf(page)));
  check("...for 1 point (still Photon's turn, 1 left)", !/plasma to move/i.test(await statusText(page)), await statusText(page));
  const undo = page.locator('[data-testid="undo-move-float"]');
  await undo.click();
  await page.waitForTimeout(2000);
  check("Undo move turns it back over the board", same(await codoOf(page), EDGE), JSON.stringify(await codoOf(page)));
  // Played out: out past the edge and the turn ended there; Light's turn;
  // then along the edge, still hanging out.
  const endTurn = async () => {
    const stop = page.locator('[data-testid="stop-here-float"]');
    if (!(await stop.count())) return;
    await stop.click();
    await page.waitForTimeout(500);
    const ask = page.locator('[data-testid="end-turn-ask-end"]');
    if (await ask.count()) await ask.click();
    await page.waitForTimeout(1500);
  };
  await page.evaluate(() => window.__EC_TEST_MOVE__("dark-codo", "pivot-ccw"));
  await page.waitForTimeout(1500);
  await endTurn();
  const log = await page.evaluate(() => window.__EC_TEST_LOG__ || []);
  check("the turn ended out there: logged as a quarter turn", log.length === 1 && /pivot-ccw\b/.test(log[0].notation) && !/pivot-ccw2/.test(log[0].notation) && same(await codoOf(page), HUNG), JSON.stringify(log));
  await page.evaluate(() => window.__EC_TEST_MOVE__("light-cabeza", "N"));
  await page.waitForTimeout(1500);
  await endTurn();
  await page.evaluate(() => window.__EC_TEST_MOVE__("dark-codo", "slide-E"));
  await page.waitForTimeout(1800);
  check("a next turn slides it along the edge, still hanging out", same(await codoOf(page), { ...HUNG, col: 5 }), JSON.stringify({ codo: await codoOf(page), status: await statusText(page), log: await page.evaluate(() => (window.__EC_TEST_LOG__ || []).map((e) => e.notation)) }));
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
  await page.close();
}

await browser.close();
console.log(failures === 0 ? "\nCANTILEVER PIVOT E2E PASSED" : `\nCANTILEVER PIVOT E2E FAILED (${failures})`);
process.exit(failures === 0 ? 0 : 1);
