/**
 * Plays many moves and watches what stays behind: GPU geometries, textures, programs and the JS heap.
 *   node tests/browser/memory.mjs [world] [moves]      (dev server on 5199, or PORT=...)
 */
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(`${execSync('npm root -g').toString().trim()}/playwright`);
const world = process.argv[2] ?? 'futuris', want = Number(process.argv[3] ?? 200);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
const page = await browser.newPage({ viewport: { width: 480, height: 360 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${process.env.PORT ?? 5199}/?debug&still&world=${world}`);
await page.waitForFunction((id) => window.singularity?.session.world.value?.id === id && !window.singularity.session.loading.value, world, { timeout: 60_000 });
const rows = await page.evaluate(async (want) => {
  const { session, stage, settings } = window.singularity, wait = (ms) => new Promise((r) => setTimeout(r, ms)), rows = [];
  let made = 0, games = 0, seed = 7;
  const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const note = async () => { await wait(300); window.gc?.(); await wait(50); window.gc?.(); const m = stage.renderer.info; rows.push({ moves: made, games, geometries: m.memory.geometries, textures: m.memory.textures, programs: m.programs.length, heapMB: +(performance.memory.usedJSHeapSize / 1e6).toFixed(1) }); };
  // Two people at one board, moves played six times as fast as normal; everything else as in a real game.
  settings.value = { ...settings.value, computer: null };
  stage.table.rate = 6;
  session.begin(); await wait(500);
  const until = Date.now() + 80_000;
  await note();
  let mark = want / 5;
  while (made < want && Date.now() < until) {
    if (session.phase.value !== 'play') { games++; session.playAgain(); await wait(600); continue; }
    if (session.moving.value) { await wait(15); continue; }
    const match = session.match;
    const all = match.pieces.flatMap((p) => match.moves(p.id).map((m) => [p.id, m.key]));
    if (!all.length) { await wait(30); continue; }
    const before = JSON.stringify(match.pieces), [id, key] = all[random(all.length)];
    await session.act(id, key);
    // Only a move that changed the board counts.
    if (session.match !== match || JSON.stringify(session.match.pieces) !== before) made++; else await wait(30);
    if (made >= mark) { await note(); mark += want / 5; }
  }
  return rows;
}, want);
console.table(rows);
console.log(errors.length ? errors.slice(0, 3) : 'no page errors', '| moves that changed the board:', rows.at(-1).moves, rows.at(-1).moves < want ? `(out of time before ${want})` : '');
await browser.close();
