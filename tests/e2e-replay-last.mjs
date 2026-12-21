/* Watch a replay's LAST GAME card (user, of the sheet: "When a game ends
   and you pull this screen up, there should be a button there to say
   replay, game just played, or most recent game, or game you just lost
   ..."; the picks: a card at the top of the sheet, the last game only,
   kept on this device, a line saying how it went, finished games only;
   its button "Watch a replay of the last game": "it just sounds like it
   means to play it again ... we're going to watch a game that just got
   played, where you can pause it and stuff like that").

   - Before any game: no card; the sheet as it was.
   - A game against the computer, won: kept (its replay code, "you won",
     how, its length); the sheet (from the Move Log, as after a game) has
     the card at its top: "You won · Cabeza reached the far edge · 1
     turn", how long ago, Watch a replay of the last game, then "or paste
     a move log".
   - Its button plays it back to the same board, and its end isn't
     kept in its place (nor once the board's handed back).
   - A New Game, a reload: the card still there.
   - A game ended by hand (End game), one left for a New Game: not kept.
   - Two people at one screen: "<winner> won", and it takes the place of
     the last one.
   - Spanish: "Última partida", "Ver la repetición de la última partida".
   - The sheet's words say watch (user, "Switch to watch"): its title
     WATCH A REPLAY, its paste button Watch, the dock's link Watch a
     replay (Spanish: VER UNA REPETICIÓN, Ver, Ver repetición).

   node tests/e2e-replay-last.mjs */
import { chromium } from "playwright";
import { openDockPanel } from "./dock-helpers.mjs";

const D = "file:///home/user/el-cabeza-project/dist";
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--allow-file-access-from-files", "--enable-unsafe-swiftshader", "--use-gl=swiftshader"] });
let fails = 0;
const check = (name, ok, extra = "") => { console.log(`  ${ok ? "ok  " : "FAIL"} ${name}${!ok && extra ? " — " + extra : ""}`); if (!ok) fails++; };
const poll = async (fn, ms = 8000, step = 150) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) return null; await new Promise((r) => setTimeout(r, step)); } };

const T = (id, owner, row, col) => ({ id, type: "turrito", owner, row, col, w: 1, h: 1, z: 1 });
const CAB = (id, owner, row, col) => ({ id, type: "cabeza", owner, row, col, w: 1, h: 1, z: 1 });
const KEY = "el-cabeza:last-game";

async function open(url, seed = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript((seed) => {
    window.__EC_TEST_HOOKS__ = true;
    try { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.clear(); for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v); } } catch (e) { /* none */ }
  }, seed);
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(url);
  await ready(page);
  return { ctx, page, errs };
}
async function ready(page) {
  await poll(() => page.evaluate(() => !!window.__EC_TEST_CAM__ && !!window.__EC_TEST_SET_PIECES__), 30000, 250);
  await page.waitForTimeout(2000);
}
// A game begun: against the computer (it plays Light, you Dark and first),
// or two people at one screen.
async function begin(page, opponent) {
  await openDockPanel(page);
  // (A computer opponent kept from before shows its difficulty, not the
  // picker: it's the one asked for here whenever it's so.)
  const pick = page.locator(`[data-opponent="${opponent}"]`).first();
  if (await pick.count()) {
    if ((await pick.getAttribute("aria-pressed")) !== "true") await pick.click();
    await page.waitForTimeout(500);
  }
  await page.locator('[data-dock-role="begin"]').first().click();
  const armed = await poll(() => page.evaluate(() => window.__EC_TEST_ARMED__ === true), 15000, 250);
  await page.waitForTimeout(1500);
  return !!armed;
}
const placardUp = (page) => poll(async () => (await page.locator('[data-testid="victory-backdrop"]').getAttribute("data-open")) === "true", 3000);
// The side to move (Dark) has its Cabeza a step from its far row and
// steps there (asked again till it's made: a move asked while the board's
// still busy is dropped).
async function winNow(page) {
  await page.evaluate((l) => window.__EC_TEST_SET_PIECES__(l), [CAB("dark-cabeza", "dark", 8, 4), T("dark-turrito", "dark", 0, 0), CAB("light-cabeza", "light", 5, 6), T("light-turrito", "light", 9, 9)]);
  await poll(() => page.evaluate(() => (window.__EC_TEST_PIECES__ || []).some((p) => p.id === "dark-cabeza" && p.row === 8)), 10000, 100);
  const end = Date.now() + 24000;
  while (Date.now() < end) {
    await page.evaluate(() => window.__EC_TEST_MOVE__("dark-cabeza", "S"));
    if (await placardUp(page)) return true;
  }
  return false;
}
const kept = (page) => page.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, KEY);
const board = (page) => page.evaluate(() => JSON.stringify((window.__EC_TEST_PIECES__ || []).map((p) => [p.id, p.row, p.col, p.w, p.h, p.z]).sort()));
const card = (page) => page.evaluate(() => {
  const c = document.querySelector('[data-testid="replay-sheet"] [data-testid="replay-last"]');
  const sheet = document.querySelector('[data-testid="replay-sheet"]');
  return {
    shown: !!c && c.getBoundingClientRect().height > 0,
    label: c ? c.firstElementChild.textContent.trim() : "",
    line: c ? (c.querySelector('[data-testid="replay-last-line"]') || {}).textContent || "" : "",
    when: c ? (c.querySelector('[data-testid="replay-last-when"]') || {}).textContent || "" : "",
    button: c ? (c.querySelector('[data-testid="replay-last-start"]') || {}).textContent || "" : "",
    or: (document.querySelector('[data-testid="replay-or-paste"]') || {}).textContent || "",
    sentence: sheet ? /Paste a move log copied with Copy Move Log/.test(sheet.textContent) : false,
    // (Its words say watch, not replay: user, "Switch to watch".)
    title: sheet ? ((sheet.querySelector("h2") || {}).textContent || "").trim() : "",
    paste: ((document.querySelector('[data-testid="replay-start"]') || {}).textContent || "").trim(),
    link: ((document.querySelector('[data-testid="replay-link"]') || {}).textContent || "").trim(),
    // (The card above the paste box.)
    above: !!c && !!document.querySelector('[data-testid="replay-text"]') && c.getBoundingClientRect().bottom <= document.querySelector('[data-testid="replay-text"]').getBoundingClientRect().top,
  };
});
// The sheet opened the way it is between games: the dock's link.
async function sheetFromDock(page) {
  await openDockPanel(page);
  await page.locator('[data-testid="replay-link"]').click();
  return !!(await poll(() => page.locator('[data-testid="replay-sheet"]').isVisible(), 3000));
}
const closeSheet = async (page) => { await page.keyboard.press("Escape"); await page.waitForTimeout(400); };

