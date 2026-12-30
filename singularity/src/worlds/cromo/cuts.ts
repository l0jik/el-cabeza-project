/** What is missing from the stone: round bores rimmed in chrome, and square shafts. Their depth is only looked into, never built. */
import { DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, TorusGeometry, type Object3D } from 'three';
import { Q } from '../../scene/layout';

/** A flat plate that shows the inside of a pit: the view ray is followed down to the wall. */
const pit = (half: number, wall: string): Mesh => {
  const m = new Mesh(new PlaneGeometry(2 * half, 2 * half).rotateX(-Math.PI / 2), new ShaderMaterial({
    side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
    vertexShader: `varying vec3 vP; varying vec3 vEye;
      void main() { vP = position; vEye = position - (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec3 vP; varying vec3 vEye; const float R = ${half.toFixed(4)};
      void main() {
        vec3 d = normalize(vEye); d.y = min(d.y, -.02); vec3 c;
        ${wall}
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  m.position.y = 0.004;
  m.renderOrder = 1;
  return m;
};

/** A missing square: a shaft straight down through the monolith. */
export function shaft(): Object3D {
  return pit(0.485 * Q, `
    vec2 far = (sign(d.xz) * R - vP.xz) / (d.xz + sign(d.xz) * 1e-5); float t = min(far.x, far.y); vec3 q = vP + d * t;
    bool across = far.x < far.y;
    float side = across ? (d.x > 0. ? .55 : .30) : (d.z > 0. ? .20 : .85);
    float along = (across ? q.z : q.x) / R, depth = -q.y;
    float lip = 1. - smoothstep(.0, .035, depth), sheen = .75 + .25 * cos(along * 2.2 + side * 5.);
    c = vec3(.105, .11, .122) * side * sheen * exp(-depth * 1.9) + vec3(.55, .57, .62) * lip * (.35 + side);
    c *= smoothstep(1., .93, abs(along)) * .35 + .65;
    // A bright arris round the mouth, so the cut reads from any height.
    vec2 b = R - abs(vP.xz); c = mix(vec3(.62, .64, .69), c, smoothstep(.016, .03, min(b.x, b.y)));`);
}

/** A black hole: a bore with a polished rim, rings of light sinking into it. A second pair has a second rim. */
export function bore(index: number): Object3D {
  const g = new Group(), chrome = new MeshStandardMaterial({ color: 0xf2f3f5, metalness: 1, roughness: 0.1 }), second = index > 1;
  const mouth = pit(0.42, `
    float r = length(vP.xz); if (r > R) discard;
    float b = dot(vP.xz, d.xz), e = dot(d.xz, d.xz) + 1e-6, t = (-b + sqrt(max(0., b * b - e * (r * r - R * R)))) / e; vec3 q = vP + d * t;
    float a = atan(q.z, q.x), depth = -q.y, turn = .5 + .5 * cos(a * 2. + 1.1) , thread = abs(fract(depth * 3.2) - .5);
    c = vec3(.20, .21, .23) * (.12 + turn * turn) * exp(-depth * 1.5) * (.55 + .9 * smoothstep(.36, .5, thread));`);
  g.add(mouth);
  for (const radius of second ? [0.445, 0.5] : [0.455]) {
    const ring = new Mesh(new TorusGeometry(radius, second ? 0.02 : 0.034, 10, 64).rotateX(Math.PI / 2), chrome);
    ring.position.y = 0.012;
    ring.castShadow = true;
    g.add(ring);
  }
  return g;
}
