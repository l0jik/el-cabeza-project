/** Three opening scenes, each a pure function of time. */
import { AmbientLight, Color, CylinderGeometry, DirectionalLight, Fog, HemisphereLight, InstancedMesh, LineBasicMaterial, LineSegments, BufferGeometry, Float32BufferAttribute, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, Vector3, type Object3D } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { E, N, S, W } from '../src/core/directions';
import type { Piece } from '../src/core/types';
import { classicOpening } from '../src/game/setup';
import { CUBE, DISC, Layout, Q } from '../src/scene/layout';
import { motionOf } from '../src/scene/motion';

export interface Opening { scene: Scene; camera: PerspectiveCamera; at(t: number): void; fit(aspect: number): void; dispose(): void }

const clamp = (x: number) => Math.max(0, Math.min(1, x)), smooth = (t: number) => t * t * (3 - 2 * t), out = (t: number) => 1 - (1 - t) ** 3;
const pos = new Vector3(), rot = new Quaternion(), m4 = new Matrix4(), one = new Vector3(1, 1, 1);

/** Where a block stands after rolling over one of its edges. */
function rolled(p: Piece, k: number): Piece {
  if (k === E || k === W) return { ...p, w: p.z, z: p.w, col: k === E ? p.col + p.w : p.col - p.z };
  return { ...p, h: p.z, z: p.h, row: k === S ? p.row + p.h : p.row - p.z };
}
/** A run of rolls that ends with a piece in its place, standing as it should. */
class Run {
  readonly #legs: { move: ReturnType<typeof motionOf>; stood: Quaternion }[] = [];
  constructor(layout: Layout, end: Piece, key: number, steps: number) {
    const way = [end], back = (key + 4) & 7;
    for (let i = 0; i < steps; i++) way.unshift(end.type === 'cabeza' ? { ...way[0]!, row: way[0]!.row + (back === S ? 1 : back === N ? -1 : 0) } : rolled(way[0]!, back));
    // The mesh is made as it stands at the end, so its turns are counted from there.
    const stood = new Quaternion();
    for (let i = steps - 1; i >= 0; i--) {
      const move = motionOf(layout, way[i]!, way[i + 1]!, key);
      move.at(1, pos, rot);
      stood.premultiply(rot.clone().invert());
      this.#legs.unshift({ move, stood: stood.clone() });
    }
  }
  /** `s` counts rolls: 2.5 is half way through the third. */
  put(o: Object3D, s: number): void {
    const i = Math.min(this.#legs.length - 1, Math.max(0, Math.floor(s))), leg = this.#legs[i]!;
    leg.move.at(clamp(s - i), pos, rot);
    o.position.copy(pos); o.quaternion.copy(rot).multiply(leg.stood);
  }
}

function stage(ground: number, fog: [number, number] | null): { scene: Scene; camera: PerspectiveCamera; sun: DirectionalLight; dispose(): void } {
  const scene = new Scene(), camera = new PerspectiveCamera(30, 1, 0.5, 200), sun = new DirectionalLight(0xffffff, 2.6);
  scene.background = new Color(ground);
  if (fog) scene.fog = new Fog(ground, ...fog);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  return { scene, camera, sun, dispose: () => { scene.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); for (const x of [m.material ?? []].flat()) x.dispose(); }); sun.dispose(); } };
}
const reach = (sun: DirectionalLight, half: number) => { const c = sun.shadow.camera; c.left = c.bottom = -half; c.right = c.top = half; c.near = 1; c.far = 90; c.updateProjectionMatrix(); };
const floor = (color: number, size = 400) => { const m = new Mesh(new PlaneGeometry(size, size).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color, roughness: 1 })); m.receiveShadow = true; return m; };
const lines = (list: number[], color: number, opacity: number) => new LineSegments(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(list, 3)), new LineBasicMaterial({ color, transparent: true, opacity }));
const block = (p: Piece, material: MeshStandardMaterial) => {
  const g = p.type === 'cabeza' ? new CylinderGeometry(DISC.radius, DISC.radius, DISC.height, 64) : new RoundedBoxGeometry(p.w * CUBE, p.z * CUBE, p.h * CUBE, 3, 0.035);
  const m = new Mesh(g, material); m.castShadow = m.receiveShadow = true; return m;
};

