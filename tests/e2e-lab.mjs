/* The Theme Lab (apps/lab.jsx): nine design directions over one game.

   What must hold, and is checked here:
   - every direction loads and renders with no page errors;
   - switching direction never touches the game: the same pieces in the
     same places, the same side to move, the same actions used mid-turn,
     the same log, all nine times over, and play carries on afterwards;
   - a switch asked for while a step is still animating waits for it;
   - the directions really differ (their tokens, fonts, HUD composition);
   - the Actions counter's words read in every one, against their plate
     or the page behind (Ultimate Fusion's on its own plate now);
   - every lab control works: the picker, previous/next (buttons and
     keys), number keys, random, hide interface, sound on/off, volume,
     reset presentation, return to game, Escape and an outside press;
   - sound starts only after a gesture and its voices are released;
   - a phone-sized screen gets the compact HUD with no sideways scroll;
   - on a phone with a camera in its screen, the read-out's below the
     Lab's buttons and out of the camera's strip, a game over too;
   - the rules' pieces, a picture for every one on the board, in each
     direction's own pieces and the side that reads on its page; five Opas
     five pictures, onto a second line where they run out of room, the
     list scrolled to the last;
   - the read-out brought up, its rules' foot (Change rules, Save as
     preset) reached by the wheel on a laptop and by a finger on a phone
     on its side, and no corner button lying over either.

   node tests/e2e-lab.mjs
   node tests/e2e-lab.mjs phone camera    only the parts named: desktop,
                                          phone, camera, opas, oldlink,
                                          readout, foot, card */
import { chromium } from "playwright";
import { openDockPanel } from "./dock-helpers.mjs";
import { LAB_SPECS } from "../themes/lab/specs.js";

const PARTS = ["desktop", "phone", "camera", "opas", "oldlink", "readout", "foot", "card"];
const want = process.argv.slice(2), on = (part) => !want.length || want.includes(part);
if (want.some((w) => !PARTS.includes(w))) { console.error(`the parts: ${PARTS.join(", ")}`); process.exit(2); }
const browser = await chromium.launch({
  executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome",
  args: ["--allow-file-access-from-files", "--enable-unsafe-swiftshader", "--use-gl=swiftshader", "--autoplay-policy=no-user-gesture-required"],
});
let failures = 0;
const check = (l, c, d) => { if (!c) failures++; console.log(`  ${c ? "ok  " : "FAIL"} ${l}${!c && d ? " — " + d : ""}`); };
const poll = async (fn, ms = 8000, step = 150) => { const end = Date.now() + ms; let v; while (Date.now() < end) { v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, step)); } return v; };

async function openLab(page, theme) {
  await page.addInitScript(() => { window.__EC_TEST_HOOKS__ = true; try { localStorage.removeItem("el-cabeza:lab-theme"); } catch (e) { /* none */ } });
  await page.goto(`file:///home/user/el-cabeza-project/dist/el-cabeza-lab.html?theme=${theme}`);
  await poll(() => page.evaluate(() => !!window.__LAB__ && !!document.querySelector('[data-testid="lab-hud"]')), 15000);
}
const state = (page) => page.evaluate(() => ({
  pieces: JSON.stringify(window.__EC_TEST_PIECES__.map((p) => [p.id, p.row, p.col, p.w, p.h, p.z]).sort()),
  log: JSON.stringify(window.__EC_TEST_LOG__ || []),
  player: document.querySelector('[data-testid="lab-hud"]').dataset.player,
  status: document.querySelector('[data-testid="lab-hud"]').dataset.status,
  // (The read-out labelled Actions, by its data-stat: the old "Points"
  // label is gone, and a lookup by that word found nothing on either side.)
  actions: document.querySelector('[data-testid="lab-hud"] [data-stat="actions"] dd')?.textContent,
  focus: document.querySelector('[data-testid="lab-hud"]').dataset.focus,
}));
const labId = (page) => page.evaluate(() => window.__LAB__.id);
// A piece's state, to see a step land. A step takes its time on the software
// renderer these tests run on (about 4 frames a second: a roll lands 2-3 s
// after it starts), so the next one waits for it rather than a fixed pause.
const pieceOf = (page, id) => page.evaluate((i) => JSON.stringify(window.__EC_TEST_PIECES__.find((p) => p.id === i)), id);
const landed = async (page, id, before, ms = 10000) => !!(await poll(async () => (await pieceOf(page, id)) !== before, ms));
/* The Actions counter's words against what's behind them: its plate if
   it has one, else the page under it (shot with the counter hidden, its
   median). WCAG's contrast ratio. (Ultimate Fusion's bone words sat bare
   on its light concrete and board, about 1.4 to 1, user: "fix the
   Ultimate Fusion label".) */
async function labelContrast(page) {
  const r = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="points-counter"]');
    const side = el && el.querySelector('[data-testid="points-side"]');
    if (!side) return null;
    const b = side.getBoundingClientRect();
    return { rect: { x: Math.floor(b.left), y: Math.floor(b.top), width: Math.ceil(b.width), height: Math.ceil(b.height) }, color: getComputedStyle(side).color, plate: getComputedStyle(el).backgroundColor };
  });
  if (!r || !r.rect.width) return null;
  const rgb = (css) => css.match(/[\d.]+/g).map(Number);
  const plate = rgb(r.plate);
  let behind = plate.length === 3 || plate[3] > 0.9 ? plate.slice(0, 3) : null;
  if (!behind) {
    await page.evaluate(() => { document.querySelector('[data-testid="points-counter"]').style.visibility = "hidden"; });
    await page.waitForTimeout(100);
    const shot = (await page.screenshot({ clip: r.rect })).toString("base64");
    await page.evaluate(() => { document.querySelector('[data-testid="points-counter"]').style.visibility = ""; });
    behind = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = "data:image/png;base64," + b64;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width; c.height = img.height;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data, ch = [[], [], []];
      for (let i = 0; i < d.length; i += 4) { ch[0].push(d[i]); ch[1].push(d[i + 1]); ch[2].push(d[i + 2]); }
      return ch.map((a) => a.sort((x, y) => x - y)[a.length >> 1]);
    }, shot);
  }
  const lum = (c) => { const [R, G, B] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * R + 0.7152 * G + 0.0722 * B; };
  const a = lum(rgb(r.color).slice(0, 3)), b = lum(behind);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
async function waitSwitched(page, id) {
  return poll(() => page.evaluate((i) => window.__LAB__.id === i && !window.__LAB__.busy() && !!document.querySelector(`[data-testid="lab-hud"][data-lab="${i}"]`), id), 15000);
}

