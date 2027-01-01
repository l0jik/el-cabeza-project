/**
 * The finished game as somebody has it who was sent the link, in the browsers of a Mac: Safari itself and Chrome, driven by their own drivers with a real pointer.
 *   npm run build:link && node tests/mac.mjs safari|chrome      (a Mac; Safari once needs: sudo safaridriver --enable)
 *   xvfb-run -a -s '-screen 0 1400x1000x24' node tests/mac.mjs webkit   (Safari's engine on Linux: apt-get install webkit2gtk-driver xvfb)
 *   node tests/mac.mjs here                                     (the same steps in Playwright's Chromium, anywhere)
 *   ... look                                                    (behind any of them: what the browser puts on the screen at all, and what a world waits for)
 * The page is opened and gone through from its title to a game, a piece moved, the computer waited for, the clock set, each of the twenty worlds entered, and it's opened once more inside a page of another
 * site, as claude.ai shows it. Pictures go to the log in lines that start with PIC, or to SHOTS=dir. Exits 1 if anything fails.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';

const which = process.argv[2] ?? 'here', looking = process.argv[3] === 'look', GAME = join(import.meta.dirname, '../dist-link'), PORT = 8123, OTHER = 8124, pause = (ms) => new Promise((r) => setTimeout(r, ms));
const WORLDS = 'swiss den ciudad noir lluvia luna tienda monolith futuris cromo orinoco watermark plano corporate mono typography destijl brutalist neobrutalist fusion'.split(' ');
let failed = 0;
const ok = (what, good, extra = '') => { if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', what, good ? '' : extra); };

// ------------------------------------------------------------- the game, and a page of another site that shows it
const KIND = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg' };
/** Before all else the page keeps what goes wrong in it, and what it makes sound with. */
const DIARY = `<script>window.wrong=[];window.ears=[];if(/[?&]nopar/.test(location.search)){const was=WebGL2RenderingContext.prototype.getExtension;WebGL2RenderingContext.prototype.getExtension=function(n){return n==='KHR_parallel_shader_compile'?null:was.call(this,n);};}window.AudioContext=class extends AudioContext{constructor(...a){super(...a);ears.push(this);}};addEventListener('error',(e)=>wrong.push('error: '+(e.message||(e.target&&(e.target.src||e.target.href)))),true);addEventListener('unhandledrejection',(e)=>wrong.push('refused: '+(e.reason&&(e.reason.stack||e.reason))));console.error=((was)=>(...a)=>{wrong.push('console: '+a.join(' '));was.apply(console,a);})(console.error);</script>`;
createServer((q, a) => {
  const path = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^\/$/, '/index.html'), file = join(GAME, path);
  try {
    if (!file.startsWith(GAME) || !statSync(file).isFile()) throw 0;
    const body = readFileSync(file), head = { 'content-type': KIND[extname(file)] ?? 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'no-store' }, part = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range ?? '');
    if (path === '/index.html') { a.writeHead(200, head); a.end(body.toString().replace('<head>', `<head>${DIARY}`)); return; }
    // Safari asks for sound in parts, and plays none that comes otherwise.
    if (part) { const from = Number(part[1]), to = Math.min(body.length - 1, part[2] ? Number(part[2]) : body.length - 1); a.writeHead(206, { ...head, 'content-range': `bytes ${from}-${to}/${body.length}`, 'content-length': to - from + 1 }); a.end(body.subarray(from, to + 1)); return; }
    a.writeHead(200, { ...head, 'content-length': body.length }); a.end(body);
  } catch { a.writeHead(404); a.end(); }
}).listen(PORT);
/** Pages with nothing of the game in them: if the screen doesn't show these, it's the Mac and not the game. */
const PLAIN = {
  words: '', layer: '<div style="will-change:transform;width:300px;height:160px;background:#e33;font:60px sans-serif">LAYER</div>',
  painted: '<canvas width=300 height=160></canvas><script>const x=document.querySelector("canvas").getContext("2d");let n=0;(function f(){n++;x.fillStyle="#fc0";x.fillRect(0,0,300,160);x.fillStyle="#000";x.font="60px sans-serif";x.fillText("2D "+(n%10),20,100);requestAnimationFrame(f);})()</script>',
  gl: '<canvas width=300 height=160></canvas><script>const g=document.querySelector("canvas").getContext("webgl2",{antialias:true});(function f(){g.disable(g.SCISSOR_TEST);g.clearColor(0,0.3,1,1);g.clear(16384);g.enable(g.SCISSOR_TEST);g.scissor(40,40,100,80);g.clearColor(1,1,0,1);g.clear(16384);requestAnimationFrame(f);})()</script>',
};
PLAIN.under = PLAIN.gl.replace('<canvas', '<canvas style="position:fixed;inset:0;width:100%;height:100%;z-index:-1"').replace('{antialias:true}', '{antialias:true,powerPreference:"high-performance"}');
createServer((q, a) => { a.writeHead(200, { 'content-type': KIND['.html'] }); const plain = /^\/plain\/(\w+)/.exec(q.url)?.[1]; if (plain) { a.end(`<!doctype html><title>${plain}</title><body style="background:#0a5"><h1 style="font:80px sans-serif;color:#fff;margin:20px">${plain.toUpperCase()}</h1>${PLAIN[plain]}`); return; } a.end(`<!doctype html><title>Another site</title><style>html,body{margin:0;height:100%;overflow:hidden}iframe{border:0;width:100%;height:100%}</style><iframe src="http://localhost:${PORT}/index.html${new URL(q.url, 'http://x').search}" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads allow-pointer-lock" allow="autoplay; fullscreen; clipboard-write"></iframe>`); }).listen(OTHER);

