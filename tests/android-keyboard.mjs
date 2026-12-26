/* The on-screen keyboard over a name being typed, on a real Android (user,
   with a phone's screen recording: "When renaming a preset or a ruleset and
   you click in the text field on a slab phone, the keyboard comes up but
   you can't type anything and you can't see anything because the keyboard
   is covering the text box. So, in these sorts of situations, the text box
   should slide up to where you can see what you're typing.").

   No browser on a desk has an on-screen keyboard, so this one runs on CI's
   Android emulator (.github/workflows/deploy-pages.yml, android-keyboard),
   driving the pages over adb and Chrome's DevTools: the recording's own
   screen (the Lab's De Stijl, a game ended, Keep these rules), in Chrome,
   in a tab and in full screen, and in the app. The keyboard's place is
   Android's own word for it (dumpsys window), not the page's.

   node tests/android-keyboard.mjs [chrome-tab] [chrome-full] [app]
     SITE    dist/ (served here, reached from the phone as localhost)
     APK     the app, a copy built with its pages open to DevTools
     OUT     where the pictures go
     FACTS=1 say what each one tells the page of the keyboard; fail nothing */
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const SITE = process.env.SITE || "dist", APK = process.env.APK || "", OUT = process.env.OUT || "android-keyboard";
const FACTS = process.env.FACTS === "1";
const PORT = 8123, CHROME = "com.android.chrome", APP = "io.github.l0jik.elcabeza";
mkdirSync(OUT, { recursive: true });
let fails = 0;
const check = (name, ok, extra = "") => { console.log(`  ${ok ? "ok  " : FACTS ? "no  " : "FAIL"} ${name}${!ok && extra ? "  " + extra : ""}`); if (!ok && !FACTS) fails++; return ok; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const poll = async (fn, ms = 20000, step = 250) => { const end = Date.now() + ms; for (;;) { let v = null; try { v = await fn(); } catch (e) { v = null; } if (v) return v; if (Date.now() > end) return null; await sleep(step); } };
const adb = (...args) => execFileSync("adb", args, { encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "pipe"] });
const sh = (cmd) => { try { return adb("shell", cmd); } catch (e) { return `${e.stdout || ""}${e.stderr || ""}`; } };
const picture = (name) => { try { writeFileSync(join(OUT, `${name}.png`), execFileSync("adb", ["exec-out", "screencap", "-p"], { maxBuffer: 1 << 26 })); } catch (e) { console.log(`  (no picture ${name}: ${e.message})`); } };

/* ------------------------------------------------ the site, for the phone */
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".opus": "audio/ogg", ".mp4": "video/mp4", ".webm": "video/webm", ".webmanifest": "application/manifest+json" };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  const file = join(SITE, path);
  if (!existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "content-length": statSync(file).size });
  createReadStream(file).pipe(res);
});

/* ---------------------------------------------------- a page, over DevTools */
async function connect(port, match = () => true) {
  const target = await poll(async () => {
    const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    return list.find((t) => t.type === "page" && match(t));
  }, 90000, 1000);
  if (!target) throw new Error("no page to drive");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error("DevTools refused")); });
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); const w = d.id && waiting.get(d.id); if (w) { waiting.delete(d.id); if (d.error) w.no(new Error(d.error.message)); else w.ok(d.result); } };
  const send = (method, params = {}) => new Promise((ok, no) => { const n = ++id; waiting.set(n, { ok, no }); ws.send(JSON.stringify({ id: n, method, params })); setTimeout(() => { if (waiting.delete(n)) no(new Error(`${method}: no answer`)); }, 60000); });
  const run = async (fn, ...args) => {
    const r = await send("Runtime.evaluate", { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true, userGesture: false });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text);
    return r.result.value;
  };
  const tap = async (x, y) => {
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await sleep(60);
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  return { send, run, tap, close: () => ws.close() };
}
const middle = (page, id) => page.run((id) => { const e = document.querySelector(`[data-testid="${id}"]`); if (!e) return null; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; }, id);
const click = (page, id) => page.run((id) => { const e = document.querySelector(`[data-testid="${id}"]`); if (!e) return false; e.click(); return true; }, id);
const has = (page, id) => page.run((id) => !!document.querySelector(`[data-testid="${id}"]`), id);

