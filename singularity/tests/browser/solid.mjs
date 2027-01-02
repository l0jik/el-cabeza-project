/**
 * Nothing may look hollow, and nothing may flicker.
 * A wall has its outside alone, so where a side of something was left out the player looks through it at what lies behind: of the low walls round Ciudad's roofs there was only a
 * line in the air. And two surfaces in one place take turns at being seen, another at every pixel and with every step of the camera: Ciudad's windows at the corners.
 * So every scene is drawn with its insides too, and none may lie well in front of what the player sees there. And it is drawn with the depth of every pixel shaken by a few of its
 * smallest steps, and nothing may change. First on a normal board and a big one, from all round; then every piece alone, in every way it can stand, as if it stood far off, and once from below.
 * What shows as no more than single dots is looked at again twenty times as large: where two edges meet a dot stays a dot, but the rim of Ciudad's street clock was inside out and one pixel wide.
 * WORLDS=swiss,cromo for others than those where something was found; QUALITY=low for what a slow device draws; SHOTS=dir keeps the pictures with what was found marked in them: red flickers, blue is open.
 */
/** What a desk draws on the normal board, and what a phone does on a big one; with as many odd pieces as find room there. */
const BOARDS = [[10, 'high', { codo: 1, rayo: 1, arcoChico: 0, hombro: 0 }], [18, 'mid', { codo: 1, rayo: 1, arcoChico: 1, hombro: 1 }]];
/** From the player's seat; then by how far to turn, how steep to look down, and how much of the distance to keep. In a room also from across it. */
const VIEWS = [['seat'], ['low', 0.12, 1.25, 1.1], ['near', 0.3, 1.1, 0.45], ['close', 0.5, 0.95, 0.27], ['left', 1.57, 1.15, 0.6], ['behind', 3.14, 1.1, 0.45], ['above', 0.6, 0.35, 0.7], ['room', 0.3], ['the other way', 5]];

/** As many pixels in patches, twenty times as large, as make a tenth of one in the picture itself. What is less comes from rounding. */
const SEEN = 40;