// ------------------------------------------------------------- the browser: go to a page, run something in it, click, take a picture
/** Its own driver, spoken to as the standard has it. */
async function driven() {
  const at = 4455, [command, args, wanted] = {
    safari: ['safaridriver', ['-p', String(at)], { browserName: 'safari' }],
    chrome: [join(process.env.CHROMEWEBDRIVER ?? '', 'chromedriver'), [`--port=${at}`], { browserName: 'chrome', 'goog:chromeOptions': { args: ['--no-first-run', '--no-default-browser-check'] } }],
    webkit: ['WebKitWebDriver', [`--port=${at}`], { 'webkitgtk:browserOptions': { binary: '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser', args: ['--automation'] } }],
  }[which], driver = spawn(command, args, { stdio: 'inherit' });
  const say = async (method, path, body) => {
    const r = await fetch(`http://localhost:${at}${path}`, { method, headers: { 'content-type': 'application/json' }, ...(method === 'POST' && { body: JSON.stringify(body ?? {}) }) }), { value } = await r.json();
    if (value?.error) throw new Error(`${value.error}: ${value.message}`.slice(0, 600));
    return value;
  };
  for (let i = 0; i < 40; i++) { try { await say('GET', '/status'); break; } catch { await pause(500); } }
  const open = await say('POST', '/session', { capabilities: { alwaysMatch: wanted } }), on = `/session/${open.sessionId}`;
  await say('POST', `${on}/timeouts`, { script: 90_000, pageLoad: 120_000 });
  await say('POST', `${on}/window/rect`, { x: 0, y: 0, width: 1280, height: 900 }).catch((e) => console.log(`     the window stays as it is: ${e.message}`));
  return {
    name: `${open.capabilities.browserName} ${open.capabilities.browserVersion} on ${open.capabilities.platformName}`,
    go: (url) => say('POST', `${on}/url`, { url }),
    run: (f, ...args) => say('POST', `${on}/execute/async`, { script: `const done = arguments[arguments.length - 1]; Promise.resolve((${f})(...[].slice.call(arguments, 0, -1))).then((v) => done({ v: v === undefined ? null : v }), (e) => done({ e: String(e && (e.stack || e)) }));`, args }).then((r) => { if (r.e) throw new Error(r.e); return r.v; }),
    click: async (x, y) => { await say('POST', `${on}/actions`, { actions: [{ type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: [{ type: 'pointerMove', duration: 80, origin: 'viewport', x: Math.round(x), y: Math.round(y) }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 60 }, { type: 'pointerUp', button: 0 }] }] }); },
    frame: (id) => say('POST', `${on}/frame`, { id }),
    picture: async () => Buffer.from(await say('GET', `${on}/screenshot`), 'base64'),
    end: async () => { await say('DELETE', on).catch(() => {}); driver.kill(); },
  };
}
async function here() {
  const { createRequire } = await import('node:module'), require = createRequire(import.meta.url);
  let playwright; try { playwright = require('playwright'); } catch { playwright = require(`${execFileSync('npm', ['root', '-g']).toString().trim()}/playwright`); }
  const browser = await playwright.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  let f = p;
  return { name: `Chromium ${browser.version()}`, go: (url) => { f = p; return p.goto(url); }, run: (g, ...args) => f.evaluate(`(${g})(...${JSON.stringify(args)})`), click: (x, y) => p.mouse.click(x, y), frame: async (id) => { f = id === null ? p : p.frames()[id + 1]; }, picture: () => p.screenshot(), end: () => browser.close() };
}
const b = await (which === 'here' ? here() : driven());
console.log(`== ${b.name}`);

