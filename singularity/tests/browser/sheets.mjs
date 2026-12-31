/** Everything that opens over the board: by keyboard, in three languages, and what is kept from it. */
export default async ({ p, shot, S, wait, ok }) => {
  const sheet = () => p.getByRole('dialog'), focus = () => S(() => { const e = document.activeElement; return e?.getAttribute('aria-label') ?? e?.textContent ?? ''; });
  /** Nothing sticks out of the page or is cut off, and every button has a name. */
  const sound = async (name) => {
    const bad = await S(() => [...document.querySelectorAll('.ui button, .ui input, .ui [role=dialog]')].filter((e) => e.getClientRects().length).flatMap((e) => {
      const r = e.getBoundingClientRect(), out = [], n = (e.getAttribute('aria-label') ?? e.closest('label')?.textContent ?? e.textContent).trim(), clipped = e.type === 'checkbox';
      if (!n) out.push(`no name: ${e.outerHTML.slice(0, 90)}`);
      if (!clipped && (r.left < -1 || r.right > innerWidth + 1)) out.push(`outside: ${n.slice(0, 40)}`);
      if (e.scrollWidth > e.clientWidth + 2 && e.tagName === 'BUTTON' && !e.closest('.chip')) out.push(`cut off: ${n.slice(0, 40)}`);
      return out;
    }).slice(0, 5));
    ok(`${name} fits and is named`, !bad.length, bad.join(' | '));
  };
  await sound('first screen'); await shot('setup');
  // presets
  await p.getByRole('button', { name: 'Rules and pieces' }).click(); await wait(450);
  await p.getByRole('switch', { name: 'Closed corners' }).evaluate((e) => e.click()); await wait(300);
  ok('Closed corners is on', await S(() => window.singularity.session.match.rules.laws.closedCorners)); await sound('rules sheet'); await shot('custom');
  await p.getByRole('button', { name: 'Keep these rules' }).click(); await p.getByRole('textbox', { name: 'Name' }).fill('Mine <b>&'); await p.keyboard.press('Enter'); await wait(150);
  ok('kept as a preset', await S(() => window.singularity.settings.value.presets[0]?.name === 'Mine <b>&'));
  await p.getByRole('button', { name: 'Reset' }).click(); await wait(300); await p.getByRole('button', { name: 'Mine <b>&', exact: true }).click(); await wait(300);
  ok('a preset brings its rules back', await S(() => window.singularity.settings.value.options.closedCorners && !window.singularity.settings.value.options.punto));
  for (let i = 0; i < 60; i++) await p.keyboard.press('Tab'); ok('Tab stays in the sheet', await S(() => !!document.activeElement.closest('[role=dialog]')));
  await p.keyboard.press('Escape'); await wait(300); ok('Escape closes, and focus goes back', !(await sheet().count()) && /Rules and pieces/.test(await focus()), await focus());
  // Pieces dealt by chance: a rule moves none of them, nor does choosing who plays and who begins.
  { await S(async () => { const { novaMix } = await import('/src/opening/mix.ts'); window.singularity.session.playNova(novaMix(Math.random).options); }); await wait(700);
    const board = (squares = true) => S((squares) => { const { session: s, stage } = window.singularity, { rules } = s.match; return [...s.pieces.value.map((p) => { const { x, y, z } = stage.table.actor(p.id).position; return [p.id, p.w, p.h, p.z, p.vox, ...[x, y, z].map((n) => n.toFixed(2))].join(); }).sort(), ...(squares ? [JSON.stringify([rules.blackHoles, rules.missing])] : [])].join('|'); }, squares);
    const was = await board(), laws = () => S(() => JSON.stringify(window.singularity.session.match.rules.laws)), stirred = [];
    await p.getByRole('button', { name: 'Rules and pieces' }).click(); await wait(450);
    const switches = p.getByRole('dialog').getByRole('switch'), names = await switches.evaluateAll((l) => l.slice(0, 10).map((e) => e.getAttribute('aria-label') ?? e.closest('label')?.innerText.split('\n')[0] ?? e.innerText.split('\n')[0]));
    let changed = 0;
    for (const again of [1, 2]) for (let i = 0; i < names.length; i++) { const before = await laws(); await switches.nth(i).evaluate((e) => e.click()); await wait(320); if ((await laws()) !== before) changed++; if ((await board()) !== was) stirred.push(`${names[i]} (${again})`); }
    ok('the rules did change', changed > 14, `${changed} of ${2 * names.length}: ${names}`); ok('a rule leaves every piece and square where it is', !stirred.length, stirred.join(', '));
    await p.keyboard.press('Escape'); await wait(350);
    await S(() => { const { session: s } = window.singularity, { first, computer } = window.singularity.settings.value; s.setFirst(first === 'light' ? 'dark' : 'light'); s.setComputer(computer === 'dark' ? 'light' : 'dark'); s.setComputer(null); s.setFirst(first); s.setComputer(computer); }); await wait(300);
    ok('and so does choosing who plays and who begins', (await board()) === was);
    await p.getByRole('button', { name: 'Rules and pieces' }).click(); await wait(450); await S(() => { window.beforeRandom = window.singularity.session.pieces.value; });
    const random = p.getByRole('dialog').getByRole('button', { name: 'Random' }).last(); await random.scrollIntoViewIfNeeded(); await random.click(); await wait(400); ok('a button deals them anew', (await board(false)) !== was.split('|').slice(0, -1).join('|')); await shot('dealt'); await p.keyboard.press('Escape'); await wait(300);
    // The widest board with both kinds of squares on: the little boards they are picked on shrink with the sheet.
    await S(async () => { const { MAX_BOARD } = await import('/src/core/types.ts'), { session: s, settings } = window.singularity; s.playNova({ ...settings.value.options, cols: MAX_BOARD, rows: MAX_BOARD, missingSquares: true, blackHoleSquares: true, holeSets: 2 }); }); await wait(500);
    await p.getByRole('button', { name: 'Rules and pieces' }).click(); await wait(450);
    const wide = await S(() => { const b = document.querySelector('.sheet-body'), cells = [...b.querySelectorAll('.spot-grid button')].map((e) => e.getBoundingClientRect()); return { wide: b.scrollWidth - b.clientWidth, cells: cells.length, odd: cells.filter((r) => Math.abs(r.width - r.height) > 0.6).length, cut: [...b.querySelectorAll('.spot-grid button')].filter((e) => e.scrollWidth > e.clientWidth + 1).length }; });
    ok('the picking boards fit the sheet', wide.wide < 1 && wide.cells > 700 && !wide.odd && !wide.cut, JSON.stringify(wide)); await p.locator('.spot-grid').last().scrollIntoViewIfNeeded(); await shot('picking'); await p.keyboard.press('Escape'); await wait(300);
    await S(() => window.singularity.session.playClassic()); await wait(300); }
  // languages
  for (const [name, play] of [['Español · Argentina', 'Jugar'], ['Tiếng Việt', 'Chơi'], ['English', 'Play']]) {
    await S(() => { [...document.querySelectorAll('.setup-foot button')][2].click(); }); await wait(400);
    await p.getByRole('radio', { name }).click(); await wait(250); await sound(`settings, ${name}`); await shot(`settings-${play}`); await p.keyboard.press('Escape'); await wait(300);
    ok(`speaks ${name}`, await p.getByRole('button', { name: play, exact: true }).isVisible()); await sound(`first screen, ${name}`); await shot(`setup-${play}`);
  }
  // keyboard alone, from the first screen
  await S(() => { const { settings } = window.singularity; settings.value = { ...settings.value, computer: null, holdLearned: false, endAsked: false }; window.singularity.session.newGame(); });
  await p.getByRole('button', { name: 'Play', exact: true }).focus(); await p.keyboard.press('Enter'); await wait(1300);
  await p.keyboard.press('ArrowDown'); ok('arrows choose a piece', !!(await S(() => window.singularity.session.selected.value))); await p.keyboard.press('ArrowRight'); await wait(200); await shot('aimed');
  await p.keyboard.press('Enter'); await wait(1000); ok('Enter plays the move', await S(() => window.singularity.session.match.steps.length === 1));
  await p.keyboard.press('Enter'); await wait(300); ok('ending early is asked about once', await p.getByRole('alertdialog').isVisible()); await sound('question'); await shot('spare');
  await p.getByRole('alertdialog').getByRole('button', { name: 'End turn' }).click(); await wait(400); ok('and then done', await S(() => window.singularity.session.match.turns.length === 1));
  await p.click('.corner-buttons button[aria-label=Menu]'); await p.waitForSelector('.this-game'); { const world = await S(() => window.singularity.session.world.value.name); ok('the menu says which world this is', (await p.innerText('.this-game')).includes(world));
    await p.click('.this-game'); await wait(500); const all = await p.getByRole('dialog', { name: 'This game' }).innerText(); ok('and this game has it all in one place', [world, 'Board', '10 × 10', 'Opponent', 'Turrito', 'Opa', 'Rules in play'].every((x) => all.includes(x)), all); await shot('this-game'); await p.keyboard.press('Escape'); await wait(500); }
  await p.keyboard.press('KeyR'); await wait(400); ok('R opens the rules', await p.getByRole('dialog', { name: 'How to play' }).isVisible()); await sound('rules'); await shot('rules');
  await p.getByRole('radio', { name: 'Every rule' }).click(); await wait(300); await S(() => [...document.querySelectorAll('.tiles h4')].find((h) => /Closed corners/.test(h.textContent)).scrollIntoView({ block: 'end' })); await wait(300); await shot('rules-corners'); await p.keyboard.press('Escape'); await wait(200);
  await p.getByRole('button', { name: 'Menu' }).click(); await wait(400); await sound('menu'); await shot('menu'); await p.getByRole('button', { name: 'World' }).click(); await wait(500); await sound('worlds'); await shot('worlds');
  await p.keyboard.press('Escape'); await wait(300); ok('focus goes back past two sheets', (await focus()) === 'Menu', await focus());
  // replays
  await p.getByRole('button', { name: 'Menu' }).click(); await wait(300); await p.getByRole('button', { name: 'Watch a replay' }).click(); await wait(300);
  const box = p.getByRole('textbox'), go = p.getByRole('dialog').getByRole('button', { name: 'Watch', exact: true });
  for (const bad of ['nonsense', 'ECR1.!!!', 'ECR1.eyJ2IjoxfQ', `1. A: T: N\n${'2. B: T: N | A: T: N\n'.repeat(300)}`, '1. A: T: N | A: T: N', '<script>alert(1)</script>']) { await box.fill(bad); await go.click(); await wait(120); ok(`refuses ${JSON.stringify(bad.slice(0, 20))}`, await p.getByRole('alert').isVisible()); }
  await shot('watch');
  const code = await S(async () => { const { encodeMatch } = await import('/src/game/record.ts'), { Match } = await import('/src/game/match.ts'), s = window.singularity.session, m = new Match({ rules: { ...s.match.rules, laws: { ...s.match.rules.laws, closedCorners: true } }, pieces: s.match.opening, first: 'light' }); m.play('light-flaco', m.moves('light-flaco')[0].key); m.endTurn(); return encodeMatch(m); });
  await box.fill(`They said:\n> ${code.slice(0, 200)}\n> ${code.slice(200)}\nfine`); await go.click(); await wait(700); ok('watches a wrapped code', await S(() => window.singularity.session.phase.value === 'replay')); ok('with its rules', await S(() => window.singularity.session.rules.value.laws.closedCorners)); await sound('replay'); await shot('replay');
  // a file out and in again
  await S(() => { window.singularity.session.leaveReplay(); }); await wait(300);
  const open = async () => { await p.getByRole('button', { name: 'Menu' }).click(); await wait(300); await p.getByRole('button', { name: 'Settings' }).click(); await wait(300); };
  await open(); const [file] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Download a save' }).click()]), path = await file.path();
  const kept = await S(() => JSON.stringify(window.singularity.session.match.pieces));
  await p.setInputFiles('input[type=file]', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"other"}') }); await wait(200); ok('refuses another file', await p.getByRole('alert').isVisible());
  await S(() => { localStorage.clear(); window.singularity.settings.value = { ...window.singularity.settings.value, presets: [] }; });
  await p.setInputFiles('input[type=file]', path); await wait(300); await p.getByRole('alertdialog').getByRole('button', { name: 'Load' }).click(); await wait(1000);
  await p.waitForFunction(() => window.singularity?.session.phase.value === 'play', null, { timeout: 60000 }); ok('a loaded save brings back game and presets', kept === await S(() => JSON.stringify(window.singularity.session.match.pieces)) && await S(() => window.singularity.settings.value.presets.length === 1));
};
