/** A split-flap display, as in a departure hall: two rows of eight cells, each turning over its own letter. Drawn by one shader. */
import { Mesh, PlaneGeometry, ShaderMaterial, type CanvasTexture } from 'three';
import { painted, type Bin } from '../../scene/kit';

const LETTERS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ', COLS = 8, ROWS = 2, N = COLS * ROWS, CELL = [96, 136] as const;
/** Seconds for one flap, between one cell and the next, and the most a cell may take. */
const FLIP = 0.3, STAGGER = 0.035;
export const FLAPS = { w: 3.2, d: 1.24 } as const;

export class Flaps {
  readonly object: Mesh<PlaneGeometry, ShaderMaterial>;
  readonly #from = new Float32Array(N);
  readonly #to = new Float32Array(N);
  readonly #turn = new Float32Array(N).fill(1);
  #text = '';
  #delay = 0;

  constructor(font: string, bin: Bin, readonly still: boolean) {
    const glyphs: CanvasTexture = bin.add(painted(CELL[0] * LETTERS.length, CELL[1], (g, _w, h) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, g.canvas.width, h);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font;
      [...LETTERS].forEach((c, i) => g.fillText(c, (i + 0.5) * CELL[0], h * 0.54));
    }, { data: true }));
    this.object = new Mesh(new PlaneGeometry(FLAPS.w, FLAPS.d).rotateX(-Math.PI / 2), bin.add(new ShaderMaterial({
      transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
      uniforms: { glyphs: { value: glyphs }, a: { value: this.#from }, b: { value: this.#to }, turn: { value: this.#turn } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D glyphs; uniform float a[${N}]; uniform float b[${N}]; uniform float turn[${N}]; varying vec2 vUv;
        float ink(float letter, vec2 p) { return textureGrad(glyphs, vec2((letter + p.x) / ${LETTERS.length}., p.y), dFdx(vUv) * vec2(${COLS}. / ${LETTERS.length}., ${ROWS}.), dFdy(vUv) * vec2(${COLS}. / ${LETTERS.length}., ${ROWS}.)).g; }
        void main() {
          vec2 q = vec2(vUv.x, 1. - vUv.y) * vec2(${COLS}., ${ROWS}.), cell = floor(q), p = fract(q);
          int i = int(cell.x + cell.y * ${COLS}. + .5);
          float t = turn[i], upper = step(p.y, .5), leaf = cos(3.14159 * t), y = 1. - p.y;
          // Behind the falling leaf: the new letter's upper half, the old one's lower.
          float letter = upper > .5 ? b[i] : a[i], shade = 1.;
          float reach = (upper > .5 ? .5 - p.y : p.y - .5) / max(.001, abs(leaf));
          bool over = t < 1. && reach < .5 && (upper > .5) == (leaf > 0.);
          if (over) { letter = leaf > 0. ? a[i] : b[i]; y = .5 + (upper > .5 ? reach : -reach); shade = .55 + .45 * abs(leaf); }
          else if (t >= 1.) letter = b[i];
          vec2 e = min(p, 1. - p), w = fwidth(q);
          float card = smoothstep(.05 - w.x, .05 + w.x, e.x) * smoothstep(.055 - w.y, .055 + w.y, e.y);
          float slot = 1. - smoothstep(.008, .008 + w.y, abs(p.y - .5));
          vec3 face = mix(vec3(.012, .016, .024), vec3(.022, .028, .04), upper) * shade;
          vec3 c = mix(face, vec3(.86, .88, .84) * shade, ink(letter, vec2(p.x, y)));
          gl_FragColor = vec4(mix(vec3(.002, .004, .008), c, card * (1. - slot * .9)), 1.);
          #include <colorspace_fragment>
        }`,
    })));
    this.object.renderOrder = -4;
    bin.add(this.object.geometry);
  }

  show(first: string, second: string): void {
    const text = first.padEnd(COLS).slice(0, COLS) + second.padEnd(COLS).slice(0, COLS);
    if (text === this.#text) return;
    this.#text = text;
    this.#delay = 0;
    for (let i = 0; i < N; i++) {
      const to = Math.max(0, LETTERS.indexOf(text[i]!));
      this.#from[i] = this.#to[i]!;
      this.#to[i] = to;
      this.#turn[i] = this.#from[i] === to || this.still ? 1 : 0;
    }
  }

  update(dt: number): boolean {
    let busy = false;
    this.#delay += dt;
    for (let i = 0; i < N; i++) {
      if (this.#turn[i]! >= 1) continue;
      if (this.#delay > ((i % COLS) + Math.floor(i / COLS) * 3) * STAGGER) this.#turn[i] = Math.min(1, this.#turn[i]! + dt / FLIP);
      busy = true;
    }
    return busy;
  }
}
