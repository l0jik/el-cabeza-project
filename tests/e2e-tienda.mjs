/* Tienda, end to end, on the screens it's meant for: phones small and
   large (portrait and landscape), tablets, laptops and desktops.

   On every screen: the boxed game on the lid shows, fits and can be
   opened by tap or click; opening it puts the store round the board at
   a quality tier and pixel ratio the device can take, starts the store's
   sound (a user gesture), and leaves the masthead on screen and How to
   play reachable; the page never scrolls sideways. On a phone and a
   laptop, How to play opens the rules leaflet (newsprint, torn edge)
   and it fits.

   On a phone and a laptop: the catalog order form (custom rules) fits,
   its rules behave (Diagonal slide on its own), the board takes any
   width and length, a piece's photograph takes it up in 3-D (turning,
   dragged, in either wood, put back), pieces too many for the width are
   refused with a fix, and placing the order starts that game on a board
   painted for its size. Then a game
   played to a win: the points tag, the win placard, the register-tape
   Move Log, the sound winding down (the tape stopping, keeping its
   place), and New Game back to the table with one store, not two.

   Everything Futuris's Singularity sphere offers, in the order form: the
   Blocks and Arco sizes, Shoving's settings and the warnings, each rule's
   card, black holes and missing squares marked on the board by hand,
   the opponent, carbon copies (saved setups), the stamp as it's placed,
   the game it makes (cut squares, brass pockets), and the sales slip
   of the order in play.

   The store's tape (a Muzak recording beside the page) is fetched and
   playing on a phone and a laptop; opened on its own, without the tape,
   the page plays its own arrangements instead.

   TIENDA_SHOTS=<dir> saves a screenshot at each step. */
import { chromium } from "playwright";
import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { openDockPanel } from "./dock-helpers.mjs";
import { clearOfKeyboard } from "./keyboard-helpers.mjs";

const SHOTS = process.env.TIENDA_SHOTS || null;
// Served over HTTP, as GitHub Pages serves it, so the store's tape (a
// file beside the page) loads.
const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
// (.js as JavaScript: the page's script is modules beside it, build/build.js.)
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mp3": "audio/mpeg", ".opus": "audio/ogg", ".jpg": "image/jpeg", ".webp": "image/webp", ".mp4": "video/mp4", ".webm": "video/webm" };
const server = http.createServer((req, res) => {
  const f = path.join(DIST, decodeURIComponent(req.url.split("?")[0]));
  if (!f.startsWith(DIST) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
}).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const URL = `http://127.0.0.1:${server.address().port}/el-cabeza-tienda.html`;
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--allow-file-access-from-files", "--enable-unsafe-swiftshader", "--use-gl=swiftshader", "--ignore-certificate-errors", "--autoplay-policy=no-user-gesture-required"] });
let failures = 0;
const check = (l, c, extra) => { if (!c) failures++; console.log(`  ${c ? "ok  " : "FAIL"} ${l}${!c && extra ? " — " + extra : ""}`); };

async function open(size) {
  const ctx = await browser.newContext({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: size.touch ? 2 : 1, isMobile: !!size.touch, hasTouch: !!size.touch });
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("el-cabeza:singularity-seen", "1"); } catch (e) { /* none */ } }); // been to the Singularity: the extras are open (engine/journey.js; e2e-journey.mjs tests the lock)
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/ERR_CERT|ERR_CONNECTION|ERR_TUNNEL|Failed to load resource|fonts\.g/.test(m.text())) errs.push(m.text()); });
  await page.addInitScript(() => { window.__EC_TEST_HOOKS__ = true; });
  await page.goto(URL);
  await page.waitForTimeout(2500);
  // A tap on a touch screen, a click otherwise. The software renderer
  // these tests run on is slow, so actions get time.
  const press = async (sel) => { const l = page.locator(sel).first(); if (size.touch) await l.tap({ timeout: 30000 }); else await l.click({ timeout: 30000 }); };
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/tienda-${size.name}-${name}.png` }); };
  return { ctx, page, errs, press, shot };
}
const inView = (b, size, pad = 0) => !!b && b.x >= -pad && b.y >= -pad && b.x + b.width <= size.w + pad && b.y + b.height <= size.h + pad;
// Is the element at its own centre the control itself (nothing over it)?
const reachable = (page, sel) => page.evaluate((s) => {
  const el = document.querySelector(s);
  if (!el) return false;
  const r = el.getBoundingClientRect();
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return !!top && (top === el || el.contains(top));
}, sel);
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && document.body.scrollWidth <= window.innerWidth + 1);

/* ---- every screen ---- */
const SIZES = [
  { name: "phone-small", w: 320, h: 568, touch: true },
  { name: "phone", w: 375, h: 667, touch: true },
  { name: "phone-tall", w: 390, h: 844, touch: true },
  { name: "phone-large", w: 430, h: 932, touch: true },
  { name: "phone-landscape", w: 844, h: 390, touch: true },
  { name: "tablet", w: 768, h: 1024, touch: true },
  { name: "tablet-landscape", w: 1024, h: 768, touch: true },
  { name: "laptop", w: 1366, h: 768 },
  { name: "laptop-large", w: 1440, h: 900 },
  { name: "desktop", w: 1920, h: 1080 },
];
for (const size of SIZES) {
  console.log(`\n${size.name} (${size.w} × ${size.h}${size.touch ? ", touch" : ""})`);
  const { ctx, page, errs, press, shot } = await open(size);
  const lid = page.locator('[data-testid="tienda-lid"]');
  check("the boxed game shows on the lid", (await lid.count()) === 1);
  const openBtn = await page.locator('[data-testid="tienda-open-box"]').boundingBox();
  const orderBtn = await page.locator('[data-testid="tienda-lid-order"]').boundingBox();
  check("Open the box and Custom rules are on screen", inView(openBtn, size) && inView(orderBtn, size), JSON.stringify({ openBtn, orderBtn }));
  check("...and big enough to tap", openBtn && openBtn.height >= 40 && orderBtn && orderBtn.height >= 40, `${openBtn && openBtn.height} / ${orderBtn && orderBtn.height}`);
  check("the page doesn't scroll sideways (lid)", await noSideScroll(page));
  await shot("1-lid");
  await press('[data-testid="tienda-open-box"]');
  await page.waitForTimeout(1500);
  check("opening the box puts the lid away", (await lid.count()) === 0);
  const state = await page.evaluate(() => ({ store: window.__TIENDA_STORE__, tier: window.__TIENDA_QUALITY__, pr: window.__TIENDA_PIXEL_RATIO__, dpr: window.devicePixelRatio, audio: window.__TIENDA_AUDIO__ ? window.__TIENDA_AUDIO__() : null }));
  check(`the store is round the board (tier ${state.tier}, pixel ratio ${state.pr})`, state.store === true && ["low", "mid", "high"].includes(state.tier) && state.pr > 0.8 && state.pr <= Math.min(2, state.dpr) + 1e-6, JSON.stringify(state));
  check("the store's sound started with the tap", !!(state.audio && state.audio.ctx && state.audio.storeOn), JSON.stringify(state.audio));
  if (size === SIZES[0] || size === SIZES[7]) {
    // The tape: fetched, decoded, and running through the ceiling speakers.
    let tape = null;
    for (let i = 0; i < 20; i++) { tape = await page.evaluate(() => window.__TIENDA_AUDIO__()); if (tape.playing === "tape" && tape.tapeTime > 1) break; await page.waitForTimeout(500); }
    check(`the store's tape is playing (${tape.tape}, ${tape.playing}, ${tape.tapeTime.toFixed(1)}s of ${tape.tapeLength.toFixed(0)}s)`, tape.tape === "ready" && tape.playing === "tape" && tape.tapeTime > 1 && tape.tapeLength > 150);
    // The reels take turns: run the 1974 tape out, and the next one plays
    // (the user's mall tracks), with no more than two decoded at once.
    if (tape.playing === "tape" && tape.reels > 1) {
      await page.evaluate(() => window.__TIENDA_NEXT_REEL__());
      let next = null;
      for (let i = 0; i < 30; i++) { await page.waitForTimeout(500); next = await page.evaluate(() => window.__TIENDA_AUDIO__()); if (next.playing === "tape" && next.reel === 1 && next.tapeTime > 1) break; }
      check(`...then the next reel (${next.reel + 1} of ${next.reels}, ${next.reelUrl}, ${next.tapeLength.toFixed(0)}s, ${next.reelsDecoded} decoded)`, next.playing === "tape" && next.reel === 1 && /reel-2/.test(next.reelUrl) && next.tapeLength > 90 && next.reelsDecoded <= 2, JSON.stringify(next));
    }
  }
  if (size === SIZES[0] || size === SIZES[7]) {
    // How to play: the rules leaflet, on newsprint, torn at the edges. (The
    // newsprint is on the parts inside that scroll with the words, not the
    // sheet itself: themes/tienda.js.)
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("el-cabeza:open-rules", { detail: { tab: "quick" } })));
    await page.waitForTimeout(1200);
    const leaf = await page.evaluate(() => {
      const card = document.querySelector('[data-testid="info-overlay"] > div');
      const cs = getComputedStyle(card), b = card.getBoundingClientRect();
      return { open: document.querySelector('[data-testid="info-overlay"]').dataset.open, clip: cs.clipPath.slice(0, 8), paper: [card, ...card.querySelectorAll(":scope > div, :scope > div > div")].some((e) => /data:image\/png/.test(getComputedStyle(e).backgroundImage)), x: b.x, w: b.width, y: b.y, h: b.height };
    });
    check("How to play opens the leaflet, printed on newsprint with a torn edge", leaf.open === "true" && leaf.clip === "polygon(" && leaf.paper, JSON.stringify(leaf));
    check("...and it fits the screen", leaf.x >= 0 && leaf.x + leaf.w <= size.w + 1 && leaf.y >= 0 && leaf.y + leaf.h <= size.h + 1, JSON.stringify(leaf));
    await shot("2b-leaflet");
    await page.mouse.click(4, 4);
    await page.waitForTimeout(700);
  }
  const title = await page.locator(".ec-title").first().boundingBox();
  check("the masthead is on screen", inView(title, size, 1), JSON.stringify(title));
  check("no \"?\" in the corner (the masthead opens the rules)", (await page.locator('[data-testid="how-to-play"]').count()) === 0);
  check("the page doesn't scroll sideways (table)", await noSideScroll(page));
  await shot("2-table");
  check("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
}

