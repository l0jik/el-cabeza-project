/* Room above the on-screen keyboard (chassis/keyboard-room.js; user, with a
   phone's screen recording: "When renaming a preset or a ruleset and you
   click in the text field on a slab phone, the keyboard comes up but you
   can't type anything and you can't see anything because the keyboard is
   covering the text box. So, in these sorts of situations, the text box
   should slide up to where you can see what you're typing.").

   The recording's screen first (the Lab's De Stijl, a game ended, Keep
   these rules) at its phone's size, with the keyboard told of in each way a
   phone may tell a page: by the browser's visual viewport (a tab), by the
   same in full screen, where Chrome's is short of the truth by the
   navigation bar and a bar of its own, not at all in full screen, by the Android app, and by the
   page itself made shorter. Then the other places a name or
   a code is typed: the Lab's Save as preset, the corner menu's, the setup
   sheet's star, a pasted replay, an online game's code (the dock's and the
   phone bar's), a save's code. (The store's and Futuris's own are in
   e2e-tienda and e2e-singularity; a real keyboard, on CI's Android:
   android-keyboard.mjs.) And a name typed slowly in the Lab's read-out,
   which folds itself away: not before it's done. And a finger on Save as
   the card moves under it. Screenshots in EC_SHOTS if set.

   node tests/e2e-keyboard.mjs
   node tests/e2e-keyboard.mjs tab full    only the parts named: tab, full,
                                           none, app, short, corner, sheets,
                                           bar, stay, press, mouse */
import { chromium } from "playwright";
import { openDockPanel } from "./dock-helpers.mjs";
import { frames, gliding, reads } from "./at-rest.mjs";

const PARTS = ["tab", "full", "none", "app", "short", "corner", "sheets", "bar", "stay", "press", "mouse"];
const want = process.argv.slice(2), on = (part) => !want.length || want.includes(part);
if (want.some((w) => !PARTS.includes(w))) { console.error(`the parts: ${PARTS.join(", ")}`); process.exit(2); }
let fails = 0;
const check = (name, ok, extra = "") => { console.log(`  ${ok ? "ok  " : "FAIL"} ${name}${!ok && extra ? "  " + extra : ""}`); if (!ok) fails++; return ok; };
const poll = async (fn, ms = 20000, step = 150) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) return null; await new Promise((r) => setTimeout(r, step)); } };
const SHOTS = process.env.EC_SHOTS || null;
const DIST = "file:///home/user/el-cabeza-project/dist/";
const PHONE = { width: 393, height: 860 }, KB = 414; // (the recording's: 1080 x 2364 at 2.75, its keyboard's top at 446)
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--autoplay-policy=no-user-gesture-required", "--allow-file-access-from-files", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });

/* A phone, and its keyboard: window.__kb(px) says how much of the page it
   covers, the way `says` tells a page ("tab": the visual viewport; "full":
   the same, less two bars of 48, as Chrome's in full screen; "app":
   the Android app's word; "none": nothing says). */