/** Until the page says so, or for `s` seconds. */
const until = async (f, s, ...args) => { const end = Date.now() + s * 1000; let v; do { v = await b.run(f, ...args).catch((e) => { if (!/window\.singularity|null|undefined/.test(String(e))) throw e; }); if (v) return v; await pause(250); } while (Date.now() < end); return v; };
const wrong = () => b.run(() => window.wrong.splice(0));
/** Clicks the middle of something once it is there, has come to rest and nothing covers it: by selector, or a button by what is on it (`=Play`; the last one, as a question stands over all else). */
const tap = async (what, s = 30) => {
  const find = (q) => { const e = q[0] === '=' ? [...document.querySelectorAll('button')].reverse().find((x) => (x.getAttribute('aria-label') ?? x.textContent).trim() === q.slice(1) && x.getBoundingClientRect().width) : document.querySelector(q), r = e?.getBoundingClientRect(); if (!r?.width) return null; const x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y); return [x, y, e.contains(top) ? '' : `${top?.tagName} ${top?.className}`]; };
  const end = Date.now() + s * 1000; let was = null, at = null;
  while (Date.now() < end) { at = await b.run(find, what); if (at && was && !at[2] && Math.hypot(at[0] - was[0], at[1] - was[1]) < 0.5) break; was = at; await pause(200); }
  if (!at) throw new Error(`nothing to press: ${what}`); if (at[2]) console.log(`     over ${what} lies ${at[2]}`); await b.click(at[0], at[1]);
};
const press = (name) => tap(`=${name}`);
/** What is on the Mac's screen, as somebody sitting there sees it. */
const keep = async (name, wide = 1000) => {
  if (process.env.SHOTS) { writeFileSync(join(process.env.SHOTS, `mac-${which}-${name}.png`), await b.picture()); return; }
  if (process.platform !== 'darwin') return;
  const dir = mkdtempSync(join(tmpdir(), 'mac-')), from = join(dir, 'a.png'), to = join(dir, 'a.jpg');
  try { execFileSync('screencapture', ['-x', from]); statSync(from); } catch (e) { console.log(`     no picture of the screen: ${String(e).slice(0, 120)}`); writeFileSync(from, await b.picture()); }
  execFileSync('sips', ['-Z', String(wide), '-s', 'format', 'jpeg', '-s', 'formatOptions', '55', from, '--out', to], { stdio: 'ignore' });
  const text = readFileSync(to).toString('base64'), n = Math.ceil(text.length / 20_000); for (let i = 0; i < n; i++) console.log(`PIC ${name} ${i + 1}/${n} ${text.slice(i * 20_000, (i + 1) * 20_000)}`);
};
/** Is there a picture, and not one colour or nothing? Drawn and read in one go, as a browser throws it away after. */
const speed = () => b.run(() => new Promise((done) => { let n = 0; const t = performance.now(), next = () => { n++; if (performance.now() - t < 1500) requestAnimationFrame(next); else done(Math.round((n * 1000) / (performance.now() - t))); }; requestAnimationFrame(next); }));
const drawn = () => b.run(() => { const { stage } = window.singularity, { renderer: r } = stage, gl = r.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); r.render(stage.scene, stage.rig.camera); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); const seen = new Set(); for (let i = 0; i < px.length; i += 4 * 97) seen.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]); const info = gl.getExtension('WEBGL_debug_renderer_info'); return { colours: seen.size, w, h, error: gl.getError(), by: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '' }; });
const title = () => until(() => !!document.querySelector('.opening.drawn .begin'), 60);
/** From the title to the board, as anybody goes the first time. */
const through = async () => {
  await tap('.begin'); await until(() => !document.querySelector('.begin'), 20); await b.click(8, 400); await until(() => !!document.querySelector('.opening.ready'), 30); await pause(900); await keep('ways');
  await tap('[data-way=classic]'); await pause(700); await tap('[data-way=play]');
  return until(() => !document.querySelector('.opening') && window.singularity.session.phase.value === 'play' && !window.singularity.session.loading.value, 60);
};
const playing = () => until(() => !document.querySelector('.setup') && !!document.querySelector('.corner-buttons'), 20);

