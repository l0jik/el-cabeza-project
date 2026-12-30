/** A phone set to larger text (TEXT, 1.3 unless said): the name, the bar and every sheet still fit across. */
import { enlarge } from './larger.mjs';
export default async ({ p, shot, S, wait, ok }) => {
  const was = p.viewportSize(), k = Number(process.env.TEXT ?? 1.3);
  await S(() => { const { session: s, settings } = window.singularity; s.playNova({ ...settings.value.options, rows: 14, cols: 13, slide: true, shoving: true, cantileverPivot: true, blackHoleSquares: true }); });
  await enlarge(S, k);
  const over = (root) => S((root) => {
    const e = document.querySelector(root), g = document.createRange(), box = e.getBoundingClientRect(), out = [];
    for (const x of [e, ...e.querySelectorAll('*')]) {
      const st = getComputedStyle(x); if (st.display === 'none' || !x.getClientRects().length || x.closest('svg, .chips, .sr')) continue;
      const says = [...x.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
      // Rows reach a little past their section on purpose.
      if (x.scrollWidth > x.clientWidth + (says ? 1 : 10) && x.clientWidth && st.display !== 'inline' && st.textOverflow !== 'ellipsis') out.push(`${x.className || x.tagName}: ${x.textContent.slice(0, 24)} (${x.scrollWidth}>${x.clientWidth})`);
      if (x.matches('button, .link-row') && [...x.querySelectorAll('b, small')].some((y) => { const q = y.getBoundingClientRect(), r = x.getBoundingClientRect(); return q.height && (q.bottom > r.bottom + 1 || q.top < r.top - 1); })) out.push(`out of its frame: ${x.textContent.slice(0, 24)}`);
      if (says) { g.selectNodeContents(x); const q = g.getBoundingClientRect(); if (st.textOverflow !== 'ellipsis' && (q.right > Math.min(innerWidth, box.right) + 1)) out.push(`past the edge: ${x.textContent.slice(0, 24)}`); }
    }
    return [...new Set(out)].slice(0, 8);
  }, root);
  const sheets = [['game', 'This game'], ['menu', 'Menu'], ['custom', 'Rules and pieces'], ['settings', 'Settings'], ['worlds', 'World'], ['rules', 'How to play'], ['moves', 'Moves']];
  for (const [width, height] of [[756, 605], [412, 780], [360, 700]]) {
    await p.setViewportSize({ width, height }); await S(() => window.singularity.session.newGame()); await wait(700);
    let bad = await over('.setup'); await shot(`setup-${width}`); ok(`${width}: the first panel`, !bad.length, bad.join('; '));
    await S(() => window.singularity.session.begin()); await wait(1500);
    const head = await S(() => { const g = document.createRange(); g.selectNodeContents(document.querySelector('.head .wordmark')); return [Math.round(g.getBoundingClientRect().right), Math.round(document.querySelector('.corner-buttons').getBoundingClientRect().left)]; });
    await shot(`play-${width}`); ok(`${width}: the name stays clear of the buttons`, head[0] <= head[1], head.join(' '));
    bad = await over('.bar').catch(() => []); ok(`${width}: the bar`, !bad.length, bad.join('; '));
    for (const [name] of sheets) {
      await S(async (name) => { (await import('/src/ui/app-context.ts')).sheet.value = name; }, name); await wait(400);
      if (!(await p.locator('.sheet').count())) { ok(`${width}: ${name} opens`, false); continue; }
      bad = await over('.sheet'); await shot(`${name}-${width}`); ok(`${width}: ${name}`, !bad.length, bad.join('; '));
    }
    await S(async () => { (await import('/src/ui/app-context.ts')).sheet.value = null; }); await wait(300);
  }
  await p.setViewportSize(was);
};
