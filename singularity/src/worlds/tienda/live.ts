/** What moves in the store: the evening news on five sets, the clock, one tube that will not strike. */
import { Box3, CanvasTexture, Color, DoubleSide, Frustum, Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, SRGBColorSpace, Vector3, type PerspectiveCamera } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { painted } from '../../scene/kit';
import { letter } from './atlas';
import { BACK, CEIL, FLOOR, LAMP } from './plan';

const CRAWL = `
APOLLO AND SOYUZ CREWS SHAKE HANDS IN ORBIT; SOUP EXCHANGED, FLAVOR UNDISCLOSED
VIKING 1 LANDER REPORTS MARS "POLITE BUT DISTANT"
CONCORDE BEGINS SUPERSONIC SERVICE; SOME PASSENGERS ARRIVE BEFORE THEY LEAVE, COMPLAIN
PET ROCK SALES PASS ONE MILLION; ROCKS DECLINE TO COMMENT
8,000 CLAY SOLDIERS UNEARTHED IN CHINA; NONE WILL SAY WHO SENT THEM
"LUCY" FOUND IN ETHIOPIA, 3.2 MILLION YEARS OLD, STILL LOOKS WONDERFUL
ALTAIR 8800 HOME COMPUTER SOLD BY MAIL: DOES NOTHING, VERY QUICKLY
FIRST BAR CODE SCANNED, ON A PACK OF GUM IN OHIO; GUM ACCEPTS
SKYLAB CREW HOME AFTER 84 DAYS; SAYS THE DISPUTE WAS MOSTLY ABOUT CHORES
NATIONAL SPEED LIMIT NOW 55; CARS REPORTED SULKING IN DRIVEWAYS
OIL EMBARGO LIFTED; GAS LINES DISPERSE, SOME MOTORISTS STAY OUT OF HABIT
STREAKING CRAZE PEAKS; OFFICIALS URGE CITIZENS TO SLOW DOWN AND DRESS
LOCH NESS EXPEDITION FAILS TO FIND MONSTER; MONSTER FAILS TO FIND EXPEDITION
ARECIBO BEAMS MESSAGE TO STAR CLUSTER M13; REPLY DUE IN 50,000 YEARS, PLEASE STAND BY
MARINER 10 PHOTOGRAPHS MERCURY: HOT, CRATERED, "FRANKLY A LOT LIKE HERE"
VENERA 9 SENDS FIRST PICTURE FROM THE SURFACE OF VENUS; ROCKS UNIMPRESSED
SUEZ CANAL REOPENS; SHIPS STRANDED THERE SINCE 1967 ASK WHAT THEY MISSED
PUZZLE CUBE INVENTED IN BUDAPEST; INVENTOR STILL WORKING ON IT
PONG ARRIVES IN THE LIVING ROOM; FAMILIES REPORT PERSISTENT BOUNCING
CN TOWER COMPLETED IN TORONTO; RESIDENTS INSIST IT IS STILL GROWING
CB RADIO CRAZE: MILLIONS SAY "BREAKER ONE-NINE", NOBODY ASKS ABOUT ONE THROUGH EIGHTEEN
COMET KOHOUTEK A NO-SHOW; ASTRONOMERS CALL IT SHY
SPACE SHUTTLE NAMED ENTERPRISE; CANNOT GO TO SPACE, SAYS IT IS FINE WITH THAT
KING TUT'S TREASURES BEGIN U.S. TOUR; PHARAOH REQUESTS A WINDOW SEAT
VIDEO HOME SYSTEM DEBUTS IN JAPAN: NOW YOU CAN WATCH THIS AGAIN
BEACHES EMPTY NATIONWIDE AFTER SHARK PICTURE; SHARKS ISSUE STATEMENT
NATION TURNS 200, ASKS FOR NO FUSS
"THE HUSTLE" TOPS CHARTS; NATION DANCES IN STRAIGHT LINES
LEISURE SUIT SALES SOAR; POLYESTER RESERVES AT RECORD LOW
WEATHER: TOMORROW, MORE OF TODAY
LOCAL STORE STOCKS NEW GAME "OF UNPARALLELED INVENTION"; BOARD SAID TO BE WATCHING SHOPPERS`.trim().split('\n').join('  •  ');
const STORIES = [['MARS', '#b4522c'], ['IN ORBIT', '#2f4f5e'], ['LOCH NESS', '#4e7c78'], ['THE STARS', '#1f2a4a'], ['SHARKS', '#2f6f86'], ['TORONTO', '#7a5a3a'], ['GAMES', '#6b4329']] as const;
const view = new Frustum(), m4 = new Matrix4();
const W = 256, H = 192, SHOT = 7;