const state = () => b.run(() => { const s = window.singularity.session; return { selected: s.selected.value?.id ?? null, left: s.turn.value.left, turns: s.match.turns.length, busy: s.moving.value || s.thinking.value }; });
/** A piece picked up with one click and moved with the next, as far over as it goes. */
const move = async (where) => {
  const from = await b.run(() => { const { session: s, stage } = window.singularity, q = s.match.pieces.find((q) => q.owner === s.turn.value.player && q.type !== 'cabeza' && s.match.moves(q.id).length), [x, , z] = stage.layout.rest(q), p = stage.rig.toScreen(x, q.z * 0.5, z); return [p.x, p.y, q.id]; });
  await b.click(from[0], from[1]); await pause(600); let now = await state(); ok(`${where}: a click picks up a piece`, now.selected === from[2], JSON.stringify([from, now]));
  const to = await b.run((id) => { const { session: s, stage } = window.singularity, L = stage.layout, o = stage.rig.toScreen(...L.rest(s.match.piece(id))); let best = null; for (const m of s.match.moves(id)) for (let r = 0; r < m.to.h; r++) for (let c = 0; c < m.to.w; c++) { const a = stage.rig.toScreen(L.x(m.to.col + c + 0.5), 0, L.z(m.to.row + r + 0.5)), d = Math.hypot(a.x - o.x, a.y - o.y); if (!best || d > best[2]) best = [a.x, a.y, d]; } return best; }, from[2]);
  await b.click(to[0], to[1]); await until(() => { const s = window.singularity.session; return !s.moving.value && s.turn.value.left === 1; }, 20); now = await state(); ok(`${where}: the next click moves it`, now.left === 1, JSON.stringify(now)); await pause(500);
};

const game = (world) => `http://localhost:${PORT}/?debug&world=${world}`, entered = (id) => until((id) => { const s = window.singularity.session; return s.world.value?.id === id && !s.loading.value; }, 90, id);
/** What a world waits for: shaders that aren't linked yet, files still coming. */
const waiting = () => b.run(() => { const { stage, session: s } = window.singularity, r = stage.renderer, gl = r.getContext(), p = r.info.programs ?? [], files = performance.getEntriesByType('resource'); return { at: Math.round(performance.now() / 100) / 10, world: s.world.value?.id, loading: s.loading.value, programs: p.length, unready: gl.getExtension('KHR_parallel_shader_compile') ? p.filter((x) => !gl.getProgramParameter(x.program, 0x91b1)).length : 'not told', textures: r.info.memory.textures, files: files.length, coming: files.filter((e) => !e.responseEnd).map((e) => e.name.slice(-40)), lost: gl.isContextLost(), error: gl.getError() }; }).catch((e) => String(e).slice(0, 300));

/** What the browser puts on the screen at all, the game with one thing after the other taken away, and what a world waits for. */
async function look() {
  if (process.platform === 'darwin') for (const c of [['sw_vers'], ['sysctl', 'hw.model', 'hw.ncpu', 'hw.memsize'], ['system_profiler', 'SPDisplaysDataType']]) try { console.log(execFileSync(c[0], c.slice(1), { encoding: 'utf8' }).trim().replace(/^/gm, '     ')); } catch { /* not told */ }
  for (const id of Object.keys(PLAIN)) { await b.go(`http://127.0.0.1:${OTHER}/plain/${id}`); await pause(1500); await keep(`plain-${id}`, 360); }
  const css = async (name, text) => { await b.run((t) => { const e = document.querySelector('#look') ?? document.head.appendChild(Object.assign(document.createElement('style'), { id: 'look' })); e.textContent = t; }, text); await pause(1000); await keep(`look-${name}`, 360); };
  await b.go(`http://localhost:${PORT}/?debug`); await title(); await pause(1500); await keep('look-title', 500); console.log(`     at the title: ${JSON.stringify(await waiting())}, ${await speed()} pictures a second`);
  await css('no-canvas', 'canvas{display:none!important}');
  await css('no-effects', '*,*::before,*::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;will-change:auto!important;mix-blend-mode:normal!important;filter:none!important;mask:none!important;-webkit-mask:none!important;animation:none!important;transition:none!important}');
  await css('neither', 'canvas{display:none!important}*,*::before,*::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;will-change:auto!important;mix-blend-mode:normal!important;filter:none!important;mask:none!important;-webkit-mask:none!important;animation:none!important;transition:none!important}');
  await b.run(() => { document.body.innerHTML = '<h1 style="font:80px sans-serif;color:#fff;background:#b00">WORDS</h1>'; }); await css('words-alone', '');
  for (const id of ['swiss', 'ciudad', 'ciudad&nopar', 'noir']) {
    await b.go(game(id));
    for (let i = 0; i < 14; i++) { const w = await waiting(); console.log(`     ${id}: ${JSON.stringify(w)}`); if (w.world === id.split('&')[0] && !w.loading) break; await pause(i < 5 ? 2500 : 10_000); }
    console.log(`     ${id}: ${JSON.stringify(await wrong())}, ${await speed()} pictures a second, ${JSON.stringify(await drawn().catch(String))}`); await keep(`look-${id.replace('&', '-')}`, 500);
  }
}

