/* Futuris's Singularity: the Anomaly random-setup button, the masthead
   5-tap reveal, the single-click commit, the toll/collapse/blackout/
   sphere cinematic, and the sphere's own menu — root labels distributed
   around the sphere (MATTER/LAWS/TOPOLOGIES), each opening a real
   holographic overlay of sub-items, finished by a triple-tap that
   reveals a BEGIN GAME summary menu with real Opponent/AI controls
   (SINGULARITY_DESIGN.md Part 1, themes/futuris-singularity.js).

   The gesture under test: tap the EL CABEZA masthead five times to
   reveal the massive SINGULARITY invite overlay, then a single click on
   it begins the sequence — the cathedral bell tolls while a black
   curtain fades up over ~2s (the TOLLING phase), then it hands off to
   the collapse: the board warps into a wormhole for ~3.2s, hard-cuts to
   silent black, then settles on a draggable, Fresnel-glow sphere. Fewer
   than five taps reveal nothing, and clicking outside the invite
   dismisses it.

   Pixel-level shader correctness (the funnel's curve, the rim's exact
   shape) isn't realistically Playwright-testable — see the screenshot
   at the bottom for manual visual review. What IS tested here: the
   phase sequence actually reaches each stage in order, the audio
   really goes silent exactly when the screen goes black (not "soon
   after"), the sphere really responds to drag, tapping a root label
   opens the right holographic overlay, its checkboxes/drum rollers
   actually mutate the real selections (and clicking outside closes it
   without losing them), a bare-sphere triple-tap reveals the summary
   menu, and Opponent/AI/Begin Game on that menu drive the exact same
   game-start path the normal dock does — not a re-implementation of
   it. Every check reads real state (data attributes, a test-only
   window hook mirroring both Web Audio's actual gain value and the
   sphere's own selections, inline opacity, aria-pressed) — never DOM
   presence alone, which proves nothing on an always-mounted element. */

import { chromium } from "playwright";
import path from "path";
import { fileURLToPath } from "url";
import { openDockPanel, waitForDockCorner, reopenDockPanelFromCorner } from "./dock-helpers.mjs";
import { clearOfKeyboard } from "./keyboard-helpers.mjs";
import { frames } from "./at-rest.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const file = path.join(__dirname, "..", "dist", "el-cabeza-futuris.html");

// The bell-toll / fade-to-black lead-in (SINGULARITY_TOLL_MS = 2000ms in
// themes/futuris-singularity.js) plus generous margin for this sandbox's
// very variable timing, before the collapse proper begins.
const TOLL_TO_COLLAPSE_MS = 3600;
// Collapse (3200ms) + blackout dwell (700ms), with generous margin.
const COLLAPSE_TO_SPHERE_MS = 5500;

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--allow-file-access-from-files"] });
const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
// ERR_CERT_AUTHORITY_INVALID is the blocked Google Fonts fetch as this
// sandbox's TLS-intercepting proxy reports it — an environment limit.
page.on("console", (m) => { if (m.type() === "error" && !/ERR_CONNECTION_RESET|ERR_CERT_AUTHORITY_INVALID/.test(m.text())) errors.push(m.text()); });

const poll = async (fn, ms = 20000, step = 200) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) return null; await new Promise((r) => setTimeout(r, step)); } };
let failures = 0;
const check = (label, cond, detail) => {
  if (!cond) failures++;
  console.log(`  ${cond ? "ok  " : "FAIL"} ${label}${!cond && detail ? " — " + detail : ""}`);
};

await page.goto(`file://${file}`);
await page.waitForTimeout(1200);
await openDockPanel(page);

const anomalyBtn = page.locator("button", { hasText: "Anomaly" }).first();
check("Anomaly button present", (await anomalyBtn.count()) > 0);

// Anomaly still just re-rolls the layout, and doing so repeatedly is fine.
await anomalyBtn.click();
await page.waitForTimeout(200);
await anomalyBtn.click();
await page.waitForTimeout(300);
check("board survives repeated Anomaly re-rolls",
  await page.evaluate(() => !!document.querySelector('canvas[data-testid="board-canvas"]')));

const invitePresent = () => page.evaluate(() => !!document.querySelector(".ec-singularity-invite-backdrop"));
const cinematicPhase = () =>
  page.evaluate(() => document.querySelector('[data-testid="singularity-overlay"]')?.dataset.singularityPhase || null);
const dockOpen = () => page.evaluate(() => document.querySelector('[data-testid="dock-panel"]')?.dataset.open);
const masterGain = () => page.evaluate(() => window.__EC_TEST_MASTER_GAIN__);
const sphereState = () => page.evaluate(() => window.__EC_TEST_SINGULARITY__);

// The masthead's box is captured ONCE, up front, and every tap clicks the
// same fixed point on it. The title runs continuous CRT jitter/vertical-
// hold animations, so re-measuring its box per tap chases a moving target
// and some taps land in the sub-pixel gaps between the (imperatively
// split) letter spans — measure once, aim at a point that's reliably on a
// glyph, and every tap lands. A real finger/mouse never has this trouble;
// it's purely harness precision against an animated element.
const titleBox = await page.locator(".ec-title").first().boundingBox();
const tapX = titleBox.x + titleBox.width / 2;
const tapY = titleBox.y + titleBox.height / 2;
async function tapMasthead() {
  await page.mouse.click(tapX, tapY);
}
async function tapMastheadNTimes(n) {
  for (let i = 0; i < n; i++) { await tapMasthead(); await page.waitForTimeout(140); }
}
async function clickInvite() {
  const b = await page.locator(".ec-singularity-invite-btn").boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.up();
}
// End Active Game is a no-op while a move is animating (busy) — in an AI
// game that can be the AI's own move — so keep pressing until the game has
// actually ended (the button swaps to Reset Game).
async function endActiveGame() {
  const btn = page.locator('[data-testid="end-game"]');
  for (let i = 0; i < 20 && (await btn.count()) > 0; i++) {
    await btn.click().catch(() => {});
    await page.waitForTimeout(500);
  }
}

// The whole trigger, reused later (line ~389): five taps + one click,
// through the toll and collapse, settling on the sphere.
// A tap can occasionally miss the jittering title, leaving the count short;
// retry (after letting the partial count lapse) until the invite is up.
async function triggerSingularity() {
  for (let attempt = 0; attempt < 3; attempt++) {
    await tapMastheadNTimes(5);
    await page.waitForTimeout(300);
    if (await invitePresent()) break;
    await page.waitForTimeout(2700);
  }
  await clickInvite();
  await page.waitForTimeout(TOLL_TO_COLLAPSE_MS);
  await page.waitForTimeout(COLLAPSE_TO_SPHERE_MS);
}

// ---- fewer than five taps reveals nothing ----
await tapMastheadNTimes(3);
await page.waitForTimeout(300);
check("three masthead taps do not reveal the invite", !(await invitePresent()));
// The window is short — let a partial count lapse before the real run.
await page.waitForTimeout(2700);

// ---- five taps reveal the invite ----
// (Retried like triggerSingularity: a harness click can land between the
// jittering letters and not count — see tapMasthead's comment.)
for (let attempt = 0; attempt < 3; attempt++) {
  await tapMastheadNTimes(5);
  await page.waitForTimeout(300);
  if (await invitePresent()) break;
  await page.waitForTimeout(2700);
}
check("five masthead taps reveal the SINGULARITY invite", await invitePresent());

// ---- a single click commits: bell toll first, then the collapse ----
await clickInvite();
await page.waitForTimeout(400);
check("clicking the invite begins the toll lead-in",
  (await cinematicPhase()) === "tolling", `phase=${await cinematicPhase()}`);
await page.waitForTimeout(TOLL_TO_COLLAPSE_MS);
check("the toll hands off to the collapse",
  (await cinematicPhase()) === "collapsing", `phase=${await cinematicPhase()}`);

// ---- the collapse reaches a hard, silent cut to black ----
// (The dock-open regression the old suite guarded no longer applies:
// the trigger is the masthead, not a dock button held open — a masthead
// tap closes the panel by design, so the dock is not up during the
// cinematic at all. dockOpen() stays available for other reads.)
await page.waitForTimeout(COLLAPSE_TO_SPHERE_MS);
const finalPhase = await cinematicPhase();
check("the collapse hands off to the sphere", finalPhase === "sphere", `phase=${finalPhase}`);
check("audio is silent by the time the sphere settles (cut at the black frame, not after)",
  (await masterGain()) === 0, `gain=${await masterGain()}`);

await page.screenshot({ path: "/tmp/futuris-singularity-sphere.png" });

// ---- no How to play in the corner in the Singularity (the user);
// the full-screen button still works over the sphere ----
check("no How to play in the corner over the sphere", (await page.locator('[data-testid="how-to-play"]').count()) === 0);
check("the full-screen button sits above the sphere too",
  await page.locator('button[aria-label$="full screen"]').evaluate((el) => Number(getComputedStyle(el).zIndex) > 2000));

// ---- root label geometry setup. The drag-actually-rotates-it check
// runs LATER (after the tap-driven overlay tests below), deliberately:
// a drag doesn't return the sphere to its starting orientation when
// released (only the COAST velocity decays to zero — the rotation
// itself is permanent, exactly as a real momentum-driven drag should
// behave), so testing it here first would leave whichever label is
// currently front no longer centered under the very next "tap dead
// center" assumption those tests depend on. ----
const overlay = page.locator('[data-testid="singularity-overlay"]');
const obox = await overlay.boundingBox();
const cx = obox.x + obox.width / 2;
let cy = obox.y + obox.height / 2;

// ---- the sphere arrives with its NORTH pole facing the player, the
// how-to text hidden behind a faint line at the bottom middle ----
const arrival = await sphereState();
check("the sphere arrives with its north pole facing you",
  arrival.northPoleFacing > 0.99, `northPoleFacing=${arrival.northPoleFacing}`);
check("the sphere's instructions are hidden until asked for",
  (await page.locator('[data-testid="sphere-help-button"]').count()) === 1 &&
    (await page.locator('[data-testid="sphere-help-text"]').count()) === 0);
// The Back button sits ghosted until the pointer is on it.
const backOpacity = () => page.locator('[data-testid="singularity-back-button"]').evaluate((el) => Number(getComputedStyle(el).opacity));
check("Back is ghosted while not hovered", (await backOpacity()) < 0.5, String(await backOpacity()));
await page.locator('[data-testid="singularity-back-button"]').hover();
await page.waitForTimeout(300);
check("...and lights up on hover", (await backOpacity()) > 0.95, String(await backOpacity()));
await page.mouse.move(cx, cy);
await page.waitForTimeout(300);
const helpBox = await page.locator('[data-testid="sphere-help-button"]').boundingBox();
const vp = page.viewportSize();
check("the help line sits at the bottom middle of the screen",
  !!helpBox && Math.abs(helpBox.x + helpBox.width / 2 - vp.width / 2) < 4 && helpBox.y > vp.height * 0.85,
  JSON.stringify(helpBox));
await page.locator('[data-testid="sphere-help-button"]').hover();
await page.waitForTimeout(150);
check("hovering the help line shows the instructions",
  (await page.locator('[data-testid="sphere-help-text"]').count()) === 1);
await page.mouse.move(cx, cy);
await page.waitForTimeout(150);
check("moving off the help line hides them again",
  (await page.locator('[data-testid="sphere-help-text"]').count()) === 0);
// Tapping the line pins the text open; its link opens the rules cards.
await page.locator('[data-testid="sphere-help-button"]').click();
await page.waitForTimeout(150);
await page.locator('[data-testid="sphere-help-rules"]').click();
await page.waitForTimeout(500);
check("the help's Game rules link opens the Quick rules card above the sphere",
  (await page.locator('[data-testid="info-overlay"]').getAttribute("data-open")) === "true" &&
    (await page.locator('[data-testid="rules-card-quick"]').count()) === 1);
await page.mouse.click(6, 6); // a tap outside the card
await page.waitForTimeout(500);
check("a tap outside closes it, back on the sphere",
  (await page.locator('[data-testid="info-overlay"]').getAttribute("data-open")) === "false");
