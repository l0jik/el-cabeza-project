/** The first lesson, the danger alert and its demonstration, closed corners, and the fingers a phone adds. */
export default async ({ p, shot, S, wait, ok }) => {
  const idle = () => p.waitForFunction(() => { const s = window.singularity.session; return !s.moving.value && !s.thinking.value && s.turn.value.player !== window.singularity.settings.value.computer; }, null, { timeout: 20000 });
  const lesson = () => p.locator('.lesson p').textContent();
  await S(() => { const { settings } = window.singularity; settings.value = { ...settings.value, options: { ...settings.value.options, slide: true } }; }); await wait(300);
  await p.getByRole('button', { name: /First time here/ }).click(); await wait(1500); ok('the lesson starts', /tapping one/.test(await lesson())); await shot('lesson1');
  const step = () => S(() => { const s = window.singularity.session, q = s.match.pieces.find((x) => x.owner === 'light' && x.type !== 'cabeza' && x.type !== 'opa' && s.match.canMove(x.id)); s.select(q.id); return q.id; }), id = await step(); await wait(200); ok('says what the outlines are', /The outlines/.test(await lesson())); await shot('lesson2');
  await S((id) => { const s = window.singularity.session; return s.act(id, s.match.moves(id)[0].key); }, id); await wait(200); ok('offers the second action', /one more action/.test(await lesson())); await shot('lesson3');
  await p.getByRole('button', { name: 'End turn' }).click(); await wait(200); ok('waits for the computer', /computer moves/.test(await lesson())); await idle(); await wait(400); ok('comes back', /Your turn again/.test(await lesson())); await shot('lesson4');
  await p.getByRole('button', { name: 'Play on' }).click(); await wait(200); ok('and goes', !(await p.locator('.lesson').count()));
  await S(() => { window.singularity.session.newGame(); }); await wait(400); ok('the rules chosen before are back', await S(() => window.singularity.settings.value.options.slide && window.singularity.session.phase.value === 'setup'));

  const put = (laws, pieces, computer) => S(async ([laws, pieces, computer]) => {
    const { session: s, stage, settings } = window.singularity, { Match } = await import('/src/game/match.ts'), { saveMatch } = await import('/src/game/record.ts'), { NO_LAWS } = await import('/src/core/types.ts');
    settings.value = { ...settings.value, computer, first: 'light', level: 'easy' };
    const m = new Match({ rules: { rows: 10, cols: 10, laws: { ...NO_LAWS, ...laws }, blackHoles: [], missing: [] }, pieces: pieces.map((q) => ({ w: 1, h: 1, z: 1, ...q, id: `${q.owner}-${q.type}${q.n ?? ''}` })), first: 'light' });
    localStorage.setItem('singularity:game', saveMatch(m)); if (!s.resume()) throw new Error('not taken'); void stage;
  }, [laws, pieces, computer]).then(() => wait(1600));
  const C = { type: 'cabeza', owner: 'light' }, dk = { type: 'cabeza', owner: 'dark', row: 0, col: 9 }, foe = (row, col, n) => ({ type: 'turrito', owner: 'dark', row, col, n });
  // the alert
  await put({}, [{ ...C, row: 6, col: 4 }, { type: 'turrito', owner: 'light', row: 9, col: 0 }, dk, foe(6, 6, 1)], 'dark'); await p.waitForFunction(() => window.singularity.session.danger.value); await wait(400);
  ok('the alert says what to do', /green square/.test(await p.locator('.bar').textContent()), await p.locator('.bar').textContent()); await shot('danger');
  const cam = () => S(() => { const g = window.singularity.stage.rig.goal; return [g.theta, g.phi, g.radius].map((x) => x.toFixed(3)).join(); }), was = await cam();
  await p.getByRole('button', { name: 'Show me' }).click(); await wait(1500); ok('acts it out from the side', was !== await cam() && await S(() => window.singularity.session.showing.value)); await shot('shown');
  await p.waitForFunction(() => !window.singularity.session.moving.value, null, { timeout: 15000 }); await wait(300); ok('and puts everything back', was === await cam() && await S(() => { const { session: s, stage } = window.singularity; return s.match.pieces.every((q) => Math.abs(stage.table.actor(q.id).position.x - stage.layout.rest(q)[0]) < 0.2); }));
  // taking a move back in the middle of it, with a view of one's own
  await S(() => { const { session: s, stage } = window.singularity; stage.rig.turn(60, 20); s.moved(); return s.act('light-turrito', 0); }); await p.waitForFunction(() => window.singularity.session.danger.value); await wait(300); const own = await cam();
  await p.getByRole('button', { name: 'Show me' }).click(); await wait(500); ok('looks from the side again', own !== await cam()); await p.keyboard.press('Control+KeyZ'); await wait(1200); ok('undo in the middle of it gives the view back', own === await cam(), `${own} / ${await cam()}`);
  // closed corners: markers, the tap, the alert and its safe squares
  const ring = [{ ...C, row: 6, col: 4 }, dk, foe(5, 4, 1), foe(6, 5, 2)], marked = () => S(() => { const s = window.singularity.session; s.select('light-cabeza'); return window.singularity.stage.table.markers.moves.map((m) => m.key).join(); });
  await put({ closedCorners: true }, ring, null); ok('no marker on the closed diagonal', !(await marked()).split(',').includes('1')); await shot('closed');
  await S(() => { const { stage, session } = window.singularity, q = stage.rig.toScreen(stage.layout.x(5.5), 0, stage.layout.z(5.5)); session.tap(q.x, q.y, false); }); await wait(300); ok('the tap is answered', await p.getByText('Closed corner').first().isVisible()); await shot('closed-note');
  await put({ closedCorners: false }, ring, null); ok('a marker with the rule off', (await marked()).split(',').includes('1'));
  const safe = async (closed) => { await put({ closedCorners: closed }, ring, 'dark'); await p.waitForFunction(() => window.singularity.session.danger.value); return S(() => Object.values(window.singularity.session.danger.value.escapes).flat().map((e) => `${e.row},${e.col}`)); };
  // (With one action it could step there; with two it may also go round, so only the way matters.)
  const open = await safe(false), shut = await safe(true); ok('the alert reckons with the rule', open.length >= shut.length && JSON.stringify(open) !== '[]', `${open} / ${shut}`);

  // fingers
  await put({}, [{ ...C, row: 6, col: 4 }, { type: 'turrito', owner: 'light', row: 8, col: 6 }, dk], null);
  const cdp = await p.context().newCDPSession(p), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }), { width: w, height: h } = p.viewportSize(), g = () => S(() => ({ ...window.singularity.stage.rig.goal }));
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const a = await g(); await touch('touchStart', [[w * .4, h * .4]]); await touch('touchStart', [[w * .4, h * .4], [w * .6, h * .4]]); for (let i = 1; i <= 6; i++) await touch('touchMove', [[w * (.4 - .03 * i), h * .4], [w * (.6 + .03 * i), h * .4]]); await touch('touchEnd', []); await wait(300);
  ok('a pinch comes closer', (await g()).radius < a.radius * 0.9);
  // two fingers together, or one round the other; dispatched in few steps, so that a stroke is quick here too
  const view = () => S(() => window.singularity.session.view.value), two = async (f, n = 3) => { await touch('touchStart', f(0)); for (let i = 1; i <= n; i++) await touch('touchMove', f(i / n)); await touch('touchEnd', []); await wait(300); }, calm = (v) => S((v) => { const { session: s, stage } = window.singularity; s.look(v); stage.rig.settle(); }, v);
  await calm('top'); await two((k) => [[w * .4, h * (.6 - .3 * k)], [w * .6, h * (.6 - .3 * k)]]); ok('two fingers drawn up never turn the board', Math.abs(Math.sin((await g()).theta)) < 0.01);
  await calm('top'); await two((k) => [[w * (.5 - .2 * Math.cos(k)), h * .4 - w * .2 * Math.sin(k)], [w * (.5 + .2 * Math.cos(k)), h * .4 + w * .2 * Math.sin(k)]], 8); ok('a twist does', Math.abs(Math.sin((await g()).theta)) > 0.4 && (await view()) === null);
  await S(() => window.singularity.stage.rig.settle()); await wait(600);
  // A slow machine hears of the fingers a while after they are gone.
  const hid = (want) => p.waitForFunction((want) => window.singularity.session.controlsHidden.value === want, want, { timeout: 5000 }).then(() => true, () => false);
  const four = [[w * .3, h * .3], [w * .5, h * .3], [w * .3, h * .5], [w * .5, h * .5]]; for (let i = 1; i <= 4; i++) await touch('touchStart', four.slice(0, i)); await touch('touchEnd', []); await wait(300); ok('four fingers hide the controls', await hid(true));
  for (let i = 1; i <= 4; i++) await touch('touchStart', four.slice(0, i)); await touch('touchEnd', []); await wait(300); ok('and bring them back', await hid(false));
  // Real fingers land one after another and drift as they do: the view must not follow the first two. The events carry a phone's
  // times, however slowly this machine draws. Frames pass between them, in which a pinch would be acted on.
  await S(() => { const { session: s, stage } = window.singularity; s.controlsHidden.value = false; s.look('player'); stage.rig.settle(); }); await wait(300);
  const land = (steps) => S(async ([steps, w, h]) => {
    const { session: s, stage } = window.singularity, el = document.querySelector('canvas'), frame = () => new Promise((r) => requestAnimationFrame(() => r())), t0 = performance.now();
    const at = [[.3, .3], [.5, .3], [.3, .5], [.5, .5]].map(([x, y]) => [x * w, y * h]), now = () => JSON.stringify([stage.rig.goal.theta, stage.rig.goal.phi, stage.rig.touched, s.view.value]), was = now(); let most = 0; const r0 = stage.rig.goal.radius;
    // The view it was, fitted to whatever the controls leave free now.
    const fitted = () => Object.entries(stage.rig.viewPose(s.view.value ?? 'top', 'light')).every(([k, v]) => Math.abs(v - stage.rig.goal[k]) < 1e-6);
    for (const [t, type, id, off] of steps) {
      const e = new PointerEvent('pointer' + type, { pointerId: 20 + id, isPrimary: id === 0, pointerType: 'touch', bubbles: true, cancelable: true, clientX: at[id][0] + (id % 2 ? off : -off), clientY: at[id][1] });
      Object.defineProperty(e, 'timeStamp', { value: t0 + t }); el.dispatchEvent(e); await frame(); await frame(); if (type !== 'up') most = Math.max(most, Math.abs(stage.rig.goal.radius / r0 - 1));
    }
    return { same: now() === was && fitted(), most, hidden: s.controlsHidden.value, now: now() + was + fitted() };
  }, [steps, w, h]);
  const lift = (t, n) => Array.from({ length: n }, (_, i) => [t + i * 10, 'up', i, 0]), two4 = [[0, 'down', 0, 0], [20, 'move', 0, 12], [40, 'down', 1, 0], [60, 'move', 1, 8], [80, 'move', 0, 18]], late = [[180, 'move', 1, 30], [200, 'move', 0, 40]];
  for (const [what, steps] of [['quick', two4], ['slow', [...two4, ...late]]]) for (const hides of [true, false]) {
    const r = await land([...steps, [230, 'down', 2, 0], [260, 'down', 3, 0], ...lift(330, 4)]);
    ok(`four ${what} sloppy fingers ${hides ? 'hide' : 'bring back'} the controls`, r.hidden === hides); ok('and leave the view alone', r.same, r.now); if (what === 'quick') ok('without so much as a twitch', r.most === 0, r.most);
  }
  { const r = await land([...two4, ...late, [230, 'down', 2, 0], ...lift(330, 3)]); ok('three fingers do nothing', r.same && !r.hidden, r.now); }
  { const r = await land([...two4, ...late, ...lift(330, 2)]); ok('two still pinch', r.most > 0.05 && !r.same, r.most); }
  await S(() => window.singularity.session.look('top')); await wait(1500);
  await touch('touchStart', [[w * .4, h * .4]]); await touch('touchCancel', []); const t = await S(() => { const { stage } = window.singularity, l = stage.layout, q = window.singularity.session.match.piece('light-turrito'), [x, , z] = l.rest(q); return stage.rig.toScreen(x, 0.4, z); }); await touch('touchStart', [[t.x, t.y]]); await touch('touchEnd', []); await wait(200); ok('no ghost finger after a cancelled touch', await S(() => window.singularity.session.selected.value?.id) === 'light-turrito');
  await S(() => { window.singularity.settings.value = { ...window.singularity.settings.value, motion: 'reduced' }; window.singularity.session.look('top'); }); await wait(500); ok('calm movement: the view is there at once', await S(() => Math.abs(window.singularity.stage.rig.pose.phi - 0.012) < 0.01));
};
