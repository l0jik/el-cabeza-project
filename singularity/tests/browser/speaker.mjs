/** The loudspeaker beside the menu, from the first lesson on: a tap silences, a long press gives the volume, and the records of a world that has some. */
export default async ({ p, shot, S, wait, ok }) => {
  await p.locator('.setup .link-row').last().click(); await wait(900);
  const b = p.locator('.speaker-corner > button'), box = await b.boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
  const now = () => S(async () => { const { hushed } = await import('/src/app/settings.ts'), { settings } = window.singularity; return { hushed: hushed.value, all: settings.value.levels.all, open: !!document.querySelector('.volume'), lesson: !!document.querySelector('.lesson') }; });
  const was = await now(); ok('it is there in the first lesson', was.lesson && !was.hushed && was.all > 0, JSON.stringify(was)); await shot('lesson');
  ok('clear of the name', await S(() => document.querySelector('.head').getBoundingClientRect().right <= document.querySelector('.corner-buttons').getBoundingClientRect().left + 1));
  await b.click(); let n = await now(); ok('a tap silences', n.hushed && !n.open && n.all === was.all, JSON.stringify(n)); await shot('muted');
  await b.click(); n = await now(); ok('another brings it back as loud as it was', !n.hushed && n.all === was.all, JSON.stringify(n));
  await p.mouse.move(x, y); await p.mouse.down(); await wait(900); n = await now(); ok('a long press opens the volume', n.open && !n.hushed && n.all === was.all, JSON.stringify(n)); ok('and the records only in a world with music', !!(await p.locator('.volume .records').count()) === await S(() => !!window.singularity.session.world.value.voice.music));
  await p.mouse.move(x - 60, y, { steps: 4 }); await p.mouse.up(); await wait(200); n = await now(); const low = n.all; ok('the same finger sets it, and letting go silences nothing', n.open && !n.hushed && low < was.all && low > 0, JSON.stringify(n)); await shot('volume');
  ok('the volume is inside the page', await S(() => { const r = document.querySelector('.volume').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }));
  await p.locator('.volume input').fill('0'); n = await now(); ok('the slider goes down to off', n.all === 0 && n.open, JSON.stringify(n));
  await b.click(); n = await now(); ok('from off, a tap brings the usual volume', n.all > 0 && !n.hushed, JSON.stringify(n));
  await b.focus(); await wait(450); await p.keyboard.press('Space'); ok('the space bar silences', (await now()).hushed); await wait(100); await p.keyboard.press('Space'); ok('and brings it back', !(await now()).hushed);
  await p.keyboard.press('Escape'); await wait(200); n = await now(); ok('Escape closes it', !n.open);
  await b.click({ button: 'right' }); await wait(200); ok('a right click opens it too', (await now()).open);
  await b.click(); n = await now(); ok('and the next tap still silences', n.hushed, JSON.stringify(n)); await b.click();
  await p.mouse.click(box.x - 150, y + 420); await wait(200); ok('a tap elsewhere closes it', !(await now()).open);
  await S(() => { if (document.querySelector('.volume')) document.querySelector('.speaker-corner button').click(); });
  // The page is kept busy between a finger's landing and its lifting, which came 60 ms later by its own clock.
  const late = await S(async () => {
    const el = document.querySelector('.speaker-corner button'), t0 = performance.now(), label = el.getAttribute('aria-label'), capture = el.setPointerCapture; el.setPointerCapture = () => {};
    const send = (type, t) => { const e = new PointerEvent(type, { pointerId: 7, isPrimary: true, bubbles: true, clientX: 0, clientY: 0 }); Object.defineProperty(e, 'timeStamp', { value: t0 + t }); el.dispatchEvent(e); };
    send('pointerdown', 0); await new Promise((r) => setTimeout(r, 600)); send('pointerup', 60); el.click(); await new Promise((r) => setTimeout(r, 500)); el.setPointerCapture = capture;
    const out = { open: !!document.querySelector('.volume'), turned: el.getAttribute('aria-label') !== label }; el.click(); return out;
  });
  ok('a tap heard late is still a tap', late.turned && !late.open, JSON.stringify(late));
  const coarse = await S(() => matchMedia('(pointer: coarse)').matches), c = coarse && await p.context().newCDPSession(p), touch = (type, at) => c.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y]) => ({ x, y })) });
  if (coarse) {
    const before = (await now()).all;
    await touch('touchStart', [[x, y]]); await wait(900); await touch('touchMove', [[x + 20, y]]); await touch('touchMove', [[x + 50, y]]); await touch('touchEnd', []); await wait(300);
    n = await now(); ok('a finger held and drawn along turns it up', n.open && !n.hushed && n.all > before, JSON.stringify([before, n]));
    await touch('touchStart', [[x, y]]); await touch('touchEnd', []); await wait(300); ok('a finger tap silences', (await now()).hushed);
  }

  // The worlds with music, found by what they say of themselves.
  const halls = await S(async () => { const { AVAILABLE, loadWorld } = await import('/src/worlds/index.ts'), out = []; for (const w of AVAILABLE) { const m = (await loadWorld(w.id)).voice?.music; if (m) out.push([w.id, m.tracks.map((x) => x.title)]); } return out; });
  ok('four worlds have music, the two painted ones among them', ['den', 'orinoco', 'tienda', 'watermark'].every((id) => halls.some(([w]) => w === id)), JSON.stringify(halls.map(([w]) => w)));
  const size = p.viewportSize(), button = async () => { const r = await p.locator('.speaker-corner > button').boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const hear = () => S(async () => { const { hushed } = await import('/src/app/settings.ts'), { settings, session } = window.singularity, m = session.sound.music.now.value; return { on: m?.index, playing: m?.playing, hushed: hushed.value, all: settings.value.levels.all, music: settings.value.levels.music, open: !!document.querySelector('.volume') }; });
  const shut = async () => { await p.keyboard.press('Escape'); await wait(150); };
  const hold = async () => { const [x, y] = await button(); await p.mouse.move(x, y); await p.mouse.down(); await wait(700); return [x, y]; };
  for (const [id, titles] of halls) {
    await S(async (id) => { const { loadWorld } = await import('/src/worlds/index.ts'), { session: s, settings } = window.singularity; settings.value = { ...settings.value, levels: { ...settings.value.levels, all: 0.6, music: 0.5 } }; await s.enter(await loadWorld(id)); }, id); await wait(600);
    await hold(); await p.mouse.up(); await wait(200);
    const shown = await S(() => ({ list: [...document.querySelectorAll('.volume .tracks button')].map((b) => b.querySelector('span').firstChild.textContent), one: document.querySelector('.volume .row-text b')?.textContent, level: !!document.querySelector('.volume input') }));
    ok(`${id}: a long press shows the volume and ${titles.length > 1 ? 'every record' : 'the one record'}`, shown.level && (titles.length > 1 ? shown.list.join('|') === titles.join('|') : shown.one === titles[0]), JSON.stringify(shown)); await shot(`records-${id}`);
    for (const [w, h] of [[size.width, size.height], ...(size.width < 1000 ? [[360, 640], [740, 360], [852, 883]] : [])]) {
      await p.setViewportSize({ width: w, height: h }); await wait(250);
      const fits = await S(() => { const r = document.querySelector('.volume').getBoundingClientRect(), l = document.querySelector('.volume .tracks'); if (l) l.scrollTop = 1e4; const last = [...document.querySelectorAll('.records button')].at(-1).getBoundingClientRect(), hit = document.elementFromPoint(last.left + last.width / 2, last.top + last.height / 2); return { in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, last: !!hit?.closest('.records button'), rows: [...document.querySelectorAll('.volume .tracks button')].every((b) => b.scrollHeight <= b.clientHeight + 1) }; });
      ok(`${id}: all of it on a screen of ${w} x ${h}, to the last`, fits.in && fits.last && fits.rows, JSON.stringify(fits)); await shot(`records-${id}-${w}`);
    }
    await p.setViewportSize(size); await wait(250);
    const last = titles.length - 1, transport = p.locator('.volume .transport button');
    if (last) { await p.locator('.volume .tracks button').nth(last).click(); const m = await hear(); ok(`${id}: a tap puts another on, and the panel stays`, m.on === last && m.playing && m.open, JSON.stringify(m)); }
    await transport.nth(1).click(); let m = await hear(); ok(`${id}: pause`, m.playing === false, JSON.stringify(m));
    await S(async () => { const { hushed } = await import('/src/app/settings.ts'), { settings } = window.singularity; hushed.value = true; settings.value = { ...settings.value, levels: { ...settings.value.levels, music: 0 } }; });
    if (last) await p.locator('.volume .tracks button').first().click(); else await transport.first().click();
    m = await hear(); ok(`${id}: putting one on is heard, whatever was silent`, m.on === 0 && m.playing && !m.hushed && m.all === 0.6 && m.music > 0, JSON.stringify(m));
    await shut();
  }
  // The finger that opened it goes down to a record and is lifted there; the volume it crossed stays as it was.
  const before = await hear(), target = await (async () => { const [x, y] = await hold(), r = await p.locator('.volume .tracks button').nth(1).boundingBox(); await p.mouse.move(x - 30, y + 46, { steps: 3 }); await p.mouse.move(r.x + 60, r.y + r.height / 2, { steps: 5 }); const under = await p.locator('.records .under').count(); await p.mouse.up(); await wait(200); return { under, ...(await hear()) }; })();
  ok('a held finger goes down to a record and puts it on', target.under === 1 && target.on === 1 && target.all === before.all && target.open && !(await p.locator('.under').count()), JSON.stringify([before, target])); await shut();
  const beside = await (async () => { const [x, y] = await hold(); await p.mouse.move(x - 20, y + 60, { steps: 4 }); await p.mouse.move(x - 20, size.height * 0.8, { steps: 4 }); await p.mouse.up(); await wait(200); return hear(); })();
  ok('lifted beside them, it changes nothing', beside.on === 1 && beside.all === before.all && !beside.hushed && beside.open, JSON.stringify(beside)); await shut();
  const along = await (async () => { const [x, y] = await hold(), r = await p.locator('.volume .tracks button').first().boundingBox(); await p.mouse.move(x - 95, y + 20, { steps: 8 }); await p.mouse.move(x - 98, r.y + 10, { steps: 16 }); await p.mouse.up(); await wait(200); return hear(); })();
  ok('one that went along sets the volume, however low it ends', along.on === 1 && along.all < before.all && along.all > 0, JSON.stringify(along)); await shut();
  if (coarse) {
    const [x, y] = await button(); await touch('touchStart', [[x, y]]); await wait(700); const r = await p.locator('.volume .tracks button').first().boundingBox();
    await touch('touchMove', [[x - 20, y + 50]]); await touch('touchMove', [[r.x + 80, r.y + r.height / 2]]); await touch('touchEnd', []); await wait(250);
    const n = await hear(); ok('a finger on the glass too', n.on === 0 && n.all === along.all && n.open, JSON.stringify(n)); await shut();
  }
};
