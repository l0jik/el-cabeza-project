/* Ciudad: the game in the city of the glass towers and cranes, at the
   time of day the player picks (user: "implement city as it currently is.
   Maybe just have a toggle switch to switch between the different times
   of day ... they can basically play in that city and change the time of
   day that they're playing").

   - The time switch: a street sign at the top right naming the hour
     (Morning to start); a tap opens the five times, a pick eases the city
     into it; Escape or a tap outside puts the list away.
   - The hour kept: picked once, there again after a reload; ?time= in the
     address goes straight to one.
   - 10 PM is night: the night all the way up, the lamps lit, the picture
     darker overall and with warm lit windows in it; a day hour after puts
     them out again.
   - The free blocks: lots laid out; two cranes on the free squares
     farthest from the pieces, each its own height; a steel frame going up.
   - A building onto a lot's block takes it, and the lot goes on
     elsewhere (user: "that same piece that gets run over needs to
     reappear somewhere else on the map"): a crane's to the free block
     farthest from the pieces, the other crane still standing; a park to a
     free block a square clear of them, its trees with it; as many lots as
     before, grown up on their new blocks.
   - The move markers by the hour (user: "Do the yellow & black
     construction tape with the orange cones ... Night can have it's
     normal move markers... Only day time needs the construction tape"):
     a piece picked up by day, its moves taped off; at 10 PM the parking
     bays. Cones only round a crush (user: "the orange cones should only
     be on any red and white stripe indicator"): orange, one a corner.
   - The night's lights fainter the farther off (user: "City lights at
     night should be dimmer the farther from the user's perspective they
     are"): the windows', the lamps' and the cars' shaders fade with the
     distance, from the camera's own distance out.
   - The traffic and the people there.
   - Nothing thrown.

   node tests/e2e-ciudad.mjs */
import { chromium } from "playwright";
import { openDockPanel } from "./dock-helpers.mjs";

const URL_ = "file:///home/user/el-cabeza-project/dist/el-cabeza-ciudad.html";
let fails = 0;
const check = (name, ok, extra = "") => { console.log(`  ${ok ? "ok  " : "FAIL"} ${name}${!ok && extra ? "  " + extra : ""}`); if (!ok) fails++; };
const poll = async (fn, ms = 8000, step = 150) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) return null; await new Promise((r) => setTimeout(r, step)); } };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--allow-file-access-from-files", "--enable-unsafe-swiftshader", "--use-gl=swiftshader"] });
const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 } });
await ctx.addInitScript(() => { window.__EC_TEST_HOOKS__ = true; });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
const T = (fn, a) => page.evaluate(fn, a);
async function load(q = "") {
  await page.goto(URL_ + q);
  await poll(() => T(() => !!window.__EC_TEST_CAM__ && !!window.__CIUDAD__), 30000, 250);
  await page.waitForTimeout(800);
}
async function begin() {
  await openDockPanel(page);
  await page.locator("button", { hasText: /Begin Game/ }).first().click();
  return !!(await poll(() => T(() => window.__EC_TEST_ARMED__ === true), 15000, 250));
}
// The picture's light: its mean luminance, and how many of its pixels are a lit window's warm light.
const light = () => T(() => {
  const t = window.__EC_TEST_THREE__(), r = t.renderer, gl = r.getContext();
  r.render(t.scene, t.camera);
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let sum = 0, warm = 0, n = 0;
  for (let i = 0; i < px.length; i += 4 * 7) { const R = px[i], G = px[i + 1], B = px[i + 2]; sum += 0.3 * R + 0.59 * G + 0.11 * B; n++; if (R > 170 && G > 120 && R > B + 50) warm++; }
  return { mean: sum / n, warm: warm / n };
});

// a fresh player: no hour kept
await load();
await T(() => { try { localStorage.removeItem("elcabeza.ciudad.time"); } catch (e) { /* */ } });
await load();

