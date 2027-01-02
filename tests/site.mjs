/* The website as a visitor finds it, both games on it (tools/site.mjs):

     node tests/site.mjs https://l0jik.github.io/el-cabeza-project/

   deploy-pages.yml runs it on the live address once the site is up; here any
   copy of it will do that is served under a path of its own. The new version
   is opened by its own address, as by somebody it was sent to, and played;
   then once more without the network, out of what its first visit kept. The
   older one's story too by the address it's sent under, and gone into from
   its title to the store and the first game there.
   Waits up to five minutes for WANT, the new version's commit (new/version.txt),
   and SITE, the one all else is of (version.txt): GitHub's servers hand out the
   old site for a while after a deploy.

     node tests/site.mjs https://l0jik.github.io/el-cabeza-project/ safari|chrome|firefox

   on a Mac: the story alone, the same way in, in that browser, driven by its own
   driver with a real pointer (Safari once needs: sudo safaridriver --enable).
   `xvfb-run -a node tests/site.mjs <address> webkit`: Safari's engine on Linux
   (apt-get install webkit2gtk-driver xvfb). Pictures go to SHOTS=dir, on a Mac
   else to the log, in lines that start with PIC. GitHub's Macs are virtual ones
   and show no canvas in Safari: what the game draws is asked of its canvas.
   `... safari look`: no test, a diary of what each page does there. */
import { execFileSync, spawn } from "child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "fs";
import { createServer } from "http";
import { tmpdir } from "os";
import { join } from "path";

const [HOME, MAC = "", LOOK = ""] = process.argv.slice(2), { WANT = "", SITE = "", SHOTS = "" } = process.env, pause = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const ok = (what, good, extra = "") => { if (!good) failed++; console.log(good ? "ok  " : "FAIL", what, good ? "" : extra); return good; };

const text = (path) => fetch(HOME + path).then((r) => (r.ok ? r.text() : String(r.status))).catch(String);
if (WANT || SITE) {
  let is = "", all = "";
  for (let i = 0; i < 30; i++) {
    [is, all] = await Promise.all([text(`new/version.txt?${Date.now()}`), text(`version.txt?${Date.now()}`)]);
    if (is.startsWith(WANT) && all.startsWith(SITE) && /href="new\/"/.test(await text("")) && /og:image/.test(await text("new/")) && /og:image/.test(await text("story/"))) break; await pause(10000);
  }
  if (WANT) ok("the new version is the one that was to go up", is.startsWith(WANT), `${is.slice(0, 60)} instead of ${WANT}`);
  if (SITE) ok("and the older one is the newest there is", all.startsWith(SITE), `${all.slice(0, 60)} instead of ${SITE}`);
}

