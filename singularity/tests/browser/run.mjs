/**
 * Plays the running game with a real pointer and keyboard, at desktop and phone size.
 *   NO_HMR=1 npx vite --port 5199 &   node tests/browser/run.mjs [turns|moves|walks|undo|setout|rough|sheets|help|swipes|alert|opening|ways|back|plain|woods|fits|speaker|clock|light|rounding|solid|planes|keyboard|crush ...]
 * WORLD=den picks a world, SIZE=phone one size (small and side are a small phone, and one on its side, fold a folding one lying open), SHOTS=dir keeps pictures. Exits 1 if anything fails.
 */
import { execSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
// Playwright keeps its talk with the browser here: of an error it doesn't know it only says "Execution context was destroyed, most likely because of a navigation".
const talk = join(tmpdir(), `cabeza-talk-${process.pid}.log`);
Object.assign(process.env, { DEBUG: 'pw:protocol', DEBUG_FILE: talk });
/** The browser's own last error, and what was said just before it. */
const said = () => {
  const lines = readFileSync(talk, 'utf8').split('\n'), at = lines.findLastIndex((l) => l.includes('"error":{'));
  return at < 0 ? ['no error from the browser'] : lines.slice(Math.max(0, at - 14), at + 3).map((l) => l.replace(/pw:protocol |"sessionId":"\w+",?/g, '').slice(0, 260));
};
let playwright;
try { playwright = require('playwright'); } catch { playwright = require(`${execSync('npm root -g').toString().trim()}/playwright`); }
/** `solid:den,noir` is that test in those worlds alone. */
const names = process.argv.slice(2).length ? process.argv.slice(2) : ['turns', 'moves', 'walks', 'undo', 'setout', 'rough', 'sheets', 'help', 'swipes', 'alert', 'opening', 'ways', 'back', 'plain', 'woods', 'fits', 'speaker', 'clock', 'light', 'rounding', 'solid', 'planes', 'keyboard', 'crush'];
const SIZES = { desktop: { viewport: { width: 1280, height: 800 } }, phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, small: { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }, side: { viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true }, fold: { viewport: { width: 852, height: 883 }, hasTouch: true, isMobile: true } };
/** The tests that read the picture itself. */
const LOOKS = ['light'];
const asked = process.env.WORLDS;
let failed = 0;

const run = async (what, size) => {
  const [name, worlds = asked] = what.split(':');
  if (worlds) process.env.WORLDS = worlds; else delete process.env.WORLDS;
  const browser = await playwright.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await browser.newPage(SIZES[size]), tag = `${name}/${size}`;
  const ok = (what, good, extra = '') => { if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', tag, what, good ? '' : extra); };
  p.setDefaultTimeout(45_000);
  // A page is only as quick to leave as the last pictures it asked for are drawn.
  p.setDefaultNavigationTimeout(90_000);
  // The picture is drawn by the processor, which on a slow machine takes most of the time there is; where no one looks at it, it is drawn small.
  if (!LOOKS.includes(name) && !process.env.SHOTS) await p.addInitScript(() => Object.defineProperty(window, 'devicePixelRatio', { get: () => 0.3 }));
  /** What went on in the page, for a test that falls over. */
  const began = Date.now(), diary = [], note = (what) => { diary.push(`${((Date.now() - began) / 1000).toFixed(2)} s ${what}`); };
  p.on('pageerror', (e) => ok(`no page errors: ${e}`, false));
  p.on('console', (m) => { if (m.type() === 'error') ok(`no console errors: ${m.text().slice(0, 300)}`, false); note(`${m.type()}: ${m.text().slice(0, 160)}`); });
  p.on('framenavigated', (f) => note(`loaded ${f.url()}`)); p.on('crash', () => note('the page crashed')); p.on('requestfailed', (r) => note(`${r.failure()?.errorText} ${r.url()}`));
  // The test server's own line to the page: were it to break, the server's script would load the page anew under the test. It leads nowhere here, and holds.
  await p.routeWebSocket(/./, () => {});
  /** As much time as the page has had itself: one that gets round to a picture a second is given as many pictures, not as many seconds. */
  const wait = async (ms) => {
    const end = Date.now() + ms;
    await p.evaluate((ms) => new Promise((done) => {
      let had = 0, last = performance.now();
      const next = (now) => { had += Math.min(100, Math.max(0, now - last)); last = now; if (had < ms) requestAnimationFrame(next); else done(); };
      requestAnimationFrame(next); setTimeout(done, ms + 20_000);
    }), ms).catch(() => {});
    if (Date.now() < end) await p.waitForTimeout(end - Date.now());
  };
  const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}-${size}-${n}.png` }); };
  try {
    await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?debug&world=${process.env.WORLD ?? 'futuris'}`);
    await p.waitForFunction(() => window.singularity?.session.world.value && !window.singularity.session.loading.value, null, { timeout: 60_000 });
    await wait(700);
    await (await import(`./${name}.mjs`)).default({ p, shot, ok, S: (f, a) => p.evaluate(f, a), wait });
  } catch (e) { ok(`finished: ${String(e).slice(0, 400)}`, false); await new Promise((r) => setTimeout(r, 200)); console.log(`     at ${((Date.now() - began) / 1000).toFixed(2)} s, after\n     ${diary.slice(-14).join('\n     ')}\n     and between Playwright and the browser\n     ${said().join('\n     ')}`); await shot('fail'); }
  await browser.close();
};
for (const size of process.env.SIZE ? [process.env.SIZE] : ['desktop', 'phone']) for (const n of names) await run(n, size);
console.log(failed ? `${failed} failed` : 'All passed');
rmSync(talk, { force: true });
process.exit(failed ? 1 : 0);
