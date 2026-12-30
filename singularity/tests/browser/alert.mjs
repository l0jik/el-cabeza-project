/** The check alert put away by a tap anywhere else, and called back by its badge. */
export default async ({ p, shot, S, wait, ok }) => {
  const put = (pieces) => S(async (pieces) => {
    const { session: s, settings } = window.singularity, { Match } = await import('/src/game/match.ts'), { saveMatch } = await import('/src/game/record.ts'), { NO_LAWS } = await import('/src/core/types.ts');
    settings.value = { ...settings.value, computer: 'dark', first: 'light', level: 'easy', checkAlert: true };
    const m = new Match({ rules: { rows: 10, cols: 10, laws: { ...NO_LAWS }, blackHoles: [], missing: [] }, pieces: pieces.map((q) => ({ w: 1, h: 1, z: 1, ...q, id: `${q.owner}-${q.type}${q.n ?? ''}` })), first: 'light' });
    localStorage.setItem('singularity:game', saveMatch(m)); if (!s.resume()) throw new Error('not taken');
  }, pieces).then(async () => { await p.waitForFunction(() => window.singularity.session.danger.value); await wait(1500); });
  const pieces = [{ type: 'cabeza', owner: 'light', row: 6, col: 4 }, { type: 'turrito', owner: 'light', row: 9, col: 0 }, { type: 'cabeza', owner: 'dark', row: 0, col: 9 }, { type: 'turrito', owner: 'dark', row: 6, col: 6, n: 1 }];
  const badge = p.locator('.recall'), shown = () => p.locator('.bar.warn').count().then(Boolean), up = async () => (await shown()) && !(await badge.count()), away = async () => !(await shown()) && await badge.isVisible();
  const at = (row, col) => S(([row, col]) => { const { stage: { rig, layout } } = window.singularity, q = rig.toScreen(layout.x(col + 0.5), 0, layout.z(row + 0.5)); return [q.x, q.y]; }, [row, col]);
  const tap = async (row, col) => { await p.mouse.click(...await at(row, col)); await wait(350); };
  const signs = () => S(() => { let n = 0; window.singularity.stage.scene.traverse((o) => { const c = o.material?.color; if (o.visible && c?.getHex?.() === window.alertRed && o.material.opacity > 0.05) n++; }); return n; });
  await S(async () => { const src = await (await fetch('/src/scene/cues.ts')).text(); window.alertRed = Number(/RED = (0x[\da-f]+|\d+)/i.exec(src)[1]); });

  await put(pieces); ok('the alert is up, no badge', await up()); ok('its signs are on the board', await signs() > 0, String(await signs()));
  await p.locator('.bar.turn p').click({ position: { x: 4, y: 4 } }); await wait(200); ok('a tap on the panel itself leaves it', await up());
  const [x, y] = await at(3, 2); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 60, y, { steps: 4 }); await p.mouse.up(); await wait(300); ok('so does looking round the board', await up());
  await S(() => window.singularity.session.look('player')); await wait(900);
  await tap(3, 2); ok('a tap elsewhere puts it away and leaves a badge', await away()); await wait(400); ok('and takes its signs', await signs() === 0, String(await signs())); await shot('away');
  await badge.click(); await wait(500); ok('the badge brings it back, signs and all', await up() && await signs() > 0);
  await p.keyboard.press('Escape'); await wait(200); ok('Esc puts it away too', await away());
  await badge.click(); await wait(200);

  await tap(9, 0); ok('a tap on a piece still chooses it', await S(() => window.singularity.session.selected.value?.id) === 'light-turrito' && await away()); await shot('chosen');
  await badge.click(); await wait(200); ok('and the badge leaves it chosen', await S(() => window.singularity.session.selected.value?.id) === 'light-turrito' && await up()); await tap(3, 2);
  await S(() => { const s = window.singularity.session; return s.act('light-turrito', s.match.moves('light-turrito')[0].key); }); await p.waitForFunction(() => window.singularity.session.danger.value); await wait(300); ok('stays away after a move that changes nothing', await away());
  await p.keyboard.press('Control+KeyZ'); await p.waitForFunction(() => window.singularity.session.danger.value && !window.singularity.session.moving.value); await wait(300); ok('and after taking it back', await away());

  // the very tap that puts it away may be a move
  await badge.click(); await S(() => window.singularity.session.select('light-turrito')); await wait(500); ok('up again, with a piece chosen', await up());
  const to = await S(() => { const { session: s, stage } = window.singularity, m = s.match.moves('light-turrito').find((k) => k.to.col === 1) ?? s.match.moves('light-turrito')[0]; return [m.to.row, m.to.col]; }); await tap(...to);
  await p.waitForFunction(() => { const s = window.singularity.session; return s.danger.value && !s.moving.value && s.match.steps.length === 1; }); await wait(300); ok('a tap that makes a move puts it away as well', await away());
  await p.keyboard.press('Control+KeyZ'); await p.waitForFunction(() => window.singularity.session.danger.value && !window.singularity.session.moving.value); await wait(300);
  if (p.viewportSize().height < 480) { await p.evaluate(() => { const g = document.querySelector('.guide p'); if (g) g.textContent += ' ' + g.textContent; }); ok('the badge is inside the panel', await S(() => { const a = document.querySelector('.recall').getBoundingClientRect(), b = document.querySelector('.bar.turn').getBoundingClientRect(); return a.top >= b.top && a.bottom <= b.bottom; })); await shot('inside'); }

  // put away in the middle of Show me: the view comes back
  const cam = () => S(() => { const g = window.singularity.stage.rig.goal; return [g.theta, g.phi, g.radius].map((x) => x.toFixed(3)).join(); });
  await badge.click(); const was = await cam(); await p.getByRole('button', { name: 'Show me' }).click(); await wait(500); const side = await cam(); await p.mouse.click(...await at(3, 2)); await wait(150);
  ok('a tap during Show me ends it, with the view as it was', side !== was && await cam() === was && await away()); ok('and at once', !(await S(() => window.singularity.session.moving.value)));
  ok('and the pieces where they were', await S(() => { const { session: s, stage } = window.singularity; return s.match.pieces.every((q) => Math.abs(stage.table.actor(q.id).position.x - stage.layout.rest(q)[0]) < 0.2); }));

  // out of reach: no badge either; a turn that would give the Cabeza away still waits for an answer
  await put(pieces); ok('another game: news again', await up()); await tap(3, 2);
  await S(async () => { const s = window.singularity.session; for (let i = 0; i < 2; i++) await s.act('light-turrito', s.match.moves('light-turrito')[0].key); }); await p.waitForFunction(() => window.singularity.session.held.value); await wait(300);
  ok('the turn waits, though the alert was put away', await up()); await tap(3, 2); ok('and no tap puts that away', await up() && await S(() => window.singularity.session.held.value)); ok('with its signs', await signs() > 0); await shot('held');
  await p.getByRole('button', { name: 'Show me' }).click(); await wait(500); ok('and Show me', await S(() => window.singularity.session.showing.value)); await tap(3, 2); ok('stopped, the turn still waits', await up() && await S(() => { const s = window.singularity.session; return s.held.value && !s.showing.value && !s.moving.value; })); await p.getByRole('button', { name: 'End anyway' }).click(); await wait(200); ok('and can be ended', !(await S(() => window.singularity.session.held.value)));
  await put(pieces); await tap(3, 2);
  await S(() => { const s = window.singularity.session, safe = Object.values(s.danger.value.escapes).flat().filter((e) => e.safe), m = s.match.moves('light-cabeza').find((k) => safe.some((e) => e.row === k.to.row && e.col === k.to.col)); return s.act('light-cabeza', m.key); }); await wait(1200);
  ok('out of danger, and the badge goes', await S(() => !window.singularity.session.danger.value && window.singularity.session.match.steps.length === 1) && !(await badge.count()) && !(await shown()));
};
