/**
 * Plano. The city as an architect's cyanotype: white line on blue paper. The board is a
 * plaza on the plan, the pieces are massing models with their elevations drawn on, legal
 * moves are red pencil. Everything drawn is a line in ink.ts, crisp at any distance.
 */
import { breathe } from '../../scene/pace';
import '@fontsource/architects-daughter/400.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import {
  BackSide, Color, DirectionalLight, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, ShaderMaterial, ShadowMaterial, Vector2,
  type BufferGeometry, type InstancedBufferGeometry, type Object3D,
} from 'three';
import type { Piece, Player, Ruleset, Square } from '../../core/types';
import type { Step } from '../../game/match';
import { disposeTree, lamps, painted } from '../../scene/kit';
import { CUBE, DISC, Q, type Layout } from '../../scene/layout';
import { bodyGeometry, release, shared } from '../../scene/looks';
import { solidEdges } from '../../scene/solids';
import type { PieceLook, World, WorldScene } from '../../scene/world';
import { Ink, inkMaterial, sheet, type Sheet } from './ink';
import { lettering, type Word } from './lettering';
import { clock } from './life';
import { Mason, masses, onFloor } from './massing';
import { INK, NAVY, PAPER, drawPlan } from './plan';
import { struck } from './struck';

const PLAZA = '#2a5d9e', PENCIL = '#ff8f73', RED = '#ff6a4d';
const BODY: Record<Player, { fill: string; line: string; alpha: number; rim: string }> = {
  dark: { fill: '#123263', line: INK, alpha: 0.72, rim: INK },
  light: { fill: '#dfeaf7', line: NAVY, alpha: 0.82, rim: NAVY },
};
const EDGE = 0.012, FLOOR = 0.87 / 3, BAY = 0.21, HATCH = 0.12;

