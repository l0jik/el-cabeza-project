/** Air and film: rain, halos round the lamps, steam, searchlights, the moon behind moving cloud, and the print's own grain. */
import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, CylinderGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, PlaneGeometry,
  ShaderMaterial, SphereGeometry, Vector2, type IUniform, type WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from '../../scene/kit';

const OUT = '\n#include <colorspace_fragment>\n';
type U<T> = IUniform<T>;

/** Streaks that fall in the vertex shader. `tint` in the output's own colours. */
export function rain(o: { time: U<number>; count: number; half: Vector2; top: number; floor: number; tint: number; alpha: number; speed: number; length?: number; wide?: number }): Mesh {
  const random = seeded(77), seeds = new Float32Array(o.count * 16), index: number[] = [];
  for (let i = 0; i < o.count; i++) {
    const s = [random(), random(), random()];
    for (let k = 0; k < 4; k++) seeds.set([...s, k], (i * 4 + k) * 4);
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  }
  const g = new BufferGeometry().setAttribute('seed', new BufferAttribute(seeds, 4)).setIndex(index);
  const mesh = new Mesh(g, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { time: o.time, area: { value: o.half }, tint: { value: new Color(o.tint) } },
    vertexShader: `
      attribute vec4 seed; uniform float time; uniform vec2 area; varying float vA; varying float vX;
      void main() {
        float speed = ${o.speed.toFixed(2)} * (.8 + .45 * seed.y), high = ${(o.top - o.floor).toFixed(2)};
        float y = ${o.floor.toFixed(2)} + mod(seed.z * high * 7.3 - time * speed, high);
        vec3 slant = normalize(vec3(.1, -1., .035)), p = vec3((seed.x * 2. - 1.) * area.x, y, (fract(seed.y * 57.31) * 2. - 1.) * area.y) + slant * (${o.top.toFixed(2)} - y) * .1;
        vec4 v = viewMatrix * vec4(p - slant * ${(o.length ?? 0.42).toFixed(3)} * step(1.5, seed.w) * (.6 + .8 * seed.x), 1.);
        vec3 side = normalize(cross((viewMatrix * vec4(slant, 0.)).xyz, v.xyz));
        vX = mod(seed.w, 2.) * 2. - 1.; vA = (step(1.5, seed.w) * .8 + .2) * smoothstep(1.5, 5., -v.z);
        v.xyz += side * vX * ${(o.wide ?? 0.0062).toFixed(4)} * max(1., -v.z / 15.);
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `uniform vec3 tint; varying float vA; varying float vX; void main() { gl_FragColor = vec4(tint, ${o.alpha.toFixed(3)} * vA * (1. - vX * vX)); ${OUT} }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  return mesh;
}

/** Soft lights that always face the eye: [x, y, z, size], brightness in the output's colours. */
export function halos(list: readonly (readonly [number, number, number, number])[], colours: readonly number[] | number, level: number): InstancedMesh {
  const g = new PlaneGeometry(2, 2), m = new Matrix4(), c = new Color(), tint = new Float32Array(list.length * 3);
  list.forEach((_, i) => c.set(typeof colours === 'number' ? colours : colours[i]!).toArray(tint, i * 3));
  g.setAttribute('tint', new InstancedBufferAttribute(tint, 3));
  const mesh = new InstancedMesh(g, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `
      attribute vec3 tint; varying vec2 vP; varying vec3 vTint;
      void main() { vP = position.xy; vTint = tint; vec4 v = viewMatrix * modelMatrix * vec4(instanceMatrix[3].xyz, 1.); v.xy += position.xy * instanceMatrix[0].x; v.z += .05; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying vec2 vP; varying vec3 vTint; void main() { float r = length(vP); if (r > 1.) discard; float a = pow(1. - r, 3.) * .55 + exp(-r * r * 90.) * .6; gl_FragColor = vec4(vTint * ${level.toFixed(3)}, a); ${OUT} }`,
  }), list.length);
  list.forEach(([x, y, z, k], i) => mesh.setMatrixAt(i, m.makeScale(k, k, k).setPosition(x, y, z)));
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return mesh;
}