console.log("the standard world, against the computer");
{
  const { ctx, page, errs } = await open(`${D}/el-cabeza-standard.html`, { "el-cabeza:check-alert": "0" });
  check("before any game: the sheet opens", await sheetFromDock(page));
  let c = await card(page);
  check("...with no LAST GAME card, its sentence as before", !c.shown && c.sentence && !c.or, JSON.stringify(c));
  check(`...its words say watch: "${c.title}", its button "${c.paste}", the dock's link "${c.link}"`, c.title === "WATCH A REPLAY" && c.paste === "Watch" && c.link === "Watch a replay", JSON.stringify(c));
  await closeSheet(page);

  check("a game against the computer begun", await begin(page, "ai-light"));
  check("won (your Cabeza home): the placard", await winNow(page));
  const won = await board(page);
  const k1 = await kept(page);
  check(`kept as the last game: you won, reached the far row, 1 turn, a replay code (${k1 && JSON.stringify({ ...k1, code: k1.code && k1.code.slice(0, 12) + "…" })})`,
    !!k1 && k1.you === "win" && k1.why === "goal" && k1.turns === 1 && k1.winner === "dark" && /^ECR1\./.test(k1.code) && Math.abs(Date.now() - k1.at) < 60000);

  // After the game: the placard's Move Log, then its Watch a replay link.
  await page.locator('[data-testid="victory-placard"] button', { hasText: /^Move Log$/ }).first().click();
  await page.waitForTimeout(600);
  await page.locator('[data-testid="open-replay"]').click();
  check("the sheet from the Move Log after the game", !!(await poll(() => page.locator('[data-testid="replay-sheet"]').isVisible(), 3000)));
  c = await card(page);
  check(`the LAST GAME card at its top ("${c.label}"), above the paste box`, c.shown && /^Last game$/i.test(c.label) && c.above, JSON.stringify(c));
  check(`...how it went ("${c.line}")`, c.line === "You won · Cabeza reached the far edge · 1 turn");
  check(`...when ("${c.when}")`, /now|second|minute/i.test(c.when));
  check(`...its button ("${c.button}"), and "or paste a move log" under it, the sentence gone`, /^Watch a replay of the last game$/i.test(c.button.trim()) && /or paste a move log/i.test(c.or) && !c.sentence);

  await page.locator('[data-testid="replay-last-start"]').click();
  // (A one-turn game can be played through between two looks: "done" is
  // as good as "play" here.)
  const playing = await poll(() => page.evaluate(() => window.__EC_TEST_REPLAY_STATE__ && /^(play|done)$/.test(window.__EC_TEST_REPLAY_STATE__.phase)), 12000);
  const sheetGone = await poll(async () => !(await page.locator('[data-testid="replay-sheet"]').isVisible()), 3000);
  check("Watch a replay of the last game: the sheet goes, the replay plays", !!playing && !!sheetGone, JSON.stringify({ playing, sheetGone, state: await page.evaluate(() => window.__EC_TEST_REPLAY_STATE__) }));
  const done = await poll(() => page.evaluate(() => window.__EC_TEST_REPLAY_STATE__ && window.__EC_TEST_REPLAY_STATE__.phase === "done"), 30000, 250);
  check("...to the same board it ended on", !!done && (await board(page)) === won, `${await board(page)} vs ${won}`);
  const k2 = await kept(page);
  check("...and the replay's end isn't kept in its place (same game, same time)", !!k2 && k2.code === k1.code && k2.at === k1.at);
  // (The game it plays back is won, so its placard comes up over the bar
  // at the end, as a won game's does: put aside first.)
  if (await placardUp(page)) { await page.locator('[data-testid="victory-backdrop"]').click({ position: { x: 5, y: 5 } }); await page.waitForTimeout(500); }
  await page.locator('[data-testid="replay-play-on"]').click();
  await page.waitForTimeout(500);
  const k3 = await kept(page);
  check("...nor once the board's handed back", !!k3 && k3.at === k1.at);

  await page.evaluate(() => window.__EC_TEST_NEW_GAME__());
  await page.waitForTimeout(1500);
  check("a New Game: the sheet from the dock", await sheetFromDock(page));
  c = await card(page);
  check(`...still has the card ("${c.line}")`, c.shown && c.line === "You won · Cabeza reached the far edge · 1 turn");
  await closeSheet(page);

  await page.reload();
  await ready(page);
  check("a reload: the sheet from the dock", await sheetFromDock(page));
  c = await card(page);
  check(`...still has the card ("${c.line}")`, c.shown && c.line === "You won · Cabeza reached the far edge · 1 turn");
  await closeSheet(page);

  // A game ended by hand, and one left for a New Game: not kept.
  check("a game begun again", await begin(page, "ai-light"));
  await openDockPanel(page);
  await page.locator('[data-testid="end-game"]').click();
  await page.waitForTimeout(1200);
  const k4 = await kept(page);
  check("ended by hand (End game): the last game kept as it was", !!k4 && k4.code === k1.code && k4.at === k1.at);
  await page.evaluate(() => window.__EC_TEST_NEW_GAME__());
  await page.waitForTimeout(1200);
  check("...and another begun", await begin(page, "ai-light"));
  await page.evaluate(() => window.__EC_TEST_NEW_GAME__());
  await page.waitForTimeout(1200);
  const k5 = await kept(page);
  check("left for a New Game: the last game kept as it was", !!k5 && k5.code === k1.code && k5.at === k1.at);

  check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}

