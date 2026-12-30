/** What in the room can be touched: lamps, papers, television, stereo, book. And the camera's visits to them. */
import { BoxGeometry, CanvasTexture, Group, Mesh, PlaneGeometry, ShaderMaterial, SRGBColorSpace, Vector3, type Ray } from 'three';
import type { Pose, Rig } from '../../scene/rig';
import type { RoomObject } from '../../scene/world';
import { smoothed } from './build';
import { FLOOR, LAMPS, RZ, SWAGS, type Block } from './light';
import { glows, type Mood } from './surfaces';

/** Where a ray enters a box, or Infinity. */
export function enters({ origin: o, direction: d }: Ray, b: Block): number {
  let near = 0, far = Infinity;
  for (let k = 0; k < 3; k++) {
    const p = k === 0 ? o.x : k === 1 ? o.y : o.z, v = (k === 0 ? d.x : k === 1 ? d.y : d.z) || 1e-9, a = (b[k]! - p) / v, c = (b[k + 3]! - p) / v;
    near = Math.max(near, Math.min(a, c)); far = Math.min(far, Math.max(a, c));
  }
  return near <= far ? near : Infinity;
}
const round = ({ x, y, z }: Vector3, w: number, h = w): Block => [x - w, y - h, z - w, x + w, y + h, z + w];

export interface Thing { box: Block; side: string; object: RoomObject }

// ------------------------------------------------------------------- visits

/** Takes the camera to a thing and brings it back to exactly where it was. */
export class Visits {
  /** What is being looked at. */
  at: string | null = null;
  #home: { pose: Pose; room: boolean; touched: boolean } | null = null;
  #there: Pose = { theta: 0, phi: 0, radius: 0, x: 0, y: 0, z: 0 };
  constructor(readonly rig: Rig, readonly reach: number) {}

  go(id: string, thing: Vector3, eye: Vector3): void {
    const { rig } = this, dx = thing.x - eye.x, dy = thing.y - eye.y, dz = thing.z - eye.z, d = Math.hypot(dx, dy, dz);
    // The aim may not leave the middle of the room, but any point on the line of sight gives the same picture.
    let k = 1;
    while (k > 0.2 && Math.hypot(eye.x + dx * k, eye.z + dz * k) > this.reach) k -= 0.02;
    const theta = Math.atan2(-dx, -dz), s = Math.sin(theta), c = Math.cos(theta), x = eye.x + dx * k, z = eye.z + dz * k;
    this.#home ??= { pose: { ...rig.goal }, room: rig.roomView, touched: rig.touched };
    this.at = id;
    rig.roomView = false;
    rig.go({ theta, phi: Math.acos(-dy / d), radius: d * k, x: x * c - z * s, y: eye.y + dy * k, z: x * s + z * c }, 'glide');
    // Not to be framed again until the board is back.
    rig.touched = true;
    Object.assign(this.#there, rig.goal);
  }

  leave(): void {
    const { rig } = this, home = this.#home;
    if (home) { rig.roomView = home.room; rig.touched = home.touched; rig.go(home.pose, 'glide'); }
    this.at = this.#home = null;
  }

  /** Any other way of moving the camera ends the visit where it stands. */
  check(): void {
    const { goal } = this.rig, t = this.#there;
    if (this.at && Math.abs(goal.theta - t.theta) + Math.abs(goal.phi - t.phi) + Math.abs(goal.x - t.x) + Math.abs(goal.y - t.y) + Math.abs(goal.z - t.z) + Math.abs(goal.radius - t.radius) > 0.02) this.at = this.#home = null;
  }

  /** How far back a thing this wide and high must be seen from. */
  back(wide: number, high: number): number {
    // The lens is widened for the part of the screen that bars cover, so what is left is always 42 degrees high.
    const { fov, aspect } = this.rig.camera;
    return Math.max(high / 2 / Math.tan((21 * Math.PI) / 180), wide / 2 / (Math.tan((fov * Math.PI) / 360) * aspect));
  }
}

// --------------------------------------------------------------- television

const TV = { x: -35.5, y: FLOOR + 15, z: RZ - 14, panel: -51.75 } as const;
const stills = import.meta.glob<string>('../../ui/thumbs/*.webp', { query: '?url', import: 'default' });
const CHANNELS = Object.keys(stills).sort().filter((k) => !k.endsWith('/den.webp'));

/** The set comes on as they did: a line, a raster, snow, then the test card. Its picture changes channel when it is touched. */
export class Television {
  readonly root = new Group();
  on = false;
  #screen: Mesh<PlaneGeometry, ShaderMaterial>;
  #halo: Mesh;
  #canvas = document.createElement('canvas');
  #picture: CanvasTexture;
  #channel = -1;
  #turns = 0;
  /** Seconds since it was switched, and since the channel was changed. */
  #age = 9; #blip = 9;