if (looking) await look().catch((e) => ok(`looked: ${String(e.stack ?? e).slice(0, 700)}`, false));
else try {
  // As it comes: the link, the title, the board. (`debug` changes nothing but lets the test ask the game where its pieces stand.)
  await b.go(`http://localhost:${PORT}/?debug`);
  ok('the link opens the game at its title', await title(), JSON.stringify(await wrong())); await pause(1500); await keep('title');
  console.log(`     ${await b.run(() => `a window of ${innerWidth} x ${innerHeight} at ${devicePixelRatio}, ${document.visibilityState}, ${document.hasFocus() ? 'in front' : 'not in front'}`)}, ${await speed()} pictures a second`);
  ok('from the title to the board', await through(), JSON.stringify(await wrong())); await pause(1500); await keep('board');
  const heard = () => b.run(() => window.ears.map((c) => `${c.state} at ${c.currentTime.toFixed(1)} s`).join()), was = await heard(); await pause(700); const is = await heard(); ok(`sound is on: ${is}`, /running/.test(is) && is !== was, was);
  await move('on the first board'); await keep('moved'); ok('with nothing wrong', !(await b.run(() => window.wrong.length)), JSON.stringify(await wrong()));

  // A move by hand, and the computer's answer, which another thread works out.
  await b.go(game('ciudad')); ok('Ciudad is there', await entered('ciudad'), JSON.stringify(await waiting()));
  const sound = await b.run(() => { const { session: s, settings } = window.singularity; settings.value = { ...settings.value, computer: 'dark', first: 'light' }; s.newGame(); return s.phase.value; }); ok('a new game', sound === 'setup', sound); await pause(600);
  await press('Play'); ok('Play begins it', await playing(), JSON.stringify(await wrong())); await pause(2200);
  await move('in Ciudad');
  // With an action left the game asks once whether that is meant.
  await tap('.end-turn'); await pause(700); if (!(await state()).turns) await press('End turn'); await until(() => { const s = window.singularity.session; return s.match.turns.length === 2 && !s.moving.value && !s.thinking.value; }, 60); ok('the computer answers', (await state()).turns === 2, JSON.stringify(await state()));
  await tap('.clock-corner > button'); await pause(500); await tap('.dial [data-hour="night"]'); await pause(3500);
  ok("Ciudad's clock makes it night", (await b.run(() => window.singularity.stage.worldScene.options[0].value)) === 'night'); await keep('night');
  ok('still nothing wrong', !(await b.run(() => window.wrong.length)), JSON.stringify(await wrong()));

  // Every world: there, drawn, and nothing wrong.
  for (const id of WORLDS) {
    const from = Date.now(); await b.go(game(id)); const there = await entered(id), s = ((Date.now() - from) / 1000).toFixed(1); await pause(700);
    const d = there ? await drawn() : { colours: 0 }, bad = await wrong(), rate = there ? await b.run(() => { window.singularity.session.begin(); window.singularity.stage.wake(3); }).then(speed) : 0;
    ok(`${id}: there after ${s} s, drawn in ${d.colours} colours at ${d.w} x ${d.h}, ${rate} pictures a second`, there && d.colours > 40 && !d.error && !bad.length, JSON.stringify([there, d, bad]));
    if (id === 'swiss') console.log(`     drawn by ${d.by}`);
    if (['ciudad', 'noir', 'futuris', 'den', 'orinoco'].includes(id)) { await pause(900); await keep(id); }
  }

  // Inside a page of another site, which is how claude.ai shows it.
  await b.go(`http://127.0.0.1:${OTHER}/?debug`); await b.frame(0); ok('opens inside a page of another site too', await title(), JSON.stringify(await wrong().catch(String))); await pause(1200);
  ok('and goes through to the board there', await through(), JSON.stringify(await wrong())); await pause(1500); await move('in there');
  ok('with nothing wrong there', !(await b.run(() => window.wrong.length)), JSON.stringify(await wrong())); await b.frame(null); await keep('inside');
} catch (e) { ok(`finished: ${String(e.stack ?? e).slice(0, 700)}`, false); await keep('fail').catch(() => {}); }
await b.end();
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
