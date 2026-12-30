/**
 * Where sounds are made: the notes of a score, their echo in the room, and long noises. It
 * runs in a worker (worker.ts); without one it does the same between frames, in small pieces.
 */
import { cutTo, type Clip, type Strike } from './recorded';
import { SCORES, type Ask, type Score } from './scores';
import { sliced } from './slices';
import { echo, noise, roomSeconds, turn, type Colour, type Room } from './space';
import type { Rand } from './synth';

export type Samples = Float32Array<ArrayBuffer>;
/** Strikes from recordings the bench was given, brought to a loudness in dB. */
export interface Recorded { strikes: readonly Strike[]; loud: number }
export type Order =
  /** Recordings to cut from; they take the place of the last ones. */
  | { clips: readonly (Clip & { url: string })[] }
  | { sound: Ask | Recorded; rate: number; echo?: { room: Room; level: number } }
  | { noise: Colour; seconds: number; rate: number }
  /** Nothing is heard of this: it readies a room, and the code that makes the first real sound. */
  | { ready: readonly Ask[]; rate: number; room?: Room };
export type Reply =
  | { note: Samples; at: number }
  /** Both ears, from the start of the score, at half the rate: an echo has no treble to lose. */
  | { ears: [Samples, Samples]; rate: number }
  | { noise: Samples }
  | { done: true };

/** What a room does to sound, as a spectrum of one size: left ear in the real part, right in the imaginary. */
interface Spectrum { re: Float64Array; im: Float64Array }

export class Bench {
  #room = '';
  readonly #spectra = new Map<number, Spectrum>();
  #impulse: [Samples, Samples] | null = null;
  readonly #clips = new Map<string, Clip>();

  constructor(readonly rand: Rand = Math.random) {}