/* ---- the order form, and a game to a win, on a phone and a laptop ---- */
for (const size of [SIZES[2], SIZES[7]]) {
  console.log(`\n${size.name}: order form`);
  let { ctx, page, errs, press, shot } = await open(size);
  await press('[data-testid="tienda-lid-order"]');
  await page.waitForTimeout(1200);
  const form = page.locator('[data-testid="tienda-order"]');
  check("Custom rules opens the order form", (await form.count()) === 1);
  const sheet = await page.evaluate(() => { const el = document.querySelector('[data-testid="tienda-order"] .td-form, [data-testid="tienda-order"] > *'); const r = el.getBoundingClientRect(); return { x: r.x, w: r.width }; });
  check("the form fits the screen's width", sheet.x >= 0 && sheet.x + sheet.w <= size.w + 1, JSON.stringify(sheet));
  check("the page doesn't scroll sideways (form)", await noSideScroll(page));
  await shot("3-order");
  await press('[data-testid="tienda-piece-rayo-inc"]');
  await press('[data-testid="tienda-law-diagonalSlide"]');
  await press('[data-testid="tienda-size-12"]');
  await page.waitForTimeout(300);
  const laws = await page.evaluate(() => ({
    slide: document.querySelector('[data-testid="tienda-law-slide-input"]').checked,
    diag: document.querySelector('[data-testid="tienda-law-diagonalSlide-input"]').checked,
  }));
  check("Diagonal slide stands on its own (Orthogonal slide stays off)", !laws.slide && laws.diag, JSON.stringify(laws));
  check("a Rayo makes six pieces a side", (await page.locator('[data-testid="tienda-piece-total"] span').last().innerText()) === "6");

  // The board: any width and length, not just the square sizes.
  await press('[data-testid="tienda-size-12"]');
  await press('[data-testid="tienda-cols-inc"]');
  await press('[data-testid="tienda-cols-inc"]');
  await page.waitForTimeout(300);
  const diag = await page.evaluate(() => { const d = document.querySelector('[data-testid="tienda-board-diagram"]'); return { cols: d.dataset.cols, rows: d.dataset.rows }; });
  const summary = await page.locator('[data-testid="tienda-order-summary"]').innerText();
  check("width and length set apart: 14 across, 12 long (diagram and summary agree)", diag.cols === "14" && diag.rows === "12" && summary.includes("14 × 12"), `${JSON.stringify(diag)} ${summary}`);

  // Sample the wares: a piece taken up off the page in 3-D.
  await page.locator('[data-testid="tienda-view-opa"]').scrollIntoViewIfNeeded();
  await press('[data-testid="tienda-view-opa"]');
  await page.waitForTimeout(1500);
  const viewer = page.locator('[data-testid="tienda-piece-viewer"]');
  const yaw = () => page.evaluate(() => (window.__TIENDA_PIECE_VIEWER__ ? window.__TIENDA_PIECE_VIEWER__.yaw() : null));
  const y0 = await yaw();
  await page.waitForTimeout(900);
  const y1 = await yaw();
  check(`tapping the Opa's photograph takes it up in 3-D, turning by itself (${y0 && y0.toFixed(2)} → ${y1 && y1.toFixed(2)})`,
    (await viewer.getAttribute("data-state")) === "open" && (await viewer.getAttribute("data-piece")) === "opa" && y1 > y0);
  const vb = await page.locator('[data-testid="tienda-piece-viewer-canvas"]').boundingBox();
  check("...large and on screen", vb && vb.width >= Math.min(size.w * 0.6, 280) && inView(vb, size, 1), JSON.stringify(vb));
  await page.mouse.move(vb.x + vb.width * 0.3, vb.y + vb.height / 2);
  await page.mouse.down();
  await page.mouse.move(vb.x + vb.width * 0.5, vb.y + vb.height / 2, { steps: 4 });
  await page.mouse.move(vb.x + vb.width * 0.7, vb.y + vb.height / 2, { steps: 4 });
  await page.mouse.up();
  const y2 = await yaw();
  check(`...a drag turns it (${y1.toFixed(2)} → ${y2.toFixed(2)})`, y2 - y1 > 0.8);
  await press('[data-testid="tienda-viewer-ash"]');
  await page.waitForTimeout(300);
  check("...and it comes in olive ash as well as walnut", (await page.evaluate(() => window.__TIENDA_PIECE_VIEWER__.wood())) === "ash");
  await shot("4b-viewer");
  await page.mouse.click(6, 6);
  for (let i = 0; i < 12 && (await viewer.count()); i++) await page.waitForTimeout(250);
  const formStays = (await page.locator('[data-testid="tienda-order"]').count()) === 1;
  check("tapping outside puts it back; the order form stays", (await viewer.count()) === 0 && formStays, `viewer ${await viewer.count()}, form ${formStays}`);
  {
    // Place pieces manually on the order form too (user: "is set out by hand in
    // every relevant menu now?"), under the pieces.
    const byHand = page.locator('[data-testid="tienda-by-hand-input"]');
    check("Place pieces manually on the order form, unmarked", (await byHand.count()) === 1 && !(await byHand.isChecked()) && (await page.locator('[data-testid="tienda-by-hand-settings"]').count()) === 0);
    await page.locator('[data-testid="tienda-by-hand"]').scrollIntoViewIfNeeded();
    await press('[data-testid="tienda-by-hand"]');
    await page.waitForTimeout(200);
    check("...marked: where your pieces may go, kept as the setup's", (await byHand.isChecked()) && (await page.locator('[data-testid="tienda-by-hand-rows"]').getAttribute("aria-pressed")) === "true"
      && await page.evaluate(() => localStorage.getItem("el-cabeza:start-position") === "hand"));
    await press('[data-testid="tienda-by-hand"]');
    await page.waitForTimeout(200);
    check("...and cleared again", !(await byHand.isChecked()));
  }

  // Pieces that won't fit the width: a pop-up the moment they stop fitting
  // (user: "there needs to be a pop-up ... It needs to be brought to the
  // user's attention what the situation is"), said plainly, and fixable.
  await press('[data-testid="tienda-piece-opa-inc"]');
  await press('[data-testid="tienda-piece-opa-inc"]');
  const fitAlert = page.locator('[data-testid="tienda-fit-alert"]');
  let narrower = 0;
  while (narrower < 8 && !(await fitAlert.count())) { await press('[data-testid="tienda-cols-dec"]'); narrower++; await page.waitForTimeout(100); }
  const fitWidth = +(await page.locator('[data-testid="tienda-cols-value"]').innerText());
  check(`narrowed till 8 pieces with 3 Opas won't fit (${fitWidth} wide): a pop-up at once`, (await fitAlert.count()) === 1);
  {
    const text = await page.locator('[data-testid="tienda-fit-alert-text"]').innerText().catch(() => "");
    check("...saying how wide it is, how wide they need it, and that the game can't start till they fit",
      text.includes(`8 pieces a side won't fit in two home rows ${fitWidth} squares wide`) && /can't start until they fit/.test(text)
        && +(await page.locator('[data-testid="tienda-fit-alert-now"]').innerText()) === fitWidth && +(await page.locator('[data-testid="tienda-fit-alert-need"]').innerText()) > fitWidth, text);
  }
  await page.keyboard.press("Escape");
  check("...Escape puts it away, the form still up", (await fitAlert.count()) === 0 && (await page.locator('[data-testid="tienda-order"]').count()) === 1);
  while (narrower < 8) { await press('[data-testid="tienda-cols-dec"]'); narrower++; }
  await page.waitForTimeout(300);
  check("...narrower still: it doesn't come back for each", (await fitAlert.count()) === 0);
  const warn = page.locator('[data-testid="tienda-fit-warning"]');
  const placeBtn = page.locator('[data-testid="tienda-order-place"]');
  check("8 pieces with 3 Opas on a 6-wide board: a warning, and the order button greyed",
    (await warn.count()) === 1 && (await placeBtn.getAttribute("aria-disabled")) === "true" && (await placeBtn.getAttribute("data-fits")) === "false" && /td-off/.test(await placeBtn.getAttribute("class")), await warn.innerText().catch(() => "no warning"));
  // (A tap on it says why, rather than nothing: user, "the button at the
  // bottom is highlighted, but when you click on it, nothing happens".)
  await placeBtn.scrollIntoViewIfNeeded();
  // (aria-disabled, but a tap still reaches it: that's the point.)
  if (size.touch) await placeBtn.tap({ force: true }); else await placeBtn.click({ force: true });
  await page.waitForTimeout(500);
  check("...a tap on it brings the pop-up back, and orders nothing", (await fitAlert.count()) === 1 && (await page.locator('[data-testid="tienda-order-stamp"]').count()) === 0);
  await press('[data-testid="tienda-fit-alert-take-out"]');
  await page.waitForTimeout(800);
  check("...'Take some pieces out': away, the warning under Pieces in view and flashed",
    (await fitAlert.count()) === 0 && /td-flash/.test(await warn.getAttribute("class"))
      && (await warn.evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })));
  check("...and the line by the button says so too", /Won't fit this board/.test(await page.locator('[data-testid="tienda-fit-link"]').innerText()));
  await press('[data-testid="tienda-fit-link"]');
  await page.waitForTimeout(300);
  check("...which brings the pop-up too", (await fitAlert.count()) === 1);
  // Or anywhere in a side's half (user: "an option to allow pieces ...
  // anywhere on your side of the board"; "1 & 2"): the game's, or yours.
  check("...they'd fit anywhere in a side's half: both ways offered", (await page.locator('[data-testid="tienda-fit-alert-half-start"]').count()) === 1 && (await page.locator('[data-testid="tienda-fit-alert-half-by-hand"]').count()) === 1);
  await press('[data-testid="tienda-fit-alert-half-start"]');
  await page.waitForTimeout(400);
  const halfBox = page.locator('[data-testid="tienda-half-start-input"]');
  check("...Start them anywhere in my half: gone, the form's box marked, the order on", (await fitAlert.count()) === 0 && (await halfBox.isChecked()) && (await warn.count()) === 0 && (await placeBtn.getAttribute("aria-disabled")) === null);
  await page.locator('[data-testid="tienda-half-start"]').scrollIntoViewIfNeeded();
  await press('[data-testid="tienda-half-start"]');
  await page.waitForTimeout(400);
  check("...the box cleared: they don't fit again, and the pop-up's back", !(await halfBox.isChecked()) && (await fitAlert.count()) === 1);
  await press('[data-testid="tienda-fit-alert-widen"]');
  await page.waitForTimeout(300);
  const width = +(await page.locator('[data-testid="tienda-cols-value"]').innerText());
  check(`"Make the board N wide" widens it until they fit (${width})`, (await fitAlert.count()) === 0 && (await warn.count()) === 0 && width > 6 && (await placeBtn.getAttribute("aria-disabled")) === null);
  await page.locator('[data-testid="tienda-order-place"]').scrollIntoViewIfNeeded();
  await shot("4-order-filled");
  await press('[data-testid="tienda-order-place"]');
  await page.waitForTimeout(3500);
  const game = await page.evaluate(() => {
    const t = window.__TIENDA_THREE__, slab = t && t.boardGroup.getObjectByName("ec-slab");
    const img = slab && slab.material[2].map && slab.material[2].map.image;
    const pieces = window.__EC_TEST_PIECES__ || [];
    return {
      board: window.__EC_TEST_BOARD__, pieces: pieces.length, opas: pieces.filter((p) => p.type === "opa").length,
      plate: slab ? +(slab.geometry.parameters.width / slab.geometry.parameters.depth).toFixed(3) : null,
      paint: img ? +(img.width / img.height).toFixed(3) : null,
    };
  });
  const status = (await page.locator('[data-testid="turn-status"]').innerText()).trim();
  check(`placing the order starts that game (${JSON.stringify(game)}, "${status}")`,
    game.board && game.board.rows === 12 && game.board.cols === width && game.pieces === 16 && game.opas === 6 && /to move/i.test(status));
  check("...on a board painted for its size (the squares aren't stretched)", game.plate && Math.abs(game.plate - game.paint) < 0.03);
  await shot("5-custom-game");
  check("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();

  console.log(`\n${size.name}: a game to a win`);
  ({ ctx, page, errs, press, shot } = await open(size));
  await press('[data-testid="tienda-open-box"]');
  await page.waitForTimeout(1200);
  await openDockPanel(page);
  // (A new player here is Ash, moving first, against the computer as
  // Walnut, tienda.js defaultOpponent: Ash's Cabeza two steps from its far
  // row, row 0.)
  await page.evaluate(() => window.__EC_TEST_SET_PIECES__([
    { id: "dark-cabeza", type: "cabeza", owner: "dark", row: 8, col: 4, w: 1, h: 1, z: 1 },
    { id: "dark-turrito", type: "turrito", owner: "dark", row: 0, col: 0, w: 1, h: 1, z: 1 },
    { id: "light-cabeza", type: "cabeza", owner: "light", row: 2, col: 5, w: 1, h: 1, z: 1 },
    { id: "light-turrito", type: "turrito", owner: "light", row: 9, col: 9, w: 1, h: 1, z: 1 },
  ]));
  await page.waitForTimeout(300);
  await page.locator('button:text-matches("Begin Game|Try a Demo Game")').first().click({ timeout: 30000 });
  await page.waitForTimeout(2500);
  if ((await page.locator('[data-testid="dock-panel"]').getAttribute("data-open")) === "true") { await page.mouse.click(4, Math.round(size.h * 0.4)); await page.waitForTimeout(800); }
  await page.evaluate(() => window.__EC_TEST_MOVE__("light-cabeza", "N"));
  await page.waitForTimeout(1800);
  const pts = page.locator('[data-testid="points-counter"]');
  check("the points tag shows one point left", (await pts.count()) === 1 && (await pts.getAttribute("data-left")) === "1");
  check("...on screen", inView(await pts.boundingBox(), size));
  /* On a phone the side's word ("(light)") sits small under the name, and
     hung below the tag (user: "Text wrap is causing text to fall outside
     of button"): under the name, starting where it does, inside the tag. */
  if (size.w <= 600) {
    const hint = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="points-counter"]'), h = el && el.querySelector(".ec-pts-hint"), n = el && el.querySelector('[data-testid="points-side"]');
      if (!h || !n) return null;
      const a = el.getBoundingClientRect(), b = h.getBoundingClientRect(), c = n.getBoundingClientRect();
      return { tag: [a.left, a.top, a.right, a.bottom].map(Math.round), hint: [b.left, b.top, b.right, b.bottom].map(Math.round), under: b.top >= c.bottom - 1, aligned: Math.abs(b.left - c.left) < 1.5, inside: b.left >= a.left + 2 && b.right <= a.right - 2 && b.top >= a.top && b.bottom <= a.bottom - 1 };
    });
    check("...the side's word under the name, starting where it does, inside the tag", !!hint && hint.under && hint.aligned && hint.inside, JSON.stringify(hint));
  }
  await shot("6-points");
  await page.evaluate(() => window.__EC_TEST_MOVE__("light-cabeza", "N"));
  await page.waitForTimeout(5000);
  const placard = page.locator('[data-testid="victory-placard"]');
  // (Against the computer, said to you: "You win", not "Ash wins".)
  check("the Cabeza reaching the far row puts up the win placard, \"You win\"", (await placard.count()) === 1 && /you win/i.test(await placard.innerText()) && !/ash wins/i.test(await placard.innerText()), await placard.innerText().catch(() => ""));
  // (The store's test game is against the Easy AI, playing Walnut: whom they beat, small, under the reason.)
  check("...and whom they beat, under the reason", /against the easy ai/i.test(await placard.locator('[data-testid="victory-foe"]').innerText().catch(() => "")), await placard.innerText());
  check("...on screen", inView(await placard.boundingBox(), size, 1));
  const wound = await page.evaluate(() => window.__TIENDA_AUDIO__());
  check("the music winds down at the end of the game", wound.windingDown === true, JSON.stringify(wound));
  await page.waitForTimeout(3500);
  const hushed = await page.evaluate(() => window.__TIENDA_AUDIO__());
  check("...and the tape stops, keeping its place", hushed.playing === null && hushed.music === false && hushed.tapeTime > 0, JSON.stringify(hushed));
  await shot("7-won");
  await page.locator('[data-testid="victory-placard"] button:has-text("Move Log")').click({ timeout: 30000 });
  await page.waitForTimeout(1000);
  const tape = page.locator('[data-testid="movelog-sheet"]');
  const tb = await tape.boundingBox();
  check("Move Log opens the register tape", (await tape.count()) === 1 && /C: N\.N/.test(await tape.innerText()));
  check("...narrow as tape, and on screen", tb && tb.width <= 361 && inView(tb, size, 1), JSON.stringify(tb));
  await shot("8-tape");
  await page.locator('[data-testid="movelog-sheet"] button:has-text("New Game")').click({ timeout: 30000 });
  await page.waitForTimeout(2500);
  const after = await page.evaluate(() => {
    let stores = 0;
    window.__TIENDA_THREE__.boardGroup.children.forEach((o) => { if (o.name === "tienda-store") stores++; });
    return { stores, pieces: (window.__EC_TEST_PIECES__ || []).length };
  });
  check("New Game sets the table again, in one store", after.stores === 1 && after.pieces > 0, JSON.stringify(after));
  check("the page doesn't scroll sideways (after the game)", await noSideScroll(page));
  await shot("9-new-game");
  check("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
}

