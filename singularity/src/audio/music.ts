/**
 * The record player: one media element for the whole game, whatever the world, so two
 * pieces of music can never sound at once. It streams, and asks for nothing until it plays.
 */
import { signal } from '@preact/signals';
import type { NowPlaying, Player } from './sounds';
import { mix } from './synth';
import type { Music } from './voice';

/** Seconds to come in, to pause or change, and to make way for another world's. */
const IN = 1.4, PAUSE = 0.25, LEAVE = 0.8;

export class Jukebox implements Player {
  readonly now = signal<NowPlaying | null>(null);
  #music: Music | null = null;
  #order: number[] = [];
  #ctx: AudioContext | null = null;
  #el: HTMLAudioElement | null = null;
  #fader: GainNode | null = null;
  #way: { nodes: AudioNode[]; through: Music['through'] } | null = null;
  /** The world plays its music only while a game is on; a person may ask for it at any time, and stop it for good. */
  #alive = true;
  #asked = false;
  #paused = false;
  #audible = true;
  #state: 'quiet' | 'on' | 'going' = 'quiet';
  #index = 0;
  /** The track in the element, which keeps its place there. */
  #loaded = '';
  /** Tracks in a row that could not be had: after a round of them it stops asking. */
  #failed = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;

  /** `onChange` hears whether music is out in the room. */
  constructor(readonly onChange: (sounding: boolean) => void = () => {}, readonly make: () => HTMLAudioElement = () => new Audio()) {}

