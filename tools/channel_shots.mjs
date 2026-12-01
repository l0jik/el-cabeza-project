/* The pictures of the other realities (themes/realities.js WORLDS): the
   den's television shows one per channel after the story, and the
   realities menu shows them too. Each world's page, opened in a browser
   at 4:3, given a few seconds to come up, and photographed; written to
   assets/den/channels/<id>.png, then made small JPEGs by
   tools/channel_shots.py (build/build.js puts them beside Nova and the
   den's page as el-cabeza-channel-<id>.jpg).

     npm run build && node tools/channel_shots.mjs && python3 tools/channel_shots.py */
import { chromium } from "playwright";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = (f) => "file://" + path.join(ROOT, "dist", f);
const LAB = ["swiss", "monolith", "destijl", "brutalist", "newTypography", "corporateSwiss", "neoBrutalist", "minimalMono", "ultimateFusion"];
const SHOTS = [
  ["den", dist("el-cabeza-standard.html"), 6500],
  ["futuris", dist("el-cabeza-futuris.html"), 6500],
  // (The store with its box opened, the demo table, El Cabeza on its sign
  // at the top and Big Glutts' flyer set into its foot: bigGlutts below.)
  ["store", dist("el-cabeza-tienda.html"), 7000, { click: '[data-testid="tienda-open-box"]', after: 5000, hideUi: true, frame: bigGlutts }],
  ["lluvia", dist("el-cabeza-lluvia.html"), 9000],
  ["cromo", dist("el-cabeza-cromo.html"), 6500],
  ["plano", dist("el-cabeza-plano.html"), 7000],
  // (Luna low over the board, so the Earth is in the picture: the view a player tilts down to.)
  ["luna", dist("el-cabeza-luna.html?quality=high"), 9000, { cam: { theta: 0.35, phi: 1.36, radius: 14.5, snap: true } }],
  ["noir", dist("el-cabeza-noir.html?quality=high"), 9000],
  // (The City at Golden Hour, the warm one of its five times of day.)
  ["ciudad", dist("el-cabeza-ciudad.html?quality=high&time=golden"), 10000],
  ["parrish-orinoco", dist("el-cabeza-parrish.html?look=orinoco"), 9000],
  ["parrish-watermark", dist("el-cabeza-parrish.html?look=watermark"), 9000],
  // (The Monolith low over the board, the stones over it and the moon low
  // in the dusk: the view a player tilts down to, as Luna's; from Light's
  // end, nearly square on, since the moon turns with the land and further
  // round it leaves the picture.)
  ...LAB.map((id) => [`lab-${id}`, dist(`el-cabeza-lab.html?theme=${id}${id === "monolith" ? "&quality=high" : ""}`), id === "monolith" ? 9000 : 6000,
    // (The Monolith's land builds its rock a few formations a frame:
    // the picture waits for the last of it.)
    ...(id === "monolith" ? [{ cam: { theta: 0.06, phi: 1.4, radius: 15, snap: true }, ready: () => { const t = window.__EC_TEST_THREE__ && window.__EC_TEST_THREE__(); const g = t && t.scene.getObjectByName("lab-monolith-land"); return !!(g && g.userData.ready); } }] : [])]),
];
/* The store's card, branded (user: "add some 'Big Glutts' store branding
   on this Theme Switcher card, to give it more of an instant, relatable
   feel to the shopping experience"), with El Cabeza on it as on every
   other card (user, of the card with Big Glutts across its top: "Big
   Glutts should be replaced with El Cabeza, like all other cards on the
   other realities page. The circled portion shown here, along with it's
   subtext / tagline can be fit into the image, as well, but having El
   Cabeza as the card masthead should be kept consistent in the other
   realities page."): the store's picture across the whole card, as the
   others are; at its top El Cabeza on the store's own masthead sign (its
   cream card and double rule, in Bodoni Moda: themes/tienda.js .ec-title);
   and Big Glutts, its name and its line, on a corner of its flyer
   (themes/tienda-overlay.js) set into the picture's foot, the four
   earth-tone stripes along it and its red sticker on it. The fonts beside
   the store's assets (assets/tienda/fonts) and the app's
   (assets/fonts/app), SIL Open Font License, so the picture needs nothing
   from the network. */
