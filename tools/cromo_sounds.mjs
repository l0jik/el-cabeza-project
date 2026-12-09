/* Cromo's pieces, in real steel, cut from real recordings (user: "Piece
   sounds need to be redone. ... the sounds we currently have just sound too
   artificial. ... They sound too, I don't know, 8-bit"; themes/cromo-sounds.js
   has the layout this writes and the game reads, and the weight rules).

   Five CC0 recordings from freesound.org, in assets/cromo/src/ (its
   CREDITS.md says whose each is), into two files in assets/cromo/:

     cromo-hits.mp3     one hit a second (HIT_SLOT): five clunks (an iron
                        dumbbell dropped), five ticks (a small hammer's
                        gentle taps on metal), three heavy steel strikes and
                        a big one; each from just before its attack, its
                        tail faded, all to one peak
     cromo-slides.mp3   a long, even metal scrape and a metal rail scraped,
                        each made a seamless loop (its last XFADE seconds
                        crossfaded, equal power, into the XFADE before the
                        loop's start; SLIDES)

   Nothing synthesized: cuts, fades, a high-pass under the rumble, and
   levels. 48 kHz, mono. The Monolith's tool (tools/monolith_sounds.mjs) is
   where the helpers come from.

     npm run build && node tools/cromo_sounds.mjs \
       && FFMPEG=ffmpeg python3 -I tools/opus_twins.py && npm run build */
import { spawnSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { HIT_SLOT, HIT_COUNT, SLIDES, SLIDES_LENGTH, XFADE } from "../themes/cromo-sounds.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "assets", "cromo", "src");
const OUT = path.join(ROOT, "assets", "cromo");
const FFMPEG = process.env.FFMPEG || "ffmpeg";
const SR = 48000;

const FILES = {
  dumbbell: "dumbbell-drops-j1987-829195.mp3",
  taps: "small-metal-hammer-taps-kyles-450874.mp3",
  steel: "heavy-metal-impacts-nox-sound-569555.mp3",
  scrape: "metal-scrape-deerlord-534851.mp3",
  rail: "metal-rail-scrape-pol-385939.mp3",
};

// A recording decoded at SR: its channels (a mono one given as one).
const cache = {};
function load(key, channels = 1) {
  const id = `${key}:${channels}`;
  if (cache[id]) return cache[id];
  const r = spawnSync(FFMPEG, ["-v", "error", "-i", path.join(SRC, FILES[key]), "-ac", String(channels), "-ar", String(SR), "-f", "f32le", "-"], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`can't decode ${FILES[key]}: ${r.stderr}`);
  const all = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.byteLength / 4);
  const n = all.length / channels;
  const out = Array.from({ length: channels }, (_, c) => { const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = all[i * channels + c]; return x; });
  cache[id] = out;
  return out;
}
const S = (t) => Math.round(t * SR);
const cut = (chs, a, b) => chs.map((x) => x.slice(Math.max(0, S(a)), Math.min(x.length, S(b))));
const peakOf = (chs) => chs.reduce((m, x) => x.reduce((q, v) => Math.max(q, Math.abs(v)), m), 0);
function gain(chs, g) { chs.forEach((x) => { for (let i = 0; i < x.length; i++) x[i] *= g; }); return chs; }
const normalize = (chs, to) => gain(chs, to / Math.max(1e-9, peakOf(chs)));
// Fades: in over `a` seconds (a straight ramp), out over the last `b` (a
// cosine, so a tail dies away rather than stopping).
function fades(chs, a, b) {
  chs.forEach((x) => {
    const na = S(a), nb = Math.min(x.length, S(b));
    for (let i = 0; i < na && i < x.length; i++) x[i] *= i / na;
    for (let i = 0; i < nb; i++) x[x.length - nb + i] *= 0.5 + 0.5 * Math.cos((Math.PI * i) / nb);
  });
  return chs;
}
// A second-order high-pass (Butterworth, the RBJ cookbook's), run forward.
function highpass(chs, f) {
  const w = (2 * Math.PI * f) / SR, cs = Math.cos(w), al = Math.sin(w) / Math.SQRT2;
  const b0 = (1 + cs) / 2, b1 = -(1 + cs), b2 = (1 + cs) / 2, a0 = 1 + al, a1 = -2 * cs, a2 = 1 - al;
  chs.forEach((x) => {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
      const y = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = y; x[i] = y;
    }
  });
  return chs;
}
// The attack of the hit near `t`: the first sample above 5% of the
// window's peak, a few milliseconds before it.
// (pre: how far before t to look; a drop that touched down a moment
// before it struck is cut from the strike, not the touch.)
function attackNear(chs, t, pre = 0.06) {
  const x = chs[0], a = Math.max(0, S(t - pre)), b = Math.min(x.length, S(t + 0.12));
  let pk = 0;
  for (let i = a; i < b; i++) pk = Math.max(pk, Math.abs(x[i]));
  for (let i = a; i < b; i++) if (Math.abs(x[i]) > pk * 0.05) return Math.max(0, i - S(0.003)) / SR;
  return t;
}
// A loop's last X crossfaded (equal power) into the X before its start.
function bakeLoop(chs, start, end, X) {
  const A = S(start), B = S(end), N = S(X);
  chs.forEach((x) => {
    const y = Float32Array.from(x);
    for (let i = 0; i < N; i++) { const k = (i / N) * (Math.PI / 2); y[B - N + i] = Math.cos(k) * x[B - N + i] + Math.sin(k) * x[A - N + i]; }
    x.set(y);
  });
  return chs;
}
function place(into, chs, at) {
  into.forEach((x, c) => x.set(chs[Math.min(c, chs.length - 1)].subarray(0, Math.max(0, Math.min(chs[0].length, x.length - S(at)))), S(at)));
}

