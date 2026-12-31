/* The title says which game it is (user, the badge at the top right of De
   Stijl ringed on a phone: "If it's standard rules, it should say El
   Cabeza. If there are *any* non-standard rules or pieces being used, then
   it should say Cabeza Nova."; themes/presets.js gameTitle, the chassis's
   gameName).

   gate    Cromo, by its two buttons: El Cabeza; Cabeza Nova as it comes
           (Punto on); and Cabeza Nova's menu with one thing chosen at a
           time: nothing at all (the standard game: El Cabeza), a second
           Turrito, a 9 x 10 board, a shuffled start. The rules card headed
           the same. On a phone the longer badge clear of the corner menu's
           tab, on the screen.
   worlds  Futuris, Lluvia, the store and the den: a game of Cabeza Nova
           played back, then one of El Cabeza, the title changing as they
           come; in Futuris each letter still in a span of its own.
   parrish Its title's a picture: the user's lettering for El Cabeza, the
           one made from it for Cabeza Nova, over the title and the rules
           card, in both looks.
   lab     The nine on a phone: Cabeza Nova, clear of the Lab's buttons;
           and the name painted on Swiss's page and New Typography's,
           painted again with it, and back.
   phone   Nova with the phone's bar: the title at the bar's end and the
           menu's heading, both.
   hand    Setting out by hand, a piece waiting off the board: El Cabeza.

   node tests/e2e-game-title.mjs
   node tests/e2e-game-title.mjs gate lab    only the parts named */
import { chromium } from "playwright";
import { gliding, reads } from "./at-rest.mjs";
import { encodeReplay, decodeReplay, checkReplay, VANILLA_LAWS } from "../engine/replay.js";
import { createInitialPieces, legalMovesFor } from "../engine/rules.js";
import { moveCost } from "../engine/constants.js";
import { standardSelections, defaultSelections } from "../themes/rules-selections.js";

const PARTS = ["gate", "worlds", "parrish", "lab", "phone", "hand"];
const want = process.argv.slice(2), on = (part) => !want.length || want.includes(part);
if (want.some((w) => !PARTS.includes(w))) { console.error(`the parts: ${PARTS.join(", ")}`); process.exit(2); }
let fails = 0;
const check = (name, ok, extra = "") => { console.log(`  ${ok ? "ok  " : "FAIL"} ${name}${!ok && extra ? "  " + extra : ""}`); if (!ok) fails++; return ok; };
const poll = async (fn, ms = 20000, step = 150) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) return null; await new Promise((r) => setTimeout(r, step)); } };
const DIST = "file:///home/user/el-cabeza-project/dist/";
const SHOTS = process.env.EC_SHOTS || null;
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--allow-file-access-from-files", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });

const EL = "EL CABEZA", NOVA = "CABEZA NOVA";
const DESK = { width: 1280, height: 800 }, PHONE = { width: 393, height: 860 };
/* A game to play back, one step long, from the engine: with the laws given, else the standard game. */
function replayOf(laws = {}) {
  const start = createInitialPieces();
  for (const piece of start.filter((p) => p.owner === "dark")) {
    const m = legalMovesFor(start, piece);
    for (const dir of Object.keys(m)) {
      if (moveCost(m[dir]) !== 1) continue;
      const code = encodeReplay({ rows: 10, cols: 10, laws: { ...VANILLA_LAWS, ...laws }, holes: [], missing: [], start, opener: "dark", turns: [[{ pieceId: piece.id, dir }]], winner: null });
      const back = decodeReplay(`Replay code: ${code}`), res = back && checkReplay(back);
      if (res && (res.ok || res.valid)) return code;
    }
  }
  return null;
}
const NOVA_GAME = replayOf({ punto: true }), EL_GAME = replayOf();
check("a game of each to play back, made from the engine", !!NOVA_GAME && !!EL_GAME);

