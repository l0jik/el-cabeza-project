/* The camera makes room for a piece out past the board's edge (Stop past
   the edge; chassis edgeFitCheck; user: "Yes, make the camera zoom out,
   But if the user chooses to manually zoom back in, it'll keep whatever
   zoom level they changed it to, as long as it wasn't like just an
   accidental touch ... if they choose to rotate the board or zoom in to
   where it's no longer able to be seen, then that's fine. They can leave
   it like that and then zoom out again manually."). On a phone-wide
   screen, in Futuris:
   1. A Bota balanced on the edge square turns its arm two squares out
      past the edge: the camera glides out until all of it's on screen.
   2. A slip of the wheel: back to the zoomed out view.
   3. The arm turned back over the board: the camera back where it was.
   4. Out again, room made again; zoomed in on purpose: left as it is,
      through the other side's move.
   5. Current Player View: the camera's own again, the arm on screen.
   6. A game with nothing past the edge never moves the camera.

   node tests/e2e-edge-camera.mjs */
import { chromium } from "playwright";
import { openDockPanel } from "./dock-helpers.mjs";

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--allow-file-access-from-files", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
let failures = 0;
const check = (l, c, d) => { if (!c) failures++; console.log(`  ${c ? "ok  " : "FAIL"} ${l}${!c && d ? " — " + d : ""}`); };
const poll = async (fn, ms = 8000, step = 150) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) return null; await new Promise((r) => setTimeout(r, step)); } };
const FILE = "file:///home/user/el-cabeza-project/dist/el-cabeza-futuris.html";

// Balanced on the east edge square (row 5, col 9), its row of three held
// up along the edge (over rows 6 and 7); a quarter turn counter-clockwise
// swings it two squares out past the east edge (cols 10 and 11).
const BOTA = { id: "dark-bota", type: "bota", owner: "dark", row: 5, col: 9, w: 1, h: 3, z: 2, vox: "0,0,0;0,0,1;0,1,1;0,2,1" };
const POSITION = [
  { id: "dark-cabeza", type: "cabeza", owner: "dark", row: 1, col: 7, w: 1, h: 1, z: 1 },
  BOTA,
  { id: "light-cabeza", type: "cabeza", owner: "light", row: 8, col: 3, w: 1, h: 1, z: 1 },
];

async function open(laws) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.addInitScript((laws) => { window.__EC_TEST_HOOKS__ = true; window.__EC_LAWS__ = laws; }, laws);
  await page.goto(FILE);
  await page.waitForTimeout(1500);
  await page.evaluate((ps) => window.__EC_TEST_SET_PIECES__(ps), POSITION);
  await page.waitForTimeout(300);
  await openDockPanel(page);
  await page.locator("button", { hasText: /Begin Game|Try a Demo Game/ }).click();
  await page.waitForTimeout(1600);
  return { page, errs };
}
const fit = (page) => page.evaluate(() => window.__EC_TEST_EDGE_FIT__());
// The arm's far cube on screen: inside the page, with a little room.
const armOnScreen = async (page) => {
  const at = await page.evaluate(() => window.__EC_TEST_CUBE_POS__(5, 11, 1));
  return !!at && at.x > 4 && at.x < 386 && at.y > 4 && at.y < 840 ? at : null;
};
const endTurn = async (page) => {
  const stop = page.locator('[data-testid="stop-here-float"]');
  if (!(await stop.count())) return;
  await stop.click();
  await page.waitForTimeout(500);
  const ask = page.locator('[data-testid="end-turn-ask-end"]');
  if (await ask.count()) await ask.click();
  await page.waitForTimeout(1500);
};
const wheelAtBoard = async (page, dy) => {
  const at = await page.evaluate(() => window.__EC_TEST_SQUARE_POS__(5, 5));
  await page.mouse.move(at.x, at.y);
  await page.mouse.wheel(0, dy);
};

