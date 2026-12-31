/**
 * Monolith. Great stones on a barren plateau at dusk. There is no board: ten squares by
 * ten are chiselled into the living rock, and the pieces are rough-cut basalt and sandstone.
 * One place under one sky; the last light comes from behind Dark's end and throws every
 * shadow towards Light.
 */
import '@fontsource/cinzel/500.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/500.css';
import '@fontsource/alegreya-sans/700.css';
import { BufferAttribute, BufferGeometry, CylinderGeometry, DirectionalLight, Group, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3, BackSide, type Material } from 'three';
import { ORIENTATIONS } from '../../core/pieces';
import { parseVox } from '../../core/poses';
import type { Piece, PieceType, Player, Ruleset } from '../../core/types';
import { asideOf } from '../../scene/crush';
import { Bin, castShadows, hash, LEGACY } from '../../scene/kit';
import { CUBE, DISC, Q, type Layout } from '../../scene/layout';
import { attitude } from '../../scene/orient';
import type { PieceLook, RoomObject, World, WorldScene } from '../../scene/world';
import { bake, cast, MOON, roomOf, SUN, type Cast, type Ground, type Size } from './bake';
import { crush } from './crush';
import { Dust } from './dust';
import type { Tris } from './ground';
import type { Land } from './land';
import type { Surface, V3 } from './rock';
import { groundUniforms, rockMaterial, sheetTexture, skylight, skyMaterial } from './shade';
import { voice } from './voice';

/** The camera's room grows with the board; the land is planned to stay clear of it. */
const walls = { x: 24, z: 24, low: 0.9, high: 120 };

const cellsOf = (type: PieceType): V3[] | null => {
  if (type === 'cabeza') return null;
  const o = ORIENTATIONS[type][0]!;
  if (o.vox) return parseVox(o.vox).map(([x, y, up]): V3 => [x, up, y]);
  return Array.from({ length: o.w * o.h * o.z }, (_, i): V3 => [i % o.w, Math.floor(i / (o.w * o.h)), Math.floor(i / o.w) % o.h]);
};
const castOf = (type: PieceType, owner: Player, id: string): Cast => ({ key: id, cells: cellsOf(type), stone: owner === 'dark' ? 'basalt' : 'sandstone', seed: hash(id) });

function geometryOf(t: Tris | Surface): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(t.position, 3));
  g.setAttribute('tone', new BufferAttribute(t.color, 4, true));
  if ('normal' in t && t.normal) g.setAttribute('normal', new BufferAttribute(t.normal, 3));
  if (t.index) g.setIndex(new BufferAttribute(t.index, 1));
  g.computeBoundingSphere();
  return g;
}

