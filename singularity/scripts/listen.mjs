/**
 * Listens to the sound engine: node scripts/listen.mjs [substance,substance|all] [options]
 *   --beds          the backgrounds instead of the pieces
 *   --worlds        the worlds' own recordings and backgrounds, as each world plays them ([world,world] picks some)
 *   --page          plays the real page: first touch, a whole game, its end and undo, hidden; --page=worlds from world to world ([world,world] picks some)
 *   --live          drives the engine itself for a few seconds and reports what it left behind
 *   --wav=folder    writes everything it renders as WAV files
 *   --room=1.2,0.3  seconds and level of an echo (none otherwise)
 *   --near=0.5  --pitch=1  --takes=5 (averaged; every take differs a little)
 * Loudness is the loudest 0.4 s as in ITU-R BS.1770, at full volume; decay is the time to fall 40 dB from the peak;
 * make is what computing one note takes on the main thread, in ms (four in five take less); the game has a worker do it.
 * Needs the dev server, as look.mjs does, and queues behind it.
 */
import { execSync } from 'node:child_process';
import { mkdirSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2), only = args.find((a) => !a.startsWith('--')) ?? 'all';
const o = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const m = /^--([\w-]+)(?:=([\s\S]*))?$/.exec(a); return [m[1], m[2] ?? '1']; }));
const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch { playwright = require(`${execSync('npm root -g').toString().trim()}/playwright`); }

const lock = `${tmpdir()}/singularity-look.lock`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (;;) {
  try { mkdirSync(lock); break; } catch {
    try { if (Date.now() - statSync(lock).mtimeMs > 120_000) rmdirSync(lock); } catch { /* just freed */ }
    await sleep(60 + Math.random() * 60);
  }
}
const free = () => { try { rmdirSync(lock); } catch { /* already */ } };
process.on('exit', free);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { free(); process.exit(1); });

