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
   (all three, or only those named, each as many times as it's named: what
   goes wrong one time in ten is looked for that way)
     SITE    dist/ (served here, reached from the phone as localhost)
     APK     the app, a copy built with its pages open to DevTools
     OUT     where the pictures go
     THUMBS  this many pixels wide, in the log too, as text (a log can be
             read where the pictures can't be fetched)
     FACTS=1 say what each one tells the page of the keyboard; fail nothing */
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const SITE = process.env.SITE || "dist", APK = process.env.APK || "", OUT = process.env.OUT || "android-keyboard";
const FACTS = process.env.FACTS === "1";
const PORT = 8123, CHROME = "com.android.chrome", APP = "io.github.l0jik.elcabeza";
const want = process.argv.slice(2), again = new Set(want).size < want.length;
mkdirSync(OUT, { recursive: true });
let fails = 0;
const check = (name, ok, extra = "") => { console.log(`  ${ok ? "ok  " : FACTS ? "no  " : "FAIL"} ${name}${!ok && extra ? "  " + extra : ""}`); if (!ok && !FACTS) fails++; return ok; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const poll = async (fn, ms = 20000, step = 250) => { const end = Date.now() + ms; for (;;) { let v = null; try { v = await fn(); } catch (e) { v = null; } if (v) return v; if (Date.now() > end) return null; await sleep(step); } };
const adb = (...args) => execFileSync("adb", args, { encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "pipe"] });
const sh = (cmd) => { try { return adb("shell", cmd); } catch (e) { return `${e.stdout || ""}${e.stderr || ""}`; } };
const SMALL = "import sys,base64,io\nfrom PIL import Image\ni=Image.open(sys.argv[1]).convert('RGB')\nw=int(sys.argv[2])\ni=i.resize((w,round(i.height*w/i.width)))\nb=io.BytesIO()\ni.save(b,'JPEG',quality=66)\nsys.stdout.write(base64.b64encode(b.getvalue()).decode())";
const picture = (name) => {
  const file = join(OUT, `${name}.png`);
  try { writeFileSync(file, execFileSync("adb", ["exec-out", "screencap", "-p"], { maxBuffer: 1 << 26 })); } catch (e) { console.log(`  (no picture ${name}: ${e.message})`); return; }
  if (!Number(process.env.THUMBS) || (again && !/-failed$/.test(name))) return; // (the same part over and over: only what went wrong)
  try { const b = execFileSync("python3", ["-c", SMALL, file, String(process.env.THUMBS)], { encoding: "utf8", maxBuffer: 1 << 24 }), parts = b.match(/.{1,3000}/g) || []; parts.forEach((t, i) => console.log(`THUMB ${name} ${i + 1}/${parts.length} ${t}`)); } catch (e) { console.log(`  (no small one of ${name}: ${String(e.message).split("\n")[0]})`); }
};

/* ------------------------------------------------ the site, for the phone */
const TYPES = { ".html": "text/html; charset=utf-8", ".txt": "text/plain", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".opus": "audio/ogg", ".mp4": "video/mp4", ".webm": "video/webm", ".webmanifest": "application/manifest+json" };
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
  // (The browser quitting, or the page crashing, said at once: every question after it goes unanswered.)
  let lost = null;
  const lose = (why) => { lost = lost || why; for (const w of waiting.values()) w.no(new Error(lost)); waiting.clear(); };
  ws.onclose = () => lose("the browser quit");
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === "Inspector.targetCrashed") lose("the page crashed"); if (d.method === "Inspector.detached") lose(`the page let go: ${d.params && d.params.reason}`); const w = d.id && waiting.get(d.id); if (w) { waiting.delete(d.id); if (d.error) w.no(new Error(d.error.message)); else w.ok(d.result); } };
  const send = (method, params = {}) => new Promise((ok, no) => { if (lost) { no(new Error(lost)); return; } const n = ++id; waiting.set(n, { ok, no }); ws.send(JSON.stringify({ id: n, method, params })); setTimeout(() => { if (waiting.delete(n)) no(new Error(`${method}: no answer`)); }, 60000); });
  const run = async (fn, ...args) => {
    const r = await send("Runtime.evaluate", { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true, userGesture: false });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text);
    return r.result.value;
  };
  // A finger on the glass, at a place on the page: where the page begins on the screen is read off the last touch.
  const tap = async (x, y) => {
    const o = (await run(() => ({ at: window.__at || [0, 0], dpr: devicePixelRatio, pan: window.visualViewport ? visualViewport.offsetTop : 0 })));
    sh(`input tap ${Math.round((x + o.at[0]) * o.dpr)} ${Math.round((y - o.pan + o.at[1]) * o.dpr)}`);
    await sleep(150);
  };
  await send("Inspector.enable").catch(() => {});
  return { send, run, tap, lost: () => lost, close: () => ws.close() };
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
    if (window.__tabOnly) localStorage.setItem("elcabeza-device:no-auto-fullscreen", "1"); else localStorage.removeItem("elcabeza-device:no-auto-fullscreen");
  } catch (e) {}
  addEventListener("pointerdown", (e) => { window.__at = [e.screenX - e.clientX, e.screenY - (e.clientY - (window.visualViewport ? visualViewport.offsetTop : 0))]; window.__down = [Math.round(e.clientX), Math.round(e.clientY), (e.target.getAttribute && e.target.getAttribute("data-testid")) || e.target.tagName]; }, true);
  const t0 = performance.now(), log = (window.__kbd = []);
  const say = (what) => { const v = window.visualViewport, k = navigator.virtualKeyboard; log.push([Math.round(performance.now() - t0), what, innerHeight, v ? Math.round(v.height) : null, v ? Math.round(v.offsetTop) : null, k ? Math.round(k.boundingRect.height) : null].join(" ")); };
  addEventListener("resize", () => say("resize"));
  if (window.visualViewport) { visualViewport.addEventListener("resize", () => say("vv.resize")); visualViewport.addEventListener("scroll", () => say("vv.scroll")); }
  if (navigator.virtualKeyboard) navigator.virtualKeyboard.addEventListener("geometrychange", () => say("keyboard"));
  document.addEventListener("fullscreenchange", () => say(document.fullscreenElement ? "full" : "out"));
  document.addEventListener("focusin", (e) => say("focus " + ((e.target && e.target.getAttribute && e.target.getAttribute("data-testid")) || "?")));
  document.addEventListener("focusout", () => say("blur"));
  // (Each press and what it came to, with where the card stood then: a card that moves between the finger's touch and its click takes the press elsewhere.)
  for (const kind of ["pointerdown", "pointerup", "pointercancel", "click"]) addEventListener(kind, (e) => { const c = document.querySelector('[data-testid="victory-placard"]'), t = e.target; say(kind + " " + ((t && t.getAttribute && (t.getAttribute("data-testid") || t.tagName)) || "?") + " at " + Math.round(e.clientX) + "," + Math.round(e.clientY) + (c ? ", the card's top " + Math.round(c.getBoundingClientRect().top) : "")); }, true);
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
async function endedGame(page, url, { tabOnly = false } = {}) {
  await page.send("Page.enable");
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__tabOnly = ${tabOnly};${BEFORE}` });
  await page.send("Page.navigate", { url });
  const opened = await poll(() => page.lost() || has(page, "reality-gate"), 120000);
  if (page.lost()) throw new Error(`${page.lost()} as the Lab opened`);
  if (!opened) throw new Error("the Lab never opened");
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
const windows = () => { const w = sh("dumpsys window"), m = sh("dumpsys input_method"); return [(w.match(/mCurrentFocus=[^\n]*/) || [""])[0], ...(m.match(/mInputShown=\w+|mImeWindowVis=\S+/g) || []).slice(0, 2)].join(" "); };
/* Whether Android itself went down meanwhile (its system process, and
   everything with it; it starts again by itself): what it says it died of.
   No fault of the page's, which may not even have been opened. */
const systemDown = () => {
  const l = sh("logcat -b crash -d").split("\n"), i = l.findIndex((x) => /FATAL EXCEPTION IN SYSTEM PROCESS/.test(x));
  return i < 0 ? "" : (l[i + 1] || l[i]).replace(/^.*AndroidRuntime:\s*/, "").trim().slice(0, 260);
};
/* Why a program on the phone went away, as Android has it: its last
   processes to go, each with the reason (a crash, its memory wanted
   elsewhere), and what's in the phone's log of it. */
const whyGone = (pkg) => {
  const lines = (cmd, of, n) => sh(cmd).split("\n").map((l) => l.trim()).filter((l) => of.test(l)).slice(-n);
  const ended = sh(`dumpsys activity exit-info ${pkg}`).split("\n").map((l) => l.trim()).filter((l) => /^(timestamp|process|importance)=/.test(l)).slice(0, 12);
  return [`${pkg} ${sh(`pidof ${pkg}`).trim() ? "is running" : "isn't running"}; its last processes to go:`, ...(ended.length ? ended : ["(none noted)"]),
    "the phone's own events:", ...lines("logcat -b events -d -t 6000", /\b(am_(kill|crash|proc_died|anr|low_memory)|killinfo)\b/, 10),
    "crashes:", ...lines("logcat -b crash -d -t 400", /./, 40),
    "its log:", ...lines("logcat -d -t 8000", /GPU process|gpu_|FATAL|Fatal|lowmemorykiller|lmkd|tombstone|chromium|SwiftShader|eglCodec|Zygote.*(exited|signal)/, 40)].map((l) => l.slice(0, 260));
};
// (Drawn, on a machine with no graphics, some time after the page has it so.)
const drawn = async (page) => { await page.run(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))).catch(() => {}); await sleep(1500); };
const told = (page, k = 20) => page.run((k) => window.__kbd.slice(-k), k);
/* Whether something on the page stands clear above Android's keyboard, in
   the screen's own pixels; in Chrome's full screen, above the bar of its own
   it may lay over that too (saved passwords, cards, addresses: 48 px and a
   shadow, not always there, and nothing says so but a press that misses). */
async function clear(page, name, ids, spare = 0) {
  const kb = await poll(() => keyboard(), 6000, 400);
  if (!check(`${name}: the keyboard is up`, !!kb, windows())) return false;
  await sleep(1200);
  // (Chrome says so in a step or two, and the slide follows: a second or more here, a machine with no graphics.)
  for (const id of ids) {
    let r = null, now = kb;
    const ok = await poll(async () => {
      now = keyboard() || kb;
      r = await page.run((id) => { const e = document.querySelector(`[data-testid="${id}"]`); if (!e) return null; const b = e.getBoundingClientRect(), y = (window.__at || [0, 0])[1], v = window.visualViewport ? visualViewport.offsetTop : 0; return { top: Math.round((b.top - v + y) * devicePixelRatio), bottom: Math.round((b.bottom - v + y) * devicePixelRatio) }; }, id);
      return !!r && r.top >= 0 && r.bottom <= now.top - spare * 2.75;
    }, 8000, 400);
    check(`...${id.replace(/^victory-keep-/, "")} in view above it`, !!ok, `${JSON.stringify(r)}, the keyboard from ${now.top}${spare ? `, ${spare} px kept above it` : ""}`);
  }
  return true;
}
async function scenario(tag, open, { full, pkg }) {
  console.log(tag);
  let page = null;
  try {
    page = await open();
    // A finger on the card's own ground, by its title: the game goes full screen by itself, where it may.
    const at0 = await place(page), top = at0.card.top + 40, x = at0.inner[0] / 2;
    const screen = (sh("wm size").match(/Override size: \d+x(\d+)/) || sh("wm size").match(/size: \d+x(\d+)/) || [0, 0])[1];
    sh(`input tap ${Math.round(x * at0.dpr)} ${Math.round(screen * 0.36)}`);
    await sleep(800);
    if (full) check("the page is in full screen", !!(await poll(() => page.run(() => !!document.fullscreenElement), 15000)), windows());
    await sleep(2500);
    await page.tap(x, top); // (and where the page is on the screen now)
    await sleep(600);
    await drawn(page); picture(`${tag}-1-card`);
    console.log("  the card up:", JSON.stringify(await place(page)), "the page's place", JSON.stringify(await page.run(() => [window.__at, window.__down])), windows());
    await page.run(() => window.__kbdSay("tap"));
    let b = await middle(page, "victory-keep-rules");
    await page.tap(b.x, b.y);
    if (!(await poll(() => has(page, "victory-keep-name"), 8000))) throw new Error(`Keep these rules, tapped: no field (${JSON.stringify(await page.run(() => window.__down))})`);
    if (!(await poll(() => keyboard(), 5000, 400))) { console.log("  (no keyboard as the field opened: a tap in it)", windows()); b = await middle(page, "victory-keep-name"); await page.tap(b.x, b.y); }
    const spare = full ? 52 : 0, up = await clear(page, "Keep these rules", ["victory-keep-name", "victory-keep-save"], spare);
    await drawn(page); picture(`${tag}-2-keyboard`);
    console.log("  keyboard up:", JSON.stringify(await place(page)));
    console.log("  Android's:", JSON.stringify(keyboard()), windows());
    console.log("  what the page was told [ms, what, innerHeight, visual viewport's height, its top, keyboard's height]:\n    " + (await told(page)).join("\n    "));
    const value = async () => (await place(page)).value;
    if (up) {
      // One of its own keys (the middle of it: a letter), then a word.
      // (Waited for, and pressed again if nothing came of it: Gboard lays
      // itself out afresh now and then, "Keyboard font size updated" over
      // it, and a press just then is lost; run 52039425714, Android 16.)
      const was = await value(), w = at0.inner[0] * at0.dpr;
      let one = null, presses = 0;
      while (!one && presses < 3) {
        const kb = keyboard();
        presses++;
        if (kb) sh(`input tap ${Math.round(w / 2)} ${Math.round(kb.top + (kb.bottom - kb.top) * 0.45)}`);
        one = await poll(async () => { const v = await value(); return v && v !== was ? v : null; }, 5000, 400);
      }
      check(`a key of its own types${presses > 1 ? ` (pressed ${presses} times)` : ""}`, !!one, JSON.stringify({ was, is: await value(), presses }));
    }
    sh("input text Duel");
    await sleep(1200);
    check("what's typed is in the field", /Duel/.test((await value()) || ""), JSON.stringify(await value()));
    await clear(page, "typed", ["victory-keep-name", "victory-keep-save"], spare);
    await drawn(page); picture(`${tag}-3-typed`);
    // The keyboard put away with Back, the field still chosen; then a tap in it again.
    const lifted = (await place(page)).card;
    sh("input keyevent 4");
    await poll(() => !keyboard(), 6000, 300);
    // (Its glide, a frame or two a second on a machine with no graphics.)
    const mid = (at) => !!at.card && Math.abs((at.card.top + at.card.bottom) / 2 - at.inner[1] / 2) < 4;
    const back = await poll(async () => mid(await place(page)), 12000, 500), down = await place(page);
    console.log("  put away:", JSON.stringify(down.card), "(was", JSON.stringify(lifted) + ")", windows());
    check("the keyboard put away: the card back in the middle", !!back, JSON.stringify(down));
    b = await middle(page, "victory-keep-name");
    if (b) { await page.tap(b.x, b.y); await clear(page, "tapped again", ["victory-keep-name", "victory-keep-save"], spare); }
    b = await middle(page, "victory-keep-save");
    if (b) await page.tap(b.x, b.y);
    if (!check("Save, tapped where it stands: kept", !!(await poll(() => has(page, "victory-kept"), 5000)), JSON.stringify(await page.run(() => window.__down)))) {
      console.log("  what came of the tap:\n    " + (await told(page, 26)).join("\n    "));
      console.log("  and now:", JSON.stringify(await place(page)), JSON.stringify(keyboard()));
      picture(`${tag}-save-failed`);
    }
    await sleep(1200);
    await drawn(page); picture(`${tag}-4-kept`);
  } catch (e) {
    const down = systemDown();
    check(`${tag} ran`, false, `${down ? `ANDROID ITSELF WENT DOWN (${down}); ` : ""}${e.message} ${windows()}`);
    console.log("    " + whyGone(pkg).join("\n    "));
    picture(`${tag}-failed`);
  } finally { if (page) page.close(); }
}

/* -------------------------------------------------------------- the phones */
async function inChrome(tabOnly) {
  sh(`am force-stop ${CHROME}`);
  await sleep(1000);
  sh(`am start -a android.intent.action.VIEW -d http://localhost:${PORT}/robots.txt ${CHROME}`);
  await sleep(6000);
  adb("forward", "tcp:9333", "localabstract:chrome_devtools_remote");
  const page = await connect(9333, (t) => /localhost/.test(t.url));
  await endedGame(page, `http://localhost:${PORT}/el-cabeza-lab.html?theme=destijl`, { tabOnly });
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

const on = (n) => !want.length || want.includes(n), times = (n) => (want.length ? want.filter((w) => w === n).length : 1);
console.log("Android", sh("getprop ro.build.version.release").trim(), "API", sh("getprop ro.build.version.sdk").trim(), sh("getprop ro.build.fingerprint").trim());
for (const p of [CHROME, "com.google.android.webview", "com.google.android.inputmethod.latin", "com.android.inputmethod.latin"]) { const v = (sh(`dumpsys package ${p}`).match(/versionName=(\S+)/) || [])[1]; console.log(" ", p, v || "(none)"); }
// A phone the size of the recording's, its keyboard shown though the emulator has keys of its own.
sh("wm size 1080x2364"); sh("wm density 440");
sh("settings put secure show_ime_with_hard_keyboard 1");
sh("settings put secure immersive_mode_confirmations confirmed"); // (its first "Viewing full screen" note, over everything)
// ...with a camera in its screen, and the phone's words set large, as the recording's are.
if (process.env.CUTOUT) sh(`cmd overlay enable-exclusive --category com.android.internal.display.cutout.emulation.${process.env.CUTOUT}`);
if (process.env.FONT_SCALE) sh(`settings put system font_scale ${process.env.FONT_SCALE}`);
// ...and the recording's navigation bar, with its buttons (taller than the gestures' line).
if (process.env.BUTTONS === "1") { sh("cmd overlay enable com.android.internal.systemui.navbar.threebutton"); await sleep(4000); console.log("  navigation:", /\[x\] com\.android\.internal\.systemui\.navbar\.threebutton/.test(sh("cmd overlay list")) ? "three buttons" : "gestures"); }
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
for (let i = 0; i < times("chrome-tab"); i++) await scenario("chrome-tab", () => inChrome(true), { full: false, pkg: CHROME });
for (let i = 0; i < times("chrome-full"); i++) await scenario("chrome-full", () => inChrome(false), { full: true, pkg: CHROME });
if (on("app")) {
  if (APK) console.log(adb("install", "-r", APK).trim());
  for (let i = 0; i < times("app"); i++) await scenario("app", inApp, { full: false, pkg: APP });
}
server.close();
console.log(fails ? `\nANDROID KEYBOARD FAILED (${fails})` : FACTS ? "\nANDROID KEYBOARD: FACTS SAID" : "\nANDROID KEYBOARD PASSED");
process.exit(fails ? 1 : 0);
