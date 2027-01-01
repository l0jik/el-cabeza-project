import { describe, expect, it } from 'vitest';
import { chimes, crushing, ending, landing, moving, pad, passage, radio, refusal, strings, ticking, ticktock, till, touching, turnCue, warning, type Score } from '../src/audio/scores';
import { SILENT } from '../src/audio/sounds';
import { Engine } from '../src/audio/engine';
import { BUDGET, sliced } from '../src/audio/slices';
import { Bench, Workshop, type Reply } from '../src/audio/bench';
import { echo, noise, roomSeconds, turn } from '../src/audio/space';
import { Ambience, spoken } from '../src/audio/ambience';
import { CREDITS } from '../src/audio/credits';
import { steel, stabs, stone } from '../src/audio/kits';
import { Jukebox } from '../src/audio/music';
import { bounds, cutTo, type Clip, type Cue, type Kit, type Weight } from '../src/audio/recorded';
import { MATTER } from '../src/audio/substances';
import { seeded, Tape, weigh } from '../src/audio/synth';
import type { Substance, Voice } from '../src/audio/voice';

const RATE = 48000, SUBSTANCES = Object.keys(MATTER) as Substance[];
const render = (s: Score, seed = 1): Float32Array[] => { const r = seeded(seed); return s.map((n) => n.make(RATE, r)); };
const first = (s: Score, seed = 1): Float32Array => render(s, seed)[0]!;
const loudness = (d: Float32Array): number => 10 * Math.log10(weigh(d, RATE).power);
/** Mean of a measure over several takes: each take is a little different on purpose. */
const mean = (f: (seed: number) => number): number => { let s = 0; for (let i = 1; i <= 12; i++) s += f(i); return s / 12; };
/** Crossings of zero a second, weighed by energy: enough to tell high from low. */
const height = (d: Float32Array): number => { let e = 0, de = 0; for (let i = 1; i < d.length; i++) { e += d[i]! ** 2; de += (d[i]! - d[i - 1]!) ** 2; } return (Math.sqrt(de / e) * RATE) / (2 * Math.PI); };
const ringing = (d: Float32Array): number => {
  const rms: number[] = [];
  for (let i = 0; i + 240 <= d.length; i += 240) { let e = 0; for (let k = i; k < i + 240; k++) e += d[k]! ** 2; rms.push(e); }
  const top = Math.max(...rms);
  return (rms.reduce((last, e, i) => (e > top * 1e-4 ? i : last), 0) * 240) / RATE;
};
const every = (v: Voice): Record<string, Score> => ({
  land: landing(v, 3, 3, true), big: landing(v, 8, 4, true), seat: landing(v, 1, 1, false), roll: moving(v, 3, 500, false), slide: moving(v, 1, 500, true), crush: crushing(v), through: passage(v),
  select: touching(v), refuse: refusal(v), turn: turnCue(v), danger: warning(v), tick: ticking(v, true), win: ending(v, true), lose: ending(v, false),
});

