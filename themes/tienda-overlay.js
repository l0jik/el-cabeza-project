/* Tienda's printed matter: the box, and the catalog's order form.

   - The box lid, when the page opens: the game as it sat on the shelf in
     1975, its lid photograph, the price sticker. "Open the box" lifts the
     lid off and brings up the store's sound (the page's first real tap,
     which is what a phone needs before it will play anything).
   - The order form, for custom rules: the kind of mail-order page the
     catalogs printed, with items to tick and quantities to fill in —
     pieces for each side (each with its photograph: tap it to take the
     piece up and turn it over in 3-D, tienda-showcase.js), the extra
     rules, the board (any width and length from 6 to 20 squares, with a
     diagram, and a plain warning if the pieces won't fit). "Place order &
     play" applies them for real (themes/rules-selections.js, shared with
     Lluvia) and begins the game; the rules then carry over to New Game
     until "Reset rules", and a finished game's "change the rules"
     brings the form back.

   Both are full-screen layers over the chassis while a game is awaiting
   Begin, drawn with createElement so the theme still imports in plain
   Node. They're laid out to fit anything from a small phone held either
   way to a desktop: sizes in clamp(), heights in dvh, the phone's notch
   and home bar kept clear (safe-area insets), every control at least
   44 px tall, and scroll inside the sheet when a short screen needs it. */

import { usePivotGuide, useGuideHush } from "./pivot-guide.js";
import { FitAlert, useFitAlert, fitProblemOf, fitSentence } from "./fit-alert.js";
import { facesIn, facesReady, loadFaces } from "./faces.js";
import React from "react";
// (React's, each element's words in the player's language: chassis/i18n.js.)
import { createElement } from "../chassis/i18n-jsx/jsx-runtime.js";
// (Words in the player's language: chassis/i18n.js.)
import { t as inWords, tr, language } from "../chassis/i18n.js";
import {
  PIECE_OPTIONS, RULE_LAWS, HOLES_LAW, ARCO_SIZES, BIG_ARMY, BIG_ARMY_NOTE, MAX_MISSING_PAIRS, MIN_BOARD_DIM, MAX_BOARD_DIM, DEFAULT_BOARD_DIM,
  defaultSelections, standardSelections, cloneSelections, normalizeSelections, totalPieces, toggleLaw, allLawsOn, setAllLaws, setShove, shoveNow, shoveShown, beginCustomGame, boardLabel, clampDim,
  pieceTypeOf, lawWarnings, fillSpots, refreshSpots, missingCellsOf, holeCellsOf, holeSetsOf, setHoleSets, holeSetsText, HOLE_ANY_EXIT, holeAnyExitOn, PIVOT_EDGE, pivotEdgeOf, setPivotEdge, pivotEdgeChoice, HALF_START,
} from "./rules-selections.js";
import { SquarePicker, OpponentSection, CarbonCopies, ORDER_PARTS_CSS } from "./tienda-order.js";
import { ShopCorner, StorePA, useShoppingVisit } from "./tienda-shopping.js";
import { ensurePaper, ensureAgedPaper } from "./tienda-textures.js";
import { shoveOf } from "../chassis/shove-settings.js";
import { WoodPieceViewer, ensureWoodPhotos, woodPhoto, hasWoodShowcase } from "./tienda-showcase.js";
import boxArtUrl from "../assets/tienda/box-art.jpg";
// The flyer's paper (tools/tienda_flyer_paper.py): the stock multiplied over
// the print, the ink's missing dots and the fold's cracks screened over it.
import flyerPaperUrl from "../assets/tienda/flyer-paper.webp";
import flyerInkUrl from "../assets/tienda/flyer-ink.webp";
// The flyer's photograph (the user's: a family at the holidays, Dad holding
// up the boxed game, the children agog; tools/tienda_flyer_photo.py prints
// it for the flyer's paper).
import flyerPhotoUrl from "../assets/tienda/flyer-photo.jpg";
import { TRY_IT_EVENT, boxOpened, boxClosed, storeState } from "./tienda-fx.js";
import { singularitySeen, onJourneyChange, isCommercialOn, CLASSIC_PIECE_KEYS, specialOrderNoted, markSpecialOrderNoted, isSceneLink } from "../engine/journey.js";
// (Full screen by itself only where it hasn't put the picture out: chassis/gl-watch.js.)
import { autoFullscreenOk } from "../chassis/gl-watch.js";

/* The classic game's order (engine/journey.js: the extras wait for the
   Singularity's first visit): the five pieces only, no laws, no cut
   squares or holes, the one board, 10 x 10 (other boards wait for the
   Singularity too, user), and no shuffled start. Once the Singularity's
   been seen, an order (and its carbon copy) can have one (user: "the only
   time that there can be no shuffle start is the very first game when
   somebody's learning how to play ... this is no longer just for
   Futuris"; the classic page waits for the Singularity with the rest);
   the store's first game, walked through, is the classic game. */
function classicSelections(sel) {
  const n = cloneSelections(sel);
  PIECE_OPTIONS.forEach((p) => { if (!CLASSIC_PIECE_KEYS.includes(p.key)) n.counts[p.key] = 0; });
  Object.keys(n.laws || {}).forEach((k) => { n.laws[k] = false; });
  n.missing = false;
  n.random = false;
  n.halfStart = false;
  n.rows = n.cols = DEFAULT_BOARD_DIM;
  return normalizeSelections(n);
}

const h = createElement;
const INK = "#2E2118", RED = "#A33F33", PAPER = "#EFE6CD";
const FRANKLIN = "'Libre Franklin', 'Franklin Gothic Medium', 'Arial Narrow', Arial, sans-serif";
const COURIER = "'Courier Prime', 'Courier New', Courier, monospace";
const BODONI = "'Bodoni Moda', 'Didot', 'Bodoni 72', Georgia, serif";

// The lid shows once per visit, not again after every New Game.
let lidDone = false;
/* The story's first visit to the store: the lid off and nothing tried
   for a while (looking round doesn't count), the dock's turning piece
   lights in the Singularity's blue, then, once it's opened, Try a Demo Game
   does, until it's pressed (user). Once a story.
   A look in the dock doesn't count as trying it either (user: they tapped
   it once, went back out to look round, and it never lit): only a game
   begun ends it. The clock keeps what it had counted across the dock, the
   catalog and the rest, and once lit the blue grows the longer it's left
   (user: "the more that should... pulse larger"), over NUDGE_GROW_MS. */
let idleNudgeDone = false;
let idleSpent = 0; // ms of the clock already run (kept across pauses)
/* The special-orders note is held a moment when it comes up (user: an
   impatient player tapping wildly could put it away, or take it, unread):
   no tap on it or off it counts till NOTE_HOLD_MS, and its "Order from
   the catalog" fades in then. */
const NOTE_HOLD_MS = 2500;
function noteHeld() {
  if (typeof document === "undefined") return false;
  const el = document.querySelector(".td-special-note");
  return !!(el && el.dataset.since && performance.now() - Number(el.dataset.since) < NOTE_HOLD_MS);
}
/* The "Try it!" card on the table (user: a tap on it, and the store says
   so in a friendly way, then takes you to the menu with Try a Demo Game lit):
   the store's flyer, deaf to taps for its first five seconds (user:
   "Ignore taps for the first five seconds"), then up until it's
   tapped (user: "it doesn't automatically pop down. You have to click on
   it in order to dismiss it"), and the tap goes on to the menu, Try a Demo Game
   lit. A tap beside it doesn't reach the store behind: the flyer gives a
   little shake instead, and its "Let's play" calls once it's free. Until
   then, a tap on it shakes it too, with no flash of the browser's blue
   (user: "I want it to shake no matter where you tap until the play a
   game is circled at the bottom"); and after, only "Let's play!" in its
   red pen loop puts it away, a tap anywhere else on it a shake too
   (user: "After it's circled, a tap on the flyer shouldn't do anything.
   It should still shake it. They have to actually press where Let's Play
   is circled."). */
const TRY_IT_HOLD_MS = 5000;
const TRY_IT_CSS = `
  /* Printed as the period's Sunday circulars were (user: "what glossy
     flyer advertisements for during that era would have looked like ...
     use that type of paper"). A preprint, run on a web press onto
     supercalendered groundwood stock (SC: mostly mechanical pulp and clay,
     uncoated, pressed to a satin gloss between hot rollers; ISO brightness
     about 65 to newsprint's 57-63, a warm, faintly grey white), thin
     enough (40-60 g/m2) that the page behind shows through, and folded in
     half to go inside the Sunday paper. Its top and bottom cut by the
     folder's saw-toothed knife; its sides the web's clean edges. The
     paper's layers (tools/tienda_flyer_paper.py): flyer-paper.webp
     multiplied over everything (the stock's tone, its cloudy formation and
     grain, shives, the reverse page showing through, mirrored), and
     flyer-ink.webp screened over that, so it only shows in the ink: the
     pale specks of missing dots in the solids, the ink cracked along the
     fold. The fold's crease at --fold, the same place the ink cracks. */
  /* (On a screen too short for it, the whole sheet a little smaller:
     --fit, from its height.) */
  .td-tryit { position: fixed; left: 50%; top: 50%; z-index: 1260; width: min(92vw, 400px);
    transform: translate(-50%, -50%) rotate(-1.2deg) scale(var(--fit, 1)); cursor: default; text-align: left;
    filter: drop-shadow(0 1px 1px rgba(10,6,3,0.4)) drop-shadow(0 9px 14px rgba(10,6,3,0.32));
    animation: tdTryIn 0.45s cubic-bezier(0.2, 1.4, 0.4, 1) both; }
  /* (No blue from the browser on a tap, user: "When you tap on the flyer,
     it just turns it blue"; nor a long press selecting its words.) */
  .td-tryit, .td-tryit *, .td-tryit-veil { -webkit-tap-highlight-color: transparent; }
  .td-tryit { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
  /* The sheet itself, its edges cut (flyerMask: its mask, made at its size). */
  .td-tryit .sheet { --fold: 47%; position: relative; box-sizing: border-box; padding: 54px 13px 12px 53px; color: #2A1D14;
    background: #FFFFFF;
    font: 400 14.5px/1.42 'Courier Prime', 'Courier New', Courier, monospace;
    -webkit-mask-size: 100% 100%; mask-size: 100% 100%; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat; }
  /* The stock, over the print (it can only darken): its tone and all,
     then the fold: the crease, and the sheet a touch in shadow either
     side of it where the two halves lie at an angle. */
  .td-tryit .sheet::before { content: ""; position: absolute; inset: 0; z-index: 2; pointer-events: none; mix-blend-mode: multiply;
    background:
      linear-gradient(180deg, rgba(255,255,255,0) calc(var(--fold) - 6px), rgba(92,70,48,0.1) calc(var(--fold) - 1px), rgba(92,70,48,0.24) var(--fold), rgba(92,70,48,0.07) calc(var(--fold) + 2px), rgba(255,255,255,0) calc(var(--fold) + 8px)),
      linear-gradient(180deg, rgba(255,255,255,0) 8%, rgba(110,90,70,0.06) calc(var(--fold) - 1%), rgba(255,255,255,0) var(--fold), rgba(110,90,70,0.09) calc(var(--fold) + 1%), rgba(255,255,255,0) 88%),
      url("${flyerPaperUrl}") 0 0 / 100% 100% no-repeat; }
  .td-tryit .sheet > .ink { position: absolute; inset: 0; z-index: 2; pointer-events: none; mix-blend-mode: screen; opacity: 0.7;
    background: url("${flyerInkUrl}") 0 0 / 100% 100% no-repeat; }
  /* The calendered gloss: a satin sheen, not a mirror (SC's gloss is
     about half a coated sheet's), that sweeps across as it lands; the
     crease's ridge catching the light; the upper half, tipped toward
     the light, a shade brighter. */
  .td-tryit .sheet::after { content: ""; position: absolute; inset: 0; z-index: 3; pointer-events: none;
    background:
      linear-gradient(118deg, rgba(255,255,255,0) 26%, rgba(255,255,255,0.2) 40%, rgba(255,255,255,0.07) 47%, rgba(255,255,255,0) 60%) 0 0 / 260% 100% no-repeat,
      radial-gradient(ellipse 80% 50% at 76% 10%, rgba(255,255,255,0.22), rgba(255,255,255,0) 72%),
      linear-gradient(180deg, rgba(255,255,255,0) calc(var(--fold) - 3px), rgba(255,255,255,0.5) calc(var(--fold) - 1.5px), rgba(255,255,255,0) calc(var(--fold) - 0.4px)),
      linear-gradient(180deg, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0.09) calc(var(--fold) - 4%), rgba(255,255,255,0) var(--fold)),
      linear-gradient(90deg, rgba(0,0,0,0.03), rgba(0,0,0,0) 12%, rgba(0,0,0,0) 88%, rgba(0,0,0,0.04));
    animation: tdGlint 1.1s cubic-bezier(0.3, 0.1, 0.3, 1) 0.3s both; }
  @keyframes tdGlint { from { background-position: 100% 0, 0 0, 0 0, 0 0, 0 0; } to { background-position: 4% 0, 0 0, 0 0, 0 0, 0 0; } }
  /* The page (user, shown twelve: "I like the one on the right the most"),
     set as a 1975 discount store's circular was (K mart's, Zayre's,
     Woolco's): the store and its three sale days (Thurs.-Sat., Dec. 11-13,
     1975), the department's band, the photograph with its item letter,
     the sale price over "Our Reg.", the cents raised, the fine print
     ("Prices good thru ... Limit rights reserved. No sales to dealers."),
     the store's advertised-merchandise (rain check) policy, the charge
     cards of late 1975, made up (user: "Disaster Charge &
     BankAmericorp$", for the real ones of the day). Round it the
     store's stripes, four earth tones down the side and round the top,
     the store's name in the corner they turn (user: "I want the logo
     striping from the one on the left incorporated into the one on the
     right"; the sheet's padding sets the page in from them), and the sale
     days on a sticker over their end. */
  .td-tryit .sv { position: absolute; left: 10px; top: 65px; bottom: 10px; width: 31px;
    background: linear-gradient(90deg, #6B3A1E 0 7px, transparent 7px 8px, #B4451F 8px 15px, transparent 15px 16px, #E07B22 16px 23px, transparent 23px 24px, #E9B23A 24px 31px); }
  .td-tryit .sc { position: absolute; left: 10px; top: 10px; width: 55px; height: 55px; }
  .td-tryit .sh { position: absolute; left: 65px; right: 40px; top: 10px; height: 31px;
    background: linear-gradient(180deg, #6B3A1E 0 7px, transparent 7px 8px, #B4451F 8px 15px, transparent 15px 16px, #E07B22 16px 23px, transparent 23px 24px, #E9B23A 24px 31px); }
  .td-tryit .logo b { display: block; font: 400 31px/0.95 'Caprasimo', 'Cooper Black', Georgia, serif; color: #6B3A1E; letter-spacing: 0.01em; text-shadow: 2px 2px 0 #E9B23A; }
  .td-tryit .logo span { display: block; margin-top: 6px; font: 800 8.5px/1 'Libre Franklin', Arial, sans-serif; letter-spacing: 0.16em; text-transform: uppercase; color: #B4451F; }
  .td-tryit .when { position: absolute; right: 13px; top: 4px; padding: 5px 9px 6px; text-align: center; background: #C8281E; color: #FFF6E4; transform: rotate(2deg); box-shadow: 2px 2px 0 #17110c; }
  .td-tryit .when b { display: block; font: italic 900 15px/1 'Libre Franklin', Arial, sans-serif; letter-spacing: 0.02em; text-transform: uppercase; }
  .td-tryit .when span { display: block; margin-top: 3px; font: 700 10px/1.15 'Libre Franklin', Arial, sans-serif; }
  .td-tryit .band { margin: 10px 0 8px; padding: 4px 8px 5px; background: #17110c; color: #FFF6E4; font: italic 900 15px/1 'Libre Franklin', Arial, sans-serif; letter-spacing: 0.06em; text-transform: uppercase; }
  .td-tryit .pic { position: relative; }
  .td-tryit .photo { aspect-ratio: 1.3; background: #7a5a3e 50% 30% / cover no-repeat; }
  .td-tryit .lt { position: absolute; left: 6px; bottom: 6px; width: 22px; height: 22px; border-radius: 50%; background: #FFF6E4; border: 2px solid #17110c; display: grid; place-items: center; font: 900 12px/1 'Libre Franklin', Arial, sans-serif; color: #17110c; }
  .td-tryit .row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px; margin-top: 8px; align-items: start; }
  .td-tryit .desc p { margin: 0 0 5px; font: 500 11px/1.27 'Libre Franklin', Arial, sans-serif; color: #17110c; }
  .td-tryit .desc b { font-weight: 800; }
  .td-tryit .price { text-align: center; color: #C8281E; }
  .td-tryit .price em { display: block; font: italic 900 14px/1 'Libre Franklin', Arial, sans-serif; letter-spacing: 0.12em; text-transform: uppercase; }
  .td-tryit .pr { display: flex; justify-content: center; align-items: flex-start; margin: 3px 0 2px; font-family: 'Libre Franklin', 'Franklin Gothic Medium', Arial, sans-serif; font-weight: 900; line-height: 0.82; }
  .td-tryit .pr .n { font-size: 52px; letter-spacing: -0.035em; }
  .td-tryit .pr .ce { display: flex; flex-direction: column; align-items: flex-start; }
  .td-tryit .pr .c { font-size: 18px; margin: 1px 0 0 1px; text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 2px; }
  .td-tryit .price small { display: block; font: 700 9.5px/1.15 'Libre Franklin', Arial, sans-serif; color: #17110c; }
  .td-tryit .fine { margin: 6px 0 0; font: 600 8.5px/1.25 'Archivo Narrow', 'Arial Narrow', Arial, sans-serif; color: #2A1D14; }
  .td-tryit .policy { margin-top: 6px; padding: 4px 6px 5px; border: 1px solid #17110c; font: 500 8px/1.28 'Archivo Narrow', 'Arial Narrow', Arial, sans-serif; color: #2A1D14; }
  .td-tryit .policy b { font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }
  .td-tryit .charge { margin-top: 6px; font: 800 8.5px/1.2 'Libre Franklin', Arial, sans-serif; letter-spacing: 0.06em; text-transform: uppercase; color: #17110c; }
  /* "Let's play!", circled in red pen as taps start to count (user: "Let's
     go with A, circled in red pen"; penLoop, circleGo). */
  .td-tryit .go { position: relative; display: inline-block; margin: 11px 0 6px 18px; text-align: left; font: 700 13.5px/1 'Libre Franklin', Arial, sans-serif; letter-spacing: 0.14em; text-transform: uppercase; color: #17110c; opacity: 0;
    animation: tdTryGo 0.3s ease ${TRY_IT_HOLD_MS}ms both; }
  .td-tryit .go .pen { position: absolute; overflow: visible; pointer-events: none; }
  .td-tryit .go .pen path { fill: none; stroke: #C8281E; stroke-linecap: round; stroke-linejoin: round; opacity: 0.9; mix-blend-mode: multiply; }
  /* The one place a press puts it away, the loop and a little round it
     (.hit: the loop runs 14-19 px out either side, 9-12.5 above and
     below; user: "They have to actually press where Let's Play is
     circled"). */
  .td-tryit .go { cursor: pointer; }
  .td-tryit .go .hit { position: absolute; inset: -16px -24px; }
  .td-tryit.off { transition: opacity 0.35s ease, transform 0.35s ease; opacity: 0; transform: translate(-50%, -46%) rotate(-1.2deg) scale(var(--fit, 1)); pointer-events: none; }
  /* Up until it's tapped: a tap beside it lands on the veil (the store
     behind stays put) and the flyer shakes; its "Let's play" calls. */
  .td-tryit-veil { position: fixed; inset: 0; z-index: 1259; }
  .td-tryit .sheet.nudge { animation: tdTryNudge 0.42s ease; }
  @keyframes tdTryNudge { 0%, 100% { transform: none; } 25% { transform: rotate(1.6deg); } 55% { transform: rotate(-1.3deg); } 80% { transform: rotate(0.6deg); } }
  .td-tryit:focus { outline: none; }
  .td-tryit:focus-visible .go { opacity: 1; text-decoration: underline; }
  @keyframes tdTryIn { from { opacity: 0; transform: translate(-50%, -40%) rotate(-4deg) scale(calc(0.9 * var(--fit, 1))); } to { opacity: 1; transform: translate(-50%, -50%) rotate(-1.2deg) scale(var(--fit, 1)); } }
  @keyframes tdTryGo { to { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .td-tryit, .td-tryit .go, .td-tryit .sheet::after, .td-tryit .sheet.nudge { animation: none; opacity: 1; } }
`;
/* The flyer's edges, its mask, made at its size. A web press's folder cuts
   the sheets from the running web with a saw-toothed knife, so the top and
   bottom are finely serrated (user: "the checking along the edge"); the
   sides are the web's own clean edges. (No pin-feed holes, perforations or
   slits: that's continuous stationery, user: "not the type of paper I was
   talking about".) The serration fine and soft, each tooth a little
   different and its edge softened as a cut sheet's fibres soften it (user,
   shown an enlarged screenshot: that, not a crisp sawtooth): the teeth's
   strips blurred a fifth of a pixel, the body of the sheet left crisp. */
