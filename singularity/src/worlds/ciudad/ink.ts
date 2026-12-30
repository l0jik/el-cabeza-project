/**
 * Drawn lines. Every line has a width on the sheet but is never thinner than a hair on the screen, where it grows
 * fainter instead, so a drawing of thousands of lines stays crisp near and calm far away. One instanced quad for all.
 */
import { Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, Mesh, ShaderMaterial, Sphere, Vector2, Vector3, type ColorRepresentation, type IUniform } from 'three';

type P = readonly [x: number, y: number, z: number];

export interface Sheet { screen: IUniform<Vector2>; paper: IUniform<Color>; haze: IUniform<Vector2>; focus: IUniform<Vector3> }
export const sheet = (paper: ColorRepresentation): Sheet => ({
  screen: { value: new Vector2(1, 1) }, paper: { value: new Color(paper) }, haze: { value: new Vector2(24, 90) }, focus: { value: new Vector3() },
});

/** How much a block (middle x, z; height; half its breadth) stands in the way between the eye and the board: 1 out of the way .. 0. */
export const ASIDE = /* glsl */ `
  float aside(vec4 block, vec3 eye, vec3 focus) {
    if (block.z <= 0.) return 1.;
    vec2 to = eye.xz - focus.xz, at = block.xy - focus.xz; float run = max(length(to), .01), along = dot(at, to) / run;
    float off = abs(at.x * to.y - at.y * to.x) / run, sight = eye.y * clamp((along - block.w - 5.) / max(run - 5., .1), 0., 1.);
    float before = smoothstep(0., 2., along) * smoothstep(run + 3. + block.w, run + block.w, along), wide = 1. - smoothstep(5.6, 7.6, off - block.w);
    return 1. - before * wide * smoothstep(.55, .95, block.z / max(sight, .05));
  }`;

export class Ink {
  #a: number[] = []; #b: number[] = []; #look: number[] = []; #block: number[] = [];
  readonly #paints = new Map<ColorRepresentation, Color>();
  color: ColorRepresentation = '#eef6ff';
  alpha = 0.92;
  width = 0.014;
  /** The block that what follows belongs to. */
  block: readonly [number, number, number, number] = [0, 0, 0, 0];

  get count(): number { return this.#a.length / 3; }

  line(a: P, b: P, width = this.width, alpha = this.alpha): void {
    let c = this.#paints.get(this.color);
    if (!c) this.#paints.set(this.color, (c = new Color(this.color)));
    this.#a.push(...a); this.#b.push(...b, width); this.#look.push(c.r, c.g, c.b, alpha); this.#block.push(...this.block);
  }
  path(points: readonly P[], width?: number, alpha?: number): void { for (let i = 1; i < points.length; i++) this.line(points[i - 1]!, points[i]!, width, alpha); }
  /** Dashes of `on` with gaps of `off`, evenly fitted. */
  dashed(a: P, b: P, on: number, off: number, width?: number, alpha?: number): void {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.round((len + off) / (on + off))), s = (len + off) / n, k = on / (on + off);
    const at = (d: number): P => { const t = d / len; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
    for (let i = 0; i < n; i++) this.line(at(i * s), at(i * s + s * k), width, alpha);
  }
  rect(x0: number, z0: number, x1: number, z1: number, y: number, width?: number, alpha?: number): void { this.path([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [x0, y, z0]], width, alpha); }
  ellipse(x: number, y: number, z: number, rx: number, rz: number, n = 48, width?: number, alpha?: number, dash = false): void {
    const p = (i: number): P => { const a = (i / n) * 2 * Math.PI; return [x + Math.cos(a) * rx, y, z + Math.sin(a) * rz]; };
    for (let i = 0; i < n; i += dash ? 2 : 1) this.line(p(i), p(i + 1), width, alpha);
  }

  mesh(material: ShaderMaterial): Mesh<InstancedBufferGeometry, ShaderMaterial> {
    const m = new Mesh(this.geometry(), material);
    m.frustumCulled = false;
    m.renderOrder = 2;
    return m;
  }
  geometry(): InstancedBufferGeometry {
    const g = new InstancedBufferGeometry(), put = (name: string, list: number[], n: number) => g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(list), n).setUsage(DynamicDrawUsage));
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    put('from', this.#a, 3); put('to', this.#b, 4); put('look', this.#look, 4); put('block', this.#block, 4);
    g.instanceCount = this.count;
    g.boundingSphere = new Sphere(new Vector3(), 1e3);
    return g;
  }
}

export function inkMaterial(s: Sheet, depthTest = true): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, depthTest, toneMapped: false, uniforms: { ...s },
    vertexShader: `
      attribute vec3 from; attribute vec4 to, look, block; uniform vec2 screen; uniform vec3 focus;
      varying vec4 vLook; varying float vFar; varying vec2 vEdge;
      ${ASIDE}
      void main() {
        vec4 a = modelViewMatrix * vec4(from, 1.), b = modelViewMatrix * vec4(to.xyz, 1.);
        // A line that runs past the eye is cut just in front of it.
        const float near = -.55;
        if (a.z > near && b.z > near) { gl_Position = vec4(2., 2., 2., 1.); return; }
        if (a.z > near) a = mix(b, a, (near - b.z) / (a.z - b.z)); else if (b.z > near) b = mix(a, b, (near - a.z) / (b.z - a.z));
        vec4 p = projectionMatrix * a, q = projectionMatrix * b, at = mix(p, q, position.x);
        vec2 way = (q.xy / q.w - p.xy / p.w) * screen; float len = length(way); way = len > 1e-4 ? way / len : vec2(1., 0.);
        float wide = to.w * projectionMatrix[1][1] * screen.y * .5 / at.w, drawn = max(wide, 1.15), half_ = drawn * .5 + .75;
        at.xy += (vec2(-way.y, way.x) * position.y + way * (position.x * 2. - 1.) * .25) * half_ * 2. / screen * at.w;
        at.z -= .00022 * at.w + .0006;
        vLook = look; vLook.a *= clamp(wide / drawn, .3, 1.) * mix(.32, 1., aside(block, cameraPosition, focus));
        vFar = at.w; vEdge = vec2(position.y * half_, drawn * .5);
        gl_Position = at;
      }`,
    fragmentShader: `
      uniform vec3 paper; uniform vec2 haze; varying vec4 vLook; varying float vFar; varying vec2 vEdge;
      void main() {
        float a = vLook.a * clamp(vEdge.y + .5 - abs(vEdge.x), 0., 1.) * (1. - smoothstep(haze.x, haze.y, vFar));
        if (a < .004) discard;
        gl_FragColor = vec4(vLook.rgb, a);
        #include <colorspace_fragment>
      }`,
  });
}