async function open(file, { viewport = DESK, keep = {}, story = { owned: true, storeGone: true, ended: true } } = {}) {
  const touch = viewport.width < 1000;
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch });
  await ctx.addInitScript(([keep, story]) => {
    window.__EC_TEST_HOOKS__ = true;
    try {
      localStorage.setItem("el-cabeza:story", JSON.stringify(story));
      localStorage.setItem("el-cabeza:singularity-seen", "1");
      localStorage.setItem("el-cabeza:commercial-aired", "1");
      localStorage.setItem("el-cabeza:special-order-noted", "1"); // (its note in the den takes the taps)
      localStorage.setItem("el-cabeza:check-alert", "0");
      Object.entries(keep).forEach(([k, v]) => localStorage.setItem(k, v));
    } catch (e) { /* none kept */ }
  }, [keep, story]);
  const p = await ctx.newPage();
  p.setDefaultTimeout(30000);
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(DIST + file);
  return { ctx, p, errs, touch };
}
const id = (t) => `[data-testid="${t}"]`;
const n = (p, t) => p.locator(id(t)).count();
const armed = (p) => p.evaluate(() => window.__EC_TEST_ARMED__ === true);
// The title's words, the rules card's heading, and where the title is.
const title = (p) => p.evaluate(() => {
  const t = document.querySelector(".ec-title"), r = t.getBoundingClientRect(), tab = document.querySelector('[data-testid="corner-menu-tab"], [data-testid="lab-bar"]'), b = tab && tab.getBoundingClientRect();
  const hit = !!b && b.width > 0 && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top;
  return { says: t.textContent, name: t.dataset.name, card: (document.querySelector(".ec-rules-title") || {}).textContent, letters: [...t.querySelectorAll(".ec-letter")].map((e) => e.textContent).join(""), corner: !!t.closest(".ec-masthead-relocated"), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), w: innerWidth, hit };
});
const says = (p, words, ms = 8000) => poll(async () => { const t = await title(p); return t.says === words ? t : null; }, ms);
// In its corner, and there to stay. (Parrish painted by the processor, twice at once, took CI past 12 s.)
const inCorner = async (p) => { const there = (t) => t.corner && !t.gliding, t = await reads(p, async () => ({ ...(await title(p)), gliding: await gliding(p, ".ec-title") }), there, 40000); return there(t) ? t : null; };
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/title-${name}.png` }); };
const play = (p, code) => poll(() => p.evaluate((c) => !!window.__EC_TEST_REPLAY__ && window.__EC_TEST_REPLAY__(c, 1), code), 20000, 400);
async function press(p, t, touch) { const l = p.locator(id(t)).first(); await (touch ? l.tap() : l.click()); }

if (on("gate")) {
  const std = standardSelections();
  const GAMES = [
    ["El Cabeza's button", null, EL],
    ["Cabeza Nova's, as it comes (Punto on)", defaultSelections(), NOVA],
    ["Cabeza Nova's menu, everything standard", std, EL],
    ["...only a second Turrito", { ...std, counts: { ...std.counts, turrito: 2 } }, NOVA],
    ["...only a 9 x 10 board", { ...std, rows: 9 }, NOVA],
    ["...only a shuffled start", { ...std, random: true }, NOVA],
  ];
  for (const viewport of [DESK, PHONE]) {
    console.log(viewport === DESK ? "Cromo, by its two buttons" : "...on a phone, the badge beside the corner menu's tab");
    for (const [what, sel, words] of viewport === DESK ? GAMES : GAMES.slice(0, 2)) {
      const { ctx, p, errs, touch } = await open("el-cabeza-cromo.html", { viewport, keep: sel ? { "el-cabeza:nova-setup": JSON.stringify(sel) } : {} });
      await poll(async () => (await n(p, "gate-standard")) > 0, 30000);
      const before = await title(p);
      await press(p, sel ? "gate-nova" : "gate-standard", touch);
      if (sel) { await poll(async () => (await n(p, "gate-play")) > 0); await press(p, "gate-play", touch); }
      await poll(() => armed(p), 15000);
      const t = await says(p, words);
      check(`${what}: ${words}, the rules card headed the same`, !!t && t.card === words && before.says === EL, JSON.stringify({ before: before.says, now: await title(p) }));
      if (viewport === PHONE || words === NOVA) {
        const c = await inCorner(p);
        check(`...in the corner, on the screen, clear of the menu's tab (${c && `${c.left} to ${c.right} of ${c.w}`})`, !!c && c.says === words && c.left >= 0 && c.right <= c.w && !c.hit, JSON.stringify(c || await title(p)));
      }
      check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
      await ctx.close();
    }
  }
}

