/**
 * The game on a real Android: the app starts, and a name being typed stands clear of the on-screen keyboard, in Chrome in a
 * tab and in full screen, and in the app. No browser on a desk has such a keyboard, so this is for CI's emulators
 * (.github/workflows/new-version.yml), driven by adb's own taps and Chrome's DevTools. After tests/android-keyboard.mjs in
 * the folder above, which has what was learnt of the phones; tests/browser/keyboard.mjs only pretends.
 *
 *   node tests/android.mjs [tab] [full] [app]
 *     SITE=dist-link  the game (served here, reached from the phone as localhost)     APK=...  a debug build of the app
 *     HANDED=download/cabeza-singularity.apk  the app as people get it: installed, started, taken off again
 *     OUT=android     where the pictures go     THUMBS=360  put in the log too, this wide, as text
 */
import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const { SITE = 'dist-link', APK = '', HANDED = '', OUT = 'android', THUMBS = '' } = process.env, PORT = 8124, CHROME = 'com.android.chrome', APP = 'io.github.l0jik.singularity';
const want = process.argv.slice(2), QUERY = '?debug&world=swiss&quality=low';
mkdirSync(OUT, { recursive: true });
let failed = 0;
const ok = (what, good, extra = '') => { if (!good) failed++; console.log(good ? '  ok  ' : '  FAIL', what, good ? '' : extra); return good; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const poll = async (fn, ms = 20000, step = 300) => { const end = Date.now() + ms; for (;;) { let v = null; try { v = await fn(); } catch { v = null; } if (v) return v; if (Date.now() > end) return null; await sleep(step); } };
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] });
const sh = (cmd) => { try { return adb('shell', cmd); } catch (e) { return `${e.stdout || ''}${e.stderr || ''}`; } };
const SMALL = "import sys,base64,io\nfrom PIL import Image\ni=Image.open(sys.argv[1]).convert('RGB')\nw=int(sys.argv[2])\ni=i.resize((w,round(i.height*w/i.width)))\nb=io.BytesIO()\ni.save(b,'JPEG',quality=62)\nprint(base64.b64encode(b.getvalue()).decode())";
const picture = (name) => {
  const file = join(OUT, `${name}.png`);
  try { writeFileSync(file, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26 })); } catch (e) { console.log(`  (no picture ${name}: ${e.message})`); return; }
  if (THUMBS) try { (execFileSync('python3', ['-c', SMALL, file, THUMBS], { encoding: 'utf8', maxBuffer: 1 << 24 }).match(/.{1,3000}/g) ?? []).forEach((t, i) => console.log(`THUMB ${name} ${i} ${t}`)); } catch (e) { console.log(`  (no small picture ${name}: ${String(e.message).slice(0, 120)})`); }
};

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg' };
const server = createServer((q, r) => {
  const file = join(SITE, normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, ''));
  if (!existsSync(file) || !statSync(file).isFile()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-length': statSync(file).size });
  createReadStream(file).pipe(r);
});

