/**
 * Plays the running game with a real pointer and keyboard, at desktop and phone size.
 *   NO_HMR=1 npx vite --port 5199 &   node tests/browser/run.mjs [turns|moves|walks|undo|setout|rough|sheets|help|alert|opening|ways|back|plain|woods|fits|speaker|light|keyboard ...]
 * WORLD=den picks a world, SIZE=phone one size (small and side are a small phone, and one on its side), SHOTS=dir keeps pictures. Exits 1 if anything fails.
 */
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch { playwright = require(`${execSync('npm root -g').toString().trim()}/playwright`); }
const names = process.argv.slice(2).length ? process.argv.slice(2) : ['turns', 'moves', 'walks', 'undo', 'setout', 'rough', 'sheets', 'help', 'alert', 'opening', 'ways', 'back', 'plain', 'woods', 'fits', 'speaker', 'light', 'keyboard'];
const SIZES = { desktop: { viewport: { width: 1280, height: 800 } }, phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, small: { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }, side: { viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true } };
let failed = 0;

const run = async (name, size) => {
  const browser = await playwright.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await browser.newPage(SIZES[size]), tag = `${name}/${size}`;
  const ok = (what, good, extra = '') => { if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', tag, what, good ? '' : extra); };
  p.setDefaultTimeout(15_000);
  p.on('pageerror', (e) => ok(`no page errors: ${e}`, false));
  p.on('console', (m) => { if (m.type() === 'error') ok(`no console errors: ${m.text().slice(0, 300)}`, false); });
  const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}-${size}-${n}.png` }); };
  try {
    await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?debug&world=${process.env.WORLD ?? 'futuris'}`);
    await p.waitForFunction(() => window.singularity?.session.world.value && !window.singularity.session.loading.value, null, { timeout: 60_000 });
    await p.waitForTimeout(700);
    await (await import(`./${name}.mjs`)).default({ p, shot, ok, S: (f, a) => p.evaluate(f, a), wait: (ms) => p.waitForTimeout(ms) });
  } catch (e) { ok(`finished: ${String(e).slice(0, 400)}`, false); await shot('fail'); }
  await browser.close();
};
for (const size of process.env.SIZE ? [process.env.SIZE] : ['desktop', 'phone']) for (const n of names) await run(n, size);
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
