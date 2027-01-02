/* The board alone after a moment's stillness (chassis/idle-fade.js; user:
   "During gameplay, if the board is not touched for 4 seconds, all
   hover-over menus, navpads, or displays disappear. They fade out
   quickly. If the board is touched again to rotate it or anything, they
   will come back as per normal.").

   In Futuris on a foldable's open screen (touch) and in the den on a
   laptop (a mouse): in play, the controls up; still for 3 s, still up;
   for 4.6 s, faded (and let through); a touch on the board, or the
   mouse moving, brings them back; the corner menu opened holds them up
   however long it's read; before Begin nothing fades.

   And on the touch screen, a four-finger tap (user: "if I want it, it
   might off until it's turned back on again ... Let's make it a 4-finger
   tap"): over a piece of the side to move, the controls go away and the
   piece isn't chosen; a turn of the board, a tap, stillness and a tap
   don't bring them back; a second four-finger tap does, and they fade
   after four seconds' stillness as before. A pinch whose last finger
   lifts over a piece chooses nothing (it did: the last finger up was
   taken for a tap); one finger's tap still chooses it.

   And the Lab's bar of directions with the rest: four fingers put it away
   and bring it back, stillness fades it, its panel open holds it up.

   And the H key, on a keyboard (Cromo with a mouse, and the Lab): H puts
   them away till H again, whatever the mouse does; Escape brings them
   back; not a held H's repeats, Ctrl+H, Alt+H, or H typed in a name; the
   menu ring's Hide controls · H; back as the game ends.

   (A test's browser has it only when asked, window.__EC_IDLE_MS__.)

   node tests/e2e-idle-fade.mjs */
import { chromium } from "playwright";
import { openDockPanel } from "./dock-helpers.mjs";

const DIST = "file:///home/user/el-cabeza-project/dist";
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--allow-file-access-from-files", "--enable-unsafe-swiftshader", "--use-gl=swiftshader"] });
let failures = 0;
const check = (l, c, d) => { if (!c) failures++; console.log(`  ${c ? "ok  " : "FAIL"} ${l}${!c && d ? " — " + d : ""}`); };

const UI = ["corner-menu", "turn-status", "points-counter"];
const look = (page) => page.evaluate((ids) => {
  const op = {};
  ids.forEach((id) => { const e = document.querySelector(`[data-testid="${id}"]`); if (e) op[id] = { o: Number(getComputedStyle(e).opacity), pe: getComputedStyle(e).pointerEvents }; });
  for (const sel of ["[data-fullscreen-toggle]", "[data-dock-piece]"]) { const e = document.querySelector(sel); if (e) op[sel] = { o: Number(getComputedStyle(e).opacity), pe: getComputedStyle(e).pointerEvents }; }
  return { idle: document.documentElement.classList.contains("ec-idle"), off: document.documentElement.classList.contains("ec-ui-off"), op };
}, UI);
const allUp = (s) => Object.values(s.op).every((v) => v.o > 0.1) && UI.every((id) => s.op[id]);
// (What's there once it's so, or after some seconds more: a machine that
// draws a frame or two a second takes its time over a fade, and was met half
// way through one; CI 53274507173.)
const once = async (see, good, ms = 8000) => { const end = Date.now() + ms; let s = await see(); while (!good(s) && Date.now() < end) { await new Promise((r) => setTimeout(r, 150)); s = await see(); } return s; };
const allDown = (s) => Object.values(s.op).every((v) => v.o < 0.02 && v.pe === "none") && UI.every((id) => s.op[id]);
const brief = (s) => JSON.stringify({ idle: s.idle, off: s.off, op: Object.fromEntries(Object.entries(s.op).map(([k, v]) => [k, +v.o.toFixed(2)])) });
const pollFor = async (page, fn, ms = 6000) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) return null; await page.waitForTimeout(150); } };
const offNow = (page) => page.evaluate(() => document.documentElement.classList.contains("ec-ui-off"));