/** A page on the phone, over DevTools: questions put to it, and a finger on the glass where something of it is. */
async function connect(port) {
  const target = await poll(async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page' && /localhost|game\.invalid/.test(t.url)), 90000, 1000);
  if (!target) throw new Error('no page to drive');
  const ws = new WebSocket(target.webSocketDebuggerUrl), waiting = new Map();
  await new Promise((yes, no) => { ws.onopen = yes; ws.onerror = () => no(new Error('DevTools refused')); });
  let id = 0, lost = '';
  ws.onclose = () => { lost = 'the browser quit'; for (const w of waiting.values()) w.no(new Error(lost)); waiting.clear(); };
  ws.onmessage = (m) => { const d = JSON.parse(m.data), w = waiting.get(d.id); if (!w) return; waiting.delete(d.id); if (d.error) w.no(new Error(d.error.message)); else w.yes(d.result); };
  const send = (method, params = {}) => new Promise((yes, no) => { if (lost) { no(new Error(lost)); return; } const n = ++id; waiting.set(n, { yes, no }); ws.send(JSON.stringify({ id: n, method, params })); setTimeout(() => { if (waiting.delete(n)) no(new Error(`${method}: no answer`)); }, 60000); });
  const run = async (fn, ...args) => {
    const r = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  /** Where the page begins on the screen is read off the last touch. */
  const tap = async (x, y) => { const o = await run(() => ({ at: window.__at ?? [0, 0], dpr: devicePixelRatio, pan: visualViewport?.offsetTop ?? 0 })); sh(`input tap ${Math.round((x + o.at[0]) * o.dpr)} ${Math.round((y - o.pan + o.at[1]) * o.dpr)}`); await sleep(200); };
  const where = (s) => run((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, s);
  /** The middle of something, once it has come to rest: a sheet on its way down is not where it was asked for. */
  const middle = async (s) => { let was = await where(s); for (let i = 0; i < 20 && was; i++) { await sleep(400); const now = await where(s); if (now && Math.hypot(now.x - was.x, now.y - was.y) < 1) return now; was = now; } return was; };
  return { send, run, tap, middle, gone: () => lost, close: () => ws.close() };
}
/** Where Android says its keyboard is, in the screen's own pixels; null when it is away. */
const keyboard = () => {
  const up = [...sh('dumpsys window').matchAll(/InsetsSource[^\n]*type=ime[^\n]*?frame=\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\][^\n]*?visible=(true|false)/g)].map((m) => ({ top: +m[2], bottom: +m[4], shown: m[5] === 'true' })).find((k) => k.shown && k.bottom > k.top);
  return up ? { top: up.top, bottom: up.bottom } : null;
};

const NOTES = `(() => { const t0 = performance.now(), log = window.__told = [], say = (what) => log.push([Math.round(performance.now() - t0), what, innerHeight, Math.round(visualViewport?.height ?? 0), Math.round(visualViewport?.offsetTop ?? 0)].join(' '));
  addEventListener('pointerdown', (e) => { window.__at = [e.screenX - e.clientX, e.screenY - (e.clientY - (visualViewport?.offsetTop ?? 0))]; say('finger ' + (e.target.className || e.target.tagName)); }, true);
  addEventListener('click', (e) => say('click ' + (e.target.className || e.target.tagName)), true); addEventListener('resize', () => say('resize')); visualViewport?.addEventListener('resize', () => say('view'));
  addEventListener('error', (e) => say('ERROR ' + e.message)); document.addEventListener('focusin', () => say('focus')); document.addEventListener('focusout', () => say('blur')); })()`;
const NAME = '.keep input', KEEP = '.keep button';
/** To the first panel, a set of rules chosen that can be kept. */
async function setUp(page, url) {
  await page.send('Page.enable');
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: NOTES });
  await page.send('Page.navigate', { url });
  const there = await poll(() => page.gone() || page.run(() => !!window.singularity?.session.world.value && !window.singularity.session.loading.value && !!document.querySelector('.setup .link-row')), 180000, 1000);
  if (there !== true) throw new Error(there || 'the game never opened');
  await page.run(() => { const { session, settings } = window.singularity; settings.value = { ...settings.value, presets: [] }; session.configure({ ...settings.value.options, slide: true, diagonalSlide: true }); });
  await sleep(1500);
}
/** The setup sheet, with rules in it that can be kept. */
async function openSheet(page) {
  await page.run(() => document.querySelector('.setup .link-row').click());
  if (!(await poll(() => page.run(() => [...document.querySelectorAll('.sheet-body > button')].some((b) => /Keep these rules/.test(b.textContent))), 20000))) throw new Error('nothing to keep');
  await sleep(1500);
}
const state = (page) => page.run((n, k) => { const at = (s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [Math.round(r.top), Math.round(r.bottom)] : null; }; return { page: innerHeight, view: Math.round(visualViewport?.height ?? 0), full: !!document.fullscreenElement, app: !!window.CabezaApp, finger: matchMedia('(pointer: coarse)').matches, name: at(n), keep: at(k), by: document.querySelector('.sheet')?.style.translate ?? '' }; }, NAME, KEEP);

async function clear(page, when, spare) {
  const kb = await poll(keyboard, 8000, 400);
  if (!ok(`${when}: the keyboard is up`, !!kb, sh('dumpsys input_method').match(/mInputShown=\w+/)?.[0])) return false;
  await sleep(1200);
  for (const [what, s] of [['the name', NAME], ['Keep', KEEP]]) {
    let r = null, now = kb;
    const good = await poll(async () => {
      now = keyboard() ?? kb;
      r = await page.run((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(), y = window.__at?.[1] ?? 0, v = visualViewport?.offsetTop ?? 0, hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return { top: Math.round((b.top - v + y) * devicePixelRatio), bottom: Math.round((b.bottom - v + y) * devicePixelRatio), seen: !!hit && e.contains(hit) }; }, s);
      return !!r && r.seen && r.top >= 0 && r.bottom <= now.top - spare;
    }, 10000, 400);
    ok(`${when}: ${what} in view above it`, !!good, `${JSON.stringify(r)}, the keyboard from ${now.top}; ${JSON.stringify(await state(page))}`);
  }
  return true;
}