  constructor(mood: Mood, readonly still: boolean, readonly wake: () => void) {
    this.#canvas.width = 480; this.#canvas.height = 356;
    this.#picture = new CanvasTexture(this.#canvas);
    this.#picture.colorSpace = SRGBColorSpace;
    const g = new PlaneGeometry(17.8, 13.2, 20, 16), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, 1.3 * (1 - (p.getX(i) / 8.9) ** 2) * (1 - (p.getY(i) / 6.6) ** 2));
    this.#screen = new Mesh(smoothed(g) as PlaneGeometry, new ShaderMaterial({
      uniforms: { picture: { value: this.#picture }, raster: { value: 0 }, snow: { value: 0 }, dot_: { value: 0 }, tick: { value: 0 }, dim: mood.dim },
      vertexShader: `varying vec2 vUv; varying vec3 vN, vV; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform sampler2D picture; uniform float raster, snow, dot_, tick, dim; varying vec2 vUv; varying vec3 vN, vV;
        float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        void main() {
          vec2 q = vUv - .5; float wide = clamp(raster * 3., .004, 1.), high = clamp(raster * 1.6 - .6, .006, 1.);
          float lit = smoothstep(.505, .49, abs(q.x) / wide) * smoothstep(.505, .49, abs(q.y) / high) * step(.001, raster);
          vec2 at = q / vec2(wide, high) + .5;
          vec3 c = texture2D(picture, at).rgb, noise = vec3(hash(floor(vUv * vec2(170., 128.)) + tick * 17.)) * vec3(.62, .68, .78);
          c = mix(c, noise, snow) * mix(3., 1., high);
          float line = fwidth(vUv.y) * 130.;
          c *= 1. - .3 * (1. - smoothstep(.25, .6, line)) * (.5 + .5 * sin(vUv.y * 817.));
          c = c * lit * (1. - 1.1 * dot(q, q)) * .8 + vec3(.9, .95, 1.) * dot_ * exp(-dot(q, q) * 900.);
          // The room in the glass.
          vec3 n = normalize(vN), v = normalize(vV); float rim = pow(1. - max(dot(n, v), 0.), 4.);
          c += vec3(.012, .016, .013) + vec3(.35, .2, .1) * (.05 + rim) * smoothstep(-.1, .7, reflect(-v, n).y) * .5;
          gl_FragColor = vec4(c * mix(.5, 1., dim), 1.);
          #include <colorspace_fragment>
        }`,
    }));
    this.#screen.rotation.y = Math.PI;
    this.#screen.position.set(TV.x, TV.y, TV.z + 0.04);
    this.#halo = glows([{ at: new Vector3(TV.x, TV.y, TV.z - 3), size: 44, color: 0x86aef0, level: 0.06 }, { at: new Vector3(TV.panel - 2.4, TV.y - 4.4, TV.z - 0.6), size: 1.6, color: 0xff3a1c, level: 1.4 }], mood);
    this.#screen.visible = this.#halo.visible = false;
    this.root.add(this.#screen, this.#halo);
  }