console.log("The time switch");
{
  const chip = page.locator('[data-testid="ciudad-time-chip"]');
  check("the sign is there, on Morning", (await chip.count()) === 1 && (await page.locator('[data-testid="ciudad-time"]').getAttribute("data-time")) === "morning");
  check("it names the hour", /morning/i.test((await chip.getAttribute("aria-label")) || ""));
  check("a game begun", await begin());
  await chip.click();
  const opts = page.locator('[data-testid^="ciudad-time-"][role="radio"]');
  check("five times to pick from", (await opts.count()) === 5);
  check("Morning ticked", (await page.locator('[data-testid="ciudad-time-morning"]').getAttribute("aria-checked")) === "true");
  await page.keyboard.press("Escape");
  check("Escape puts the list away", !!(await poll(async () => (await opts.count()) === 0, 2000)));
  await chip.click();
  await page.mouse.click(550, 380);
  check("a tap outside puts it away", !!(await poll(async () => (await opts.count()) === 0, 2000)));
  const day = await light();
  // (the night as each frame draws it, noted by the city itself: on the
  // software renderer a frame takes half a second, the change is drawn in
  // three or four, and a timer's samples between such frames are starved)
  await T(() => { window.__CIUDAD_TRACE__ = []; });
  await chip.click();
  await page.locator('[data-testid="ciudad-time-night"]').click();
  check("10 PM picked", (await page.locator('[data-testid="ciudad-time"]').getAttribute("data-time")) === "night");
  check("the dial stays, to watch the hands go round", (await opts.count()) === 5);
  const done = await poll(() => T(() => { const s = window.__CIUDAD__.now(); return s.night === 1 && s; }), 6000);
  check("night all the way up", !!done && done.exposure === 1.2, JSON.stringify(done));
  const hands = await poll(() => T(() => { const t = (s) => (document.querySelector(s) || { getAttribute: () => "" }).getAttribute("transform") || ""; const a = t(".ciu-time .clock .face .hh"), c = t('[data-testid="ciudad-time-chip"] .face .hh'); return /rotate\(300\.00 /.test(a) && /rotate\(300\.00 /.test(c) && [a, c]; }), 3000);
  check("...the hands gone round to ten, on the dial and the sign", !!hands, JSON.stringify(hands));
  await page.keyboard.press("Escape");
  check("...and Escape puts the dial away", !!(await poll(async () => (await opts.count()) === 0, 2000)));
  const nights = await T(() => { const n = window.__CIUDAD_TRACE__; window.__CIUDAD_TRACE__ = null; return n; });
  check("the city eased into it (a frame drawn with the night part way up)", nights.some((v) => v > 0.05 && v < 0.95), JSON.stringify(nights.filter((v, i, a) => i === 0 || v !== a[i - 1]).slice(0, 12)));
  check("the lamps lit", await T(() => { const o = window.__EC_TEST_THREE__().scene.getObjectByName("ciudad-lamp-heads"); return !!o && o.visible && o.material.opacity > 0.9; }));
  await page.waitForTimeout(400);
  const night = await light();
  check("the picture darker by night", night.mean < day.mean * 0.6, `day ${day.mean.toFixed(1)} night ${night.mean.toFixed(1)}`);
  check("lit windows and lamps in it (a lamp's warm light)", night.warm > 0.003, `night ${night.warm.toFixed(4)}`);
  await chip.click();
  await page.locator('[data-testid="ciudad-time-afternoon"]').click();
  const back = await poll(() => T(() => { const s = window.__CIUDAD__.now(); return s.night === 0 && !window.__CIUDAD_TIME__.get().changing && s; }), 6000);
  check("Afternoon: the night gone again", !!back);
  await page.keyboard.press("Escape");
  check("the lamps out", await T(() => !window.__EC_TEST_THREE__().scene.getObjectByName("ciudad-lamp-heads").visible));
}

console.log("The night's lights, fainter the farther off");
{
  const far = await T(() => {
    const t = window.__EC_TEST_THREE__(), keys = (t.renderer.info.programs || []).map((p) => p.cacheKey || "").join(" ");
    return { viewR: window.__CIUDAD__.viewR(), cam: t.camera.position.length(), glow: /\|far-e/.test(keys), alpha: /\|far-a/.test(keys) };
  });
  check("the fade starts at the camera's own distance from the board", Math.abs(far.viewR - far.cam) < 0.5, JSON.stringify(far));
  check("...the windows and the lamps' pools fade with it (their shaders)", far.glow, JSON.stringify(far));
  check("...the lamp heads and the cars' lamps too", far.alpha, JSON.stringify(far));
}

console.log("The windows steady as the board turns, at 10 PM");
{
  // (User's video of the city at 10 PM: "when you rotate the board, the
  // lights in the windows flicker". Turned a third of a pixel a frame, a
  // steady picture slides; a window lit or dark by where each pixel's
  // middle fell blinked: a jump one way, then straight back. Before the
  // fix about 1.4% of the picture blinked so; a still board's own life,
  // the cars and the cranes, about 0.05%.)
  await T(() => window.__CIUDAD_TIME__.set("night", true));
  check("night", !!(await poll(() => T(() => window.__CIUDAD__.now().night === 1), 6000)));
  await page.waitForTimeout(800);
  const frame = () => T(() => {
    const t = window.__EC_TEST_THREE__(), r = t.renderer, gl = r.getContext();
    r.render(t.scene, t.camera);
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const L = new Float32Array(w * h);
    for (let i = 0, j = 0; i < px.length; i += 4, j++) L[j] = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    const [a, b] = [window.__blinkA, window.__blinkB];
    let blinks = 0;
    if (a && b) for (let j = 0; j < L.length; j++) { const d = L[j] - b[j], d0 = b[j] - a[j]; if (Math.abs(d) > 40 && Math.abs(d0) > 40 && Math.sign(d) !== Math.sign(d0)) blinks++; }
    window.__blinkA = b; window.__blinkB = L;
    return a && b ? blinks / L.length : null;
  });
  const rates = [];
  for (let k = 0; k < 6; k++) {
    if (k) await T(() => { const c = window.__EC_TEST_CAM__(); window.__EC_TEST_CAM__({ theta: c.theta + 0.0003, snap: true }); });
    await page.waitForTimeout(500);
    const r = await frame();
    if (r != null) rates.push(r);
  }
  const mean = rates.reduce((x, y) => x + y, 0) / Math.max(1, rates.length);
  check(`the windows don't blink as it turns (${(100 * mean).toFixed(3)}% of the picture)`, rates.length >= 3 && mean < 0.004, JSON.stringify(rates));
  await T(() => { window.__blinkA = window.__blinkB = null; window.__CIUDAD_TIME__.set("afternoon", true); });
  check("Afternoon again", !!(await poll(() => T(() => window.__CIUDAD__.now().night === 0 && !window.__CIUDAD_TIME__.get().changing), 6000)));
}

console.log("The city going to bed as the game goes on, at 10 PM");
{
  // (User: "At 10 p.m. in the city, the longer you play, every minute of
  // gameplay, another 1% of the lights should be turned off in the
  // buildings.")
  await T(() => window.__CIUDAD_TIME__.set("night", true));
  check("night", !!(await poll(() => T(() => window.__CIUDAD__.now().night === 1), 6000)));
  const p0 = await T(() => window.__CIUDAD__.played());
  await page.waitForTimeout(3000);
  const p1 = await T(() => window.__CIUDAD__.played());
  check(`the game's minutes counted as it's played (${(60 * (p1 - p0)).toFixed(1)} s of 3)`, p1 - p0 > 0.5 / 60 && p1 - p0 < 4 / 60, JSON.stringify({ p0, p1 }));
  const out = await T(() => window.__CIUDAD__.out());
  // (1% a minute at first; then the user: "double it ... now it's 2%")
  check(`2% of the lights out a minute (${out.toFixed(5)} after ${p1.toFixed(3)} min)`, Math.abs(out - p1 * 0.02) < 0.001);
  await T(() => window.__CIUDAD__.played(0));
  await page.waitForTimeout(800);
  const w0 = await light();
  await T(() => window.__CIUDAD__.played(30));
  await page.waitForTimeout(800);
  const w60 = await light();
  check(`half an hour in, 60% of them out: the city's warm light well down (${(100 * w0.warm).toFixed(3)}% to ${(100 * w60.warm).toFixed(3)}%)`, (await T(() => window.__CIUDAD__.out())) > 0.59 && w60.warm < w0.warm * 0.8, JSON.stringify({ w0, w60 }));
  // (User: "Do not go fully dark at 100 minutes.": four in five out at
  // most, from 40 minutes on.)
  const outs = [];
  for (const m of [40, 100, 300]) { await T((m) => window.__CIUDAD__.played(m), m); await page.waitForTimeout(400); outs.push(await T(() => window.__CIUDAD__.out())); }
  check(`never fully dark: 80% out at 40 minutes, and no more at 100 or 300 (${outs.map((o) => o.toFixed(2)).join(", ")})`, outs.every((o) => Math.abs(o - 0.8) < 1e-6));
  const w100 = await light();
  check(`...100 minutes in, the city's windows still lit here and there (${(100 * w100.warm).toFixed(3)}% warm light, 0 minutes ${(100 * w0.warm).toFixed(3)}%)`, w100.warm > w0.warm * 0.2, JSON.stringify({ w0, w100 }));
  await T(() => { window.__CIUDAD__.played(0); window.__CIUDAD_TIME__.set("afternoon", true); });
  check("Afternoon again", !!(await poll(() => T(() => window.__CIUDAD__.now().night === 0 && !window.__CIUDAD_TIME__.get().changing), 6000)));
}

console.log("The move markers by the hour");
{
  const shown = () => T(() => { const s = window.__EC_TEST_THREE__().scene, v = (n) => { let on = false; s.traverse((o) => { if (o.name === n) { let p = o, vis = true; while (p) { vis = vis && p.visible; p = p.parent; } on = on || vis; } }); return on; }; return { day: v("ciudad-marker-day"), night: v("ciudad-marker-night") }; });
  let picked = null;
  for (const id of ["light-turrito", "dark-turrito", "light-flaco", "dark-flaco"]) {
    const pos = await T((who) => window.__EC_TEST_SCREEN_POS__(who), id);
    if (!pos) continue;
    await page.mouse.click(pos.x, pos.y);
    picked = await poll(async () => { const s = await shown(); return s.day || s.night ? s : null; }, 3000);
    if (picked) break;
  }
  check("by day, a piece picked up: its moves taped off, not the bays", !!picked && picked.day && !picked.night, JSON.stringify(picked));
  await T(() => window.__CIUDAD_TIME__.set("night", true));
  const n = await poll(async () => { const s = await shown(); return s.night && !s.day ? s : null; }, 4000);
  check("...at 10 PM, the parking bays", !!n, JSON.stringify(await shown()));
  await T(() => window.__CIUDAD_TIME__.set("afternoon", true));
  const d = await poll(async () => { const s = await shown(); return s.day && !s.night ? s : null; }, 4000);
  check("...by day again, the tape", !!d, JSON.stringify(await shown()));
  await page.keyboard.press("Escape");
}

console.log("The free blocks");
{
  const L = await T(() => window.__CIUDAD__.lots());
  const pieces = await T(() => window.__EC_TEST_PIECES__);
  check("lots laid out", L.lots.length >= 12, `${L.lots.length}`);
  check("two cranes", L.cranes.length === 2, JSON.stringify(L.cranes));
  const heights = L.lots.filter((l) => l.crane).map((l) => l.crane);
  check("each its own height", heights.length === 2 && Math.abs(heights[0] - heights[1]) > 0.3, JSON.stringify(heights));
  check("a steel frame going up", L.lots.some((l) => l.type === "frame"));
  // as far from the pieces as any free square (the nearest piece's square counts)
  const cells = []; for (const p of pieces) for (let r = p.row; r < p.row + p.h; r++) for (let c = p.col; c < p.col + p.w; c++) cells.push([r, c]);
  const dist = (r, c) => Math.min(...cells.map(([a, b]) => Math.hypot(a - r, b - c)));
  const taken = new Set(cells.map((q) => q.join(",")));
  let farthest = 0; for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) if (!taken.has(`${r},${c}`)) farthest = Math.max(farthest, dist(r, c));
  check("the first crane on a square as far from the pieces as any", Math.abs(dist(...L.cranes[0]) - farthest) < 1e-6, `${dist(...L.cranes[0])} vs ${farthest}`);
  check("the cranes apart", Math.hypot(L.cranes[0][0] - L.cranes[1][0], L.cranes[0][1] - L.cranes[1][1]) >= 4);
  // a building onto the first crane's square: the crane goes on, as far
  // from the pieces as any free block, the other standing
  const [r, c] = L.cranes[0], craneH = L.lots.find((l) => l.row === r && l.col === c).crane;
  await T(([r, c]) => window.__EC_TEST_SET_PIECES__(window.__EC_TEST_PIECES__.map((p) => (p.id === "dark-turrito" ? { ...p, row: r, col: c } : p))), [r, c]);
  const after = await poll(() => T(([r, c]) => { const q = window.__CIUDAD__.lots(); return !q.lots.some((l) => l.row === r && l.col === c) && q; }, [r, c]), 4000);
  check("a building on a crane's square: the lot gone from under it", !!after);
  const moved = after && after.lots.find((l) => l.crane && l.moves === 1);
  check("...and the same crane on another block", !!moved && Math.abs(moved.crane - craneH) < 1e-6 && after.cranes.length === 2 && !(moved.row === r && moved.col === c), JSON.stringify(after && after.cranes));
  check("the other still standing", !!after && after.cranes.some(([a, b]) => a === L.cranes[1][0] && b === L.cranes[1][1]));
  check("as many lots as before", !!after && after.lots.length === L.lots.length, `${L.lots.length} -> ${after && after.lots.length}`);
  {
    const ps = await T(() => window.__EC_TEST_PIECES__);
    const cells2 = []; for (const p of ps) for (let y = p.row; y < p.row + p.h; y++) for (let x = p.col; x < p.col + p.w; x++) cells2.push([y, x]);
    const cov = new Set(cells2.map((q) => q.join(","))), lotsAt = new Set((after ? after.lots : []).filter((l) => l !== moved).map((l) => `${l.row},${l.col}`));
    const d2 = (y, x) => Math.min(...cells2.map(([a, b]) => Math.hypot(a - y, b - x)));
    let far = 0; for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) if (!cov.has(`${y},${x}`) && !lotsAt.has(`${y},${x}`)) far = Math.max(far, d2(y, x));
    check("...on a free block as far from the pieces as any", !!moved && !cov.has(`${moved.row},${moved.col}`) && Math.abs(d2(moved.row, moved.col) - far) < 1e-6, moved ? `${d2(moved.row, moved.col)} vs ${far}` : "");
  }
  check("...grown up there", !!(await poll(() => T(() => window.__CIUDAD__.lots().lots.every((l) => l.grown)), 6000)));
  // then onto a park: the same park, its trees with it, on a free block a
  // square clear of every piece
  const before = await T(() => window.__CIUDAD__.lots());
  const park = before.lots.find((l) => l.type === "park" && l.trees > 0 && l.moves === 0);
  check("a park to try", !!park);
  if (park) {
    await T(([r, c]) => window.__EC_TEST_SET_PIECES__(window.__EC_TEST_PIECES__.map((p) => (p.id === "dark-turrito" ? { ...p, row: r, col: c } : p))), [park.row, park.col]);
    const after2 = await poll(() => T(([r, c]) => { const q = window.__CIUDAD__.lots(); return !q.lots.some((l) => l.row === r && l.col === c) && q; }, [park.row, park.col]), 4000);
    const p2 = after2 && after2.lots.find((l) => l.type === "park" && l.moves === 1);
    check("a building on a park: the same park on another block, its trees with it", !!p2 && p2.trees === park.trees && after2.lots.length === before.lots.length, JSON.stringify(p2));
    const ps = await T(() => window.__EC_TEST_PIECES__);
    const cells3 = []; for (const p of ps) for (let y = p.row; y < p.row + p.h; y++) for (let x = p.col; x < p.col + p.w; x++) cells3.push([y, x]);
    const clear = p2 && Math.min(...cells3.map(([a, b]) => Math.max(Math.abs(a - p2.row), Math.abs(b - p2.col))));
    check("...a square clear of every piece", !!p2 && clear >= 2, `${clear}`);
    check("...grown up there", !!(await poll(() => T(() => window.__CIUDAD__.lots().lots.every((l) => l.grown)), 6000)));
  }
}

