/* Closed corners in play (user: "Add rules toggle switch for Cabeza pieces
   allowed / not allowed to move diagonally between pieces touching at
   their corners"). In the Lab (Neo-Brutalism), yellow's Cabeza on (6,4)
   with a piece south of it and a piece east of it: they touch at the
   corner a step south-east would cross.
   1. The rule on: the Cabeza chosen, no marker south-east, its other five
      ways marked. A tap on that square: nothing moves; the note, tagged
      Why not, says "Closed corner" and names the two pieces, its X on the
      square, the Cabeza still chosen. A tap outside puts the note away. A
      tap on an open diagonal's marker moves it. The corner menu lists
      the rule for this game.
   2. The rule off, the same board: a marker south-east, and the tap
      moves the Cabeza there, as it always did.
   3. Why not switched off: the tap says nothing, moves nothing, and the
      Cabeza stays chosen.
   4. In Spanish: the note in Spanish.
   5. Cromo, a game under the rule: the corner menu says "1 law" and its
      card lists Closed corners; the rules card's This game has it, and a
      press there goes to its MOVES tile.
     node tests/e2e-closed-corners.mjs */
import { chromium } from "playwright";
import { openDockPanel } from "./dock-helpers.mjs";

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--allow-file-access-from-files", "--enable-unsafe-swiftshader", "--use-gl=swiftshader"] });
let failures = 0;
const check = (l, c, d) => { if (!c) failures++; console.log(`  ${c ? "ok  " : "FAIL"} ${l}${!c && d !== undefined ? " — " + (typeof d === "string" ? d : JSON.stringify(d)) : ""}`); };
const P = (id, type, owner, row, col) => ({ id, type, owner, row, col, w: 1, h: 1, z: 1 });
const BOARD = [
  P("light-cabeza", "cabeza", "light", 6, 4),
  P("light-turrito", "turrito", "light", 7, 4),
  P("dark-turrito-2", "turrito", "dark", 6, 5),
  P("dark-cabeza", "cabeza", "dark", 1, 5),
  P("dark-turrito", "turrito", "dark", 0, 9),
];
const TARGET = [7, 5];

async function open({ laws = { closedCorners: true }, whyNot = null, lang = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addInitScript(({ laws, whyNot }) => {
    window.__EC_TEST_HOOKS__ = true;
    window.__EC_LAWS__ = laws;
    try {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("el-cabeza:lab-theme", "neoBrutalist");
      if (whyNot !== null) localStorage.setItem("el-cabeza:why-not", whyNot ? "1" : "0");
    } catch (e) { /* none */ }
  }, { laws, whyNot });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`file:///home/user/el-cabeza-project/dist/el-cabeza-lab.html?theme=neoBrutalist${lang ? `&lang=${lang}` : ""}`);
  await page.waitForTimeout(2500);
  await page.evaluate((ps) => window.__EC_TEST_SET_PIECES__(ps), BOARD);
  await page.waitForTimeout(400);
  await openDockPanel(page);
  await page.locator("button", { hasText: /Begin Game|Try a Demo Game|Empezar partida|Probar una partida/ }).first().click();
  await page.waitForTimeout(2500);
  // Pink opens: two steps of its far Turrito (its whole turn), and it's yellow's turn.
  for (const d of ["W", "W"]) { await page.evaluate((d) => window.__EC_TEST_MOVE__("dark-turrito", d), d); await page.waitForTimeout(1600); }
  // The camera over the Cabeza, looking well down, so every square round it shows.
  await page.evaluate(() => window.__EC_TEST_CAM__({ theta: 0.14, phi: 0.45, radius: 11, snap: true }));
  await page.waitForTimeout(400);
  await page.evaluate(([row, col]) => {
    const t = window.__EC_TEST_THREE__();
    const v = new t.camera.position.constructor(col * 1.056 - 5.28, 0, row * 1.056 - 5.28);
    t.boardGroup.localToWorld(v);
    window.__EC_TEST_CAM__({ target: [v.x, 0, v.z], snap: true });
  }, [6, 4]);
  await page.waitForTimeout(700);
  return { ctx, page, errs };
}
const click = async (page, at) => { await page.mouse.click(at.x, at.y); await page.waitForTimeout(600); };
const square = (page, [r, c]) => page.evaluate(([r, c]) => window.__EC_TEST_SQUARE_POS__(r, c), [r, c]);
const markers = (page) => page.evaluate(() => window.__EC_TEST_MARKERS__().map((m) => m.dir).sort().join(" "));
const pieceAt = (page, id) => page.evaluate((i) => { const p = window.__EC_TEST_PIECES__.find((q) => q.id === i); return p && [p.row, p.col]; }, id);
const note = (page) => page.evaluate(() => {
  const n = document.querySelector('[data-testid="why-not"]');
  const t = window.__EC_TEST_THREE__();
  if (!n) return { up: false, x: t.slideBlockGroup.visible };
  const v = t.slideBlockGroup.position.clone();
  t.boardGroup.localToWorld(v);
  v.project(t.camera);
  const c = t.renderer.domElement.getBoundingClientRect();
  return {
    up: true, code: n.dataset.code, x: t.slideBlockGroup.visible,
    tag: n.querySelector('[data-testid="why-not-tag"]').textContent,
    title: n.querySelector('[data-testid="why-not-title"]').textContent,
    body: n.querySelector('[data-testid="why-not-body"]').textContent,
    xAt: { x: c.left + ((v.x + 1) / 2) * c.width, y: c.top + ((1 - v.y) / 2) * c.height },
  };
});
const choose = async (page) => { await click(page, await page.evaluate(() => window.__EC_TEST_SCREEN_POS__("light-cabeza"))); };

