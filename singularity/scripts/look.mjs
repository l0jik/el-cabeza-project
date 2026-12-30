/**
 * Looks at the running game: node scripts/look.mjs <world> <out.png> [options]
 *   --size=900x640  --scale=1  --view=player|top|room  --theta=0.6 --phi=0.8 --radius=14 (camera)
 *   --scene=start|play|markers|roll|custom|setup   what to show
 *   --js="..."      runs in the page with { session, stage, settings, wait } in scope; its value is printed
 *   --wait=800      milliseconds before the picture
 *   --stats         prints draw calls, triangles, memory and frame cost
 * Needs `NO_HMR=1 npx vite --port 5199` (or PORT=...). One run at a time: it queues behind any other.
 */
import { execSync } from 'node:child_process';
import { mkdirSync, rmdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';

const [world, out, ...rest] = process.argv.slice(2);
const o = Object.fromEntries(rest.map((a) => { const m = /^--([\w-]+)(?:=([\s\S]*))?$/.exec(a); return [m[1], m[2] ?? '1']; }));
const [w, h] = (o.size ?? '900x640').split('x').map(Number);
const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch { playwright = require(`${execSync('npm root -g').toString().trim()}/playwright`); }

const lock = `${tmpdir()}/singularity-look.lock`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (;;) {
  try { mkdirSync(lock); break; } catch {
    try { if (Date.now() - statSync(lock).mtimeMs > 120_000) rmdirSync(lock); } catch { /* just freed */ }
    await sleep(300 + Math.random() * 300);
  }
}
const free = () => { try { rmdirSync(lock); } catch { /* already */ } };
process.on('exit', free);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { free(); process.exit(1); });

const browser = await playwright.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: Number(o.scale ?? 1) });
  const noise = /GPU stall|KHR_parallel|willReadFrequently/;
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !noise.test(m.text())) console.log(m.type().toUpperCase(), m.text().slice(0, 1200)); });
  page.on('pageerror', (e) => console.log('PAGE ERROR', (e.stack ?? String(e)).slice(0, 900)));
  await page.goto(`http://localhost:${process.env.PORT ?? 5199}/?debug&still&world=${world}`);
  await page.waitForFunction((id) => window.singularity?.session.world.value?.id === id && !window.singularity.session.loading.value, world, { timeout: 60_000 });
  const setup = `
    const { session, stage, settings } = window.singularity, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const scene = ${JSON.stringify(o.scene ?? 'play')};
    if (scene === 'custom') { session.configure({ ...settings.value.options, slide: true, diagonalSlide: true, cantileverPivot: true, opening: 'shuffled', codo: 1, rayo: 1, hombro: 1, arcoChico: 1, cols: 12, rows: 12, missingSquares: true, missingPairs: 1, missingSpots: [{ row: 4, col: 3, random: false }], blackHoleSquares: true, holeSets: 1, holeSpots: [{ row: 5, col: 8, random: false }] }); }
    if (scene !== 'setup') {
      settings.value = { ...settings.value, computer: null };
      session.begin();
      if (scene !== 'start' && scene !== 'custom') for (const [id, name] of [['light-flaco', 2], ['light-flaco', 0], ['dark-flaco', 6], ['dark-flaco', 4], ['light-chato', 0], ['light-chato', 0], ['dark-chato', 4], ['dark-chato', 4]]) {
        const m = session.match.find(id, name); if (!m) continue;
        const r = session.match.play(id, name, { refund: false }); if (r.turnOver) session.match.endTurn('spent');
      }
      stage.table.setPieces(session.match.pieces); session.pieces.value = session.match.pieces;
      if (scene === 'markers') session.select('light-chato');
    }
    if (${JSON.stringify(o.view ?? '')}) session.look(${JSON.stringify(o.view ?? '')});
    const cam = ${JSON.stringify(Object.fromEntries(['theta', 'phi', 'radius', 'x', 'y', 'z'].filter((k) => o[k] !== undefined).map((k) => [k, Number(o[k])])))};
    await wait(60); Object.assign(stage.rig.goal, stage.rig.viewPose(${JSON.stringify(o.view ?? 'player')}, 'light'), cam); stage.rig.settle(); stage.shade(); stage.wake(0.3);
    if (scene === 'roll') { const m = session.match.moves('light-chato')[0]; await wait(200); void stage.table.play({ ...m, before: session.match.pieces, after: session.match.pieces }); stage.table.rate = 0.0001; stage.table.update(0); }
  `;
  await page.evaluate(`(async () => { ${setup} })()`);
  await page.waitForTimeout(Number(o.wait ?? 900));
  if (o.js) console.log(JSON.stringify(await page.evaluate(`(async () => { const { session, stage, settings } = window.singularity, wait = (ms) => new Promise((r) => setTimeout(r, ms)); ${o.js} })()`), null, 1));
  if (o.stats) console.log(JSON.stringify(await page.evaluate(() => { const s = window.singularity.stage.stats; return { calls: s.calls, triangles: s.triangles, geometries: s.geometries, textures: s.textures, cpuMs: +s.cpu.toFixed(2) }; })));
  await page.screenshot({ path: out });
} finally { await browser.close(); }
