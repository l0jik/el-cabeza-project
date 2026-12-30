/**
 * Traffic, and not much of it: a few cars on the street and a few in the air, each on an errand of its own. One comes
 * down an avenue, goes straight on or turns at the crossing, and is gone; after a while, never the same while, another
 * sets out. Those that fly climb and sink on the way, pass under the board, and lean into their turns.
 */
import { BoxGeometry, BufferAttribute, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, Vector3, type BufferGeometry, type ShaderMaterial } from 'three';
import { seeded } from '../../scene/kit';

/** How far off they come out of the haze, and how far from the middle a flyer must be down to pass under the board. */
export const RUN = 120, UNDER = 15, LEVEL = 60;
const LIGHTS = 5, ROAD = [1.4, 3.7, 6] as const;

export interface Trip {
  flies: boolean;
  /** Which way it is heading as it comes in, in quarter turns, and the turn it takes: -1 left, 0 none, 1 right. */
  from: number; turn: -1 | 0 | 1;
  /** Right of the avenue's middle, coming and going. */
  lane: readonly [number, number];
  /** Over the street: where it comes from, at the crossing, where it goes. */
  height: readonly [number, number, number];
  /** Radius of the turn. */
  round: number;
  speed: number;
}
export interface Spot { x: number; y: number; z: number; /** Heading, as an angle from +x towards +z. */ way: number; /** Lean, 0 when straight. */ bank: number; /** 0..1 out of the haze. */ seen: number; done: boolean }

export function newTrip(flies: boolean, random: () => number): Trip {
  const rr = (a: number, b: number) => a + (b - a) * random(), turn = random() < (flies ? 0.55 : 0.4) ? (random() < 0.5 ? -1 : 1) : 0, from = Math.floor(random() * 4);
  if (!flies) {
    // The kerb lane turns right, the middle one left.
    const lane = turn > 0 ? ROAD[2] : turn < 0 ? ROAD[0] : ROAD[Math.floor(random() * 3)]!;
    return { flies, from, turn, lane: [lane, lane], height: [0.45, 0.45, 0.45], round: turn > 0 ? 2.6 : 4.5, speed: rr(4.5, 8.5) };
  }
  const end = () => (random() < 0.35 ? rr(5, 11) : rr(13, 30));
  return { flies, from, turn, lane: [rr(1, 8), rr(1, 8)], height: [end(), rr(4, 11.5), end()], round: rr(5, 9), speed: rr(8, 14) };
}

const ease = (t: number) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };

/** Where a trip has got to after `s` of the way. */
export function along(t: Trip, s: number, out: Spot = { x: 0, y: 0, z: 0, way: 0, bank: 0, seen: 0, done: false }): Spot {
  const R = t.round, [a, b] = t.lane, arc = (Math.PI / 2) * R;
  // In the frame of the way it came: f forward, r to the right.
  let f: number, r: number, swing = 0, whole: number, bend = 0;
  if (!t.turn) {
    whole = 2 * RUN; f = s - RUN; r = a + (b - a) * ease((f + 45) / 90);
  } else {
    const k = t.turn, start = (k > 0 ? -b : b) - R, first = start + RUN, end = R + k * a;
    whole = first + arc + (RUN - end);
    if (s < first) { f = s - RUN; r = a; }
    else if (s < first + arc) { swing = (s - first) / R; f = start + R * Math.sin(swing); r = a + k * R * (1 - Math.cos(swing)); bend = Math.min(1, 3 * Math.sin((swing / (Math.PI / 2)) * Math.PI)); }
    else { swing = Math.PI / 2; f = start + R; r = k * (end + s - first - arc); }
    swing *= k;
  }
  const mid = t.turn ? RUN + (t.turn > 0 ? -b : b) - R + arc / 2 : RUN, off = s - mid, [h0, h1, h2] = t.height;
  const g = (t.from * Math.PI) / 2, c = Math.round(Math.cos(g)), n = Math.round(Math.sin(g));
  out.x = f * c - r * n; out.z = f * n + r * c;
  out.y = h1 + ((off < 0 ? h0 : h2) - h1) * ease((Math.abs(off) - UNDER) / (LEVEL - UNDER));
  out.way = g + swing; out.bank = t.flies ? bend * t.turn * 0.5 : 0;
  out.seen = Math.min(1, Math.max(0, Math.min(s, whole - s) / 14)); out.done = s >= whole;
  return out;
}

interface Car { flies: boolean; trip: Trip; s: number; wait: number; tint: number }

export interface Traffic { readonly meshes: InstancedMesh[]; update(dt: number): void }