console.log("two people at one screen");
{
  const { ctx, page, errs } = await open(`${D}/el-cabeza-standard.html`, { "el-cabeza:check-alert": "0" });
  check("a game between two people begun", await begin(page, "human"));
  check("won by Dark: the placard", await winNow(page));
  const title = ((await page.locator('[data-testid="victory-placard"] h2').first().textContent()) || "").trim();
  const k = await kept(page);
  check(`kept: no "you", Dark the winner (${k && JSON.stringify({ you: k.you, winner: k.winner, turns: k.turns })})`, !!k && k.you === null && k.winner === "dark" && k.turns === 1);
  await page.locator('[data-testid="victory-backdrop"]').click({ position: { x: 5, y: 5 } });
  await page.waitForTimeout(600);
  check("the sheet from the dock after the game", await sheetFromDock(page));
  const c = await card(page);
  const winnerName = title.replace(/\s+WINS$/i, "");
  check(`the card says who won ("${c.line}", the placard "${title}")`, c.shown && new RegExp(`^${winnerName} won · Cabeza reached the far edge · 1 turn$`, "i").test(c.line));
  check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}

console.log("Spanish");
{
  const game = { v: 1, code: null, winner: "dark", why: "crush", you: "lose", turns: 34, at: 0 };
  // (A real code, from a game played here: the one-turn win.)
  const { ctx: c0, page: p0 } = await open(`${D}/el-cabeza-standard.html`, { "el-cabeza:check-alert": "0" });
  await begin(p0, "ai-light");
  await winNow(p0);
  game.code = ((await kept(p0)) || {}).code;
  await c0.close();
  /* Ended two and a half minutes before its page opens: "3 minutes ago"
     (rounded) for the next minute. Stamped here, not before the game
     played above for its code: on a slow runner that game took long
     enough for the card to say 4. */
  game.at = Date.now() - 150000;
  const { ctx, page, errs } = await open(`${D}/el-cabeza-standard.html?lang=es`, { "el-cabeza:check-alert": "0", [KEY]: JSON.stringify(game) });
  check("the sheet from the dock", await sheetFromDock(page));
  const c = await card(page);
  check(`the card in Spanish ("${c.label}" / "${c.line}" / "${c.when}" / "${c.button.trim()}" / "${c.or}")`,
    c.shown && c.label === "Última partida" && c.line === "Perdiste · Cabeza aplastada · 34 turnos" && /hace 3 minutos/.test(c.when) && c.button.trim() === "Ver la repetición de la última partida" && /o pegá un registro de jugadas/.test(c.or), JSON.stringify(c));
  check(`...its words in Spanish too: "${c.title}", its button "${c.paste}", the dock's link "${c.link}"`, c.title === "VER UNA REPETICIÓN" && c.paste === "Ver" && c.link === "Ver repetición", JSON.stringify(c));
  check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}

await browser.close();
console.log(fails ? `\n${fails} check(s) failed` : "\nall checks passed");
process.exit(fails ? 1 : 0);