await page.mouse.move(cx, cy);
await page.waitForTimeout(150);
await tiltBackToEquator(0.05);

async function dragSphereBy(dx) {
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  const steps = 20;
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(cx + (dx * i) / steps, cy, { steps: 1 });
    await page.waitForTimeout(8);
  }
  await page.mouse.up();
}

const closeOverlay = async () => {
  await page.mouse.click(obox.x + obox.width - 24, obox.y + obox.height - 24);
  await page.waitForTimeout(200);
};

// The label band sits on the sphere's actual geometric equator
// (LABEL_CENTER_V, themes/futuris-singularity.js), which does NOT
// generally coincide with the viewport's own vertical center — the
// camera looks at the sphere from an elevated angle inherited from
// the board view, so "straight ahead" and "the equator" are two
// different latitudes. Rather than hardcode that offset (viewport-
// dependent, and liable to drift if the camera framing is ever
// retuned), probe a small range of vertical offsets once, up front,
// for whichever one actually lands on a label, and reuse that
// calibrated y for every following tap in this test.
async function calibrateLabelCy() {
  for (const off of [0, 60, 120, 180, 240, -60, -120]) {
    await page.mouse.click(cx, cy + off);
    await page.waitForTimeout(200);
    const s = await sphereState();
    if (s.stage === "overlay" && s.activeCategory) {
      await closeOverlay();
      return cy + off;
    }
    // A miss is a bare tap — let it age out of the triple-tap window so
    // three misses in a row can't finish the sphere.
    await page.waitForTimeout(550);
  }
  return cy; // calibration failed to find any label — let later checks report why
}
cy = await calibrateLabelCy();

// Polls the sphere's own rotation (exposed on the test hook) until two
// consecutive reads agree, rather than a fixed delay — the release
// coast decays out over a variable amount of real time under this
// sandbox's own documented latency spikes, and tapping while it's
// still drifting can land off a label's center by more than
// LABEL_U_HALF_WIDTH, missing every category. (Frames drawn between the
// two: a machine that draws two a second gives the same reading twice.)
async function waitForSphereSettle(timeoutMs = 6000) {
  let last = await page.evaluate(() => window.__EC_TEST_SINGULARITY__?.sphereRotationY);
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await page.waitForTimeout(120);
    await frames(page);
    const cur = await page.evaluate(() => window.__EC_TEST_SINGULARITY__?.sphereRotationY);
    if (cur === last) return;
    last = cur;
  }
}

// ---- root labels are distributed around the sphere with no checkbox
// of their own; whichever label the sphere's own per-cycle shuffle
// (shuffleRootLabels, themes/futuris-singularity.js) assigned the u=0.5
// slot sits front-and-center after the BLACKOUT->SPHERE auto-centering
// raycast, so a plain tap dead center opens ITS holographic overlay —
// MATTER isn't guaranteed to be that label any more, so read the
// actual arrangement off the test hook rather than assuming it ----
let state = await sphereState();
const frontKey = state.rootLabels?.find((r) => Math.abs(r.u - 0.5) < 1e-6)?.key;
await page.mouse.click(cx, cy);
await page.waitForTimeout(250);
state = await sphereState();
check("tapping the front-facing root label opens its overlay",
  state.stage === "overlay" && state.activeCategory === frontKey,
  `frontKey=${frontKey} ${JSON.stringify(state)}`);
check("the category overlay is actually rendered",
  (await page.locator('[data-testid="category-overlay"]').count()) > 0);
await closeOverlay();

// Brings a given root label's overlay into view regardless of where
// the per-cycle shuffle put it: taps the currently-front label, and if
// it's not the target, closes that overlay (only if the tap actually
// landed on a label and opened one — a miss lands as a genuine bare
// tap on the sphere itself, and firing a second stray click right
// after it risks tipping the triple-tap-to-finalize counter).
//
// The drag is velocity/momentum-driven (see updateSphereVisuals's
// dragVelocity coast), not a fixed rotation per fixed pixel distance —
// the SAME 420px drag measurably rotates the sphere by a different
// amount from one call to the next under this sandbox's own variable
// frame timing (confirmed by logging real rotation deltas: consecutive
// "identical" drags produced deltas differing by tens of degrees). A
// big enough overshoot can land dead in the narrow gap between two
// labels' hit zones (untested state: activeCategory null) — repeating
// the same full-size drag from there is just as likely to overshoot
// again. So a gap-landing gets a much smaller corrective nudge instead
// of another full step, to settle onto the nearest label rather than
// vault past it; landing on a real (wrong) label still takes a full
// step onward. The guard is generous (not "2 drags always suffice")
// precisely because drag distance isn't reliable here.
// A category's label tapped as a player would: if it's on the front of the
// sphere (clear of its rim), a tap on it, wherever it is on screen; if not,
// the sphere dragged a little its way, and a look again. (It used to tap
// the middle and drag set distances between, hoping the coast had brought
// the label there; how far a drag coasts goes with how fast the moves
// came, so on a slow or busy machine it could go round and round and never
// land: CI on 2ffe0f9, and once on cc1ad27.) The sphere's levelled first:
// seen from the camera's height a level sphere's labels face it at 0.63 at
// best (a facing of 1 is head on), and every 0.1 of tilt the wrong way
// takes about 0.09 off that. So the old mark, 0.55, was a narrow window a
// drag (0.44 a time, more on a slow machine) could hop clean over, and out
// of reach with the 0.15 of tilt tiltBackToEquator() allowed: CI on b709aca,
// after CONFIGURATIONS had the sphere tipped up 1.9.
const FACING_TO_TAP = 0.3;
async function navigateToCategory(targetKey) {
  for (let guard = 0; guard < 16; guard++) {
    let s = await sphereState();
    if (s.stage === "overlay") {
      if (s.activeCategory === targetKey) return s;
      await closeOverlay();
      s = await sphereState();
    }
    if (Math.abs(Math.atan2(Math.sin(s.sphereRotationX), Math.cos(s.sphereRotationX))) > 0.05) {
      await tiltBackToEquator(0.05);
      s = await sphereState();
    }
    const spot = (s.rootLabelSpots || []).find((l) => l.key === targetKey);
    if (process.env.EC_DEBUG_NAV) console.error(`  [nav->${targetKey}] guard=${guard} stage=${s.stage} rot=${s.sphereRotationY} tilt=${s.sphereRotationX} spot=${JSON.stringify(spot)}`);
    if (spot && spot.facing > FACING_TO_TAP) {
      await page.mouse.click(spot.x, spot.y);
      await page.waitForTimeout(250);
      const after = await sphereState();
      if (after.activeCategory === targetKey) return after;
      // (A miss is a bare tap: let it age out of the triple-tap window.)
      await page.waitForTimeout(550);
      continue;
    }
    // Dragging right brings what's on the left (front or back) round
    // toward the middle, and left what's on the right.
    await dragSphereBy(spot && spot.x > cx ? -110 : 110);
    await waitForSphereSettle(); // let the release coast decay out
  }
  return sphereState();
}

state = await navigateToCategory("matter");
check("dragging brings MATTER into view regardless of the shuffled arrangement",
  state.activeCategory === "matter", `activeCategory=${state.activeCategory}`);

// ---- MATTER: one row per piece type, each with a 3D still and a count
// roller on the right — the 1×3 and 2×3 blocks included (they used to be
// on/off checkboxes) ----
const rowKeys = await page.locator('[data-testid^="matter-row-"]').evaluateAll((els) => els.map((e) => e.dataset.testid.replace("matter-row-", "")));
check("MATTER lists every piece type as the same kind of row (18, each Arco size its own)",
  rowKeys.join(",") === "cabeza,turrito,flaco,chato,opa,block1x3,block2x3,arcoChico,arcoAlto,arcoAncho,codo,hombro,cruce,bota,rayo,zeta,zurdo,diestro", rowKeys.join(","));
check("no checkbox rows are left for pieces", (await page.locator('[data-testid^="matter-piece-"]').count()) === 0);
{
  // Place pieces manually in MATTER's Setup too (user: "is set out by hand in
  // every relevant menu now?"), under Randomized Start.
  const byHand = page.locator('[data-testid="matter-by-hand"]');
  check("Place Pieces Manually under Randomized Start, unticked", (await byHand.count()) === 1 && (await byHand.getAttribute("data-checked")) === "false"
    && (await page.locator('[data-testid="matter-by-hand-half"]').count()) === 0);
  await byHand.scrollIntoViewIfNeeded();
  await byHand.click();
  await page.waitForTimeout(200);
  check("...ticked: Anywhere In My Half under it, kept as the setup's", (await byHand.getAttribute("data-checked")) === "true"
    && (await page.locator('[data-testid="matter-by-hand-half"]').count()) === 1 && await page.evaluate(() => localStorage.getItem("el-cabeza:start-position") === "hand"));
  await byHand.click();
  await page.waitForTimeout(200);
  check("...and unticked again", (await byHand.getAttribute("data-checked")) === "false");
  // (Back to the top of the list, as the checks below expect it.)
  await page.locator('[data-testid="category-overlay"]').evaluate((el) => { el.scrollTop = 0; });
  await page.waitForTimeout(400);
}
check("each row's still is a rendered 3D image",
  (await page.locator('[data-testid^="matter-view-"] img').count()) === 18);
// More below (user: the newest pieces, at the list's foot, seemed not to
// be there): said at the panel's foot while there's more, gone at its end.
{
  const panel = page.locator('[data-testid="category-overlay"]');
  check("...more of the list below, said at the panel's foot", (await panel.getAttribute("data-more")) === "true" &&
    (await page.locator('[data-testid="category-overlay-more"]').evaluate((el) => +getComputedStyle(el).opacity)) > 0.5);
  await panel.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await page.waitForTimeout(400);
  check("...and not once its end is in view", (await panel.getAttribute("data-more")) === "false");
  await panel.evaluate((el) => { el.scrollTop = 0; });
  await page.waitForTimeout(300);
}
check("the 1×3 Block starts at 0", state.selections.matter.roster.block1x3 === 0, JSON.stringify(state.selections.matter.roster));
await page.locator('[data-testid="roster-block1x3-inc"]').click();
await page.waitForTimeout(150);
state = await sphereState();
check("its roller counts it like the rest", state.selections.matter.roster.block1x3 === 1 &&
  (await page.locator('[data-testid="matter-row-block1x3"]').getAttribute("data-count")) === "1",
  JSON.stringify(state.selections.matter.roster));

// Tapping a still opens the piece in 3D: frameless, over a blurred menu,
// grown out of that still (which is emptied and ringed while it's out),
// turning slowly on its own and turned further by a drag.
// Scroll the list first, so the Codo's row sits partway down: the list
// must keep its place while the viewer is out, and the model must go back
// to that row, not to where it would be with the list at the top.
const matterList = page.locator('[data-testid="category-overlay"]');
await page.locator('[data-testid="matter-view-codo"]').scrollIntoViewIfNeeded();
await matterList.evaluate((el) => { el.scrollTop = Math.min(el.scrollHeight - el.clientHeight, el.scrollTop + 60); });
await page.waitForTimeout(150);
const listScroll0 = await matterList.evaluate((el) => el.scrollTop);
await page.locator('[data-testid="matter-view-codo"]').click();
await page.waitForTimeout(700);
const viewer = page.locator('[data-testid="piece-viewer"]');
check(`the list keeps its scroll while the viewer is open (${listScroll0})`, listScroll0 > 0 && (await matterList.evaluate((el) => el.scrollTop)) === listScroll0);
check("tapping a still opens the 3D viewer for that piece", (await viewer.count()) === 1 && (await viewer.getAttribute("data-piece")) === "codo");
check("...fully open, over a blurred background", (await viewer.getAttribute("data-state")) === "open" &&
  /blur\(9px\)/.test(await viewer.evaluate((el) => el.style.backdropFilter || el.style.webkitBackdropFilter)));
check("...with the still it came from marked as the one being shown",
  (await page.locator('[data-testid="matter-view-codo"]').getAttribute("data-viewing")) === "true");
