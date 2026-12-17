/* A new player's first game in the store, walked through (user,
   2026-10-17: "On a brand new game, when you start a game, it should just
   automatically select. You get to be the ash pieces, and the computer
   will be the walnut pieces ... Automatically selects easy, and all they
   have to do is just begin a game. They click begin a game, and then a
   little pop-up will say, "Welcome to your first game of El Cabeza."
   Copyright 1975 ... We need to create a first-time player walkthrough
   tutorial"; then: "Highlight the pieces as they're explained. Arrows to
   indicate stuff will be helpful. Make it perfectly transparent how the
   game is played. Hand-holding is encouraged here"; then, 2026-10-18:
   "Before the win conditions are shown, it should be mentioned that there
   are 2 ways to win, and then show them", and at "or crush the opponent's
   Cabeza", "it should cut to a zoomed in example of this happening to
   illustrate"; chassis/FirstGameTour.jsx).

   On a phone, from a fresh story: the computer on Easy playing Walnut and
   you Ash, moving first, chosen already; Try a Demo Game brings the cards at
   the top, the board framed under them and what each names lit up: both
   sides ringed and labelled; the two ways to win, both Cabezas ringed and
   numbered; your Cabeza, the row you win on lit green and an arrow to it,
   its head held a moment straight up from your Cabeza, then sliding along
   the row to both ends and back (user: "anywhere on the back row is
   valid"; held still with reduced motion);
   Walnut's Cabeza crushed, a cut to a close-up of copies of a block of
   yours rolling onto a copy of it, over and over (the real pieces
   untouched), the camera gliding back out on Next; your four blocks, named; the
   actions' lights ringed; arrows round the board and a fingertip along
   them. The computer waits on the cards, and a tap on a piece picks
   nothing while one's up. Then your turn: the pieces that can move glow,
   named (the boxed-in ones said so); each piece tapped told (its name, how
   far, how many times a turn: the Opa once, the Turrito twice), the camera
   in on it, an arrow to each square it can reach; the Flaco moved by
   tapping its square, then End turn pointed out, and pressed; Walnut's
   turn, then what it moved shown with an arrow from where it stood. Then
   the menu (user, 2026-10-21: "An addendum to the tutorial should be about
   the UI or user interface"): the piece in the corner ringed, labelled and
   calling; a tap on it opens the menu and the card for what's inside, each
   row ringed and said in the menu's words; Next, the buttons along its
   foot, drawn on the card, one ring round them; Back; a tap outside puts
   it away (the piece's card again), Open it opens it; Got it, the menu put
   away, the camera back, kept as done: Try a Demo Game again brings no tour. On
   a desktop: the card at the left, a mouse's words and a mouse's way round
   for the board; the first time through, no skipping it or ending it
   early (no Skip the tour, End the tour or Escape); every demo game has it,
   and once it's been gone through it can be skipped (user: "only the very
   first time you go through the tutorial, you should not be able to skip
   it"); the menu's cards in a mouse's words, the card beside the open
   menu. Zoomed in closer than the tour's look at a
   piece, a piece picked: as close still (in, never out), and in the
   middle of the room beside the card, not off to the right. A foldable
   open just over 900 across with large text: the card at the top as on
   a phone, a piece picked the camera in on it, in the middle. With reduced
   motion, the arrow's head steps from end to end of the row (no glide),
   and the menu card's lines and the rings round its buttons still take
   their turns. First, the question: how would you like to learn (full
   step-by-step instructions, or at a glance: pictures only). And the tour
   in pictures, no reading: a switch on each
   card, each card a picture, the board's labels icons; from a link too,
   and still with reduced motion.

   node tests/e2e-first-game-tour.mjs */
import { chromium } from "playwright";
import { openDockPanel } from "./dock-helpers.mjs";

const NOVA = "file:///home/user/el-cabeza-project/dist/el-cabeza-nova.html";
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--allow-file-access-from-files", "--enable-unsafe-swiftshader", "--use-gl=swiftshader"] });
let fails = 0, checks = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; console.log(`  ${ok ? "ok  " : "FAIL"} ${name}${!ok && detail ? " — " + detail : ""}`); };

async function open(phone) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => { window.__EC_TEST_HOOKS__ = true; window.__TIENDA_MUSIC_ONLY__ = "none"; });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`${NOVA}?fresh`);
  await page.waitForSelector('[data-testid="tienda-open-box"]', { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.locator('[data-testid="tienda-open-box"]').click();
  await page.waitForTimeout(3500);
  return { ctx, page, errs };
}
const tourOf = (page) => page.evaluate(() => window.__EC_TEST_TOUR__ && window.__EC_TEST_TOUR__());
const card = (page) => page.locator('[data-testid="tour-card"]');
const cardText = async (page) => ((await card(page).count()) ? (await card(page).innerText()).replace(/\s+/g, " ") : "");
const camOf = (page) => page.evaluate(() => { const c = window.__EC_TEST_CAM__(); return { theta: c.theta, phi: c.phi, radius: c.radius }; });
// The rings on the board (tourGroup): [{ pieceId, tone, pulse, faint }]; the lit row.
const rings = (page) => page.evaluate(() => window.__EC_TEST_THREE__().tourGroup.children.filter((c) => c.userData.kind === "tour-ring").map((c) => ({ ...c.userData, id: c.userData.pieceId })));
const band = (page) => page.evaluate(() => { const b = window.__EC_TEST_THREE__().tourGroup.children.find((c) => c.userData.kind === "tour-band"); return b ? b.userData.row : null; });
// A label's place on the screen, an arrow's path, a button's ring.
const tagBox = (page, key) => page.evaluate((k) => { const e = document.querySelector(`[data-testid="tour-marks"] [data-tag="${k}"]`); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, text: e.textContent }; }, key);
const arrowD = (page, key) => page.evaluate((k) => { const e = document.querySelector(`[data-testid="tour-marks"] [data-arrow="${k}"]`); return e ? e.getAttribute("d") || "" : null; }, key);
/* A wedge of the menu ringed as itself (user: "the highlight needs to
   follow the contour of the wedge itself, not a square"): the ring's own
   outline, the wedge's path laid over it, where it is on the screen; and
   no square drawn. */
const wedgeRing = (page, key, wedgeSel) => page.evaluate(([k, sel]) => {
  const g = document.querySelector(`[data-testid="tour-marks"] [data-ring="${k}"]`), w = document.querySelector(sel);
  const p = g && g.querySelector('path[data-shape="wedge"]'), sq = g && g.querySelector("rect.ec-tour-pulse"), wp = w && w.querySelector("path");
  if (!p || !wp) return null;
  const a = p.getBoundingClientRect(), b = wp.getBoundingClientRect();
  return { same: p.getAttribute("d") === wp.getAttribute("d"), off: Math.max(Math.abs(a.left - b.left), Math.abs(a.top - b.top), Math.abs(a.right - b.right), Math.abs(a.bottom - b.bottom)), square: sq ? +sq.getAttribute("width") : null };
}, [key, wedgeSel]);
/* ...and glowing (user: "Make the wedge outlines glow to make them a bit
   more prominent when they are featured in the tutorial"): its outline
   again under it, in the same place, through the blur, breathing; and on
   the screen the light round it: the pixels outside its line (more than
   6 px off it), with the glow and without (that ring held up, the pulses
   held at their peak), the ones it lights. (Held by opacity !important
   over the animations, never by stopping them: an animation stopped and
   let go starts again from its beginning, and the rings' turns would go
   out of step with the card's lines.) */
const wedgeGlow = async (page, key) => {
  const at = await page.evaluate((k) => {
    const g = document.querySelector(`[data-testid="tour-marks"] [data-ring="${k}"]`);
    const p = g && g.querySelector('path[data-shape="wedge"]'), gl = g && g.querySelector('path[data-glow="wedge"]');
    if (!p || !gl) return null;
    const f = document.getElementById("ec-tour-glow");
    return { same: !!p.getAttribute("d") && gl.getAttribute("d") === p.getAttribute("d") && gl.getAttribute("transform") === p.getAttribute("transform"), filter: gl.parentNode.getAttribute("filter"), blurs: f ? f.querySelectorAll("feGaussianBlur").length : 0, anim: getComputedStyle(gl.parentNode).animationName };
  }, key);
  if (!at) return null;
  await page.evaluate((k) => { const st = document.createElement("style"); st.id = "test-hold-glow"; st.textContent = `[data-testid="tour-marks"] [data-turn]{opacity:0!important}[data-testid="tour-marks"] [data-ring="${k}"]{opacity:1!important}.ec-tour-pulse,.ec-tour-glow{opacity:1!important}`; document.head.append(st); }, key);
  await page.waitForTimeout(250);
  const on = (await page.screenshot({ type: "png" })).toString("base64");
  await page.evaluate(() => { document.getElementById("test-hold-glow").textContent += '[data-testid="tour-marks"] .ec-tour-glow{opacity:0!important}'; });
  await page.waitForTimeout(250);
  const off = (await page.screenshot({ type: "png" })).toString("base64");
  await page.evaluate(() => document.getElementById("test-hold-glow").remove());
  at.lit = await page.evaluate(async ([k, a, b]) => {
    const p = document.querySelector(`[data-testid="tour-marks"] [data-ring="${k}"] path[data-shape="wedge"]`);
    const m = p.getScreenCTM(), r = p.getBoundingClientRect();
    const load = async (b64) => { const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode(); return img; };
    const ia = await load(a), ib = await load(b), sx = ia.naturalWidth / innerWidth;
    const x0 = Math.max(0, Math.floor(r.left - 30)), y0 = Math.max(0, Math.floor(r.top - 30)), w = Math.min(innerWidth - x0, Math.ceil(r.width + 60)), h = Math.min(innerHeight - y0, Math.ceil(r.height + 60));
    const px = (img) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.drawImage(img, x0 * sx, y0 * sx, w * sx, h * sx, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; };
    const da = px(ia), db = px(ib);
    const hit = document.createElement("canvas"); hit.width = innerWidth; hit.height = innerHeight;
    const c = hit.getContext("2d"), path = new Path2D(p.getAttribute("d"));
    c.setTransform(m.a, m.b, m.c, m.d, m.e, m.f); c.lineWidth = 12 / Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
    let outside = 0, lit = 0, inside = 0, litIn = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const X = x0 + i + 0.5, Y = y0 + j + 0.5, o = (j * w + i) * 4;
      if (c.isPointInStroke(path, X, Y)) continue;
      const brighter = da[o] + da[o + 1] + da[o + 2] - db[o] - db[o + 1] - db[o + 2] > 24;
      if (c.isPointInPath(path, X, Y)) { inside++; if (brighter) litIn++; } else { outside++; if (brighter) lit++; }
    }
    return { outside, lit, inside, litIn };
  }, [key, on, off]);
  return at;
};
const ringRect = (page, key) => page.evaluate((k) => { const e = document.querySelector(`[data-testid="tour-marks"] [data-ring="${k}"] rect.ec-tour-pulse`); return e ? { x: +e.getAttribute("x"), y: +e.getAttribute("y"), w: +e.getAttribute("width"), h: +e.getAttribute("height") } : null; }, key);
/* Labels over what they name (user, the crush card on a phone: "Opponent's
   cabeza flag is obscuring the actual piece a little bit too much. Perhaps
   it needs to be moved down off it to the right a little bit"): each
   label's data-anchor is that thing's box on the screen. */
const overOwn = (page) => page.evaluate(() => [...document.querySelectorAll('[data-testid="tour-marks"] [data-tag]')].filter((e) => {
  const a = (e.dataset.anchor || "").split(",").map(Number), r = e.getBoundingClientRect();
  return a.length === 4 && r.right > 0 && !(r.right <= a[0] || r.left >= a[2] || r.bottom <= a[1] || r.top >= a[3]);
}).map((e) => e.dataset.tag));
const anchorOf = (page, key) => page.evaluate((k) => { const e = document.querySelector(`[data-testid="tour-marks"] [data-tag="${k}"]`); const a = e && (e.dataset.anchor || "").split(",").map(Number); return a && a.length === 4 ? { x: a[0], y: a[1], w: a[2] - a[0], h: a[3] - a[1] } : null; }, key);
const boxOf = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, sel);
const overlap = (a, b) => !!a && !!b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inView = (b, W, H) => !!b && b.x >= 0 && b.y >= 0 && b.x + b.w <= W && b.y + b.h <= H;
/* The arrow to the row you win on, its head along the row (user: "Have
   the arrowhead of this long green arrow kind of slide across the back to
   indicate that anywhere on the back row is valid"): at each frame till
   it's read, the head's tip, and where the row's end squares and the
   square straight up from your Cabeza then are. Read, each tip along the
   row (u: 0 at its first square, 1 at its last), off its line and from
   the square up from your Cabeza (in squares). */
