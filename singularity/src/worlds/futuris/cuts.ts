/** A singularity and a missing square, in this world's own terms: light bent round nothing, and a shaft of dark glass. */
import { AdditiveBlending, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, type Object3D } from 'three';
import { Q } from '../../scene/layout';

const HEIGHT = 0.4, RADIUS = 0.33;

/** The lattice bends in towards it (lattice.ts); here are the dark itself and the ring of light held round it. A second pair wears a second ring. */
export function singularity(index: number): Object3D {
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
  halo.renderOrder = 0.4;
  // On the glass: where it stands, readable from above and behind other pieces.
  const foot = new Mesh(new PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), light(`
    c = vec3(.45, .85, 1.) * (ring(r, .455, .009) + second * ring(r, .405, .006)) * .75;`,
  'vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);'));
  foot.position.y = 0.012;
  foot.renderOrder = -5;
  g.add(dark, halo, foot);
  return g;
}

/** The slab cut right through. Looked into, never built: the view ray is followed down to the wall. */
export function shaft(): Object3D {
  const half = 0.485 * Q, m = new Mesh(new PlaneGeometry(2 * half, 2 * half).rotateX(-Math.PI / 2), new ShaderMaterial({
    vertexShader: `varying vec3 vP; varying vec3 vEye;
      void main() { vP = position; vEye = position - (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec3 vP; varying vec3 vEye; const float R = ${half.toFixed(4)};
      float at(float d, float w) { return 1. - smoothstep(w, w + fwidth(d) * 1.3, abs(d)); }
      void main() {
        vec3 d = normalize(vEye); d.y = min(d.y, -.02);
        vec2 far = (sign(d.xz) * R - vP.xz) / (d.xz + sign(d.xz) * 1e-5); float t = min(far.x, far.y); vec3 q = vP + d * t;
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
  return m;
}
