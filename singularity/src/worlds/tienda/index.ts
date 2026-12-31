/**
 * Tienda: Big Glutts, a discount department store in the fall of 1975, about half past
 * seven on a weeknight. The game is the demonstration set on a table where the aisles
 * cross. Flat fluorescent light, faded print, long aisles going off into haze.
 */
import { breathe } from '../../scene/pace';
import '@fontsource/libre-franklin/latin-500.css';
import '@fontsource/libre-franklin/latin-600.css';
import '@fontsource/libre-franklin/latin-700.css';
import '@fontsource/libre-franklin/latin-800.css';
import '@fontsource/libre-franklin/latin-900.css';
import '@fontsource/libre-franklin/latin-800-italic.css';
import '@fontsource/bodoni-moda/latin-500-italic.css';
import '@fontsource/bodoni-moda/latin-700.css';
import '@fontsource/courier-prime/latin-400.css';
import '@fontsource/courier-prime/latin-700.css';
import '@fontsource/caprasimo/latin-400.css';
import {
  BoxGeometry, Color, Fog, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils, Vector2,
  MirroredRepeatWrapping, type BufferGeometry, type Ray,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { asideOf } from '../../scene/crush';
import { Bin, castShadows, lamps, painted, seeded, studio } from '../../scene/kit';
import { SLAB, type Layout } from '../../scene/layout';
import type { RoomObject, World, WorldContext, WorldScene } from '../../scene/world';
import { printAtlas, type Atlas } from './atlas';
import { BadTube, ceilingTiles, floorTiles, Televisions, WallClock } from './live';
import { Mesher } from './mesher';
import { crush } from './crush';
import { AISLE, BACK, CEIL, EAST, FLOOR, FOG, FRONT, LAMP, TILE } from './plan';
import { Dust } from './dust';
import { buildStore } from './store';
import { Stroll } from './stroll';
import { lookOf, plank, woodMarker, woodSet } from './wood';
import { voice } from './voice';
import couple from './assets/ad-couple.jpg';
import boxArt from './assets/box-art.jpg';

const FACES = ['800 20px "Libre Franklin"', '900 20px "Libre Franklin"', '700 20px "Libre Franklin"', '600 20px "Libre Franklin"', 'italic 800 20px "Libre Franklin"', '700 20px "Bodoni Moda"', 'italic 500 20px "Bodoni Moda"', '400 20px "Courier Prime"', '700 20px "Courier Prime"', '400 20px "Caprasimo"'];
const picture = async (url: string) => { const i = new Image(); i.src = url; await i.decode(); return i; };

const tienda: World = {
  id: 'tienda', name: 'Big Glutts',
  about: "Everyone's favorite department store",
  sides: { dark: 'Walnut', light: 'Ash' }, wooden: true,
  skin: {
    plate: true,
    page: '#2b2219', ink: '#2e2118', soft: '#5f4f3f', panel: '#ece1c6', line: '#b9a67f', accent: '#a8321f', onAccent: '#f6eeda', dark: '#4a2c1c', light: '#96651c',
    display: "'Bodoni Moda', 'Bodoni MT', Didot, serif", text: "'Libre Franklin', 'Helvetica Neue', Arial, sans-serif", title: { weight: 700, tracking: '0.05em', upper: true }, radius: 2, scheme: 'light',
  },
  swatch: ['#6b3a1e', '#b4451f', '#e07b22', '#e9b23a'],
  light: 'place', exposure: 1.15,
  camera: { pitch: 1.05, tallPitch: 1.1, maxPitch: 1.38, zoomMin: 4.5, free: { reach: 40, low: -13, high: 30, zoomMax: 78 }, room: { radius: 74, pitch: 1.31 }, clearance: 0.6 },
  voice,
  async create(ctx) {
    const fonts = Promise.all(FACES.map((f) => document.fonts.load(f))).catch(() => []);
    const [c, b] = await Promise.all([picture(couple), picture(boxArt), Promise.race([fonts, new Promise((r) => { setTimeout(r, 2500); })])]);
    const atlas = printAtlas({ couple: c, box: b }, ctx.tier === 'low');
    await breathe();
    return createTienda(ctx, atlas);
  },
};
export const worlds: Record<string, World> = { tienda };

async function createTienda(ctx: WorldContext, atlas: Atlas): Promise<WorldScene> {
  const { scene, tier } = ctx, bin = new Bin(), root = new Group(), lens = ctx.camera.camera, low = tier === 'low';
  bin.add(atlas);
  scene.fog = new Fog(FOG.color, FOG.near, FOG.far);
  scene.background = new Color(FOG.color);
  scene.environment = studio(ctx.renderer, '#8a826c', '#6b5a44', [
    // Rows of tubes overhead, which the lacquer draws out into long pale bars.
    ...[-2, -1, 0, 1, 2].map((i) => ({ color: '#f6faee', level: 1.5, bearing: i * 32, height: 62 - 9 * Math.abs(i), w: 4.6, h: 1.1 })),
    ...[-2, -1, 0, 1, 2].map((i) => ({ color: '#f2f6ea', level: 1.3, bearing: 180 + i * 34, height: 50 - 7 * Math.abs(i), w: 4.2, h: 1 })),
    { color: '#5a4632', level: 0.6, bearing: 50, height: 4, w: 9, h: 2.4 }, { color: '#5a4632', level: 0.6, bearing: -130, height: 4, w: 9, h: 2.4 },
  ], 0.02);
  scene.environmentIntensity = 0.62;
  // The side lamps are kept faint: they sit low, and the lacquer would throw them back as glare.
  const light = lamps({ ambient: ['#fff4e2', 0.06], hemisphere: ['#eef3e2', '#7a5e44', 0.42], key: ['#fbf6e4', 0.86], fill: ['#fff0da', 0.05], back: ['#e4eee4', 0.025], from: [6, 14, 4.5], softness: 4 }, ctx.layout, ctx.shadowSize);
  root.add(light);

  // ---------------------------------------------------------------- the room
  const { room, shade } = buildStore(atlas, low ? 4 : 7, { low: 130, mid: 230, high: 320 }[tier]);
  bin.add(room); bin.add(shade);
  await breathe();
  const print = bin.add(faded(new MeshBasicMaterial({ map: atlas.texture, vertexColors: true, toneMapped: false })));
  const store = new Mesh(room, print);
  const random = seeded(12), tiles = bin.add(floorTiles(random, low ? 512 : 1024)), above = bin.add(ceilingTiles(random, low ? 256 : 512));
  above.repeat.set((2 * EAST) / LAMP.dx, (FRONT - BACK) / LAMP.dz);
  // A fixture hangs squarely over the table.
  above.offset.set(0.5 - EAST / LAMP.dx, 0.5 - (FRONT / LAMP.dz) % 1);
  const floorLook = bin.add(floorMaterial(tiles, shade)), ceilingLook = bin.add(new MeshBasicMaterial({ map: above, toneMapped: false }));
  const middle = (BACK + FRONT) / 2, floor = new Mesh(bin.add(new PlaneGeometry(2 * EAST, FRONT - BACK).rotateX(-Math.PI / 2).translate(0, FLOOR, middle)), floorLook);
  const ceiling = new Mesh(bin.add(new PlaneGeometry(2 * EAST, FRONT - BACK).rotateX(Math.PI / 2).translate(0, CEIL, middle)), ceilingLook);
  const tube = new BadTube(0), clock = bin.add(new WallClock()), sets = bin.add(new Televisions([[45, FLOOR + 10.6, 55.2, 8, 6], [55, FLOOR + 10.6, 55.2, 8, 6], [45, FLOOR + 19.2, 55.2, 8, 6], [55, FLOOR + 19.2, 55.2, 8, 6], [34, FLOOR + 7, 60.9, 10, 7.5]], Math.PI));
  bin.tree(tube.root);
  root.add(store, floor, ceiling, tube.root, clock.mesh, sets.mesh);
  const cabinets = new Mesher(atlas.cell('white'));
  for (const [x, y] of [[45, 6], [55, 6], [45, 14.6], [55, 14.6]] as const) {
    cabinets.box(x, FLOOR + y, 59.4, 9.6, 8, 8, { color: '#5c3a21', shade: 0.95 });
    cabinets.sheet(x, FLOOR + y + 4.2, 55.3, 8.8, 7.2, Math.PI, atlas.cell('white'), 0.9, '#1c1712');
  }
  cabinets.box(34, FLOOR, 65, 15, 13, 8, { color: '#6b4329' }); cabinets.sheet(34, FLOOR + 7, 60.95, 11, 8.6, Math.PI, atlas.cell('white'), 0.9, '#1c1712');
  root.add(new Mesh(bin.add(cabinets.build()), print));

  // The advertisement. It fades when it would stand between you and the game.
  const poster = new Mesher(atlas.cell('white')), turn = Math.atan2(-36, -24), sx = Math.sin(turn), cz = Math.cos(turn);
  poster.sheet(36 + sx * 0.2, FLOOR + 21, 24 + cz * 0.2, 15, 33.4, turn, atlas.cell('couple')); poster.sheet(36 - sx * 0.2, FLOOR + 21, 24 - cz * 0.2, 15, 33.4, turn + Math.PI, atlas.cell('white'), 0.8, '#a98f68');
  poster.box(36, FLOOR, 24, 15.4, 4.3, 5, { yaw: turn, front: atlas.cell('standee'), color: '#e2d6ba' });
  const posterLook = bin.add(faded(new MeshBasicMaterial({ map: atlas.texture, vertexColors: true, toneMapped: false, transparent: true }))), standee = new Mesh(bin.add(poster.build()), posterLook);
  root.add(standee);

  // --------------------------------------------------------------- the table
  const veneer = await plank({ light: '#6b4429', dark: '#3f2614', figure: '#523320', rings: 19 }, 51), grain = bin.add(painted(1024, 512, (g) => g.drawImage(veneer, 0, 0)));
  grain.wrapS = grain.wrapT = MirroredRepeatWrapping;
  const formica = bin.add(new MeshStandardMaterial({ map: grain, roughness: 0.46, envMapIntensity: 0.5 }));
  const metal = bin.add(new MeshStandardMaterial({ color: 0xcfcdc6, metalness: 0.9, roughness: 0.2, envMapIntensity: 1.7 }));
  const paper = bin.add(low ? new MeshStandardMaterial({ map: atlas.texture, vertexColors: true, roughness: 0.7, envMapIntensity: 0.35 }) : new MeshPhysicalMaterial({ map: atlas.texture, vertexColors: true, roughness: 0.62, clearcoat: 0.25, clearcoatRoughness: 0.4, envMapIntensity: 0.45 }));
  await breathe();
  const wood = await woodSet(ctx.layout, ctx.rules, { tier, woods: ctx.woods, select: 0xffc22e }), table = new Group();
  root.add(wood.root, table);
  const setTable = (l: Layout) => {
    for (const c of [...table.children]) { (c as Mesh).geometry.dispose(); c.removeFromParent(); }
    const w = l.slabX + 15, d = l.slabZ + 5, y = -SLAB, thick = 0.9;
    const top = new Mesh(boardGeometry(w, thick, d).translate(0, y - thick / 2, 0), formica);
    const rim = new BoxGeometry(w + 0.12, 0.62, d + 0.12).translate(0, y - thick / 2, 0), parts: BufferGeometry[] = [rim];
    for (const a of [-1, 1]) for (const b of [-1, 1]) parts.push(new BoxGeometry(0.9, -FLOOR + y - thick, 0.9).translate(a * (w / 2 - 1.2), (FLOOR + y - thick) / 2, b * (d / 2 - 1.2)));
    const steel = new Mesh(mergeGeometries(parts)!, metal), under = new Mesh(boardGeometry(w - 1.6, 0.6, d - 1.6).translate(0, FLOOR + 3.4, 0), formica);
    parts.forEach((p) => p.dispose());
    const props = new Mesh(tableProps(atlas, l, w), paper);
    top.receiveShadow = steel.receiveShadow = under.receiveShadow = props.receiveShadow = true;
    props.castShadow = true;
    table.add(top, steel, under, props);
    (floorLook.uniforms['table']!.value as Vector2).set(w / 2, d / 2);
    // The lamp's shadows reach the end of the table, where the boxes are.
    castShadows(light.key, l, ctx.shadowSize, 4, Math.max(10.5, Math.hypot(l.slabX + 9, l.slabZ) / 2 + 1));
  };
  setTable(ctx.layout);

  const dust = new Dust(), stroll = new Stroll(ctx.camera), still = ctx.reducedMotion;
  root.add(dust.mesh);
  let layout = ctx.layout;
  const rulesOn: RoomObject = { id: 'papers', label: 'Rules', act: 'rules' }, lampsOn: RoomObject = { id: 'lamps', label: 'Lights low', act: 'focus' };
  const sound: RoomObject = { id: 'records', label: 'Sound', act: 'sound' }, worldsOn: RoomObject = { id: 'televisions', label: 'Choose a world', act: 'worlds' };

  let timer = 0, seen = 1, dim = 1, focus = 1;
  return {
    root, pieces: 'solid', piece: wood.piece, hole: wood.hole, gap: wood.gap, marker: woodMarker(ctx.reducedMotion),
    setBoard(l, rules) { layout = l; wood.setBoard(l, rules); setTable(l); },
    onTurn(player) { if (player) stroll.end(); else if (!still) stroll.ready(); },
    onLand(step) { if (!still && !step.crushes && dust.land(step, layout)) ctx.wake(1); },
    crush: crush(still, tier, (lost) => lookOf(lost, ctx.woods()), { value: asideOf(light.key.position) }, bin),
    /** The card and the boxed sets tell the rules; the sets by the records show other places; the lamps overhead go low. */
    object(ray) {
      const x = layout.slabX / 2, z = Math.min(9.4, layout.slabZ - 1) / 2 + 0.3, { origin: o, direction: d } = ray;
      if (enters(ray, x + 1.4, -SLAB, -z, x + 6.7, -SLAB + 2.3, z) || enters(ray, -x - 4.3, -SLAB, -2, -x - 1.9, -SLAB + 2.6, 2)) return rulesOn;
      if (d.z > 0 && enters(ray, 26, FLOOR + 1, 54.6, 60, FLOOR + 23.5, 62)) return worldsOn;
      if (enters(ray, 40, FLOOR, 42, 64, FLOOR + 12, 54)) return sound;
      if (d.y <= 0.02 || !ceiling.visible) return null;
      // Is it one of the fixtures that is met, and near enough to be meant?
      const t = (CEIL - o.y) / d.y, off = (v: number, step: number) => Math.abs(((((v + step / 2) % step) + step) % step) - step / 2);
      return t < 330 && off(o.x + d.x * t, LAMP.dx) < LAMP.w / 2 && off(o.z + d.z * t, LAMP.dz) < LAMP.d / 2 ? lampsOn : null;
    },
    setFocus(on) { focus = on ? 0.42 : 1; ctx.wake(0.6); },
    update(dt, time) {
      const strolling = stroll.update(dt), dusty = dust.update(dt);
      if (lens.far !== 1300) { lens.far = 1300; lens.updateProjectionMatrix(); }
      // From above the ceiling the store is open, like a doll's house.
      ceiling.visible = tube.root.visible = lens.position.y < CEIL - 3;
      // The poster is in the way when it stands nearer than the table and in the same direction.
      const p = lens.position;
      const dx = 36 - p.x, dz = 24 - p.z, near = Math.hypot(dx, dz), far = Math.hypot(p.x, p.z), was = seen;
      const want = near < 13 || (near < far && -(dx * p.x + dz * p.z) > 0.72 * near * far) ? 0 : 1;
      seen += Math.max(-dt / 0.25, Math.min(dt / 0.35, want - seen));
      posterLook.opacity = seen; standee.visible = seen > 0.01;
      if (dim !== focus) {
        dim += Math.max(-dt * 2.4, Math.min(dt * 2.4, focus - dim));
        for (const m of [print, posterLook, ceilingLook]) m.color.setScalar(dim);
        floorLook.uniforms['dim']!.value = sets.mesh.material.uniforms['dim']!.value = dim;
        (scene.fog as Fog).color.set(FOG.color).multiplyScalar(dim); (scene.background as Color).set(FOG.color).multiplyScalar(dim);
      }
      clock.update();
      const flicker = still ? 60 : tube.update(time), news = sets.update(time, still, lens, low ? 0.24 : 0.12);
      const busy = strolling || dusty || seen !== was || seen !== want || dim !== focus || (flicker === 0 && ceiling.visible);
      clearTimeout(timer);
      if (!busy) { const next = Math.min(news || 60, ceiling.visible ? Math.max(1, flicker) : 60, 60); timer = window.setTimeout(() => ctx.wake(), next * 1000); }
      return busy;
    },
    dispose() {
      clearTimeout(timer);
      lens.far = 400; lens.updateProjectionMatrix();
      for (const c of table.children) (c as Mesh).geometry.dispose();
      wood.dispose(); dust.dispose();
      // Its shadow map is a render target, which only the lamp itself lets go of.
      light.key.dispose();
      bin.dispose();
    },
  };
}

/** Does a ray meet this box? */
function enters({ origin: o, direction: d }: Ray, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean {
  let near = 0, far = Infinity;
  for (const [p, v, a, b] of [[o.x, d.x, x0, x1], [o.y, d.y, y0, y1], [o.z, d.z, z0, z1]] as const) { const i = (a - p) / (v || 1e-9), k = (b - p) / (v || 1e-9); near = Math.max(near, Math.min(i, k)); far = Math.min(far, Math.max(i, k)); }
  return near <= far;
}

/** Printed ink a season under fluorescent light: a little of the colour has gone, and what is left leans warm. */
function faded(m: MeshBasicMaterial): MeshBasicMaterial {
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .59, .11))), diffuseColor.rgb, .82) * vec3(1.02, .99, .93);'); };
  return m;
}

