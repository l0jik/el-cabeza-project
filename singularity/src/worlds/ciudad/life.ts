/**
 * Things that travel: cars, bicycles, people. Each lane is a pattern that repeats along a line (or round a ring);
 * where everything is at a moment is worked out on the graphics chip, so a street full of traffic costs the
 * processor one number a frame.
 */
import { BufferGeometry, Color, InstancedBufferAttribute, InstancedMesh, Matrix4, type ColorRepresentation, type IUniform, type Material } from 'three';

/** How many streets can be closed one by one; the last number is a street that is always open. */
export const STREETS = 44;
export const ALWAYS = STREETS - 1;

export interface Lane {
  from: [x: number, z: number];
  to: [x: number, z: number];
  y: number;
  speed: number;
  /** Average distance between two travellers. */
  gap: number;
  street?: number;
}

export interface Clock { time: IUniform<number>; open: IUniform<Float32Array> }
export const clock = (): Clock => ({ time: { value: 0 }, open: { value: new Float32Array(STREETS).fill(1) } });

/** Travellers of one kind, gathered and then made into one mesh. */
export class Traffic {
  #lane: number[] = []; #run: number[] = []; #tint: number[] = [];
  readonly #c = new Color();
  constructor(readonly random: () => number) {}

  get count(): number { return this.#lane.length / 4; }

  #add(a: readonly number[], run: readonly number[], y: number, colors: readonly ColorRepresentation[]): void {
    this.#c.set(colors[Math.floor(this.random() * colors.length)]!);
    this.#lane.push(...a); this.#run.push(...run); this.#tint.push(this.#c.r, this.#c.g, this.#c.b, y);
  }
  lane(l: Lane, colors: readonly ColorRepresentation[]): void {
    const length = Math.hypot(l.to[0] - l.from[0], l.to[1] - l.from[1]), n = Math.max(1, Math.ceil(length / l.gap)), period = Math.max(length + 0.2, n * l.gap);
    for (let i = 0; i < n; i++) this.#add([...l.from, ...l.to], [l.speed, ((i + this.random() * 0.7) * period) / n, period, l.street ?? ALWAYS], l.y, colors);
  }
  /** Round an ellipse; speed in scene units, negative for the other way. */
  ring(x: number, z: number, rx: number, rz: number, y: number, speed: number, n: number, colors: readonly ColorRepresentation[]): void {
    const round = Math.PI * (rx + rz);
    for (let i = 0; i < n; i++) this.#add([x, z, rx, rz], [speed, ((i + this.random() * 0.5) * round) / n, round, -1], y, colors);
  }
  still(x: number, z: number, y: number, turn: number, colors: readonly ColorRepresentation[]): void {
    this.#add([x, z, x + Math.cos(turn), z + Math.sin(turn)], [0, 0, 1, -2], y, colors);
  }

  mesh(geometry: BufferGeometry, material: Material): InstancedMesh {
    const n = this.count, set = (name: string, list: number[]) => geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(list), 4));
    set('lane', this.#lane); set('run', this.#run); set('tint', this.#tint);
    const m = new InstancedMesh(geometry, material, n), one = new Matrix4();
    for (let i = 0; i < n; i++) m.setMatrixAt(i, one);
    m.frustumCulled = false;
    return m;
  }
}

/** Teaches a built-in material to place travellers. Vertices painted white take the traveller's own colour. */
export function travelling<M extends Material>(m: M, c: Clock, grow = 0): M {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.uniforms['travel'] = c.time;
    s.uniforms['open'] = c.open;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 lane, run, tint; uniform float travel; uniform float open[${STREETS}];`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vec2 at, way; float shown = 1.;
        if (run.w < -1.5) { at = lane.xy; way = normalize(lane.zw - lane.xy); }
        else {
          float s = mod(run.y + run.x * travel, run.z);
          if (run.w < -.5) { float a = 6.28318 * s / run.z; at = lane.xy + lane.zw * vec2(cos(a), sin(a)); way = normalize(vec2(-lane.z * sin(a), lane.w * cos(a))) * sign(run.x); }
          else { float len = distance(lane.xy, lane.zw); way = (lane.zw - lane.xy) / len; at = lane.xy + way * s; shown = smoothstep(0., .3, s) * smoothstep(len, len - .3, s) * open[int(run.w)]; }
        }
        mat2 heading = mat2(way.x, way.y, -way.y, way.x);`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = position${grow ? ` + normal * ${grow.toFixed(4)}` : ''};
        transformed *= shown;
        transformed.xz = heading * transformed.xz + at;
        transformed.y += tint.w;`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal.xz = heading * objectNormal.xz;')
      .replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_COLOR
          vColor.rgb = mix(vColor.rgb, vColor.rgb * tint.rgb, step(.9, min(color.r, min(color.g, color.b))));
        #endif`);
  };
  const key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => `${key()}|travel${grow}`;
  return m;
}
