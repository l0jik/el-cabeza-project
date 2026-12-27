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
   android-keyboard.mjs.) Screenshots in EC_SHOTS if set.

   node tests/e2e-keyboard.mjs
   node tests/e2e-keyboard.mjs tab full    only the parts named: tab, full,
                                           none, app, short, corner, sheets,
                                           bar, mouse */
import { chromium } from "playwright";
import { openDockPanel } from "./dock-helpers.mjs";
import { frames, gliding, reads } from "./at-rest.mjs";

const PARTS = ["tab", "full", "none", "app", "short", "corner", "sheets", "bar", "mouse"];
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
const tap = async (p, t) => { const l = p.locator(id(t)).first(); await l.scrollIntoViewIfNeeded().catch(() => {}); await l.tap(); };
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
    await tap(p, "lab-save-preset");
    await poll(async () => (await n(p, "lab-save-name")) > 0, 3000);
    await still(p, "lab-save-name");
    const shiftOf = () => p.evaluate(() => document.querySelector('[data-testid="lab-hud"]').style.translate);
    const hud = await box(p, "lab-hud"), shift = await shiftOf();
    check("(the read-out has a shift of its own, putting it in its corner)", /px/.test(shift), shift);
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

if (on("mouse")) {
  console.log("On a computer, with a mouse: nothing slides");
  const { p, ctx, errs } = await open("el-cabeza-lab.html?theme=destijl", "none", { viewport: { width: 1280, height: 800 }, touch: false });
  await poll(async () => (await n(p, "reality-gate")) > 0, 30000);
  if (!(await n(p, "gate-sheet"))) { await poll(async () => (await n(p, "gate-nova")) > 0, 6000); await p.locator(id("gate-nova")).click(); }
  await poll(async () => (await n(p, "gate-sheet")) > 0, 6000);
  await p.locator(id("gate-law-slide")).click();
  await p.locator(id("gate-play")).click();
  await armed(p);
  await p.waitForTimeout(1200);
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