/** The pieces come in from either side and take their places. */
export function board(): Opening {
  const s = stage(0x3c5a55, [34, 70]), layout = new Layout(10, 10), { scene, camera, sun } = s;
  sun.position.set(-13, 15, 6); sun.color.set(0xfff0dc); reach(sun, 17);
  scene.add(new HemisphereLight(0xeef4fa, 0x4a625c, 1.35), floor(0x3c5a55));
  const slab = new Mesh(new RoundedBoxGeometry(layout.slabX, 0.5, layout.slabZ, 3, 0.05), new MeshStandardMaterial({ color: 0x86a098, roughness: 0.92 }));
  slab.position.y = -0.25; slab.castShadow = slab.receiveShadow = true;
  const cut: number[] = [], hw = layout.width / 2, hd = layout.depth / 2;
  for (let i = 0; i <= 10; i++) cut.push(layout.x(i), 0.004, -hd, layout.x(i), 0.004, hd, -hw, 0.004, layout.z(i), hw, 0.004, layout.z(i));
  scene.add(slab, lines(cut, 0x3c5a55, 0.75));
  // The floor outside is level with the board, so what comes in rolls on.
  scene.children.find((o) => o instanceof Mesh && o !== slab)!.position.y = -0.012;
  const pale = new MeshStandardMaterial({ color: 0xf1ebdd, roughness: 0.72 }), dark = new MeshStandardMaterial({ color: 0x232524, roughness: 0.6 });
  const cast = classicOpening(10, 10).map((p) => ({ p, mesh: block(p, p.owner === 'light' ? pale : dark) }));
  const order = (p: Piece) => (p.type === 'opa' ? 0 : p.type === 'cabeza' ? 5 : p.type === 'turrito' ? 3.4 : p.col < 5 ? 1.4 : 2.2);
  const runs = cast.map(({ p, mesh }) => { scene.add(mesh); const steps = p.type === 'cabeza' || p.type === 'turrito' ? 13 : p.type === 'opa' ? 5 : 6; return { mesh, run: new Run(layout, p, p.owner === 'light' ? N : S, steps), steps, from: 0.1 + order(p) * 0.36 + (p.owner === 'light' ? 0 : 0.18), for: p.w === 1 && p.h === 1 ? 2.8 : 2.3 }; });
  let near = 1;
  return {
    ...s,
    fit: (a) => { near = a < 0.8 ? 1.42 : a < 1.2 ? 1.05 : 0.8; },
    at: (t) => {
      for (const r of runs) { const u = clamp((t - r.from) / r.for); r.run.put(r.mesh, out(u) * r.steps); }
      const u = smooth(clamp(t / 6)), a = 0.62 - 0.4 * u + Math.sin(t * 0.11) * 0.03 * u, up = 0.34 + 0.32 * u, d = (24 + 3.5 * u) * near;
      camera.position.set(Math.sin(a) * Math.cos(up) * d, Math.sin(up) * d, Math.cos(a) * Math.cos(up) * d);
      camera.lookAt(0, 0.2, 0);
    },
  };
}

/** One tall block, rolling for as long as it is watched. */
export function roll(): Opening {
  const s = stage(0xe4dfd4, [16, 46]), layout = new Layout(0, 0), { scene, camera, sun } = s;
  sun.color.set(0xffe9cf); sun.intensity = 2.5; reach(sun, 12);
  const ground = floor(0xe4dfd4), mesh = block({ id: '', type: 'flaco', owner: 'dark', row: 0, col: 0, w: 1, h: 1, z: 2 }, new MeshStandardMaterial({ color: 0x24211f, roughness: 0.55 }));
  scene.add(new HemisphereLight(0xf4f7ff, 0xcfc4b2, 1.5), ground, mesh);
  const grid: number[] = [];
  for (let i = -40; i <= 40; i++) grid.push(i * Q, 0.004, -40 * Q, i * Q, 0.004, 40 * Q, -40 * Q, 0.004, i * Q, 40 * Q, 0.004, i * Q);
  const net = lines(grid, 0x8d8370, 0.75); scene.add(net);
  // Standing, lying, standing: three squares for every two rolls.
  const up: Piece = { id: '', type: 'flaco', owner: 'dark', row: 0, col: 0, w: 1, h: 1, z: 2 }, flat = rolled(up, E), PACE = 1.15;
  const first = motionOf(layout, up, flat, E), second = motionOf(layout, flat, rolled(flat, E), E), half = new Quaternion();
  first.at(1, pos, half);
  let side = 0, back = 1;
  return {
    ...s,
    fit: (a) => { back = a < 0.8 ? 1.5 : 1; side = a < 0.8 ? 0 : 1.9; },
    at: (t) => {
      const beat = t / PACE, pair = Math.floor(beat / 2), in_ = beat - pair * 2, x0 = pair * 3 * Q;
      // It gathers, tips and comes to rest, then a breath.
      const u = clamp((in_ % 1) / 0.82);
      if (in_ < 1) { first.at(u, pos, rot); mesh.quaternion.copy(rot); } else { second.at(u, pos, rot); mesh.quaternion.copy(rot).multiply(half); }
      mesh.position.copy(pos); mesh.position.x += x0;
      const x = (beat * 1.5 + 0.2) * Q;
      net.position.x = Math.round(x / Q) * Q; ground.position.x = x;
      sun.position.set(x - 9, 7.5, -7); sun.target.position.set(x, 0, 0);
      const a = 0.5 + Math.sin(t * 0.07) * 0.22, d = 11 * back;
      camera.position.set(x + Math.sin(a) * d - side, 4.6 * back, Math.cos(a) * d); camera.lookAt(x - side, back > 1 ? 1 : 1.1, 0);
    },
  };
}