/** The sets, all on channel 4. Repainted a few times a second, and only while somebody can see them. */
export class Televisions {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  #canvas = document.createElement('canvas');
  #picture: CanvasTexture;
  #painted = -9;
  readonly #boxes: Box3[];
  constructor(at: readonly (readonly [x: number, y: number, z: number, w: number, h: number])[], turn: number) {
    this.#canvas.width = W; this.#canvas.height = H;
    this.#picture = new CanvasTexture(this.#canvas);
    this.#picture.colorSpace = SRGBColorSpace;
    const parts = at.map(([x, y, z, w, h]) => new PlaneGeometry(w, h).rotateY(turn).translate(x, y, z)), g = mergeGeometries(parts)!;
    parts.forEach((p) => p.dispose());
    this.mesh = new Mesh(g as PlaneGeometry, new ShaderMaterial({
      uniforms: { picture: { value: this.#picture }, time: { value: 0 }, dim: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D picture; uniform float time, dim; varying vec2 vUv;
        void main() {
          vec2 q = vUv * 2. - 1.; vec2 p = q * (1. + .045 * dot(q.yx, q.yx)) * .5 + .5;
          float edge = smoothstep(.0, .03, min(min(p.x, p.y), min(1. - p.x, 1. - p.y)));
          vec3 c = texture2D(picture, p).rgb * 1.15 + textureLod(picture, p, 3.5).rgb * .3;
          float far = fwidth(p.y) * 96.;
          c *= 1. - .22 * (1. - smoothstep(.25, .7, far)) * (.5 + .5 * sin(p.y * 603.));
          c *= 1. + .05 * sin(p.y * 7. - time * 1.7);
          c = (c * vec3(.94, 1., 1.1) + vec3(.012, .016, .024)) * edge * (1. - .5 * dot(q, q) * .5);
          gl_FragColor = vec4(c * dim, 1.);
          #include <colorspace_fragment>
        }`,
    }));
    this.#boxes = at.map(([x, y, z, w, h]) => new Box3(new Vector3(x - w / 2, y - h / 2, z - 0.1), new Vector3(x + w / 2, y + h / 2, z + 0.1)));
  }
  /** Seconds until it wants to be drawn again; 0 for never, when no one is looking. */
  update(time: number, still: boolean, lens: PerspectiveCamera, pace: number): number {
    // They face the crossing, so from behind them there is nothing to see either.
    view.setFromProjectionMatrix(m4.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse));
    let seen = false;
    for (const b of this.#boxes) if (lens.position.z < b.min.z && view.intersectsBox(b)) seen = true;
    if (!seen) return 0;
    const u = this.mesh.material.uniforms;
    u['time']!.value = still ? 0 : time;
    if (time - this.#painted > (still ? 60 : pace * 0.8)) { this.#paint(still ? 1 : time); this.#painted = time; }
    return still ? 0 : pace;
  }
  #paint(t: number): void {
    const g = this.#canvas.getContext('2d')!, shot = Math.floor(t / SHOT), into = (t % SHOT) / SHOT, [title, tint] = STORIES[Math.floor(shot / 2) % STORIES.length]!, full = shot % 4 === 3;
    g.fillStyle = full ? tint : '#33465a'; g.fillRect(0, 0, W, H);
    if (full) {
      const k = 1 + 0.12 * into;
      g.save(); g.translate(W / 2, 82); g.scale(k, k); story(g, title, 0, 0, 52); g.restore();
    } else {
      g.fillStyle = '#24323f'; for (let i = 0; i < 6; i++) g.fillRect(i * 48, 0, 3, H);
      g.fillStyle = tint; g.fillRect(150, 22, 84, 64); g.strokeStyle = '#efe4cb'; g.lineWidth = 2; g.strokeRect(150, 22, 84, 64); story(g, title, 192, 54, 22);
      // The anchor: he nods, blinks, and shuffles his papers.
      const nod = Math.sin(t * 2.1) * 1.6, turn = Math.sin(t * 0.7) * 2.5, talk = Math.abs(Math.sin(t * 9)) * (Math.sin(t * 0.9) > -0.5 ? 3.5 : 0.5);
      g.fillStyle = '#5a4632'; g.beginPath(); g.ellipse(84, 152, 48, 48, 0, Math.PI, 0); g.fill();
      g.fillStyle = '#efe4cb'; g.beginPath(); g.moveTo(72, 106); g.lineTo(96, 106); g.lineTo(84, 142); g.fill(); g.fillStyle = '#a33f33'; g.fillRect(81, 110, 6, 28);
      g.fillStyle = '#c99770'; g.fillRect(76, 92, 16, 18); g.beginPath(); g.ellipse(84 + turn * 0.4, 74 + nod, 20, 26, 0, 0, 7); g.fill();
      g.fillStyle = '#3a2618'; g.beginPath(); g.ellipse(84 + turn * 0.2, 60 + nod, 22, 17, 0, Math.PI * 0.92, Math.PI * 2.08); g.fill();
      g.fillStyle = '#2a1c12'; const lid = t % 4.3 < 0.25 ? 1 : 3; g.fillRect(74 + turn, 73 + nod, 5, lid); g.fillRect(90 + turn, 73 + nod, 5, lid); g.fillRect(78 + turn, 88 + nod, 13, 1.5 + talk);
      g.fillStyle = '#7a5230'; g.fillRect(0, 140, W, 16); g.fillStyle = '#f4eedc'; g.fillRect(66 + Math.sin(t * 0.4) * 5, 134, 34, 7);
    }
    g.fillStyle = '#c8462a'; g.fillRect(0, 150, W, 22); letter(g, 'NEWS AT 7:30', 8, 162, { size: 13, color: '#f6eeda', weight: 900, align: 'left' }); letter(g, title, W - 8, 162, { size: 12, color: '#f6eeda', weight: 800, align: 'right' });
    g.fillStyle = '#1b140f'; g.fillRect(0, 172, W, 20); letter(g, CRAWL, W - ((t * 28) % (CRAWL.length * 7.6)), 182, { size: 11.5, color: '#e9b23a', weight: 700, align: 'left' });
    letter(g, 'CH 4', W - 8, 12, { size: 10, color: 'rgba(246,238,218,.8)', weight: 800, align: 'right' });
    this.#picture.needsUpdate = true;
  }
  dispose(): void { this.#picture.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

function story(g: CanvasRenderingContext2D, title: string, x: number, y: number, s: number): void {
  const disc = (c: string, a: number, b: number, k: number) => { g.fillStyle = c; g.beginPath(); g.arc(x + a * s, y + b * s, k * s, 0, 7); g.fill(); };
  if (title === 'MARS') { disc('#d8794a', 0, 0, 0.8); disc('#b4522c', -0.25, -0.2, 0.2); disc('#c2643a', 0.3, 0.25, 0.28); }
  else if (title === 'IN ORBIT') { disc('#7d95a6', 0, 1.1, 0.9); g.fillStyle = '#efe4cb'; g.fillRect(x - 0.7 * s, y - 0.3 * s, 1.4 * s, 0.32 * s); g.fillStyle = '#d3a13b'; g.fillRect(x - 0.2 * s, y - 0.7 * s, 0.14 * s, 1.1 * s); g.fillRect(x + 0.3 * s, y - 0.7 * s, 0.14 * s, 1.1 * s); }
  else if (title === 'LOCH NESS') { g.strokeStyle = '#1b2a28'; g.lineWidth = 0.22 * s; for (const [a, k] of [[-0.6, 0.35], [0.1, 0.3], [0.7, 0.2]] as const) { g.beginPath(); g.arc(x + a * s, y + 0.4 * s, k * s, Math.PI, 0); g.stroke(); } g.beginPath(); g.moveTo(x - 1.05 * s, y + 0.4 * s); g.lineTo(x - 1.1 * s, y - 0.6 * s); g.lineTo(x - 0.75 * s, y - 0.62 * s); g.stroke(); }
  else if (title === 'THE STARS') { g.fillStyle = '#f3e3b5'; for (let i = 0; i < 22; i++) g.fillRect(x + s * Math.sin(i * 7.3) * 1.3, y + s * Math.cos(i * 4.1) * 0.9, 2, 2); disc('#efe4cb', 0, 0.75, 0.35); }
  else if (title === 'SHARKS') { g.fillStyle = '#20313a'; g.beginPath(); g.moveTo(x - 0.5 * s, y + 0.3 * s); g.quadraticCurveTo(x - 0.1 * s, y - 0.7 * s, x + 0.4 * s, y - 0.8 * s); g.quadraticCurveTo(x + 0.15 * s, y - 0.2 * s, x + 0.4 * s, y + 0.3 * s); g.fill(); g.fillStyle = '#9fc4cc'; for (let i = 0; i < 3; i++) g.fillRect(x - (1.1 - 0.15 * i) * s, y + (0.34 + 0.2 * i) * s, (2.2 - 0.3 * i) * s, 0.08 * s); }
  else if (title === 'TORONTO') { g.fillStyle = '#efe4cb'; g.beginPath(); g.moveTo(x - 0.16 * s, y + s); g.lineTo(x - 0.04 * s, y - 0.9 * s); g.lineTo(x + 0.04 * s, y - 0.9 * s); g.lineTo(x + 0.16 * s, y + s); g.fill(); g.beginPath(); g.ellipse(x, y - 0.25 * s, 0.3 * s, 0.12 * s, 0, 0, 7); g.fill(); g.fillStyle = '#3a2a1c'; for (const [a, k] of [[-1, 0.5], [-0.65, 0.75], [0.35, 0.6], [0.75, 0.4]] as const) g.fillRect(x + a * s, y + (1 - k) * s, 0.3 * s, k * s); }
  else { g.fillStyle = '#b8935e'; g.fillRect(x - 0.9 * s, y - 0.6 * s, 1.8 * s, 1.2 * s); g.fillStyle = '#4a2c1c'; for (let i = 0; i < 24; i++) if ((i + Math.floor(i / 6)) % 2) g.fillRect(x + (-0.9 + 0.3 * (i % 6)) * s, y + (-0.6 + 0.3 * Math.floor(i / 6)) * s, 0.3 * s, 0.3 * s); }
}

/** A plain wall clock. It was 7:31 when you came in, and time has gone on since. */
export class WallClock {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  #canvas = document.createElement('canvas');
  #face: CanvasTexture;
  #since = performance.now();
  #shown = -1;
  constructor() {
    this.#canvas.width = this.#canvas.height = 128;
    this.#face = new CanvasTexture(this.#canvas);
    this.#face.colorSpace = SRGBColorSpace;
    this.mesh = new Mesh(new PlaneGeometry(12, 12), new MeshBasicMaterial({ map: this.#face, transparent: true, toneMapped: false }));
    this.mesh.position.set(0, FLOOR + 69, BACK + 1.2);
  }
  update(): void {
    const minutes = 7 * 60 + 31 + Math.floor((performance.now() - this.#since) / 60_000);
    if (minutes === this.#shown) return;
    this.#shown = minutes;
    const g = this.#canvas.getContext('2d')!, hand = (turn: number, long: number, wide: number) => { g.lineWidth = wide; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.sin(turn) * long, 64 - Math.cos(turn) * long); g.stroke(); };
    g.clearRect(0, 0, 128, 128);
    g.fillStyle = '#3e3a36'; g.beginPath(); g.arc(64, 64, 63, 0, 7); g.fill(); g.fillStyle = '#f4f1e6'; g.beginPath(); g.arc(64, 64, 57, 0, 7); g.fill();
    g.strokeStyle = '#1a1612'; g.lineCap = 'round';
    for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; g.lineWidth = i % 3 ? 3 : 6; g.beginPath(); g.moveTo(64 + Math.sin(a) * 43, 64 - Math.cos(a) * 43); g.lineTo(64 + Math.sin(a) * 51, 64 - Math.cos(a) * 51); g.stroke(); }
    hand((minutes / 720) * 2 * Math.PI, 27, 7); hand((minutes / 60) * 2 * Math.PI, 42, 5);
    this.#face.needsUpdate = true;
  }
  dispose(): void { this.#face.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** One fixture that is failing. Its lens goes dim and struggles back, a few times a minute. */
export class BadTube {
  readonly root = new Group();
  #lens: MeshBasicMaterial;
  #next: number;
  #ends = 0;
  constructor(start: number) {
    this.#lens = new MeshBasicMaterial({ color: new Color('#57564c'), transparent: true, opacity: 0, toneMapped: false, side: DoubleSide });
    const at = (x: number, z: number, m: MeshBasicMaterial) => { const p = new Mesh(new PlaneGeometry(LAMP.w - 1.2, LAMP.d - 1.2).rotateX(Math.PI / 2), m); p.position.set(x, CEIL - 0.3, z); this.root.add(p); };
    at(LAMP.dx, -2 * LAMP.dz, this.#lens);
    // And one that has given up.
    at(-3 * LAMP.dx, -2 * LAMP.dz, new MeshBasicMaterial({ color: '#8f8e80', transparent: true, opacity: 0.7, toneMapped: false }));
    this.#next = start + 9;
  }
  /** Seconds until something happens; 0 while it is flickering. */
  update(time: number): number {
    if (time >= this.#next) { this.#ends = time + 0.7 + 0.9 * Math.random(); this.#next = time + 14 + 22 * Math.random(); }
    const on = time < this.#ends, s = Math.sin(time * 90) + Math.sin(time * 230 + 1.3);
    this.#lens.opacity = on ? (s > 0.5 ? 0.1 : s > -0.5 ? 0.45 : 0.85) : 0;
    return on ? 0 : this.#next - time;
  }
}

/** The tiled floor's own picture: one eight-by-eight field of flecked vinyl, laid by hand. */
export const floorTiles = (random: () => number, size: number) => painted(size, size, (g, w) => {
  const t = w / 8, chips = ['#9c8e78', '#b8a58a', '#7d7466', '#c9b894', '#a56f4f'];
  for (let i = 0; i < 64; i++) {
    const x = (i % 8) * t, y = Math.floor(i / 8) * t, k = 0.965 + 0.06 * random();
    g.fillStyle = `rgb(${226 * k},${217 * k},${196 * k})`; g.fillRect(x, y, t, t);
    for (let n = 0; n < 60; n++) { g.fillStyle = chips[Math.floor(random() * 5)]!; g.globalAlpha = 0.16 + 0.3 * random(); g.fillRect(x + random() * (t - 3), y + random() * (t - 3), 1 + 2.4 * random(), 0.8 + 1.4 * random()); }
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(70,55,40,.32)'; g.fillRect(x, y, t, Math.max(1, w / 700)); g.fillRect(x, y, Math.max(1, w / 700), t);
  }
}, { repeat: true, anisotropy: 12 });

/** Ceiling: mineral tile in a white grid, one fixture to every twelve squares. */
export const ceilingTiles = (random: () => number, size: number) => painted(size, Math.round((size * 4) / 3), (g, w, h) => {
  const t = w / 3;
  g.fillStyle = '#dedbce'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(110,100,82,${0.1 + 0.25 * random()})`; g.fillRect(random() * w, random() * h, 1 + 3 * random(), 1); }
  g.fillStyle = '#c4c0b2';
  for (let i = 0; i <= 3; i++) g.fillRect(i * t - 1.5, 0, 3, h);
  for (let i = 0; i <= 4; i++) g.fillRect(0, i * t - 1.5, w, 3);
  const x = t / 2, y = t * 1.5;
  g.fillStyle = '#dedbce'; g.fillRect(x - 3, y - 3, t * 2 + 6, t + 6);
  g.fillStyle = '#b9b6aa'; g.fillRect(x, y, 2 * t, t);
  const lens = g.createLinearGradient(0, y, 0, y + t);
  for (const [k, c] of [[0, '#e6eade'], [0.24, '#ffffff'], [0.5, '#eef2e6'], [0.76, '#ffffff'], [1, '#e6eade']] as const) lens.addColorStop(k, c);
  g.fillStyle = lens; g.fillRect(x + 4, y + 4, 2 * t - 8, t - 8);
}, { repeat: true, anisotropy: 12 });