/** A slab whose top shows the laminate at its true size, grain running the long way. */
function boardGeometry(w: number, h: number, d: number): BufferGeometry {
  const g = new BoxGeometry(w, h, d), p = g.attributes['position']!, n = g.attributes['normal']!, uv = g.attributes['uv']!;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 9 + 0.2, Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) / 5 : p.getY(i) / 5 + p.getZ(i) / 9);
  return g;
}

/** Two boxed sets at one end, the card at the other; never in front of either player. */
function tableProps(atlas: Atlas, l: Layout, w: number): BufferGeometry {
  const m = new Mesher(atlas.cell('white')), lid = atlas.cell('lid'), end = atlas.cell('games-0-end'), y = -SLAB, x = l.slabX / 2 + 4.05, wide = Math.min(9.4, l.slabZ - 1);
  const pile = (px: number, py: number, pz: number, yaw: number, k = 1) => m.box(px, py, pz, wide, 1.08, wide / 2, { yaw, front: end, back: end, sides: end, top: lid, color: '#3b2618', shade: k });
  pile(x, y, 0.1, -Math.PI / 2 + 0.03); pile(x + 0.12, y + 1.09, -0.15, -Math.PI / 2 - 0.06);
  for (const [a, b, k] of [[-0.24, 0.9, 0], [0.22, -0.4, 0], [-0.23, 0.6, 1.1], [0.24, -0.2, 1.1]] as const) pile(a * w, FLOOR + 3.7 + k, b, a * 0.2, 0.6);
  // Two leaves leaning together.
  const cx = -l.slabX / 2 - 3.1, tw = 3.6, th = 2.7, lean = 0.36, c = atlas.cell('tent'), out = Math.sin(lean) * th, up = Math.cos(lean) * th;
  for (const [side, z] of [[1, 0], [-1, 0]] as const) {
    const at = (a: number, b: number): [number, number, number] => [cx + side * (out * (1 - b)), y + up * b, z - side * a * tw];
    m.quad(at(-0.5, 0), at(0.5, 0), at(0.5, 1), at(-0.5, 1), 0xffffff, c);
    const back = (a: number, b: number): [number, number, number] => { const v = at(a, b); return [v[0] - side * 0.02, v[1], v[2]]; };
    m.quad(back(0.5, 0), back(-0.5, 0), back(-0.5, 1), back(0.5, 1), '#e8dfc8', undefined, [0.7, 0.7, 0.55, 0.55]);
  }
  const g = m.build();
  g.computeVertexNormals();
  return g;
}

