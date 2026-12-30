/** The plain game: from the first screen straight to a bare board, played with fingers alone, won, and back. */
import { doors } from './opening.mjs';

export default async (tools) => {
  const { p, shot, S, wait, ok } = tools, { up, go } = doors(tools), touch = !!(await S(() => navigator.maxTouchPoints));
  const now = () => S(() => { const { session: s, settings, stage } = window.singularity; return { phase: s.phase.value, world: s.world.value?.id, own: settings.value.world, computer: settings.value.computer, player: s.turn.value.player, turn: s.turn.value.turn, steps: s.turn.value.steps, kinds: s.pieces.value.length, first: s.match.first, moving: s.moving.value, note: s.note.value, sel: s.selected.value?.id ?? null }; });
  const words = () => S(() => [...document.querySelectorAll('.ui *')].filter((e) => e.checkVisibility() && !e.children.length && e.textContent.trim() && !e.closest('.unseen')).map((e) => e.textContent.trim()).join('|'));
  const tap = async (x, y) => { if (touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); };
  const at = (what) => S((what) => { const { session: s, stage } = window.singularity, m = s.match.moves(what.id).find((n) => n.key === what.key), q = what.key === undefined ? s.match.piece(what.id) : m.to, [x, y, z] = stage.layout.rest(q); const o = stage.rig.toScreen(x, what.key === undefined ? y : 0, z); return [o.x, o.y]; }, what);
  const marks = () => S(() => { const m = window.singularity.stage.table.markers, mesh = m.root.children[0]; const life = mesh.geometry.getAttribute('life') ?? Object.values(mesh.geometry.attributes).find((a) => a.isInstancedBufferAttribute && a.itemSize === 2); let most = 0; for (let i = 0; i < mesh.count; i++) most = Math.max(most, life.getX(i)); return most; });
  const landed = async (steps) => { await p.waitForFunction((n) => { const s = window.singularity.session; return s.turn.value.steps === n && !s.moving.value; }, steps, { timeout: 8000 }).catch(() => {}); };
  // Settings of one's own, all the other way: none of them may be felt, and none may be lost.
  await S(() => { const { settings } = window.singularity; settings.value = { ...settings.value, world: 'den', computer: 'light', first: 'dark', level: 'easy', marks: 'all', whyNot: true, checkAlert: true, options: { ...settings.value.options, threeActions: true } }; });
  const mine = () => S(() => { const { world, computer, first, marks, whyNot, checkAlert, options } = JSON.parse(localStorage.getItem('singularity:settings')); return JSON.stringify([world, computer, first, marks, whyNot, checkAlert, options.threeActions, JSON.parse(localStorage.getItem('singularity:settings')).holdLearned, JSON.parse(localStorage.getItem('singularity:settings')).taught]); }), before = await mine();
  // A full game left in the middle, which must outlive all of this.
  await S(async () => { const { session: s, settings } = window.singularity, was = settings.value; settings.value = { ...was, computer: null }; s.deal(); s.begin(); const q = s.match.pieces.find((x) => x.owner === s.match.player && s.match.canMove(x.id)); await s.act(q.id, s.match.moves(q.id)[0].key); settings.value = was; });
  const full = () => S(() => localStorage.getItem('singularity:game')), left = await full(); ok('a full game is left unfinished', !!left);
  await up(); await go('classic'); await wait(600);
  let n = await now(); ok('at once in a game, light against dark', n.phase === 'play' && n.computer === 'dark' && n.player === 'light' && n.first === 'light' && n.kinds === 10, JSON.stringify(n)); ok('on the lacquer', n.world === 'lacquer');
  ok('not a word on the screen', (await words()) === '', await words()); ok('and one button', await p.locator('.ui button:visible').count() === 1); await shot('begin');
  // Choose a piece, and nothing gives a move away.
  // To the side: straight ahead the piece itself stands before the square.
  const move = await S(() => { const s = window.singularity.session, q = s.match.pieces.filter((x) => x.owner === 'light').sort((a, b) => a.col - b.col)[0], m = s.match.moves(q.id).find((x) => x.to.col + x.to.w <= q.col); return { id: q.id, key: m.key }; });
  await tap(...await at({ id: move.id })); await wait(700); n = await now(); ok('a piece can be taken', n.sel === move.id); ok('no move is shown', await marks() === 0, String(await marks())); await shot('taken');
  if (!touch) { const [x, y] = await at(move); await p.mouse.move(x, y); await wait(300); ok('nor given away by the pointer', await S(() => document.getElementById('stage').style.cursor) === 'grab' && await marks() === 0); }
  await tap(...await at(move)); await landed(1); n = await now(); ok('a tap on a square moves it there', n.steps === 1, JSON.stringify(n)); ok('still nothing shown', await marks() === 0 && (await words()) === '');
  // Holding it ends the turn, and the computer answers.
  { const [x, y] = await at({ id: move.id }); if (touch) { const c = await p.context().newCDPSession(p); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await wait(1900); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else { await p.mouse.move(x, y); await p.mouse.down(); await wait(1900); await p.mouse.up(); } }
  await p.waitForFunction(() => { const s = window.singularity.session; return s.turn.value.turn === 2 && !s.moving.value; }, null, { timeout: 40000 }); ok('held to end the turn, and the dark side has answered', (await now()).player === 'light'); ok('without a word', (await words()) === '');
  // The board turns.
  { const was = await S(() => window.singularity.stage.rig.goal.theta), v = p.viewportSize(); await p.mouse.move(20, v.height * 0.8); await p.mouse.down(); await p.mouse.move(160, v.height * 0.8, { steps: 6 }); await p.mouse.up(); ok('the board turns under a finger', Math.abs(await S(() => window.singularity.stage.rig.goal.theta) - was) > 0.2); await wait(600); await shot('turned'); }
  for (const k of ['l', 'w', 'r']) await p.keyboard.press(k); await wait(200); ok('no key opens anything', !(await p.locator('.sheet').count()));
  // A chosen piece can be pulled the way it is to go.
  { const id = await S(() => { const s = window.singularity.session, q = s.match.pieces.filter((x) => x.owner === 'light' && x.type !== 'cabeza').find((x) => s.match.moves(x.id).some((m) => m.key === 0)); s.look('player'); return q.id; }); await wait(1500); await tap(...await at({ id })); await wait(500);
    const [x, y] = await at({ id }); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, y - 30, { steps: 4 }); await p.mouse.move(x, y - 70, { steps: 4 }); await p.mouse.up(); await landed(1); ok('and pulled forward it goes', (await now()).steps === 1, JSON.stringify(await now())); }
  if (!touch) { await p.keyboard.press('ArrowRight'); await wait(200); ok('from the keyboard too, nothing is drawn', await marks() === 0 && await S(() => !!window.singularity.session.aimed.value)); await S(() => window.singularity.session.toggleControls()); ok('the way out cannot be hidden', await p.isVisible('.way .mark')); }
  if (!touch) { await p.keyboard.press('Control+z'); await landed(0); ok('taken back, no move waits to be played unasked', await S(() => window.singularity.session.aimed.value === null)); }
  // Left in the middle: it can be gone on with, as what it is.
  await up(); ok('kept when left', await p.isVisible('[data-way=continue]')); await go('continue'); n = await now(); ok('and gone on with, as plain as before', n.world === 'lacquer' && n.turn === 2 && n.phase === 'play' && (await words()) === '', JSON.stringify(n));
  // The mark in the corner.
  const b = await p.locator('.way .mark').boundingBox(), v = p.viewportSize(); ok('the mark is in the corner, large enough for a finger', b.x + b.width > v.width - 12 && b.y < 12 && b.width >= 44);
  await p.click('.way .mark'); await wait(300); await shot('mark'); ok('it asks', /main menu/i.test(await words()) && await p.locator('.ui button:visible').count() === 2);
  await p.mouse.click(8, v.height - 8); await wait(200); ok('a tap elsewhere puts it away', (await words()) === ''); await p.click('.way .mark'); await wait(100); await p.keyboard.press('Escape'); await wait(150); ok('and so does Escape', (await words()) === '');
  await p.click('.way .mark'); await p.click('.way .leave'); await p.waitForSelector('.opening.ready'); await wait(900); await shot('back');
  ok('the first screen again, with no emblem to press', !(await p.locator('.begin').count()) && await p.isVisible('[data-way=classic]')); ok('and the title says no turn is on', await p.title() === 'El Cabeza'); ok('the full game is still there to go on with', await p.isVisible('[data-way=continue]') && await full() === left);
  ok('what was set is as it was', await mine() === before && await S(() => window.singularity.settings.value.computer === 'light'), await mine());
  // Once more, to the end: the light Cabeza makes a run for it.
  await go('classic'); await wait(400);
  await S(async () => { const { session: s, stage } = window.singularity; stage.table.rate = 5; const { render } = stage.renderer; stage.renderer.render = () => {}; for (let i = 0; i < 60 && s.phase.value === 'play'; i++) { if (s.turn.value.player !== 'light' || s.moving.value) { await new Promise((r) => setTimeout(r, 150)); i--; continue; } const c = s.match.pieces.find((q) => q.owner === 'light' && q.type === 'cabeza' && s.match.canMove(q.id)), all = c ? s.match.moves(c.id).sort((a, b) => a.to.row - b.to.row) : []; const m = all[0] ?? s.match.pieces.filter((q) => q.owner === 'light').flatMap((q) => s.match.moves(q.id))[0]; await s.act(m.id, m.key); } stage.renderer.render = render; stage.wake(); });
  await wait(1500); n = await now(); ok('somebody won', n.phase === 'over', JSON.stringify(n)); await shot('over');
  ok('nor has a finished game changed anything kept', await mine() === before && !!(await full()));
  ok('and it says who', /You (win|lose)/i.test(await words()) && await p.locator('.result button').count() === 2, await words());
  await p.click('.result button:first-of-type'); await wait(900); n = await now(); ok('once more', n.phase === 'play' && n.turn === 0 && (await words()) === '', JSON.stringify(n));
  await p.click('.way .mark'); await p.click('.way .leave'); await p.waitForSelector('.opening.ready'); await wait(300);
  await go('nova'); n = await now(); ok('Cabeza Nova is what it was, in a world of its own', n.phase === 'setup' && n.world === 'den' && await p.isVisible('.setup'), JSON.stringify(n)); await shot('nova');
};
