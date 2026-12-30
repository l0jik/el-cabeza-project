/** The sounds the game asks for. How they are made is the engine's business (engine.ts). */
import { signal, type ReadonlySignal } from '@preact/signals';
import type { Track, Voice } from './voice';

export interface Sounds {
  /** From the first touch on: browsers keep sound shut until then. */
  unlock(): void;
  setVoice(v: Voice): void;
  /** 0..1 */
  setLevels(levels: Levels): void;
  /** How near the camera is, 0 far .. 1 near. */
  setNearness(n: number): void;
  /** The place is alive while a game is on: its sound comes up at the start and winds down at the end. `again`: an end was undone, so it is back at once. */
  setAlive(on: boolean, again?: boolean): void;
  /** How tight things are, 0..1: the place leans in a little. */
  setTension(n: number): void;
  /** The world's own settings, for one that sounds different by the hour. */
  setOptions(options: Readonly<Record<string, string>>): void;
  readonly music: Player;
  lift(cubes: number, ms: number, slide: boolean): void;
  /** `area` in squares; `drop` for a piece that tipped over rather than slid. */
  land(cubes: number, area: number, drop: boolean): void;
  /** A piece pushed along by another. */
  shove(cubes: number, ms: number): void;
  crush(): void;
  through(): void;
  /** Taken in hand, with its size if known. */
  select(cubes?: number): void;
  /** Let go of again. */
  drop(cubes?: number): void;
  refuse(): void;
  /** Your turn has come round. */
  turn(): void;
  danger(): void;
  /** A small tick under a button or switch. */
  tick(on?: boolean): void;
  win(mine: boolean): void;
  /** Breaks off the music of a game that is over. */
  hush(): void;
  suspend(on: boolean): void;
}
export interface Levels { all: number; pieces: number; ambience: number; music: number; interface: number }
export const DEFAULT_LEVELS: Levels = { all: 0.8, pieces: 1, ambience: 0.5, music: 0.5, interface: 0.6 };

/** The records of a world that has some; only ever one at a time, in the whole game. */
export interface Player {
  /** Null in a world without music. `playing` is what was asked for, not whether a sound is out yet. */
  readonly now: ReadonlySignal<NowPlaying | null>;
  /** Pauses where it is, and goes on from there. */
  toggle(): void;
  next(): void;
  /** To the start of this one, or of the one before when it has only just begun. */
  back(): void;
  choose(index: number): void;
}
export interface NowPlaying { tracks: readonly Track[]; index: number; playing: boolean }

export const SILENT: Sounds = {
  unlock() {}, setVoice() {}, setLevels() {}, setNearness() {}, setAlive() {}, setTension() {}, setOptions() {}, lift() {}, land() {}, shove() {}, drop() {}, crush() {}, through() {}, select() {},
  refuse() {}, turn() {}, danger() {}, tick() {}, win() {}, hush() {}, suspend() {},
  music: { now: signal(null), toggle() {}, next() {}, back() {}, choose() {} },
};
