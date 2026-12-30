/**
 * Type, set rather than pasted. Large sizes are the letters' own outlines, so they are
 * sharp at any distance; small sizes come from one sheet of glyphs, which the graphics
 * chip averages properly when they are far away. Everything on a page is merged into two draws.
 */
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, ShapeGeometry, ShapePath, type ColorRepresentation } from 'three';
import outlines from './assets/outlines.json';

/** Outlines at 1000 units to the em: cap height, advance widths, paths and kerning of just the letters in use. */
interface Face { cap: number; x: number; glyphs: Record<string, [advance: number, path: string]>; kern: Record<string, number> }
export type Cut = keyof typeof outlines;
const faces = outlines as unknown as Record<Cut, Face>;

interface Flat { at: Float32Array; index: ArrayLike<number> }
const cut = new Map<string, Flat>();

function glyph(face: Cut, letter: string): Flat {
  const key = face + letter, had = cut.get(key);
  if (had) return had;
  const path = new ShapePath();
  for (const [, op, args] of (faces[face].glyphs[letter]?.[1] ?? '').matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const n = args!.trim().split(' ').map(Number) as [number, number, number, number, number, number];
    if (op === 'M') path.moveTo(n[0], n[1]);
    else if (op === 'L') path.lineTo(n[0], n[1]);
    else if (op === 'Q') path.quadraticCurveTo(n[0], n[1], n[2], n[3]);
    else if (op === 'C') path.bezierCurveTo(...n);
  }
  const g = new ShapeGeometry(path.toShapes(), 10), made = { at: g.getAttribute('position').array as Float32Array, index: g.index!.array };
  g.dispose();
  cut.set(key, made);
  return made;
}

/** Width of a line set with the given cap height. `tracking` is in ems. */
export function width(face: Cut, text: string, cap: number, tracking = 0): number {
  const f = faces[face], letters = [...text];
  return (letters.reduce((w, c, i) => w + (f.glyphs[c]?.[0] ?? 250) + (f.kern[c + (letters[i + 1] ?? '')] ?? 0), 0) + tracking * 1000 * (letters.length - 1)) * (cap / f.cap);
}

/** One sheet of glyphs, filled as they are asked for. */
export class Glyphs {
  readonly texture: CanvasTexture;
  readonly #g: CanvasRenderingContext2D;
  readonly #cells = new Map<string, { u: number; v: number; w: number; advance: number }>();
  #x = 0; #y = 0;
  static readonly EM = 88;
  static readonly W = 1024;
  static readonly H = 1024;
  /** Room round each glyph, so its smaller copies don't run into their neighbours. */
  static readonly PAD = 16;
  static readonly ROW = Math.round(Glyphs.EM * 1.25) + 2 * Glyphs.PAD;