if (on("worlds")) {
  for (const [what, file, opening] of [
    ["Futuris", "el-cabeza-futuris.html"],
    ["Lluvia", "el-cabeza-lluvia.html", "lluvia-straight-to-board"],
    ["The store", "el-cabeza-tienda.html", "tienda-open-box"],
    ["The den", "el-cabeza-standard.html"],
  ]) {
    console.log(`${what}: a game of each played back`);
    const { ctx, p, errs } = await open(file);
    if (opening) await p.locator(id(opening)).click({ timeout: 60000 }).catch(() => {});
    await poll(() => p.evaluate(() => !!window.__EC_TEST_REPLAY__ && !!document.querySelector(".ec-title")), 40000);
    await p.waitForTimeout(1200);
    const at = await title(p);
    check(`before a game: ${EL}`, at.says === EL, JSON.stringify(at));
    await play(p, NOVA_GAME);
    const nova = await says(p, NOVA);
    check(`one with Punto on: ${NOVA}, the rules card headed the same`, !!nova && nova.card === NOVA, JSON.stringify(await title(p)));
    if (what === "Futuris") check("...each letter in a span of its own still", !!nova && nova.letters === "CABEZANOVA", JSON.stringify(nova));
    const c = await inCorner(p);
    check("...in the corner, on the screen", !!c && c.left >= 0 && c.right <= c.w && !c.hit, JSON.stringify(c || await title(p)));
    await shot(p, what.replace(/\W/g, ""));
    await play(p, EL_GAME);
    const el = await says(p, EL);
    check(`then the standard game: ${EL} again`, !!el && el.card === EL && (what !== "Futuris" || el.letters === "ELCABEZA"), JSON.stringify(await title(p)));
    check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
    await ctx.close();
  }
}

/* Parrish: its title's a picture, the user's own lettering of "el cabeza",
   so its words say nothing of what's seen. "Cabeza Nova" has one made from
   it (tools/parrish_title_nova.mjs): the letters as tall, the whole wider.
   (Its two looks side by side: each is slow to paint here.) */