// ---- 1. The rule on.
{
  const { ctx, page, errs } = await open();
  console.log("the rule on:");
  check("the game is played under Closed corners", (await page.evaluate(() => window.__EC_TEST_RULES__().laws.closedCorners)) === true);
  await choose(page);
  check("the Cabeza chosen: no marker south-east, its five open ways marked", (await markers(page)) === "N NE NW SW W", await markers(page));
  const at = await square(page, TARGET);
  await click(page, at);
  const n = await note(page);
  check("a tap on the square between the two: the note, tagged Why not", n.up && n.code === "closedCorner" && /Why not/i.test(n.tag), n);
  check("...\"Closed corner\", the two pieces named", n.up && n.title === "Closed corner" && /Turrito/.test(n.body) && /touch at their corners/.test(n.body) && /can't step between them/.test(n.body), n.up ? `${n.title} | ${n.body}` : "no note");
  check("...its X on the square", n.up && n.x && Math.hypot(n.xAt.x - at.x, n.xAt.y - at.y) < 30, n.up ? JSON.stringify({ xAt: n.xAt, at }) : "no note");
  check("...nothing moved, and the Cabeza is still chosen", JSON.stringify(await pieceAt(page, "light-cabeza")) === "[6,4]" && (await markers(page)) === "N NE NW SW W", await markers(page));
  await page.screenshot({ path: "/tmp/e2e-closed-corners-note.png" });
  // A tap well away from the note and the pieces puts it away.
  await click(page, await square(page, [3, 8]));
  const gone = await note(page);
  check("a tap outside puts the note and its X away", !gone.up && !gone.x, gone);
  if ((await markers(page)) === "") await choose(page);
  await click(page, await square(page, [5, 3]));
  await page.waitForTimeout(1200);
  check("an open diagonal's marker still moves it (north-west)", JSON.stringify(await pieceAt(page, "light-cabeza")) === "[5,3]", await pieceAt(page, "light-cabeza"));
  // The corner menu's card: the game's rules.
  const tab = page.locator('[data-testid="corner-menu-tab"]');
  if (await tab.count()) {
    await tab.click();
    await page.waitForTimeout(600);
    const card = await page.evaluate(() => { const c = document.querySelector('[data-testid="corner-menu-card"]'); return c ? c.textContent : ""; });
    check("the corner menu lists Closed corners among this game's rules", /Closed corners/.test(card), card.slice(0, 200));
  } else check("(no corner menu in this view)", true);
  check("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
}

// ---- 2. The rule off: the game as it always was.
{
  const { ctx, page, errs } = await open({ laws: {} });
  console.log("the rule off:");
  check("the game is played without it", (await page.evaluate(() => window.__EC_TEST_RULES__().laws.closedCorners)) === false);
  await choose(page);
  check("the Cabeza chosen: a marker south-east too", (await markers(page)) === "N NE NW SE SW W", await markers(page));
  await click(page, await square(page, TARGET));
  await page.waitForTimeout(1200);
  const n = await note(page);
  check("the tap moves it between the two, no note", !n.up && JSON.stringify(await pieceAt(page, "light-cabeza")) === "[7,5]", { n, at: await pieceAt(page, "light-cabeza") });
  check("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
}

// ---- 3. Why not switched off: a soft "no", the Cabeza still chosen.
{
  const { ctx, page, errs } = await open({ whyNot: false });
  console.log("Why not off:");
  await choose(page);
  await click(page, await square(page, TARGET));
  const n = await note(page);
  check("no note and no X; nothing moved; the Cabeza still chosen", !n.up && !n.x && JSON.stringify(await pieceAt(page, "light-cabeza")) === "[6,4]" && (await markers(page)) === "N NE NW SW W", { n, markers: await markers(page) });
  check("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
}

// ---- 4. In Spanish.
{
  const { ctx, page, errs } = await open({ lang: "es" });
  console.log("in Spanish:");
  await choose(page);
  await click(page, await square(page, TARGET));
  const n = await note(page);
  check("the note in Spanish", n.up && n.title === "Esquina cerrada" && /se tocan por las esquinas/.test(n.body), n.up ? `${n.title} | ${n.body}` : "no note");
  check("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
}

// ---- 5. A world with the corner menu (Cromo): the rule among this game's.
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.addInitScript(() => {
    window.__EC_TEST_HOOKS__ = true;
    window.__EC_LAWS__ = { closedCorners: true };
    try { localStorage.setItem("el-cabeza:singularity-seen", "1"); } catch (e) { /* none */ }
  });
  console.log("Cromo, the corner menu and the rules card:");
  await page.goto("file:///home/user/el-cabeza-project/dist/el-cabeza-cromo.html");
  await page.waitForTimeout(2500);
  await openDockPanel(page);
  await page.locator("button", { hasText: /Begin Game|Try a Demo Game/ }).first().click();
  await page.waitForTimeout(2500);
  const tab = page.locator('[data-testid="corner-menu-tab"]');
  check("the corner menu's tab counts it: 1 law", (await tab.count()) === 1 && /(?:1|one) law\b/i.test(await tab.textContent()), (await tab.count()) ? await tab.textContent() : "no tab");
  await tab.click();
  await page.waitForTimeout(800);
  const card = await page.evaluate(() => { const c = document.querySelector('[data-testid="corner-menu-card"]'); return c ? c.textContent : ""; });
  check("...and its card lists Closed corners", /Closed corners/.test(card), card.slice(0, 240));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  // The rules card: This game, then its MOVES tile.
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("el-cabeza:open-rules", { detail: { tab: "game", focus: null } })));
  await page.waitForTimeout(800);
  const law = page.locator('[data-testid="rules-game-law-closedCorners"]');
  check("the rules card's This game lists it", (await law.count()) === 1);
  if (await law.count()) {
    await law.click();
    await page.waitForTimeout(700);
    const tile = page.locator('[data-testid="rules-tile-closedCorners"]');
    check("...a press there goes to its MOVES tile", (await tile.count()) === 1 && (await tile.getAttribute("data-focus")) === "true");
    await page.waitForTimeout(1500);
    if (await tile.count()) await tile.screenshot({ path: "/tmp/e2e-closed-corners-tile.png" });
  }
  check("no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
}

await browser.close();
console.log(failures ? `\nCLOSED CORNERS E2E FAILED (${failures})` : "\nCLOSED CORNERS E2E PASSED");
process.exit(failures ? 1 : 0);