/** `light` and `hull` are the city's own materials, one for the street and one, if there is one, for its reflection. */
export function buildTraffic(drop: number, lights: readonly ShaderMaterial[], hulls: readonly ShaderMaterial[], few: boolean): Traffic {
  const random = seeded(2049), rr = (a: number, b: number) => a + (b - a) * random();
  const cars: Car[] = Array.from({ length: few ? 12 : 18 }, (_, i) => {
    const flies = i % 3 === 0, trip = newTrip(flies, random);
    // Some are on their way already when the city comes into sight, the others still to come.
    return { flies, trip, s: random() < 0.55 ? rr(0, 2 * RUN) : 0, wait: rr(0, 25), tint: i % 9 === 3 ? 0x6a9dff : 0xffe6c4 };
  });
  for (const c of cars) if (c.s) c.wait = 0;
  const n = cars.length, spot = new PlaneGeometry(2, 2), tint = new InstancedBufferAttribute(new Float32Array(n * LIGHTS * 3), 3).setUsage(DynamicDrawUsage);
  spot.setAttribute('tint', tint).setAttribute('move', new InstancedBufferAttribute(new Float32Array(n * LIGHTS * 4), 4));
  const hull = hullGeometry(), looks = new Float32Array(n * 4);
  cars.forEach((c, i) => looks.set([random(), +c.flies, 0, 1], i * 4));
  hull.setAttribute('look', new InstancedBufferAttribute(looks, 4));
  const make = (g: BufferGeometry, count: number, mats: readonly ShaderMaterial[], order: readonly number[]) => {
    const list = mats.map((m, i) => { const o = new InstancedMesh(g, m, count); o.frustumCulled = false; o.renderOrder = order[i]!; return o; });
    list[0]!.instanceMatrix.setUsage(DynamicDrawUsage);
    for (const o of list.slice(1)) o.instanceMatrix = list[0]!.instanceMatrix;
    return list;
  };
  const glow = make(spot, n * LIGHTS, lights, [-5, -7]), body = make(hull, n, hulls, [-10, -8]);

  const m4 = new Matrix4(), at = new Vector3(), q = new Quaternion(), lean = new Quaternion(), size = new Vector3(), up = new Vector3(0, 1, 0), ahead = new Vector3(1, 0, 0), color = new Color(), p: Spot = { x: 0, y: 0, z: 0, way: 0, bank: 0, seen: 0, done: false };
  const place = () => {
    cars.forEach((c, i) => {
      along(c.trip, c.s, p);
      const seen = c.wait > 0 ? 0 : p.seen, k = c.flies ? 1.15 : 1;
      q.setFromAxisAngle(up, -p.way).multiply(lean.setFromAxisAngle(ahead, p.bank));
      body[0]!.setMatrixAt(i, m4.compose(at.set(p.x, p.y - drop, p.z), q, size.setScalar(seen ? k : 0)));
      // Two in front, two behind, and for those that fly the glow they ride on.
      for (let j = 0; j < LIGHTS; j++) {
        const under = j === 4, front = j < 2;
        at.set(under ? 0 : front ? 1 : -1, under ? -0.3 : 0, under ? 0 : j % 2 ? 0.33 : -0.33).multiplyScalar(k).applyQuaternion(q);
        const r = under ? 1.3 : front ? 0.5 : 0.42, o = i * LIGHTS + j;
        glow[0]!.setMatrixAt(o, m4.makeScale(r, r, r).setPosition(p.x + at.x, p.y - drop + at.y, p.z + at.z));
        color.set(under ? 0x37c8ff : front ? c.tint : 0xff1c1c).multiplyScalar(seen * (under ? (c.flies ? 0.4 : 0) : front ? 0.85 : 0.65));
        tint.setXYZ(o, color.r, color.g, color.b);
      }
    });
    glow[0]!.instanceMatrix.needsUpdate = body[0]!.instanceMatrix.needsUpdate = tint.needsUpdate = true;
  };
  place();
  return {
    meshes: [...glow, ...body],
    update(dt) {
      for (const c of cars) {
        if (c.wait > 0) { c.wait -= dt; continue; }
        along(c.trip, c.s, p);
        // Cars brake for the bend; those in the air only a little.
        const near = c.trip.turn ? Math.max(0, 1 - Math.abs(c.s - RUN) / 22) : 0;
        c.s += dt * c.trip.speed * (1 - near * (c.flies ? 0.25 : 0.5));
        // Then nothing for a while: mostly short, now and then long.
        if (p.done) { c.trip = newTrip(c.flies, random); c.s = 0; c.wait = 2 - Math.log(1 - 0.98 * random()) * 13; }
      }
      place();
    },
  };
}

/** A low wedge with a cabin on it, nose to +x; two boxes with their upper edges drawn in. */
function hullGeometry(): BufferGeometry {
  const box = (l: number, h: number, w: number, y: number, x: number, nose: number, tail: number) => {
    const g = new BoxGeometry(l, h, w), p = g.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) > 0 ? p.getX(i) - nose : p.getX(i) + tail); p.setZ(i, p.getZ(i) * 0.82); }
    return g.translate(x, y, 0);
  };
  const a = box(2, 0.34, 0.86, 0, 0, 0.5, 0.12), b = box(1.1, 0.26, 0.72, 0.3, -0.12, 0.42, 0.25), n = a.getAttribute('position').count;
  const index = [...a.index!.array, ...[...b.index!.array].map((i) => i + n)];
  for (const name of ['position', 'normal', 'uv'] as const) {
    const u = a.getAttribute(name), v = b.getAttribute(name), all = new Float32Array(u.array.length + v.array.length);
    all.set(u.array); all.set(v.array, u.array.length);
    a.setAttribute(name, new BufferAttribute(all, u.itemSize));
  }
  a.setIndex(index);
  return a;
}
