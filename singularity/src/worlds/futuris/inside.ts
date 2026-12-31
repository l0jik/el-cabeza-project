/**
 * A fault that runs from piece to piece. Either the glass thins and its structure is scanned from the foot up, or a wave
 * goes through and takes each piece apart into small cubes and puts it together again. Whatever it adds hangs on the
 * piece, so a piece may be moved in the middle of it.
 */
import { Box3, Vector3, Vector4, type InstancedBufferGeometry, type Material, type Mesh, type MeshPhysicalMaterial } from 'three';
import type { Piece } from '../../core/types';
import { cracked, cubes, inward, type Crack } from './crack';
import { PART } from './layers';
import { structured, type Plane } from './scan';

/** `hull` wears the glass and `depth` what it hides behind itself, `behind`; `crack` is what the lines along its edges know of a wave. */
export interface Body { piece: Piece; hull: Mesh; depth: Mesh; glass: MeshPhysicalMaterial; line: number; behind: Material; crack: Crack }
export type Kind = 'scan' | 'break';
interface Item { body: Body; own: MeshPhysicalMaterial; behind: Material | null; start: number; life: number; plane: Plane; cubes: Mesh<InstancedBufferGeometry, MeshPhysicalMaterial> | null }

/** How much of the glass is gone while its structure shows. */
const THIN = 0.6;

export class Inside {
  readonly #bodies = new Map<string, Body>();
  #items: Item[] = [];
  readonly #box = new Box3();

  enter(b: Body): void { this.#bodies.set(b.piece.id, b); }
  leave(b: Body): void {
    if (this.#bodies.get(b.piece.id) === b) this.#bodies.delete(b.piece.id);
    this.#items = this.#items.filter((i) => (i.body === b ? (this.#end(i), false) : true));
  }

  /** Through these pieces, one after another; returns how long it takes. A wave goes on in each the way it came from the last. */
  run(now: number, ids: readonly string[], gap: number, kind: Kind, random = Math.random): number {
    let last = 0;
    const at = (n: number): Vector3 | null => { const b = this.#bodies.get(ids[n] ?? ''); return b ? b.hull.getWorldPosition(new Vector3()) : null; };
    ids.forEach((id, n) => {
      const body = this.#bodies.get(id);
      if (!body || this.#items.some((i) => i.body === body)) return;
      const breaks = kind === 'break', plane: Plane = { value: new Vector4(0, 0, 0.3, 1) }, own = structured(body.glass.clone(), body.line, plane, body.crack);
      const item: Item = { body, own, behind: null, start: now + n * gap, life: breaks ? 1.05 + 0.2 * random() : 0.8 + 0.3 * random(), plane, cubes: null };
      if (breaks) {
        const from = at(n - 1) ?? at(n)!, to = at(n + 1) ?? at(n)!, way = to.sub(from).setY(0);
        if (way.lengthSq() < 1e-4) way.set(random() - 0.5, 0, random() - 0.5);
        way.normalize().setY((random() < 0.5 ? -1 : 1) * (0.25 + 0.5 * random()));
        const { wave, hull } = body.crack, dir = inward(body.hull, way.normalize());
        wave.value.set(dir.x, dir.y, dir.z, -9); hull.value.w = 100 * random();
        item.behind = cracked(body.behind.clone(), 'futuris-depth', body.crack);
        item.cubes = cubes(body.piece, body.glass, body.line, body.crack, random);
        item.cubes.userData['part'] = PART.bits; item.cubes.visible = false;
        body.hull.add(item.cubes);
      }
      this.#items.push(item);
      last = Math.max(last, n * gap + item.life);
    });
    return last;
  }

  tick(now: number): void {
    if (!this.#items.length) return;
    this.#items = this.#items.filter((i) => {
      const t = (now - i.start) / i.life, { body } = i;
      if (t < 0) return true;
      if (t >= 1) { this.#end(i); return false; }
      body.hull.material = i.own;
      if (i.cubes) {
        body.depth.material = i.behind!;
        // From before the first cell goes to after the last has healed.
        body.crack.wave.value.w = -0.16 + 1.36 * t;
        i.cubes.visible = true;
      } else {
        i.own.opacity = body.glass.opacity * (1 - THIN * Math.sin(Math.PI * t));
        this.#box.setFromObject(body.hull);
        const { min, max } = this.#box;
        i.plane.value.set(min.y - 0.3 + (max.y - min.y + 0.6) * t, Math.min(1, 6 * t, 6 * (1 - t)) * (0.85 + 0.3 * Math.random()), 0.3 + 0.12 * (max.y - min.y), 1);
      }
      return true;
    });
  }

  #end(i: Item): void {
    const { body } = i;
    body.hull.material = body.glass;
    i.own.dispose();
    if (!i.cubes) return;
    body.crack.wave.value.w = -9;
    body.depth.material = body.behind;
    i.behind!.dispose();
    i.cubes.removeFromParent(); i.cubes.geometry.dispose(); i.cubes.material.dispose();
  }
  quench(): void { for (const i of this.#items) this.#end(i); this.#items = []; }
  dispose(): void { this.quench(); this.#bodies.clear(); }
}
