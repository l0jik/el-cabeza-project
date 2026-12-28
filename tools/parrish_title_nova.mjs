/* "Cabeza Nova" for the Parrish world's title, in the user's own lettering
   (assets/parrish/title-nova-mask.webp; themes/parrish.js shows it where a
   game's rules or pieces aren't the standard ones, themes/presets.js
   gameTitle).

   Their artwork says "el cabeza" (title-mask.webp, its outline traced
   exactly; locked: "change the presentation, not the lettering"). So
   "cabeza" here is that, cut out and otherwise untouched, and so is the
   last "a" of "nova", a touch larger and turned so it isn't its twin. Only
   the n, the o and the v are drawn, to match: the weight of the brush, its
   swell and taper, the lean, the first a's kick at the n's foot. Shown to
   the user beside their own, and asked whether to use it or to letter it
   themselves: "Yes", to using it.

   Only the alpha matters (it's a mask).
     node tools/parrish_title_nova.mjs [where to write it] */
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const ROOT = new URL("..", import.meta.url).pathname;
const OUT = process.argv[2] || `${ROOT}assets/parrish/title-nova-mask.webp`;
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const page = await browser.newPage();
const { url, width } = await page.evaluate(async (src) => {
  const H = 678, CUT = 545;                        // theirs: 2136 x 678; "cabeza" from CUT on
  const img = new Image(); img.src = src; await img.decode();
  const canvas = (w) => { const c = document.createElement("canvas"); c.width = w; c.height = H; return [c, c.getContext("2d", { willReadFrequently: true })]; };
  const [all, ag] = canvas(img.width); ag.drawImage(img, 0, 0);
  const W = img.width - CUT, NX = W + 95;          // where "nova" begins
  const [full, g] = canvas(NX + 1260);
  g.drawImage(all, CUT, 0, W, H, 0, 0, W, H);
  g.clearRect(0, 0, 22, 170);                      // (the end of the l before it)

  // The new strokes: [x, y, radius] along each, through a smooth curve (Catmull-Rom), its edge a little uneven.
  const along = (P, t, k) => { const n = P.length - 1, i = Math.min(n - 1, Math.floor(t * n)), f = t * n - i, q = (j) => P[Math.max(0, Math.min(n, j))][k]; const a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2); return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); };
  const [strokes, sg] = canvas(1000); sg.fillStyle = "#fff";
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const stroke = (P) => { const w1 = rnd() * 6, w2 = rnd() * 6; for (let i = 0; i <= 600; i++) { const t = i / 600, r = along(P, t, 2) * (1 + 0.045 * Math.sin(t * 13 + w1) + 0.03 * Math.sin(t * 29 + w2)); sg.beginPath(); sg.arc(along(P, t, 0), along(P, t, 1), r, 0, 7); sg.fill(); } };
  // n: a short stem tapering as the b's does; an arch, and a leg with the first a's kick.
  stroke([[42, 262, 30], [40, 300, 33], [46, 360, 27], [58, 418, 15]]);
  stroke([[58, 362, 16], [84, 316, 23], [128, 284, 30], [172, 290, 33], [194, 336, 30], [212, 390, 28], [248, 404, 22], [282, 392, 18]]);
  // o: one turn of the brush, leaning as the e does.
  stroke([[440, 286, 22], [396, 280, 26], [350, 318, 30], [328, 376, 32], [358, 424, 28], [418, 408, 24], [464, 356, 26], [470, 304, 27], [436, 280, 23]]);
  // v: down; up, with a little flick over.
  stroke([[538, 284, 25], [566, 314, 31], [584, 368, 28], [604, 420, 18]]);
  stroke([[604, 420, 17], [632, 370, 22], [660, 314, 26], [698, 274, 26], [732, 274, 20]]);
  // (Their edges eased together, as wet paint's are.)
  const [eased, eg] = canvas(1000); eg.filter = "blur(5px)"; eg.drawImage(strokes, 0, 0); eg.filter = "none";
  { const d = eg.getImageData(0, 0, 1000, H); for (let i = 3; i < d.data.length; i += 4) { d.data[i] = Math.max(0, Math.min(255, (d.data[i] - 112) * 8)); d.data[i - 1] = d.data[i - 2] = d.data[i - 3] = 255; } eg.putImageData(d, 0, 0); }
  g.drawImage(eased, NX, 0);
  // a: theirs, the last of "cabeza".
  const AX = 1742, AY = 212, AH = 216, AW = img.width - AX;
  g.save(); g.translate(NX + 748, AY + AH / 2); g.rotate(-0.035); g.scale(1.03, 1.05); g.drawImage(all, AX, AY, AW, AH, 0, -AH / 2, AW, AH); g.restore();

  // White all through (the alpha's the lettering), and trimmed at its right.
  const d = g.getImageData(0, 0, full.width, H); let end = 0;
  for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; if (d.data[i + 3] > 20) end = Math.max(end, (i / 4) % full.width); }
  g.putImageData(d, 0, 0);
  const [out, og] = canvas(end + 24); og.drawImage(full, 0, 0);
  return { url: out.toDataURL("image/webp", 0.92), width: out.width };
}, `data:image/webp;base64,${readFileSync(`${ROOT}assets/parrish/title-mask.webp`).toString("base64")}`);
writeFileSync(OUT, Buffer.from(url.split(",")[1], "base64"));
await browser.close();
console.log(`${OUT}: ${width} x 678, ${(width / 678).toFixed(4)} to 1 (themes/parrish.js NOVA_WIDTH)`);