  constructor() {
    const c = document.createElement('canvas');
    c.width = Glyphs.W; c.height = Glyphs.H;
    this.#g = c.getContext('2d')!;
    this.#g.fillStyle = '#000'; this.#g.fillRect(0, 0, c.width, c.height);
    this.#g.fillStyle = '#fff'; this.#g.textBaseline = 'alphabetic';
    this.texture = new CanvasTexture(c);
    Object.assign(this.texture, { colorSpace: NoColorSpace, anisotropy: 16, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
  }

  /** `font` is a CSS weight and family, e.g. `500 'Inter Tight'`. */
  cell(font: string, letter: string) {
    const key = font + letter;
    let c = this.#cells.get(key);
    if (!c) {
      const g = this.#g, [weight, family] = split(font);
      g.font = `${weight} ${Glyphs.EM}px ${family}`;
      const advance = g.measureText(letter).width, w = Math.ceil(advance) + 2 * Glyphs.PAD;
      if (this.#x + w > Glyphs.W) { this.#x = 0; this.#y += Glyphs.ROW; }
      g.fillText(letter, this.#x + Glyphs.PAD, this.#y + Glyphs.PAD + Glyphs.EM * 0.95);
      this.#cells.set(key, (c = { u: this.#x, v: this.#y, w, advance }));
      this.#x += w;
      this.texture.needsUpdate = true;
    }
    return c;
  }
}

const split = (font: string): [string, string] => { const i = font.indexOf(' '); return [font.slice(0, i), font.slice(i + 1)]; };
/** Fonts must be there before a glyph is drawn. */
export const loadType = (fonts: readonly string[]): Promise<unknown> =>
  Promise.all(fonts.map((f) => { const [w, family] = split(f); return document.fonts.load(`${w} 40px ${family}`); }));

export interface Setting { x: number; z: number; color: ColorRepresentation; align?: 'left' | 'centre' | 'right'; tracking?: number; /** Reads from bottom to top. */ up?: boolean }

/** A page being composed, in the reader's own axes: x to the right, z towards them. */
export class Page {
  #flat = { at: [] as number[], tint: [] as number[], index: [] as number[] };
  #small = { at: [] as number[], tint: [] as number[], uv: [] as number[], index: [] as number[] };
  /** What the large type covers: left, far, right, near. */
  readonly title: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  constructor(readonly glyphs: Glyphs) {}

  /** A rectangle from its top left corner. */
  bar(x: number, z: number, w: number, d: number, color: ColorRepresentation, y = 0): void {
    this.#put([x, z, x + w, z, x + w, z + d, x, z + d], [0, 2, 1, 0, 3, 2], color, y);
  }

  disc(x: number, z: number, r: number, color: ColorRepresentation, y = 0): void {
    const n = 40, at: number[] = [x, z], index: number[] = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI; at.push(x + Math.cos(a) * r, z + Math.sin(a) * r); index.push(0, 1 + ((i + 1) % n), 1 + i); }
    this.#put(at, index, color, y);
  }

  /** Large type from outlines; `cap` is the height of a capital, `z` the baseline. */
  type(face: Cut, text: string, cap: number, o: Setting): void {
    const f = faces[face], k = cap / f.cap, letters = [...text], total = width(face, text, cap, o.tracking);
    let pen = o.align === 'right' ? -total : o.align === 'centre' ? -total / 2 : 0;
    letters.forEach((c, i) => {
      if (f.glyphs[c]?.[1]) {
        const { at, index } = glyph(face, c), flat: number[] = [];
        for (let v = 0; v < at.length; v += 3) { const a = pen + at[v]! * k, b = at[v + 1]! * k; if (o.up) flat.push(o.x - b, o.z - a); else flat.push(o.x + a, o.z - b); }
        for (let v = 0, t = this.title; v < flat.length; v += 2) { t[0] = Math.min(t[0], flat[v]!); t[1] = Math.min(t[1], flat[v + 1]!); t[2] = Math.max(t[2], flat[v]!); t[3] = Math.max(t[3], flat[v + 1]!); }
        this.#put(flat, index, o.color, 0.001);
      }
      pen += ((f.glyphs[c]?.[0] ?? 250) + (f.kern[c + (letters[i + 1] ?? '')] ?? 0) + (o.tracking ?? 0) * 1000) * k;
    });
  }

  /** Small type; `size` is the em. Returns its width. */
  text(font: string, line: string, size: number, o: Setting & { y?: number }): number {
    const s = this.#small, k = size / Glyphs.EM, letters = [...line].map((c) => this.glyphs.cell(font, c)), track = (o.tracking ?? 0) * size;
    const total = letters.reduce((w, c) => w + c.advance * k + track, -track), y = o.y ?? 0.002, c = new Color(o.color);
    let pen = o.align === 'right' ? -total : o.align === 'centre' ? -total / 2 : 0;
    for (const g of letters) {
      const a0 = pen - Glyphs.PAD * k, a1 = a0 + g.w * k, b1 = (Glyphs.PAD + Glyphs.EM * 0.95) * k, b0 = b1 - Glyphs.ROW * k, base = s.at.length / 3;
      for (const [a, b, u, v] of [[a0, b1, g.u, g.v], [a1, b1, g.u + g.w, g.v], [a1, b0, g.u + g.w, g.v + Glyphs.ROW], [a0, b0, g.u, g.v + Glyphs.ROW]] as const) {
        s.at.push(...(o.up ? [o.x - b, y, o.z - a] : [o.x + a, y, o.z - b]));
        s.uv.push(u / Glyphs.W, 1 - v / Glyphs.H);
        s.tint.push(c.r, c.g, c.b);
      }
      s.index.push(base, base + 2, base + 1, base, base + 3, base + 2);
      pen += g.advance * k + track;
    }
    return total;
  }

  #put(at: number[], index: ArrayLike<number>, color: ColorRepresentation, y: number): void {
    const f = this.#flat, base = f.at.length / 3, c = new Color(color);
    for (let i = 0; i < at.length; i += 2) { f.at.push(at[i]!, y, at[i + 1]!); f.tint.push(c.r, c.g, c.b); }
    for (let i = 0; i < index.length; i++) f.index.push(base + index[i]!);
  }

  /** Shapes and large type, then small type. */
  geometries(): [BufferGeometry, BufferGeometry] {
    const make = (s: { at: number[]; tint: number[]; uv?: number[]; index: number[] }) => {
      const g = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(s.at), 3)).setAttribute('color', new BufferAttribute(new Float32Array(s.tint), 3));
      if (s.uv) g.setAttribute('uv', new BufferAttribute(new Float32Array(s.uv), 2));
      g.setIndex(s.index);
      return g;
    };
    return [make(this.#flat), make(this.#small)];
  }
}