async function round(tag, open, full, again = false) {
  console.log(again ? `${tag}, once more` : tag);
  let page = null;
  try {
    page = await open(); unblock();
    if (full) { await page.run(() => document.documentElement.requestFullscreen()); ok('the page is in full screen', !!(await poll(() => page.run(() => !!document.fullscreenElement), 15000))); await sleep(2500); }
    // A finger on the board first, where it does nothing, for where the page is on the screen: not known yet, and a tap meant for the sheet's title fell above it and closed it.
    const o = await page.run(() => [innerWidth / 2, innerHeight * .2]); await page.tap(...o); await sleep(700);
    await openSheet(page);
    await page.run(() => [...document.querySelectorAll('.sheet-body > button')].find((b) => /Keep these rules/.test(b.textContent)).scrollIntoView({ block: 'center' })); await sleep(900);
    picture(`${tag}-1-before`);
    const b = await page.run(() => { const r = [...document.querySelectorAll('.sheet-body > button')].find((b) => /Keep these rules/.test(b.textContent)).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    unblock(); await page.tap(b.x, b.y);
    if (!(await poll(() => page.run((s) => !!document.querySelector(s), NAME), 8000))) throw new Error('Keep these rules, tapped: no field');
    if (!(await poll(keyboard, 5000, 400))) { console.log('  (no keyboard as the field opened: a tap in it)'); const f = await page.middle(NAME); await page.tap(f.x, f.y); }
    // Chrome may lay a bar of its own over the keyboard in full screen.
    const spare = full ? 140 : 0, up = await clear(page, 'as it opens', spare);
    picture(`${tag}-2-keyboard`);
    console.log('  the page:', JSON.stringify(await state(page)), 'Android:', JSON.stringify(keyboard()));
    if (up) {
      sh('input text Duel'); await sleep(1500);
      const v = await page.run((s) => document.querySelector(s)?.value, NAME);
      ok('what is typed is in the field', /Duel/.test(v ?? ''), JSON.stringify(v));
      await clear(page, 'typed in', spare);
      picture(`${tag}-3-typed`);
      sh('input keyevent 4');
      const away = !!(await poll(async () => !keyboard() && (tag === 'app' || !(await state(page)).by), 15000, 500));
      // A phone out of breath (its screen a page behind) now and then hands Back to Chrome and not to its keyboard, and Chrome goes back to the page before the game. Said, and gone through once more.
      if (tag !== 'app' && !again && !(await page.run(() => !!window.singularity))) { console.log(`  (Android gave Back to Chrome and not to its keyboard: it's at ${await page.run(() => location.href)} now)`); picture(`${tag}-left`); page.close(); return await round(tag, open, full, true); }
      // In the app nobody tells the page that the keyboard is gone: the sheet waits where it is until the name is kept or left.
      ok(tag === 'app' ? 'put away with Back' : 'put away with Back: the sheet down again', away, JSON.stringify(await state(page)));
      const f = await page.middle(NAME);
      if (ok('...and the name still there', !!f)) { await page.tap(f.x, f.y); await clear(page, 'tapped again', spare); }
      const k = await page.middle(KEEP); if (k) await page.tap(k.x, k.y);
      ok('Keep, tapped where it stands: kept', !!(await poll(() => page.run(() => window.singularity.settings.value.presets.some((x) => /Duel/.test(x.name))), 8000)), JSON.stringify(await state(page)));
      ok('...and the sheet where it was', !!(await poll(async () => !(await state(page)).by, 8000)), JSON.stringify(await state(page)));
      await sleep(1000); picture(`${tag}-4-kept`);
    }
    console.log('  what the page heard [ms, what, its height, the view\'s height, its top]:\n    ' + (await page.run(() => window.__told.slice(-34))).join('\n    '));
  } catch (e) {
    ok(`${tag} ran`, false, String(e.message).slice(0, 400));
    console.log('    ' + sh('logcat -b crash -d -t 60').split('\n').slice(-30).join('\n    '));
    picture(`${tag}-failed`);
  } finally { page?.close(); }
}

/** Android's own words on what it did with an app, or with the page in one. */
const told = (who) => sh('logcat -d').split('\n').filter((l) => /lowmemorykiller|has died|am_kill|Killing \d+|Fatal signal|FATAL EXCEPTION|[Rr]ender(er)? process/.test(l) || (l.includes(who) && /Activity(Task)?Manager/.test(l))).slice(-16).join('\n    ');
/** Chrome with the game in it. Now and then the phone doesn't open Chrome after the last one was closed, or closes it under the game: said, with Android's own words on it, and tried once more. */
const inChrome = async (again = false) => {
  sh(`am force-stop ${CHROME}`); await poll(() => !sh(`pidof ${CHROME}`).trim(), 10000); await sleep(1000); sh('logcat -c');
  const answer = sh(`timeout 40 am start -W -a android.intent.action.VIEW -d http://localhost:${PORT}/nothing ${CHROME}`).trim(); await sleep(6000);
  adb('forward', 'tcp:9333', 'localabstract:chrome_devtools_remote');
  let page = null;
  try { page = await connect(9333); await setUp(page, `http://localhost:${PORT}/index.html${QUERY}`); return page; } catch (e) {
    if (again || (page && !page.gone())) throw e;
    const why = page ? 'it was gone before the game was there' : `no page of it, and it ${sh(`pidof ${CHROME}`).trim() ? 'runs' : "doesn't run"}; its start was answered: ${answer.replace(/\s*\n\s*/g, '; ')}`;
    console.log(`  (Chrome, once more: ${why})\n    ${told(CHROME)}`);
    return inChrome(true);
  }
};
/** The app. Now and then the phone takes the page from it while it starts: said, with Android's own words on it; the app has to be back at its first screen by itself then, and all goes on from there. */
const inApp = async (again = false) => {
  if (!again) { sh(`am force-stop ${APP}`); sh('logcat -c'); sh(`am start -W -n ${APP}/.Game`); await sleep(8000); }
  const socket = await poll(() => sh('cat /proc/net/unix').match(/webview_devtools_remote_\d+/)?.[0], 60000, 1000);
  if (!socket) throw new Error("the app's page can't be driven (a debug build?)");
  adb('forward', 'tcp:9334', `localabstract:${socket}`);
  const page = await connect(9334);
  ok(again ? '...and the app is back at the first screen by itself' : 'the app starts at the first screen', !!(await poll(() => page.run(() => !!window.CabezaApp && !!document.querySelector('.before, .setup')), 120000, 1000)), await page.run(() => document.body.innerText.slice(0, 200)).catch(String));
  await sleep(4000); picture(again ? 'app-0-back' : 'app-0-start');
  try { await setUp(page, `https://game.invalid/index.html${QUERY}`); return page; } catch (e) {
    if (again || !page.gone()) throw e;
    console.log(`  (the phone took the page from the app)\n    ${told(APP)}`);
    return inApp(true);
  }
};

/** Android's word that something of its own isn't answering lies over everything and takes the taps: whoever it is, but for the game and its browser, is closed. */
const unblock = () => { for (const who of new Set([...sh('dumpsys window windows').matchAll(/Application Not Responding: ([\w.]+)/g)].map((m) => m[1]))) if (who !== APP && who !== CHROME) { console.log(`  (${who}, the phone's own, wasn't answering: closed)`); sh(`am force-stop ${who}`); } };

const on = (n) => !want.length || want.includes(n);
console.log('Android', sh('getprop ro.build.version.release').trim(), 'API', sh('getprop ro.build.version.sdk').trim());
for (const p of [CHROME, 'com.google.android.webview', 'com.google.android.inputmethod.latin']) console.log(' ', p, sh(`dumpsys package ${p}`).match(/versionName=(\S+)/)?.[1] ?? '(none)');
// The owner's phone: 1080 x 2364, a camera in its screen, the keyboard shown though the emulator has keys of its own.
sh('settings put global hide_error_dialogs 1'); sh('wm size 1080x2364'); sh('wm density 440');
sh('settings put secure show_ime_with_hard_keyboard 1'); sh('settings put secure immersive_mode_confirmations confirmed');
sh('cmd overlay enable-exclusive --category com.android.internal.display.cutout.emulation.hole');
sh('settings put system accelerometer_rotation 0'); sh('settings put system user_rotation 0'); sh('svc power stayon true'); sh('input keyevent 82');
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
adb('reverse', `tcp:${PORT}`, `tcp:${PORT}`);
if (on('tab') || on('full')) {
  sh(`pm grant ${CHROME} android.permission.POST_NOTIFICATIONS`); sh(`am set-debug-app --persistent ${CHROME}`);
  sh('echo "chrome --disable-fre --no-first-run --no-default-browser-check" > /data/local/tmp/chrome-command-line'); sh('chmod 644 /data/local/tmp/chrome-command-line');
}
if (on('tab')) await round('tab', () => inChrome(), false);
if (on('full')) await round('full', () => inChrome(), true);
if (on('app') && HANDED) {
  console.log('the app as people get it');
  let said = '';
  try { said = adb('install', '-r', HANDED).trim(); } catch (e) { said = `${e.stdout || ''}${e.stderr || ''}`; }
  if (ok('it installs', /Success/.test(said), said)) {
    sh('logcat -c'); sh(`am start -W -n ${APP}/.Game`); await sleep(25000);
    ok('it runs', !!sh(`pidof ${APP}`).trim(), sh('logcat -b crash -d -t 40'));
    const errors = sh('logcat -d -s Cabeza:E').split('\n').filter((l) => / E Cabeza/.test(l));
    ok('and its page says nothing of an error', !errors.length, errors.slice(0, 6).join('\n    '));
    picture('handed-out'); console.log('  version', sh(`dumpsys package ${APP}`).match(/versionCode=\d+/)?.[0]);
    sh(`pm uninstall ${APP}`);
  }
}
if (on('app')) { if (APK) console.log(' ', adb('install', '-r', APK).trim()); await round('app', () => inApp(), false); }
server.close();
console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
