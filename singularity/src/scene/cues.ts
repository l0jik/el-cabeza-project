/** Signs drawn on the board by the game itself, the same in every world: what is refused, what is in danger, where a drag leads. */
import {
  BufferAttribute, BufferGeometry, CatmullRomCurve3, ConeGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, TubeGeometry,
  Vector3, type Object3D,
} from 'three';
import type { Piece, Square } from '../core/types';
import type { Move } from '../game/match';
import { clamp } from './ease';
import { CUBE, Q, type Layout } from './layout';
import { release } from './looks';
import { bodyGeometry } from './looks';
import { topOf } from './table';

export const RED = 0xff3b30, GREEN = 0x2ee59d, AMBER = 0xf2b33d, BLUE = 0x66d9ff;
type Slot = 'refusal' | 'danger' | 'path' | 'zone' | 'focus' | 'replay';

interface Sign { root: Group; alpha: number; to: number }

export class Cues {
  readonly root = new Group();
  #signs = new Map<Slot, Sign>();
  #leaving: Sign[] = [];
  heightAt: ((x: number, z: number) => number) | undefined;

  clear(slot: Slot): void {
    const s = this.#signs.get(slot);
    if (!s) return;
    this.#signs.delete(slot);
    s.to = 0;
    this.#leaving.push(s);
  }

