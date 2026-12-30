/** The sounds the game asks for. How they are made is the engine's business (engine.ts). */
import type { Voice } from './voice';

export interface Sounds {
  /** From the first touch on: browsers keep sound shut until then. */
  unlock(): void;
  setVoice(v: Voice): void;
  /** 0..1 */
  setLevels(levels: Levels): void;
  /** How near the camera is, 0 far .. 1 near. */
  setNearness(n: number): void;
  lift(cubes: number, ms: number, slide: boolean): void;
  /** `area` in squares; `drop` for a piece that tipped over rather than slid. */
  land(cubes: number, area: number, drop: boolean): void;
  crush(): void;
  through(): void;
  select(): void;
  refuse(): void;
  /** Your turn has come round. */
  turn(): void;
  danger(): void;
  /** A small tick under a button or switch. */
  tick(on?: boolean): void;
  win(mine: boolean): void;
  suspend(on: boolean): void;
}
export interface Levels { all: number; pieces: number; ambience: number; interface: number }
export const DEFAULT_LEVELS: Levels = { all: 0.8, pieces: 1, ambience: 0.5, interface: 0.6 };

export const SILENT: Sounds = {
  unlock() {}, setVoice() {}, setLevels() {}, setNearness() {}, lift() {}, land() {}, crush() {}, through() {}, select() {},
  refuse() {}, turn() {}, danger() {}, tick() {}, win() {}, suspend() {},
};