for (const world of [
  { page: "futuris", view: { width: 898, height: 930 }, touch: true },
  { page: "nova", view: { width: 1100, height: 800 }, touch: false, den: true },
]) {
  console.log(`[${world.page}, ${world.touch ? "touch" : "mouse"}]`);
  const ctx = await browser.newContext({ viewport: world.view, ...(world.touch ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript((den) => {
    window.__EC_TEST_HOOKS__ = true; window.__EC_IDLE_MS__ = 4000; window.__TIENDA_MUSIC_ONLY__ = "none"; window.__EC_TEST_NO_TOUR__ = true;
    try {
      localStorage.setItem("el-cabeza:singularity-seen", "1");
      localStorage.setItem("el-cabeza:first-game-tour", "done");
      if (den && !sessionStorage.getItem("seeded")) {
        sessionStorage.setItem("seeded", "1");
        localStorage.setItem("el-cabeza:story", JSON.stringify({ owned: true }));
        localStorage.setItem("el-cabeza:commercial-aired", "1");
        localStorage.setItem("el-cabeza:special-order-noted", "1");
      }
    } catch (e) { /* none */ }
  }, !!world.den);
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`${DIST}/el-cabeza-${world.page}.html`);
  await page.waitForTimeout(world.den ? 6000 : 2500);
  // Before Begin: nothing fades.
  await page.waitForTimeout(4600);
  check("before Begin, still for 4.6 s: nothing faded", !(await look(page)).idle);
  await openDockPanel(page);
  await page.locator("button", { hasText: /Begin Game|Try a Demo Game/ }).first().click();
  await page.waitForTimeout(1500);
  const dock = page.locator('[data-testid="dock-panel"]');
  if ((await dock.count()) && (await dock.getAttribute("data-open")) === "true") { await page.mouse.click(4, world.view.height / 2); await page.waitForTimeout(600); }
  // (A press to start the clock from.)
  const board = { x: world.view.width / 2, y: world.view.height * 0.62 };
  if (world.touch) await page.touchscreen.tap(board.x, board.y); else await page.mouse.move(board.x, board.y);
  await page.waitForTimeout(400);
  let s = await look(page);
  check(`in play: the controls up (${brief(s)})`, !s.idle && allUp(s));
  await page.waitForTimeout(2600);
  s = await look(page);
  check("still for 3 s: still up", !s.idle && allUp(s), brief(s));
  await page.waitForTimeout(1600 + 500);
  s = await once(() => look(page), (s) => s.idle && allDown(s));
  check(`still for 4.6 s: faded, and let through (${brief(s)})`, s.idle && allDown(s));
  // Back at a touch on the board, or the mouse moving over it.
  if (world.touch) await page.touchscreen.tap(board.x, board.y + 40); else await page.mouse.move(board.x + 30, board.y + 20);
  await page.waitForTimeout(1200);
  s = await look(page);
  check(`${world.touch ? "a touch on the board" : "the mouse moving"}: back (${brief(s)})`, !s.idle && allUp(s));
  if (!world.touch) {
    // Escape with the controls put away brings them back, and that's all
    // it does: Focus, on, stays on till a second Escape.
    const lightsDown = () => page.evaluate(() => document.documentElement.classList.contains("ec-lights-down"));
    await page.keyboard.press("f");
    check("F: Focus on", !!(await pollFor(page, lightsDown, 3000)));
    await page.keyboard.press("h");
    check("...H: the controls away", !!(await pollFor(page, () => offNow(page), 3000)));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
    check("...Escape: the controls back, Focus still on", !(await offNow(page)) && (await lightsDown()));
    await page.keyboard.press("Escape");
    check("...a second Escape: Focus off", !!(await pollFor(page, async () => !(await lightsDown()), 3000)));
    await page.mouse.move(board.x + 10, board.y + 10);
    await page.waitForTimeout(800);
  }
  if (world.touch) {
    // (Real touches, CDP, timed by their own timestamps: the software
    // renderer takes a while over each.)
    const client = await ctx.newCDPSession(page);
    const touch = (type, pts, at) => client.send("Input.dispatchTouchEvent", { type, timestamp: at, touchPoints: pts });
    const fourTap = async (x, y) => {
      const at = Date.now() / 1000;
      const pts = [[-7, -7], [7, -7], [-7, 7], [7, 7]].map(([dx, dy], i) => ({ x: Math.round(x + dx), y: Math.round(y + dy), id: 40 + i }));
      for (let i = 1; i <= 4; i++) await touch("touchStart", pts.slice(0, i), at + i * 0.02);
      await touch("touchEnd", [], at + 0.16);
      await page.waitForTimeout(900);
    };
    const pinchOver = async (x, y) => {
      const at = Date.now() / 1000, A = (dx) => ({ x: Math.round(x + dx), y: Math.round(y), id: 51 }), B = (dx) => ({ x: Math.round(x + dx), y: Math.round(y), id: 52 });
      await touch("touchStart", [A(-4)], at);
      await touch("touchStart", [A(-4), B(4)], at + 0.03);
      for (let i = 1; i <= 6; i++) await touch("touchMove", [A(-4 - i * 6), B(4 + i * 6)], at + 0.03 + i * 0.05);
      await touch("touchMove", [B(40)], at + 0.4);
      // (The second finger back over the piece before it lifts.)
      for (let i = 1; i <= 6; i++) await touch("touchMove", [B(40 - i * 6.5)], at + 0.4 + i * 0.05);
      await touch("touchEnd", [], at + 0.8);
      await page.waitForTimeout(1200);
    };
    const turnBy = async (x, y) => {
      const at = Date.now() / 1000;
      await touch("touchStart", [{ x, y, id: 61 }], at);
      for (let i = 1; i <= 8; i++) { await touch("touchMove", [{ x: x + i * 20, y, id: 61 }], at + i * 0.03); await page.waitForTimeout(25); }
      await touch("touchEnd", [], at + 0.3);
      await page.waitForTimeout(700);
    };
    const chosen = () => page.evaluate(() => (window.__EC_TEST_MARKERS__ ? window.__EC_TEST_MARKERS__().length : 0));
    const placed = () => page.evaluate(() => JSON.stringify((window.__EC_TEST_PIECES__ || []).map((p) => [p.id, p.row, p.col])));
    const theta = () => page.evaluate(() => window.__EC_TEST_CAM__().view.theta);
    // (The touch that brought them back chose a piece: a tap off the
    // board puts it down.)
    await page.touchscreen.tap(world.view.width / 2, world.view.height * 0.14);
    await page.waitForTimeout(900);
    // A piece of the side to move, on the screen, for the fingers to land on.
    const spot = await page.evaluate(([w, h]) => {
      const side = window.__EC_TEST_TO_MOVE__ && window.__EC_TEST_TO_MOVE__();
      for (const p of window.__EC_TEST_PIECES__ || []) {
        if (p.owner !== side || p.type === "cabeza") continue;
        const at = window.__EC_TEST_SCREEN_POS__(p.id);
        if (at && at.x > 80 && at.x < w - 80 && at.y > 200 && at.y < h - 160) return { id: p.id, x: at.x, y: at.y };
      }
      return null;
    }, [world.view.width, world.view.height]);
    check("a piece of the side to move on the screen, nothing chosen", !!spot && (await chosen()) === 0, JSON.stringify(spot));
    const at0 = await placed();
    await fourTap(spot.x, spot.y);
    s = await look(page);
    check(`four fingers tapped over that piece: the controls away (${brief(s)})`, s.off && allDown(s));
    check("...and the piece under them not chosen, nothing moved", (await chosen()) === 0 && (await placed()) === at0);
    const th0 = await theta();
    await turnBy(Math.round(world.view.width * 0.3), Math.round(world.view.height * 0.14));
    s = await look(page);
    const turned = Math.abs((await theta()) - th0);
    check(`one finger turns the board (${turned.toFixed(3)}), and the controls stay away (${brief(s)})`, turned > 0.05 && s.off && allDown(s));
    await page.touchscreen.tap(world.view.width / 2, world.view.height * 0.14);
    await page.waitForTimeout(800);
    s = await look(page);
    check("a tap: still away", s.off && allDown(s), brief(s));
    await page.waitForTimeout(4600);
    await page.touchscreen.tap(world.view.width / 2, world.view.height * 0.14);
    await page.waitForTimeout(800);
    s = await look(page);
    check("still for 4.6 s, then a tap: still away", s.off && allDown(s), brief(s));
    const spot2 = await page.evaluate((id) => window.__EC_TEST_SCREEN_POS__(id), spot.id);
    await fourTap(spot2.x, spot2.y);
    s = await look(page);
    check(`four fingers again: back (${brief(s)})`, !s.off && !s.idle && allUp(s));
    check("...the piece under them not chosen this time either", (await chosen()) === 0 && (await placed()) === at0);
    await page.waitForTimeout(4600);
    s = await once(() => look(page), (s) => s.idle && allDown(s));
    check(`still for 4.6 s: faded, as before (${brief(s)})`, !s.off && s.idle && allDown(s));
    await page.touchscreen.tap(world.view.width / 2, world.view.height * 0.14);
    await page.waitForTimeout(1000);
    s = await look(page);
    check("a touch: back", !s.off && !s.idle && allUp(s), brief(s));
    const spot3 = await page.evaluate((id) => window.__EC_TEST_SCREEN_POS__(id), spot.id);
    await pinchOver(spot3.x, spot3.y);
    check("a pinch whose last finger lifts over the piece: not chosen", (await chosen()) === 0 && (await placed()) === at0);
    const spot4 = await page.evaluate((id) => window.__EC_TEST_SCREEN_POS__(id), spot.id);
    await page.touchscreen.tap(spot4.x, spot4.y);
    await page.waitForTimeout(1200);
    check("one finger's tap on it: chosen", (await chosen()) > 0);
    await page.touchscreen.tap(spot4.x, spot4.y);
    await page.waitForTimeout(1200);
    check("...and again: put down", (await chosen()) === 0);
  }
  // The corner menu opened holds them up.
  for (let i = 0; i < 3 && !(await page.locator('[data-testid="corner-menu-card"]').count()); i++) {
    const bb = await page.locator('[data-testid="corner-menu-tab"]').boundingBox();
    if (bb) { if (world.touch) await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); else await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); }
    await page.waitForTimeout(400);
  }
  check("the corner menu opens", (await page.locator('[data-testid="corner-menu-card"]').count()) > 0);
  await page.waitForTimeout(5000);
  s = await look(page);
  check("...open, read for 5 s: nothing fades", !s.idle && (await page.locator('[data-testid="corner-menu-card"]').count()) > 0, brief(s));
  check("no page errors", errs.length === 0, errs.join(" / "));
  await ctx.close();
}