// The rules' pieces with their pictures drawn (themes/lab/hud.js; they're
// drawn once a look, the Monolith's stones slowest: SwiftShader here).
// Change rules and Save as preset, at the rules' foot: there, on the screen, and every part of each its own to press.
const linksFree = (page) => page.evaluate(() => ["lab-rules-change", "lab-save-preset"].every((t) => {
  const e = document.querySelector(`[data-testid="${t}"]`);
  if (!e) return false;
  const r = e.getBoundingClientRect();
  for (let x = r.left + 3; x < r.right; x += 5) for (let y = r.top + 2; y < r.bottom; y += 4) { const h = document.elementFromPoint(x, y); if (!h || !(e === h || e.contains(h))) return false; }
  return true;
}));
const picturesIn = (page, ms = 30000) => poll(() => page.evaluate(() => { const u = document.querySelector('[data-testid="lab-rules-pieces"]'); return !!u && u.dataset.pictures === "true"; }), ms);
// Each kind's row: its number, its pictures (the faint ones too); the
// side they're in; and of one of them, the share of it that's piece and
// that piece's mean (linear) luminance, for its contrast with the page.
const pieceRows = (page, type) => page.evaluate(async (t) => {
  const u = document.querySelector('[data-testid="lab-rules-pieces"]');
  const rows = [...u.querySelectorAll("li")].map((li) => ({ t: li.dataset.type, n: +li.dataset.count, imgs: li.querySelectorAll("img").length, faint: li.querySelectorAll("img.none").length }));
  const img = u.querySelector(`li[data-type="${t}"] img`);
  if (!img) return { side: u.dataset.side, rows, cover: 0, lum: 0 };
  await img.decode().catch(() => {});
  const c = document.createElement("canvas");
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext("2d");
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  let n = 0, lum = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { n++; lum += 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]); }
  return { side: u.dataset.side, rows, cover: n / (d.length / 4), lum: n ? lum / n : 0 };
}, type);
const lumOfHex = (hex) => { const n = parseInt(String(hex).replace("#", ""), 16); const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
const ratio = (x, y) => (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);

// ------------------------------------------------------------------ desktop
if (on("desktop")) {
  console.log("[desktop]");
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/ERR_CERT|ERR_CONNECTION|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await openLab(page, "swiss");
  check("the lab opens on the direction named in the address", (await labId(page)) === "swiss");
  check("sound waits for a gesture", (await page.evaluate(() => window.__LAB__.audio().started)) === false);

  await openDockPanel(page);
  await page.locator("button", { hasText: /Begin Game|Try a Demo Game/ }).first().click();
  await page.mouse.move(1276, 400);
  await page.waitForTimeout(2200);
  if ((await page.locator('[data-testid="dock-panel"]').getAttribute("data-open")) === "true") { await page.mouse.click(640, 796); await page.waitForTimeout(500); }
  check("the HUD shows the game begun", (await state(page)).status === "playing");

  // Dark plays a full two-point turn with its Flaco.
  const pos = await page.evaluate(() => window.__EC_TEST_SCREEN_POS__("dark-flaco"));
  await page.mouse.click(pos.x, pos.y);
  await poll(() => page.evaluate(() => window.__EC_TEST_MARKERS__().length > 0), 4000);
  const flaco0 = await pieceOf(page, "dark-flaco");
  await page.evaluate(() => window.__EC_TEST_MOVE__("dark-flaco", "S"));
  await landed(page, "dark-flaco", flaco0);
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__EC_TEST_MOVE__("dark-flaco", "S"));
  check("a full turn passes play to Light", !!(await poll(async () => (await state(page)).player === "light", 6000)));
  check("sound started with the first gesture", (await page.evaluate(() => window.__LAB__.audio().started)) === true);

  // Light takes one step (mid-turn) and keeps the piece selected.
  const lp = await page.evaluate(() => window.__EC_TEST_SCREEN_POS__("light-chato"));
  await page.mouse.click(lp.x, lp.y);
  await poll(() => page.evaluate(() => window.__EC_TEST_MARKERS__().length > 0), 4000);
  const chato0 = await pieceOf(page, "light-chato");
  await page.evaluate(() => window.__EC_TEST_MOVE__("light-chato", "N"));
  await landed(page, "light-chato", chato0);
  await poll(async () => (await state(page)).actions === "1/2", 4000);
  const before = await state(page);
  check("mid-turn: Light has used one of its two actions", before.actions === "1/2" && before.player === "light", JSON.stringify(before));

  // Switch through every direction, several ways; nothing about the game moves.
  const ids = await page.evaluate(() => window.__LAB__.ids);
  check("nine directions, Elementarism not among them (user: \"Completely remove the Elementarism theme\")", ids.length === 9 && !ids.includes("elementarism"), ids.join(","));
  const accents = new Set(), fonts = new Set(), huds = new Set(), unread = [], cramped = [], roomy = [];
  let intact = 0;
  for (let i = 1; i <= ids.length; i++) {
    const id = ids[i % ids.length];
    if (i === 1) await page.keyboard.press("]");
    else if (i === 2) { await page.locator('[data-testid="lab-open"]').click(); await page.locator(`[data-testid="lab-theme-${id}"]`).click(); }
    else if (i === 3) await page.keyboard.press(String((i % ids.length) + 1));
    else await page.evaluate((x) => window.__LAB__.switchTo(x), id);
    const ok = await waitSwitched(page, id);
    await page.waitForTimeout(500);
    const now = await state(page);
    const same = ok && now.pieces === before.pieces && now.log === before.log && now.player === before.player && now.actions === before.actions;
    if (same) intact++;
    else console.log("   differs in", id, JSON.stringify({ ok, before, now }).slice(0, 400));
    const look = await page.evaluate(() => {
      const cs = getComputedStyle(document.documentElement);
      const hud = document.querySelector('[data-testid="lab-hud"]');
      const big = getComputedStyle(hud.querySelector(".lab-big")), turn = getComputedStyle(hud.querySelector(".lab-turn")), root = getComputedStyle(hud);
      const sig = [root.display, root.transform, root.backgroundColor, big.fontSize, big.backgroundColor, big.borderRadius, turn.backgroundColor, turn.fontSize, turn.textTransform].join("|");
      return { accent: cs.getPropertyValue("--accent-primary").trim(), font: cs.getPropertyValue("--font-display").trim(), hud: sig, title: document.title };
    });
    accents.add(look.accent); fonts.add(look.font); huds.add(look.hud);
    const cr = await labelContrast(page);
    if (!(cr >= 4.5)) unread.push(`${id} ${cr && cr.toFixed(2)}`);
    // The move log's numbers clear of their card's edge, and the room below
    // the stats card kept (user: "the numbers in Neo-Brutalist are sitting
    // on the border; there should be buffer b/t the two."). In CSS px,
    // whatever the read-out's scale.
    // (Put down in play the read-out shows the turn alone: measured as
    // it's brought up, its parts all there.)
    const room = await page.evaluate(() => {
      const hud = document.querySelector('[data-testid="lab-hud"]');
      const was = hud.dataset.compact;
      if (was === "small") hud.dataset.compact = "open";
      try {
      const log = hud.querySelector(".lab-log"), n = log && log.querySelector("li .n");
      if (!log || !n) return null;
      const cs = getComputedStyle(log), lb = log.getBoundingClientRect(), nb = n.getBoundingClientRect();
      const k = lb.width / log.offsetWidth || 1;
      const edged = parseFloat(cs.borderLeftWidth) > 0 || !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(cs.backgroundColor);
      const stats = hud.querySelector(".lab-stats"), ss = getComputedStyle(stats), sb = stats.getBoundingClientRect();
      const cards = parseFloat(ss.borderBottomWidth) > 0 && parseFloat(cs.borderTopWidth) > 0 && sb.bottom <= lb.top + 1;
      return { edged, inset: +((nb.left - lb.left) / k - parseFloat(cs.borderLeftWidth)).toFixed(1), cards, between: cards ? +((lb.top - sb.bottom) / k).toFixed(1) : null };
      } finally { hud.dataset.compact = was; }
    });
    if (!room) cramped.push(`${id}: no log`);
    else if ((room.edged && room.inset < 6) || (room.cards && room.between < 4)) cramped.push(`${id} ${JSON.stringify(room)}`);
    else roomy.push(`${id} ${room.edged ? room.inset : "-"}/${room.cards ? room.between : "-"}`);
    if (!look.title.includes(id === "swiss" ? "Swiss" : "")) console.log("   title", look.title);
  }
  check(`the game is untouched by all nine switches (${intact}/${ids.length})`, intact === ids.length);
  check("the Actions counter's words read in all nine (4.5 to 1 against their plate or the page behind)", unread.length === 0, unread.join(", "));
  check(`the move log's numbers clear of their card's edge, a card's room below the stats, in all nine (${roomy.join(", ")})`, cramped.length === 0, cramped.join(" | "));
  check(`the directions differ: ${fonts.size} display faces, ${accents.size} accents, ${huds.size} HUD compositions`, fonts.size >= ids.length - 1 && accents.size >= 6 && huds.size === ids.length);
  check("back on the first direction, the address says so", (await labId(page)) === "swiss" && (await page.evaluate(() => new URLSearchParams(location.search).get("theme"))) === "swiss");

  // Play carries on: finish Light's turn.
  // (The Chato may still be the selected piece, carried over: holding it
  // is "stop here" (Hold to end; a tap only says so), which ends Light's
  // turn by itself. It's held till the turn passes, as a player holds till
  // the ring closes: a fixed 1.2 s press could be let go before the hold's
  // 650 ms and the frame after it came round on a loaded runner, and then
  // nothing ended (CI run 60). Only if it's still Light's turn after the
  // hold is there a move to play, and never the step back (S, back over
  // its N): the chassis takes that as the step undone, not a second
  // action, and the turn goes on (CI run 60: the Chato home at 0/2).)
  const lp2 = await page.evaluate(() => window.__EC_TEST_SCREEN_POS__("light-chato"));
  await page.mouse.move(lp2.x, lp2.y); await page.mouse.down();
  await poll(async () => (await state(page)).player === "dark", 8000, 200);
  await page.mouse.up(); await page.waitForTimeout(400);
  if ((await state(page)).player === "light") {
    // (Not back the way it came, S: that one's free.)
    const b2 = await page.evaluate(() => window.__EC_TEST_MARKERS__());
    const d2 = (b2.find((x) => x.dir !== "S") || {}).dir;
    if (d2) await page.evaluate((d) => window.__EC_TEST_MOVE__("light-chato", d), d2);
  }
  check("after the switches the turn finishes and play passes to Dark", !!(await poll(async () => (await state(page)).player === "dark", 15000)));
  // (The side to move can show a frame before the log has the turn.)
  const logLen = (await poll(() => page.evaluate(() => window.__EC_TEST_LOG__.length === 2), 4000)) ? 2 : await page.evaluate(() => window.__EC_TEST_LOG__.length);
  check("...and the log grows by one (two turns in all)", logLen === 2, String(logLen));

  // A switch asked for mid-animation waits for the step to land.
  const dp = await page.evaluate(() => window.__EC_TEST_SCREEN_POS__("dark-flaco"));
  await page.mouse.click(dp.x, dp.y); await page.waitForTimeout(400);
  const bd = await page.evaluate(() => window.__EC_TEST_MARKERS__());
  const dd = (bd.find((x) => /^[NSEW]$/.test(x.dir)) || bd[0] || {}).dir;
  const flacoBefore = await page.evaluate(() => JSON.stringify(window.__EC_TEST_PIECES__.find((p) => p.id === "dark-flaco")));
  await page.evaluate((d) => { window.__EC_TEST_MOVE__("dark-flaco", d); window.__LAB__.switchTo("brutalist"); }, dd);
  await waitSwitched(page, "brutalist");
  await landed(page, "dark-flaco", flacoBefore);
  await poll(async () => (await state(page)).actions === "1/2", 4000);
  const flacoAfter = await pieceOf(page, "dark-flaco");
  const pts = (await state(page)).actions;
  check("a switch during a step waits: the step lands and counts", flacoAfter !== flacoBefore && pts === "1/2", `${pts} ${flacoAfter} lab ${await page.evaluate(() => JSON.stringify({ id: window.__LAB__.id, busy: window.__LAB__.busy(), n: document.querySelectorAll("canvas").length }))} ${JSON.stringify(await state(page))}`);

  // The lab's own controls.
  await page.locator('[data-testid="lab-open"]').click();
  check("the lab panel opens", (await page.locator('[data-testid="lab-panel"]').count()) === 1);
  // (Hide controls · H: every world's, the H key's, chassis/idle-fade.js.)
  await page.locator('[data-testid="lab-toggle-ui"]').click();
  check("Hide controls puts the read-out and the menus away", !!(await poll(() => page.evaluate(() => document.documentElement.classList.contains("ec-ui-off") && Number(getComputedStyle(document.querySelector('[data-testid="lab-hud"]')).opacity) < 0.05), 3000)));
  await page.keyboard.press("h");
  check("...and H brings them back", !!(await poll(() => page.evaluate(() => !document.documentElement.classList.contains("ec-ui-off")), 3000)));
  // (Pressed, it shut the panel, as the menus do: open it again.)
  check("...the panel shut by it", (await page.locator('[data-testid="lab-panel"]').count()) === 0);
  await page.locator('[data-testid="lab-open"]').click();
  await poll(async () => (await page.locator('[data-testid="lab-panel"]').count()) === 1, 3000);
  const wasMuted = await page.evaluate(() => window.__LAB__.audio().muted);
  await page.locator('[data-testid="lab-audio"]').click();
  check("the sound switch mutes", (await page.evaluate(() => window.__LAB__.audio().muted)) === !wasMuted);
  await page.keyboard.press("m");
  check("...and M unmutes", (await page.evaluate(() => window.__LAB__.audio().muted)) === wasMuted);
  await page.locator('[data-testid="lab-volume"]').fill("35");
  check("the volume slider sets the volume", Math.abs((await page.evaluate(() => window.__LAB__.audio().volume)) - 0.35) < 0.01);
  const pre = await labId(page);
  await page.locator('[data-testid="lab-random"]').click();
  await poll(async () => (await labId(page)) !== pre && !(await page.evaluate(() => window.__LAB__.busy())), 15000);
  check("random picks another direction", (await labId(page)) !== pre);
  const beforeReset = await state(page);
  await page.locator('[data-testid="lab-open"]').isVisible() && (await page.locator('[data-testid="lab-panel"]').count()) === 0 && await page.locator('[data-testid="lab-open"]').click();
  await page.locator('[data-testid="lab-reset"]').click();
  await page.waitForTimeout(1500);
  const afterReset = await state(page);
  check("reset presentation leaves the game as it was", afterReset.pieces === beforeReset.pieces && afterReset.actions === beforeReset.actions && afterReset.player === beforeReset.player);
  if ((await page.locator('[data-testid="lab-panel"]').count()) === 0) await page.locator('[data-testid="lab-open"]').click();
  await page.locator('[data-testid="lab-return"]').click();
  check("return to game closes the panel", (await page.locator('[data-testid="lab-panel"]').count()) === 0);
  await page.keyboard.press("l");
  check("L opens it", (await page.locator('[data-testid="lab-panel"]').count()) === 1);
  await page.keyboard.press("Escape");
  check("Escape closes it", (await page.locator('[data-testid="lab-panel"]').count()) === 0);
  await page.locator('[data-testid="lab-open"]').click();
  await page.mouse.click(1100, 400);
  check("a press outside closes it", (await page.locator('[data-testid="lab-panel"]').count()) === 0);
  const before2 = await labId(page);
  await page.locator('[data-testid="lab-prev"]').click();
  await poll(async () => (await labId(page)) !== before2 && !(await page.evaluate(() => window.__LAB__.busy())), 15000);
  const idx = (x) => ids.indexOf(x);
  check("the ‹ button steps back one", idx(await labId(page)) === (idx(before2) + ids.length - 1) % ids.length);
  await page.waitForTimeout(1500);
  check("sound voices are released after they play", (await page.evaluate(() => window.__LAB__.audio().active)) === 0, String(await page.evaluate(() => window.__LAB__.audio().active)));
  check("no page errors", errs.length === 0, errs.slice(0, 4).join(" | "));
  await context.close();
}

