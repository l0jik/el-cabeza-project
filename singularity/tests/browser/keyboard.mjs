/**
 * The on-screen keyboard over a name being typed: the field, and the button beside it, stand clear above it, whoever tells the page
 * of the keyboard, or nobody. No browser on a desk has one, so it is pretended here. A press is the button's that the finger was on.
 */
export default async ({ p, shot, S, wait, ok }) => {
  const touch = await S(() => matchMedia('(pointer: coarse)').matches), { width, height } = p.viewportSize(), covers = Math.round(height * 0.48), edge = height - covers;
  const poll = async (fn, ms = 6000) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) return null; await wait(100); } };
  // Chrome's own view of the page: in a tab exact, in full screen short by two bars. It is looked up as the page starts, so it is put in before.
  await p.addInitScript(() => {
    // The app as Android 14 has it: the page is told nothing of the keyboard, nor that a finger is what points.
    if (sessionStorage.getItem('kb') === 'quiet') {
      const was = matchMedia.bind(window); window.CabezaApp = { keepScreenOn() {}, save() {} };
      window.matchMedia = (q) => (q === '(pointer: coarse)' ? { matches: false, media: q, addEventListener() {}, removeEventListener() {} } : was(q));
    }
    const view = new EventTarget(), get = (f) => ({ get: f }), k = (window.kb = { says: 'none', covers: 0 });
    Object.defineProperties(view, { height: get(() => innerHeight - (k.says === 'tab' ? k.covers : k.says === 'full' && k.covers ? k.covers - 96 : 0)), width: get(() => innerWidth), offsetTop: get(() => 0), offsetLeft: get(() => 0), pageTop: get(() => 0), pageLeft: get(() => 0), scale: get(() => 1) });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: view });
    k.set = (px) => { k.covers = px; if (k.says === 'tab' || k.says === 'full') view.dispatchEvent(new Event('resize')); if (k.says === 'app') dispatchEvent(new CustomEvent('el-cabeza:keyboard', { detail: { height: px } })); };
  });
  const NAME = '.keep input', KEEP = '.keep button';
  /** To the name of a set of rules, in the sheet they are chosen in. */
  const begin = async (says) => {
    await p.setViewportSize({ width, height }); await S((says) => sessionStorage.setItem('kb', says), says);
    await p.goto(p.url()); await p.waitForFunction(() => window.singularity?.session.world.value && !window.singularity.session.loading.value, null, { timeout: 40000 }); await wait(500);
    await S((says) => { const { session, settings } = window.singularity; window.kb.says = says; settings.value = { ...settings.value, presets: [] }; session.configure({ ...settings.value.options, slide: true, diagonalSlide: true }); }, says);
    await p.locator('.setup .link-row').first().click(); await wait(500);
    if (says === 'full' || says === 'none') { await S(() => document.documentElement.requestFullscreen()); await poll(() => S(() => !!document.fullscreenElement)); }
    const b = p.locator('.sheet-body > button', { hasText: 'Keep these rules' }); await b.scrollIntoViewIfNeeded(); await (touch ? b.tap() : b.click()); await p.waitForSelector(NAME);
  };
  const at = (s) => S((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { top: Math.round(r.top), bottom: Math.round(r.bottom), seen: !!hit && e.contains(hit) }; }, s);
  const clear = (r, low = edge) => !!r && r.seen && r.top >= 0 && r.bottom <= low, slidBy = () => S(() => document.querySelector('.sheet').style.translate);
  const kept = () => S(() => window.singularity.settings.value.presets.map((x) => x.name).join());

  if (!touch) {
    await begin('none'); await wait(1300);
    ok('with a mouse nothing slides', !(await slidBy()), await slidBy());
    await p.keyboard.type('Friday'); await p.keyboard.press('Enter'); ok('typed and kept', !!(await poll(async () => (await kept()) === 'Friday')), await kept());
    return;
  }
  for (const [says, what] of [['tab', 'in a tab'], ['full', 'in full screen'], ['none', 'in full screen, nobody saying'], ['app', 'in the app, if it says so'], ['quiet', 'in the app, nobody saying'], ['short', 'the page made shorter']]) {
    await begin(says);
    const before = await at(NAME);
    if (says !== 'short') ok(`${what}: it would be covered`, before.bottom > edge, JSON.stringify(before));
    if (says === 'short') await p.setViewportSize({ width, height: edge }); else if (says !== 'none' && says !== 'quiet') await S((px) => window.kb.set(px), covers);
    const up = await poll(async () => { const f = await at(NAME), b = await at(KEEP); return clear(f) && clear(b) ? { f, b } : null; });
    ok(`${what}: the name and its button clear above the keyboard`, !!up, JSON.stringify({ edge, name: await at(NAME), button: await at(KEEP), by: await slidBy() }));
    await shot(says);
    await p.keyboard.type('Friday'); await wait(300);
    ok(`${what}: still there once typed in`, clear(await at(NAME)) && (await S((s) => document.querySelector(s).value, NAME)) === 'Friday', JSON.stringify(await at(NAME)));
    if (says === 'tab' || says === 'app') { await S(() => window.kb.set(0)); ok(`${what}: the keyboard away, the sheet back`, !!(await poll(async () => !(await slidBy()))), await slidBy()); await S((px) => window.kb.set(px), covers); await wait(500); }
    await p.locator(KEEP).tap();
    ok(`${what}: kept, and the sheet back`, !!(await poll(async () => (await kept()) === 'Friday' && !(await slidBy()))), JSON.stringify([await kept(), await slidBy()]));
  }
  // Chrome 134 makes a full-screen page 72 px shorter as a finger lands, before its click comes.
  const c = await p.context().newCDPSession(p), finger = (type, xy) => c.send('Input.dispatchTouchEvent', { type, touchPoints: xy ? [xy] : [] });
  for (const [what, beside, keeps] of [['a finger on Keep, and the page shorter before it lifts', 0, true], ['a finger beside it, and the same', 40, false]]) {
    await begin('app'); await S((px) => window.kb.set(px), covers); await poll(async () => clear(await at(KEEP))); await wait(700);
    const xy = await S((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; }, KEEP); xy.y += beside;
    await finger('touchStart', xy); await p.setViewportSize({ width, height: height - 72 }); await wait(90); await finger('touchEnd'); await wait(900);
    ok(`${what}: ${keeps ? 'kept' : 'nothing kept'}`, !!(await kept()) === keeps, await kept());
  }
  await p.setViewportSize({ width, height });
};
