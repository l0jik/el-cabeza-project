export default async ({ p, shot, S, wait, ok }) => {
  // a hand-made position through the session's own match
  const put = (laws, pieces, extra = {}) => S(async ([laws, pieces, extra]) => {
    const { session: s, stage, settings } = window.singularity;
    const { Match } = await import('/src/game/match.ts'); const { NO_LAWS } = await import('/src/core/types.ts');
    settings.value = { ...settings.value, computer: extra.computer ?? null, first: 'light' };
    s.newGame(); s.begin();
    s.match = new Match({ rules: { rows: 10, cols: 10, laws: { ...NO_LAWS, ...laws }, blackHoles: extra.holes ?? [], missing: extra.missing ?? [] }, pieces: pieces.map((q) => ({ w: 1, h: 1, z: 1, ...q, id: `${q.owner}-${q.type}${q.n ?? ''}` })), first: 'light' });
    s.select(null); s.pieces.value = s.match.pieces; s.rules.value = s.match.rules; stage.setBoard(s.match.rules); stage.table.setPieces(s.match.pieces); s.look('player');
    s.turn.value = { player: 'light', left: s.match.left, budget: s.match.budget, steps: 0, turn: 0 };
  }, [laws, pieces, extra]).then(() => wait(1700));
  const at = (id, up = .5) => S(([id, up]) => { const { session: s, stage } = window.singularity, q = s.match.piece(id), [x, , z] = stage.layout.rest(q); return stage.rig.toScreen(x, q.z * 0.87 * up, z); }, [id, up]);
  const sq = (row, col, y = 0) => S(([r, c, y]) => { const { stage } = window.singularity; return stage.rig.toScreen(stage.layout.x(c + .5), y, stage.layout.z(r + .5)); }, [row, col, y]);
  const piece = (id) => S((id) => { const q = window.singularity.session.match.piece(id); return q && { row: q.row, col: q.col, vox: q.vox }; }, id);
  const note = () => S(() => window.singularity.session.note.value?.reason?.code ?? window.singularity.session.note.value?.kind ?? null);
  const settle = () => p.waitForFunction(() => !window.singularity.session.moving.value && !window.singularity.session.thinking.value, null, { timeout: 20000 }).then(() => wait(250));
  const drag = async (a, b, name) => { await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await p.mouse.move(b.x, b.y, { steps: 4 }); await wait(250); if (name) await shot(name); await p.mouse.up(); await wait(120); };
  const tap = async (q) => { await p.mouse.click(q.x, q.y); await wait(250); };
  const C = { type: 'cabeza' }, L = 'light', D = 'dark', dk = { ...C, owner: D, row: 0, col: 9 };
  await put({ slide: true, shoving: true }, [{ ...C, owner: L, row: 9, col: 0 }, dk, { type: 'chato', owner: L, row: 6, col: 4, w: 2, h: 1, z: 2 }, { type: 'turrito', owner: D, row: 6, col: 7 }]);
  ok('chosen', (await tap(await at('light-chato')), await S(() => window.singularity.session.selected.value?.id)) === 'light-chato'); await drag(await at('light-chato'), await sq(6, 6, .8), 'slide'); await settle(); ok('drag slides', (await piece('light-chato')).col === 5, JSON.stringify(await piece('light-chato')));
  // closed corners
  const cc = [{ ...C, owner: L, row: 6, col: 4 }, dk, { type: 'turrito', owner: D, row: 5, col: 4 }, { type: 'turrito', n: 2, owner: D, row: 6, col: 5 }];
  await put({ closedCorners: true }, cc); await tap(await at('light-cabeza')); await tap(await sq(5, 5)); await wait(300); await shot('closed'); ok('closed corner refused and explained', (await piece('light-cabeza')).col === 4, await note());
  await put({ closedCorners: false }, cc); await tap(await at('light-cabeza')); await tap(await sq(5, 5)); await settle(); ok('open corner lets it through', (await piece('light-cabeza')).col === 5);
  // pivot by dragging the arm
  await put({ cantileverPivot: true }, [{ ...C, owner: L, row: 9, col: 0 }, dk, { type: 'codo', owner: L, row: 5, col: 4, w: 2, h: 1, z: 2, vox: '0,0,0;0,0,1;1,0,1' }]);
  await tap(await sq(5, 4, 1)); await drag(await sq(5, 5, 1.3), await sq(7, 5, 1.3), 'pivot'); await settle(); ok('drag pivots', (await piece('light-codo')).vox !== '0,0,0;0,0,1;1,0,1', (await piece('light-codo')).vox);
  // hole
  await put({ blackHoleSquares: true }, [{ ...C, owner: L, row: 5, col: 3 }, dk], { holes: [{ row: 4, col: 3 }, { row: 5, col: 6 }] });
  await tap(await at('light-cabeza')); await shot('hole'); await tap(await sq(4, 3, .3)); await wait(250); await shot('hole2'); await settle(); ok('goes through the singularity', JSON.stringify(await piece('light-cabeza')) === '{"row":6,"col":6}', JSON.stringify(await piece('light-cabeza')));
  // What stands on one square is pushed into it as well, however tall: it sinks in the hole itself, be that one square off or two, and comes up whole at the other end. Taken back, all of it the other way.
  const E = 2, SLIDE = await S(async () => (await import('/src/core/directions.ts')).SLIDE), tower = (type, z, col) => [{ ...C, owner: L, row: 9, col: 0 }, dk, { type: 'opa', owner: L, row: 5, col: col - 2, w: 2, h: 2, z: 2 }, { type, owner: D, row: 5, col, z }];
  const follow = (id) => S((id) => { const { stage } = window.singularity, was = (window.__was ??= { f: stage.onFrame }).f, l = (window.__log = []); stage.onFrame = (dt) => { was?.(dt); const o = stage.table.actor(id); if (o) l.push([o.position.x, o.position.z, o.scale.x]); }; }, id);
  /** What was pushed is still on its way when what pushed it has come to rest. */
  const still = () => p.waitForFunction(() => !window.singularity.stage.table.busy);
  const sunk = (...squares) => S((squares) => {
    const { session: s, stage: { layout, table } } = window.singularity, where = squares.map(([r, c]) => [layout.x(c + .5), layout.z(r + .5)]), small = window.__log.filter((q) => q[2] < 0.6), at = (q) => where.findIndex(([x, z]) => Math.hypot(q[0] - x, q[1] - z) < 0.05);
    const order = small.map(at).filter((n, i, l) => n !== l[i - 1]).join(); return { order, least: Math.min(...small.map((q) => q[2])), whole: table.shows(s.match.pieces) && s.match.pieces.every((q) => { const o = table.actor(q.id), [x, y, z] = layout.rest(q); return Math.abs(o.scale.x - 1) < 1e-6 && Math.hypot(o.position.x - x, o.position.y - y, o.position.z - z) < 0.06; }) };
  }, squares);
  for (const [type, z] of [['flaco', 2], ['block1x4', 4]]) for (const [how, key, col] of [['a slide', SLIDE + E, 3], ['a roll', E, 2]]) {
    await put({ slide: true, shoving: true, shoveOnRolls: true, threeActions: true, blackHoleSquares: true }, tower(type, z, col), { holes: [{ row: 5, col: 4 }, { row: 2, col: 7 }] }); const id = `dark-${type}`, what = `a ${type} pushed by ${how}`;
    await follow(id); await S((k) => { void window.singularity.session.act('light-opa', k); }, key); await wait(330); if (type === 'flaco') await shot(`pushed-${how.slice(2)}`); await settle(); await still(); let m = await sunk([5, 4], [2, 6]), now = await piece(id);
    ok(`${what} goes through the singularity`, now.row === 2 && now.col === 6 && m.whole && m.least < 0.3, JSON.stringify([now, m])); ok(`${what} sinks in the hole, and comes up where it ends`, m.order === '0,1', JSON.stringify(m));
    await follow(id); await p.keyboard.press('Control+KeyZ'); await settle(); await still(); m = await sunk([5, 4], [2, 6]); now = await piece(id); ok(`${what} comes back`, now.row === 5 && now.col === col && m.whole && m.order === '1,0', JSON.stringify([now, m]));
  }
  // crush
  await put({}, [{ ...C, owner: L, row: 9, col: 0 }, { ...C, owner: D, row: 5, col: 5 }, { type: 'turrito', owner: L, row: 5, col: 4 }]);
  await tap(await at('light-turrito')); await tap(await sq(5, 5, .2)); await settle(); await wait(1000); await shot('won'); ok('crushing wins', await S(() => window.singularity.session.status.value.kind === 'won' && window.singularity.session.phase.value === 'over'));
  // danger: my last action leaves the Cabeza under an enemy block
  await put({}, [{ ...C, owner: L, row: 6, col: 4 }, dk, { type: 'turrito', owner: D, row: 3, col: 4 }], { computer: D });
  await tap(await at('light-cabeza')); await tap(await sq(6, 5)); await settle(); await tap(await sq(6, 4)); await wait(200); await settle();
  await S(() => {}); await p.keyboard.press('Control+KeyZ').catch(() => {}); await wait(600);
  await put({}, [{ ...C, owner: L, row: 7, col: 4 }, dk, { type: 'turrito', owner: D, row: 3, col: 4 }], { computer: D });
  await tap(await at('light-cabeza')); await tap(await sq(6, 4)); await settle(); await tap(await sq(5, 4)); await wait(1500); await shot('held'); ok('the turn waits when the Cabeza would be crushed', await S(() => window.singularity.session.held.value));
  await p.getByRole('button', { name: 'End anyway' }).click(); await wait(300); await p.waitForFunction(() => window.singularity.session.phase.value === 'over'); ok('and the computer takes it', await S(() => window.singularity.session.status.value.kind === 'won'), await S(() => JSON.stringify([window.singularity.session.status.value, window.singularity.session.failure.value, window.singularity.session.turn.value])));
};
