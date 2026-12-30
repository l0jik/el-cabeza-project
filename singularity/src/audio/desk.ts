/**
 * The mixing desk: four channels, a room, a limiter. It works the same on a live context
 * and an offline one, which is how the sounds are measured (scripts/listen.mjs).
 *
 *   pieces -> nearness --+-> mix -> high-pass -> limiter -> ceiling -> volume -> gate -> out
 *   interface -----------|
 *   ambience ------------|
 *   music ---------------'
 *
 * Each sound arrives as a buffer, and its echo in the room as another: nothing has to run
 * all the time for the room's sake, which a phone would pay for with its battery.
 */
import { Ambience } from './ambience';
import { Workshop, type Recorded, type Samples } from './bench';
import type { Ask } from './scores';
import type { Kit } from './recorded';
import type { Levels } from './sounds';
import type { Colour, Room } from './space';
import { clamp, type Rand } from './synth';
import type { Loop, Voice } from './voice';

export type Channel = 'pieces' | 'interface' | 'ambience' | 'music';
/** More at once than this is noise, not information. */
const CROWD = 28;
const NOISE_SECONDS: Record<Colour, number> = { white: 5.3, brown: 7.1 };
/** What a fader at 1 is worth against the levels the sounds are made at. */
const UNITY: Record<Channel, number> = { pieces: 0.9, interface: 2.2, ambience: 1, music: 1 };

/** Straight up to 0.7, then bending: a peak that slips past the limiter is rounded, never cut. */
const CEILING = Float32Array.from({ length: 2049 }, (_, i) => {
  const x = (i / 1024 - 1) * 2, a = Math.abs(x);
  return a <= 0.7 ? x : Math.sign(x) * (0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27));
});

/** How much of a channel goes out into the room. */
const SEND: Record<Channel, number> = { pieces: 1, interface: 0.4, ambience: 0, music: 0 };

export class Desk {
  /** Buffers are made at this rate, whatever the device runs at: twice as fine would cost twice as much and sound the same. */
  readonly rate: number;
  readonly #buses: Record<Channel, GainNode>;
  readonly #near: BiquadFilterNode;
  readonly #mix: GainNode;
  readonly #volume: GainNode;
  readonly #gate: GainNode;
  readonly #playing = new Set<AudioBufferSourceNode>();
  #levels: Levels = { all: 1, pieces: 1, ambience: 1, music: 1, interface: 1 };
  #nearness = 0.5;
  #subdued: Voice['subdued'];
  #room: Room | undefined;
  #noises: Promise<Record<Colour, AudioBuffer> | null> | null = null;
  #bed: Ambience | null = null;
  #bedKey = '';
  #fetching: AbortController | null = null;
  #alive = true;
  #tension = 0;
  /** What music leaves of the background. */
  #under = 1;
  #options: Readonly<Record<string, string>> = {};
  /** The recordings of this world, once each. */
  #clips = new Map<string, Promise<AudioBuffer>>();
  #of: Voice | null = null;
  #kit: Kit | null = null;
  #cutting: 'none' | 'coming' | 'ready' | 'lost' = 'none';
  #closed = false;

