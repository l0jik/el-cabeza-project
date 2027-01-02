/* The website as a visitor finds it, both games on it (tools/site.mjs):

     node tests/site.mjs https://l0jik.github.io/el-cabeza-project/

   deploy-pages.yml runs it on the live address once the site is up; here any
   copy of it will do that is served under a path of its own. The new version
   is opened by its own address, as by somebody it was sent to, and played;
   then once more without the network, out of what its first visit kept.
   Waits up to five minutes for WANT, the new version's commit (new/version.txt):
   GitHub's servers hand out the old site for a while after a deploy. */
import { chromium } from "playwright";

const HOME = process.argv[2], WANT = process.env.WANT ?? "", pause = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const ok = (what, good, extra = "") => { if (!good) failed++; console.log(good ? "ok  " : "FAIL", what, good ? "" : extra); return good; };

if (WANT) {
  let is = "";
  const text = (path) => fetch(HOME + path).then((r) => (r.ok ? r.text() : String(r.status))).catch(String);
  for (let i = 0; i < 30; i++) { is = await text(`new/version.txt?${Date.now()}`); if (is.startsWith(WANT) && /href="new\/"/.test(await text("")) && /og:image/.test(await text("new/"))) break; await pause(10000); }
  ok("the new version is the one that was to go up", is.startsWith(WANT), `${is.slice(0, 60)} instead of ${WANT}`);
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
/** A page that keeps what goes wrong in it. */
const open = async (context, url) => { const p = await context.newPage(), wrong = []; p.on("pageerror", (e) => wrong.push(String(e))); p.on("response", (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) wrong.push(`${r.status()} ${r.url()}`); }); await p.goto(url); return { p, wrong }; };
/** A phone. Its pictures are drawn at a third of their size: a machine without a graphics chip takes seconds for one. */
const phone = async () => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await c.addInitScript(() => Object.defineProperty(window, "devicePixelRatio", { get: () => 0.3 })); return c; };

const first = async () => {
  const { p, wrong } = await open(await phone(), HOME), heads = await p.locator("h2").allInnerTexts();
  ok("the first page names both versions, the new one first", heads.join() === "New version,Older version", heads.join());
  ok("its pictures are there", await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode().then(() => i.naturalWidth > 0, () => false))).then((l) => l.length === 2 && l.every(Boolean))));
  for (const [w, h] of [[360, 740], [852, 883], [1280, 800]]) { await p.setViewportSize({ width: w, height: h }); ok(`nothing over its edge at ${w}`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }
  await p.setViewportSize({ width: 390, height: 844 });
  ok("the button to the new version on the first screen", await p.locator(".play").evaluate((e) => e.getBoundingClientRect().bottom < innerHeight));
  const links = await p.locator("a").evaluateAll((l) => l.map((a) => a.href)), dead = [];
  await Promise.all(links.map(async (u) => { const r = await fetch(u, { method: "HEAD" }).catch((e) => ({ status: String(e) })); if (r.status !== 200) dead.push(`${r.status} ${u}`); }));
  ok(`all ${links.length} links lead somewhere`, links.length > 11 && !dead.length, dead.join(" "));
  await p.locator(".play").tap(); await p.waitForSelector(".opening .begin", { timeout: 60000 });
  ok("the button opens the new version", p.url() === `${HOME}new/` && (await p.title()) === "El Cabeza", p.url()); ok("nothing went wrong there", !wrong.length, wrong.join(" | ")); await p.context().close();
};
/** By its own address: from the first screen to the classic game; to a world and a game in it; and again without the network. */
const newest = async () => {
  const context = await phone(), { p, wrong } = await open(context, `${HOME}new/`), into = async (way) => {
    await p.locator(".begin").tap({ timeout: 60000 }); await p.waitForSelector(".opening.ready", { timeout: 60000 }); await p.locator("[data-way=classic]").tap(); await pause(600);
    await p.locator(`[data-way=${way}]`).tap(); await p.waitForSelector(".opening", { state: "detached", timeout: 120000 });
  };
  await into("play"); await p.waitForSelector(".ui.plain.at-play", { timeout: 30000 }); ok("the new version goes from its first screen to the classic game", (await p.screenshot()).length > 40000);
  ok("a link to it shows a name and a picture", await p.evaluate(async () => { const of = (n) => document.querySelector(`meta[property="og:${n}"]`)?.content ?? "", r = await fetch(new URL(`../home/${of("image").split("/").pop()}`, location.href)); return of("title") === "El Cabeza" && r.ok; }));
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => 0)); await pause(2000); await p.reload(); await into("world"); await p.waitForSelector(".worlds", { timeout: 30000 });
  await p.locator(".worlds").getByRole("button", { name: "Ciudad" }).tap(); await p.locator(".setup").getByRole("button", { name: "Play", exact: true }).tap({ timeout: 90000 });
  ok("and to a game in a world of the player's choice", await p.getByRole("button", { name: "End turn" }).waitFor({ timeout: 60000 }).then(() => p.locator(".clock-corner").isVisible(), () => false));
  ok("nothing went wrong in it", !wrong.length, wrong.join(" | "));
  await context.setOffline(true); await p.reload(); ok("it opens without the network, once it has been visited", await p.waitForSelector(".opening .begin", { timeout: 30000 }).then(() => true, () => false)); await context.close();
};
/** An older page: itself, and named as what it is, whatever the game writes there. */
const older = async () => {
  const { p, wrong } = await open(await phone(), `${HOME}el-cabeza-parrish.html?look=orinoco`); await p.waitForSelector("canvas", { timeout: 60000 }); await pause(4000);
  ok("an older page says that it's the older version", /Cabeza.* · older version$/.test(await p.title()), await p.title()); ok("nothing went wrong on it", !wrong.length, wrong.join(" | ")); await p.context().close();
};
await Promise.all([["the first page", first], ["the new version", newest], ["an older page", older]].map(([what, part]) => part().catch((e) => ok(`${what}, to its end`, false, String(e).slice(0, 500)))));
await browser.close();
console.log(failed ? `${failed} failed` : "All passed");
process.exit(failed ? 1 : 0);