// ------------------------------------------------------------------ phone
if (on("phone")) {
  console.log("[phone]");
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await openLab(page, "corporateSwiss");
  await openDockPanel(page);
  await page.locator("button", { hasText: /Begin Game|Try a Demo Game/ }).first().click();
  await page.waitForTimeout(2500);
  for (const id of ["corporateSwiss", "neoBrutalist", "newTypography"]) {
    if ((await labId(page)) !== id) { await page.evaluate((x) => window.__LAB__.switchTo(x), id); await waitSwitched(page, id); await page.waitForTimeout(600); }
    const fit = await page.evaluate(() => {
      const hud = document.querySelector('[data-testid="lab-hud"]').getBoundingClientRect();
      const bar = document.querySelector('[data-testid="lab-bar"]').getBoundingClientRect();
      return { hudRight: hud.right, hudTop: hud.top, barBottom: bar.bottom, scroll: document.scrollingElement.scrollWidth, w: innerWidth };
    });
    check(`${id}: the compact HUD fits under the lab bar, no sideways scroll`, fit.hudRight <= fit.w + 1 && fit.hudTop >= fit.barBottom - 2 && fit.scroll <= fit.w, JSON.stringify(fit));
  }
  // In play the read-out is half size, tucked in the top left under the
  // bar (user); a tap brings it up full size there. Put down, it's whose
  // move it is and the turn's number only, as wide as they are (user:
  // "much smaller ... maybe half the size of what it currently is, and
  // then if you tap on it, then you can expand it out"): about 25 px
  // tall, where with the numbers and the rules it was about 95.
  {
    const hudBox = () => page.evaluate(() => {
      const h = document.querySelector('[data-testid="lab-hud"]'); const b = h.getBoundingClientRect(); const bar = document.querySelector('[data-testid="lab-bar"]').getBoundingClientRect();
      const shown = (s) => { const e = h.querySelector(s); return !!e && getComputedStyle(e).display !== "none"; };
      return { c: h.dataset.compact, x: b.left, y: b.top, w: b.width, h: b.height, barBottom: bar.bottom, turn: shown(".lab-turn"), big: shown(".lab-big"), stats: shown(".lab-stats"), rules: shown(".lab-rules"), arrow: getComputedStyle(h.querySelector(".lab-turn"), "::after").content };
    });
    let small = null;
    for (const id of ["neoBrutalist", "destijl", "corporateSwiss", "minimalMono"]) {
      if ((await labId(page)) !== id) { await page.evaluate((x) => window.__LAB__.switchTo(x), id); await waitSwitched(page, id); await page.waitForTimeout(600); }
      await page.waitForTimeout(1300);
      small = await hudBox();
      check(`${id} in play: the read-out small, in the top left under the bar: whose move and the turn alone, a down-arrow for more (${Math.round(small.w)} x ${Math.round(small.h)} px)`, small.c === "small" && Math.abs(small.x - 12) < 3 && Math.abs(small.y - (small.barBottom + 8)) < 3 && small.turn && small.big && !small.stats && !small.rules && small.h <= 40 && small.w <= 200 && /\u25BE|▾/.test(small.arrow), JSON.stringify(small));
    }
    await page.tap('[data-testid="lab-hud"]', { position: { x: 8, y: 8 } });
    await page.waitForTimeout(1000);
    const big = await hudBox();
    check(`...a tap brings it up full size, still in the corner, the numbers and the rules in it (${Math.round(small.w)} x ${Math.round(small.h)} -> ${Math.round(big.w)} x ${Math.round(big.h)} px)`, big.c === "open" && big.w > small.w * 1.5 && big.h > small.h * 4 && Math.abs(big.x - 12) < 3 && big.stats && big.rules && big.arrow === "none", JSON.stringify(big));
    // Brought up, there to be read (user, De Stijl's on a near-square
    // phone: "When it's maximized, though, the text should be bigger too
    // ... when you pull it up and you want to see it, you have to be able
    // to read it."): the rules larger, across the read-out.
    const opened = () => page.evaluate(() => {
      const h = document.querySelector('[data-testid="lab-hud"]'), r = h.querySelector(".lab-rules"), li = h.querySelector(".lab-rules li"), st = h.querySelector(".lab-stats");
      const hb = h.getBoundingClientRect(), rb = r.getBoundingClientRect();
      return { c: h.dataset.compact, zoom: +getComputedStyle(r).zoom, stats: +getComputedStyle(st).zoom, li: li ? +li.getBoundingClientRect().height.toFixed(1) : 0, hudW: Math.round(hb.width), rulesW: Math.round(rb.width), bottom: Math.round(rb.bottom), ih: innerHeight };
    });
    const ph = await opened();
    check(`...brought up on a phone, the rules about a third larger (${JSON.stringify(ph)})`, ph.c === "open" && ph.zoom >= 1.25 && ph.li > 23 && ph.bottom <= ph.ih);
    await page.tap('[data-testid="lab-hud"]', { position: { x: 8, y: 8 } });
    await page.waitForTimeout(1000);
    const down = await hudBox();
    check("...and a tap puts it down again", down.c === "small" && !down.stats && down.h <= 40, JSON.stringify(down));
    // On a near-square screen, the user's (a foldable, 880 x 914 here).
    await page.setViewportSize({ width: 880, height: 914 });
    await page.evaluate((x) => window.__LAB__.switchTo(x), "destijl");
    await waitSwitched(page, "destijl");
    await page.waitForTimeout(1500);
    await page.tap('[data-testid="lab-hud"]', { position: { x: 8, y: 8 } });
    await page.waitForTimeout(1200);
    const sq = await opened();
    check(`De Stijl brought up on a near-square screen: the rules 1.7 times as large ("a little bit larger even"), across the read-out, the numbers larger too, all on the screen (${JSON.stringify(sq)})`, sq.c === "open" && sq.zoom >= 1.65 && sq.stats >= 1.3 && sq.li > 30 && sq.rulesW > sq.hudW * 0.9 && sq.bottom <= sq.ih);
    await page.tap('[data-testid="lab-hud"]', { position: { x: 8, y: 8 } });
    await page.waitForTimeout(800);
  }
  const tgt = await page.locator('[data-testid="lab-next"]').boundingBox();
  check("the lab's buttons are touch-sized", tgt.width >= 36 && tgt.height >= 36, JSON.stringify(tgt));
  check("no page errors", errs.length === 0, errs.slice(0, 4).join(" | "));
  await context.close();
}