const LETTERS: Record<string, string[]> = {
  C: ['####', '#...', '#...', '#...', '####'], A: ['####', '#..#', '####', '#..#', '#..#'], B: ['###.', '#..#', '###.', '#..#', '###.'],
  L: ['#...', '#...', '#...', '#...', '####'], E: ['####', '#...', '###.', '#...', '####'], Z: ['####', '...#', '.##.', '#...', '####'],
};
/** Rows of cubes roll in and stop as the name. */
export function word(): Opening {
  const s = stage(0xa63a2b, null), { scene, camera, sun } = s;
  sun.position.set(-14, 17, -9); sun.color.set(0xfff2e0); sun.intensity = 2.9;
  scene.add(new AmbientLight(0xffe4d8, 1.35), floor(0xb4402f));
  const material = new MeshStandardMaterial({ color: 0xfbf1df, roughness: 0.7 }), geometry = new RoundedBoxGeometry(CUBE, CUBE, CUBE, 2, 0.03);
  let mesh: InstancedMesh | null = null, cells: [number, number][] = [], wide = 0, deep = 0, aspect = 1;
  const FAR = 16, turned = new Quaternion(), hinge = new Vector3(), Z = new Vector3(0, 0, 1);
  const set = (rows: string[]) => {
    cells = []; wide = 0;
    rows.forEach((text, line) => [...text].forEach((ch, i) => LETTERS[ch]!.forEach((r, y) => [...r].forEach((c, x) => { if (c === '#') cells.push([i * 5 + x, line * 6.4 + y]); }))));
    for (const t of rows) wide = Math.max(wide, t.length * 5 - 1);
    deep = (rows.length - 1) * 6.4 + 5;
    if (mesh) { scene.remove(mesh); mesh.dispose(); }
    mesh = new InstancedMesh(geometry, material, cells.length); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
    reach(sun, Math.max(wide, deep) * 0.75 + 3);
  };
  return {
    ...s,
    fit: (a) => { aspect = a; set(a < 0.8 ? ['EL', 'CA', 'BE', 'ZA'] : a < 1.35 ? ['EL', 'CAB', 'EZA'] : ['EL', 'CABEZA']); },
    at: (t) => {
      cells.forEach(([x, y], i) => {
        // Every row goes together, so no cube ever meets another; one row from the left, the next from the right.
        const line = Math.round(y), way = line % 2 ? 1 : -1, u = clamp((t - 0.15 - (line % 6) * 0.16 - Math.floor(y / 6.4) * 0.3) / 3.1), left = FAR * (1 - out(u)) * (wide > 20 ? 2 : 1), whole = Math.ceil(left - 1e-9), part = whole - left;
        const cx = (x - wide / 2 + 0.5 - way * whole) * Q, cz = (y - deep / 2 + 0.5) * Q, angle = (part * Math.PI) / 2;
        // About the lower edge on the way it is going; the gap between squares is made up as it goes.
        hinge.set(cx + (way * CUBE) / 2, 0, cz);
        turned.setFromAxisAngle(Z, -way * angle);
        pos.set((-way * CUBE) / 2, CUBE / 2, 0).applyQuaternion(turned).add(hinge); pos.x += way * (Q - CUBE) * part;
        mesh!.setMatrixAt(i, m4.compose(pos, turned, one));
      });
      mesh!.instanceMatrix.needsUpdate = true;
      const tan = Math.tan((camera.fov * Math.PI) / 360), need = Math.max(((wide + 3) * Q) / 2 / (tan * aspect), ((deep + 5) * Q) / 2 / tan) * 1.06, u = smooth(clamp(t / 4.5)), lean = 0.5 - 0.2 * u;
      camera.position.set(Math.sin(t * 0.13) * 0.6 * u, Math.cos(lean) * need, Math.sin(lean) * need + 1);
      camera.lookAt(0, 0, 1.2);
    },
  };
}