console.log("The streets alive");
{
  const life = await T(() => window.__CIUDAD__.life());
  check("cars and buses", life.cars > 50 && life.buses > 0, JSON.stringify(life));
  check("people", life.people > 50);
  check("cars on the board's own streets", life.boardCars > 5);
}

console.log("Cones only round a crush");
{
  // (user: "the orange cones should only be on any red and white stripe
  // indicator. The yellow and black do not need the cones anymore"): each
  // side's Turrito beside the other's Cabeza, the one to move picked up by
  // day; each marker's cones
  const P = (id, type, owner, row, col) => ({ id, type, owner, row, col, w: 1, h: 1, z: 1 });
  await T((l) => window.__EC_TEST_SET_PIECES__(l), [P("light-turrito", "turrito", "light", 4, 7), P("dark-cabeza", "cabeza", "dark", 4, 8), P("dark-turrito", "turrito", "dark", 6, 2), P("light-cabeza", "cabeza", "light", 6, 3)]);
  await page.waitForTimeout(600);
  const marks = () => T(() => {
    const out = [];
    window.__EC_TEST_THREE__().scene.traverse((o) => {
      const day = o.userData && o.userData.kind === "ghostLine" && o.getObjectByName("ciudad-marker-day");
      if (!day) return;
      let cones = 0, orange = true;
      day.traverse((m) => { if (m.isMesh && m.geometry.type === "ConeGeometry") { cones++; const c = m.material.color; orange = orange && c.g / c.r > 0.08; } });
      out.push({ crush: !!o.userData.isCrush, cones, orange });
    });
    return out;
  });
  let m = null;
  for (const id of ["light-turrito", "dark-turrito"]) {
    const pos = await T((who) => window.__EC_TEST_SCREEN_POS__(who), id);
    if (!pos) continue;
    await page.mouse.click(pos.x, pos.y);
    m = await poll(async () => { const l = await marks(); return l.some((x) => x.crush) && l.some((x) => !x.crush) ? l : null; }, 4000);
    if (m) break;
  }
  check("a crush and plain moves marked", !!m, JSON.stringify(await marks()));
  if (m) {
    check("the yellow and black tape: no cones", m.filter((x) => !x.crush).every((x) => x.cones === 0), JSON.stringify(m));
    check("the red and white: a cone on each corner, orange", m.filter((x) => x.crush).every((x) => x.cones === 4 && x.orange), JSON.stringify(m));
  }
  await page.keyboard.press("Escape");
}

console.log("The hour kept");
{
  await load();
  check("after a reload, still Afternoon", (await page.locator('[data-testid="ciudad-time"]').getAttribute("data-time")) === "afternoon");
  await load("?time=golden");
  check("?time=golden: Golden Hour", (await page.locator('[data-testid="ciudad-time"]').getAttribute("data-time")) === "golden" && /golden/i.test(await page.locator('[data-testid="ciudad-time-chip"]').innerText()));
  const L = await T(() => window.__CIUDAD__.lots());
  check("a new game's lots: two cranes again", L.cranes.length === 2);
}

console.log("Nothing thrown");
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));

await browser.close();
console.log(fails ? `\n${fails} failed` : "\nall passed");
process.exit(fails ? 1 : 0);
