/** What a world sounds like. Filled in by worlds, played by the sound engine. */
import type { Kit } from './recorded';

export type Substance = 'wood' | 'stone' | 'glass' | 'metal' | 'concrete' | 'plastic' | 'paper' | 'dust' | 'digital';
/** What the made sounds need to know; plain values, since a worker is told them. */
export interface Timbre {
  substance: Substance;
  /** Overall pitch, 1 = as is. */
  pitch?: number;
  /** How much is heard of a piece on its way over: 1 = as is, 0 = silent until it lands. Slides are always heard. */
  roll?: number;
  /** The win's own notes in Hz, two to five of them; the substance has its own otherwise. */
  figure?: readonly number[];
  /** Tools that speak for some of the cues: a typewriter's keys, or a pencil and a rubber stamp. */
  manner?: 'typewriter' | 'drawing';
  /** The two notes that say it is your turn are only just there: lower, rounder and much softer. */
  hushed?: boolean;
}

export interface Voice extends Timbre {
  /** Seconds and level (0..1) of the room's echo; tone 0 is dark, 1 bright. */
  room?: { seconds: number; level: number; tone?: number };
  /** Only the pieces on the board are heard, softly: how loud (1 = as is), and the highest pitch let through (Hz). */
  subdued?: { level: number; dull: number };
  /** Recordings that take the place of made sounds, cue by cue (kits.ts). */
  kit?: Kit;
  /** Quiet background; made on the spot from noise and tones. */
  ambience?: 'none' | 'hum' | 'room' | 'rain' | 'city' | 'wind' | 'vacuum' | 'sea' | 'store';
  /** A recorded background, imported by the world as a URL; plays instead of the made one. */
  loop?: Loop | Choice;
  /** Heard now and then over whichever background plays. */
  far?: readonly Far[];
  /** A clock on the wall: ticks with the device's seconds and plays its melody on the hour. */
  clock?: boolean;
  /** Records, tapes, a shop's loudspeakers. It has a fader of its own. */
  music?: Music;
}

/** `long` ones, over a minute or so, are streamed: decoded whole they would fill the memory of a phone. */
export interface Loop { url: string; level: number; long?: boolean; far?: readonly Far[] }
/** One background of several, by a setting of the world: `by` is the option's id, e.g. 'time'. */
export interface Choice { by: string; first: string; of: Readonly<Record<string, Loop>> }

/** A stretch of a recording, in seconds; the whole of it when left out. */
export interface Cut { url: string; from?: number; long?: number }
/** Something far off. */
export interface Far {
  /** Made by the engine, or one of these recordings; those in a list of their own are heard together. */
  what: 'pad' | 'strings' | readonly (Cut | readonly Cut[])[];
  /** Seconds from one to the next. */
  every: readonly [number, number];
  /** The rest is for recordings. Level near by, and how many dB less far away. */
  level?: number;
  fade?: number;
  /** Highest pitch let through (Hz), near and far. */
  dull?: readonly [number, number];
  /** How far to the sides, 0..1. */
  wide?: number;
  /** Goes round for this many seconds while it comes, passes from one side to the other and goes. */
  passes?: readonly [number, number];
  /** How often (0..1) another answers within a second or so. */
  answered?: number;
}

export interface Track { title: string; by?: string; url: string; /** What it is on, when there is more than one player. */ on?: string }
export interface Music {
  tracks: readonly Track[];
  level: number;
  /** Straight, or out of loudspeakers in a ceiling, on a tape that runs a little slow. */
  through?: 'ceiling';
  /** Seconds of quiet between two tracks. */
  gap?: readonly [number, number];
  shuffle?: boolean;
  /** What is left of the background while it plays (0..1). */
  under?: number;
}
