/** For one run on GitHub: the step at which help (phone) and walks (desktop) fell over, by itself. Goes again with the job `fall`. */
export default async ({ p, shot, S, wait, ok }) => {
  if (p.viewportSize().width > 1000) { await S(() => window.singularity.session.setMarks('all')); await S(async () => { const { Match } = await import('/src/game/match.ts'); const { NO_LAWS } = await import('/src/core/types.ts'); const s = window.singularity.session; s.newGame(); s.begin(); return !!Match && !!NO_LAWS; }); ok('put', true); return; }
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
  await put({}, [{ ...C, row: 6, col: 4 }, { type: 'turrito', owner: 'light', row: 9, col: 0 }, dk, foe(6, 6, 1)], 'dark');
  ok('put', true);
};
