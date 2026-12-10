/* Cromo's pieces, recorded steel (user: "Piece sounds need to be redone. I
   don't know if we need to like search in an outside sound database, but
   the sounds we currently have just sound too artificial. And as far as
   the not allowed move sound, that's fine. ... They sound too, I don't
   know, 8-bit"). themes/cromo-sounds.js, tools/cromo_sounds.mjs and
   cromo-audio.js.

   The weight rules and the recordings' layout, then the page, served over
   http (as GitHub Pages serves it: a page opened from disk can't fetch the
   recordings beside it):
   - its recordings fetched (the Opus twins) and decoded;
   - a landing pitched by the face it comes down on and the piece's
     weight, louder the heavier, heavy steel under the heaviest: the Flaco
     on its end higher than on its side, the Opa lowest and loudest;
   - a roll silent till it lands (nothing played as a piece tips);
   - the Cabeza's slide: a short scrape as the glide starts, nothing
     struck (cromo.js slidesGlide);
   - all of it short (user: "I like the new sounds, but I want them to be
     more abbreviated"): each landing damped, the heaviest the longest
     and still gone 30 dB in 0.3 s;
   - a block rolled onto the other side's Cabeza: the crush, recorded;
   - the About card credits the recordings;
   - no page errors.
   node tests/e2e-cromo-sound.mjs */
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openDockPanel } from "./dock-helpers.mjs";
import { landingRate, landingLevel, heavyShare, slideRate, landingDamp, HOLD, SLIDE_SHARE, HITS, HIT_COUNT, HIT_SLOT, SLIDES, SLIDES_LENGTH, XFADE, CROMO_FILES } from "../themes/cromo-sounds.js";
import * as cromo from "../themes/cromo.js";

let fails = 0;
const check = (name, ok, extra = "") => { console.log(`  ${ok ? "ok  " : "FAIL"} ${name}${!ok && extra ? "  " + extra : ""}`); if (!ok) fails++; };
const poll = async (fn, ms = 8000, step = 200) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) return null; await new Promise((r) => setTimeout(r, step)); } };

console.log("the weight rules");
{
  check("a single cube lands a touch over the recording, an Opa flat about two thirds of it, within an octave", Math.abs(landingRate(1, 1) - 1.08) < 1e-9 && Math.abs(landingRate(8, 4) - 1.08 / Math.pow(8, 0.22)) < 1e-9 && landingRate(8, 4) / landingRate(1, 1) > 0.5);
  check("on its end a Flaco lands higher than on its side (the face)", landingRate(2, 1) > landingRate(2, 2) * 1.1);
  check("heavier, lower: one cube, two, four, eight", landingRate(1, 1) > landingRate(2, 2) && landingRate(2, 2) > landingRate(4, 4) && landingRate(4, 4) > landingRate(8, 4));
  check("louder for its cubes: 0.85 a cube to 1 an Opa", Math.abs(landingLevel(1) - 0.85) < 1e-9 && Math.abs(landingLevel(8) - 1) < 1e-9 && landingLevel(2) < landingLevel(4));
  check("heavy steel under it: none for a cube or two, all of it for the heaviest", heavyShare(1) === 0 && heavyShare(2) === 0 && heavyShare(4) > 0 && heavyShare(4) < 1 && heavyShare(8) === 1);
  check("a heavier piece slides lower", slideRate(8) < slideRate(2) && slideRate(2) < slideRate(1));
  // Short (user: "I like the new sounds, but I want them to be more
  // abbreviated"): a hit's ring damped after its strike, gone 30 dB in
  // HOLD + 3.45 time constants.
  const gone = (d) => HOLD + d * Math.log(Math.pow(10, 30 / 20));
  check(`short: a cube's landing gone 30 dB in ${gone(landingDamp(1, 1)).toFixed(2)} s, an Opa's flat in ${gone(landingDamp(8, 4)).toFixed(2)} s`, gone(landingDamp(1, 1)) < 0.13 && gone(landingDamp(8, 4)) < 0.31 && landingDamp(8, 4) > landingDamp(2, 2) && landingDamp(2, 2) > landingDamp(2, 1));
  check("...a slide's scrape the start of its glide only", SLIDE_SHARE > 0 && SLIDE_SHARE <= 0.6);
}
console.log("the recordings' layout");
{
  const slots = Object.values(HITS).flat();
  check("every hit in its own slot, every slot a hit", slots.length === HIT_COUNT && new Set(slots).size === HIT_COUNT && slots.every((s) => s >= 0 && s < HIT_COUNT) && HIT_SLOT >= 1);
  check("each slide's loop inside its stretch, room for its crossfade before it", Object.values(SLIDES).every((d) => d.loop[0] - XFADE >= d.at && d.loop[1] <= d.at + d.len && d.at + d.len <= SLIDES_LENGTH + 1e-9));
  const DIST0 = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
  check("both files beside the page, each with its Opus twin", Object.values(CROMO_FILES).every((f) => fs.existsSync(path.join(DIST0, f)) && fs.existsSync(path.join(DIST0, f.replace(/\.mp3$/, ".opus")))));
  check("Cromo's slides glide (no roll's start, no landing), its recordings credited", cromo.slidesGlide === true && /freesound\.org/.test(cromo.soundCredits || "") && /CC0/.test(cromo.soundCredits || ""));
}

