/** The first screen: it comes by itself, a tap on nothing only hurries it, and Cabeza Nova leads to the game it shows. */
/** Getting to the first screen, through it, and what is found behind it. */
export const doors = ({ p, S, wait }) => {
  const url = p.url().replace(/&world=\w+/, ''), up = async (hurry = true) => {
    await p.goto(url); await p.waitForSelector('.opening.drawn');
    // The emblem waits to be pressed.
    if (!hurry) return; await p.click('.begin'); await p.waitForSelector('.begin', { state: 'detached' });
    if (hurry) { await p.mouse.click(8, p.viewportSize().height / 2); await p.waitForSelector('.opening.ready'); await wait(800); }
  };
  const go = async (way, by = 'play') => { await p.click(`[data-way=${way}]`); if (way === 'classic' || way === 'nova') { await wait(500); await p.click(`[data-way=${by}]`); } await p.waitForSelector('.opening', { state: 'detached', timeout: 40000 }); await wait(400); };
  const now = () => S(() => { const { session: s } = window.singularity, n = {}; for (const q of s.pieces.value) n[q.type] = (n[q.type] ?? 0) + 1; return { phase: s.phase.value, kinds: Object.keys(n).sort().join(), holes: s.rules.value.blackHoles.length, steps: s.turn.value.steps, player: s.turn.value.player }; });
  const title = () => p.locator('.setup .wordmark').getAttribute('aria-label');
  return { up, go, now, title };
};

