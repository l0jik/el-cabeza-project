/* Cromo's pieces, in real steel (user: "Piece sounds need to be redone.
   I don't know if we need to like search in an outside sound database,
   but the sounds we currently have just sound too artificial. ... They
   sound too, I don't know, 8-bit"; the move that isn't allowed kept as it
   was: "as far as the not allowed move sound, that's fine").

   Five recordings, all CC0 from freesound.org (assets/cromo/src/
   CREDITS.md), cut by tools/cromo_sounds.mjs into two files the Cromo
   page carries beside it:

     hits    one hit a second: five clunks (an iron dumbbell dropped), five
             ticks (a small hammer's gentle taps on a piece of metal), three
             heavy steel strikes and a big one (metal struck, a contact
             microphone)
     slides  a long, even metal scrape and a metal rail scraped, each held
             as a loop

   This file is the layout both the tool and the game read (where each
   sound sits in its file) and the weight rules, after the Monolith's
   (themes/lab/monolith-sounds.js, whose attack and end finders these
   one-second slots share): a landing lower and louder the heavier the
   piece and the bigger the face it comes down on; a slide lower the
   heavier it is. */
import { massOf, landingSize } from "./wood-sfx.js";
export { attackIn, endIn } from "./lab/monolith-sounds.js";

export const CROMO_FILES = {
  hits: "el-cabeza-cromo-hits.mp3",
  slides: "el-cabeza-cromo-slides.mp3",
};

// hits: each in its own second, starting at its slot.
export const HIT_SLOT = 1;
export const HITS = { clunk: [0, 1, 2, 3, 4], tick: [5, 6, 7, 8, 9], heavy: [10, 11, 12], big: [13] };
export const HIT_COUNT = 14;

// slides: each a held loop inside its stretch ([start, end] of the loop in
// the file, clear of the file's own edges; its last XFADE seconds were
// crossfaded into the XFADE before its start, so it goes round unseen).
export const SLIDES = {
  glide: { at: 0, len: 4, loop: [0.35, 3.65] },
  grind: { at: 4, len: 3.6, loop: [4.35, 7.25] },
};
export const SLIDES_LENGTH = 7.6;
export const XFADE = 0.3;

/* A landing's playback rate: a single cube a touch over the recording,
   an Opa coming down flat about two thirds of it (landingSize 1 to 8). A
   recording played slower is lower and longer, as a heavier block's is. */
export function landingRate(units, contact) {
  return 1.08 / Math.pow(landingSize(units, contact), 0.22);
}
/* How loud, 0.85 for a single cube to 1 for an Opa: little between them,
   as a heavier landing is already lower and longer and has the heavy
   steel under it (measured offline against the synthesized landings
   these replace: a cube's clunk had been 4 dB under the old knock, an
   Opa's 3 dB over it). */
export function landingLevel(units) {
  return 0.85 + 0.15 * (Math.log2(massOf(units)) / 3);
}
/* How much heavy steel under it: none for a cube or two, all of it for
   the heaviest. */
export function heavyShare(units) {
  return Math.max(0, Math.min(1, (massOf(units) - 2) / 5));
}
/* A slide's rate: lower as the piece is heavier. */
export function slideRate(units) {
  return 1.1 / Math.cbrt(massOf(units));
}

/* Short (user: "I like the new sounds, but I want them to be more
   abbreviated"): each hit's ring is damped after its strike, as a hand
   laid on the metal would: HOLD seconds untouched, then dying away
   exponentially with the time constant given (gone 30 dB about 3.5 of
   them later). A landing's: 26 ms for a single cube up to 78 ms for an
   Opa coming down flat, by the face it lands on and a little the whole
   piece (landingSize, as its pitch): a cube's gone in 0.12 s, an Opa's in
   0.3 (it was 0.15 and 0.8). */
export const HOLD = 0.03;
export function landingDamp(units, contact) {
  return 0.026 + 0.052 * Math.min(1, Math.log2(landingSize(units, contact)) / 3);
}
/* A slide's scrape, the start of the glide only: this much of it. */
export const SLIDE_SHARE = 0.6;