const sweepLog = (page) => page.evaluate(() => {
  const cols = (window.__EC_TEST_BOARD__ && window.__EC_TEST_BOARD__.cols) || 10;
  const cab = window.__EC_TEST_PIECES__.find((p) => p.id === "light-cabeza");
  const log = (window.__SWEEP__ = []), t0 = performance.now();
  const at = (c) => { const p = window.__EC_TEST_SQUARE_POS__(0, c); return p && [p.x, p.y]; };
  const tick = () => {
    if (window.__SWEEP__ !== log) return;
    const h = document.querySelector('[data-testid="tour-marks"] [data-head="arrow-path"]');
    const m = h && /^M(-?[\d.]+),(-?[\d.]+)/.exec(h.getAttribute("d") || "");
    log.push({ t: Math.round(performance.now() - t0), tip: m ? [+m[1], +m[2]] : null, a: at(0), b: at(cols - 1), c: at(cab.col), cols });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
const sweepFor = async (page, ms) => {
  for (let i = 0; i < 200 && (await page.evaluate(() => { const l = window.__SWEEP__ || []; return l.length ? l[l.length - 1].t : 0; })) < ms; i++) await page.waitForTimeout(100);
  const log = await page.evaluate(() => { const l = window.__SWEEP__; window.__SWEEP__ = null; return l || []; });
  return log.filter((s) => s.tip && s.a && s.b && s.c).map((s) => {
    const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], L = Math.hypot(dx, dy), sq = L / (s.cols - 1);
    const px = s.tip[0] - s.a[0], py = s.tip[1] - s.a[1];
    return { t: s.t, u: +((px * dx + py * dy) / (L * L)).toFixed(3), off: +(Math.abs(px * dy - py * dx) / L / sq).toFixed(2), fromCab: +(Math.hypot(s.tip[0] - s.c[0], s.tip[1] - s.c[1]) / sq).toFixed(2) };
  });
};
const spread = (sw) => (sw.length ? Math.max(...sw.map((s) => s.u)) - Math.min(...sw.map((s) => s.u)) : 0);
// (How many times it turns back: u moving the other way by more than 0.02.)
const turnsOf = (sw) => { let dir = 0, turns = 0, last = sw.length ? sw[0].u : 0; sw.forEach((s) => { const d = s.u - last; if (Math.abs(d) > 0.02) { const nd = Math.sign(d); if (dir && nd !== dir) turns++; dir = nd; last = s.u; } }); return turns; };
// Try a Demo Game; then the first card's question answered (words, unless
// `choose` says otherwise; null leaves it up).
async function begin(page, { choose = "words" } = {}) {
  await openDockPanel(page);
  await page.waitForTimeout(600);
  await page.locator('[data-testid="tienda-try-game"]').click({ force: true });
  for (let i = 0; i < 40 && !(await page.evaluate(() => window.__EC_TEST_ARMED__ === true)); i++) await page.waitForTimeout(250);
  await page.waitForTimeout(1200);
  if (choose && (await page.locator(`[data-testid="tour-choose-${choose}"]`).count())) {
    await page.locator(`[data-testid="tour-choose-${choose}"]`).click();
    await page.waitForTimeout(900);
  }
}
// Next, and the camera's glide to the card's view over.
const next = async (page) => { await page.locator('[data-testid="tour-next"]').click(); await page.waitForTimeout(2600); };

/* ---------------------------------------------------------------- phone */
{
  console.log("[phone: the whole first turn]");
  const W = 412, H = 915;
  const { ctx, page, errs } = await open(true);
  const tap = (x, y) => page.touchscreen.tap(x, y);
  const posOf = (id) => page.evaluate((i) => window.__EC_TEST_SCREEN_POS__(i), id);
  // The new player's sides, chosen already.
  const prefs = await page.evaluate(() => JSON.parse(localStorage.getItem("el-cabeza:opponent") || "null"));
  check("a new player plays the computer on Easy: it's Walnut, you're Ash and move first", prefs && prefs.aiPlayer === "dark" && prefs.aiDifficulty === "easy" && prefs.humanStartSide === "light", JSON.stringify(prefs));
  await openDockPanel(page);
  await page.waitForTimeout(600);
  const panel = await page.locator('[data-testid="dock-panel"]').innerText();
  check("the store's menu opens on Easy picked, nothing to choose but Try a Demo Game", /easy/i.test(panel) && (await page.locator('[data-ec-diff-back]').count()) === 1 && /ash to move/i.test(panel), panel.replace(/\s+/g, " ").slice(0, 160));
  await page.locator('[data-testid="tienda-try-game"]').click({ force: true });
  for (let i = 0; i < 40 && !(await page.evaluate(() => window.__EC_TEST_ARMED__ === true)); i++) await page.waitForTimeout(250);
  await page.waitForTimeout(1500);
  // (First how you'd like to learn: the full instructions, here.)
  check("Try a Demo Game: first, how would you like to learn", (await tourOf(page)).step === "choose");
  await page.locator('[data-testid="tour-choose-words"]').click();
  await page.waitForTimeout(2000);

  // The welcome: both sides ringed and labelled, the board under the card.
  let t = await cardText(page);
  let tour = await tourOf(page);
  check("Full step-by-step instructions: the welcome card", tour.step === "welcome" && /Welcome to your first game of El Cabeza\./.test(t), t);
  check("...the year under it, as on the box", (await page.locator('[data-testid="tour-sub"]').innerText()).includes("© 1975"));
  check("...you're Ash, ringed in yellow; the computer Walnut, ringed in red", /You play Ash: the light pieces on your side, ringed in yellow\./.test(t) && /Your opponent, the computer, plays Walnut: the dark pieces across the board, ringed in red\./.test(t), t);
  let cardBox = await card(page).boundingBox();
  check("...a card at the top, the board not dimmed (no screen over it)", cardBox && cardBox.y < 140 && (await page.locator('[data-testid="tour-scrim"]').count()) === 0, JSON.stringify(cardBox));
  let r = await rings(page);
  check("...every piece ringed on the board: yours yellow and pulsing, Walnut's red", r.length === 10 && r.filter((x) => x.id.startsWith("light-") && x.tone === "mine" && x.pulse).length === 5 && r.filter((x) => x.id.startsWith("dark-") && x.tone === "foe").length === 5, JSON.stringify(r));
  const mineTag = await tagBox(page, "mine"), foeTag = await tagBox(page, "foe");
  const covered = [];
  const cover = async (card) => (await overOwn(page)).forEach((k) => covered.push(`${card}: ${k}`));
  await cover("welcome");
  check("...labelled ASH · YOU and WALNUT · THE COMPUTER, on the screen, clear of the card", !!mineTag && /Ash · you/i.test(mineTag.text) && !!foeTag && /Walnut · the computer/i.test(foeTag.text) && inView(mineTag, W, H) && inView(foeTag, W, H) && !overlap(mineTag, cardBox) && !overlap(foeTag, cardBox), JSON.stringify({ mineTag, foeTag, cardBox }));
  let cam = await camOf(page);
  check("...the board turned to show it, from your side and a little lower than straight down", tour.framed && Math.abs(cam.phi - 0.45) < 0.02 && Math.abs(Math.atan2(Math.sin(cam.theta), Math.cos(cam.theta))) < 0.02, JSON.stringify(cam));
  const dc = await posOf("dark-cabeza");
  check("...Walnut's side seen below the card, not under it", !!dc && dc.y > cardBox.y + cardBox.height, JSON.stringify({ dc, cardBox }));

  // Two ways to win, before either: both Cabezas ringed and numbered.
  await next(page);
  t = await cardText(page);
  check("Next: there are two ways to win, both said", /There are two ways to win\./.test(t) && /1\. Get your Cabeza across the board to your opponent's back row\./.test(t) && /2\. Crush opponent's Cabeza with one of your blocks\./.test(t) && /2 of 8/i.test(t), t);
  r = await rings(page);
  cardBox = await card(page).boundingBox();
  const way1 = await tagBox(page, "way-1"), way2 = await tagBox(page, "way-2");
  await cover("ways");
  check("...both Cabezas ringed and pulsing, the row you'd win on lit", r.length === 2 && r.some((x) => x.id === "light-cabeza" && x.tone === "mine" && x.pulse) && r.some((x) => x.id === "dark-cabeza" && x.tone === "foe" && x.pulse) && (await band(page)) === 0, JSON.stringify({ r, band: await band(page) }));
  check("...each numbered, on the screen and clear of the card", !!way1 && /1 · Your Cabeza across/i.test(way1.text) && !!way2 && /2 · Crush opponent's Cabeza/i.test(way2.text) && [way1, way2].every((b) => inView(b, W, H) && !overlap(b, cardBox)) && !overlap(way1, way2), JSON.stringify({ way1, way2, cardBox }));
  // (The arrow to the row is the next card's alone, user: "That should
  // only be on the following slide, 3 of 8. 2 of 8 is not necessary.")
  check("...and no arrow to the row yet", (await arrowD(page, "arrow-path")) === null);

  // The first: your Cabeza, the row lit green, an arrow there. Shown big
  // first, then brought down into its place (user: "start it with an
  // enlarged image of it and then have it zoom down back into where it
  // belongs on the board to kind of really emphasize to them what it is
  // that they're looking at").
  await page.locator('[data-testid="tour-next"]').click();
  const realShown = () => page.evaluate(() => window.__EC_TEST_THREE__().pieceGroup.children.filter((c) => c.userData.pieceId === "light-cabeza").every((c) => c.visible));
  let held = null;
  for (let i = 0; i < 40 && !held; i++) { const c = (await tourOf(page)).cabIntro; if (c && c.phase === "hold") held = c; else await page.waitForTimeout(50); }
  cardBox = await card(page).boundingBox();
  const bigTag = await tagBox(page, "cabeza");
  check(`Next: your Cabeza shown big first (${held && Math.round(held.px)} px across, ${held && Math.round(held.realPx)} on the board), under the card, the real one hidden`, !!held && held.px > 3.5 * held.realPx && held.y > cardBox.y + cardBox.height && !(await realShown()), JSON.stringify({ held, cardBox }));
  check("...labelled YOUR CABEZA under it, and no arrow yet", !!bigTag && /your cabeza/i.test(bigTag.text) && !!held && bigTag.y > held.y && (await arrowD(page, "arrow-path")) === null, JSON.stringify({ bigTag, held }));
  let last = held, smaller = false;
  for (let i = 0; i < 120; i++) {
    const c = (await tourOf(page)).cabIntro;
    if (!c) break;
    if (c.phase === "down" && c.px < held.px * 0.8) smaller = true;
    last = c;
    await page.waitForTimeout(50);
  }
  // (The arrow's head, from when it's drawn: read below.)
  await sweepLog(page);
  check(`...then down it comes, shrinking, onto its own square (${last && Math.round(last.x)},${last && Math.round(last.y)} vs ${last && Math.round(last.realX)},${last && Math.round(last.realY)})`, smaller && !!last && Math.hypot(last.x - last.realX, last.y - last.realY) < 3 && Math.abs(last.px - last.realPx) < 2 && !(await tourOf(page)).cabIntro, JSON.stringify(last));
  check("...the real one back on the board, and only one Cabeza drawn", (await realShown()) && (await page.evaluate(() => window.__EC_TEST_THREE__().boardGroup.children.filter((c) => c.userData.kind === "tour-cab").length)) === 0);
  await page.waitForTimeout(300);
  t = await cardText(page);
  // (After the welcome names Walnut, it's "your opponent", user: "This
  // should say your opponent ... not walnut".)
  check("Next: the first way, your Cabeza to your opponent's back row, lit green", /1\. Get your Cabeza across\./.test(t) && /your opponent's back row, the far edge lit green/.test(t) && !/Walnut/.test(t), t);
  // (Not "one square at a time": user, "a novice ... assume it only moves
  // one space per turn, when in fact it can move two".)
  check("...how far a turn takes it: up to two squares, any direction, diagonals too", /It can step up to two squares a turn, in any direction, even diagonally\./.test(t) && !/one square at a time/.test(t), t);
  r = await rings(page);
  check("...your Cabeza ringed, Walnut's back row lit on the board", r.length === 1 && r[0].id === "light-cabeza" && r[0].pulse && (await band(page)) === 0, JSON.stringify({ r, band: await band(page) }));
  const path = await arrowD(page, "arrow-path");
  const goalTag = await tagBox(page, "goal");
  await cover("goal");
  check("...an arrow from it to the row, and the row labelled your goal", !!path && path.length > 10 && !!goalTag && /back row · your goal/i.test(goalTag.text) && inView(goalTag, W, H), JSON.stringify({ path, goalTag }));
  // Its head where your Cabeza would come in, then along the row to both
  // ends and back: anywhere on it wins.
  const sw = await sweepFor(page, 7200);
  const early = sw.filter((s) => s.t < 400);
  check(`...its head first straight up from your Cabeza, held a moment (${early.length ? Math.max(...early.map((s) => s.fromCab)) : "-"} of a square off)`, early.length >= 2 && early.every((s) => s.fromCab < 0.3) && spread(early) < 0.01, JSON.stringify(early));
  check(`...then sliding along the row, to its first square and its last and back (${Math.min(...sw.map((s) => s.u))} to ${Math.max(...sw.map((s) => s.u))}, ${turnsOf(sw)} turns, ${Math.max(...sw.map((s) => s.off))} of a square off its line at most)`, sw.length >= 20 && sw.every((s) => s.off < 0.35) && Math.min(...sw.map((s) => s.u)) < 0.03 && Math.max(...sw.map((s) => s.u)) > 0.97 && turnsOf(sw) >= 2, JSON.stringify(sw.filter((_, i) => i % 6 === 0)));

  // The second: a cut to a close-up of a crush, played over and over.
  const boardCam = await camOf(page);
  const realBefore = await page.evaluate(() => window.__EC_TEST_PIECES__.map((p) => `${p.id}@${p.row},${p.col}`).join(" "));
  await page.locator('[data-testid="tour-next"]').click();
  await page.waitForTimeout(250);
  t = await cardText(page);
  check("Next: the second way, crush your opponent's Cabeza: roll a block onto it", /2\. Crush opponent's Cabeza\./.test(t) && /Roll one of your blocks onto your opponent's Cabeza and it's crushed: you win\./.test(t) && !/up close/i.test(t) &&/Your opponent wins the same two ways, so keep your own Cabeza out from under their blocks\./.test(t) && !/Walnut/.test(t), t);
  let cut = await page.evaluate(() => window.__EC_TEST_CAM__());
  check("...a cut, not a glide: the view there at once, in close and lower", Math.abs(cut.view.radius - cut.radius) < 0.01 && Math.abs(cut.view.phi - cut.phi) < 0.01 && Math.abs(cut.phi - 0.85) < 0.02 && cut.radius < 0.6 * boardCam.radius, JSON.stringify({ boardCam, goal: { phi: cut.phi, radius: cut.radius }, view: cut.view }));
  tour = await tourOf(page);
  const demo = tour.crush;
  check("...copies of the Turrito and Walnut's Cabeza on an empty square near the middle", !!demo && demo.block === "light-turrito" && !!demo.cab && demo.cab.row >= 3 && demo.cab.row <= 6 && demo.cab.col >= 3 && demo.cab.col <= 6 && (await page.evaluate(() => window.__EC_TEST_THREE__().boardGroup.children.filter((c) => c.userData.kind === "tour-crush").length)) === 1, JSON.stringify(demo));
  r = await rings(page);
  cardBox = await card(page).boundingBox();
  const crushCab = await tagBox(page, "crush-cabeza"), crushBlock = await tagBox(page, "crush-block");
  check("...the copied Cabeza ringed red, both named on the screen below the card", r.some((x) => x.id === "tour-crush-cabeza" && x.tone === "foe" && x.pulse) && !!crushCab && /Opponent's Cabeza/i.test(crushCab.text) && !!crushBlock && /Your Turrito/i.test(crushBlock.text) && [crushCab, crushBlock].every((b) => inView(b, W, H) && !overlap(b, cardBox)), JSON.stringify({ r, crushCab, crushBlock, cardBox }));
  const cabAt = await anchorOf(page, "crush-cabeza"), over = await overOwn(page);
  await cover("crush");
  check("...neither label over what it names: OPPONENT'S CABEZA off the piece, to its right (user: \"moved down off it to the right a little bit\")", over.length === 0 && !!cabAt && !overlap(crushCab, cabAt) && crushCab.x + crushCab.w / 2 > cabAt.x + cabAt.w / 2, JSON.stringify({ over, crushCab, cabAt }));
  const seen = new Set();
  let pressed = 0, loops = 0, blockAt0 = null, blockAt1 = null;
  for (let i = 0; i < 90 && !(seen.has("crushed") && loops >= 1 && seen.has("in")); i++) {
    const c = (await tourOf(page)).crush;
    if (c) { seen.add(c.phase); if (c.phase === "crushed") pressed = Math.max(pressed, c.press); loops = c.loops; }
    const b = await tagBox(page, "crush-block");
    if (b && c && c.phase === "in" && !blockAt0) blockAt0 = b;
    if (b && c && c.phase === "crushed" && !blockAt1) blockAt1 = b;
    await page.waitForTimeout(80);
  }
  check("...the block rolls on and the Cabeza's pressed flat, then again", seen.has("crushed") && pressed > 0.99 && loops >= 1, JSON.stringify({ seen: [...seen], pressed, loops }));
  check("...the block's label goes with it as it rolls", !!blockAt0 && !!blockAt1 && blockAt1.x > blockAt0.x + 4, JSON.stringify({ blockAt0, blockAt1 }));
  check("...the real pieces untouched, and nothing played", (await page.evaluate(() => window.__EC_TEST_PIECES__.map((p) => `${p.id}@${p.row},${p.col}`).join(" "))) === realBefore && (await page.evaluate(() => (window.__EC_TEST_TURNS__ || []).length)) === 0);
  await page.locator('[data-testid="tour-next"]').click();
  await page.waitForTimeout(250);
  const out = await page.evaluate(() => window.__EC_TEST_CAM__());
  check("Next: the close-up gone, the camera gliding back out", (await tourOf(page)).crush === null && (await page.evaluate(() => window.__EC_TEST_THREE__().boardGroup.children.filter((c) => c.userData.kind === "tour-crush").length)) === 0 && out.view.radius < out.radius - 0.5 && Math.abs(out.phi - 0.45) < 0.02, JSON.stringify({ goal: { phi: out.phi, radius: out.radius }, view: out.view }));
  await page.waitForTimeout(2400);

  // Your blocks, each named on the board.
  t = await cardText(page);
  check("Next: your four blocks, named on the board; they roll, never corner to corner", /Your four blocks\./.test(t) && /The Turrito, the Flaco, the Chato, and the Opa, named on the board\./.test(t) && /never corner to corner/.test(t), t);
  r = await rings(page);
  cardBox = await card(page).boundingBox();
  const names = await Promise.all(["light-turrito", "light-flaco", "light-chato", "light-opa"].map((id) => tagBox(page, id)));
  await cover("blocks");
  check("...each ringed and its name beside it", r.length === 4 && !r.some((x) => x.id === "light-cabeza") && names.every((b, i) => b && b.text.toLowerCase() === ["turrito", "flaco", "chato", "opa"][i]), JSON.stringify(names));
  check("...the names on the screen, none over another or the card", names.every((b) => inView(b, W, H) && !overlap(b, cardBox)) && names.every((a, i) => names.every((b, j) => i === j || !overlap(a, b))), JSON.stringify(names));

  // Your turn: two actions, the lights that count them ringed.
  await next(page);
  t = await cardText(page);
  check("Next: you move first, a piece rolled once or twice a turn, the Opa once (the user's words)", /You move first\./.test(t) && /Each turn, select a piece to roll on its edge either once or twice\./.test(t) && /Note: the Opa \(large cube\) only rolls on its edge once due to its large size\./.test(t) && /The lights at the foot of the screen count how many are left\./.test(t) && !/actions, all for one piece/.test(t), t);
  // (Hold to end, always on: said here, user: "As long as it is clearly
  // explained somewhere".)
  // (The hold alone, as the game is played, user: "Don't teach them
  // something that's not going to be used in the actual game".)
  check("...and how to end a turn sooner: hold the piece you moved (no End turn taught)", /To end it sooner, hold the piece you moved until its ring closes\./.test(t) && !/End turn/.test(t), t);
  check("...the Note in italics", await page.evaluate(() => { const i = document.querySelector('[data-testid="tour-note-line"] i'); return !!i && i.textContent === "Note" && getComputedStyle(i).fontStyle === "italic"; }));
  const counter = await boxOf(page, '[data-testid="points-counter"]');
  const ring = await ringRect(page, "actions");
  const actionsTag = await tagBox(page, "actions");
  await cover("actions");
  check("...the lights ringed, and labelled 2 actions a turn above them", !!counter && !!ring && ring.w > counter.w && ring.x < counter.x && !!actionsTag && /2 actions a turn/i.test(actionsTag.text) && actionsTag.y + actionsTag.h <= counter.y, JSON.stringify({ counter, ring, actionsTag }));
  // (User: "Action counter in fresh game / tutorial should be yellow to
  // match the yellow color chosen for user piece label tags & same for
  // opponent--colors should match.")
  const ember = () => page.evaluate(() => { const c = document.querySelector('[data-testid="points-counter"]'); return c ? c.style.getPropertyValue("--ec-ember").trim().toLowerCase() : null; });
  const yours = await ember();
  check(`...your lights in your tags' yellow (${yours})`, yours === "#ffd23f", yours);

  // The board turns: arrows round it, a fingertip along them.
  await next(page);
  t = await cardText(page);
  check("Next: the board turns any way (a finger's words: drag, pinch)", /Turn the board any way you like\./.test(t) && /Pinch to zoom/.test(t), t);
  check("...and two fingers move it (user: \"mention the two-finger panning, up, down, left, right\")", /Drag one finger to turn it all the way around, two to move it up, down, or sideways\./.test(t), t);
  tour = await tourOf(page);
  const near = await page.evaluate(() => { const e = document.querySelector('[data-orbit="near"] path.ec-tour-march'); return e ? e.getAttribute("d") || "" : ""; });
  const f0 = await page.evaluate(() => +document.querySelector('[data-orbit="finger"]').getAttribute("cx"));
  await page.waitForTimeout(350);
  const f1 = await page.evaluate(() => +document.querySelector('[data-orbit="finger"]').getAttribute("cx"));
  check("...arrows round the board, a finger's way, and a fingertip moving along them", near.length > 10 && !!tour.marks.orbit && tour.marks.orbit.mouse === false && f0 !== f1, JSON.stringify({ near: near.slice(0, 40), f0, f1 }));
  check("...and the computer hasn't moved while the cards were up", (await page.evaluate(() => window.__EC_TEST_PIECES__.filter((q) => q.owner === "dark" && q.row <= 2).length)) === 5 && (await page.evaluate(() => (window.__EC_TEST_TURNS__ || []).length)) === 0);
  let at = await posOf("light-opa");
  await tap(at.x, at.y);
  await page.waitForTimeout(800);
  tour = await tourOf(page);
  check("...and a tap on a piece while a card's up picks nothing", tour.step === "board" && tour.marks.arrows.length === 0 && /Turn the board any way you like\./.test(await cardText(page)) && (await page.locator('[data-testid="piece-card"]').count()) === 0, JSON.stringify(tour.marks));

  // Your move: the pieces that can move glow, named.
  await next(page);
  t = await cardText(page);
  check("Let's play: your move, tap a piece outlined in yellow; the boxed-in ones said", (await tourOf(page)).step === "pieces" && /Your move: tap a piece outlined in yellow\./.test(t) && /Your Cabeza and the Turrito are boxed in for now/.test(t), t);
  r = await rings(page);
  check("...the Chato, the Opa and the Flaco glow; the Cabeza and the Turrito dim", ["light-chato", "light-opa", "light-flaco"].every((id) => r.some((x) => x.id === id && x.tone === "mine" && x.pulse)) && ["light-cabeza", "light-turrito"].every((id) => r.some((x) => x.id === id && x.tone === "dim" && !x.pulse)), JSON.stringify(r));
  check("...and labelled, the dim ones boxed in", /turrito · boxed in/i.test(((await tagBox(page, "light-turrito")) || {}).text || "") && /^opa$/i.test(((await tagBox(page, "light-opa")) || {}).text || ""));
  await cover("pieces");
  check("...and on no card so far is a label over what it names", covered.length === 0, covered.join(" | "));
  const before = await camOf(page);

  // The Opa: its lesson, the camera in on it, an arrow to its square.
  at = await posOf("light-opa");
  await tap(at.x, at.y);
  await page.waitForTimeout(2800);
  t = await cardText(page);
  check("the Opa tapped: its name, two squares a roll, once a turn", /The Opa/.test(t) && /rolls two squares at once/.test(t) && /moves once a turn/.test(t), t);
  check("...and the arrows to where it can go: tap one", /The arrows show every square it can reach: tap one/.test(t), t);
  tour = await tourOf(page);
  const opaArrow = await arrowD(page, "arrow-move-N");
  check("...an arrow from it to the square two ahead", tour.marks.arrows.length === 1 && tour.marks.arrows[0].key === "move-N" && !!opaArrow && opaArrow.length > 10, JSON.stringify({ arrows: tour.marks.arrows, opaArrow }));
  cam = await camOf(page);
  check("...the camera in a little on it, from a little lower than straight down", tour.framed && Math.abs(cam.phi - 0.6) < 0.02 && cam.radius < before.radius, `${JSON.stringify(before)} -> ${JSON.stringify(cam)}`);
  at = await posOf("light-opa");
  const box2 = await card(page).boundingBox();
  check("...the piece in sight, below the card", at.y > box2.y + box2.height && at.y < H - 60 && at.x > 0 && at.x < W, JSON.stringify({ at, card: box2 }));
  check("...the piece card stands aside for the tour's", (await page.locator('[data-testid="piece-card"]').count()) === 0);

  // The Turrito: hemmed in, twice a turn.
  at = await posOf("light-turrito");
  await tap(at.x, at.y);
  await page.waitForTimeout(2800);
  t = await cardText(page);
  check("the Turrito tapped: its name, twice a turn, and it can't move just now", /The Turrito/.test(t) && /roll twice a turn/.test(t) && /can't move from where it is just now/.test(t) && (await tourOf(page)).marks.arrows.length === 0, t);
  // Your Cabeza: the piece you win with.
  at = await posOf("light-cabeza");
  await tap(at.x, at.y);
  await page.waitForTimeout(2800);
  t = await cardText(page);
  check("your Cabeza tapped: one square any way, step twice a turn, your opponent's back row", /Your Cabeza/.test(t) && /One square any way, corners too/.test(t) && /step twice a turn/.test(t) && /your opponent's back row/.test(t), t);

  // The Flaco: a roll by tapping its square; then the hold taught, not End turn.
  at = await posOf("light-flaco");
  await tap(at.x, at.y);
  await page.waitForTimeout(2800);
  tour = await tourOf(page);
  check("the Flaco tapped: an arrow to each square it can reach", /The Flaco/.test(await cardText(page)) && tour.marks.arrows.some((a) => a.key === "move-E"), JSON.stringify(tour.marks.arrows));
  const flaco = (await page.evaluate(() => window.__EC_TEST_PIECES__)).find((p) => p.id === "light-flaco");
  const sq = await page.evaluate(([rr, cc]) => window.__EC_TEST_SQUARE_POS__(rr, cc), [flaco.row, flaco.col + 1]);
  await tap(sq.x, sq.y);
  for (let i = 0; i < 20; i++) { const q = (await page.evaluate(() => window.__EC_TEST_PIECES__)).find((p) => p.id === "light-flaco"); if (q.col === flaco.col + 1) break; await page.waitForTimeout(250); }
  await page.waitForTimeout(2600);
  const rolled = (await page.evaluate(() => window.__EC_TEST_PIECES__)).find((p) => p.id === "light-flaco");
  check("a tap on its marked square rolls it there", rolled.col === flaco.col + 1 && rolled.row === flaco.row, JSON.stringify(rolled));
  t = await cardText(page);
  const endRing = await ringRect(page, "end");
  const endTag = await tagBox(page, "end");
  check("...one action left: the card says move it again, or hold the piece (no End turn)", /One action left: move it again, or hold the piece until its ring closes\./.test(t) && !/End turn/.test(t), t);
  check("...and nothing on the screen points to an End turn button", !endRing && !endTag, JSON.stringify({ endRing, endTag }));
  check("...and arrows for its next roll", (await tourOf(page)).marks.arrows.length >= 1);
  await page.locator('[data-testid="stop-here-float"]').click();
  await page.waitForTimeout(600);
  if (await page.locator('[data-testid="end-turn-ask-end"]').count()) await page.locator('[data-testid="end-turn-ask-end"]').click();
  // (Walnut's lights in its tags' red, while they're its: read as soon as
  // they say Walnut.)
  let theirs = null;
  for (let i = 0; i < 60 && !theirs; i++) {
    theirs = await page.evaluate(() => { const c = document.querySelector('[data-testid="points-counter"]'); return c && /walnut/i.test(c.textContent) ? c.style.getPropertyValue("--ec-ember").trim().toLowerCase() : null; });
    if (!theirs) await page.waitForTimeout(100);
  }
  for (let i = 0; i < 30 && (await tourOf(page)).step === "pieces"; i++) await page.waitForTimeout(250);
  t = await cardText(page);
  check("End turn: Walnut's turn, its own card", (await tourOf(page)).step === "foe" && /(Your opponent's turn\.|Your opponent moved its|Your turn again\.)/.test(t), t);
  check(`...Walnut's lights in its tags' red (${theirs})`, theirs === "#ff5470", theirs);

  // The computer's move watched (user: "it happens too abruptly. The camera
  // should slowly pan in to watch the opponent's piece move so the user can
  // see it happening"): the camera glides in, lower, on the piece it moves,
  // and the piece goes only once it's there.
  const foeAt = () => page.evaluate(() => JSON.stringify(window.__EC_TEST_PIECES__.filter((p) => p.owner === "dark").map((p) => [p.id, p.row, p.col, p.w, p.h, p.z])));
  const foe0 = await foeAt();
  const watch = [];
  for (let i = 0; i < 150; i++) {
    const v = (await page.evaluate(() => window.__EC_TEST_CAM__().view));
    const moved = (await foeAt()) !== foe0;
    watch.push({ phi: +v.phi.toFixed(3), radius: +v.radius.toFixed(2), moved });
    if (moved) break;
    await page.waitForTimeout(100);
  }
  const movedAt = watch.findIndex((w) => w.moved);
  const inFirst = watch.slice(0, Math.max(0, movedAt)).findIndex((w) => Math.abs(w.phi - 0.72) < 0.03);
  check("the computer's turn: the camera glides in on its piece, and it moves only once the camera's there", movedAt > 0 && inFirst >= 0 && inFirst < movedAt && watch[0].phi < 0.69, JSON.stringify({ movedAt, inFirst, watch: watch.filter((w, i) => i % 3 === 0 || w.moved) }));
  // The computer moves: what it moved, an arrow from where it stood.
  for (let i = 0; i < 60 && !(await page.evaluate(() => window.__EC_TEST_TO_MOVE__() === "light")); i++) await page.waitForTimeout(500);
  await page.waitForTimeout(2600);
  t = await cardText(page);
  tour = await tourOf(page);
  const moved = tour.marks.arrows.find((a) => a.key.startsWith("moved-"));
  const movedId = moved ? moved.key.slice("moved-".length) : null;
  check("the computer's moved: the card names what it moved", /Your opponent moved its (Turrito|Flaco|Chato|Opa|Cabeza)/.test(t), t);
  r = await rings(page);
  check("...an arrow from where it stood, the piece ringed red there and where it was", !!movedId && ((await arrowD(page, `arrow-${moved.key}`)) || "").length > 10 && r.filter((x) => x.id === movedId && x.tone === "foe").length === 2 && r.some((x) => x.id === movedId && x.faint), JSON.stringify({ moved, r }));
  check("...and labelled", /Opponent's/i.test(((movedId && (await tagBox(page, movedId))) || {}).text || ""));

  /* Then the menu (user: "An addendum to the tutorial should be about the
     UI or user interface. For example, the lower right hand corner has
     the 3D spinning piece. Maybe there should be a page or two in the
     tutorial explaining like what that's for, when it opens up, what the
     buttons inside of it do, that sort of thing"): Next, not Got it, here;
     then the piece in the corner, what's inside the menu, the buttons
     along its foot. */
  check("...and Next: a look at the menu before your move", /Before your next move, a quick look at your menu\./.test(t) && (await page.locator('[data-testid="tour-next"]').count()) === 1 && (await page.locator('[data-testid="tour-done"]').count()) === 0, t);
  const saved = tour.saved;
  const dockOpen = () => page.evaluate(() => document.querySelector('[data-testid="dock-panel"]').dataset.open === "true");
  const around = (o, b) => !!o && !!b && o.x <= b.x && o.y <= b.y && o.x + o.w >= b.x + b.w && o.y + o.h >= b.y + b.h;
  /* Lit one at a time, round and round (the menu's controls sit too close
     for a ring round each at once): the ring on the menu with its line on
     the card. Over `secs`: how many rings were seen lit, the times two
     were at once, and the times the ring and the line lit weren't the
     same one. */
  const litRound = async (secs) => {
    const seen = new Set();
    let both = 0, apart = 0;
    for (const end = Date.now() + secs * 1000; Date.now() < end;) {
      const q = await page.evaluate(() => ({
        rings: [...document.querySelectorAll('[data-testid="tour-marks"] g[data-turn]')].map((g) => +getComputedStyle(g).opacity),
        lines: [...document.querySelectorAll('[data-testid="tour-card"] [data-lit]')].map((e) => { const m = getComputedStyle(e).backgroundColor.match(/[\d.]+/g); return m && m.length === 4 ? +m[3] : 0; }),
      }));
      const r = q.rings.map((o, j) => (o > 0.9 ? j : -1)).filter((j) => j >= 0);
      const l = q.lines.map((a, j) => (a > 0.55 ? j : -1)).filter((j) => j >= 0);
      if (r.length > 1) both++;
      r.forEach((j) => seen.add(j));
      if (r.length === 1 && l.length === 1 && r[0] !== l[0]) apart++;
      await page.waitForTimeout(200);
    }
    return { seen: seen.size, both, apart };
  };
  const camFoe = await camOf(page);
  await next(page);
  t = await cardText(page);
  check("Next: the menu, 1 of 3: the piece in the corner opens it with a tap, a tap outside puts it away, it glows after a game", (await tourOf(page)).step === "menu" && /Your menu · 1 of 3/i.test(await page.locator('[data-testid="tour-band"]').innerText()) && /Your menu is in the corner\./.test(t) && /The spinning piece at the lower right opens it: the menu you started this game from\. Tap it now\./.test(t) && /Tap anywhere outside the menu to put it away again\./.test(t) && /When a game ends, the piece glows like this until you open it: your next game starts from there\./.test(t), t);
  const piece = await boxOf(page, "[data-dock-piece]");
  const dockRing = await ringRect(page, "dock");
  const dockTag = await tagBox(page, "dock");
  check("...the piece ringed in its corner, labelled TAP TO OPEN YOUR MENU, on the screen and off the piece", !!piece && !!dockRing && Math.abs(dockRing.x + dockRing.w / 2 - (piece.x + piece.w / 2)) < 2 && Math.abs(dockRing.y + dockRing.h / 2 - (piece.y + piece.h / 2)) < 2 && inView(dockRing, W, H) && !!dockTag && /tap to open your menu/i.test(dockTag.text) && inView(dockTag, W, H) && (await overOwn(page)).length === 0, JSON.stringify({ piece, dockRing, dockTag }));
  check("...the piece calling as it does after a game: lit, its light round it", await page.evaluate(() => document.querySelector("[data-dock-piece]").dataset.dockCall === "true" && !!document.querySelector('[data-testid="dock-call-aura"]')));
  const camMenu = await camOf(page);
  check("...the board left as the other side's move framed it", Math.abs(camMenu.radius - camFoe.radius) < 0.05 && Math.abs(camMenu.phi - camFoe.phi) < 0.01, JSON.stringify({ camFoe, camMenu }));
  /* A tap on the piece: the dock's menu (Rings, then, user: "A, with B in
     play", Calm Rings), out of the corner piece as a quarter fan, and the
     card for what's in it (the line over it, View, Sound, More); then More,
     which holds the rest. */
  const ringsOut = () => page.evaluate(() => !!document.querySelector('[data-testid="dock-menu"][data-open="true"] [data-testid="menu-fan"]'));
  const ringsStill = async () => { for (let i = 0; i < 40; i++) { if (await page.evaluate(() => { const s = document.querySelector('[data-testid="dock-menu"][data-open="true"] [data-testid="menu-fan"]'); return !!s && getComputedStyle(s).opacity === "1"; })) return true; await page.waitForTimeout(150); } return false; };
  await tap(piece.x + piece.w / 2, piece.y + piece.h / 2);
  for (let i = 0; i < 25 && (await tourOf(page)).step !== "panel"; i++) await page.waitForTimeout(150);
  await ringsStill();
  t = await cardText(page);
  const rowText = (k) => page.evaluate((key) => { const e = document.querySelector(`[data-testid="tour-row-${key}"]`); return e ? e.textContent : ""; }, k);
  check("a tap on it: the menu out of the corner piece (not the panel), its card 2 of 3 with it, the piece's light out", (await ringsOut()) && !(await dockOpen()) && (await tourOf(page)).step === "panel" && /Your menu\./.test(t) && /Each one keeps its place\. Tap one with choices and they open above it\./.test(t) && /Your menu · 2 of 3/i.test(await page.locator('[data-testid="tour-band"]').innerText()) && (await page.locator('[data-testid="dock-call-aura"]').count()) === 0, t);
  check("...the line over it, View, Sound and More, each said", /whose move it is, who you are, and the computer's level\./.test(await rowText("whose-move")) && /ready-made views of the board\./.test(await rowText("view")) && /The volume/.test(await rowText("sound")) && /Every setting, in one list\./.test(await rowText("more")), t);
  const lineRing = { ring: await ringRect(page, "line"), el: await boxOf(page, '[data-testid="dock-menu"] [data-testid="menu-fan-status"]') };
  check("...the line over it ringed round", around(lineRing.ring, lineRing.el), JSON.stringify(lineRing));
  const wedges = await Promise.all(["view", "sound", "more"].map(async (k) => ({ k, w: await wedgeRing(page, k, `[data-testid="dock-menu"] g[data-ml-item="${k}"]`) })));
  check("...View, Sound and More each ringed as itself: the wedge's own outline over it, no square", wedges.every(({ w }) => !!w && w.same && w.off < 2 && w.square === 0), JSON.stringify(wedges));
  const glow = await wedgeGlow(page, "sound");
  check(`...and glowing: its outline again under it, through the blur, breathing; the light round it (${glow && glow.lit.lit} px outside its line lit)`, !!glow && glow.same && glow.filter === "url(#ec-tour-glow)" && glow.blurs === 3 && glow.anim === "ecTourGlow" && glow.lit.lit > 800, JSON.stringify(glow));
  const lines = await page.locator('[data-testid="tour-card"] [data-lit]').count();
  const round = await litRound(lines * 2.6 + 0.8);
  check(`...lit one at a time, round all ${lines}: the ring on the menu and its line on the card together`, lines === 4 && round.seen === lines && round.both === 0 && round.apart === 0, JSON.stringify({ lines, round }));
  const lineBox = await boxOf(page, '[data-testid="dock-menu"] [data-testid="menu-fan-status"]');
  cardBox = await card(page).boundingBox();
  check("...the card above the menu, clear of it", !!lineBox && !!cardBox && cardBox.y + cardBox.height <= lineBox.y, JSON.stringify({ cardBox, lineBox }));
  // What More holds.
  await page.locator('[data-testid="tour-next"]').click();
  await page.waitForTimeout(700);
  t = await cardText(page);
  check("Next: everything else is in More, 3 of 3, its groups said", (await tourOf(page)).step === "foot" && (await ringsOut()) && /Everything else is in More\./.test(t) && /Tap More for one plain list, in groups:/.test(t) && /End your turn, undo, and end the game \(it asks first\)\./.test(await rowText("game")) && /Check alert, Piece guide, Why not, and Actions left\./.test(await rowText("help-on-the-board")) && /The volume, and the language the game speaks\./.test(await rowText("sound-and-language")) && /Watch a replay, and save your progress\./.test(await rowText("your-games")) && /The control bar, in place of the piece\./.test(await rowText("layout")), t);
  check("...and the tour's end said: your move", /That's the tour\. Your move: tap any of your pieces to see what it does\. Good luck!/.test(t) && (await page.locator('[data-testid="tour-done"]').count()) === 1, t);
  const moreRing = await wedgeRing(page, "more", '[data-testid="dock-menu"] g[data-ml-item="more"]');
  check("...More ringed on the fan, as itself", !!moreRing && moreRing.same && moreRing.off < 2 && moreRing.square === 0, JSON.stringify(moreRing));
  await page.locator('[data-testid="tour-back"]').click();
  await page.waitForTimeout(500);
  check("‹ Back: what's in it again, still out", (await tourOf(page)).step === "panel" && (await ringsOut()));
  // A tap outside it: put away, and the piece's card again; the board
  // still picks nothing.
  cardBox = await card(page).boundingBox();
  await tap(W / 2, cardBox.y + cardBox.height + 30);
  for (let i = 0; i < 25 && (await tourOf(page)).step !== "menu"; i++) await page.waitForTimeout(150);
  await page.waitForTimeout(500);
  check("a tap outside the menu: put away, the piece's card again, nothing picked", !(await ringsOut()) && (await tourOf(page)).step === "menu" && (await page.locator('[data-testid="piece-card"]').count()) === 0 && (await tourOf(page)).marks.arrows.length === 0);
  await page.locator('[data-testid="tour-next"]').click();
  for (let i = 0; i < 25 && (await tourOf(page)).step !== "panel"; i++) await page.waitForTimeout(150);
  check("...Open it: the menu out, its card with it", (await ringsOut()) && (await tourOf(page)).step === "panel");
  await ringsStill();
  await page.locator('[data-testid="tour-next"]').click();
  await page.waitForTimeout(500);
  /* The control bar pressed on the way (user: "Selecting the non-classic
     doc when in the new menu tutorial, it got rid of the tutorial ... there
     should be a way back, or just to have it show it temporarily while
     you're doing the tutorial"): shown for now, not kept, its own card;
     Back to the tour, or the bar's own Use the classic dock, and the menu's
     card again, the menu out. Pressed from the menu: More, then its row. */
  const layoutKept = () => page.evaluate(() => localStorage.getItem("el-cabeza:nova-layout"));
  const keptBefore = await layoutKept();
  const barShown = () => page.evaluate(() => { const b = document.querySelector('[data-testid="shell-bar"]'); return !!b && b.getBoundingClientRect().height > 0; });
  const ringsBar = async () => {
    const m = await boxOf(page, '[data-testid="dock-menu"] [data-ml-label="more"]');
    await tap(m.x + m.w / 2, m.y + m.h / 2);
    for (let i = 0; i < 20 && !(await page.evaluate(() => !!document.querySelector('[data-testid="dock-menu"] [data-mf-row="bar"]'))); i++) await page.waitForTimeout(150);
    await page.evaluate(() => { const n = document.querySelector('[data-testid="dock-menu"] [data-mf-row="bar"]'), list = n.closest('[data-testid="menu-fan-list"]'); const r = n.getBoundingClientRect(), lr = list.getBoundingClientRect(); list.scrollTop += r.top + r.height / 2 - (lr.top + lr.height / 2); });
    await page.waitForTimeout(60);
    const b = await boxOf(page, '[data-testid="dock-menu"] [data-mf-row="bar"]');
    await tap(b.x + b.w / 2, b.y + b.h / 2);
  };
  await ringsBar();
  for (let i = 0; i < 25 && (await tourOf(page)).step !== "bar"; i++) await page.waitForTimeout(150);
  await page.waitForTimeout(700);
  t = await cardText(page);
  check("the control bar pressed in the tour (from More): the bar shown, the tour going on with a card of its own", (await tourOf(page)).step === "bar" && (await barShown()) && /The control bar\./.test(t) && /everything else behind ☰ at the top right\./.test(t) && /To have the spinning piece back any time: ☰, then Use the classic dock\./.test(t) && (await page.locator('[data-testid="tour-bar-back"]').count()) === 1, t);
  check("...shown for now, not kept as the layout", (await layoutKept()) === keptBefore, String(await layoutKept()));
  const barRing = await ringRect(page, "shell-bar"), menuRing = await ringRect(page, "shell-menu");
  const barBox = await boxOf(page, '[data-testid="shell-bar"]'), menuBtn = await boxOf(page, '[data-testid="shell-menu-button"]');
  const menuTag = await tagBox(page, "shell-menu");
  cardBox = await card(page).boundingBox();
  check("...the bar and its ☰ ringed, THE REST OF THE MENU by ☰, the card clear of it", !!barRing && !!barBox && Math.abs(barRing.y - (barBox.y + 1)) < 2 && inView(barRing, W, H) && around(menuRing, menuBtn) && !!menuTag && /the rest of the menu/i.test(menuTag.text) && inView(menuTag, W, H) && !overlap(menuTag, menuBtn) && !!cardBox && cardBox.y >= menuBtn.y + menuBtn.h, JSON.stringify({ barRing, barBox, menuRing, menuBtn, menuTag, cardBox }));
  await page.locator('[data-testid="tour-bar-back"]').click();
  for (let i = 0; i < 25 && (await tourOf(page)).step !== "foot"; i++) await page.waitForTimeout(150);
  for (let i = 0; i < 25 && !(await ringsOut()); i++) await page.waitForTimeout(150);
  await page.waitForTimeout(600);
  check("...Back to the tour: the classic dock, the menu out again, its card where it was", (await tourOf(page)).step === "foot" && !(await barShown()) && (await ringsOut()) && /Everything else is in More\./.test(await cardText(page)) && (await layoutKept()) === keptBefore);
  // The bar's own way back.
  await ringsStill();
  await ringsBar();
  for (let i = 0; i < 25 && (await tourOf(page)).step !== "bar"; i++) await page.waitForTimeout(150);
  await page.waitForTimeout(500);
  await page.locator('[data-testid="shell-menu-button"]').click();
  await page.waitForTimeout(700);
  await page.locator('[data-testid="shell-menu-layout"]').click();
  for (let i = 0; i < 25 && (await tourOf(page)).step !== "foot"; i++) await page.waitForTimeout(150);
  for (let i = 0; i < 25 && !(await ringsOut()); i++) await page.waitForTimeout(150);
  await page.waitForTimeout(600);
  check("...or ☰ then Use the classic dock: the same, the tour going on", (await tourOf(page)).step === "foot" && !(await barShown()) && (await ringsOut()));
  /* Steve's last word (user: "when the tutorial is over, the last thing
     that Steve should say is, and thank you for shopping at Big Glutts!
     and he should have a huge grin on his face"): in pictures, the last
     card a step more, his thanks, beaming; Got it after it. */
  await page.locator('[data-testid="tour-mode-pictures"]').click();
  await page.waitForTimeout(700);
  const bye0 = await coachOf(page), done0 = await page.locator('[data-testid="tour-done"]').count();
  await page.locator('[data-testid="tour-next"]').click();
  await page.waitForTimeout(500);
  const bye1 = await coachOf(page), done1 = await page.locator('[data-testid="tour-done"]').count();
  check("in pictures, the last card: Steve's good luck, Next; then his last word, a huge grin: And thank you for shopping at Big Glutts! Got it after it", !!bye0 && !!bye1 && (await tourOf(page)).step === "foot" && bye0.picture === "foot" && coachOk(bye0) === "" && bye0.part === 0 && bye0.parts === 2 && bye0.line === "That's it! Your move. Good luck!" && bye0.mood === "grin" && done0 === 0 && coachOk(bye1) === "" && bye1.part === 1 && bye1.line === "And thank you for shopping at Big Glutts!" && bye1.mood === "beam" && done1 === 1, JSON.stringify({ bye0, bye1, done0, done1, bad0: coachOk(bye0), bad1: coachOk(bye1) }));
  await page.locator('[data-testid="tour-done"]').click();
  await page.waitForTimeout(2600);
  cam = await camOf(page);
  for (let i = 0; i < 10 && (await ringsOut()); i++) await page.waitForTimeout(150);
  check("Got it: the tour's done, kept as done, the menu put away", (await card(page).count()) === 0 && (await tourOf(page)).step === null && (await page.locator('[data-testid="tour-marks"]').count()) === 0 && (await page.evaluate(() => localStorage.getItem("el-cabeza:first-game-tour"))) === "done" && !(await dockOpen()) && !(await ringsOut()) && (await page.locator('[data-testid="dock-call-aura"]').count()) === 0);
  check("...its marks off the board, and the camera back where it was", (await rings(page)).length === 0 && !!saved && Math.abs(cam.phi - saved.phi) < 0.02 && Math.abs(cam.radius - saved.radius) < 0.5, JSON.stringify({ saved, cam }));
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));

  /* Another demo game: the tour again, every time (user: "Whenever you
     click play a demo game, it should always have the tutorial"); gone
     through once now, so it can be skipped ("If you ever subsequently go
     through the tutorial after hitting play a demo game, there should be
     a way to skip the tutorial"): on the cards before play Skip the tour,
     and once playing, End the tour. */
  await page.evaluate(() => window.__EC_TEST_NEW_GAME__ && window.__EC_TEST_NEW_GAME__());
  await page.waitForTimeout(2000);
  if (await page.evaluate(() => window.__EC_TEST_ARMED__ === true)) {
    check("(a new game set up)", false, "still armed");
  } else {
    await begin(page);
    check("a demo game after it: the tour again, and this time Skip the tour on it", (await card(page).count()) === 1 && (await tourOf(page)).step === "welcome" && (await page.locator('[data-testid="tour-skip"]').count()) === 1, String((await tourOf(page)).step));
    for (let i = 0; i < 8 && (await tourOf(page)).step !== "pieces"; i++) { await page.locator('[data-testid="tour-next"]').click(); await page.waitForTimeout(900); }
    await page.waitForTimeout(1500);
    check("...your move in it: End the tour on its card", (await tourOf(page)).step === "pieces" && (await page.locator('[data-testid="tour-end"]').count()) === 1, String((await tourOf(page)).step));
    await page.locator('[data-testid="tour-end"]').click();
    await page.waitForTimeout(800);
    check("...End the tour: over, the game going on", (await card(page).count()) === 0 && (await tourOf(page)).step === null);
  }
  await ctx.close();
}

/* -------------------------------------------------------------- desktop */
{
  console.log("\n[desktop: no skipping it]");
  const { ctx, page, errs } = await open(false);
  await begin(page);
  await page.waitForTimeout(1500);
  check("Try a Demo Game: the welcome card", (await tourOf(page)).step === "welcome");
  const box = await card(page).boundingBox();
  check("...at the left, the board beside it", !!box && box.x < 40 && Math.abs(box.width - 400) < 2, JSON.stringify(box));
  for (let i = 0; i < 6; i++) { await page.locator('[data-testid="tour-next"]').click(); await page.waitForTimeout(150); }
  await page.waitForTimeout(600);
  const t = await cardText(page);
  const tour = await tourOf(page);
  check("a mouse's words for the board: drag, right-drag, scroll", /Scroll to zoom/.test(t) && /right-drag to move it up, down, or sideways/.test(t) && !/pinch|finger/i.test(t), t);
  check("...and the arrows round it a mouse's way", !!tour.marks.orbit && tour.marks.orbit.mouse === true, JSON.stringify(tour.marks.orbit));
  /* No skipping it (user: "Reference the side chat about the skipping the
     tutorial button. Just get rid of it altogether. Just completely remove
     the skip the tutorial button."): no Skip the tour, End the tour or its
     X on any card, and Escape does nothing. (Ended here by the tests' own
     hook, for the game after it.) */
  check("no Skip the tour, End the tour or X on the card", (await page.locator('[data-testid="tour-skip"], [data-testid="tour-end"], [data-testid="tour-bar-keep"]').count()) === 0);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
  check("...and Escape does nothing: the card still up, not kept as done", (await card(page).count()) === 1 && (await tourOf(page)).step === "board" && (await page.evaluate(() => localStorage.getItem("el-cabeza:first-game-tour"))) === null);
  await page.evaluate(() => window.__EC_TEST_END_TOUR__());
  await page.waitForTimeout(800);
  check("(ended by the tests' hook: gone, marks and all, kept as done)", (await card(page).count()) === 0 && (await page.locator('[data-testid="tour-marks"]').count()) === 0 && (await rings(page)).length === 0 && (await page.evaluate(() => localStorage.getItem("el-cabeza:first-game-tour"))) === "done");
  // The game as ever: a piece clicked has its own small card.
  await page.waitForTimeout(2000);
  const at = await page.evaluate(() => window.__EC_TEST_SCREEN_POS__("light-opa"));
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(1500);
  check("...and the game goes on as ever (a piece clicked has its piece card)", (await page.locator('[data-testid="piece-card"]').count()) === 1);
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
  await ctx.close();
}
/* A step back (user: "small back button on the tutorial if somebody goes
   forward and then they want to revisit a step earlier. Wanted to be
   subtle though, but still within theme"): none on the first card; from
   the second, the card before; out of the crush card's close-up; and from
   your first turn to the last card, until a piece has moved. */
{
  console.log("\n[desktop: back a step]");
  const { ctx, page, errs } = await open(false);
  await begin(page);
  const backs = () => page.locator('[data-testid="tour-back"]').count();
  const go = async (id, ms = 450) => { await page.locator(`[data-testid="${id}"]`).click(); await page.waitForTimeout(ms); };
  check("the welcome card: no Back (nothing before it)", (await tourOf(page)).step === "welcome" && (await backs()) === 0);
  await go("tour-next");
  const backBox = await page.locator('[data-testid="tour-back"]').boundingBox();
  const nextBox = await page.locator('[data-testid="tour-next"]').boundingBox();
  check("the second card: a Back, just left of Next", (await tourOf(page)).step === "ways" && !!backBox && !!nextBox && backBox.x + backBox.width <= nextBox.x + 1 && Math.abs((backBox.y + backBox.height / 2) - (nextBox.y + nextBox.height / 2)) < 4, JSON.stringify({ backBox, nextBox }));
  check("...quiet: the button's lettering, no box of its own", await page.evaluate(() => { const b = getComputedStyle(document.querySelector('[data-testid="tour-back"]')); return b.backgroundColor === "rgba(0, 0, 0, 0)" && b.borderTopStyle === "none" && /Franklin/.test(b.fontFamily); }));
  await go("tour-back");
  check("...Back: the welcome card again", (await tourOf(page)).step === "welcome");
  for (let i = 0; i < 3; i++) await go("tour-next");
  await page.waitForTimeout(900);
  const c = await tourOf(page);
  check("on to the crush card, its close-up playing", c.step === "crush" && !!c.crush, JSON.stringify(c.crush));
  await go("tour-back", 900);
  const g = await tourOf(page);
  check("...Back: the goal card, the close-up put away", g.step === "goal" && !g.crush, JSON.stringify(g.crush));
  for (let i = 0; i < 5; i++) await go("tour-next");
  check("your first turn (8 of 8): a Back while nothing's moved", (await tourOf(page)).step === "pieces" && (await backs()) === 1);
  await go("tour-back");
  check("...Back: the board card again, 7 of 8", (await tourOf(page)).step === "board" && /7 of 8/i.test(await page.locator('[data-testid="tour-band"]').innerText()));
  await go("tour-next", 900);
  // Zoomed in closer than the tour's look at a piece, a piece picked: as
  // close still, in, never out (user, a laptop: "when you select a piece to
  // move it, it zooms way out from the screen. It needs to be zoomed in").
  const near = await page.evaluate(() => { window.__EC_TEST_CAM__({ radius: 10 }); return window.__EC_TEST_CAM__().radius; });
  await page.waitForTimeout(1500);
  const opaAt = await page.evaluate(() => window.__EC_TEST_SCREEN_POS__("light-opa"));
  await page.mouse.click(opaAt.x, opaAt.y);
  await page.waitForTimeout(2000);
  const picked = await page.evaluate(() => window.__EC_TEST_CAM__().radius);
  check(`zoomed in to ${near}, a piece picked: as close still (${picked.toFixed(1)}), not pulled out`, picked <= near + 0.01, String(picked));
  // ...and aimed from there: the piece in the middle of the room beside the
  // card (user, a piece picked: "the selected piece is almost off the
  // screen to the right": aimed from the tour's own distance and left
  // nearer, it slid away from the card by as much more as it was nearer).
  const opaNow = await page.evaluate(() => window.__EC_TEST_SCREEN_POS__("light-opa"));
  const room = await card(page).boundingBox().then((b) => ({ l: b.x + b.width + 12, r: 1280 - 12 }));
  check(`...and in the middle of the room beside the card (${Math.round(opaNow.x)} px across, its middle ${Math.round((room.l + room.r) / 2)}), not off to the right`, Math.abs(opaNow.x - (room.l + room.r) / 2) <= 0.15 * (room.r - room.l) && opaNow.y > 0 && opaNow.y < 800, JSON.stringify({ opaNow, room }));
  const f0 = await page.evaluate(() => JSON.stringify(window.__EC_TEST_PIECES__.find((p) => p.id === "light-flaco")));
  await page.evaluate(() => window.__EC_TEST_MOVE__("light-flaco", "N"));
  for (let i = 0; i < 40 && (await page.evaluate(() => JSON.stringify(window.__EC_TEST_PIECES__.find((p) => p.id === "light-flaco")))) === f0; i++) await page.waitForTimeout(250);
  await page.waitForTimeout(500);
  check("...a piece moved: no Back (the turn's begun)", (await tourOf(page)).step === "pieces" && (await backs()) === 0);
  // The menu's cards on a desktop: a mouse's words, the card beside the menu.
  await page.locator('[data-testid="stop-here-float"]').click();
  await page.waitForTimeout(600);
  if (await page.locator('[data-testid="end-turn-ask-end"]').count()) await page.locator('[data-testid="end-turn-ask-end"]').click();
  for (let i = 0; i < 120 && !(await page.locator('[data-testid="tour-next"]').count()); i++) await page.waitForTimeout(250);
  await go("tour-next", 900);
  const mt = (await card(page).innerText()).replace(/\s+/g, " ");
  check("the menu's card on a desktop: a mouse's words", (await tourOf(page)).step === "menu" && /The spinning piece at the lower right opens it: the menu you started this game from\. Click it now\./.test(mt) && /Click anywhere outside the menu to put it away again\./.test(mt) && /click to open your menu/i.test(((await tagBox(page, "dock")) || {}).text || ""), mt);
  await go("tour-next", 2000);
  // With reduced motion, the card's lines and the rings round the menu's
  // buttons still take their turns, one at a time (user, on a laptop asking
  // for reduced motion: "it opens the fan, but all of the icons are
  // highlighted. It does not move through them sequentially. And then the
  // legend in the upper left corner, it's not highlighting"): a colour and
  // a ring coming and going, not a movement.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(400);
  const turns = await page.evaluate(() => ({
    lit: [...document.querySelectorAll('[data-testid="tour-card"] [data-lit]')].map((e) => getComputedStyle(e).animationName),
    rings: [...document.querySelectorAll('[data-testid="tour-marks"] [data-turn]')].map((e) => ({ a: getComputedStyle(e).animationName, o: +getComputedStyle(e).opacity })),
    glows: [...document.querySelectorAll('[data-testid="tour-marks"] path[data-glow="wedge"]')].filter((e) => !!e.getAttribute("d")).map((e) => ({ a: getComputedStyle(e.parentNode).animationName, o: +getComputedStyle(e.parentNode).opacity })),
  }));
  check(`reduced motion, the menu's card: its lines lit in turn (${turns.lit.length}), the rings round its buttons up one at a time (${turns.rings.filter((r) => r.o > 0.5).length} of ${turns.rings.length} up)`, turns.lit.length >= 2 && turns.lit.every((n) => n !== "none") && turns.rings.length >= 2 && turns.rings.every((r) => r.a !== "none") && turns.rings.filter((r) => r.o > 0.5).length <= 2, JSON.stringify(turns));
  check(`...the wedges' glow there, still (${turns.glows.length} drawn)`, turns.glows.length === 3 && turns.glows.every((g) => g.a === "none" && g.o === 1), JSON.stringify(turns.glows));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const pb = await boxOf(page, '[data-testid="dock-menu"] [data-testid="menu-fan-status"]'), rb = await boxOf(page, '[data-testid="dock-menu"] svg.cr-ring'), cb = await card(page).boundingBox();
  const cbox = cb && { x: cb.x, y: cb.y, w: cb.width, h: cb.height };
  check("...Open it: the menu out, the card beside it, not over it (nor over the line above it)", (await tourOf(page)).step === "panel" && !!pb && !!rb && !!cb && !overlap(cbox, pb) && !overlap(cbox, rb), JSON.stringify({ pb, rb, cb }));
  // (its Control bar, from the menu: More, then its row, a click)
  const kb = await boxOf(page, '[data-testid="dock-menu"] [data-ml-label="more"]');
  await page.mouse.click(kb.x + kb.w / 2, kb.y + kb.h / 2);
  for (let i = 0; i < 20 && !(await page.evaluate(() => !!document.querySelector('[data-testid="dock-menu"] [data-mf-row="bar"]'))); i++) await page.waitForTimeout(150);
  await page.evaluate(() => { const n = document.querySelector('[data-testid="dock-menu"] [data-mf-row="bar"]'), list = n.closest('[data-testid="menu-fan-list"]'); const r = n.getBoundingClientRect(), lr = list.getBoundingClientRect(); list.scrollTop += r.top + r.height / 2 - (lr.top + lr.height / 2); });
  await page.waitForTimeout(100);
  const lb = await boxOf(page, '[data-testid="dock-menu"] [data-mf-row="bar"]');
  await page.mouse.click(lb.x + lb.w / 2, lb.y + lb.h / 2);
  for (let i = 0; i < 25 && (await tourOf(page)).step !== "bar"; i++) await page.waitForTimeout(150);
  // (Its way on is back to the tour; nothing on it ends the tour.)
  check("...its Control bar: the bar's card, Back to the tour on it, nothing to end the tour with", (await tourOf(page)).step === "bar" && (await page.locator('[data-testid="tour-bar-back"]').count()) === 1 && (await page.locator('[data-testid="tour-skip"], [data-testid="tour-end"], [data-testid="tour-bar-keep"]').count()) === 0);
  await go("tour-bar-back", 900);
  for (let i = 0; i < 25 && (await tourOf(page)).step !== "panel"; i++) await page.waitForTimeout(150);
  check("...Back to the tour: the menu's card again", (await tourOf(page)).step === "panel" && (await card(page).count()) === 1);
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
  await ctx.close();
}
{
  console.log("\n[desktop: Escape does nothing the first time; after Restart story, skippable]");
  const { ctx, page } = await open(false);
  await begin(page);
  check("Try a Demo Game: the welcome card", (await tourOf(page)).step === "welcome");
  // With reduced motion, the arrow to the row on the goal card, 3 of 8, the
  // one it's on (user: "That should only be on the following slide, 3 of
  // 8."), drawn at once, the Cabeza not shown big first; its head stepping
  // from end to end of the row on the glide's beat, no glide (held still
  // on one square it said what the user asked it not to, "having the arrow
  // point at that one specific point might be a little bit misleading";
  // and on a laptop asking for reduced motion: "the green arrow animation
  // does not trigger. It just stays still").
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator('[data-testid="tour-next"]').click();
  await page.waitForTimeout(600);
  await page.locator('[data-testid="tour-next"]').click();
  await page.waitForTimeout(400);
  await sweepLog(page);
  const calm = await sweepFor(page, 8000);
  const places = [...new Set(calm.map((s) => Math.round(s.u * 50) / 50))];
  check(`reduced motion: the arrow's head steps along the row, end to end, no glide (${places.length} places: ${places.join(", ")}; it reaches ${spread(calm).toFixed(2)} of the row)`, (await tourOf(page)).step === "goal" && calm.length >= 20 && calm[0].fromCab < 0.3 && places.length <= 4 && spread(calm) > 0.8, JSON.stringify(places));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  check("Escape does nothing: the card still up", (await card(page).count()) === 1 && (await tourOf(page)).step === "goal");
  await page.evaluate(() => window.__EC_TEST_END_TOUR__());
  await page.waitForTimeout(500);
  check("(ended by the tests' hook, kept as done)", (await card(page).count()) === 0 && (await page.evaluate(() => localStorage.getItem("el-cabeza:first-game-tour"))) === "done");
  /* The story over from the top (user: "The tutorial now seems to be
     missing on a fresh playthrough"): Try a Demo Game has the tour as
     always, and, gone through before, it can be skipped (user: "only the
     very first time you go through the tutorial, you should not be able
     to skip it"). Another page's Restart story (?restart=story), as the
     switcher's own; in pictures, its X; Escape skips it too now. */
  await page.goto(`${NOVA}?restart=story`);
  await page.waitForSelector('[data-testid="tienda-open-box"]', { timeout: 60000 });
  check("Restart story: still kept as gone through", (await page.evaluate(() => localStorage.getItem("el-cabeza:first-game-tour"))) === "done");
  await page.waitForTimeout(1500);
  await page.locator('[data-testid="tienda-open-box"]').click();
  await page.waitForTimeout(3500);
  await begin(page, { choose: null });
  check("...and Try a Demo Game: the tour again, its first card, Skip the tour on it", (await card(page).count()) === 1 && (await tourOf(page)).step === "choose" && (await page.locator('[data-testid="tour-skip"]').count()) === 1, String((await tourOf(page)).step));
  await page.locator('[data-testid="tour-choose-pictures"]').click();
  await page.waitForTimeout(900);
  check("...in pictures, its X", (await tourOf(page)).step === "welcome" && (await page.locator('[data-testid="tour-skip"]').getAttribute("aria-label")) === "Skip the tour");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
  check("...and Escape skips it this time", (await card(page).count()) === 0 && (await tourOf(page)).step === null);
  await ctx.close();
}

/* The tour in pictures, no reading (user, 2026-11-22: "Create a version
   of the instructions that has no reading, just shows pictures";
   chassis/TourPictures.jsx): a switch on every card, words or pictures,
   kept on the device. In pictures each card a picture of its own and
   nothing to read but the two ways' numbers, where you are in dots, the
   buttons icons (named for a screen reader, the card's words kept for it
   out of sight), and the board's labels icons too; words again, as ever.
   From a link, ?tour=pictures; with reduced motion, every picture still.
   (In the store, the clerk coaches them: his few words, coachOf below,
   apart.) */
const seen = (page) => page.evaluate(() => {
  const c = document.querySelector('[data-testid="tour-card"]');
  if (!c) return null;
  const out = [], w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const t = n.textContent.trim();
    if (t && !n.parentElement.closest('[data-testid="tour-words"], [data-testid="tour-title"], [data-testid="tour-coach"], [data-testid="tour-band"]')) out.push(t);
  }
  return out.join(" ");
});
/* Steve B. coaching the pictures (chassis/TourCoach.jsx; user, 2026-11-23:
   "there should be a really brief encapsulation as to what you're seeing
   for each of the pictures. Make it look like Big Lots is showing you how
   to do this"; "a zoom in portrait of like just the clerk, Steve B. ...
   sort of like coaching along"; picked "1 · In the corner: one coaching
   line in a bubble."): the circular's band over the card; his face at
   the picture's lower left, over its edge; a line from him in a bubble
   beside it; and a few words on the picture by what they're about, each
   in its box (on the picture, clear of the others and of his corner, the
   lower left), its words fitting it, whatever the size of the text. Bigger
   since (user: "I want the images of Steve to be bigger too"), the card's
   buttons beside him under his bubble. */
// (Functions, so the sections before them have them too.)
function coachOf(page) { return page.evaluate(() => {
  const c = document.querySelector('[data-testid="tour-card"] [data-testid="tour-coach"]');
  if (!c) return null;
  const pic = c.querySelector('[data-testid="tour-picture"]').getBoundingClientRect(), k = pic.width / 320;
  const face = c.querySelector('[data-testid="tour-coach-face"]'), fr = face.getBoundingClientRect();
  const line = c.querySelector('[data-testid="tour-coach-line"]'), lr = line.getBoundingClientRect();
  const band = document.querySelector('[data-testid="tour-card"] [data-testid="tour-band"]');
  const nav = document.querySelector('[data-testid="tour-card"] [data-testid="tour-nav"]');
  const notes = [...c.querySelectorAll("[data-note]")].map((n) => {
    const r = n.getBoundingClientRect(), w = n.firstElementChild;
    return { text: w.textContent.trim(), x: (r.left - pic.left) / k, y: (r.top - pic.top) / k, w: r.width / k, h: r.height / k, fits: w.scrollWidth <= n.clientWidth + 1 && w.offsetHeight <= n.clientHeight + 1, fit: +n.dataset.fit };
  });
  const focus = c.querySelector('[data-testid="tour-coach-focus"]');
  // (A line in lines, each its own: the welcome's.)
  const lines = [...line.querySelectorAll("[data-line]")].map((e) => e.textContent.trim());
  return {
    picture: c.dataset.picture, mood: face.dataset.mood, line: lines.length ? lines.join(" ") : line.textContent.trim(), lines, band: band ? band.textContent.trim() : null, notes,
    part: c.dataset.part != null ? +c.dataset.part : null, parts: c.dataset.parts != null ? +c.dataset.parts : null, focus: focus ? focus.dataset.box : null,
    face: { left: Math.round(fr.left - pic.left), over: Math.round(pic.bottom - fr.top), w: Math.round(fr.width), h: Math.round(fr.height) },
    beside: lr.left >= fr.right - 2 && lr.top < fr.bottom && lr.top >= pic.bottom,
    // (In his column, right of him, under his bubble: lower than his face
    // when a long line takes two, at a phone's large text.)
    navBeside: !nav || nav.getBoundingClientRect().left >= fr.right - 1,
    // (User: "Increase the size of the Steve avatar badges": 95 of the picture's 320, was 76.)
    bigger: fr.width / k >= 90,
  };
}); }
function coachOk(s) {
  if (!s) return "no coach";
  if (!["grin", "hmm", "wince", "beam"].includes(s.mood)) return `his face: ${s.mood}`;
  if (s.band !== "Big Glutts shows you how") return `the band: ${s.band}`;
  // (Short; a card in steps explains more, user: "be a little bit more explanatory".)
  if (!s.line || s.line.split(/\s+/).length > (s.parts ? 20 : 12)) return `his line: ${s.line}`;
  if (s.face.left > 2 || s.face.over < 4 || s.face.over > s.face.h / 2 || s.face.w < 60 || !s.bigger || !s.beside || !s.navBeside) return `his face, bubble and the buttons: ${JSON.stringify(s.face)} beside ${s.beside}, buttons ${s.navBeside}`;
  if ((!s.notes.length && !s.parts) || s.notes.length > 4) return `${s.notes.length} notes`;
  for (const n of s.notes) {
    if (!n.text || n.text.split(/\s+/).length > 8) return `a note's words: ${n.text}`;
    if (n.x < -0.5 || n.y < -0.5 || n.x + n.w > 320.5 || n.y + n.h > 140.5) return `off the picture: ${n.text}`;
    if (n.x < 90 && n.y + n.h > 126.5) return `in his corner: ${n.text}`;
    if (!n.fits) return `runs out of its box: ${n.text}`;
  }
  for (let i = 0; i < s.notes.length; i++) for (let j = i + 1; j < s.notes.length; j++) {
    const a = s.notes[i], b = s.notes[j];
    if (a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5) return `notes over each other: ${a.text} / ${b.text}`;
  }
  return "";
}
// Next, on to the next card (a coached card in steps: through them first).
const nextCard = async (page, wait = 1500) => {
  const from = (await tourOf(page)).step;
  for (let i = 0; i < 10; i++) {
    await page.locator('[data-testid="tour-next"]').click();
    await page.waitForTimeout(Math.min(400, wait));
    if ((await tourOf(page)).step !== from) break;
  }
  if (wait > 400) await page.waitForTimeout(wait - 400);
};
const picOf = (page) => page.evaluate(() => { const p = document.querySelector('[data-testid="tour-card"] [data-testid="tour-picture"]'); return p ? { picture: p.dataset.picture, moving: p.querySelectorAll("animate, animateTransform, animateMotion").length } : null; });
const tagModes = (page) => page.evaluate(() => [...document.querySelectorAll('[data-testid="tour-marks"] [data-tag]')].map((e) => ({ key: e.dataset.tag, mode: e.dataset.tagMode, text: e.textContent.trim(), icons: e.querySelectorAll("svg").length })));
const dotsAt = (page) => page.evaluate(() => { const d = document.querySelector('[data-testid="tour-dots"]'); return d ? `${d.dataset.n}/${d.dataset.of}` : null; });
/* The first card, before the tour (user: "give an opportunity for the
   user to initially select either full instructions or brief
   instructions"; picked: "full step-by-step instructions / at a glance
   pictures only"): how would you like to learn, two tiles each with a
   small picture of what it gives; the computer waits; nothing skips it,
   Escape included (user: "Just completely remove the skip the tutorial
   button."); each tile on into the tour that way, and kept. */
{
  console.log("\n[phone: the first card, how you'd like to learn]");
  const { ctx, page, errs } = await open(true);
  await begin(page, { choose: null });
  let tour = await tourOf(page);
  const words = await page.locator('[data-testid="tour-choose-words"]').innerText().catch(() => "");
  const pics = await page.locator('[data-testid="tour-choose-pictures"]').innerText().catch(() => "");
  check("Try a Demo Game: first, how would you like to learn?", tour.step === "choose" && /How would you like to learn\?/.test(await cardText(page)), await cardText(page));
  check("...two tiles: Full step-by-step instructions, and At a glance: pictures only", /Full step-by-step instructions/.test(words) && /At a glance: pictures only/.test(pics), JSON.stringify({ words, pics }));
  check("...each with a picture of what it gives: a card of words, the welcome card's picture", (await page.locator('[data-testid="tour-choose-words"] [data-testid="tour-choice-words"]').count()) === 1 && (await page.locator('[data-testid="tour-choose-pictures"] [data-testid="tour-choice-pictures"]').count()) === 1);
  const tw = await boxOf(page, '[data-testid="tour-choose-words"]'), tp = await boxOf(page, '[data-testid="tour-choose-pictures"]');
  check("...side by side, the same size", !!tw && !!tp && Math.abs(tw.y - tp.y) < 2 && Math.abs(tw.w - tp.w) < 2 && tp.x >= tw.x + tw.w, JSON.stringify({ tw, tp }));
  check("...nothing to skip it with; no Next, no Back", (await page.locator('[data-testid="tour-skip"], [data-testid="tour-end"], [data-testid="tour-bar-keep"]').count()) === 0 && (await page.locator('[data-testid="tour-next"]').count()) === 0 && (await page.locator('[data-testid="tour-back"]').count()) === 0);
  await page.waitForTimeout(1500);
  check("...nothing on the board while it's up, and nothing moved", (await page.evaluate(() => window.__EC_TEST_TO_MOVE__())) === "light" && (await rings(page)).length === 0);
  /* The store's music (user: testers find "the music that's playing over
     the store loudspeakers is annoying or distracting"; "when the tutorial
     first starts? Steve says something about it"; picked "D. My managers
     at lunch."; "I can turn that off. My managers at lunch"; then "It's
     not clear what he's saying. Like he's like, don't like the music
     either? ... And I can turn it off. You know, my manager's at lunch"):
     Steve on the first card offers to turn it off; it fades
     out (the sound menu's own Music, kept), the store's own sounds down
     to 9% with it (user: "when if they choose to turn the music off, then
     the all other noises for that scene need to be reduced to 9%"), the
     pieces' as they were; and he's glad; and back on, if wanted (user: "And
     Steve should say, probably for the best, my manager actually likes
     the music."). */
  const music = () => page.evaluate(() => {
    const m = document.querySelector('[data-testid="tour-music"]'), a = window.__TIENDA_AUDIO__ ? window.__TIENDA_AUDIO__() : null;
    let levels = null; try { levels = JSON.parse(localStorage.getItem("el-cabeza:sound-levels") || "null"); } catch (e) { /* none */ }
    return { on: m && m.dataset.music, line: m && m.querySelector('[data-testid="tour-coach-line"]').textContent.trim(), mood: m && m.querySelector('[data-testid="tour-coach-face"]').dataset.mood, face: m && Math.round(m.querySelector('[data-testid="tour-coach-face"]').getBoundingClientRect().width), levels, gates: a && a.gateLevels };
  });
  let mu = await music();
  check("...Steve on it: \"Don't like the music either? I can turn it off. My manager's at lunch.\" and Turn it off", mu.on === "on" && /^Don't like the music either\? I can turn it off\. My manager's at lunch\.\s*Turn it off$/.test(mu.line) && mu.face >= 70 && (await page.locator('[data-testid="tour-music-off"]').count()) === 1, JSON.stringify(mu));
  await page.locator('[data-testid="tour-music-off"]').click();
  await page.waitForTimeout(2000);
  mu = await music();
  // (For this scene only: the sound menu's saved levels untouched, user, of
  // the clerk's scene on a later visit: "There's no sound. Did you
  // accidentally turn the sound off for this scene as well?".)
  check("Turn it off: the music off and the store's own sounds down to 9% for this visit, the sound menu's levels untouched (the pieces' as they were)", mu.on === "off" && !(mu.levels && ("music" in mu.levels || "store" in mu.levels)) && !!mu.gates && mu.gates.music.every((g) => g === 0) && mu.gates.store.every((g) => Math.abs(g - 0.0081) < 0.002) && mu.gates.pieces.every((g) => g === 1), JSON.stringify(mu));
  check("...and Steve glad of it: \"Ahh. Much better.\", Music back on", /^Ahh\. Much better\.\s*Music back on$/.test(mu.line) && mu.mood === "grin" && (await page.locator('[data-testid="tour-music-on"]').count()) === 1, JSON.stringify(mu));
  await page.locator('[data-testid="tour-music-on"]').click();
  await page.waitForTimeout(2000);
  mu = await music();
  check("Music back on: as it was; Steve: \"Probably for the best. My manager actually likes the music.\" and Turn it off again", mu.on === "on" && !(mu.levels && ("music" in mu.levels || "store" in mu.levels)) && mu.gates.music.every((g) => g === 1) && mu.gates.store.every((g) => g === 1) && /^Probably for the best\. My manager actually likes the music\.\s*Turn it off$/.test(mu.line) && (await page.locator('[data-testid="tour-music-off"]').count()) === 1, JSON.stringify(mu));
  await page.locator('[data-testid="tour-choose-pictures"]').click();
  await page.waitForTimeout(1200);
  tour = await tourOf(page);
  check("At a glance: the welcome card, in pictures, and so it's kept", tour.step === "welcome" && (await card(page).getAttribute("data-mode")) === "pictures" && (await page.evaluate(() => localStorage.getItem("el-cabeza:tour-pictures"))) === "on");
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
  await ctx.close();
}
{
  console.log("\n[desktop: the store's music already off: no offer]");
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => { window.__EC_TEST_HOOKS__ = true; window.__TIENDA_MUSIC_ONLY__ = "none"; try { localStorage.setItem("el-cabeza:sound-levels", JSON.stringify({ music: 0 })); } catch (e) { /* none */ } });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(NOVA);
  await page.waitForSelector('[data-testid="tienda-open-box"]', { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.locator('[data-testid="tienda-open-box"]').click();
  await page.waitForTimeout(3500);
  await begin(page, { choose: null });
  check("the first card, with the music off already: Steve offers nothing", (await tourOf(page)).step === "choose" && (await page.locator('[data-testid="tour-music"]').count()) === 0, String(await page.locator('[data-testid="tour-music"]').count()));
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
  await ctx.close();
}
{
  console.log("\n[desktop: the first card, full step by step; Escape does nothing]");
  const { ctx, page, errs } = await open(false);
  await begin(page, { choose: null });
  check("the first card, at the left", (await tourOf(page)).step === "choose" && ((await card(page).boundingBox()) || { x: 99 }).x < 40);
  await page.locator('[data-testid="tour-choose-words"]').click();
  await page.waitForTimeout(1200);
  check("Full step-by-step instructions: the welcome card in words, and so it's kept", (await tourOf(page)).step === "welcome" && (await card(page).getAttribute("data-mode")) === "words" && /Welcome to your first game/.test(await cardText(page)) && (await page.evaluate(() => localStorage.getItem("el-cabeza:tour-pictures"))) === "off");
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
  await ctx.close();
  const two = await open(false);
  await begin(two.page, { choose: null });
  await two.page.keyboard.press("Escape");
  await two.page.waitForTimeout(600);
  check("Escape on the first card: nothing, the card still up, not kept as done", (await card(two.page).count()) === 1 && (await tourOf(two.page)).step === "choose" && (await two.page.evaluate(() => localStorage.getItem("el-cabeza:first-game-tour"))) === null);
  await two.ctx.close();
}
{
  console.log("\n[phone: the tour in pictures]");
  const { ctx, page, errs } = await open(true);
  await begin(page);
  const pressed = (k) => page.locator(`[data-testid="tour-mode-${k}"]`).getAttribute("aria-pressed");
  check("the welcome card in words, a switch on it: words, or pictures", (await tourOf(page)).step === "welcome" && (await pressed("words")) === "true" && (await pressed("pictures")) === "false" && /Welcome to your first game/.test(await cardText(page)));
  await page.locator('[data-testid="tour-mode-pictures"]').click();
  await page.waitForTimeout(700);
  let p = await picOf(page);
  check("Pictures only: the card a picture, moving, nothing else on it to read", (await card(page).getAttribute("data-mode")) === "pictures" && !!p && p.picture === "welcome" && p.moving > 0 && (await seen(page)) === "" && (await pressed("pictures")) === "true", JSON.stringify({ p, seen: await seen(page) }));
  let co = await coachOf(page);
  check("...the store's clerk coaching it: Big Glutts shows you how; Steve B. at the picture's corner, a line from him in a bubble beside it, a few words on the picture, each fitting its box", !!co && coachOk(co) === "" && co.picture === "welcome" && /Steve/.test(co.line) && co.notes.some((n) => n.text === "your pieces") && co.notes.some((n) => n.text === "the computer's pieces"), (co && coachOk(co)) || JSON.stringify(co));
  // (User: "Hi, I'm Steve!\nLet me show you how to play the game.")
  check("...his hello in two lines: Hi, I'm Steve! / Let me show you how to play the game.", !!co && co.lines.length === 2 && co.lines[0] === "Hi, I'm Steve!" && co.lines[1] === "Let me show you how to play the game.", JSON.stringify(co && co.lines));
  // (User: "Without affecting overall layout, the text needs to be larger
  // when you're on a single screen slab phone because it's kind of small
  // and older people might not be able to see it very well": 15 px there.)
  const lineFs = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('[data-testid="tour-card"] [data-testid="tour-coach-line"]')).fontSize));
  check(`...his words larger on a phone (${lineFs}px, 15 before)`, lineFs >= 17.5 && lineFs <= 19.5, String(lineFs));
  const title = page.locator('[data-testid="tour-title"]');
  check("...its words kept for a screen reader, out of sight", /Welcome to your first game/.test(await title.textContent()) && (await title.boundingBox()).width <= 1 && /the computer/.test(await page.locator('[data-testid="tour-words"]').textContent()));
  check("...kept on the device", (await page.evaluate(() => localStorage.getItem("el-cabeza:tour-pictures"))) === "on");
  let tg = await tagModes(page);
  check("...the board's labels icons: you, the computer", tg.length === 2 && tg.every((g) => g.mode === "pictures" && g.text === "" && g.icons === 1), JSON.stringify(tg));
  check("...its buttons icons, named for a screen reader", (await page.locator('[data-testid="tour-next"]').getAttribute("aria-label")) === "Next" && (await page.locator('[data-testid="tour-skip"]').count()) === 0 && (await page.locator('[data-testid="tour-next"]').innerText()).trim() === "");
  check("...where you are in dots: the first of 8", (await dotsAt(page)) === "1/8");
  const steps = ["ways", "goal", "crush", "blocks", "turn", "board"], off = [], coached = [];
  let turnWalk = [], turnBack = null, goalWalk = null, goalBack = null;
  for (let i = 0; i < steps.length; i++) {
    await nextCard(page, 1800);
    const s = (await tourOf(page)).step, q = await picOf(page), w = await seen(page), d = await dotsAt(page);
    // (Nothing else to read: Steve's words apart.)
    if (s !== steps[i] || !q || q.picture !== steps[i] || !/^[\d\s]*$/.test(w) || d !== `${i + 2}/8`) off.push(JSON.stringify({ s, q, w, d }));
    co = await coachOf(page);
    if (!co || co.picture !== steps[i] || coachOk(co)) coached.push(`${steps[i]}: ${(co && coachOk(co)) || JSON.stringify(co)}`);
    if (steps[i] === "crush" && !(co && co.notes.some((n) => /your block rolls onto their disc… you win!/.test(n.text)) && co.notes.some((n) => /their block rolls onto your disc… you lose\./.test(n.text)))) coached.push(`crush: ${JSON.stringify(co && co.notes)}`);
    // (The goal card in two steps: the far row; then the disc's steps.)
    const brief = (c) => c && { part: c.part, parts: c.parts, line: c.line, focus: c.focus, notes: c.notes.map((n) => n.text), bad: coachOk(c) };
    if (steps[i] === "goal") {
      const g0 = brief(co);
      await page.locator('[data-testid="tour-next"]').click();
      await page.waitForTimeout(500);
      goalWalk = { g0, g1: brief(await coachOf(page)), step: (await tourOf(page)).step };
    }
    // (Back from the card after: the goal card at its last step.)
    if (steps[i] === "crush") {
      await page.locator('[data-testid="tour-back"]').click();
      await page.waitForTimeout(900);
      const b = await coachOf(page);
      goalBack = { step: (await tourOf(page)).step, picture: b && b.picture, part: b && b.part };
      await page.locator('[data-testid="tour-next"]').click();
      await page.waitForTimeout(1500);
      goalBack.after = (await tourOf(page)).step;
    }
    // (The turn card in Steve's steps: Next through them, one Back.)
    if (steps[i] === "turn") {
      for (let p = 0; p < 8; p++) {
        const c = await coachOf(page);
        // (tick: the End turn button's green tick drawn in the picture; the
        // game's played with the hold, user: "there's no check mark".)
        const tick = await page.evaluate(() => { const p = document.querySelector('[data-testid="tour-card"] [data-testid="tour-picture"]'); return !!p && /3FAE5A/i.test(p.innerHTML); });
        turnWalk.push({ part: c.part, parts: c.parts, line: c.line, focus: c.focus, notes: c.notes.map((n) => n.text), bad: coachOk(c), step: (await tourOf(page)).step, tick });
        if (c.part == null || c.part >= c.parts - 1) break;
        await page.locator('[data-testid="tour-next"]').click();
        await page.waitForTimeout(500);
      }
      await page.locator('[data-testid="tour-back"]').click();
      await page.waitForTimeout(500);
      const b = await coachOf(page);
      turnBack = { step: (await tourOf(page)).step, part: b.part };
      await page.locator('[data-testid="tour-next"]').click();
      await page.waitForTimeout(500);
    }
  }
  check("...each card on to the board's a picture of its own, nothing else to read, the dots along", off.length === 0, off.join(" | "));
  check("...and on each, Steve: his line, and his few words by what they're about (the crush: yours onto theirs, you win; theirs onto yours, you lose)", coached.length === 0, coached.join(" | "));
  /* The turn card in steps (user: "This part seems a little busy and
     perhaps convoluted. Maybe Steve needs to break it down, be a little bit
     more explanatory, and take it in steps."): Next goes through his
     points, each its own line, its part of the picture lit and its note:
     whose turn; a block rolled once or twice; the big one, once; done
     early; Back, his point before; then Next, the card after. */
  const tw = turnWalk;
  check("...the turn card in Steve's steps: whose turn, a block once or twice, the big one once, not twice if you don't want: each its line, its part lit, its note", tw.length === 4 && tw.every((w, i) => w.part === i && w.parts === 4 && !w.bad && !!w.focus && w.step === "turn") && new Set(tw.map((w) => w.focus)).size === 4 && /^You go first, then the computer\./.test(tw[0].line) && /^Pick a block\. Roll it once or twice\./.test(tw[1].line) && /^The big block is heavy: it rolls just once\./.test(tw[2].line) && /^Don't want to move your piece twice\? You don't have to! Press and hold it to end your turn\./.test(tw[3].line) && !tw.some((w) => w.tick) && tw[0].notes.length === 0 && tw[1].notes.includes("up to 2 rolls") && tw[2].notes.includes("the big one rolls once") && tw[3].notes.includes("hold to skip your 2nd roll"), JSON.stringify(tw));
  check("...Back: his point before, on the same card", !!turnBack && turnBack.step === "turn" && turnBack.part === 2, JSON.stringify(turnBack));
  /* The goal card in two steps (user, of its right half: "It's not clear
     that this graphic indicates that this is the movement of the cabeza or
     disk. It's too generalized. People might assume that this is how all
     pieces move. Let's tighten this up."): the far row, its half lit; then
     the disc's steps, the other half lit, said to be the disc's alone. */
  const gw = goalWalk;
  check("...the goal card in Steve's two steps: the far row, its half lit; then only your disc moves like this, the other half lit, its words over it", !!gw && gw.step === "goal" && !gw.g0.bad && !gw.g1.bad && gw.g0.part === 0 && gw.g1.part === 1 && gw.g0.parts === 2 && gw.g1.parts === 2 && !!gw.g0.focus && !!gw.g1.focus && gw.g0.focus !== gw.g1.focus && gw.g0.line === "One way: get your disc across in one piece." && gw.g0.notes.join("|") === "far row wins!" && gw.g1.line === "Only your disc moves like this: one square any way, once or twice a turn." && ["only your disc", "any way!", "2 steps a turn"].every((w) => gw.g1.notes.includes(w)), JSON.stringify(gw));
  check("...and Back from the card after: the goal card at its last step; Next, on again", !!goalBack && goalBack.step === "goal" && goalBack.picture === "goal" && goalBack.part === 1 && goalBack.after === "crush", JSON.stringify(goalBack));
  tg = await tagModes(page);
  check("...the board's label two icons (turn it, zoom)", tg.length === 1 && tg[0].key === "orbit" && tg[0].icons === 2 && tg[0].text === "", JSON.stringify(tg));
  check("...and Let's play a play button", (await page.locator('[data-testid="tour-next"]').getAttribute("aria-label")) === "Let's play");
  await page.locator('[data-testid="tour-next"]').click();
  await page.waitForTimeout(2600);
  p = await picOf(page);
  tg = await tagModes(page);
  check("your move: its picture; your pieces' labels a hand, the boxed-in ones' a lock", (await tourOf(page)).step === "pieces" && !!p && p.picture === "pieces" && tg.length === 5 && tg.every((g) => g.icons === 1 && g.text === "") && (await seen(page)) === "" && (await dotsAt(page)) === "8/8", JSON.stringify({ p, tg }));
  co = await coachOf(page);
  check("...Steve: your move, tap a piece", !!co && coachOk(co) === "" && co.picture === "pieces" && co.line === "Your move! Tap a piece.", (co && coachOk(co)) || JSON.stringify(co));
  const at = await page.evaluate(() => window.__EC_TEST_SCREEN_POS__("light-opa"));
  await page.touchscreen.tap(at.x, at.y);
  await page.waitForTimeout(2800);
  p = await picOf(page);
  check("the Opa tapped: a picture of it, its roll and what it takes, the arrows' squares to tap", !!p && p.picture === "lesson" && (await seen(page)) === "", JSON.stringify(p));
  co = await coachOf(page);
  // (Where it can go as the board marks it, its squares outlined; user, of
  // "Now tap a lit square!": "It's not a lit square"; picked "Tap an
  // outlined square to move there!".)
  check("...Steve: its name, it rolls just once; tap an outlined square to move there", !!co && coachOk(co) === "" && co.picture === "lesson" && co.notes.some((n) => /Opa/.test(n.text)) && co.notes.some((n) => n.text === "rolls just once") && co.line === "Tap an outlined square to move there!", (co && coachOk(co)) || JSON.stringify(co));
  await page.locator('[data-testid="tour-mode-words"]').click();
  await page.waitForTimeout(700);
  tg = await tagModes(page);
  check("Words: the same card in words again, and so it's kept", (await card(page).getAttribute("data-mode")) === "words" && /The Opa/.test(await cardText(page)) && (await page.locator('[data-testid="tour-picture"]').count()) === 0 && (await page.evaluate(() => localStorage.getItem("el-cabeza:tour-pictures"))) === "off", await cardText(page));
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
  await ctx.close();
}
{
  console.log("\n[desktop: the tour in pictures from a link, held still]");
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  await ctx.addInitScript(() => { window.__EC_TEST_HOOKS__ = true; window.__TIENDA_MUSIC_ONLY__ = "none"; });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`${NOVA}?fresh&tour=pictures`);
  await page.waitForSelector('[data-testid="tienda-open-box"]', { timeout: 60000 });
  check("?fresh&tour=pictures: everything forgotten, then the pictures kept, the word gone from the address", (await page.evaluate(() => localStorage.getItem("el-cabeza:tour-pictures"))) === "on" && !/tour=/.test(page.url()), page.url());
  await page.waitForTimeout(1500);
  await page.locator('[data-testid="tienda-open-box"]').click();
  await page.waitForTimeout(3500);
  await begin(page, { choose: null });
  let p = await picOf(page);
  check("Try a Demo Game: the link said how, so no question: the welcome card in pictures, held still", (await card(page).getAttribute("data-mode")) === "pictures" && !!p && p.picture === "welcome" && p.moving === 0, JSON.stringify(p));
  let co = await coachOf(page);
  check("...Steve coaching it on a laptop's card too", !!co && coachOk(co) === "", (co && coachOk(co)) || JSON.stringify(co));
  for (let i = 0; i < 6; i++) await nextCard(page, 250);
  await page.waitForTimeout(600);
  p = await picOf(page);
  check("...the board card: its picture, held still too", (await tourOf(page)).step === "board" && !!p && p.picture === "board" && p.moving === 0, JSON.stringify(p));
  co = await coachOf(page);
  check("...Steve's words for a mouse: drag to turn, right-drag to move, scroll to zoom", !!co && coachOk(co) === "" && ["drag to turn", "right-drag to move", "scroll to zoom"].every((w) => co.notes.some((n) => n.text === w)), (co && coachOk(co)) || JSON.stringify(co && co.notes));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  check("Escape does nothing here either: the card still up", (await card(page).count()) === 1 && (await tourOf(page)).step === "board");
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
  await ctx.close();
}

{
  /* A foldable's open screen with the phone's text large (the user's:
     ~898 x 930, the system's font large, the app's text 1.5x): Steve's
     words as large as fit their boxes, never out of them, and every card
     on the screen whole. */
  console.log("\n[foldable, large text: Steve's words fit]");
  const ctx = await browser.newContext({ viewport: { width: 898, height: 930 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    window.__EC_TEST_HOOKS__ = true; window.__TIENDA_MUSIC_ONLY__ = "none";
    document.addEventListener("DOMContentLoaded", () => { const st = document.createElement("style"); st.textContent = "html{-webkit-text-size-adjust:150%}"; document.head.append(st); });
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`${NOVA}?fresh&tour=pictures`);
  await page.waitForSelector('[data-testid="tienda-open-box"]', { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.locator('[data-testid="tienda-open-box"]').click();
  await page.waitForTimeout(3500);
  await begin(page, { choose: null });
  const steps = ["welcome", "ways", "goal", "crush", "blocks", "turn", "board"], off = [], fits = [];
  let stepsSeen = 0;
  for (let i = 0; i < steps.length; i++) {
    if (i) await nextCard(page, 1500);
    // (A card in steps: each of them.)
    for (let q = 0; q < 6; q++) {
      const co = await coachOf(page), b = await card(page).boundingBox();
      const zoomed = await page.evaluate(() => { const l = document.querySelector('[data-testid="tour-coach-line"]'); const probe = document.createElement("div"); probe.style.cssText = "position:absolute;font-size:100px"; document.body.append(probe); const z = parseFloat(getComputedStyle(probe).fontSize) / 100; probe.remove(); return { z, line: l ? parseFloat(getComputedStyle(l).fontSize) : 0 }; });
      const at = co && co.parts ? `${steps[i]} ${co.part + 1}/${co.parts}` : steps[i];
      if (!co || co.picture !== steps[i] || coachOk(co) || !b || b.y + b.height > 930 + 0.5) off.push(`${at}: ${(co && coachOk(co)) || JSON.stringify({ co, b })}`);
      if (co) fits.push(...co.notes.map((n) => n.fit));
      stepsSeen++;
      if (i === 0) check(`the text 1.5x as large (${zoomed.z}), Steve's line with it (${zoomed.line}px)`, zoomed.z > 1.4 && zoomed.line > 20, JSON.stringify(zoomed));
      if (!co || co.part == null || co.part >= co.parts - 1) break;
      await page.locator('[data-testid="tour-next"]').click();
      await page.waitForTimeout(600);
    }
  }
  check(`every card to the board, each of Steve's steps (${stepsSeen}): his words in their boxes, the card on the screen whole`, off.length === 0 && stepsSeen === steps.length + 1 + 3, off.join(" | "));
  check("...made smaller only where they must be, and never below half", fits.length > 10 && fits.every((f) => f >= 0.5) && fits.some((f) => f === 1), JSON.stringify(fits));
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
  await ctx.close();
}

{
  /* A foldable open, just over 900 across, the phone's text large (user,
     a piece picked: "the camera zooms to where the board is and the
     selected piece is almost off the screen to the right"): the card at
     the top as on a phone, not at the left (the room beside it there a
     strip down the right edge, the piece framed in it); a piece picked,
     the camera in on it, the piece in the middle. */
  console.log("\n[foldable just over 900, large text: a piece picked, in the middle]");
  const W = 912, H = 930;
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    window.__EC_TEST_HOOKS__ = true; window.__TIENDA_MUSIC_ONLY__ = "none";
    document.addEventListener("DOMContentLoaded", () => { const st = document.createElement("style"); st.textContent = "html{-webkit-text-size-adjust:150%}"; document.head.append(st); });
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`${NOVA}?fresh&tour=pictures`);
  await page.waitForSelector('[data-testid="tienda-open-box"]', { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.locator('[data-testid="tienda-open-box"]').click();
  await page.waitForTimeout(3500);
  await begin(page, { choose: null });
  const top = await card(page).boundingBox();
  check(`the card at the top in the middle, as on a phone (its middle ${Math.round(top.x + top.width / 2)} of ${W})`, Math.abs(top.x + top.width / 2 - W / 2) < 2 && top.y < 40, JSON.stringify(top));
  for (let i = 0; i < 12 && (await tourOf(page)).step !== "pieces"; i++) await nextCard(page, 900);
  await page.waitForTimeout(2400);
  const before = await camOf(page);
  const at = await page.evaluate(() => window.__EC_TEST_SCREEN_POS__("light-chato"));
  await page.touchscreen.tap(at.x, at.y);
  await page.waitForTimeout(2800);
  const cam = await camOf(page), now = await page.evaluate(() => window.__EC_TEST_SCREEN_POS__("light-chato")), cb = await card(page).boundingBox();
  check(`the Chato picked: the camera in on it (${before.radius.toFixed(1)} to ${cam.radius.toFixed(1)})`, (await tourOf(page)).step === "pieces" && cam.radius < 0.9 * before.radius, JSON.stringify({ before, cam }));
  check(`...the piece in the middle (${Math.round(now.x)} px across of ${W}), under the card`, Math.abs(now.x - W / 2) < W / 6 && now.y > cb.y + cb.height && now.y < H - 60, JSON.stringify({ now, card: cb }));
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
  await ctx.close();
}

{
  /* A slab phone with the phone's text large: Steve's words 1.5x already
     (15 -> 22.5 px), not made larger again on top of it (TourCoach.jsx
     bubbleFont: the phone's setting counts toward the larger size phones
     get; added to it, 27 px, the first card stood 515 px tall). */
  console.log("\n[phone, large text: Steve's words not enlarged twice]");
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    window.__EC_TEST_HOOKS__ = true; window.__TIENDA_MUSIC_ONLY__ = "none";
    document.addEventListener("DOMContentLoaded", () => { const st = document.createElement("style"); st.textContent = "html{-webkit-text-size-adjust:150%}"; document.head.append(st); });
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`${NOVA}?fresh&tour=pictures`);
  await page.waitForSelector('[data-testid="tienda-open-box"]', { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.locator('[data-testid="tienda-open-box"]').click();
  await page.waitForTimeout(3500);
  await begin(page, { choose: null });
  await page.waitForTimeout(600);
  const big = await page.evaluate(() => { const l = document.querySelector('[data-testid="tour-card"] [data-testid="tour-coach-line"]'); return l ? parseFloat(getComputedStyle(l).fontSize) : 0; });
  check(`Steve's line at the phone's own large size (${big}px), not larger again`, big >= 21.5 && big <= 23.5, String(big));
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
  await ctx.close();
}

{
  /* The store's demonstration is the basic game, and the tour teaches it
     alone (user: "Steve should only be giving instructions in the
     tutorial about how to play the basic game. There should be no
     introduction of anything other than what's in the basic game. So no 3
     moves per piece or anything like that ... we need to lock that
     down"): with every law on, a 12 by 10 board and a Manual start kept,
     the store's game waits on Begin as the basic game, Begin sets nothing
     out by hand, and no card, picture or line of Steve's says three, a
     shared turn, Punto, slides, pivots or shoves. */
  console.log("\n[the store's demonstration: the basic game, locked]");
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    window.__EC_TEST_HOOKS__ = true; window.__TIENDA_MUSIC_ONLY__ = "none";
    window.__EC_LAWS__ = { threeActions: true, splitMovement: true, splitThree: true, punto: true, slide: true, diagonalSlide: true, shoving: true, cantileverPivot: true };
    window.__EC_BOARD__ = { rows: 12, cols: 10 };
    // (A Manual start kept from another game: set after ?fresh forgets.)
    if (!/fresh/.test(location.search)) try { localStorage.setItem("el-cabeza:start-position", "hand"); localStorage.setItem("el-cabeza:set-out-half", "1"); } catch (e) { /* none */ }
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`${NOVA}?fresh`);
  await page.waitForSelector('[data-testid="tienda-open-box"]', { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.locator('[data-testid="tienda-open-box"]').click();
  await page.waitForTimeout(3500);
  const rules = () => page.evaluate(() => window.__EC_TEST_RULES__ && window.__EC_TEST_RULES__());
  const basic = (r) => !!r && Object.entries(r.laws).every(([k, v]) => !v || k === "shoveOnRolls" || k === "shoveOwn") && r.board.rows === 10 && r.board.cols === 10 && r.holes === 0 && r.missing === 0;
  const standard = () => page.evaluate(() => (window.__EC_TEST_PIECES__ || []).filter((p) => p.owner === "light").map((p) => `${p.type}@${p.row},${p.col}`).sort().join(" "));
  let r = await rules();
  check("before Begin, with every law on, a 12 by 10 board and a Manual start kept: the basic game, the standard opening", basic(r) && r.byHand === true && (await standard()) === "cabeza@9,4 chato@8,3 flaco@8,6 opa@7,4 turrito@9,5", JSON.stringify({ r, pieces: await standard() }));
  await openDockPanel(page);
  await page.waitForTimeout(600);
  check("...its button Try a Demo Game, not Place my pieces", /try a demo game/i.test(await page.locator('[data-testid="tienda-try-game"]').innerText()), await page.locator('[data-testid="tienda-try-game"]').innerText());
  await page.locator('[data-testid="tienda-try-game"]').click({ force: true });
  for (let i = 0; i < 40 && !(await page.evaluate(() => window.__EC_TEST_ARMED__ === true)); i++) await page.waitForTimeout(250);
  await page.waitForTimeout(1200);
  check("Begin: nothing set out by hand, the tour's first card", (await page.locator('[data-testid="set-out-banner"]').count()) === 0 && (await card(page).count()) === 1, String(await page.locator('[data-testid="set-out-banner"]').count()));
  await page.locator('[data-testid="tour-choose-pictures"]').click();
  await page.waitForTimeout(900);
  // Every card, every step of Steve's: his line, his words on it, and the
  // card's own words (kept for a screen reader) and the board's labels.
  const BEYOND = /\b3\b|three|shared|punto|slid|pivot|shove|black hole/i;
  const said = [], beyond = [];
  const look = async () => {
    const co = await coachOf(page), tr = await tourOf(page);
    const words = await page.evaluate(() => [...document.querySelectorAll('[data-testid="tour-card"] [data-testid="tour-title"], [data-testid="tour-card"] [data-testid="tour-words"]')].map((e) => e.textContent).join(" "));
    const text = [co && co.line, ...(co ? co.notes.map((n) => n.text) : []), words, ...((tr.marks && tr.marks.tags) || [])].filter(Boolean).join(" · ");
    said.push(`${tr.step}${co && co.parts ? ` ${co.part + 1}/${co.parts}` : ""}: ${text.slice(0, 120)}`);
    if (BEYOND.test(text)) beyond.push(`${tr.step}: ${text}`);
    return co;
  };
  for (let i = 0; i < 24 && (await tourOf(page)).step !== "pieces"; i++) {
    const co = await look();
    await page.locator('[data-testid="tour-next"]').click();
    await page.waitForTimeout(co && co.parts && co.part < co.parts - 1 ? 500 : 1500);
  }
  await page.waitForTimeout(1500);
  await look();
  const at = await page.evaluate(() => window.__EC_TEST_SCREEN_POS__("light-flaco"));
  await page.touchscreen.tap(at.x, at.y);
  await page.waitForTimeout(2600);
  const lesson = await look();
  const lessonWords = await page.locator('[data-testid="tour-card"] [data-testid="tour-words"]').textContent();
  check(`...on every card and step to your first move (${said.length}), nothing beyond the basic game: no three, shared turn, Punto, slide, pivot or shove`, said.length >= 13 && beyond.length === 0, beyond.join(" | ") || said.join(" | "));
  check("...the Flaco picked: rolls twice a turn, nothing more to it (no Also)", !!lesson && lesson.picture === "lesson" && /twice a turn/.test(lessonWords) && !/Also/.test(lessonWords), lessonWords);
  /* The outlined squares it can go to throb, standing out from the steady
     yellow round the piece picked (user: "the fainter, much fainter
     outlines indicating where the piece can roll to. So maybe those faint
     outlines can kind of have like a throb"): their light, sampled across
     a throb, rises and falls. */
  const lights = [];
  for (let i = 0; i < 8; i++) { lights.push(await page.evaluate(() => Math.max(0, ...window.__EC_TEST_MARKERS__().map((m) => m.light)))); await page.waitForTimeout(150); }
  check(`...where it can go outlined, throbbing (its light ${Math.min(...lights)} to ${Math.max(...lights)})`, Math.max(...lights) - Math.min(...lights) > 0.3 && Math.max(...lights) > 0.8, JSON.stringify(lights));
  r = await rules();
  check("...and the game played is the basic game", basic(r), JSON.stringify(r));
  check(`no page errors (${errs.length})`, errs.length === 0, errs.join(" | "));
  await ctx.close();
}

await browser.close();
console.log(`\nfirst-game tour: ${checks} checks, ${fails} failed`);
console.log(fails === 0 ? "FIRST GAME TOUR E2E PASSED" : `FIRST GAME TOUR E2E FAILED (${fails})`);
process.exit(fails === 0 ? 0 : 1);