const yaw0 = await page.evaluate(() => window.__EC_PIECE_VIEWER__ && window.__EC_PIECE_VIEWER__.yaw());
await page.waitForTimeout(600);
const yaw1 = await page.evaluate(() => window.__EC_PIECE_VIEWER__ && window.__EC_PIECE_VIEWER__.yaw());
check("the model turns slowly on its own", typeof yaw0 === "number" && yaw1 > yaw0 && yaw1 - yaw0 < 0.5, `${yaw0} -> ${yaw1}`);
{
  const box = await page.locator('[data-testid="piece-viewer-canvas"]').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(box.x + box.width / 2 + i * 20, box.y + box.height / 2, { steps: 2 });
  await page.mouse.up();
}
const yaw2 = await page.evaluate(() => window.__EC_PIECE_VIEWER__ && window.__EC_PIECE_VIEWER__.yaw());
check("dragging turns it", yaw2 - yaw1 > 1, `${yaw1} -> ${yaw2}`);
await page.screenshot({ path: "/tmp/e2e-singularity-piece-viewer.png" });
await page.mouse.click(12, 12);
await page.waitForTimeout(120);
{
  // Mid-return: the model is headed for the Codo's still where it is now.
  const still = await page.locator('[data-testid="matter-view-codo"]').boundingBox();
  const canvas = await page.locator('[data-testid="piece-viewer-canvas"]').evaluate((el) => {
    const r = el.getBoundingClientRect(), m = el.style.transform.match(/translate\(([-\d.]+)px, ([-\d.]+)px\)/);
    return { cx: parseFloat(el.style.left) + r.width * 0 + parseFloat(el.style.width) / 2, cy: parseFloat(el.style.top) + parseFloat(el.style.height) / 2, tx: m ? +m[1] : null, ty: m ? +m[2] : null };
  });
  const tx = still.x + still.width / 2 - canvas.cx, ty = still.y + still.height / 2 - canvas.cy;
  check(`closing sends the model back to its own row (target ${canvas.tx},${canvas.ty} vs still ${tx.toFixed(1)},${ty.toFixed(1)})`,
    canvas.tx !== null && Math.abs(canvas.tx - tx) < 2 && Math.abs(canvas.ty - ty) < 2);
  check("...with the list still where it was", (await matterList.evaluate((el) => el.scrollTop)) === listScroll0);
}
await page.waitForTimeout(600);
check("a tap outside sends it back into its still and closes it", (await viewer.count()) === 0 &&
  (await page.locator('[data-testid="matter-view-codo"]').getAttribute("data-viewing")) === "false");
check("...leaving the MATTER menu open", (await page.locator('[data-testid="category-overlay"]').count()) === 1);
await page.screenshot({ path: "/tmp/e2e-singularity-matter.png" });

// ---- MATTER also gets a scroll wheel for each of the five ORIGINAL
// pieces, not just the four new ones, so a roster can be customized ----
await page.locator('[data-testid="roster-cabeza-inc"]').click();
await page.waitForTimeout(120);
state = await sphereState();
check("a MATTER roster drum increments its piece count", state.selections.matter.roster.cabeza === 2,
  `roster=${JSON.stringify(state.selections.matter.roster)}`);
// Cabeza is capped at 2 per SINGULARITY_DESIGN.md ("at least one
// required, at most two allowed") — a further increment must clamp,
// not keep climbing.
await page.locator('[data-testid="roster-cabeza-inc"]').click();
await page.waitForTimeout(120);
state = await sphereState();
check("the roster drum clamps at its declared max", state.selections.matter.roster.cabeza === 2,
  `roster.cabeza=${state.selections.matter.roster.cabeza}`);

// The Codo (MATTER's 3-cube L) has its own roster counter, off (0) by
// default; the old inert "L-Pentomino" checkbox is gone.
check("the Codo counter starts at 0 and the L-Pentomino checkbox is gone",
  state.selections.matter.roster.codo === 0 && state.selections.matter.newPieces === undefined &&
    (await page.locator('[data-testid="matter-piece-lPentomino"]').count()) === 0,
  JSON.stringify(state.selections.matter));
await page.locator('[data-testid="roster-codo-inc"]').click();
await page.waitForTimeout(120);
state = await sphereState();
check("the Codo counter increments", state.selections.matter.roster.codo === 1, `roster=${JSON.stringify(state.selections.matter.roster)}`);
await page.locator('[data-testid="roster-codo-dec"]').click();
await page.waitForTimeout(120);
state = await sphereState();

// The Arco: each size its own row and counter (off by default), no size
// switch (user: any mix).
check("the Arco Chico, Alto and Ancho rows start at 0, with no size switch and no old Arch checkbox",
  state.selections.matter.roster.arcoChico === 0 && state.selections.matter.roster.arcoAlto === 0 && state.selections.matter.roster.arcoAncho === 0 &&
    !("arcoSize" in state.selections.matter) && (await page.locator('[data-testid="arco-size"]').count()) === 0 &&
    (await page.locator('[data-testid="matter-piece-arch"]').count()) === 0,
  JSON.stringify(state.selections.matter));
check("...each with its own 3D still", (await page.locator('[data-testid="matter-row-arcoChico"] img, [data-testid="matter-row-arcoAlto"] img, [data-testid="matter-row-arcoAncho"] img').evaluateAll((els) => new Set(els.map((e) => e.getAttribute("src")).filter((v) => v && v.startsWith("data:image"))).size)) === 3);
await page.locator('[data-testid="roster-arcoAlto-inc"]').click();
await page.waitForTimeout(120);
state = await sphereState();
check("the Arco Alto counts on its own", state.selections.matter.roster.arcoAlto === 1 && state.selections.matter.roster.arcoChico === 0, JSON.stringify(state.selections.matter.roster));
await page.locator('[data-testid="roster-arcoAlto-dec"]').click();
await page.waitForTimeout(120);
state = await sphereState();
// No cap but whether they fit (user: "drop it, so the only limit is
// whether the pieces fit, with a short note that big armies weaken the
// computer"): past 10, the note; too many for the board, it says so.
for (let i = 0; i < 5; i++) await page.locator('[data-testid="roster-turrito-inc"]').click();
await page.waitForTimeout(150);
check("12 a side: no cap, a note that big armies weaken the computer",
  (await page.locator('[data-testid="matter-total"]').getAttribute("data-total")) === "12" && (await page.locator('[data-testid="matter-total"]').innerText()) === "12" &&
    /^Big armies weaken the computer/.test(await page.locator('[data-testid="matter-big-army"]').innerText()) && (await page.locator('[data-testid="matter-fit"]').count()) === 0,
  await page.locator('[data-testid="matter-total"]').innerText());