// Before the page's own scripts: the browser tests' hooks, a player who's
// past the story, and a note kept of whatever the page is told of its size.
const BEFORE = `(() => {
  window.__EC_TEST_HOOKS__ = true;
  try {
    localStorage.setItem("el-cabeza:story", JSON.stringify({ owned: true, storeGone: true, ended: true }));
    localStorage.setItem("el-cabeza:check-alert", "0");
    localStorage.setItem("el-cabeza:singularity-seen", "1");
    localStorage.removeItem("el-cabeza:configurations");
  } catch (e) {}
  const t0 = performance.now(), log = (window.__kbd = []);
  const say = (what) => { const v = window.visualViewport, k = navigator.virtualKeyboard; log.push([Math.round(performance.now() - t0), what, innerHeight, v ? Math.round(v.height) : null, v ? Math.round(v.offsetTop) : null, k ? Math.round(k.boundingRect.height) : null].join(" ")); };
  addEventListener("resize", () => say("resize"));
  if (window.visualViewport) { visualViewport.addEventListener("resize", () => say("vv.resize")); visualViewport.addEventListener("scroll", () => say("vv.scroll")); }
  if (navigator.virtualKeyboard) navigator.virtualKeyboard.addEventListener("geometrychange", () => say("keyboard"));
  document.addEventListener("fullscreenchange", () => say(document.fullscreenElement ? "full" : "out"));
  document.addEventListener("focusin", (e) => say("focus " + ((e.target && e.target.getAttribute && e.target.getAttribute("data-testid")) || "?")));
  document.addEventListener("focusout", () => say("blur"));
  window.__kbdSay = say;
})()`;

const place = (page) => page.run(() => {
  const at = (id) => { const e = document.querySelector(`[data-testid="${id}"]`); if (!e) return null; const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; };
  const v = window.visualViewport, k = navigator.virtualKeyboard, probe = document.createElement("div");
  probe.style.cssText = "position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);height:env(keyboard-inset-height,0px)";
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe), env = { top: cs.paddingTop, bottom: cs.paddingBottom, keyboard: cs.height };
  probe.remove();
  return { inner: [innerWidth, innerHeight], dpr: devicePixelRatio, full: !!document.fullscreenElement, vv: v ? { h: Math.round(v.height), top: Math.round(v.offsetTop), scale: v.scale } : null, vk: k ? { overlays: k.overlaysContent, h: Math.round(k.boundingRect.height), y: Math.round(k.boundingRect.y) } : null, env,
    card: at("victory-placard"), field: at("victory-keep-name"), save: at("victory-keep-save"), canvas: (() => { const c = document.querySelector("canvas"); if (!c) return null; const r = c.getBoundingClientRect(); return { top: Math.round(r.top), h: Math.round(r.height) }; })(),
    active: document.activeElement && document.activeElement.getAttribute("data-testid"), value: (document.querySelector('[data-testid="victory-keep-name"]') || {}).value };
});
// Where Android says its keyboard is: { top, bottom } in the screen's own pixels, or null when it's away.
function keyboard() {
  const w = sh("dumpsys window");
  const m = [...w.matchAll(/InsetsSource[^\n]*type=ime[^\n]*?frame=\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\][^\n]*?visible=(true|false)/g)].map((x) => ({ top: +x[2], bottom: +x[4], shown: x[5] === "true" }));
  const up = m.find((x) => x.shown && x.bottom > x.top);
  return up ? { top: up.top, bottom: up.bottom } : null;
}

