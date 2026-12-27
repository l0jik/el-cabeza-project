/* Presets: a game's rules kept for another day (user: "I set up just a
   regular Cabeza game, perfectly regular standard rules, except I
   switched up to Flacco for 1x3. I like it, but when I'm in the game,
   there's no way to save this for the future"; of the options, "Do A, C,
   and D"; themes/presets.js).

   A: the corner card's Save as preset, under Change rules: the name filled
      in ("Cabeza Nova · 1×3 Block for Flaco"), Save, said so; again, "Saved
      as"; Escape in the field puts the field away, not the card. The
      Lab's Rules line the same.
   C: the end-of-game card's Keep these rules: the rules named, a name to
      keep or change, kept.
   D: Cabeza Nova's sheet: Saved presets and the last five games' rules
      (Recent), each with Use; a recent one's star keeps it, named; a
      saved one's lets it go, asked first.
   And one list everywhere: kept in Futuris's sphere's shape too.
   Screenshots in EC_SHOTS if set.

   node tests/e2e-presets.mjs */
import { chromium } from "playwright";
import { openDockPanel } from "./dock-helpers.mjs";

let fails = 0;
const check = (name, ok, extra = "") => { console.log(`  ${ok ? "ok  " : "FAIL"} ${name}${!ok && extra ? "  " + extra : ""}`); if (!ok) fails++; };
const poll = async (fn, ms = 20000, step = 200) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) return null; await new Promise((r) => setTimeout(r, step)); } };
const SHOTS = process.env.EC_SHOTS || null;
const DIST = "file:///home/user/el-cabeza-project/dist/";
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--autoplay-policy=no-user-gesture-required", "--allow-file-access-from-files", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--disable-background-networking", "--disable-component-update"] });