/* ---------------------------------------------------------------- hits */
// [recording, near-attack second, length, tail fade, high-pass Hz, { pre: look-back, limit }]
const HIT_CUTS = [
  // The clunks: the dumbbell's drops that land once (measured: the rest
  // bounce, rattle or flam within 0.15 s). Two are cut before the bounce
  // that follows them a tenth of a second on, by when they've fallen
  // 25 dB; three from their strike, not the touch or the rattle before it.
  // One strikes with a spike half a millisecond long, 7 dB over the rest
  // of it: limited, so it's as loud as the others (measured: 6 dB under
  // them, brought to one peak).
  ["dumbbell", 0.21, 0.7, 0.3, 30], ["dumbbell", 5.245, 0.1, 0.045, 30, { limit: true }], ["dumbbell", 9.318, 0.7, 0.3, 30, { pre: 0.008 }],
  ["dumbbell", 11.842, 0.7, 0.3, 30, { pre: 0.006 }], ["dumbbell", 13.95, 0.1, 0.045, 30, { pre: 0.008 }],
  // The ticks: the hammer's taps come a fifth of a second apart; each cut
  // before the next.
  ["taps", 0.25, 0.18, 0.06, 250], ["taps", 0.45, 0.18, 0.06, 250], ["taps", 1.07, 0.18, 0.06, 250],
  ["taps", 1.9, 0.18, 0.06, 250], ["taps", 2.29, 0.18, 0.06, 250],
  // The heavy steel, and the big one (the longest ring of them, for a crush).
  ["steel", 3.15, 0.9, 0.4, 25], ["steel", 6.1, 0.9, 0.4, 25], ["steel", 8.6, 0.9, 0.4, 25],
  ["steel", 23.51, 0.95, 0.45, 25],
];
if (HIT_CUTS.length !== HIT_COUNT) throw new Error(`${HIT_CUTS.length} cuts for ${HIT_COUNT} slots`);
const hits = [new Float32Array(S(HIT_COUNT * HIT_SLOT))];
// All to one loudness, its first 60 ms (one sharp spike, not the hit, set
// the level when they were brought to one peak: a clunk 10 dB under the
// rest), none over -1 dBFS.
function toLoudness(chs, rmsDb, cap = 0.89, limit = false) {
  const x = chs[0], n = Math.min(x.length, S(0.06));
  // (Limited, then brought up again, a few times: the limiting takes a
  // little of the body after the spike with it.)
  for (let k = 0; k < (limit ? 4 : 1); k++) {
    let e = 0;
    for (let i = 0; i < n; i++) e += x[i] * x[i];
    gain(chs, Math.pow(10, rmsDb / 20) / Math.max(1e-9, Math.sqrt(e / Math.max(1, n))));
    if (limit) limiter(chs, cap);
  }
  const p = peakOf(chs);
  return p > cap ? gain(chs, cap / p) : chs;
}
// A peak limiter: each sample over the cap brought down to it, the gain
// eased in half a millisecond either side of it and back up over 3 ms.
function limiter(chs, cap) {
  const x = chs[0], N = x.length, h = S(0.0005), up = 1 - Math.exp(-1 / S(0.003));
  const need = new Float32Array(N);
  for (let i = 0; i < N; i++) need[i] = Math.min(1, cap / Math.max(1e-9, Math.max(...chs.map((c) => Math.abs(c[i])))));
  let g = 1;
  for (let i = 0; i < N; i++) {
    let m = 1;
    for (let j = Math.max(0, i - h); j <= Math.min(N - 1, i + h); j++) m = Math.min(m, need[j]);
    g = m < g ? m : g + (1 - g) * up;
    chs.forEach((c) => { c[i] *= g; });
  }
  return chs;
}
HIT_CUTS.forEach(([key, near, len, tail, hp, opt = {}], slot) => {
  const src = load(key, 1);
  const at = attackNear(src, near, opt.pre);
  const h = toLoudness(fades(highpass(cut(src, at, at + len), hp), 0.0015, tail), -14, 0.89, opt.limit);
  place(hits, h, slot * HIT_SLOT);
});

