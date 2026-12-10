/* Cromo on a phone (user, with a screenshot of a game: the PARAMETERS
   plate over the title, "the overlap on these items circled in red. And
   number two, I want to be able to change the board in this on Chromo,
   because I don't know where you select what material you're playing on
   the playing surface. It's not obvious. So if I want to switch it
   mid-game, I should be able to do that somehow."; then, the Actions dots
   blue for Steel (dark): "Action point indicator for the dark pieces in
   chromo, C-R-O-M-O, needs to reflect the color of pieces. I'm not sure
   why it's blue at this point.").

   - The board is Shungite, and only Shungite (user, since: "This choice
     shouldn't even be available ... it's not even a choice. It's just
     that's what the surface is for this reality"; Tungsten kept at
     first, then, shown the two side by side: "My mistake, I wanted
     Shungite, not Tungsten. Revert the previous change and switch
     everything over to Shungite."): no Surface in the dock's menu
     before a game or in play, no switch by Begin Game, and a Tungsten
     chosen before on this device let go of (the board Shungite all the
     same).
   - The cube under the board fades from the board's edge down, one piece
     with it (user, of a black band ringed between them on a 14 x 15
     board: "It should just fade in. I mean, it's all one piece"): no
     corner of it coloured NaN, the black that band was.
   - The dark side's Actions dots glow the dark pieces' gunmetal, not the
     old blue.
   - On a narrow phone the title's badge in play keeps clear of the corner
     menu's tab, up top, smaller to fit beside it (user, of its stepping
     down under the tab first: "Push it back up, but just make it smaller
     when it's minimized to fit up there."); on a wider one, its own size.

   node tests/e2e-cromo.mjs */
import { chromium } from "playwright";
import { waitForDockCorner } from "./dock-helpers.mjs";

const CROMO = "file:///home/user/el-cabeza-project/dist/el-cabeza-cromo.html";
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--allow-file-access-from-files", "--enable-unsafe-swiftshader", "--use-gl=swiftshader"] });
let fails = 0, checks = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; console.log(`  ${ok ? "ok  " : "FAIL"} ${name}${!ok && detail ? " — " + detail : ""}`); };
const poll = async (fn, ms = 15000, step = 200) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn().catch(() => null);
    if (v) return v;
    if (Date.now() > end) return null;
    await new Promise((r) => setTimeout(r, step));
  }
};

async function cromo({ width = 390, height = 844, stone = "tungsten" } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addInitScript((stone) => {
    window.__EC_TEST_HOOKS__ = true;
    // (A game like the user's: five laws, a 13 by 14 board.)
    window.__EC_LAWS__ = { slide: true, shoving: true, shoveOwn: false, roll: true, punto: true };
    window.__EC_BOARD__ = { rows: 14, cols: 13 };
    try { localStorage.setItem("el-cabeza:singularity-seen", "1"); localStorage.setItem("el-cabeza:cromo-stone", stone); } catch (e) { /* none */ }
  }, stone);
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(CROMO);
  await page.waitForSelector('canvas[data-testid="dock-piece-canvas"]', { timeout: 60000 });
  await page.waitForTimeout(2500);
  return { ctx, page, errs };
}