  #put(slot: Slot, parts: Object3D[]): void {
    this.clear(slot);
    const root = new Group();
    root.add(...parts);
    root.traverse((o) => { const m = (o as Mesh).material as MeshBasicMaterial | undefined; if (m) { m.userData['a'] = m.opacity; m.opacity = 0; } });
    this.root.add(root);
    this.#signs.set(slot, { root, alpha: 0, to: 1 });
  }

  /** A cross over what stands in the way. */
  refuse(cells: readonly Square[], top: number, layout: Layout): void {
    if (!cells.length) return;
    const rows = cells.map((c) => c.row), cols = cells.map((c) => c.col);
    const r0 = Math.min(...rows), r1 = Math.max(...rows) + 1, c0 = Math.min(...cols), c1 = Math.max(...cols) + 1;
    const size = Math.min(r1 - r0, c1 - c0) * Q * 0.62, bars = [1, -1].map((s) => {
      const bar = flat(new PlaneGeometry(size * 1.3, 0.12), RED, 0.95, 40);
      bar.rotation.set(-Math.PI / 2, 0, (s * Math.PI) / 4);
      bar.position.set(layout.x((c0 + c1) / 2), top * CUBE + 0.08, layout.z((r0 + r1) / 2));
      return bar;
    });
    this.#put('refusal', bars);
  }

  /** Where a slide being dragged would go. */
  path(m: Move, layout: Layout): void {
    const [ax, , az] = layout.rest(m.from), [bx, , bz] = layout.rest(m.to), dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
    const parts: Object3D[] = [this.#square(m.to, layout, BLUE, 0.24, 38)];
    const L = d + 0.5, w = 0.1, head = 0.36, g = new BufferGeometry();
    const p = [-w, 0, 0, w, 0, 0, w, 0, -(L - head), -w, 0, -(L - head), -0.28, 0, -(L - head), 0.28, 0, -(L - head), 0, 0, -L];
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6]);
    const arrow = flat(g, BLUE, 0.95, 42);
    arrow.position.set(ax, 0.03, az);
    arrow.rotation.y = Math.atan2(-dx, -dz);
    this.#put('path', [...parts, arrow]);
  }

  #square(p: Pick<Piece, 'row' | 'col' | 'w' | 'h'>, layout: Layout, color: number, alpha: number, order = 4): Mesh {
    const m = flat(new PlaneGeometry(p.w * Q - 0.1, p.h * Q - 0.1).rotateX(-Math.PI / 2), color, alpha, order, order < 10);
    const x = layout.x(p.col + p.w / 2), z = layout.z(p.row + p.h / 2);
    m.position.set(x, (this.heightAt?.(x, z) ?? 0) + 0.016, z);
    return m;
  }

  #cross(at: Square, layout: Layout): Mesh[] {
    const x = layout.x(at.col + 0.5), z = layout.z(at.row + 0.5), y = (this.heightAt?.(x, z) ?? 0) + 0.018;
    return [1, -1].map((s) => { const bar = flat(new PlaneGeometry(0.4 * Q, 0.06 * Q).rotateX(-Math.PI / 2), RED, 0.6, 4, true); bar.rotation.y = (s * Math.PI) / 4; bar.position.set(x, y, z); return bar; });
  }

  squares(slot: Slot, list: readonly { at: Square; color: number; alpha: number }[], layout: Layout): void {
    this.#put(slot, list.map((s) => this.#square({ ...s.at, w: 1, h: 1 }, layout, s.color, s.alpha)));
  }

  /** Each attacker's way to the Cabeza, and the squares that would be safe. */
  danger(lines: readonly (readonly Move[])[], cabezas: readonly Piece[], escapes: readonly (Square & { safe: boolean })[], layout: Layout): void {
    const parts: Object3D[] = cabezas.map((c) => this.#square(c, layout, RED, 0.5));
    // Told apart by shape as well as by colour: a square to stand on, a small cross where not.
    for (const e of escapes) if (e.safe) parts.push(this.#square({ ...e, w: 1, h: 1 }, layout, GREEN, 0.42)); else parts.push(...this.#cross(e, layout));
    for (const line of lines) {
      const last = line.at(-1);
      if (!last) continue;
      const stops = [line[0]!.from, ...line.map((m) => m.to)].map((p, i) => { const [x, , z] = layout.rest(p); return new Vector3(x, (i === line.length ? 0.2 : topOf(p)) + 0.14, z); });
      for (let i = 0; i + 1 < stops.length; i++) {
        const a = stops[i]!, b = stops[i + 1]!, d = Math.hypot(b.x - a.x, b.z - a.z), end = i + 2 === stops.length;
        if (d < 0.1) continue;
        const mid = a.clone().lerp(b, 0.5);
        mid.y = Math.max(a.y, b.y) + 0.45 + 0.22 * d;
        const curve = new CatmullRomCurve3([a, mid, b]), neck = curve.getPointAt(0.86);
        const tube = flat(new TubeGeometry(new CatmullRomCurve3([a, curve.getPointAt(0.45), neck]), 20, end ? 0.05 : 0.035, 7), RED, 0.92, 8);
        const cone = flat(new ConeGeometry(end ? 0.15 : 0.11, end ? 0.34 : 0.24, 14), RED, 0.92, 8);
        const dir = b.clone().sub(neck).normalize();
        cone.position.copy(neck).addScaledVector(dir, 0.1);
        cone.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir);
        parts.push(tube, cone);
      }
      parts.push(ghost(last.to, layout, RED, 0.3));
    }
    this.#put('danger', parts);
  }

  update(dt: number): boolean {
    let busy = false;
    const set = (s: Sign) => {
      const next = clamp(s.alpha + (s.to > s.alpha ? dt / 0.16 : -dt / 0.13));
      if (next === s.alpha) return;
      s.alpha = next;
      busy = true;
      s.root.traverse((o) => { const m = (o as Mesh).material as MeshBasicMaterial | undefined; if (m) m.opacity = m.userData['a'] * next; });
    };
    this.#signs.forEach(set);
    this.#leaving = this.#leaving.filter((s) => { set(s); if (s.alpha > 0) return true; discard(s.root); return false; });
    return busy;
  }

  dispose(): void { for (const s of [...this.#signs.values(), ...this.#leaving]) discard(s.root); this.#signs.clear(); this.#leaving = []; this.root.removeFromParent(); }
}

export function ghost(p: Piece, layout: Layout, color: number, alpha: number): Mesh {
  const m = flat(bodyGeometry(p, { edge: 0.05, detail: 2 }), color, alpha, 7);
  m.userData['shared'] = true;
  m.position.set(...layout.rest(p));
  return m;
}

function flat(g: BufferGeometry, color: number, opacity: number, order: number, depth = order < 20): Mesh {
  const m = new Mesh(g, new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: depth, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }));
  m.renderOrder = order;
  if (g.index && order === 42) (m.material as MeshBasicMaterial).side = 2;
  return m;
}

function discard(root: Object3D): void {
  root.removeFromParent();
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.geometry) return;
    if (m.userData['shared']) release(m.geometry); else m.geometry.dispose();
    (m.material as MeshBasicMaterial).dispose();
  });
}