export const plano: World = {
  id: 'plano', name: 'Plano',
  about: 'The city drawn in white on blue',
  sides: { dark: 'Blue', light: 'White' },
  skin: {
    plate: true,
    page: '#1d4c8a', ink: '#eef6ff', soft: '#a9c6ec', panel: '#163a6b', line: '#3f669c', accent: '#ff8f73', onAccent: '#0f2a52',
    dark: '#8ec2ff', light: '#ffffff',
    display: "'Architects Daughter', 'IBM Plex Mono', monospace", text: "'IBM Plex Mono', ui-monospace, monospace",
    title: { weight: 400, tracking: '0.04em' }, radius: 0, scheme: 'dark',
  },
  swatch: ['#1d4c8a', '#eef6ff', '#2a5d9e', '#ff8f73'],
  light: 'place', tone: 'none', exposure: 1, camera: { maxPitch: 1.25 },
  voice: { substance: 'paper', manner: 'drawing', room: { seconds: 0.5, level: 0.14, tone: 0.6 }, ambience: 'city' },

  async create(ctx): Promise<WorldScene> {
    await Promise.all([document.fonts.load("40px 'Architects Daughter'"), document.fonts.load("600 40px 'IBM Plex Mono'")]);
    const root = new Group(), board = new Group(), paper = sheet(PAPER), pen = inkMaterial(paper), ticking = clock(), size = new Vector2();
    ctx.scene.background = new Color(PAPER);
    const lights = new Group();
    let layout = ctx.layout, away = false;
    // A lamp holds its shadow map until it is told to let go.
    const dark = () => { lights.traverse((o) => { if (o instanceof DirectionalLight) o.dispose(); }); lights.clear(); };
    const light = () => { dark(); lights.add(lamps({ ambient: ['#ffffff', 0.4], hemisphere: ['#f2f7ff', '#4c74ac', 0.24], key: ['#ffffff', 0.4], fill: ['#dfeaff', 0.1], from: [7, 14, 5], softness: 1 }, layout, ctx.shadowSize)); };
    light();

    const ground = new Mesh(new PlaneGeometry(400, 400).rotateX(-Math.PI / 2), sheetMaterial(paper));
    ground.position.y = -0.008;
    ground.renderOrder = -10;
    const shade = new ShadowMaterial({ color: 0x06142f, opacity: 0.4, depthWrite: false }), flat = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
    root.add(ground, lights, board);

    let text: ReturnType<typeof lettering> | null = null;
    const bare = () => {
      board.traverse((o) => (o as Mesh).geometry?.dispose());
      board.clear();
      if (text) { (text.material.uniforms['map']!.value as { dispose(): void }).dispose(); text.material.dispose(); }
    };
    const setBoard = (l: Layout, rules: Ruleset) => {
      bare();
      (ground.material.uniforms['board']!.value as Vector2).set(l.slabX / 2, l.slabZ / 2);
      (ground.material.uniforms['origin']!.value as Vector2).set(l.width / 2, l.depth / 2);
      const drawing = drawBoard(l, rules, paper);
      text = drawing.text;
      const plaza = new Mesh(drawing.fill.geometry(), flat), shadow = new Mesh(new PlaneGeometry(l.slabX + 4, l.slabZ + 4).rotateX(-Math.PI / 2), shade);
      plaza.renderOrder = -4;
      shadow.position.y = 0.0015; shadow.receiveShadow = true; shadow.renderOrder = 1;
      board.add(plaza, shadow, drawing.ink.mesh(pen), text);
    };
    setBoard(layout, ctx.rules);
    await breathe();
    let plan = drawPlan(layout, ctx.tier, paper, pen, ticking);
    root.add(plan.root);

    let later: (() => void) | null = null, wait = 0;
    const pencil = new Pencil();
    root.add(pencil.root);
    const fills = Object.fromEntries((['dark', 'light'] as const).map((s) => [s, new MeshLambertMaterial({ color: BODY[s].fill })])) as Record<Player, MeshLambertMaterial>;
    const rims = Object.fromEntries((['dark', 'light'] as const).map((s) => [s, new MeshBasicMaterial({ color: BODY[s].rim, side: BackSide })])) as Record<Player, MeshBasicMaterial>;

    return {
      root, pieces: 'upright',
      setBoard(l, rules) {
        const resized = l.rows !== layout.rows || l.cols !== layout.cols;
        layout = l;
        setBoard(l, rules);
        text!.face(away);
        if (!resized) return;
        plan.root.removeFromParent(); plan.dispose();
        plan = drawPlan(l, ctx.tier, paper, pen, ticking);
        plan.turn(away);
        root.add(plan.root);
        light();
      },
      piece(p): PieceLook {
        const { owner } = p, key = `plano|${owner}|${p.type === 'cabeza' ? 'disc' : `${p.w}x${p.h}x${p.z}|${p.vox ?? ''}`}`;
        const body = bodyGeometry(p, { edge: EDGE, detail: 1 }), rim = bodyGeometry(p, { edge: EDGE, detail: 1, grow: 0.02 }), lines = shared(key, () => elevations(p)), mesh = new Group();
        const solid = new Mesh(body, fills[owner]), outline = new Mesh(rim, rims[owner]), drawing = new Mesh(lines as InstancedBufferGeometry, pen), glow = new MeshBasicMaterial({ color: PENCIL, side: BackSide });
        solid.castShadow = solid.receiveShadow = true;
        drawing.frustumCulled = false;
        drawing.renderOrder = 2.5;
        mesh.add(solid, outline, drawing);
        let halo: Mesh | null = null, wide: BufferGeometry | null = null;
        return {
          mesh, materials: [fills[owner], rims[owner]],
          highlight(level) {
            // Gone round in red pencil.
            if (level && !halo) { wide = bodyGeometry(p, { edge: EDGE, detail: 1, grow: 0.062 }); halo = new Mesh(wide, glow); onFloor(halo, p.type === 'cabeza' ? DISC.height : p.z * CUBE, 0.062); mesh.add(halo); }
            if (halo) halo.visible = level > 0;
            glow.color.set(level === 2 ? '#ff5f3f' : '#d58a86');
            outline.visible = level < 2 || owner === 'light';
          },
          dispose() { release(body); release(rim); release(lines); if (wide) release(wide); glow.dispose(); },
        };
      },
      marker: {
        // Red pencil: a ruled frame that overruns its corners, a little uneven; a crush is struck out and scribbled over.
        glsl: `
          float draw = smoothstep(0., .18, age); vec2 e = h * .87, a2 = vec2(fwidth(p.x), fwidth(p.y)); float a = a2.x + a2.y;
          vec2 g = p * 46.; float grain = fract(sin(dot(floor(g), vec2(12.9898, 78.233))) * 43758.5453);
          vec2 q = abs(p + vec2(sin(p.y * 7. + 1.), sin(p.x * 6.)) * .006);
          float w = mix(.052, .07, max(crush, hot)), run = .085;
          float upright = (1. - smoothstep(w * .5, w * .5 + a, abs(q.x - e.x))) * (1. - smoothstep(-a, a, q.y - (e.y + run) * draw));
          float level_ = (1. - smoothstep(w * .5, w * .5 + a, abs(q.y - e.y))) * (1. - smoothstep(-a, a, q.x - (e.x + run) * draw));
          float frame = max(upright, level_) * (.82 + .18 * grain);
          float inside = smoothstep(a, -a, max(q.x - e.x, q.y - e.y));
          vec2 u = p / (e * .7); float m = min(e.x, e.y) * .7;
          float x = min(abs(u.x - u.y), abs(u.x + u.y)) * m * .7071, cross = (1. - smoothstep(.034, .034 + a, x)) * step(max(abs(u.x), abs(u.y)), draw) * crush;
          float hatch = (1. - smoothstep(.02, .02 + a * .8, abs(fract((p.x - p.y) * 5.2) - .5) / 5.2)) * inside;
          float wash = inside * mix(mix(.12, .24, hot), mix(.22, .36, hot), crush) + hatch * mix(mix(.0, .35, hot), .34, crush);
          vec3 c = mix(vec3(1., .3, .19), vec3(1., .11, .05), crush);
          return vec4(c, max(max(frame, cross), wash));`,
        tint: { dark: 0xff8f73, light: 0xff8f73 },
      },
      hole: (_at, index) => station(index, pen, flat),
      gap: () => opening(pen, flat),
      update(dt) {
        ctx.renderer.getDrawingBufferSize(size);
        paper.screen.value.copy(size);
        const pose = ctx.camera.pose, still = ctx.reducedMotion;
        paper.haze.value.set(pose.radius + 9, pose.radius + 62);
        // The words turn round for whoever looks from the far side.
        const z = Math.cos(pose.theta), turned = away ? z < 0.12 : z < -0.12;
        if (turned !== away) { away = turned; plan.turn(away); text?.face(away); }
        if (later && (wait -= dt) <= 0) { later(); later = null; }
        const drawing = pencil.update(dt) || later !== null;
        if (!still) ticking.time.value += dt;
        return !still || drawing;
      },
      onLand(step: Step) {
        if (ctx.reducedMotion || step.crushes) return;
        const p = step.to;
        pencil.circle(layout.x(p.col + p.w / 2), layout.z(p.row + p.h / 2), Math.hypot(p.w, p.h) * Q * 0.62);
        ctx.wake(2.3);
      },
      crush: struck(ctx.reducedMotion, ctx.tier, INK),
      onLift() { later = null; wait = 0; },
      onCrush(step) {
        if (ctx.reducedMotion) return;
        const p = step.to;
        pencil.strike(layout.x(p.col + p.w / 2), layout.z(p.row + p.h / 2), Q * (0.95 + 0.6 * Math.max(p.w, p.h))); wait = 1.1; ctx.wake(2.6);
      },
      // Approved once the red pencil is done.
      onWin(winner) { const press = () => pencil.stamp(winner === 'dark' ? Math.PI : 0, Math.min(layout.width, layout.depth) * 0.42, ctx.reducedMotion); if (wait > 0) later = press; else press(); ctx.wake(1); },
      onTurn(player) { if (player) { later = null; wait = 0; pencil.clear(); } },
      dispose() {
        bare(); dark(); plan.dispose(); pencil.dispose();
        for (const m of [pen, shade, flat, ...Object.values(fills), ...Object.values(rims)]) m.dispose();
        disposeTree(root);
      },
    };
  },
};