describe('the sounds of a substance', () => {
  for (const substance of SUBSTANCES) it(`${substance}: every sound is clean, begins and ends at rest, and never the same twice`, () => {
    for (const [name, score] of Object.entries(every({ substance }))) {
      const a = render(score, 1), b = render(score, 2);
      a.forEach((d, i) => {
        const { top } = weigh(d, RATE), dc = d.reduce((s, x) => s + x, 0) / d.length;
        expect(top, name).toBeGreaterThan(0.001);
        expect(top, name).toBeLessThanOrEqual(0.951);
        expect(Math.abs(dc), name).toBeLessThan(0.005);
        expect(Math.abs(d[0]!), name).toBeLessThan(0.02);
        expect(Math.abs(d.at(-1)!), name).toBeLessThan(1e-6);
        expect(d.every(Number.isFinite), name).toBe(true);
        expect(d.some((x, k) => x !== b[i]![k]), name).toBe(true);
        expect(d.length / RATE, name).toBeLessThan(5);
      });
    }
  });

  for (const substance of SUBSTANCES) it(`${substance}: mass lowers the pitch, lengthens the ring and adds some weight`, () => {
    const at = (cubes: number, area: number, f: (d: Float32Array) => number): number => mean((s) => f(first(landing({ substance }, cubes, area, true), s)));
    expect(at(3, 1, height)).toBeLessThan(at(1, 1, height));
    expect(at(8, 4, height)).toBeLessThan(at(3, 1, height) * 0.9);
    expect(at(8, 4, ringing)).toBeGreaterThan(at(1, 1, ringing) * 1.15);
    expect(at(8, 4, loudness) - at(1, 1, loudness)).toBeGreaterThan(2);
    expect(at(8, 4, loudness) - at(1, 1, loudness)).toBeLessThan(8);
  });

  it('the wide face of a piece lands lower than its narrow end', () => {
    for (const substance of ['wood', 'glass', 'metal', 'plastic', 'digital'] as const)
      expect(mean((s) => height(first(landing({ substance }, 3, 3, true), s)))).toBeLessThan(mean((s) => height(first(landing({ substance }, 3, 1, true), s))));
  });

  it('a typewriter and a drawing table speak for some of them, as loud and as clean', () => {
    for (const manner of ['typewriter', 'drawing'] as const) for (const [name, score] of Object.entries({ ...every({ substance: 'paper', manner }), drop: touching({ substance: 'paper', manner }, true) })) for (const d of render(score)) {
      expect(weigh(d, RATE).top, name).toBeGreaterThan(0.001);
      expect(Math.abs(d.at(-1)!), name).toBeLessThan(1e-6);
      expect(Math.abs(loudness(first(every({ substance: 'paper', manner })['select']!)) - loudness(first(touching({ substance: 'paper' }))))).toBeLessThan(3);
    }
  });

  it('what is far off stays quiet, and begins and ends at rest', () => {
    for (const score of [till(), radio(), pad(0), pad(3), strings(1), ticktock(), chimes()]) for (const d of render(score)) {
      expect(weigh(d, RATE).top).toBeLessThanOrEqual(0.081);
      expect(loudness(d)).toBeLessThan(-42);
      expect(d.every(Number.isFinite)).toBe(true);
      expect(Math.abs(d.at(-1)!)).toBeLessThan(1e-6);
    }
    expect(ticktock()[0]!.make(RATE, seeded(1)).length).toBe(2 * RATE);
  });

  it('are as loud as each other', () => {
    for (const make of [(v: Voice) => landing(v, 3, 3, true), touching, (v: Voice) => moving(v, 2, 500, true), (v: Voice) => crushing(v).slice(0, 1), turnCue]) {
      const all = SUBSTANCES.map((substance) => mean((s) => loudness(first(make({ substance }), s))));
      expect(Math.max(...all) - Math.min(...all)).toBeLessThan(2.5);
    }
  });

  it('keep their order: a tick below a touch, a touch below a landing, a landing below a crush', () => {
    for (const substance of SUBSTANCES) {
      const v = { substance }, l = (s: Score): number => loudness(first(s));
      expect(l(ticking(v))).toBeLessThan(l(touching(v)));
      expect(l(moving(v, 3, 500, false))).toBeLessThan(l(landing(v, 3, 3, true)) - 12);
      expect(l(touching(v))).toBeLessThan(l(landing(v, 1, 1, true)));
      expect(l(landing(v, 1, 1, false))).toBeLessThan(l(landing(v, 1, 1, true)) - 5);
      expect(l(landing(v, 3, 3, true))).toBeLessThan(l(crushing(v)));
    }
  });

  it('a roll lasts as long as the move, and a world can silence it but not a slide', () => {
    for (const ms of [250, 500, 800]) expect(first(moving({ substance: 'wood' }, 3, ms, false)).length / RATE).toBeCloseTo(ms / 1000 + 0.03, 3);
    expect(moving({ substance: 'wood', roll: 0 }, 3, 500, false)).toHaveLength(0);
    expect(moving({ substance: 'wood', roll: 0 }, 3, 500, true)).toHaveLength(1);
  });

  it('a world can bring its own notes and its own pitch', () => {
    expect(ending({ substance: 'metal', figure: [200, 300, 400, 500] }, true)).toHaveLength(5);
    expect(ending({ substance: 'metal' }, false)).toHaveLength(2);
    expect(height(first(landing({ substance: 'glass', pitch: 0.6 }, 1, 1, true)))).toBeLessThan(height(first(landing({ substance: 'glass' }, 1, 1, true))) * 0.8);
  });

  it('the passage only ever sinks', () => {
    const part = (a: number, b: number): number => mean((s) => height(first(passage({ substance: 'stone' }), s).subarray(a * RATE, b * RATE)));
    expect(part(0.1, 0.25)).toBeGreaterThan(part(0.25, 0.4));
    expect(part(0.25, 0.4)).toBeGreaterThan(part(0.4, 0.55));
  });
});

