/** Rough handling: things pressed while other things are still going on. */
export default async ({ p, shot, S, wait, ok }) => {
  const play = (computer) => S(async (computer) => { const { session: s, settings, stage } = window.singularity; settings.value = { ...settings.value, computer, first: 'light', level: 'easy' }; s.newGame(); s.begin(); stage.table.rate = 1; }, computer).then(() => wait(300));
  const any = () => S(() => { const s = window.singularity.session, q = s.match.pieces.find((x) => s.match.canMove(x.id) && x.type !== 'cabeza'); const m = s.match.moves(q.id)[0]; void s.act(q.id, m.key); return [q.id, m.key]; });
  const still = (what, ms = 12000) => p.waitForFunction(() => { const s = window.singularity.session; return !s.moving.value && !s.thinking.value; }, null, { timeout: ms }).then(() => ok(what, true), async () => { ok(what, false, 'stuck'); });
  /** The next moves take their time, so that there is something to interrupt. */
  const slow = (rate = 0.15) => S((r) => { window.singularity.stage.table.rate = r; }, rate);
  /** The picture shows the pieces of the game, and nothing else. */
  const drawn = () => S(() => { const { session: s, stage } = window.singularity; return s.match.pieces.every((q) => { const a = stage.table.actor(q.id), r = stage.layout.rest(q); return a && Math.abs(a.position.x - r[0]) < 0.25 && Math.abs(a.position.z - r[2]) < 0.25; }); });
  const enter = (id) => S(async (id) => { const { loadWorld } = await import('/src/worlds/index.ts'); await window.singularity.session.enter(await loadWorld(id)); }, id);

  await play(null);
  await slow(0.03); await any(); await wait(60); await enter('mono'); await still('changing world while a piece moves'); ok('the piece landed in the new world', await drawn());
  await slow(); await any(); await wait(60); await S(() => window.singularity.session.setComputer('dark')); await still('changing opponent while a piece moves'); ok('drawn', await drawn());
  await play('light'); await wait(200); await S(() => window.singularity.session.setComputer(null)); await wait(100); await still('taking over from a thinking computer');
  await play('light'); await p.waitForFunction(() => window.singularity.session.moving.value, null, { timeout: 15000 }); await S(() => window.singularity.session.setComputer(null)); await wait(900); await still('taking over while the computer moves'); ok('drawn', await drawn());
  ok('a person can go on', await S(() => { const s = window.singularity.session; return s.match.canContinue; }));

  // undo the very first move while it is still in the air, then a storm of undo and redo
  await play(null); const start = await S(() => JSON.stringify(window.singularity.session.match.pieces));
  await slow(); await any(); await wait(80); await p.keyboard.press('Control+KeyZ'); await still('undo in the air'); await wait(200); ok('back at the start', start === await S(() => JSON.stringify(window.singularity.session.match.pieces)));
  await slow(1); for (let i = 0; i < 4; i++) { await any(); await still('move'); }
  for (let i = 0; i < 12; i++) await p.keyboard.press(i % 3 ? 'Control+KeyZ' : 'Control+Shift+KeyZ'); await wait(300); await still('undo and redo storm'); ok('drawn', await drawn());

  // taps everywhere, all the time, against the computer
  await play('dark'); const { width, height } = p.viewportSize();
  for (let i = 0; i < 45; i++) await p.mouse.click(width * (0.2 + 0.6 * ((i * 37) % 100) / 100), height * (0.2 + 0.45 * ((i * 61) % 100) / 100));
  await p.waitForFunction(() => { const s = window.singularity.session; return !s.moving.value && !s.thinking.value; }, null, { timeout: 15000 }).catch(() => {});
  await still('tap storm'); ok('drawn', await drawn());

  // a side shut in when its turn comes
  await S(async () => {
    const { session: s, stage, settings } = window.singularity, { Match } = await import('/src/game/match.ts'), { NO_LAWS } = await import('/src/core/types.ts');
    settings.value = { ...settings.value, computer: null }; s.newGame(); s.begin();
    const one = { w: 1, h: 1, z: 1 }, wall = [[8, 0], [8, 1], [9, 1]].map(([row, col], i) => ({ ...one, id: `dark-turrito-${i}`, type: 'turrito', owner: 'dark', row, col }));
    s.match = new Match({ rules: { rows: 10, cols: 10, laws: { ...NO_LAWS }, blackHoles: [], missing: [] }, first: 'dark', pieces: [{ ...one, id: 'light-cabeza', type: 'cabeza', owner: 'light', row: 9, col: 0 }, { ...one, id: 'dark-cabeza', type: 'cabeza', owner: 'dark', row: 4, col: 5 }, ...wall] });
    s.pieces.value = s.match.pieces; stage.table.setPieces(s.match.pieces);
    await s.act('dark-cabeza', 4); s.endTurn();
  });
  await wait(1200);
  ok('a side with no legal move has lost', await S(() => { const s = window.singularity.session; return s.phase.value === 'over' && s.status.value.winner === 'dark' && s.status.value.reason === 'blocked'; }), await S(() => JSON.stringify(window.singularity.session.status.value)));
  ok('and the result says why', await p.getByText('had no legal move left').isVisible()); await shot('blocked');
  await p.keyboard.press('Control+KeyZ'); await wait(900); await still('undo takes it back'); ok('the game goes on', await S(() => { const s = window.singularity.session; return s.phase.value === 'play' && s.match.playing && s.match.player === 'dark'; }));

  // a different game on the board than the one the world was opened with
  await S(async () => { const { session: s, settings } = window.singularity, { CLASSIC_OPTIONS, change } = await import('/src/game/options.ts'); s.newGame(); s.configure(change({ ...CLASSIC_OPTIONS, blackHoleSquares: true }, 'blackHoleSquares', true, Math.random)); await new Promise((r) => setTimeout(r, 400)); });
  await enter('futuris'); await S(async () => { const { CLASSIC_OPTIONS } = await import('/src/game/options.ts'); window.singularity.session.configure(CLASSIC_OPTIONS); }); await wait(500);
  ok('no singularity left behind', await S(() => window.singularity.session.match.rules.blackHoles.length === 0 && window.singularity.stage.table.root.children[1].children.length === 0));

  // the graphics taken away and given back
  await play(null); await S(() => { const gl = window.singularity.stage.renderer.getContext(); window.lose = gl.getExtension('WEBGL_lose_context'); window.lose.loseContext(); }); await wait(500);
  ok('says that the picture was lost', await p.getByText('The picture was lost').isVisible()); await S(() => window.lose.restoreContext()); await wait(2500);
  ok('and it comes back', !(await S(() => window.singularity.session.failure.value))); await shot('restored'); await any(); await still('and plays on');

  // hidden in mid-move
  await any(); await wait(60); await S(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await wait(500);
  await S(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await still('hidden in mid-move');

  // rubbish in storage
  for (const bad of ['{', 'null', '[]', '{"save":1,"ends":"","now":"","game":{"v":1,"b":[1e9,1e9],"p":[],"t":[]}}', 'x'.repeat(2e6)]) await S((bad) => { localStorage.setItem('singularity:game', bad); if (window.singularity.session.resume()) throw new Error('resumed rubbish'); }, bad);
  await S(() => { window.singularity.session.newGame(); }); await S(() => { localStorage.setItem('singularity:game', '{"save":1}'); localStorage.setItem('singularity:settings', '{"world":7,"levels":3,"presets":[1,null,{"name":"x"}],"recent":[null,4],"lastSetOut":[],"worldOptions":[4],"options":"no","language":"xx"}'); });
  await p.reload(); await p.waitForFunction(() => window.singularity?.session.world.value && !window.singularity.session.loading.value, null, { timeout: 60000 }); ok('opens with rubbish in storage', await S(() => window.singularity.session.phase.value === 'setup'));
  await p.getByRole('button', { name: 'Rules and pieces' }).click(); await wait(500); ok('and the sheet opens', await p.getByRole('dialog').isVisible());
};
