/* A keyboard over a field, for a test of a page that has one of its own (the
   store's, Futuris's: chassis/keyboard-room.js; e2e-keyboard.mjs has the
   rest): told of as the Android app tells it, over the lower 55% of the
   screen. Says whether the field (and a button that goes with it) then
   stands clear above it, there to be seen, and whether what it's on goes
   back once it's put away. */
export async function clearOfKeyboard(page, field, button = null) {
  const f = page.locator(`[data-testid="${field}"]`);
  await f.scrollIntoViewIfNeeded();
  await f.focus();
  const say = (height) => page.evaluate((h) => window.dispatchEvent(new CustomEvent("el-cabeza:keyboard", { detail: { height: h } })), height);
  const vh = await page.evaluate(() => window.innerHeight), covers = Math.round(vh * 0.55), top = vh - covers;
  const at = (id) => page.evaluate((id) => {
    const e = document.querySelector(`[data-testid="${id}"]`);
    if (!e) return null;
    const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), seen: !!hit && e.contains(hit) };
  }, id);
  const before = await at(field);
  await say(covers);
  await page.waitForTimeout(700);
  const up = await at(field), upButton = button ? await at(button) : null;
  await say(0);
  await page.waitForTimeout(700);
  const back = await at(field);
  await f.blur();
  const clear = (r) => !!r && r.seen && r.top >= 0 && r.bottom <= top;
  return { ok: clear(up) && (!button || clear(upButton)), back: Math.abs(back.top - before.top) <= 1, detail: JSON.stringify({ keyboard: top, before, up, button: upButton, back }) };
}