// ------------------------------------------------------------- as a visitor, on a phone
const { chromium } = MAC ? {} : await import("playwright"), browser = await chromium?.launch({ executablePath: process.env.CHROMIUM || undefined, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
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
/** The story's parts on the page: its title's first choice, the lid of the game's box in the store, the wooden piece there that opens the menu, the menu's largest button, and the card of the first game's lessons. */
const BEGIN = ".ec-splash-primary", LID = '[data-testid="tienda-open-box"]', PIECE = 'canvas[data-testid="dock-piece-canvas"]', DEMO = '[data-testid="menu-fan-primary"]', LESSON = '[data-testid="tour-card"]';
/** The older version with the story, by the address it's sent under. (A page that is driven shows its title only if it's asked to.) */
const story = async () => {
  const sent = await text("story/"), of = (n, page = sent) => new RegExp(`property="og:${n}" content="([^"]*)"`).exec(page)?.[1] ?? "", r = await fetch(`${HOME}home/${of("image").split("/").pop()}`);
  ok("a link to the story shows a name and a picture", /Nova.*story/.test(of("title")) && of("url").endsWith("/story/") && r.ok && /^image\/jpeg/.test(r.headers.get("content-type")) && of("image", await text("el-cabeza-nova.html")) === of("image"), `${r.status} ${of("title")} ${of("url")}`);
  const { p, wrong } = await open(await phone(), `${HOME}story/?title=auto`); await p.waitForSelector(".ec-splash.menu-on", { timeout: 90000 });
  ok("and opens the older version's title", p.url() === `${HOME}el-cabeza-nova.html` && / · older version$/.test(await p.title()), `${p.url()} ${await p.title()}`);
  await p.locator(BEGIN).tap(); ok("Begin is heard", await p.waitForFunction(() => window.ecTitle.sounds.some((s) => s.state === "running"), null, { timeout: 15000 }).then(() => true, () => false)); await p.locator(LID).tap({ timeout: 120000 }); await pause(3000);
  for (let i = 0; i < 5 && !(await p.locator(DEMO).isVisible()); i++) { await p.locator(PIECE).tap({ timeout: 60000 }); await p.locator(DEMO).waitFor({ timeout: 8000 }).catch(() => {}); }
  await p.locator(DEMO).tap(); ok("the story goes from there to the store and into its first game", await p.locator(LESSON).waitFor({ timeout: 60000 }).then(() => true, () => false));
  ok("nothing went wrong in the story", !wrong.length, wrong.join(" | ")); await p.context().close();
};

// ------------------------------------------------------------- the story in the browsers of a Mac
/** The browser's own driver, spoken to as the standard has it: go to a page, run something in it, click, take a picture. */
const driven = async () => {
  const at = 4455, [command, args, wanted] = {
    safari: ["safaridriver", ["-p", String(at)], { browserName: "safari" }],
    chrome: [join(process.env.CHROMEWEBDRIVER ?? "", "chromedriver"), [`--port=${at}`], { browserName: "chrome", "goog:chromeOptions": { args: ["--no-first-run", "--no-default-browser-check"] } }],
    firefox: [join(process.env.GECKOWEBDRIVER ?? "", "geckodriver"), ["--port", String(at)], { browserName: "firefox" }],
    webkit: ["WebKitWebDriver", [`--port=${at}`], { "webkitgtk:browserOptions": { binary: "/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser", args: ["--automation"] } }],
  }[MAC], driver = spawn(command, args, { stdio: "inherit" });
  const say = async (method, path, body) => {
    const r = await fetch(`http://localhost:${at}${path}`, { method, headers: { "content-type": "application/json" }, ...(method === "POST" && { body: JSON.stringify(body ?? {}) }) }), { value } = await r.json();
    if (value?.error) throw new Error(`${value.error}: ${value.message}`.slice(0, 600)); return value;
  };
  for (let i = 0; i < 40; i++) { try { await say("GET", "/status"); break; } catch { await pause(500); } }
  // (A browser started for the first time on a slow Mac can take longer than its driver waits.)
  let open; for (let i = 0; !open; i++) { try { open = await say("POST", "/session", { capabilities: { alwaysMatch: wanted } }); } catch (e) { if (i > 2) throw e; console.log(`     asked again for the browser: ${e.message.slice(0, 160)}`); await pause(5000); } }
  const on = `/session/${open.sessionId}`, { browserName, browserVersion, platformName } = open.capabilities; await say("POST", `${on}/timeouts`, { script: 90000, pageLoad: 120000 });
  return {
    name: `${browserName} ${browserVersion} on ${platformName}`, go: (url) => say("POST", `${on}/url`, { url }), end: async () => { await say("DELETE", on).catch(() => {}); driver.kill(); },
    size: (width, height) => say("POST", `${on}/window/rect`, { x: 0, y: 0, width, height }).catch((e) => console.log(`     the window stays as it is: ${e.message}`)),
    run: async (f, ...a) => { const r = await say("POST", `${on}/execute/async`, { script: `const done = arguments[arguments.length - 1]; Promise.resolve((${f})(...[].slice.call(arguments, 0, -1))).then((v) => done({ v: v === undefined ? null : v }), (e) => done({ e: String(e && (e.stack || e)) }));`, args: a }); if (r.e) throw new Error(r.e); return r.v; },
    click: (x, y) => say("POST", `${on}/actions`, { actions: [{ type: "pointer", id: "mouse", parameters: { pointerType: "mouse" }, actions: [{ type: "pointerMove", duration: 80, origin: "viewport", x: Math.round(x), y: Math.round(y) }, { type: "pointerDown", button: 0 }, { type: "pause", duration: 60 }, { type: "pointerUp", button: 0 }] }] }),
    picture: async () => Buffer.from(await say("GET", `${on}/screenshot`), "base64"),
  };
};
/**
 * For when a page doesn't come up in one of them (`... safari look`): each page opened through a relay on the Mac that puts a diary into it before all else: which 3-D pictures it asks for, when one is lost or given up, which
 * call keeps it waiting, and what goes wrong. `how`: with less asked for ({"less":{"stencil":false}}), its canvases helped ({"canvas":"blank"} or "memory"), none of them read back as a data address ({"unread":true}), or no
 * picture given up ({"keep":true}). (2027-01-02: it was toDataURL, and the Mac being a virtual one.)
 */
const look = async () => {
  const b = await driven(), at = 8127, { run } = b; console.log(`== ${b.name}, looked at`);
  const diary = ({ less = {}, canvas = "as it is", keep = false, unread = false }) => {
    const t0 = performance.now(), notes = (window.notes = []), note = (x) => notes.push(`${((performance.now() - t0) / 1000).toFixed(2)} ${x}`), { getContext } = HTMLCanvasElement.prototype, of = new Map(); let n = 0, blank = 0;
    // A canvas that can't be painted: kept in memory, or what it refuses left blank.
    if (canvas === "blank") { const { prototype: C } = CanvasRenderingContext2D; for (const [name, or] of [["drawImage", () => {}], ["putImageData", () => {}], ["createPattern", () => null], ["getImageData", (x, y, w, h) => new ImageData(Math.max(1, Math.abs(w)), Math.max(1, Math.abs(h)))]]) { const f = C[name]; C[name] = function (...a) { try { return f.apply(this, a); } catch { blank++; return or(...a); } }; } setTimeout(() => note(`${blank} refusals of a canvas left blank`), 14000); }
    if (unread) HTMLCanvasElement.prototype.toDataURL = () => "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==";
    const timed = (who, name, f) => function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { const d = performance.now() - t; if (d > 700) note(`${who} ${name} took ${(d / 1000).toFixed(1)} s, with ${a.map((v) => (v?.width ? `${v.constructor.name} ${v.width} x ${v.height}` : typeof v === "object" ? v?.constructor.name : v)).join(" ").slice(0, 80)}`); } };
    for (const [who, { prototype: C }] of [["painting:", CanvasRenderingContext2D], ["canvas:", HTMLCanvasElement]]) for (const name of Object.getOwnPropertyNames(C)) if (name !== "getContext" && name !== "constructor" && typeof Object.getOwnPropertyDescriptor(C, name).value === "function") C[name] = timed(who, name, C[name]);
    HTMLCanvasElement.prototype.getContext = function (kind, how) {
      if (!/webgl/.test(kind)) return getContext.call(this, kind, kind === "2d" && canvas === "memory" ? { ...how, willReadFrequently: true } : how); if (of.has(this)) return getContext.call(this, kind, how);
      const t = performance.now(), g = getContext.call(this, kind, { ...how, ...less }), id = ++n, took = () => ((performance.now() - t) / 1000).toFixed(1); if (!g) { note(`#${id} ${kind} refused`); return g; } of.set(this, id); note(`#${id} ${kind} asked for, back after ${took()} s`); note(`#${id} ${g.isContextLost() ? "LOST" : "there"} after ${took()} s`); this.addEventListener("webglcontextlost", () => note(`#${id} lost at ${this.width} x ${this.height}`));
      // Each call timed: a slow one is the first that waits for an answer, so what was asked just before it is told too.
      const last = [], own = {}; for (const name in g) if (typeof g[name] === "function") own[name] = g[name];
      for (const [name, f] of Object.entries(own)) g[name] = (...a) => { const t = performance.now(), r = f.apply(g, a), d = performance.now() - t; if (d > 700) note(`#${id} ${name} took ${(d / 1000).toFixed(1)} s, after ${last.join(", ")}`); last.push(/^tex|Storage|viewport/.test(name) ? `${name}(${a.map((v) => (v?.width ? `${v.constructor.name} ${v.width} x ${v.height}` : ArrayBuffer.isView(v) ? "data" : v)).slice(-7).join(" ")})` : name); if (last.length > 7) last.shift(); return r; };
      const { getExtension } = g; g.getExtension = (name) => { const e = getExtension(name); return name === "WEBGL_lose_context" && keep ? null : name === "WEBGL_lose_context" && e ? { loseContext: () => { note(`#${id} given up`); e.loseContext(); }, restoreContext: () => e.restoreContext() } : e; }; return g;
    };
    addEventListener("error", (e) => note(`WRONG ${e.message || e.target?.src || e.target?.localName}`), true); addEventListener("fullscreenchange", () => note(document.fullscreenElement ? "full screen" : "out of full screen"));
  };
  const site = new URL(HOME); createServer(async (q, a) => {
    const u = new URL(q.url, site.origin), how = u.searchParams.get("how"); u.searchParams.delete("how");
    if (u.pathname === "/empty") { a.writeHead(200, { "content-type": "text/html" }); a.end(`<!doctype html><html><head><script>(${diary})({})</script></head><body>empty</body></html>`); return; }
    try {
      const r = await fetch(u, { headers: q.headers.range ? { range: q.headers.range } : {} }), body = Buffer.from(await r.arrayBuffer()), type = r.headers.get("content-type") ?? "", head = { "content-type": type, "accept-ranges": "bytes" }; if (r.headers.get("content-range")) head["content-range"] = r.headers.get("content-range");
      const out = /html/.test(type) ? Buffer.from(body.toString().replace(/<head>/, () => `<head><script>(${diary})(${how ?? "{}"})</script>`)) : body; a.writeHead(r.status, { ...head, "content-length": out.length }); a.end(out);
    } catch (e) { a.writeHead(502); a.end(String(e)); }
  }).listen(at);
  // First what the older game does with its pictures, one thing at a time on an empty page: and after each, does a second picture come?
  const parts = {
    nothing: () => {}, "a drawing": (g, w) => w.draw(g), "a painted canvas as its texture": (g, w) => { w.texture(g, w.painted(512)); w.draw(g); }, "a blank canvas as its texture": (g, w) => { w.texture(g, w.painted(512, false)); w.draw(g); },
    "pixels as its texture": (g, w) => { g.texImage2D(3553, 0, 6408, 512, 512, 0, 6408, 5121, new Uint8Array(512 * 512 * 4)); g.generateMipmap(3553); w.draw(g); }, "copied onto a painted canvas": (g, w) => { w.draw(g); w.painted(256).getContext("2d").drawImage(g.canvas, 0, 0); }, "read as a data address": (g, w) => { w.draw(g); g.canvas.toDataURL(); },
    "another given up before it": (g, w) => { const h = w.picture(); w.draw(h); h.getExtension("WEBGL_lose_context").loseContext(); w.draw(g); }, "itself given up": (g, w) => { w.draw(g); g.getExtension("WEBGL_lose_context").loseContext(); },
  };
  if (!process.env.PAGES) for (const [what, part] of Object.entries(parts)) try {
    await b.go(`http://127.0.0.1:${at}/empty?${encodeURIComponent(what)}`); await run((f) => { window.part = f; }, String(part));
    const told = await run(async () => {
      const w = { picture: () => { const c = document.createElement("canvas"); c.width = 480; c.height = 300; return c.getContext("webgl2", { alpha: true, depth: true, stencil: true, antialias: true, preserveDrawingBuffer: true }); }, painted: (n, paint = true) => { const c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d"); if (paint) { x.fillStyle = "#a63"; x.fillRect(0, 0, n, n); x.fillStyle = "#fff"; x.fillText("wood", 20, 40); } return c; }, texture: (g, c) => { g.bindTexture(3553, g.createTexture()); g.texImage2D(3553, 0, 6408, 6408, 5121, c); g.generateMipmap(3553); } };
      w.draw = (g) => { const p = g.createProgram(); for (const [k, t] of [[35633, "attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }"], [35632, "precision highp float; uniform sampler2D t; void main() { gl_FragColor = texture2D(t, gl_FragCoord.xy / 300.); }"]]) { const s = g.createShader(k); g.shaderSource(s, t); g.compileShader(s); g.attachShader(p, s); } g.linkProgram(p); g.getProgramInfoLog(p); g.useProgram(p); g.bindBuffer(34962, g.createBuffer()); g.bufferData(34962, new Float32Array([-1, -1, 3, -1, -1, 3]), 35044); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, 5126, false, 0, 0); g.drawArrays(4, 0, 3); };
      const g = w.picture(), t = performance.now(); let wrong = ""; try { (0, eval)(`(${window.part})`)(g, w); } catch (e) { wrong = ` (${e.name})`; } const second = w.picture(), ok = !!second?.getShaderPrecisionFormat(35633, 36338), d = (performance.now() - t) / 1000; await new Promise((r) => setTimeout(r, 400)); return `${d.toFixed(1)} s, the second picture ${ok ? "there" : "LOST"}, the first ${g.isContextLost() ? "lost" : "there"}${wrong}; ${window.notes.filter((x) => / took /.test(x)).join("; ")}`;
    }); console.log(`   after ${what}: ${told}`);
  } catch (e) { console.log(`   after ${what}: ${String(e).slice(0, 200)}`); }
  const pages = process.env.PAGES?.split(" ") ?? ["el-cabeza-nova.html", 'el-cabeza-nova.html?how={"unread":true}', "el-cabeza-luna.html", "new/?world=tienda"];
  for (const page of pages) try {
    await b.size(1280, 900); await b.go(`http://127.0.0.1:${at}${site.pathname}${page.replace(/=(\{.*\})/, (_, j) => `=${encodeURIComponent(j)}`)}`);
    if (/title=auto/.test(page)) { for (let i = 0; i < 80 && !(await run(() => !!document.querySelector(".ec-splash.menu-on"))); i++) await pause(250); await pause(1500); const [x, y] = await run((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, BEGIN); await b.click(x, y); await pause(10000); }
    await pause(16000); const [notes, text, canvases] = await run(() => [window.notes, document.body.innerText.replace(/\s+/g, " ").slice(0, 90), [...document.querySelectorAll("canvas")].map((c) => `${c.width} x ${c.height}`).join(", ")]);
    console.log(`-- ${page}\n     ${notes.slice(0, 40).join("\n     ")}\n     in the end: canvases ${canvases || "none"}; "${text}"`);
  } catch (e) { console.log(`-- ${page}: ${String(e).slice(0, 300)}`); }
  await b.end();
};
const inABrowser = async () => {
  const b = await driven(), { run } = b; console.log(`== ${b.name}`);
  /** Until the page says so, or for `s` seconds. */
  const until = async (f, s, ...a) => { const end = Date.now() + s * 1000; for (;;) { const v = await run(f, ...a); if (v || Date.now() > end) return v; await pause(250); } };
  /** Its middle, once it is there, has come to rest and nothing covers it. */
  const press = async (what, s = 60) => {
    const find = (q) => { const e = document.querySelector(q), r = e?.getBoundingClientRect(); if (!r?.width) return null; const x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y); return top && (e.contains(top) || top.contains(e)) ? [x, y] : null; }, end = Date.now() + s * 1000; let was = null, at = null;
    while (Date.now() < end) { at = await run(find, what); if (at && was && Math.hypot(at[0] - was[0], at[1] - was[1]) < 0.5) return b.click(...at); was = at; await pause(200); } throw new Error(`nothing to press: ${what}`);
  };
  const keep = async (name) => {
    const shot = await b.picture(); if (SHOTS) return writeFileSync(join(SHOTS, `story-${MAC}-${name}.png`), shot); if (process.platform !== "darwin") return;
    const dir = mkdtempSync(join(tmpdir(), "mac-")), [from, to] = ["a.png", "a.jpg"].map((f) => join(dir, f)); writeFileSync(from, shot); execFileSync("sips", ["-Z", "900", "-s", "format", "jpeg", "-s", "formatOptions", "55", from, "--out", to], { stdio: "ignore" });
    const all = readFileSync(to).toString("base64"), n = Math.ceil(all.length / 20000); for (let i = 0; i < n; i++) console.log(`PIC ${name} ${i + 1}/${n} ${all.slice(i * 20000, (i + 1) * 20000)}`);
  };
  /** How many colours the game's own picture has, in forty lines across it: read in the same breath as it's drawn, for a browser throws it away after. (Not by way of a painted canvas: on GitHub's Macs that keeps Safari waiting.) */
  const colours = () => run(() => new Promise((yes) => {
    const from = [...document.querySelectorAll("canvas")].sort((a, b) => b.width * b.height - a.width * a.height)[0], g = from.getContext("webgl2") ?? from.getContext("webgl"), w = g.drawingBufferWidth, h = g.drawingBufferHeight, px = new Uint8Array(w * 4); let n = 0, most = 0;
    const look = () => {
      if (!g.getParameter(g.FRAMEBUFFER_BINDING)) { const seen = new Set(); for (let y = 0; y < 40; y++) { g.readPixels(0, Math.floor(((y + 0.5) * h) / 40), w, 1, g.RGBA, g.UNSIGNED_BYTE, px); for (let i = 0; i < px.length; i += 36) seen.add(((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4)); } most = Math.max(most, seen.size); }
      if (++n > 40 || most > 90) yes(most); else requestAnimationFrame(look);
    }; requestAnimationFrame(look);
  }));
  /** What the page is at, for when it doesn't go on. */
  const stands = () => run(() => JSON.stringify({ wrong: window.wrong, full: !!(document.fullscreenElement ?? document.webkitFullscreenElement), seen: document.visibilityState, title: !!document.querySelector(".ec-splash"), canvases: document.querySelectorAll("canvas").length, text: document.body.innerText.replace(/\s+/g, " ").slice(0, 200) })).then((t) => console.log(`     as it stands: ${t}`), (e) => console.log(`     no word of it: ${e}`));
  /**
   * What this browser can do on this machine at all, asked of the site's first page, where nothing of the game is: GitHub's Macs are virtual ones, and Safari can't do everything there that it can on a real one
   * (it can neither paint a canvas nor read one back; found with `look`, below).
   * Returns what the story has to do without; `lend` then sees to it before "Begin".
   */
  const able = async () => {
    await b.go(HOME); const told = await run(async () => {
      const later = (ms) => new Promise((r) => setTimeout(r, ms)), lacks = [], said = [], can = (how) => { try { const x = document.createElement("canvas").getContext("2d", how); x.fillStyle = "#f80"; x.fillRect(0, 0, 9, 9); const y = document.createElement("canvas").getContext("2d", how); y.drawImage(x.canvas, 0, 0); return y.getImageData(4, 4, 1, 1).data[0] === 255; } catch { return false; } };
      const plain = can(), kept = can({ willReadFrequently: true }); said.push(`a canvas can be painted: ${plain ? "yes" : kept ? "only in memory" : "no"}`); if (!plain) lacks.push("canvas");
      // 3-D pictures as the older game's library asks for them, and with less. (One that's lost at once makes the library throw, and the page goes white.) And after one has been given up, as the game does with a trial one.
      const ask = { alpha: true, depth: true, stencil: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: "default", failIfMajorPerformanceCaveat: false }, good = {};
      const lives = (g) => !!g?.getShaderPrecisionFormat(35633, 36338), give = async (what, less = {}, kind = "webgl2") => { const g = document.createElement("canvas").getContext(kind, { ...ask, ...less }), at = lives(g); await later(250); good[what] = at && lives(g); said.push(`${what}: ${!g ? "none" : good[what] ? "there" : at ? "lost after a moment" : "lost at once"}`); return g; };
      await give("3-D as asked"); await give("without a stencil", { stencil: false }); await give("without smoothing", { antialias: false }); await give("without either", { stencil: false, antialias: false }); await give("webgl 1", {}, "webgl");
      (await give("one to give up", { stencil: false, antialias: false }))?.getExtension("WEBGL_lose_context")?.loseContext(); await give("right after that", { stencil: false, antialias: false }); await later(1000); await give("a second later", { stencil: false, antialias: false });
      if (!good["3-D as asked"]) { if (good["without a stencil"]) lacks.push("stencil"); else if (good["without smoothing"]) lacks.push("smoothing"); else if (good["without either"]) lacks.push("stencil", "smoothing"); } if (good["one to give up"] && !good["right after that"]) lacks.push("giving up");
      return { said, lacks };
    }); console.log(`     on this machine: ${told.said.join("; ")}${told.lacks.length ? `. So the story does without: ${told.lacks.join(", ")}` : ""}`); return told.lacks;
  };
  const lend = (lacks) => {
    const { getContext } = HTMLCanvasElement.prototype, less = { ...(lacks.includes("stencil") && { stencil: false }), ...(lacks.includes("smoothing") && { antialias: false }) };
    HTMLCanvasElement.prototype.getContext = function (kind, how) { return getContext.call(this, kind, kind === "2d" ? (lacks.includes("canvas") ? { ...how, willReadFrequently: true } : how) : { ...how, ...less }); };
    // (Nor can it read one back there: asked for as a data address, a canvas keeps it waiting for 15 seconds, and then all the page's 3-D pictures are lost. So they come out blank.)
    if (lacks.includes("canvas")) { HTMLCanvasElement.prototype.toDataURL = () => "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="; HTMLCanvasElement.prototype.toBlob = (yes) => setTimeout(() => yes(new Blob([], { type: "image/png" }))); }
    if (lacks.includes("giving up")) for (const { prototype: of } of [WebGLRenderingContext, WebGL2RenderingContext]) { const { getExtension } = of; of.getExtension = function (name) { return name === "WEBGL_lose_context" ? null : getExtension.call(this, name); }; }
  };
  try {
    await b.size(1280, 900);
    const lacks = await able(); await b.go(`${HOME}story/?title=auto`);
    ok("the story's link opens the older version", await until(() => location.pathname.endsWith("/el-cabeza-nova.html") && / · older version$/.test(document.title), 60), await run(() => `${location.href} ${document.title}`));
    // (Only now: Safari's driver says a page is there while it's still the short address, which leads on to this one.)
    await run(lend, lacks);
    // (A picture in a filter that doesn't come is wrong only if none is put in its place: tools/site.mjs, for Firefox.)
    await run(() => { window.wrong = []; window.lost = []; const { error } = console; console.error = (...a) => { wrong.push(`said: ${a.map(String).join(" ").slice(0, 300)}`); error(...a); }; addEventListener("error", ({ message, target: t }) => { if (t?.localName === "feImage") lost.push(t); else wrong.push(String(message || t?.src || t?.href || t?.localName)); }, true); addEventListener("unhandledrejection", (e) => wrong.push(String(e.reason))); });
    ok("its title comes up", await until(() => !!document.querySelector(".ec-splash.menu-on"), 90)); await pause(1500); await keep("title");
    console.log(`     its film: ${await run(() => { const v = document.querySelector(".ec-splash-video"); return `${v.currentSrc.split("/").pop()}, ${v.videoWidth} x ${v.videoHeight}, ${v.currentTime.toFixed(1)} s in`; })}`);
    await press(BEGIN); ok("Begin is heard", await until(() => window.ecTitle.sounds.some((s) => s.state === "running"), 10), await run(() => JSON.stringify(window.ecTitle.sounds)));
    { const there = await until((lid) => !document.querySelector(".ec-splash") && !!document.querySelector(lid), 120, LID); ok("and leads to the store", there); if (!there) await stands(); } await pause(1500); await keep("box");
    await press(LID); await pause(4000); await keep("store"); { const n = await colours(); ok("the store is drawn", n > 60, `${n} colours`); console.log(`     in ${n} colours`); }
    for (let i = 0; i < 5; i++) { await press(PIECE); if (await until((q) => !!document.querySelector(q)?.getBoundingClientRect().width, 8, DEMO)) break; }
    // (What the commercial, later on, keeps its film to. Safari's engine on Linux tells it wrongly: the film stands still there.)
    const clock = await run(async () => { const c = new AudioContext(); c.resume(); await new Promise((r) => setTimeout(r, 1500)); const { contextTime, performanceTime } = c.getOutputTimestamp(), by = [c.currentTime - contextTime, (performance.now() - performanceTime) / 1000]; c.close(); return [c.currentTime, ...by].map((x) => x.toFixed(2)); });
    if (MAC !== "webkit") ok("its sound tells the time", clock[0] > 0.5 && Math.abs(clock[1]) < 0.5 && Math.abs(clock[2]) < 0.5, `${clock}`); console.log(`     the sound ${clock[0]} s on; what is heard is ${clock[1]} s behind, and told ${clock[2]} s ago`);
    await press(DEMO); ok("and its first game begins", await until((q) => !!document.querySelector(q), 90, LESSON)); await pause(3000); await keep("game");
    // The commercial on the television, late in the story: its film keeps to its sound, so a silent one stands still. (Not in Safari's engine on Linux, whose sound tells the time wrongly.)
    const film = async () => {
      await b.go(`${HOME}el-cabeza-nova.html?scene=commercial`); await until(() => /tap to begin/i.test(document.body.innerText), 60); await pause(1000); await b.click(...(await run(() => [innerWidth / 2, innerHeight / 2])));
      const at = () => [...document.querySelectorAll("video")].find((v) => /den-spot/.test(v.currentSrc))?.currentTime ?? -1, is = await until(`() => { const t = (${at})(); return t > 2 && t; }`, 60);
      ok("the commercial's film runs", is > 2, `at ${await run(at)} s`); await keep("film");
    };
    const wrong = await run(() => [...window.wrong, ...lost.map((t) => t.getAttribute("href")).filter((h) => /^#/.test(h)).map((h) => `no ${h} in its filter`)]); ok("nothing went wrong on the way", !wrong.length, wrong.join(" | ")); if (MAC !== "webkit" && !lacks.length) await film();
  } catch (e) { await keep("fail").catch(() => {}); await stands(); throw e; } finally { await b.end(); }
};

const go = ([what, part]) => part().catch((e) => ok(`${what}, to its end`, false, String(e).slice(0, 500)));
await Promise.all((LOOK ? [["a look", look]] : MAC ? [["the story", inABrowser]] : [["the first page", first], ["the new version", newest], ["an older page", older]]).map(go));
// (By itself: with four pages at once, drawn without a graphics chip, one waited past its minute for a button to hold still.)
if (!MAC) await go(["the story", story]);
await browser?.close();
console.log(failed ? `${failed} failed` : LOOK ? "Looked at" : "All passed");
process.exit(failed ? 1 : 0);