// ------------------------------------- a phone with a camera in its screen
// (The user's, in a recording of De Stijl's in full screen: 58 px of camera
// at the top. A game over, the Lab's buttons lay over the read-out's first
// row, the turn's number under them; moved down there, user: "Yes".) In play,
// brought up and, in every direction, a game over: the read-out's below the
// buttons. On its side, the camera at the left, it's out of the camera's
// strip, its edge the buttons'. No camera: where it was.
if (on("camera")) {
  console.log("[a phone with a camera in its screen]");
  const CAM = 58;
  const context = await browser.newContext({ viewport: { width: 393, height: 860 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const cdp = await context.newCDPSession(page);
  const camera = (top, left) => cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top, topMax: top, left, leftMax: left } });
  await camera(CAM, 0);
  await openLab(page, "destijl");
  // Before a game, the title large at the top: the buttons lay over it too.
  const big = () => page.evaluate(() => { const t = document.querySelector(".ec-title").getBoundingClientRect(), b = document.querySelector('[data-testid="lab-bar"]').getBoundingClientRect(); return { top: Math.round(t.top), bottom: Math.round(t.bottom), barTop: Math.round(b.top), barBottom: Math.round(b.bottom) }; });
  const under = [], ids = await page.evaluate(() => window.__LAB__.ids);
  for (const id of [...ids.filter((x) => x !== "destijl"), "destijl"]) {
    await poll(() => page.evaluate(() => !window.__LAB__.busy()), 20000);
    await page.evaluate((x) => window.__LAB__.switchTo(x), id);
    await waitSwitched(page, id);
    const t = await big();
    if (t.barTop < CAM || t.top < t.barBottom - 1) under.push(`${id} ${JSON.stringify(t)}`);
  }
  check(`before a game: the title below the Lab's buttons in every direction (${ids.length})`, ids.length === 9 && under.length === 0, under.join("; "));
  await openDockPanel(page);
  await page.locator("button", { hasText: /Begin Game|Try a Demo Game/ }).first().click();
  const look = () => page.evaluate(() => {
    const el = document.querySelector('[data-testid="lab-hud"]'), h = el.getBoundingClientRect(), b = document.querySelector('[data-testid="lab-bar"]').getBoundingClientRect();
    return { c: el.dataset.compact, x: Math.round(h.left), y: Math.round(h.top), barX: Math.round(b.left), barTop: Math.round(b.top), barBottom: Math.round(b.bottom), gliding: el.getAnimations().some((a) => a instanceof CSSTransition) };
  });
  // Where it comes to rest, put down ("small"), brought up ("open") or out of the corner ("no"): three looks the same.
  const resting = async (c) => {
    let was = "", same = 0;
    await poll(async () => { const now = await look(), is = JSON.stringify(now); same = now.c === c && !now.gliding && is === was ? same + 1 : 0; was = is; return same >= 2; }, 15000, 350);
    return JSON.parse(was);
  };
  const below = (r, c) => r.c === c && r.barTop >= CAM && r.y >= r.barBottom + 4 && r.y <= r.barBottom + 20;
  const tapIt = () => page.tap('[data-testid="lab-hud"]', { position: { x: 8, y: 8 } });
  const small = await resting("small");
  check(`in play: the read-out below the Lab's buttons, the camera's ${CAM} px above both`, below(small, "small"), JSON.stringify(small));
  await tapIt();
  const up = await resting("open");
  check("...brought up too", below(up, "open"), JSON.stringify(up));
  await tapIt();
  await resting("small");
  await camera(0, CAM);
  await page.setViewportSize({ width: 860, height: 393 });
  const side = await resting("small");
  check("on its side, the camera at the left: out of its strip, its left edge the buttons'", side.c === "small" && side.barX >= CAM && Math.abs(side.x - side.barX) <= 1 && side.y >= side.barBottom + 4, JSON.stringify(side));
  await camera(CAM, 0);
  await page.setViewportSize({ width: 393, height: 860 });
  // The game won: the side to move's Cabeza steps onto the far edge.
  const dark = (await page.evaluate(() => document.querySelector('[data-testid="lab-hud"]').dataset.player)) === "dark";
  const one = (id, type, owner, row, col) => ({ id, type, owner, row, col, w: 1, h: 1, z: 1 });
  await page.evaluate((l) => window.__EC_TEST_SET_PIECES__(l), [one("dark-cabeza", "cabeza", "dark", dark ? 8 : 4, 4), one("dark-turrito", "turrito", "dark", 0, 0), one("light-cabeza", "cabeza", "light", dark ? 5 : 1, 6), one("light-turrito", "turrito", "light", 9, 9)]);
  await page.waitForTimeout(500);
  const won = () => page.evaluate(() => document.querySelector('[data-testid="lab-hud"]').dataset.status === "finished");
  for (let i = 0; i < 6 && !(await won()); i++) { await page.evaluate(([id, d]) => window.__EC_TEST_MOVE__(id, d), dark ? ["dark-cabeza", "S"] : ["light-cabeza", "N"]); await poll(won, 3000); }
  await page.waitForTimeout(600);
  await page.keyboard.press("Escape");
  const covered = [], onBoard = [];
  // The board on the screen, its squares' outer edges, and the read-out's foot.
  const board = () => page.evaluate(() => {
    const q = window.__EC_TEST_SQUARE_POS__, ys = [q(-0.5, -0.5), q(-0.5, 9.5), q(9.5, -0.5), q(9.5, 9.5)].map((v) => v.y);
    return { top: Math.round(Math.min(...ys)), foot: Math.round(Math.max(...ys)), hud: Math.round(document.querySelector('[data-testid="lab-hud"]').getBoundingClientRect().bottom) };
  });
  for (const id of [...ids.filter((x) => x !== "destijl"), "destijl"]) {
    await poll(() => page.evaluate(() => !window.__LAB__.busy()), 20000);
    await page.evaluate((x) => window.__LAB__.switchTo(x), id);
    await waitSwitched(page, id);
    const over = await resting("no");
    if (!below(over, "no")) covered.push(`${id} ${JSON.stringify(over)}`);
    // (The board glides down below it: the far row, the winning Cabeza's, was under it.)
    const clear = await poll(async () => { const b = await board(); return b.top >= b.hud && b.foot <= 860 - 90 ? b : null; }, 6000);
    if (!clear) onBoard.push(`${id} ${JSON.stringify(await board())}`);
  }
  check(`the game over: below them in every direction (${ids.length})`, (await won()) && covered.length === 0, covered.join("; "));
  check("...and the whole board in view below it, in every direction", onBoard.length === 0, onBoard.join("; "));
  // Chrome leaves out of a 3D picture the mirror image, top for bottom, of
  // an opaque box over it (De Stijl's read-out: the board's lower half
  // gone; chassis/ElCabeza3D.jsx, the board's canvas). The part it would
  // leave out, with the read-out there and without.
  {
    await page.waitForTimeout(1500);
    const canvas = (v) => page.evaluate((v) => { document.querySelector('[data-testid="board-canvas"]').style.transform = v; }, v);
    // (Solid, as while the game's in use: left alone it fades with the rest of the controls, and a faded box is no trouble.)
    const hud = (v) => page.evaluate((v) => { const e = document.querySelector('[data-testid="lab-hud"]'); e.style.visibility = v === "hidden" ? v : ""; e.style.opacity = v === "solid" ? "1" : ""; }, v);
    await hud("solid");
    const b = await board(), clip = { x: 16, y: 860 - b.hud + 4, width: 360, height: Math.min(b.hud, 735 + b.hud - 860) - 120 };
    // (The whole page, cut down after: shot by the part, the browser puts it together another way, no fault in it.)
    const shot = async () => { await page.waitForTimeout(400); return (await page.screenshot()).toString("base64"); };
    const turned = await page.evaluate(() => document.querySelector('[data-testid="board-canvas"]').style.transform);
    const there = await shot();
    await canvas("none");
    const square = await shot();
    await canvas(turned);
    await hud("hidden");
    const alone = await shot();
    await hud("");
    const off = await page.evaluate(async ([shots, r]) => {
      const px = async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); return g.getImageData(r.x, r.y, r.width, r.height).data; };
      const [a, q, n] = await Promise.all(shots.map(px));
      const differ = (x, y) => { let k = 0; for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 60) k++; return +((400 * k) / x.length).toFixed(2); };
      let dark = 0; for (let i = 0; i < n.length; i += 4) if (n[i] + n[i + 1] + n[i + 2] < 200) dark++;
      return { there: differ(a, n), square: differ(q, n), lines: +((400 * dark) / n.length).toFixed(1) };
    }, [[there, square, alone], clip]);
    check(`no hole in the 3D picture for the read-out over it (${off.there}% of that part changed; square-on, in this browser, ${off.square}%)`, off.there < 1 && off.lines > 3, JSON.stringify({ ...off, clip, turned }));
  }
  // On a wide screen it's beside the board: the picture where it always is.
  const moved = () => page.evaluate(() => { const v = window.__EC_TEST_THREE__().camera.view; return !!(v && v.enabled); });
  const down = await moved();
  await page.setViewportSize({ width: 1366, height: 768 });
  const wide = await poll(async () => !(await moved()), 4000);
  await page.setViewportSize({ width: 393, height: 860 });
  const again = await poll(moved, 4000);
  check("...only where the read-out's over the board: not on a wide screen, and again on the phone", down && !!wide && !!again, JSON.stringify({ down, wide, again }));
  await camera(0, 0);
  const plain = await resting("no");
  check("...and with no camera in the screen, where it was", plain.barTop === 10 && plain.y === 58, JSON.stringify(plain));
  await page.evaluate(() => window.__EC_TEST_NEW_GAME__());
  check("the next game: the board back in its place", !!(await poll(async () => !(await moved()), 5000)));
  check("no page errors", errs.length === 0, errs.slice(0, 4).join(" | "));
  await context.close();
}

