/**
 * A singularity and a missing square, in this world's own terms: light bent round nothing, and a shaft of dark glass.
 * The shaft goes on below the board as a beam of darkness. Nothing goes on below a singularity: it is only the sphere,
 * bending the grid round it (the owner's word).
 */
import { AdditiveBlending, Box3, BoxGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3, type Object3D } from 'three';
import { Q, SLAB } from '../../scene/layout';
import { GRAIN } from './haze';
import type { Layer } from './layers';

const HEIGHT = 0.4, RADIUS = 0.33;
/** How far on, by either axis, the way `d` from `vP` leaves a square of this half side. Straight along an axis counts as a hair to one side of it: nothing is divided by nothing. */
const FAR = (half: string): string => `(mix(vec2(-1.), vec2(1.), step(0., d.xz)) * ${half} - vP.xz) / (d.xz + mix(vec2(-1.), vec2(1.), step(0., d.xz)) * 1e-5)`;
/** Hands on where a point is, and the way the eye looks at it, both as the thing itself sees them. */
const EYE = `varying vec3 vP; varying vec3 vEye;
      void main() { vP = position; vEye = position - (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

/** How far below the board nothing is left of a beam; how much of the light it swallows in one unit, at the top; how far its edge has blurred by the end, as a share of half its width. */
const DEEP = 13, DARK = 1.6, BLUR = 0.6;

/**
 * What comes down from a missing square. Not a wall and not a leg: as wide as the square and sharp where it leaves the
 * board, then softer and thinner until it is gone. The eye's way through it is walked in eight steps.
 */
function beam(half: number): Mesh {
  const wide = half * (1 + BLUR), m = new Mesh(new BoxGeometry(2 * wide, DEEP, 2 * wide), new ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: EYE,
    fragmentShader: `varying vec3 vP; varying vec3 vEye;
      void main() {
        vec3 d = normalize(vEye);
        vec2 far = ${FAR(wide.toFixed(4))};
        float each = max(0., min(far.x, far.y)) / 8., dark = 0.;
        for (int i = 0; i < 8; i++) {
          vec3 q = vP + d * each * (float(i) + .5);
          float low = clamp(.5 - q.y / ${DEEP.toFixed(1)}, 0., 1.), soft = mix(.05, ${BLUR.toFixed(2)}, low);
          vec2 in_ = 1. - smoothstep(vec2(1. - soft), vec2(1. + soft), abs(q.xz) / ${half.toFixed(4)});
          dark += in_.x * in_.y * pow(1. - low, 1.6);
        }
        gl_FragColor = vec4(0., 0., 0., 1. - exp(-${DARK.toFixed(2)} * dark * each) + ${GRAIN});
      }`,
  }));
  m.position.y = -SLAB - DEEP / 2;
  m.renderOrder = -12;
  return m;
}

/** The lattice bends in towards it (lattice.ts); here are the dark itself and the ring of light held round it. A second pair wears a second ring. */
export function singularity(index: number): { root: Object3D; glow: Layer } {
  const g = new Group(), second = index > 1 ? 1 : 0;
  const dark = new Mesh(new SphereGeometry(RADIUS, 36, 20), new MeshBasicMaterial({ color: 0x010203 }));
  dark.position.y = HEIGHT;
  dark.castShadow = true;
  const light = (glsl: string, vertex: string) => new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { second: { value: second } },
    vertexShader: `varying vec2 vP; void main() { ${vertex} }`,
    fragmentShader: `uniform float second; varying vec2 vP; float ring(float r, float at, float w) { float a = fwidth(r); return 1. - smoothstep(w, w + a, abs(r - at)); }
      void main() { vec3 c = vec3(0.); float r = length(vP); ${glsl} gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
      }`,
  });
  // Always faces the eye; one side brighter, as light swung round a mass is.
  const halo = new Mesh(new PlaneGeometry(2.2, 2.2), light(`
    float R = ${RADIUS.toFixed(3)}, d = r - R * 1.05, swing = .62 + .38 * dot(vP / max(r, 1e-4), vec2(-.86, .5));
    if (d < -.02) discard;
    c = vec3(.80, .95, 1.) * (ring(r, R * 1.07, .011) + second * ring(r, R * 1.42, .006) * .7) * swing + vec3(.16, .62, .85) * (.5 * exp(-max(d, 0.) * 13.) + .1 * exp(-max(d, 0.) * 4.5)) * swing * smoothstep(1.1, .7, r);`,
  'vP = position.xy; vec4 at = modelViewMatrix * vec4(0., 0., 0., 1.); at.xyz += vec3(position.xy, .0); gl_Position = projectionMatrix * at;'));
  halo.position.y = HEIGHT;
  // On the glass: where it stands, readable from above and behind other pieces.
  const foot = new Mesh(new PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), light(`
    c = vec3(.45, .85, 1.) * (ring(r, .455, .009) + second * ring(r, .405, .006)) * .75;`,
  'vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);'));
  foot.position.y = 0.012;
  foot.renderOrder = -5;
  g.add(dark, halo, foot);
  return { root: g, glow: { root: halo, boxes: [new Box3().setFromCenterAndSize(new Vector3(), new Vector3().setScalar(2 * RADIUS))] } };
}

/** The slab cut right through. Looked into, never built: the view ray is followed down to the wall. */
export function shaft(): Object3D {
  const g = new Group(), half = 0.485 * Q, m = new Mesh(new PlaneGeometry(2 * half, 2 * half).rotateX(-Math.PI / 2), new ShaderMaterial({
    vertexShader: EYE,
    fragmentShader: `varying vec3 vP; varying vec3 vEye; const float R = ${half.toFixed(4)};
      float at(float d, float w) { return 1. - smoothstep(w, w + fwidth(d) * 1.3, abs(d)); }
      void main() {
        vec3 d = normalize(vEye); d.y = min(d.y, -.02);
        vec2 far = ${FAR('R')}; float t = min(far.x, far.y); vec3 q = vP + d * t;
        float along = far.x < far.y ? q.z : q.x, depth = -q.y, fade = exp(-depth * 1.15);
        // Four edges going down, and a frame of light at every level, each dimmer than the last.
        float corner = at(R - abs(along), .012), level = at((fract(depth / .87 + .5) - .5) * .87, .008) * step(.3, depth);
        vec3 c = vec3(.004, .010, .014) * fade + vec3(.10, .42, .54) * (corner * .8 + level * .55) * fade;
        vec2 b = R - abs(vP.xz); c = mix(vec3(.30, .70, .85), c, smoothstep(.010, .022, min(b.x, b.y)));
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  m.position.y = 0.01;
  m.renderOrder = -8;
  g.add(m, beam(half));
  return g;
}