// The Lab's bar of directions (LAB 02 MONOLITH ‹ ›, apps/lab.jsx) with the
// rest (user, with it ringed after a four-finger tap: "the circled menu in
// red did not disappear"): four fingers put it away and bring it back; four
// seconds' stillness fades it; its panel of directions open holds it up.
console.log("[lab, touch: the bar of directions]");
{
  const view = { width: 898, height: 930 };
  const ctx = await browser.newContext({ viewport: view, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    window.__EC_TEST_HOOKS__ = true; window.__EC_IDLE_MS__ = 4000; window.__EC_TEST_NO_TOUR__ = true;
    try {
      if (!sessionStorage.getItem("seeded")) {
        sessionStorage.setItem("seeded", "1");
        localStorage.setItem("el-cabeza:story", JSON.stringify({ owned: true, storeGone: true, ended: true }));
        localStorage.setItem("el-cabeza:first-game-tour", "done");
        localStorage.setItem("el-cabeza:check-alert", "0");
      }
    } catch (e) { /* none */ }
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`${DIST}/el-cabeza-lab.html?theme=monolith`);
  const poll = async (fn, ms) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) return null; await page.waitForTimeout(200); } };
  await poll(async () => (await page.locator('[data-testid="gate-standard"]').count()) > 0, 30000);
  await page.locator('[data-testid="gate-standard"]').tap();
  check("a game in the Lab's Monolith", !!(await poll(() => page.evaluate(() => window.__EC_TEST_ARMED__ === true), 10000)));
  await page.waitForTimeout(1500);
  const client = await ctx.newCDPSession(page);
  const touch = (type, pts, at) => client.send("Input.dispatchTouchEvent", { type, timestamp: at, touchPoints: pts });
  const fourTap = async (x, y) => {
    const at = Date.now() / 1000;
    const pts = [[-7, -7], [7, -7], [-7, 7], [7, 7]].map(([dx, dy], i) => ({ x: Math.round(x + dx), y: Math.round(y + dy), id: 70 + i }));
    for (let i = 1; i <= 4; i++) await touch("touchStart", pts.slice(0, i), at + i * 0.02);
    await touch("touchEnd", [], at + 0.16);
    await page.waitForTimeout(900);
  };
  const bar = () => page.evaluate(() => {
    const e = document.querySelector('[data-testid="lab-bar"]'), cs = e && getComputedStyle(e), h = document.documentElement.classList;
    return e ? { o: +Number(cs.opacity).toFixed(2), pe: cs.pointerEvents, off: h.contains("ec-ui-off"), idle: h.contains("ec-idle") } : null;
  });
  const up = (b) => !!b && b.o > 0.9 && b.pe !== "none", away = (b) => !!b && b.o < 0.02 && b.pe === "none";
  await page.touchscreen.tap(view.width / 2, view.height * 0.6);
  await page.waitForTimeout(600);
  let b = await bar();
  check(`in play: the bar up (${JSON.stringify(b)})`, up(b));
  await fourTap(view.width / 2, view.height * 0.55);
  b = await bar();
  check(`four fingers: the bar away with the rest (${JSON.stringify(b)})`, b && b.off && away(b));
  await page.touchscreen.tap(view.width / 2, view.height * 0.9);
  await page.waitForTimeout(800);
  b = await bar();
  check("a tap: still away", b && b.off && away(b), JSON.stringify(b));
  await fourTap(view.width / 2, view.height * 0.55);
  b = await bar();
  check(`four fingers again: back (${JSON.stringify(b)})`, b && !b.off && up(b));
  await page.waitForTimeout(4600);
  b = await once(bar, (b) => b && b.idle && away(b));
  check(`still for 4.6 s: faded (${JSON.stringify(b)})`, b && b.idle && away(b));
  await page.touchscreen.tap(view.width / 2, view.height * 0.9);
  await page.waitForTimeout(900);
  b = await bar();
  check("a touch: back", b && !b.idle && up(b), JSON.stringify(b));
  const open = await page.locator('[data-testid="lab-open"]').boundingBox();
  await page.touchscreen.tap(open.x + open.width / 2, open.y + open.height / 2);
  check("its panel of directions opens", !!(await poll(async () => (await page.locator('[data-testid="lab-panel"]').count()) > 0, 3000)));
  await page.waitForTimeout(5000);
  b = await bar();
  check("...open for 5 s: the bar stays", b && !b.idle && up(b), JSON.stringify(b));
  check("no page errors", errs.length === 0, errs.join(" / "));
  await ctx.close();
}