/** Runs in the page. */
async function listen({ substances, beds, worlds, room, near, pitch, takes, wav }) {
  const [{ Desk }, { Workshop }, { SCORES }, { MATTER }, { seeded }, { BEAT }] = await Promise.all(['desk', 'bench', 'scores', 'substances', 'synth', 'ambience'].map((m) => import(`/src/audio/${m}.ts`)));
  // The limiter needs a moment of silence to find its feet; a sound at the very start would be squeezed.
  const RATE = 48000, LEAD = 0.4;
  const weigh = async (buffer) => {
    const c = new OfflineAudioContext(2, buffer.length, RATE), s = c.createBufferSource(), shelf = c.createIIRFilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585]), high = c.createIIRFilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621]);
    s.buffer = buffer; s.connect(shelf).connect(high).connect(c.destination); s.start();
    return c.startRendering();
  };
  const spectrum = (x, from) => {
    // Energy-weighted mean frequency of the first 85 ms, from a plain FFT.
    const N = 4096, re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = (x[from + i] ?? 0) * (0.5 + 0.5 * Math.cos((Math.PI * i) / N));
    for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) [re[i], re[j]] = [re[j], re[i]]; }
    for (let len = 2; len <= N; len <<= 1) for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) {
      const a = (-2 * Math.PI * k) / len, c = Math.cos(a), s = Math.sin(a), u = i + k, v = u + len / 2, r = re[v] * c - im[v] * s, q = re[v] * s + im[v] * c;
      re[v] = re[u] - r; im[v] = im[u] - q; re[u] += r; im[u] += q;
    }
    let sum = 0, all = 0;
    for (let k = 1; k < N / 2; k++) { const p = re[k] ** 2 + im[k] ** 2; sum += p * k; all += p; }
    return all ? (sum / all) * (RATE / N) : 0;
  };
  const measure = async (buffer) => {
    const l = buffer.getChannelData(0), r = buffer.getChannelData(1), n = l.length;
    let peak = 0, at = 0, dc = 0, clipped = 0, jump = 0;
    for (let i = 0; i < n; i++) { const a = Math.max(Math.abs(l[i]), Math.abs(r[i])); if (a > peak) { peak = a; at = i; } if (a > 0.97) clipped++; dc += l[i]; if (i) jump = Math.max(jump, Math.abs(l[i] - l[i - 1])); }
    const w = await weigh(buffer), a = w.getChannelData(0), b = w.getChannelData(1), win = 0.4 * RATE, hop = 0.05 * RATE;
    let loud = 0, long = 0, count = 0;
    for (let s = 0; s + win <= n; s += hop) { let e = 0; for (let i = s; i < s + win; i++) e += a[i] ** 2 + b[i] ** 2; e /= win; loud = Math.max(loud, e); long += e; count++; }
    let end = at; const block = 480, rms = [];
    for (let s = 0; s + block <= n; s += block) { let e = 0; for (let i = s; i < s + block; i++) e += l[i] ** 2; rms.push(Math.sqrt(e / block)); }
    const top = Math.max(...rms), first = rms.findIndex((x) => x > top * 0.05);
    for (let i = 0; i < rms.length; i++) if (rms[i] > top * 0.01) end = i;
    const db = (x) => 10 * Math.log10(x || 1e-12);
    return { peak: 2 * db(peak), lufs: db(loud) - 0.691, mean: db(long / count) - 0.691, centroid: spectrum(l, Math.max(0, first * block)), decay: ((end - rms.indexOf(top)) * block) / RATE, dc: dc / n, clipped, jump };
  };
  const pcm = (buffer) => {
    const n = buffer.length, v = new DataView(new ArrayBuffer(44 + n * 4)), text = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
    text(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, n * 4, true);
    for (let c = 0; c < 2; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < n; i++) v.setInt16(44 + i * 4 + c * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true); }
    let s = ''; const u = new Uint8Array(v.buffer); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
    return btoa(s);
  };
  const rows = [], files = {};
  const render = async (name, seconds, seed, fill) => {
    const c = new OfflineAudioContext(2, seconds * RATE, RATE), random = seeded(seed), desk = new Desk(c, new Workshop(random, true), random);
    desk.levels({ all: 1, pieces: 1, ambience: 1, music: 1, interface: 1 }, true); desk.nearness(near, true);
    await fill(desk, c);
    const out = await c.startRendering();
    if (wav && seed === 1) files[name] = pcm(out);
    return measure(out);
  };
  const mean = (list) => Object.fromEntries(Object.keys(list[0]).map((k) => [k, list.reduce((s, x) => s + x[k], 0) / list.length]));

  if (worlds) {
    const [{ loadWorld, WORLDS }, { AS_LOUD }, { heavier }] = await Promise.all(['/src/worlds/index.ts', '/src/audio/engine.ts', '/src/audio/scores.ts'].map((m) => import(m)));
    const settle = async (desk) => { while (desk.shop.busy || desk.cutting === 'coming') await new Promise((r) => setTimeout(r, 2)); };
    for (const { id } of WORLDS) {
      if (!substances.includes('all') && !substances.includes(id)) continue;
      const { voice } = await loadWorld(id), { kit } = voice;
      if (kit) for (const [sound, cue, w, seconds] of [['select', 'select', {}, 1], ['drop', 'drop', {}, 1], ['refuse', 'refuse', {}, 1], ['land 1', 'land', {}, 1.5], ['land 2/1', 'land', { cubes: 2, area: 1 }, 1.5], ['land 2/2', 'land', { cubes: 2, area: 2 }, 1.5], ['land 4/4', 'land', { cubes: 4, area: 4 }, 1.5], ['land 8/4', 'land', { cubes: 8, area: 4 }, 2], ['slide 1', 'slide', {}, 1], ['slide 8', 'slide', { cubes: 8 }, 1], ['crush', 'crush', {}, 4], ['turn', 'turn', {}, 1.5], ['win', 'win', {}, 5], ['lose', 'lose', {}, 3]]) {
        const list = [];
        for (let seed = 1; seed <= takes; seed++) list.push(await render(`${id}-${sound.replace(/\W/g, '-')}`, LEAD + seconds + (voice.room?.seconds ?? 0), seed, async (desk) => {
          await desk.voice({ ...voice, loop: undefined, far: undefined, ambience: 'none' }); await settle(desk);
          if (desk.cutting !== 'ready') throw new Error(`${id}: recordings ${desk.cutting}`);
          const weight = { cubes: 1, area: 1, ms: 500, ...w }, strikes = kit.cue(cue, weight, desk.rand);
          if (strikes) desk.perform({ strikes, loud: AS_LOUD[cue] + (w.cubes ? heavier(w.cubes) : 0) - (kit.ease ?? 0) }, cue === 'turn' ? 'interface' : 'pieces', LEAD);
          await settle(desk);
        }));
        rows.push({ substance: id, sound, ...mean(list), make: 0 });
      }
      if (voice.loop || voice.far || voice.clock || (voice.ambience ?? 'none') !== 'none') rows.push({ substance: id, sound: 'background', make: 0, ...await render(`${id}-background`, 60, 1, async (desk, c) => {
        // Whatever is far off comes early here, or a minute would miss it.
        const often = (far) => far?.map((f) => ({ ...f, every: [f.every[0] / 4, f.every[1] / 4] })), early = (l) => ({ ...l, far: often(l.far) }), { loop } = voice;
        desk.levels({ all: 1, pieces: 1, ambience: 1, music: 1, interface: 1 }, true);
        await desk.background({ ...voice, far: often(voice.far), loop: loop && ('of' in loop ? early(loop.of[loop.first]) : early(loop)) });
        desk.bed.run(false);
        for (let t = BEAT; t < 59; t += BEAT) void c.suspend(t).then(async () => { desk.bed.beat(); await settle(desk); await new Promise((r) => setTimeout(r, 30)); return c.resume(); });
      }) });
    }
  } else if (beds) {
    for (const kind of ['hum', 'room', 'rain', 'city', 'wind', 'vacuum', 'sea', 'store']) {
    rows.push({ sound: kind, ...await render(kind, 40, 1, async (desk, c) => {
      await desk.background({ substance: 'wood', ambience: kind });
      desk.bed.run(false);
      for (let t = BEAT; t < 39; t += BEAT) void c.suspend(t).then(async () => { desk.bed.beat(); while (desk.shop.busy) await new Promise((r) => setTimeout(r, 1)); return c.resume(); });
    }) });
    }
    // Another background and room halfway, and the gate shut and opened: any click shows as a jump.
    rows.push({ sound: 'changes', ...await render('changes', 14, 1, async (desk, c) => {
      const v = { substance: 'wood', ambience: 'rain', room: { seconds: 1.5, level: 0.4 } };
      await desk.voice(v); desk.bed.run(false);
      void c.suspend(4).then(async () => { await desk.voice({ substance: 'glass', ambience: 'city', room: { seconds: 0.5, level: 0.3 } }); desk.bed.run(false); return c.resume(); });
      void c.suspend(9).then(() => { desk.gate(false, 0.07); return c.resume(); });
      void c.suspend(9.5).then(() => { desk.gate(true, 0.25); return c.resume(); });
    }) });
    // A four-second recording with silence at both ends, over many passes.
    const file = new OfflineAudioContext(2, 4.4 * RATE, RATE), src = file.createBufferSource(), b = file.createBuffer(2, 4 * RATE, RATE), random = seeded(9);
    for (const ch of [0, 1]) { const d = b.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = 0.4 * (random() - 0.5); }
    src.buffer = b; src.connect(file.destination); src.start(0.2);
    const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(pcm(await file.startRendering())), (ch) => ch.charCodeAt(0))]));
    let level = [];
    const passes = await render('recording', 24, 1, async (desk, c) => {
      await desk.background({ substance: 'wood', loop: { url, level: 0.3 } });
      for (let t = 0.5; t < 23.5; t += 0.5) void c.suspend(t).then(async () => { await new Promise((r) => setTimeout(r, 5)); return c.resume(); });
      const done = c.startRendering.bind(c);
      c.startRendering = async () => { const out = await done(), d = out.getChannelData(0); for (let s = 8; s < 23; s += 0.1) { let e = 0; for (let i = Math.round(s * RATE), n = i + 0.1 * RATE; i < n; i++) e += d[i] ** 2; level.push(10 * Math.log10(e / (0.1 * RATE) + 1e-12)); } return out; };
    });
    rows.push({ sound: `recording, ${(Math.max(...level) - Math.min(...level)).toFixed(1)} dB swing`, ...passes });
  } else for (const substance of substances.includes('all') ? Object.keys(MATTER) : substances) {
    const v = { substance, pitch, ...(room ? { room } : {}) };
    for (const [sound, seconds, channel, score] of [
      ['land 1', 1.2, 'pieces', ['landing', v, 1, 1, true]], ['land 3/1', 1.2, 'pieces', ['landing', v, 3, 1, true]], ['land 3/3', 1.2, 'pieces', ['landing', v, 3, 3, true]],
      ['land 8/4', 1.5, 'pieces', ['landing', v, 8, 4, true]], ['set down', 1, 'pieces', ['landing', v, 1, 1, false]],
      ['roll 3', 1, 'pieces', ['moving', v, 3, 500, false]], ['slide 1', 1, 'pieces', ['moving', v, 1, 500, true]],
      ['crush', 2, 'pieces', ['crushing', v]], ['through', 1.8, 'pieces', ['passage', v]], ['select', 0.6, 'pieces', ['touching', v]], ['refuse', 0.8, 'pieces', ['refusal', v]],
      ['turn', 1.5, 'interface', ['turnCue', v]], ['danger', 1.6, 'interface', ['warning', v]], ['tick', 0.5, 'interface', ['ticking', v, true]],
      ['win', 4, 'pieces', ['ending', v, true]], ['lose', 3, 'pieces', ['ending', v, false]],
    ]) {
      const list = [];
      const spent = [], [name, ...how] = score;
      for (let k = 0; k < 6; k++) for (const n of SCORES[name](...how)) { const t = performance.now(); n.make(RATE, Math.random); spent.push(performance.now() - t); }
      for (let seed = 1; seed <= takes; seed++) list.push(await render(`${substance}-${sound.replace(/\W/g, '-')}`, LEAD + seconds + (room ? room.seconds : 0), seed, async (desk) => {
        await desk.voice(v);
        desk.perform(score, channel, LEAD);
        while (desk.shop.busy) await new Promise((r) => setTimeout(r, 1));
      }));
      rows.push({ substance, sound, ...mean(list), make: spent.sort((a, b) => a - b)[Math.floor(spent.length * 0.8)] ?? 0 });
    }
  }
  return { rows, files };
}