// Too many: a pop-up the moment they stop fitting (user: "there needs to be
// a pop-up ... It needs to be brought to the user's attention what the
// situation is").
const fitAlert = page.locator('[data-testid="singularity-fit-alert"]');
let opas = 0;
while (opas < 8 && !(await fitAlert.count())) { await page.locator('[data-testid="roster-opa-inc"]').click(); opas++; await page.waitForTimeout(80); }
check(`...too many to fit (${opas} more Opas): a pop-up at once, saying so`, (await fitAlert.count()) === 1 && /won't fit in two home rows/i.test(await page.locator('[data-testid="singularity-fit-alert-text"]').textContent()));
await page.screenshot({ path: "/tmp/futuris-singularity-fit-alert.png" });
// Or anywhere in a side's half (user: "an option to allow pieces ...
// anywhere on your side of the board"; "1 & 2"): MATTER's own, or yours.
check("...they'd fit anywhere in a side's half: both ways offered", (await page.locator('[data-testid="singularity-fit-alert-half-start"]').count()) === 1 && (await page.locator('[data-testid="singularity-fit-alert-half-by-hand"]').count()) === 1);
await page.locator('[data-testid="singularity-fit-alert-half-start"]').click();
await page.waitForTimeout(300);
const halfRow = page.locator('[data-testid="matter-half-start"]');
check("...Start them anywhere in my half: gone, MATTER's Anywhere In Your Half checked, no warning", (await fitAlert.count()) === 0 && (await halfRow.getAttribute("data-checked")) === "true" && (await page.locator('[data-testid="matter-fit"]').count()) === 0
  && (await sphereState()).selections.matter.halfStart === true);
await halfRow.click();
await page.waitForTimeout(300);
check("...unchecked: they don't fit, and the pop-up's back", (await fitAlert.count()) === 1 && (await sphereState()).selections.matter.halfStart === false);
await page.locator('[data-testid="singularity-fit-alert-close"]').click();
await page.waitForTimeout(150);
check("...its × puts it away, MATTER still open", (await fitAlert.count()) === 0 && (await sphereState()).activeCategory === "matter");
while (opas < 8) { await page.locator('[data-testid="roster-opa-inc"]').click(); opas++; }
await page.waitForTimeout(150);
check("...more still: it doesn't come back for each", (await fitAlert.count()) === 0);
check("...nine Opas won't fit 10 wide: it says how wide it must be",
  /won't fit in two home rows \d+ squares wide: they need a board at least \d+ wide|won't fit on any board/.test(await page.locator('[data-testid="matter-fit"]').innerText()), await page.locator('[data-testid="matter-fit"]').innerText().catch(() => "none"));
for (let i = 0; i < 8; i++) await page.locator('[data-testid="roster-opa-dec"]').click();
for (let i = 0; i < 5; i++) await page.locator('[data-testid="roster-turrito-dec"]').click();
await page.waitForTimeout(150);
state = await sphereState();
check("...back to seven: no note, no warning", (await page.locator('[data-testid="matter-big-army"]').count()) === 0 && (await page.locator('[data-testid="matter-fit"]').count()) === 0 && state.selections.matter.roster.turrito === 1 && state.selections.matter.roster.opa === 1, JSON.stringify(state.selections.matter.roster));

// ---- clicking outside the overlay closes it, returning control to
// sphere rotation, without discarding the edits just made ----
await closeOverlay();
state = await sphereState();
check("clicking outside the overlay closes it", state.stage === "labels", `stage=${state.stage}`);
check("closing the overlay keeps the edits made inside it",
  state.selections.matter.roster.block1x3 === 1 && state.selections.matter.roster.cabeza === 2,
  JSON.stringify(state.selections.matter));

// ---- TOPOLOGIES gets a drum roller per board dimension instead of
// checkboxes, clamped to the engine's own MIN/MAX_BOARD_DIM (6/20) ----
state = await navigateToCategory("topologies");
check("dragging brings TOPOLOGIES into view regardless of the shuffled arrangement",
  state.activeCategory === "topologies", `activeCategory=${state.activeCategory}`);

if (state.activeCategory === "topologies") {
  for (let i = 0; i < 20; i++) await page.locator('[data-testid="board-rows-inc"]').click();
  await page.waitForTimeout(150);
  state = await sphereState();
  check("TOPOLOGIES' rows drum clamps at the engine's own MAX_BOARD_DIM (20)",
    state.selections.topologies.rows === 20, `rows=${state.selections.topologies.rows}`);

  for (let i = 0; i < 20; i++) await page.locator('[data-testid="board-cols-dec"]').click();
  await page.waitForTimeout(150);
  state = await sphereState();
  check("TOPOLOGIES' cols drum clamps at the engine's own MIN_BOARD_DIM (6)",
    state.selections.topologies.cols === 6, `cols=${state.selections.topologies.cols}`);
  // (Back to 10 wide for the Missing Squares below: 6 wide, MATTER's seven
  // fill all but one of a side's home-row squares, so random pairs landing
  // there stop them fitting about one run in twenty, and the pop-up that
  // says so covers the drums.)
  for (let i = 0; i < 4; i++) await page.locator('[data-testid="board-cols-inc"]').click();
  await page.waitForTimeout(150);

  // ---- TOPOLOGIES: Missing Squares manual placement (the same
  // ghost-grid picker Black Hole Squares uses, just targeting a
  // different selections field — see PAIRED_SQUARE_KINDS in
  // themes/futuris-singularity.js). Toggling it on reveals a placement
  // control; opening its picker and tapping a cell on the player's side
  // stores that cell as the manual missing square (its mirror is the
  // paired one), then closes back to the TOPOLOGIES overlay. ----
  await page.locator('[data-testid="topo-missingSquares"]').click();
  await page.waitForTimeout(150);
  state = await sphereState();
  check("Missing Squares toggles on", state.selections.topologies.missingSquares === true,
    `topologies=${JSON.stringify(state.selections.topologies)}`);
  check("the manual-placement control appears once Missing Squares is on",
    (await page.locator('[data-testid="missing-placement"]').count()) > 0);
  // It must sit DIRECTLY below the Missing Squares toggle (its own
  // sub-option), not appended after the rest of the category.
  const missingPlacementRightAfterToggle = await page.evaluate(() => {
    const toggle = document.querySelector('[data-testid="topo-missingSquares"]');
    const next = toggle && toggle.nextElementSibling;
    return !!next && next.getAttribute("data-testid") === "missing-placement";
  });
  check("the manual-placement control sits directly below the Missing Squares toggle",
    missingPlacementRightAfterToggle);

  // Turning it on places one pair at random right away (count 1).
  state = await sphereState();
  check("turning Missing Squares on places one random pair right away",
    state.selections.missingSquare.count === 1 && state.selections.missingSquare.spots.length === 1 &&
      state.selections.missingSquare.spots[0].random === true,
    JSON.stringify(state.selections.missingSquare));
  check("the placement row has just Select (Random lives in the picker)",
    (await page.locator('[data-testid="missing-place-btn"]').textContent()) === "Select" &&
      (await page.locator('[data-testid="missing-placement"] button', { hasText: /^Random$/i }).count()) === 0);

  await page.locator('[data-testid="missing-place-btn"]').click();
  await page.waitForTimeout(250);
  check("the missing-square ghost-grid picker opens",
    (await page.locator('[data-testid="missing-picker"]').count()) > 0);

  // Multi-select: a tap marks the spot (the random one gives way at the
  // count) without closing; Done commits and closes.
  const missingCell = page.locator('[data-testid="missing-picker"] [data-selectable="true"]').first();
  const missingCellId = await missingCell.getAttribute("data-testid");
  const mm = missingCellId.match(/missing-cell-(\d+)-(\d+)/);
  await missingCell.click();
  await page.waitForTimeout(150);
  check("tapping a cell marks it selected without closing the picker",
    (await page.locator(`[data-testid="${missingCellId}"]`).getAttribute("data-chosen")) === "hand" &&
      (await page.locator('[data-testid="missing-picker"]').count()) > 0 &&
      (await page.locator('[data-testid="missing-confirm"]').count()) === 0);
  await page.locator('[data-testid="missing-picker-done"]').click();
  await page.waitForTimeout(150);
  check("Done shows the SELECTED confirmation",
    (await page.locator('[data-testid="missing-confirm"]').count()) > 0);

  await page.waitForTimeout(950); // the confirm holds ~780ms, then auto-closes
  check("the missing-square picker closes after Done",
    (await page.locator('[data-testid="missing-picker"]').count()) === 0);
  state = await sphereState();
  const missingSpots = state.selections.missingSquare.spots;
  check("the chosen cell is stored as a hand-picked missing-square spot",
    missingSpots.length === 1 && missingSpots[0].row === Number(mm[1]) && missingSpots[0].col === Number(mm[2]) &&
      missingSpots[0].random === false,
    `spots=${JSON.stringify(missingSpots)} chosen=${mm[1]},${mm[2]}`);

  // Reopening (Select) shows the CURRENT selection, editable — same
  // regression this already covers for Black Hole Squares below.
  await page.locator('[data-testid="missing-place-btn"]').click();
  await page.waitForTimeout(250);
  check("reopening the missing-square picker reopens it editable (not stuck confirming)",
    (await page.locator('[data-testid="missing-picker-cancel"]').count()) > 0 &&
      (await page.locator('[data-testid="missing-confirm"]').count()) === 0);
  const missingReopenBg = await page.evaluate((id) => {
    const el = document.querySelector(`[data-testid="${id}"]`);
    return el ? getComputedStyle(el).backgroundColor : null;
  }, `missing-cell-${mm[1]}-${mm[2]}`);
  check("the previously-placed missing square is highlighted as the current selection on reopen",
    missingReopenBg === "rgb(7, 8, 11)", `bg=${missingReopenBg}`);
  await page.locator('[data-testid="missing-picker-cancel"]').click();
  await page.waitForTimeout(200);

  // Random sits in the picker, so the roll shows on the grid as it
  // happens: with the one spot hand-picked, it re-rolls it (dashed, as a
  // random spot) in the draft; Cancel drops the roll, Done keeps it.
  await page.locator('[data-testid="missing-place-btn"]').click();
  await page.waitForTimeout(250);
  await page.locator('[data-testid="missing-picker-random"]').click();
  await page.waitForTimeout(150);
  const shownRandom = await page.locator('[data-testid="missing-picker"] [data-chosen="random"]').count();
  check("Random in the picker shows a freshly rolled spot on the grid",
    shownRandom === 1 && (await page.locator('[data-testid="missing-picker"] [data-chosen="hand"]').count()) === 0,
    `random=${shownRandom}`);
  state = await sphereState();
  check("the roll is only a draft until Done (the stored spot is unchanged)",
    state.selections.missingSquare.spots[0].random === false);
  await page.locator('[data-testid="missing-picker-cancel"]').click();
  await page.waitForTimeout(200);
  state = await sphereState();
  check("Cancel drops the roll",
    state.selections.missingSquare.spots.length === 1 && state.selections.missingSquare.spots[0].random === false &&
      state.selections.missingSquare.spots[0].row === Number(mm[1]) && state.selections.missingSquare.spots[0].col === Number(mm[2]));
  // Random rolls a REAL spot (not a deferral to Begin Game), so it stays
  // a concrete, visible placement — the Black Hole picker below must
  // still show it. Regression for "random loses the selection".
  await page.locator('[data-testid="missing-place-btn"]').click();
  await page.waitForTimeout(250);
  await page.locator('[data-testid="missing-picker-random"]').click();
  await page.waitForTimeout(150);
  await page.locator('[data-testid="missing-picker-done"]').click();
  await page.waitForTimeout(1000);
  state = await sphereState();
  const rolled = state.selections.missingSquare.spots;
  check("Random then Done keeps a real, random missing-square spot",
    rolled.length === 1 && rolled[0].random === true && rolled[0].row >= state.selections.topologies.rows / 2 &&
      (await page.locator('[data-testid="missing-picker"]').count()) === 0,
    JSON.stringify(rolled));

  // The count drum: up to five pairs, filled at random to match.
  for (let i = 0; i < 6; i++) {
    await page.locator('[data-testid="missing-count-inc"]').click();
    await page.waitForTimeout(60);
  }
  state = await sphereState();
  check("the count drum tops out at five pairs, all placed",
    state.selections.missingSquare.count === 5 && state.selections.missingSquare.spots.length === 5,
    JSON.stringify(state.selections.missingSquare));
  // Hand-pick one in the picker (a random one gives way), then lower the
  // count: the hand-picked spot stays, random ones are trimmed.
  await page.locator('[data-testid="missing-place-btn"]').click();
  await page.waitForTimeout(250);
  check("reopening shows the five random spots as random (dashed)",
    (await page.locator('[data-testid="missing-picker"] [data-chosen="random"]').count()) === 5);
  const openCell = page.locator('[data-testid="missing-picker"] [data-selectable="true"]:not([data-chosen])').first();
  const openCellId = await openCell.getAttribute("data-testid");
  await openCell.click();
  await page.waitForTimeout(150);
  check("tapping an open square at the count swaps out a random spot",
    (await page.locator('[data-testid="missing-picker"] [data-chosen="random"]').count()) === 4 &&
      (await page.locator(`[data-testid="${openCellId}"]`).getAttribute("data-chosen")) === "hand");
  await page.screenshot({ path: "/tmp/futuris-missing-picker.png" });
  await page.locator('[data-testid="missing-picker-done"]').click();
  await page.waitForTimeout(1000);
  for (let i = 0; i < 3; i++) {
    await page.locator('[data-testid="missing-count-dec"]').click();
    await page.waitForTimeout(60);
  }
  state = await sphereState();
  const [, or, oc] = openCellId.match(/missing-cell-(\d+)-(\d+)/);
  const trimmed = state.selections.missingSquare.spots;
  check("lowering the count keeps the hand-picked spot and trims random ones",
    state.selections.missingSquare.count === 2 && trimmed.length === 2 &&
      trimmed.some((p) => !p.random && p.row === Number(or) && p.col === Number(oc)),
    JSON.stringify(trimmed));

  await page.mouse.click(obox.x + obox.width - 24, obox.y + obox.height - 24);
  await page.waitForTimeout(200);
}

// ---- LAWS, then TOPOLOGY: Black Hole Squares manual placement (the
// ghost-grid picker). The toggle sits in TOPOLOGY with the board (user:
// "more appropriate there"). Toggling it on reveals a placement control;
// opening its picker and tapping a cell on the player's side stores that
// cell as the manual hole (its mirror is the paired hole), then closes
// back to the TOPOLOGY overlay. --
state = await navigateToCategory("laws");
check("dragging brings LAWS into view regardless of the shuffled arrangement",
  state.activeCategory === "laws", `activeCategory=${state.activeCategory}`);
if (state.activeCategory === "laws") {
  // Every law at once, first in LAWS (user: "a switch ... at the top of all
  // custom setting menus to turn all laws on").
  {
    const LAW_KEYS = ["slide", "diagonalSlide", "shoving", "cantileverPivot", "threeActions", "splitMovement", "splitThree"];
    const all = page.locator('[data-testid="law-all"]');
    const first = await page.evaluate(() => { const r = document.querySelector('[data-testid^="law-"][data-checked]'); return r && r.dataset.testid; });
    check(`All Laws first in LAWS, off (${first})`, first === "law-all" && (await all.getAttribute("data-checked")) === "false");
    await all.click();
    await page.waitForTimeout(150);
    state = await sphereState();
    const on = LAW_KEYS.filter((k) => state.selections.laws[k]);
    check(`...on: every law, Split Movement three pieces the one split (${on.join(" ")})`, on.length === 6 && !state.selections.laws.splitMovement && state.selections.laws.splitThree && (await all.getAttribute("data-checked")) === "true");
    check("...Black Hole Squares, set with the board, left alone", !state.selections.laws.blackHoleSquares);
    // (Closed Corners, the newest law: a row of its own, on with the rest.)
    check("...Closed Corners on with them, its own row in LAWS", state.selections.laws.closedCorners === true && (await page.locator('[data-testid="law-closedCorners"]').count()) === 1);
    // (It keeps you in LAWS: no trip to MATTER for Pivot.)
    await page.waitForTimeout(2200);
    check("...and keeps you in LAWS", (await sphereState()).activeCategory === "laws");
    await all.click();
    await page.waitForTimeout(150);
    state = await sphereState();
    check("...off: none, still in LAWS", !LAW_KEYS.some((k) => state.selections.laws[k]) && state.activeCategory === "laws" && (await all.getAttribute("data-checked")) === "false");
  }
  // Over to TOPOLOGY, where Black Hole Squares sits under Missing Squares.
  await closeOverlay();
  state = await navigateToCategory("topologies");
  check("Black Hole Squares: in TOPOLOGY, with the board", state.activeCategory === "topologies" && (await page.locator('[data-testid="topo-blackHoleSquares"]').count()) === 1 && (await page.locator('[data-testid="law-blackHoleSquares"]').count()) === 0, `activeCategory=${state.activeCategory}`);
  check("...right under Missing Squares", await page.evaluate(() => { const m = document.querySelector('[data-testid="topo-missingSquares"]'); let n = m && m.nextElementSibling; if (n && n.getAttribute("data-testid") === "missing-placement") n = n.nextElementSibling; return !!n && n.getAttribute("data-testid") === "topo-blackHoleSquares"; }));
  await page.locator('[data-testid="topo-blackHoleSquares"]').click();
  await page.waitForTimeout(150);
  state = await sphereState();
  check("Black Hole Squares toggles on", state.selections.laws.blackHoleSquares === true,
    `laws=${JSON.stringify(state.selections.laws)}`);
  check("the manual-placement control appears once Black Hole Squares is on",
    (await page.locator('[data-testid="blackhole-placement"]').count()) > 0);
  // It must sit DIRECTLY below the Black Hole Squares toggle (its own
  // sub-option), not appended after every law.
  const placementRightAfterToggle = await page.evaluate(() => {
    const toggle = document.querySelector('[data-testid="topo-blackHoleSquares"]');
    const next = toggle && toggle.nextElementSibling;
    return !!next && next.getAttribute("data-testid") === "blackhole-placement";
  });
  check("the manual-placement control sits directly below the Black Hole toggle",
    placementRightAfterToggle);

  await page.locator('[data-testid="blackhole-place-btn"]').click();
  await page.waitForTimeout(250);
  check("the ghost-grid picker opens",
    (await page.locator('[data-testid="blackhole-picker"]').count()) > 0);
  // No cell in either side's back two rows is pickable for a Black Hole.
  const bhRows = (await sphereState()).selections.topologies.rows;
  const backRowPickable = await page.evaluate((rows) =>
    [...document.querySelectorAll('[data-testid="blackhole-picker"] [data-selectable="true"]')]
      .some((el) => { const r = Number(el.dataset.testid.split("-")[2]); return r < 2 || r > rows - 3; }), bhRows);
  check("black holes can't be picked in either side's back two rows", !backRowPickable);
  // The Missing Square placed under TOPOLOGIES above (and its mirror)
  // shows on the Black Hole picker in its own look, and isn't pickable.
  const shownMissing = page.locator('[data-testid="blackhole-picker"] [data-occupied-by="missingSquare"]');
  check("the black-hole picker shows every already-placed missing square (2 pairs)",
    (await shownMissing.count()) === 4, `count=${await shownMissing.count()}`);
  check("those missing squares can't be picked as a black hole",
    (await page.locator('[data-testid="blackhole-picker"] [data-occupied-by="missingSquare"][data-selectable="true"]').count()) === 0);
  // Tapping one pulses the red explanatory caption instead of placing.
  await shownMissing.first().click();
  await page.waitForTimeout(150);
  check("tapping a blocked cell pulses the red caption (and places nothing)",
    (await page.locator('[data-testid="blackhole-picker-blocked-caption"]').getAttribute("data-pulse")) === "1" &&
      (await page.locator('[data-testid="blackhole-confirm"]').count()) === 0);

  // A tap marks the square (its partner with it) and the picker stays up
  // (user: "you select the square and it immediately closes that choice
  // menu. That shouldn't happen ... press the square, see the one you've
  // pressed, and then click done"); another square moves it; the same
  // square again leaves it (user's pick); Done confirms and closes.
  const free = await page.evaluate(() => [...document.querySelectorAll('[data-testid="blackhole-picker"] [data-selectable="true"]')]
    .filter((el) => !el.dataset.chosen).map((el) => el.dataset.testid));
  const cellId = free[0], cellId2 = free[free.length - 1];
  const m = cellId2.match(/bh-cell-(\d+)-(\d+)/);
  const chosenOf = (id) => page.locator(`[data-testid="${id}"]`).getAttribute("data-chosen");
  await page.locator(`[data-testid="${cellId}"]`).click();
  await page.waitForTimeout(150);
  check("a tap marks the square, and the picker stays up (no SELECTED yet)",
    (await page.locator('[data-testid="blackhole-picker"]').count()) > 0 && (await page.locator('[data-testid="blackhole-confirm"]').count()) === 0 &&
      (await chosenOf(cellId)) === "hand", `${cellId} ${await chosenOf(cellId)}`);
  // (Drawn as a black hole, a black disc in its set's glowing ring, the
  // partner too: user, the holes were "kind of hard to see".)
  check("...the hole and its partner drawn as black holes, in one colour",
    (await page.locator('[data-testid="blackhole-picker"] [data-hole-set="1"]').count()) === 2 &&
      /radial-gradient/.test(await page.locator(`[data-testid="${cellId}"]`).evaluate((el) => el.style.background)));
  if (process.env.EC_SHOTS) await page.locator('[data-testid="blackhole-picker"]').screenshot({ path: `${process.env.EC_SHOTS}/futuris-hole-picker.png` });
  await page.locator(`[data-testid="${cellId2}"]`).click();
  await page.waitForTimeout(150);
  check("...a tap on another square moves it",
    (await chosenOf(cellId2)) === "hand" && (await chosenOf(cellId)) === null, `${cellId}=${await chosenOf(cellId)} ${cellId2}=${await chosenOf(cellId2)}`);
  await page.locator(`[data-testid="${cellId2}"]`).click();
  await page.waitForTimeout(150);
  check("...a tap on the marked square leaves it marked",
    (await chosenOf(cellId2)) === "hand" && (await page.locator('[data-testid="blackhole-picker"]').count()) > 0 && (await page.locator('[data-testid="blackhole-confirm"]').count()) === 0);
  await page.locator('[data-testid="blackhole-picker-done"]').click();
  await page.waitForTimeout(150);
  check("Done shows the SELECTED confirmation",
    (await page.locator('[data-testid="blackhole-confirm"]').count()) > 0);

  await page.waitForTimeout(950); // the confirm holds ~780ms, then auto-closes
  check("...and the picker closes, back to the menu",
    (await page.locator('[data-testid="blackhole-picker"]').count()) === 0);
  state = await sphereState();
  const man = state.selections.blackHole && state.selections.blackHole.manual;
  check("the chosen cell is stored as the manual black-hole placement",
    !!man && man.row === Number(m[1]) && man.col === Number(m[2]),
    `manual=${JSON.stringify(man)} chosen=${m[1]},${m[2]}`);

  // Reopening the picker (Change placement) must show the CURRENT selection
  // rather than a blank grid: the stored cell reads as chosen, and it's
  // still editable (Cancel present, no SELECTED flash) so it can be moved.
  await page.locator('[data-testid="blackhole-place-btn"]').click();
  await page.waitForTimeout(250);
  check("reopening the picker reopens it editable (not stuck confirming)",
    (await page.locator('[data-testid="blackhole-picker-cancel"]').count()) > 0 &&
      (await page.locator('[data-testid="blackhole-confirm"]').count()) === 0);
  // (Drawn as a black hole: user, they were "kind of hard to see".)
  const reopen = await page.evaluate((id) => {
    const el = document.querySelector(`[data-testid="${id}"]`);
    return el ? { set: el.dataset.holeSet, bg: el.style.background } : null;
  }, `bh-cell-${m[1]}-${m[2]}`);
  check("the previously-placed cell is shown as the current black hole on reopen",
    !!reopen && reopen.set === "1" && /radial-gradient/.test(reopen.bg), JSON.stringify(reopen));
  // Random in the picker moves the hole where you can see it; Cancel puts
  // the hand-picked spot back.
  await page.locator('[data-testid="blackhole-picker-random"]').click();
  await page.waitForTimeout(150);
  state = await sphereState();
  const bhRolled = state.selections.blackHole;
  const bhShown = await page.locator('[data-testid="blackhole-picker"] [data-chosen]').getAttribute("data-testid");
  check("Random in the Black Hole picker rolls a new spot and shows it on the grid",
    bhRolled.random === true && !!bhRolled.manual && bhShown === `bh-cell-${bhRolled.manual.row}-${bhRolled.manual.col}` &&
      (await page.locator('[data-testid="blackhole-picker"]').count()) > 0,
    `stored=${JSON.stringify(bhRolled)} shown=${bhShown}`);
  await page.locator('[data-testid="blackhole-picker-cancel"]').click();
  await page.waitForTimeout(200);
  state = await sphereState();
  check("Cancel puts the hand-picked Black Hole spot back",
    state.selections.blackHole.random === false && !!state.selections.blackHole.manual && state.selections.blackHole.manual.row === Number(m[1]) &&
      state.selections.blackHole.manual.col === Number(m[2]),
    JSON.stringify(state.selections.blackHole));
  // A tap commits as it goes too: Cancel after one puts the spot back.
  await page.locator('[data-testid="blackhole-place-btn"]').click();
  await page.waitForTimeout(250);
  await page.locator(`[data-testid="${cellId}"]`).click();
  await page.waitForTimeout(150);
  await page.locator('[data-testid="blackhole-picker-cancel"]').click();
  await page.waitForTimeout(200);
  state = await sphereState();
  check("...and a tap then Cancel keeps the spot it opened with",
    (await page.locator('[data-testid="blackhole-picker"]').count()) === 0 && state.selections.blackHole.random === false && !!state.selections.blackHole.manual &&
      state.selections.blackHole.manual.row === Number(m[1]) && state.selections.blackHole.manual.col === Number(m[2]),
    JSON.stringify(state.selections.blackHole));
  // Two sets (user: "add the option to increase the number of black hole
  // sets to 2"): the Sets drum in the placement control; two rolls a
  // second spot on your side, the hand-placed one kept; the picker shows
  // both, a square beside the hand-placed one barred (the sets' holes may
  // not touch); one set again drops the second.
  await page.locator('[data-testid="blackhole-sets-inc"]').click();
  await page.waitForTimeout(200);
  state = await sphereState();
  const bh2 = state.selections.blackHole;
  // (How they work, said under Sets, user: "an explanation on the setup
  // page for the two black holes, how they work".)
  check("Sets 2: a second black-hole spot, the hand-placed one kept, said how they work",
    bh2.sets === 2 && !!bh2.second && bh2.manual.row === Number(m[1]) && bh2.manual.col === Number(m[2]) &&
      /either one on the other half: you choose which singularity\. It comes out the normal way, one square past that singularity/.test(await page.locator('[data-testid="blackhole-explain"]').innerText()),
    JSON.stringify(bh2));
  // The box under two sets (user: "a toggle switch that allows them to
  // exit from any of the three other black holes on the board").
  check("...Exit From Any Other Singularity under it, off", (await page.locator('[data-testid="blackhole-any-exit"]').getAttribute("data-checked")) === "false");
  // Off, then On on a line of its own (user: "Red, circled area should
  // start a new line.").
  check("...its words: Off, the other half; On on a new line",
    /the other half of the board\.\nOn: can exit from any other singularity on the board\./.test(await page.locator('[data-testid="blackhole-any-exit"]').innerText()),
    await page.locator('[data-testid="blackhole-any-exit"]').innerText());
  await page.locator('[data-testid="blackhole-any-exit"]').click();
  await page.waitForTimeout(150);
  check("...on: kept in the selections, the words say any of the other three",
    (await sphereState()).selections.blackHole.anyExit === true && /any of the other three/.test(await page.locator('[data-testid="blackhole-explain"]').innerText()));
  await page.locator('[data-testid="blackhole-any-exit"]').click();
  await page.waitForTimeout(150);
  await page.locator('[data-testid="blackhole-place-btn"]').click();
  await page.waitForTimeout(250);
  // (No dashed edge for one placed at random, user: "The dashed ring is
  // confusing". Buttons over the board say which set a tap moves, Set 1
  // first, the other pair dimmed; with Set 2 chosen, a square beside Set
  // 1's hole, the hand-placed one, is barred.)
  const holeCells = () => page.evaluate(() => [...document.querySelectorAll('[data-testid="blackhole-picker"] [data-hole-set]')].map((el) => ({ set: el.dataset.holeSet, dashed: /dashed/.test(el.style.border), dim: el.style.opacity === "0.45" })));
  let hc = await holeCells();
  check("...the picker: four holes, no dashed edges, Set 1 chosen, Set 2's pair dimmed",
    hc.length === 4 && hc.every((c) => !c.dashed) && hc.every((c) => c.dim === (c.set === "2")) &&
      (await page.locator('[data-testid="blackhole-picker-aim-1"]').getAttribute("aria-pressed")) === "true", JSON.stringify(hc));
  // (Which pair a tap places, said and shown, user: "it's not clear which
  // one you're selecting at any given time".)
  const livePair = () => page.evaluate(() => [...document.querySelectorAll('[data-testid="blackhole-picker"] [data-hole-live="true"]')].map((el) => el.dataset.holeSet).join(","));
  check("...a line says which (Set 1, amber), its pair pulsing",
    /^Now placing Set 1 \(amber\): tap a square on your side for its singularity\.$/.test((await page.locator('[data-testid="blackhole-picker-status"]').innerText()).trim()) && (await livePair()) === "1,1",
    `${await page.locator('[data-testid="blackhole-picker-status"]').innerText()} · ${await livePair()}`);
  await page.locator('[data-testid="blackhole-picker-aim-2"]').click();
  await page.waitForTimeout(150);
  check("...Set 2 chosen: the line says so (blue), its pair pulsing now",
    /^Now placing Set 2 \(blue\)/.test((await page.locator('[data-testid="blackhole-picker-status"]').innerText()).trim()) && (await livePair()) === "2,2",
    `${await page.locator('[data-testid="blackhole-picker-status"]').innerText()} · ${await livePair()}`);
  // (A free square beside it, touching it by a side or a corner, as
  // holesTouch bars: on its row first, then the rows either side where a
  // hole can go at all. One of the missing squares or Set 2's hole, placed
  // at random, can sit beside it, taken rather than barred; and the
  // hand-placed one is the picker's last free square, often at the
  // board's edge, where one side is off the board.)
  const nearCell = await page.evaluate(([r, c]) => {
    const holeRow = (rr) => !!document.querySelector(`[data-testid^="bh-cell-${rr}-"][data-selectable="true"]`);
    for (const [dr, dc] of [[0, 1], [0, -1], [-1, 0], [1, 0], [-1, 1], [-1, -1], [1, 1], [1, -1]]) {
      const el = document.querySelector(`[data-testid="bh-cell-${r + dr}-${c + dc}"]`);
      if (el && !el.dataset.occupiedBy && !el.dataset.holeSet && holeRow(r + dr)) return el.dataset.testid;
    }
    return null;
  }, [Number(m[1]), Number(m[2])]);
  hc = await holeCells();
  const nearBarred = nearCell ? await page.locator(`[data-testid="${nearCell}"]`).getAttribute("data-wall-blocked") : null;
  check("...Set 2 chosen: both still shown, Set 1's dimmed, a square beside the hand-placed one barred",
    !!nearCell && (await page.locator('[data-testid="blackhole-picker"] [data-chosen]').count()) === 2 && hc.every((c) => c.dim === (c.set === "1")) && nearBarred === "true",
    `${nearCell || `no free square beside bh-cell-${m[1]}-${m[2]}`}: ${nearBarred} ${JSON.stringify(hc)}`);
  const clearCell = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('[data-testid="blackhole-picker"] [data-selectable="true"]')].filter((el) => !el.dataset.holeSet);
    const one = [...document.querySelectorAll('[data-testid="blackhole-picker"] [data-hole-set="1"]')].map((el) => el.dataset.testid.split("-").slice(2).map(Number));
    const gap = (el) => { const [r, cc] = el.dataset.testid.split("-").slice(2).map(Number); return Math.min(...one.map(([a, b]) => Math.max(Math.abs(a - r), Math.abs(b - cc)))); };
    // The open square farthest from Set 1's pair (with that pair rolled
    // across the middle, none may be more than two squares off).
    const c = cells.filter((el) => gap(el) > 1).sort((a, b) => gap(b) - gap(a))[0];
    return c ? c.dataset.testid : null;
  });
  await page.locator(`[data-testid="${clearCell}"]`).click();
  await page.waitForTimeout(150);
  check("...a tap on a clear square moves Set 2's hole there, Set 1's kept",
    (await page.locator(`[data-testid="${clearCell}"]`).getAttribute("data-hole-set")) === "2" &&
      (await page.locator(`[data-testid="bh-cell-${m[1]}-${m[2]}"]`).getAttribute("data-hole-set")) === "1", clearCell);
  await page.locator('[data-testid="blackhole-picker-cancel"]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-testid="blackhole-sets-dec"]').click();
  await page.waitForTimeout(200);
  state = await sphereState();
  check("...one set again: the second is dropped, the hand-placed one kept",
    state.selections.blackHole.sets === 1 && !state.selections.blackHole.second && state.selections.blackHole.manual.row === Number(m[1]),
    JSON.stringify(state.selections.blackHole));
  // Back to LAWS for the rest.
  await closeOverlay();
  state = await navigateToCategory("laws");
  check("...and back to LAWS", state.activeCategory === "laws", `activeCategory=${state.activeCategory}`);

  // Shoving's settings: which moves shove (slides only, the default since
  // 2026-10-21, or slides and rolls) and which pieces a shove pushes (only
  // the opponent's, the default, or all). With an Opa in the roster and 2
  // points a turn, slides and rolls warns that an Opa's shove costs 3; 3
  // Actions Per Turn clears that. Unticked again afterwards so the rest of
  // this run plays without it.
  await page.locator('[data-testid="law-shoving"]').click();
  await page.waitForTimeout(150);
  state = await sphereState();
  check("Shoving toggles on, slides only and only opponents (user: the defaults), bringing Slide",
    state.selections.laws.shoving === true && state.selections.shove && state.selections.shove.onRolls === false && state.selections.shove.own === false &&
      state.selections.laws.slide === true &&
      (await page.locator('[data-testid="shove-settings"]').count()) === 1 &&
      (await page.locator('[data-testid="shove-onRolls-off"]').getAttribute("aria-pressed")) === "true" &&
      (await page.locator('[data-testid="shove-own-off"]').getAttribute("aria-pressed")) === "true" &&
      (await page.locator('[data-testid^="shove-far-"]').count()) === 0,
    JSON.stringify(state.selections));
  check("...the line says only slides can shove, only the opponent's pieces", /only slides can shove/i.test(await page.locator('[data-testid="shove-now"]').innerText()) && /only your opponent's pieces/.test(await page.locator('[data-testid="shove-now"]').innerText()));
  check("...Slides only with Slide on: no warning that nothing can shove", (await page.locator('[data-testid="shove-needs-slide"]').count()) === 0, JSON.stringify(state.selections.laws));
  await page.locator('[data-testid="shove-own-on"]').click();
  await page.waitForTimeout(150);
  state = await sphereState();
  check("...or all pieces", state.selections.shove.own === true);
  await page.locator('[data-testid="shove-onRolls-on"]').click();
  await page.waitForTimeout(150);
  state = await sphereState();
  check("...or slides and rolls", state.selections.shove.onRolls === true && (await page.locator('[data-testid="shove-needs-slide"]').count()) === 0);
  // Pieces behind: they block, or go along, the whole line (user: "this
  // rule that can be toggled will allow you to push however many blocks
  // are in the path behind it").
  check("...and pieces behind: block (chosen), or pushed too", state.selections.shove.chain === false && (await page.locator('[data-testid="shove-chain-off"]').getAttribute("aria-pressed")) === "true" && (await page.locator('[data-testid="shove-chain-on"]').count()) === 1, JSON.stringify(state.selections.shove));
  await page.locator('[data-testid="shove-chain-on"]').click();
  await page.waitForTimeout(150);
  state = await sphereState();
  check("...pushed too, and the line says so", state.selections.shove.chain === true && /pushed along too, the whole line/i.test(await page.locator('[data-testid="shove-now"]').innerText()), JSON.stringify(state.selections.shove));
  await page.locator('[data-testid="shove-chain-off"]').click();
  await page.waitForTimeout(150);
  if ((state.selections.matter.roster.opa || 0) > 0 && !state.selections.laws.threeActions) {
    check("with an Opa and 2 actions a turn it says an Opa's shove needs 3",
      (await page.locator('[data-testid="shove-opa-needs-three"]').count()) === 1);
    await page.locator('[data-testid="law-threeActions"]').click();
    await page.waitForTimeout(150);
    check("...and turning 3 Actions on clears it",
      (await page.locator('[data-testid="shove-opa-needs-three"]').count()) === 0);
    await page.locator('[data-testid="law-threeActions"]').click();
    await page.waitForTimeout(150);
  }
  await page.locator('[data-testid="law-shoving"]').click();
  await page.waitForTimeout(150);

  // Diagonal Slide stands on its own (user): checking it leaves
  // Orthogonal Slide as it was, with no warning, and Orthogonal Slide on
  // and off again leaves Diagonal Slide on.
  state = await sphereState();
  const slideOn = !!state.selections.laws.slide, diagOn = !!state.selections.laws.diagonalSlide;
  if (diagOn) { await page.locator('[data-testid="law-diagonalSlide"]').click(); await page.waitForTimeout(120); }
  if (slideOn) { await page.locator('[data-testid="law-slide"]').click(); await page.waitForTimeout(120); }
  await page.locator('[data-testid="law-diagonalSlide"]').click();
  await page.waitForTimeout(150);
  const both = (await sphereState()).selections.laws;
  check("checking Diagonal Slide leaves Orthogonal Slide off, and nothing warns",
    both.diagonalSlide && !both.slide && (await page.locator('[data-testid="law-warning-diagonalSlide"]').count()) === 0, JSON.stringify(both));
  await page.locator('[data-testid="law-slide"]').click();
  await page.waitForTimeout(120);
  await page.locator('[data-testid="law-slide"]').click();
  await page.waitForTimeout(150);
  const after = (await sphereState()).selections.laws;
  check("...and Orthogonal Slide on and off again leaves Diagonal Slide on", !after.slide && after.diagonalSlide, JSON.stringify(after));
  await page.locator('[data-testid="law-diagonalSlide"]').click(); // (off again, as the restore below expects)
  await page.waitForTimeout(120);
  // Back as they were.
  if (slideOn) { await page.locator('[data-testid="law-slide"]').click(); await page.waitForTimeout(120); }
  if (diagOn) await page.locator('[data-testid="law-diagonalSlide"]').click();
  await page.waitForTimeout(120);
  // A law that can't act warns under its own row: Cantilever Pivot with no
  // piece that can pivot in the roster.
  const pivotWasOn = !!state.selections.laws.cantileverPivot;
  if (!pivotWasOn) { await page.locator('[data-testid="law-cantileverPivot"]').click(); await page.waitForTimeout(150); }
  const PIVOTERS = ["codo", "hombro", "cruce", "bota", "rayo", "zeta", "zurdo", "diestro"];
  const pivotCapable = PIVOTERS.some((k) => state.selections.matter.roster[k] > 0);
  check("Cantilever Pivot warns when no piece in the roster can pivot",
    (await page.locator('[data-testid="law-warning-cantileverPivot"]').count()) === (pivotCapable ? 0 : 1));
  if (!pivotCapable && !pivotWasOn) {
    // ...and shows where they are (pivot-guide.js): the warning flashes,
    // then over to MATTER, the eight that can pivot together and lit.
    const flashing = (sel) => page.evaluate((sel) => { const e = document.querySelector(sel); return !!e && e.classList.contains("ec-guide-flash"); }, sel);
    check("...the warning flashes", !!(await poll(() => flashing('[data-testid="law-warning-cantileverPivot"]'), 1500, 60)));
    check("...then over to MATTER", !!(await poll(async () => (await sphereState()).activeCategory === "matter", 3000, 100)));
    check("...the eight pivot pieces together at the end, lit", !!(await poll(() => page.evaluate((pivoters) => {
      const rows = [...document.querySelectorAll('[data-testid^="matter-row-"]')].map((e) => e.getAttribute("data-testid").replace("matter-row-", ""));
      const lit = pivoters.every((k) => document.querySelector(`[data-testid="matter-row-${k}"]`).classList.contains("ec-guide-flash"));
      return lit && rows.slice(-pivoters.length).join(",") === pivoters.join(",");
    }, PIVOTERS), 3000, 80)));
    await closeOverlay();
    await navigateToCategory("laws");
  }
  // Cantilever Pivot's own setting, the board's edge, under it while it's
  // on: one setting, three choices (user's checklist: "One setting, 3
  // choices"), Over the board the default.
  if (!(await sphereState()).selections.laws.cantileverPivot) { await page.locator('[data-testid="law-cantileverPivot"]').click(); await page.waitForTimeout(150); }
  const edgeNow = async () => { const sel = (await sphereState()).selections; return sel.pivotStopPastEdge ? "stop" : sel.pivotPastEdge ? "swing" : "over"; };
  check("the board's edge under Cantilever Pivot, three choices, Over the board the default", (await page.locator('[data-testid="law-pivot-edge"]').count()) === 1 && (await page.locator('[data-testid^="law-pivot-edge-"][aria-pressed]').count()) === 3 && (await edgeNow()) === "over");
  await page.locator('[data-testid="law-pivot-edge-swing"]').click();
  await page.waitForTimeout(150);
  check("...Swing past the edge at a tap", (await edgeNow()) === "swing");
  await page.locator('[data-testid="law-pivot-edge-stop"]').click();
  await page.waitForTimeout(150);
  check("...Stop past the edge at a tap, its words said", (await edgeNow()) === "stop" && /held up in the air/.test(await page.locator('[data-testid="law-pivot-edge-now"]').textContent()));
  await page.locator('[data-testid="law-pivot-edge-over"]').click();
  await page.waitForTimeout(120);
  if (!pivotWasOn) { await page.locator('[data-testid="law-cantileverPivot"]').click(); await page.waitForTimeout(120); }
  check("...gone with the law", (await page.locator('[data-testid="law-pivot-edge"]').count()) === 0 || pivotWasOn);
  // Each law's "i" opens its rules card: the MOVES tab, that law's tile.
  await page.locator('[data-testid="law-slide-info"]').click();
  await page.waitForTimeout(600);
  check("a law's i opens the MOVES card at that law's tile",
    (await page.locator('[data-testid="info-overlay"]').getAttribute("data-open")) === "true" &&
      (await page.locator('[data-testid="rules-tile-slide"]').getAttribute("data-focus")) === "true");
  check("...without toggling the law", (await sphereState()).selections.laws.slide === state.selections.laws.slide);
  await page.mouse.click(6, 6);
  await page.waitForTimeout(500);

  // Close the LAWS overlay so the drag-rotate check below reaches the sphere.
  await page.mouse.click(obox.x + obox.width - 24, obox.y + obox.height - 24);
  await page.waitForTimeout(200);
}

