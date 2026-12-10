/* Cromo's sound: dense metal and stone, kept quiet.

   The pieces are recorded steel (user: "Piece sounds need to be redone
   ... the sounds we currently have just sound too artificial ... They
   sound too, I don't know, 8-bit"): five CC0 recordings from
   freesound.org (assets/cromo/src/CREDITS.md), cut by
   tools/cromo_sounds.mjs into two files beside the page, laid out in
   cromo-sounds.js. Nothing in a piece's sound is synthesized:
     - picked up, put back: a small hammer's tap on steel
     - a roll: nothing as the piece tips over its edge; its landing is its
       sound
     - a landing: an iron weight's clunk, lower for the face it comes
       down on and a little for the whole piece (landingRate), louder for
       its cubes; the hammer's tick in it, steel meeting steel; and under
       a big piece, heavy steel struck
     - a slide (the Cabeza, any slid block): a short scrape as the glide
       starts, a light piece's long and even, a heavy one's a rail's
       grind, lower as it's heavier, nothing struck at its end (cromo.js
       slidesGlide)
     - a crush: heavy steel struck and its clunk, slowed, the fragments
       ticking after
   All of it short (user: "I like the new sounds, but I want them to be
   more abbreviated"): a hit's ring damped after its strike, a hand laid
   on the metal (cromo-sounds.js landingDamp): a cube's landing gone in
   0.08 s, an Opa's in 0.2 (they were 0.15 and 0.8), a slide's scrape
   0.3 s of its 0.5 s glide, a crush 0.3 s (it was 1).
   Until the recordings are in (fetched as Cromo opens, decoded once
   there's a context), the pieces are silent rather than stand in with a
   synthesizer. The move that isn't allowed keeps its synthesized knock
   (user: "as far as the not allowed move sound, that's fine").

   The rest is synthesized, as before. A struck block: a few inharmonic
   partials (the modes of a plate, each with its own decay), a contact
   click and a short scrape, in a small, dry room (user, of the old
   landings: "too much like bells or chimes... metallic, but not so much
   reverb", and a bit quieter: ~0.1-0.3 s decays, a 0.6 s room). It's the
   win, power on and off, the dock's and the rules' cues, the menu's
   chord, and the far bowl.

   The game's ambience is almost nothing: a low room tone, two drone
   partials beating slowly, and now and then a single far-off bowl
   strike deep in the reverb. It fades in at Begin Game and out at the
   end of a game, like Futuris's, with the same wind-down contract the
   chassis expects (see beginFadeOut/resetWindDown). */

import { fetchSoundBytes, decodeBytes } from "../chassis/sound-files.js";
import { CROMO_FILES, HIT_COUNT, HITS, SLIDES, attackIn, endIn, landingRate, landingLevel, heavyShare, slideRate, HOLD, landingDamp, SLIDE_SHARE } from "./cromo-sounds.js";

export const hasAudio = true;

const MODES = {
  // Steel plate: many close, uneven partials, all damped fast (a clank,
  // not a ring), and a metallic scrape on the contact (the win, the
  // menus', the bowl).
  plate: { ratios: [1, 1.47, 2.09, 2.56, 3.39, 4.18, 5.43], decays: [0.2, 0.13, 0.1, 0.075, 0.055, 0.042, 0.032], amps: [1, 0.75, 0.62, 0.48, 0.36, 0.26, 0.18], click: 1, scrape: 0.62 },
  // A dry clack: denser, closer partials, heavily damped (the knock of a
  // move that isn't allowed; it was the Shungite board's, user: "as far as
  // the not allowed move sound, that's fine").
  clack: { ratios: [1, 2.31, 3.87, 6.12], decays: [0.22, 0.1, 0.065, 0.04], amps: [1, 0.5, 0.32, 0.18], click: 0.9, scrape: 0 },
};

// The recordings' bytes, fetched once for the page; each context decodes
// its own copy (decoding hands the bytes over, and a game opened again
// makes a new context).
let RECORDED = null;
const fetchRecorded = () => {
  if (!RECORDED) RECORDED = Promise.all([CROMO_FILES.hits, CROMO_FILES.slides].map((f) => fetchSoundBytes(f).catch(() => null)));
  return RECORDED;
};
// (Tests that set window.__EC_TEST_CROMO__ = [] see each piece sound asked
// for, with what it was played at.)
const note = (part, info) => {
  if (typeof window !== "undefined" && window.__EC_TEST_HOOKS__ && Array.isArray(window.__EC_TEST_CROMO__)) window.__EC_TEST_CROMO__.push({ part, ...info });
};
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const jitter = (amt) => 1 + (Math.random() * 2 - 1) * amt;

