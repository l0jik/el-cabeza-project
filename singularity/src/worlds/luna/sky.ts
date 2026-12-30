/** Black sky: the stars, the Milky Way and the Earth, low over the hills straight ahead. It keeps to the view, so either player has the Earth before them. */
import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Group, Mesh, Points, Quaternion, ShaderMaterial, SphereGeometry, TextureLoader, Vector3, type PerspectiveCamera, type Texture,
} from 'three';
import { disposeTree, seeded } from '../../scene/kit';
import cloudsUrl from './assets/earth-clouds.jpg';
import dayUrl from './assets/earth-day.jpg';
import lightsUrl from './assets/earth-lights.jpg';
import roughUrl from './assets/earth-rough.jpg';
import galaxyUrl from './assets/milky-way.webp';

export const EARTH = new Vector3(Math.sin(-0.27) * Math.cos(0.105), Math.sin(0.105), -Math.cos(0.27) * Math.cos(0.105)).normalize();
/** Where the Earth's own daylight comes from. */
const DAY = new Vector3(0.85, 0.32, -0.12).normalize(), FAR = 300, SIZE = (4.1 * Math.PI) / 180;
const WAY = 'varying vec3 vW; varying vec2 vUv; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }';

export async function createSky(ground: Texture, sunlight: Vector3, count: number, ratio: number): Promise<{ root: Group; follow(camera: PerspectiveCamera, theta: number): void; dim: { value: number }; dispose(): void }> {
  const loader = new TextureLoader(), root = new Group(), dim = { value: 1 };
  const [galaxy, day, clouds, lights, rough] = (await Promise.all([galaxyUrl, dayUrl, cloudsUrl, lightsUrl, roughUrl].map((u) => loader.loadAsync(u)))) as [Texture, Texture, Texture, Texture, Texture];

  const dome = new Mesh(new SphereGeometry(FAR + 20, 40, 24), new ShaderMaterial({
    side: BackSide, depthWrite: false, depthTest: false, uniforms: { galaxy: { value: galaxy }, ground: { value: ground }, light: { value: sunlight }, dim },
    vertexShader: `varying vec3 vD; varying vec3 vW; void main() { vD = position; vW = mat3(modelMatrix) * position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform sampler2D galaxy; uniform sampler2D ground; uniform vec3 light; uniform float dim; varying vec3 vD; varying vec3 vW;
      void main() {
        vec3 d = normalize(vD);
        // The band lies tipped across the sky, its bright heart up to the right of the Earth.
        vec3 pole = normalize(vec3(.55, .62, .56)), a = normalize(cross(pole, vec3(0., 1., 0.))), b = cross(pole, a);
        float h = asin(dot(d, pole)), l = atan(dot(d, b), dot(d, a));
        vec2 uv = vec2(l / 6.28318 + .5, .5 + h / 1.25);
        vec3 c = abs(uv.y - .5) < .5 ? textureGrad(galaxy, uv, dFdx(vD.xy) * .002, dFdy(vD.xy) * .002).rgb : vec3(0.);
        c = c * c * 1.25;
        // Past the ground's last edge the plain runs on, to a horizon as sharp as everything here.
        vec3 w = normalize(vW); float far = w.y + .012, e = fwidth(w.y) + 1e-5, t = (cameraPosition.y + 1.5) / max(-w.y, .004);
        vec2 p = cameraPosition.xz + w.xz * t; vec3 g = texture2D(ground, p * .031).rgb, k = texture2D(ground, vec2(-p.y, p.x) * .0071 + .4).rgb;
        vec2 slope = ((g.rg - .502) * vec2(1., -1.) * .9 + vec2(k.g - .502, k.r - .502) * 1.8);
        float lit = max(dot(normalize(vec3(slope.x, 1., slope.y)), light), 0.) / light.y;
        vec3 plain = vec3(.375, .365, .348) * (.35 + .65 * lit) * (1. + (k.b - .5) * 1.6 + (g.b - .5) * .8) * dim;
        gl_FragColor = vec4(mix(c, plain, smoothstep(e, -e, far)), 1.);
      }`,
  }));
  dome.renderOrder = -30;

  const random = seeded(3141), at = new Float32Array(count * 3), tint = new Float32Array(count * 3), size = new Float32Array(count);
  const colours = [[1, 1, 1], [1, 1, 1], [0.87, 0.91, 1], [0.8, 0.86, 1], [1, 0.94, 0.85], [1, 0.84, 0.66], [1, 0.77, 0.63]] as const;
  for (let i = 0; i < count; i++) {
    const y = -0.02 + random() * 1.02, r = Math.sqrt(Math.max(0, 1 - y * y)), a = random() * 6.283, k = random();
    size[i] = k < 0.04 ? 3.2 : k < 0.25 ? 2.3 : 1.7;
    const c = colours[Math.floor(random() * colours.length)]!, b = 0.35 + 0.65 * random() ** 1.6;
    at.set([Math.cos(a) * r * FAR, y * FAR, Math.sin(a) * r * FAR], i * 3); tint.set(c.map((v) => v * b), i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('tint', new BufferAttribute(tint, 3)); g.setAttribute('size', new BufferAttribute(size, 1));
  const stars = new Points(g, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { ratio: { value: ratio } },
    vertexShader: 'attribute vec3 tint; attribute float size; uniform float ratio; varying vec3 vTint; void main() { vTint = tint; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = size * ratio + .4; }',
    fragmentShader: 'varying vec3 vTint; void main() { float r = length(gl_PointCoord - .5); gl_FragColor = vec4(vTint * smoothstep(.5, .15, r), 1.); }',
  }));
  stars.renderOrder = -29;

  const radius = FAR * Math.tan(SIZE), sun = { value: DAY.clone() }, earth = new Group();
  const ball = new Mesh(new SphereGeometry(radius, 80, 40), new ShaderMaterial({
    depthWrite: false, uniforms: { day: { value: day }, lights: { value: lights }, clouds: { value: clouds }, rough: { value: rough }, sun },
    vertexShader: WAY.replace('varying vec2 vUv;', 'varying vec2 vUv; varying vec3 vN;').replace('vUv = uv;', 'vUv = uv; vN = normalize(mat3(modelMatrix) * normal);'),
    fragmentShader: `uniform sampler2D day; uniform sampler2D lights; uniform sampler2D clouds; uniform sampler2D rough; uniform vec3 sun; varying vec3 vW; varying vec2 vUv; varying vec3 vN;
      void main() {
        vec3 n = normalize(vN), v = -normalize(vW); float ndl = dot(n, sun), lit = smoothstep(-.06, .2, ndl);
        vec3 land = texture2D(day, vUv).rgb; land *= land;
        float cloud = texture2D(clouds, vUv).r, shade = texture2D(clouds, vUv + vec2(-.004, .003)).r;
        vec3 surface = mix(land * (1. - .35 * shade), vec3(.92, .94, .97), cloud * .92);
        float nh = max(dot(n, normalize(sun + v)), 0.), glint = (pow(nh, 260.) * .9 + pow(nh, 22.) * .07) * (1. - texture2D(rough, vUv).r) * (1. - cloud);
        float town = texture2D(lights, vUv).r; vec3 night = vec3(1., .7, .36) * town * town * (1. - lit) * (1. - cloud * .85) * 1.3;
        float rim = pow(1. - max(dot(n, v), 0.), 2.4);
        vec3 c = surface * (max(ndl, 0.) * 1.35 + .010) + vec3(1., .93, .8) * glint * lit + night + vec3(.18, .42, 1.) * rim * .65 * smoothstep(-.2, .4, ndl);
        gl_FragColor = vec4(sqrt(max(c, 0.)), 1.);
      }`,
  }));
  const air = new Mesh(new SphereGeometry(radius * 1.07, 64, 32), new ShaderMaterial({
    side: BackSide, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { sun },
    vertexShader: WAY.replace('varying vec2 vUv;', 'varying vec2 vUv; varying vec3 vN;').replace('vUv = uv;', 'vUv = uv; vN = normalize(mat3(modelMatrix) * normal);'),
    // The far side of a slightly larger shell: brightest where it meets the globe, gone at its own rim.
    fragmentShader: 'uniform vec3 sun; varying vec3 vW; varying vec2 vUv; varying vec3 vN; void main() { vec3 n = normalize(vN); float d = dot(n, normalize(vW)), k = pow(clamp(d / .36, 0., 1.), 2.6); gl_FragColor = vec4(vec3(.36, .66, 1.) * k * smoothstep(-.35, .5, dot(n, sun)) * .85, 1.); }',
  }));
  ball.renderOrder = -27; air.renderOrder = -28;
  // The Atlantic towards us, the axis tipped.
  earth.quaternion.setFromAxisAngle(EARTH.clone().negate(), 0.41).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -0.91 + Math.atan2(-EARTH.x, -EARTH.z) - 0.31));
  earth.position.copy(EARTH).multiplyScalar(FAR);
  earth.add(air, ball);
  root.add(dome, stars, earth);
  root.traverse((o) => { o.frustumCulled = false; });
  earth.children.forEach((o) => { o.frustumCulled = true; });
  const home = DAY.clone(), axis = new Vector3(0, 1, 0);
  return {
    root, dim,
    follow(camera, theta) {
      root.position.copy(camera.position);
      root.rotation.y = theta;
      sun.value.copy(home).applyAxisAngle(axis, theta);
    },
    dispose() { disposeTree(root); for (const t of [galaxy, day, clouds, lights, rough]) t.dispose(); },
  };
}