/* ------------------------------------------- the recording's screen, again */
async function endedGame(page, url) {
  await page.send("Page.enable");
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: BEFORE });
  await page.send("Page.navigate", { url });
  if (!(await poll(() => has(page, "reality-gate"), 120000))) throw new Error("the Lab never opened");
  if (!(await has(page, "gate-sheet"))) { await poll(() => click(page, "gate-nova"), 10000); await poll(() => has(page, "gate-sheet"), 15000); }
  await click(page, "gate-law-slide");
  await click(page, "gate-play");
  if (!(await poll(() => page.run(() => window.__EC_TEST_ARMED__ === true), 60000))) throw new Error("no game begun");
  await sleep(1500);
  const dark = await page.run(() => (document.querySelector('[data-testid="turn-status"]') || document.body).getAttribute("data-side") === "dark");
  const T = (id, owner, row, col) => ({ id, type: "turrito", owner, row, col, w: 1, h: 1, z: 1 }), C = (id, owner, row, col) => ({ ...T(id, owner, row, col), type: "cabeza" });
  await page.run((l) => window.__EC_TEST_SET_PIECES__(l), [C("dark-cabeza", "dark", dark ? 8 : 4, 4), T("dark-turrito", "dark", 0, 0), C("light-cabeza", "light", dark ? 5 : 1, 6), T("light-turrito", "light", 9, 9)]);
  await sleep(800);
  const up = () => page.run(() => (document.querySelector('[data-testid="victory-backdrop"]') || document.body).getAttribute("data-open") === "true");
  for (let i = 0; i < 12 && !(await up()); i++) { await page.run((id, dir) => window.__EC_TEST_MOVE__(id, dir), dark ? "dark-cabeza" : "light-cabeza", dark ? "S" : "N"); await poll(up, 5000); }
  if (!(await up())) throw new Error("the game never ended");
  await sleep(1500);
}
async function naming(page, tag, { full }) {
  if (full) {
    // (A finger's tap where nothing's under it but the card's own ground: the game goes full screen by itself.)
    const card = await middle(page, "victory-placard");
    await page.tap(card.x, (await place(page)).card.top + 24);
    check("the page is full screen", !!(await poll(() => page.run(() => !!document.fullscreenElement), 15000)));
    await sleep(2500);
  }
  picture(`${tag}-1-card`);
  console.log("  before:", JSON.stringify(await place(page)));
  await page.run(() => window.__kbdSay("tap"));
  const b = await middle(page, "victory-keep-rules");
  await page.tap(b.x, b.y);
  await poll(() => has(page, "victory-keep-name"), 8000);
  const came = await poll(() => keyboard(), 6000, 400);
  if (!came) { const f = await middle(page, "victory-keep-name"); console.log("  (no keyboard with the field opened: tapped in it)"); await page.tap(f.x, f.y); await poll(() => keyboard(), 6000, 400); }
  await sleep(1500);
  const kb = keyboard(), at = await place(page);
  picture(`${tag}-2-keyboard`);
  console.log("  keyboard up:", JSON.stringify(at));
  console.log("  Android's keyboard:", JSON.stringify(kb), kb ? `(from ${Math.round(kb.top / at.dpr)} CSS px of the screen)` : "");
  console.log("  what the page was told [ms, what, innerHeight, visual viewport's height, its top, keyboard's height]:\n    " + (await page.run(() => window.__kbd.slice(-24))).join("\n    "));
  return { kb, at };
}
// The keyboard's top on the page, in the page's own pixels: the screen's less where the page begins (a tab's bar).
const pageTop = async (page, full) => { if (full) return 0; const m = await page.run(() => ({ sh: screen.height, ih: innerHeight })); return Math.max(0, m.sh - m.ih); };

async function typing(page, tag) {
  const was = (await place(page)).value;
  sh("input text Duel");
  await sleep(1200);
  const now = await place(page);
  picture(`${tag}-3-typed`);
  check("what's typed shows in the field", !!now.value && now.value !== was && /Duel/.test(now.value), JSON.stringify({ was, now: now.value }));
  return now;
}

async function scenario(tag, open, { full }) {
  console.log(tag);
  let page = null;
  try {
    page = await open();
    const { kb, at } = await naming(page, tag, { full });
    if (check("the keyboard is up", !!kb)) {
      const top = kb.top / at.dpr - (await pageTop(page, full));
      check("the field is above the keyboard", at.field && at.field.top >= 0 && at.field.bottom <= top + 1, `field ${JSON.stringify(at.field)}, keyboard from ${Math.round(top)}`);
      check("...and Save", at.save && at.save.bottom <= top + 1, `Save ${JSON.stringify(at.save)}, keyboard from ${Math.round(top)}`);
    }
    await typing(page, tag);
    if (FACTS) {
      // What the page would be told if it asked to look after the keyboard itself.
      await page.run(() => { document.activeElement && document.activeElement.blur(); });
      await sleep(1500);
      const asked = await page.run(() => { if (!navigator.virtualKeyboard) return false; navigator.virtualKeyboard.overlaysContent = true; window.__kbdSay("asked"); return true; });
      console.log("  VirtualKeyboard:", asked);
      const f = await middle(page, "victory-keep-name");
      if (f) { await page.tap(f.x, f.y); await poll(() => keyboard(), 6000, 400); await sleep(1500); }
      picture(`${tag}-4-asked`);
      console.log("  asked, keyboard up:", JSON.stringify(await place(page)), "Android's:", JSON.stringify(keyboard()));
      console.log("    " + (await page.run(() => window.__kbd.slice(-12))).join("\n    "));
    }
    sh("input keyevent 66");
    await sleep(1200);
    check("Enter keeps it", await has(page, "victory-kept"));
  } catch (e) {
    check(`${tag} ran`, false, e.message);
    picture(`${tag}-failed`);
  } finally { if (page) page.close(); }
}

