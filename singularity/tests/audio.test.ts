import { describe, expect, it } from 'vitest';
import { crushing, ending, landing, moving, passage, refusal, ticking, touching, turnCue, warning, type Score } from '../src/audio/scores';
import { SILENT } from '../src/audio/sounds';
import { Engine } from '../src/audio/engine';
import { BUDGET, sliced } from '../src/audio/slices';
import { Bench, Workshop, type Reply } from '../src/audio/bench';
import { echo, noise, roomSeconds, turn } from '../src/audio/space';
import { spoken } from '../src/audio/ambience';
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
    e.setLevels({ all: 0, pieces: 1, ambience: 1, interface: 1 }); e.unlock(); all(); expect(opened).toBe(0);
    e.setLevels({ all: 1, pieces: 1, ambience: 1, interface: 1 }); e.suspend(true); e.unlock(); expect(opened).toBe(0);
    e.suspend(false); e.unlock(); all(); expect(opened).toBe(1);
    e.unlock(); all(); expect(opened).toBe(1);
  });

  it('answers to everything the silent one does', () => {
    const e = new Engine() as unknown as Record<string, unknown>;
    for (const k of Object.keys(SILENT)) expect(typeof e[k], k).toBe('function');
  });
});