describe('the raw material', () => {
  it('a struck mode has the pitch and the decay it was given', () => {
    const t = new Tape(RATE, 1, seeded(1));
    t.ring(0, 440, 0.5, 0.1);
    let up = 0;
    for (let i = 1; i < RATE / 2; i++) if (t.data[i - 1]! < 0 && t.data[i]! >= 0) up++;
    expect(Math.abs(up / 0.5 - 440)).toBeLessThan(4);
    const peak = (a: number): number => Math.max(...t.data.subarray(a * RATE, (a + 0.01) * RATE));
    expect(peak(0.2) / peak(0.1)).toBeCloseTo(Math.exp(-1), 2);
    expect(peak(0)).toBeCloseTo(0.5, 1);
  });

  const run = (g: Generator<void, void>): number => { let n = 0; while (!g.next().done) n++; return n; };

  it('noise is seamless, even and made in many small steps', () => {
    for (const colour of ['white', 'brown'] as const) {
      const d = new Float32Array(RATE * 2);
      expect(run(noise(d, RATE, colour, seeded(3)))).toBeGreaterThan(40);
      let step = 0; for (let i = 1; i < d.length; i++) step = Math.max(step, Math.abs(d[i]! - d[i - 1]!));
      expect(Math.abs(d[0]! - d.at(-1)!)).toBeLessThanOrEqual(step);
      const rms = (a: number, b: number): number => Math.sqrt(d.subarray(a * RATE, b * RATE).reduce((s, x) => s + x * x, 0) / ((b - a) * RATE));
      expect(rms(0, 2)).toBeGreaterThan(0.15); expect(rms(0, 2)).toBeLessThan(0.25);
      if (colour === 'white') expect(rms(0, 0.25) / rms(1, 1.25)).toBeCloseTo(1, 1);
    }
  });

  it('an echo has an energy of one, dies away over its time and darkens', () => {
    const room = { seconds: 1.2, level: 1, tone: 0.5 }, d = new Float32Array(roomSeconds(room) * RATE);
    run(echo(d, RATE, room, seeded(4)));
    const energy = (a: number, b: number): number => d.subarray(a * RATE, b * RATE).reduce((s, x) => s + x * x, 0);
    expect(energy(0, 1.2)).toBeCloseTo(1, 3);
    expect(energy(0.6, 0.8)).toBeLessThan(energy(0.05, 0.25) * 0.02);
    expect(height(d.subarray(0.5 * RATE, 0.7 * RATE))).toBeLessThan(height(d.subarray(0.02 * RATE, 0.2 * RATE)));
    expect(roomSeconds({ seconds: 40, level: 1 })).toBeLessThan(5);
  });

  it('a transform there and back changes nothing, and a tone stands where it should', () => {
    const n = 1024, re = Float64Array.from({ length: n }, (_, i) => Math.cos((2 * Math.PI * 37 * i) / n)), im = new Float64Array(n), was = re.slice();
    run(turn(re, im, false));
    expect(re[37]).toBeCloseTo(n / 2, 6); expect(Math.hypot(re[36]!, im[36]!)).toBeLessThan(1e-6);
    run(turn(re, im, true));
    expect(Math.max(...re.map((x, i) => Math.abs(x / n - was[i]!)))).toBeLessThan(1e-12);
  });

  it('a room gives a sound two different ears, as loud as its level says, and dies away', async () => {
    const got: Reply[] = [], b = new Bench(seeded(5)), room = { seconds: 0.8, level: 1 };
    await new Promise<void>((ok) => b.make({ sound: ['landing', { substance: 'wood' }, 3, 3, true], rate: RATE, echo: { room, level: 0.5 } }, (r) => { got.push(r); if ('done' in r) ok(); }));
    const note = got[0]!, wet = got[1]!;
    if (!('note' in note) || !('ears' in wet)) throw new Error('out of order');
    const energy = (d: Float32Array, hz: number): number => d.reduce((s, x) => s + x * x, 0) / hz, [l, r] = wet.ears;
    expect(wet.rate).toBe(RATE / 2);
    for (const ear of [l, r]) { const db = 10 * Math.log10(energy(ear, RATE / 2) / energy(note.note, RATE)); expect(db).toBeGreaterThan(-14); expect(db).toBeLessThan(-1); expect(Math.abs(ear.at(-1)!)).toBeLessThan(1e-5); }
    expect(l.some((x, i) => Math.abs(x - r[i]!) > 0.001)).toBe(true);
  });

  it('a workshop delivers in order and forgets what was cut short', async () => {
    const shop = new Workshop(seeded(6), true), notes: number[] = [];
    let cut = false, late = 0;
    shop.make({ sound: ['ending', { substance: 'glass' }, true], rate: RATE }, (r) => { if ('note' in r) notes.push(r.at); });
    shop.make({ sound: ['crushing', { substance: 'wood' }], rate: RATE }, () => { late++; cut = true; }, () => !cut);
    while (shop.busy) await new Promise((r) => setTimeout(r, 1));
    expect(notes).toHaveLength(5);
    expect(notes).toEqual([...notes].sort((a, b) => a - b));
    expect(late).toBe(1);
  });

  it('the silence an encoder leaves round a recording is not played', () => {
    const d = new Float32Array(48000).fill(0.2, 4800, 43200);
    expect(spoken({ duration: 1, sampleRate: 48000, length: 48000, getChannelData: () => d })).toEqual([0.1, 0.9]);
  });

  it('a recording goes on without a gap, and is heard again after the page has stood still, however long', () => {
    // As a browser has it: what is asked for in the past begins now, and two curves of one value may not overlap.
    let now = 0;
    const param = () => { const curves: [number, number][] = []; return { value: 0, cancelScheduledValues() {}, setValueAtTime() {}, setTargetAtTime() {}, setValueCurveAtTime(_: unknown, at: number, long: number) { const a = Math.max(at, now), b = a + long; for (const [c, d] of curves) if (a < d && c < b) throw new Error(`overlaps at ${a}`); curves.push([a, b]); } }; };
    const node = () => ({ connect: <T>(to: T): T => to, disconnect() {}, gain: param() });
    const passes: { begin: number; end: number; from: number; onended: (() => void) | null }[] = [];
    const source = () => { const s = { ...node(), begin: 0, end: 0, from: 0, onended: null, stop() {}, start(at: number, from: number, long: number) { s.begin = Math.max(at, now); s.from = from; s.end = s.begin + long; passes.push(s); } }; return s; };
    const ctx = { get currentTime() { return now; }, createGain: node, createBufferSource: source };
    const long = 30, buffer = { duration: long, sampleRate: 100, length: long * 100, getChannelData: () => new Float32Array(long * 100).fill(0.2) };
    new Ambience(ctx as never, node() as never, {} as never, 48000).record(buffer as never, 0.5);
    /** The clock goes on to `t`, and only then does the page hear what has ended meanwhile. */
    const goOn = (t: number): void => { now = t; for (const p of passes.filter((p) => p.onended && p.end <= t)) { const told = p.onended!; p.onended = null; told(); } };
    const heard = (t: number) => passes.filter((p) => p.begin <= t && t < p.end), listen = (until: number, what: string) => { for (let t = now + 0.5; t < until; t += 0.25) { goOn(t); const on = heard(t); expect(on.length, `${what}: at ${t} s`).toBeGreaterThan(0); expect(on.length, `${what}: at ${t} s`).toBeLessThan(3); } };
    listen(200, 'undisturbed');
    for (const still of [3, 28, 30, 45, 57, 59, 61, 90, 301, 4000]) { goOn(now + still); listen(now + 100, `after ${still} s`); for (const p of passes) expect(p.from + p.end - p.begin).toBeLessThanOrEqual(long + 1e-6); }
  });
});