// ---- the sphere actually responds to drag (and only the sphere — not
// the board/camera underneath, which the overlay should be fully
// capturing input away from). Run last among the labels-stage checks,
// now that nothing downstream depends on a particular label being
// centered any more. ----
const rotBefore = await page.evaluate(() => window.__EC_TEST_SINGULARITY__?.sphereRotationY);
await dragSphereBy(96);
const rotAfter = await page.evaluate(() => window.__EC_TEST_SINGULARITY__?.sphereRotationY);
check("dragging the sphere actually rotates it", rotAfter !== rotBefore, `before=${rotBefore} after=${rotAfter}`);

// ---- CONFIGURATIONS: a fourth label fixed at the sphere's south pole.
// Drag upward until it faces the camera, tap it, save the current rules
// under a name, then load it back (which jumps to the BEGIN GAME summary),
// and finally delete it. ----
// Steered, not pushed blind (GitHub's run on 737ba3b: fourteen drags up,
// each begun while the tilt still coasted on a slow runner, carried the
// label round past the front to the back, facing -0.93): the tilt let stop
// before each look, then a drag toward the sphere's middle from where the
// label is (below it, or round the back: up; past it, above: down), the
// shorter the closer it is.
async function bringConfigLabelToFront() {
  for (let i = 0; i < 24; i++) {
    await waitForTiltSettle();
    const c = (await sphereState()).configLabel;
    if (c && c.facing > 0.85) return c;
    const behind = !c || c.facing < 0;
    const up = behind || c.y > cy;
    const len = behind ? 150 : Math.max(24, Math.min(150, 160 * (1 - c.facing)));
    await page.mouse.move(cx, up ? cy + len / 2 : cy - len / 2);
    await page.mouse.down();
    await page.mouse.move(cx, up ? cy - len / 2 : cy + len / 2, { steps: 8 });
    await page.mouse.up();
    await waitForSphereSettle();
  }
  await waitForTiltSettle();
  return (await sphereState()).configLabel;
}
// The CONFIGURATIONS panel opened as a player would: the label brought
// round, the sphere's tilt let settle (it can still be coasting when the
// label first faces you), tapped where it is then, and tapped again if the
// panel didn't open. (GitHub's run 45 tapped once, at once: on its slow
// renderer the tap fell where the label had been, and Load was waited for
// in a panel that never opened.)
async function openConfigurations() {
  const isOpen = async () => (await page.locator('[data-testid="category-overlay"]').getAttribute("data-category").catch(() => null)) === "configurations";
  for (let i = 0; i < 4; i++) {
    await bringConfigLabelToFront();
    await waitForTiltSettle();
    const c = (await sphereState()).configLabel;
    if (!c || c.facing <= 0.85) continue;
    await page.mouse.click(c.x, c.y);
    for (let k = 0; k < 20; k++) { if (await isOpen()) return true; await page.waitForTimeout(150); }
  }
  return isOpen();
}
// Tilt back down until the equator (the three category labels) faces you.
// waitForSphereSettle watches the left/right spin; the up/down tilt can
// still be coasting, so wait for IT to stop too before trusting it.
async function waitForTiltSettle(timeoutMs = 6000) {
  const start = Date.now();
  let last = (await sphereState()).sphereRotationX;
  while (Date.now() - start < timeoutMs) {
    await page.waitForTimeout(120);
    await frames(page);
    const cur = (await sphereState()).sphereRotationX;
    if (Math.abs(cur - last) < 0.002) return;
    last = cur;
  }
}
async function tiltBackToEquator(tol = 0.15) {
  for (let i = 0; i < 30; i++) {
    await waitForTiltSettle();
    const x = (await sphereState()).sphereRotationX;
    const wrapped = Math.atan2(Math.sin(x), Math.cos(x));
    if (Math.abs(wrapped) < tol) return;
    const dir = wrapped < 0 ? 1 : -1; // drag down to undo an upward tilt
    // Smaller drags as it closes in, so it doesn't overshoot the equator.
    const len = Math.min(100, 20 + 60 * Math.abs(wrapped));
    await page.mouse.move(cx, cy - dir * len / 2);
    await page.mouse.down();
    await page.mouse.move(cx, cy + dir * len / 2, { steps: 8 });
    await page.mouse.up();
    await waitForSphereSettle();
  }
}
let cfgLabel = await bringConfigLabelToFront();
check("dragging upward brings the south-pole CONFIGURATIONS label to face you",
  cfgLabel && cfgLabel.facing > 0.85, JSON.stringify(cfgLabel));