function flyerMask(w, h) {
  let seed = 1975;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const f = (n) => (Math.round(n * 100) / 100).toString();
  const T = 2.9, D = 1.15, IN = 0.32; // the teeth: pitch, depth; the tips' room for the softening
  const depth = () => D * (0.75 + rnd() * 0.5);
  const pitch = () => T * (0.9 + rnd() * 0.2);
  // One edge's teeth along y0, the valleys toward the sheet (dir).
  const teeth = (y0, dir) => {
    let d = "", x = 0;
    while (x < w - 0.01) {
      const p = Math.min(pitch(), w - x), v = y0 + dir * depth();
      d += (d ? " L" : "M") + f(x) + " " + f(v) + " L" + f(x + p / 2) + " " + f(y0) + " L" + f(x + p) + " " + f(v);
      x += p;
    }
    return d;
  };
  const top = teeth(IN, 1) + " L" + w + " " + f(D * 3) + " L0 " + f(D * 3) + " Z";
  const bottom = teeth(h - IN, -1) + " L" + w + " " + f(h - D * 3) + " L0 " + f(h - D * 3) + " Z";
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + " " + h + '">'
    + '<defs><filter id="soft" x="-1%" y="-50%" width="102%" height="200%"><feGaussianBlur stdDeviation="0.18"/></filter></defs>'
    + '<rect y="' + f(D * 2) + '" width="' + w + '" height="' + f(h - D * 4) + '"/>'
    + '<path filter="url(#soft)" d="' + top + '"/><path filter="url(#soft)" d="' + bottom + '"/></svg>';
  return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
}
/* "Let's play!" circled in red pen (user, of six ways to make it seen:
   "Let's go with A, circled in red pen, but make the circle a bit messier
   and have it redraw the line until the user selects it. Have it redraw
   differently each time."). penLoop: a loop round a w x h line (its top
   left at 0,0) as a hand makes one, from about one o'clock anticlockwise,
   a little more than once round, never the same twice: its width and
   height a touch off, wobbling and shaking, tipped, the second lap wider
   or tighter and drifting, the pen set down short and lifted with a
   flick. circleGo draws one as taps start to count, holds it, lets it
   fade and draws another, until the flyer's tapped (one, still, for a
   reader who wants no motion). */
function penLoop(w, h) {
  const between = (a, b) => a + (b - a) * Math.random();
  const ease = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const cx = w / 2 + between(-3, 3), cy = h / 2 + between(-1.5, 1.5);
  const rx = w / 2 + between(14, 19), ry = h / 2 + between(9, 12.5);
  const turns = between(1.12, 1.45), start = between(-1.1, -0.25), tilt = between(-0.07, 0.07);
  const drift = between(-0.03, 0.1), rise = between(-2.5, 1);
  const wob = [between(0.025, 0.05), between(1.2, 2.4), between(0, 6.3)], rip = [between(0.012, 0.025), between(3, 5), between(0, 6.3)];
  const shake = [between(0.3, 0.7), between(9, 14), between(0, 6.3)];
  const pts = [];
  for (let i = 0, n = 150; i <= n; i++) {
    const u = i / n, a = start - u * turns * 2 * Math.PI;
    const k = 1 + wob[0] * Math.sin(2 * Math.PI * wob[1] * u + wob[2]) + rip[0] * Math.sin(2 * Math.PI * rip[1] * u + rip[2]) + drift * u
      - 0.1 * (1 - ease(0, 0.07, u)) + 0.12 * ease(0.9, 1, u);
    const j = shake[0] * Math.sin(2 * Math.PI * shake[1] * u + shake[2]);
    const x = (rx * k + j) * Math.cos(a), y = (ry * k + j) * Math.sin(a) + rise * u;
    pts.push([cx + x * Math.cos(tilt) - y * Math.sin(tilt), cy + x * Math.sin(tilt) + y * Math.cos(tilt)]);
  }
  return { d: "M" + pts.map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L"), width: between(2, 2.7).toFixed(2), ms: Math.round(between(750, 1050)) };
}
function circleGo(go, since) {
  const NS = "http://www.w3.org/2000/svg", PAD = 26;
  const still = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let timer = 0, svg = null, gone = false;
  const draw = () => {
    if (gone || !go || !go.isConnected) return;
    if (svg) svg.remove();
    const w = go.offsetWidth, h = go.offsetHeight, loop = penLoop(w, h);
    svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "pen");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", String(w + 2 * PAD));
    svg.setAttribute("height", String(h + 2 * PAD));
    svg.setAttribute("viewBox", `${-PAD} ${-PAD} ${w + 2 * PAD} ${h + 2 * PAD}`);
    svg.style.left = svg.style.top = -PAD + "px";
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", loop.d);
    path.style.strokeWidth = loop.width;
    svg.appendChild(path);
    go.appendChild(svg);
    if (still || !path.animate) return;
    const len = path.getTotalLength();
    path.style.strokeDasharray = `${len} ${len}`;
    path.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: loop.ms, easing: "cubic-bezier(0.4, 0.1, 0.3, 1)", fill: "both" });
    timer = setTimeout(() => {
      if (gone) return;
      svg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: "ease-in", fill: "forwards" });
      timer = setTimeout(draw, 580);
    }, loop.ms + 1400 + Math.random() * 700);
  };
  timer = setTimeout(draw, Math.max(0, TRY_IT_HOLD_MS + 150 - (performance.now() - since)));
  return { stop() { gone = true; clearTimeout(timer); } };
}
/* The flyer (user: "This is the image that you will incorporate into the
   advertising flyer"), the store's page with the game on it, round the
   user's photograph, on the paper above: the store's demonstration game
   (free to play), the price ($7.97) and Let's play. The user's pick of
   the twelve versions they were shown (?flyer=1-12, gone since), with
   another's stripes. */
const FLYER_HTML = '<span class="sv"></span>'
  + '<svg class="sc" viewBox="0 0 55 55" aria-hidden="true"><path d="M3.5 55 A51.5 51.5 0 0 1 55 3.5" fill="none" stroke="#6B3A1E" stroke-width="7"/><path d="M11.5 55 A43.5 43.5 0 0 1 55 11.5" fill="none" stroke="#B4451F" stroke-width="7"/><path d="M19.5 55 A35.5 35.5 0 0 1 55 19.5" fill="none" stroke="#E07B22" stroke-width="7"/><path d="M27.5 55 A27.5 27.5 0 0 1 55 27.5" fill="none" stroke="#E9B23A" stroke-width="7"/></svg>'
  + '<span class="sh"></span>'
  + '<div class="logo"><b>Big Glutts</b><span>Your savings headquarters</span></div>'
  + '<div class="when"><b>3 Days Only!</b><span>Thurs., Fri., Sat.<br>Dec. 11, 12, 13</span></div>'
  + '<div class="band">Toys &amp; Games</div>'
  + '<div class="pic"><div class="photo" role="img" aria-label="A family in the store at the holidays, the father holding up a boxed El Cabeza, the children gasping"></div><span class="lt">A</span></div>'
  + '<div class="row"><div class="desc"><p><b>A. NEW! El Cabeza game set.</b> The Game of Unparalleled Intention. Hardwood board and ten pieces, walnut and ash. For 2\u00a0players, ages 10 to adult.</p>'
  + '<p>A demonstration set is free to play in our Games &amp; Hobby Dept., Aisle\u00a09.</p></div>'
  + '<div class="price"><em>Sale</em><div class="pr"><span class="n">7</span><span class="ce"><span class="c">97</span></span></div><small>Our Reg. 9.97</small></div></div>'
  + '<p class="fine">Prices good thru Sat., Dec. 13, 1975. Quantities limited. Limit rights reserved. No\u00a0sales\u00a0to\u00a0dealers.</p>'
  + '<div class="policy"><b>Our advertised merchandise policy:</b> we mean to have every advertised item on our shelves. If one sells out, ask for a Rain Check and buy it at the sale price when it arrives.</div>'
  + '<div class="charge">Charge it! Big Glutts Charge • BankAmericorp$\u00a0•\u00a0Disaster\u00a0Charge</div>'
  + '<span class="go">Let’s play! ›<span class="hit"></span></span>';
const IDLE_NUDGE_MS = 30000;
const NUDGE_GROW_MS = 90000;
const NUDGE_CSS = `
  html.td-idle-nudge { --td-nudge-g: 0; }
  html.td-idle-nudge [data-dock-piece] canvas { animation: tdPieceHalo 2.4s ease-in-out infinite; }
  .td-dock-aura { position: fixed; z-index: 14; pointer-events: none; border-radius: 50%;
    background: radial-gradient(circle, rgba(170,238,255,0.78) 0%, rgba(102,217,255,0.5) 28%, rgba(140,110,255,0.2) 50%, rgba(102,217,255,0) 70%);
    animation: tdPieceAura 2.4s ease-in-out infinite; transition: opacity 320ms ease; }
  @keyframes tdPieceAura { 0%, 100% { opacity: 0.4; transform: scale(0.86); } 50% { opacity: 1; transform: scale(calc(1.06 + 0.22 * var(--td-nudge-g, 0))); } }
  html.td-idle-nudge button.td-try-game, html.td-idle-nudge [data-testid="shell-begin"] { animation: tdTryGlow 2.4s ease-in-out infinite; }
  @keyframes tdPieceHalo {
    0%, 100% { filter: brightness(1) drop-shadow(0 0 1.5px rgba(150,232,255,0.8)); }
    50% { filter: brightness(calc(1.14 + 0.12 * var(--td-nudge-g, 0))) drop-shadow(0 0 calc(3px + 5px * var(--td-nudge-g, 0)) rgba(210,246,255,1)); }
  }
  @keyframes tdTryGlow {
    0%, 100% { box-shadow: 0 0 0 1.5px rgba(102,217,255,0.75), 0 0 10px 2px rgba(102,217,255,0.45), 0 0 26px 6px rgba(140,110,255,0.22); }
    50% { box-shadow: 0 0 0 calc(2.5px + 1.5px * var(--td-nudge-g, 0)) rgba(170,236,255,1), 0 0 calc(20px + 16px * var(--td-nudge-g, 0)) calc(6px + 6px * var(--td-nudge-g, 0)) rgba(102,217,255,0.8), 0 0 calc(46px + 34px * var(--td-nudge-g, 0)) calc(14px + 12px * var(--td-nudge-g, 0)) rgba(140,110,255,0.4); }
  }
  @media (prefers-reduced-motion: reduce) {
    .td-dock-aura { animation: none; }
    html.td-idle-nudge [data-dock-piece] canvas { animation: none; filter: drop-shadow(0 0 2px rgba(150,232,255,0.95)); }
    html.td-idle-nudge button.td-try-game, html.td-idle-nudge [data-testid="shell-begin"] { animation: none; box-shadow: 0 0 0 2px rgba(102,217,255,0.9), 0 0 16px 4px rgba(102,217,255,0.55); }
  }
`;
// Nova's "Start the story over" (apps/unified.jsx): the box is back on the
// shelf, lid and all.
export function resetLid() { boxClosed(); lidDone = false; idleNudgeDone = false; idleSpent = 0; confusedAtClerk = false; orderInHand = null; keptOrder = null; deliverHome = null; }
/* After the whole story, back at the store: another copy, please. The
   clerk has never heard of it, the manager has never heard of it
   (ClerkScene), and the store's purchase becomes "Go home, confused."
   (tienda.js). */
let confusedAtClerk = false;
export const clerkConfused = () => confusedAtClerk;
/* The first time through (after the commercial, until the story starts
   over; story.guided), the order form at home is a special order to take
   to the store: "Order it at Big Glutts ›" stamps it and goes (with the
   order in hand: orderInHand), where the clerk has never heard of it.
   Going home confused with it (deliverHome), the pieces are somehow on
   the table already, the game set up from the order; the form keeps what
   was ordered (keptOrder) from then on. */
let orderInHand = null, keptOrder = null, deliverHome = null;
// Home from the clerk: with the order in hand, it's waiting on the table.
function goHomeConfused(story) {
  const withOrder = !!orderInHand;
  if (withOrder) { deliverHome = orderInHand; orderInHand = null; }
  story.onGoHomeConfused({ withOrder });
}

/* ------------------------------------------------------------ setup extras */

/* In Nova's story (x.story, apps/unified.jsx) the same printed matter
   serves two places. The store ("store"): the game on the shelf, only the
   classic game; Custom rules becomes the catalog's page of the five
   original pieces (PieceCatalog, look only), and the game can be bought
   and taken home (story.onPurchase). Home ("home", the den): no box lid
   (it's open on the coffee table), and the whole order form, every piece
   and rule. Without x.story (Tienda's own page) nothing changes. */
