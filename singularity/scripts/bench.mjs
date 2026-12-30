/**
 * Measures the old pages and this one with the same instruments, from outside:
 *   node scripts/bench.mjs [--old=/path/to/original/dist] [--new=http://localhost:5299] [--worlds=futuris,cromo] [--out=file.json]
 * For each: JavaScript transferred, time until the board draws, then at rest and while the board is
 * dragged round: frames drawn, script time per frame, draw calls, triangles, and the JS heap.
 * GPU cost is NOT comparable to a real device: without a graphics card Chromium draws in software.
 */
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { cpus } from 'node:os';

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch { playwright = require(`${execSync('npm root -g').toString().trim()}/playwright`); }
const o = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--(\w+)=(.*)$/.exec(a); return [m[1], m[2]]; }));
const OLD = { futuris: 'el-cabeza-futuris', cromo: 'el-cabeza-cromo', luna: 'el-cabeza-luna', noir: 'el-cabeza-noir', lluvia: 'el-cabeza-lluvia', ciudad: 'el-cabeza-ciudad', plano: 'el-cabeza-plano', tienda: 'el-cabeza-tienda', orinoco: 'el-cabeza-parrish', swiss: 'el-cabeza-lab', den: 'el-cabeza-standard' };
const worlds = (o.worlds ?? 'futuris,cromo,luna').split(',');

const instrument = () => {
  const b = (window.__bench = { frames: 0, cpu: [], gaps: [], calls: 0, tris: 0, last: 0 }), raf = window.requestAnimationFrame.bind(window);
  let sum = 0, stamp = -1, drew = false;
  const close = () => { if (stamp >= 0 && drew) { b.frames++; b.cpu.push(sum); if (b.last) b.gaps.push(stamp - b.last); b.last = stamp; } sum = 0; drew = false; };
  window.requestAnimationFrame = (f) => raf((t) => { if (t !== stamp) { close(); stamp = t; } const at = performance.now(); f(t); sum += performance.now() - at; });
  const P = WebGL2RenderingContext.prototype, count = (name, n) => { const was = P[name]; P[name] = function (...a) { drew = true; b.calls++; if (a[0] === 4) b.tris += n(a) / 3; return was.apply(this, a); }; };
  count('drawElements', (a) => a[1]); count('drawArrays', (a) => a[2]); count('drawElementsInstanced', (a) => a[1] * a[4]); count('drawArraysInstanced', (a) => a[2] * a[3]);
};

async function measure(url, size = { width: 1280, height: 800 }) {
  const browser = await playwright.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files', '--enable-precise-memory-info'] });
  try {
    const page = await browser.newPage({ viewport: size });
    let js = 0;
    page.on('response', async (r) => { if (/javascript/.test(r.headers()['content-type'] ?? '') || /\.js(\?|$)/.test(r.url())) { try { js += (await r.body()).length; } catch { /* gone */ } } });
    await page.addInitScript(instrument);
    const t0 = Date.now();
    await page.goto(url);
    await page.waitForFunction(() => window.__bench.frames > 2, null, { timeout: 90_000 });
    const ready = Date.now() - t0;
    await page.waitForTimeout(4000);
    const start = () => page.evaluate(() => { Object.assign(window.__bench, { frames: 0, cpu: [], gaps: [], calls: 0, tris: 0, last: 0 }); });
    const read = (seconds) => page.evaluate((s) => { const b = window.__bench, q = (l, p) => { const x = [...l].sort((a, c) => a - c); return x.length ? +x[Math.min(x.length - 1, Math.floor(x.length * p))].toFixed(2) : 0; }; return { framesPerSecond: +(b.frames / s).toFixed(1), scriptMedian: q(b.cpu, 0.5), script95: q(b.cpu, 0.95), gapMedian: q(b.gaps, 0.5), gap95: q(b.gaps, 0.95), callsPerFrame: Math.round(b.calls / (b.frames || 1)), trianglesPerFrame: Math.round(b.tris / (b.frames || 1)), heapMB: +(performance.memory.usedJSHeapSize / 1e6).toFixed(1) }; }, seconds);
    await start(); await page.waitForTimeout(3000);
    const rest = await read(3);
    await page.mouse.move(size.width * 0.86, 240); await page.mouse.down(); await start();
    const began = Date.now();
    for (let i = 0; Date.now() - began < 4000; i++) { await page.mouse.move(size.width * 0.86 - 160 * Math.sin(i / 14), 240 + 30 * Math.sin(i / 23)); await page.waitForTimeout(8); }
    const turning = await read((Date.now() - began) / 1000);
    await page.mouse.up();
    return { url: url.replace(/.*\//, ''), scriptKB: Math.round(js / 1000), readyMs: ready, rest, turning };
  } finally { await browser.close(); }
}

const out = { cpu: cpus()[0].model, cores: cpus().length, renderer: 'SwiftShader (software)', viewport: '1280x800', results: {} };
for (const w of worlds) {
  const r = (out.results[w] = {});
  if (o.old && OLD[w]) r.old = await measure(`file://${o.old}/${OLD[w]}.html`).catch((e) => ({ error: String(e).slice(0, 200) }));
  if (o.new) r.new = await measure(`${o.new}/?debug&world=${w}`).catch((e) => ({ error: String(e).slice(0, 200) }));
  console.log(w, JSON.stringify(r, null, 1));
}
if (o.out) writeFileSync(o.out, JSON.stringify(out, null, 2));