/** Waxed vinyl: the tile, the shade of what stands on it, and the ceiling's lights drawn out in the polish. */
function floorMaterial(tiles: ReturnType<typeof floorTiles>, shade: ReturnType<typeof buildStore>['shade']): ShaderMaterial {
  const n = (v: number) => v.toFixed(3);
  return new ShaderMaterial({
    fog: true,
    uniforms: { ...UniformsUtils.clone(UniformsLib.fog), tiles: { value: tiles }, shade: { value: shade }, table: { value: new Vector2(12, 8) }, dim: { value: 1 } },
    vertexShader: `varying vec3 vAt;
      #include <fog_pars_vertex>
      void main() {
        vAt = position; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D tiles, shade; uniform vec2 table; uniform float dim; varying vec3 vAt;
      #include <common>
      #include <fog_pars_fragment>
      float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      vec2 onSheet(vec2 p) { return vec2((p.x + ${n(EAST)}) / ${n(2 * EAST)}, (${n(FRONT)} - p.y) / ${n(FRONT - BACK)}); }
      float bar(float x, float half_, float s) { return smoothstep(-s, s, x + half_) - smoothstep(-s, s, x - half_); }
      void main() {
        vec2 p = vAt.xz, t = floor(p / ${n(TILE)});
        vec3 c = texture2D(tiles, p / ${n(8 * TILE)}).rgb;
        float walk = 1. - step(${n(AISLE)}, min(abs(p.x), abs(p.y)));
        c *= mix(vec3(1.), vec3(.82, .72, .60), walk) * (.95 + .07 * h(t));
        float s = texture2D(shade, onSheet(p)).r;
        // Under the display table: soft from the ceiling's many lights, never black.
        vec2 q = abs(p) - table; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.);
        s = max(s, .78 * smoothstep(13., -7., d));
        c *= mix(vec3(1.), vec3(.30, .24, .19), s);
        // The polish. What is reflected must first pass the shelving.
        vec3 v = normalize(vAt - cameraPosition), r = vec3(v.x, -v.y, v.z);
        float far = ${n(CEIL - FLOOR)} / max(r.y, .02), blur = 2. + .05 * far;
        vec2 up = p + r.xz * far, cell = mod(up + vec2(${n(LAMP.dx / 2)}, ${n(LAMP.dz / 2)}), vec2(${n(LAMP.dx)}, ${n(LAMP.dz)})) - vec2(${n(LAMP.dx / 2)}, ${n(LAMP.dz / 2)});
        float lit = bar(cell.x, ${n(LAMP.w / 2)}, blur) * bar(cell.y, ${n(LAMP.d / 2)}, blur);
        lit = mix(lit, .17, smoothstep(10., 26., blur));
        float open = 1.; for (int i = 1; i <= 9; i++) open = min(open, 1. - texture2D(shade, onSheet(p + r.xz / max(r.y, .02) * float(i) * 3.4)).g);
        float f = .045 + .75 * pow(1. - r.y, 4.);
        c = mix(c, mix(vec3(.16, .11, .07), mix(vec3(.62, .57, .45), vec3(1.25, 1.27, 1.18), lit), open), f * (1. - .7 * s));
        gl_FragColor = vec4(c * dim, 1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
