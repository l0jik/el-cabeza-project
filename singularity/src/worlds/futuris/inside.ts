/**
 * A fault that runs from piece to piece: the glass thins and either its structure is scanned from
 * the foot up, or some of its volume jumps out of place in small cubes and falls back. Whatever it
 * adds hangs on the piece, so a piece may be moved in the middle of it.
 */
import { Box3, BoxGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, Vector4, type Mesh, type MeshPhysicalMaterial } from 'three';
import type { Piece } from '../../core/types';
import { cellsOf } from '../../scene/solids';
import { CUBE, DISC } from '../../scene/layout';
import { PART } from './layers';
import { structured, type Plane } from './scan';

/** Small cubes along the edge of a unit cube. */
const FINE = 3, GRAIN = CUBE / FINE;

/** Where the small cubes of a piece sit, in its own frame: only where the piece has a body. */
export function grains(p: Piece): [number, number, number][] {
  const out: [number, number, number][] = [];
  if (p.type === 'cabeza') {
    for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) if (Math.hypot(x, z) * 0.17 < DISC.radius - 0.08) out.push([x * 0.17, 0, z * 0.17]);
    return out;
  }
  const { size, list, bounds } = cellsOf(p), n = size.map((s) => Math.round(s / GRAIN));
  for (const c of list) for (let x = 0; x < n[0]!; x++) for (let y = 0; y < n[1]!; y++) for (let z = 0; z < n[2]!; z++)
    out.push([x, y, z].map((v, k) => c[k]! * size[k]! - bounds[k]! / 2 + (v + 0.5) * GRAIN) as [number, number, number]);
  return out;
}

export interface Body { piece: Piece; mesh: Mesh; glass: MeshPhysicalMaterial; line: number }
interface Item { body: Body; own: MeshPhysicalMaterial; start: number; life: number; dip: number; plane: Plane; cubes: InstancedMesh<BoxGeometry, MeshStandardMaterial> | null; u: { value: number } }

export class Inside {
  readonly #bodies = new Map<string, Body>();
  #items: Item[] = [];
  readonly #box = new Box3();

  enter(b: Body): void { this.#bodies.set(b.piece.id, b); }
  leave(b: Body): void {
    if (this.#bodies.get(b.piece.id) === b) this.#bodies.delete(b.piece.id);
    this.#items = this.#items.filter((i) => (i.body === b ? (this.#end(i), false) : true));
  }

  /** Through these pieces, one after another; returns how long it takes. */
  run(now: number, ids: readonly string[], gap: number, random = Math.random): number {
    let last = 0;
    ids.forEach((id, n) => {
      const body = this.#bodies.get(id);
      if (!body || this.#items.some((i) => i.body === body)) return;
      const shatter = random() < 0.5, plane: Plane = { value: new Vector4(0, 0, 0.3, 1) }, own = structured(body.glass.clone(), body.line, plane), u = { value: 0 };
      const item: Item = { body, own, start: now + n * gap, life: shatter ? 0.9 + 0.3 * random() : 0.8 + 0.3 * random(), dip: shatter ? 0.45 : 0.6, plane, cubes: shatter ? this.#shatter(body, u, random) : null, u };
      this.#items.push(item);
      last = Math.max(last, n * gap + item.life);
    });
    return last;
  }

  #shatter(b: Body, u: { value: number }, random: () => number): InstancedMesh<BoxGeometry, MeshStandardMaterial> {
    const all = grains(b.piece), axis = Math.floor(random() * 3), back = random() < 0.5, share = 0.3 + 0.35 * random(), reach = Math.max(...all.map((c) => Math.abs(c[axis]!)), 0.01);
    // Only those that jump are there at all, so the body never looks as if it were made of blocks.
    const some = all.filter(() => random() < share), cubes = some.length ? some : all.slice(0, 1), jump = new Float32Array(cubes.length * 4);
    cubes.forEach((c, i) => {
      for (let k = 0; k < 3; k++) jump[i * 4 + k] = (random() < 0.5 ? -1 : 1) * (0.5 + 0.9 * random()) * GRAIN * (b.piece.type === 'cabeza' ? 0.6 : 1);
      const way = (c[axis]! / reach + 1) / 2;
      jump[i * 4 + 3] = back ? 1 - way : way;
    });
    const side = (b.piece.type === 'cabeza' ? 0.13 : GRAIN) * 0.86, g = new BoxGeometry(side, side, side).setAttribute('jump', new InstancedBufferAttribute(jump, 4)) as BoxGeometry, { glass } = b;
    const m = new MeshStandardMaterial({ color: glass.color, roughness: glass.roughness, metalness: glass.metalness, emissive: b.line, emissiveIntensity: 0.09, transparent: true });
    m.customProgramCacheKey = () => 'futuris-shatter';
    m.onBeforeCompile = (s) => {
      s.uniforms['u'] = u;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 jump; uniform float u;')
        .replace('#include <begin_vertex>', `
          float w = clamp((u - jump.w * .6) / .4, 0., 1.), out_ = sin(3.1416 * w) * exp(-1.6 * w) * 1.7;
          vec3 transformed = position * smoothstep(0., .25, out_) + jump.xyz * out_;`);
    };
    const mesh = new InstancedMesh(g, m, cubes.length), at = new Matrix4();
    cubes.forEach((c, i) => mesh.setMatrixAt(i, at.makeTranslation(...c)));
    mesh.frustumCulled = false; mesh.userData['part'] = PART.bits; mesh.visible = false;
    b.mesh.add(mesh);
    return mesh;
  }

  tick(now: number): void {
    if (!this.#items.length) return;
    this.#items = this.#items.filter((i) => {
      const t = (now - i.start) / i.life, { body } = i;
      if (t < 0) return true;
      if (t >= 1) { this.#end(i); return false; }
      const swell = Math.sin(Math.PI * t);
      i.own.opacity = body.glass.opacity * (1 - i.dip * swell);
      body.mesh.material = i.own;
      i.u.value = t;
      if (i.cubes) i.cubes.visible = true;
      else {
        this.#box.setFromObject(body.mesh);
        const { min, max } = this.#box;
        i.plane.value.set(min.y - 0.3 + (max.y - min.y + 0.6) * t, Math.min(1, 6 * t, 6 * (1 - t)) * (0.85 + 0.3 * Math.random()), 0.3 + 0.12 * (max.y - min.y), 1);
      }
      return true;
    });
  }

  #end(i: Item): void {
    i.body.mesh.material = i.body.glass;
    i.own.dispose();
    if (i.cubes) { i.cubes.removeFromParent(); i.cubes.geometry.dispose(); i.cubes.material.dispose(); i.cubes.dispose(); }
  }
  quench(): void { for (const i of this.#items) this.#end(i); this.#items = []; }
  dispose(): void { this.quench(); this.#bodies.clear(); }
}