  /** From within a touch. */
  attach(ctx: AudioContext, to: AudioNode): void {
    this.#ctx = ctx;
    this.#fader = ctx.createGain(); this.#fader.gain.value = 0; this.#fader.connect(to);
    this.#follow();
  }
  /** Called on every touch: an element some phone would not start before starts now. */
  touch(): void { if (this.#state === 'on' && this.#el?.paused) this.#el.play().catch(() => {}); }

  set(music: Music | null): void {
    if (music === this.#music) return;
    if (this.#state === 'on') this.#fall(LEAVE); else if (this.#state === 'quiet') clearTimeout(this.#timer);
    this.#music = music; this.#asked = this.#paused = false;
    this.#order = music ? music.tracks.map((_, i) => i) : [];
    if (music?.shuffle) for (let i = this.#order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.#order[i], this.#order[j]] = [this.#order[j]!, this.#order[i]!]; }
    this.#index = this.#order[0] ?? 0;
    this.#follow();
  }
  alive(on: boolean, seconds: number): void { this.#alive = on; if (!on) this.#asked = false; this.#follow(seconds); }
  audible(on: boolean): void { if (on !== this.#audible) { this.#audible = on; this.#follow(PAUSE); } }

  toggle(): void { if (this.#playing) this.#paused = true; else { this.#paused = false; this.#asked = true; this.#failed = 0; } this.#follow(PAUSE); }
  choose(index: number): void {
    const url = this.#music?.tracks[index]?.url;
    if (!url) return;
    this.#asked = true; this.#paused = false; this.#failed = 0; this.#index = index;
    if (url === this.#loaded) this.#el!.currentTime = 0;
    this.#follow(PAUSE);
  }
  next(): void { this.choose(this.#beside(1)); }
  back(): void { this.choose((this.#el?.currentTime ?? 0) > 3 ? this.#index : this.#beside(-1)); }
  #beside(by: number): number { const o = this.#order; return o[(o.indexOf(this.#index) + by + o.length) % o.length] ?? 0; }

  get #playing(): boolean { return !!this.#music && !this.#paused && (this.#alive || this.#asked); }

  /** Makes what is heard, and what is shown, agree with what is wanted. */
  #follow(seconds = IN): void {
    const m = this.#music, ctx = this.#ctx, was = this.now.value, playing = this.#playing;
    if (!m) { if (was) this.now.value = null; } else if (was?.tracks !== m.tracks || was.index !== this.#index || was.playing !== playing) this.now.value = { tracks: m.tracks, index: this.#index, playing };
    if (!ctx) return;
    if (!playing || !this.#audible) { if (this.#state === 'on') this.#fall(seconds); else if (this.#state === 'quiet') clearTimeout(this.#timer); return; }
    const { url } = m!.tracks[this.#index]!;
    if (this.#state !== 'quiet') {
      // Another one waits until this one is out: the end of its fade comes back here.
      if (url !== this.#loaded) { if (this.#state === 'on') this.#fall(PAUSE); return; }
      if (this.#state === 'on') return;
    }
    clearTimeout(this.#timer);
    const el = (this.#el ??= this.#open(ctx));
    if (url !== this.#loaded) { el.src = url; this.#loaded = url; }
    this.#through();
    this.#state = 'on';
    this.#ramp(1, seconds);
    el.play().catch(() => { /* not without a touch: touch() tries again */ });
    this.onChange(true);
  }

  #open(ctx: AudioContext): HTMLAudioElement {
    const el = this.make(), first = ctx.createGain();
    el.preload = 'none';
    ctx.createMediaElementSource(el).connect(first).connect(this.#fader!);
    this.#way = { nodes: [first], through: undefined };
    // Quiet for a few seconds, then the next one. A track that cannot be had is passed over in the same way.
    const over = (): void => {
      if (this.#state !== 'on') return;
      const [a, b] = this.#music?.gap ?? [2, 4];
      this.#state = 'quiet'; this.onChange(false);
      this.#timer = setTimeout(() => { el.currentTime = 0; this.#index = this.#beside(1); this.#follow(); }, mix(a, b, Math.random()) * 1000);
    };
    el.addEventListener('playing', () => { this.#failed = 0; });
    el.addEventListener('ended', over);
    el.addEventListener('error', () => {
      this.#loaded = '';
      if (++this.#failed < (this.#music?.tracks.length ?? 0)) { over(); return; }
      if (this.#state === 'on') { this.#state = 'quiet'; this.onChange(false); }
      this.#paused = true; this.#follow();
    });
    return el;
  }

  /** Straight to the fader, or by way of loudspeakers in a ceiling: small, boxy, and each a little later than the last. */
  #through(): void {
    const m = this.#music!, way = this.#way!, ctx = this.#ctx!, el = this.#el!, [first] = way.nodes as [GainNode];
    first.gain.value = m.level;
    el.preservesPitch = false;
    el.defaultPlaybackRate = el.playbackRate = m.through ? 0.94 : 1;
    if (way.through === m.through) return;
    for (const n of way.nodes) n.disconnect();
    way.through = m.through; way.nodes = [first];
    if (!m.through) { first.connect(this.#fader!); return; }
    const box = (type: BiquadFilterType, hz: number, q: number, gain = 0): BiquadFilterNode => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; f.gain.value = gain; way.nodes.push(f); return f; };
    const out = first.connect(box('highpass', 210, 0.8)).connect(box('lowpass', 3400, 0.6)).connect(box('peaking', 1400, 0.9, 4));
    out.connect(this.#fader!);
    for (const [ms, g, side] of [[13, 0.3, -0.6], [27, 0.24, 0.6], [41, 0.17, -0.4]] as const) {
      const d = ctx.createDelay(0.1), v = ctx.createGain(), p = ctx.createStereoPanner();
      d.delayTime.value = ms / 1000; v.gain.value = g; p.pan.value = side;
      out.connect(d).connect(v).connect(p).connect(this.#fader!);
      way.nodes.push(d, v, p);
    }
  }

  #ramp(to: number, seconds: number): void {
    const g = this.#fader!.gain, t = this.#ctx!.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(to, t + seconds);
  }
  #fall(seconds: number): void {
    this.#state = 'going';
    this.#ramp(0, seconds);
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => { this.#state = 'quiet'; this.#el!.pause(); this.#follow(); }, seconds * 1000 + 30);
    this.onChange(false);
  }
}