/* -------------------------------------------------------------- the phones */
async function inChrome() {
  sh(`am force-stop ${CHROME}`);
  await sleep(1000);
  sh(`am start -a android.intent.action.VIEW -d http://localhost:${PORT}/robots.txt ${CHROME}`);
  await sleep(6000);
  adb("forward", "tcp:9333", "localabstract:chrome_devtools_remote");
  const page = await connect(9333, (t) => /localhost/.test(t.url));
  await endedGame(page, `http://localhost:${PORT}/el-cabeza-lab.html?theme=destijl`);
  return page;
}
async function inApp() {
  sh(`am force-stop ${APP}`);
  sh(`am start -W -n ${APP}/.MainActivity`);
  await sleep(8000);
  const socket = await poll(() => (sh("cat /proc/net/unix").match(/webview_devtools_remote_\d+/) || [])[0], 60000, 1000);
  if (!socket) throw new Error("the app's page can't be driven (a copy built for it?)");
  adb("forward", "tcp:9334", `localabstract:${socket}`);
  const page = await connect(9334);
  await endedGame(page, "https://localhost/el-cabeza-lab.html?theme=destijl");
  return page;
}

const want = process.argv.slice(2), on = (n) => !want.length || want.includes(n);
console.log("Android", sh("getprop ro.build.version.release").trim(), "API", sh("getprop ro.build.version.sdk").trim(), sh("getprop ro.build.fingerprint").trim());
for (const p of [CHROME, "com.google.android.webview", "com.google.android.inputmethod.latin", "com.android.inputmethod.latin"]) { const v = (sh(`dumpsys package ${p}`).match(/versionName=(\S+)/) || [])[1]; console.log(" ", p, v || "(none)"); }
// A phone the size of the recording's, its keyboard shown though the emulator has keys of its own.
sh("wm size 1080x2364"); sh("wm density 440");
sh("settings put secure show_ime_with_hard_keyboard 1");
sh("settings put system accelerometer_rotation 0"); sh("settings put system user_rotation 0");
sh("svc power stayon true"); sh("input keyevent 82");
console.log("  screen", sh("wm size").trim().replace(/\n/g, ", "), sh("wm density").trim().replace(/\n/g, ", "), "| keyboard:", sh("settings get secure default_input_method").trim());
await new Promise((r) => server.listen(PORT, "127.0.0.1", r));
adb("reverse", `tcp:${PORT}`, `tcp:${PORT}`);
if (on("chrome-tab") || on("chrome-full")) {
  sh(`pm grant ${CHROME} android.permission.POST_NOTIFICATIONS`);
  sh(`am set-debug-app --persistent ${CHROME}`);
  sh(`echo "chrome --disable-fre --no-first-run --no-default-browser-check" > /data/local/tmp/chrome-command-line`);
  sh("chmod 644 /data/local/tmp/chrome-command-line");
}
if (on("chrome-tab")) await scenario("chrome-tab", inChrome, { full: false });
if (on("chrome-full")) await scenario("chrome-full", inChrome, { full: true });
if (on("app")) {
  if (APK) console.log(adb("install", "-r", APK).trim());
  await scenario("app", inApp, { full: false });
}
server.close();
console.log(fails ? `\nANDROID KEYBOARD FAILED (${fails})` : FACTS ? "\nANDROID KEYBOARD: FACTS SAID" : "\nANDROID KEYBOARD PASSED");
process.exit(fails ? 1 : 0);
