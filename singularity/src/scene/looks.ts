/** Ready-made piece looks for worlds whose pieces are solid blocks. Geometry is shared between all pieces of a shape. */
import {
  BackSide, BufferAttribute, BufferGeometry, Color, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial,
  type ColorRepresentation, type Material,
} from 'three';
import type { Piece } from '../core/types';
import { discGeometry, solidEdges, solidGeometry, type SolidOptions } from './solids';
import type { PieceLook } from './world';

const cache = new Map<string, { geometry: BufferGeometry; users: number }>();

/** A shared geometry; give it back with `release`. */
export function shared(key: string, make: () => BufferGeometry): BufferGeometry {
  let e = cache.get(key);
  if (!e) cache.set(key, (e = { geometry: make(), users: 0 }));
  e.users++;
  e.geometry.userData['key'] = key;
  return e.geometry;
}
export function release(g: BufferGeometry): void {
  const key = g.userData['key'] as string, e = cache.get(key);
  if (e && --e.users <= 0) { cache.delete(key); g.dispose(); }
}

export const bodyGeometry = (p: Piece, o: SolidOptions = {}): BufferGeometry =>
  p.type === 'cabeza'
    ? shared(`disc|${JSON.stringify(o)}`, () => discGeometry(o))
    : shared(`${p.w}x${p.h}x${p.z}|${p.vox ?? ''}|${JSON.stringify(o)}`, () => solidGeometry(p, o));

export interface SolidLook {
  /** Shared between pieces unless `own` is set; then it is cloned and may be tinted per piece. */
  body: Material;
  edge?: number;
  detail?: number;
  /** A thin dark (or bright) line round the silhouette, drawn as a slightly larger shell. */
  outline?: { color: ColorRepresentation; width: number };
  /** One-pixel lines along the hard edges. */
  wire?: { color: ColorRepresentation; opacity: number };
  /** Colour of the shell round a selected piece. */
  select?: ColorRepresentation;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

/** Selection is a bright shell round the piece, so it reads in any world and never changes the material. */
export function solidLook(p: Piece, s: SolidLook): PieceLook {
  const mesh = new Group(), used: BufferGeometry[] = [], mine: Material[] = [], opts = { edge: s.edge ?? 0.05, detail: s.detail ?? 3 };
  const take = (g: BufferGeometry) => { used.push(g); return g; };
  const body = new Mesh(take(bodyGeometry(p, opts)), s.body);
  body.castShadow = s.castShadow ?? true;
  body.receiveShadow = s.receiveShadow ?? true;
  mesh.add(body);
  const shell = (color: ColorRepresentation, grow: number, toneMapped: boolean) => {
    const m = new MeshBasicMaterial({ color, side: BackSide, toneMapped });
    mine.push(m);
    const o = new Mesh(take(bodyGeometry(p, { ...opts, grow })), m);
    mesh.add(o);
    return o;
  };
  if (s.outline) shell(s.outline.color, s.outline.width, true);
  if (s.wire) {
    const g = p.type === 'cabeza' ? shared('disc-rings', discRings) : shared(`wire|${p.w}x${p.h}x${p.z}|${p.vox ?? ''}`, () => new BufferGeometry().setAttribute('position', new BufferAttribute(solidEdges(p, 0.001), 3)));
    const m = new LineBasicMaterial({ color: s.wire.color, transparent: true, opacity: s.wire.opacity });
    mine.push(m);
    const lines = new LineSegments(take(g), m);
    lines.renderOrder = 2;
    mesh.add(lines);
  }
  let halo: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
  const base = new Color(s.select ?? 0xffffff);
  return {
    mesh, materials: [s.body, ...mine],
    highlight(level) {
      if (level && !halo) halo = shell(base, 0.035, false);
      if (!halo) return;
      halo.visible = level > 0;
      halo.scale.setScalar(1);
      halo.material.color.copy(base).multiplyScalar(level === 2 ? 1 : 0.55);
    },
    dispose() { used.forEach(release); mine.forEach((m) => m.dispose()); },
  };
}

function discRings(): BufferGeometry {
  const out: number[] = [], r = 0.4335, y = 0.1035, n = 64;
  for (const h of [-y, y]) for (let i = 0; i < n; i++) for (const k of [i, i + 1]) {
    const a = (k / n) * 2 * Math.PI;
    out.push(Math.cos(a) * r, h, Math.sin(a) * r);
  }
  return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(out), 3));
}
