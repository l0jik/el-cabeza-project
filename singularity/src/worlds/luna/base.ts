/** What stands and moves round the board: a lander, solar rows, a dish, boulders, walkers, and a rover that never quite settles. */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, CircleGeometry, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, LatheGeometry, Matrix4,
  Mesh, MeshBasicMaterial, Sphere, type Ray, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from '../../scene/kit';
import type { Layout } from '../../scene/layout';
import type { RoomObject, Tier } from '../../scene/world';
import { person, type Pose } from './buildings';
import { matrix, paintwork, Parts } from './parts';
import type { Terrain } from './terrain';

const SPEED = 0.17, WALK = 0.11, STOPS = 5, STEPS = 720, ROVER = 0.55, PERSON = 0.12;
interface Spot { x: number; z: number; r: number }

export class Base {
  readonly root = new Group();
  readonly #matte = paintwork(0.6, 0.12);
  readonly #metal = paintwork(0.34, 0.85);
  readonly #beacon = { value: 0 };
  readonly #stone = new MeshStandardMaterial({ color: 0x57534c, roughness: 1 });
  readonly #roverSkin = this.#roverPaint();
  readonly #terrain: Terrain;
  #path!: Float32Array;
  #length!: number;
  #rover!: Mesh;
  #crew!: Record<'walk' | 'stride' | 'kneel', Mesh>;
  #shadow!: Mesh;
  #small!: Mesh;
  #along = 0;
  #speed = 0;
  /** Seconds into a stop, or -1 while driving. */
  #stop = -1;
  /** What can be touched, and round what. */
  readonly #things: { round: Sphere; id: 'lander' | 'dish' | 'rover' }[] = [];

