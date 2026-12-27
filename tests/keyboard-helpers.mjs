/* A keyboard over a field, for a test of a page that has one of its own (the
   store's, Futuris's: chassis/keyboard-room.js; e2e-keyboard.mjs has the
   rest): told of as the Android app tells it, over the lower 55% of the
   screen. Says whether the field (and a button that goes with it) then
   stands clear above it, there to be seen, and whether what it's on goes
   back once it's put away. (Each waited for: a busy machine can take a
   second to draw the slide's first frame, CI 52039425729, e2e-tienda.) */
import { reads } from "./at-rest.mjs";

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
  const clear = (r) => !!r && r.seen && r.top >= 0 && r.bottom <= top;
  const ok = (r) => clear(r.up) && (!button || clear(r.button));
  const before = await at(field), isBack = (r) => !!r && Math.abs(r.top - before.top) <= 1;
  await say(covers);
  const above = await reads(page, async () => ({ up: await at(field), button: button ? await at(button) : null }), ok);
  await say(0);
  const back = await reads(page, () => at(field), isBack);
  await f.blur();
  return { ok: ok(above), back: isBack(back), detail: JSON.stringify({ keyboard: top, before, ...above, back }) };
}
