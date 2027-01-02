import { doors } from './opening.mjs';

/**
 * No two surfaces in one place, reckoned from the corners of all there is, not from a picture (solid.mjs looks at pictures).
 * Two surfaces in one plane take turns at being seen, and the turns change with every step of the camera: that is the flicker in a city's windows. A renderer without a graphics chip,
 * as here and on GitHub, sets corners so coarsely that such a pair may come out steadily apart: in its pictures nothing flickers, and on a phone it does. So every triangle of a world is
 * put with those of its plane, and where two overlap, face the same way, don't look the same and can be seen from somewhere, that is a find. Then every piece alone, in every way it can stand.
 * What a shader sets in its place itself (cars, grass, rain, ink) is not in here.
 * WORLDS=ciudad,noir for some of the worlds; SIZES=8,13,19x12 for other boards than the two: each board has a city of its own.
 */
const WORLDS = ['den', 'ciudad', 'noir', 'lluvia', 'luna', 'tienda', 'monolith', 'futuris', 'cromo', 'orinoco', 'watermark', 'plano', 'swiss', 'corporate', 'mono', 'typography', 'destijl', 'brutalist', 'neobrutalist', 'fusion', 'lacquer'];

/** In the page. `below`: the undersides count too, as they do for a piece that rolls. */
const reckon = () => {
  /** Any closer, and from across a board a phone can't tell which of the two is in front. Smaller than this (in squares), and it's a speck nobody sees. */
  const CLOSE = 3e-4, LEAST = 3e-4, EDGE = 1e-3, WAYS = 1600, AWAY = 3;
  window.overlaps = (root, below = false) => {
    root.updateMatrixWorld(true);
    /** Each triangle's three corners in the scene, its normal and its plane's distance, its colour, and what it's a part of. */
    const at = [], uvs = [], plane = [], paint = [], of = [], things = [];
    const shown = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
    /** Its shader takes the corners as they are, and doesn't put them elsewhere. */
    const plainly = (m) => !m.isShaderMaterial || /vec4\(\s*position\s*,\s*1\.0?\s*\)/.test(m.vertexShader);
    root.traverse((o) => {
      const g = o.geometry, pos = g?.attributes?.position; if (!o.isMesh || !pos || g.isInstancedBufferGeometry || !shown(o)) return;
      const { index, drawRange: { start, count } } = g, { color, uv } = g.attributes, many = Array.isArray(o.material), end = Math.min(index ? index.count : pos.count, start + count), place = o.matrixWorld.clone(), one = o.matrixWorld.clone();
      for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
        if (o.isInstancedMesh) { o.getMatrixAt(k, one); place.multiplyMatrices(o.matrixWorld, one); }
        const e = place.elements, turned = Math.sign(place.determinant()); if (Math.abs(place.determinant()) < 1e-12) continue;
        for (const part of many ? g.groups : [{ start: 0, count: Infinity }]) {
          const m = many ? o.material[part.materialIndex] : o.material; if (!m || !m.visible || !m.colorWrite || !m.depthTest || m.polygonOffset || !m.opacity || !plainly(m)) continue;
          const c = m.color, i3 = o.instanceColor, own = [c?.r ?? 1, c?.g ?? 1, c?.b ?? 1].map((v, h) => v * (i3 ? i3.array[k * 3 + h] : 1)), thing = things.push({ o, m }) - 1;
          for (let i = Math.max(start, part.start); i + 2 < Math.min(end, part.start + part.count); i += 3) {
            const v = [0, 1, 2].map((j) => (index ? index.getX(i + j) : i + j)), p = v.flatMap((q) => { const x = pos.getX(q), y = pos.getY(q), z = pos.getZ(q); return [0, 1, 2].map((h) => e[h] * x + e[4 + h] * y + e[8 + h] * z + e[12 + h]); });
            const [ax, ay, az, bx, by, bz] = [p[3] - p[0], p[4] - p[1], p[5] - p[2], p[6] - p[0], p[7] - p[1], p[8] - p[2]], n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx], l = Math.hypot(...n); if (l < 2e-7) continue;
            at.push(...p); plane.push(...n.map((x) => (x * turned) / l), ((n[0] * p[0] + n[1] * p[1] + n[2] * p[2]) * turned) / l); of.push(thing); for (const q of v) uvs.push(uv ? uv.getX(q) : 0, uv ? uv.getY(q) : 0);
            paint.push(...own.map((x, h) => x * (color ? v.reduce((s, q) => s + color.array[q * color.itemSize + h] * (color.normalized ? 1 / 255 : 1), 0) / 3 : 1)));
          }
        }
      }
    });
    // Those of one plane together; each goes in the drawer next to its own as well, or a pair on either side of a border would be missed.
    const drawers = new Map(), into = (key, i) => { const d = drawers.get(key); if (d) d.push(i); else drawers.set(key, [i]); };
    of.forEach((thing, i) => { const { side } = things[thing].m, [x, y, z, d] = plane.slice(i * 4, i * 4 + 4); for (const s of side === 2 ? [1, -1] : [side === 1 ? -1 : 1]) { if (!below && y * s < -0.2) continue; const key = [x, y, z].map((v) => Math.round(v * s * 48 + 0.13)).join(), far = Math.floor((d * s) / (4 * CLOSE)); into(`${key},${far},${s}`, i); into(`${key},${far + 1},${s}`, i); } });

    /** What two triangles of the plane share: how large, and its middle. */
    const shared = (a, b) => {
      let poly = b;
      for (let i = 0; i < 3 && poly.length; i++) { const [x, y] = a[i], [u, v] = a[(i + 1) % 3], left = (p) => (u - x) * (p[1] - y) - (v - y) * (p[0] - x), cut = []; poly.forEach((p, j) => { const q = poly[(j + 1) % poly.length], s = left(p), t = left(q); if (s >= 0) cut.push(p); if (s >= 0 !== t >= 0) cut.push([p[0] + ((q[0] - p[0]) * s) / (s - t), p[1] + ((q[1] - p[1]) * s) / (s - t)]); }); poly = cut; }
      let size = 0, x = 0, y = 0; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], k = p[0] * q[1] - q[0] * p[1]; size += k; x += (p[0] + q[0]) * k; y += (p[1] + q[1]) * k; }); return size > 1e-12 ? [size / 2, x / (3 * size), y / (3 * size)] : [0];
    };
    /** What is drawn first must write its depth, or the other simply lies on it. What is see-through comes after all that isn't. */
    const fight = ({ o: a, m: p }, { o: b, m: q }) => { const d = a.renderOrder + 1e6 * p.transparent - b.renderOrder - 1e6 * q.transparent; return d < 0 ? p.depthWrite : d > 0 ? q.depthWrite : p.depthWrite || q.depthWrite; };
    const finds = new Map();
    for (const [key, list] of drawers) {
      if (list.length < 2) continue;
      const s = Number(key.slice(key.lastIndexOf(',') + 1)), n = plane.slice(list[0] * 4, list[0] * 4 + 3), drop = n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs))), U = drop ? 0 : 1, V = drop === 2 ? 1 : 2, wide = 1 / Math.abs(n[drop]);
      const flat = list.map((i) => { const t = [0, 3, 6].map((j) => [at[i * 9 + j + U], at[i * 9 + j + V]]), [a, b, c] = t; if ((b[0] - a[0]) * (c[1] - a[1]) < (b[1] - a[1]) * (c[0] - a[0])) t.reverse(); const us = t.map((p) => p[0]), vs = t.map((p) => p[1]); return { i, t, u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs) }; }).sort((a, b) => a.u0 - b.u0);
      let open = [];
      for (const a of flat) {
        open = open.filter((b) => b.u1 > a.u0 + EDGE);
        for (const b of open) {
          if (Math.min(a.v1, b.v1) - Math.max(a.v0, b.v0) < EDGE || Math.min(a.u1, b.u1) - a.u0 < EDGE) continue;
          const A = things[of[a.i]], B = things[of[b.i]], same = A.m === B.m && [0, 1, 2].every((h) => Math.abs(paint[a.i * 3 + h] - paint[b.i * 3 + h]) < 0.02); if ((same && !A.m.map) || !fight(A, B)) continue;
          const [size, u, v] = shared(a.t, b.t); if (size * wide < LEAST / 8) continue;
          const up = (i) => (plane[i * 4 + 3] - plane[i * 4 + U] * u - plane[i * 4 + V] * v) / plane[i * 4 + drop]; if (Math.abs(up(a.i) - up(b.i)) > CLOSE * wide) continue;
          // The same picture at the same place of it: a double nobody can tell.
          if (same) { const pic = ({ i, t }) => { const c = [0, 3, 6].map((j) => [at[i * 9 + j + U], at[i * 9 + j + V]]), D = (c[1][1] - c[2][1]) * (c[0][0] - c[2][0]) + (c[2][0] - c[1][0]) * (c[0][1] - c[2][1]), p = ((c[1][1] - c[2][1]) * (u - c[2][0]) + (c[2][0] - c[1][0]) * (v - c[2][1])) / D, q = ((c[2][1] - c[0][1]) * (u - c[2][0]) + (c[0][0] - c[2][0]) * (v - c[2][1])) / D; return t && [0, 1].map((h) => p * uvs[i * 6 + h] + q * uvs[i * 6 + 2 + h] + (1 - p - q) * uvs[i * 6 + 4 + h]); }, p = pic(a), q = pic(b); if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 3e-3) continue; }
          const where = []; where[U] = u; where[V] = v; where[drop] = (up(a.i) + up(b.i)) / 2; const k = [A.o.id, B.o.id].sort().join() + n.map((x) => Math.round(x * s * 20)), f = finds.get(k) ?? { A, B, spots: new Map() }; f.spots.set(`${a.i},${b.i}`, { where, n: [0, 1, 2].map((h) => plane[a.i * 4 + h] * s), size: size * wide }); finds.set(k, f);
        }
        open.push(a);
      }
    }

    // Can it be seen at all: does a way out of it, to the side it faces, run free for a while, and then meet with nothing or with a side that is there to be seen (a room's wall, the sky)?
    // What meets the back of a wall is inside of something. And from below the board nobody looks.
    const walls = of.map((t, i) => [things[t].m, i]).filter(([m]) => m.depthWrite || !m.transparent).map(([m, i]) => [i, m.side === 2 ? 0 : m.side === 1 ? -1 : 1]);
    const ways = Array.from({ length: WAYS }, (_, k) => { const y = 1 - (2 * k + 1) / WAYS, a = k * 2.399963, r = Math.sqrt(1 - y * y); return [r * Math.cos(a), y, r * Math.sin(a)]; });
    /** What a way from there meets first: how far off, and whether that's its back. Once it's closer than `enough`, no more is asked. */
    const meets = ([x, y, z], [dx, dy, dz], list, enough) => {
      let far = Infinity, back = false;
      for (const [i, side] of list) {
        const q = i * 9, ax = at[q + 3] - at[q], ay = at[q + 4] - at[q + 1], az = at[q + 5] - at[q + 2], bx = at[q + 6] - at[q], by = at[q + 7] - at[q + 1], bz = at[q + 8] - at[q + 2], px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx, D = ax * px + ay * py + az * pz; if (Math.abs(D) < 1e-12) continue;
        const tx = x - at[q], ty = y - at[q + 1], tz = z - at[q + 2], u = (tx * px + ty * py + tz * pz) / D; if (u < 0 || u > 1) continue; const qx = ty * az - tz * ay, qy = tz * ax - tx * az, qz = tx * ay - ty * ax, v = (dx * qx + dy * qy + dz * qz) / D, t = (bx * qx + by * qy + bz * qz) / D; if (v < 0 || u + v > 1 || t < 1e-5 || t > far) continue;
        far = t; back = (dx * plane[i * 4] + dy * plane[i * 4 + 1] + dz * plane[i * 4 + 2]) * side > 0; if (far < enough) break;
      }
      return { far, back };
    };
    // (More than one or two ways: a single one may slip through the seam between two triangles. Most end close by, so what is near is asked first.)
    const seen = ({ where, n }) => {
      const from = where.map((x, h) => x + n[h] * 4e-4), near = walls.filter(([i]) => [0, 1, 2].every((h) => { const a = at[i * 9 + h], b = at[i * 9 + 3 + h], c = at[i * 9 + 6 + h]; return Math.min(a, b, c) < from[h] + AWAY && Math.max(a, b, c) > from[h] - AWAY; })); let k = 0;
      return ways.some((d) => d[0] * n[0] + d[1] * n[1] + d[2] * n[2] > 0.12 && (below || d[1] > 0.03) && meets(from, d, near, AWAY).far >= AWAY && !meets(from, d, walls, 0).back && ++k > 3);
    };
    const name = ({ o, m }) => { const path = []; for (let x = o; x && !x.isScene; x = x.parent) path.unshift(x.name || `${x.type}${x.parent ? x.parent.children.indexOf(x) : ''}`); return `${path.slice(-4).join('/')} ${m.type}`; }, out = [];
    for (const { A, B, spots } of finds.values()) { const all = [...spots.values()].sort((a, b) => b.size - a.size), size = all.reduce((s, q) => s + q.size, 0); if (size < LEAST) continue; const spot = all.slice(0, 12).find(seen); if (spot) out.push({ size, text: `${size.toFixed(4)} squares in ${all.length} pieces, one at ${spot.where.map((x) => x.toFixed(3))} facing ${spot.n.map((x) => x.toFixed(2))}: ${name(A)} and ${name(B)}` }); }
    return { triangles: of.length, finds: out.sort((a, b) => b.size - a.size).map((f) => f.text) };
  };
};

