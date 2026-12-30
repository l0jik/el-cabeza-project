/** Taking moves back with the button and the keys: at the pace they were played, one after another, without a jump, and the picture held still. */
export default async ({ p, shot, S, wait, ok }) => {
  const put = (laws, pieces, computer = null) => S(async ([laws, pieces, computer]) => {
    const { session: s, stage, settings } = window.singularity;
    const { Match } = await import('/src/game/match.ts'); const { NO_LAWS } = await import('/src/core/types.ts');
    settings.value = { ...settings.value, computer, first: 'light', checkAlert: false };
    s.newGame(); s.begin();
    s.match = new Match({ rules: { rows: 10, cols: 10, laws: { ...NO_LAWS, ...laws }, blackHoles: [], missing: [] }, pieces: pieces.map((q) => ({ w: 1, h: 1, z: 1, ...q, id: `${q.owner}-${q.type}` })), first: 'light' });
    s.select(null); s.pieces.value = s.match.pieces; s.rules.value = s.match.rules; stage.setBoard(s.match.rules); stage.table.setPieces(s.match.pieces); s.look('player');
    s.turn.value = { player: 'light', left: s.match.left, budget: s.match.budget, steps: 0, turn: 0 };
  }, [laws, pieces, computer]).then(() => wait(1700));
  const settle = () => p.waitForFunction(() => !window.singularity.session.moving.value && !window.singularity.session.thinking.value, null, { timeout: 20000 }).then(() => wait(250));
  const st = () => S(() => { const s = window.singularity.session, q = s.match.pieces.find((x) => x.owner === 'light'); return { at: `${q.row},${q.col}`, steps: s.turn.value.steps, turns: s.match.turns.length, pieces: s.match.pieces.length, phase: s.phase.value, chosen: s.selected.value?.id ?? null, same: s.stage.table.shows(s.match.pieces) }; });
  const play = async (id, ...keys) => { for (const k of keys) { await S(([id, k]) => window.singularity.session.act(id, k), [id, k]); await settle(); } };
  /** Notes a piece's place and the picture's at every frame, and how long it moved. */
  const watch = (id) => S((id) => { const { stage } = window.singularity, was = stage.onFrame, l = (window.__log = []); stage.onFrame = (dt) => { was?.(dt); const o = stage.table.actor(id)?.position; if (o) l.push([performance.now(), o.x, o.y, o.z, stage.rig.camera.fov, stage.rig.pose.radius, stage.table.markers.moves.length, dt]); }; }, id);
  const seen = () => S(() => { const l = window.__log, d = (a, b) => Math.hypot(a[1] - b[1], a[2] - b[2], a[3] - b[3]); let first = 0, last = 0, fast = 0, marks = 0; for (let i = 1; i < l.length; i++) if (d(l[i], l[i - 1]) > 1e-4) { first ||= i; last = i; fast = Math.max(fast, d(l[i], l[i - 1]) / l[i][7]); if (i < l.length - 1) marks = Math.max(marks, l[i][6]); } return { ms: Math.round(l[last][0] - l[Math.max(0, first - 1)][0]), fast, start: d(l[first], l[Math.max(0, first - 1)]), zooms: new Set(l.map((r) => `${r[4].toFixed(3)} ${r[5].toFixed(2)}`)).size, marks }; });
  const L = { owner: 'light' }, dk = { type: 'cabeza', owner: 'dark', row: 0, col: 9 }, W = 6, N = 0;

  await put({ threeActions: true }, [{ ...L, type: 'turrito', row: 6, col: 4 }, { ...L, type: 'cabeza', row: 9, col: 0 }, dk]);
  await play('light-turrito', N, W); await watch('light-turrito');
  await p.keyboard.press('Control+KeyZ'); await wait(260); await shot('back'); await settle(); let s = await st(), m = await seen();
  ok('goes back one step', s.at === '5,4' && s.steps === 1 && s.same, JSON.stringify(s)); ok('and is chosen again', s.chosen === 'light-turrito', s.chosen);
  ok('takes as long as the move did', m.ms >= 420, JSON.stringify(m)); ok('starts gently', m.start < 0.12, m.start); ok('never leaps', m.fast < 9, m.fast); ok('the picture holds still', m.zooms === 1, m.zooms); ok('no marks lie about meanwhile', m.marks === 0, m.marks);
  // Pressed twice quickly: one after the other, none cut short.
  await play('light-turrito', W); await watch('light-turrito'); await p.keyboard.press('Control+KeyZ'); await wait(120); await p.keyboard.press('Control+KeyZ'); await settle(); s = await st(); m = await seen();
  ok('two presses, two steps', s.at === '6,4' && s.steps === 0 && s.same, JSON.stringify(s)); ok('neither cut short', m.ms >= 850 && m.fast < 9, JSON.stringify(m));
  // Taken back while it is still rolling.
  await watch('light-turrito'); await S((k) => { void window.singularity.session.act('light-turrito', k); }, N); await wait(230); await p.keyboard.press('Control+KeyZ'); await settle(); s = await st(); m = await seen();
  ok('turned round in the air', s.at === '6,4' && s.steps === 0 && s.same && m.fast < 9, JSON.stringify([s, m]));
  // The end of a game: the Cabeza that was crushed comes back up.
  await put({}, [{ ...L, type: 'turrito', row: 5, col: 4 }, { ...L, type: 'cabeza', row: 9, col: 0 }, { ...dk, row: 4, col: 4 }]);
  await S((k) => { void window.singularity.session.act('light-turrito', k); }, N); await p.waitForFunction(() => window.singularity.session.phase.value === 'over');
  const cromo = await S(() => window.singularity.session.world.value.id === 'cromo'), sparks = () => S(() => window.singularity.stage.scene.getObjectByName('sparks').visible);
  if (cromo) ok('sparks fly', await sparks()); await shot('sparks'); await wait(cromo ? 200 : 900);
  await watch('light-turrito'); await S(() => window.singularity.session.undo()); if (cromo) { await wait(120); ok('and are gone when it is taken back', !(await sparks())); } await settle(); s = await st(); m = await seen();
  ok('a win can be taken back', s.phase === 'play' && s.pieces === 3 && s.same && m.ms >= 420, JSON.stringify([s, m]));
  // Past the computer's reply.
  await put({}, [{ ...L, type: 'turrito', row: 6, col: 4 }, { ...L, type: 'cabeza', row: 9, col: 0 }, dk, { type: 'turrito', owner: 'dark', row: 2, col: 2 }], 'dark');
  await play('light-turrito', N); await S((k) => { void window.singularity.session.act('light-turrito', k); }, W); await p.waitForFunction(() => { const x = window.singularity.session; return x.match.turns.length === 2 && !x.moving.value && x.match.player === 'light'; }, null, { timeout: 25000 }); await wait(400);
  await S(() => window.singularity.session.undoTurn()); await settle(); await wait(600); s = await st(); ok('a whole turn goes back past the reply', s.at === '6,4' && s.turns === 0 && s.same, JSON.stringify(s));
};