/* -------------------------------------------------------------- slides */
const slides = [new Float32Array(S(SLIDES_LENGTH))];
{
  // The long, even scrape, from its steadiest stretch (15 s in).
  const g = highpass(cut(load("scrape", 1), 15, 15 + SLIDES.glide.len), 60);
  bakeLoop(g, SLIDES.glide.loop[0] - SLIDES.glide.at, SLIDES.glide.loop[1] - SLIDES.glide.at, XFADE);
  place(slides, normalize(fades(g, 0.02, 0.2), 0.5), SLIDES.glide.at);
  // The rail, scraped evenly through.
  const r = highpass(cut(load("rail", 1), 0.3, 0.3 + SLIDES.grind.len), 40);
  bakeLoop(r, SLIDES.grind.loop[0] - SLIDES.grind.at, SLIDES.grind.loop[1] - SLIDES.grind.at, XFADE);
  place(slides, normalize(fades(r, 0.02, 0.2), 0.5), SLIDES.grind.at);
}

/* -------------------------------------------------------------- write */
function wav(chs) {
  const n = chs[0].length, c = chs.length, data = Buffer.alloc(n * c * 4);
  for (let i = 0; i < n; i++) for (let ch = 0; ch < c; ch++) data.writeFloatLE(chs[ch][i], (i * c + ch) * 4);
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVE", 8); h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(c, 22); h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * c * 4, 28); h.writeUInt16LE(c * 4, 32); h.writeUInt16LE(32, 34); h.write("data", 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cromo-"));
let bad = 0;
for (const [name, chs, kbps] of [["cromo-hits", hits, "128k"], ["cromo-slides", slides, "112k"]]) {
  const p = peakOf(chs);
  console.log(`${name}.mp3: ${(chs[0].length / SR).toFixed(2)} s, mono, peak ${(20 * Math.log10(p)).toFixed(1)} dBFS`);
  if (p >= 0.98) { console.error(`  too hot (peak ${p.toFixed(3)})`); bad++; continue; }
  const w = path.join(tmp, `${name}.wav`);
  fs.writeFileSync(w, wav(chs));
  const r = spawnSync(FFMPEG, ["-y", "-v", "error", "-i", w, "-c:a", "libmp3lame", "-b:a", kbps, "-ar", String(SR), "-map_metadata", "-1", path.join(OUT, `${name}.mp3`)], { stdio: "inherit" });
  if (r.status !== 0) { console.error(`  ffmpeg failed for ${name}`); bad++; }
}
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