  make(order: Order, reply: (r: Reply) => void, wanted: () => boolean = () => true): void {
    const { rand } = this, done = (): void => reply({ done: true });
    if ('clips' in order) { this.#clips.clear(); for (const c of order.clips) this.#clips.set(c.url, c); done(); return; }
    const { rate } = order;
    if ('noise' in order) {
      const out = new Float32Array(Math.round(order.seconds * rate));
      void sliced(() => noise(out, rate, order.noise, rand), wanted).then((ok) => { if (ok) reply({ noise: out }); done(); });
      return;
    }
    if ('ready' in order) {
      const self = this;
      void sliced(function* () {
        for (const a of order.ready) for (const n of write(a)) { n.make(rate, rand); yield; }
        if (order.room) yield* self.#echo(new Float32Array(rate >> 2), rate, order.room, 1);
      }, wanted).then(done);
      return;
    }
    const { sound } = order, score: Score = 'strikes' in sound ? [{ at: 0, make: (hz, r) => cutTo(sound.strikes, this.#clips, sound.loud, hz, r) }] : write(sound), notes: { note: Samples; at: number }[] = [];
    // The first note at once, whatever else is going on: something has just touched the board.
    const now = score.filter((n) => n.at === 0), later = score.filter((n) => n.at > 0), self = this;
    for (const n of now) { const note = n.make(rate, rand); notes.push({ note, at: n.at }); }
    const mono = order.echo && order.echo.level > 0 ? notes.map((n) => ({ at: n.at, half: halved(n.note) })) : null;
    for (const n of notes) reply(n);
    void sliced(function* () {
      for (const n of later) { const note = n.make(rate, rand); mono?.push({ at: n.at, half: halved(note) }); reply({ note, at: n.at }); yield; }
      if (!mono || !order.echo) return;
      const half = rate / 2, dry = new Float32Array(Math.max(...mono.map((n) => Math.round(n.at * half) + n.half.length)));
      for (const n of mono) { const from = Math.round(n.at * half); for (let i = 0; i < n.half.length; i++) dry[from + i]! += n.half[i]!; }
      yield;
      reply({ ears: yield* self.#echo(dry, rate, order.echo.room, order.echo.level), rate: half });
    }, wanted).then(done);
  }

  /** Convolution by way of spectra: two transforms, whatever the length of the room. */
  *#echo(dry: Samples, rate: number, room: Room, level: number): Generator<void, [Samples, Samples]> {
    const half = rate / 2, key = [half, roomSeconds(room), room.tone].join();
    if (key !== this.#room || !this.#impulse) {
      const ears: [Samples, Samples] = [new Float32Array(Math.ceil(roomSeconds(room) * half)), new Float32Array(Math.ceil(roomSeconds(room) * half))];
      for (const e of ears) yield* echo(e, half, room, this.rand);
      this.#spectra.clear(); this.#impulse = ears; this.#room = key;
    }
    const [l, r] = this.#impulse, size = dry.length + l.length, n = 2 ** Math.ceil(Math.log2(size));
    let s = this.#spectra.get(n);
    if (!s) {
      s = { re: new Float64Array(n), im: new Float64Array(n) };
      s.re.set(l); s.im.set(r); yield; yield* turn(s.re, s.im, false);
      this.#spectra.set(n, s);
    }
    const re = new Float64Array(n), im = new Float64Array(n), STEP = 8192;
    re.set(dry); yield; yield* turn(re, im, false);
    for (let i = 0; i < n; i++) { const a = re[i]!, b = im[i]!; re[i] = a * s.re[i]! - b * s.im[i]!; im[i] = a * s.im[i]! + b * s.re[i]!; if (i % STEP === 0) yield; }
    yield* turn(re, im, true);
    const out: [Samples, Samples] = [new Float32Array(size), new Float32Array(size)], g = level / n;
    for (let i = 0; i < size; i++) { out[0][i] = re[i]! * g; out[1][i] = im[i]! * g; if (i % STEP === 0) yield; }
    return out;
  }
}

/** Every second sample, once what would fold back is gone. */
function halved(x: Samples): Samples {
  const out = new Float32Array(x.length >> 1), at = (i: number): number => x[i] ?? 0;
  for (let i = 0, k = 0; i < out.length; i++, k += 2) out[i] = (16 * at(k) + 9 * (at(k - 1) + at(k + 1)) - at(k - 3) - at(k + 3)) / 32;
  return out;
}

const write = ([name, ...args]: Ask): ReturnType<(typeof SCORES)[Ask[0]]> => (SCORES[name] as (...a: unknown[]) => ReturnType<(typeof SCORES)[Ask[0]]>)(...args);

/** A bench in a worker, or this thread's own where there is none. */
export class Workshop {
  #worker: Worker | null = null;
  readonly #bench: Bench;
  readonly #open = new Map<number, { order: Order; reply: (r: Reply) => void; wanted: () => boolean }>();
  #last = 0;

  constructor(rand?: Rand, alone = typeof Worker === 'undefined') {
    this.#bench = new Bench(rand);
    if (alone) return;
    try { this.#worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }); } catch { return; }
    this.#worker.onmessage = ({ data: [id, r] }: MessageEvent<[number, Reply]>) => this.#take(id, r);
    // A worker that will not start: what it was asked for is made here instead.
    this.#worker.onerror = () => { this.#worker = null; for (const [id, { order, wanted }] of this.#open) this.#bench.make(order, (r) => this.#take(id, r), wanted); };
  }
  get busy(): number { return this.#open.size; }

  make(order: Order, reply: (r: Reply) => void, wanted: () => boolean = () => true): void {
    const id = ++this.#last;
    this.#open.set(id, { order, reply, wanted });
    if (this.#worker) this.#worker.postMessage([id, order]); else this.#bench.make(order, (r) => this.#take(id, r));
  }
  #take(id: number, r: Reply): void {
    const o = this.#open.get(id);
    if ('done' in r) this.#open.delete(id); else if (o?.wanted()) o.reply(r);
  }
  close(): void { this.#worker?.terminate(); this.#open.clear(); }
}