export default async (tools) => {
  const { p, shot, S, wait, ok } = tools, { up, go, now, title } = doors(tools), playing = () => S(() => window.opening.sound.open && !document.querySelector('.begin:not(.gone)'));
  // A browser without a window lets sound out at once. A real one waits for a touch, and so does this one now.
  await p.addInitScript(() => {
    let touched = false; addEventListener('pointerdown', () => { touched = true; }, true);
    const { resume } = AudioContext.prototype, state = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'state').get;
    AudioContext.prototype.resume = function () { return touched ? resume.call(this) : new Promise(() => {}); };
    Object.defineProperty(AudioContext.prototype, 'state', { get() { return touched ? state.call(this) : 'suspended'; } });
  });
  await up(false);
  ok('waits for a tap, to begin with sound', await p.isVisible('.begin') && !(await playing())); await shot('begin');
  await p.click('.speaker'); await wait(300); ok('the loudspeaker does not start it', await p.isVisible('.begin:not(.gone)') && await p.getAttribute('.speaker', 'aria-pressed') === 'false'); await p.click('.speaker');
  await S(() => { document.querySelector('.tongues [lang=vi]').click(); }); await wait(400); await shot('begin-vi'); await S(() => { document.querySelector('.tongues [lang=en]').click(); }); await wait(300);
  await p.click('.begin');
  ok('no way in before the pieces are there', !(await p.isVisible('[data-way=classic]'))); ok('nothing of the game is there yet', !(await p.locator('.setup').count()));
  await wait(700); ok('and then there is sound', await playing()); ok('and a loudspeaker, on', await p.getAttribute('.speaker', 'aria-pressed') === 'true');
  { const b = await p.locator('.speaker').boundingBox(), v = p.viewportSize(); ok('in the upper right corner', b.x + b.width > v.width - 20 && b.y < 30 && b.width >= 44, JSON.stringify(b)); }
  await p.click('.speaker'); ok('off', await p.getAttribute('.speaker', 'aria-pressed') === 'false'); await p.click('.speaker'); ok('and on again', await p.getAttribute('.speaker', 'aria-pressed') === 'true');
  await p.mouse.click(8, p.viewportSize().height / 2); await p.waitForSelector('.opening.ready'); await wait(800); ok('a tap on nothing chose nothing', await p.isVisible('.opening') && !(await p.isVisible('[data-way=continue]'))); await shot('ready');
  const heard = () => S(() => window.opening.sound.heard.join()), hears = async (what) => { for (let i = 0; i < 30 && (await heard()) !== what; i++) await wait(100); return (await heard()) === what; };
  ok('something quiet goes on under it', await hears('arrival swell,arrival rest'), await heard());
  const box = async (s) => { const b = await p.locator(s).boundingBox(); return { ...b, mid: b.x + b.width / 2 }; }, a = await box('[data-way=classic]'), b = await box('[data-way=nova]'), learn = await box('[data-way=learn]'), side = a.x === b.x;
  ok('how to play in the middle under both', learn.y > b.y && Math.abs(learn.mid - (side ? a.mid : (a.mid + b.mid) / 2)) < 1);
  ok('no choice of worlds before a game is picked', !(await p.locator('[data-way=world]').count()));
  await p.click('.tongues [lang=es]'); await wait(300); ok('speaks Spanish', /Cómo se juega/.test(await p.innerText('.ways'))); await p.click('.tongues [lang=en]'); await wait(200);
  await p.click('[data-way=classic]'); await wait(300); ok('the worlds, once El Cabeza is picked', await p.isVisible('[data-way=world]') && await p.isVisible('[data-way=play]')); ok('the buttons stay where they were', Math.abs((await box('[data-way=play]')).y - a.y) < 1.5); await shot('picked');
  await p.click('[data-way=back]'); await wait(300); ok('and back', await p.isVisible('[data-way=nova]') && !(await p.locator('[data-way=world]').count()));
  const mix = await S(() => window.opening.doors.mix.guests.map((q) => q.type));

  await p.click('[data-way=nova]'); await wait(2600); ok('and once Cabeza Nova is', await p.isVisible('[data-way=world]')); ok('with music of its own', await hears('nova swell,nova rest'), await heard()); await shot('nova');
  await p.click('[data-way=back]'); await wait(900); ok('back to the plain board', await p.locator('h1').getAttribute('aria-label') === 'El Cabeza' && !(await p.locator('.opening.dark').count())); ok('and to its music', /^(arrival swell,)?arrival rest$/.test(await heard()), await heard()); await shot('back');
  await p.click('.speaker'); ok('all of it silent', (await heard()) === ''); await p.click('.speaker'); await wait(300); ok('and back', /arrival rest/.test(await heard()), await heard());
  // The game may be there before the close is over, or on a slow machine long after: it is heard to its end, seven seconds on, either way.
  await S(() => { const s = window.was = window.opening.sound, c = window.closing = {}; addEventListener('click', () => { if (!c.on) c.from = performance.now(); }, true); const t = setInterval(() => { const on = s.heard.join() === 'nova out'; if (on) c.on = true; else if (c.on) { c.till = performance.now(); clearInterval(t); } }, 30); });
  await go('nova'); await p.waitForFunction(() => window.closing.till).catch(() => {}); await wait(300); { const c = await S(() => window.closing); ok('the close is heard to its end in the game', c.till - c.from > 6500, JSON.stringify(c)); } ok('and then over, and shut', await S(() => !window.was.heard.length && !window.was.open));
  let n = await now(); ok('Nova is ready to start', n.phase === 'setup' && (await title()) === 'Cabeza Nova' && n.holes === 4, JSON.stringify(n)); ok('with the pieces that came', mix.every((t) => n.kinds.includes(t)), `${mix} / ${n.kinds}`); await shot('nova-in');
  ok('on the bigger board', await S(() => { const r = window.singularity.session.rules.value; return r.rows === 14 && r.cols === 13 && r.laws.slide; }));
  // One time in a thousand the dice deal the same pieces twice: then once more.
  let others = n.kinds;
  for (let k = 0; k < 3 && others === n.kinds; k++) {
    await up(); const came = await S(() => window.opening.doors.mix.guests.map((q) => q.type)); await go('nova', 'world'); others = (await now()).kinds;
    ok('the worlds, over the game picked', await p.isVisible('.worlds') && await title() === 'Cabeza Nova'); ok('with the pieces that came this time', came.every((t) => others.split(',').includes(t)), `${came} / ${others}`);
  }
  ok('another time, others', others !== n.kinds, others);
};