export function useSetupExtras(x) {
  const story = x.story || null;
  const store = !!story && story.mode === "store";
  const home = !!story && story.mode === "home";
  /* How this place was reached, read once: false for the page opening
     here, "cut" by one of the story's scene changes, "fresh" by "Start
     the story over". Only the story's start has the lid on the box: back
     at the store the game is already out on the counter. */
  const arrival = React.useRef(undefined);
  if (arrival.current === undefined) arrival.current = story && story.arrived ? story.arrived() : false;
  // (After the story's end the store is one of the realities, the game
  // out on the counter: no lid either, and the gate's two buttons.)
  if (store && (arrival.current === "cut" || (story.realities && story.realities()))) lidDone = true;
  const [overlay, setOverlay] = React.useState(() => (x.awaitingBegin && !lidDone && !home ? "lid" : null));
  /* Special orders (user): until the Singularity's first visit nothing can
     be changed anywhere; the catalog's page of the five pieces stands in
     for Custom rules, a faded "Special orders: by arrangement" at its
     foot. After it (engine/journey.js, until the story starts over) the
     order form is open: the button is Custom rules again (the story's
     store keeps its catalog, whose foot line is then the way in), and a
     note says so once. */
  const [specialOpen, setSpecialOpen] = React.useState(singularitySeen);
  // (The den's commercial says it first: the note waits for it to end.)
  const [adOn, setAdOn] = React.useState(isCommercialOn);
  React.useEffect(() => onJourneyChange((seen) => { setSpecialOpen(seen); setAdOn(isCommercialOn()); }), []);
  const [specialNote, setSpecialNote] = React.useState(false);
  const [noteGlow, setNoteGlow] = React.useState(false);
  // The note stays until it's dismissed (a tap anywhere else) or taken up
  // (a tap on it: the order form), and only then is it remembered as seen.
  /* At home, the first time through (user): first the paper beside the
     board, the order form, glowing, the only thing to tap (den-fx.js,
     html.ec-order-paper); its tap sets aside a game in play and brings
     the note. */
  const [paperTaken, setPaperTaken] = React.useState(false);
  const awaitingRef = React.useRef(x.awaitingBegin); awaitingRef.current = x.awaitingBegin;
  const resetRef = React.useRef(x.resetToSetup); resetRef.current = x.resetToSetup;
  React.useEffect(() => {
    if (!specialOpen || adOn) return undefined;
    if (specialOrderNoted() || isSceneLink()) return undefined;
    const viaPaper = home && story && story.guided && story.guided() && !paperTaken && typeof document !== "undefined";
    if (viaPaper) {
      document.documentElement.classList.add("ec-order-paper");
      const taken = () => {
        document.documentElement.classList.remove("ec-order-paper");
        if (!awaitingRef.current && resetRef.current) resetRef.current();
        setPaperTaken(true);
      };
      window.addEventListener("el-cabeza:order-paper-taken", taken);
      return () => { window.removeEventListener("el-cabeza:order-paper-taken", taken); document.documentElement.classList.remove("ec-order-paper"); };
    }
    setSpecialNote(true);
    return () => setSpecialNote(false);
  }, [specialOpen, adOn, paperTaken]);
  const dismissSpecialNote = React.useCallback(() => {
    setSpecialNote(false);
    markSpecialOrderNoted();
  }, []);
  React.useEffect(() => {
    if (!specialNote) return undefined;
    // (The first time through, it's the way into the whole special-order
    // scene: it stays until it's taken up, user.)
    // A tap off it then lights it in the Singularity's blue, to show where
    // to go (user: only then; a tap straight on it needs no prompting).
    // (Never while the hall's scene is on: its taps are its own, and the
    // note's hidden then, den-hall.js.)
    const hallScene = () => typeof document !== "undefined" && document.documentElement.classList.contains("ec-hall-scene");
    // (Only while the note is really on the screen: it's drawn at the
    // setup only, so with a game still in play, back from the Singularity,
    // it waits for the next setup, and nothing is held meanwhile. User: a
    // full run, after the commercial "everything froze".)
    const noteShown = () => typeof document !== "undefined" && !!document.querySelector(".td-special-note");
    const guidedNow = () => home && story.guided && story.guided() && !hallScene() && noteShown();
    const onNote = (e) => !!(e.target && e.target.closest && e.target.closest(".td-special-note"));
    // The rules, if anything brings them up over the note, can always be
    // read and closed (user: the rules came up over it, on a phone, and
    // there was no getting out of them).
    const rulesOpen = () => typeof document !== "undefined" && !!document.querySelector('[data-testid="info-overlay"][data-open="true"]');
    const onRules = (e) => !!(e.target && e.target.closest && e.target.closest('[data-testid="info-overlay"]'));
    /* The first time through, nothing else on the screen can be touched
       while it's up (user: only the order form): every tap, drag, wheel
       and key off it is stopped at the window, before the board, the
       camera, the room or the corner buttons see it; and each tap off it
       makes it throb, harder than its breathing, to say where to go
       (user). (The camera stays square on the board, as the set left it:
       taps that got through had been turning it.) */
    const throb = () => {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const el = document.querySelector(".td-special-note");
        if (!el) return;
        el.classList.remove("td-throb"); void el.offsetWidth; el.classList.add("td-throb");
      }));
    };
    const block = (e) => {
      if (!guidedNow() || onNote(e) || onRules(e)) return;
      e.stopImmediatePropagation(); e.stopPropagation();
      if (e.cancelable && e.type !== "pointermove") e.preventDefault();
      if (e.type === "pointerdown" || (e.type === "touchstart" && !window.PointerEvent)) { setNoteGlow(true); throb(); }
    };
    const blockKey = (e) => {
      if (!guidedNow() || rulesOpen()) return;
      const a = document.activeElement;
      if (a && a.closest && a.closest(".td-special-note") && (e.key === "Enter" || e.key === " " || e.key === "Tab")) return;
      if (e.key === "Tab") return;
      e.stopImmediatePropagation(); e.stopPropagation();
      if (e.cancelable) e.preventDefault();
    };
    const BLOCK = ["pointerdown", "pointerup", "pointermove", "click", "dblclick", "contextmenu", "touchstart", "touchmove", "touchend", "wheel", "mousedown", "mouseup", "gesturestart"];
    BLOCK.forEach((ev) => window.addEventListener(ev, block, { capture: true, passive: false }));
    window.addEventListener("keydown", blockKey, true);
    const onDown = (e) => {
      if (guidedNow() || hallScene() || !noteShown() || noteHeld()) return;
      if (!onNote(e)) dismissSpecialNote();
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      BLOCK.forEach((ev) => window.removeEventListener(ev, block, { capture: true }));
      window.removeEventListener("keydown", blockKey, true);
      document.removeEventListener("pointerdown", onDown, true);
    };
  }, [specialNote, dismissSpecialNote]);
  /* The story's first moment (Nova, the box lid on the store's counter):
     "Open the box" is the lid's only button and the only thing that takes
     a tap; it's plain, not dimmed or lit. Every other tap, drag, wheel and
     key is stopped at the window. A tap anywhere takes the page full
     screen, where the browser can (not an iPhone's), so the corner's
     full-screen switch is hidden here (user: on a brand-new game's first
     screen it's unnecessary; STORY_CSS). */
  const lidLocked = store && !!story && overlay === "lid";
  React.useEffect(() => {
    if (!lidLocked) return undefined;
    const allowed = (e) => !!(e.target && e.target.closest && e.target.closest('[data-testid="tienda-open-box"], [data-fullscreen-toggle]'));
    const block = (e) => {
      if (allowed(e)) return;
      e.stopImmediatePropagation(); e.stopPropagation();
      if (e.cancelable && e.type !== "pointermove") e.preventDefault();
      /* (A touch stopped at its start never becomes a click, so on a
         phone the page is asked to go full screen at the touch's end, a
         moment the browser lets it; a mouse, at its click.) */
      const activation = e.type === "click" || e.type === "touchend" || (e.type === "pointerup" && e.pointerType !== "mouse");
      if (activation && e.isTrusted && autoFullscreenOk() && !document.fullscreenElement && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    };
    const blockKey = (e) => {
      const a = document.activeElement;
      if (e.key === "Tab" || (a && a.closest && a.closest('[data-testid="tienda-open-box"], [data-fullscreen-toggle]'))) return;
      e.stopImmediatePropagation(); e.stopPropagation();
      if (e.cancelable) e.preventDefault();
    };
    const EVENTS = ["pointerdown", "pointerup", "pointermove", "click", "dblclick", "contextmenu", "touchstart", "touchmove", "touchend", "wheel", "mousedown", "mouseup", "gesturestart"];
    EVENTS.forEach((ev) => window.addEventListener(ev, block, { capture: true, passive: false }));
    window.addEventListener("keydown", blockKey, true);
    return () => {
      EVENTS.forEach((ev) => window.removeEventListener(ev, block, { capture: true }));
      window.removeEventListener("keydown", blockKey, true);
    };
  }, [lidLocked]);
  /* The idle nudge (idleNudgeDone above): the clock runs while the lid's
     off and nothing's open over the table (the dock open or shut alike),
     keeping what it had counted through any pause; only a game begun
     means it isn't needed. Once lit, it stays (and grows) until a game
     begins: on the piece while the dock is shut, on Try a Demo Game while it's
     open (and on the phone bar's button). */
  const [idleNudge, setIdleNudge] = React.useState(false);
  const nudgeHere = store && arrival.current !== "cut" && !(story.after && story.after()) && !(story.realities && story.realities());
  // (Shopping in the store before it's bought: a fresh cart each visit.)
  useShoppingVisit(store && !(story.after && story.after()) && !(story.realities && story.realities()));
  React.useEffect(() => {
    if (!nudgeHere || idleNudgeDone || idleNudge) return undefined;
    if (!x.awaitingBegin) { if (lidDone) idleNudgeDone = true; return undefined; }
    if (overlay) return undefined;
    const ms = typeof window.__EC_TEST_NUDGE_MS__ === "number" ? window.__EC_TEST_NUDGE_MS__ : IDLE_NUDGE_MS;
    const t0 = performance.now();
    const id = setTimeout(() => setIdleNudge(true), Math.max(0, ms - idleSpent));
    return () => { clearTimeout(id); idleSpent += performance.now() - t0; };
  }, [nudgeHere, idleNudge, x.awaitingBegin, overlay]);
  React.useEffect(() => {
    if (idleNudge && !x.awaitingBegin) { idleNudgeDone = true; setIdleNudge(false); }
  }, [idleNudge, x.awaitingBegin]);
  // The "Try it!" card's tap (tienda-fx.js): the store's word, then the
  // menu open (as the piece's tap opens it), Try a Demo Game lit.
  /* The store's opening view (tienda-fx.js OPENING_VIEW): told when the
     lid's off, and whether anything's open over the store, so the camera
     only glides back to the table when the player's simply been still. */
  React.useEffect(() => {
    if (store && lidDone && overlay !== "lid") boxOpened();
    storeState({
      story: store,
      lid: overlay === "lid",
      quiet: store && lidDone && x.awaitingBegin && !overlay && x.dockView === "piece" && !(story.after && story.after()) && !(story.realities && story.realities()),
    });
  });
  React.useEffect(() => () => storeState({}), []);
  const tryItLive = React.useRef({});
  tryItLive.current = { ok: store && x.awaitingBegin && !overlay && !(story.after && story.after()) && !(story.realities && story.realities()), openDock: x.openDock };
  React.useEffect(() => {
    if (!store) return undefined;
    let card = null, veil = null, marks = null, refit = null, pen = null;
    const done = () => {
      if (!card) return;
      const c = card; card = null;
      if (veil) { veil.remove(); veil = null; }
      if (marks) { marks.disconnect(); marks = null; }
      if (refit) { window.removeEventListener("resize", refit); refit = null; }
      if (pen) { pen.stop(); pen = null; }
      c.classList.add("off"); setTimeout(() => c.remove(), 400);
      const live = tryItLive.current;
      if (live.openDock) live.openDock();
      setIdleNudge(true);
    };
    const onTry = () => {
      if (card || !tryItLive.current.ok || document.querySelector(".td-special-note")) return;
      if (!document.getElementById("td-tryit-css")) { const st = document.createElement("style"); st.id = "td-tryit-css"; st.textContent = TRY_IT_CSS; document.head.appendChild(st); }
      if (!document.querySelector('link[href*="family=Archivo+Narrow"]')) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?family=Archivo+Narrow:wght@500;600;700&family=Libre+Franklin:wght@500;700;800;900&display=swap"; document.head.appendChild(l); }
      if (!document.querySelector('link[href*="family=Caprasimo"]')) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?family=Caprasimo&display=swap"; document.head.appendChild(l); }
      card = document.createElement("div");
      card.className = "td-tryit"; card.setAttribute("role", "dialog"); card.setAttribute("aria-label", "Try it");
      card.setAttribute("data-testid", "tienda-try-it");
      // A 1970s flyer (user): Big Glutts' logo, the four earth-tone stripes
      // down the side and round the top, and an ad for the game.
      const sheet = document.createElement("div");
      sheet.className = "sheet";
      card.appendChild(sheet);
      sheet.innerHTML = FLYER_HTML + '<span class="ink"></span>';
      sheet.querySelector(".photo").style.backgroundImage = 'url("' + flyerPhotoUrl + '")';
      const since = performance.now();
      card.dataset.since = String(since); // (tests: when it came up)
      const free = () => performance.now() - since >= TRY_IT_HOLD_MS;
      // (Tests: each shake counted as it's asked for, __TD_SHAKES__. Its
      // animation's start event can come seconds late on a slow machine,
      // and a shake restarted before then starts just once.)
      const shake = (e) => {
        e.preventDefault(); e.stopPropagation(); sheet.classList.remove("nudge"); void sheet.offsetWidth; sheet.classList.add("nudge");
        if (typeof window !== "undefined" && window.__EC_TEST_HOOKS__) window.__TD_SHAKES__ = (window.__TD_SHAKES__ || 0) + 1;
      };
      // Only "Let's play!", once it's circled, puts it away (its loop's
      // span, .hit); any other tap on it shakes it, as one beside it does
      // (user). Decided as the finger comes down: a tap begun in the hold
      // is a shake, even if it lifts after.
      const play = (e) => free() && !!(e.target && e.target.closest && e.target.closest(".go"));
      let down = null;
      card.addEventListener("pointerdown", (e) => { e.stopPropagation(); down = play(e); if (!down) shake(e); });
      card.addEventListener("click", (e) => {
        e.stopPropagation();
        const go = down === null ? play(e) : down;
        if (down === null && !go) shake(e);
        down = null;
        if (go) done();
      });
      // (From the keyboard: Enter, Space or Escape, once it's free; a
      // shake before.)
      card.tabIndex = 0;
      card.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " " && e.key !== "Escape") return;
        e.preventDefault(); e.stopPropagation();
        if (free()) done(); else shake(e);
      });
      // A tap beside it: the store behind stays put, the flyer shakes.
      veil = document.createElement("div");
      veil.className = "td-tryit-veil";
      veil.setAttribute("data-testid", "tienda-try-it-veil");
      veil.addEventListener("pointerdown", shake);
      veil.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); });
      sheet.addEventListener("animationend", (e) => { if (e.target === sheet) sheet.classList.remove("nudge"); });
      document.body.appendChild(veil);
      document.body.appendChild(card);
      try { card.focus({ preventScroll: true }); } catch (e) { /* no focus */ }
      // The cut edges, at the sheet's size (and again if it changes: the
      // fonts arriving, the screen turning), and its fit to the screen.
      let markedAt = "";
      const mark = () => {
        card.style.setProperty("--fit", Math.min(1, (window.innerHeight - 20) / Math.max(1, card.offsetHeight)).toFixed(3));
        const w = sheet.offsetWidth, hh = sheet.offsetHeight;
        if (!w || !hh || markedAt === w + "x" + hh) return;
        markedAt = w + "x" + hh;
        const m = flyerMask(w, hh);
        sheet.style.webkitMaskImage = m; sheet.style.maskImage = m;
      };
      mark();
      if (typeof ResizeObserver !== "undefined") { marks = new ResizeObserver(mark); marks.observe(sheet); }
      refit = mark; window.addEventListener("resize", refit);
      // Its "Let's play!" circled, again and again till it's tapped.
      pen = circleGo(sheet.querySelector(".go"), since);
    };
    window.addEventListener(TRY_IT_EVENT, onTry);
    return () => { window.removeEventListener(TRY_IT_EVENT, onTry); if (marks) marks.disconnect(); if (refit) window.removeEventListener("resize", refit); if (pen) pen.stop(); if (veil) veil.remove(); if (card) card.remove(); };
  }, []);
  React.useEffect(() => {
    if (!idleNudge) return undefined;
    let css = document.getElementById("td-nudge-css");
    if (!css) { css = document.createElement("style"); css.id = "td-nudge-css"; css.textContent = NUDGE_CSS; document.head.appendChild(css); }
    document.documentElement.classList.add("td-idle-nudge");
    /* The halo: the dock's mount is clipped to the piece's outline (for
       taps), so the glow round it is its own layer just behind, kept on
       the piece as it moves and gone while the dock is open. */
    const aura = document.createElement("div");
    aura.className = "td-dock-aura";
    aura.dataset.testid = "tienda-dock-aura";
    document.body.appendChild(aura);
    let raf = 0;
    const litAt = performance.now();
    const growMs = typeof window.__EC_TEST_NUDGE_GROW_MS__ === "number" ? window.__EC_TEST_NUDGE_GROW_MS__ : NUDGE_GROW_MS;
    const root = document.documentElement;
    let lastG = -1;
    const follow = () => {
      // How far it's grown (0 when lit, 1 after growMs), eased in.
      const u = Math.min(1, (performance.now() - litAt) / growMs), g = u * u * (3 - 2 * u);
      if (Math.abs(g - lastG) > 0.005) { lastG = g; root.style.setProperty("--td-nudge-g", g.toFixed(3)); aura.dataset.grow = g.toFixed(2); }
      const m = document.querySelector("[data-dock-piece]");
      const r = m && m.getBoundingClientRect();
      if (r && r.width) {
        const d = Math.min(r.width, r.height) * (0.92 + 0.95 * g);
        aura.style.left = `${r.left + r.width / 2 - d / 2}px`;
        aura.style.top = `${r.top + r.height / 2 - d / 2}px`;
        aura.style.width = aura.style.height = `${d}px`;
        const ms = getComputedStyle(m);
        aura.style.visibility = +ms.opacity > 0.5 && ms.display !== "none" ? "visible" : "hidden";
      } else aura.style.visibility = "hidden";
      raf = requestAnimationFrame(follow);
    };
    follow();
    return () => { cancelAnimationFrame(raf); aura.remove(); root.classList.remove("td-idle-nudge"); root.style.removeProperty("--td-nudge-g"); };
  }, [idleNudge]);
  const selRef = React.useRef(null);
  if (!selRef.current) selRef.current = keptOrder ? cloneSelections(keptOrder) : defaultSelections();
  // Home, confused, with the order: the pieces are on the table already
  // (as if they'd been in the box all along): the game set up from it,
  // once the scene change has faded up.
  React.useEffect(() => {
    if (!home || !deliverHome) return undefined;
    const sel = deliverHome;
    deliverHome = null;
    const id = setTimeout(() => beginCustomGame(sel, x, (s2) => { selRef.current = s2; setOverlay("order"); }, { labels: TIENDA_VARIANT_LABELS }), 2400);
    return () => clearTimeout(id);
  }, []);
  React.useEffect(() => { if (!x.awaitingBegin && overlay && overlay !== "clerk") setOverlay(null); }, [x.awaitingBegin]);
  React.useEffect(() => {
    if (!store) return undefined;
    const onClerk = () => setOverlay("clerk");
    window.addEventListener("el-cabeza:clerk", onClerk);
    // Back after the whole story there's no game here to play: the clerk
    // comes over on his own a moment after you walk in (once the scene
    // change has faded up).
    // (And always when you walk in with a special order stamped at home:
    // that trip is for him, whatever else the story's record says.)
    const auto = ((story.after && story.after()) || orderInHand) && !confusedAtClerk ? setTimeout(onClerk, 3200) : null;
    return () => { window.removeEventListener("el-cabeza:clerk", onClerk); if (auto) clearTimeout(auto); };
  }, []);
  React.useEffect(() => { ensurePaper(); ensureAgedPaper(); }, []);
  // The story fades this place's sound out as it leaves (story.bindAudio).
  React.useEffect(() => { if (story && story.bindAudio) story.bindAudio(x.audio); }, []);
  /* Arriving by a scene change, the place's own sound comes up with it:
     the store's (unless the lid is on, whose "Open the box" brings it, as
     on the first visit) or the room's. If the browser holds the sound back
     until a tap, the next tap brings it. */
  React.useEffect(() => {
    if (!arrival.current || arrival.current === "fresh" || !x.audio) return undefined;
    const start = () => {
      try {
        if (store && x.audio.startStore) x.audio.startStore();
        else if (home && x.audio.ensureStarted) x.audio.ensureStarted();
      } catch (e) { /* no sound here */ }
    };
    start();
    document.addEventListener("pointerdown", start, { once: true, capture: true });
    return () => document.removeEventListener("pointerdown", start, { capture: true });
  }, []);
  return {
    ...x,
    story,
    // Back at the store after the story: no game on the table (the phone
    // bar shows only the purchase).
    noGame: !!(store && story.after && story.after()),
    // Over the clerk's scene the corner's full-screen switch still works
    // (user: couldn't maximize during the dialogue); the other corner
    // buttons are hidden there (STORY_CSS).
    // (Over the box lid too: it's the one other thing there that takes a tap.)
    cornerControlsZ: overlay === "clerk" || overlay === "lid" ? 1250 : undefined,
    // In the store a tap always puts full screen back, even after the
    // player came out of it (user: "These pages during the tutorial or in
    // Tienda should always auto-maximize"; the chassis's full screen).
    fullscreenAlways: store || !story,
    tiendaOverlay: overlay,
    openOrderForm: () => { x.audio && x.audio.playRulesOpen && x.audio.playRulesOpen(); if (specialNote && !store && specialOpen) dismissSpecialNote(); setOverlay(store || !specialOpen ? "catalog" : "order"); },
    openCustomRules: () => { if (specialOpen) { if (specialNote) dismissSpecialNote(); setOverlay("order"); } },
    closeOverlay: () => setOverlay(null),
    reopenOrder: (sel) => { if (sel) selRef.current = sel; setOverlay(store || !specialOpen ? "catalog" : "order"); },
    specialOpen,
    specialNote,
    noteGlow,
    lidLocked,
    dismissSpecialNote,
    selRef,
    // The PA's moments in the store, the first visit only (tienda-shopping.js).
    shopPA: nudgeHere,
  };
}

/* In the store before the game's bought (Nova's story), what sells it
   (user: nothing about orders or rules there): the cart once one's in
   it, and the store's PA (tienda-shopping.js), over whatever else is up. */
export function renderExtraOverlays(x) {
  const rest = renderOverlaysHere(x);
  if (!x || !x.story || x.story.mode !== "store" || (x.story.after && x.story.after()) || (x.story.realities && x.story.realities())) return rest;
  const quiet = !!x.tiendaOverlay;
  const shop = [
    !quiet && h(ShopCorner, { key: "shop", audio: x.audio, onPurchase: x.story.onPurchase }),
    h(StorePA, { key: "pa", active: !!x.shopPA && !quiet, game: x.game, audio: x.audio, onPurchase: x.story.onPurchase }),
  ];
  return [...shop, ...(Array.isArray(rest) ? rest : rest ? [rest] : [])].filter(Boolean);
}
function renderOverlaysHere(x) {
  if (!x) return null;
  const store = !!x.story && x.story.mode === "store";
  // In a game: the game's rules are the corner menu's (the chassis's; in
  // the store, the sales slip, tienda.js's cornerMenu).
  if (x.isPlaying && !x.awaitingBegin) return null;
  if (store && x.tiendaOverlay === "clerk") {
    return h(ClerkScene, {
      key: "clerk", audio: x.audio,
      onStay: () => x.closeOverlay(),
      onGoHome: () => { x.closeOverlay(); goHomeConfused(x.story); },
    });
  }
  // Stayed a while after the scene, in the store with no game in it: the
  // way home, a slip at the top.
  if (store && x.story.after && x.story.after() && confusedAtClerk && !x.tiendaOverlay) {
    return h("div", { key: "leave", className: "td-offer", "data-testid": "tienda-leave", role: "status" },
      h(Style),
      h("span", null, "Nobody here has heard of it."),
      h("button", { type: "button", className: "td-btn td-primary", "data-testid": "tienda-leave-go-home", onClick: () => { x.audio && x.audio.playSelect && x.audio.playSelect(); goHomeConfused(x.story); } }, orderInHand ? "Go home, confused\u2026 with your form" : "Go home, confused."));
  }
  // A game in the store played to the end (or ended): the clerk's offer.
  if (store && !x.awaitingBegin && x.game && (x.game.status === "finished" || x.game.status === "ended")) return h(PurchaseOffer, { key: "offer", story: x.story, audio: x.audio });
  const note = x.specialNote && x.awaitingBegin && (!x.tiendaOverlay || x.tiendaOverlay === "lid")
    ? h("button", {
        type: "button", key: "special-note", "data-testid": "tienda-special-note",
        // The first time through, lit in the Singularity's blue once a tap
        // has missed it: it's where the special-order scene starts (user).
        className: x.noteGlow ? "td-special-note td-sing-glow" : "td-special-note",
        title: "Open the catalog's order form",
        // (When it came up: it's held a moment, noteHeld.)
        ref: (el) => { if (el && !el.dataset.since) el.dataset.since = String(performance.now()); },
        // Taken up: straight to the order form (from the box's lid too).
        onClick: () => {
          if (noteHeld()) return;
          x.dismissSpecialNote();
          if (x.tiendaOverlay === "lid") { lidDone = true; x.audio && x.audio.startStore && x.audio.startStore(); }
          x.audio && x.audio.playRulesOpen && x.audio.playRulesOpen();
          x.openCustomRules();
        },
      },
        h(Style),
        h("b", null, "Special orders now open"),
        h("span", null, "New pieces, new rules, new boards, from the catalog."),
        h("span", { className: "td-special-go" }, "Order from the catalog \u203a"))
    : null;
  if (!x.tiendaOverlay || !x.awaitingBegin) return note;
  if (x.tiendaOverlay === "lid") {
    return [h(BoxLid, {
      key: "lid",
      locked: !!x.lidLocked,
      onOpen: () => { lidDone = true; x.audio && x.audio.startStore && x.audio.startStore(); x.closeOverlay(); },
      onOrder: () => { lidDone = true; x.audio && x.audio.startStore && x.audio.startStore(); x.openOrderForm(); },
      orderLabel: store || !x.specialOpen ? "See the pieces" : "Custom rules",
      audio: x.audio,
    }), note];
  }
  if (x.tiendaOverlay === "catalog") {
    return h(PieceCatalog, {
      key: "catalog",
      audio: x.audio,
      onClose: () => { x.audio && x.audio.playRulesClose && x.audio.playRulesClose(); x.closeOverlay(); },
      // (Not for a new player before the first game's walkthrough, the
      // chassis's firstLook; user: "Purchase and bring home should not be
      // available unless they have already gone through the tutorial and
      // played the game a little bit first.")
      onPurchase: store && !x.firstLook ? () => { x.closeOverlay(); x.story.onPurchase(); } : null,
      specialOpen: !!x.specialOpen,
      onSpecialOrder: () => { x.audio && x.audio.playSelect && x.audio.playSelect(); x.openCustomRules(); },
    });
  }
  // Where the order goes: the first time through, to the store (guided);
  // after that, at home, it's delivered; in the store, the demonstration.
  const guided = !!(x.story && x.story.mode === "home" && x.story.guided && x.story.guided() && x.story.onOrderAtStore);
  const where = guided ? "guided" : x.story && x.story.mode === "home" ? "home" : "store";
  return h(OrderForm, {
    key: "order",
    initial: x.selRef.current,
    onChange: (s) => { x.selRef.current = s; },
    onCancel: () => { x.audio && x.audio.playRulesClose && x.audio.playRulesClose(); x.closeOverlay(); },
    onPlace: guided
      ? (sel) => { orderInHand = cloneSelections(sel); keptOrder = cloneSelections(sel); loadFaces("comic"); x.story.onOrderAtStore(); }
      : (sel) => { if (where === "home") keptOrder = cloneSelections(sel); beginCustomGame(sel, x, (s) => x.reopenOrder && x.reopenOrder(s), { labels: TIENDA_VARIANT_LABELS }); },
    audio: x.audio,
    where,
    x,
  });
}

/* ------------------------------------------------------------ shared look */