await page.mouse.move(cfgLabel.x, cfgLabel.y);
await page.waitForTimeout(150);
check("hovering the CONFIGURATIONS label shows the 'saved presets' hint",
  (await page.locator('[data-testid="config-hover-hint"]').textContent().catch(() => null)) === "saved presets");
await page.mouse.click(cfgLabel.x, cfgLabel.y);
await page.waitForTimeout(300);
check("tapping it opens the CONFIGURATIONS panel",
  (await page.locator('[data-testid="category-overlay"]').getAttribute("data-category").catch(() => null)) === "configurations");
check("it starts empty", (await page.locator('[data-testid="config-empty"]').count()) > 0);
const savedSel = (await sphereState()).selections;
const presetKb = await clearOfKeyboard(page, "config-name", "config-save");
check("a preset's name being typed stands clear of a phone's keyboard, Save current with it", presetKb.ok, presetKb.detail);
check("...and the panel goes back once the keyboard's away", presetKb.back, presetKb.detail);
await page.locator('[data-testid="config-name"]').fill("Test Setup");
await page.locator('[data-testid="config-save"]').click();
await page.waitForTimeout(200);
const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("el-cabeza:configurations") || "[]"));
check("Save current stores a named configuration in the browser",
  stored.length === 1 && stored[0].name === "Test Setup" &&
    JSON.stringify(stored[0].selections) === JSON.stringify(savedSel),
  JSON.stringify(stored.map((c) => c.name)));