const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".mp3": "audio/mpeg", ".opus": "audio/ogg", ".js": "text/javascript", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".json": "application/json", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const f = path.join(DIST, decodeURIComponent(req.url.split("?")[0]));
  if (!f.startsWith(DIST) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
}).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const BASE = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--enable-unsafe-swiftshader", "--use-gl=swiftshader", "--autoplay-policy=no-user-gesture-required"] });

// Cromo, a game begun (both players at the board), its position `pieces`
// if given.
async function begin(pieces) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  await ctx.addInitScript(() => {
    window.__EC_TEST_HOOKS__ = true; window.__EC_TEST_CROMO__ = []; window.__EC_TEST_MOVE_SOUNDS__ = [];
    try { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.clear(); localStorage.setItem("el-cabeza:singularity-seen", "1"); } } catch (e) { /* none */ }
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  const errs = [], fetched = {};
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_CONNECTION|fonts\.g/.test(m.text())) errs.push(m.text()); });
  page.on("response", (r) => { const m = /el-cabeza-cromo-([a-z]+)\.(mp3|opus)/.exec(r.url()); if (m) fetched[`${m[1]}.${m[2]}`] = r.status(); });
  await page.goto(`${BASE}/el-cabeza-cromo.html`);
  await poll(() => page.evaluate(() => !!window.__EC_TEST_SET_PIECES__ && !!window.__EC_TEST_MOVE__), 60000, 250);
  await page.waitForTimeout(1500);
  await page.mouse.click(5, 400); // (a gesture)
  await openDockPanel(page);
  const human = page.locator('[data-opponent="human"]').first();
  if (await human.count()) { await human.click(); await page.waitForTimeout(300); }
  if (pieces) { await page.evaluate((ps) => window.__EC_TEST_SET_PIECES__(ps), pieces); await page.waitForTimeout(300); }
  await page.locator('[data-testid="dock-panel"] button', { hasText: /begin|try a demo game/i }).first().click();
  await page.waitForTimeout(2200);
  if ((await page.locator('[data-testid="dock-panel"]').getAttribute("data-open")) === "true") { await page.mouse.click(550, 796); await page.waitForTimeout(500); }
  const pieceOf = (id) => page.evaluate((i) => JSON.stringify((window.__EC_TEST_PIECES__ || []).find((p) => p.id === i) || null), id);
  // A step, then its landing (or its glide) and the piece where it came down.
  const step = async (id, dir) => {
    const before = await pieceOf(id);
    await page.evaluate(([i, d]) => window.__EC_TEST_MOVE__(i, d), [id, dir]);
    const moved = await poll(async () => (await pieceOf(id)) !== before, 20000, 150);
    await page.waitForTimeout(700);
    return !!moved;
  };
  return { ctx, page, errs, fetched, step };
}

