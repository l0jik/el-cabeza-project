/** The first screen: it comes by itself, a tap on nothing only hurries it, and Cabeza Nova leads to the game it shows. */
/** Getting to the first screen, through it, and what is found behind it. */
export const doors = ({ p, S, wait }) => {
  const url = p.url().replace(/&world=\w+/, ''), up = async (hurry = true) => {
    await p.goto(url); await p.waitForSelector('.opening.drawn');
    if (hurry) { await p.mouse.click(8, p.viewportSize().height / 2); await p.waitForSelector('.opening.ready'); await wait(800); }
  };
  const go = async (way) => { await p.click(`[data-way=${way}]`); await p.waitForSelector('.opening', { state: 'detached', timeout: 40000 }); await wait(400); };
  const now = () => S(() => { const { session: s } = window.singularity, n = {}; for (const q of s.pieces.value) n[q.type] = (n[q.type] ?? 0) + 1; return { phase: s.phase.value, kinds: Object.keys(n).sort().join(), holes: s.rules.value.blackHoles.length, steps: s.turn.value.steps, player: s.turn.value.player }; });
  const title = () => p.locator('.setup .wordmark').getAttribute('aria-label');
  return { up, go, now, title };
};

export default async (tools) => {
  const { p, shot, S, wait, ok } = tools, { up, go, now, title } = doors(tools);
  await up(false);
  ok('no way in before the pieces are there', !(await p.isVisible('[data-way=classic]'))); ok('nothing of the game is there yet', !(await p.locator('.setup').count()));
  await p.mouse.click(8, p.viewportSize().height / 2); await p.waitForSelector('.opening.ready'); await wait(800); ok('a tap on nothing chose nothing', await p.isVisible('.opening') && !(await p.isVisible('[data-way=continue]'))); await shot('ready');
  const box = async (s) => { const b = await p.locator(s).boundingBox(); return { ...b, mid: b.x + b.width / 2 }; }, a = await box('[data-way=classic]'), b = await box('[data-way=nova]'), learn = await box('[data-way=learn]'), world = await box('[data-way=world]'), side = a.x === b.x;
  ok('how to play, then the worlds, in the middle under both', learn.y > b.y && world.y > learn.y && Math.abs(learn.mid - world.mid) < 1 && Math.abs(learn.mid - (side ? a.mid : (a.mid + b.mid) / 2)) < 1);
  await p.click('.tongues [lang=es]'); await wait(300); ok('speaks Spanish', /Cómo se juega/.test(await p.innerText('.ways'))); await p.click('.tongues [lang=en]'); await wait(200);
  const mix = await S(() => window.opening.doors.mix.guests.map((q) => q.type));

  await p.click('[data-way=nova]'); await wait(1300); await shot('nova'); await p.waitForSelector('.opening', { state: 'detached', timeout: 40000 }); await wait(400);
  let n = await now(); ok('Nova is ready to start', n.phase === 'setup' && (await title()) === 'Cabeza Nova' && n.holes === 4, JSON.stringify(n)); ok('with the pieces that came', mix.every((t) => n.kinds.includes(t)), `${mix} / ${n.kinds}`); await shot('nova-in');
  await up(); await go('nova'); ok('another time, others', (await now()).kinds !== n.kinds);
};
