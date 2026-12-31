/** Futuris: the light of the lines has no crease in it; a missing square goes on below the board as a beam of darkness, and a singularity does not. */
export default async ({ p, shot, S, wait, ok }) => {
  if (!/world=futuris/.test(p.url())) { await p.goto(p.url().replace(/world=\w+/, 'world=futuris')); await p.waitForFunction(() => { const s = window.singularity?.session; return s?.world.value?.id === 'futuris' && !s.loading.value; }, null, { timeout: 40000 }); await wait(700); }
  /** Holds the page still with the camera there, and hands the picture to `how` in the page: brightness by place in the scene, 0 to 255. */
  const look = async (pose, how) => {
    await S((pose) => { const { stage: s } = window.singularity; Object.assign(s.rig.goal, s.rig.viewPose('player', 'light'), { x: 0, y: 0, z: 0 }, pose); s.rig.settle(); s.shade(); s.wake(0.2); }, pose);
    await wait(900);
    return p.evaluate(`(() => {
      const { stage: s } = window.singularity, r = s.renderer, gl = r.getContext(), l = s.layout; s.paused = true; r.render(s.scene, s.rig.camera);
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4), v = s.rig.camera.position.clone(); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); s.paused = false; s.wake();
      const one = (x, y) => { const i = 4 * (Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))); return (px[i] + px[i + 1] + px[i + 2]) / 3; };
      const at = (x, y, z) => { v.set(x, y, z).project(s.rig.camera); const a = (v.x * .5 + .5) * w - .5, b = (v.y * .5 + .5) * h - .5, i = Math.floor(a), j = Math.floor(b), f = a - i, g = b - j; return (one(i, j) * (1 - f) + one(i + 1, j) * f) * (1 - g) + (one(i, j + 1) * (1 - f) + one(i + 1, j + 1) * f) * g; };
      return (${how})(at, l);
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
};
