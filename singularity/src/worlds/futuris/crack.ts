/**
 * A piece coming apart. A ragged wave goes through it; each small cell of it that the wave meets lets go, flies out as a
 * cube of the same glass, turns, and snaps back into its place, and for just as long that much of the hull is gone. Ahead
 * of the wave the seams between the cells light up, behind it they heal. So the piece is taken apart and put together
 * again, a slice at a time, and at no moment is there more of it than there was.
 */
import { BoxGeometry, Color, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshPhysicalMaterial, Vector3, Vector4, type IUniform, type Material } from 'three';
import type { Piece } from '../../core/types';
import { cellsOf } from '../../scene/solids';
import { CUBE, DISC } from '../../scene/layout';

/** Small cubes along the edge of a unit cube. */
export const FINE = 4;
/** The share of the time a cell is away for. */
const WIDE = 0.34;

/** One piece's own: which way the wave goes and how far it is (0 to 1; far below 0 there is none), half the box of cells and a number of its own, and the size of a cell. */
export interface Crack { wave: IUniform<Vector4>; hull: IUniform<Vector4>; fine: IUniform<number> }

/** The size of a piece's cells, and half the box they fill. The Cabeza's are finer, and its box a little wider than it is. */
export function gridOf(p: Piece): { fine: number; half: [number, number, number] } {
  if (p.type !== 'cabeza') { const { bounds } = cellsOf(p); return { fine: CUBE / FINE, half: bounds.map((b) => b / 2) as [number, number, number] }; }
  const fine = DISC.height / 2, across = (Math.ceil((2 * DISC.radius) / fine) * fine) / 2;
  return { fine, half: [across, fine, across] };
}
/** Where the small cubes of a piece sit, in its own frame: only where the piece has a body. */
export function grains(p: Piece): [number, number, number][] {
  const { fine, half } = gridOf(p), out: [number, number, number][] = [];
  if (p.type === 'cabeza') {
    const n = half.map((h) => Math.round((2 * h) / fine));
    for (let x = 0; x < n[0]!; x++) for (let y = 0; y < n[1]!; y++) for (let z = 0; z < n[2]!; z++) {
      const c = [x, y, z].map((v, k) => (v + 0.5) * fine - half[k]!) as [number, number, number];
      if (Math.hypot(c[0], c[2]) < DISC.radius - 0.02) out.push(c);
    }
    return out;
  }
  const { size, list } = cellsOf(p), n = size.map((s) => Math.round(s / fine));
  for (const c of list) for (let x = 0; x < n[0]!; x++) for (let y = 0; y < n[1]!; y++) for (let z = 0; z < n[2]!; z++)
    out.push([x, y, z].map((v, k) => c[k]! * size[k]! - half[k]! + (v + 0.5) * fine) as [number, number, number]);
  return out;
}

/** `through(cell)`: how far a cell is through its time away. Below 0 it has yet to go, above 1 it is back. Neighbours go together, more or less. */
export const WAVE = `
  uniform vec4 wave; uniform vec4 hull; uniform float fine;
  float own(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float through(vec3 cell) {
    vec3 c = (cell + .5) * fine - hull.xyz; float at = .5 + .5 * dot(c, wave.xyz) / dot(abs(wave.xyz), hull.xyz);
    at = at * .82 + .12 * own(floor(cell * .5) + hull.w) + .06 * own(cell + hull.w);
    return (wave.w - at * ${(1 - WIDE).toFixed(3)}) / ${WIDE.toFixed(3)};
  }`;

export const crackOf = (p: Piece): Crack => { const { fine, half } = gridOf(p); return { wave: { value: new Vector4(0, 1, 0, -9) }, hull: { value: new Vector4(...half, 0) }, fine: { value: fine } }; };

/** No wave in it, whatever it is. */
export const WHOLE: Crack = { wave: { value: new Vector4(0, 1, 0, -9) }, hull: { value: new Vector4(1, 1, 1, 0) }, fine: { value: 1 } };

