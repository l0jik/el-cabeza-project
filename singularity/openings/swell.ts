/**
 * The music under the opening: strings and a far choir, coming in one by one over a held D. They grow
 * fuller, not higher; near the top they lean on a G chord, and as the last piece lands two of the
 * voices step down and it all comes to rest. Written out ahead of time, and kept as a recording (write-swell.mjs), so that a phone need not work it out.
 */
const RATE = 44100, TAIL = 7.5;

type Desk = 'bow' | 'choir';
/** Pitch (MIDI), when it comes in as a share of the way to the top, where it sits, how loud, and what it steps down to at the top. */
interface Part { note: number; from: number; pan: number; level: number; desk: Desk; then?: number }
const PARTS: Part[] = [
  { note: 38, from: 0, pan: -0.1, level: 0.9, desk: 'bow' },
  { note: 45, from: 0.03, pan: 0.2, level: 0.6, desk: 'bow' },
  { note: 50, from: 0.16, pan: -0.35, level: 0.55, desk: 'bow' },
  { note: 57, from: 0.27, pan: 0.4, level: 0.4, desk: 'choir' },
  { note: 64, from: 0.38, pan: -0.5, level: 0.32, desk: 'choir' },
  { note: 59, from: 0.55, pan: 0.15, level: 0.42, desk: 'bow', then: 57 },
  { note: 67, from: 0.6, pan: 0.5, level: 0.36, desk: 'choir', then: 66 },
  { note: 62, from: 0.68, pan: -0.25, level: 0.38, desk: 'choir' },
  { note: 74, from: 0.78, pan: -0.55, level: 0.2, desk: 'bow' },
  { note: 81, from: 0.88, pan: 0.6, level: 0.07, desk: 'choir' },
  // The ground opens under the last chord.
  { note: 26, from: 0.95, pan: 0, level: 0.7, desk: 'bow' },
];
const hertz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** The overtones of a bowed string, or of voices on something between "oo" and "ah". */
function wave(ctx: BaseAudioContext, desk: Desk, hz: number): PeriodicWave {
  const n = Math.max(2, Math.min(28, Math.floor(6500 / hz))), im = new Float32Array(n + 1);
  const hump = (f: number, at: number, wide: number): number => Math.exp(-(((f - at) / wide) ** 2));
  for (let k = 1; k <= n; k++) im[k] = desk === 'bow' ? k ** -1.35 * (0.6 + 0.6 * hump(k * hz, 480, 260) + 0.4 * hump(k * hz, 1500, 600)) : k ** -1.1 * (0.12 + hump(k * hz, 520, 190) + 0.55 * hump(k * hz, 980, 200) + 0.12 * hump(k * hz, 2600, 350)) + (k === 1 ? 0.45 : 0);
  return ctx.createPeriodicWave(new Float32Array(n + 1), im);
}

/** A big, dark hall. */
function hall(ctx: BaseAudioContext): AudioBuffer {
  const b = ctx.createBuffer(2, Math.round(3.8 * RATE), RATE);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let low = 0, sum = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / RATE, dull = 0.35 * Math.exp(-t * 1.1) + 0.04;
      low += (Math.random() * 2 - 1 - low) * dull;
      d[i] = low * Math.min(1, t / 0.03) * Math.exp(-t * 1.75);
      sum += d[i]! ** 2;
    }
    const g = 1 / Math.sqrt(sum);
    for (let i = 0; i < d.length; i++) d[i]! *= g;
  }
  return b;
}

/** `top` is when it is fullest, in seconds. */
export async function swell(top: number): Promise<AudioBuffer> {
  const long = top + TAIL, ctx = new OfflineAudioContext(2, Math.ceil(long * RATE), RATE), out = ctx.createGain(), clear = ctx.createBiquadFilter(), room = ctx.createConvolver(), wet = ctx.createGain(), dry = ctx.createGain();
  // Loudness: a long rise that is slow for most of the way, a moment at the top, and a slower letting go.
  const N = 512, loud = new Float32Array(N), open = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const t = (i / (N - 1)) * long, x = Math.min(1, t / top), after = Math.max(0, t - top - 0.35);
    loud[i] = 10 ** ((-34 * (1 - x) ** 1.25 - 4 * after) / 20) * Math.min(1, t / 1.5) * Math.min(1, (long - t) / 1.5);
    open[i] = 420 + 2700 * x ** 2.4 * Math.exp(-after * 0.75);
  }
  out.gain.setValueCurveAtTime(loud, 0, long);
  clear.type = 'lowpass'; clear.Q.value = -3; clear.frequency.setValueCurveAtTime(open, 0, long);
  room.normalize = false; room.buffer = hall(ctx); wet.gain.value = 0.62; dry.gain.value = 0.55;
  clear.connect(out);
  out.connect(dry).connect(ctx.destination);
  out.connect(room).connect(wet).connect(ctx.destination);

  const sing = (midi: number, from: number, till: number | null, rise: number, p: Part): void => {
    const g = ctx.createGain(), side = ctx.createStereoPanner(), hz = hertz(midi), shape = wave(ctx, p.desk, hz);
    g.gain.setValueAtTime(0, from);
    g.gain.setTargetAtTime(p.level, from, rise / 3);
    if (till !== null) g.gain.setTargetAtTime(0, till, 0.28);
    side.pan.value = p.pan;
    g.connect(side).connect(clear);
    // Several players to a part, never quite together.
    for (const off of [-1, 0.15, 1]) {
      const o = ctx.createOscillator(), shake = ctx.createOscillator(), depth = ctx.createGain(), own = ctx.createGain();
      o.setPeriodicWave(shape); o.frequency.value = hz; o.detune.value = off * (p.desk === 'choir' ? 7 : 4.5) + (Math.random() - 0.5) * 2;
      shake.frequency.value = 4.5 + Math.random() * 0.9; depth.gain.setValueAtTime(0, from); depth.gain.setTargetAtTime(midi < 40 ? 1 : 4, from + 0.5, 0.8);
      shake.connect(depth).connect(o.detune);
      own.gain.value = 0.33;
      o.connect(own).connect(g);
      for (const x of [o, shake]) { x.start(from + Math.random() * 0.06); x.stop(till === null ? long : Math.min(long, till + 2.5)); }
    }
  };
  for (const p of PARTS) {
    const from = p.from * top;
    sing(p.note, from, p.then === undefined ? null : top - 0.05, p.from < 0.9 ? 1.6 : 0.8, p);
    if (p.then !== undefined) sing(p.then, top - 0.12, null, 0.55, p);
  }
  const b = await ctx.startRendering();
  let peak = 1e-6;
  for (let c = 0; c < 2; c++) for (const v of b.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i]! *= PEAK / peak; }
  return b;
}
/** How loud its loudest moment is: under the wood, which still speaks over it. */
const PEAK = 0.3;