  turn(on: boolean): void {
    if (this.on === on) return;
    this.on = on;
    this.#age = 0;
    if (on) { this.#channel = -1; this.#card(); }
    this.wake();
  }

  next(): void {
    if (!this.on) { this.turn(true); return; }
    const turn = ++this.#turns, i = (this.#channel = (this.#channel + 1) % CHANNELS.length);
    this.#blip = 0;
    this.wake();
    void stills[CHANNELS[i]!]!().then(async (url) => {
      const img = new Image();
      img.src = url;
      await img.decode();
      if (turn !== this.#turns) return;
      const g = this.#canvas.getContext('2d')!, { width: w, height: h } = this.#canvas, k = Math.max(w / img.width, h / img.height);
      g.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
      g.font = '700 30px "Courier New", monospace'; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillText(String(i + 2).padStart(2, '0'), w - 34, 54); g.fillStyle = '#b8f0a8'; g.fillText(String(i + 2).padStart(2, '0'), w - 36, 52);
      this.#picture.needsUpdate = true;
      this.wake();
    }).catch(() => {});
  }

  /** The test card. */
  #card(): void {
    const g = this.#canvas.getContext('2d')!, { width: w, height: h } = this.#canvas, bars = ['#c9c5b4', '#c2b43a', '#3ea9a2', '#4b9a45', '#a8519a', '#b0402c', '#34508f'];
    bars.forEach((c, i) => { g.fillStyle = c; g.fillRect((i * w) / 7, 0, w / 7 + 1, h * 0.7); });
    ['#1d2a4a', '#efe8d6', '#3a2350', '#15130f', '#2e2b26', '#15130f'].forEach((c, i) => { g.fillStyle = c; g.fillRect((i * w) / 6, h * 0.7, w / 6 + 1, h * 0.3); });
    g.strokeStyle = 'rgba(245,240,224,.9)'; g.lineWidth = 3;
    g.beginPath(); g.arc(w / 2, h / 2, h * 0.43, 0, 7); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    g.fillStyle = '#12100d'; g.fillRect(w * 0.23, h * 0.39, w * 0.54, h * 0.22); g.lineWidth = 2; g.strokeRect(w * 0.23, h * 0.39, w * 0.54, h * 0.22);
    g.fillStyle = '#f3ecd8'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 38px "Fraunces Variable", Georgia, serif'; g.fillText('EL CABEZA', w / 2, h * 0.47);
    g.font = '700 17px "Courier New", monospace'; g.fillText('CANAL 99 · TEST', w / 2, h * 0.557);
    this.#picture.needsUpdate = true;
  }

  /** True while its picture is still changing. */
  update(dt: number): boolean {
    if (this.#age > 3 && this.#blip > 0.4) return false;
    const u = this.#screen.material.uniforms, before = this.#age;
    this.#age += dt; this.#blip += dt;
    const t = this.still ? 9 : this.#age;
    if (this.on) {
      u['raster']!.value = Math.min(1, t / 0.9); u['dot_']!.value = 0;
      u['snow']!.value = Math.max(t < 1.5 ? 1 : Math.max(0, 1 - (t - 1.5) / 0.7), this.still ? 0 : this.#blip < 0.32 ? 1 : 0);
    } else { u['raster']!.value = Math.max(0, 1 - t / 0.3); u['dot_']!.value = t < 0.25 ? 0 : Math.max(0, 1 - (t - 0.25) / 1.3); u['snow']!.value = 0; }
    if (Math.floor(before * 24) !== Math.floor(this.#age * 24)) u['tick']!.value = Math.floor(this.#age * 24) % 97;
    this.#screen.visible = this.on || t < 1.6;
    this.#halo.visible = this.on;
    return this.#age <= 3 || this.#blip <= 0.4;
  }

  dispose(): void { this.#picture.dispose(); this.#screen.geometry.dispose(); this.#screen.material.dispose(); this.#halo.geometry.dispose(); (this.#halo.material as ShaderMaterial).dispose(); }
}

// ------------------------------------------------------------------- stereo

const DECK = { top: FLOOR + 16, z: RZ - 7 } as const;

/** Under a smoked lid, a record: while somebody stands over it the lid is up, the arm is down and it turns. */
export class Stereo {
  readonly lid: Mesh<BoxGeometry, ShaderMaterial>;
  #open = 0;
  constructor(mood: Mood, readonly platter: Mesh, readonly arm: Mesh, readonly still: boolean) {
    hinge(platter, 13.8, 0, DECK.z);
    hinge(arm, 19.8, DECK.top + 0.6, DECK.z + 2.4);
    arm.rotation.y = 0.1;
    const lamp = LAMPS[4]!.at;
    this.lid = new Mesh(new BoxGeometry(15.8, 1.7, 7.1).translate(0, 0.85, -3.55), new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { dim: mood.dim },
      vertexShader: 'varying vec3 vN, vV, vP; void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.); vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float dim; varying vec3 vN, vV, vP;
        void main() {
          vec3 n = normalize(vN), v = normalize(vV), r = reflect(-v, n); float rim = pow(1. - abs(dot(n, v)), 4.);
          // Its moulded edges catch the lamp beside it.
          vec3 e = abs(vP - vec3(0., .85, -3.55)) / vec3(7.9, .85, 3.55); float edge = smoothstep(.93, 1., max(min(e.x, e.y), max(min(e.y, e.z), min(e.x, e.z))));
          float shine = pow(max(dot(r, normalize(vec3(${lamp.x.toFixed(1)}, 12., -1.) - vec3(16., 0., 0.))), 0.), 40.);
          vec3 c = vec3(.05, .03, .02) + vec3(.55, .34, .18) * (.6 * rim + .5 * edge) + vec3(1., .75, .45) * shine * .6;
          gl_FragColor = vec4(c * dim, clamp(.36 + .4 * rim + .3 * edge + shine * .5, 0., .92));
          #include <colorspace_fragment>
        }`,
    }));
    this.lid.position.set(16, DECK.top + 0.02, DECK.z + 3.6);
    this.lid.renderOrder = 2;
  }

  /** True while it moves. */
  update(dt: number, visited: boolean): boolean {
    const goal = visited ? 1 : 0;
    if (this.#open === goal && !(visited && !this.still)) return false;
    this.#open = Math.abs(goal - this.#open) < 0.003 || this.still ? goal : this.#open + (goal - this.#open) * (1 - Math.exp(-3 * dt));
    const o = this.#open;
    this.lid.rotation.x = 1.15 * o;
    this.arm.rotation.y = 0.1 + 0.68 * Math.max(0, o * 2 - 1);
    if (!this.still) this.platter.rotation.y -= dt * 3.4907 * o;
    return this.#open !== goal || (visited && !this.still);
  }
  dispose(): void { this.lid.geometry.dispose(); this.lid.material.dispose(); }
}

/** Lets a mesh whose shape lies where it stands in the room turn about a point of its own. */
export function hinge(m: Mesh, x: number, y: number, z: number): void { m.geometry.translate(-x, -y, -z); m.position.set(x, y, z); }

// -------------------------------------------------------- what can be touched

const BOOK = new Vector3(58.52, FLOOR + 11.7, -46.34), BOOK_TURN = -0.23;

export interface Acts { visits: Visits; television: Television }

/** Everything that stays where it is; the papers on the table are asked for apart, since they move with it. */
export function things({ visits, television }: Acts): Thing[] {
  const v = new Vector3(), eye = new Vector3(), low = (at: Vector3, w: number, h: number, side: string): Thing => ({ box: round(at, w, h), side, object: { id: 'lamps', label: 'Lights low', act: 'focus' } });
  const seeTv = () => { television.turn(true); visits.go('television', v.set(-40, FLOOR + 12.5, TV.z), eye.set(-40, FLOOR + 17, TV.z - visits.back(44, 30))); };
  const seeStereo = () => { const back = Math.min(84, visits.back(38, 24)); visits.go('stereo', v.set(18, FLOOR + 12, DECK.z), eye.set(18, FLOOR + 14 + back * 0.36, DECK.z - back)); };
  const seeBook = () => { const h = visits.back(4.6, 5.8); visits.go('book', v.copy(BOOK), eye.set(BOOK.x + Math.sin(BOOK_TURN) * h * 0.12, BOOK.y + h, BOOK.z + Math.cos(BOOK_TURN) * h * 0.12)); };
  const sound: RoomObject = { id: 'stereo', label: 'Sound', act: 'sound' };
  return [
    ...SWAGS.map((l) => low(l.at, 4.6, 5.4, 'core')),
    ...LAMPS.slice(2, 5).map((l, i) => low(v.copy(l.at).setY(l.at.y + (i < 2 ? 0.7 : 0.5)), 5.6, 7.6, i < 2 ? 'wallW' : 'wallS')),
    { box: [TV.panel - 3.2, TV.y + 1.4, TV.z - 2.6, TV.panel + 3.2, TV.y + 7, TV.z], side: 'wallS', object: { id: 'dial', label: 'Choose a world', act: 'worlds' } },
    { box: [TV.panel - 3.2, TV.y - 7, TV.z - 2.6, TV.panel + 3.2, TV.y - 2.6, TV.z], side: 'wallS', object: { id: 'power', label: 'Switch the television on or off', act: () => television.turn(!television.on) } },
    { box: [TV.x - 9, TV.y - 6.8, TV.z - 2.2, TV.x + 9, TV.y + 6.8, TV.z], side: 'wallS', object: { id: 'picture', label: 'The television', act: () => (visits.at === 'television' ? television.next() : seeTv()) } },
    { box: [-59, FLOOR, TV.z - 1.2, -21, FLOOR + 26, RZ], side: 'wallS', object: { id: 'television', label: 'The television', act: seeTv } },
    { box: [7.6, DECK.top - 0.4, DECK.z - 5.4, 24.6, DECK.top + 4, DECK.z + 5], side: 'wallS', object: { id: 'deck', label: 'The record player', act: seeStereo } },
    { box: [-5.4, FLOOR + 2.6, DECK.z - 6.4, 41.4, FLOOR + 15.6, DECK.z + 5], side: 'wallS', object: sound },
    ...[46, -10].map((x): Thing => ({ box: [x - 4.4, FLOOR, DECK.z - 4.4, x + 4.4, FLOOR + 17, DECK.z + 5], side: 'wallS', object: sound })),
    { box: round(BOOK, 2.9, 1.3), side: 'core', object: { id: 'book', label: 'The book on the side table', act: seeBook } },
  ];
}