/** Steam from a grating: a few soft puffs each, rising, spreading and leaning with the wind. */
export function steam(at: readonly (readonly [number, number, number])[], time: U<number>, tint: number, alpha: number, high = 2.4): InstancedMesh {
  const each = 9, g = new PlaneGeometry(2, 2), m = new Matrix4(), random = seeded(5), seeds = new Float32Array(at.length * each);
  const mesh = new InstancedMesh(g, new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time, tint: { value: new Color(tint) } },
    vertexShader: `
      attribute float seed; uniform float time; varying vec2 vP; varying float vK; varying float vS;
      void main() {
        float k = fract(time * .11 + seed); vK = k; vS = seed; vP = position.xy;
        vec4 v = viewMatrix * modelMatrix * vec4(instanceMatrix[3].xyz + vec3(k * k * .7 + .1 * sin(seed * 40. + time * .4), k * ${high.toFixed(2)}, .25 * k), 1.);
        v.xy += position.xy * (.14 + .75 * k) * ${(high / 2.4).toFixed(3)}; gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `
      uniform float time; uniform vec3 tint; varying vec2 vP; varying float vK; varying float vS;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
      void main() {
        float r = length(vP); if (r > 1.) discard; vec2 q = vP * 1.6 + vS * 30.;
        float c = n(q + vec2(0., -time * .35)) * .6 + n(q * 2.3 - time * .2) * .4;
        gl_FragColor = vec4(tint, smoothstep(.25, .8, c) * pow(1. - r, 1.5) * ${alpha.toFixed(3)} * smoothstep(0., .15, vK) * (1. - vK) * (1. - vK)); ${OUT}
      }`,
  }), at.length * each);
  at.forEach((p, i) => { for (let k = 0; k < each; k++) { seeds[i * each + k] = (k + random() * 0.6) / each; mesh.setMatrixAt(i * each + k, m.makeTranslation(...p)); } });
  g.setAttribute('seed', new InstancedBufferAttribute(seeds, 1));
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return mesh;
}

/** Searchlights far off, swinging slowly. */
export function beams(at: readonly (readonly [number, number])[], time: U<number>, tint: number, alpha: number, scale = 1): Mesh {
  const parts = at.map(([x, z], i) => {
    const g = new CylinderGeometry(3.4 * scale, 0.16 * scale, 70 * scale, 18, 1, true).translate(0, 35 * scale, 0), foot = new Float32Array(g.attributes['position']!.count * 3);
    for (let k = 0; k < foot.length; k += 3) foot.set([x, z, i], k);
    return g.setAttribute('foot', new BufferAttribute(foot, 3));
  });
  const mesh = new Mesh(mergeGeometries(parts), new ShaderMaterial({
    transparent: true, depthWrite: false, side: BackSide, blending: AdditiveBlending, uniforms: { time, tint: { value: new Color(tint) } },
    vertexShader: `
      attribute vec3 foot; uniform float time; varying float vY; varying vec3 vN; varying vec3 vV;
      void main() {
        float a = .34 * sin(time * .11 + foot.z * 2.1), b = .3 * cos(time * .083 + foot.z * 1.3); vY = uv.y;
        mat3 r = mat3(cos(a), sin(a), 0., -sin(a), cos(a), 0., 0., 0., 1.) * mat3(1., 0., 0., 0., cos(b), sin(b), 0., -sin(b), cos(b));
        vec4 v = viewMatrix * vec4(r * position + vec3(foot.x, 0., foot.y), 1.); vV = v.xyz; vN = (viewMatrix * vec4(r * normal, 0.)).xyz; gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `uniform vec3 tint; varying float vY; varying vec3 vN; varying vec3 vV;
      void main() { float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(tint, ${alpha.toFixed(3)} * f * f * pow(1. - vY, 1.4) * smoothstep(0., .04, vY)); ${OUT} }`,
  }));
  parts.forEach((g) => g.dispose());
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/** Overcast at night, thin enough for a moon. */
export function sky(time: U<number>, flash: U<number>, o: { low: number; high: number; moon: number; at: [number, number, number]; cloud: number }): Mesh {
  const mesh = new Mesh(new SphereGeometry(170, 32, 20), new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms: { time, flash, low: { value: new Color(o.low) }, high: { value: new Color(o.high) }, moon: { value: new Color(o.moon) }, cloud: { value: new Color(o.cloud) } },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform float time, flash; uniform vec3 low, high, moon, cloud; varying vec3 vD;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
      void main() {
        vec3 d = normalize(vD); vec2 q = d.xz / (max(d.y, 0.) + .22) * 1.6 + time * vec2(.012, .004);
        float c = n(q) * .5 + n(q * 2.1) * .27 + n(q * 4.3) * .15 + n(q * 8.7) * .08, m = dot(d, normalize(vec3(${o.at.join(', ')})));
        float thin = 1. - smoothstep(.42, .66, c), up = smoothstep(-.02, .5, d.y);
        vec3 col = mix(low, high, up) + cloud * smoothstep(.4, .75, c) * (.35 + .65 * up);
        col += moon * (smoothstep(.99945, .9997, m) * (.25 + .75 * thin) + pow(max(m, 0.), 220.) * .5 * (.4 + .6 * thin) + pow(max(m, 0.), 18.) * .1);
        gl_FragColor = vec4(col + flash * .5 * (.4 + c), 1.); ${OUT}
      }`,
  }));
  mesh.renderOrder = -5;
  mesh.frustumCulled = false;
  return mesh;
}

/** The print: corners fall away, and silver grain that changes at the speed of film. One quad over the picture. */
export function film(time: U<number>, renderer: WebGLRenderer, o: { corners: number; from: number; grain: number; tint?: number; still: boolean }): Mesh {
  const size = new Vector2(1, 1), mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: { time, size: { value: size }, tint: { value: new Color(o.tint ?? 0) } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `
      uniform float time; uniform vec2 size; uniform vec3 tint; varying vec2 vP;
      void main() {
        float r = length(vP * vec2(.78, .74)), v = smoothstep(${o.from.toFixed(2)}, 1.12, r) * ${o.corners.toFixed(2)};
        vec2 q = floor(gl_FragCoord.xy / max(1., size.y / 900.)) + ${o.still ? '0.' : 'floor(time * 14.) * vec2(17.3, 41.7)'};
        float g = fract(52.98 * fract(dot(q, vec2(.0671, .00584)) + fract(sin(dot(q, vec2(12.99, 78.23))) * 437.58))) - .5, k = abs(g) * ${o.grain.toFixed(3)};
        float a = v + k * (1. - v); gl_FragColor = vec4(mix(tint, vec3(1.), g > 0. ? k * (1. - v) / max(a, 1e-4) : 0.), a);
      }`,
  }));
  mesh.renderOrder = 999;
  mesh.frustumCulled = false;
  mesh.onBeforeRender = () => { renderer.getDrawingBufferSize(size); };
  return mesh;
}
