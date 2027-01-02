/**
 * Two fingers drawn down look from above, drawn up from the player's side; the four-finger tap hides the controls. On whatever fingers
 * are on, the board then takes up all the screen there is, and nothing that stands on it is lost. On a desk it keeps its air.
 */
export default async ({ p, shot, S, wait, ok }) => {
  const touch = !!(await S(() => navigator.maxTouchPoints));
  const settle = async () => { await S(() => { const { stage } = window.singularity; stage.rig.settle(); stage.wake(0.2); }); await wait(120); };
  /** A big board with every sort of piece on it, begun. */
  const begin = (cols = 12, rows = 13, laws = {}) => S(async ([cols, rows, laws]) => {
    const { session: s, settings } = window.singularity;
    settings.value = { ...settings.value, computer: null, first: 'light', checkAlert: false };
    s.playNova({ ...settings.value.options, cols, rows, slide: true, codo: 1, rayo: 1, arcoChico: 1, hombro: 1, ...laws }); s.begin();
  }, [cols, rows, laws]).then(() => wait(500)).then(settle);
  /** Fingers with a hand's own times, and pictures drawn between their movements, however slowly this machine gets round to it. */
  const fingers = (steps) => S(async (steps) => {
    const el = document.querySelector('canvas'), frame = () => new Promise((r) => requestAnimationFrame(() => r())), t0 = performance.now();
    for (const [t, type, id, x, y] of steps) {
      const e = new PointerEvent('pointer' + type, { pointerId: 40 + id, isPrimary: id === 0, pointerType: 'touch', bubbles: true, cancelable: true, clientX: x, clientY: y });
      Object.defineProperty(e, 'timeStamp', { value: t0 + t }); el.dispatchEvent(e); if (type === 'move') { await frame(); await frame(); }
    }
  }, steps);
  const swipe = async (down) => {
    const { w, h } = await S(() => ({ w: innerWidth, h: innerHeight })), far = Math.min(210, h * 0.4), y = (k) => h / 2 + (down ? 1 : -1) * far * (k - 0.5), x = [w / 2 - 45, w / 2 + 45], steps = [];
    x.forEach((x, i) => steps.push([4 * i, 'down', i, x, y(0)]));
    for (let k = 1; k <= 6; k++) x.forEach((x, i) => steps.push([22 * k + 3 * i, 'move', i, x, y(k / 6)]));
    x.forEach((x, i) => steps.push([150 + 6 * i, 'up', i, x, y(1)]));
    await fingers(steps); await settle();
  };
  const four = async () => {
    const { w, h } = await S(() => ({ w: innerWidth, h: innerHeight })), at = [0, 1, 2, 3].map((i) => [w * (0.35 + 0.1 * i), h * 0.5]);
    await fingers([...at.map(([x, y], i) => [10 * i, 'down', i, x, y]), ...at.map(([x, y], i) => [120 + 8 * i, 'up', i, x, y])]); await wait(60); await settle();
  };
  /** The board and all its pieces on the screen, and the part of it that no bar covers. */
  const see = () => S(() => {
    const { session: s, stage: { layout, rig } } = window.singularity, xs = [], ys = [], w = innerWidth, h = innerHeight, box = (q) => document.querySelector(q)?.getBoundingClientRect();
    const boxes = [[-layout.slabX / 2, -0.375, -layout.slabZ / 2, layout.slabX / 2, 0, layout.slabZ / 2], ...s.pieces.value.map((q) => layout.box(q))];
    for (const b of boxes) for (let c = 0; c < 8; c++) { const o = rig.toScreen(b[c & 1 ? 3 : 0], b[c & 2 ? 4 : 1], b[c & 4 ? 5 : 2]); xs.push(o?.x ?? NaN); ys.push(o?.y ?? NaN); }
    const e = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }, free = { left: 0, right: w, top: 0, bottom: h };
    if (!s.controlsHidden.value) for (const q of ['.head', '.corner-buttons', '.bar.turn', '.panel.result']) {
      const b = box(q); if (!b) continue;
      // On a short screen the turn's panel is a column at the side, under the buttons.
      if (b.height > h * 0.6 || (h < 480 && b.width < w * 0.6 && b.left > w / 2 && q !== '.corner-buttons')) free.right = Math.min(free.right, b.left); else if (b.top > h / 2) free.bottom = Math.min(free.bottom, b.top); else if (h >= 480 || q === '.head') free.top = Math.max(free.top, b.bottom);
    }
    const fw = free.right - free.left, fh = free.bottom - free.top;
    return { ...e, w, h, free, inside: e.left >= free.left && e.right <= free.right && e.top >= free.top && e.bottom <= free.bottom, share: Math.max((e.right - e.left) / fw, (e.bottom - e.top) / fh), wide: (e.right - e.left) / w, high: (e.bottom - e.top) / h, view: s.view.value, radius: rig.goal.radius };
  });
  /** As far from the top of what one sees as from its foot, and from its left as from its right. */
  const even = (what, e) => ok(`${what}: in the middle`, Math.abs(e.top - (e.h - e.bottom)) < 2 && Math.abs(e.left - (e.w - e.right)) < 2, say(e));
  const say = (e) => `${Math.round(e.left)}..${Math.round(e.right)} x ${Math.round(e.top)}..${Math.round(e.bottom)} in ${JSON.stringify(e.free)} of ${e.w}x${e.h}, ${e.view}`;
  /** All of it in sight, and as large as it can be: it reaches to two opposite sides, but for a rim. */
  const full = (what, e, view, least = 0.94) => { ok(`${what}: nothing is lost`, e.inside, say(e)); ok(`${what}: it fills the screen`, e.share > least && e.view === view, `${e.share.toFixed(3)} ${say(e)}`); };
  const hidden = () => S(() => window.singularity.session.controlsHidden.value);

  if (!touch) {
    // A desk: as it was, with some air round the board, but with the controls away it has the whole window.
    await begin(); await S(() => window.singularity.session.look('top')); await settle();
    const a = await see(); ok('on a desk the board keeps its air', a.inside && a.share > 0.7 && a.share < 0.92, `${a.share.toFixed(3)} ${say(a)}`);
    await p.keyboard.press('KeyH'); await wait(200); await settle(); const b = await see(); ok('with the controls away it has the whole window', b.high > a.high * 1.1 && Math.abs(b.top + b.bottom - b.h) < b.h * 0.04, say(b)); await shot('desk');
    await p.keyboard.press('KeyH'); await wait(200); await settle(); const c = await see(); ok('and it is as it was when they are back', Math.abs(c.radius - a.radius) < 0.01, `${a.radius} ${c.radius}`);
    await p.mouse.move(b.w / 2, b.h / 2); await p.mouse.down(); await p.mouse.move(b.w / 2 + 80, b.h / 2, { steps: 4 }); await p.mouse.up(); await settle(); const own = (await see()).radius;
    await p.keyboard.press('KeyH'); await wait(200); await settle(); ok("a view of the player's own stays as it is", (await see()).radius === own); await p.keyboard.press('KeyH');
    return;
  }

  const first = p.viewportSize();
  for (const [name, width, height] of [['an open fold', 852, 883], ['the same turned round', 883, 852], ['a phone', 390, 844], ['a small phone', 360, 640], ['a phone on its side', 740, 360], ['a tablet', 1280, 800]]) {
    await p.setViewportSize({ width, height }); await wait(200); await begin();
    // An upright phone leaves the words above the board what it doesn't need itself. It reaches from side to side then.
    const least = width <= 640 ? 0 : 0.94, check = (what, e, view) => { full(`${name}, ${what}`, e, view, least); if (!least) ok(`${name}, ${what}: from side to side`, e.wide > 0.95, say(e)); };
    await swipe(true); const top = await see(); check('two fingers down', top, 'top'); if (width === 852) await shot('down');
    await swipe(false); check('two fingers up', await see(), 'player'); if (width === 852) await shot('up');
    await swipe(true); await four(); ok(`${name}: four fingers hide the controls`, await hidden()); const bare = await see(); full(`${name}, controls hidden`, bare, 'top'); ok(`${name}: and the board is no smaller for it`, bare.wide * bare.high > top.wide * top.high * 0.98, `${say(top)} / ${say(bare)}`);
    await swipe(false); full(`${name}, controls hidden, two fingers up`, await see(), 'player'); await swipe(true); const again = await see(); full(`${name}, controls hidden, two fingers down`, again, 'top'); if (width === 852) await shot('hidden');
    await four(); const back = await see(); ok(`${name}: back with the controls, it is as it was`, !(await hidden()) && Math.abs(back.radius - top.radius) < 0.02, `${top.radius} ${back.radius}`);
  }

  // On the open fold once more, where the board reaches from bar to bar: what is said about a piece, and the badge of an alert put away, lie on neither the board nor its pieces.
  await p.setViewportSize({ width: 852, height: 883 }); await wait(200); const every = { diagonalSlide: true, shoving: true, shoveOnRolls: true, cantileverPivot: true };
  // With every rule on, these have the longest there are. One that is boxed in says why it can't move instead, so deal till one isn't.
  for (let i = 0, found = false; i < 8 && !found; i++) { await begin(12, 13, every); found = await S(() => { const s = window.singularity.session, q = s.match.pieces.find((q) => q.owner === 'light' && ['codo', 'hombro', 'rayo'].includes(q.type) && s.match.canMove(q.id)); s.select(q?.id ?? null); return !!q; }); }
  await swipe(true); const before = await see(); await wait(200);
  const words = await S(() => { const [g, h] = ['.guide', '.head'].map((q) => document.querySelector(q)); return { bottom: g.getBoundingClientRect().bottom, title: getComputedStyle(h).visibility, letters: g.textContent.length }; }); ok("the piece's guide is above the board, in the title's place, however long", words.letters > 260 && words.bottom <= before.top + 2 && words.title === 'hidden', JSON.stringify([words, before.top])); await shot('guide');
  await S(() => { const s = window.singularity.session; s.select(null); s.danger.value = { threats: [{ attacker: s.match.pieces.find((q) => q.owner === 'dark' && q.type === 'turrito').id }], escapes: {}, lines: [] }; s.quieted.value = true; }); await wait(400);
  const badge = await S(() => document.querySelector('.recall').getBoundingClientRect().top); ok('the badge is below it', badge >= before.bottom, `${badge} ${before.bottom}`); await S(() => { const s = window.singularity.session; s.danger.value = null; s.quieted.value = false; }); await wait(200); await settle();
  // What the device keeps for itself, a camera's cut-out say, is kept clear even with the controls away.
  const cdp = await p.context().newCDPSession(p), cut = (top, bottom, left = 0, right = 0) => cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, topMax: top, bottom, bottomMax: bottom, left, leftMax: left, right, rightMax: right } });
  await cut(48, 20); await wait(200); await four(); await swipe(true); const kept = await see(); ok("a camera's cut-out is kept clear", await hidden() && kept.top >= 48 && kept.bottom <= 863 && kept.high > 0.87, say(kept)); even('with a cut-out, from above', kept);
  await swipe(false); even("with a cut-out, from the player's side", await see()); await four(); await cut(0, 0); await wait(200);
  // Setting out by hand: the pieces that wait beside the board are in sight as well, all of them.
  const beside = await S(async () => {
    const { session: s, settings, stage } = window.singularity; s.newGame(); s.playNova({ ...settings.value.options, cols: 8, rows: 10, opening: 'byHand' }); s.begin(); await new Promise((r) => setTimeout(r, 500));
    const so = s.setOut.value, off = so.pieces.filter((q) => q.owner === 'light' && q.type !== 'cabeza'); s.setOut.value = { ...so, pieces: so.pieces.filter((q) => q.type === 'cabeza'), bench: off }; s.editSetOut('half');
    const out = {}; for (const v of [null, 'top', 'player']) { if (v) s.look(v); stage.rig.settle(); out[v ?? 'first'] = !stage.rig.covered(); } s.leaveSetOut(); settings.value = { ...settings.value, options: { ...settings.value.options, opening: 'standard' } }; return { ...out, off: off.length };
  }); ok('so are the pieces waiting to be set out', beside.off > 7 && beside.first && beside.top && beside.player, JSON.stringify(beside));

  // The end of a game, which is where it was seen: the card takes its room, and gives it back when it is hidden.
  await begin(10, 10);
  const put = (pieces) => S((pieces) => { const { session: s, stage } = window.singularity, m = s.match, C = m.constructor; s.match = new C({ rules: m.rules, first: 'light', pieces: pieces.map((q) => ({ w: 1, h: 1, z: 1, ...q })) }); s.select(null); s.pieces.value = s.match.pieces; stage.table.setPieces(s.match.pieces); s.look('top'); }, pieces).then(settle);
  const C = { id: 'light-cabeza', type: 'cabeza', owner: 'light', row: 4, col: 0 }, dark = { id: 'dark-cabeza', type: 'cabeza', owner: 'dark', row: 0, col: 9 }, act = (id, to) => S(async ([id, to]) => { const s = window.singularity.session, m = s.match.moves(id).find((n) => Object.entries(to).every(([k, v]) => n.to[k] === v)); if (!m) throw new Error(`no such move: ${id} ${JSON.stringify(s.match.moves(id).map((n) => n.to))}`); await s.act(id, m.key); }, [id, to]).then(() => wait(200)).then(settle);

  // What stands up at the edge is not lost; moves in the middle leave the picture alone.
  await put([C, dark, { id: 'light-flaco', type: 'flaco', owner: 'light', row: 9, col: 4, w: 2 }, { id: 'light-chato', type: 'chato', owner: 'light', row: 5, col: 5, w: 2, h: 2 }, { id: 'dark-turrito', type: 'turrito', owner: 'dark', row: 2, col: 5 }]);
  const calm = await see(); full('before a move', calm, 'top'); await act('light-chato', { row: 5, col: 7 }); const moved = await see(); ok('a move in the middle leaves the picture alone', Math.abs(moved.radius - calm.radius) < 1e-6 && Math.abs(moved.bottom - calm.bottom) < 0.5, `${say(calm)} / ${say(moved)}`);
  await S(() => window.singularity.session.endTurn()); await S(() => window.singularity.session.act('dark-turrito', window.singularity.session.match.moves('dark-turrito')[0].key)); await S(() => window.singularity.session.endTurn()); await wait(200);
  await act('light-flaco', { row: 9, col: 6, w: 1, z: 2 }); const tall = await see(); ok('a piece that stands up at the edge is all in sight', tall.inside, say(tall));

  await begin(10, 10); await put([{ ...C, row: 1, col: 0 }, { ...dark, row: 5, col: 5 }, { id: 'light-turrito', type: 'turrito', owner: 'light', row: 9, col: 4 }, { id: 'dark-turrito', type: 'turrito', owner: 'dark', row: 2, col: 9 }]);
  await act('light-cabeza', { row: 0, col: 0 }); await p.waitForFunction(() => window.singularity.session.phase.value === 'over'); await wait(1800); await settle();
  await swipe(true); full('after a game', await see(), 'top'); await swipe(false); full('after a game, two fingers up', await see(), 'player');
  await four(); await swipe(true); const end = await see(); full('after a game, with nothing else on the screen', end, 'top'); ok('and that is nearly all of it', end.high > 0.95 && end.wide > 0.9, say(end)); await shot('over');
  await four();

  // A view of the player's own is theirs: neither the controls nor a move change it.
  await begin(10, 10); await put([C, dark, { id: 'light-flaco', type: 'flaco', owner: 'light', row: 9, col: 4, w: 2 }]);
  const w = 852, h = 883, spread = (k) => [[w / 2 - 60 - 70 * k, h / 2], [w / 2 + 60 + 70 * k, h / 2]];
  await fingers([...spread(0).map(([x, y], i) => [5 * i, 'down', i, x, y]), ...Array.from({ length: 6 }, (_, k) => spread((k + 1) / 6).map(([x, y], i) => [60 * (k + 1) + 5 * i, 'move', i, x, y])).flat(), ...spread(1).map(([x, y], i) => [420 + 5 * i, 'up', i, x, y])]); await settle();
  const own = await see(); ok('a pinch comes closer', own.radius < calm.radius * 0.8 && own.view === null, `${own.radius}`);
  await act('light-flaco', { row: 9, col: 6, w: 1, z: 2 }); await four(); ok('and stays, whatever moves or goes', (await see()).radius === own.radius && await hidden()); await four();
  await swipe(true); full('until two fingers ask for the board again', await see(), 'top');

  // The plain game has nothing but a small mark in a corner. The board used to be in the middle of what was left under it, and under the camera: on an open fold 60 points too low, and 35 too far to one side with the camera there.
  await p.setViewportSize({ width: 852, height: 883 }); await p.goto(p.url().replace(/&world=\w+/, '')); await p.click('.begin'); await p.waitForSelector('.opening.ready'); await p.click('[data-way=classic]'); await wait(500); await p.click('[data-way=play]'); await p.waitForSelector('.opening', { state: 'detached', timeout: 40000 }); await wait(400);
  /** How many points of the mark have the board or a piece under them. (From the player's side the board is narrow at the top: what counts is its outline, not the box around it.) */
  const marked = () => S(() => {
    const { session: s, stage: { layout, rig } } = window.singularity, X = layout.slabX / 2, Z = layout.slabZ / 2, r = document.querySelector('.way .mark i').getBoundingClientRect(), points = [];
    for (let a = 0; a <= 6; a++) for (let b = 0; b <= 6; b++) points.push({ x: r.left + (r.width * a) / 6, y: r.top + (r.height * b) / 6 });
    const shapes = [[-X, -0.375, -Z, X, 0, Z], ...s.pieces.value.map((q) => layout.box(q))].map((b) => Array.from({ length: 8 }, (_, c) => rig.toScreen(b[c & 1 ? 3 : 0], b[c & 2 ? 4 : 1], b[c & 4 ? 5 : 2])));
    // A point is outside if, for two of the corners, the line through them has it on one side and every corner on the other.
    const outside = (q, at) => at.some((a) => at.some((b) => { const side = (o) => (b.x - a.x) * (o.y - a.y) - (b.y - a.y) * (o.x - a.x); return side(q) > 0 && at.every((o) => side(o) <= 1e-6); }));
    return { points: points.length, sees: shapes.some((at) => !outside({ x: innerWidth / 2, y: innerHeight / 2 }, at)), under: points.filter((q) => shapes.some((at) => !outside(q, at))).length, at: [Math.round(r.left), Math.round(r.bottom)] };
  });
  for (const [name, width, height, strips] of [['an open fold with a camera', 852, 883, [70, 0]], ['an open fold', 852, 883, [0, 0]], ['the same turned round', 883, 852, [0, 0]], ['and its camera at the side', 883, 852, [0, 0, 70, 0]], ['a phone with a camera', 390, 844, [48, 0]], ['a phone on its side', 740, 360, [0, 0]], ['a phone on its other side, with a camera', 740, 360, [0, 0, 0, 48]]]) {
    const [top, , left = 0, right = 0] = strips, side = Math.max(left, right);
    await p.setViewportSize({ width, height }); await cut(...strips); await wait(250);
    for (const down of [true, false]) {
      await swipe(down); const e = await see(), m = await marked(), what = `the plain game on ${name}, two fingers ${down ? 'down' : 'up'}`; even(what, e);
      ok(`${what}: nothing is lost, nor under the mark`, e.inside && e.top >= top && e.left >= left && e.right <= width - right && m.sees && m.under === 0, `${say(e)} ${JSON.stringify(m)}`); ok(`${what}: and it is large`, e.view === (down ? 'top' : 'player') && (e.wide > 0.96 * (1 - 2 * side / width) || e.high > 0.82), say(e)); if (width === 852 && top) await shot(down ? 'plain-down' : 'plain-up');
    }
  }
  await cut(0, 0); await p.setViewportSize(first);
};
