/* "Only a Codo, Rayo or Zeta can pivot" (themes/pivot-guide.js; user):
   the three pivot pieces sit together at the end of every pieces list,
   and turning Cantilever Pivot on with none of them ordered flashes the
   warning, jumps to them (over to the pieces panel where that's another
   one) and flashes them; a tap on the warning shows it again. Tienda's
   order form, the gate's sheet (Cromo), Lluvia's city panels. Futuris's
   sphere: e2e-singularity.
   And with Cantilever pivot on, its own switch under it, Swing past the
   edge (user: "make it a toggleable rules option. Off by default."): off
   to start with, on at a tap, gone with the law; from the gate's sheet a
   game begun with it on has it.

   node tests/e2e-pivot-guide.mjs */
import { chromium } from "playwright";

const DIST = "file:///home/user/el-cabeza-project/dist/";
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--allow-file-access-from-files", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
let failures = 0;
const check = (l, c, extra) => { if (!c) failures++; console.log(`  ${c ? "ok  " : "FAIL"} ${l}${!c && extra ? " — " + extra : ""}`); };
const poll = async (fn, ms = 20000, step = 100) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) return null; await new Promise((r) => setTimeout(r, step)); } };
// Flashing now, or flashed since the last clear: every flash is recorded
// as it starts (see context()), so a page too busy to answer while a
// 1.2 s flash runs (Lluvia's city under the software renderer) still
// shows that it happened.
const flashing = (page, sel) => page.evaluate((sel) => {
  const e = document.querySelector(sel);
  // (Matched by selector: the panel may have moved on and the element gone.)
  return (!!e && e.classList.contains("ec-guide-flash")) || [...(window.__ecFlashed || [])].some((x) => x.matches(sel));
}, sel);
const clearFlashes = (page) => page.evaluate(() => window.__ecFlashed && window.__ecFlashed.clear());
// The rows in order, by the prefix of their testids.
const order = (page, prefix) => page.evaluate((p) => [...document.querySelectorAll(`[data-testid^="${p}"]`)].map((e) => e.getAttribute("data-testid").slice(p.length)).filter((k) => /^[a-zA-Z0-9]+$/.test(k) && k !== "total"), prefix);
const PIVOTS = ["codo", "hombro", "cruce", "bota", "rayo", "zeta", "zurdo", "diestro"];

async function show(page, { warn, row, label }) {
  check(`${label}: the warning flashes`, !!(await poll(() => flashing(page, warn), 1500, 50)));
  check(`${label}: then the eight pivot pieces flash`, !!(await poll(async () => (await Promise.all(PIVOTS.map((k) => flashing(page, row(k))))).every(Boolean), 4000, 80)));
  const seen = await page.evaluate((sels) => sels.every((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }), PIVOTS.map(row));
  check(`${label}: ...on screen (jumped to)`, seen);
}

async function context(viewport, ended = true) {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript((ended) => {
    window.__EC_TEST_HOOKS__ = true;
    try {
      localStorage.setItem("el-cabeza:singularity-seen", "1");
      localStorage.setItem("el-cabeza:story", JSON.stringify(ended ? { owned: true, storeGone: true, ended: true } : { owned: true }));
      localStorage.setItem("el-cabeza:commercial-aired", "1"); localStorage.setItem("el-cabeza:special-order-noted", "1");
      localStorage.removeItem("el-cabeza:nova-setup");
    } catch (e) { /* none */ }
    // Every element that starts a guide flash, as it starts.
    window.__ecFlashed = new Set();
    new MutationObserver((list) => {
      for (const m of list) if (m.target.classList && m.target.classList.contains("ec-guide-flash")) window.__ecFlashed.add(m.target);
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["class"] });
  }, ended);
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  return { ctx, page, errs };
}

console.log("Tienda's order form (phone)");
{
  const { ctx, page, errs } = await context({ width: 390, height: 844 });
  await page.goto(DIST + "el-cabeza-tienda.html");
  await poll(() => page.locator('[data-testid="tienda-lid-order"]').count(), 30000);
  await page.locator('[data-testid="tienda-lid-order"]').click();
  await poll(() => page.locator('[data-testid="tienda-order"]').count(), 8000);
  await page.waitForTimeout(800);
  const rows = await order(page, "tienda-piece-");
  check(`the pivot pieces together at the end (${rows.join(" ")})`, rows.slice(-PIVOTS.length).join(",") === PIVOTS.join(",") && rows.indexOf("arcoAncho") === rows.length - PIVOTS.length - 1);
  await page.locator('[data-testid="tienda-law-cantileverPivot"]').click();
  await show(page, { label: "pivot on", warn: '[data-testid="law-warning-cantileverPivot"]', row: (k) => `[data-testid="tienda-piece-${k}"]` });
  await page.waitForTimeout(2200);
  await page.locator('[data-testid="law-warning-cantileverPivot"]').scrollIntoViewIfNeeded();
  await clearFlashes(page);
  await page.locator('[data-testid="law-warning-cantileverPivot"]').click();
  await show(page, { label: "a tap on the warning", warn: '[data-testid="law-warning-cantileverPivot"]', row: (k) => `[data-testid="tienda-piece-${k}"]` });
  await page.locator('[data-testid="tienda-piece-codo-inc"]').click();
  check("a Codo ordered: no warning", (await page.locator('[data-testid="law-warning-cantileverPivot"]').count()) === 0);
  const edgeBox = page.locator('[data-testid="tienda-pivot-edge-input"]');
  check("Swing past the edge under it, unmarked (off by default)", (await edgeBox.count()) === 1 && !(await edgeBox.isChecked()));
  await page.locator('[data-testid="tienda-pivot-edge"]').click();
  check("...marked at a tap", await edgeBox.isChecked());
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
  await ctx.close();
}

