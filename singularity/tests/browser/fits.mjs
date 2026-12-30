/** The first panel, in every world and at every kind of size: nothing in it runs past its edge. WORLDS=cromo,luna for some of them; TEXT=1.3 as on a phone set to larger text. */
import { enlarge } from './larger.mjs';
export default async ({ p, shot, S, wait, ok }) => {
  const sizes = [[1440, 900], [720, 577], [1024, 700], [700, 900], [844, 390], [360, 780]], was = p.viewportSize(), url = p.url();
  const worlds = process.env.WORLDS?.split(',') ?? 'den ciudad noir lluvia luna tienda monolith futuris cromo orinoco watermark plano swiss corporate mono typography destijl brutalist neobrutalist fusion'.split(' ');
  for (const id of worlds) {
    await p.goto(url.replace(/world=\w+/, `world=${id}`)); await p.waitForFunction((w) => { const s = window.singularity?.session; return s?.world.value?.id === w && !s.loading.value; }, id, { timeout: 40000 }); await p.waitForSelector('.setup');
    await S(async () => { const { session: s } = window.singularity; s.playNova({ ...window.singularity.settings.value.options, rows: 14, cols: 13 }); await document.fonts.ready; });
    if (process.env.TEXT) await enlarge(S, Number(process.env.TEXT));
    const bad = [];
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height }); await wait(300);
      const over = await S(() => {
        const e = document.querySelector('.setup'), edge = e.getBoundingClientRect(), g = document.createRange();
        return [...e.querySelectorAll('.wordmark > span, .segmented button, .links b, .btn')].filter((x) => { g.selectNodeContents(x); const q = g.getBoundingClientRect(); return q.width && (q.right > edge.right - 8 || (x.matches('button') && q.right > x.getBoundingClientRect().right + 1)); }).map((x) => x.textContent).concat(e.scrollWidth > e.clientWidth ? ['the panel'] : []);
      });
      if (over.length) bad.push(`${width}x${height}: ${over}`);
      if (width === 720 || height === 390) await shot(`${id}-${width}`);
    }
    ok(`${id} fits`, !bad.length, bad.join('; '));
  }
  await p.setViewportSize(was);
};