const monolith: World = {
  id: 'monolith', name: 'Monolith',
  about: 'Great stones on a barren plain at dusk',
  sides: { dark: 'Basalt', light: 'Sandstone' },
  skin: {
    plate: true,
    page: '#14161c', ink: '#e9e4d8', soft: '#b3ada2', panel: '#1f222b', line: '#454955', accent: '#e39a6c', onAccent: '#1b1310',
    dark: '#8d9bb8', light: '#e2c79c',
    display: "Cinzel, 'Times New Roman', serif", text: "'Alegreya Sans', system-ui, sans-serif",
    title: { weight: 700, tracking: '0.06em', upper: true }, radius: 2, scheme: 'dark',
  },
  swatch: ['#2b2f3a', '#7a5f66', '#c99a6a', '#e8e0cf'],
  light: 'place', exposure: 1,
  camera: { pitch: 1.35, aim: 2.7, tallPitch: 1, maxPitch: 1.45, free: { reach: 20, low: -0.5, high: 6, zoomMax: 60 }, walls, clearance: 0.9 },
  voice,

  async create(ctx): Promise<WorldScene> {
    const bin = new Bin(), root = new Group(), ground = new Group(), rocks = new Group(), u = groundUniforms(), fine = ctx.tier === 'low' ? 0.7 : 1;
    const size = (l: Layout, sheet = ctx.tier === 'low' ? 1024 : ctx.tier === 'mid' ? 1536 : 2048): Size => ({ rows: l.rows, cols: l.cols, fine, sheet });
    let layout = ctx.layout, rules = ctx.rules, work = new AbortController(), pieces: readonly Piece[] = [];
    const anisotropy = Math.min(ctx.tier === 'low' ? 4 : 12, ctx.renderer.capabilities.getMaxAnisotropy());
    root.add(ground, rocks);

    // ------------------------------------------------------------ light
    ctx.scene.environment = skylight(ctx.renderer);
    ctx.scene.environmentIntensity = 1;
    const key = new DirectionalLight(0xffd9b8, 1.15 * LEGACY), cool = new DirectionalLight(0xc9cede, 0.24 * LEGACY), aim = new Vector3(...SUN);
    key.position.copy(aim).multiplyScalar(26);
    cool.position.set(-7, 6, 11);
    root.add(key, cool);
    const sky = new Mesh(new SphereGeometry(200, 48, 24), bin.add(skyMaterial(u.focus)));
    sky.frustumCulled = false;
    sky.renderOrder = 1;
    root.add(sky);

    // ------------------------------------------------------- first stones
    const usual = (['light', 'dark'] as const).flatMap((o) => (['cabeza', 'turrito', 'opa', 'flaco', 'chato'] as const).map((t) => castOf(t, o, `${o}-${t}`)));
    const [skin, first, stood] = await Promise.all([
      bake('skin', { size: ctx.tier === 'low' ? 512 : 1024, casts: usual, fine }, work.signal), bake('ground', size(layout), work.signal), bake('land', size(layout), work.signal),
    ]);
    const grain = bin.add(sheetTexture(skin.grain, ctx.tier === 'low' ? 512 : 1024, ctx.tier === 'low' ? 512 : 1024, { repeat: true, anisotropy }));
    const stone = bin.add(rockMaterial({ grain, scale: 0.62, relief: 0.95, kind: 'stone' }));
    const land = (kind: 'rock' | 'plates' | 'floor' | 'plain', scale: number, relief: number) => bin.add(rockMaterial({ grain, scale, relief, kind, uniforms: u }));
    const mats = { rock: land('rock', 0.11, 1.3), plates: land('plates', 1 / 4.5, 0.8), floor: land('floor', 1 / 4.5, 0.62), plain: land('plain', 1 / 6, 0.9) };

    const cuts = new Map<string, { geometry: BufferGeometry; users: number }>();
    for (const [id, s] of skin.stones) cuts.set(id, { geometry: geometryOf(s), users: 0 });

    // ------------------------------------------------------------ ground
    const textures = new Set<{ dispose(): void }>();
    const swap = (into: { value: unknown }, t: { dispose(): void }) => { const old = into.value as { dispose(): void } | null; if (old) { old.dispose(); textures.delete(old); } into.value = t; textures.add(t); };
    const layGround = (g: Ground, l: Layout) => {
      ground.children.forEach((o) => (o as Mesh).geometry.dispose());
      ground.clear();
      const floor = new Mesh(geometryOf(g.floor), mats.floor), around = new Mesh(geometryOf(g.plates), mats.plates), plain = new Mesh(geometryOf(g.terrain), mats.plain);
      floor.receiveShadow = around.receiveShadow = around.castShadow = true;
      ground.add(floor, around, plain);
      swap(u.board, sheetTexture(g.board.data, g.board.w, g.board.h, { anisotropy })); u.boardHalf.value.set(g.board.hx, g.board.hz);
      swap(u.wear, sheetTexture(g.wear.data, g.wear.w, g.wear.h, { anisotropy })); u.wearHalf.value.set(g.wear.hx, g.wear.hz);
      u.field.value.set(l.cols, l.rows, l.width / 2, l.depth / 2);
      castShadows(key, l, ctx.shadowSize, 2.2, Math.max(9.5, l.span * 0.76));
      key.shadow.normalBias = 0.02;
      key.shadow.map?.dispose(); key.shadow.map = null;
    };
    const raise = (l: Land) => {
      rocks.children.forEach((o) => (o as Mesh).geometry.dispose());
      rocks.clear();
      for (const s of l.sectors) if (s.index!.length) rocks.add(new Mesh(geometryOf(s), mats.rock));
      swap(u.shade, sheetTexture(l.shade, l.shadeSize, l.shadeSize, { single: true, anisotropy: 4 })); u.shadeHalf.value = l.shadeHalf;
    };

    /** Which squares are cut away: 255 for a shaft, 128 for a square that fell in. */
    const cutAway = () => {
      const d = new Uint8Array(layout.rows * layout.cols);
      for (const s of rules.missing) d[s.row * layout.cols + s.col] = 128;
      for (const s of rules.blackHoles) d[s.row * layout.cols + s.col] = 255;
      const t = sheetTexture(d, layout.cols, layout.rows, { single: true });
      t.generateMipmaps = false; t.minFilter = t.magFilter = 1003;
      swap(u.pits, t);
    };
    /** Darkness gathers round the foot of whatever stands on the floor: a small blurred plan of the board. */
    const N = 6, footing = () => {
      const w = (layout.cols + 2) * N, h = (layout.rows + 2) * N;
      let a = new Float32Array(w * h);
      for (const p of pieces) {
        const low = p.vox ? parseVox(p.vox).filter((c) => c[2] === 0).map((c) => [c[0], c[1]] as const) : Array.from({ length: p.w * p.h }, (_, i) => [i % p.w, Math.floor(i / p.w)] as const);
        for (const [x, y] of low) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const at = ((p.row + y + 1) * N + j) * w + (p.col + x + 1) * N + i; if (at >= 0 && at < a.length) a[at] = p.type === 'cabeza' ? 0.45 : 0.75 + 0.12 * p.z; }
      }
      for (let pass = 0; pass < 3; pass++) for (const s of [1, w]) {
        const b = new Float32Array(a.length);
        for (let i = 2 * s; i < a.length - 2 * s; i++) b[i] = (a[i - 2 * s]! + 2 * a[i - s]! + 3 * a[i]! + 2 * a[i + s]! + a[i + 2 * s]!) / 9;
        a = b;
      }
      const old = u.stand.value as { image: { width: number; height: number; data: Uint8Array }; needsUpdate: boolean } | null;
      if (old && old.image.width === w && old.image.height === h) { a.forEach((v, i) => { old.image.data[i] = Math.min(255, v * 255); }); old.needsUpdate = true; } else swap(u.stand, sheetTexture(Uint8Array.from(a, (v) => Math.min(255, v * 255)), w, h, { single: true }));
    };

    layGround(first, layout);
    raise(stood);
    cutAway();
    footing();
    walls.x = walls.z = roomOf(layout.rows, layout.cols);

    // --------------------------------------------------- selection, bursts
    const dust = new Dust(root);
    const ring = new Mesh(bin.add(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), bin.add(ringMaterial()));
    ring.visible = false;
    ring.renderOrder = 4;
    root.add(ring);
    let chosen: Object3D | null = null;
    const put = new Vector3(), across = new Vector3();
    const embers = (o: Object3D | null, level = 0, box?: V3) => {
      if (!o) { ring.visible = false; chosen = null; return; }
      chosen = o;
      o.updateWorldMatrix(true, false);
      o.getWorldPosition(put);
      // The piece's own box as it stands now, so the ring never changes size as the view turns.
      across.set(0, 0, 0);
      for (let a = 0; a < 3; a++) { const c = new Vector3().setFromMatrixColumn(o.matrixWorld, a); across.x += Math.abs(c.x) * box![a]!; across.z += Math.abs(c.z) * box![a]!; }
      ring.position.set(put.x, 0.014, put.z);
      const pad = 1.1;
      ring.scale.set(across.x + pad, 1, across.z + pad);
      const m = ring.material as ShaderMaterial;
      m.uniforms['reach']!.value.set(across.x / 2, 0, across.z / 2);
      m.uniforms['level']!.value = level;
      ring.visible = true;
    };

    const setBoard = (l: Layout, r: Ruleset) => {
      const same = l.rows === layout.rows && l.cols === layout.cols;
      layout = l; rules = r;
      cutAway();
      footing();
      if (same) return;
      walls.x = walls.z = roomOf(l.rows, l.cols);
      work.abort();
      work = new AbortController();
      const { signal } = work, show = <T>(lay: (a: T) => void) => (a: T) => { if (!signal.aborted) { lay(a); ctx.reshade(); } }, dropped = (e: unknown) => { if (!signal.aborted) throw e; };
      // A coarse cutting first, so the squares are there at once.
      void bake('ground', size(l, 640), signal).then(show((g) => layGround(g, l))).then(() => bake('ground', size(l), signal)).then(show((g) => layGround(g, l))).catch(dropped);
      void bake('land', size(l), signal).then(show(raise)).catch(dropped);
    };

    let fell = false;
    const moon: RoomObject = { id: 'moon', label: 'Lights low', act: 'focus' }, moonward = new Vector3(...MOON);
    return {
      root, pieces: 'solid', setBoard,
      object: (ray) => (ray.direction.dot(moonward) > 0.9988 ? moon : null),
      piece(p): PieceLook {
        let c = cuts.get(p.id);
        if (!c) cuts.set(p.id, (c = { geometry: geometryOf(cast(castOf(p.type, p.owner, p.id), fine)), users: 0 }));
        c.users++;
        const own = c, o = ORIENTATIONS[p.type][0]!, mesh = new Group(), inner = new Group(), body = new Mesh(c.geometry, stone);
        const box: V3 = p.type === 'cabeza' ? [DISC.radius * 2, DISC.height, DISC.radius * 2] : [p.w * CUBE, p.z * CUBE, p.h * CUBE];
        body.castShadow = body.receiveShadow = true;
        // Always the same stone, whichever way up it is first met.
        if (p.type !== 'cabeza') inner.quaternion.copy(attitude(o, p));
        inner.add(body);
        mesh.add(inner);
        let shell: Mesh | null = null;
        return {
          mesh, materials: [stone],
          highlight(level) {
            if (level && !shell) { shell = new Mesh(own.geometry, shellMaterial()); inner.add(shell); }
            if (shell) { shell.visible = level > 0; (shell.material as ShaderMaterial).uniforms['level']!.value = level === 2 ? 1 : 0.45; }
            if (level) embers(mesh, level === 2 ? 1 : 0.45, box); else if (chosen === mesh) embers(null);
          },
          dispose() {
            if (chosen === mesh) embers(null);
            (shell?.material as Material | undefined)?.dispose();
            if (--own.users <= 0 && !usual.some((k) => k.key === p.id)) { own.geometry.dispose(); cuts.delete(p.id); }
          },
        };
      },
      marker: { glsl: HEARTH, animated: !ctx.reducedMotion, tint: { dark: 0xffb070, light: 0xffb070 }, arrow: { dark: 0xffb070, light: 0xe8541a } },
      hole: (_at, i) => shaft(i > 1 ? 'cold' : 'burning'),
      gap: () => shaft(),
      onPieces(list) { pieces = list; footing(); },
      onLift(step) { fell = false; pieces = step.before.filter((p) => p.id !== step.id); footing(); embers(null); },
      onLand(step) {
        pieces = step.after; footing();
        const slid = step.from.w === step.to.w && step.from.z === step.to.z && step.from.h === step.to.h && step.to.type === 'cabeza';
        if (!slid && !step.crushes && !ctx.reducedMotion) { const p = step.to; dust.puff(layout.x(p.col + p.w / 2), layout.z(p.row + p.h / 2), (p.w * Q) / 2, (p.h * Q) / 2, 0.5 + 0.12 * p.w * p.h * p.z, 'dust'); ctx.wake(1); }
      },
      crush: crush(ctx.reducedMotion, ctx.tier, { value: asideOf(aim) }),
      onCrush() { fell = true; },
      onWin(winner) {
        const c = pieces.find((p) => p.type === 'cabeza' && p.owner === winner);
        // After a crush all eyes are there, and what it threw up is still falling.
        if (c && !fell && !ctx.reducedMotion) { const [x, z] = layout.centre(c); dust.puff(x, z, 0.5, 0.5, 1.6, 'crush', winner); ctx.wake(1.6); }
      },
      setFocus(on) { u.focus.value = on ? 1 : 0; ctx.wake(); },
      update: (dt) => dust.update(dt),
      dispose() {
        work.abort();
        dust.dispose();
        cuts.forEach((c) => c.geometry.dispose());
        textures.forEach((t) => t.dispose());
        bin.dispose();
        key.dispose();
        for (const g of [ground, rocks]) g.children.forEach((o) => (o as Mesh).geometry.dispose());
      },
    };
  },
};

