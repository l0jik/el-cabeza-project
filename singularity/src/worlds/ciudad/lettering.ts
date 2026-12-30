/** Words on the plan: one atlas, one mesh, and every word turns to face whoever stands at the other end. */
import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial, type CanvasTexture } from 'three';
import { painted } from '../../scene/kit';
import type { Sheet } from './ink';

export interface Word { text: string; x: number; z: number; size: number; turn?: number; hand?: boolean; spacing?: number; color?: string; alpha?: number; /** Stays as it is when the plan is turned. */ fixed?: boolean }

const PX = 64, WIDE = 1024;

export function lettering(words: readonly Word[], sheet: Sheet, y: number): Mesh<BufferGeometry, ShaderMaterial> & { face(turned: boolean): void } {
  const probe = document.createElement('canvas').getContext('2d')!, font = (w: Word) => (w.hand ? `${PX * 0.8}px 'Architects Daughter'` : `600 ${PX * 0.72}px 'IBM Plex Mono'`);
  // Equal words share a place in the atlas.
  const spots = new Map<string, { x: number; y: number; w: number; word: Word }>();
  let cx = 0, cy = 0;
  for (const w of words) {
    const key = `${w.hand}|${w.spacing}|${w.text}`;
    if (spots.has(key)) continue;
    probe.font = font(w); probe.letterSpacing = `${(w.spacing ?? 0) * PX}px`;
    const wide = Math.min(WIDE, Math.ceil(probe.measureText(w.text).width) + 12);
    if (cx + wide > WIDE) { cx = 0; cy += PX * 1.25; }
    spots.set(key, { x: cx, y: cy, w: wide, word: w });
    cx += wide;
  }
  const high = 2 ** Math.ceil(Math.log2(cy + PX * 1.25));
  const map: CanvasTexture = painted(WIDE, high, (g) => {
    g.textBaseline = 'middle'; g.fillStyle = '#fff';
    for (const s of spots.values()) { g.font = font(s.word); g.letterSpacing = `${(s.word.spacing ?? 0) * PX}px`; g.fillText(s.word.text, s.x + 6, s.y + PX * 0.64); }
  }, { data: true, anisotropy: 16 });
  const pos: number[] = [], mid: number[] = [], uv: number[] = [], look: number[] = [], index: number[] = [];
  for (const w of words) {
    const s = spots.get(`${w.hand}|${w.spacing}|${w.text}`)!, k = w.size / PX, hx = (s.w * k) / 2, hz = (PX * 1.25 * k) / 2, a = w.turn ?? 0, c = Math.cos(a), n = Math.sin(a), i = mid.length / 3;
    for (const [u, v] of [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const) {
      pos.push(u * hx * c + v * hz * n, 0, -u * hx * n + v * hz * c);
      mid.push(w.x, w.z, w.fixed ? 1 : 0);
      uv.push((s.x + (u > 0 ? s.w : 0)) / WIDE, 1 - (s.y + (v > 0 ? PX * 1.25 : 0)) / high);
      look.push(w.alpha ?? 0.9);
    }
    index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  const g = new BufferGeometry(), put = (name: string, list: number[], n: number) => g.setAttribute(name, new BufferAttribute(new Float32Array(list), n));
  put('position', pos, 3); put('mid', mid, 3); put('uv', uv, 2); put('look', look, 1);
  g.setIndex(index);
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, uniforms: { map: { value: map }, way: { value: 1 }, haze: sheet.haze },
    vertexShader: `attribute vec3 mid; attribute float look; uniform float way; varying vec2 vUv; varying float vA, vFar;
      void main() { vUv = uv; vA = look; float k = mix(way, 1., mid.z); vec4 p = modelViewMatrix * vec4(mid.x + position.x * k, ${y.toFixed(4)}, mid.y + position.z * k, 1.); vFar = -p.z; gl_Position = projectionMatrix * p; gl_Position.z -= .0004; }`,
    fragmentShader: `uniform sampler2D map; uniform vec2 haze; varying vec2 vUv; varying float vA, vFar;
      void main() { float a = texture2D(map, vUv).a * vA * (1. - smoothstep(haze.x, haze.y, vFar)); if (a < .01) discard; gl_FragColor = vec4(.855, .925, 1., a);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return Object.assign(mesh, { face(turned: boolean) { m.uniforms['way']!.value = turned ? -1 : 1; } });
}