console.log("the page: the recordings, a landing by its weight, a roll, the Cabeza's slide");
{
  const { ctx, page, errs, fetched, step } = await begin(null);
  const loaded = await poll(() => page.evaluate(() => (window.__EC_TEST_CROMO__ || []).find((n) => n.part === "loaded")), 15000);
  check("its recordings fetched and decoded, both", !!loaded && loaded.hits && loaded.slides, JSON.stringify(loaded));
  check("...the Opus twins, where the browser plays Opus", ["hits", "slides"].every((k) => fetched[`${k}.opus`] === 200), JSON.stringify(fetched));

  const toMove = () => page.evaluate(() => window.__EC_TEST_TO_MOVE__());
  const fwd = (s) => (s === "dark" ? "S" : "N");
  const side = await toMove();
  const flaco = `${side}-flaco`;
  const rolled = (await step(flaco, fwd(side))) && (await step(flaco, fwd(side)));
  check(`${flaco} rolled twice, onto its end and back down`, rolled);
  const other = await poll(async () => { const s = await toMove(); return s !== side ? s : null; }, 10000);
  const opa = `${other}-opa`;
  check(`${opa} rolled`, await step(opa, fwd(other)));
  // (The Cabeza slides once its own Opa, in the square before it at the
  // start, has gone out of its way.)
  let s = await toMove();
  if (s === side) { await step(`${side}-opa`, fwd(side)); s = await toMove(); }
  const cabeza = `${s}-cabeza`;
  check(`${cabeza} slid`, await step(cabeza, fwd(s)));
  await page.waitForTimeout(800);

  const notes = await page.evaluate(() => window.__EC_TEST_CROMO__);
  const sounds = await page.evaluate(() => window.__EC_TEST_MOVE_SOUNDS__);
  const lands = notes.filter((n) => n.part === "land");
  console.log("   landings:", JSON.stringify(lands.map((n) => ({ u: n.units, c: n.contact, rate: +n.rate.toFixed(3), level: +n.level.toFixed(3), heavy: +n.heavy.toFixed(2) }))));
  const onEnd = lands.find((n) => n.units === 2 && n.contact === 1), onSide = lands.find((n) => n.units === 2 && n.contact === 2), flat = lands.find((n) => n.units === 8);
  check("the Flaco on its end lands higher than back on its side", !!onEnd && !!onSide && onEnd.rate > onSide.rate, JSON.stringify({ onEnd, onSide }));
  check("the Opa (eight cubes) lands lowest and loudest, heavy steel under it", !!flat && !!onSide && flat.rate < onSide.rate * 0.85 && flat.level > onSide.level && flat.heavy === 1 && onSide.heavy === 0, JSON.stringify({ flat, onSide }));
  check("...each one damped short, the Opa's ring the longest of them", !!flat && !!onSide && !!onEnd && flat.damp > onSide.damp && onSide.damp > onEnd.damp && flat.damp < 0.08, JSON.stringify({ flat, onSide, onEnd }));
  const rollsAsked = sounds.filter((x) => x.kind === "rollStart").length;
  check("a roll silent till it lands: nothing played as a piece tips", rollsAsked >= 3 && notes.filter((n) => n.part === "slide").length === 1 && notes.every((n) => ["loaded", "land", "slide", "select", "deselect"].includes(n.part)), JSON.stringify({ rollsAsked, parts: notes.map((n) => n.part) }));
  const cabSounds = sounds.filter((x) => x.id === cabeza);
  const glide = notes.find((n) => n.part === "slide");
  check("the Cabeza's slide: a short scrape as the glide starts, nothing struck", cabSounds.some((x) => x.kind === "slide" && x.played) && !cabSounds.some((x) => x.kind === "landing" || x.kind === "rollStart") && !!glide && Math.abs(glide.secs - SLIDE_SHARE * 0.5) < 1e-9 && glide.heavy === 0, JSON.stringify({ cabSounds, glide }));

  // ---- the About card
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("el-cabeza:open-rules", { detail: { tab: "about" } })));
  const credits = await poll(() => page.evaluate(() => { const e = document.querySelector('[data-testid="info-sound-credits"]'); return e && e.innerText; }), 8000);
  check("the About card credits the recordings", !!credits && /freesound\.org/.test(credits) && /CC0/.test(credits) && /j1987/.test(credits) && /Pól/.test(credits), credits || "");
  check("no page errors", errs.length === 0, errs.slice(0, 4).join(" | "));
  await ctx.close();
}

console.log("the page: a crush");
{
  // Dark's Turrito a square from Light's Cabeza, alone: rolled onto it.
  const POSITION = [
    { id: "dark-cabeza", type: "cabeza", owner: "dark", row: 0, col: 4, w: 1, h: 1, z: 1 },
    { id: "dark-turrito", type: "turrito", owner: "dark", row: 5, col: 4, w: 1, h: 1, z: 1 },
    { id: "light-cabeza", type: "cabeza", owner: "light", row: 6, col: 4, w: 1, h: 1, z: 1 },
    { id: "light-turrito", type: "turrito", owner: "light", row: 8, col: 8, w: 1, h: 1, z: 1 },
  ];
  const { ctx, page, errs, step } = await begin(POSITION);
  await poll(() => page.evaluate(() => (window.__EC_TEST_CROMO__ || []).some((n) => n.part === "loaded")), 15000);
  const crushed = await step("dark-turrito", "S");
  const notes = await poll(async () => { const n = await page.evaluate(() => window.__EC_TEST_CROMO__); return n.some((x) => x.part === "capture") ? n : null; }, 6000);
  check("the Turrito rolled onto Light's Cabeza: the crush, recorded", crushed && !!notes, JSON.stringify(await page.evaluate(() => window.__EC_TEST_CROMO__.map((n) => n.part))));
  check("no page errors", errs.length === 0, errs.slice(0, 4).join(" | "));
  await ctx.close();
}

await browser.close();
server.close();
console.log(fails ? `\n${fails} FAILED` : "\nall passed");
process.exit(fails ? 1 : 0);