describe('the engine', () => {
  it('does long work in turns, one job at a time, and drops what is no longer wanted', async () => {
    const order: string[] = [];
    const spin = (ms: number): void => { const t = performance.now(); while (performance.now() - t < ms); };
    const job = (name: string) => function* (): Generator<void, void> { for (let i = 0; i < 6; i++) { spin(1); order.push(name); yield; } };
    let turns = 0;
    const watch = setInterval(() => { turns++; }, 0);
    const done = await Promise.all([sliced(job('a')), sliced(job('b')), sliced(job('c'), () => false)]);
    clearInterval(watch);
    expect(order.join('')).toBe('aaaaaabbbbbb');
    expect(done).toEqual([true, true, false]);
    expect(turns).toBeGreaterThanOrEqual(2);
    expect(BUDGET).toBeLessThanOrEqual(4);
  });

  it('opens nothing before the first touch, nor while muted or away, and survives a browser without sound', () => {
    let opened = 0;
    const e = new Engine(() => { opened++; throw new Error('no sound here'); }), all = (): void => {
      e.setVoice({ substance: 'glass' }); e.lift(3, 500, false); e.land(3, 1, true); e.crush(); e.through(); e.select(); e.refuse(); e.turn(); e.danger(); e.tick(); e.win(true); e.setNearness(1);
    };
    all(); expect(opened).toBe(0);
    e.setLevels({ all: 0, pieces: 1, ambience: 1, music: 1, interface: 1 }); e.unlock(); all(); expect(opened).toBe(0);
    e.setLevels({ all: 1, pieces: 1, ambience: 1, music: 1, interface: 1 }); e.suspend(true); e.unlock(); expect(opened).toBe(0);
    e.suspend(false); e.unlock(); all(); expect(opened).toBe(1);
    e.unlock(); all(); expect(opened).toBe(1);
  });

  it('answers to everything the silent one does', () => {
    const e = new Engine() as unknown as Record<string, unknown>;
    for (const k of Object.keys(SILENT)) expect(typeof e[k], k).toBe(typeof SILENT[k as keyof typeof SILENT]);
  });
});