/** Also in the page: the real thing, in real time. */
async function live() {
  const { Engine } = await import('/src/audio/engine.ts'), wait = (ms) => new Promise((r) => setTimeout(r, ms)), out = {};
  let opened = 0, ctx = null, sources = 0, ended = 0, longest = 0, running = true, last = performance.now();
  const start = AudioBufferSourceNode.prototype.start;
  let asked = 0; const lag = [];
  AudioBufferSourceNode.prototype.start = function (...a) { sources++; if (asked) { lag.push(+(performance.now() - asked).toFixed(1)); asked = 0; } this.addEventListener('ended', () => ended++); return start.apply(this, a); };
  const tasks = []; new PerformanceObserver((l) => tasks.push(...l.getEntries().map((e) => Math.round(e.duration)))).observe({ entryTypes: ['longtask'] });
  const e = new Engine(() => { opened++; return (ctx = new AudioContext()); });
  e.setVoice({ substance: 'wood', room: { seconds: 0.6, level: 0.3 }, ambience: 'rain' });
  e.setLevels({ all: 0.8, pieces: 1, ambience: 0.5, music: 0.5, interface: 0.6 }); e.select(); e.suspend(true); e.suspend(false);
  out.openedBeforeTouch = opened;
  let t = performance.now(); e.unlock(); out.unlockMs = performance.now() - t;
  void (async () => { while (running) { const n = performance.now(); longest = Math.max(longest, n - last); last = n; await wait(0); } })();
  await wait(1500); out.longestGapWhileStarting = Math.round(longest); out.state = ctx.state; longest = 0;
  await wait(4000); out.longestGapIdle = Math.round(longest); longest = 0;
  const cost = {};
  const timed = (name, f) => { const s = performance.now(); f(); cost[name] = Math.max(cost[name] ?? 0, +(performance.now() - s).toFixed(2)); };
  const worlds = [['stone', 'wind'], ['glass', 'vacuum'], ['metal', 'none'], ['digital', 'hum'], ['dust', 'sea'], ['concrete', 'city'], ['plastic', 'store'], ['paper', 'room']];
  for (const [substance, ambience] of worlds) {
    timed('setVoice', () => e.setVoice({ substance, ambience, room: { seconds: 2.6, level: 0.3, tone: Math.random() } }));
    timed('lift', () => e.lift(3, 500, false)); await wait(250); e.setNearness(Math.random()); await wait(250);
    timed('crush', () => e.crush()); timed('land', () => e.land(3, 3, true)); timed('turn', () => e.turn());
    await wait(350); asked = performance.now(); e.select(); await wait(60); asked = 0; timed('through', () => e.through()); timed('danger', () => e.danger()); timed('tick', () => e.tick(true)); timed('win', () => e.win(true));
  }
  out.costMs = cost; out.msFromTouchToSound = lag; out.longestGapWhilePlaying = Math.round(longest);
  e.setVoice({ substance: 'wood', ambience: 'none' }); await wait(9000);
  out.sourcesLeft = sources - ended - 0; out.sources = sources;
  // Twenty seconds of a quiet tone in a file large enough to be streamed.
  const long = new Uint8Array(44 + 20 * 48000 * 2), head = new DataView(long.buffer); [...'RIFF    WAVEfmt '].forEach((c, i) => head.setUint8(i, c.charCodeAt(0)));
  head.setUint32(4, long.length - 8, true); head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 1, true); head.setUint32(24, 48000, true); head.setUint32(28, 96000, true); head.setUint16(32, 2, true); head.setUint16(34, 16, true); [...'data'].forEach((c, i) => head.setUint8(36 + i, c.charCodeAt(0))); head.setUint32(40, long.length - 44, true);
  let el = null; const open = window.Audio; window.Audio = function (u) { return (el = new open(u)); };
  e.setVoice({ substance: 'wood', loop: { url: URL.createObjectURL(new Blob([long], { type: 'audio/wav' })), level: 0.3, long: true } }); await wait(700); out.streamAt = el?.currentTime;
  e.suspend(true); out.streamPaused = el?.paused; e.suspend(false); await wait(100); out.streamResumed = el && !el.paused;
  e.setVoice({ substance: 'wood' }); await wait(3000); out.streamReleased = !el?.getAttribute('src');
  e.suspend(true); await wait(300); out.hidden = ctx.state; e.land(1, 1, true); const quiet = sources;
  e.suspend(false); await wait(200); out.back = ctx.state; e.land(1, 1, true); await wait(100); out.playsAgain = sources > quiet;
  e.setLevels({ all: 0, pieces: 1, ambience: 1, music: 1, interface: 1 }); await wait(300); out.muted = ctx.state;
  const before = sources; e.crush(); e.win(true); await wait(200); out.madeWhileMuted = sources - before;
  e.setLevels({ all: 0.5, pieces: 1, ambience: 1, music: 1, interface: 1 }); await wait(200); out.unmuted = ctx.state; out.contexts = opened; out.longTasks = tasks;
  running = false; await ctx.close();
  return out;
}