  constructor(terrain: Terrain) { this.#terrain = terrain; }

  /** Puts everything up, in short steps: run it through to the end before driving. */
  *build(layout: Layout, sun: Vector3, tier: Tier): Generator<void> {
    const terrain = this.#terrain;
    const X = layout.slabX / 2, Z = layout.slabZ / 2, y = terrain.heightAt, random = seeded(2024), range = (a: number, b: number) => a + (b - a) * random();
    const matte = new Parts(), metal = new Parts(), spots: Spot[] = [], off = (x: number, z: number) => Math.max(Math.abs(x) - X, Math.abs(z) - Z);

    // The lander, on its pad.
    {
      const x = -X - 4.4, z = -Math.min(2.2, Z * 0.4), at = matrix([x, y(x, z), z], [0, -0.5, 0], 0.62);
      spots.push({ x, z, r: 1.1 });
      this.#things.push({ round: new Sphere(new Vector3(x, y(x, z) + 0.35, z), 0.75), id: 'lander' });
      matte.frame = metal.frame = at;
      matte.add(new CylinderGeometry(1.1, 1.2, 0.05, 40), 0x9d9a92, [0, 0, 0]).add(new TorusGeometry(0.95, 0.022, 6, 48).rotateX(Math.PI / 2), 0xff7a1a, [0, 0.035, 0], undefined, undefined, 1.2);
      metal.add(new CylinderGeometry(0.36, 0.33, 0.27, 8), 0xd9a531, [0, 0.42, 0], [0, Math.PI / 8, 0]).add(new CylinderGeometry(0.1, 0.17, 0.13, 14, 1, true), 0x8d8f94, [0, 0.24, 0]);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * 2 * Math.PI + Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
        metal.add(new CylinderGeometry(0.014, 0.014, 0.62, 6), 0xd9a531, [c * 0.46, 0.27, s * 0.46], [s * 0.5, 0, -c * 0.5]).add(new CylinderGeometry(0.009, 0.009, 0.34, 5), 0xc4c8ce, [c * 0.42, 0.2, s * 0.42], [s * -0.95, 0, c * 0.95]);
        metal.add(new CylinderGeometry(0.075, 0.085, 0.025, 14), 0xc4c8ce, [c * 0.61, 0.04, s * 0.61]);
      }
      matte.add(new BoxGeometry(0.46, 0.3, 0.4), 0xb8bcc2, [0, 0.7, 0]).add(new CylinderGeometry(0.17, 0.2, 0.12, 8), 0xa9adb3, [0, 0.9, 0]).add(new BoxGeometry(0.2, 0.14, 0.05), 0x1c2026, [0, 0.72, 0.2]);
      matte.add(new SphereGeometry(0.022, 8, 6), 0xff3a2a, [0.24, 0.72, 0.21], undefined, undefined, 3).add(new SphereGeometry(0.022, 8, 6), 0x5aff7a, [-0.24, 0.72, 0.21], undefined, undefined, 3);
      metal.add(new LatheGeometry([[0, 0], [0.06, 0.012], [0.1, 0.04], [0.096, 0.042], [0.056, 0.016], [0, 0.004]].map(([r, h]) => new Vector2(r, h)), 16), 0xe2e4e6, [0.15, 1.0, 0], [0.5, 0.4, 0]);
    }
    yield;
    // Solar rows, tilted to the low sun.
    const face = Math.atan2(sun.x, sun.z);
    for (const [x0, z0, cols, rows] of [[-X - 6.2, Z - 0.6, 5, 4], [X + 2.2, -Z - 4.6, 6, 3]] as const) for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = x0 + j * 0.62, z = z0 + i * 0.5, h = y(x, z);
      if (!i && !j) spots.push({ x: x0 + (rows - 1) * 0.31, z: z0 + (cols - 1) * 0.25, r: Math.max(rows * 0.31, cols * 0.25) + 0.3 });
      matte.frame = metal.frame = matrix([x, h, z], [0, face, 0]);
      matte.add(new BoxGeometry(0.02, 0.24, 0.02), 0xc8ccd0, [0, 0.1, 0]).add(new BoxGeometry(0.45, 0.014, 0.33), 0xb4b9c0, [0, 0.225, 0], [0.86, 0, 0]);
      for (const u of [-1, 0, 1]) for (const v of [-1, 1]) metal.add(new BoxGeometry(0.135, 0.006, 0.145), 0x1b3a8c, [u * 0.145, 0.225 + 0.0085 - v * 0.0588, v * 0.0505 + 0.006], [0.86, 0, 0]);
    }
    yield;
    // The big dish, turned to the Earth.
    {
      const x = X + 4, z = Z * 0.3, k = 1.5;
      spots.push({ x, z, r: 1.1 });
      this.#things.push({ round: new Sphere(new Vector3(x, y(x, z) + 1.2, z), 1.05), id: 'dish' });
      matte.frame = matrix([x, y(x, z), z], [0, 0, 0], k);
      matte.add(new CylinderGeometry(0.05, 0.1, 0.95, 12), 0xc9cdd2, [0, 0.45, 0]).add(new CylinderGeometry(0.16, 0.2, 0.06, 16), 0x9a9da3, [0, 0.02, 0]);
      matte.frame.multiply(matrix([0, 0.96, 0], [0.95, Math.PI - 0.27, 0]));
      matte.add(new LatheGeometry([[0, 0], [0.2, 0.03], [0.4, 0.12], [0.56, 0.25], [0.555, 0.262], [0.395, 0.134], [0.195, 0.044], [0, 0.014]].map(([r, h]) => new Vector2(r, h)), 40), 0xe6e8eb);
      matte.add(new SphereGeometry(0.03, 8, 6), 0xd0d3d8, [0, 0.36, 0]);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * 2 * Math.PI; matte.add(new CylinderGeometry(0.006, 0.006, 0.36, 4), 0xc9cdd2, [Math.sin(a) * 0.13, 0.22, Math.cos(a) * 0.13], [-0.72, a, 0]); }
    }
    yield;
    // Two out for a walk, their prints behind them.
    const prints: Matrix4[] = [], walkers = [[-X - 3.3, -0.4, -0.5, 0.35, 0xff7a1a], [-X - 1.6, Z + 1.2, 0.9, -0.5, 0xff7a1a], [X + 1.6, 1.4, -0.6, -0.9, 0xe0b030]] as const;
    walkers.forEach(([x, z, dx, dz, band], i) => {
      const ry = Math.atan2(dx, dz), l = Math.hypot(dx, dz);
      spots.push({ x, z, r: 0.25 });
      matte.frame = matrix([x, y(x, z), z], [0, ry, 0], PERSON * (0.95 + 0.05 * i));
      person(matte, i % 2 ? 'stride' : 'walk', 0xe4e7ea, 0, true);
      matte.add(new BoxGeometry(0.245, 0.05, 0.125), band, [0, 0.72, -0.13]);
      for (let k = 1; k < 34; k++) { const t = k * 0.055, s = (k % 2 ? 1 : -1) * 0.017, bend = 0.12 * Math.sin(t * 1.4), px = x - (dx / l) * t + (dz / l) * (s + bend), pz = z - (dz / l) * t - (dx / l) * (s + bend); prints.push(matrix([px, y(px, pz) + 0.006, pz], [0, ry, 0], [1, 1, 1.8])); }
    });
    yield;

    this.#path = yield* this.#lay(X, Z, spots, tier);
    this.#length = this.#path[this.#path.length - 1]!;
    const near = (x: number, z: number, r: number) => { for (let i = 0; i < STEPS; i += 3) if (Math.hypot(this.#path[i * 3]! - x, this.#path[i * 3 + 1]! - z) < r) return true; return false; };

    yield;
    const rock = new IcosahedronGeometry(1, 2);
    rock.deleteAttribute('uv'); rock.deleteAttribute('normal');
    const stone = mergeVertices(rock), p = stone.attributes['position'] as BufferAttribute, v = new Vector3();
    rock.dispose();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 0.82 + 0.16 * Math.sin(v.x * 3.1 + 1) * Math.sin(v.y * 2.7 + 2) + 0.13 * Math.sin(v.z * 4.3 + v.x * 2) + 0.05 * Math.sin(v.y * 9 + v.z * 7); v.multiplyScalar(k); v.y = Math.min(v.y, 0.72 + 0.12 * Math.sin(v.x * 5)); p.setXYZ(i, v.x, v.y, v.z); }
    stone.computeVertexNormals();
    const boulders: Matrix4[] = [];
    for (let i = 0; i < 260 && boulders.length < 110; i++, yield) {
      const a = random() * 6.283, d = Math.max(X, Z) + range(0.6, 20) * random() + 0.4, x = Math.cos(a) * d, z = Math.sin(a) * d, far = off(x, z), r = range(0.03, far < 5 ? 0.15 : 0.4) * (far > 7 && random() < 0.14 ? 2.4 : 1);
      if (far < 0.35 + r || near(x, z, 0.35 + r) || spots.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + r)) continue;
      boulders.push(matrix([x, y(x, z) + r * 0.1, z], [random() * 6, random() * 6, random() * 6], [r * range(0.8, 1.2), r * range(0.42, 0.7), r]));
    }
    const rocks = new InstancedMesh(stone, this.#stone, boulders.length);
    boulders.forEach((m, i) => rocks.setMatrixAt(i, m));
    const marks = new InstancedMesh(new CircleGeometry(0.0115, 8).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.5, depthWrite: false }), prints.length);
    prints.forEach((m, i) => marks.setMatrixAt(i, m));
    yield;
    const still = [new Mesh(matte.done(), this.#matte), new Mesh(metal.done(), this.#metal), rocks];
    for (const o of still) o.castShadow = o.receiveShadow = true;
    this.root.add(...still, marks, this.#tracks());

    yield;
    this.#rover = new Mesh(rover(), this.#roverSkin);
    this.#rover.scale.setScalar(ROVER);
    const suited = (pose: Pose) => { const m = new Mesh(crew(pose).done(), this.#matte); m.scale.setScalar(PERSON); m.visible = false; return m; };
    yield;
    this.#crew = { walk: suited('walk'), stride: suited('stride'), kneel: suited('kneel') };
    // Out here nothing redraws the sun's shadow map for a slow drive; each carries a long soft one of its own.
    const cast = (w: number, l: number) => {
      const m = new Mesh(new PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(0, 0, l / 2 - w * 0.4), new ShaderMaterial({
        transparent: true, depthWrite: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: 'varying vec2 vUv; void main() { float a = smoothstep(0., .22, vUv.x) * smoothstep(1., .78, vUv.x) * smoothstep(0., .3, vUv.y) * smoothstep(1., .9, vUv.y); gl_FragColor = vec4(.004, .005, .008, a * .82); }',
      }));
      m.rotation.y = Math.atan2(-sun.x, -sun.z);
      m.renderOrder = -3;
      return m;
    };
    this.#shadow = cast(0.42, 1);
    this.#small = cast(0.055, 0.34);
    this.#small.visible = false;
    this.root.add(this.#rover, ...Object.values(this.#crew), this.#shadow, this.#small);
    this.#things.push({ round: new Sphere(this.#rover.position, 0.45), id: 'rover' });
    // It starts where the player at the light side's seat will see it.
    let best = 0, least = Infinity;
    for (let i = 0; i < STEPS; i++) { const d = Math.hypot(this.#path[i * 3]! - X - 2.4, this.#path[i * 3 + 1]! + Z * 0.55); if (d < least) { least = d; best = i; } }
    this.#along = this.#path[best * 3 + 2]!;
    this.#place();
  }

  /** A closed way right round the base, near in one place and far out in another, over ground a rover can manage. x, z and the distance so far. */
  *#lay(X: number, Z: number, spots: readonly Spot[], tier: Tier): Generator<void, Float32Array> {
    const y = this.#terrain.heightAt, random = seeded(616), n = 15, clear = (x: number, z: number) => Math.max(Math.abs(x) - X, Math.abs(z) - Z) > 0.7 && spots.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + 0.35);
    const rough = (x: number, z: number) => Math.hypot(y(x + 0.3, z) - y(x - 0.3, z), y(x, z + 0.3) - y(x, z - 0.3)) / 0.6;
    let kept: Vector3[] = [], least = Infinity;
    for (let go = 0; go < (tier === 'low' ? 40 : 90); go++) {
      const points = Array.from({ length: n }, (_, i) => {
        const a = ((i + random() * 0.6) / n) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), d = Math.min((X + 1.1) / Math.max(1e-3, Math.abs(c)), (Z + 1.1) / Math.max(1e-3, Math.abs(s))) + 0.5 + 6.5 * random() ** 1.6;
        return new Vector3(c * d, 0, s * d);
      });
      const curve = new CatmullRomCurve3(points, true, 'centripetal'), line = curve.getPoints(130);
      const cost = line.reduce((sum, p) => sum + (clear(p.x, p.z) ? 0 : 30) + Math.max(0, rough(p.x, p.z) - 0.18) * 12, 0);
      if (cost < least) { least = cost; kept = curve.getSpacedPoints(STEPS); }
      yield;
    }
    const out = new Float32Array((STEPS + 1) * 3);
    let far = 0;
    kept.forEach((p, i) => { if (i) far += p.distanceTo(kept[i - 1]!); out.set([p.x, p.z, far], i * 3); });
    return out;
  }

  #tracks(): Mesh {
    const p = this.#path, pos: number[] = [], along: number[] = [], index: number[] = [];
    for (const side of [-1, 1]) for (let i = 0; i <= STEPS; i++) {
      const a = ((i + STEPS - 1) % STEPS) * 3, b = ((i + 1) % STEPS) * 3, dx = p[b]! - p[a]!, dz = p[b + 1]! - p[a + 1]!, l = Math.hypot(dx, dz) || 1, k = pos.length / 3;
      for (const w of [-1, 1]) { const o = side * 0.11 + w * 0.02, x = p[(i % STEPS) * 3]! - (dz / l) * o, z = p[(i % STEPS) * 3 + 1]! + (dx / l) * o; pos.push(x, this.#terrain.heightAt(x, z) + 0.008, z); along.push(p[i * 3 + 2]!, w); }
      if (i) index.push(k - 2, k, k - 1, k - 1, k, k + 1);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('along', new BufferAttribute(new Float32Array(along), 2));
    g.setIndex(index);
    const m = new Mesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, vertexShader: 'attribute vec2 along; varying vec2 vA; void main() { vA = along; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 vA; void main() { float t = fract(vA.x * 28.), px = fwidth(vA.x * 28.), cleat = mix(smoothstep(.3, .5, abs(t - .5) * 2.), .5, clamp(px, 0., 1.)); gl_FragColor = vec4(vec3(.02), (.22 + .36 * cleat) * smoothstep(1., .6, abs(vA.y))); }',
    }));
    m.renderOrder = -3.5;
    m.frustumCulled = false;
    return m;
  }

  #roverPaint(): MeshStandardMaterial {
    const m = paintwork(0.45, 0.15), base = m.onBeforeCompile;
    m.customProgramCacheKey = () => 'luna-rover';
    m.onBeforeCompile = (s, r) => {
      base.call(m, s, r);
      s.uniforms['beacon'] = this.#beacon;
      // Whatever glows by more than 2 is the beacon, and blinks.
      s.fragmentShader = s.fragmentShader.replace('varying float vGlow;', 'varying float vGlow; uniform float beacon;').replace('vColor.rgb * vGlow', 'vColor.rgb * (vGlow > 2. ? vGlow * beacon : vGlow)');
    };
    return m;
  }

  #point(s: number, out: Vector3): void {
    const p = this.#path, f = (((s % this.#length) + this.#length) % this.#length) / this.#length * STEPS, i = Math.min(STEPS - 1, Math.floor(f)), t = f - i;
    out.set(p[i * 3]! + (p[i * 3 + 3]! - p[i * 3]!) * t, 0, p[i * 3 + 1]! + (p[i * 3 + 4]! - p[i * 3 + 1]!) * t);
    out.y = this.#terrain.heightAt(out.x, out.z);
  }

  #place(): void {
    this.#point(this.#along - 0.15, back); this.#point(this.#along + 0.15, front);
    dir.subVectors(front, back).normalize();
    left.set(dir.z, 0, -dir.x).normalize();
    const lx = left.x * 0.11, lz = left.z * 0.11, cx = (front.x + back.x) / 2, cz = (front.z + back.z) / 2, h = this.#terrain.heightAt;
    left.y = (h(cx + lx, cz + lz) - h(cx - lx, cz - lz)) / 0.22;
    left.normalize();
    up.crossVectors(dir, left).normalize();
    basis.makeBasis(left, up, dir);
    this.#rover.quaternion.setFromRotationMatrix(basis);
    this.#rover.position.set(cx, (front.y + back.y) / 2 + 0.004, cz);
    this.#shadow.position.set(cx, h(cx, cz) + 0.02, cz);
  }

  /** The nearest thing under the pointer; the rover stops and lets someone out. */
  object(ray: Ray, stirred: () => void): RoomObject | null {
    let found: 'lander' | 'dish' | 'rover' | null = null, least = Infinity;
    for (const t of this.#things) { const d = ray.origin.distanceTo(t.round.center); if (d < least && ray.intersectsSphere(t.round)) { least = d; found = t.id; } }
    return found && { lander: { id: 'lander', label: 'Choose a world', act: 'worlds' as const }, dish: { id: 'dish', label: 'Sound', act: 'sound' as const }, rover: { id: 'rover', label: 'The rover', act: () => { if (this.#stop < 0) { this.#speed = 0; this.#stop = 0; } stirred(); } } }[found];
  }

  /** The plain in shadow, for eyes on the board only. */
  dim(k: number): void { this.#matte.color.setScalar(k); this.#metal.color.setScalar(k); this.#roverSkin.color.setScalar(k); this.#stone.color.set(0x57534c).multiplyScalar(k); }

  /** Drives on a little; at each stop someone gets out, walks to a rock, takes a sample and comes back. */
  drive(dt: number): void {
    const gap = this.#length / STOPS, next = (Math.floor(this.#along / gap + 1e-4) + 1) * gap, togo = next - this.#along;
    if (this.#stop < 0) {
      const most = Math.min(SPEED, Math.sqrt(2 * 0.05 * Math.max(0, togo)) + 0.004);
      this.#speed = Math.min(most, this.#speed + 0.06 * dt);
      this.#along += this.#speed * dt;
      if (togo < 0.012) { this.#along = next + 1e-3; this.#speed = 0; this.#stop = 0; }
      this.#place();
      this.#beacon.value = 0.1;
      return;
    }
    const t = (this.#stop += dt), out = 0.62, there = out / WALK, kneel = 5.5, { walk, stride, kneel: down } = this.#crew;
    this.#beacon.value = 0.5 + 0.5 * Math.sin(t * 7);
    const at = t - 1, home = there + kneel, over = home + there, onWay = at > 0 && at < over, resting = at > there && at < home;
    walk.visible = stride.visible = down.visible = this.#small.visible = false;
    if (onWay) {
      const s = Math.min(1, at < there ? at / there : resting ? 1 : (over - at) / there) * out, body = this.#rover;
      dir.set(0, 0, 1).applyQuaternion(body.quaternion); left.set(1, 0, 0).applyQuaternion(body.quaternion);
      // Out at the back, round, and off to the side.
      const a = Math.min(1, s / 0.16), b = Math.max(0, s - 0.16), x = body.position.x - dir.x * (0.2 + 0.1 * a) + left.x * b, z = body.position.z - dir.z * (0.2 + 0.1 * a) + left.z * b;
      const fx = b > 0 ? left.x : -dir.x, fz = b > 0 ? left.z : -dir.z, sign = at < home ? 1 : -1, who = resting ? down : Math.floor(at / 0.32) % 2 ? walk : stride;
      who.visible = this.#small.visible = true;
      who.position.set(x, this.#terrain.heightAt(x, z) + 0.004, z);
      who.rotation.y = Math.atan2(fx * sign, fz * sign);
      this.#small.position.set(x, who.position.y + 0.012, z);
    } else if (at > over + 1.2) this.#stop = -1;
  }

  dispose(): void {
    this.root.traverse((o) => { const m = o as Mesh & { isInstancedMesh?: boolean; dispose?: () => void }; m.geometry?.dispose(); if (m.material) for (const x of [m.material].flat()) x.dispose(); if (m.isInstancedMesh) m.dispose?.(); });
    this.root.removeFromParent();
  }
}
const front = new Vector3(), back = new Vector3(), dir = new Vector3(), left = new Vector3(), up = new Vector3(), basis = new Matrix4();

function crew(pose: Pose): Parts {
  const out = new Parts();
  person(out, pose, 0xe4e7ea, 0, true);
  return out.add(new BoxGeometry(0.245, 0.05, 0.125), 0xff7a1a, [0, 0.72 - (pose === 'kneel' ? 0.235 : 0), -0.13]);
}

/** Facing +z: a pressurised cabin on six wheels, a glass nose, a mast. */
function rover(): BufferGeometry {
  const out = new Parts(), white = 0xe2e5e8, dark = 0x1c1e22, r = 0.13;
  out.add(new CapsuleGeometry(r, 0.42, 8, 24).rotateX(Math.PI / 2), white, [0, 0.31, 0]);
  out.add(new SphereGeometry(r * 1.015, 24, 10, 0, 2 * Math.PI, 0, 1.15).rotateX(Math.PI / 2), 0x0c1826, [0, 0.31, 0.21]);
  for (const z of [-0.1, 0.14]) out.add(new CylinderGeometry(r * 1.015, r * 1.015, 0.026, 28, 1, true).rotateX(Math.PI / 2), 0xff7a1a, [0, 0.31, z]);
  out.add(new BoxGeometry(0.32, 0.05, 0.64), dark, [0, 0.14, 0]);
  for (const z of [-0.24, 0, 0.24]) for (const x of [-0.2, 0.2]) {
    out.add(new CylinderGeometry(0.085, 0.085, 0.06, 18).rotateZ(Math.PI / 2), dark, [x, 0.085, z]).add(new CylinderGeometry(0.04, 0.04, 0.066, 10).rotateZ(Math.PI / 2), 0x9aa0a7, [x, 0.085, z]);
  }
  out.add(new CylinderGeometry(0.006, 0.006, 0.24, 6), white, [0.05, 0.55, -0.18]).add(new LatheGeometry([[0, 0], [0.05, 0.012], [0.08, 0.04], [0.077, 0.042], [0, 0.006]].map(([x, y]) => new Vector2(x, y)), 16), white, [0.05, 0.67, -0.18], [-0.6, 0, 0]);
  for (const x of [-0.07, 0.07]) out.add(new SphereGeometry(0.022, 8, 6), 0xe8f4ff, [x, 0.2, 0.33], undefined, undefined, 1.9).add(new SphereGeometry(0.016, 8, 6), 0xff3a2a, [x, 0.2, -0.33], undefined, undefined, 1.5);
  return out.add(new CylinderGeometry(0.024, 0.028, 0.04, 12), 0xff9a1a, [0, 0.455, -0.04], undefined, undefined, 5).done();
}
