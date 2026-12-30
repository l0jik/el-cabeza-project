export default async ({ p, shot, S, wait, ok }) => {
  await S(async () => { const { session: s, settings } = window.singularity; s.configure({ ...settings.value.options, opening: 'byHand' }); }); await wait(500);
  await p.getByRole('button', { name: 'Set out your pieces' }).click(); await p.waitForFunction(() => { const { rig } = window.singularity.stage; return !rig.gliding && ['theta', 'phi', 'radius', 'x', 'y', 'z'].every((k) => Math.abs(rig.pose[k] - rig.goal[k]) < 1e-3); }, null, { timeout: 60_000, polling: 300 }); await wait(500); await shot('set1');
  const so = () => S(() => { const v = window.singularity.session.setOut.value; return v && { p: v.pieces.map((q) => `${q.id}:${q.row},${q.col},${q.w}${q.h}${q.z}`), bench: v.bench.length }; });
  const at = (id) => S((id) => { const { session: s, stage } = window.singularity, v = s.setOut.value, q = v.pieces.find((x) => x.id === id), [x, , z] = stage.layout.rest(q); return stage.rig.toScreen(x, q.z * .45, z); }, id);
  const sq = (row, col) => S(([r, c]) => { const { stage } = window.singularity; return stage.rig.toScreen(stage.layout.x(c + .5), 0, stage.layout.z(r + .5)); }, [row, col]);
  const a = await so(), f = await at('light-turrito'), t = await sq(8, 1);
  await p.mouse.move(f.x, f.y); await p.mouse.down(); await p.mouse.move((f.x + t.x) / 2, (f.y + t.y) / 2, { steps: 4 }); await wait(250); await shot('set2'); await p.mouse.move(t.x, t.y, { steps: 4 }); await wait(100); await p.mouse.up(); await wait(400);
  const b = await so(); ok('dragging places it', b.p.some((x) => x.startsWith('light-turrito:8,1')), b.p.find((x) => x.startsWith('light-turrito'))); ok('the other side mirrors', b.p.some((x) => x.startsWith('dark-turrito:1,8')), b.p.find((x) => x.startsWith('dark-turrito')));
  const g = await at('light-flaco'); await p.mouse.click(g.x, g.y); await wait(200); await p.mouse.click(g.x, g.y); await wait(300); const c = await so(); ok('a second tap turns it', c.p.find((x) => x.startsWith('light-flaco')) !== b.p.find((x) => x.startsWith('light-flaco')), c.p.find((x) => x.startsWith('light-flaco'))); await shot('set3');
  await p.getByRole('button', { name: 'Undo' }).click(); await wait(300); ok('undo', JSON.stringify(await so()) === JSON.stringify(b));
  await p.getByRole('button', { name: 'Play', exact: true }).click(); await wait(1500); await shot('set4'); ok('begins', await S(() => window.singularity.session.phase.value === 'play'), await S(() => window.singularity.session.setOutTrouble.value));
  await S(() => { window.singularity.session.newGame(); }); await wait(700); ok('as last time is offered', await S(() => { const s = window.singularity.session; s.begin(); return s.canRestoreSetOut; }));
};
