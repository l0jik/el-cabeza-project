/** The woods: chosen for either side, seen at once, kept, and only offered where the pieces are wooden. */
export default async ({ p, shot, S, wait, ok }) => {
  const woods = () => S(() => window.singularity.settings.value.woods), names = () => p.locator('[data-row=woods] small').first().innerText();
  await p.waitForSelector('.setup');
  if (await S(() => !window.singularity.session.world.value.wooden)) ok('not offered where nothing is wooden', !(await p.locator('[data-row=woods]').count()));
  await p.goto(p.url().replace(/world=\w+/, 'world=den')); await p.waitForSelector('.setup [data-row=woods]', { timeout: 60000 }); await p.waitForFunction(() => !window.singularity.session.loading.value); await wait(500);
  ok('the way in can be reached', await p.locator('.setup [data-row=woods]').isVisible()); await shot('setup');
  await p.click('.setup [data-row=woods]'); await p.waitForSelector('.woods'); await wait(400);
  ok('fifteen, and the set’s own', await p.locator('.woods button').count() === 16); ok('every one has its picture', await S(() => Promise.all([...document.querySelectorAll('.woods img')].map((i) => i.decode().then(() => i.naturalWidth === 400, () => false))).then((a) => a.every(Boolean)))); await shot('sheet');
  const look = (side) => S((side) => { let id = ''; window.singularity.stage.table.actor(`${side}-opa`).traverse((o) => { if (o.material?.customProgramCacheKey) { const k = o.material.customProgramCacheKey(); if (k.startsWith('timber')) id = k.split('-')[1]; } }); return id; }, side);
  ok('each by its exact name', /Macassar Ebony\s+Diospyros celebica/.test(await p.innerText('[data-wood=macassar]')), await p.innerText('[data-wood=macassar]'));
  await p.click('[data-wood=koa]'); await wait(500); ok('the pieces change at once', await look('light') === 'koa' && await look('dark') === '', `${await look('light')}/${await look('dark')}`);
  await p.locator('.sheet .segmented button').nth(1).click(); await p.click('[data-wood=ziricote]'); await wait(500); ok('and the other side’s', await look('dark') === 'ziricote' && await look('light') === 'koa');
  await p.click('[data-wood=koa]'); await wait(300); const w = await woods(); ok('two of the same change places', w.dark === 'koa' && w.light === 'ziricote', JSON.stringify(w));
  await p.click('[data-wood=own]'); await wait(300); ok('back to its own', (await woods()).dark === null && await look('dark') === '');
  await p.click('[data-wood=macassar]'); await p.click('.sheet footer .btn'); await wait(500); ok('named after their wood', await names() === 'Ziricote · Macassar Ebony', await names());
  await p.click('.setup-foot .btn.solid'); await p.waitForFunction(() => window.singularity.session.phase.value === 'play'); await wait(900); await shot('board');
  const key = await S(() => { const s = window.singularity.session, q = s.pieces.value.find((x) => x.id === 'light-turrito'); return !!q; }); ok('and played with', key);
  await p.reload(); await p.waitForFunction(() => window.singularity?.session.world.value && !window.singularity.session.loading.value, null, { timeout: 60000 }); await wait(500);
  ok('still there next time', await look('dark') === 'macassar' && await look('light') === 'ziricote');
};