describe('the plain game', () => {
  it('lets only the pieces be heard', () => {
    const asked = (voice: Voice): unknown[] => {
      const e = new Engine(() => { throw new Error('no sound here'); }), said: unknown[] = [];
      e.setVoice(voice);
      // Every cue ends up asking for its name in the voice's kit, or for the made sound.
      Object.assign(voice, { kit: { files: [], cue: (c: string) => { said.push(c); return []; } } });
      e.refuse(); e.turn(); e.danger(); e.tick(); e.win(true); e.select(1); e.lift(2, 300, false); e.land(2, 1, true); e.crush();
      return said;
    };
    expect(asked({ substance: 'wood' })).toContain('win');
    expect(asked({ substance: 'wood', subdued: { level: 0.5, dull: 1900 } })).toEqual(['select', 'roll', 'land', 'crush']);
  });
});

describe('recordings', () => {
  /** A file of `seconds` with a dying tone at each full second. */
  const file = (seconds: number): Clip => {
    const data = new Float32Array(seconds * RATE);
    for (let s = 0; s < seconds; s++) for (let i = 0; i < RATE * 0.5; i++) data[s * RATE + 480 + i] = 0.6 * Math.exp(-i / 4800) * Math.sin((2 * Math.PI * 900 * i) / RATE);
    return { data, rate: RATE };
  };
  const clips = new Map(['a', 'b', 'c'].map((n) => [n, file(27)])), kits: Record<string, Kit> = { steel: steel('a', 'b', ['c', 'c']), stone: stone('a', 'b', 'c'), stabs: stabs('a') };
  /** The same without a gap, wherever a kit cuts it. */
  const full = new Map(['a', 'b', 'c'].map((n) => [n, { data: Float32Array.from({ length: 27 * RATE }, (_, i) => 0.5 * Math.sin(i / 9)), rate: RATE }]));
  const cue = (k: Kit, c: Cue, w: Partial<Weight> = {}, seed = 1, from: ReadonlyMap<string, Clip> = clips): Float32Array => { const r = seeded(seed); return cutTo(k.cue(c, { cubes: 1, area: 1, ms: 500, ...w }, r)!, from, -26, RATE, r); };

  it('a cut begins at its attack and ends where it has died away', () => {
    const [a, b] = bounds(file(3), 1, 1);
    expect(a / RATE).toBeCloseTo(1.008, 2);
    expect(b / RATE).toBeGreaterThan(1.4); expect(b / RATE).toBeLessThan(1.6);
  });

  it('every kit is clean in every cue, for the smallest and the largest piece', () => {
    for (const [name, k] of Object.entries(kits)) for (const c of ['select', 'drop', 'refuse', 'roll', 'slide', 'land', 'seat', 'crush', 'turn', 'win', 'lose'] as const) for (const w of [{}, { cubes: 8, area: 4 }]) {
      const strikes = k.cue(c, { cubes: 1, area: 1, ms: 500, ...w }, seeded(2));
      if (!strikes?.length) continue;
      const d = cue(k, c, w, 1, full);
      expect(strikes.every((s) => [...k.files, ...(k.extras ?? [])].includes(s.clip)), `${name} ${c}`).toBe(true);
      expect(weigh(d, RATE).top, `${name} ${c}`).toBeGreaterThan(0.01); expect(weigh(d, RATE).top, `${name} ${c}`).toBeLessThanOrEqual(0.901);
      expect(Math.abs(d.at(-1)!), `${name} ${c}`).toBeLessThan(1e-6);
    }
  });

  it('heavier is lower, and steel is damped', () => {
    for (const k of [kits['steel']!, kits['stone']!]) expect(mean((s) => height(cue(k, 'land', { cubes: 8, area: 4 }, s)))).toBeLessThan(mean((s) => height(cue(k, 'land', {}, s))) * 0.85);
    expect(cue(kits['steel']!, 'land').length / RATE).toBeLessThan(0.3);
  });

  it('a drag lasts as long as it is asked to, and a roll of recorded stone is silent', () => {
    expect(cue(kits['stone']!, 'slide', { ms: 700 }).length / RATE).toBeCloseTo(0.7, 2);
    expect(kits['stone']!.cue('roll', { cubes: 1, area: 1, ms: 500 }, Math.random)).toEqual([]);
  });

  it('the deeper note goes to the bigger piece, and none of the last four is heard again', () => {
    const k = stabs('a'), r = seeded(8), seen: number[] = [];
    for (let i = 0; i < 60; i++) { const { from } = k.cue('select', { cubes: 1, area: 1, ms: 0 }, r)![0]!; expect(seen.slice(-4)).not.toContain(from); seen.push(from); }
  });

  it('every sound file in the worlds is credited to somebody', async () => {
    const { globSync } = await import('node:fs'), has = new Set(globSync('src/worlds/*/assets/*.{mp3,opus,m4a}').map((f) => f.split('/')[2]!));
    const credited = new Set(CREDITS.flatMap((c) => c.worlds.map((w) => (w === 'orinoco' || w === 'watermark' ? 'parrish' : w))));
    expect([...has].sort()).toEqual([...credited].sort());
    for (const c of CREDITS) { expect(c.by && c.licence).toBeTruthy(); if (c.licence.startsWith('CC BY')) expect(c.title && c.link).toBeTruthy(); }
  });
});

