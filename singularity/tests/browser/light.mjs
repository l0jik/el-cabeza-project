/**
 * Futuris: the light of the lines has no crease in it; the pieces are glass, with their own back edges, the lattice and
 * whatever stands behind them seen through them, as dimly as the owner set it; a missing square goes on below the board as a beam of darkness, and a singularity does not;
 * a piece that comes apart is the same afterwards.
 */
export default async ({ p, shot, S, wait, ok }) => {
  if (!/world=futuris/.test(p.url())) { await p.goto(p.url().replace(/world=\w+/, 'world=futuris')); await p.waitForFunction(() => { const s = window.singularity?.session; return s?.world.value?.id === 'futuris' && !s.loading.value; }, null, { timeout: 40000 }); await wait(700); }
  // No glitch may run while the glass is measured: one of them thins it, and let 0.64 through where 0.23 was wanted.
  await S(() => window.singularity.stage.worldScene.options.find((o) => o.id === 'faults').set('off'));
  /** Holds the page still with the camera there, and hands the picture to `how` in the page: brightness by place in the scene, 0 to 255. `again` takes a new picture. */
  const look = async (pose, how) => {
    await S((pose) => { const { stage: s } = window.singularity; Object.assign(s.rig.goal, s.rig.viewPose('player', 'light'), { x: 0, y: 0, z: 0 }, pose); s.rig.settle(); s.shade(); s.wake(0.2); }, pose);
    await wait(900);
    return p.evaluate(`(() => {
      const { stage: s } = window.singularity, r = s.renderer, gl = r.getContext(), l = s.layout; s.paused = true;
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4), v = s.rig.camera.position.clone(), again = () => { r.render(s.scene, s.rig.camera); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); };
      again();
      const one = (x, y) => { const i = 4 * (Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))); return (px[i] + px[i + 1] + px[i + 2]) / 3; };
      const at = (x, y, z) => { v.set(x, y, z).project(s.rig.camera); const a = (v.x * .5 + .5) * w - .5, b = (v.y * .5 + .5) * h - .5, i = Math.floor(a), j = Math.floor(b), f = a - i, g = b - j; return (one(i, j) * (1 - f) + one(i + 1, j) * f) * (1 - g) + (one(i, j + 1) * (1 - f) + one(i + 1, j + 1) * f) * g; };
      const said = (${how})(at, l, again);
      s.paused = false; s.wake();
      return said;
    })()`);
  };
  await S(() => { const { session, settings } = window.singularity; settings.value = { ...settings.value, computer: null }; session.playClassic(); session.begin(); }); await wait(900);
  // Across a diagonal the light dips. A smooth dip is a parabola: a fourth of the way out it has risen a sixteenth. A crease has risen a fourth.
  const dip = await look({ theta: 0, phi: 0.02, radius: 10 }, `(at, l) => {
    let near = 0, wide = 0; const Q = l.x(1) - l.x(0), n = .13 / Math.SQRT2;
    for (const [row, col] of [[4, 3], [4, 4], [4, 5], [4, 6], [5, 3], [5, 4], [5, 5], [5, 6]]) for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let k = .18; k < .34; k += .01) {
      const x = l.x(col + .5 + i * (.5 - k)), z = l.z(row + .5 + j * (.5 - k)), f = (d) => at(x + i * d * n * Q, 0, z - j * d * n * Q);
      const mid = f(0); near += f(.25) + f(-.25) - 2 * mid; wide += f(1) + f(-1) - 2 * mid;
    }
    return { near, wide, share: near / wide };
  }`);
  ok('no crease down the diagonals of a square', dip.wide > 50 && dip.share < 0.1, JSON.stringify(dip));
  await shot('lines');
  // Through each side's big block, from the far side of the board: the lines under it, and the small block behind it.
  for (const [side, theta, lets] of [['dark', 0, 0.23], ['light', Math.PI, 0.162]]) {
    const glass = await look({ theta, phi: 1, radius: 12 }, `(at, l, again) => {
      const { session, stage: s } = window.singularity, eye = s.rig.camera.position, find = (type) => session.match.pieces.find((p) => p.owner === '${side}' && p.type === type), big = find('opa'), small = find('turrito');
      const box = (p, less = 0) => { const [x, y, z] = l.rest(p), c = .87; return [[x - p.w * c / 2 + less, y - p.z * c / 2 + less, z - p.h * c / 2 + less], [x + p.w * c / 2 - less, y + p.z * c / 2 - less, z + p.h * c / 2 - less]]; };
      // How far along the way from the eye to a point a box begins, or nothing where the way misses it.
      const meets = (to, [lo, hi]) => { let a = 0, b = 1; ['x', 'y', 'z'].forEach((k, i) => { const d = to[i] - eye[k], p = (lo[i] - eye[k]) / d, q = (hi[i] - eye[k]) / d; a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)); }); return a < b ? a : null; };
      const others = session.match.pieces.filter((p) => p !== big), through = (to, but) => meets(to, box(big, .12)) !== null && others.every((p) => p === but || meets(to, box(p, -.06)) === null);
      const mean = (list, f) => list.reduce((n, x) => n + f(x), 0) / list.length, Q = l.x(1) - l.x(0);
      const lines = []; for (let c = 1; c < 10; c++) for (let r = .5; r < 10; r += .1) { if (Math.abs(r - Math.round(r)) < .2) continue; const on = [l.x(c), 0, l.z(r)], by = [-.3, .3].map((d) => [on[0] + d * Q, 0, on[2]]); if ([on, ...by].every((p) => through(p))) lines.push([on, ...by]); }
      const line = mean(lines, ([on, a, b]) => at(...on) - (at(...a) + at(...b)) / 2);
      const [lo, hi] = box(small, .1), spots = []; for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) { const p = [lo[0] + (hi[0] - lo[0]) * i / 6, lo[1] + (hi[1] - lo[1]) * j / 6, eye.z > 0 ? hi[2] + .1 : lo[2] - .1]; if (through(p, small)) spots.push(p); }
      const show = (p, on) => { s.table.actor(p.id).visible = on; }, look = () => { again(); return spots.map((p) => at(...p)); }, far = (a, b) => mean(a.map((x, i) => Math.abs(x - b[i])), (x) => x);
      const both = look(); show(small, false); const alone = look(); show(big, false); const none = look(); show(small, true); const bare = look(); show(big, true);
      s.table.highlight((id) => (id === big.id ? 2 : 0)); const chosen = far(both, look()); s.table.highlight(() => 0); again();
      // Along the foot of its far side, with that line and without it.
      const back = []; s.table.actor(big.id).traverse((o) => { if (o.isLineSegments && o.userData.part === 0) back.push(o); });
      const [low, high] = box(big), foot = Array.from({ length: 24 }, (_, i) => [low[0] + (high[0] - low[0]) * (i + 1) / 25, low[1] + .007, eye.z > 0 ? low[2] + .007 : high[2] - .007]).filter((p) => through(p));
      const along = () => foot.map(([x, y, z]) => Array.from({ length: 13 }, (_, i) => at(x, y + (i - 6) * .005, z))), on = along(); back.forEach((o) => { o.visible = false; }); again(); const off = along(); back.forEach((o) => { o.visible = true; }); again();
      const edge = foot.filter((_, i) => Math.max(...on[i].map((v, k) => Math.abs(v - off[i][k]))) > 3).length / foot.length;
      return { lines: lines.length, line, spots: spots.length, behind: far(both, alone), bare: far(bare, none), chosen, foot: foot.length, edge };
    }`);
    ok(`the lattice is seen through the ${side} glass`, glass.lines > 5 && glass.line > 5, JSON.stringify(glass));
    ok('and so is a piece behind it, as dimly as it was set', glass.spots > 10 && Math.abs(glass.behind / glass.bare - lets) < 0.03, JSON.stringify(glass));
    ok('and so are its own back edges', glass.foot > 8 && glass.edge > 0.8, JSON.stringify(glass));
    ok('a chosen one is lit round its edge, not inside', glass.chosen < 4, JSON.stringify(glass));
    await shot(`glass-${side}`);
  }
  await S(async () => {
    const { session, settings } = window.singularity, spot = (row, col) => [{ row, col, random: false }];
    session.endGame?.(); session.playNova({ ...settings.value.options, cols: 10, rows: 10, missingSquares: true, missingPairs: 1, missingSpots: spot(4, 7), blackHoleSquares: true, holeSets: 1, holeSpots: spot(3, 3) });
    session.begin();
  }); await wait(900);
  const under = await look({ theta: 0, phi: 1.3, radius: 17 }, `(at, l) => {
    const { missing, blackHoles } = window.singularity.session.match.rules, y = -4.6, patch = (x, z) => { let n = 0; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) n += at(x + i * .05, y + j * .1, z); return n / 25; }, dark = (s) => patch(...l.centre(s));
    return { gap: missing.map(dark), hole: blackHoles.map(dark), between: [patch(0, 0), patch(.4, 0), patch(-.4, 0)] };
  }`);
  const light = Math.min(...under.between);
  ok('a light behind the board, below it', light > 25, JSON.stringify(under));
  ok('a beam of darkness under a missing square', Math.max(...under.gap) < 0.65 * light, JSON.stringify(under));
  ok('and none under a singularity', Math.min(...under.hole) > 0.8 * light, JSON.stringify(under));
  await shot('beams');
  // The fault that takes the pieces apart, run by hand: half way through, and once it is over.
  await S(() => { const { session } = window.singularity; session.endGame?.(); session.playClassic(); session.begin(); session.look('player'); }); await wait(1500);
  const apart = await S(async () => {
    const { session, stage: s } = window.singularity, { Inside } = await import('/src/worlds/futuris/inside.ts'), { tick } = Inside.prototype, r = s.renderer, gl = r.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    s.paused = true;
    let inside = null, now = 0; Inside.prototype.tick = function (n) { inside = this; now = n; return tick.call(this, n); };
    const on = (seconds) => { for (let t = 0; t < seconds; t += 1 / 30) s.worldScene.update(1 / 30, 0); }, look = () => { const px = new Uint8Array(w * h * 4); r.render(s.scene, s.rig.camera); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    /** The share of the picture that is not the same, in hundredths. */
    const other = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 8) n++; return (100 * n) / (w * h); };
    on(6); const before = look(), lasts = inside.run(now, session.match.pieces.map((p) => p.id), 0, 'break'); on(lasts / 2); const half = look(); on(lasts); const over = look();
    Inside.prototype.tick = tick; s.paused = false; s.wake();
    return { half: other(before, half), over: other(before, over) };
  });
  ok('a fault takes the pieces apart', apart.half > 0.5, JSON.stringify(apart)); ok('and puts them together again to the hair', apart.over < 0.01, JSON.stringify(apart));
};
