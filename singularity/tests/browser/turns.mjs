export default async ({ p, shot, S, wait, ok }) => {
  const st = () => S(() => { const s = window.singularity.session; return { phase: s.phase.value, turn: s.turn.value, sel: s.selected.value?.id ?? null, moving: s.moving.value, thinking: s.thinking.value, note: s.note.value?.kind ?? null, title: s.note.value?.reason?.code, turns: s.match.turns.length, key: s.match.pieces.map((q) => `${q.id}${q.row},${q.col},${q.z}`).join('|'), can: s.canUndo.value, held: s.held.value }; });
  const at = (id) => S((id) => { const { session: s, stage } = window.singularity, q = s.match.piece(id), [x, , z] = stage.layout.rest(q); return stage.rig.toScreen(x, q.z * 0.87 * 0.6, z); }, id);
  const sq = (row, col) => S(([r, c]) => { const { stage } = window.singularity; return stage.rig.toScreen(stage.layout.x(c + .5), 0, stage.layout.z(r + .5)); }, [row, col]);
  const tap = async (q) => { await p.mouse.click(q.x, q.y); };
  const idle = () => p.waitForFunction(() => { const s = window.singularity.session; return !s.moving.value && !s.thinking.value && (s.phase.value !== 'play' || s.turn.value.player !== window.singularity.settings.value.computer); }, null, { timeout: 60000 });
  await p.getByRole('button', { name: 'Play', exact: true }).click(); await wait(1900);
  const start = (await st()).key;
  // choose, move one step, take it back by the button
  await tap(await at('light-flaco')); await wait(250); let s = await st(); ok('tap selects', s.sel === 'light-flaco');
  const m0 = await S(() => { const { session: s, stage } = window.singularity, L = stage.layout; let best = null; for (const m of s.match.moves('light-flaco')) for (let r = 0; r < m.to.h; r++) for (let c = 0; c < m.to.w; c++) { const a = stage.rig.toScreen(L.x(m.to.col + c + .5), 0, L.z(m.to.row + r + .5)), b = stage.rig.toScreen(...L.rest(s.match.piece('light-flaco'))), d = Math.hypot(a.x - b.x, a.y - b.y); if (!best || d > best.d) best = { d, row: m.to.row + r, col: m.to.col + c, key: m.key }; } return best; });
  await tap(await sq(m0.row, m0.col)); await wait(150); ok('moving after tap', (await st()).moving); await idle(); await wait(500);
  s = await st(); ok('one action spent', s.turn.left === 1 && s.turn.steps === 1);
  await p.getByRole('button', { name: 'Undo move' }).click(); await wait(200); await idle(); await wait(300); ok('undo returns the exact start', (await st()).key === start);
  // step then hold to end
  await tap(await at('light-flaco')); await wait(200); await tap(await sq(m0.row, m0.col)); await idle(); await wait(600);
  let q = await at('light-flaco'); await p.mouse.move(q.x, q.y); await p.mouse.down(); await wait(700); await shot('hold'); ok('ring shows', await S(() => !!window.singularity.session.ring.value)); await wait(1200); await p.mouse.up(); await wait(200);
  s = await st(); ok('holding ended the turn', s.turns >= 1, s.turns); await idle(); await wait(400); s = await st(); ok('computer replied', s.turns === 2, s.turns);
  // short tap on a moved piece only hints
  const before = await st();
  await p.keyboard.press('Control+KeyZ'); await wait(200); await idle(); await wait(400); s = await st(); ok('undo goes back past the reply to my own turn', s.turns === 0 && s.turn.steps === 0, JSON.stringify(s.turn));
  await p.keyboard.press('Control+Shift+KeyZ'); await wait(200); await idle(); await wait(300); ok('redo restores', (await st()).key === before.key, (await st()).turns);
  // the camera
  const cam = () => S(() => ({ ...window.singularity.stage.rig.goal })); const c0 = await cam();
  const { width, height } = p.viewportSize(); await p.mouse.move(width * .8, 160); await p.mouse.down(); await p.mouse.move(width * .7, 200, { steps: 6 }); await p.mouse.up(); await wait(400); const c1 = await cam(); ok('dragging beside the board turns it', Math.abs(c1.theta - c0.theta) > .05);
  await p.mouse.wheel(0, -300); await wait(300); ok('wheel zooms', (await cam()).radius < c1.radius);
  await p.keyboard.press('Digit2'); await wait(1300); await shot('top'); ok('2 looks from above', (await cam()).phi < .1, (await cam()).phi); await p.keyboard.press('Digit1'); await wait(1300);
  // hide, bring back
  await p.keyboard.press('KeyH'); await wait(500); await shot('hidden'); ok('controls hide', await S(() => window.singularity.session.controlsHidden.value)); await p.keyboard.press('Escape'); await wait(300); ok('Esc brings them back', !(await S(() => window.singularity.session.controlsHidden.value)));
  // reload resumes
  const k = (await st()).key; await p.reload(); await p.waitForFunction(() => window.singularity?.session.phase.value === 'play', null, { timeout: 60000 }); await wait(500); ok('a reload picks up the game', (await st()).key === k);
  // replay
  await p.keyboard.press('KeyL'); await wait(400); await shot('moves'); await p.getByRole('button', { name: 'Watch it' }).click(); await wait(1800); await shot('replay'); ok('replay plays', (await S(() => window.singularity.session.playback.value?.step)) > 0);
  await p.waitForFunction(() => !window.singularity.session.playback.value.playing, null, { timeout: 30000 }); await p.getByRole('button', { name: 'Play on' }).click(); await wait(500); ok('back to the same game', (await st()).key === k && (await st()).phase === 'play', JSON.stringify([(await st()).phase, k === (await st()).key]));
  // end game asks
  await p.getByRole('button', { name: 'Menu' }).click(); await wait(300); await p.getByRole('button', { name: 'End game' }).click(); await wait(400); await shot('end'); await p.getByRole('button', { name: 'End game' }).last().click(); await wait(900); ok('ended', (await st()).phase === 'over');
  await p.getByRole('button', { name: 'New game' }).click(); await wait(500); ok('back to the first screen', (await st()).phase === 'setup');
};