async function open(page, { viewport, touch = false, scale, laws = null } = {}) {
  const ctx = await browser.newContext({ viewport: viewport || { width: 1366, height: 768 }, hasTouch: touch, isMobile: touch, deviceScaleFactor: scale || 1 });
  await ctx.addInitScript((laws) => {
    window.__EC_TEST_HOOKS__ = true;
    if (laws) window.__EC_LAWS__ = laws;
    try {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      Object.keys(localStorage).filter((k) => k.startsWith("el-cabeza:")).forEach((k) => localStorage.removeItem(k));
      localStorage.setItem("el-cabeza:story", JSON.stringify({ owned: true, storeGone: true, ended: true }));
      localStorage.setItem("el-cabeza:check-alert", "0");
      localStorage.setItem("el-cabeza:singularity-seen", "1");
    } catch (e) { /* none */ }
  }, laws);
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(DIST + page);
  return { p, ctx, errs };
}
const n = (p, sel) => p.locator(sel).count();
const text = (p, sel) => p.locator(sel).first().innerText().catch(() => "");
const gateOn = (p) => poll(async () => (await n(p, '[data-testid="reality-gate"]')) > 0, 30000);
const armed = (p) => p.evaluate(() => window.__EC_TEST_ARMED__ === true);
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/presets-${name}.png` }); };
const stored = (p, key) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || "[]"), key);
const SAVED = "el-cabeza:configurations", RECENT = "el-cabeza:recent-setups";
// The sheet from the two buttons.
async function sheet(p) {
  if (!(await n(p, '[data-testid="gate-sheet"]'))) {
    await poll(async () => (await n(p, '[data-testid="gate-nova"]')) > 0, 6000);
    await p.locator('[data-testid="gate-nova"]').click();
  }
  return poll(async () => (await n(p, '[data-testid="gate-sheet"]')) > 0, 6000);
}
const count = async (p, key) => Number(await text(p, `[data-testid="gate-count-${key}-value"]`));
async function setCount(p, key, v) {
  for (let i = 0; i < 12 && (await count(p, key)) !== v; i++) await p.locator(`[data-testid="gate-count-${key}-${(await count(p, key)) < v ? "plus" : "minus"}"]`).click();
  return (await count(p, key)) === v;
}
// The corner card open (a mouse's click).
async function cornerCard(p) {
  const tab = p.locator('[data-testid="corner-menu-tab"]');
  await poll(async () => (await tab.count()) > 0, 8000);
  for (let i = 0; i < 3; i++) {
    if (await n(p, '[data-testid="corner-menu-card"]')) return true;
    await tab.click();
    await poll(async () => (await n(p, '[data-testid="corner-menu-card"]')) > 0, 4000);
  }
  return (await n(p, '[data-testid="corner-menu-card"]')) > 0;
}
// Change rules, from the card, to the sheet.
async function changeRules(p) {
  await cornerCard(p);
  await p.locator('[data-testid="corner-menu-change-rules"]').click();
  await poll(async () => (await n(p, '[data-testid="change-rules-ask"]')) > 0, 4000);
  await p.locator('[data-testid="change-rules-yes"]').click();
  await poll(async () => (await n(p, '[data-testid="gate-nova"]')) > 0, 6000);
  return sheet(p);
}
const T = (id, owner, row, col) => ({ id, type: "turrito", owner, row, col, w: 1, h: 1, z: 1 });
const CAB = (id, owner, row, col) => ({ id, type: "cabeza", owner, row, col, w: 1, h: 1, z: 1 });
// The side to move has its Cabeza a step from its far row, and steps there.
async function winNow(p) {
  const dark = (await p.locator('[data-testid="turn-status"]').first().getAttribute("data-side")) === "dark";
  const id = dark ? "dark-cabeza" : "light-cabeza", row = dark ? 8 : 1, dir = dark ? "S" : "N";
  await p.evaluate((l) => window.__EC_TEST_SET_PIECES__(l), [CAB("dark-cabeza", "dark", dark ? 8 : 4, 4), T("dark-turrito", "dark", 0, 0), CAB("light-cabeza", "light", dark ? 5 : 1, 6), T("light-turrito", "light", 9, 9)]);
  await poll(() => p.evaluate(([id, row]) => (window.__EC_TEST_PIECES__ || []).some((q) => q.id === id && q.row === row), [id, row]), 10000, 100);
  const end = Date.now() + 24000;
  while (Date.now() < end) {
    await p.evaluate(([id, dir]) => window.__EC_TEST_MOVE__(id, dir), [id, dir]);
    if (await poll(async () => (await p.locator('[data-testid="victory-backdrop"]').getAttribute("data-open")) === "true", 3000)) return true;
  }
  return false;
}

console.log("A and D: Cromo, the user's own game (a 1×3 Block for the Flaco)");
{
  const { p, ctx, errs } = await open("el-cabeza-cromo.html");
  await gateOn(p);
  await sheet(p);
  check("a new player's sheet: nothing remembered yet", (await n(p, '[data-testid="gate-saved"]')) === 0 && (await n(p, '[data-testid="gate-recent"]')) === 0);
  check("the Flaco out, a 1×3 Block in", (await setCount(p, "flaco", 0)) && (await setCount(p, "block1x3", 1)));
  await p.locator('[data-testid="gate-play"]').click();
  check("Play: the game begins", !!(await poll(() => armed(p), 8000)));
  const recent1 = await poll(async () => { const r = await stored(p, RECENT); return r.length ? r : null; }, 4000);
  check("...its rules first among the recent ones", !!recent1 && recent1.length === 1 && recent1[0].sel.counts.flaco === 0 && recent1[0].sel.counts.block1x3 === 1, JSON.stringify(recent1 && recent1[0] && recent1[0].sel.counts));
  await p.waitForTimeout(1200);

  check("the corner card: Save as preset, under Change rules", (await cornerCard(p)) && (await n(p, '[data-testid="corner-menu-save-preset"]')) === 1 && (await n(p, '[data-testid="corner-menu-change-rules"]')) === 1);
  const order = await p.evaluate(() => { const c = document.querySelector('[data-testid="corner-menu-change-rules"]'), s = document.querySelector('[data-testid="corner-menu-save-preset"]'); return !!(c && s && c.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING); });
  check("...right after it", order);
  await p.locator('[data-testid="corner-menu-save-preset"]').click();
  const field = p.locator('[data-testid="corner-menu-save-name"]');
  check("tapped: a name filled in, \"Cabeza Nova · 1×3 Block for Flaco\"", !!(await poll(async () => (await field.count()) > 0, 3000)) && (await field.inputValue()) === "Cabeza Nova · 1×3 Block for Flaco", await field.inputValue().catch(() => ""));
  check("...ready to type (the field has the cursor)", await p.evaluate(() => document.activeElement && document.activeElement.getAttribute("data-testid") === "corner-menu-save-name"));
  await shot(p, "A-form");
  await p.keyboard.press("Escape");
  check("Escape: the field put away, the card still open", !!(await poll(async () => (await field.count()) === 0, 2000)) && (await n(p, '[data-testid="corner-menu-card"]')) === 1 && (await n(p, '[data-testid="corner-menu-save-preset"]')) === 1);
  await p.locator('[data-testid="corner-menu-save-preset"]').click();
  await poll(async () => (await field.count()) > 0, 3000);
  await p.locator('[data-testid="corner-menu-save-go"]').click();
  check("Save: said so", !!(await poll(async () => /Saved “Cabeza Nova · 1×3 Block for Flaco”/.test(await text(p, '[data-testid="corner-menu-saved"]')), 3000)), await text(p, '[data-testid="corner-menu-card"]'));
  await shot(p, "A-saved");
  const saved = await stored(p, SAVED);
  check("kept on this device: its rules, and the sphere's shape of them too", saved.length === 1 && saved[0].name === "Cabeza Nova · 1×3 Block for Flaco" && saved[0].sel.counts.flaco === 0 && saved[0].sel.counts.block1x3 === 1
    && saved[0].selections && saved[0].selections.matter.roster.block1x3 === 1, JSON.stringify(saved).slice(0, 300));
  await p.keyboard.press("Escape");
  await poll(async () => (await n(p, '[data-testid="corner-menu-card"]')) === 0, 2000);
  await cornerCard(p);
  check("the card again: \"Saved as\" it, no link", /Saved as “Cabeza Nova · 1×3 Block for Flaco”/.test(await text(p, '[data-testid="corner-menu-saved-as"]')) && (await n(p, '[data-testid="corner-menu-save-preset"]')) === 0);
  await p.keyboard.press("Escape");

  console.log("D: the sheet remembers");
  await changeRules(p);
  check("Saved presets: it", (await n(p, '[data-testid="gate-saved"]')) === 1 && /Cabeza Nova · 1×3 Block for Flaco/.test(await text(p, '[data-testid="gate-saved-0"]')));
  check("Recent: the game played, its star filled (kept)", /Cabeza Nova · 1×3 Block for Flaco/.test(await text(p, '[data-testid="gate-recent-0"]')) && (await p.locator('[data-testid="gate-recent-0-star"]').getAttribute("aria-pressed")) === "true");
  check("...its line: no laws but Punto, 5 pieces, the board, today", /1 law · 5 pieces · 10 × 10 · Today/.test(await text(p, '[data-testid="gate-recent-0"]')), await text(p, '[data-testid="gate-recent-0"]'));
  await shot(p, "D-sheet");
  // Which one the sheet's set to, on its row (user: "If I select a preset,
  // it should highlight the use button or something to indicate that that
  // is what's currently selected on the screen.").
  const lit = (id) => p.evaluate((id) => { const r = document.querySelector(`[data-testid="${id}"]`), u = document.querySelector(`[data-testid="${id}-use"]`); return !!r && r.getAttribute("data-current") === "true" && !!u && u.getAttribute("aria-pressed") === "true" && /Selected/.test(u.textContent); }, id);
  const none = () => p.evaluate(() => !document.querySelector('[data-current="true"]') && ![...document.querySelectorAll('[data-testid$="-use"]')].some((u) => u.getAttribute("aria-pressed") === "true"));
  check("the sheet opened set to the game just played: its rows lit, their Use \"✓ Selected\"", (await lit("gate-saved-0")) && (await lit("gate-recent-0")));
  await p.locator('[data-testid="gate-reset"]').click();
  check("(Reset: the Flaco back)", (await count(p, "flaco")) === 1 && (await count(p, "block1x3")) === 0);
  check("...none of them what's set now: no row lit, every Use a Use", !!(await poll(none, 2000)));
  await p.locator('[data-testid="gate-saved-0-use"]').click();
  check("Use: its choices in the sheet", !!(await poll(async () => (await count(p, "flaco")) === 0 && (await count(p, "block1x3")) === 1, 2000)));
  check("...and said so", /Set to “Cabeza Nova · 1×3 Block for Flaco”/.test(await text(p, '[data-testid="gate-remembered-said"]')));
  check("...its row lit and its Use \"✓ Selected\" (the same rules under Recent too)", !!(await poll(async () => (await lit("gate-saved-0")) && (await lit("gate-recent-0")), 2000)));
  await shot(p, "D-selected");
  // A second game: Diagonal slide too, two Opas.
  await p.locator('[data-testid="gate-law-diagonalSlide"]').click();
  check("a rule changed below: no row lit, the Set to line gone (they're no longer that preset)", !!(await poll(async () => (await none()) && (await n(p, '[data-testid="gate-remembered-said"]')) === 0, 2000)));
  await setCount(p, "opa", 2);
  await p.locator('[data-testid="gate-play"]').click();
  await poll(() => armed(p), 8000);
  const recent2 = await poll(async () => { const r = await stored(p, RECENT); return r.length === 2 ? r : null; }, 4000);
  check("a second game: two recent, newest first", !!recent2 && recent2[0].sel.laws.diagonalSlide === true && recent2[0].sel.counts.opa === 2);
  await p.waitForTimeout(800);
  await changeRules(p);
  check("the sheet: the new game first in Recent, not yet kept", /Diagonal slide/.test(await text(p, '[data-testid="gate-recent-0"]')) && (await p.locator('[data-testid="gate-recent-0-star"]').getAttribute("aria-pressed")) === "false");
  await p.locator('[data-testid="gate-recent-0-star"]').click();
  const keepName = p.locator('[data-testid="gate-keep-name"]');
  check("its star: \"Keep it as\", a name filled in", !!(await poll(async () => (await keepName.count()) > 0, 2000)) && /Diagonal slide/.test(await keepName.inputValue()), await keepName.inputValue().catch(() => ""));
  await shot(p, "D-keep");
  await keepName.fill("Friday night");
  await p.locator('[data-testid="gate-keep-save"]').click();
  check("Keep: it joins Saved presets, first", !!(await poll(async () => /Friday night/.test(await text(p, '[data-testid="gate-saved-0"]')), 2000)) && (await n(p, '[data-testid="gate-saved-1"]')) === 1);
  check("...and its recent row's star filled", (await p.locator('[data-testid="gate-recent-0-star"]').getAttribute("aria-pressed")) === "true" && /Friday night/.test(await text(p, '[data-testid="gate-recent-0"]')));
  await shot(p, "D-kept");
  await p.locator('[data-testid="gate-saved-1-star"]').click();
  check("a saved one's star: let it go? asked first", !!(await poll(async () => (await n(p, '[data-testid="gate-let-go"]')) > 0, 2000)) && (await stored(p, SAVED)).length === 2);
  await p.locator('[data-testid="gate-let-go-yes"]').click();
  const left = await stored(p, SAVED);
  check("Let it go: gone, here and on the device", !!(await poll(async () => (await n(p, '[data-testid="gate-saved-1"]')) === 0, 2000)) && left.length === 1 && left[0].name === "Friday night");
  check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}

console.log("C: the end-of-game card (Noir, a duel of Cabezas and Turritos)");
{
  const { p, ctx, errs } = await open("el-cabeza-noir.html");
  await gateOn(p);
  await sheet(p);
  for (const k of ["flaco", "chato", "opa"]) await setCount(p, k, 0);
  await p.locator('[data-testid="gate-play"]').click();
  await poll(() => armed(p), 8000);
  await p.waitForTimeout(1200);
  check("the game won: the card", await winNow(p));
  // (The name's worked out as the card opens, a moment after it's said to be open.)
  check("...the rules just played, named", !!(await poll(async () => /This game: Cabeza Nova · 2 pieces/i.test(await text(p, '[data-testid="victory-rules-name"]')), 3000)), await text(p, '[data-testid="victory-keep"]'));
  check("...Keep these rules", (await n(p, '[data-testid="victory-keep-rules"]')) === 1);
  await shot(p, "C-card");
  await p.locator('[data-testid="victory-keep-rules"]').click();
  const name = p.locator('[data-testid="victory-keep-name"]');
  check("tapped: the name filled in, ready to type", !!(await poll(async () => (await name.count()) > 0, 2000)) && (await name.inputValue()) === "Cabeza Nova · 2 pieces" && await p.evaluate(() => document.activeElement && document.activeElement.getAttribute("data-testid") === "victory-keep-name"));
  await name.fill("Duel");
  await shot(p, "C-naming");
  await p.keyboard.press("Enter");
  check("Enter: kept, said so", !!(await poll(async () => /Kept as “Duel”/i.test(await text(p, '[data-testid="victory-kept"]')), 2000)), await text(p, '[data-testid="victory-keep"]'));
  const saved = await stored(p, SAVED);
  check("...on this device, the duel's pieces", saved.length === 1 && saved[0].name === "Duel" && saved[0].sel.counts.turrito === 1 && saved[0].sel.counts.opa === 0 && saved[0].sel.counts.flaco === 0, JSON.stringify(saved).slice(0, 200));
  await shot(p, "C-kept");
  check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}

console.log("A in the Lab: its Rules line");
{
  const { p, ctx, errs } = await open("el-cabeza-lab.html?theme=neoBrutalist");
  await gateOn(p);
  await sheet(p);
  await p.locator('[data-testid="gate-law-slide"]').click();
  await p.locator('[data-testid="gate-play"]').click();
  await poll(() => armed(p), 8000);
  await p.waitForTimeout(1200);
  if (!(await n(p, '[data-testid="lab-rules-change"]'))) await p.locator('[data-testid="lab-hud"]').click({ position: { x: 6, y: 6 } });
  check("Save as preset under Change rules", !!(await poll(async () => (await n(p, '[data-testid="lab-save-preset"]')) > 0, 3000)));
  await p.locator('[data-testid="lab-save-preset"]').click();
  const field = p.locator('[data-testid="lab-save-name"]');
  check("tapped: the name filled in", !!(await poll(async () => (await field.count()) > 0, 2000)) && /Orthogonal slide/.test(await field.inputValue()), await field.inputValue().catch(() => ""));
  await shot(p, "lab-form");
  await p.locator('[data-testid="lab-save-go"]').click();
  check("Save: said so, and kept", !!(await poll(async () => /Saved “/.test(await text(p, '[data-testid="lab-saved"]')), 2000)) && (await stored(p, SAVED)).length === 1);
  check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}

console.log("One list everywhere: Futuris (the sphere's own world) keeps them in its shape");
{
  // (A game with Orthogonal slide, begun from the dock: Futuris's own way in.)
  const { p, ctx, errs } = await open("el-cabeza-futuris.html", { laws: { slide: true } });
  await poll(() => p.evaluate(() => !!window.__EC_TEST_SET_PIECES__), 30000);
  await p.waitForTimeout(1500);
  await openDockPanel(p);
  await p.locator("button", { hasText: /Begin Game/ }).first().click();
  await p.mouse.move(4, 400);
  check("a game begun", !!(await poll(() => armed(p), 10000)));
  await p.waitForTimeout(1200);
  if ((await p.locator('[data-testid="dock-panel"]').getAttribute("data-open").catch(() => null)) === "true") { await p.mouse.click(4, 400); await p.waitForTimeout(600); }
  check("its corner card offers Save as preset (no two buttons here: the sphere keeps them)", (await cornerCard(p)) && (await n(p, '[data-testid="corner-menu-save-preset"]')) === 1);
  await p.locator('[data-testid="corner-menu-save-preset"]').click();
  await poll(async () => (await n(p, '[data-testid="corner-menu-save-name"]')) > 0, 3000);
  await p.locator('[data-testid="corner-menu-save-go"]').click();
  await poll(async () => (await n(p, '[data-testid="corner-menu-saved"]')) > 0, 3000);
  const saved = await stored(p, SAVED);
  check("kept, the sphere's shape with it (its Saved presets read that)", saved.length === 1 && saved[0].selections && saved[0].selections.laws.slide === true && saved[0].selections.topologies.rows === 10, JSON.stringify(saved).slice(0, 200));
  check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}

console.log("The plain game: nothing to keep (El Cabeza is there for it)");
{
  const { p, ctx, errs } = await open("el-cabeza-luna.html");
  await gateOn(p);
  await p.locator('[data-testid="gate-standard"]').click();
  await poll(() => armed(p), 8000);
  await p.waitForTimeout(1200);
  check("no Save as preset on the classic game's card", (await cornerCard(p)) && (await n(p, '[data-testid="corner-menu-change-rules"]')) === 1 && (await n(p, '[data-testid="corner-menu-save-preset"]')) === 0);
  const recent = await stored(p, RECENT);
  check("...but it's a recent game all the same", recent.length === 1 && recent[0].sel.laws.punto === false && recent[0].sel.counts.flaco === 1);
  check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}

console.log("A on a foldable, by touch");
{
  const { p, ctx, errs } = await open("el-cabeza-cromo.html", { viewport: { width: 898, height: 930 }, touch: true, scale: SHOTS ? 2 : 1 });
  await gateOn(p);
  await sheet(p);
  await setCount(p, "flaco", 0);
  await setCount(p, "block1x3", 1);
  await p.locator('[data-testid="gate-play"]').tap();
  await poll(() => armed(p), 8000);
  await p.waitForTimeout(1500);
  const tab = p.locator('[data-testid="corner-menu-tab"]');
  const b = await tab.boundingBox();
  await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await p.waitForTimeout(250);
  await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await poll(async () => (await n(p, '[data-testid="corner-menu-card"]')) > 0, 4000);
  const link = p.locator('[data-testid="corner-menu-save-preset"]');
  await link.scrollIntoViewIfNeeded();
  const lb = await link.boundingBox();
  await p.touchscreen.tap(lb.x + lb.width / 2, lb.y + lb.height / 2);
  const field = p.locator('[data-testid="corner-menu-save-name"]');
  await poll(async () => (await field.count()) > 0, 3000);
  await p.waitForTimeout(400);
  const fit = await p.evaluate(() => {
    const f = document.querySelector('[data-testid="corner-menu-save-form"]'), r = f && f.getBoundingClientRect();
    const input = document.querySelector('[data-testid="corner-menu-save-name"]');
    return r ? { top: r.top, bottom: r.bottom, h: window.innerHeight, w: window.innerWidth, right: r.right, caret: input.selectionStart, len: input.value.length } : null;
  });
  check("the form in view on the screen", !!fit && fit.top >= 0 && fit.bottom <= fit.h + 1 && fit.right <= fit.w, JSON.stringify(fit));
  check("...the cursor at the name's end (a finger)", !!fit && fit.caret === fit.len, JSON.stringify(fit));
  await shot(p, "A-foldable");
  check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}

await browser.close();
console.log(fails ? `\n${fails} check(s) FAILED` : "\nall presets checks passed");
process.exit(fails ? 1 : 0);