// Five Opas a side (user: "So I assume if I chose 5 Opas, it'll have a 5
// thumbnails of Opas. Will that work? I guess you could always scroll just
// to see if there's like a bunch that didn't fit on the screen"; then
// "Pictures shouldn't wrap ... They all have to be in their own row. So if
// there's so many that the copies for a particular piece won't fit, then
// just move that whole section down to the next line. Keep in mind, this
// new menu style needs to work on regular slab phones, foldables, and
// desktop."): on two slab phones, a foldable's cover screen and its open
// one, a laptop and a desktop, every kind's pictures on one line, within
// its row and the list; the Opa's five and "×5"; where there are two
// columns, the Opas on a line of their own, across both; the last of them
// reached, scrolled to where they are.
if (on("opas")) {
  console.log("\nfive Opas a side: five pictures of the Opa, on one line, on every screen");
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await openLab(page, "destijl");
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const ps = window.__EC_TEST_PIECES__.map((p) => ({ ...p }));
    [0, 2, 6, 8].forEach((c, i) => {
      ps.push({ id: `dark-opa-${i + 2}`, type: "opa", owner: "dark", row: 3, col: c, w: 2, h: 2, z: 2 });
      ps.push({ id: `light-opa-${i + 2}`, type: "opa", owner: "light", row: 5, col: c, w: 2, h: 2, z: 2 });
    });
    window.__EC_TEST_SET_PIECES__(ps);
  });
  await page.waitForTimeout(400);
  await openDockPanel(page);
  await page.locator("button", { hasText: /Begin Game|Try a Demo Game/ }).first().click();
  await page.waitForTimeout(2500);
  if ((await page.locator('[data-testid="dock-panel"]').getAttribute("data-open")) === "true") { await page.mouse.click(195, 838); await page.waitForTimeout(600); }
  const bringUp = async () => {
    if (await page.evaluate(() => document.querySelector('[data-testid="lab-hud"]').dataset.compact === "open")) return;
    await page.tap('[data-testid="lab-hud"]', { position: { x: 8, y: 8 } });
    await page.waitForTimeout(1300);
  };
  const SCREENS = [
    ["a slab phone", 390, 844], ["a small slab phone", 360, 780], ["a foldable's cover screen", 344, 882],
    ["a foldable, open", 880, 914], ["a laptop", 1366, 768], ["a desktop", 1920, 1080],
  ];
  for (const [what, w, hgt] of SCREENS) {
    await page.setViewportSize({ width: w, height: hgt });
    await page.waitForTimeout(1200);
    await bringUp();
    if (!(await picturesIn(page))) { check(`${what} (${w}x${hgt}): the pieces' pictures drawn`, false); continue; }
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => {
      const u = document.querySelector('[data-testid="lab-rules-pieces"]'), ur = u.getBoundingClientRect();
      const rows = [...u.querySelectorAll(":scope > li")].map((li) => {
        const r = li.getBoundingClientRect(), imgs = [...li.querySelectorAll("img")].map((i) => i.getBoundingClientRect()), ct = li.querySelector(".ct");
        return { t: li.dataset.type, wide: li.dataset.wide, top: r.top, bottom: r.bottom, left: r.left, right: r.right, lines: new Set(imgs.map((x) => Math.round(x.top))).size, n: imgs.length,
          inRow: imgs.every((x) => x.right <= r.right + 1 && x.left >= r.left - 1), overlap: imgs.some((x, i) => i && x.left < imgs[i - 1].right - 1),
          ctShown: !!ct && !ct.classList.contains("lab-sr"), ctText: ct ? ct.textContent : "", ctRight: ct ? ct.getBoundingClientRect().right : 0 };
      });
      return { cols: getComputedStyle(u).gridTemplateColumns.split(" ").filter(Boolean).length, ul: { left: ur.left, right: ur.right, width: ur.width }, rows };
    });
    const opa = m.rows.find((r) => r.t === "opa"), others = m.rows.filter((r) => r.t !== "opa");
    const oneLine = m.rows.every((r) => r.lines <= 1), inside = m.rows.every((r) => r.inRow && r.right <= m.ul.right + 1 && r.ctRight <= m.ul.right + 1);
    const ownLine = m.cols === 1 || (opa.wide === "true" && others.every((r) => r.bottom <= opa.top + 1 || r.top >= opa.bottom - 1) && opa.right - opa.left > m.ul.width * 0.95);
    check(`${what} (${w}x${hgt}, ${m.cols} column${m.cols > 1 ? "s" : ""}): five Opa pictures and "×5", every kind's on one line, inside its row and the list${opa.overlap ? ", the Opas overlapping to fit" : ""}`,
      opa.n === 5 && opa.ctShown && /×5/.test(opa.ctText) && others.every((r) => r.n === 1) && oneLine && inside, JSON.stringify(m.rows.map((r) => [r.t, r.n, r.lines, r.inRow, r.wide, Math.round(r.right), Math.round(r.ctRight)])) + ` list right ${Math.round(m.ul.right)}`);
    if (m.cols > 1) check(`...two columns: the Opas on a line of their own, across both`, ownLine, JSON.stringify({ opa, ul: m.ul }));
    // The last of them reached: the list (a phone's) or the read-out (a
    // computer's) scrolled to its foot, the picture inside it, on the screen.
    const reach = await page.evaluate(() => {
      const hud = document.querySelector('[data-testid="lab-hud"]'), list = hud.querySelector(".lab-rules-list");
      const box = list && list.scrollHeight > list.clientHeight + 1 ? list : hud;
      box.scrollTop = box.scrollHeight;
      const br = box.getBoundingClientRect(), imgs = [...hud.querySelectorAll('li[data-type="opa"] img')], last = imgs[imgs.length - 1].getBoundingClientRect();
      const out = { inside: last.bottom <= br.bottom + 1 && last.top >= br.top - 1, onScreen: last.bottom <= innerHeight + 1 && last.right <= innerWidth + 1, sideways: document.scrollingElement.scrollWidth > innerWidth + 1 || (list && list.scrollWidth > list.clientWidth + 1) };
      box.scrollTop = 0;
      return out;
    });
    check(`...the last of them reached, scrolled to it, on the screen, nothing off the side`, reach.inside && reach.onScreen && !reach.sideways, JSON.stringify(reach));
  }
  check("no page errors", errs.length === 0, errs.slice(0, 4).join(" | "));
  await context.close();
}