describe('the record player', () => {
  const node = (): unknown => ({ gain: { value: 0, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} }, frequency: {}, Q: {}, delayTime: {}, pan: {}, connect: (n: unknown) => n, disconnect() {} });
  const ctx = { currentTime: 0, createGain: node, createBiquadFilter: node, createDelay: node, createStereoPanner: node, createMediaElementSource: node } as unknown as AudioContext;
  const setUp = () => {
    const made: { src: string; paused: boolean; currentTime: number; fire(e: string): void }[] = [];
    const box = new Jukebox(() => {}, () => {
      const on = new Map<string, () => void>(), el = { src: '', paused: true, currentTime: 0, play() { el.paused = false; return Promise.resolve(); }, pause() { el.paused = true; }, addEventListener(e: string, f: () => void) { on.set(e, f); }, fire(e: string) { el.paused = true; on.get(e)!(); } };
      made.push(el);
      return el as unknown as HTMLAudioElement;
    });
    return { box, made, heard: () => made.filter((e) => !e.paused).map((e) => e.src) };
  };
  const music = (...urls: string[]) => ({ level: 1, gap: [0.01, 0.01] as const, tracks: urls.map((url) => ({ title: url, url })) }), wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it('waits for a game, winds down after it, and keeps its place', async () => {
    const { box, made, heard } = setUp();
    box.alive(false, 0); box.set(music('one', 'two')); box.attach(ctx, node() as AudioNode);
    expect(made).toHaveLength(0); expect(box.now.value?.playing).toBe(false);
    box.alive(true, 0); expect(heard()).toEqual(['one']);
    made[0]!.currentTime = 40; box.alive(false, 0.02); await wait(80); expect(heard()).toEqual([]);
    box.alive(true, 0); expect(heard()).toEqual(['one']); expect(made[0]!.currentTime).toBe(40);
  });

  it('never plays two at once: one element, and the next world waits for the last to fade', async () => {
    const { box, made, heard } = setUp();
    box.attach(ctx, node() as AudioNode); box.set(music('one')); expect(heard()).toEqual(['one']);
    box.set(music('other')); expect(heard()).toEqual(['one']);
    box.set(null); expect(box.now.value).toBeNull();
    box.set(music('third')); await wait(950);
    expect(heard()).toEqual(['third']); expect(made).toHaveLength(1);
    box.audible(false); await wait(320); expect(heard()).toEqual([]);
  });

  it('chooses, skips, pauses, and goes on to the next by itself', async () => {
    const { box, made, heard } = setUp();
    box.attach(ctx, node() as AudioNode); box.set(music('one', 'two', 'three'));
    box.next(); await wait(320); expect(heard()).toEqual(['two']);
    box.back(); await wait(320); expect(heard()).toEqual(['one']);
    box.choose(2); await wait(320); expect(heard()).toEqual(['three']); expect(box.now.value?.index).toBe(2);
    made[0]!.fire('ended'); await wait(60); expect(heard()).toEqual(['one']);
    box.toggle(); await wait(320); expect(heard()).toEqual([]); expect(box.now.value?.playing).toBe(false);
    box.alive(false, 0); box.toggle(); expect(heard()).toEqual(['one']);
  });

  it('has a way back to the start where there is only one', async () => {
    const { box, made, heard } = setUp();
    box.attach(ctx, node() as AudioNode); box.set(music('one'));
    for (const at of [90, 1]) { made[0]!.currentTime = at; box.back(); expect(made[0]!.currentTime).toBe(0); expect(heard()).toEqual(['one']); }
    made[0]!.currentTime = 50; box.toggle(); await wait(320); expect(heard()).toEqual([]);
    box.back(); expect(made[0]!.currentTime).toBe(0); expect(heard()).toEqual(['one']);
  });
});