/** The paper: cyanotype blue, unevenly washed, with a faint grid that runs on from the board's own. The board is cut out of it. */
function sheetMaterial(s: Sheet): ShaderMaterial {
  return new ShaderMaterial({
    toneMapped: false, depthWrite: false, uniforms: { ...s, board: { value: new Vector2() }, origin: { value: new Vector2() } },
    vertexShader: 'varying vec2 vP; varying float vFar; void main() { vP = position.xz; vec4 p = modelViewMatrix * vec4(position, 1.); vFar = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: `
      uniform vec3 paper; uniform vec2 haze, board, origin; varying vec2 vP; varying float vFar;
      float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
      float grid(vec2 p, float w) { vec2 a = fwidth(p), d = abs(fract(p + .5) - .5), k = max(vec2(w), a); vec2 l = (1. - smoothstep(k * .5, k * .5 + a, d)) * min(vec2(1.), vec2(w) / k); return max(l.x, l.y); }
      void main() {
        vec2 o = abs(vP) - board; if (max(o.x, o.y) < 0.) discard;
        float wash = n(vP * .35) * .6 + n(vP * 1.3 + 9.) * .28 + n(vP * 6.) * .12;
        vec3 c = paper * (.88 + .24 * wash);
        vec2 g = (vP + origin) / ${Q.toFixed(4)};
        c = mix(c, vec3(.3, .56, 1.), (grid(g * 4., .035) * .06 + grid(g, .014) * .11) * (1. - smoothstep(18., 46., vFar)));
        gl_FragColor = vec4(mix(c, paper, smoothstep(haze.x, haze.y, vFar)), 1.);
        #include <colorspace_fragment>
      }`,
  });
}

/** The plaza: ruled squares, hatched goal rows, a double border, and the plan's references in bubbles all round. */
function drawBoard(l: Layout, rules: Ruleset, s: Sheet) {
  const ink = new Ink(), fill = new Mason(), words: Word[] = [], { rows, cols } = l, X = l.width / 2, Z = l.depth / 2, y = 0.002, y0 = 0, SX = l.slabX / 2, SZ = l.slabZ / 2;
  const quad = (x0: number, z0: number, x1: number, z1: number, c: string) => fill.quad([x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], c);
  for (const [a, b, c, d] of [[-SX, -SZ, SX, -Z], [-SX, Z, SX, SZ], [-SX, -Z, -X, Z], [X, -Z, SX, Z]] as const) quad(a, b, c, d, '#1a4580');
  const is = (list: readonly Square[], row: number, col: number) => list.some((q) => q.row === row && q.col === col);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (is(rules.missing, r, c)) continue;
    const x0 = l.x(c), z0 = l.z(r), tone = (r + c) % 2 ? PLAZA : '#275998';
    if (!is(rules.blackHoles, r, c)) { quad(x0, z0, x0 + Q, z0 + Q, tone); continue; }
    // A round opening: the square's edge joined to the circle.
    const cx = x0 + Q / 2, cz = z0 + Q / 2, n = 40, at = (i: number, out: boolean): [number, number, number] => { const a = (i / n) * 2 * Math.PI, u = Math.sin(a), v = Math.cos(a), k = out ? Q / 2 / Math.max(Math.abs(u), Math.abs(v)) : 0.41; return [cx + u * k, y0, cz + v * k]; };
    for (let i = 0; i < n; i++) fill.quad(at(i, false), at(i, true), at(i + 1, true), at(i + 1, false), tone);
  }
  // Quarter lines, faint; goal rows hatched; one ruled grid.
  for (let i = 1; i < cols * 4; i++) if (i % 4) ink.line([-X + (i * Q) / 4, y, -Z], [-X + (i * Q) / 4, y, Z], 0.008, 0.09);
  for (let i = 1; i < rows * 4; i++) if (i % 4) ink.line([-X, y, -Z + (i * Q) / 4], [X, y, -Z + (i * Q) / 4], 0.008, 0.09);
  for (const z0 of [-Z, Z - Q]) for (let t = -Q; t < l.width; t += Q / 7) {
    const a = Math.max(0, t), b = Math.min(l.width, t + Q);
    ink.line([-X + a, y, z0 + Q - (a - t)], [-X + b, y, z0 + Q - (b - t)], 0.011, 0.26);
  }
  for (let i = 1; i < cols; i++) ink.line([l.x(i), y, -Z], [l.x(i), y, Z], 0.022);
  for (let i = 1; i < rows; i++) ink.line([-X, y, l.z(i)], [X, y, l.z(i)], 0.022);
  ink.rect(-X, -Z, X, Z, y, 0.046, 1);
  ink.rect(-SX + 0.05, -SZ + 0.05, SX - 0.05, SZ - 0.05, y, 0.014);
  const mx = (X + SX - 0.03) / 2, mz = (Z + SZ - 0.03) / 2;
  const bubble = (t: string, x: number, z: number) => { ink.ellipse(x, y, z, 0.125, 0.125, 28, 0.013); words.push({ text: t, x, z, size: t.length > 1 ? 0.15 : 0.175 }); };
  for (let c = 0; c < cols; c++) for (const e of [-1, 1]) bubble(String.fromCharCode(65 + c), l.x(c + 0.5), e * mz);
  for (let r = 0; r < rows; r++) for (const e of [-1, 1]) bubble(`${rows - r}`, e * mx, l.z(r + 0.5));
  for (const u of [-1, 1]) for (const v of [-1, 1]) { const x = u * mx, z = v * mz; ink.line([x - 0.14, y, z], [x + 0.14, y, z], 0.01); ink.line([x, y, z - 0.14], [x, y, z + 0.14], 0.01); ink.ellipse(x, y, z, 0.07, 0.07, 20, 0.01); }
  return { ink, fill, text: lettering(words, s, 0.003) };
}

/** What is drawn on a piece: its edges, a line at every storey, the windows, and hatching on the dark side's roofs. */
function elevations(p: Piece): InstancedBufferGeometry {
  const ink = new Ink(), e = 0.004, { line, alpha } = BODY[p.owner];
  ink.color = line; ink.alpha = alpha; ink.width = 0.0125;
  if (p.type === 'cabeza') {
    const r = DISC.radius, y = DISC.height / 2;
    for (let k = 0; k < 24; k++) { const a = (k / 24) * 2 * Math.PI, x = Math.cos(a) * (r + e), z = Math.sin(a) * (r + e); ink.line([x, -y * 0.86, z], [x, y * 0.5, z], 0.014); }
    for (const [q, h, w] of [[r + e, y * 0.55, 0.012], [r + e, -y * 0.86, 0.012], [r * 0.8, y + e, 0.013], [r * 0.46, y + e, 0.013], [r * 0.13, y + e, 0.012]] as const) ink.ellipse(0, h, 0, q, q, 48, w);
    // The dome's ribs in plan.
    for (let k = 0; k < 12; k++) { const a = (k / 12) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); ink.line([c * r * 0.13, y + e, s * r * 0.13], [c * r * 0.46, y + e, s * r * 0.46], 0.009, alpha * 0.8); }
    if (p.owner === 'dark') for (let t = -r * 1.4; t < r * 1.4; t += HATCH) {
      // Hatched between the rim and the first ring only.
      const cut = (q: number) => { const d = 2 * q * q - t * t; return d > 0 ? Math.sqrt(d) / 2 : 0; }, far = cut(r * 0.97), near = cut(r * 0.8);
      if (far) for (const s of [-1, 1]) { const a = t / 2 + s * far, b = t / 2 + s * near; ink.line([a, y + e, a - t], [b, y + e, b - t], 0.009, 0.4); }
    }
    return ink.geometry();
  }
  const edges = solidEdges(p, 0.002);
  for (let i = 0; i < edges.length; i += 6) ink.line([edges[i]!, edges[i + 1]!, edges[i + 2]!], [edges[i + 3]!, edges[i + 4]!, edges[i + 5]!], 0.018, Math.min(1, alpha + 0.2));
  const m = masses(p), b = new Mason();
  for (const w of m.walls) {
    const n = Math.max(1, Math.round(w.height / FLOOR)), bays = Math.max(2, Math.round(w.width / BAY)), fh = w.height / n, bw = w.width / bays;
    for (let f = 0; f < n; f++) {
      if (f) ink.line(b.on(w, 0, f * fh, e), b.on(w, w.width, f * fh, e), 0.0105, alpha * 0.85);
      // A door in the middle of the street front.
      for (let k = 0; k < bays; k++) {
        const door = w.grounded && f === 0 && k === Math.floor(bays / 2), a0 = (k + 0.25) * bw, a1 = (k + 0.75) * bw, y0 = door ? 0.012 : (f + 0.28) * fh, y1 = (f + 0.74) * fh, at = (a: number, y: number) => b.on(w, a, y, e);
        ink.path([at(a0, y0), at(a1, y0), at(a1, y1), at(a0, y1), at(a0, y0)], 0.0105);
        if (door) ink.line(at((a0 + a1) / 2, y0), at((a0 + a1) / 2, y1), 0.008);
      }
    }
  }
  const [X, , Z] = m.size;
  for (const r of m.roofs) {
    const x1 = r.x + r.w, z1 = r.z + r.d, y = r.y + e;
    if (p.owner === 'dark') for (let t = -(X + Z) / 2 + HATCH / 2; t < (X + Z) / 2; t += HATCH) {
      const lo = Math.max(r.x, r.z + t), hi = Math.min(x1, z1 + t);
      if (hi > lo) ink.line([lo, y, lo - t], [hi, y, hi - t], 0.0095, 0.46);
    } else ink.rect(r.x + 0.06, r.z + 0.06, x1 - 0.06, z1 - 0.06, y, 0.009, 0.5);
  }
  return ink.geometry();
}

/** A missing square: an opening in the slab, crossed as a plan crosses a void, its sides drawn going down. */
function opening(pen: ShaderMaterial, flat: MeshBasicMaterial): Object3D {
  const b = new Mason(), ink = new Ink(), h = Q / 2, deep = 1.5, tones = ['#143a70', '#10305f', '#0c264d'];
  for (let i = 0; i < 3; i++) for (const [x, z] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
    const y0 = -((i + 1) * deep) / 3, y1 = -(i * deep) / 3, p = (a: number, y: number): [number, number, number] => (x ? [x * h, y, a] : [a, y, z * h]);
    b.quad(p(-h, y0), p(h, y0), p(h, y1), p(-h, y1), tones[i]!);
  }
  b.box(-h, -deep, -h, h, -deep + 0.001, h, '#081a38', 'Y');
  for (const x of [-h, h]) for (const z of [-h, h]) ink.line([x, 0, z], [x, -deep, z], 0.013, 0.6);
  for (let i = 1; i < 4; i++) ink.rect(-h, -h, h, h, (-i * deep) / 3 + 0.002, 0.011, 0.65 - i * 0.12);
  ink.rect(-h, -h, h, h, 0.003, 0.04, 1);
  ink.line([-h, 0.003, -h], [h, 0.003, h], 0.014, 0.9); ink.line([h, 0.003, -h], [-h, 0.003, h], 0.014, 0.9);
  const g = new Group();
  g.add(new Mesh(b.geometry(), flat), ink.mesh(pen));
  return g;
}

/** A black hole: a lift shaft, its pair marked with the same letter. */
function station(index: number, pen: ShaderMaterial, flat: MeshBasicMaterial): Object3D {
  const b = new Mason(), ink = new Ink(), r = 0.41, n = 40, deep = 1.6, y = 0.003;
  const at = (i: number, h: number): [number, number, number] => { const a = (i / n) * 2 * Math.PI; return [Math.sin(a) * r, h, Math.cos(a) * r]; };
  for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) b.quad(at(i, (-(k + 1) * deep) / 4), at(i + 1, (-(k + 1) * deep) / 4), at(i + 1, (-k * deep) / 4), at(i, (-k * deep) / 4), ['#0f2c5a', '#0b2247', '#071833', '#040d1f'][k]!);
  b.drum(0, -deep, 0, r, r, 0.001, '#02060f', n);
  for (let k = 1; k < 5; k++) ink.ellipse(0, (-k * deep) / 5, 0, r - 0.003, r - 0.003, 40, 0.012, 0.75 - k * 0.13);
  ink.color = PENCIL;
  ink.ellipse(0, y, 0, r, r, 56, 0.045, 1); ink.ellipse(0, y, 0, r + 0.07, r + 0.07, 56, 0.013, 0.9, true);
  ink.color = INK;
  for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + (k * Math.PI) / 2; ink.line([Math.sin(a) * (r + 0.02), y, Math.cos(a) * (r + 0.02)], [Math.sin(a) * (r + 0.16), y, Math.cos(a) * (r + 0.16)], 0.014); }
  const g = new Group(), name = 'AB'[(index >> 1) % 2]!;
  // The letter stands in the shaft's mouth, on a card that can be read from both ends.
  ink.path([[-0.1, 0.02, 0], [0.1, 0.02, 0], [0.1, 0.3, 0], [-0.1, 0.3, 0], [-0.1, 0.02, 0]], 0.014);
  for (const x of [-r, r]) ink.line([x, 0.02, 0], [x * 0.25, 0.02, 0], 0.02);
  const strokes = name === 'A' ? [[-0.055, 0.07, 0, 0.25], [0, 0.25, 0.055, 0.07], [-0.035, 0.135, 0.035, 0.135]] : [[-0.045, 0.07, -0.045, 0.25], [-0.045, 0.25, 0.035, 0.23], [0.035, 0.23, 0.035, 0.18], [0.035, 0.18, -0.045, 0.165], [-0.045, 0.165, 0.05, 0.145], [0.05, 0.145, 0.05, 0.085], [0.05, 0.085, -0.045, 0.07]];
  for (const [a, c, d, e] of strokes) ink.line([a!, c!, 0], [d!, e!, 0], 0.022);
  b.box(-0.1, 0.02, -0.004, 0.1, 0.3, 0.004, NAVY);
  g.add(new Mesh(b.geometry(), flat), ink.mesh(pen));
  return g;
}

/** Marks made on the drawing while it is being played on: a circle round what has landed, a scribble over what was crushed, a stamp at the end. */
class Pencil {
  static readonly #most = 6;
  readonly root = new Group();
  readonly #marks: { mesh: Mesh<PlaneGeometry, ShaderMaterial>; age: number; life: number }[] = [];
  #next = 0;
  #stamp: Mesh<PlaneGeometry, ShaderMaterial>;
  #pressed = -1;
  constructor() {
    for (let i = 0; i < Pencil.#most; i++) {
      const mesh = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mark(`
        float r = length(p), a = atan(p.y, p.x), line = 0.;
        if (kind < .5) {
          // Twice round, not quite closed, as by hand.
          for (int i = 0; i < 2; i++) {
            float f = float(i), t = mod(a + 3.1416 + turn + f * .5, 6.2832) / 6.2832 * .5 + f * .5, q = .84 - f * .05 + .025 * sin(a * 3. + f * 2.) + .03 * (t - .5);
            line = max(line, (1. - smoothstep(.013, .013 + w, abs(r - q))) * step(t, draw * 1.02) * (.95 - .25 * f));
          }
        } else {
          float u = p.x * .5 + .5, zig = abs(fract(u * 5.) - .5) * 4. - 1.;
          line = (1. - smoothstep(.026, .026 + w * 5., abs(p.y - zig * .72 + sin(p.x * 9.) * .05) * .17)) * step(u, draw) * step(abs(p.x), .86);
        }
        alpha = line * (.8 + .2 * grain); `));
      mesh.position.y = 0.02 + i * 0.0005; mesh.renderOrder = 4; mesh.visible = false;
      this.root.add(mesh);
      this.#marks.push({ mesh, age: 0, life: 0 });
    }
    // APROBADO, in a double frame, unevenly inked.
    this.#stamp = new Mesh(new PlaneGeometry(2, 0.625).rotateX(-Math.PI / 2), mark(`
        vec2 q = vec2(p.x * .5 + .5, p.y / .625 + .5);
        float wear = smoothstep(.12, .5, fract(sin(dot(floor(p * 130.), vec2(39.3, 11.1))) * 9173.) + .35 * sin(p.x * 11.) * sin(p.y * 17.) + .32);
        alpha = texture2D(words, q).a * wear * .9; `));
    this.#stamp.material.uniforms['words'] = { value: painted(1024, 320, (g, w, h) => {
      g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 16; g.strokeRect(20, 20, w - 40, h - 40); g.lineWidth = 5; g.strokeRect(42, 42, w - 84, h - 84);
      g.font = "150px 'Architects Daughter'"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '10px'; g.fillText('APROBADO', w / 2 + 4, h / 2 + 10);
    }, { data: true }) };
    this.#stamp.position.y = 0.024;
    this.#stamp.renderOrder = 4;
    this.#stamp.visible = false;
    this.root.add(this.#stamp);
  }
  #make(x: number, z: number, size: number, kind: number, life: number): void {
    const m = this.#marks[this.#next++ % Pencil.#most]!, u = m.mesh.material.uniforms;
    m.mesh.position.x = x; m.mesh.position.z = z; m.mesh.scale.set(size, 1, size);
    u['kind']!.value = kind; u['turn']!.value = Math.random() * 6.28;
    m.age = 0; m.life = life; m.mesh.visible = true;
  }
  circle(x: number, z: number, r: number): void { this.#make(x, z, r / 0.84 + 0.12, 0, 2.2); }
  strike(x: number, z: number, r: number): void { this.#make(x, z, r * 0.62, 1, 2.6); }
  stamp(turn: number, half: number, once: boolean): void { this.#pressed = once ? 1 : 0; this.#stamp.rotation.y = turn + 0.14; this.#stamp.scale.set(half, 1, half); this.#stamp.visible = true; }
  clear(): void { this.#stamp.visible = false; this.#pressed = -1; }

  update(dt: number): boolean {
    let busy = false;
    for (const m of this.#marks) {
      if (!m.mesh.visible) continue;
      m.age += dt;
      const t = m.age / m.life, u = m.mesh.material.uniforms;
      u['draw']!.value = Math.min(1, m.age / 0.42); u['fade']!.value = 1 - Math.max(0, (t - 0.55) / 0.45);
      m.mesh.visible = t < 1;
      busy = true;
    }
    if (this.#pressed >= 0 && this.#pressed < 1) { this.#pressed = Math.min(1, this.#pressed + dt / 0.16); busy = true; }
    this.#stamp.material.uniforms['fade']!.value = this.#pressed; this.#stamp.position.y = 0.024 + 0.5 * (1 - this.#pressed);
    return busy;
  }
  dispose(): void { for (const m of [...this.#marks.map((q) => q.mesh), this.#stamp]) { m.geometry.dispose(); (m.material.uniforms['words']?.value as { dispose(): void } | undefined)?.dispose(); m.material.dispose(); } }
}

function mark(body: string): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    uniforms: { kind: { value: 0 }, turn: { value: 0 }, draw: { value: 1 }, fade: { value: 1 }, tint: { value: new Color(RED) } },
    vertexShader: 'varying vec2 vP; void main() { vP = vec2(position.x, -position.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float kind, turn, draw, fade; uniform vec3 tint; uniform sampler2D words; varying vec2 vP;
      void main() {
        vec2 p = vP; float w = fwidth(p.x) + fwidth(p.y), alpha = 0., grain = fract(sin(dot(floor(p * 60.), vec2(12.9898, 78.233))) * 43758.5453);
        ${body}
        if (alpha * fade < .01) discard;
        gl_FragColor = vec4(tint, alpha * fade);
        #include <colorspace_fragment>
      }`,
  });
}
