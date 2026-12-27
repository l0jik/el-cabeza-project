/* At rest: for a test that presses, drags or measures something once it's
   stopped moving. Two readings that agree don't say so on a busy machine,
   which draws one to three frames a second: a glide is drawn where it began
   for its first frames, and two readings can fall between one frame and the
   next. (Tests were caught out by it in four places, each of them fine on a
   quick machine: docs/memory/11-fragile-areas.md.) So ask as well that
   nothing's still gliding, and that frames were drawn between the readings.
   Where what's wanted is known (a card back where it was), wait for that
   instead: it says more than being at rest does. */

// Two frames drawn (or n); three seconds at the most, should the page not be drawing.
export const frames = (page, n = 2) => page.evaluate((n) => new Promise((done) => {
  setTimeout(done, 3000);
  const next = () => { if (n-- > 0) requestAnimationFrame(next); else done(); };
  next();
}), n);

// Is it, or anything it's on, on its way to another place or size? (A fade isn't; nor is what goes round for ever.)
export const gliding = (page, selector) => page.evaluate((selector) => {
  const e = document.querySelector(selector);
  if (!e) return false;
  const MOVES = ["left", "right", "top", "bottom", "width", "height", "maxHeight", "fontSize", "transform", "translate", "scale", "rotate"];
  return document.getAnimations().some((a) => {
    const f = a.effect, on = f && f.target;
    return !!on && on.contains(e) && a.playState === "running" && Number.isFinite(f.getComputedTiming().endTime) && f.getKeyframes().some((k) => MOVES.some((m) => m in k));
  });
}, selector);

/* Read again and again till it says what's wanted, twice running and the
   same both times (so not on its way past it); the last reading, wanted or
   not, after `ms`. */
export async function reads(page, read, good, ms = 8000) {
  const end = Date.now() + ms;
  let was = null;
  for (;;) {
    const now = await read(), said = JSON.stringify(now);
    if ((good(now) && said === was) || Date.now() > end) return now;
    was = said;
    await page.waitForTimeout(120);
    await frames(page);
  }
}