  constructor(readonly ctx: BaseAudioContext, readonly shop = new Workshop(), readonly rand: Rand = Math.random) {
    this.rate = Math.min(48000, ctx.sampleRate);
    const gain = (v: number): GainNode => { const g = ctx.createGain(); g.gain.value = v; return g; };
    this.#buses = { pieces: gain(0), interface: gain(0), ambience: gain(0), music: gain(0) };
    this.#mix = gain(1); this.#volume = gain(0); this.#gate = gain(1);
    this.#near = ctx.createBiquadFilter(); this.#near.type = 'lowpass'; this.#near.Q.value = -3;
    const floor = ctx.createBiquadFilter(), limit = ctx.createDynamicsCompressor(), bend = ctx.createWaveShaper(), half = gain(0.5);
    floor.type = 'highpass'; floor.frequency.value = 34; floor.Q.value = -3;
    limit.threshold.value = -6; limit.knee.value = 6; limit.ratio.value = 8; limit.attack.value = 0.003; limit.release.value = 0.2;
    // Browsers turn a compressor up again by themselves; this takes that back.
    const made = gain(10 ** (-1.96 / 20));
    bend.curve = CEILING;
    const { pieces, interface: ui, ambience, music } = this.#buses;
    pieces.connect(this.#near).connect(this.#mix);
    ui.connect(this.#mix);
    ambience.connect(this.#mix);
    music.connect(this.#mix);
    this.#mix.connect(floor).connect(limit).connect(made).connect(half).connect(bend).connect(this.#volume).connect(this.#gate).connect(ctx.destination);
    this.nearness(0.5, true);
  }

  /** Plays as soon as it is made, a few milliseconds from now. Returns how to cut it short. */
  perform(sound: Ask | Recorded, channel: Channel, wait = 0): (() => void) | null {
    if (!this.audible(channel) || this.#playing.size > CROWD) return null;
    const { ctx, rate } = this, cuts: (() => void)[] = [], room = this.#room, level = (room?.level ?? 0) * SEND[channel];
    let start = ctx.currentTime + wait, begun = false, cut = false;
    const play = (data: readonly Samples[], at: number, hz: number): void => {
      const now = ctx.currentTime;
      if (!begun) { begun = true; start = Math.max(start, now); }
      const when = start + at, late = Math.max(0, now - when), b = ctx.createBuffer(data.length, data[0]!.length, hz), s = ctx.createBufferSource(), g = ctx.createGain();
      data.forEach((d, i) => b.copyToChannel(d, i));
      s.buffer = b; s.connect(g).connect(this.#buses[channel]);
      // An echo that comes late joins in where it should be by now; a note is simply played.
      if (data.length > 1 && late) { g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(1, now + 0.012); s.start(now, late); } else s.start(Math.max(when, now));
      this.#playing.add(s);
      s.onended = () => { this.#playing.delete(s); s.disconnect(); g.disconnect(); };
      cuts.push(() => { const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.018); s.stop(t + 0.12); });
    };
    this.shop.make({ sound, rate, ...(room && level > 0 ? { echo: { room, level } } : {}) }, (r) => {
      if ('note' in r) play([r.note], r.at, rate); else if ('ears' in r) play(r.ears, 0, r.rate);
    }, () => !this.#closed && !cut);
    return () => { cut = true; for (const c of cuts) c(); };
  }

  audible(channel: Channel): boolean { return !this.#closed && this.#levels.all > 0 && this.#levels[channel] > 0; }
  get playing(): number { return this.#playing.size; }
  get bed(): Ambience | null { return this.#bed; }
  /** Where the music goes in. */
  get music(): AudioNode { return this.#buses.music; }

  /** Faders are heard as their square, so that the lower half of a slider is of use. */
  levels(l: Levels, now = false): void {
    this.#levels = { ...l };
    const t = this.ctx.currentTime, to = (p: AudioParam, v: number): void => { if (now) p.setValueAtTime(v, t); else p.setTargetAtTime(v, t, 0.05); };
    to(this.#volume.gain, clamp(l.all, 0, 1) ** 2);
    for (const c of ['pieces', 'interface', 'music'] as const) to(this.#buses[c].gain, clamp(l[c], 0, 1) ** 2 * UNITY[c] * (c === 'pieces' ? this.#subdued?.level ?? 1 : 1));
    this.#ambience(now ? 0 : 0.05);
  }
  /** Near the board its sound opens up, and the background comes a little closer too. */
  nearness(n: number, now = false): void {
    if (!now && Math.abs(n - this.#nearness) < 0.012) return;
    this.#nearness = clamp(n, 0, 1);
    const hz = Math.min(5200 * 3.4 ** this.#nearness, this.#subdued?.dull ?? Infinity), t = this.ctx.currentTime;
    if (now) this.#near.frequency.setValueAtTime(hz, t); else this.#near.frequency.setTargetAtTime(hz, t, 0.15);
    this.#ambience(now ? 0 : 0.4);
  }
  tension(n: number): void { if (n !== this.#tension) { this.#tension = clamp(n, 0, 1); this.#ambience(1.2); } }
  under(share: number): void { if (share !== this.#under) { this.#under = share; this.#ambience(0.9); } }
  #ambience(tau: number): void {
    const v = clamp(this.#levels.ambience, 0, 1) ** 2 * UNITY.ambience * (0.8 + 0.4 * this.#nearness) * (1 + 0.3 * this.#tension) * this.#under, p = this.#buses.ambience.gain, t = this.ctx.currentTime;
    if (tau) p.setTargetAtTime(v, t, tau); else p.setValueAtTime(v, t);
  }

  /** Opens or closes the very end of the chain without a click. */
  gate(open: boolean, seconds: number): void {
    const g = this.#gate.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(open ? 1 : 0, t + seconds);
  }

  /** The room and the background of a world. What is still ringing rings on; the backgrounds fade across each other. */
  async voice(v: Voice, first: readonly Ask[] = []): Promise<void> {
    if (v.subdued !== this.#subdued) { this.#subdued = v.subdued; this.levels(this.#levels); this.nearness(this.#nearness, true); }
    this.#room = v.room && v.room.level > 0 ? { ...v.room, level: clamp(v.room.level, 0, 1) } : undefined;
    if (this.#room || first.length) this.shop.make({ ready: first, rate: this.rate, ...(this.#room ? { room: this.#room } : {}) }, () => {});
    if (v !== this.#of) { this.#of = v; this.#clips = new Map(); }
    void this.equip(v);
    await this.background(v);
  }

  /** Fetches the recordings the pieces are made of and hands them to the shop, once somebody would hear them. */
  async equip(v: Voice): Promise<void> {
    const kit = v.kit ?? null;
    if (kit === this.#kit || (kit && !this.audible('pieces'))) return;
    this.#kit = kit; this.#cutting = kit ? 'coming' : 'none';
    if (!kit) return;
    const mine = (): boolean => this.#kit === kit && !this.#closed;
    try {
      const bring = async (url: string) => ({ url, buffer: await this.#fetch(url) }), missing = new Set<string>();
      const got = (await Promise.all([...kit.files.map(bring), ...(kit.extras ?? []).map((url) => bring(url).catch(() => { missing.add(url); return null; }))])).filter((g) => g !== null);
      if (!mine()) return;
      this.missing = missing;
      this.shop.make({ clips: got.map(({ url, buffer }) => ({ url, data: mono(buffer), rate: buffer.sampleRate })) }, () => {});
      this.#cutting = 'ready';
      // The shop has its own copy now.
      for (const { url } of got) this.#clips.delete(url);
    } catch { if (mine()) this.#cutting = 'lost'; }
  }
  /** 'coming' is a moment of silence: a made sound must not stand in for a recorded one. Lost recordings leave the made ones. */
  /** Extras of the kit that never came. */
  missing: ReadonlySet<string> = new Set();
  get cutting(): 'none' | 'coming' | 'ready' | 'lost' { return this.#cutting; }

  #fetch(url: string): Promise<AudioBuffer> {
    const { ctx } = this, clips = this.#clips;
    let c = clips.get(url);
    if (!c) {
      c = fetch(url).then(async (a) => { if (!a.ok) throw new Error(`${a.status}`); return ctx.decodeAudioData(await a.arrayBuffer()); });
      clips.set(url, c);
      c.catch(() => { clips.delete(url); });
    }
    return c;
  }

  /** How things stand before the first sound. */
  prepare(alive: boolean, options: Readonly<Record<string, string>>): void { this.#alive = alive; this.#options = options; }
  /** The background comes up, or winds down and is let go of. */
  alive(on: boolean, v: Voice, seconds: number): void { this.#alive = on; void this.background(v, seconds); }
  options(o: Readonly<Record<string, string>>, v: Voice): void { this.#options = o; void this.background(v, 2.4); }
  #loop(v: Voice): Loop | undefined { const l = v.loop; return l && 'of' in l ? l.of[this.#options[l.by] ?? l.first] ?? l.of[l.first] : l; }

  /** Starts, changes or ends the background, depending on whether anyone would hear it. `seconds` it takes to come or go. */
  async background(v: Voice, seconds = 4): Promise<void> {
    const heard = this.#alive && this.audible('ambience'), kind = v.ambience ?? 'none', loop = this.#loop(v), far = [...(v.far ?? []), ...(loop?.far ?? [])];
    const key = heard && (kind !== 'none' || loop || far.length || v.clock) ? [loop?.url, loop?.level, kind, far.length, v.clock].join('|') : '';
    if (key === this.#bedKey) return;
    this.#bedKey = key;
    this.#bed?.end(this.#alive ? Math.min(seconds, 1.6) : seconds); this.#bed = null;
    this.#fetching?.abort(); this.#fetching = null;
    if (!key) return;
    const { ctx } = this, wanted = (): boolean => this.#bedKey === key && !this.#closed;
    const start = (fill: (bed: Ambience) => void): void => {
      const bed = (this.#bed = new Ambience(ctx, this.#buses.ambience, this.shop, this.rate, this.rand));
      fill(bed);
      bed.extras({ far, ...(v.clock ? { clock: true } : {}), clip: (url) => this.#fetch(url) });
      bed.run(true);
    };
    if (loop?.long && 'createMediaElementSource' in ctx) { start((bed) => bed.stream(loop.url, loop.level, seconds)); return; }
    if (loop) {
      const { signal } = (this.#fetching = new AbortController());
      try {
        const answer = await fetch(loop.url, { signal });
        if (!answer.ok) throw new Error(`${answer.status}`);
        const buffer = await ctx.decodeAudioData(await answer.arrayBuffer());
        if (wanted()) start((bed) => bed.record(buffer, loop.level, seconds));
        return;
      } catch { if (!wanted()) return; /* else the made one stands in */ }
    }
    if (kind === 'none') { start((bed) => bed.fade(1, seconds)); return; }
    const noises = await (this.#noises ??= this.#noise());
    if (noises && wanted()) start((bed) => bed.make(kind, noises, seconds));
  }
  async #noise(): Promise<Record<Colour, AudioBuffer> | null> {
    const { ctx, rate } = this, made = (c: Colour): Promise<AudioBuffer> => new Promise((ready) => {
      this.shop.make({ noise: c, seconds: NOISE_SECONDS[c], rate }, (r) => {
        if (!('noise' in r)) return;
        const b = ctx.createBuffer(1, r.noise.length, rate);
        b.copyToChannel(r.noise, 0); ready(b);
      });
    });
    const [white, brown] = await Promise.all([made('white'), made('brown')]);
    return this.#closed ? null : { white, brown };
  }

  close(): void { this.#closed = true; this.#fetching?.abort(); this.#bed?.end(0.05); this.shop.close(); }
}

function mono(b: AudioBuffer): Samples {
  const out = b.getChannelData(0).slice(), n = b.numberOfChannels;
  for (let c = 1; c < n; c++) { const d = b.getChannelData(c); for (let i = 0; i < out.length; i++) out[i]! += d[i]!; }
  if (n > 1) for (let i = 0; i < out.length; i++) out[i]! /= n;
  return out;
}