check("the saved configuration appears in the list",
  (await page.locator('[data-testid="config-item"][data-name="Test Setup"]').count()) === 1);
// Change something, then load: the saved rules come back and we land on
// the BEGIN GAME summary to review them.
await page.mouse.click(obox.x + obox.width - 24, obox.y + obox.height - 24);
await page.waitForTimeout(200);
await tiltBackToEquator();
state = await navigateToCategory("topologies");
if (state.activeCategory === "topologies") {
  await page.locator('[data-testid="topo-missingSquares"]').click(); // turn it off
  await page.waitForTimeout(150);
  await page.mouse.click(obox.x + obox.width - 24, obox.y + obox.height - 24);
  await page.waitForTimeout(200);
}
{
  // (Said where the sphere got to, if it didn't: CI on cc1ad27 failed here
  // once, with nothing to say why; it passed locally.)
  const now = await sphereState();
  check("(setup) a rule was changed after saving",
    now.selections.topologies.missingSquares === false, JSON.stringify({ reached: state.activeCategory, stage: state.stage, missingSquares: now.selections.topologies.missingSquares, tilt: now.sphereRotationX, spot: (now.rootLabelSpots || []).find((l) => l.key === "topologies") }));
}
await openConfigurations();
await page.locator('[data-testid="config-item"][data-name="Test Setup"] [data-testid="config-load"]').click();
await page.waitForTimeout(300);
state = await sphereState();
check("Load restores the saved rules exactly",
  JSON.stringify(state.selections) === JSON.stringify(savedSel), JSON.stringify(state.selections.topologies));
check("Load jumps to the BEGIN GAME summary", state.stage === "summary", `stage=${state.stage}`);
check("the summary names the loaded configuration",
  /Test Setup/.test((await page.locator('[data-testid="summary-loaded-config"]').textContent().catch(() => "")) || ""));
// Back to the labels, then delete it (with its confirm step).
await page.locator('[data-testid="singularity-edit-settings"]').click();
await page.waitForTimeout(300);
await openConfigurations();
await page.locator('[data-testid="config-delete"]').first().click();
await page.waitForTimeout(150);
await page.locator('[data-testid="config-delete-confirm"]').click();
await page.waitForTimeout(200);
check("Delete (after confirming) removes it from the browser and the list",
  (await page.evaluate(() => JSON.parse(localStorage.getItem("el-cabeza:configurations") || "[]").length)) === 0 &&
    (await page.locator('[data-testid="config-empty"]').count()) > 0);
await page.mouse.click(obox.x + obox.width - 24, obox.y + obox.height - 24);
await page.waitForTimeout(200);
await tiltBackToEquator();

await page.screenshot({ path: "/tmp/futuris-singularity-labels.png" });

// ---- Escape (or the on-screen Back button, for touch) restores
// everything: board, dock, masthead, audio — from any sub-stage, not
// just the root labels (an overlay was open moments ago). ----
await page.keyboard.press("Escape");
await page.waitForTimeout(700);
check("Escape closes the cinematic", (await cinematicPhase()) === null, `phase=${await cinematicPhase()}`);
check("audio resumes after escaping", (await masterGain()) > 0, `gain=${await masterGain()}`);
// The dock isn't held open by the masthead trigger, so prove setup is
// usable again by reopening the panel and finding Anomaly live in it.
await openDockPanel(page);
check("the setup dock is interactable again", await anomalyBtn.isVisible());

// ---- clicking outside the revealed invite dismisses it (pre-commit
// gesture, unaffected by any of the above) ----
await tapMastheadNTimes(5);
await page.waitForTimeout(400);
if (await invitePresent()) {
  // The backdrop fills the screen but the click-outside logic keys off
  // the button itself — a click anywhere but the button dismisses.
  await page.mouse.click(20, 20);
  await page.waitForTimeout(500);
  check("clicking outside the invite dismisses it", !(await invitePresent()));
} else {
  // It can auto-hide on its own timer; that's the same end state, so
  // don't fail on losing the race.
  console.log("  ..  invite already auto-hid before the click-outside check (not a failure)");
}

// ---- a fresh full cycle, taken all the way through triple-tap and a
// real Begin Game — the most committal path through the sphere, kept
// as its own pass since it ends the cinematic by genuinely starting a
// game rather than leaving anything to test afterward. The masthead
// 5-tap trigger needs no open dock, so this just re-runs it. ----
await triggerSingularity();
check("a fresh cycle reaches the sphere again", (await cinematicPhase()) === "sphere", `phase=${await cinematicPhase()}`);