{
  const { page, errs } = await open({ cantileverPivot: true, pivotStopPastEdge: true, slide: true });
  const r0 = (await fit(page)).cam.radius;
  check("nothing past the edge yet: the camera its own", !(await fit(page)).auto);
  // 1. Out past the edge, two squares.
  await page.evaluate(() => window.__EC_TEST_MOVE__("dark-bota", "pivot-ccw"));
  const out = await poll(async () => { const f = await fit(page); return f.auto ? f : null; });
  check("the arm swung out two squares past the edge: the camera glides out", !!out && out.auto.radius > r0 * 1.02 && Math.abs(out.before.radius - r0) < 1e-6, JSON.stringify(out && { r0, auto: out.auto.radius }));
  await page.waitForTimeout(1500);
  check("...until all of it's on the screen", !!(await armOnScreen(page)), JSON.stringify(await page.evaluate(() => window.__EC_TEST_CUBE_POS__(5, 11, 1))));
  await page.screenshot({ path: "/tmp/e2e-edge-camera-out.png" });
  const auto = out.auto.radius;
  // 2. A slip of the wheel (well under a tenth of the distance).
  await wheelAtBoard(page, -12);
  await page.waitForTimeout(150);
  const slipped = (await fit(page)).cam.radius;
  await page.waitForTimeout(1200);
  const back = await fit(page);
  check("a slip of the wheel: back to the zoomed out view", slipped < auto && Math.abs(back.cam.radius - auto) < 1e-6 && !back.mine, JSON.stringify({ slipped, auto, now: back.cam.radius, mine: back.mine }));
  // 3. The arm turned back over the board.
  await page.evaluate(() => window.__EC_TEST_MOVE__("dark-bota", "pivot-cw"));
  const home = await poll(async () => { const f = await fit(page); return !f.auto ? f : null; });
  check("the arm back over the board: the camera back where it was", !!home && Math.abs(home.cam.radius - r0) < 1e-6, JSON.stringify({ r0, now: home && home.cam.radius }));
  await page.waitForTimeout(1200);
  // 4. Out again, then zoomed in on purpose.
  await page.evaluate(() => window.__EC_TEST_MOVE__("dark-bota", "pivot-ccw"));
  const again = await poll(async () => { const f = await fit(page); return f.auto ? f : null; });
  check("out again: room made again", !!again && Math.abs(again.auto.radius - auto) < 1e-3, JSON.stringify(again && again.auto));
  await page.waitForTimeout(1500);
  await wheelAtBoard(page, -400);
  await page.waitForTimeout(1200);
  const mine = await fit(page);
  check("zoomed in on purpose: left as it is, the player's view", mine.mine === true && mine.cam.radius < auto * 0.85, JSON.stringify({ r: mine.cam.radius, auto, mine: mine.mine }));
  await endTurn(page);
  await page.evaluate(() => window.__EC_TEST_MOVE__("light-cabeza", "N"));
  await page.waitForTimeout(1500);
  await endTurn(page);
  const kept = await fit(page);
  check("...and through the other side's move", kept.mine === true && Math.abs(kept.cam.radius - mine.cam.radius) < 1e-6, JSON.stringify({ was: mine.cam.radius, now: kept.cam.radius }));
  // 5. A view chosen: the camera's own again, the arm on screen from there.
  await openDockPanel(page);
  await page.locator('[data-testid="view-player"]').first().click();
  await page.waitForTimeout(2200);
  const viewed = await fit(page);
  check("Current Player View: the camera's own again", viewed.mine === false && Math.abs(viewed.cam.radius - mine.cam.radius) > 1e-3, JSON.stringify(viewed));
  check("...the arm all on the screen from there", !!(await armOnScreen(page)), JSON.stringify(await page.evaluate(() => window.__EC_TEST_CUBE_POS__(5, 11, 1))));
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
  await page.close();
}
{
  // 6. Nothing past the edge (Over the board): the camera's never moved.
  const { page, errs } = await open({ cantileverPivot: true, slide: true });
  const r0 = (await fit(page)).cam.radius;
  await page.evaluate(() => window.__EC_TEST_MOVE__("dark-bota", "pivot-cw"));
  await page.waitForTimeout(1800);
  const f = await fit(page);
  check("over the board only: the camera never moved for it", !f.auto && Math.abs(f.cam.radius - r0) < 1e-6, JSON.stringify(f));
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
  await page.close();
}

await browser.close();
console.log(failures === 0 ? "\nEDGE CAMERA E2E PASSED" : `\nEDGE CAMERA E2E FAILED (${failures})`);
process.exit(failures === 0 ? 0 : 1);