if (on("parrish")) {
  console.log("Parrish: the lettering, in both looks");
  const drawn = (p) => p.evaluate(() => [".ec-title", ".ec-rules-title"].map((s) => { const e = document.querySelector(s), c = getComputedStyle(e), m = c.maskImage || c.webkitMaskImage || ""; return { mask: /^url\("data:image\/webp/.test(m) ? m.length : m.slice(0, 40), wide: +(e.offsetWidth / e.offsetHeight).toFixed(2), tall: +(e.offsetHeight / parseFloat(c.fontSize)).toFixed(1) }; }));
  const pictured = (d, wide) => typeof d.mask === "number" && Math.abs(d.wide - wide) < 0.12;
  await Promise.all([["Orinoco, on a computer", "orinoco", DESK], ["Watermark, on a phone", "watermark", PHONE]].map(async ([what, look, viewport]) => {
    const { ctx, p, errs } = await open(`el-cabeza-parrish.html?look=${look}`, { viewport });
    await poll(() => p.evaluate(() => !!window.__EC_TEST_REPLAY__ && !!document.querySelector(".ec-title")), 60000);
    await p.waitForTimeout(1200);
    await play(p, EL_GAME);
    await says(p, EL, 20000);
    await inCorner(p);
    const el = await drawn(p);
    check(`${what}: the standard game, the user's own, over the title and the rules card`, el.every((d) => pictured(d, 3.15)) && el[0].mask === el[1].mask, JSON.stringify(el));
    await shot(p, `parrish-${look}-el`);
    await play(p, NOVA_GAME);
    await says(p, NOVA, 20000);
    const c = await inCorner(p), nova = await drawn(p);
    check(`${what}: one with Punto on, Cabeza Nova's, over both, its letters the same size`, nova.every((d, i) => pictured(d, 4.19) && d.mask !== el[i].mask && Math.abs(d.tall - el[i].tall) <= 0.1) && nova[0].mask === nova[1].mask, JSON.stringify({ el, nova }));
    check(`${what}: ...in the corner, on the screen, clear of the menu's tab (${c && `${c.left} to ${c.right} of ${c.w}`})`, !!c && c.left >= 0 && c.right <= c.w && !c.hit, JSON.stringify(c || await title(p)));
    await shot(p, `parrish-${look}-nova`);
    await play(p, EL_GAME);
    await says(p, EL, 20000);
    await inCorner(p);
    const again = await drawn(p);
    check(`${what}: the standard game again, the user's own again`, JSON.stringify(again) === JSON.stringify(el), JSON.stringify(again));
    check(`${what}: no page errors`, errs.length === 0, errs.slice(0, 3).join(" | "));
    await ctx.close();
  }));
}

if (on("lab")) {
  console.log("The Lab's nine on a phone");
  {
    const { ctx, p, errs } = await open("el-cabeza-lab.html?theme=destijl", { viewport: PHONE });
    await poll(async () => (await n(p, "gate-nova")) > 0, 30000);
    await press(p, "gate-nova", true);
    await poll(async () => (await n(p, "gate-play")) > 0);
    await press(p, "gate-play", true);
    await poll(() => armed(p), 15000);
    check(`De Stijl, as in the user's picture (Punto on): ${NOVA}`, !!(await says(p, NOVA)), JSON.stringify(await title(p)));
    await inCorner(p);
    const ids = await p.evaluate(() => window.__LAB__.ids), bad = [];
    for (const d of [...ids.filter((x) => x !== "destijl"), "destijl"]) {
      await poll(() => p.evaluate(() => !window.__LAB__.busy()), 20000);
      await p.evaluate((x) => window.__LAB__.switchTo(x), d);
      await poll(() => p.evaluate((x) => window.__LAB__.id === x && !window.__LAB__.busy(), d), 20000);
      const c = await inCorner(p);
      if (!c || c.says !== NOVA || c.hit || c.left < 0 || c.right > c.w) bad.push(`${d} ${JSON.stringify(c)}`);
    }
    check(`in all of them, in the corner clear of the Lab's buttons (${ids.length})`, ids.length === 9 && bad.length === 0, bad.join("; "));
    await shot(p, "lab");
    check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
    await ctx.close();
  }
  // The name on the page beside the board: what's painted there, as a number.
  const painted = (p) => p.evaluate(() => {
    let c = null;
    window.__EC_TEST_THREE__().scene.traverse((o) => { const m = o.material && o.material.map; if (m && m.__named) c = m.image; });
    if (!c) return null;
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let h = 7;
    for (let i = 0; i < d.length; i += 4 * 53) h = (Math.imul(h, 31) + d[i] + d[i + 1] * 3 + d[i + 2] * 7) >>> 0;
    return h;
  });
  for (const [d, what] of [["swiss", "Swiss"], ["newTypography", "New Typography"]]) {
    console.log(`${what}: the name painted on its page`);
    const { ctx, p, errs } = await open(`el-cabeza-lab.html?theme=${d}`);
    await poll(async () => (await n(p, "gate-standard")) > 0, 30000);
    await press(p, "gate-standard", false);
    await poll(() => armed(p), 15000);
    // (Its own faces, when they come, paint it again too: gone round again if they came meanwhile.)
    let got = null;
    for (let i = 0; i < 3 && !(got && got.back === got.el); i++) {
      if (i) { await play(p, EL_GAME); await says(p, EL); await p.waitForTimeout(1500); }
      const el = await painted(p);
      await play(p, NOVA_GAME);
      await says(p, NOVA);
      const nova = await poll(async () => { const v = await painted(p); return v && v !== el ? v : null; }, 6000);
      await inCorner(p);
      await shot(p, d);
      await play(p, EL_GAME);
      await says(p, EL);
      await poll(async () => (await painted(p)) === el, 4000);
      got = { el, nova, back: await painted(p) };
    }
    check("painted again for Cabeza Nova, and back for El Cabeza", !!got.el && !!got.nova && got.back === got.el, JSON.stringify(got));
    check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
    await ctx.close();
  }
}

if (on("phone")) {
  console.log("Nova with the phone's bar");
  const { ctx, p, errs } = await open("el-cabeza-nova.html", { viewport: PHONE, story: { owned: true }, keep: { "el-cabeza:nova-layout": "bar" } });
  await poll(async () => (await n(p, "shell-menu-button")) > 0, 40000);
  await poll(() => p.evaluate(() => !!window.__DEN_LURE_SKIP__ && (window.__DEN_LURE_SKIP__(-600000), true)), 8000);
  for (const [code, words, name] of [[NOVA_GAME, NOVA, "Cabeza Nova"], [EL_GAME, EL, "El Cabeza"]]) {
    await play(p, code);
    const t = await says(p, words);
    const c = await inCorner(p);
    check(`${name} played back: the title at the bar's end, on the screen`, !!t && !!c && c.left >= 0 && c.right < c.w - 60, JSON.stringify(c || await title(p)));
    await shot(p, `phone-${name.replace(" ", "")}`);
    await press(p, "shell-menu-button", true);
    const head = await poll(async () => ((await n(p, "shell-menu-title")) ? await p.locator(id("shell-menu-title")).innerText() : null), 6000);
    check(`...its menu headed ${name}`, head === name, String(head));
    await press(p, "shell-menu-close", true);
    await poll(async () => !(await n(p, "shell-menu")), 4000);
  }
  check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}

if (on("hand")) {
  console.log("Setting out by hand (Cromo's El Cabeza)");
  const { ctx, p, errs } = await open("el-cabeza-cromo.html", { keep: { "el-cabeza:start-position": "hand" } });
  await poll(async () => (await n(p, "gate-standard")) > 0, 30000);
  await p.waitForTimeout(800);
  await press(p, "gate-standard", false);
  const setOut = () => p.evaluate(() => window.__EC_TEST_SET_OUT__);
  await poll(setOut, 8000);
  // (The camera at rest, so a piece is where it's drawn.)
  await p.waitForTimeout(2600);
  const s = await setOut(), at = (q, i) => q.pieces.find((x) => x.id === i), f = s && at(s, "dark-flaco"), side = s && s.side === "light" ? "light" : "dark";
  const pos = (i) => p.evaluate((i) => window.__EC_TEST_SCREEN_POS__(i), i);
  const a = await pos(`${side}-turrito`), b = await pos(`${side}-flaco`);
  await p.mouse.move(a.x, a.y); await p.mouse.down();
  for (let i = 1; i <= 12; i++) { await p.mouse.move(a.x + ((b.x - a.x) * i) / 12, a.y + ((b.y - a.y) * i) / 12); await p.waitForTimeout(25); }
  await p.waitForTimeout(150); await p.mouse.up(); await p.waitForTimeout(600);
  const now = await setOut(), t = await title(p);
  check(`the ${side} Flaco off the board, waiting: ${EL} still`, !!f && !!now && now.bench.length === 1 && t.says === EL, JSON.stringify({ bench: now && now.bench, says: t.says }));
  check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}

await browser.close();
console.log(fails ? `\nGAME TITLE E2E: ${fails} FAILED` : "\nGAME TITLE E2E PASSED");
process.exit(fails ? 1 : 0);