// The dock's menu (Calm Rings) as it is: out and shown, its phase, its
// wedges, what its wedges say, the card out.
const rings = (page) => page.evaluate(() => {
  const layer = document.querySelector('[data-testid="dock-menu"][data-open="true"]');
  const stage = layer && layer.querySelector('[data-testid="menu-fan"]');
  if (!stage) return null;
  const card = layer.querySelector('[data-testid="menu-fan-card"]');
  return {
    phase: layer.getAttribute("data-phase"),
    still: getComputedStyle(stage).opacity === "1",
    keys: [...layer.querySelectorAll("g[data-ml-item]")].map((n) => n.getAttribute("data-ml-item")),
    labels: Object.fromEntries([...layer.querySelectorAll("[data-ml-label]")].map((n) => [n.getAttribute("data-ml-label"), n.textContent.replace(/\s+/g, " ").trim()])),
    card: card ? card.getAttribute("data-mf-card") : null,
  };
});
const out = async (page) => { const r = await rings(page); return r && r.still ? r : null; };
async function openRings(page) {
  for (let i = 0; i < 4; i++) {
    if (await rings(page)) break;
    const b = await page.locator('canvas[data-testid="dock-piece-canvas"]').boundingBox();
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    if (await poll(() => rings(page), 2500, 100)) break;
  }
  return poll(() => out(page), 6000, 150);
}
// A wedge's card out: the wedge tapped where its words are (before a game
// Surface's own; in play View's, which holds the board's look too).
async function choicesOf(page, key) {
  for (let i = 0; i < 3; i++) {
    await poll(() => out(page), 4000, 100);
    const b = await page.evaluate((k) => { const n = document.querySelector(`[data-testid="dock-menu"] [data-ml-label="${k}"]`); if (!n) return null; const r = n.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, key);
    if (!b) continue;
    await page.touchscreen.tap(b.x, b.y);
    const ok = await poll(async () => { const r = await rings(page); return !!r && r.card === key && (await page.locator('[data-testid="dock-menu"] [data-testid="menu-fan-card"] [data-mf-choice]').count()) > 0; }, 3000, 100);
    if (ok) return true;
  }
  return false;
}
// The board's top as dressed now: Shungite's glassy stone (a little metal,
// 0.35, under a thick clear coat, 0.85; Tungsten was all metal, 1, under
// a thin one, 0.15), and what's kept on this device of a stone chosen.
const slabTop = (page) => page.evaluate(() => {
  const t = window.__EC_TEST_THREE__ && window.__EC_TEST_THREE__();
  const slab = t && t.boardGroup && t.boardGroup.getObjectByName("ec-slab");
  const top = slab && Array.isArray(slab.material) && slab.material.find((m) => m.userData.cromoRole === "top");
  return top ? { metal: +top.metalness.toFixed(2), clear: +top.clearcoat.toFixed(2), stored: localStorage.getItem("el-cabeza:cromo-stone") } : null;
});
const shungite = (s) => !!s && Math.abs(s.metal - 0.35) < 0.01 && Math.abs(s.clear - 0.85) < 0.01;
// Anything of the old Surface choice in the dock's menu: a wedge, a card's
// chips, a row; and the switch that sat by Begin Game.
const surfaceAnywhere = (page) => page.evaluate(() => !!document.querySelector('[data-testid="dock-menu"] [data-ml-item="surface"], [data-testid="dock-menu"] [data-mf-choice="tungsten"], [data-testid="dock-menu"] [data-mf-choice="shungite"], [data-testid="dock-menu"] [data-mf-row="surface"], [data-testid="cromo-stone"]'));
// The cube under the board: its colours (the fade) all numbers, its top
// row the board's own, tucked up into the slab.
const cube = (page) => page.evaluate(() => {
  const t = window.__EC_TEST_THREE__ && window.__EC_TEST_THREE__();
  const m = t && t.scene.getObjectByName("cromo-monolith"), slab = t && t.scene.getObjectByName("ec-slab");
  if (!m || !slab) return null;
  const c = m.geometry.attributes.color, q = m.geometry.attributes.position;
  let nan = 0, topMin = 1;
  m.geometry.computeBoundingBox();
  const top = m.geometry.boundingBox.max.y;
  for (let i = 0; i < c.count; i++) {
    if (!Number.isFinite(c.getX(i))) nan++;
    if (Math.abs(q.getY(i) - top) < 1e-3) topMin = Math.min(topMin, c.getX(i));
  }
  slab.geometry.computeBoundingBox();
  return { nan, topMin: +topMin.toFixed(3), cubeTop: +(m.position.y + top).toFixed(3), slabBottom: +(slab.position.y + slab.geometry.boundingBox.min.y).toFixed(3) };
});

{
  console.log("[before a game, then in play]");
  const { ctx, page, errs } = await cromo();
  const s0 = await poll(async () => { const s = await slabTop(page); return shungite(s) ? s : null; }, 8000, 150) || await slabTop(page);
  check(`the board in Shungite, a Tungsten chosen before on this device let go of (${JSON.stringify(s0)})`, shungite(s0) && s0.stored === null);
  const cb = await cube(page);
  check(`the cube under the board: one piece with it, fading from its edge, no corner black (NaN) (${JSON.stringify(cb)})`, !!cb && cb.nan === 0 && cb.topMin > 0.99 && cb.cubeTop > cb.slabBottom);
  const r = await openRings(page);
  check(`the menu out from the piece before a game (${r && r.keys.join(",")})`, !!r && r.phase === "setup");
  check("...no Surface in it, and no switch by Begin Game", !(await surfaceAnywhere(page)));
  // Begin (the menu's big button), dark to move first, to see its dots.
  await page.evaluate(() => { const s = document.querySelector('[data-testid="turn-status"]'); if (s && s.getAttribute("data-side") !== "dark" && s.getAttribute("role") === "button") s.click(); });
  await page.waitForTimeout(300);
  await page.locator('[data-testid="dock-menu"] [data-testid="menu-fan-primary"]').tap();
  const playing = await poll(async () => (await page.locator('[data-testid="points-counter"]').count()) > 0, 15000);
  check("Begin: in play", !!playing);
  await waitForDockCorner(page).catch(() => {});
  await page.waitForTimeout(800);
  const ember = await page.evaluate(() => { const c = document.querySelector('[data-testid="points-counter"]'); return c && { to: window.__EC_TEST_TO_MOVE__ && window.__EC_TEST_TO_MOVE__(), glow: c.style.getPropertyValue("--ec-ember").trim().toLowerCase() }; });
  check(`the Actions dots in the side's own colour: dark, the dark pieces' gunmetal (${JSON.stringify(ember)})`, !!ember && ember.to === "dark" && ember.glow === "#b7ad9c");
  // In play: the corner fan's View card, no surface in it.
  const r2 = await openRings(page);
  check(`in play: the corner fan from the corner piece (${r2 && r2.keys.join(",")})`, !!r2 && r2.phase === "play" && r2.keys.includes("view"));
  check("...View's card: its views, and no surface to choose", (await choicesOf(page, "view")) && !(await surfaceAnywhere(page)));
  check("...the board Shungite still", shungite(await slabTop(page)));
  check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}

// The title's badge and the corner menu's tab, in play: clear of each other.
async function badge(width, height) {
  const { ctx, page, errs } = await cromo({ width, height });
  await openRings(page);
  await page.locator('[data-testid="dock-menu"] [data-testid="menu-fan-primary"]').tap();
  await poll(async () => (await page.locator('[data-testid="corner-menu-tab"]').count()) > 0, 15000);
  // (The badge moves into its corner 2 s in: 1.1 s; its size is fitted as it comes.)
  await page.waitForTimeout(5000);
  const s = await page.evaluate(() => {
    const box = (el) => { const b = el.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom) }; };
    const ti = document.querySelector(".ec-title");
    return { tab: box(document.querySelector('[data-testid="corner-menu-tab"]')), title: box(ti), size: parseFloat(getComputedStyle(ti).fontSize) };
  });
  await ctx.close();
  return { ...s, errs, apart: s.title.l >= s.tab.r + 4 || s.title.t >= s.tab.b };
}
{
  console.log("[the title's badge and the corner menu's tab]");
  const narrow = await badge(320, 700);
  check(`a narrow phone (320): the badge up top beside the tab, clear of it, smaller (${JSON.stringify(narrow)})`, narrow.title.l >= narrow.tab.r + 4 && narrow.title.t < narrow.tab.b && narrow.title.t < 40 && narrow.size < 16);
  const wide = await badge(430, 932);
  check(`a wide one (430): up top beside it, clear, at its own size (${JSON.stringify(wide)})`, wide.apart && wide.title.t < wide.tab.b && wide.size === 16);
  check("no page errors", narrow.errs.length + wide.errs.length === 0, [...narrow.errs, ...wide.errs].slice(0, 3).join(" | "));
}

await browser.close();
console.log(fails ? `\nCROMO E2E FAILED (${fails} of ${checks})` : `\nall ${checks} passed`);
process.exit(fails ? 1 : 0);
