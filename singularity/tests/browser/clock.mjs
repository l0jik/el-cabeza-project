/** The clock among the buttons of a world with a time of day: one tap opens its dial, another picks the hour, and city, hands and setting go along. */
export default async ({ p, shot, S, wait, ok }) => {
  await S(async () => { const { session: s, settings } = window.singularity; settings.value = { ...settings.value, computer: null, first: 'light' }; s.newGame(); s.begin(); }); await wait(500);
  const button = p.locator('.clock-corner > button'), enter = (id) => S(async (id) => { const { loadWorld } = await import('/src/worlds/index.ts'); await window.singularity.session.enter(await loadWorld(id)); }, id).then(() => wait(600));
  ok('none in a world without a time of day', !(await button.count()));
  await enter('ciudad'); ok('there in Ciudad, among the buttons at the top', (await button.count()) === 1 && /^Time of day: Golden hour, 7:05\sPM$/.test(await button.getAttribute('aria-label')), await button.getAttribute('aria-label').catch(String)); await shot('there');
  const now = () => S(() => { const { session: s, stage, settings } = window.singularity, d = document.querySelector('.hours'); let street = null; stage.scene.traverse((o) => { const u = o.material?.uniforms; if (u?.hour && u.night) street = u.hour.value; }); return { open: !!d, told: d?.querySelector('p').innerText.replace(/\s+/g, ' '), on: d?.querySelector('[aria-checked="true"]')?.dataset.hour, hour: stage.worldScene.options[0].value, kept: settings.value.worldOptions['ciudad.time'], street, label: document.querySelector('.clock-corner > button').getAttribute('aria-label') }; });
  await button.click(); await wait(200); let n = await now(); ok('one tap opens the dial, at the hour it is', n.open && n.on === 'golden' && n.told === 'Golden hour 7:05 PM', JSON.stringify(n)); await shot('open');
  // Every hour lies where it falls on the dial, large enough for a finger, on every sort of screen, and the title stays inside its plate beside the button more.
  await S(() => { const { session: s, settings } = window.singularity; s.playNova({ ...settings.value.options, slide: true, codo: 1 }); s.begin(); }); await wait(500);
  const size = p.viewportSize();
  for (const [w, h] of [[size.width, size.height], ...(size.width < 1000 ? [[360, 640], [740, 360], [852, 883]] : [])]) {
    await p.setViewportSize({ width: w, height: h }); await wait(300); if (!(await now()).open) { await button.click(); await wait(200); }
    const r = await S(() => {
      const box = (q) => document.querySelector(q).getBoundingClientRect(), c = box('.hours'), f = box('.dial .timepiece'), mx = f.left + f.width / 2, my = f.top + f.height / 2, want = { morning: 260, afternoon: 65, golden: 212.5, overcast: 105, night: 300 };
      const marks = [...document.querySelectorAll('.dial button')].map((b) => { const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return { at: Math.abs((((Math.atan2(x - mx, my - y) * 180) / Math.PI + 360) % 360) - want[b.dataset.hour]) < 2, wide: r.width >= 44 && r.height >= 44, free: document.elementFromPoint(x, y)?.closest('button') === b, x, y }; });
      return { inside: c.left >= 0 && c.top >= 0 && c.right <= innerWidth && c.bottom <= innerHeight, marks: marks.every((m) => m.at && m.wide && m.free), apart: marks.every((a) => marks.every((b) => a === b || Math.hypot(a.x - b.x, a.y - b.y) > 46)), title: box('.head').right <= box('.corner-buttons').left + 1 && [...document.querySelectorAll('.head .wordmark')].every((t) => { const g = document.createRange(); g.selectNodeContents(t); return g.getBoundingClientRect().right <= box('.head').right - parseFloat(getComputedStyle(document.querySelector('.head')).paddingRight); }), name: document.querySelector('.head .wordmark').textContent };
    });
    ok(`on a screen of ${w} x ${h}`, r.inside && r.marks && r.apart && r.title && r.name === 'Cabeza Nova', JSON.stringify(r)); await shot(`open-${w}`);
  }
  await p.setViewportSize(size); await wait(300); if (!(await now()).open) { await button.click(); await wait(200); }
  // The hands go forwards to it, in the street as well, while the dial stays.
  const turn = await S(async () => {
    const hand = document.querySelector('.dial .hour'), seen = [], angle = () => { const m = new DOMMatrix(getComputedStyle(hand).transform); return (Math.atan2(m.b, m.a) * 180) / Math.PI; };
    let last = angle(), sum = 0; document.querySelector('[data-hour="night"]').click();
    for (let i = 0; i < 400; i++) { await new Promise((r) => requestAnimationFrame(r)); const a = angle(), by = ((((a - last) % 360) + 540) % 360) - 180; sum += by; seen.push(by); last = a; if (sum > 87.4) break; }
    return { sum, back: Math.min(...seen), steps: seen.filter((x) => x > 0.01).length };
  });
  ok('the hands go round to it, forwards', Math.abs(turn.sum - 87.5) < 1 && turn.back > -0.5 && turn.steps > 2, JSON.stringify(turn));
  await wait(3000); n = await now(); ok('a tap picks the hour: the city, the clocks in its streets and the setting', n.open && n.on === 'night' && n.told === '10 PM 10:00 PM' && n.hour === 'night' && n.kept === 'night' && Math.abs(n.street - 10) < 0.05, JSON.stringify(n)); await shot('night');
  await p.keyboard.press('Escape'); await wait(150); ok('Escape closes it', !(await now()).open && await S(() => document.activeElement === document.querySelector('.clock-corner > button')));
  await button.click(); await wait(150); await p.mouse.click(size.width / 2, size.height * 0.75); await wait(200); ok('so does a tap elsewhere', !(await now()).open);
  await button.click(); await wait(150); await p.locator('.dial [aria-checked="true"]').focus(); await p.keyboard.press('ArrowRight'); await wait(200); n = await now(); ok('the arrow keys go round the dial', n.hour === 'afternoon' && await S(() => document.activeElement.dataset.hour === 'afternoon'), JSON.stringify(n));
  const [bx, by] = await p.locator('.speaker-corner > button').boundingBox().then((r) => [r.x + r.width / 2, r.y + r.height / 2]); await p.mouse.move(bx, by); await p.mouse.down(); await wait(700); await p.mouse.up(); await wait(150); ok('the loudspeaker opened, it makes way', !(await now()).open && (await p.locator('.volume').count()) === 1); await p.keyboard.press('Escape');
  // In the menu, where it was before, no word is broken in two to fit five hours side by side.
  await S(async () => { const { sheet } = await import('/src/ui/app-context.ts'); sheet.value = 'worlds'; }); await wait(400);
  for (const w of size.width < 1000 ? [size.width, 360, 320] : [size.width]) {
    await p.setViewportSize({ width: w, height: size.height }); await wait(300);
    const broken = await S(() => [...document.querySelectorAll('.segmented button')].flatMap((b) => { const out = [], walk = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); for (let n = walk.nextNode(); n; n = walk.nextNode()) for (const m of n.data.matchAll(/\S+/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); if (new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size > 1) out.push(m[0]); } return out; }));
    ok(`its hours in the menu, ${w} wide, in whole words`, !broken.length, broken.join(' ')); await shot(`menu-${w}`);
  }
  await p.setViewportSize(size); await wait(300);
  // Chosen in the menu it is the same hour.
  await S(async () => { const { sheet } = await import('/src/ui/app-context.ts'); sheet.value = 'worlds'; }); await wait(400); await p.getByRole('radio', { name: 'Overcast' }).click(); await wait(300); await S(async () => { const { sheet } = await import('/src/ui/app-context.ts'); sheet.value = null; }); await wait(300);
  n = await now(); ok('chosen in the menu, the clock shows it', /Overcast, 3:30\sPM/.test(n.label) && n.kept === 'overcast', JSON.stringify(n));
};