// ------------------------------------------------- Elementarism, deleted
if (on("oldlink")) {
  // (User: "Completely remove the Elementarism theme. Delete it." A link
  // to it, or the choice saved from before, opens the first direction.)
  console.log("[an old link to Elementarism]");
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.addInitScript(() => { window.__EC_TEST_HOOKS__ = true; try { localStorage.setItem("el-cabeza:lab-theme", "elementarism"); } catch (e) { /* none */ } });
  await page.goto("file:///home/user/el-cabeza-project/dist/el-cabeza-lab.html?theme=elementarism");
  const up = await poll(() => page.evaluate(() => !!window.__LAB__ && !!document.querySelector('[data-testid="lab-hud"]')), 15000);
  check("?theme=elementarism (and it saved as the last choice) opens Swiss", !!up && (await labId(page)) === "swiss", up ? await labId(page) : "no Lab");
  check("...and it's nowhere among the directions", !(await page.evaluate(() => window.__LAB__.ids.includes("elementarism"))));
  check("no page errors", errs.length === 0, errs.slice(0, 4).join(" | "));
  await context.close();
}

// The read-out on a Chromebook's screen, brought up in play (user, a
// screenshot of the Monolith's: "On desktop / Chromebook / large screen,
// this text is too small & difficult to read. Also, the rules should be on
// top and the movement listing beneath. This should be consistent across
// all similar menu types (I'm thinking only just Lab worlds)."): in every
// direction the rules above the moves, their words a quarter larger (13px
// to about 16 on the screen), the read-out within the screen, scrolling to
// the moves where it must.
if (on("readout")) {
  console.log("\nthe read-out on a Chromebook's screen: the rules above the moves, larger, on the screen");
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.addInitScript(() => { window.__EC_LAWS__ = { threeActions: true, slide: true, shoving: true, punto: true }; try { localStorage.setItem("el-cabeza:piece-guide", "0"); } catch (e) { /* none */ } });
  await openLab(page, "swiss");
  await page.evaluate((ps) => window.__EC_TEST_SET_PIECES__(ps), [
    { id: "dark-cabeza", type: "cabeza", owner: "dark", row: 0, col: 4, w: 1, h: 1, z: 1 }, { id: "dark-turrito", type: "turrito", owner: "dark", row: 1, col: 1, w: 1, h: 1, z: 1 },
    { id: "light-cabeza", type: "cabeza", owner: "light", row: 9, col: 5, w: 1, h: 1, z: 1 }, { id: "light-turrito", type: "turrito", owner: "light", row: 8, col: 8, w: 1, h: 1, z: 1 },
  ]);
  await page.waitForTimeout(400);
  await openDockPanel(page);
  await page.locator("button", { hasText: /Begin Game|Try a Demo Game/ }).first().click();
  await page.mouse.move(700, 700);
  await page.waitForTimeout(2200);
  // A few turns, so there are moves to list: each side's Turrito, three rolls a turn.
  const plan = { dark: ["S", "E", "S", "E", "S", "E"], light: ["N", "W", "N", "W", "N", "W"] }, at = { dark: 0, light: 0 };
  for (let t = 0; t < 9; t++) {
    const side = await page.evaluate(() => window.__EC_TEST_TO_MOVE__());
    const id = `${side}-turrito`, before = await pieceOf(page, id);
    await page.evaluate(([i, d]) => window.__EC_TEST_MOVE__(i, d), [id, plan[side][at[side]++]]);
    await landed(page, id, before);
    await page.waitForTimeout(300);
  }
  const ids = await page.evaluate(() => window.__LAB__.ids);
  const order = [], small = [], off = [], unreached = [], nopics = [], miscount = [], wrongSide = [], unread = [], shown = [];
  for (const id of ids) {
    if ((await labId(page)) !== id) { await page.evaluate((x) => window.__LAB__.switchTo(x), id); await waitSwitched(page, id); await page.waitForTimeout(800); }
    await page.mouse.move(700, 700);
    await page.waitForTimeout(300);
    const hb = await page.locator('[data-testid="lab-hud"]').boundingBox();
    await page.mouse.move(hb.x + 20, hb.y + 20);
    await poll(() => page.evaluate(() => document.querySelector('[data-testid="lab-hud"]').dataset.compact === "open"), 5000);
    await page.waitForTimeout(1100); // (its glide up to full size)
    const m = await page.evaluate(() => {
      const hud = document.querySelector('[data-testid="lab-hud"]'), rules = hud.querySelector(".lab-rules"), log = hud.querySelector(".lab-log");
      if (!rules || !log) return null;
      const law = rules.querySelector("li button"), mv = log.querySelector("li");
      // (On the screen: its font size times its zoom.)
      const px = (e) => parseFloat(getComputedStyle(e).fontSize) * (parseFloat(getComputedStyle(e.closest(".lab-rules, .lab-log")).zoom) || 1);
      const hr = hud.getBoundingClientRect();
      return { above: rules.getBoundingClientRect().bottom <= log.getBoundingClientRect().top + 1, law: law ? +px(law).toFixed(1) : 0, move: +px(mv).toFixed(1), hudBottom: Math.round(hr.bottom), h: innerHeight };
    });
    if (!m) { order.push(`${id}: no rules or no moves`); continue; }
    if (!m.above) order.push(id);
    if (m.law < 15.5 || m.move < 13.5) small.push(`${id} ${m.law}/${m.move}`);
    if (m.hudBottom > m.h) off.push(`${id} ${m.hudBottom}`);
    // Scrolled to its foot by the wheel, turned over the rules (the list
    // there kept it from the read-out: nothing moved), the last move
    // inside it.
    // (Turned again if nothing came of it, as anyone would: on a machine that
    // draws a frame or two a second the read-out may not be drawn there yet,
    // and the wheel's the board's, under it; CI 53010600460, two of the nine.
    // Not the scroll itself that's slow: under a second at an eighth the speed.)
    let seen = false;
    for (let turn = 0; turn < 4 && !seen; turn++) {
      // (Not there for a moment while the read-out's drawn anew: CI 53274507173.)
      const list = await poll(() => page.evaluate(() => { const r = document.querySelector(".lab-rules-list")?.getBoundingClientRect(); return r ? [r.left + r.width / 2, Math.min(innerHeight - 40, r.top + 30)] : null; }), 8000);
      if (!list) continue;
      await page.mouse.move(list[0], list[1], { steps: 2 });
      await page.mouse.wheel(0, 3000);
      seen = !!(await poll(() => page.evaluate(() => {
        const hud = document.querySelector('[data-testid="lab-hud"]');
        const hr = hud?.getBoundingClientRect(), lr = hud?.querySelector(".lab-log li:last-child")?.getBoundingClientRect();
        return !!hr && !!lr && lr.bottom <= hr.bottom + 1 && lr.top >= hr.top - 1 && hr.bottom <= innerHeight;
      }), 4000));
    }
    if (!seen) unreached.push(id);
    await page.evaluate(() => { document.querySelector('[data-testid="lab-hud"]').scrollTop = 0; });
    // The pieces' pictures (user: "Let's just go with option 3"): one for
    // each piece on the board, Cabeza and Turrito here; none of the
    // standard Flaco, Chato and Opa, so each of theirs faint. In the side
    // whose pieces read on this direction's page, and reading there.
    if (!(await picturesIn(page))) { nopics.push(id); continue; }
    const pr = await pieceRows(page, "turrito");
    const spec = LAB_SPECS.find((x) => x.id === id), bg = lumOfHex(spec.colors.bgPrimary);
    const want = ratio(lumOfHex(spec.pieces.dark.color.toString(16).padStart(6, "0")), bg) > ratio(lumOfHex(spec.pieces.light.color.toString(16).padStart(6, "0")), bg) ? "dark" : "light";
    const expect = { cabeza: [1, 1, 0], turrito: [1, 1, 0], flaco: [0, 1, 1], chato: [0, 1, 1], opa: [0, 1, 1] };
    const bad = pr.rows.filter((r) => !expect[r.t] || expect[r.t][0] !== r.n || expect[r.t][1] !== r.imgs || expect[r.t][2] !== r.faint);
    if (bad.length || pr.rows.length !== 5) miscount.push(`${id} ${JSON.stringify(pr.rows)}`);
    if (pr.side !== want) wrongSide.push(`${id} ${pr.side}, not ${want}`);
    const k = ratio(pr.lum, bg);
    if (pr.cover < 0.08 || k < 1.8) unread.push(`${id} ${Math.round(pr.cover * 100)}% piece, contrast ${k.toFixed(2)}`);
    shown.push(`${id} ${k.toFixed(1)}`);
  }
  check(`in all ${ids.length}, the rules above the moves`, order.length === 0, order.join(", "));
  check("...their words larger on the screen (a law about 16px, a move at least 13.5)", small.length === 0, small.join("; "));
  check("...the read-out, brought up, within the screen", off.length === 0, off.join("; "));
  check("...and the last move reached, the wheel turned over the rules where it must scroll", unreached.length === 0, unreached.join(", "));
  check(`...the pieces' pictures drawn in all ${ids.length}`, nopics.length === 0, nopics.join(", "));
  check("...one for each piece on the board, a faint one for a kind with none", miscount.length === 0, miscount.join("; "));
  check("...in the side whose pieces read on the page", wrongSide.length === 0, wrongSide.join("; "));
  check(`...and reading there, against the page (${shown.join(", ")})`, unread.length === 0, unread.join("; "));
  check("no page errors", errs.length === 0, errs.slice(0, 4).join(" | "));
  await context.close();
}