export default async ({ p, shot, S, wait, ok }) => {
  if (p.viewportSize().width > 1000) return;
  const worlds = process.env.WORLDS?.split(',') ?? ['ciudad', 'noir', 'luna', 'lluvia', 'monolith', 'plano', 'den', 'tienda', 'destijl'], url = p.url();
  await p.addInitScript((SEEN) => {
    const P = WebGL2RenderingContext.prototype, source = P.shaderSource, enable = P.enable, twice = new WeakSet();
    let test = null, draw = 0, now = null, drawn = [];
    P.shaderSource = function (shader, src) {
      if (this.getShaderParameter(shader, this.SHADER_TYPE) === this.FRAGMENT_SHADER && /gl_FragColor/.test(src)) {
        const names = new Map();
        src = src.replace(/(?:flat\s+)?\bvarying\s+(?:(?:highp|mediump|lowp)\s+)?(float|vec[234])\s+([^;[\]]+);/g, (all, type, list) => `${all}\n${list.split(',').map((n) => n.trim()).map((n) => { names.set(n, type); return `#ifndef HAS_${n}\n#define HAS_${n}\n#endif\n`; }).join('')}`);
        // A city's houses dissolve where they stand between the player and the board. Not here: that is a hole on purpose.
        src = src.replace('if (dither(gl_FragCoord.xy) < edge) discard;', '').replace(/bool hides\(vec3 p\) \{/, 'bool hides(vec3 p) { return false;');
        // What a surface hands its pixels goes into the dice, so that two in one place are shaken apart even where they are parts of one thing.
        const key = [...names].filter(([n]) => !/^v(Normal|Tangent|Bitangent|LineDistance)$/.test(n)).map(([n, type], i) => `#ifdef HAS_${n}\n  key += ${type === 'float' ? `${n} * ${(31.7 + i * 3.1).toFixed(2)}` : `dot(${n}, ${type}(${[17.3, 29.9, 41.1, 53.7].slice(0, Number(type[3])).map((x) => (x + i * 2.3).toFixed(2)).join(', ')}))`};\n#endif`).join('\n');
        src = src.replace(/void\s+main\s*\(\s*(?:void)?\s*\)/, 'void main_()') + `
uniform highp vec4 solid;
void main() {
  highp float key = dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + solid.y;
${key}
  gl_FragDepth = gl_FragCoord.z + solid.x * (fract(sin(key) * 43758.5453) * 2. - 1.);
  main_();
  if (solid.z > 2.5) { gl_FragColor = vec4(fract(solid.w / 200.) * 200. / 255., floor(solid.w / 200.) / 255., 1., 1.); return; }
  if (solid.z > .5) {
    // How far off it is, for a camera that sees from half a unit to four hundred; no blue on an inside.
    highp float away = 400. / (400.5 - (2. * gl_FragCoord.z - 1.) * 399.5) / 512.;
    gl_FragColor = vec4(floor(away * 256.) / 255., floor(fract(away * 256.) * 255.) / 255., 1., 1.);
    #ifndef DOUBLE_SIDED
      if (solid.z > 1.5 && !gl_FrontFacing) gl_FragColor.b = 0.;
    #endif
  }
}`;
      }
      return source.call(this, shader, src);
    };
    P.enable = function (cap) { if (test?.inside && cap === this.CULL_FACE) return; enable.call(this, cap); };
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const was = P[name];
      P[name] = function (...a) {
        const program = this.getParameter(this.CURRENT_PROGRAM), at = program && this.getUniformLocation(program, 'solid');
        // Glass is drawn into the depth first and then in colour at that very depth: shaken, it would never meet itself.
        if (at) this.uniform4f(at, now && twice.has(now[0].geometry) ? 0 : test?.shake ?? 0, (++draw % 89) * 3.1, test?.names ? 3 : test?.inside ? 2 : test?.far ? 1 : 0, test?.names ? drawn.push(now) - 1 : 0);
        return was.apply(this, a);
      };
    }
    const take = (scene, camera, what) => {
      const { renderer: r } = window.singularity.stage, gl = r.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
      if (!r.watched) { const was = r.renderBufferDirect; r.renderBufferDirect = (cam, sc, geometry, material, object, group) => { now = [object, material]; if (material.colorWrite === false) twice.add(geometry); was.call(r, cam, sc, geometry, material, object, group); now = null; }; r.watched = true; }
      test = what; draw = 0; drawn = [];
      // A painted world shows the camera its painting alone, and keeps what it paints on the layer everything else is on.
      const shown = camera.layers.mask; camera.layers.set(0);
      r.resetState(); if (what.inside) gl.disable(gl.CULL_FACE);
      r.render(scene, camera); camera.layers.mask = shown; gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      test = null; r.resetState();
      return px;
    };
    const far = (px, i) => (px[i + 2] === 64 ? 1e3 : ((px[i] + px[i + 1] / 255) / 256) * 512), differ = (a, b, i) => Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 24;
    /** Without what is see-through by itself, and the outlines drawn as the inside of a larger hull: of those the outside is left out on purpose. Against a ground that is neither near nor an inside. */
    const bare = (scene, draw) => {
      const { renderer: r } = window.singularity.stage, hid = [], back = scene.background, alpha = r.getClearAlpha(); let clear;
      r.getClearColor({ copy(c) { clear = c.clone(); return this; } });
      scene.traverse((o) => { if (o.visible && o.material && [o.material].flat().every((m) => m.transparent || !m.depthWrite || !m.depthTest || m.side === 1)) { hid.push(o); o.visible = false; } });
      scene.background = null; r.setClearColor(0x203040, 1);
      const out = draw();
      hid.forEach((o) => { o.visible = true; }); scene.background = back; r.setClearColor(clear, alpha);
      return out;
    };
    const called = (list, px, i) => { const [o, m] = list[px[i] + px[i + 1] * 200] ?? []; if (!o) return '?'; const path = []; for (let x = o; x && !x.isScene; x = x.parent) path.push(x.name || `${x.type}${x.parent ? x.parent.children.indexOf(x) : ''}`); return `${path.slice(0, 4).reverse().join('/')} ${m.type}`; };
    /** How many there are, how many of them in patches rather than dotted along an edge, and what most of them belong to. */
    const sum = (on, w, h, name) => {
      let all = 0, patch = 0; const of = new Map(), heap = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!on[x + y * w]) continue;
        all++; let near = 0, round = 0;
        for (let j = Math.max(0, y - 2); j <= Math.min(h - 1, y + 2); j++) for (let k = Math.max(0, x - 2); k <= Math.min(w - 1, x + 2); k++) if (on[k + j * w]) { round++; if (Math.abs(j - y) < 2 && Math.abs(k - x) < 2) near++; }
        if (near > 4 || round > 7) { patch++; heap[x + y * w] = 1; const n = name((x + y * w) * 4); of.set(n, (of.get(n) ?? 0) + 1); }
      }
      return { all, patch, heap, of: [...of].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n, c]) => `${c} of ${n}`).join(', ') };
    };
    /** The dots of each thing where there are most of them, a few places at most, twenty times as large: how big a patch they grow into. `look` marks them as seen by a camera. */
    const CLOSE = 12, LARGE = 240;
    const grown = (camera, on, name, look, most) => {
      const { renderer: r } = window.singularity.stage, gl = r.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, things = new Map();
      on.forEach((v, i) => { if (!v) return; const k = name(i * 4), cell = Math.floor((i % w) / CLOSE) + Math.floor(i / w / CLOSE) * w; if (!things.has(k)) things.set(k, new Map()); const m = things.get(k), e = m.get(cell) ?? [0, i]; e[0]++; m.set(cell, e); });
      const at = [...things].flatMap(([k, m]) => [...m.values()].sort((a, b) => b[0] - a[0]).slice(0, 2).map(([, i]) => [k, i])).slice(0, most), ratio = r.getPixelRatio(), out = { close: 0, closeOf: '' };
      if (!at.length) return out;
      const v = camera.view?.enabled ? camera.view : { fullWidth: w, fullHeight: h, offsetX: 0, offsetY: 0, width: w, height: h };
      r.setPixelRatio(1); r.setSize(LARGE, LARGE, false);
      for (const [k, i] of at) {
        const c = camera.clone(), x = i % w, y = h - 1 - Math.floor(i / w);
        c.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX + ((x + 0.5 - CLOSE / 2) * v.width) / w, v.offsetY + ((y + 0.5 - CLOSE / 2) * v.height) / h, (CLOSE * v.width) / w, (CLOSE * v.height) / h);
        const { patch } = sum(look(c), LARGE, LARGE, () => '');
        if (patch > out.close) { out.close = patch; out.closeOf = `${k} at ${x},${y}`; }
      }
      r.setSize(w, h, false); r.setPixelRatio(ratio);
      return out;
    };
    /** Without flames, smoke and glows: they pass through things, and where they do is no surface. */
    const firm = (scene, draw) => { const hid = []; scene.traverse((o) => { if (o.visible && o.material && [o.material].flat().every((m) => m.transparent && !m.depthWrite && !m.polygonOffset)) { hid.push(o); o.visible = false; } }); const out = draw(); hid.forEach((o) => { o.visible = true; }); return out; };
    window.solid = {
      take,
      flickers(scene, camera, shake, names = true) {
        const look = (c) => { const a = take(scene, c, {}), b = take(scene, c, { shake }), on = new Uint8Array(a.length / 4); for (let i = 0; i < a.length; i += 4) if (differ(a, b, i)) on[i / 4] = 1; return on; };
        const on = look(camera), ids = names && on.includes(1) ? take(scene, camera, { names: true }) : null, list = drawn, name = (i) => (ids ? called(list, ids, i) : ''), size = window.singularity.stage.renderer.getContext();
        const found = sum(on, size.drawingBufferWidth, size.drawingBufferHeight, name);
        // What shows in patches has to show enlarged as well, flames and all. A renderer without a graphics chip sets the corners of things to a sixteenth of a pixel, and in a picture as small
        // as this that can throw two surfaces together that are well apart: those of a sports ground in Ciudad, 17 pixels by 5, if it is dealt to a certain square far off. In no larger picture do they touch.
        if (found.patch && grown(camera, found.heap, name, look, 6).close <= SEEN) found.patch = 0;
        return { on, ...found, ...firm(scene, () => grown(camera, on, name, look, names ? 16 : 2)) };
      },
      open(scene, camera, margin, names = true) {
        const own = camera.near; camera.near = 0.5; camera.updateProjectionMatrix();
        const out = bare(scene, () => {
          const look = (c) => { const seen = take(scene, c, { far: true }), all = take(scene, c, { inside: true }), on = new Uint8Array(all.length / 4); for (let i = 0; i < all.length; i += 4) if (all[i + 2] === 0 && all[i + 3] === 255 && far(seen, i) - far(all, i) > margin) on[i / 4] = 1; return on; };
          const on = look(camera), ids = names && on.includes(1) ? take(scene, camera, { inside: true, names: true }) : null, list = drawn, name = (i) => (ids ? called(list, ids, i) : ''), size = window.singularity.stage.renderer.getContext();
          return { on, ...sum(on, size.drawingBufferWidth, size.drawingBufferHeight, name), ...grown(camera, on, name, look, names ? 16 : 2) };
        });
        camera.near = own; camera.updateProjectionMatrix();
        return out;
      },
    };
  }, SEEN);
  const W = 390, H = 420;
  /** Draws what was found over the picture, for SHOTS. */
  const keep = (name, pics) => process.env.SHOTS && pics?.length && S(({ pics, W, H }) => {
    const c = Object.assign(document.createElement('canvas'), { width: W * pics.length, height: H, id: 'found' }), g = c.getContext('2d');
    pics.forEach((px, k) => { const im = g.createImageData(W, H), d = Uint8ClampedArray.from(atob(px), (q) => q.charCodeAt(0)); for (let y = 0; y < H; y++) im.data.set(d.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); g.putImageData(im, k * W, 0); });
    Object.assign(c.style, { position: 'fixed', inset: '0 auto auto 0', zIndex: 1e6, width: '100%' }); document.body.append(c);
  }, { pics, W, H }).then(() => shot(name)).then(() => S(() => document.querySelector('#found').remove()));

  for (const id of worlds) {
    const there = (size) => p.waitForFunction(({ id, size }) => { const g = window.singularity; return g?.session.world.value?.id === id && !g.session.loading.value && (!size || (g.stage.layout.cols === size && !g.session.failure.value)); }, { id, size }, { timeout: 60000 });
    const load = (quality) => p.goto(url.replace(/world=\w+/, `world=${id}&quality=${process.env.QUALITY ?? quality}`));
    await load('high'); await there();
    for (const [size, quality, odd] of BOARDS) {
      // Loaded afresh with its board: some worlds make their land in a worker, and show the old one until it's done.
      await S(({ size, odd }) => { const { session: s, settings } = window.singularity; settings.value = { ...settings.value, computer: null, first: 'light' }; s.newGame(); s.playNova({ ...settings.value.options, cols: size, rows: size, ...odd }); }, { size, odd });
      await there(size); await wait(500); await load(quality); await there(size);
      await S(() => { const { session: s } = window.singularity; s.begin(); s.controlsHidden.value = true; }); await wait(1200);
      const r = await S(async ({ views, W, H, keep }) => {
        const { session: s, stage } = window.singularity, { rig, scene, renderer: r } = stage, rest = (ms) => new Promise((r) => setTimeout(r, ms)), worst = {}, pics = [];
        for (const side of ['light', 'dark']) stage.table?.remake?.(side);
        for (const [view, turn, slant, near] of views) {
          const across = turn !== undefined && !slant; if (across && !rig.limits.room) continue;
          s.look(across ? 'room' : 'player'); rig.settle(); const seat = { ...rig.goal };
          if (across) { rig.goal.theta += turn; rig.touched = true; rig.settle(); } else if (turn !== undefined) { Object.assign(rig.goal, { theta: seat.theta + turn, phi: Math.min(rig.limits.maxPitch, slant), radius: Math.max(rig.limits.zoomMin, seat.radius * near), z: view === 'near' || view === 'close' ? stage.layout.slabZ * 0.24 : view === 'behind' ? -stage.layout.slabZ * 0.24 : 0 }); rig.touched = true; rig.settle(); }
          stage.wake(0.3); await rest(350); stage.paused = true; await rest(80);
          const small = r.getPixelRatio(); r.setPixelRatio(1); r.setSize(W, H, false);
          const found = { flickers: window.solid.flickers(scene, rig.camera, 4 / 2 ** 24), open: window.solid.open(scene, rig.camera, 0.12) };
          for (const [k, f] of Object.entries(found)) { const e = (worst[k] ??= { patch: -1, close: -1 }); if (f.patch > e.patch) Object.assign(e, { view, all: f.all, patch: f.patch, of: f.of }); if (f.close > e.close) Object.assign(e, { close: f.close, closeOf: `${f.closeOf} from '${view}'` }); }
          if (keep) { const px = window.solid.take(scene, rig.camera, {}); for (let i = 0; i < px.length; i += 4) { const red = found.flickers.on[i / 4], blue = found.open.on[i / 4]; if (red || blue) px.set(red ? [255, 40, 40] : [60, 120, 255], i); px[i + 3] = 255; } let t = ''; for (let i = 0; i < px.length; i += 32768) t += String.fromCharCode(...px.subarray(i, i + 32768)); pics.push(btoa(t)); }
          r.setPixelRatio(small); r.setSize(innerWidth, innerHeight, false); stage.paused = false; stage.wake();
        }
        return { ...worst, pics };
      }, { views: VIEWS, W, H, keep: !!process.env.SHOTS });
      const told = (f) => `${f.patch} pixels in patches of ${f.all} in all from '${f.view}': ${f.of}; twenty times as large ${f.close}: ${f.closeOf}`, fine = (f) => f.patch < 12 && f.close <= SEEN;
      ok(`${id}, ${size} x ${size}: no two surfaces in one place`, fine(r.flickers), told(r.flickers)); ok(`${id}, ${size} x ${size}: nothing is open to a side`, fine(r.open), told(r.open)); await keep(`${id}-${size}`, r.pics);
    }
    const r = await S(async ({ N }) => {
      const { ORIENTATIONS } = await import('/src/core/pieces.ts'), { CUBE } = await import('/src/scene/layout.ts'), { stage } = window.singularity, { renderer: r, scene, worldScene, rig } = stage;
      stage.paused = true; await new Promise((r) => setTimeout(r, 80));
      const lights = new Set(); scene.traverse((o) => { if (o.isLight) for (let x = o; x; x = x.parent) lights.add(x); });
      scene.traverse((o) => { if (!lights.has(o) && o.parent && lights.has(o.parent)) o.visible = false; });
      scene.background = null; scene.fog = null; r.setPixelRatio(1); r.setSize(N, N, false);
      const camera = rig.camera.clone(); camera.clearViewOffset(); Object.assign(camera, { fov: 30, aspect: 1, near: 0.5, far: 400 }); camera.updateProjectionMatrix();
      // Two ways of standing that differ by a turn about the upright axis alone are one.
      const cubes = (o) => (o.vox ? o.vox.split(';').map((c) => c.split(',').map(Number)) : Array.from({ length: o.w * o.h * o.z }, (_, k) => [k % o.w, Math.floor(k / o.w) % o.h, Math.floor(k / o.w / o.h)]));
      const stance = (o) => { let c = cubes(o), best = ''; for (let t = 0; t < 4; t++) { c = c.map(([x, y, l]) => [-y, x, l]); const mx = Math.min(...c.map((q) => q[0])), my = Math.min(...c.map((q) => q[1])), k = c.map(([x, y, l]) => `${x - mx},${y - my},${l}`).sort().join(';'); if (!best || k < best) best = k; } return best; };
      const seen = new Set(), worst = {}; let n = 0;
      for (const owner of ['light', 'dark']) for (const [type, list] of Object.entries(ORIENTATIONS)) for (const [i, o] of list.entries()) {
        const key = `${owner} ${type} ${stance(o)}`; if (seen.has(key)) continue; seen.add(key); n++;
        const look = worldScene.piece({ id: `${owner}-${type}-${i % 3}`, type, owner, row: 4, col: 4, ...o }), tall = (o.z ?? 1) * CUBE, away = Math.max(4, (Math.hypot(o.w, o.h, o.z) * CUBE) / (2 * Math.tan(Math.PI / 12)) * 1.1);
        scene.add(look.mesh);
        // From below as well, high in the air: a piece shows its underside as it rolls.
        for (const [a, up] of [[0.96, 0.25], [2.53, 0.85], [4.1, 0.25], [5.67, 0.85], [0.6, -0.7]]) {
          const y = tall / 2 + (up < 0 ? 30 : 0); look.mesh.position.set(0, y, 0);
          camera.position.set(Math.sin(a) * Math.cos(up) * away, y + Math.sin(up) * away, Math.cos(a) * Math.cos(up) * away); camera.lookAt(0, y, 0); camera.updateMatrixWorld();
          // The steps of the depth grow with the square of the distance: here as from 40 away.
          const found = { flickers: window.solid.flickers(scene, camera, (4 / 2 ** 24) * (40 / away) ** 2, false), open: window.solid.open(scene, camera, 0.06, false) };
          const which = `${owner} ${type} ${i}${up < 0 ? ' from below' : ''}`;
          for (const [k, f] of Object.entries(found)) { const e = (worst[k] ??= { patch: -1, close: -1 }); if (f.patch > e.patch) Object.assign(e, { all: f.all, patch: f.patch, of: which }); if (f.close > e.close) Object.assign(e, { close: f.close, closeOf: `${which}${f.closeOf}` }); }
        }
        scene.remove(look.mesh); look.dispose();
      }
      return { n, ...worst };
    }, { N: 130 });
    const told = (f) => `${f.patch} of ${f.all} pixels of ${f.of}; twenty times as large ${f.close} of ${f.closeOf}`, fine = (f) => f.patch < 6 && f.close <= SEEN;
    ok(`${id}: each piece in every way it can stand (${r.n}): no two surfaces in one place`, r.n > 70 && fine(r.flickers), told(r.flickers)); ok(`${id}: each piece in every way it can stand: nothing is open to a side`, fine(r.open), told(r.open));
  }
};
