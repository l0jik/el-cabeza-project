/** One tap, several steps: tapping a place further off takes the piece all the way there, square by square. */
export default async ({ p, shot, S, wait, ok }) => {
  await S(() => window.singularity.session.setMarks('all'));
  const put = (laws, pieces) => S(async ([laws, pieces]) => {
    const { session: s, stage, settings } = window.singularity;
    const { Match } = await import('/src/game/match.ts'); const { NO_LAWS } = await import('/src/core/types.ts');
    settings.value = { ...settings.value, computer: null, first: 'light' };
    s.newGame(); s.begin();
    s.match = new Match({ rules: { rows: 10, cols: 10, laws: { ...NO_LAWS, ...laws }, blackHoles: [], missing: [] }, pieces: pieces.map((q) => ({ w: 1, h: 1, z: 1, ...q, id: `${q.owner}-${q.type}${q.n ?? ''}` })), first: 'light' });
    s.select(null); s.pieces.value = s.match.pieces; s.rules.value = s.match.rules; stage.setBoard(s.match.rules); stage.table.setPieces(s.match.pieces); s.look('player');
    s.turn.value = { player: 'light', left: s.match.left, budget: s.match.budget, steps: 0, turn: 0 };
  }, [laws, pieces]).then(() => wait(1700));
  const at = (id) => S((id) => { const { session: s, stage } = window.singularity, q = s.match.piece(id), [x, , z] = stage.layout.rest(q); return stage.rig.toScreen(x, q.z * 0.4, z); }, id);
  const sq = (row, col) => S(([r, c]) => { const { stage } = window.singularity; return stage.rig.toScreen(stage.layout.x(c + .5), 0, stage.layout.z(r + .5)); }, [row, col]);
  const st = () => S(() => { const s = window.singularity.session, q = s.match.pieces.find((x) => x.owner === 'light'); return { at: `${q.row},${q.col}`, steps: s.turn.value.steps, turns: s.match.turns.length, marks: window.singularity.stage.table.markers.moves.length, status: s.status.value.kind, moving: s.moving.value }; });
  const settle = () => p.waitForFunction(() => !window.singularity.session.moving.value && !window.singularity.session.thinking.value, null, { timeout: 20000 }).then(() => wait(300));
  const tap = async (q) => { await p.mouse.click(q.x, q.y); await wait(250); };
  /** The squares the piece stands on, one after another, until it rests. */
  const follow = () => S(() => { window.__seen = []; const s = window.singularity.session; s.pieces.subscribe((l) => { const q = l.find((x) => x.owner === 'light'); window.__seen.push(`${q.row},${q.col}`); }); });
  const L = { owner: 'light' }, dk = { type: 'cabeza', owner: 'dark', row: 0, col: 9 };

  await put({}, [{ ...L, type: 'cabeza', row: 6, col: 4 }, dk]);
  await tap(await at('light-cabeza')); await wait(300); let s = await st(); ok('eight squares near and sixteen beyond are offered', s.marks === 24, s.marks); await shot('offer');
  await follow(); await tap(await sq(6, 6)); await settle(); s = await st();
  const seen = await S(() => [...new Set(window.__seen)].join(' '));
  ok('two to the right in one tap', s.at === '6,6' && s.turns === 1, JSON.stringify(s)); ok('by way of the square between', seen === '6,4 6,5 6,6', seen);

  await put({ threeActions: true }, [{ ...L, type: 'cabeza', row: 6, col: 3 }, dk]);
  await tap(await at('light-cabeza')); await tap(await sq(6, 5)); await settle(); s = await st();
  ok('with an action to spare the turn stays open', s.at === '6,5' && s.turns === 0 && s.steps === 2, JSON.stringify(s));
  ok('and only single steps are left', s.marks <= 8, s.marks);
  await p.keyboard.press('Control+KeyZ'); await settle(); s = await st(); ok('undo takes back one step', s.at === '6,4' && s.steps === 1, JSON.stringify(s));
  // The turn's panel gets taller as it goes; the picture must not zoom with it. And what is hidden can still be tapped.
  await put({ threeActions: true }, [{ ...L, type: 'cabeza', row: 6, col: 3 }, dk]);
  await S(() => window.singularity.session.setMarks('none')); await tap(await at('light-cabeza')); await p.mouse.move(5, 300); await wait(500);
  const lit = () => S(() => { const l = window.singularity.stage.table.markers.root.children[0], a = l.geometry.getAttribute('life'); let n = 0; for (let i = 0; i < l.count; i++) if (a.getX(i) > 0.1) n++; return n; });
  ok('none is drawn', await lit() === 0, await lit()); { const q = await sq(6, 5); await p.mouse.move(q.x, q.y); await wait(500); } ok('not even under the pointer', await lit() === 0, await lit());
  await S(() => window.singularity.session.setMarks('all')); await wait(500); ok('and all again when asked for', await lit() > 8, await lit()); await S(() => window.singularity.session.setMarks('none'));
  const zoom = () => S(() => { const { rig } = window.singularity.stage; return `${rig.camera.fov.toFixed(3)} ${rig.pose.radius.toFixed(2)}`; }), before = await zoom(), zooms = new Set([before]);
  await tap(await sq(6, 5)); for (let i = 0; i < 12; i++) { await wait(120); zooms.add(await zoom()); } await settle(); s = await st();
  ok('hidden places can be tapped', s.at === '6,5', JSON.stringify(s)); ok('the zoom stays put all the way', zooms.size === 1, [...zooms].join(' | ')); await S(() => window.singularity.session.setMarks('all'));
  // A finger resting on an outline shows the whole place; sliding off turns the board and plays nothing.
  await put({}, [{ ...L, type: 'turrito', row: 5, col: 3 }, { ...L, type: 'cabeza', row: 9, col: 0 }, dk]);
  await S(() => window.singularity.session.setMarks('next')); await tap(await at('light-turrito')); await p.mouse.move(5, 300); await wait(500);
  ok('an outline for each next step, no more', await lit() === 4, await lit());
  const finger = (type, q) => S(([type, x, y]) => { const el = [...document.elementsFromPoint(x, y)].find((e) => e.id === 'stage' || e.tagName === 'CANVAS'); el.dispatchEvent(new PointerEvent(type, { pointerId: 7, isPrimary: true, pointerType: 'touch', clientX: x, clientY: y, bubbles: true })); }, [type, q.x, q.y]);
  const whole = () => S(() => { const g = window.singularity.stage.table.markers.root.children[0].geometry, a = g.getAttribute('life'), f = g.getAttribute('info'); let n = 0; for (let i = 0; i < window.singularity.stage.table.markers.root.children[0].count; i++) if (a.getX(i) > 0.5 && f.getW(i) < 0.5) n++; return n; });
  { const q = await sq(6, 3); await finger('pointerdown', q); await wait(400); ok('a resting finger shows the whole place', await whole() === 1, await whole()); await shot('press');
    await finger('pointermove', { x: q.x + 40, y: q.y }); await wait(400); ok('sliding off puts it away', await whole() === 0, await whole()); await finger('pointerup', { x: q.x + 40, y: q.y }); await wait(300); s = await st(); ok('and nothing is played', s.at === '5,3' && s.steps === 0, JSON.stringify(s)); }
  await S(() => window.singularity.session.setMarks('all'));
  // An arch lying down, where slides are allowed: the outlines are the rolls alone; a slide is outlined only where it cannot roll.
  { const arch = [{ ...L, type: 'arcoAncho', row: 5, col: 3, w: 4, h: 2, vox: '0,0,0;0,1,0;1,1,0;2,1,0;3,0,0;3,1,0' }, { ...L, type: 'cabeza', row: 9, col: 0 }, dk];
    const now = () => S(() => { const q = window.singularity.session.match.piece('light-arcoAncho'); return `${q.row},${q.col} ${q.w}x${q.h}x${q.z}`; });
    await put({ slide: true, threeActions: true }, arch); await S(() => window.singularity.session.setMarks('next')); await tap(await at('light-arcoAncho')); await p.mouse.move(5, 300); await wait(400);
    ok('four outlines and nothing else', await lit() === 4, await lit()); await shot('arch');
    await tap(await sq(4, 5)); await settle(); ok('its outline rolls it', await now() === '4,3 4x1x2', await now());
    // The menu's switch: off draws nothing, and back on.
    await put({}, arch); const flip = async () => { await S(async () => { (await import('/src/ui/app-context.ts')).sheet.value = 'menu'; }); await p.getByText('Show where a piece can go').click(); await shot('menu'); await p.keyboard.press('Escape'); await wait(300); };
    await flip(); await S(() => window.singularity.session.select('light-arcoAncho')); await wait(400); ok('the menu turns them off', await lit() === 0, await lit()); await flip(); await wait(400); ok('and on', await lit() === 4, await lit()); }
  // A Codo on one cube: a thin arrow each way round, on the chosen piece alone, to tap; none with the marks off.
  { const codo = [{ ...L, type: 'codo', row: 5, col: 3, w: 2, h: 1, z: 2, vox: '0,0,0;0,0,1;1,0,1' }, { ...L, type: 'cabeza', row: 9, col: 0 }, dk], how = () => S(() => { const q = window.singularity.session.match.piece('light-codo'); return `${q.row},${q.col} ${q.w}x${q.h}`; });
    const arrows = () => S(() => window.singularity.stage.table.markers.root.children.slice(1).filter((a) => a.visible).length);
    /** Over the arrow going the way that ends at this angle, `part` of the way along. */
    const over = (cw, part) => S(async ([cw, part]) => { const { session: s, stage } = window.singularity, { arcOf } = await import('/src/scene/markers.ts'), m = s.match.moves('light-codo').find((x) => (x.key & 31) === (cw ? 16 : 17)), a = arcOf(m, stage.layout), at = a.from + (a.to - a.from) * part; return stage.rig.toScreen(a.x + Math.cos(at) * a.r, a.y, a.z + Math.sin(at) * a.r); }, [cw, part]);
    for (const [cw, to] of [[true, '5,3 1x2'], [false, '4,3 1x2']]) { await put({ cantileverPivot: true, threeActions: true }, codo); ok('no arrows before it is chosen', await arrows() === 0, await arrows()); await S(() => window.singularity.session.select('light-codo')); await p.mouse.move(5, 300); await wait(400);
      ok('an arrow each way', await arrows() === 2, await arrows()); await shot(cw ? 'pivot' : 'pivot2'); await tap(await over(cw, 0.75)); await settle(); ok(`the arrow turns it ${cw ? 'clockwise' : 'the other way'}`, await how() === to, await how()); }
    await put({ cantileverPivot: true }, codo); await S(() => { const s = window.singularity.session; s.setMarks('none'); s.select('light-codo'); }); await wait(400); ok('off, no arrows', await arrows() === 0, await arrows()); await tap(await over(true, 0.75)); await settle(); ok('nor anything to tap by mistake', await how() === '5,3 2x1', await how()); await S(() => window.singularity.session.setMarks('all'));
    await wait(300); await S(() => window.singularity.session.select('light-codo')); await wait(300); ok('back on', await arrows() === 2, await arrows()); await tap(await at('light-codo')); await wait(300); ok('a tap on the piece itself puts it down', await how() === '5,3 2x1' && await arrows() === 0, await how()); }
  // Undone halfway: the rest of the way must not be walked.
  await put({ threeActions: true }, [{ ...L, type: 'cabeza', row: 6, col: 3 }, dk]);
  await tap(await at('light-cabeza')); await tap(await sq(6, 6)); await wait(150); await p.keyboard.press('Control+KeyZ'); await settle(); await wait(900); s = await st(); ok('undo on the way stops it', s.at !== '6,6' && !s.moving, JSON.stringify(s));
  // A block, over its edge twice, onto the Cabeza.
  await put({}, [{ ...L, type: 'turrito', row: 5, col: 3 }, { ...L, type: 'cabeza', row: 9, col: 0 }, { ...dk, row: 5, col: 5 }]);
  await tap(await at('light-turrito')); await wait(300); await shot('block'); await tap(await sq(5, 5)); await settle(); s = await st(); ok('a block crushes two squares off', s.status === 'won', JSON.stringify(s));
  // The ordinary opening.
  await S(() => { window.singularity.session.newGame(); }); await wait(300); await p.getByRole('button', { name: 'Play', exact: true }).click(); await wait(1900);
  await tap(await at('light-flaco')); await wait(400); await shot('opening');
};