// The switch card on a phone (user, a phone screenshot of the Monolith's,
// its description one line running off both sides: "The description needs
// to wrap ... all the ones in the lab need to be checked for this"): every
// direction's number, name and description on the screen, 8px clear of its
// edges, the long ones wrapped; in Spanish too, translated (the tables know
// the whole line; the card shows its first half, which was left English).
/* The rules' foot, a game begun from the setup sheet with every rule on:
   Change rules and Save as preset are under all of them. On a laptop the
   wheel turned over the rules moved nothing, and a corner button lay over
   Save's middle; on a phone on its side they were off the screen's foot
   where the numbers are tall. (Two directions each: a switch is slow to
   draw here. All nine were looked at by hand, 2026-12-27.) */
if (on("foot")) {
  console.log("\nthe read-out's rules to their foot: a laptop's wheel, and a finger on a phone on its side");
  const foot = async (what, viewport, touch, ids) => {
    const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch });
    const page = await context.newPage(), cdp = await context.newCDPSession(page);
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    await page.addInitScript(() => { try { localStorage.setItem("el-cabeza:story", JSON.stringify({ owned: true, storeGone: true, ended: true })); localStorage.setItem("el-cabeza:check-alert", "0"); localStorage.setItem("el-cabeza:singularity-seen", "1"); } catch (e) { /* none */ } });
    await openLab(page, ids[0]);
    const n = (t) => page.locator(`[data-testid="${t}"]`).count();
    const press = async (t) => { const l = page.locator(`[data-testid="${t}"]`).first(); await l.scrollIntoViewIfNeeded(); await (touch ? l.tap() : l.click()); };
    await poll(async () => (await n("gate-sheet")) > 0 || (await n("gate-nova")) > 0, 30000);
    if (!(await n("gate-sheet"))) { await press("gate-nova"); await poll(async () => (await n("gate-sheet")) > 0); }
    await press("gate-all-laws");
    await press("gate-play");
    await poll(() => page.evaluate(() => window.__EC_TEST_ARMED__ === true), 20000);
    const is = (c) => poll(() => page.evaluate((c) => { const h = document.querySelector('[data-testid="lab-hud"]'); return h.dataset.compact === c && !h.getAnimations().some((a) => a instanceof CSSTransition); }, c), 5000);
    const box = () => page.locator('[data-testid="lab-hud"]').boundingBox();
    const bring = async (c) => { const b = await box(); if (touch) await page.touchscreen.tap(b.x + 10, b.y + 10); else if (c === "open") await page.mouse.move(b.x + 14, b.y + 14, { steps: 3 }); else await page.mouse.move(viewport.width - 200, viewport.height - 100, { steps: 3 }); return is(c); };
    const further = async () => {
      const b = await box(), x = b.x + 130; let y = Math.min(viewport.height, b.y + b.height) - 60;
      if (!touch) { await page.mouse.move(x, y, { steps: 2 }); await page.mouse.wheel(0, 90); await page.waitForTimeout(200); return; }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      for (let i = 0; i < 9; i++) { y -= 24; await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] }); await page.waitForTimeout(16); }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.waitForTimeout(200);
    };
    await is("small");
    const shut = [], stuck = [], took = [], cut = [];
    for (const id of ids) {
      if ((await labId(page)) !== id) { await page.evaluate((x) => window.__LAB__.switchTo(x), id); await waitSwitched(page, id); await is("small"); }
      if (!(await bring("open"))) { shut.push(id); continue; }
      let k = 0;
      for (; k < 14 && !(await linksFree(page)); k++) await further();
      if (!(await linksFree(page))) stuck.push(id);
      took.push(k);
      // (Scrolling as one, it cuts off at its side what's wider than itself: the rules were, in the two narrow directions.)
      if (await page.evaluate(() => { const h = document.querySelector('[data-testid="lab-hud"]'), R = h.getBoundingClientRect().right + 1; return [...h.querySelectorAll(".lab-rules, .lab-rules .sum, .lab-rules li")].some((e) => e.getBoundingClientRect().right > R); })) cut.push(id);
      await bring("small");
    }
    check(`${what}: brought up (${ids.join(", ")})`, shut.length === 0, shut.join(", "));
    check("...none of its rules cut off at its side", cut.length === 0, cut.join(", "));
    check(`...Change rules and Save as preset reached (after ${took.join(", ")}), no corner button over them`, stuck.length === 0 && took.length === ids.length && took.some((k) => k > 0), stuck.join(", "));
    check("no page errors", errs.length === 0, errs.slice(0, 4).join(" | "));
    await context.close();
  };
  await Promise.all([foot("a laptop, the wheel", { width: 1366, height: 768 }, false, ["swiss", "destijl"]), foot("a phone on its side, a finger", { width: 860, height: 393 }, true, ["newTypography", "minimalMono"])]);
}

