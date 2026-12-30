/** The dark studio: a few soft boxes, placed for what each face of a block shows of them. */
import { AdditiveBlending, BackSide, BoxGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, type Texture, type WebGLRenderer } from 'three';
import { disposeTree, pictureOf, painted, pixels } from '../../scene/kit';

/** Bearing (0 = the viewer's side, 90 = right) and height in degrees, size at distance 10, level, and how far up the panel it is brightest. */
type Box = readonly [bearing: number, height: number, w: number, h: number, level: number, peak: number, tint?: number];

const BOXES: readonly Box[] = [
  // Behind and above: what every top, and the stone itself, reflects. It falls off downward, so the sheen runs out towards the far edge.
  [180, 58, 17, 9, 1.55, 0.7],
  [176, 20, 22, 0.7, 0.5, 0.5],
  // Overhead, for the view from above: a long box off centre, so tops shade across.
  [150, 84, 5, 13, 1.15, 0.3],
  // Low in front: what the block's own walls show, fading down them.
  [-14, -20, 9, 5, 0.5, 0.9],
  // The viewer's side: seen by the front faces by way of the polished stone.
  [-24, 42, 5, 11, 3.6, 0.6],
  [34, 30, 1.6, 12, 4.4, 0.5],
  // Tall strips at the sides, for the edges and the turned faces.
  [-82, 26, 3, 11, 3.2, 0.7],
  [78, 34, 7, 9, 2.1, 0.8, 0xfff3e2],
  [-128, 12, 1, 9, 2.4, 0.5],
  [122, 14, 1.2, 9, 2.6, 0.5],
];

/** Soft boxes with a gradient, as a real one has: flat white panels make metal look like plastic. */
export function softboxes(renderer: WebGLRenderer): Texture {
  const scene = new Scene();
  const walls = [0x16171a, 0x16171a, 0x303338, 0x08090a, 0x121316, 0x1b1c20].map((color) => new MeshBasicMaterial({ color, side: BackSide }));
  scene.add(new Mesh(new BoxGeometry(24, 24, 24), walls));
  for (const [bearing, height, w, h, level, peak, tint = 0xffffff] of BOXES) {
    const m = new Mesh(new PlaneGeometry(w, h), new ShaderMaterial({
      side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { tint: { value: new Color(tint).multiplyScalar(level) }, peak: { value: peak } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform vec3 tint; uniform float peak; varying vec2 vUv;
        void main() {
          vec2 e = smoothstep(vec2(0.), vec2(.09, .12), min(vUv, 1. - vUv));
          float y = vUv.y < peak ? vUv.y / peak : (1. - vUv.y) / (1. - peak);
          gl_FragColor = vec4(tint * e.x * e.y * mix(.1, 1., y * y * (3. - 2. * y)), 1.);
        }`,
    }));
    const a = (bearing * Math.PI) / 180, e = (height * Math.PI) / 180;
    m.position.set(Math.sin(a) * Math.cos(e) * 10, Math.sin(e) * 10, Math.cos(a) * Math.cos(e) * 10);
    m.lookAt(0, 0, 0);
    scene.add(m);
  }
  const gen = new PMREMGenerator(renderer), target = gen.fromScene(scene, 0.012, 0.1, 50);
  gen.dispose();
  disposeTree(scene);
  return pictureOf(target);
}

/** A grey paper backdrop, lit from behind the block so that its dark walls stand out against it; a little grain keeps the gradient from banding. */
export const backdrop = (random: () => number): Texture =>
  painted(640, 400, (g, w, h) => pixels(g, w, h, (x, y) => {
    const d = Math.min(1, Math.hypot((x / w - 0.5) * 1.15, (y / h - 0.52) * 0.95) / 0.8), k = (1 - d * d * (3 - 2 * d)) * 54 + 46, n = random() - 0.5;
    return [k * 0.95 + n, k * 0.98 + n, k * 1.07 + n];
  }));