/* ---- everything Futuris's Singularity sphere offers, as the order form ---- */
{
  const size = SIZES[7];
  console.log(`\n${size.name}: everything the Singularity offers`);
  const { ctx, page, errs, press, shot } = await open(size);
  const attr = (sel, a) => page.locator(sel).first().getAttribute(a);
  const txt = (sel) => page.locator(sel).first().innerText();
  const count = (sel) => page.locator(sel).count();
  await press('[data-testid="tienda-lid-order"]');
  await page.waitForTimeout(1500);

  // Pieces: the 1×3 and 2×3 Blocks, counts past 4, the Arco's three sizes.
  await press('[data-testid="tienda-piece-block1x3-inc"]');
  await press('[data-testid="tienda-piece-block2x3-inc"]');
  for (let i = 0; i < 4; i++) await press('[data-testid="tienda-piece-turrito-inc"]');
  // (No cap but whether they fit, user: "drop it, so the only limit is
  // whether the pieces fit, with a short note that big armies weaken the
  // computer": a count goes past 4, the army past 10, with the note.)
  check("the Blocks are on the form, and a count goes past 4", (await txt('[data-testid="tienda-piece-block1x3"] output')) === "1" && (await txt('[data-testid="tienda-piece-turrito"] output')) === "5" && !(await page.locator('[data-testid="tienda-piece-turrito-inc"]').isDisabled()));
  check("...11 a side: no cap, and a note that big armies weaken the computer",
    (await page.locator('[data-testid="tienda-piece-total"] span').last().innerText()) === "11" && /^Big armies weaken the computer/.test(await txt('[data-testid="tienda-big-army"]')));
  for (let i = 0; i < 4; i++) await press('[data-testid="tienda-piece-turrito-dec"]');
  check("...seven again, no note", (await page.locator('[data-testid="tienda-piece-total"] span').last().innerText()) === "7" && (await count('[data-testid="tienda-big-army"]')) === 0);
  // (Each Arco size its own line, user: any mix.)
  check("the Arco Chico, Alto and Ancho each have their own line, and no size switch", (await count('[data-testid="tienda-piece-arcoChico"]')) === 1 && (await count('[data-testid="tienda-piece-arcoAlto"]')) === 1 && (await count('[data-testid="tienda-piece-arcoAncho"]')) === 1 && (await count('[data-testid="tienda-arco-size"]')) === 0);
  await press('[data-testid="tienda-piece-arcoAlto-inc"]');
  await press('[data-testid="tienda-piece-arcoAncho-inc"]');
  await page.waitForTimeout(300);
  check("...ordered side by side, each with its own photograph", (await txt('[data-testid="tienda-piece-arcoAlto"] output')) === "1" && (await txt('[data-testid="tienda-piece-arcoAncho"] output')) === "1" && (await attr('[data-testid="tienda-view-arcoAlto"]', "data-type")) === "arcoAlto");
  check("...and each of the three has its photograph", (await page.locator('[data-testid="tienda-view-arcoChico"] img, [data-testid="tienda-view-arcoAlto"] img, [data-testid="tienda-view-arcoAncho"] img').evaluateAll((els) => els.filter((e) => (e.getAttribute("src") || "").startsWith("data:image")).length)) === 3);
  await press('[data-testid="tienda-piece-arcoAncho-dec"]');
  await press('[data-testid="tienda-view-arcoAlto"]');
  await page.waitForTimeout(1200);
  check("...and the Alto takes up in 3-D in its size", (await attr('[data-testid="tienda-piece-viewer"]', "data-piece")) === "arcoAlto");
  await page.mouse.click(6, 6);
  for (let i = 0; i < 12 && (await count('[data-testid="tienda-piece-viewer"]')); i++) await page.waitForTimeout(250);

  // Rules: Shoving (its one setting) and its warnings, the rules cards.
  await press('[data-testid="tienda-law-shoving"]');
  // (Slides only and only opponents by default, user, 2026-10-21: "Make
  // the orange highlighted buttons the default, globally"; Slides only
  // brings Slide with it, user, so it never stands without it.)
  check("Shoving offers its settings, slides only and only opponents to start, Slide on with it", (await count('[data-testid="tienda-shove-settings"]')) === 1 && (await attr('[data-testid="tienda-shove-onRolls-off"]', "aria-pressed")) === "true" && (await attr('[data-testid="tienda-shove-own-off"]', "aria-pressed")) === "true" && (await page.evaluate(() => document.querySelector('[data-testid="tienda-law-slide-input"]').checked)) && (await count('[data-testid="shove-needs-slide"]')) === 0 && (await count('[data-testid^="tienda-shove-far-"]')) === 0);
  check("...and the line under it says only slides can shove, only the opponent's pieces", /Only slides can shove/.test(await page.locator('[data-testid="tienda-shove-now"]').innerText()) && /only your opponent's pieces/.test(await page.locator('[data-testid="tienda-shove-now"]').innerText()));
  // ...and which pieces a shove pushes, a slide's or a roll's (user: "all
  // pieces or only opponents", for slides only as well).
  await press('[data-testid="tienda-shove-own-on"]');
  check("...or all pieces, and the line says no more of whose", (await attr('[data-testid="tienda-shove-own-on"]', "aria-pressed")) === "true" && !/only your opponent's pieces/.test(await page.locator('[data-testid="tienda-shove-now"]').innerText()));
  await press('[data-testid="tienda-shove-onRolls-on"]');
  check("...slides and rolls: it warns that an Opa's shove needs 3 actions", (await attr('[data-testid="tienda-shove-onRolls-on"]', "aria-pressed")) === "true" && (await count('[data-testid="shove-opa-needs-three"]')) === 1);
  check("...says what shoves right now", /shove/.test(await page.locator('[data-testid="tienda-shove-now"]').innerText()));
  check("...and the pieces choice is there with it too", (await count('[data-testid="tienda-shove-own-on"]')) === 1 && (await count('[data-testid="tienda-shove-own-off"]')) === 1);
  // Pieces behind: they block, or go along, the whole line (user: "this
  // rule that can be toggled will allow you to push however many blocks
  // are in the path behind it").
  check("...and pieces behind: block (chosen), or pushed too", (await attr('[data-testid="tienda-shove-chain-off"]', "aria-pressed")) === "true" && (await count('[data-testid="tienda-shove-chain-on"]')) === 1);
  await press('[data-testid="tienda-shove-chain-on"]');
  check("...pushed too, and the line says so", (await attr('[data-testid="tienda-shove-chain-on"]', "aria-pressed")) === "true" && /pushed along too, the whole line/.test(await page.locator('[data-testid="tienda-shove-now"]').innerText()));
  await press('[data-testid="tienda-shove-chain-off"]');
  await press('[data-testid="tienda-shove-onRolls-off"]');
  check("Slides only again: Slide still on, no nothing-can-shove warning", (await attr('[data-testid="tienda-shove-onRolls-off"]', "aria-pressed")) === "true" && (await page.evaluate(() => document.querySelector('[data-testid="tienda-law-slide-input"]').checked)) && (await count('[data-testid="shove-needs-slide"]')) === 0);
  await press('[data-testid="tienda-law-slide"]');
  check("...and Slide off puts Shoving back on slides and rolls", (await attr('[data-testid="tienda-shove-onRolls-on"]', "aria-pressed")) === "true");
  await press('[data-testid="tienda-law-slide"]');
  await press('[data-testid="tienda-law-threeActions"]');
  check("...which 3 actions per turn clears", (await count('.td-warn')) === 0);
  await press('[data-testid="tienda-law-cantileverPivot"]');
  check("Cantilever pivot with nothing that can pivot warns", (await count('[data-testid="law-warning-cantileverPivot"]')) === 1);
  await press('[data-testid="tienda-piece-codo-inc"]');
  check("...and a Codo clears it", (await count('[data-testid="law-warning-cantileverPivot"]')) === 0);
  await press('[data-testid="tienda-law-slide-info"]');
  await page.waitForTimeout(900);
  check("\"How it works\" opens that rule's card over the form", (await attr('[data-testid="info-overlay"]', "data-open")) === "true" && (await count('[data-testid="rules-card-moves"]')) === 1);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(700);
  check("...Escape closes the card and the form stays", (await attr('[data-testid="info-overlay"]', "data-open")) === "false" && (await count('[data-testid="tienda-order"]')) === 1);

  // The board: black holes placed by hand, missing squares marked.
  await press('[data-testid="tienda-holes"]'); // (under Board, with the missing squares)
  check("Black holes get a place at once (at random)", /O row/.test(await txt('[data-testid="tienda-hole-where"]')));
  await press('[data-testid="tienda-hole-select"]');
  await page.waitForTimeout(500);
  await press('[data-testid="tienda-cell-0-4"]');
  check("the picker refuses a back row, and says why", /back rows/.test(await txt('[data-testid="tienda-picker-note"]')) && (await count('[data-testid="tienda-picker"]')) === 1);
  // Squares the random placement hasn't taken: a tap on the rolled pair
  // only keeps it (it was on 3-2 or its partner about one run in thirty,
  // and this failed). Two of them, neither the other's partner.
  const [first, pick] = await page.evaluate(() => ["3-2", "3-3", "4-2", "4-3"].filter((k) => { const b = document.querySelector(`[data-testid="tienda-cell-${k}"]`); return b && !b.dataset.mark && !b.querySelector(".mk"); }));
  // A tap marks the pair and the board stays up (user: "you select the
  // square and it immediately closes that choice menu. That shouldn't
  // happen ... press the square, see the one you've pressed, and then
  // click done"); another square moves it; the same one again leaves it.
  const markOf = (k) => attr(`[data-testid="tienda-cell-${k}"]`, "data-mark");
  await press(`[data-testid="tienda-cell-${first}"]`);
  check("...a tap marks the pair, and the board stays up", (await count('[data-testid="tienda-picker"]')) === 1 && (await markOf(first)) === "hand", JSON.stringify({ first, mark: await markOf(first) }));
  // (Inked in, not an O: user, the holes were "kind of hard to see".)
  check("...the pair drawn as black holes, inked in, in one pencil", (await count('[data-testid="tienda-picker"] .mk.bh[data-set="1"]')) === 2);
  await press(`[data-testid="tienda-cell-${pick}"]`);
  check("...a tap on another square moves it", (await markOf(pick)) === "hand" && !(await markOf(first)), JSON.stringify({ first: await markOf(first), pick: await markOf(pick) }));
  await press(`[data-testid="tienda-cell-${pick}"]`);
  check("...a tap on the marked square leaves it marked", (await count('[data-testid="tienda-picker"]')) === 1 && (await markOf(pick)) === "hand");
  await press('[data-testid="tienda-picker-done"]');
  // The software renderer can hold the store's frame for a while: wait
  // for the picker to go, up to a few seconds, not a fixed moment.
  for (let i = 0; i < 30 && (await count('[data-testid="tienda-picker"]')); i++) await page.waitForTimeout(200);
  const [pickRow, pickCol] = pick.split("-").map(Number);
  const holeWhere = await txt('[data-testid="tienda-hole-where"]');
  check("...Done places the pair and goes back to the form", (await count('[data-testid="tienda-picker"]')) === 0 && holeWhere.startsWith(`O row ${pickRow + 1}, col ${pickCol + 1}`) && !/random/.test(holeWhere), JSON.stringify({ pick, holeWhere }));
  // Two sets (user: "add the option to increase the number of black hole
  // sets to 2"): a second hole rolled, the one placed by hand kept; one
  // set again keeps that one.
  await press('[data-testid="tienda-hole-sets-2"]');
  const where2 = await txt('[data-testid="tienda-hole-where"]');
  // (How they work, said under Sets, user: "an explanation on the setup
  // page for the two black holes, how they work".)
  check("Black holes, two sets: a second rolled, the hand-placed one kept, and it says how they work", (where2.match(/O row/g) || []).length === 2 && where2.startsWith(`O row ${pickRow + 1}, col ${pickCol + 1}`)
    && /either one on the other half: you choose which singularity\. It comes out the normal way, one square past that singularity/.test(await txt('[data-testid="tienda-hole-sets-note"]')), where2);
  // The box under two sets (user: "a toggle switch that allows them to
  // exit from any of the three other black holes on the board").
  check("...with Exit from any hole to mark, unmarked", (await count('[data-testid="tienda-hole-any"]')) === 1 && !(await page.locator('[data-testid="tienda-hole-any-input"]').isChecked()));
  // Off, then On on a line of its own (user: "Red, circled area should
  // start a new line.").
  check("...its words: Off, the other half; On on a new line",
    /the other half of the board\.\nOn: can exit from any other singularity on the board\./.test(await txt('[data-testid="tienda-hole-any"]')), await txt('[data-testid="tienda-hole-any"]'));
  await press('[data-testid="tienda-hole-any"]');
  check("...marked, the words say any of the other three", (await page.locator('[data-testid="tienda-hole-any-input"]').isChecked()) && /any of the other three/.test(await txt('[data-testid="tienda-hole-sets-note"]')));
  // The picker with two sets (user: the dashed ring "is confusing"): no
  // ring; buttons over the board say which set a mark moves, the other
  // pair faded; a mark moves that set's hole.
  await press('[data-testid="tienda-hole-select"]');
  await page.waitForTimeout(500);
  const pk = await page.evaluate(() => ({
    rings: document.querySelectorAll('[data-testid="tienda-picker"] .mk.bh.rolled').length,
    aim1: document.querySelector('[data-testid="tienda-hole-aim-1"]')?.getAttribute("aria-pressed"),
    idle2: document.querySelectorAll('[data-testid="tienda-picker"] .mk.bh.idle[data-set="2"]').length,
    idle1: document.querySelectorAll('[data-testid="tienda-picker"] .mk.bh.idle[data-set="1"]').length,
    live1: document.querySelectorAll('[data-testid="tienda-picker"] .mk.bh.live[data-set="1"]').length,
    status: document.querySelector('[data-testid="tienda-hole-status"]')?.textContent || "",
  }));
  check("...the picker: no dashed rings, Set 1 chosen, Set 2's pair faded", pk.rings === 0 && pk.aim1 === "true" && pk.idle2 === 2 && pk.idle1 === 0, JSON.stringify(pk));
  // (Which pair a mark places, said and shown, user: "it's not clear which
  // one you're selecting at any given time".)
  check("...a line says which (Set 1, red pencil), its pair pulsing", /^Now placing Set 1 \(red pencil\): mark a square for its singularity\.$/.test(pk.status) && pk.live1 === 2, JSON.stringify(pk));
  await press('[data-testid="tienda-hole-aim-2"]');
  check("...Set 2 chosen: the line says so (blue pencil)", /^Now placing Set 2 \(blue pencil\)/.test(await txt('[data-testid="tienda-hole-status"]')), await txt('[data-testid="tienda-hole-status"]'));
  const far = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('[data-testid="tienda-picker"] .td-cell')];
    const rows = Math.max(...cells.map((b) => +b.dataset.row)) + 1, cols = Math.max(...cells.map((b) => +b.dataset.col)) + 1;
    const one = cells.filter((b) => b.querySelector('.mk.bh[data-set="1"]')).map((b) => [+b.dataset.row, +b.dataset.col]);
    const gap = (b) => Math.min(...one.map(([r, cc]) => Math.max(Math.abs(r - +b.dataset.row), Math.abs(cc - +b.dataset.col))));
    // The open square farthest from Set 1's pair (hatched ones are in the
    // back rows or beside it). Not "more than two squares off": with Set
    // 1 rolled across the middle there may be no such square.
    const c = cells.filter((b) => !b.querySelector(".mk") && !b.classList.contains("banned") && !b.classList.contains("piece")
      && !(+b.dataset.row * 2 === rows - 1 && +b.dataset.col * 2 === cols - 1) && gap(b) > 1).sort((a, b) => gap(b) - gap(a))[0];
    return c ? c.dataset.testid : null;
  });
  await press(`[data-testid="${far}"]`);
  await page.waitForTimeout(300);
  const moved = await page.evaluate((id) => ({
    two: !!document.querySelector(`[data-testid="${id}"] .mk.bh[data-set="2"]`),
    ones: document.querySelectorAll('[data-testid="tienda-picker"] .mk.bh[data-set="1"]').length,
    idle1: document.querySelectorAll('[data-testid="tienda-picker"] .mk.bh.idle[data-set="1"]').length,
  }), far);
  check("...Set 2 chosen, a mark moves its hole there; Set 1's pair stays, faded now", moved.two && moved.ones === 2 && moved.idle1 === 2, JSON.stringify({ far, ...moved }));
  await press('[data-testid="tienda-picker-done"]');
  for (let i = 0; i < 30 && (await count('[data-testid="tienda-picker"]')); i++) await page.waitForTimeout(200);
  const [farRow, farCol] = far.split("-").slice(2).map(Number);
  const where3 = await txt('[data-testid="tienda-hole-where"]');
  check("...Done: Set 1's hole kept first, Set 2's where it was marked", where3.startsWith(`O row ${pickRow + 1}, col ${pickCol + 1} · O row ${farRow + 1}, col ${farCol + 1}`), where3);
  await press('[data-testid="tienda-hole-any"]');
  await press('[data-testid="tienda-hole-sets-1"]');
  const where1 = await txt('[data-testid="tienda-hole-where"]');
  check("...one set again: the hand-placed one stays, and no Exit from any hole", (where1.match(/O row/g) || []).length === 1 && where1.startsWith(`O row ${pickRow + 1}, col ${pickCol + 1}`) && (await count('[data-testid="tienda-hole-any"]')) === 0, where1);
  await press('[data-testid="tienda-missing"]');
  await press('[data-testid="tienda-missing-count-inc"]');
  check("Missing squares: 2 pairs rolled at once", ((await txt('[data-testid="tienda-missing-where"]')).match(/X row/g) || []).length === 2);
  await press('[data-testid="tienda-missing-select"]');
  await page.waitForTimeout(500);
  await press('[data-testid="tienda-picker-random"]');
  const rolled = await count('[data-testid="tienda-picker"] [data-mark="rolled"]');
  // Mark one of our own: the first empty square the picker allows.
  const free = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('[data-testid="tienda-picker"] .td-cell')];
    const c = cells.find((b) => !b.dataset.mark && !b.classList.contains("wall") && !b.classList.contains("piece") && !b.querySelector(".mk") && +b.dataset.row > 2 && +b.dataset.row < 7);
    return c ? c.dataset.testid : null;
  });
  await press(`[data-testid="${free}"]`);
  await page.waitForTimeout(300);
  check(`...Random rolls them (${rolled} rolled), a tap marks one by hand`, rolled === 2 && (await attr(`[data-testid="${free}"]`, "data-mark")) === "hand");
  await shot("9-picker");
  await press('[data-testid="tienda-picker-done"]');
  await page.waitForTimeout(400);
  const where = await txt('[data-testid="tienda-missing-where"]');
  // (\b: a random "col 10 (random)" must not read as a hand-marked "col 1".)
  check(`...Done keeps it (${where})`, (where.match(/X row/g) || []).length === 2 && /X row \d+, col \d+\b(?! \(random\))/.test(where));
  check("the board diagram shows the marks (4 X, 2 O)", (await count('.td-diagram-mark')) === 6);

  // Who's playing, and a carbon copy.
  await press('[data-testid="tienda-opponent-light"]');
  await page.waitForTimeout(300);
  await press('[data-testid="tienda-skill-hard"]');
  check("the demonstrator can take Light, playing hard", (await attr('[data-testid="tienda-opponent-light"]', "aria-pressed")) === "true" && (await attr('[data-testid="tienda-skill-hard"]', "aria-pressed")) === "true");
  // A shuffled start, now the store has one too (user: "the only time that
  // there can be no shuffle start is the very first game when somebody's
  // learning how to play ... this is no longer just for Futuris").
  const shuffleBox = page.locator('[data-testid="tienda-random-input"]');
  check("Shuffled start on the form, just above Anywhere in your half, not ticked at first", (await shuffleBox.count()) === 1 && !(await shuffleBox.isChecked())
    && await page.evaluate(() => { const r = document.querySelector('[data-testid="tienda-random"]'); return !!r && !!r.nextElementSibling && r.nextElementSibling.getAttribute("data-testid") === "tienda-half-start"; }));
  await page.locator('[data-testid="tienda-random"]').scrollIntoViewIfNeeded();
  await press('[data-testid="tienda-random"]');
  check("...ticked", await shuffleBox.isChecked());
  const kb = await clearOfKeyboard(page, "tienda-copy-name", "tienda-copy-save");
  check("a name being written on it stands clear of a phone's keyboard, File a copy with it", kb.ok, kb.detail);
  check("...and the form goes back once the keyboard's away", kb.back, kb.detail);
  await page.locator('[data-testid="tienda-copy-name"]').fill("Test order");
  await press('[data-testid="tienda-copy-save"]');
  const copyId = await page.evaluate(() => { const c = document.querySelector('[data-testid^="tienda-copy-c"]'); return c && c.dataset.testid.replace("tienda-copy-", ""); });
  check("a carbon copy is filed, its shuffled start with it", !!copyId && (await page.evaluate(() => { const l = JSON.parse(localStorage.getItem("el-cabeza:tienda-orders") || "[]"); return l.length === 1 && l[0].selections.random === true; })));
  await press('[data-testid="tienda-piece-block1x3-dec"]');
  await press('[data-testid="tienda-random"]');
  await press(`[data-testid="tienda-copy-use-${copyId}"]`);
  await page.waitForTimeout(300);
  check("...and using it brings the order back, shuffled start and all", (await txt('[data-testid="tienda-piece-block1x3"] output')) === "1" && (await shuffleBox.isChecked()));
  await press('[data-testid="tienda-copy-name"]');
  await page.locator('[data-testid="tienda-copy-name"]').fill("Spare");
  await press('[data-testid="tienda-copy-save"]');
  const spare = await page.evaluate(() => { const c = [...document.querySelectorAll('[data-testid^="tienda-copy-c"]')].find((e) => e.dataset.name === "Spare"); return c && c.dataset.testid.replace("tienda-copy-", ""); });
  await press(`[data-testid="tienda-copy-toss-${spare}"]`);
  await press('[data-testid="tienda-copy-toss-yes"]');
  check("...and one can be thrown away (after asking)", (await page.evaluate(() => JSON.parse(localStorage.getItem("el-cabeza:tienda-orders") || "[]").map((c) => c.name).join(","))) === "Test order");
  await shot("10-form-bottom");

  // Placing it: the stamp, then that game.
  const handSpot = (where.match(/X row (\d+), col (\d+)\b(?! \(random\))/) || []).slice(1).map((n) => +n - 1);
  await page.locator('[data-testid="tienda-order-place"]').click({ timeout: 30000 });
  check("placing the order stamps it filled", (await attr('[data-testid="tienda-order"]', "data-filled")) === "true" && (await count('[data-testid="tienda-order-stamp"]')) === 1);
  await page.waitForTimeout(5000);
  const game = await page.evaluate(() => {
    const t = window.__TIENDA_THREE__;
    let cuts = 0, pockets = 0;
    t.boardGroup.traverse((o) => { if (o.name === "tienda-cut-square") cuts++; if (o.name === "tienda-pocket") pockets++; });
    return { pieces: (window.__EC_TEST_PIECES__ || []).map((p) => p.type), missing: window.__EC_TEST_MISSING_SQUARES__ || [], cuts, pockets };
  });
  const types = new Set(game.pieces);
  check(`the game has the pieces ordered (${[...types].sort().join(", ")})`, ["arcoAlto", "block1x3", "block2x3", "codo"].every((t) => types.has(t)));
  check("...the hand-marked square cut out", game.missing.length === 4 && game.missing.some((m) => m.row === handSpot[0] && m.col === handSpot[1]), JSON.stringify({ handSpot, missing: game.missing }));
  check("...cut squares and black holes drawn in the store's wood and brass", game.cuts === 4 && game.pockets === 2, JSON.stringify(game));
  // The game's rules: the corner menu, in the store's look (the price tag,
  // "Your order", and the typed sales slip it opens into).
  const slipTag = page.locator('[data-testid="corner-menu-tab"]');
  check("in the game, the sales slip's tag shows at the top left", (await slipTag.count()) === 1 && inView(await slipTag.boundingBox(), size) && (await attr('[data-testid="corner-menu"]', "data-look")) === "store" && /Your order/i.test(await slipTag.innerText()));
  await slipTag.click({ timeout: 30000 });
  await page.waitForTimeout(400);
  const slip = await page.locator('[data-testid="corner-menu-card"]').first().textContent().catch(() => "");
  check("...it unfolds to the order: laws, pieces, board", /LAWS/.test(slip) && /PIECES/.test(slip) && /BOARD/.test(slip) && /Shoving/.test(slip) && !/as far as it travels/.test(slip) && /Arco Alto/.test(slip), slip.replace(/\n/g, " | "));
  check("...its thanks the mural's: THANK YOU FOR SHOPPING AT BIG GLUTTS! (user: \"change both\")", /THANK YOU FOR SHOPPING AT\s*BIG GLUTTS!/.test(slip) && !/COME AGAIN/.test(slip), slip.replace(/\n/g, " | "));
  await press('[data-testid="corner-menu-law-shoving"]');
  await page.waitForTimeout(800);
  check("...and a law on it opens that law's card", (await attr('[data-testid="info-overlay"]', "data-open")) === "true");
  await shot("11-slip");
  check("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
}

/* ---- the page on its own (no tape beside it): the arrangements play ---- */
console.log("\nthe page alone, without its tape");
{
  const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("el-cabeza:singularity-seen", "1"); } catch (e) { /* none */ } }); // been to the Singularity: the extras are open (engine/journey.js; e2e-journey.mjs tests the lock)
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.addInitScript(() => { window.__EC_TEST_HOOKS__ = true; });
  await page.goto(`file://${DIST}/el-cabeza-tienda.html`);
  await page.waitForTimeout(2500);
  await page.locator('[data-testid="tienda-open-box"]').click({ timeout: 30000 });
  let st = null;
  for (let i = 0; i < 30; i++) { await page.waitForTimeout(500); st = await page.evaluate(() => window.__TIENDA_AUDIO__()); if (st.playing === "piece") break; }
  check(`without the tape the store plays its own arrangements (${st.tape}, ${st.playing})`, st.tape === "failed" && st.playing === "piece" && st.notes > 0);
  check("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
}

await browser.close();
server.close();
console.log(failures ? `\n${failures} check(s) failed` : "\nall tienda checks passed");
process.exit(failures ? 1 : 0);