export function createAudio() {
  let ctx = null, master = null, sfx = null, amb = null, intro = null, wet = null, rev = null, noiseBuf = null;
  let muted = false, windingDown = false, ambRunning = false;
  let bowlTimer = null, menuVoice = null;
  let zoom = 0.5;
  // The player's volume (the dock's fader), after everything else.
  let volume = 1, vol = null;
  let droneLp = null, ambGain = null;
  const rec = { hits: null, slides: null, attacks: [], ends: [], decoding: null };
  fetchRecorded();

  function ensureGraph() {
    if (ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      if (ctx.state === "suspended") ctx.resume();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 1;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.2;
      vol = ctx.createGain(); vol.gain.value = volume;
      master.connect(comp).connect(vol).connect(ctx.destination);
      sfx = ctx.createGain(); sfx.gain.value = 0.7; sfx.connect(master); // (30% down, user)
      intro = ctx.createGain(); intro.gain.value = 0; intro.connect(master);
      amb = ctx.createGain(); amb.gain.value = 1; amb.connect(intro);
      // A small, dry room: 0.6 s of darker filtered noise, dying fast
      // (was 1.6 s and bright, which rang every hit out like a chime).
      rev = ctx.createConvolver();
      const len = Math.floor(ctx.sampleRate * 0.6), ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < len; i++) { lp = lp * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = lp * Math.pow(1 - i / len, 4.5); }
      }
      rev.buffer = ir;
      wet = ctx.createGain(); wet.gain.value = 0.12;
      rev.connect(wet).connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const nd = noiseBuf.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    } catch (e) {
      ctx = null;
    }
    decodeRecorded();
  }
  function decodeRecorded() {
    if (!ctx || rec.decoding) return;
    const c = ctx;
    rec.decoding = fetchRecorded()
      .then((list) => Promise.all(list.map((b) => (b ? decodeBytes(c, b.slice(0)).catch(() => null) : null))))
      .then(([hits, slides]) => {
        if (ctx !== c) return;
        rec.hits = hits; rec.slides = slides;
        if (hits) {
          const d = hits.getChannelData(0);
          rec.attacks = Array.from({ length: HIT_COUNT }, (_, i) => attackIn(d, hits.sampleRate, i));
          rec.ends = Array.from({ length: HIT_COUNT }, (_, i) => endIn(d, hits.sampleRate, i));
        }
        note("loaded", { hits: !!hits, slides: !!slides });
      });
  }

  function ensureStarted() {
    ensureGraph();
    if (ctx && ctx.state === "suspended") ctx.resume();
  }
  const now = () => ctx.currentTime + 0.005;

  // Send a node to the dry bus and the room.
  function out(node, dry, send, bus = sfx) {
    const g1 = ctx.createGain(); g1.gain.value = dry; node.connect(g1).connect(bus);
    const g2 = ctx.createGain(); g2.gain.value = send; node.connect(g2).connect(rev);
  }
  function noise(t0, dur) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf; s.loop = true;
    s.start(t0, Math.random() * 0.5); s.stop(t0 + dur);
    return s;
  }

  /* One struck block. f0 in Hz; level is the peak of the fundamental. */
  function strike(t0, f0, level, opts = {}) {
    const m = MODES[opts.mode] || MODES.plate;
    const sus = opts.sustain || 1;
    const sum = ctx.createGain(); sum.gain.value = 1;
    m.ratios.forEach((r, i) => {
      const f = f0 * r * (1 + (Math.random() - 0.5) * 0.004);
      if (f > 16000) return;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = f;
      const a = level * m.amps[i], d = m.decays[i] * sus;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(a, t0 + 0.0015);
      g.gain.exponentialRampToValueAtTime(0.00005, t0 + d * 4);
      o.connect(g).connect(sum);
      o.start(t0); o.stop(t0 + d * 4 + 0.05);
    });
    out(sum, 1, opts.send != null ? opts.send : 0.15, opts.bus);
    // The metal in it: a narrow band of noise up among the partials,
    // gone in a few hundredths of a second (a scrape, not a tone).
    if (m.scrape) {
      const sc = noise(t0, 0.06), sbp = ctx.createBiquadFilter(), sg = ctx.createGain();
      sbp.type = "bandpass"; sbp.frequency.value = Math.min(11000, f0 * 3.3); sbp.Q.value = 7;
      sg.gain.setValueAtTime(level * m.scrape * 2.2, t0);
      sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05 * sus + 0.01);
      sc.connect(sbp).connect(sg);
      out(sg, 1, 0.05, opts.bus);
    }
    // Contact click: a few ms of noise, band-passed high.
    const c = noise(t0, 0.012), bp = ctx.createBiquadFilter(), cg = ctx.createGain();
    bp.type = "bandpass"; bp.frequency.value = Math.min(9000, f0 * 5.5); bp.Q.value = 1.4;
    cg.gain.setValueAtTime(level * 0.9 * m.click, t0);
    cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.012);
    c.connect(bp).connect(cg);
    out(cg, 1, 0.06, opts.bus);
  }
  function airSlide(t0, dur, from, to, level) {
    const s = noise(t0, dur + 0.05), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    bp.type = "bandpass"; bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(from, t0); bp.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(level, t0 + dur * 0.35); g.gain.linearRampToValueAtTime(0, t0 + dur);
    s.connect(bp).connect(g); out(g, 1, 0.3);
  }

  /* A recording played: [at, at + len) of buf at `rate` (or its loop held
     `len` seconds, swelling in and out), `g` its level, into the dry bus
     and a little of it (`send`) into the room. `damp`: its ring dies
     away after the strike (HOLD seconds on) with that time constant, and
     it stops once it's 50 dB down (cromo-sounds.js landingDamp). */
  function sample({ buf, at = 0, len = 0.5, rate = 1, g = 0.3, delay = 0, filter, send = 0.08, loop, swell, damp }) {
    if (!buf || !ctx) return;
    const t0 = now() + delay;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    let dur = loop ? len : len / rate;
    if (damp && !loop) dur = Math.min(dur, HOLD + damp * 5.8);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t0);
    if (swell) {
      env.gain.linearRampToValueAtTime(g, t0 + dur * 0.25);
      env.gain.setValueAtTime(g, t0 + dur * 0.7);
      env.gain.linearRampToValueAtTime(0, t0 + dur);
    } else if (damp) {
      env.gain.linearRampToValueAtTime(g, t0 + 0.002);
      env.gain.setTargetAtTime(0, t0 + HOLD, damp);
    } else {
      env.gain.linearRampToValueAtTime(g, t0 + 0.002);
      env.gain.setValueAtTime(g, t0 + Math.max(0.002, dur - 0.03));
      env.gain.linearRampToValueAtTime(0, t0 + dur);
    }
    let last = src;
    if (filter) {
      const f = ctx.createBiquadFilter();
      f.type = filter.type || "lowpass"; f.frequency.value = filter.f;
      if (filter.q) f.Q.value = filter.q;
      last.connect(f); last = f;
    }
    last.connect(env);
    out(env, 1, send);
    if (loop) {
      src.loop = true; src.loopStart = loop[0]; src.loopEnd = loop[1];
      src.start(t0, loop[0] + Math.random() * (loop[1] - loop[0]) * 0.8);
    } else src.start(t0, at, len);
    src.stop(t0 + dur + 0.02);
  }
  // One of the hits, from its attack to where it has died away.
  function hit(slot, rate, g, extra = {}) {
    if (!rec.hits) return;
    const at = rec.attacks[slot] ?? slot;
    sample({ buf: rec.hits, at, len: Math.max(0.05, (rec.ends[slot] ?? slot + 0.95) - at), rate, g, ...extra });
  }

  /* ---- ambience ---- */
  function startAmbience() {
    if (ambRunning || !ctx) return;
    ambRunning = true;
    ambGain = ctx.createGain(); ambGain.gain.value = 0.8 + 0.3 * zoom; ambGain.connect(amb);
    // Room tone: noise, low-passed hard.
    const rn = ctx.createBufferSource(); rn.buffer = noiseBuf; rn.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 170;
    const rg = ctx.createGain(); rg.gain.value = 0.02;
    rn.connect(lp).connect(rg).connect(ambGain); rn.start();
    // Two drone partials a hair apart, beating slowly, and an octave.
    droneLp = ctx.createBiquadFilter(); droneLp.type = "lowpass"; droneLp.frequency.value = 240;
    const dg = ctx.createGain(); dg.gain.value = 0.012;
    [[55, 1], [55.35, 1], [110.2, 0.35]].forEach(([f, a]) => {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.frequency.value = f; og.gain.value = a;
      o.connect(og).connect(droneLp); o.start();
    });
    droneLp.connect(dg).connect(ambGain);
    scheduleBowl();
  }
  // A single far bowl, now and then, almost all reverb.
  function scheduleBowl() {
    clearTimeout(bowlTimer);
    bowlTimer = setTimeout(() => {
      if (!ctx || windingDown) return;
      const notes = [110, 123.5, 146.8, 164.8];
      strike(now(), notes[Math.floor(Math.random() * notes.length)], 0.02, { mode: "plate", sustain: 3, send: 1.2, bus: amb });
      scheduleBowl();
    }, 22000 + Math.random() * 26000);
  }

  function beginGameFadeIn() {
    ensureStarted();
    if (!ctx) return;
    startAmbience();
    const t0 = ctx.currentTime;
    master.gain.cancelScheduledValues(t0);
    master.gain.setValueAtTime(muted ? 0 : 1, t0);
    intro.gain.cancelScheduledValues(t0);
    intro.gain.setValueAtTime(0, t0);
    intro.gain.linearRampToValueAtTime(1, t0 + 3);
  }
  function setZoom(z) {
    zoom = z;
    if (ambGain && ctx) ambGain.gain.setTargetAtTime(0.8 + 0.3 * z, ctx.currentTime, 0.4);
  }
  function setTension(v) {
    if (droneLp && ctx) droneLp.frequency.setTargetAtTime(240 + 380 * v, ctx.currentTime, 1.2);
  }
  function setMuted(m) {
    muted = m;
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.08);
  }
  function setVolume(v) {
    volume = Math.max(0, Math.min(1, v));
    if (vol && ctx) vol.gain.setTargetAtTime(volume, ctx.currentTime, 0.05);
  }
  function beginFadeOut(seconds) {
    if (windingDown) return;
    windingDown = true;
    clearTimeout(bowlTimer);
    if (!master || !ctx) return;
    const t0 = ctx.currentTime;
    master.gain.cancelScheduledValues(t0);
    master.gain.setValueAtTime(master.gain.value, t0);
    master.gain.linearRampToValueAtTime(0, t0 + (seconds || 3));
  }
  /* Same three callers as Futuris's: true = straight back into play (an
     undone ending), "sfxOnly" = a fresh setup screen (UI sounds back,
     ambience silent until Begin Game), anything else = leave it. */
  function resetWindDown(restoreVolume) {
    if (!windingDown) return;
    windingDown = false;
    if (restoreVolume === true && ctx && ctx.state !== "running") { try { ctx.resume(); } catch (e) { /* closed */ } }
    if (master && ctx) {
      const t0 = ctx.currentTime;
      master.gain.cancelScheduledValues(t0);
      master.gain.setValueAtTime(master.gain.value, t0);
      if (restoreVolume === true) master.gain.linearRampToValueAtTime(muted ? 0 : 1, t0 + 0.6);
      else if (restoreVolume === "sfxOnly") {
        master.gain.setValueAtTime(muted ? 0 : 1, t0);
        intro.gain.cancelScheduledValues(t0);
        intro.gain.setValueAtTime(0, t0);
      }
    }
    if (ambRunning) scheduleBowl();
  }

  /* ---- cues ---- */
  // (Levels measured offline against the synthesized cues these replace,
  // loudness over an eighth of a second: each within a dB of the old one;
  // a slide 5 dB under a cube's landing. On a phone's speaker the old
  // crush, all below 100 Hz, was hardly there; this one is. Made short,
  // each brought back up to that loudness.)
  const massOf = (v) => Math.max(1, Math.min(8, v || 1));
  // Picked up: the small hammer's tap on steel; put back, the same, lower.
  function playSelect() {
    ensureGraph(); if (!ctx) return;
    hit(pick(HITS.tick), 1.04 * jitter(0.04), 0.37, { send: 0.05 });
    note("select", {});
  }
  function playDeselect() {
    ensureGraph(); if (!ctx) return;
    hit(pick(HITS.tick), 0.84 * jitter(0.04), 0.21, { send: 0.05 });
    note("deselect", {});
  }
  // Not allowed: two dry knocks, synthesized, as they were (user: "as far
  // as the not allowed move sound, that's fine").
  function playBlocked() {
    ensureGraph(); if (!ctx) return;
    const t = now();
    strike(t, 170, 0.05, { mode: "clack", send: 0.1 });
    strike(t + 0.09, 150, 0.04, { mode: "clack", send: 0.1 });
  }
  // A roll: nothing as the piece tips over its edge (a block going over
  // makes no sound till it lands); its landing is its sound.
  function playRollStart() { ensureGraph(); }
  // A landing: the clunk, lower for the face it comes down on and a little
  // the whole piece, louder for its cubes; the tick of steel on steel in
  // it; under a big piece, heavy steel struck.
  function playLanding(volumeUnits, contact) {
    ensureGraph(); if (!ctx) return;
    const u = massOf(volumeUnits), rate = landingRate(u, contact) * jitter(0.03);
    const level = landingLevel(u), heavy = heavyShare(u), damp = landingDamp(u, contact);
    // (Each 8% up from before they were damped: as loud as they were over
    // their first eighth of a second, measured offline.)
    hit(pick(HITS.clunk), rate, 0.54 * level, { send: 0.05, damp });
    hit(pick(HITS.tick), rate * 1.15, 0.216 * level, { send: 0.02, filter: { type: "highpass", f: 900 }, damp });
    if (heavy > 0) hit(pick(HITS.heavy), rate * 0.9, 0.16 * heavy * level, { send: 0.05, filter: { type: "lowpass", f: 2800 }, damp });
    note("land", { units: u, contact, rate, level, heavy, damp });
  }
  // A slide, the start of its glide (ms; SLIDE_SHARE of it): the long
  // scrape for a light piece, the rail's grind for a heavy one, the two
  // together between; lower as it's heavier.
  function playSlide(volumeUnits, ms) {
    ensureGraph(); if (!ctx || !rec.slides) return;
    // (The start of the glide only, SLIDE_SHARE of it: short.)
    const u = massOf(volumeUnits), secs = Math.max(0.15, SLIDE_SHARE * (ms || 500) / 1000), rate = slideRate(u);
    // (A third up from when it was held for the whole glide: as loud over
    // an eighth of a second as it was, measured offline.)
    const heavy = Math.min(1, Math.max(0, (u - 1.5) / 4)), level = 0.11 + 0.04 * ((u - 1) / 7);
    // (Crossfaded at equal power: the two aren't one sound, so a straight
    // mix of them dips halfway.)
    const glide = Math.cos(heavy * Math.PI / 2), grind = Math.sin(heavy * Math.PI / 2);
    if (glide > 0.01) sample({ buf: rec.slides, loop: SLIDES.glide.loop, len: secs, rate, g: level * glide, swell: true, send: 0.04 });
    if (grind > 0.01) sample({ buf: rec.slides, loop: SLIDES.grind.loop, len: secs, rate, g: level * grind * 1.3, swell: true, send: 0.04 });
    note("slide", { units: u, rate, secs, heavy });
  }
  // A crush: heavy steel struck and a clunk, both slowed, the fragments
  // ticking after.
  function playCapture() {
    ensureGraph(); if (!ctx) return;
    // (Damped as a landing is, and the fragments closer after it: gone in
    // under half a second, not a whole one.)
    hit(HITS.big[0], 0.8, 0.31, { send: 0.12, damp: 0.11 });
    hit(pick(HITS.clunk), 0.6, 0.52, { send: 0.06, damp: 0.08 });
    [0.06, 0.12, 0.19].forEach((d, i) => hit(pick(HITS.tick), (1.25 - i * 0.12) * jitter(0.05), 0.13 / (1 + i * 0.7), { delay: d + Math.random() * 0.02, send: 0.04 }));
    note("capture", {});
  }
  function playWin() {
    ensureGraph(); if (!ctx) return;
    const t = now();
    [220, 329.6, 440, 659.3].forEach((f, i) => strike(t + i * 0.19, f, 0.04, { mode: "plate", sustain: 1.6, send: 0.3 }));
  }
  function playPowerOn() {
    ensureStarted(); if (!ctx) return;
    const t = now();
    const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = "sawtooth"; o.frequency.value = 55;
    lp.type = "lowpass"; lp.frequency.setValueAtTime(120, t); lp.frequency.exponentialRampToValueAtTime(1800, t + 0.9);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.018, t + 0.8); g.gain.linearRampToValueAtTime(0, t + 1.05);
    o.connect(lp).connect(g); out(g, 1, 0.5); o.start(t); o.stop(t + 1.1);
    strike(t + 0.95, 440, 0.035, { mode: "plate", sustain: 1.3, send: 0.25 });
  }
  function playPowerOff() {
    ensureStarted(); if (!ctx) return;
    const t = now();
    strike(t, 330, 0.03, { mode: "plate", sustain: 1.2, send: 0.25 });
    const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = "sawtooth"; o.frequency.value = 55;
    lp.type = "lowpass"; lp.frequency.setValueAtTime(1600, t + 0.1); lp.frequency.exponentialRampToValueAtTime(110, t + 1.1);
    g.gain.setValueAtTime(0, t + 0.1); g.gain.linearRampToValueAtTime(0.016, t + 0.3); g.gain.linearRampToValueAtTime(0, t + 1.15);
    o.connect(lp).connect(g); out(g, 1, 0.5); o.start(t + 0.1); o.stop(t + 1.2);
  }
  function playDockOpen() { ensureGraph(); if (ctx) airSlide(now(), 0.24, 520, 1500, 0.014); }
  function playDockClose() { ensureGraph(); if (ctx) airSlide(now(), 0.22, 1400, 480, 0.012); }
  function playRulesOpen() { ensureGraph(); if (ctx) strike(now(), 1318.5, 0.022, { mode: "plate", sustain: 0.7, send: 0.2 }); }
  function playRulesClose() { ensureGraph(); if (ctx) strike(now(), 987.8, 0.018, { mode: "plate", sustain: 0.6, send: 0.2 }); }
  function playRulesTab() { ensureGraph(); if (ctx) strike(now(), 2637 * (1 + (Math.random() - 0.5) * 0.02), 0.014, { mode: "plate", sustain: 0.45, send: 0.1 }); }
  // The About card's "menu" voice: a quiet sustained chord of struck bars.
  function playMenu() {
    ensureGraph(); if (!ctx) return;
    stopMenu();
    const g = ctx.createGain(); g.gain.value = 1; g.connect(sfx);
    menuVoice = g;
    const t = now();
    [146.8, 220, 293.7].forEach((f, i) => {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.frequency.value = f * (1 + i * 0.0007);
      og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.008, t + 1.2);
      o.connect(og).connect(g); o.start(t);
      const snd = ctx.createGain(); snd.gain.value = 0.25; og.connect(snd).connect(rev);
      g._oscs = (g._oscs || []).concat(o);
    });
  }
  function fadeOutMenu() {
    if (!menuVoice || !ctx) return;
    const g = menuVoice; menuVoice = null;
    const t = ctx.currentTime;
    g.gain.setTargetAtTime(0, t, 0.35);
    (g._oscs || []).forEach((o) => o.stop(t + 2));
  }
  function stopMenu() {
    if (!menuVoice || !ctx) return;
    const g = menuVoice; menuVoice = null;
    g.gain.setValueAtTime(0, ctx.currentTime);
    (g._oscs || []).forEach((o) => { try { o.stop(); } catch (e) { /* stopped */ } });
  }

  const noop = () => {};
  return {
    ensureStarted, beginGameFadeIn, setZoom, setMuted, setVolume, setTension, beginFadeOut, resetWindDown,
    playSelect, playDeselect, playBlocked, playRollStart, playLanding, playSlide, playCapture, playWin,
    playMenu, fadeOutMenu, stopMenu, playRulesOpen, playRulesClose, playRulesTab,
    playPowerOn, playPowerOff, playDockOpen, playDockClose,
    // Futuris-only effects; the chassis calls every audio method unconditionally.
    playFlicker: noop, playArc: noop, playGlitch: noop,
    playSingularityOpen: noop, playSingularityClose: noop, playSingularityBell: noop, playSingularityDismiss: noop,
    startSingularityHum: noop, updateSingularityHum: noop, stopSingularityHum: noop,
    continueSingularityHumThroughCollapse: noop, startSingularityCollapseRoar: noop,
    cutSingularityAudioToSilence: noop, resumeAudioAfterSingularity: noop,
    dispose() {
      clearTimeout(bowlTimer);
      if (ctx) { try { ctx.close(); } catch (e) { /* closed */ } }
    },
  };
}