export default async ({ p, S, wait, ok }) => {
  if (p.viewportSize().width > 1000) return;
  const url = p.url(), boards = process.env.SIZES?.split(',').map((s, i) => [s, i % 2 ? 'mid' : 'high']) ?? [['10', 'high'], ['18', 'mid']]; await p.addInitScript(reckon);
  /** The world as it stands there. */
  const search = async (id, size) => {
    const r = await S(async () => {
      const { stage } = window.singularity; stage.paused = true; const found = window.overlaps(stage.scene);
      // The search has to prove itself: of three sheets over the board two lie in one plane, and the third a little below.
      const { Mesh, PlaneGeometry, MeshBasicMaterial } = await import('/@id/three'), sheets = [[0.5, 3], [0.3, 3], [0.4, 2.998]].map(([size, y], k) => { const m = new Mesh(new PlaneGeometry(size, size).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: k ? 'red' : 'blue' })); m.position.set(0.02 * k, y, 0); return m; });
      stage.scene.add(...sheets); const sees = window.overlaps(stage.scene).finds.length - found.finds.length; stage.scene.remove(...sheets); stage.paused = false; return { ...found, sees };
    });
    ok(`${id}, ${size}: no two surfaces in one plane (of ${r.triangles} triangles)`, r.sees === 1 && !r.finds.length, r.sees === 1 ? r.finds.slice(0, 6).join('\n     ') : `of the sheets put there ${r.sees} pairs are found, not one`);
  };
  for (const id of process.env.WORLDS?.split(',') ?? WORLDS) {
    const there = (cols) => p.waitForFunction(({ id, cols }) => { const g = window.singularity; return g?.session.world.value?.id === id && !g.session.loading.value && (!cols || (g.stage.layout.cols === cols && !g.session.failure.value)); }, { id, cols }, { timeout: 60000 }), load = (quality) => p.goto(url.replace(/world=\w+/, `world=${id}&quality=${process.env.QUALITY ?? quality}`));
    // The plain game's table is found through the front door alone.
    const plain = id === 'lacquer'; if (plain) { const { up, go } = doors({ p, S, wait }); await up(); await go('classic'); await wait(1200); await search(id, '10'); } else { await load('high'); await there(); }
    for (const [size, quality] of plain ? [] : boards) {
      const [cols, rows = cols] = size.split('x').map(Number), odd = Math.min(cols, rows) < 9 ? {} : { codo: 1, rayo: 1, arcoChico: cols > 12 ? 1 : 0, hombro: cols > 12 ? 1 : 0 };
      // Loaded afresh with its board: some worlds make their land in a worker, and show the old one until it's done.
      await S(({ cols, rows, odd }) => { const { session: s, settings } = window.singularity; settings.value = { ...settings.value, computer: null, first: 'light' }; s.newGame(); s.playNova({ ...settings.value.options, codo: 0, rayo: 0, arcoChico: 0, hombro: 0, ...odd, cols, rows }); }, { cols, rows, odd });
      await there(cols); await wait(400); await load(quality); await there(cols); await S(() => { const { session: s } = window.singularity; s.begin(); s.controlsHidden.value = true; }); await wait(1200);
      await search(id, size);
    }
    const r = await S(async () => {
      const { ORIENTATIONS } = await import('/src/core/pieces.ts'), { scene, worldScene } = window.singularity.stage, cubes = (o) => (o.vox ? o.vox.split(';').map((c) => c.split(',').map(Number)) : Array.from({ length: o.w * o.h * o.z }, (_, k) => [k % o.w, Math.floor(k / o.w) % o.h, Math.floor(k / o.w / o.h)]));
      // Two ways of standing that differ by a turn about the upright axis alone are one.
      const stance = (o) => { let c = cubes(o), best = ''; for (let t = 0; t < 4; t++) { c = c.map(([x, y, l]) => [-y, x, l]); const mx = Math.min(...c.map((q) => q[0])), my = Math.min(...c.map((q) => q[1])), k = c.map(([x, y, l]) => `${x - mx},${y - my},${l}`).sort().join(';'); if (!best || k < best) best = k; } return best; };
      const done = new Set(), finds = [];
      for (const owner of ['light', 'dark']) for (const [type, list] of Object.entries(ORIENTATIONS)) for (const [i, o] of list.entries()) {
        const key = `${owner} ${type} ${stance(o)}`; if (done.has(key)) continue; done.add(key);
        const look = worldScene.piece({ id: `${owner}-${type}-${i % 3}`, type, owner, row: 4, col: 4, ...o }); scene.add(look.mesh); finds.push(...window.overlaps(look.mesh, true).finds.map((f) => `${owner} ${type} ${i}: ${f}`)); scene.remove(look.mesh); look.dispose();
      }
      return { n: done.size, finds };
    });
    ok(`${id}: nor in any piece, whichever way it stands (${r.n})`, r.n > 70 && !r.finds.length, `${r.finds.length}: ${r.finds.slice(0, 6).join('\n     ')}`);
  }
};