export const worlds: Record<string, World> = { monolith };

/**
 * A move is a hearth: a band freshly dressed inside the footprint's edge and a low fire on
 * the stone within it. Where a Cabeza would be crushed the band itself glows and a cross
 * is cut from corner to corner, so the two differ in shape as well as colour.
 */
const HEARTH = `
  vec2 cell = floor(p * 26.), k = fract(p * 26.); k = k * k * (3. - 2. * k);
  #define H(q) fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453)
  float rag = mix(mix(H(cell), H(cell + vec2(1, 0)), k.x), mix(H(cell + vec2(0, 1)), H(cell + 1.), k.x), k.y) - .5;
  float d = -(sdBox(p, h - .03) - .02) + rag * .035, wide = mix(.095, .12, crush);
  float band = smoothstep(0., .014, d) * (1. - smoothstep(wide - .012, wide + .012, d + rag * .02));
  // Chisel strokes across the band, one lip lit and the other in shade.
  vec2 q = abs(p) / h; float run = q.x > q.y ? p.y : p.x, strokes = .5 + .5 * sin(run * 95. + rag * 7.);
  float lit = smoothstep(0., .03, d) - smoothstep(wide - .035, wide, d);
  vec3 fresh = vec3(1., .74, .48) * (.66 + .30 * strokes) * (.55 + .5 * lit);
  float beat = 1. - .1 + .06 * sin(7.3 * time) * sin(2.9 * time + 1.) + .05 * sin(17.1 * time + sin(3.7 * time));
  float inside = smoothstep(0., .3, d), heart = exp(-dot(p / h, p / h) * mix(1.5, .8, crush));
  vec3 fire = mix(mix(vec3(1., .30, .06), vec3(1., .50, .17), heart), vec3(1., .19, .05), crush);
  float warm = (mix(.40, .55, crush) + .30 * hot) * heart * inside * beat + .10 * (1. - smoothstep(0., .1, abs(d))) ;
  float cross = 0.;
  if (crush > .5) {
    vec2 a = p / h; float x = min(abs(a.x - a.y), abs(a.x + a.y)) * min(h.x, h.y) * .7071 + rag * .02;
    cross = (1. - smoothstep(.035, .06, x)) * smoothstep(.02, .08, d);
    fresh = mix(vec3(1., .40, .14), vec3(1., .74, .38), strokes * .6) * beat;
  }
  float paint = max(band, cross) * mix(.78, .97, max(hot, crush));
  fresh = mix(fresh, vec3(1., .66, .34), hot * .45);
  float a = paint + warm * (1. - paint);
  return vec4((fresh * paint + fire * warm * (1. - paint)) / max(a, 1e-4), a);`;