async function bigGlutts(browser, shot) {
  const b64 = (f) => fs.readFileSync(path.join(ROOT, f)).toString("base64");
  const stripes = "#6B3A1E 0 9px, transparent 9px 11px, #B4451F 11px 20px, transparent 20px 22px, #E07B22 22px 31px, transparent 31px 33px, #E9B23A 33px 42px";
  const html = `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: 'Caprasimo'; src: url(data:font/woff2;base64,${b64("assets/tienda/fonts/caprasimo-latin.woff2")}) format('woff2'); }
@font-face { font-family: 'Libre Franklin'; font-weight: 100 900; src: url(data:font/woff2;base64,${b64("assets/tienda/fonts/libre-franklin-latin.woff2")}) format('woff2'); }
@font-face { font-family: 'Bodoni Moda'; font-weight: 400 900; src: url(data:font/woff2;base64,${b64("assets/fonts/app/bodoni-moda-a8b587e5.woff2")}) format('woff2'); }
html, body { margin: 0; width: 960px; height: 720px; overflow: hidden; }
.card { position: relative; width: 960px; height: 720px; overflow: hidden; background: #2a1d14 url(data:image/png;base64,${shot.toString("base64")}) 50% 0 / cover no-repeat; }
.mast { position: absolute; left: 50%; top: 30px; transform: translateX(-50%); white-space: nowrap; padding: 4px 26px 0; font: 700 66px/1.12 'Bodoni Moda', Georgia, serif; letter-spacing: 0.05em; color: #2E2118; background: #efe5cc; border: 2px solid rgba(46,33,24,0.55); box-shadow: 0 0 0 8px #efe5cc, 0 0 0 10px rgba(46,33,24,0.35), 0 12px 28px rgba(20,12,6,0.4); }
.flyer { position: absolute; left: -10px; bottom: -14px; width: 452px; padding: 58px 0 30px 40px; box-sizing: border-box; transform: rotate(-2deg); transform-origin: 0 100%; background: #F2E6CC url(data:image/webp;base64,${b64("assets/tienda/flyer-paper.webp")}) center / cover; box-shadow: 0 10px 30px rgba(12,7,3,0.55), 0 0 0 1px rgba(46,33,24,0.25); }
.flyer::before { content: ""; position: absolute; left: 0; right: 0; top: 0; height: 42px; background: linear-gradient(180deg, ${stripes}); }
.logo b { display: block; font: 400 58px/0.95 'Caprasimo', serif; color: #6B3A1E; letter-spacing: 0.01em; text-shadow: 3px 3px 0 #E9B23A; }
.logo span { display: block; margin-top: 10px; font: 800 16px/1 'Libre Franklin', sans-serif; letter-spacing: 0.16em; text-transform: uppercase; color: #B4451F; }
.when { position: absolute; right: -22px; top: -30px; padding: 8px 15px 10px; text-align: center; background: #C8281E; color: #FFF6E4; transform: rotate(6deg); box-shadow: 4px 4px 0 #17110c; }
.when b { display: block; font: italic 900 25px/1 'Libre Franklin', sans-serif; letter-spacing: 0.02em; text-transform: uppercase; }
.when span { display: block; margin-top: 5px; font: 700 15px/1.15 'Libre Franklin', sans-serif; }
</style><div class="card"><div class="mast">EL CABEZA</div>
<div class="flyer"><div class="logo"><b>Big Glutts</b><span>Your savings headquarters</span></div>
<div class="when"><b>Free demo!</b><span>Games &amp; Hobby · Aisle 9</span></div></div></div>`;
  const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  const png = await page.screenshot();
  await page.close();
  return png;
}
// The page's own buttons and the dock, out of a picture of the place.
const HIDE_UI = "button, [data-dock-piece], [data-testid='dock-panel'], .ec-title, [data-masthead] { visibility: hidden !important; }";

const only = process.argv[2] ? process.argv[2].split(",") : null;
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--allow-file-access-from-files", "--use-gl=angle", "--ignore-gpu-blocklist"] });
for (const [id, url, wait, prep] of SHOTS) {
  if (only && !only.includes(id)) continue;
  const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
  if (prep && prep.cam) await page.addInitScript(() => { window.__EC_TEST_HOOKS__ = true; });
  await page.goto(url);
  await page.waitForTimeout(wait);
  if (prep && prep.ready) await page.waitForFunction(prep.ready, null, { timeout: 180000 }).catch(() => console.log("not ready, shot anyway:", id));
  if (prep && prep.cam) { await page.evaluate((c) => window.__EC_TEST_CAM__ && window.__EC_TEST_CAM__(c), prep.cam); await page.waitForTimeout(2500); }
  if (prep && prep.click) { await page.locator(prep.click).click(); await page.waitForTimeout(prep.after || 3000); }
  if (prep && prep.hideUi) { await page.addStyleTag({ content: HIDE_UI }); await page.waitForTimeout(600); }
  const shot = await page.screenshot();
  fs.writeFileSync(path.join(ROOT, "assets", "den", "channels", `${id}.png`), prep && prep.frame ? await prep.frame(browser, shot) : shot);
  await page.close();
  console.log("shot", id);
}
await browser.close();
