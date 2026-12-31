/** The two palettes, in display values from 0 to 1. Everything on the canvas is mixed from these. */
import type { ColorRepresentation } from 'three';

export type Rgb = readonly [number, number, number];
type Six<T> = readonly [T, T, T, T, T, T];

export interface Look {
  /** The drifting fields, dark to light. */
  field: Six<Rgb>;
  bias: number;
  /** Patches of a second and a third colour moving through the fields. */
  blot: Rgb;
  blot2: Rgb;
  /** Low light behind the board, and how strongly it breaks through. */
  dawn: Rgb;
  dawnLevel: number;
  /** Stray strokes; the last is gold leaf. */
  accents: readonly [Rgb, Rgb, Rgb, Rgb, Rgb, Rgb, Rgb, Rgb];
  /** What the shadows of the board and pieces are glazed with, and their lights. */
  shade: Rgb;
  sun: Rgb;
  lift: Rgb;
  gamma: number;
  glow: number;
  vignette: Rgb;
  /** How firmly a light piece is outlined where it meets the board. */
  edge: number;
  /** The line round a chosen piece. */
  select: number;
  halo: number;
  /** The ring that runs out from under a landing. */
  ripple: Rgb;
  /** What a crushed Cabeza splashes about: a colour, a second one in it, and gold leaf if there is any to come off. `lamps`: what warm ones take out of a colour in the air, given back to it. */
  splash: { paint: Rgb; second: Rgb; leaf?: Rgb; lamps?: Rgb };
  /** Broad rings round two pairs of black holes: a brush would lose thin ones. */
  rings: readonly [number, number];
  key: [ColorRepresentation, number];
  fill: [ColorRepresentation, number];
  back: [ColorRepresentation, number];
  ambient: [ColorRepresentation, number];
  hemisphere: [ColorRepresentation, ColorRepresentation, number];
}

export const ORINOCO: Look = {
  field: [[0.14, 0.27, 0.56], [0.33, 0.52, 0.81], [0.42, 0.7, 0.76], [0.62, 0.77, 0.91], [0.95, 0.92, 0.84], [0.97, 0.9, 0.64]],
  bias: 0.05, blot: [0.64, 0.52, 0.68], blot2: [0.6, 0.75, 0.6], dawn: [0.99, 0.86, 0.66], dawnLevel: 0.8,
  accents: [[0.96, 0.93, 0.84], [0.97, 0.91, 0.62], [0.6, 0.75, 0.6], [0.66, 0.52, 0.66], [0.2, 0.38, 0.76], [0.92, 0.6, 0.55], [0.4, 0.7, 0.74], [0.88, 0.7, 0.36]],
  shade: [0.2, 0.25, 0.62], sun: [1, 0.92, 0.72], lift: [0.07, 0.08, 0.17], gamma: 0.9, glow: 0.2, vignette: [0.56, 0.52, 0.68], edge: 0.95, select: 0x0a34e0, halo: 0.075, ripple: [0.2, 0.4, 0.86], splash: { paint: [0.13, 0.26, 0.8], second: [0.97, 0.94, 0.86] }, rings: [0xe0402a, 0x12a878],
  key: ['#ffdfae', 1.5], fill: ['#9fb8ff', 0.3], back: ['#ffc8a8', 0.34], ambient: ['#e0e6ff', 0.06], hemisphere: ['#b8ccff', '#7f9cc8', 0.34],
};

export const WATERMARK: Look = {
  field: [[0.04, 0.015, 0.02], [0.16, 0.035, 0.045], [0.3, 0.12, 0.07], [0.48, 0.06, 0.09], [0.56, 0.28, 0.16], [0.78, 0.68, 0.54]],
  bias: -0.09, blot: [0.36, 0.48, 0.46], blot2: [0.24, 0.14, 0.1], dawn: [0.66, 0.24, 0.1], dawnLevel: 0.5,
  accents: [[0.56, 0.08, 0.12], [0.36, 0.05, 0.08], [0.62, 0.32, 0.2], [0.42, 0.5, 0.48], [0.84, 0.76, 0.62], [0.74, 0.2, 0.18], [0.28, 0.17, 0.12], [0.82, 0.62, 0.32]],
  shade: [0.2, 0.04, 0.07], sun: [1, 0.86, 0.62], lift: [0.04, 0.02, 0.026], gamma: 0.95, glow: 0.18, vignette: [0.28, 0.08, 0.1], edge: 0, select: 0x3fe0cc, halo: 0.13, ripple: [0.98, 0.8, 0.46], splash: { paint: [0.17, 0.42, 0.39], second: [0.87, 0.77, 0.56], leaf: [0.96, 0.76, 0.34], lamps: [1, 1.15, 2] }, rings: [0xffc93c, 0x2fc4c0],
  key: ['#ffd6a4', 1.25], fill: ['#b88a92', 0.26], back: ['#ff8a6a', 0.4], ambient: ['#ffe0d0', 0.08], hemisphere: ['#d8a890', '#4a1a14', 0.42],
};