for (const lang of on("card") ? ["", "es"] : []) {
  console.log(`\nthe switch card on a phone${lang ? ", in Spanish" : ""}: every direction's on the screen`);
  const context = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.addInitScript(() => { window.__EC_TEST_HOOKS__ = true; });
  await page.goto(`file:///home/user/el-cabeza-project/dist/el-cabeza-lab.html?theme=swiss${lang ? `&lang=${lang}` : ""}`);
  await poll(() => page.evaluate(() => !!window.__LAB__), 20000);
  await page.waitForTimeout(1200);
  // (Still while it's measured: the card's own animations off.)
  await page.addStyleTag({ content: ".lab-curtain, .lab-curtain * { animation: none !important; }" });
  const ids = await page.evaluate(() => window.__LAB__.ids);
  const off = [], wrapped = [], english = [];
  for (const id of [...ids.slice(1), ids[0]]) {
    await poll(() => page.evaluate(() => !window.__LAB__.busy()), 20000);
    await page.evaluate((x) => window.__LAB__.switchTo(x), id);
    const m = await poll(() => page.evaluate(() => {
      const n = document.querySelector('[data-testid="lab-curtain"] .lab-cur-name');
      if (!n) return null;
      // The words themselves, line by line (not their boxes).
      const ext = (e) => { const rg = document.createRange(); rg.selectNodeContents(e); const qs = [...rg.getClientRects()]; return { l: Math.min(...qs.map((q) => q.left)), r: Math.max(...qs.map((q) => q.right)), lines: new Set(qs.map((q) => Math.round(q.top))).size }; };
      return { title: ext(n.querySelector("b")), desc: ext(n.querySelector("small")), text: n.querySelector("small").textContent, w: innerWidth };
    }), 10000, 30);
    if (!m) { off.push(`${id}: no card`); continue; }
    for (const [what, x] of [["name", m.title], ["description", m.desc]]) if (x.l < 8 || x.r > m.w - 8) off.push(`${id} ${what} ${Math.round(x.l)}..${Math.round(x.r)}`);
    if (m.desc.lines > 1) wrapped.push(id);
    if (lang && /^(The board|Matte polymer|Raw board|Parchment|Anodised|Flat painted|Pure matte)/.test(m.text)) english.push(`${id}: ${m.text}`);
  }
  check(`every direction's name and description on the screen, 8px clear (${ids.length})`, off.length === 0, off.join("; "));
  check(`...the long descriptions wrapped (${wrapped.join(", ")})`, wrapped.includes("monolith") && wrapped.length >= 3, wrapped.join(", "));
  if (lang) check("...every description in Spanish", english.length === 0, english.join("; "));
  check("no page errors", errs.length === 0, errs.slice(0, 4).join(" | "));
  await context.close();
}

await browser.close();
console.log(failures ? `\n${failures} lab check(s) failed` : "\nall lab checks passed");
process.exit(failures ? 1 : 0);