const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Symbols+2&text=%E2%98%9E&display=swap');
  .td-layer { position: fixed; inset: 0; z-index: 1200; display: flex; align-items: center; justify-content: center;
    padding: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
    background: rgba(26,18,11,0.62); overflow: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain;
    transition: background 0.7s ease; }
  .td-layer * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  .td-btn { min-height: 48px; padding: 0 18px; border-radius: 2px; cursor: pointer; font: 800 clamp(13px, 1.4vw + 9px, 15px)/1 ${FRANKLIN};
    letter-spacing: 0.1em; text-transform: uppercase; display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    transition: transform 0.08s ease, background-color 0.15s ease; }
  .td-btn:active { transform: translateY(1px); }
  .td-btn:focus-visible, .td-check input:focus-visible + .td-box, .td-qty button:focus-visible { outline: 3px solid ${RED}; outline-offset: 2px; }
  .td-primary { background: ${RED}; color: #F4EEDC; border: 1px solid #6B2A22; box-shadow: 0 2px 0 #5A231C; }
  .td-primary:disabled { background: #9C8E7C; border-color: #7A6C5A; box-shadow: none; cursor: default; }
  .td-plain { background: transparent; color: ${INK}; border: 1.5px solid ${INK}; }
  @media (hover: hover) { .td-primary:not(:disabled):hover { background: #B24A3C; } .td-plain:hover { background: rgba(46,33,24,0.08); } }

  /* The lid. Landscape: photograph left, lettering right. Tall screens:
     photograph on top. */
  .td-lid { position: relative; width: min(900px, 100%); display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
    background: #3B2618; color: #EFE4CB; border-radius: 3px; box-shadow: 0 2px 0 #24160c, 0 28px 70px rgba(10,6,3,0.6);
    transform-origin: 50% 0%; transition: transform 0.85s cubic-bezier(0.55, 0, 0.3, 1), opacity 0.6s ease 0.25s; }
  .td-lid::before { content: ""; position: absolute; inset: 7px; border: 1px solid rgba(211,161,59,0.55); pointer-events: none; }
  .td-photo { position: relative; margin: 18px 0 18px 18px; border: 3px solid #D3A13B; min-height: 240px; background: #5C3A21 center / cover no-repeat; }
  .td-lettering { padding: clamp(18px, 3vw, 34px); display: flex; flex-direction: column; justify-content: center; gap: clamp(8px, 1.4vh, 14px); }
  .td-title { margin: 0; font: 700 clamp(40px, 6.2vw, 72px)/0.95 ${BODONI}; letter-spacing: 0.02em; color: #EFE4CB; }
  .td-tag { font: italic 500 clamp(15px, 1.6vw, 19px)/1.3 ${BODONI}; color: #E3D3B2; }
  .td-rule { height: 3px; width: 64%; background: #D3A13B; }
  .td-small { font: 700 clamp(11px, 1vw, 12.5px)/1.5 ${FRANKLIN}; letter-spacing: 0.14em; text-transform: uppercase; color: #D3A13B; }
  .td-body { font: 400 clamp(13px, 1.1vw, 15px)/1.5 ${FRANKLIN}; color: #E9DCC0; max-width: 34em; }
  .td-sticker { position: absolute; top: 14px; right: 16px; background: #F4EFE2; color: #6B2A22; padding: 6px 10px 5px; font: 700 clamp(15px, 1.5vw, 18px)/1 ${COURIER};
    transform: rotate(3deg); box-shadow: 0 1px 2px rgba(0,0,0,0.35); border: 1px dashed rgba(107,42,34,0.35); }
  .td-lid-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 6px; }
  .td-lid-actions .td-plain { color: #EFE4CB; border-color: rgba(239,228,203,0.8); }
  @media (hover: hover) { .td-lid-actions .td-plain:hover { background: rgba(239,228,203,0.1); } }
  .td-opening .td-lid { transform: perspective(1400px) translateY(-18vh) rotateX(38deg) scale(1.04); opacity: 0; }
  .td-opening { background: rgba(26,18,11,0); pointer-events: none; }
  @media (max-aspect-ratio: 5/6), (max-width: 620px) {
    .td-lid { grid-template-columns: minmax(0, 1fr); }
    .td-photo { margin: 14px 14px 0; min-height: 0; height: min(34dvh, 58vw); }
    .td-lid-actions .td-btn { flex: 1 1 100%; }
  }
  @media (max-height: 460px) and (orientation: landscape) {
    .td-photo { min-height: 0; }
    .td-title { font-size: clamp(30px, 5vw, 44px); }
    .td-body { display: none; }
  }

  /* The order form: a catalog page, cream stock, printed in brown-black
     with a red second colour, filled in by hand. */
  .td-form { position: relative; width: min(760px, 100%); max-height: calc(100dvh - 24px); display: flex; flex-direction: column;
    background-color: ${PAPER}; background-image: var(--tienda-paper); color: ${INK}; border-radius: 2px;
    box-shadow: 0 1px 0 #d8ccb0, 0 24px 60px rgba(10,6,3,0.55); }
  /* Kept since 1975 (user: "a slightly dated look"): the stock gone
     cream-yellow, darker toward the edges where the air got at it (and
     the top corner that was thumbed), foxed here and there, the gutter's
     shadow down the bound side; the ink soft and a touch spread into the
     fibres, the solids not quite solid, the photographs faded warm. */
  .td-form {
    background-color: #EBDDBC;
    background-image:
      linear-gradient(90deg, rgba(120,86,44,0.16), rgba(120,86,44,0.05) 14px, transparent 34px),
      radial-gradient(ellipse 50% 32% at 100% 0%, rgba(170,120,52,0.16), transparent 72%),
      radial-gradient(ellipse 45% 30% at 0% 100%, rgba(160,114,50,0.12), transparent 72%),
      var(--tienda-paper, linear-gradient(transparent, transparent));
    background-size: auto, auto, auto, auto;
    box-shadow: inset 0 0 0 1px rgba(128,92,44,0.18), inset 0 0 26px rgba(168,122,56,0.30), inset 0 0 80px rgba(180,138,70,0.12),
      0 1px 0 #d2c19c, 0 24px 60px rgba(10,6,3,0.55);
    text-shadow: 0 0 0.5px rgba(46,33,24,0.55);
  }
  /* The foxing and the uneven yellowing are in the paper, so they ride
     with it as the page scrolls (attachment: local), not on the frame. */
  .td-form .td-form-scroll { background-image: var(--tienda-aged, none); background-size: 384px 384px; background-attachment: local; }
  .td-form .td-sec-h { background-color: #33251B; background-image: var(--tienda-ink-wear, none); background-size: 160px 160px; text-shadow: none; }
  /* The foot of the page, where the totals and buttons stay: the same
     aged stock, toned at the bottom edge, not a clean new strip. */
  .td-form .td-foot {
    background-color: rgba(233,219,186,0.97);
    background-image:
      linear-gradient(90deg, rgba(120,86,44,0.14), transparent 34px),
      radial-gradient(ellipse 48% 90% at 0% 100%, rgba(160,114,50,0.14), transparent 72%),
      var(--tienda-aged, linear-gradient(transparent, transparent));
    background-size: auto, auto, 384px 384px;
    background-position: 0 0, 0 0, 0 100%;
    box-shadow: inset 0 -16px 24px -14px rgba(160,112,48,0.32);
  }
  .td-form .td-primary { background-color: #9A3B30; text-shadow: none; }
  /* (That red outranked .td-primary:disabled, so a button that couldn't
     order still looked ready, and lit: user, "the button at the bottom is
     highlighted, but when you click on it, nothing happens".) */
  .td-form .td-primary:disabled, .td-form .td-primary.td-off, .td-form .td-primary.td-off:hover { background-color: #9C8E7C; border-color: #7A6C5A; box-shadow: none; }
  .td-fit.td-flash { animation: tdFitFlash 1.3s ease-out; }
  @keyframes tdFitFlash { 0%, 35% { background: rgba(163,63,51,0.3); box-shadow: 0 0 0 4px rgba(163,63,51,0.35); } 100% { background: rgba(163,63,51,0.06); box-shadow: 0 0 0 0 rgba(163,63,51,0); } }
  @media (prefers-reduced-motion: reduce) { .td-fit.td-flash { animation: none; } }
  .td-fit-link { padding: 0; border: none; background: none; font: inherit; font-weight: 700; color: ${RED}; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; text-align: left; }
  .td-form .td-photo-btn img { filter: sepia(0.28) saturate(0.82) contrast(0.94) brightness(1.02); }
  /* Special orders at the catalog's foot: faded type until they open. */
  .td-special { display: block; margin: 16px 4px 6px; padding: 10px 0 2px; border-top: 1px dashed rgba(46,33,24,0.35);
    font: 400 12.5px/1.45 ${COURIER}; color: rgba(46,33,24,0.42); text-align: left; background: transparent; }
  .td-special b { font-weight: 700; letter-spacing: 0.04em; }
  button.td-special-open { all: unset; display: block; box-sizing: border-box; width: calc(100% - 8px); margin: 16px 4px 6px; padding: 10px 0 2px;
    border-top: 1px dashed rgba(163,63,51,0.5); font: 400 12.5px/1.45 ${COURIER}; color: ${INK}; cursor: pointer; }
  button.td-special-open u { color: ${RED}; font-weight: 700; }
  button.td-special-open:focus-visible { outline: 3px solid ${RED}; outline-offset: 2px; }
  /* The one-time note that special orders are open. */
  .td-special-note { position: fixed; left: 50%; top: calc(14px + env(safe-area-inset-top)); transform: translateX(-50%); z-index: 1250;
    max-width: min(92vw, 460px); padding: 9px 14px; background: #EFE6CD; color: ${INK}; border: 1.5px solid ${INK};
    box-shadow: 0 6px 18px rgba(10,6,3,0.4); font: 400 13px/1.4 ${COURIER}; cursor: pointer; animation: tdNoteIn 0.5s ease both; }
  .td-special-note { display: flex; flex-direction: column; align-items: center; gap: 3px; text-align: center; }
  .td-special-note b { color: ${RED}; letter-spacing: 0.06em; text-transform: uppercase; font-family: ${FRANKLIN}; font-size: 13px; }
  .td-special-note .td-special-go { animation: td-go-in 0.5s ease ${NOTE_HOLD_MS}ms both; }
  @keyframes td-go-in { from { opacity: 0; } to { opacity: 1; } }
  .td-special-note .td-special-go { margin-top: 4px; padding: 5px 12px; border: 1.5px solid ${INK}; background: ${INK}; color: #EFE6CD;
    font: 700 11px/1 ${FRANKLIN}; letter-spacing: 0.1em; text-transform: uppercase; }
  .td-special-note:hover .td-special-go, .td-special-note:focus-visible .td-special-go { background: ${RED}; border-color: ${RED}; }
  @keyframes tdNoteIn { from { opacity: 0; transform: translate(-50%, -8px); } to { opacity: 1; transform: translate(-50%, 0); } }
  /* The Singularity's blue, round what leads into the special order the
     first time through (the note, the form's button): a halo that breathes. */
  .td-special-note.td-sing-glow { animation: tdSingGlow 2.4s ease-in-out infinite; }
  button.td-btn.td-sing-glow { animation: tdSingGlow 2.4s ease-in-out infinite; }
  /* The story's lid: "Open the box" waits (a tap on it is a tap that
     missed); "See the pieces", lit, throbs at each miss. */
  button.td-btn.td-locked { opacity: 0.45; cursor: not-allowed; }
  button.td-btn.td-sing-glow.td-throb { animation: tdBtnThrob 1s cubic-bezier(0.2, 0.7, 0.3, 1) both, tdSingGlow 2.4s ease-in-out 1s infinite; }
  @keyframes tdBtnThrob {
    0% { transform: scale(1); box-shadow: 0 0 0 2px rgba(150,232,255,0.95), 0 0 18px 5px rgba(102,217,255,0.7), 0 0 42px 12px rgba(140,110,255,0.36); }
    22% { transform: scale(1.1); box-shadow: 0 0 0 4px rgba(200,244,255,1), 0 0 30px 10px rgba(102,217,255,0.95), 0 0 80px 28px rgba(140,110,255,0.6); }
    48% { transform: scale(0.98); }
    68% { transform: scale(1.03); }
    100% { transform: scale(1); box-shadow: 0 0 0 1.5px rgba(102,217,255,0.75), 0 0 10px 2px rgba(102,217,255,0.45), 0 0 26px 6px rgba(140,110,255,0.22); }
  }
  @media (prefers-reduced-motion: reduce) { button.td-btn.td-sing-glow.td-throb { animation: none; } }
  /* A tap anywhere else, the first time through: a throb, higher and
     brighter than the breathing (user), then back to breathing. */
  .td-special-note.td-sing-glow.td-throb { animation: tdSingThrob 1s cubic-bezier(0.2, 0.7, 0.3, 1) both, tdSingGlow 2.4s ease-in-out 1s infinite; }
  @keyframes tdSingThrob {
    0% { transform: translateX(-50%) scale(1); box-shadow: 0 0 0 2px rgba(150,232,255,0.95), 0 0 18px 5px rgba(102,217,255,0.7), 0 0 42px 12px rgba(140,110,255,0.36), 0 6px 18px rgba(10,6,3,0.4); }
    22% { transform: translateX(-50%) scale(1.09); box-shadow: 0 0 0 4px rgba(200,244,255,1), 0 0 34px 12px rgba(102,217,255,0.95), 0 0 90px 34px rgba(140,110,255,0.6), 0 10px 24px rgba(10,6,3,0.45); }
    48% { transform: translateX(-50%) scale(0.985); }
    68% { transform: translateX(-50%) scale(1.03); box-shadow: 0 0 0 2.5px rgba(170,236,255,0.95), 0 0 24px 8px rgba(102,217,255,0.8), 0 0 56px 18px rgba(140,110,255,0.42), 0 6px 18px rgba(10,6,3,0.4); }
    100% { transform: translateX(-50%) scale(1); box-shadow: 0 0 0 1.5px rgba(102,217,255,0.75), 0 0 10px 2px rgba(102,217,255,0.45), 0 0 26px 6px rgba(140,110,255,0.22), 0 6px 18px rgba(10,6,3,0.4); }
  }
  @keyframes tdSingGlow {
    0%, 100% { box-shadow: 0 0 0 1.5px rgba(102,217,255,0.75), 0 0 10px 2px rgba(102,217,255,0.45), 0 0 26px 6px rgba(140,110,255,0.22), 0 6px 18px rgba(10,6,3,0.4); }
    50% { box-shadow: 0 0 0 2px rgba(150,232,255,0.95), 0 0 18px 5px rgba(102,217,255,0.7), 0 0 42px 12px rgba(140,110,255,0.36), 0 6px 18px rgba(10,6,3,0.4); }
  }
  /* Waiting for something to be ordered: dimmer, the glow slower. */
  button.td-btn.td-wait { opacity: 0.62; cursor: not-allowed; animation-duration: 4s; }
  .td-nudge { flex-basis: 100%; margin: 8px 0 0; padding: 7px 10px; background: #FFF6D8; color: ${INK}; border: 1.5px solid ${RED};
    font: 700 12.5px/1.35 ${FRANKLIN}; text-align: center; animation: tdNudge 0.35s ease both; }
  @keyframes tdNudge { 0% { opacity: 0; transform: translateX(0); } 20% { opacity: 1; transform: translateX(-6px); } 40% { transform: translateX(5px); } 60% { transform: translateX(-3px); } 100% { transform: none; } }
  @media (prefers-reduced-motion: reduce) { .td-special-note.td-sing-glow, .td-special-note.td-sing-glow.td-throb, button.td-btn.td-sing-glow { animation: none; box-shadow: 0 0 0 2px rgba(102,217,255,0.9), 0 0 16px 4px rgba(102,217,255,0.55); } .td-nudge { animation: none; } }
  .td-form-scroll { position: relative; overflow: auto; -webkit-overflow-scrolling: touch; padding: clamp(14px, 3vw, 28px) clamp(14px, 3.4vw, 32px) 8px; }
  .td-form-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 6px 16px; border-bottom: 3px solid ${INK}; padding-bottom: 8px; }
  .td-form-title { margin: 0; font: 900 clamp(26px, 4.4vw, 40px)/0.95 ${FRANKLIN}; letter-spacing: 0.02em; }
  .td-form-sub { font: 700 clamp(10.5px, 1.2vw, 12px)/1.4 ${FRANKLIN}; letter-spacing: 0.14em; text-transform: uppercase; color: ${RED}; }
  .td-form-note { font: 400 clamp(12px, 1.2vw, 13px)/1.4 ${COURIER}; }
  .td-sec { margin-top: 18px; }
  .td-all { margin-top: 10px; border-bottom: 2px solid rgba(46,33,24,0.45); }
  .td-sec-h { display: flex; align-items: baseline; gap: 10px; font: 800 clamp(13px, 1.5vw, 15px)/1.2 ${FRANKLIN}; letter-spacing: 0.12em; text-transform: uppercase;
    background: ${INK}; color: ${PAPER}; padding: 6px 10px; }
  .td-sec-h { flex-wrap: wrap; }
  .td-sec-h small { font: 400 12px/1.3 ${COURIER}; letter-spacing: 0; text-transform: none; opacity: 0.85; }
  @media (max-width: 560px) { .td-sec-h small { flex: 1 1 100%; } }
  .td-row { display: grid; grid-template-columns: 64px 5.2em minmax(0, 1fr) 4em auto; align-items: center; gap: 10px; padding: 6px 4px; border-bottom: 1px solid rgba(46,33,24,0.3); min-height: 52px; }
  /* A piece's photograph: tap it to inspect the piece in 3-D. */
  .td-photo-btn { position: relative; width: 64px; height: 58px; padding: 0; border: none; background: transparent; cursor: zoom-in; border-radius: 2px; }
  .td-photo-btn img { width: 100%; height: 100%; object-fit: contain; display: block; transition: transform 0.15s ease; }
  .td-photo-btn .td-photo-wait { position: absolute; inset: 14px 16px; border: 1.5px dashed rgba(46,33,24,0.3); }
  .td-photo-btn .td-3d { position: absolute; right: 0; bottom: 2px; font: 800 9px/1 ${FRANKLIN}; font-style: normal; letter-spacing: 0.06em; color: ${RED}; background: ${PAPER}; padding: 1px 2px; }
  .td-photo-btn:focus-visible { outline: 3px solid ${RED}; outline-offset: 1px; }
  @media (hover: hover) { .td-photo-btn:hover img { transform: translateY(-2px) scale(1.05); } }
  /* Taken up: its place on the page is an empty, dashed spot. */
  .td-photo-btn[data-viewing="true"] img, .td-photo-btn[data-viewing="true"] .td-3d { visibility: hidden; }
  .td-photo-btn[data-viewing="true"] { outline: 1.5px dashed rgba(46,33,24,0.55); outline-offset: -5px; }
  /* The board: a diagram, and its width and length. */
  .td-board { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 10px 18px; align-items: center; padding: 10px 4px 4px; }
  .td-diagram { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 110px; }
  .td-diagram-board { position: relative; box-sizing: content-box !important; border: 4px solid #4E2F1A; box-shadow: 0 1px 2px rgba(20,12,6,0.35);
    background: repeating-conic-gradient(#C49A62 0 25%, #6E4428 0 50%); transition: width 0.2s ease, height 0.2s ease; }
  .td-home { position: absolute; left: 0; right: 0; }
  .td-home-far { top: 0; background: rgba(244,232,205,0.6); }
  .td-home-near { bottom: 0; background: rgba(36,19,10,0.6); }
  .td-diagram figcaption { font: 700 13px/1 ${COURIER}; }
  .td-dim { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 52px; border-bottom: 1px solid rgba(46,33,24,0.3); }
  .td-fit { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; margin: 4px 0; padding: 8px 10px;
    border: 1.5px solid ${RED}; color: ${RED}; font: 700 13px/1.35 ${COURIER}; background: rgba(163,63,51,0.06); }
  .td-fit .td-btn { min-height: 44px; color: ${RED}; border-color: ${RED}; font-size: 12px; }
  .td-cat { font: 400 12px/1.2 ${COURIER}; color: #6E5D4A; }
  .td-desc { font: 700 clamp(14px, 1.5vw, 16px)/1.25 ${FRANKLIN}; }
  .td-desc span { display: block; font: 400 12.5px/1.3 ${FRANKLIN}; color: #6E5D4A; }
  .td-price { font: 400 13px/1 ${COURIER}; text-align: right; }
  .td-qty { display: flex; align-items: center; gap: 4px; }
  .td-qty button { width: 44px; height: 44px; border: 1.5px solid ${INK}; background: transparent; color: ${INK}; font: 700 22px/1 ${COURIER}; cursor: pointer; border-radius: 2px; }
  .td-qty button:disabled { opacity: 0.3; cursor: default; }
  .td-qty output { width: 2.2em; height: 44px; display: flex; align-items: center; justify-content: center; font: 700 22px/1 ${COURIER}; color: #1F3A6B;
    border-bottom: 1.5px solid ${INK}; }
  .td-total { display: flex; justify-content: space-between; gap: 10px; padding: 8px 4px; font: 700 13px/1.3 ${COURIER}; }
  .td-check { display: grid; grid-template-columns: 34px minmax(0, 1fr); gap: 10px; align-items: start; padding: 10px 4px; border-bottom: 1px solid rgba(46,33,24,0.3); cursor: pointer; min-height: 52px; }
  .td-check input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  /* (Under .td-check: the notes' .td-check span outranked a bare .td-box,
     so the X came out small, brown and in the top-left corner.) */
  .td-check .td-box { width: 30px; height: 30px; border: 2px solid ${INK}; display: flex; align-items: center; justify-content: center; font: 700 26px/1 ${COURIER}; color: #1F3A6B; background: rgba(255,255,255,0.25); }
  /* (Its X drawn, CHECK_X: in the middle whatever the phone's fonts.) */
  .td-check .td-box .td-x { display: block; flex: none; }
  .td-check b { display: block; font: 700 clamp(14px, 1.5vw, 16px)/1.25 ${FRANKLIN}; }
  .td-check span { display: block; font: 400 13px/1.35 ${FRANKLIN}; color: #5A4A38; }
  .td-sizes { display: flex; flex-wrap: wrap; gap: 8px; padding: 10px 4px; }
  .td-size { min-width: 88px; min-height: 48px; border: 1.5px solid ${INK}; background: transparent; color: ${INK}; font: 700 16px/1 ${COURIER}; cursor: pointer; border-radius: 2px; }
  .td-size[aria-pressed="true"] { background: ${INK}; color: ${PAPER}; }
  .td-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 12px clamp(14px, 3.4vw, 32px) max(12px, env(safe-area-inset-bottom));
    border-top: 3px double ${INK}; background: rgba(239,230,205,0.96); }
  .td-foot-total { font: 700 12.5px/1.35 ${COURIER}; }
  .td-foot-total b { color: ${RED}; }
  .td-foot-btns { display: flex; flex-wrap: wrap; gap: 8px; }
  .td-stamp { position: absolute; top: 58px; right: clamp(14px, 4vw, 36px); transform: rotate(-8deg); border: 2px solid rgba(163,63,51,0.7); color: rgba(163,63,51,0.75);
    font: 800 11px/1.2 ${FRANKLIN}; letter-spacing: 0.16em; padding: 4px 8px; text-transform: uppercase; pointer-events: none; }
  @media (max-width: 420px) {
    .td-board { grid-template-columns: minmax(0, 1fr); }
  }
  @media (max-width: 560px) {
    .td-row { grid-template-columns: 56px minmax(0, 1fr) auto; }
    .td-photo-btn { width: 56px; height: 52px; }
    .td-cat, .td-price { display: none; }
    .td-foot-btns { width: 100%; }
    .td-foot-btns .td-btn { flex: 1 1 auto; }
    .td-stamp { display: none; }
  }
  @media (prefers-reduced-motion: reduce) {
    .td-lid, .td-layer, .td-btn { transition: none !important; }
    .td-opening .td-lid { transform: none; }
  }
`;
const MORE_CSS = `
  .td-sub { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin: 0 0 4px 44px; padding: 8px 10px; border-left: 2px solid rgba(46,33,24,0.45);
    background: rgba(46,33,24,0.04); }
  .td-sub-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; width: 100%; }
  .td-sub-h { font: 700 11.5px/1.2 ${FRANKLIN}; letter-spacing: 0.12em; text-transform: uppercase; min-width: 7.5em; }
  .td-sub-val { font: 400 12.5px/1.35 ${COURIER}; color: #1F3A6B; flex: 1 1 12em; }
  /* How the black holes work, as they're set, and the switch under two
     sets: a box of the form's own, inside the settings. */
  .td-sub-explain { margin: 0; font: 400 12.5px/1.45 ${COURIER}; color: ${INK}; max-width: 62ch; }
  .td-sub .td-check { width: 100%; padding: 4px 0; min-height: 44px; border-bottom: none; }
  .td-small-btn { min-height: 44px; padding: 0 14px; font-size: 12px; }
  .td-info { display: inline-block; margin-top: 4px; padding: 6px 0; min-height: 32px; border: none; background: transparent; color: ${RED};
    font: 700 12px/1.2 ${COURIER}; text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }
  .td-info:focus-visible { outline: 3px solid ${RED}; outline-offset: 2px; }
  .td-warn { display: flex; align-items: center; gap: 10px; margin: 0 0 6px 44px; padding: 6px 10px; font: 700 12.5px/1.4 ${COURIER}; color: ${RED}; border-left: 2px solid ${RED}; background: rgba(163,63,51,0.06); }
  /* Its pointing hand (user: far too small to read; Courier has none, so a
     phone drew a speck from whatever font it found): a symbol face that
     draws it whole (just that glyph fetched), at over twice the line, not
     bold (made bold it smudges); the words beside it, not under it. */
  .td-warn-hand { flex: none; font: 400 30px/1 'Noto Sans Symbols 2', 'Segoe UI Symbol', 'Apple Symbols', 'DejaVu Sans', sans-serif; }
  .td-diagram-mark { position: absolute; display: flex; align-items: center; justify-content: center; font: 700 10px/1 ${COURIER}; font-style: normal; color: #1F3A6B;
    background: rgba(239,230,205,0.8); }
  .td-diagram-hole { width: 76%; height: 76%; border-radius: 50%; background: #17110C; box-shadow: 0 0 0 1.5px #A33F33; }
  .td-diagram-hole[data-set="2"] { box-shadow: 0 0 0 1.5px #1F3A6B; }
  .td-opponent .td-dim { border-bottom: none; }
  /* The order going through: the stamp comes down, and the form goes.
     (Full red on a slip of the form's own paper, lifted off it, not
     multiplied into whatever was under it: over the piece photographs
     and the dark section bars it couldn't be seen, user: "it is
     frequently over dark areas where you simply cannot see the stamp".) */
  .td-filled-stamp { position: absolute; left: 50%; top: 42%; z-index: 5; pointer-events: none; display: flex; flex-direction: column; align-items: center; gap: 3px;
    width: max-content; max-width: 94%; padding: 12px 26px 10px; border: 5px double #A33F33; border-radius: 3px; color: #A33F33; background: rgba(244,238,221,0.97);
    box-shadow: 0 0 0 5px rgba(244,238,221,0.7), 0 12px 30px rgba(20,12,6,0.45);
    transform: translate(-50%, -50%) rotate(-9deg); animation: tdStamp 0.22s cubic-bezier(0.3, 0, 0.4, 1) both; }
  .td-filled-stamp b { white-space: nowrap; font: 900 clamp(26px, 7vw, 52px)/1 ${FRANKLIN}; letter-spacing: 0.08em; text-transform: uppercase; }
  .td-filled-stamp span { white-space: nowrap; font: 700 clamp(9px, 2.6vw, 12px)/1.2 ${COURIER}; letter-spacing: 0.12em; text-transform: uppercase; }
  @keyframes tdStamp { 0% { transform: translate(-50%, -50%) rotate(-9deg) scale(1.7); opacity: 0; } 100% { transform: translate(-50%, -50%) rotate(-9deg) scale(1); opacity: 1; } }
  /* (Up half a second longer than it was, user: "maybe have it stick just
     maybe half a second longer"; onPlace waits the same, place below.) */
  .td-filled { animation: tdFormAway 0.5s ease 2.6s both; }
  @keyframes tdFormAway { to { transform: translateY(24px); opacity: 0; } }
  @media (max-width: 560px) { .td-sub, .td-warn { margin-left: 0; } }
  @media (prefers-reduced-motion: reduce) { .td-filled-stamp, .td-filled { animation: none; } }
`;
const STORY_CSS = `
  body:has(.td-clerk-layer) [data-testid="room-view-corner"], body:has(.td-clerk-layer) [data-testid="how-to-play"],
  body:has(.td-clerk-layer) [data-testid="focus-corner"] { visibility: hidden !important; pointer-events: none !important; }
  body:has([data-testid="tienda-lid"]) [data-testid="room-view-corner"], body:has([data-testid="tienda-lid"]) [data-testid="how-to-play"],
  body:has([data-testid="tienda-lid"]) [data-testid="focus-corner"], body:has([data-testid="tienda-lid"]) [data-testid="action-corner"] { visibility: hidden !important; pointer-events: none !important; }
  body:has(.td-clerk-layer) [data-fullscreen-toggle] { opacity: 0.28 !important; }
  body:has([data-testid="tienda-lid"]) [data-fullscreen-toggle] { visibility: hidden !important; pointer-events: none !important; }
  .td-row-look { grid-template-columns: 64px 5.2em minmax(0, 1fr) 4em; }
  /* (Centred while it fits; taller than the screen, from its top, the
     rest a scroll away: centred, its top went off the screen where it
     couldn't be scrolled to.) */
  /* (Never sideways: the tapes' ends, turned past the clipping's corners,
     ran a few pixels past a phone's screen and let it scroll; user: "without
     having to scroll in any direction".) */
  .td-clerk-layer { cursor: pointer; align-items: flex-start; justify-content: flex-start; overflow-x: hidden; }
  .td-clerk-layer > .td-clerk { margin: auto; }
  /* (As wide as the screen: the clipping takes its own width, measured,
     and the two ways out at the end their row under it.) */
  .td-clerk { display: flex; flex-direction: column; align-items: center; gap: 12px; cursor: default; animation: tdClerkIn 0.4s ease both;
    width: 100%; }
  @keyframes tdClerkIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
  /* A panel clipped out of a 1975 comic book: yellowed newsprint, cut by
     hand (the ragged edge is a clip-path, the shadow a drop-shadow on the
     figure so it follows the cut), taped down at two corners. */
  .td-clerk-print { position: relative; margin: 0; transform: rotate(-1.1deg); cursor: pointer;
    filter: drop-shadow(0 18px 26px rgba(8, 4, 2, 0.6)) drop-shadow(0 2px 3px rgba(8, 4, 2, 0.45));
    width: min(100%, calc((100dvh - 170px) * 368 / 474 + 32px)); }
  .td-clerk-paper { padding: 16px 16px 0; background-color: #E9DCB6;
    background-image: var(--tienda-aged, none), radial-gradient(ellipse at 30% 20%, rgba(255, 250, 230, 0.35), transparent 60%),
      linear-gradient(160deg, rgba(160, 110, 40, 0.12), rgba(120, 80, 30, 0.2)); background-size: 384px 384px, auto, auto; }
  .td-clerk-tape { position: absolute; z-index: 2; width: 74px; height: 24px; top: -9px; background: rgba(226, 208, 160, 0.72);
    box-shadow: 0 1px 2px rgba(60, 40, 10, 0.25); border-left: 1px dashed rgba(150, 120, 70, 0.35); border-right: 1px dashed rgba(150, 120, 70, 0.35); }
  .td-clerk-tape-l { left: -14px; transform: rotate(-32deg); }
  .td-clerk-tape-r { right: -14px; transform: rotate(28deg); }
  /* The panel: heavy ink border, the photograph printed in dots and
     faded warm at the edges, as remembered. */
  .td-clerk-shots { position: relative; aspect-ratio: 368 / 474; background: #2A1F16; overflow: hidden;
    outline: 4px solid #17110D; outline-offset: 0; box-shadow: 0 0 0 1px #17110D; }
  .td-clerk-shot { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; user-select: none;
    filter: sepia(0.22) saturate(1.12) contrast(1.06) brightness(1.02); transition: opacity 0.32s ease; }
  .td-clerk-print[data-fade="slow"] .td-clerk-shot { transition-duration: 0.9s; }
  .td-clerk-shot[data-on="true"] { opacity: 1; }
  .td-clerk-dots { position: absolute; inset: 0; z-index: 1; pointer-events: none;
    background-image: radial-gradient(rgba(70, 40, 20, 0.5) 0.9px, transparent 1.4px), radial-gradient(rgba(200, 60, 50, 0.22) 0.8px, transparent 1.3px);
    background-size: 4px 4px, 4px 4px; background-position: 0 0, 2px 2px; mix-blend-mode: multiply; opacity: 0.42;
    box-shadow: inset 0 0 42px rgba(90, 50, 15, 0.45), inset 0 0 0 1px rgba(0, 0, 0, 0.4); }
  .td-clerk-dots::after { content: ""; position: absolute; inset: 0; background: linear-gradient(rgba(255, 228, 170, 0.1), rgba(160, 100, 40, 0.14)); mix-blend-mode: multiply; }
  /* The narrator's box and the PA, lettered as the comics were. */
  .td-clerk-narration, .td-clerk-pa { position: absolute; z-index: 2; margin: 0; padding: 5px 9px 4px; background: #F3D85A; color: #17110D;
    border: 2px solid #17110D; box-shadow: 2px 2px 0 rgba(23, 17, 13, 0.85);
    font: 700 12px/1.25 'EC Comic', 'Comic Sans MS', ${COURIER}; letter-spacing: 0.04em; text-transform: uppercase;
    animation: tdClerkIn 0.35s ease both; }
  /* The narrator's caption sits in the margin under the panel, as a box
     pasted there, and the Next beside it, small, at the right. */
  .td-clerk-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 46px; padding: 10px 2px 16px; }
  .td-clerk-captions { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 5px; transform: rotate(0.6deg); }
  .td-clerk-captions .td-clerk-narration { position: static; max-width: 100%; }
  .td-clerk-next { flex: 0 0 auto; display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 3px 10px 1px 12px; cursor: pointer;
    background: #F3D85A; color: #17110D; border: 2px solid #17110D; border-radius: 2px; box-shadow: 2px 2px 0 #17110D;
    font: 400 17px/1 'EC Comic Title', ${FRANKLIN}; letter-spacing: 0.08em; text-transform: uppercase; transform: rotate(1.2deg);
    transition: transform 0.08s ease, box-shadow 0.08s ease; }
  .td-clerk-next i { width: 0; height: 0; border-top: 7px solid transparent; border-bottom: 7px solid transparent; border-left: 11px solid #17110D; margin-top: -1px; }
  .td-clerk-next:hover i { transform: translateX(2px); }
  .td-clerk-next:active { transform: rotate(1.2deg) translate(2px, 2px); box-shadow: 0 0 0 #17110D; }
  .td-clerk-next:focus-visible { outline: 2px dashed #17110D; outline-offset: 3px; }
  /* The time, quietly: a smaller, paler box. */
  .td-clerk-narration.td-clerk-when { font-size: 9.5px; padding: 3px 7px 2px; background: #F7EBB8; border-width: 1.5px; box-shadow: 1.5px 1.5px 0 rgba(23, 17, 13, 0.6); opacity: 0.85; }
  /* The time ("Later that day at everyone's favorite department store,
     Big Glutts...", "Moments later..."): up top, above the clipping
     (user), apart from it; held there on its own so the panel doesn't
     move on the frames that have one. A long one wraps, in balanced
     lines, upward from where a short one sits (its foot 22px over the
     clipping). */
  .td-clerk-narration.td-clerk-when.td-clerk-top { top: auto; bottom: calc(100% + 22px); left: 50%; transform: translateX(-50%) rotate(-1.4deg);
    width: max-content; max-width: min(84vw, 320px); text-align: center; text-wrap: balance;
    font-size: 11px; padding: 4px 9px 3px; opacity: 0.92; animation: tdClerkTopIn 0.35s ease both; }
  /* (Two lines: a little higher, clear of the tape's ends.) */
  .td-clerk-narration.td-clerk-when.td-clerk-top.td-clerk-long { bottom: calc(100% + 32px); }
  .td-clerk-print[data-settled="true"] { transition: width 0.35s ease, margin-top 0.35s ease; }
  /* The store's own stripes on it (user: Big Glutts' branding "that go up
     the left side vertically and then curve and then go across the top"):
     its four earth tones, as on its flyer, 2px each, up the caption's left
     side and round into its top, each its own arc so the curve keeps their
     width; the words set in from them. */
  .td-clerk-narration.td-clerk-when.td-clerk-top { padding: 16px 10px 5px 18px; }
  .td-clerk-stripes { position: absolute; inset: 0; pointer-events: none; }
  .td-clerk-stripes i { position: absolute; right: 3px; bottom: 3px; border-style: solid; border-width: 2px 0 0 2px; }
  .td-clerk-stripes i:nth-child(1) { top: 2px; left: 2px; border-color: #6B3A1E; border-top-left-radius: 12px; }
  .td-clerk-stripes i:nth-child(2) { top: 5px; left: 5px; border-color: #B4451F; border-top-left-radius: 9px; }
  .td-clerk-stripes i:nth-child(3) { top: 8px; left: 8px; border-color: #E07B22; border-top-left-radius: 6px; }
  .td-clerk-stripes i:nth-child(4) { top: 11px; left: 11px; border-color: #E9B23A; border-top-left-radius: 3px; }
  @keyframes tdClerkTopIn { from { opacity: 0; transform: translateX(-50%) translateY(-4px) rotate(-1.4deg); } to { opacity: 0.92; transform: translateX(-50%) rotate(-1.4deg); } }
  .td-clerk-pa { left: 8px; right: 8px; bottom: 8px; text-align: center; background: #FBF6E6; }
  .td-clerk-fallback { position: absolute; z-index: 2; inset: auto 12px 12px; margin: 0; padding: 12px 14px; background: #FBF8F0; color: ${INK};
    border: 2px solid #17110D; border-radius: 16px; font: 700 15px/1.35 'EC Comic', ${COURIER}; }
  .td-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  /* The buttons, lettered too. */
  .td-clerk-actions .td-btn { min-height: 44px; padding: 6px 16px 4px; border: 2.5px solid #17110D; border-radius: 2px;
    box-shadow: 3px 3px 0 #17110D; font: 400 21px/1 'EC Comic Title', ${FRANKLIN}; letter-spacing: 0.07em; text-transform: uppercase;
    transition: transform 0.08s ease, box-shadow 0.08s ease; }
  .td-clerk-actions .td-btn:active { transform: translate(2px, 2px); box-shadow: 1px 1px 0 #17110D; }
  .td-clerk-pages { display: flex; justify-content: center; gap: 2px; padding: 10px 0 0; }
  .td-clerk-page { width: 22px; height: 22px; padding: 0; border: none; background: transparent; cursor: pointer; display: grid; place-items: center; }
  .td-clerk-page::before { content: ""; width: 8px; height: 8px; border-radius: 50%; border: 1.5px solid #17110D; background: #FBF6E6; }
  .td-clerk-page[data-on="true"]::before { background: #17110D; }
  .td-clerk-page:disabled { cursor: default; }
  .td-clerk-page:disabled::before { opacity: 0.3; }
  .td-clerk-actions .td-primary, .td-clerk-actions .td-primary:hover { background: #F3D85A; color: #17110D; }
  .td-clerk-actions .td-plain:hover { background: #FFFDF3; color: #17110D; }
  .td-clerk-actions .td-plain { background: #FBF6E6; color: #17110D; }
  .td-clerk-actions [data-testid="tienda-clerk-go-home"], .td-clerk-actions [data-testid="tienda-clerk-go-home"]:hover { background: #C8392B; color: #FBF6E6; }
  @media (prefers-reduced-motion: reduce) { .td-clerk-shot, .td-clerk-print[data-fade="slow"] .td-clerk-shot { transition-duration: 0.01s; } .td-clerk-narration, .td-clerk-pa, .td-clerk-narration.td-clerk-when.td-clerk-top { animation: none; } .td-clerk-print[data-settled="true"] { transition: none; } }
  /* The two ways out, a row under the clipping (each its own line when
     they won't go side by side; a word wraps in its button only on a
     screen too narrow for it); the clipping keeps a margin under its
     dots. */
  .td-clerk-actions { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; max-width: 100%; padding: 0 6px 2px; }
  .td-clerk-actions .td-btn { max-width: 100%; text-align: center; }
  .td-clerk-print[data-last="true"] .td-clerk-paper { padding-bottom: 14px; }
  /* A larger screen (user: the captions "are really small on a desktop or
     laptop ... Maybe not on the phone, but definitely on desktop or laptop
     experiences, or larger screen experiences"): the clipping takes more
     of the screen's height (its width no longer held to 420px), and its
     lettering grows with it: the time's caption up top, the narrator's
     under the panel, the PA's, Next. Room is kept above the clipping for
     the caption up top (on a laptop's 768px it ran off the top of the
     screen), its stripes scaled with it. A phone keeps its sizes. */
  @media (min-width: 700px) and (min-height: 560px) {
    .td-clerk-print { --cap-room: clamp(84px, 11.5vh, 130px); margin-top: var(--cap-room);
      width: min(100%, calc((100dvh - 170px - var(--cap-room)) * 368 / 474 + 32px)); }
    .td-clerk-narration.td-clerk-when.td-clerk-top { font-size: clamp(15px, 2vh, 21px); max-width: min(84vw, 27em);
      padding: 1.45em 0.9em 0.45em 1.64em; bottom: calc(100% + 18px); }
    .td-clerk-narration.td-clerk-when.td-clerk-top.td-clerk-long { bottom: calc(100% + 26px); }
    .td-clerk-top .td-clerk-stripes i { right: 0.27em; bottom: 0.27em; border-width: 0.18em 0 0 0.18em; }
    .td-clerk-top .td-clerk-stripes i:nth-child(1) { top: 0.18em; left: 0.18em; border-top-left-radius: 1.1em; }
    .td-clerk-top .td-clerk-stripes i:nth-child(2) { top: 0.45em; left: 0.45em; border-top-left-radius: 0.82em; }
    .td-clerk-top .td-clerk-stripes i:nth-child(3) { top: 0.73em; left: 0.73em; border-top-left-radius: 0.55em; }
    .td-clerk-top .td-clerk-stripes i:nth-child(4) { top: 1em; left: 1em; border-top-left-radius: 0.27em; }
    .td-clerk-captions .td-clerk-narration, .td-clerk-pa { font-size: clamp(12px, 1.65vh, 18px); padding: 0.45em 0.75em 0.35em; }
    .td-clerk-next { font-size: clamp(17px, 2.2vh, 24px); }
  }
  .td-offer { position: fixed; z-index: 1150; left: 50%; top: max(12px, env(safe-area-inset-top)); transform: translateX(-50%);
    display: flex; align-items: center; gap: 12px; flex-wrap: wrap; justify-content: center; max-width: min(560px, calc(100vw - 24px));
    padding: 10px 14px; background: #EFE6CD; color: ${INK}; border: 1px solid rgba(46,33,24,0.35); box-shadow: 0 10px 30px rgba(20,12,6,0.35);
    font: 400 14px/1.3 ${COURIER}; }
  .td-offer .td-btn { min-height: 44px; }
  .td-offer-x { min-width: 44px; min-height: 44px; border: none; background: transparent; color: ${INK}; font: 400 22px/1 ${FRANKLIN}; cursor: pointer; }
  html.ec-shell .td-offer { top: calc(env(safe-area-inset-top, 0px) + 64px); }
  @media (max-width: 560px) { .td-row-look { grid-template-columns: 56px minmax(0, 1fr) auto; } }
`;
const Style = () => h("style", null, CSS + MORE_CSS + ORDER_PARTS_CSS + STORY_CSS);

/* ------------------------------------------------------------ the box lid */

function BoxLid({ onOpen, onOrder, orderLabel = "Custom rules", audio, locked = false }) {
  const [opening, setOpening] = React.useState(false);
  const [next, setNext] = React.useState(null);
  React.useEffect(() => {
    if (!opening) return undefined;
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const id = setTimeout(() => (next === "order" ? onOrder() : onOpen()), reduced ? 60 : 820);
    return () => clearTimeout(id);
  }, [opening]);
  const go = (which) => {
    if (opening) return;
    // The lid coming off: cardboard on cardboard.
    audio && audio.ensureStarted && audio.ensureStarted();
    audio && audio.playDockOpen && audio.playDockOpen();
    setNext(which);
    setOpening(true);
  };
  return h("div", { className: `td-layer${opening ? " td-opening" : ""}`, "data-testid": "tienda-lid", role: "dialog", "aria-modal": "true", "aria-label": "El Cabeza, the boxed game" },
    h(Style),
    h("div", { className: "td-lid" },
      h("div", { className: "td-photo", style: { backgroundImage: `url(${boxArtUrl})` }, role: "img", "aria-label": "The game set up on a coffee table in a wood-panelled den" }),
      h("div", { className: "td-lettering" },
        h("div", { className: "td-small" }, "For 2 players · Ages 10 to adult"),
        h("h1", { className: "td-title" }, "EL", h("br"), "CABEZA"),
        h("div", { className: "td-rule" }),
        h("div", { className: "td-tag" }, "A Game of Unparalleled Intention"),
        h("p", { className: "td-body", style: { margin: 0 } }, "Complete with folding hardwood board and ten hand-finished playing pieces. Move a piece, or two. Roll the blocks. Bring your head home."),
        h("div", { className: "td-lid-actions" },
          h("button", { type: "button", className: "td-btn td-primary", "data-testid": "tienda-open-box", onClick: () => go("open"), autoFocus: true }, "Open the box"),
          // A new story's lid has the one way in: the box itself.
          !locked && h("button", { type: "button", className: "td-btn td-plain", "data-testid": "tienda-lid-order", onClick: () => go("order") }, orderLabel),
        ),
        h("div", { className: "td-small", style: { color: "rgba(233,220,192,0.55)", letterSpacing: "0.1em" } }, "No. 4417 · Made in Argentina · © 1975"),
      ),
      h("div", { className: "td-sticker", "aria-label": "Price 7 dollars 97" }, "$7.97"),
    ),
  );
}

/* ------------------------------------------------------------ the store's catalog page (Nova's story) */

// The five pieces in the box, as the store sells it.
const CLASSIC_PIECES = [
  ["cabeza", "Cabeza"], ["turrito", "Turrito"], ["flaco", "Flaco"], ["chato", "Chato"], ["opa", "Opa"],
];

/* Before the game is bought, the catalog shows only what's in the box:
   the five original pieces, each with its photograph (tap it to take the
   piece up in 3-D, as on the order form) and what it does. Nothing to
   change: a game in the store is the classic game. The rest (the other
   pieces, the rules, the board) waits at home. */
function PieceCatalog({ audio, onClose, onPurchase, specialOpen = false, onSpecialOrder }) {
  const [viewer, setViewer] = React.useState(null);
  const types = CLASSIC_PIECES.map(([k]) => k);
  const [photos, setPhotos] = React.useState(() => types.every((t) => !hasWoodShowcase(t) || woodPhoto(t)));
  React.useEffect(() => {
    if (photos) return undefined;
    const id = setTimeout(() => { ensureWoodPhotos(types); setPhotos(true); }, 60);
    return () => clearTimeout(id);
  }, []);
  React.useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" && !document.querySelector('[data-testid="tienda-piece-viewer"]')) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const click = () => { audio && audio.playSelect && audio.playSelect(); };
  const closeViewer = () => setViewer((v) => {
    if (!v || v.closing) return v;
    audio && audio.playDeselect && audio.playDeselect();
    const still = document.querySelector(`[data-testid="tienda-view-${v.key}"]`);
    return { ...v, rect: still ? still.getBoundingClientRect() : v.rect, closing: true };
  });
  const rows = CLASSIC_PIECES.map(([key, name]) => {
    const [cat, price, note] = CATALOG[key];
    const photo = hasWoodShowcase(key)
      ? h("button", {
          type: "button", className: "td-photo-btn", "data-testid": `tienda-view-${key}`, "data-type": key,
          "aria-label": inWords("Take up the {piece} and turn it over in 3-D", { piece: name }),
          onClick: (e) => { if (viewer) return; click(); setViewer({ key, type: key, name, detail: note, cat, price, rect: e.currentTarget.getBoundingClientRect(), closing: false }); },
        },
        woodPhoto(key) ? h("img", { src: woodPhoto(key), alt: "" }) : h("span", { className: "td-photo-wait" }),
        h("i", { className: "td-3d", "aria-hidden": "true" }, "3-D"))
      : h("span");
    return h("div", { key, className: "td-row td-row-look", "data-testid": `tienda-catalog-${key}` },
      photo,
      h("span", { className: "td-cat" }, cat),
      h("span", { className: "td-desc" }, name, h("span", null, note)),
      h("span", { className: "td-price" }, price));
  });
  return h("div", { className: "td-layer", "data-testid": "tienda-catalog", role: "dialog", "aria-modal": "true", "aria-label": "Catalog: the pieces", onClick: (e) => { if (e.target === e.currentTarget) onClose(); } },
    h(Style),
    h("div", { className: "td-form" },
      h("div", { className: "td-form-scroll" },
        h("div", { className: "td-form-head" },
          h("div", null,
            h("div", { className: "td-form-sub" }, "Games & Hobby Dept. · Fall & Winter Catalog 1975"),
            h("h2", { className: "td-form-title" }, "THE PIECES"),
          ),
          h("div", { className: "td-form-note" }, "In every box: five of each, a side apiece, and the folding board."),
        ),
        h("div", { className: "td-sec" },
          h("div", { className: "td-sec-h" }, "El Cabeza · No. 4417", h("small", null, "tap a photograph to inspect the piece")),
          rows,
        ),
        // Special orders: faded until the Singularity's been visited, then
        // the way into the order form (Custom rules).
        specialOpen
          ? h("button", { type: "button", className: "td-special td-special-open", "data-testid": "tienda-special-order", onClick: onSpecialOrder },
              h("b", null, "Special orders"), " \u2014 other pieces, rules and boards to order. ", h("u", null, "Custom rules \u203a"))
          : h("div", { className: "td-special", "data-testid": "tienda-special-order", "aria-disabled": "true" },
              h("b", null, "Special orders"), " \u2014 by arrangement."),
      ),
      h("div", { className: "td-foot" },
        h("div", { className: "td-foot-total" }, "The complete game, board and ten pieces", h("br"), h("b", null, "$7.97")),
        h("div", { className: "td-foot-btns" },
          h("button", { type: "button", className: "td-btn td-plain", "data-testid": "tienda-catalog-close", onClick: onClose }, "Close"),
          onPurchase && h("button", { type: "button", className: "td-btn td-primary", "data-testid": "tienda-catalog-purchase", onClick: () => { click(); onPurchase(); } }, "Purchase and bring home"),
        ),
      ),
    ),
    viewer && h(WoodPieceViewer, {
      key: viewer.key,
      type: viewer.type, name: viewer.name, detail: viewer.detail, cat: viewer.cat, price: viewer.price,
      fromRect: viewer.rect, closing: viewer.closing, audio,
      onClose: closeViewer,
      onClosed: () => setViewer(null),
    }),
  );
}

/* A game in the store played to the end: the clerk's offer, at the top of
   the screen, clear of the win placard and the dock. */
function PurchaseOffer({ story, audio }) {
  const [gone, setGone] = React.useState(false);
  if (gone) return null;
  return h("div", { className: "td-offer", "data-testid": "tienda-offer", role: "status" },
    h(Style),
    h("span", null, "Like it? Take it home: ", h("b", null, "$7.97")),
    h("button", { type: "button", className: "td-btn td-primary", "data-testid": "tienda-offer-purchase", onClick: () => { audio && audio.playSelect && audio.playSelect(); if (confusedAtClerk) story.onGoHomeConfused(); else story.onPurchase(); } },
      confusedAtClerk ? "Go home, confused." : story.after && story.after() ? "Purchase another copy" : "Purchase and bring home"),
    h("button", { type: "button", className: "td-offer-x", "aria-label": "No thanks", "data-testid": "tienda-offer-dismiss", onClick: () => setGone(true) }, "×"),
  );
}

/* Back at the store after the whole story: nobody has heard of it. The
   user's storyboard, as photographs (assets/tienda/clerk, made by
   tools/tienda_clerk_frames.py from their two sheets: one spread of
   appliances on the table in every frame). Steve B. offers to help, goes
   to look, comes back empty-handed, and phones for the manager (the PA
   pages him as the phone frame comes up); the manager has never heard of
   it either. A tap goes on. Where the user merged two cells into one
   frame, the tap crossfades the first into the second (the lines are in
   the bubbles, and read aloud to a screen reader). The photographs are
   files beside the page (build/build.js), fetched as the scene opens; if
   one can't load, its line is printed instead. */
const CLERK_FRAMES = [
  { shots: ["clerk-hello", "clerk-sure"], narration: "Later that day at everyone's favorite department store, Big Glutts\u2026", handover: true, lines: ["Hi there! Can I help you with something?", "Sure thing! I'd be happy to help you find that."] },
  // (The "One minute! I'll see if we have it in the back!" shot, clerk-back,
  // is out: user.)
  { shots: ["clerk-go"], lines: ["I'll go check on that for you real quick!"] },
  { shots: ["clerk-hmm", "clerk-sorry"], lines: ["Hmm\u2026 I couldn't find it. I checked the aisle and also the back room.", "Yeah, I'm sorry. I don't see it anywhere right now."] },
  { shots: ["clerk-phone"], lines: ["Okay, let me call my manager and see if they can help us with this."], page: true },
  { shots: ["manager-1"], narration: "Moments later\u2026", lines: ["Afternoon! El Cabeza, you said?"] },
  { shots: ["manager-2"], lines: ["No\u2026 no. We've never sold a game by that name."] },
  { shots: ["manager-3"], lines: ["You say you were in here about an hour ago, huh?"] },
  { shots: ["manager-4"], lines: ["Hmm\u2026 That's strange."] },
  { shots: ["manager-5"], lines: ["We're very sorry, but we've never carried a game by that name."] },
  { shots: ["manager-6"], lines: [""], alt: "The clerk and the manager look at each other." },
  { shots: ["manager-7"], lines: ["But we'd love to help you if we could\u2026"] },
  { shots: ["manager-8"], lines: ["Is there anything else I can help you with today?"] },
];
// Every shot in order, with its frame.
const CLERK_STEPS = CLERK_FRAMES.flatMap((f, fi) => f.shots.map((shot, si) => ({ shot, frame: fi, line: f.lines[si], alt: f.alt, narration: f.narration, handover: !!f.handover, page: !!f.page && si === 0 })));
/* The clipping's edge: cut by hand with scissors, a little off true, so
   each side wanders in and out by a few pixels (the same cut every
   time). */
const CLIP_EDGE = (() => {
  let seed = 1975;
  const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const pts = [], n = 14;
  const at = (x, y) => pts.push(`calc(${x}% ${x > 50 ? "-" : "+"} ${(r() * 4).toFixed(1)}px) calc(${y}% ${y > 50 ? "-" : "+"} ${(r() * 4).toFixed(1)}px)`);
  for (let i = 0; i < n; i++) at((i / n) * 100, 0);
  for (let i = 0; i < n; i++) at(100, (i / n) * 100);
  for (let i = n; i > 0; i--) at((i / n) * 100, 100);
  for (let i = n; i > 0; i--) at(0, (i / n) * 100);
  return `polygon(${pts.join(", ")})`;
})();
export const CLERK_SHOT_FILES = CLERK_STEPS.map((s) => `el-cabeza-${s.shot}.jpg`);
// Room over a clipping with no caption above it, for the tapes' ends; and
// the gap between the clipping and the two ways out (.td-clerk's gap).
const CLIP_TAPE_ROOM = 20, CLIP_GAP = 12;
const PA_CAPTION = "Ding-dong. \u201cManager to Games, please. Manager to Games.\u201d";

function ClerkScene({ audio, onStay, onGoHome }) {
  // Come with the special order from home (the first time through).
  const withOrder = !!orderInHand;
  const [step, setStep] = React.useState(0);
  const [seen, setSeen] = React.useState(0); // the furthest shot reached
  const [failed, setFailed] = React.useState(() => new Set());
  const s = CLERK_STEPS[step];
  const last = step === CLERK_STEPS.length - 1;
  // Where it came from (forward or back): within a frame, the slow
  // crossfade; frame to frame, a quick one.
  const fromRef = React.useRef(-1);
  const from = fromRef.current >= 0 ? CLERK_STEPS[fromRef.current] : null;
  const fade = from && from.frame === s.frame ? "slow" : "quick";
  // Fetch them all as the scene opens, so no tap waits on one.
  // Its lettering is the page's own (themes/faces.js: fetched as the
  // order's placed, at home), and the clipping waits for it, a moment at
  // most, so "Later that day…" is in it from the first (user: the lines
  // between scenes changed face as they came up).
  const [lettered, setLettered] = React.useState(() => facesIn("comic"));
  React.useEffect(() => {
    let on = true;
    if (!lettered) facesReady("comic").then(() => { if (on) setLettered(true); });
    CLERK_SHOT_FILES.forEach((src) => { const im = new Image(); im.src = src; });
    return () => { on = false; };
  }, []);
  // The page goes out a beat after he picks up the phone: each time you
  // come to that panel (user: paging back and forward again, it didn't
  // play again), its caption with it.
  const [pagedOut, setPagedOut] = React.useState(false);
  React.useEffect(() => {
    setPagedOut(false);
    if (!s.page) return undefined;
    const id = setTimeout(() => { setPagedOut(true); if (audio && audio.playPage) audio.playPage(); }, 900);
    return () => clearTimeout(id);
  }, [step]);
  React.useEffect(() => {
    if (last && !confusedAtClerk) {
      confusedAtClerk = true;
      window.dispatchEvent(new CustomEvent("el-cabeza:clerk-done"));
    }
  }, [last]);
  /* Paging, forward and back (user: a double tap jumped two panels, and
     there was no way back to reread one). A step is taken at most every
     half second, so a double tap or a bounce of the finger takes one; back
     goes a shot at a time (a swipe right, the left arrow key), and
     the dots under the panel go straight to any frame already seen. */
  const lastGo = React.useRef(0);
  const go = (to) => {
    const t = performance.now();
    if (to < 0 || to >= CLERK_STEPS.length || to === step || t - lastGo.current < 500) return;
    lastGo.current = t;
    audio && audio.playSelect && audio.playSelect();
    fromRef.current = step;
    setStep(to);
    setSeen((m) => Math.max(m, to));
  };
  const next = () => { if (!last) go(step + 1); };
  const back = () => go(step - 1);
  React.useEffect(() => {
    const onKey = (e) => {
      if (e.key === "ArrowLeft") { e.preventDefault(); back(); }
      else if (e.key === "ArrowRight" || e.key === "Enter" || e.key === " ") { if (e.target && e.target.tagName === "BUTTON" && e.key !== "ArrowRight") return; e.preventDefault(); next(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  // A swipe across the panel: left for on, right for back (and not also
  // the tap that goes on).
  const swipe = React.useRef(null);
  const onDown = (e) => { swipe.current = { x: e.clientX, y: e.clientY }; };
  const onUp = (e) => {
    const d = swipe.current; swipe.current = null;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) { swipe.swiped = true; if (dx < 0) next(); else back(); }
  };
  const onLayerClick = () => { if (swipe.swiped) { swipe.swiped = false; return; } next(); };
  /* Each panel as large as the screen lets it be, centred, nothing to
     scroll (user, the Pixel Fold with its large font: "they just seem a
     little bit small. They're not centered vertically ... especially on
     the very last one ... take up as much space as they can without
     having to scroll in any direction"; before, the app's large font:
     "Look at the top of this image, it's getting cut off now" and, of the
     last panel's two ways out, "Why is this not fitting on the screen
     correctly?"). Measured for the frame on the screen: room above for
     its own time caption if it has one (else just the tape's ends; the
     longest caption's room was kept on every frame, so the panel held
     still, low on the screen and smaller), its own caption-and-Next under
     the panel (the most it's needed this frame, so it settles), at the
     end the two ways out under the clipping (a row of their own, as wide
     as the screen: inside the clipping their long words wrapped and drew
     the panel in), and the photograph as tall as the rest leaves. The
     layer centres what's drawn. The stylesheet's sizes until it's
     measured, before it's drawn. */
  const printRef = React.useRef(null);
  const footHeld = React.useRef({ key: "", px: 0 });
  const [fitBox, setFitBox] = React.useState(null);
  React.useLayoutEffect(() => {
    const fig = printRef.current;
    if (!fig) return undefined;
    let raf = 0;
    const measure = () => {
      raf = 0;
      if (!fig.isConnected) return;
      const shots = fig.querySelector(".td-clerk-shots"), when = fig.querySelector(".td-clerk-when");
      const foot = fig.querySelector(".td-clerk-foot");
      const ways = fig.parentElement && fig.parentElement.querySelector(".td-clerk-actions");
      const layer = fig.closest(".td-layer");
      if (!shots || !layer) return;
      const vh = window.innerHeight, key = `${window.innerWidth}x${vh}|${s.frame}`;
      if (footHeld.current.key !== key) footHeld.current = { key, px: 0 };
      const footNow = foot ? foot.offsetHeight : 0;
      footHeld.current.px = Math.max(footHeld.current.px, footNow);
      const footH = footHeld.current.px;
      // (The tapes' ends stand a little above the clipping.)
      const cap = when ? Math.max(0, Math.ceil(fig.getBoundingClientRect().top - when.getBoundingClientRect().top)) + 12 : CLIP_TAPE_ROOM;
      const ls = getComputedStyle(layer);
      const pad = parseFloat(ls.paddingTop) + parseFloat(ls.paddingBottom);
      const tilt = Math.ceil(fig.offsetWidth * 0.02) + 6; // (its turn on the table, and a little air)
      const margins = fig.offsetHeight - shots.offsetHeight - footNow; // (the paper's margins, the dots)
      const below = ways ? ways.offsetHeight + CLIP_GAP : 0;
      const photoH = Math.max(140, vh - pad - tilt - cap - margins - footH - below);
      const w = Math.round((photoH * 368) / 474 + 32);
      setFitBox((b) => (b && Math.abs(b.w - w) < 2 && Math.abs(b.cap - cap) < 2 ? b : { w, cap }));
    };
    measure();
    const again = () => { if (!raf) raf = requestAnimationFrame(measure); };
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(again) : null;
    if (ro) ro.observe(fig);
    // (And the two ways out, at the end: their row's height is the photograph's to give.)
    const ways = fig.parentElement && fig.parentElement.querySelector(".td-clerk-actions");
    if (ro && ways) ro.observe(ways);
    window.addEventListener("resize", again);
    return () => { if (ro) ro.disconnect(); window.removeEventListener("resize", again); if (raf) cancelAnimationFrame(raf); };
  }, [step, lettered]);
  // (Drawn in at its size from the first; it eases from then on.)
  const [settled, setSettled] = React.useState(false);
  React.useEffect(() => {
    if (!fitBox || settled) return undefined;
    const id = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(id);
  }, [fitBox]);
  const frameOfSeen = CLERK_STEPS[seen].frame;
  const said = s.line || s.alt || "";
  const lost = failed.has(s.shot);
  return h("div", { className: "td-layer td-clerk-layer", "data-testid": "tienda-clerk", "data-step": step, "data-frame": s.frame, onClick: onLayerClick, onPointerDown: onDown, onPointerUp: onUp },
    h(Style),
    lettered && h("div", { className: "td-clerk", role: "dialog", "aria-label": "At the Games counter" },
      // A panel clipped out of a 1975 comic book and kept: yellowed
      // newsprint cut by hand, two strips of old tape, the panel in its
      // ink border, printed in Ben-Day dots, a little faded.
      h("figure", { ref: printRef, className: "td-clerk-print", "data-fade": fade, "data-settled": settled ? "true" : "false", "data-last": last ? "true" : "false", style: fitBox ? { width: `min(100%, ${fitBox.w}px)`, marginTop: fitBox.cap } : undefined },
        s.narration && h("p", { key: `w${s.frame}`, className: `td-clerk-narration td-clerk-when td-clerk-top${s.narration.length > 32 ? " td-clerk-long" : ""}`, "data-testid": "tienda-clerk-when" },
          h("span", { className: "td-clerk-stripes", "aria-hidden": "true" }, h("i"), h("i"), h("i"), h("i")), s.narration),
        h("span", { className: "td-clerk-tape td-clerk-tape-l", "aria-hidden": "true" }),
        h("span", { className: "td-clerk-tape td-clerk-tape-r", "aria-hidden": "true" }),
        h("div", { className: "td-clerk-paper", style: { clipPath: CLIP_EDGE, WebkitClipPath: CLIP_EDGE } },
        h("div", { className: "td-clerk-shots" },
          CLERK_STEPS.map((c, i) => h("img", {
            key: c.shot, src: CLERK_SHOT_FILES[i], alt: "", "aria-hidden": "true", draggable: false,
            className: "td-clerk-shot", "data-on": i === step ? "true" : "false",
            onError: () => setFailed((f) => { const n = new Set(f); n.add(c.shot); return n; }),
          })),
          h("i", { className: "td-clerk-dots", "aria-hidden": "true" }),
          s.page && pagedOut && h("p", { className: "td-clerk-pa" }, PA_CAPTION),
          lost && h("p", { className: "td-clerk-fallback" }, said ? `\u201c${said}\u201d` : "\u2026")),
        // Where it's got to: a dot a frame, the ones seen can be gone back to.
        h("div", { className: "td-clerk-pages", role: "group", "aria-label": "Panels" },
          CLERK_FRAMES.map((f, fi) => {
            const first = CLERK_STEPS.findIndex((c) => c.frame === fi);
            const reached = fi <= frameOfSeen;
            return h("button", {
              key: fi, type: "button", className: "td-clerk-page", "data-on": fi === s.frame ? "true" : "false", disabled: !reached,
              "aria-label": inWords("Panel {n}", { n: fi + 1 }), "data-testid": `tienda-clerk-page-${fi + 1}`,
              onClick: (e) => { e.stopPropagation(); if (reached) go(fi === s.frame ? step : first); },
            });
          })),
        // In the clipping's bottom margin (clear of the dock's piece on
        // a phone, which floats over the bottom of the screen): the
        // narrator's caption under the panel, off the faces (user), and a
        // small Next at the right. (At the end, the two ways out, under
        // the clipping: below.)
        !last && h("div", { className: "td-clerk-foot" },
              h("div", { key: `n${s.frame}`, className: "td-clerk-captions" },
                // The first panel, come with the order form: what you do
                // (walking you through it: user).
                s.handover && withOrder && h("p", { className: "td-clerk-narration", "data-testid": "tienda-clerk-handover" }, "You hand over the order form\u2026")),
              h("button", { type: "button", className: "td-clerk-next", "data-testid": "tienda-clerk-next", "aria-label": "Next panel", onClick: (e) => { e.stopPropagation(); next(); } },
                h("span", null, "Next"), h("i", { "aria-hidden": "true" }))))),
      // At the end, the two ways out, a row of their own under the
      // clipping, as wide as the screen (each on a line of its own when
      // they won't go side by side).
      last && h("div", { className: "td-clerk-actions" }, [
        h("button", { key: "stay", type: "button", className: "td-btn td-plain", "data-testid": "tienda-clerk-stay", onClick: (e) => { e.stopPropagation(); onStay(); } }, "Stay a while"),
        h("button", { key: "home", type: "button", className: "td-btn td-primary", "data-testid": "tienda-clerk-go-home", onClick: (e) => { e.stopPropagation(); audio && audio.playSelect && audio.playSelect(); onGoHome(); } }, withOrder ? "Go home, confused\u2026 with your form" : "Go home, confused."),
      ]),
      // The line, for a screen reader (the photograph carries it on screen).
      h("p", { className: "td-sr", "data-testid": "tienda-clerk-line", "aria-live": "polite" }, s.line ? `\u201c${s.line}\u201d` : s.alt)));
}

/* ------------------------------------------------------------ the order form */

// Catalog numbers and prices for the pieces (as sold separately).
const CATALOG = {
  cabeza: ["49 T 4401", "45¢", "The head. Steps any way; bring it home to win."],
  turrito: ["49 T 4402", "25¢", "One cube."],
  flaco: ["49 T 4403", "30¢", "Two cubes, end to end."],
  chato: ["49 T 4404", "40¢", "Four cubes, flat."],
  opa: ["49 T 4405", "65¢", "Eight cubes. Heavy."],
  block1x3: ["49 T 4410", "35¢", "Three cubes in a row."],
  block2x3: ["49 T 4411", "75¢", "Six cubes, a slab."],
  codo: ["49 T 4406", "35¢", "Three cubes in an L. Its overhang can shelter a Cabeza."],
  // (The Arco in its three sizes, each its own line, user.)
  arcoChico: ["49 T 4407", "55¢", "An arch, 3 wide and 2 tall. A Cabeza in its opening is sheltered."],
  arcoAlto: ["49 T 4412", "75¢", "A tall arch, 3 wide and 3 tall. A Cabeza in its opening is sheltered."],
  arcoAncho: ["49 T 4413", "65¢", "A wide arch, 4 wide and 2 tall. A Cabeza in its opening is sheltered."],
  rayo: ["49 T 4408", "45¢", "Four cubes, an S."],
  zeta: ["49 T 4409", "55¢", "Five cubes, a Z."],
  hombro: ["49 T 4414", "45¢", "Four cubes: an L with one standing on its corner."],
  cruce: ["49 T 4415", "45¢", "Four cubes, a T."],
  bota: ["49 T 4416", "45¢", "Four cubes, an L."],
  zurdo: ["49 T 4417", "45¢", "Four cubes twisting left. Its twin is the Diestro."],
  diestro: ["49 T 4418", "45¢", "Four cubes twisting right. Its twin is the Zurdo."],
};
// The summary's groups, in the store's words.
export const TIENDA_VARIANT_LABELS = { laws: "RULES", matter: "PIECES", topologies: "BOARD" };

/* The board as the catalog drew it: squares to scale, the two sides'
   home rows shaded (the far one light, the near one dark). */
function BoardDiagram({ sel }) {
  const { rows, cols } = sel;
  const cell = Math.max(3, Math.min(92 / cols, 92 / rows));
  // Marked squares: X cut out, black holes inked in, ringed in their set's
  // pencil, as on the board to mark (drawn from Dark's side, as the picker
  // is: row 0 at the bottom, column 0 on the right).
  const mark = (c, ch, i) => h("i", { key: `${ch}${i}`, className: "td-diagram-mark", style: { left: (cols - 1 - c.col) * cell, top: (rows - 1 - c.row) * cell, width: cell, height: cell, fontSize: Math.max(7, cell * 0.9) } },
    ch === "O" ? h("b", { className: "td-diagram-hole", "data-set": Math.floor(i / 2) + 1 }) : ch);
  return h("figure", { className: "td-diagram", "data-testid": "tienda-board-diagram", "data-rows": rows, "data-cols": cols, "aria-label": inWords("The board: {cols} squares wide, {rows} long", { cols, rows }) },
    h("div", { className: "td-diagram-board", style: { width: cell * cols, height: cell * rows, backgroundSize: `${cell * 2}px ${cell * 2}px` } },
      h("i", { className: "td-home td-home-far", style: { height: cell * 2 } }),
      h("i", { className: "td-home td-home-near", style: { height: cell * 2 } }),
      ...missingCellsOf(sel).map((c, i) => mark(c, "X", i)),
      ...holeCellsOf(sel).map((c, i) => mark(c, "O", i))),
    h("figcaption", null, `${cols} × ${rows}`));
}

// Square sizes a tap away (any width and length can be set).
const QUICK_SIZES = [8, 10, 12, 16, 20];

// A marked box's X, drawn (user, of a phone's form: "Is it me, or are the
// X's in those checkboxes not centered correctly? Maybe a little bit too
// high?"). A typed "✕" isn't in Courier: it sat where the phone's own
// fallback font put it, touching the box's top with 15 px under it (in a
// 77 px box), however well its line was centered. Drawn, its middle is
// the box's in every browser; the size and weight of the typed one.
const CHECK_X = h("svg", { className: "td-x", viewBox: "0 0 22 22", width: 22, height: 22 },
  h("path", { d: "M2 2L20 20M20 2L2 20", fill: "none", stroke: "currentColor", strokeWidth: 2.6 }));

function OrderForm({ initial, onChange, onCancel, onPlace, audio, where = "store", x }) {
  // Before the Singularity's first visit, the page of the classic game.
  const classic = React.useMemo(() => !singularitySeen(), []);
  const [sel, setSel] = React.useState(() => {
    const s0 = normalizeSelections(cloneSelections(initial || defaultSelections()));
    return classic ? classicSelections(s0) : s0;
  });
  const change = (fn) => setSel((s) => { const n = cloneSelections(s); fn(n); onChange && onChange(n); return n; });
  const replace = (n0) => { const n = classic ? classicSelections(n0) : normalizeSelections(cloneSelections(n0)); setSel(n); onChange && onChange(n); };
  const click = () => { audio && audio.playSelect && audio.playSelect(); };
  const total = totalPieces(sel), bigArmy = total > BIG_ARMY;
  // Too many pieces for the board: why, and the pop-up that says so
  // (fit-alert.js; user: "there needs to be a pop-up"). Placed by hand,
  // they need only fit where they may be placed.
  const fitProblem = fitProblemOf(sel, { byHand: !!(x && x.startByHand), half: !!(x && x.ownHalf) }), fits = !fitProblem, need = fits ? null : fitProblem.need;
  const [fitOpen, openFit, hideFit] = useFitAlert(fits);
  const warnings = lawWarnings(sel);
  // Pivot on with no Codo, Rayo or Zeta: the warning flashes, then the
  // three (together at the end of the pieces) flash (pivot-guide.js).
  const pivotHush = useGuideHush();
  const showPivots = usePivotGuide(warnings.some((w) => w.key === "cantileverPivot"), { warnSel: '[data-testid="law-warning-cantileverPivot"]', rowSel: (k) => `[data-testid="tienda-piece-${k}"]`, quiet: pivotHush.quiet });
  // The piece taken up off the page, if any: { key, type, name, detail, cat, price, rect, closing }.
  const [viewer, setViewer] = React.useState(null);
  // The board being marked ("missing" | "hole"), if any.
  const [picker, setPicker] = React.useState(null);
  // The order going through: the stamp, the register, then the game.
  const [filled, setFilled] = React.useState(false);
  const photoTypes = PIECE_OPTIONS.map((p) => p.key);
  const [photos, setPhotos] = React.useState(() => photoTypes.every((t) => !hasWoodShowcase(t) || woodPhoto(t)));
  React.useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape" || document.querySelector('[data-testid="tienda-piece-viewer"], [data-testid="tienda-picker"], [data-testid="info-overlay"][data-open="true"]')) return;
      onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // The photographs, once the form is on screen.
  React.useEffect(() => {
    if (photos) return undefined;
    const id = setTimeout(() => { ensureWoodPhotos(photoTypes); setPhotos(true); }, 60);
    return () => clearTimeout(id);
  }, []);
  const closeViewer = () => setViewer((v) => {
    if (!v || v.closing) return v;
    audio && audio.playDeselect && audio.playDeselect();
    const still = document.querySelector(`[data-testid="tienda-view-${v.key}"]`);
    return { ...v, rect: still ? still.getBoundingClientRect() : v.rect, closing: true };
  });
  // "How it works": the rules card for that law, over the form.
  const explain = (key) => { click(); window.dispatchEvent(new CustomEvent("el-cabeza:open-rules", { detail: { tab: "moves", focus: key } })); };

  const pieceRows = (classic ? PIECE_OPTIONS.filter((p) => CLASSIC_PIECE_KEYS.includes(p.key)) : PIECE_OPTIONS).map((p) => {
    const n = sel.counts[p.key];
    const [cat, price, note] = CATALOG[p.key] || ["", "", ""];
    const type = pieceTypeOf(p.key);
    const name = p.name;
    const set = (v) => { click(); change((s) => { s.counts[p.key] = Math.max(p.min, Math.min(p.max, v)); }); };
    const viewing = !!(viewer && viewer.key === p.key);
    const photo = hasWoodShowcase(type)
      ? h("button", {
          type: "button", className: "td-photo-btn", "data-testid": `tienda-view-${p.key}`, "data-viewing": viewing ? "true" : "false", "data-type": type,
          "aria-label": inWords("Take up the {piece} and turn it over in 3-D", { piece: name }),
          onClick: (e) => {
            if (viewer) return;
            click();
            setViewer({ key: p.key, type, name, detail: note, cat, price, rect: e.currentTarget.getBoundingClientRect(), closing: false });
          },
        },
        woodPhoto(type) ? h("img", { src: woodPhoto(type), alt: "" }) : h("span", { className: "td-photo-wait" }),
        h("i", { className: "td-3d", "aria-hidden": "true" }, "3-D"))
      : h("span");
    const row = h("div", { key: p.key, className: "td-row", "data-testid": `tienda-piece-${p.key}` },
      photo,
      h("span", { className: "td-cat" }, cat),
      h("span", { className: "td-desc" }, name, h("span", null, note)),
      h("span", { className: "td-price" }, price),
      h("span", { className: "td-qty" },
        h("button", { type: "button", "aria-label": inWords("Fewer {piece}", { piece: p.name }), "data-testid": `tienda-piece-${p.key}-dec`, disabled: n <= p.min, onClick: () => set(n - 1) }, "−"),
        h("output", { "aria-live": "polite", "aria-label": `${n} ${p.name}` }, String(n)),
        h("button", { type: "button", "aria-label": inWords("More {piece}", { piece: p.name }), "data-testid": `tienda-piece-${p.key}-inc`, disabled: n >= p.max, onClick: () => set(n + 1) }, "+"),
      ),
    );
    return row;
  });

  const check = (id, on, title, note, onToggle, extra) => h("label", { key: id, className: "td-check", "data-testid": `tienda-${id}` },
    h("input", { type: "checkbox", checked: on, onChange: () => { click(); onToggle(); }, "data-testid": `tienda-${id}-input` }),
    h("span", { className: "td-box", "aria-hidden": "true" }, on ? CHECK_X : null),
    h("span", null, h("b", null, title), note ? h("span", null, note) : null, extra || null),
  );
  const warnFor = (key) => warnings.filter((w) => w.key === key).map((w) => h("div", {
    key: w.testid, className: "td-warn", role: "status", "data-testid": w.testid,
    ...(w.key === "cantileverPivot" ? { onClick: showPivots, style: { cursor: "pointer" }, title: "Show me" } : {}),
  }, h("span", { className: "td-warn-hand", "aria-hidden": "true" }, "☞"), h("span", null, w.text)));
  const spotsLine = (list, mark) => (list.length ? list.map((p) => `${mark} ${inWords(p.random ? "row {row}, col {col} (random)" : "row {row}, col {col}", { row: p.row + 1, col: p.col + 1 })}`).join(" · ") : "none yet");

  const lawRows = RULE_LAWS.flatMap((l) => {
    const on = !!sel.laws[l.key];
    const info = h("button", { type: "button", className: "td-info", "data-testid": `tienda-law-${l.key}-info`, onClick: (e) => { e.preventDefault(); e.stopPropagation(); explain(l.key); } }, "How it works ›");
    const out = [check(`law-${l.key}`, on, l.name, l.note, () => change((s) => toggleLaw(s, l.key)), info)];
    // Shoving's settings (the chassis's): whether rolls shove too, or only
    // slides; and whether a shove, a slide's or a roll's, pushes any piece
    // or only the opponent's.
    if (on && l.key === "shoving") {
      out.push(h("div", { key: "shove", className: "td-sub", "data-testid": "tienda-shove-settings" },
        ...shoveShown(sel).map((st) => h("div", { key: st.key, className: "td-sub-row" },
          h("span", { className: "td-sub-h" }, st.name),
          h("div", { className: "td-seg", role: "group", "aria-label": st.name },
            ...st.options.map((o) => h("button", {
              key: String(o.value), type: "button", "aria-pressed": shoveOf(sel.shove)[st.key] === o.value ? "true" : "false",
              "data-testid": `tienda-shove-${st.key}-${o.value ? "on" : "off"}`,
              onClick: () => { click(); change((s) => setShove(s, st.key, o.value)); },
            }, o.name))))),
        h("span", { className: "td-sub-val", "data-testid": "tienda-shove-now" }, shoveNow(sel))));
    }
    // Cantilever pivot's own setting, the board's edge (user's checklist:
    // "One setting, 3 choices"), laid out as Shoving's: its three choices,
    // the chosen one's words under them.
    if (on && l.key === "cantileverPivot") {
      out.push(h("div", { key: "pivot-edge", className: "td-sub", "data-testid": "tienda-pivot-settings" },
        h("div", { className: "td-sub-row" },
          h("span", { className: "td-sub-h" }, PIVOT_EDGE.name),
          h("div", { className: "td-seg", role: "group", "aria-label": PIVOT_EDGE.name },
            ...PIVOT_EDGE.choices.map((c) => h("button", {
              key: c.key, type: "button", "aria-pressed": pivotEdgeOf(sel) === c.key ? "true" : "false",
              "data-testid": `tienda-pivot-edge-${c.key}`,
              onClick: () => { click(); change((s) => setPivotEdge(s, c.key)); },
            }, c.name)))),
        h("span", { className: "td-sub-val", "data-testid": "tienda-pivot-edge-now" }, pivotEdgeChoice(sel).text)));
    }
    return [...out, ...warnFor(l.key)];
  });
  // Black hole squares: a law to the engine, a feature of the board to a
  // player, so on the Board section, under Missing squares (user), with
  // Where and Select as the missing squares have; and one set or two (user:
  // "add the option to increase the number of black hole sets to 2").
  const holesOn = !!sel.laws.blackHoleSquares;
  const holeRows = [
    check("holes", holesOn, HOLES_LAW.name, HOLES_LAW.note, () => change((s) => toggleLaw(s, "blackHoleSquares")),
      h("button", { type: "button", className: "td-info", "data-testid": "tienda-holes-info", onClick: (e) => { e.preventDefault(); e.stopPropagation(); explain("blackHoleSquares"); } }, "How it works ›")),
    holesOn && h("div", { key: "holes-where", className: "td-sub", "data-testid": "tienda-hole-settings" },
      h("div", { className: "td-sub-row" },
        h("span", { className: "td-sub-h" }, "Sets"),
        h("div", { className: "td-seg", role: "group", "aria-label": "Sets of singularities" },
          ...[1, 2].map((n) => h("button", {
            key: n, type: "button", "aria-pressed": holeSetsOf(sel) === n ? "true" : "false", "data-testid": `tienda-hole-sets-${n}`,
            onClick: () => { click(); change((s) => setHoleSets(s, n)); },
          }, String(n)))),
      ),
      // How they work, as they're set (user: "an explanation on the setup
      // page for the two black holes, how they work").
      h("p", { className: "td-sub-explain", "data-testid": "tienda-hole-sets-note" }, holeSetsText(sel)),
      // Two sets: out of any of the other three holes (user: "a toggle
      // switch"; on the form, a box to mark).
      holeSetsOf(sel) === 2 && check("hole-any", !!sel.holeAnyExit, HOLE_ANY_EXIT.name, h(React.Fragment, null, HOLE_ANY_EXIT.off, h("br"), HOLE_ANY_EXIT.on), () => change((s) => { s.holeAnyExit = !s.holeAnyExit; })),
      h("div", { className: "td-sub-row" },
        h("span", { className: "td-sub-h" }, "Where"),
        h("span", { className: "td-sub-val", "data-testid": "tienda-hole-where" }, spotsLine(sel.holeSpots, "O")),
        h("button", { type: "button", className: "td-btn td-plain td-small-btn", "data-testid": "tienda-hole-select", onClick: () => { click(); setPicker("hole"); } }, "Select"))),
  ];

  const setDim = (k, v) => { click(); change((s) => { s[k] = clampDim(v); refreshSpots(s); }); };
  const dimRow = (k, label, note) => h("div", { className: "td-dim", "data-testid": `tienda-${k}` },
    h("span", { className: "td-desc" }, label, h("span", null, note)),
    h("span", { className: "td-qty" },
      h("button", { type: "button", "aria-label": inWords("{dim}: one square less", { dim: label }), "data-testid": `tienda-${k}-dec`, disabled: sel[k] <= MIN_BOARD_DIM, onClick: () => setDim(k, sel[k] - 1) }, "−"),
      h("output", { "aria-live": "polite", "data-testid": `tienda-${k}-value`, "aria-label": inWords("{dim}: {n} squares", { dim: label, n: sel[k] }) }, String(sel[k])),
      h("button", { type: "button", "aria-label": inWords("{dim}: one square more", { dim: label }), "data-testid": `tienda-${k}-inc`, disabled: sel[k] >= MAX_BOARD_DIM, onClick: () => setDim(k, sel[k] + 1) }, "+"),
    ),
  );
  const boardRows = h("div", { className: "td-board" },
    h(BoardDiagram, { sel }),
    h("div", null,
      dimRow("cols", "Width", inWords("squares across a home row ({min}–{max})", { min: MIN_BOARD_DIM, max: MAX_BOARD_DIM })),
      dimRow("rows", "Length", inWords("squares from your home row to the far one ({min}–{max})", { min: MIN_BOARD_DIM, max: MAX_BOARD_DIM })),
    ),
  );
  const sizeRow = h("div", { className: "td-sizes", role: "group", "aria-label": "Square boards" },
    QUICK_SIZES.map((n) => h("button", { key: n, type: "button", className: "td-size", "aria-pressed": sel.rows === n && sel.cols === n ? "true" : "false", "data-testid": `tienda-size-${n}`, onClick: () => { click(); change((s) => { s.rows = n; s.cols = n; refreshSpots(s); }); } }, `${n} × ${n}`)));
  // (In the two home rows, the form's own words; deeper, the pop-up's.)
  const fitNote = !fits && h("div", { className: "td-fit", role: "alert", "data-testid": "tienda-fit-warning" },
    h("span", null, fitProblem.band !== "home"
      ? [fitSentence(fitProblem), " ", need ? inWords("They need a board at least {need} wide.", { need }) : tr("Take some out.")]
      : need
      ? inWords(bandHasMarks(sel) ? "These pieces won't fit in two home rows {cols} squares wide round the squares marked there. They need a board at least {need} wide." : "These pieces won't fit in two home rows {cols} squares wide. They need a board at least {need} wide.", { cols: sel.cols, need })
      : inWords("These pieces won't fit in two home rows, even {max} squares wide. Take some out.", { max: MAX_BOARD_DIM })),
    need && need !== sel.cols && h("button", { type: "button", className: "td-btn td-plain", "data-testid": "tienda-fit-fix", onClick: () => setDim("cols", need) }, inWords("Make it {n} wide", { n: need })));
  const missingRows = sel.missing && h("div", { key: "missing", className: "td-sub", "data-testid": "tienda-missing-settings" },
    h("div", { className: "td-sub-row" },
      h("span", { className: "td-sub-h" }, "Pairs"),
      h("span", { className: "td-qty" },
        h("button", { type: "button", "aria-label": "One pair fewer", "data-testid": "tienda-missing-count-dec", disabled: sel.missingCount <= 1, onClick: () => { click(); change((s) => { s.missingCount -= 1; s.missingSpots = trimSpots(s.missingSpots, s.missingCount); }); } }, "−"),
        h("output", { "aria-live": "polite", "data-testid": "tienda-missing-count-value" }, String(sel.missingCount)),
        h("button", { type: "button", "aria-label": "One pair more", "data-testid": "tienda-missing-count-inc", disabled: sel.missingCount >= MAX_MISSING_PAIRS, onClick: () => { click(); change((s) => { s.missingCount += 1; fillSpots(s, "missing"); }); } }, "+"),
      )),
    h("div", { className: "td-sub-row" },
      h("span", { className: "td-sub-h" }, "Where"),
      h("span", { className: "td-sub-val", "data-testid": "tienda-missing-where" }, spotsLine(sel.missingSpots, "X")),
      h("button", { type: "button", className: "td-btn td-plain td-small-btn", "data-testid": "tienda-missing-select", onClick: () => { click(); setPicker("missing"); } }, "Select")));

  /* The first time through (guided), the order has to be something
     special: until anything on the form changes, the button waits, and a
     tap on it says so (user). */
  const startSel = React.useMemo(() => JSON.stringify(sel), []);
  const waiting = where === "guided" && JSON.stringify(sel) === startSel;
  const [nudge, setNudge] = React.useState(0);
  // Its Singularity glow, as the special-orders note's (user: same rule):
  // not at first; once a tap lands anywhere but on it, it lights.
  const [btnGlow, setBtnGlow] = React.useState(false);
  /* The first time through (until the story starts over), the form is for
     filling in and taking to Big Glutts: anything on it can be chosen, the
     pieces, the rules and the board (user: "anything should be able to be
     selected, including rules and board layouts"; it had been the pieces
     only), with the square picker and the 3-D views; but not Cancel or
     Standard, and nothing off it (the board, the dock, the corner's
     buttons): those are stopped at the window. Each tap that misses
     lights the button (as before) and throbs it. */
  React.useEffect(() => {
    if (where !== "guided") return undefined;
    const NO = '[data-testid="tienda-order-cancel"], [data-testid="tienda-order-standard"]';
    // (The rules card a rule's "How it works ›" opens, too, open or closing.)
    const OK = '[data-testid="tienda-order"], [data-testid="tienda-picker"], [data-testid="tienda-piece-viewer"], [data-testid="info-overlay"][data-open="true"], [data-fullscreen-toggle], [data-testid="tienda-fit-alert"]';
    const throb = () => requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = document.querySelector('[data-testid="tienda-order-place"]');
      if (!el) return;
      el.classList.remove("td-throb"); void el.offsetWidth; el.classList.add("td-throb");
    }));
    const missed = (e) => {
      const el = e.target && e.target.closest ? e.target : null;
      if (!el) return false;
      if (el.closest(NO)) return true;
      // (The backdrop round the form is a miss: a tap there would put it away.)
      if (el.matches('[data-testid="tienda-order"]')) return true;
      return !el.closest(OK);
    };
    const block = (e) => {
      if (!missed(e)) {
        // (Any tap but on the button itself lights it, as before.)
        if (e.type === "pointerdown" && !(e.target && e.target.closest && e.target.closest('[data-testid="tienda-order-place"]'))) setBtnGlow(true);
        return;
      }
      e.stopImmediatePropagation(); e.stopPropagation();
      if (e.cancelable && e.type !== "pointermove" && e.type !== "touchmove" && e.type !== "wheel") e.preventDefault();
      if (e.type === "pointerdown" || (e.type === "touchstart" && !window.PointerEvent)) { setBtnGlow(true); throb(); }
    };
    const EVENTS = ["pointerdown", "pointerup", "click", "dblclick", "contextmenu", "touchstart", "touchend", "mousedown", "mouseup", "change", "input"];
    // (Drags and the wheel off the form are stopped too: the board stays put.)
    const offForm = (e) => { const el = e.target && e.target.closest ? e.target : null; if (el && !el.closest('[data-testid="tienda-order"]')) { e.stopImmediatePropagation(); e.stopPropagation(); if (e.cancelable && e.type === "wheel") e.preventDefault(); } };
    // (And Escape doesn't put it away.)
    const onKey = (e) => { if (e.key === "Escape" && !document.querySelector('[data-testid="tienda-fit-alert"]')) { e.stopImmediatePropagation(); e.stopPropagation(); if (e.cancelable) e.preventDefault(); } };
    window.addEventListener("keydown", onKey, true);
    EVENTS.forEach((ev) => window.addEventListener(ev, block, { capture: true, passive: false }));
    ["pointermove", "touchmove", "wheel"].forEach((ev) => window.addEventListener(ev, offForm, { capture: true, passive: false }));
    return () => {
      window.removeEventListener("keydown", onKey, true);
      EVENTS.forEach((ev) => window.removeEventListener(ev, block, { capture: true }));
      ["pointermove", "touchmove", "wheel"].forEach((ev) => window.removeEventListener(ev, offForm, { capture: true }));
    };
  }, [where]);
  React.useEffect(() => { if (!nudge) return undefined; const id = setTimeout(() => setNudge(0), 3800); return () => clearTimeout(id); }, [nudge]);
  React.useEffect(() => { if (!waiting) setNudge(0); }, [waiting]);
  // Pieces that won't fit: a tap on the order button brings the warning
  // under Pieces into view and flashes it, rather than doing nothing (user,
  // in the story with 15 pieces on 10 x 10: "the button at the bottom is
  // highlighted, but when you click on it, nothing happens. Something is
  // blocking you from clicking on that button").
  const showFit = () => {
    const el = document.querySelector('[data-testid="tienda-fit-warning"]');
    if (!el) return;
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
    el.classList.remove("td-flash"); void el.offsetWidth; el.classList.add("td-flash");
  };
  const place = () => {
    if (waiting) { click(); setNudge((n) => n + 1); return; }
    if (!fits) { click(); openFit(); return; }
    if (filled) return;
    setFilled(true);
    audio && audio.playOrderFilled && audio.playOrderFilled();
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // (The stamp stays long enough to read before the form goes: user;
    // half a second more since, tdFormAway.)
    setTimeout(() => onPlace(sel), reduced ? 1400 : 3200);
  };
  // (The standard order: no law, the first-turn handicap included.)
  const standard = () => { click(); replace(standardSelections()); };
  const lawsOn = RULE_LAWS.filter((l) => sel.laws[l.key]).length;
  const summary = classic
    ? `${inWords("{n} pieces a side", { n: total })} · ${inWords("{board} board", { board: boardLabel(sel) })}`
    : [
      inWords("{n} pieces a side", { n: total }),
      inWords(lawsOn === 1 ? "{n} rule" : "{n} rules", { n: lawsOn }),
      inWords("{board} board", { board: boardLabel(sel) }),
      sel.missing ? inWords(sel.missingCount === 1 ? "{n} cut pair" : "{n} cut pairs", { n: sel.missingCount }) : null,
      sel.laws.blackHoleSquares ? tr(holeSetsOf(sel) === 2 ? "2 sets of singularities" : "singularities") : null,
    ].filter(Boolean).join(" · ");
  // The form's sections, numbered as they come (the classic page has no Rules).
  let secNo = 0;
  const sec = (title, note, ...body) => h("div", { className: "td-sec" },
    h("div", { className: "td-sec-h" }, `${++secNo} · ${title}`, note ? h("small", null, note) : null),
    ...body);

  return h("div", { className: "td-layer", "data-testid": "tienda-order", "data-classic": classic ? "true" : "false", "data-filled": filled ? "true" : "false", role: "dialog", "aria-modal": "true", "aria-label": "Order form: custom rules", onClick: (e) => { if (e.target === e.currentTarget && !filled) onCancel(); } },
    h(Style),
    h("div", { className: `td-form${filled ? " td-filled" : ""}` },
      h("div", { className: "td-form-scroll" },
        h("div", { className: "td-stamp", "aria-hidden": "true" }, "Store use only"),
        h("div", { className: "td-form-head" },
          h("div", null,
            h("div", { className: "td-form-sub" }, "Games & Hobby Dept. · Fall & Winter Catalog 1975"),
            h("h2", { className: "td-form-title" }, "ORDER FORM"),
          ),
          h("div", { className: "td-form-note" }, "Please print. Mark boxes with an X."),
        ),
        // Every rule at once, first on the form (user: "a switch ... at the
        // top of all custom setting menus to turn all laws on").
        !classic && h("div", { className: "td-all" },
          check("all-laws", allLawsOn(sel), "All rules", "Mark this box for every rule in section 2; clear it for none." + (allLawsOn(sel) && warnings.some((w) => w.key === "cantileverPivot") ? " Cantilever pivot needs a Codo, Hombro, Cruce, Bota, Rayo, Zeta, Zurdo or Diestro: order one in section 1." : ""),
            () => { pivotHush.hush(); change((s) => setAllLaws(s, !allLawsOn(s))); })),
        sec("Pieces", "quantity for each side — the other side gets the same",
          pieceRows,
          // As many as fit (the note once it's a big army).
          h("div", { className: "td-total", "data-testid": "tienda-piece-total" },
            h("span", null, "Pieces per side"),
            h("span", null, String(total))),
          bigArmy && h("div", { className: "td-form-note", "data-testid": "tienda-big-army" }, BIG_ARMY_NOTE),
          fitNote,
          // A shuffled start, as the other worlds' menus have it (user: "this
          // is no longer just for Futuris"). Not on the classic page.
          !classic && check("random", !!sel.random, "Shuffled start", "The pieces set out in a random order.", () => change((s) => { s.random = !s.random; })),
          // Anywhere in your half (user: "an option to allow pieces ... anywhere
          // on your side of the board"): where the game sets them out. Not on
          // the classic page (its one board waits for the Singularity too).
          !classic && check("half-start", !!sel.halfStart, HALF_START.name, HALF_START.note, () => change((s) => { s.halfStart = !s.halfStart; })),
          // Place pieces manually (user: "is set out by hand in every relevant
          // menu now?"): the setup's Starting position, as the dock and the
          // worlds' menus set it; Place order then sets your pieces out first.
          x && x.onStartByHand && check("by-hand", !!x.startByHand, "Place pieces manually", "Place your pieces yourself before the game; the other side mirrors yours.", () => x.onStartByHand(!x.startByHand)),
          x && x.onStartByHand && x.startByHand && h("div", { className: "td-sub", "data-testid": "tienda-by-hand-settings" },
            h("span", { className: "td-sub-h" }, "Pieces in"),
            h("div", { className: "td-seg", role: "group", "aria-label": "Where your pieces may be placed" },
              h("button", { type: "button", "aria-pressed": x.ownHalf ? "false" : "true", "data-testid": "tienda-by-hand-rows", onClick: () => { click(); if (x.ownHalf) x.onToggleOwnHalf(); } }, "Back 3 rows"),
              h("button", { type: "button", "aria-pressed": x.ownHalf ? "true" : "false", "data-testid": "tienda-by-hand-half", onClick: () => { click(); if (!x.ownHalf) x.onToggleOwnHalf(); } }, "My half"))),
        ),
        !classic && sec("Rules", "check each one you want", lawRows),
        // The board's size (and cut squares) wait for the Singularity; the
        // classic page has the one 10 x 10 board and no Board section.
        !classic && sec("Board", sel.halfStart ? "any width and length; each side starts anywhere in its half" : "any width and length; each side starts in its two home rows",
          boardRows,
          sizeRow,
          check("missing", !!sel.missing, "Missing squares", "Pairs of squares cut clean out of the board; nothing can stand on them or pass over them.", () => change((s) => { s.missing = !s.missing; if (s.missing) fillSpots(s, "missing"); })),
          missingRows,
          ...holeRows,
        ),
        sec("Who's playing", null, h(OpponentSection, { x, audio })),
        sec("Carbon copies", "keep this order to use again (this browser only; not the opponent)",
          h(CarbonCopies, { sel, audio, onLoad: (n) => replace(n) }),
        ),
      ),
      h("div", { className: "td-foot" },
        h("div", { className: "td-foot-total", "data-testid": "tienda-order-summary" }, summary, h("br"), !fits ? h("button", { type: "button", className: "td-fit-link", "data-testid": "tienda-fit-link", onClick: () => { click(); openFit(); } }, "Won't fit this board — see Pieces ›") : h("b", null, where === "guided" ? "Special order: at your Big Glutts, Games Dept." : where === "home" ? "Delivered to your home" : "No charge — in-store demonstration")),
        h("div", { className: "td-foot-btns" },
          h("button", { type: "button", className: "td-btn td-plain" + (where === "guided" ? " td-locked" : ""), "data-testid": "tienda-order-cancel", onClick: onCancel, disabled: filled, "aria-disabled": where === "guided" ? "true" : undefined }, "Cancel"),
          h("button", { type: "button", className: "td-btn td-plain" + (where === "guided" ? " td-locked" : ""), "data-testid": "tienda-order-standard", onClick: standard, disabled: filled, "aria-disabled": where === "guided" ? "true" : undefined }, "Standard"),
          h("button", {
            type: "button", "data-testid": "tienda-order-place", disabled: filled, onClick: place,
            // (Greyed and unlit while the pieces won't fit; a tap shows why.)
            className: `td-btn td-primary${!fits ? " td-off" : ""}${btnGlow && fits ? " td-sing-glow" : ""}${waiting ? " td-wait" : ""}`,
            "aria-disabled": waiting || !fits ? "true" : undefined, "data-waiting": waiting ? "true" : "false", "data-fits": fits ? "true" : "false",
          }, where === "guided" ? "Order it at Big Glutts \u203a" : "Place order & play"),
        ),
        nudge ? h("p", { key: nudge, className: "td-nudge", role: "alert", "data-testid": "tienda-order-nudge" }, "Be sure to order some new special pieces first \u2014 or new rules, or a new board.") : null,
      ),
      filled && h("div", { className: "td-filled-stamp", "data-testid": "tienda-order-stamp", "aria-hidden": "true" },
        where === "guided" ? [h("b", { key: "b" }, "Take to store"), h("span", { key: "s" }, "Special order · Big Glutts · Dept. 49")] : [h("b", { key: "b" }, "Order filled"), h("span", { key: "s" }, "Games & Hobby · Dept. 49")]),
    ),
    viewer && h(WoodPieceViewer, {
      key: viewer.key,
      type: viewer.type, name: viewer.name, detail: viewer.detail, cat: viewer.cat, price: viewer.price,
      fromRect: viewer.rect, closing: viewer.closing, audio,
      onClose: closeViewer,
      onClosed: () => setViewer(null),
    }),
    picker && h(SquarePicker, {
      key: picker, sel, kind: picker, audio,
      onDone: (d) => { replace(d); setPicker(null); },
      onCancel: () => setPicker(null),
    }),
    fitOpen && fitProblem && h(FitAlert, {
      problem: fitProblem, look: STORE_FIT_LOOK, testid: "tienda-fit-alert", onClose: hideFit,
      onWiden: (n) => setDim("cols", n),
      // Or anywhere in their half: the game's (not on the classic page, nor
      // placing by hand, where they go where you put them), or yours.
      onHalfStart: classic || (x && x.startByHand) ? null : () => change((s) => { s.halfStart = true; }),
      onPlaceInHalf: x && x.onStartByHand ? () => { click(); if (!x.startByHand) x.onStartByHand(true); if (!x.ownHalf) x.onToggleOwnHalf(); } : null,
      // (To the warning under Pieces, in view and flashed.)
      onTakeOut: () => { hideFit(); setTimeout(showFit, 60); },
    }),
  );
}
// The too-many-pieces pop-up on the form's own paper.
const STORE_FIT_LOOK = {
  backdrop: "rgba(26,18,11,0.55)", surface: PAPER, ink: INK, muted: "#6E5D4A", accent: RED, accentInk: "#F7EEDB", warn: RED,
  line: "rgba(46,33,24,0.45)", lineW: "1.5px", radius: "2px", display: FRANKLIN, displayWeight: 900, body: FRANKLIN,
  caps: "none", track: "0.01em", glow: "none", shadow: "0 1px 0 #d8ccb0, 0 24px 60px rgba(10,6,3,0.55)",
};

// Fewer missing pairs: rolled spots go first, then the last placed.
function trimSpots(spots, count) {
  const list = spots.slice();
  while (list.length > count) {
    const i = list.map((p) => p.random).lastIndexOf(true);
    list.splice(i >= 0 ? i : list.length - 1, 1);
  }
  return list;
}
// Is anything marked in a side's two home rows?
function bandHasMarks(sel) {
  return [...missingCellsOf(sel), ...holeCellsOf(sel)].some((c) => c.row < 2 || c.row >= sel.rows - 2);
}