async function open(file, says, { viewport = PHONE, touch = true, bar = false } = {}) {
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: SHOTS ? 2 : 1 });
  await ctx.addInitScript(({ says, bar }) => {
    window.__EC_TEST_HOOKS__ = true;
    try {
      if (!sessionStorage.getItem("seeded")) {
        sessionStorage.setItem("seeded", "1");
        Object.keys(localStorage).filter((k) => k.startsWith("el-cabeza:")).forEach((k) => localStorage.removeItem(k));
        localStorage.setItem("el-cabeza:story", JSON.stringify(bar ? { owned: true } : { owned: true, storeGone: true, ended: true }));
        localStorage.setItem("el-cabeza:check-alert", "0");
        // (At home in Nova, its phone bar chosen, not its floating piece.)
        if (bar) localStorage.setItem("el-cabeza:nova-layout", "bar"); else localStorage.setItem("el-cabeza:singularity-seen", "1");
      }
    } catch (e) { /* none */ }
    let covers = 0;
    const view = new EventTarget();
    Object.defineProperties(view, { height: { get: () => innerHeight - (says === "tab" ? covers : says === "full" && covers ? covers - 96 : 0) }, width: { get: () => innerWidth }, offsetTop: { get: () => 0 }, offsetLeft: { get: () => 0 }, pageTop: { get: () => 0 }, pageLeft: { get: () => 0 }, scale: { get: () => 1 } });
    Object.defineProperty(window, "visualViewport", { configurable: true, value: view });
    window.__kb = (px) => {
      covers = px;
      if (says === "tab" || says === "full") view.dispatchEvent(new Event("resize"));
      if (says === "app") window.dispatchEvent(new CustomEvent("el-cabeza:keyboard", { detail: { height: px } }));
      // (Drawn over the page, for the pictures.)
      let k = document.getElementById("test-keyboard");
      if (!k) { k = document.createElement("div"); k.id = "test-keyboard"; k.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:2147483000;background:#23272b;color:#9aa0a6;font:14px/3 system-ui;text-align:center;pointer-events:none"; k.textContent = "keyboard"; document.body.appendChild(k); }
      k.style.display = px ? "block" : "none"; k.style.height = `${px}px`;
    };
  }, { says, bar });
  const p = await ctx.newPage();
  p.withMouse = !touch;
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(DIST + file);
  return { p, ctx, errs };
}
const id = (t) => `[data-testid="${t}"]`;
const n = (p, t) => p.locator(id(t)).count();
const box = (p, t) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; }, id(t));
const still = async (p, t) => { let was = null; return poll(async () => { await frames(p); const b = JSON.stringify(await box(p, t)), same = b === was && !(await gliding(p, id(t))); was = b; return same; }, 8000, 150); };
// Slid by nothing any more: the card back where it was.
const slidBack = (p, t) => poll(() => p.evaluate((s) => !document.querySelector(s).style.translate, id(t)), 8000);
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/keyboard-${name}.png` }); };
const tap = async (p, t) => { const l = p.locator(id(t)).first(); await l.scrollIntoViewIfNeeded().catch(() => {}); await (p.withMouse ? l.click() : l.tap()); };
const armed = (p) => poll(() => p.evaluate(() => window.__EC_TEST_ARMED__ === true), 20000);
// Really there to be seen, not scrolled out of its card's own view: what a finger at its middle would press.
const seen = (p, t) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!at && e.contains(at); }, id(t));
// The field, whole and with its buttons, between the screen's top and the keyboard.
async function clear(p, name, field, buttons = [], top = PHONE.height - KB) {
  // (Waited for: on a busy machine the slide's first frame can be a while coming, and a field not yet moving looks still.)
  await poll(async () => { await still(p, field); const r = await box(p, field); return !!r && r.top >= 0 && r.bottom <= top && (await seen(p, field)); }, 6000, 200);
  const f = await box(p, field);
  check(`${name}: the field in view above the keyboard`, !!f && f.top >= 0 && f.bottom <= top && (await seen(p, field)), JSON.stringify({ field: f, keyboard: top, seen: await seen(p, field) }));
  for (const b of buttons) { const r = await box(p, b); check(`...with its ${b.replace(/^.*-/, "")} button`, !!r && r.top >= 0 && r.bottom <= top && (await seen(p, b)), JSON.stringify({ [b]: r, keyboard: top, seen: await seen(p, b) })); }
}

/* ------------------------------------------- the recording's screen */
async function begun(p) {
  await poll(async () => (await n(p, "reality-gate")) > 0, 30000);
  if (!(await n(p, "gate-sheet"))) { await poll(async () => (await n(p, "gate-nova")) > 0, 6000); await tap(p, "gate-nova"); }
  await poll(async () => (await n(p, "gate-sheet")) > 0, 6000);
  await tap(p, "gate-law-slide");
  await tap(p, "gate-play");
  await armed(p);
  await p.waitForTimeout(1200);
}
const T = (i, owner, row, col) => ({ id: i, type: "turrito", owner, row, col, w: 1, h: 1, z: 1 });
const C = (i, owner, row, col) => ({ id: i, type: "cabeza", owner, row, col, w: 1, h: 1, z: 1 });
async function ended(p) {
  const dark = (await p.locator(id("turn-status")).first().getAttribute("data-side")) === "dark";
  await p.evaluate((l) => window.__EC_TEST_SET_PIECES__(l), [C("dark-cabeza", "dark", dark ? 8 : 4, 4), T("dark-turrito", "dark", 0, 0), C("light-cabeza", "light", dark ? 5 : 1, 6), T("light-turrito", "light", 9, 9)]);
  await p.waitForTimeout(500);
  for (let i = 0; i < 8; i++) {
    await p.evaluate(([i, d]) => window.__EC_TEST_MOVE__(i, d), dark ? ["dark-cabeza", "S"] : ["light-cabeza", "N"]);
    if (await poll(async () => (await p.locator(id("victory-backdrop")).getAttribute("data-open")) === "true", 3000)) break;
  }
  await p.waitForTimeout(700);
}
const WAYS = [["tab", "in a tab (the visual viewport shortened)"], ["full", "in full screen (Chrome's view, short by two bars)"], ["none", "in full screen, no one saying"], ["app", "in the Android app"], ["short", "the page itself made shorter"]];
for (const [says, what] of WAYS.filter(([w]) => on(w))) {
  console.log(`The end-of-game card, De Stijl, ${what}`);
  const { p, ctx, errs } = await open("el-cabeza-lab.html?theme=destijl", says);
  await begun(p);
  await ended(p);
  const rest = await box(p, "victory-placard");
  if (says === "tab") await p.evaluate(() => document.exitFullscreen && document.fullscreenElement && document.exitFullscreen());
  if (says === "full" || says === "none") check("(the page is in full screen)", !!(await poll(() => p.evaluate(() => !!document.fullscreenElement), 4000)));
  await tap(p, "victory-keep-rules");
  await poll(async () => (await n(p, "victory-keep-name")) > 0, 3000);
  const before = await box(p, "victory-keep-name");
  await shot(p, `${says}-1-before`);
  if (says !== "short") check("(where the card stands, the keyboard would cover the field)", before.bottom > PHONE.height - KB, JSON.stringify(before));
  if (says === "short") await p.setViewportSize({ width: PHONE.width, height: PHONE.height - KB });
  else await p.evaluate((px) => window.__kb(px), KB);
  if (says === "none") await p.waitForTimeout(900);
  await clear(p, "the keyboard up", "victory-keep-name", ["victory-keep-cancel", "victory-keep-save"]);
  await shot(p, `${says}-2-up`);
  const up = await box(p, "victory-placard");
  if (says === "none") {
    // (A tap to move the cursor: no word still, and the card doesn't go down and up again under the finger.)
    await tap(p, "victory-keep-name");
    const moved = [];
    for (let i = 0; i < 10; i++) { await p.waitForTimeout(100); const b = await box(p, "victory-placard"); if (Math.abs(b.top - up.top) > 1) moved.push(b.top); }
    check("another tap in it: the card stays put", !moved.length, JSON.stringify({ was: up.top, moved }));
  }
  await p.locator(id("victory-keep-name")).fill("");
  await p.keyboard.type("Friday night");
  check("typed: it shows, and the card stays put", (await p.locator(id("victory-keep-name")).inputValue()) === "Friday night" && (await still(p, "victory-placard")) && JSON.stringify(await box(p, "victory-placard")) === JSON.stringify(up));
  if (says === "tab" || says === "full" || says === "app") {
    await p.evaluate(() => window.__kb(0));
    const isDown = (b) => !!b && Math.abs(b.top - before.top) <= 1, down = await reads(p, () => box(p, "victory-keep-name"), isDown);
    check("the keyboard put away, the field still chosen: the card back in its place", isDown(down), JSON.stringify({ before, down }));
    await p.evaluate((px) => window.__kb(px), KB);
    await clear(p, "and up again", "victory-keep-name", ["victory-keep-save"]);
  }
  await tap(p, "victory-keep-save");
  if (says === "short") await p.setViewportSize(PHONE); else await p.evaluate(() => window.__kb(0));
  check("Save, tapped where it had slid to: kept", !!(await poll(async () => /Kept as “Friday night”/i.test(await p.locator(id("victory-kept")).innerText()), 3000)));
  const inMiddle = (a) => Math.abs(a.mid - (rest.top + rest.bottom) / 2) <= 1 && !a.translate;
  const after = await reads(p, () => p.evaluate((s) => { const e = document.querySelector(s); const r = e.getBoundingClientRect(); return { mid: (r.top + r.bottom) / 2, translate: e.style.translate }; }, id("victory-placard")), inMiddle);
  check("...and the card back in the middle", inMiddle(after), JSON.stringify({ rest, after }));
  check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));

  if (says === "app") {
    console.log("The Lab's Save as preset, on its read-out");
    await p.keyboard.press("Escape");
    await p.evaluate(() => { const e = [...document.querySelectorAll("button")].find((b) => /^New Game$/i.test(b.textContent.trim()) && b.closest('[data-testid="victory-placard"]')); if (e) e.click(); });
    await poll(async () => (await n(p, "gate-sheet")) > 0 || (await n(p, "gate-nova")) > 0 || (await p.evaluate(() => window.__EC_TEST_ARMED__ === true)), 8000);
    await p.evaluate(() => localStorage.removeItem("el-cabeza:configurations"));
    await p.goto(DIST + "el-cabeza-lab.html?theme=destijl");
    await begun(p);
    if (!(await n(p, "lab-rules-change"))) await p.locator(id("lab-hud")).tap({ position: { x: 20, y: 20 } });
    await poll(async () => (await n(p, "lab-save-preset")) > 0, 4000);
    // Its own place, before a name's being typed: with nothing said of a keyboard, one's guessed at 0.7 s after a finger's in the
    // field (keyboard-room.js LATE_MS), and the read-out slides up. (Looked at after that by a slow machine, CI 53010600460, the
    // slide was taken for its place.) At rest: the same a second and more apart, its coming up and being measured again over.
    const shiftOf = () => p.evaluate(() => document.querySelector('[data-testid="lab-hud"]').style.translate);
    let hud = null, shift = "";
    await poll(async () => {
      const was = JSON.stringify([await box(p, "lab-hud"), await shiftOf()]);
      await p.waitForTimeout(1300);
      hud = await box(p, "lab-hud"); shift = await shiftOf();
      return was === JSON.stringify([hud, shift]);
    }, 15000);
    if (!(await n(p, "lab-save-preset"))) await p.locator(id("lab-hud")).tap({ position: { x: 20, y: 20 } }); // (folded by itself meanwhile)
    await poll(async () => (await n(p, "lab-save-preset")) > 0, 4000);
    await tap(p, "lab-save-preset");
    await poll(async () => (await n(p, "lab-save-name")) > 0, 3000);
    await still(p, "lab-save-name");
    check("(the read-out has a shift of its own, putting it in its corner)", /px/.test(shift) && hud.top >= 0, JSON.stringify({ hud, shift }));
    await p.evaluate((px) => window.__kb(px), KB);
    await clear(p, "the keyboard up", "lab-save-name", ["lab-save-cancel", "lab-save-go"]);
    await shot(p, "lab-save");
    // (The screen changing puts it back in its corner meanwhile: slid clear again.)
    await p.evaluate(() => window.dispatchEvent(new Event("resize")));
    await p.waitForTimeout(600);
    await clear(p, "...put back in its corner by itself, and slid clear again", "lab-save-name", ["lab-save-go"]);
    await p.evaluate(() => { window.__kb(0); document.activeElement.blur(); });
    const isBack = (r) => r.shift === shift && Math.abs(r.top - hud.top) <= 1, now = await reads(p, async () => ({ ...(await box(p, "lab-hud")), shift: await shiftOf() }), isBack);
    check("left: the read-out back where it was, its own shift with it", isBack(now), JSON.stringify({ hud, shift, now }));
    check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  }
  await ctx.close();
}

/* ------------------------------------------------- the other places */
if (on("corner")) {
  console.log("The corner menu's Save as preset, and the setup sheet's star (Cromo)");
  const { p, ctx, errs } = await open("el-cabeza-cromo.html", "app");
  await begun(p);
  for (let i = 0; i < 4 && !(await n(p, "corner-menu-card")); i++) { await tap(p, "corner-menu-tab"); await p.waitForTimeout(500); }
  await tap(p, "corner-menu-save-preset");
  await poll(async () => (await n(p, "corner-menu-save-name")) > 0, 3000);
  await still(p, "corner-menu-save-name");
  await p.evaluate((px) => window.__kb(px), KB);
  await clear(p, "the keyboard up", "corner-menu-save-name", ["corner-menu-save-cancel", "corner-menu-save-go"]);
  await shot(p, "corner-menu");
  await p.evaluate(() => window.__kb(0));
  await tap(p, "corner-menu-save-cancel");
  check("Cancel: the card back where it was", !!(await slidBack(p, "corner-menu")));
  await still(p, "corner-menu");
  await tap(p, "corner-menu-change-rules");
  await poll(async () => (await n(p, "change-rules-yes")) > 0, 4000);
  await tap(p, "change-rules-yes");
  if (!(await n(p, "gate-sheet"))) { await poll(async () => (await n(p, "gate-nova")) > 0, 6000); await tap(p, "gate-nova"); }
  await poll(async () => (await n(p, "gate-recent-0-star")) > 0, 6000);
  await tap(p, "gate-recent-0-star");
  await poll(async () => (await n(p, "gate-keep-name")) > 0, 3000);
  // (Scrolled so it's low in the sheet, as a long list has it.)
  await p.evaluate(() => { const f = document.querySelector('[data-testid="gate-keep-name"]'); f.scrollIntoView({ block: "end" }); });
  await still(p, "gate-keep-name");
  await tap(p, "gate-keep-name");
  await p.evaluate((px) => window.__kb(px), KB);
  await clear(p, "the setup sheet's star, the keyboard up", "gate-keep-name", ["gate-keep-cancel", "gate-keep-save"]);
  await shot(p, "gate-keep");
  await p.evaluate(() => { window.__kb(0); document.activeElement.blur(); });
  check("...left: the sheet back where it was", !!(await slidBack(p, "gate-sheet")));
  check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}

if (on("sheets")) {
  console.log("A replay pasted, a save's code, an online game's code (Standard)");
  const { p, ctx, errs } = await open("el-cabeza-standard.html?relay=ws%3A%2F%2F127.0.0.1%3A9", "app");
  await poll(() => p.evaluate(() => !!window.__EC_TEST_SET_PIECES__), 30000);
  await p.waitForTimeout(1200);
  // (Always there, faded out: brought up as their buttons do, by what each listens for.)
  for (const [name, opener, field, sheet, buttons] of [
    ["a pasted replay", "open-replay", "replay-text", "replay-sheet", []],
    ["a save's code", "open-saves", "saves-code-input", "saves-sheet", []],
  ]) {
    await openDockPanel(p).catch(() => {});
    if (!(await poll(async () => (await n(p, opener)) > 0, 3000))) { check(`${name}: its button`, false, opener); continue; }
    await p.evaluate((s) => document.querySelector(s).click(), id(opener));
    await poll(() => p.evaluate((s) => { const e = document.querySelector(s); return !!e && getComputedStyle(e.parentElement).visibility === "visible"; }, id(sheet)), 4000);
    await still(p, field);
    await tap(p, field);
    await p.evaluate((px) => window.__kb(px), KB);
    await clear(p, name, field, buttons);
    await shot(p, field);
    await p.evaluate(() => { window.__kb(0); document.activeElement.blur(); });
    await p.keyboard.press("Escape");
    await p.waitForTimeout(500);
  }
  await openDockPanel(p).catch(() => {});
  if (await n(p, "online-code-input") === 0) await p.evaluate(() => { const b = document.querySelector('[data-opponent="online"]'); if (b) b.click(); });
  await poll(async () => (await n(p, "online-join-view")) > 0, 3000);
  await p.evaluate(() => { const b = document.querySelector('[data-testid="online-join-view"]'); if (b) b.click(); });
  if (check("an online game's code: its field", !!(await poll(async () => (await n(p, "online-code-input")) > 0, 3000)))) {
    await still(p, "online-code-input");
    await tap(p, "online-code-input");
    await p.evaluate((px) => window.__kb(px), KB);
    await clear(p, "an online game's code", "online-code-input");
    await shot(p, "online-code");
  }
  check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}

if (on("bar")) {
  console.log("An online game's code on the phone's bar (Nova)");
  const { p, ctx, errs } = await open("el-cabeza-nova.html?relay=ws%3A%2F%2F127.0.0.1%3A9", "app", { bar: true });
  await poll(async () => (await n(p, "shell-bar")) > 0, 30000);
  await p.evaluate(() => window.__DEN_LURE_SKIP__ && window.__DEN_LURE_SKIP__(-600000)).catch(() => {});
  await p.waitForTimeout(1500);
  // (Pressed till what it brings is there: the bar's switches wait a moment as the page opens.)
  const press = (sel, brings) => poll(async () => { await p.evaluate((s) => { const b = document.querySelector(s); if (b && !b.disabled) b.click(); }, sel); await p.waitForTimeout(400); return (await n(p, brings)) > 0; }, 15000, 400);
  await press('[data-testid="shell-opponent"] [data-value="online"]', "shell-online-join-view");
  await press('[data-testid="shell-online-join-view"]', "shell-online-code-input");
  if (check("its field", !!(await poll(async () => (await n(p, "shell-online-code-input")) > 0, 5000)))) {
    await still(p, "shell-online-code-input");
    await tap(p, "shell-online-code-input");
    await p.evaluate((px) => window.__kb(px), KB);
    await clear(p, "the keyboard up", "shell-online-code-input", ["shell-online-join"]);
    await shot(p, "shell-online-code");
  }
  check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}

/* The Lab's read-out folds itself away twelve seconds after the last tap on
   it, and as a mouse goes off it; Save as preset's name is typed in it. It
   went from under a name typed slowly, and the name with it: a phone's own
   keyboard is no tap of the page's (found by CI's run 52044968362, slow
   enough to be caught by it). */
if (on("stay")) {
  console.log("A name typed slowly in the Lab's read-out: it stays up till that's done");
  const said = (p) => p.evaluate((s) => { const e = document.querySelector(s); return e ? e.value + (document.activeElement === e ? "" : ", the cursor elsewhere") : "no field"; }, id("lab-save-name"));
  const folded = (p, ms) => poll(async () => (await p.evaluate((s) => document.querySelector(s).dataset.compact, id("lab-hud"))) === "small", ms);
  const naming = async (p) => { await poll(async () => (await n(p, "lab-save-preset")) > 0, 6000); await tap(p, "lab-save-preset"); await poll(async () => (await n(p, "lab-save-name")) > 0, 3000); await p.locator(id("lab-save-name")).fill("Fri"); };
  const phone = async () => {
    const { p, ctx, errs } = await open("el-cabeza-lab.html?theme=destijl", "app");
    await begun(p);
    await p.locator(id("lab-hud")).tap({ position: { x: 20, y: 20 } });
    await naming(p);
    await p.evaluate((px) => window.__kb(px), KB);
    await p.waitForTimeout(14000);
    await p.keyboard.type("day");
    check("a phone, fourteen seconds after the last tap: the field still there, the name as typed", (await said(p)) === "Friday", await said(p));
    await p.evaluate(() => { window.__kb(0); document.activeElement.blur(); });
    const early = await folded(p, 5000);
    check("...left: up a while longer, and then folded by itself", !early && !!(await folded(p, 20000)), JSON.stringify({ early }));
    check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
    await ctx.close();
  };
  const computer = async () => {
    const { p, ctx, errs } = await open("el-cabeza-lab.html?theme=destijl", "none", { viewport: { width: 1366, height: 768 }, touch: false });
    await begun(p);
    const over = async () => { const b = await p.locator(id("lab-hud")).boundingBox(); await p.mouse.move(b.x + 20, b.y + 20, { steps: 3 }); }, off = () => p.mouse.move(1000, 640, { steps: 4 });
    await over();
    await naming(p);
    await off();
    await p.waitForTimeout(2500);
    await p.keyboard.type("day");
    check("a computer, the mouse gone off it: the field still there, the name as typed", (await said(p)) === "Friday", await said(p));
    await p.keyboard.press("Enter");
    check("...Enter: saved, said so, and then folded by itself", !!(await poll(async () => /Saved “Friday”/.test(await p.locator(id("lab-saved")).innerText()), 3000)) && !!(await folded(p, 12000)));
    await over();
    check("...the mouse on it again and off, nothing being typed: folded at once", !(await folded(p, 1500)) && (await off(), !!(await folded(p, 1500))));
    check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
    await ctx.close();
  };
  await Promise.all([phone(), computer()]);
}

/* A finger on Save, and the card moved before its click comes: in full
   screen, Android 16's Chrome 134 makes the page 72 px shorter as a finger
   touches it with the keyboard up, so the card stood 36 px higher and the
   click fell below the button (CI's emulator, run 52049444742: four of six
   times, once before the page had heard of the finger). The press is the
   button's all the same; a finger drawn off it, or on nothing, is none. */
if (on("press")) {
  console.log("A finger on Save as the card moves under it");
  const one = async (name, how, kept) => {
    const { p, ctx, errs } = await open("el-cabeza-lab.html?theme=destijl", "app");
    const cdp = await ctx.newCDPSession(p), touch = (type, at) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at ? [at] : [] });
    await begun(p);
    await ended(p);
    // (The page's clock, and what it does by it, can be held from the card's moving to the finger's landing: a few milliseconds on a phone, half a second on a busy machine.)
    await p.evaluate(() => {
      const every = window.setInterval.bind(window), now = performance.now.bind(performance);
      window.__held = null;
      window.setInterval = (f, ms, ...a) => every(() => { if (window.__held === null) f(...a); }, ms);
      performance.now = () => (window.__held === null ? now() : window.__held);
    });
    await tap(p, "victory-keep-rules");
    await poll(async () => (await n(p, "victory-keep-name")) > 0, 3000);
    await p.evaluate((px) => window.__kb(px), KB);
    await poll(async () => { await still(p, "victory-placard"); const r = await box(p, "victory-keep-save"); return !!r && r.bottom <= PHONE.height - KB; }, 6000);
    await p.waitForTimeout(400);
    const at = await p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; }, id("victory-keep-save"));
    await p.evaluate(() => { const log = (window.__presses = []); for (const k of ["pointerdown", "click"]) window.addEventListener(k, (e) => log.push(`${k} on ${(e.target.closest("[data-testid]") || e.target).dataset.testid || e.target.tagName}${e.isTrusted ? "" : " (passed on)"}`), true); });
    await how({ p, at, touch, shorter: () => p.setViewportSize({ width: PHONE.width, height: PHONE.height - 72 }) });
    const got = !!(await poll(async () => (await n(p, "victory-kept")) > 0, kept ? 5000 : 1500));
    check(`${name}: ${kept ? "kept" : "nothing kept"}`, got === kept, JSON.stringify(await p.evaluate(() => window.__presses)));
    check("...no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
    await ctx.close();
  };
  await Promise.all([
    one("the page made shorter between the finger's touch and its lifting", async ({ at, touch, shorter }) => { await touch("touchStart", at); await shorter(); await new Promise((r) => setTimeout(r, 90)); await touch("touchEnd"); }, true),
    // (The card's own margin: moved, and nothing says so.)
    one("the card moved just before the finger came", async ({ p, at, touch }) => {
      await p.evaluate((s) => { window.__held = performance.now(); document.querySelector(s).style.marginTop = "-72px"; }, id("victory-placard"));
      await touch("touchStart", at);
      await touch("touchEnd");
      await p.evaluate(() => { window.__held = null; });
    }, true),
    // (The keyboard come a little higher, and the card slides up from it: the finger was on its way to where Save stood.)
    one("the card slid just before the finger came", async ({ p, at, touch }) => {
      await p.evaluate((px) => { window.__held = performance.now(); window.__kb(px); }, KB + 72);
      await p.waitForTimeout(150);
      await touch("touchStart", at);
      await touch("touchEnd");
      await p.evaluate(() => { window.__held = null; });
    }, true),
    one("a finger on the card's own ground beside it, the page made shorter", async ({ at, touch, shorter }) => { await touch("touchStart", { x: at.x, y: at.y + 32 }); await shorter(); await touch("touchEnd"); }, false),
  ]);
}

if (on("mouse")) {
  console.log("On a computer, with a mouse: nothing slides");
  const { p, ctx, errs } = await open("el-cabeza-lab.html?theme=destijl", "none", { viewport: { width: 1280, height: 800 }, touch: false });
  await begun(p);
  await ended(p);
  await p.locator(id("victory-keep-rules")).click();
  await poll(async () => (await n(p, "victory-keep-name")) > 0, 3000);
  check("(in full screen, as a click takes it)", await p.evaluate(() => !!document.fullscreenElement));
  const at = await box(p, "victory-placard");
  await p.waitForTimeout(1200);
  check("the card stays where it is", JSON.stringify(await box(p, "victory-placard")) === JSON.stringify(at) && !(await p.evaluate(() => document.querySelector('[data-testid="victory-placard"]').style.translate)));
  check("a name can be picked with the mouse and written over", await p.evaluate(() => { const i = document.querySelector('[data-testid="victory-keep-name"]'); return getComputedStyle(i).userSelect === "text" && getComputedStyle(document.querySelector('[data-testid="victory-rules-name"], [data-testid="victory-keep"]')).userSelect === "none" && i.selectionEnd - i.selectionStart === i.value.length; }));
  check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}

await browser.close();
console.log(fails ? `\nKEYBOARD E2E FAILED (${fails})` : "\nKEYBOARD E2E PASSED");
process.exit(fails ? 1 : 0);