const overlay2 = page.locator('[data-testid="singularity-overlay"]');
const obox2 = await overlay2.boundingBox();
const cx2 = obox2.x + obox2.width / 2;
const cy2 = obox2.y + obox2.height / 2;
await tiltBackToEquator(0.05);

// ---- TOPOLOGIES board resize actually applies at Begin Game. Pick a
// non-default, non-square size in THIS session (the one that begins the
// game), then assert the live engine board matches it once the game
// starts (window.__EC_TEST_BOARD__, set by applyBoardResize). ----
const wantRows = 12, wantCols = 8;
state = await navigateToCategory("topologies");
if (state.activeCategory === "topologies") {
  for (let i = 0; i < wantRows - state.selections.topologies.rows; i++) await page.locator('[data-testid="board-rows-inc"]').click();
  for (let i = 0; i < state.selections.topologies.cols - wantCols; i++) await page.locator('[data-testid="board-cols-dec"]').click();
  await page.waitForTimeout(150);
  state = await sphereState();
  check("TOPOLOGIES size set for the game about to begin",
    state.selections.topologies.rows === wantRows && state.selections.topologies.cols === wantCols,
    `topo=${JSON.stringify(state.selections.topologies)}`);
  // Also toggle Missing Squares on here (random placement, no manual
  // pick) so the full pipeline — sphere selection -> finalizeSingularity-
  // Begin's resolution -> the chassis's missingGroup render effect -> the
  // AI worker's own cross-boundary constants thread (this cycle's AI
  // Dark opponent, picked below, actually searches a turn against it) —
  // gets exercised end to end, not just the sphere UI in isolation.
  await page.locator('[data-testid="topo-missingSquares"]').click();
  await page.waitForTimeout(150);
  // ...at the full five pairs, so all ten squares go through the pipeline.
  for (let i = 0; i < 4; i++) {
    await page.locator('[data-testid="missing-count-inc"]').click();
    await page.waitForTimeout(60);
  }
  await page.mouse.click(obox2.x + obox2.width - 24, obox2.y + obox2.height - 24);
  await page.waitForTimeout(200);
}

// Triple-tapping BARE sphere (well outside any root label's latitude
// band, near the pole) finalizes every selection and reveals the
// summary menu — a plain tap there must NOT open a category first.
// (Three taps count within 650 ms, timed as the page takes them. A
// Playwright click waits until the page has handled it, so on a loaded
// machine (CI runs 49 and 55) the sphere's slow frames spread three clicks
// sent 120 ms apart past that, and it stayed on its labels. So the taps go
// as a player's do, at their own pace: real clicks (CDP's Input, as
// Playwright's own), each sent without waiting on the last's handling.
// And, as a player would, tap three times again, up to three tries,
// saying how many it took.) Where: bare sphere as the sphere is now (the
// test hook's bareSpot, on its face toward the camera above the labels).
// A fixed spot 15% down the screen found it while the sphere rode high; at
// rest in the middle its top edge is lower, and CI shard 1 on dd5f43d
// tapped empty space three times.
const cdp = await page.context().newCDPSession(page);
async function tapThrice(x, y) {
  const sent = [cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y })];
  for (let i = 0; i < 3; i++) {
    sent.push(cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 }));
    await new Promise((r) => setTimeout(r, 40));
    sent.push(cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 }));
    await new Promise((r) => setTimeout(r, 120));
  }
  await Promise.all(sent);
}
let tries = 0;
while (tries < 3) {
  tries++;
  const bare = (await sphereState()).bareSpot;
  await tapThrice(bare.x, bare.y);
  await page.waitForTimeout(250);
  state = await sphereState();
  if (state.stage !== "labels") break;
  await page.waitForTimeout(800);
}
check(`triple-tapping bare sphere finalizes to the summary menu (${tries} ${tries > 1 ? "tries" : "try"})`, state.stage === "summary", `stage=${state.stage}`);
check("the summary menu is actually rendered",
  (await page.locator('[data-testid="singularity-summary-menu"]').count()) > 0);

// ---- the summary menu's Opponent/AI controls are the chassis's real
// state/setters, not a re-implementation — picking one really flips it ----
await page.locator('[data-testid="opponent-ai-dark"]').click();
await page.waitForTimeout(150);
const aiDarkPressed = await page.locator('[data-testid="opponent-ai-dark"]').getAttribute("aria-pressed");
check("picking AI Dark on the summary menu marks it pressed", aiDarkPressed === "true", `aria-pressed=${JSON.stringify(aiDarkPressed)}`);
await page.locator('[data-testid="ai-difficulty-hard"]').click();
await page.waitForTimeout(150);
const hardPressed = await page.locator('[data-testid="ai-difficulty-hard"]').getAttribute("aria-pressed");
check("picking a difficulty on the summary menu marks it pressed", hardPressed === "true", `aria-pressed=${JSON.stringify(hardPressed)}`);

await page.screenshot({ path: "/tmp/futuris-singularity-summary.png" });

// ---- BEGIN GAME on the summary menu fires the exact same game-start
// path the dock's own Begin Game button uses, then tears the
// cinematic down onto an already-armed game rather than an untouched
// setup screen ----
await page.locator('[data-testid="singularity-begin-game"]').click();
await page.waitForTimeout(700);
check("Begin Game on the summary menu closes the cinematic",
  (await cinematicPhase()) === null, `phase=${await cinematicPhase()}`);
const statusAfterBegin = await page.evaluate(() => {
  const spans = [...document.querySelectorAll("span")];
  return spans.map((s) => s.textContent).find((t) => /to move|thinking/i.test(t || ""));
});
check("Begin Game on the summary menu actually starts a real game",
  !!statusAfterBegin, `statusAfterBegin=${JSON.stringify(statusAfterBegin)}`);

// TOPOLOGIES actually resized the live board to the chosen size.
const liveBoard = await page.evaluate(() => window.__EC_TEST_BOARD__ || null);
check("TOPOLOGIES board resize applied to the real game",
  liveBoard && liveBoard.rows === wantRows && liveBoard.cols === wantCols,
  `liveBoard=${JSON.stringify(liveBoard)} want=${wantRows}x${wantCols}`);
// Missing Squares (toggled on, left at random placement above) actually
// resolved to a real rotationally-mirrored pair on the live board — the
// full pipeline (finalizeSingularityBegin -> chassis's missingGroup
// render effect -> the AI worker's cross-boundary threading, since this
// game's AI Dark opponent is about to search a turn against it).
const liveMissing = await page.evaluate(() => window.__EC_TEST_MISSING_SQUARES__ || null);
check("Missing Squares resolved to five real mirrored pairs (ten squares) on the live board",
  Array.isArray(liveMissing) && liveMissing.length === 10 &&
    liveMissing.every((q, i) => i % 2 === 1 ||
      (q.row === wantRows - 1 - liveMissing[i + 1].row && q.col === wantCols - 1 - liveMissing[i + 1].col)) &&
    new Set(liveMissing.map((q) => `${q.row},${q.col}`)).size === 10,
  `liveMissing=${JSON.stringify(liveMissing)}`);
await page.screenshot({ path: "/tmp/futuris-singularity-resized-board.png" });

// ---- after a Singularity Begin Game the dock must hand off exactly like
// a normal Begin Game: the panel collapses (not left stranded visible by
// the collapse's chrome suction) and the piece relocates to the corner
// watermark. Regression for the stuck-panel bug. ----
const cornerBox = await waitForDockCorner(page, { timeoutMs: 6000 });
check("the dock piece relocates to the corner watermark after a Singularity begin",
  cornerBox !== null, `cornerBox=${JSON.stringify(cornerBox)}`);
const panelOpacityAfter = await page.evaluate(() => {
  const el = document.querySelector('[data-testid="dock-panel"]');
  return el ? getComputedStyle(el).opacity : null;
});
check("the dock panel is hidden after a Singularity begin (not stranded visible)",
  Number(panelOpacityAfter) < 0.05, `panelOpacity=${panelOpacityAfter}`);

// ---- New Game PERSISTS the Singularity rules (the 12x8 board carries
// over instead of resetting to 10x10); the Reset Rules control clears them
// back to a plain game. Reopen the dock (collapsed to the corner after
// Begin Game) to reach End Active Game / New Game. ----
await reopenDockPanelFromCorner(page, cornerBox);
await page.waitForTimeout(400);
await endActiveGame();
await page.waitForTimeout(500);
// A Singularity game just ended, so the Reset Rules control is offered.
check("Reset Rules control appears once a Singularity game has ended",
  (await page.locator('[data-testid="reset-rules"]').count()) > 0);
// New Game (the dock's actual New Game button, not the relocated Reset
// Game control) keeps the Singularity rules: the 12x8 board must persist
// rather than snapping back to the boot size. This is a manual end
// (status "ended", no winner), so the new RETAIN/RECONFIGURE dialog
// (only for a real Singularity win — see handleNewGameClick) must NOT
// appear; New Game has to still reset in one click exactly as before.
await page.locator('[data-testid="new-game"]').click();
await page.waitForTimeout(400);
// Always-mounted (opacity-faded, like the Move Log popup and Victory
// placard) — real visibility, not DOM presence, is what proves it stayed
// closed. New Game must also have already reset in this one click (the
// dialog never opened to intercept it), so waitForTimeout below can move
// straight on to reading the persisted board size.
const newGameChoiceOpacity = await page.evaluate(() => {
  const el = document.querySelector('[data-testid="new-game-choice"]');
  return el ? getComputedStyle(el).opacity : null;
});
check("New Game after a manual end does not show the win settings dialog",
  Number(newGameChoiceOpacity) < 0.05, `opacity=${newGameChoiceOpacity}`);
await page.waitForTimeout(300);
const boardAfterNewGame = await page.evaluate(() => window.__EC_TEST_BOARD__ || null);
check("New Game persists the Singularity board size (12x8 kept, not reset to boot)",
  boardAfterNewGame && boardAfterNewGame.rows === wantRows && boardAfterNewGame.cols === wantCols,
  `board=${JSON.stringify(boardAfterNewGame)}`);
// New Game lands back at pre-game setup — Reset Rules is only offered once a
// game has ended, so it must NOT be showing here.
check("Reset Rules is hidden at pre-game setup",
  (await page.locator('[data-testid="reset-rules"]').count()) === 0);
// Begin the persisted-rules game from the dock (no sphere needed), end it,
// then Reset Rules must clear the board back to the boot size. Reopen the
// pre-game panel first — New Game leaves the dock as the collapsed piece.
await openDockPanel(page);
await page.waitForTimeout(300);
// The opponent picked on the summary menu (AI Dark, Hard) survives New
// Game: the dock opens on the kept-AI view (Back + Difficulty), not the
// Human-default picker.
check("New Game keeps the AI opponent selection",
  (await page.locator('[data-testid="dock-panel"] [aria-label="Back to opponent selection"]').count()) > 0);
await page.locator("button", { hasText: /Begin Game|Try a Demo Game/ }).first().click();
const cornerBox2 = await waitForDockCorner(page, { timeoutMs: 8000 });
await reopenDockPanelFromCorner(page, cornerBox2);
await page.waitForTimeout(400);
await endActiveGame();
await page.waitForTimeout(500);
await page.locator('[data-testid="reset-rules"]').click();
await page.waitForTimeout(700);
const boardAfterResetRules = await page.evaluate(() => window.__EC_TEST_BOARD__ || null);
check("Reset Rules clears the board back to the boot size (10x10)",
  boardAfterResetRules && boardAfterResetRules.rows === 10 && boardAfterResetRules.cols === 10,
  `board=${JSON.stringify(boardAfterResetRules)}`);
check("Reset Rules control disappears once rules are cleared",
  (await page.locator('[data-testid="reset-rules"]').count()) === 0);

check(`no page errors (${errors.length})`, errors.length === 0, JSON.stringify(errors.slice(0, 3)));

await browser.close();
console.log(failures === 0 ? "\nSINGULARITY E2E PASSED" : `\nSINGULARITY E2E FAILED (${failures})`);
process.exit(failures === 0 ? 0 : 1);