/** Leaves out of a plain material what the wave has taken: the piece's depth, and the lines along its edges, which have no way they face. */
export function cracked<T extends Material>(m: T, key: string, c: Crack, lines = false): T {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = function (s, r) {
    before.call(this, s, r);
    Object.assign(s.uniforms, c);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIn;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvIn = ${lines ? 'position * .985' : 'position - normal * .02'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vIn;\n${WAVE}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (wave.w > -1.) { float gone = through(floor((vIn + hull.xyz) / fine)); if (gone > 0. && gone < 1.) discard; }');
  };
  m.customProgramCacheKey = () => key;
  return m;
}

const box = new BoxGeometry(1, 1, 1);
/** The piece as cubes. Inside the hull they lie still and unseen; where it is open they are what is there. */
export function cubes(p: Piece, glass: MeshPhysicalMaterial, line: number, c: Crack, random: () => number = Math.random): Mesh<InstancedBufferGeometry, MeshPhysicalMaterial> {
  const all = grains(p), { fine, half } = gridOf(p), g = new InstancedBufferGeometry(), cell = new Float32Array(all.length * 3), kick = new Float32Array(all.length * 4).map(() => random());
  all.forEach((at, i) => at.forEach((v, k) => { cell[i * 3 + k] = Math.round((v + half[k]!) / fine - 0.5); }));
  g.index = box.index;
  for (const n of ['position', 'normal', 'uv']) g.setAttribute(n, box.getAttribute(n));
  g.setAttribute('cell', new InstancedBufferAttribute(cell, 3)); g.setAttribute('kick', new InstancedBufferAttribute(kick, 4));
  g.instanceCount = all.length;
  const m = new MeshPhysicalMaterial({
    color: glass.color, roughness: glass.roughness, metalness: glass.metalness, emissive: glass.emissive, emissiveIntensity: glass.emissiveIntensity,
    clearcoat: glass.clearcoat, clearcoatRoughness: glass.clearcoatRoughness, transparent: true, opacity: Math.min(1, glass.opacity + 0.08),
  });
  m.customProgramCacheKey = () => 'futuris-cubes';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, c, { wire: { value: new Color(line) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${WAVE}
        attribute vec3 cell; attribute vec4 kick; varying vec3 vBox; varying float vOut; mat3 turned; vec3 at; float big;
        void let_go() {
          float r = through(cell), o = r <= 0. || r >= 1. ? 0. : (1. - pow(1. - min(r / .34, 1.), 3.)) * (1. - pow(max(0., (r - .42) / .58), 3.));
          at = (cell + .5) * fine - hull.xyz;
          // Outward from the line the wave runs along, a little on with it, and each a little its own way.
          vec3 side = at - wave.xyz * dot(at, wave.xyz), n = normalize(kick.xyz - .5 + 1e-3); float a = o * (kick.w - .5) * 3.4, k = 1. - cos(a), s = sin(a);
          at += (side * (.26 + .30 * kick.w) + (kick.xyz - .5) * fine * 1.3 + wave.xyz * fine * (kick.y * 1.5 - .4)) * o;
          turned = mat3(1. - k) + k * mat3(n.x * n, n.y * n, n.z * n) + s * mat3(0., n.z, -n.y, -n.z, 0., n.x, n.y, -n.x, 0.);
          big = fine * (r <= 0. || r >= 1. ? .9 : mix(.985, .80, o)); vOut = o; vBox = position;
          // Never through the board.
          vec3 up = vec3(modelMatrix[0].y, modelMatrix[1].y, modelMatrix[2].y); at += up * max(0., big * .62 - dot(up, at) - modelMatrix[3].y) * step(.001, o);
        }`)
      .replace('void main() {', 'void main() { let_go();')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = turned * objectNormal;')
      .replace('#include <begin_vertex>', 'vec3 transformed = turned * (position * big) + at;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBox; varying float vOut; uniform vec3 wire;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 q = abs(vBox), a = fwidth(vBox) + 1e-4; vec3 e = smoothstep(vec3(.5) - .03 - a * 1.3, vec3(.5) - .03, q);
        float lit = max(e.x * e.y, max(e.y * e.z, e.x * e.z)); diffuseColor.rgb = mix(diffuseColor.rgb, wire, lit * .7);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += wire * (lit * (.22 + .4 * vOut) + .04 * vOut);')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = max(gl_FragColor.a, lit);');
  };
  const mesh = new Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}

/** The way a wave runs through a piece, in its own frame, from the way it runs over the board. */
export const inward = (mesh: Mesh, way: Vector3): Vector3 => way.clone().transformDirection(mesh.matrixWorld.clone().invert());