/** The game itself, with a real pointer and the browser's own rules about sound. */
async function play() {
  const browser = await playwright.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let failed = 0;
  const ok = (what, good, seen = '') => { if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', what, seen); };
  try {
    const p = await browser.newPage({ viewport: { width: 480, height: 360 } }), S = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms), files = [];
    p.setDefaultTimeout(60_000);
    p.on('pageerror', (e) => ok(`no page errors: ${e}`, false));
    p.on('request', (r) => { const f = /([\w-]+\.(?:mp3|opus))/.exec(r.url())?.[1]; if (f && r.resourceType() !== 'script') files.push(f); });
    await p.addInitScript(() => { if (!localStorage.getItem('singularity:settings')) localStorage.setItem('singularity:settings', JSON.stringify({ quality: 'low' })); });
    await p.addInitScript(() => {
      // Listens at the very end of the chain, and keeps an eye on every player there is.
      const ear = (window.ear = { ctx: null, made: 0, started: 0, players: [], most: 0, dates: 0 }), connect = AudioNode.prototype.connect, start = AudioBufferSourceNode.prototype.start, Context = window.AudioContext, Player = window.Audio;
      window.AudioContext = class extends Context { constructor(...a) { super(...a); ear.made++; ear.ctx = this; ear.tap = this.createAnalyser(); ear.tap.fftSize = 32768; } };
      AudioNode.prototype.connect = function (to, ...rest) { if (to === ear.ctx?.destination && this !== ear.tap) connect.call(this, ear.tap); return connect.call(this, to, ...rest); };
      AudioBufferSourceNode.prototype.start = function (...a) { ear.started++; return start.apply(this, a); };
      window.Audio = function (...a) { const el = new Player(...a); ear.players.push(el); return el; };
      setInterval(() => { ear.most = Math.max(ear.most, ear.players.filter((e) => !e.paused && !/evening/.test(e.src)).length); }, 20);
      /** dB over the last two thirds of a second, and the highest sample. */
      ear.level = () => { if (!ear.tap || ear.ctx.state !== 'running') return -120; const d = new Float32Array(32768); ear.tap.getFloatTimeDomainData(d); return Math.round(10 * Math.log10(d.reduce((s, x) => s + x * x, 0) / d.length + 1e-12)); };
    });
    const level = () => S(() => ear.level()), sounding = () => S(() => ear.players.filter((e) => !e.paused).map((e) => decodeURI(e.src).split('/').pop())), state = () => S(() => ear.ctx?.state);
    const visit = async (id) => { await S(async (w) => { const { loadWorld } = await import('/src/worlds/index.ts'); await singularity.session.enter(await loadWorld(w)); }, id); };
    await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?debug&world=den`);
    await p.waitForFunction(() => window.singularity?.session.world.value && !singularity.session.loading.value);
    await S(() => { const { settings } = singularity; settings.value = { ...settings.value, computer: null, levels: { all: 1, pieces: 1, ambience: 1, music: 1, interface: 1 } }; });
    await wait(500);
    ok('nothing is opened or fetched before a touch', (await S(() => ear.made)) === 0 && !files.length, files.join());
    await p.mouse.click(4, 356); await wait(1900);
    if (o.page === 'worlds') await S(() => singularity.session.begin()); else {
    ok('the first touch opens one context', (await S(() => ear.made)) === 1 && (await state()) === 'running', await state());
    ok('quiet while a game is being chosen', (await level()) < -70, `${await level()} dB`);
    await S(() => singularity.session.begin()); await wait(5500);
    ok('Begin brings the place up', (await level()) > -50, `${await level()} dB, ${files.join()}`);
    ok('and one record', (await sounding()).length === 1, await sounding());
    await S(() => { const { settings } = singularity; settings.value = { ...settings.value, levels: { ...settings.value.levels, ambience: 0, music: 0 } }; }); await wait(1800);
    ok('the faders of place and music silence them', (await level()) < -70 && !(await sounding()).length, `${await level()} dB`);
    const before = await S(() => ear.started);
    const rolled = await S(async () => { const { session: s, stage } = singularity; stage.table.rate = 2; for (const x of s.match.pieces) { const m = x.type !== 'cabeza' && s.match.moves(x.id)[0]; if (m) { await s.act(x.id, m.key); return x.type; } } });
    let loudest = -120; for (let i = 0; i < 8; i++) { loudest = Math.max(loudest, await level()); await wait(120); }
    ok(`a roll is heard (${rolled})`, (await S(() => ear.started)) > before && loudest > -70, `${loudest} dB`);
    await wait(900);
    await S(() => { const { settings } = singularity; settings.value = { ...settings.value, levels: { ...settings.value.levels, ambience: 1, music: 1 } }; }); await wait(2500);
    ok('and bring them back', (await level()) > -50 && (await sounding()).length === 1, `${await level()} dB`);
    // Both Cabezas walk; the first to arrive ends the game.
    const won = await S(async () => {
      const { session: s, stage } = singularity; ear.steps = 0; stage.table.rate = 12;
      for (let i = 0; i < 600 && s.phase.value === 'play'; i++) {
        const m = s.match, way = m.player === 'light' ? -1 : 1, all = m.pieces.filter((x) => x.owner === m.player).flatMap((x) => m.moves(x.id).map((v) => ({ x, v })));
        const best = all.map((o) => ({ ...o, n: o.x.type === 'cabeza' ? way * (o.v.to.row - o.x.row) * 10 + 3 * Math.random() : m.player === 'dark' ? 20 + Math.random() : 4 * Math.random() })).sort((a, b) => b.n - a.n)[0];
        stage.table.rate = 12; const step = best.x.type === 'cabeza' && !ear.steps, b = ear.started; await s.act(best.x.id, best.v.key); if (step) { await new Promise((r) => setTimeout(r, 250)); ear.steps = ear.started - b; }
      }
      return `${s.phase.value} ${JSON.stringify(s.match.status)} after ${s.match.turns.length} turns${s.moving.value ? ", moving" : ""}`;
    });
    ok('a step of the Cabeza is heard', (await S(() => ear.steps)) > 0, `${await S(() => ear.steps)} sounds`);
    ok('a game is won', won.startsWith('over') && won.includes('won'), won);
    await wait(4500);
    ok('the place winds down at the end', (await level()) < -65 && !(await sounding()).length, `${await level()} dB`);
    await S(() => { const { settings } = singularity, l = settings.value.levels; settings.value = { ...settings.value, levels: { ...l, all: 0 } }; settings.value = { ...settings.value, levels: l }; }); await wait(1500);
    ok('muting and back does not start it again', (await level()) < -65 && !(await sounding()).length, `${await level()} dB`);
    await S(() => singularity.session.undo()); await wait(2500);
    ok('undo brings it back', (await level()) > -50 && (await sounding()).length === 1, `${await level()} dB ${await sounding()}`);
    const hide = (on) => S((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, on);
    await hide(true); await wait(500);
    ok('hidden: all of it stops', (await state()) === 'suspended' && !(await sounding()).length, await state());
    await hide(false); await wait(1200);
    ok('and goes on when seen again', (await state()) === 'running' && (await level()) > -50 && (await sounding()).length === 1, `${await level()} dB`);
    }
    if (o.page !== 'worlds') return;
    await wait(1500);
    const kept = files.length;
    await S(() => { const { settings } = singularity; settings.value = { ...settings.value, levels: { ...settings.value.levels, all: 0 } }; ear.before = ear.started; }); await wait(500);
    await visit('noir'); await S(async () => { const { session: s } = singularity; for (const x of s.match.pieces) { const m = s.match.moves(x.id)[0]; if (m) { await s.act(x.id, m.key); break; } } }); await wait(600);
    ok('at zero volume nothing is made or fetched', (await state()) === 'suspended' && (await S(() => ear.started === ear.before)) && files.length === kept, files.slice(kept).join());
    await S(() => { ear.most = 0; const { settings } = singularity; settings.value = { ...settings.value, levels: { ...settings.value.levels, all: 1 } }; });
    for (const id of only === 'all' ? ['den', 'tienda', 'watermark', 'monolith', 'ciudad'] : only.split(',')) {
      const from = files.length; await visit(id); await wait(3000);
      // Slow machines take their time to decode; the Monolith alone has nothing to say.
      let l = -120; for (let i = 0; i < 24 && l < -60 && id !== 'monolith'; i++) { l = await level(); await wait(500); }
      ok(`${id} is ${id === 'monolith' ? 'silent' : 'heard'}`, id === 'monolith' ? (await level()) < -70 : l > -60, `${l} dB, ${(await sounding()).join() || 'no record'} | fetched ${files.slice(from).join(' ')}`);
      const heard = await S(async () => { const { session: s } = singularity; for (const x of s.match.pieces) { const m = x.type !== 'cabeza' && s.match.moves(x.id)[0]; if (m) { await s.act(x.id, m.key); const n = ear.started; s.sound.land(3, 3, true); s.sound.crush(); await new Promise((r) => setTimeout(r, 900)); return ear.started - n; } } return -1; });
      ok(`${id}: a landing and a crush are heard`, heard >= 2, `${heard} sounds`);
    }
    ok('never two musics at once', (await S(() => ear.most)) <= 1 + 0, `at most ${await S(() => ear.most)} players, ${await S(() => ear.players.length)} made`);
    if (only !== 'all' && !only.endsWith('ciudad')) return;
    const from = files.length; await S(() => { const { session: s, settings } = singularity, o = s.stage.worldScene.options[0]; o.set('night'); settings.value = { ...settings.value, worldOptions: { ...settings.value.worldOptions, 'ciudad.time': 'night' } }; }); await wait(1500);
    ok('the street follows the hour', files.slice(from).includes('city-night.mp3'), files.slice(from).join());
    ok('one context all along', (await S(() => ear.made)) === 1);
  } finally { await browser.close(); console.log(failed ? `${failed} failed` : 'All passed'); process.exitCode = failed ? 1 : 0; }
}
if (o.page) { await play(); process.exit(); }

const browser = await playwright.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage();
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type().toUpperCase(), m.text().slice(0, 600)); });
  page.on('pageerror', (e) => console.log('PAGE ERROR', (e.stack ?? String(e)).slice(0, 900)));
  // A plain file from the same server: the game itself is not needed.
  await page.goto(`http://localhost:${process.env.PORT ?? 5199}/src/audio/sounds.ts`);
  if (o.live) console.log(JSON.stringify(await page.evaluate(live), null, 1));
  else {
    const [seconds, level] = (o.room ?? '').split(',').map(Number);
    const { rows, files } = await page.evaluate(listen, { substances: only.split(','), beds: !!o.beds, worlds: !!o.worlds, room: o.room ? { seconds, level } : null, near: Number(o.near ?? 0.5), pitch: Number(o.pitch ?? 1), takes: Number(o.takes ?? 5), wav: !!o.wav });
    const f = (x, d = 1) => x.toFixed(d).padStart(8), head = ['peak dB', 'LUFS', ...(o.beds ? ['mean'] : []), 'centroid', 'decay s', 'DC', 'clipped', 'jump', ...(o.beds ? [] : ['make'])];
    console.log(' '.repeat(o.beds ? 32 : 20) + head.map((h) => h.padStart(8)).join(' '));
    for (const r of rows) console.log(`${r.substance ?? ''} ${r.sound}`.padEnd(o.beds ? 32 : 20) + [f(r.peak), f(r.lufs), ...(o.beds ? [f(r.mean)] : []), f(r.centroid, 0), f(r.decay, 2), f(r.dc, 5), f(r.clipped, 0), f(r.jump, 3), ...(o.beds ? [] : [f(r.make, 2)])].join(' '));
    if (o.wav) { mkdirSync(o.wav, { recursive: true }); for (const [name, data] of Object.entries(files)) writeFileSync(join(o.wav, `${name}.wav`), Buffer.from(data, 'base64')); console.log(`${Object.keys(files).length} files in ${o.wav}`); }
  }
} finally { await browser.close(); }