/** Embers along the foot of the chosen stone. */
function ringMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3, uniforms: { reach: { value: new Vector3() }, level: { value: 1 } },
    vertexShader: 'varying vec2 vP; void main() { vP = (modelMatrix * vec4(position, 0.)).xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 reach; uniform float level; varying vec2 vP;
      void main() {
        vec2 q = abs(vP) - reach.xz + .1; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .1, a = fwidth(d);
        float line = 1. - smoothstep(.022, .022 + a, abs(d - .1)), glow = exp(-max(d, 0.) * 6.5) * (1. - smoothstep(.3, .52, d));
        gl_FragColor = vec4(mix(vec3(1., .30, .08), vec3(1., .66, .36), line), max(line * .95, glow * .42) * level);
        #include <colorspace_fragment>
      }`,
  });
}
function shellMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    side: BackSide, uniforms: { level: { value: 1 } },
    vertexShader: 'void main() { vec4 v = modelViewMatrix * vec4(position, 1.), o = modelViewMatrix * vec4(0., 0., 0., 1.); vec4 c = projectionMatrix * v, m = projectionMatrix * o; vec2 way = c.xy / c.w - m.xy / m.w; c.xy += normalize(way + 1e-5) * .0045 * c.w * vec2(projectionMatrix[0][0] / projectionMatrix[1][1], 1.); gl_Position = c; }',
    fragmentShader: `uniform float level; void main() { gl_FragColor = vec4(vec3(1., .42, .15) * level, 1.); 
      #include <colorspace_fragment>
    }`,
  });
}

/** Under a cut-away square: walls going down into nothing. The floor's own shader opens the way to it. A second pair of holes is lit pale, not red. */
function shaft(hole?: 'burning' | 'cold'): Object3D {
  const g = new Group(), r = hole ? 0.47 : (Q * 1.02) / Math.SQRT2, wall = new Mesh(new CylinderGeometry(r, r * (hole ? 0.92 : 0.86), 2.4, hole ? 40 : 4, 6, true).rotateY(hole ? 0 : Math.PI / 4), new ShaderMaterial({
    side: BackSide, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vP; ${'float h(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }'}
      void main() {
        float down = 1.2 - vP.y, a = atan(vP.z, vP.x), rock = .5 + .5 * n(vec2(a * 5., down * 9.)) + .3 * n(vec2(a * 17., down * 22.));
        float lit = .35 + .65 * max(0., -dot(normalize(vP.xz), normalize(vec2(${SUN[0].toFixed(3)}, ${SUN[2].toFixed(3)}))));
        vec3 c = ${hole ? `${hole === 'cold' ? 'vec3(.3, .55, .72)' : 'vec3(.9, .23, .05)'} * exp(-down * 7.) * (.5 + rock) + vec3(.02, .008, .006) * exp(-down * 2.)` : 'vec3(.24, .17, .13) * rock * lit * exp(-down * 2.6)'};
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  wall.position.y = -1.2 - 0.002;
  const floor = new Mesh(new PlaneGeometry(1.2, 1.2).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x010102 }));
  floor.position.y = -2.35;
  g.add(wall, floor);
  if (hole) {
    // A rim that still burns; it lies outside the pit's ragged edge at every angle.
    const rim = new Mesh(new PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2), new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 vP; void main() {
        float r = length(vP), a = atan(vP.y, vP.x), e = r - .465 - .012 * sin(a * 7.) - .008 * sin(a * 13. + 1.);
        float hot = exp(-abs(e) * 30.), glow = exp(-max(e, 0.) * 11.) * (1. - smoothstep(.08, .18, e));
        gl_FragColor = vec4(${hole === 'cold' ? 'mix(vec3(.3, .6, .8), vec3(.86, .96, 1.), hot)' : 'mix(vec3(.95, .22, .05), vec3(1., .62, .30), hot)'}, step(.36, r) * max(hot * .95, glow * .5));
        #include <colorspace_fragment>
      }`,
    }));
    rim.position.y = 0.008;
    g.add(rim);
  }
  return g;
}
