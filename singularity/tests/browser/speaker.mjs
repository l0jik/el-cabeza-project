/** The loudspeaker beside the menu, from the first lesson on: a tap silences, a long press gives the volume. */
export default async ({ p, shot, S, wait, ok }) => {
  await p.locator('.setup .link-row').last().click(); await wait(900);
  const b = p.locator('.speaker-corner button'), box = await b.boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
  const now = () => S(async () => { const { hushed } = await import('/src/app/settings.ts'), { settings } = window.singularity; return { hushed: hushed.value, all: settings.value.levels.all, open: !!document.querySelector('.volume'), lesson: !!document.querySelector('.lesson') }; });
  const was = await now(); ok('it is there in the first lesson', was.lesson && !was.hushed && was.all > 0, JSON.stringify(was)); await shot('lesson');
  ok('clear of the name', await S(() => document.querySelector('.head').getBoundingClientRect().right <= document.querySelector('.corner-buttons').getBoundingClientRect().left + 1));
  await b.click(); let n = await now(); ok('a tap silences', n.hushed && !n.open && n.all === was.all, JSON.stringify(n)); await shot('muted');
  await b.click(); n = await now(); ok('another brings it back as loud as it was', !n.hushed && n.all === was.all, JSON.stringify(n));
  await p.mouse.move(x, y); await p.mouse.down(); await wait(900); n = await now(); ok('a long press opens the volume', n.open && !n.hushed && n.all === was.all, JSON.stringify(n));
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
  if (await S(() => matchMedia('(pointer: coarse)').matches)) {
    const c = await p.context().newCDPSession(p), touch = (type, at) => c.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y]) => ({ x, y })) });
    const before = (await now()).all;
    await touch('touchStart', [[x, y]]); await wait(900); await touch('touchMove', [[x + 20, y]]); await touch('touchMove', [[x + 50, y]]); await touch('touchEnd', []); await wait(300);
    n = await now(); ok('a finger held and drawn along turns it up', n.open && !n.hushed && n.all > before, JSON.stringify([before, n]));
    await touch('touchStart', [[x, y]]); await touch('touchEnd', []); await wait(300); ok('a finger tap silences', (await now()).hushed);
  }
};