/* And on a keyboard, the H key (user: "Add a keyboard equivalent of the
   four-finger tap: the H key"): in Cromo with a mouse, a game against no
   one in particular (the user's own 1×3 Block for the Flaco): nothing
   before Begin; H puts the controls away and the mouse moving, clicking
   and the wheel leave them away; H brings them back, and so does Escape;
   a held H's repeats, Ctrl+H and Alt+H do nothing, nor H typed in a name
   (the corner card's Save as preset); the menu's Hide controls · H (the
   View card of the menu ring) puts them away and says how to bring them
   back; the game won, they're back. */
async function keyWorld(url) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addInitScript(() => {
    window.__EC_TEST_HOOKS__ = true; window.__EC_TEST_NO_TOUR__ = true;
    try {
      if (!sessionStorage.getItem("seeded")) {
        sessionStorage.setItem("seeded", "1");
        localStorage.setItem("el-cabeza:story", JSON.stringify({ owned: true, storeGone: true, ended: true }));
        localStorage.setItem("el-cabeza:first-game-tour", "done");
        localStorage.setItem("el-cabeza:check-alert", "0");
      }
    } catch (e) { /* none */ }
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`${DIST}/${url}`);
  await pollFor(page, async () => (await page.locator('[data-testid="gate-nova"]').count()) > 0, 30000);
  return { ctx, page, errs };
}
console.log("[cromo, keyboard and mouse: the H key]");
{
  const { ctx, page, errs } = await keyWorld("el-cabeza-cromo.html");
  await page.keyboard.press("h");
  check("on the way in, before a game: H does nothing", !(await offNow(page)));
  await page.locator('[data-testid="gate-nova"]').click();
  await pollFor(page, async () => (await page.locator('[data-testid="gate-sheet"]').count()) > 0);
  const count = async (k) => Number(await page.locator(`[data-testid="gate-count-${k}-value"]`).innerText());
  for (const [k, v] of [["flaco", 0], ["block1x3", 1]]) for (let i = 0; i < 4 && (await count(k)) !== v; i++) await page.locator(`[data-testid="gate-count-${k}-${(await count(k)) < v ? "plus" : "minus"}"]`).click();
  await page.locator('[data-testid="gate-play"]').click();
  check("a game begun", !!(await pollFor(page, () => page.evaluate(() => window.__EC_TEST_ARMED__ === true), 10000)));
  await page.waitForTimeout(1500);
  await page.mouse.move(683, 420);
  let s = await look(page);
  check(`in play: the controls up (${brief(s)})`, !s.off && allUp(s));
  await page.keyboard.press("h");
  s = await pollFor(page, async () => { const x = await look(page); return x.off && allDown(x) ? x : null; }, 3000) || (await look(page));
  check(`H: the controls away (${brief(s)})`, s.off && allDown(s));
  for (const [x, y] of [[300, 300], [900, 500], [683, 700], [120, 120]]) { await page.mouse.move(x, y, { steps: 4 }); await page.waitForTimeout(120); }
  await page.mouse.click(1300, 740);
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(900);
  s = await look(page);
  check("...the mouse moving, a click and the wheel: still away", s.off && allDown(s), brief(s));
  await page.keyboard.press("h");
  s = await pollFor(page, async () => { const x = await look(page); return !x.off && allUp(x) ? x : null; }, 3000) || (await look(page));
  check(`H again: back (${brief(s)})`, !s.off && allUp(s));
  await page.keyboard.press("h");
  await pollFor(page, () => offNow(page), 2000);
  await page.keyboard.press("Escape");
  s = await pollFor(page, async () => { const x = await look(page); return !x.off && allUp(x) ? x : null; }, 3000) || (await look(page));
  check(`away, then Escape: back (${brief(s)})`, !s.off && allUp(s));
  // A held H: its repeats do nothing.
  await page.keyboard.down("h");
  await page.waitForTimeout(150);
  await page.keyboard.down("h");
  await page.keyboard.down("h");
  await page.keyboard.up("h");
  await page.waitForTimeout(400);
  check("H held down: away once, its repeats doing nothing", await offNow(page));
  await page.keyboard.press("h");
  await pollFor(page, async () => !(await offNow(page)), 2000);
  for (const combo of ["Control+h", "Alt+h"]) {
    await page.keyboard.press(combo);
    await page.waitForTimeout(300);
    check(`${combo}: nothing`, !(await offNow(page)));
  }
  // Typed in a name: the corner card's Save as preset.
  const tab = page.locator('[data-testid="corner-menu-tab"]');
  for (let i = 0; i < 3 && !(await page.locator('[data-testid="corner-menu-card"]').count()); i++) { await tab.click(); await page.waitForTimeout(500); }
  await page.locator('[data-testid="corner-menu-save-preset"]').click();
  const field = page.locator('[data-testid="corner-menu-save-name"]');
  await pollFor(page, async () => (await field.count()) > 0, 3000);
  await page.keyboard.press("End");
  await page.keyboard.type(" hh");
  check("H typed in a preset's name: just letters in the name", !(await offNow(page)) && /hh$/.test(await field.inputValue()), await field.inputValue());
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  check("...Escape puts the field and the card away, the controls as they were", !(await offNow(page)) && (await page.locator('[data-testid="corner-menu-card"]').count()) === 0);
  // The menu's Hide controls · H: in the View card of the menu ring. (The
  // ring out and shown, and past its first quarter second, before View's
  // pressed: a wedge pressed sooner is let go, chassis/menu-fan.js, so the
  // press that opened it can't press what comes up under it too. CI on
  // a4336fb pressed it as soon as the ring was in the page, now and then
  // inside that quarter second, and never again.)
  const piece = await page.locator('canvas[data-testid="dock-piece-canvas"]').boundingBox();
  const ringShown = () => page.evaluate(() => { const st = document.querySelector('[data-testid="dock-menu"][data-open="true"] [data-testid="menu-fan"]'); return !!st && getComputedStyle(st).opacity === "1"; });
  for (let i = 0; i < 4 && !(await ringShown()); i++) {
    // (A press on the piece with the ring out puts it away: only when it isn't.)
    if (!(await page.evaluate(() => !!document.querySelector('[data-testid="dock-menu"]')))) await page.mouse.click(piece.x + piece.width / 2, piece.y + piece.height / 2);
    await pollFor(page, ringShown, 2500);
  }
  await page.waitForTimeout(400);
  const ringNow = () => page.evaluate(() => {
    const L = document.querySelector('[data-testid="dock-menu"]'), card = document.querySelector('[data-testid="menu-fan-card"]');
    return { open: !!L && L.getAttribute("data-open"), wedges: L ? [...L.querySelectorAll("[data-ml-label]")].map((n) => n.getAttribute("data-ml-label")) : [], card: card && card.getAttribute("data-mf-card"), rows: card ? [...card.querySelectorAll("[data-mf-row]")].map((n) => n.getAttribute("data-mf-row")) : [], dockHide: !!document.querySelector('[data-testid="hide-controls"]') };
  });
  const row = page.locator('[data-testid="menu-fan-card"] [data-mf-row="hide"]');
  for (let i = 0; i < 3 && !(await row.count()); i++) {
    const at = await page.evaluate(() => {
      const n = document.querySelector('[data-testid="dock-menu"][data-open="true"] [data-ml-label="view"]'), card = document.querySelector('[data-testid="menu-fan-card"]');
      // (View's card out already: pressed again, it'd go.)
      if (!n || (card && card.getAttribute("data-mf-card") === "view")) return null;
      const r = n.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    if (!at) break;
    await page.mouse.click(at.x, at.y);
    await pollFor(page, async () => (await row.count()) > 0, 2500);
  }
  check("the menu ring's View: Hide controls · H in it", (await row.count()) > 0 && /Hide controls · H/.test(await row.innerText()), JSON.stringify(await ringNow()));
  await row.click({ timeout: 5000 }).catch(() => {});
  s = await pollFor(page, async () => { const x = await look(page); return x.off && allDown(x) ? x : null; }, 3000) || (await look(page));
  const note = await page.locator('[data-testid="controls-hidden-note"]').innerText().catch(() => "");
  check(`...tapped: the menu away, the controls away (${brief(s)})`, s.off && allDown(s) && !(await page.evaluate(() => !!document.querySelector('[data-testid="dock-menu"][data-open="true"]'))));
  check(`...and how to bring them back said ("${note}")`, /Press H or Esc to bring them back/.test(note));
  await page.keyboard.press("Escape");
  s = await pollFor(page, async () => { const x = await look(page); return !x.off && allUp(x) ? x : null; }, 3000) || (await look(page));
  check("...Escape: back, the note gone", !s.off && allUp(s) && (await page.locator('[data-testid="controls-hidden-note"]').count()) === 0, brief(s));
  // The game's end brings them back.
  await page.keyboard.press("h");
  await pollFor(page, () => offNow(page), 2000);
  const dark = (await page.locator('[data-testid="turn-status"]').first().getAttribute("data-side")) === "dark";
  const id = dark ? "dark-cabeza" : "light-cabeza", dir = dark ? "S" : "N";
  const P = (pid, type, owner, row, col) => ({ id: pid, type, owner, row, col, w: 1, h: 1, z: 1 });
  await page.evaluate((l) => window.__EC_TEST_SET_PIECES__(l), [P("dark-cabeza", "cabeza", "dark", dark ? 8 : 4, 4), P("dark-turrito", "turrito", "dark", 0, 0), P("light-cabeza", "cabeza", "light", dark ? 5 : 1, 6), P("light-turrito", "turrito", "light", 9, 9)]);
  await page.waitForTimeout(800);
  let won = false;
  for (let i = 0; i < 6 && !won; i++) { await page.evaluate(([pid, d]) => window.__EC_TEST_MOVE__(pid, d), [id, dir]); won = !!(await pollFor(page, async () => (await page.locator('[data-testid="victory-backdrop"]').getAttribute("data-open")) === "true", 3000)); }
  check("away, then the game won: the controls back with the result", won && !(await offNow(page)));
  check("no page errors", errs.length === 0, errs.join(" / "));
  await ctx.close();
}
console.log("[lab, keyboard: its H is every world's H]");
{
  const { ctx, page, errs } = await keyWorld("el-cabeza-lab.html?theme=monolith");
  await page.locator('[data-testid="gate-standard"]').click();
  check("a game in the Lab's Monolith", !!(await pollFor(page, () => page.evaluate(() => window.__EC_TEST_ARMED__ === true), 10000)));
  await page.waitForTimeout(1500);
  const labBar = () => page.evaluate(() => { const e = document.querySelector('[data-testid="lab-bar"]'), h = document.querySelector('[data-testid="lab-hud"]'); return { bar: +Number(getComputedStyle(e).opacity).toFixed(2), hud: h ? +Number(getComputedStyle(h).opacity).toFixed(2) : null, off: document.documentElement.classList.contains("ec-ui-off"), old: document.body.classList.contains("lab-ui-hidden") }; });
  await page.keyboard.press("h");
  let b = await pollFor(page, async () => { const x = await labBar(); return x.off && x.bar < 0.02 ? x : null; }, 3000) || (await labBar());
  check(`H: the Lab's bar and read-out away with the rest, its old Hide interface not used (${JSON.stringify(b)})`, b.off && b.bar < 0.02 && (b.hud == null || b.hud < 0.02) && !b.old);
  await page.mouse.move(400, 400, { steps: 5 });
  await page.mouse.click(700, 700);
  await page.waitForTimeout(500);
  check("...the mouse: still away", (await labBar()).off);
  await page.keyboard.press("h");
  const backUp = (x) => !x.off && x.bar > 0.9 && (x.hud == null || x.hud > 0.9);
  b = await pollFor(page, async () => { const x = await labBar(); return backUp(x) ? x : null; }, 3000) || (await labBar());
  check(`H again: the bar and the read-out back (${JSON.stringify(b)})`, backUp(b));
  await page.locator('[data-testid="lab-open"]').click();
  const btn = page.locator('[data-testid="lab-toggle-ui"]');
  check("its panel's button: Hide controls · H", !!(await pollFor(page, async () => (await btn.count()) > 0, 3000)) && /Hide controls · H/.test(await btn.innerText()) && !(await btn.isDisabled()), await btn.innerText().catch(() => ""));
  await btn.click();
  b = await pollFor(page, async () => { const x = await labBar(); return x.off && x.bar < 0.02 ? x : null; }, 3000) || (await labBar());
  check("...pressed: the panel shut, the controls away", b.off && (await page.locator('[data-testid="lab-panel"]').count()) === 0, JSON.stringify(b));
  await page.keyboard.press("Escape");
  b = await pollFor(page, async () => { const x = await labBar(); return backUp(x) ? x : null; }, 3000) || (await labBar());
  check("...Escape: back", backUp(b), JSON.stringify(b));
  check("no page errors", errs.length === 0, errs.join(" / "));
  await ctx.close();
}

await browser.close();
console.log(failures ? `\nIDLE FADE E2E: ${failures} FAILED` : "\nIDLE FADE E2E PASSED");
process.exit(failures ? 1 : 0);