console.log("\nthe gate's sheet (Cromo, phone)");
{
  const { ctx, page, errs } = await context({ width: 390, height: 844 });
  await page.goto(DIST + "el-cabeza-cromo.html");
  await poll(() => page.locator('[data-testid="reality-gate"]').count(), 25000);
  await page.locator('[data-testid="gate-nova"]').click();
  await poll(() => page.locator('[data-testid="gate-sheet"]').count(), 4000);
  await page.waitForTimeout(500);
  const rows = await order(page, "gate-piece-");
  check(`the pivot pieces together at the end (${rows.join(" ")})`, rows.slice(-PIVOTS.length).join(",") === PIVOTS.join(","));
  check("Swing past the edge not there while Cantilever pivot's off", (await page.locator('[data-testid="gate-pivot-edge"]').count()) === 0);
  await page.locator('[data-testid="gate-law-cantileverPivot"]').click();
  await show(page, { label: "pivot on", warn: '[data-testid="gate-law-warning-cantileverPivot"]', row: (k) => `[data-testid="gate-piece-${k}"]` });
  const edgeSwitch = page.locator('[data-testid="gate-pivot-edge"]');
  check("Swing past the edge under it, off by default", (await edgeSwitch.count()) === 1 && (await edgeSwitch.getAttribute("aria-checked")) === "false");
  check("...its Off and On said", /stays over the board/.test(await page.locator('[data-testid="gate-pivot-edge-note"]').textContent()) && /half turn the long way/.test(await page.locator('[data-testid="gate-pivot-edge-note"]').textContent()));
  await edgeSwitch.scrollIntoViewIfNeeded();
  await edgeSwitch.click();
  check("...on at a tap", (await edgeSwitch.getAttribute("aria-checked")) === "true");
  await page.locator('[data-testid="gate-play"]').click();
  const laws = await poll(() => page.evaluate(() => { const r = window.__EC_TEST_RULES__ && window.__EC_TEST_RULES__(); return r && r.laws.cantileverPivot ? r.laws : null; }), 8000);
  check("Play: the game has Cantilever pivot with Swing past the edge", !!laws && laws.pivotPastEdge === true, JSON.stringify(laws && { c: laws.cantileverPivot, e: laws.pivotPastEdge }));
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
  await ctx.close();
}

console.log("\nLluvia's city");
{
  // (Before the story's end: no gate in the way.)
  const { ctx, page, errs } = await context({ width: 1100, height: 800 }, false);
  await page.goto(DIST + "el-cabeza-lluvia.html");
  await poll(() => page.locator('[data-testid="lluvia-descend"]').count(), 30000);
  await page.waitForTimeout(1500);
  await page.locator('[data-testid="lluvia-descend"]').click();
  await poll(() => page.locator('[data-testid="lluvia-skip"]').count(), 10000);
  await page.locator('[data-testid="lluvia-skip"]').click();
  await page.waitForTimeout(1200);
  await page.locator('[data-testid="lluvia-open-matter"]').click();
  await page.waitForTimeout(400);
  const rows = await order(page, "lluvia-matter-");
  check(`the pivot pieces together at the end (${rows.join(" ")})`, rows.slice(-PIVOTS.length).join(",") === PIVOTS.join(","));
  await page.locator('[data-testid="lluvia-panel-close"]').click();
  await page.locator('[data-testid="lluvia-open-laws"]').click();
  await page.waitForTimeout(300);
  await page.locator('[data-testid="lluvia-law-cantileverPivot"]').click();
  check("pivot on: the warning flashes", !!(await poll(() => flashing(page, '[data-testid="law-warning-cantileverPivot"]'), 1500, 50)));
  check("...then over to MATTER", !!(await poll(() => page.locator('[data-testid="lluvia-panel-matter"]').count(), 3000)));
  check("...where the eight pivot pieces flash", !!(await poll(async () => (await Promise.all(PIVOTS.map((k) => flashing(page, `[data-testid="lluvia-matter-${k}"]`)))).every(Boolean), 4000, 80)));
  await page.waitForTimeout(1500);
  await page.locator('[data-testid="lluvia-panel-close"]').click();
  await page.locator('[data-testid="lluvia-open-laws"]').click();
  await page.waitForTimeout(300);
  const edgeRow = page.locator('[data-testid="lluvia-pivot-edge"]');
  check("Swing past the edge under Cantilever pivot, [OFF ] (off by default)", (await edgeRow.count()) === 1 && (await edgeRow.getAttribute("aria-pressed")) === "false");
  await edgeRow.click();
  check("...[ ON ] at a tap", (await edgeRow.getAttribute("aria-pressed")) === "true");
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
  await ctx.close();
}

await browser.close();
console.log(failures ? `\nPIVOT GUIDE FAILED (${failures})` : "\nPIVOT GUIDE PASSED");
process.exit(failures ? 1 : 0);
