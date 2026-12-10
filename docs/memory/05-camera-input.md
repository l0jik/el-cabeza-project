## 5. Camera/input system — fragile, recently fixed, verify rigorously if touched again

Fully custom (not Three.js `OrbitControls`): `theta`/`phi` orbit,
`target` pan, `radius` zoom, all eased via a `goal` (what input wants)
vs. `view` (what's rendered) split with frame-rate-independent damping
(`1 - e^(-dt/1000 * damping)`). Gestures: single-finger/mouse drag orbits
(theta/phi); **pan** requires two-finger drag on touch or Alt+drag /
right-drag on desktop (`ev.pointerType !== "touch"`) — a plain mouse drag
in a test will orbit, not pan, which looks like "nothing happened" if you
forget this. Two-finger swipe up/down toggles Current Player View /
Top-Down View; two-finger double-tap toggles fullscreen; a second
`contextmenu` within the double-tap window gets touch-gesture parity on
desktop. (The trackpad two-finger flick, read from wheel bursts, is gone:
the wheel only zooms, see "The wheel only zooms".)

**Full screen off the board, and at the first tap.** The canvas's gesture
code only sees touches on the canvas, so anything covering it (Tienda's
box lid and order form, the dock, pop-ups) swallowed the double-tap. A
document listener (touch events, capture, passive) recognizes two-finger
taps that start anywhere else, with the same thresholds (module-level
`TWO_FINGER_TAP_MAX_MS` / `TWO_FINGER_TAP_MOVE_PX` /
`TWO_FINGER_DOUBLE_TAP_MS`), and skips touches on the canvas so one
double-tap never toggles twice. Both recognizers time taps by
`ev.timeStamp` (when the fingers touched), not `performance.now()` in the
handler: a busy frame delays handlers, not fingers. (In the tests, CDP
touches each take ~0.5 s to be handled on SwiftShader, so
tests/e2e-fullscreen.mjs gives them explicit timestamps.) Note a closed
dock panel is `pointer-events: none`: touches over its buttons reach the
board. `theme.fullscreenOnFirstTap` (Tienda): browsers only allow full
screen from a tap/click/key, so the first trusted click anywhere requests
it, once a visit (module-level `fullscreenOffered`), not if a
fullscreenchange came first (the player chose), not on the full screen
button itself (`data-fullscreen-toggle`), and not within 600 ms of a
two-finger contact. (Since then every screen: any tap that finds the page
out of full screen puts it back, unless the player came out themselves
(`fullscreenDeclined`: the button or the two-finger double-tap); and in
the store and the first game's tour even then (2026-10-23, user: "These
pages during the tutorial or in Tienda should always auto-maximize";
the theme's setup extras `fullscreenAlways`, or a tour step,
`fullscreenAlwaysRef`).)

**The board-visibility clamp is a hard product requirement** ("no more
than 25% of the board may ever be fully out of view... at ANY tilt
angle"), re-evaluated every frame on the `goal` (not just at pan time,
since radius/phi can change independently afterward):
- Horizontal (XZ): circular clamp, `MIN_VISIBLE_FRACTION = 0.5` (≥50%
  visible).
- Vertical (Y): `BOTTOM_MIN_VISIBLE_FRACTION = TOP_MIN_VISIBLE_FRACTION =
  0.75` (≥75% visible, i.e. ≤25% out of view), asymmetric internally
  (panning up vs. down affect the frustum differently) but the same
  floor both directions.
- The two axes are **coupled elliptically**, not independently clamped —
  a confirmed real bug showed a diagonal drag satisfying both checks
  independently while still pushing the board almost fully off-screen,
  because each check implicitly assumed the other axis was at zero.
  Horizontal keeps its full independent budget; vertical's budget shrinks
  as horizontal usage grows. Any future camera-clamp change must consider
  this coupling, not just re-verify each axis alone.
- Vertical is solved **numerically** (bisection against real ray/plane
  intersection — `boardVerticalOverlapFraction`/`clampVerticalTarget`),
  not a closed-form formula. A closed-form attempt
  (`maxPanDistance/sin(phi)`) was tried and **failed every test** in a
  real radius/phi grid check (reported "0% visible" as safe). Don't
  reintroduce a closed-form approximation here.
- **Just fixed this session**: the horizontal clamp derived its safe
  radius from the camera's *vertical* FOV only, applied uniformly in
  every pan direction. On a narrow/portrait phone the true horizontal FOV
  is much smaller than vertical, so the clamp measured against the wrong
  (wider) axis and let a pan push the board **fully off-screen**
  (reproduced from a real OnePlus 8T recording; confirmed fixed on that
  device). Fix: use `min(vertical halfFOV, aspect-derived horizontal
  halfFOV)` when computing `groundHalfSpan`. Confirmed mathematically
  inert at aspect ≥ 1 (pixel-identical desktop screenshots before/after)
  — if this code is touched again, re-verify both a narrow-portrait
  viewport AND a square/desktop viewport, not just one.
- **Zoomed in, the pan hardly moved; now anywhere over the board, and a
  pinch toward the fingers (2026-11-03, user video, Futuris on a phone:
  "when I am zoomed in, I want to move the board over ... with my two
  fingers trying to pull and it won't go. What solutions do we have
  here?"; picked A + B: "When zoomed in, two fingers can take the view
  anywhere over the board, right up to its edges. The screen always stays
  over the board, so it still can't be pushed off. Zoomed out, the limit
  stays as it is today." and "Pinch toward your fingers. The zoom closes
  in on the spot between your fingers, the way maps do, instead of the
  middle of the screen.").** Why it was stuck: with
  `MIN_VISIBLE_FRACTION = 0.5` the horizontal clamp is purely
  `groundHalfSpan` (the board's own term is `B * (1 - 2 * 0.5) = 0`), the
  visible half-span, which shrinks with the radius; once the screen shows
  less than half the board, "half the board on screen" can't be met and
  the formula collapsed to "stay by the middle". Measured on a 390 x 844
  phone in Futuris: radius 9 (ZOOM_MIN) 1.52 squares from the middle; 13:
  2.19; 18: 3.02 (a 12 x 13 board's edges are 6 out). The worlds with
  their own `freeCamera` reach (the City 22, Noir 26, Luna 40, the den 70,
  the store 60) never had it.
  - A (tick()): the allowed region is today's circle OR the slab's own
    rectangle (SLAB_X/2, SLAB_Z/2, turned with the board, boardGroup.
    rotation.y = -goal.theta) shrunk by groundHalfSpan on each side: the
    aim anywhere the screen's narrow axis stays over the board. Outside
    both, the nearer edge of the two. The rectangle reaches past the
    circle only while the half-span is under about 0.29 of the slab, so
    zoomed out nothing changes; on a computer's 10 x 10 at ZOOM_MIN (half-
    span 3.46) it's still inside, so only phones and big boards gain.
    Measured: phone ZOOM_MIN, pushed out along the board, 3.89 squares
    (was 1.52), to a corner 5.50; radius 40 the same 7.10 as before.
    Beyond the circle horizUsage is 1, so the vertical budget is 0
    (target.y 0), as it already was that close in. The fit's own
    clampPan (the framing views, Show me) keeps the circle: stricter is
    still legal.
  - B (onMove, two fingers): at the second finger's touch the board's
    plane point under the fingers' middle (groundUnder: the GOAL camera,
    the live projection matrices copied, so a phone's view offset counts;
    the plane at the target's height) is kept as pinchGround; each move
    sets the radius as before, then shifts the target by pinchGround
    minus the point now under the middle: the zoom closes in on that spot
    and a pull drags the board along the ground (no more target.y from a
    two-finger pull). If the line misses the plane or meets it beyond 4
    radii (a view at the horizon) the old screen-plane panBy carries on
    for the rest of that pinch. Kept across handler re-binds
    (gestureKeepRef) and cleared with panAnchor. The mouse wheel still
    zooms on the middle.
  - **The store and the den lift again** (2026-11-22; user: "In Tienda /
    store, the maximum vertical zoom / ceiling seems to be lower than
    before.... There is wall signage that can no longer be seen"; of the
    fixes offered, "Let's go with 1 and 2"). B had taken the lift out
    with the screen-plane pull: along the ground the aim's height never
    changed, so a phone could no longer raise the view up the walls to
    their signs (yMax, the store's 30, unchanged; a mouse's right-drag
    still lifted). A world whose freeCamera says `lift` (tienda.js,
    standard.js: the store and the den) has the screen-plane pull again
    (panBy, the aim rising with two fingers drawn down), and the zoom
    still on the fingers, step by step: the plane point under the last
    middle before each step's zoom (roomZoomFrom), the point under it
    after, the difference put back, then the pull. The City, Noir and
    Luna (free cameras without `lift`) and every other world keep B. And
    the store tilts lower: tienda.js maxPitch 1.38 (about 79 degrees from
    straight down; the 1.25 default, held for Futuris's see-through
    pieces, stays everywhere else; Luna 1.4, Noir 1.36, the City 1.32).
    tests/e2e-zoom-pan.mjs 6 (the store on a phone: drawn down twice
    over, the aim 0 to 14, then to 30 and no higher; a pinch apart there,
    the spot 0 px off; one finger, as low as 1.380) and 7 (Luna: the aim's
    height kept, the view slid 11 along the ground).
  - tests/e2e-zoom-pan.mjs (Futuris on a phone, theta 0.3, phi 0.55): the
    push along the board and to a corner, the screen over the board;
    radius 40 unchanged; four two-finger pulls, 4.47 squares out and no
    further; a pinch apart over a spot off the middle, 24 to 9, the spot
    0 px off under the fingers.
- **The rooms look around (user's explicit instruction, Sep 27):** "I
  can't really move around in the room at all... panning feels far, far
  too restrictive", and asked, the user chose to let the den and the store
  look around: zoom closer, pan anywhere over the board and out into the
  room, the board may leave the screen, Reset view brings it back; Futuris
  keeps its limits. A theme sets `freeCamera` (standard.js `{ zoomMin:
  4.5, reach: 70, yMin: -8, yMax: 30 }`, tienda.js `{ zoomMin: 4.5,
  reach: 60, yMin: -14, yMax: 30 }`): the per-frame clamp is then only a
  reach (the target within `reach` of the board's middle across, between
  yMin and yMax up and down, inside the room's walls), and pinch/wheel
  zoom go in to `zoomMin` instead of ZOOM_MIN. Every other theme (Futuris,
  Cromo, Lluvia, the Lab's) keeps the 50%/75% clamp above unchanged.
  A room may also let the camera further out than ZOOM_MAX_FOR_BOARD
  (`freeCamera.zoomMax`, the larger of the two wins; the store's is 82,
  "The store's standee and the den's chair" below); zoom-reactive audio
  stays on the board's own range (clamped at 0 past it).
- **A computer's wheel and touchpad pinch zoom as a phone's pinch** (user,
  of a laptop in the store: "Zooming in on the store on the laptop zooms
  in too far, but it doesn't zoom out far enough. Why would the zoom be
  different than mobile?"). The limits are the same everywhere (the
  store: 4.5 to 82); the way there wasn't. A phone's pinch goes out by
  the ratio's 1.8th power, in by the ratio; the wheel went both ways at
  9% a notch. And a touchpad's pinch reaches the page as the wheel with
  Ctrl held, about 100 a step for each factor of e, so at 0.0009 a step a
  pinch to twice apart moved it 6%. Now onWheel: Ctrl held, 0.01 a step
  (a pinch to twice apart halves the distance), else 0.0009; out 1.8
  times as far as in. tests/e2e-zoom-pan.mjs part 5.
- **The tour's look at a picked piece comes in, never out** (user, a
  laptop, the store's tour: "when you select a piece to move it, it zooms
  way out from the screen. It needs to be zoomed in"). frameTourPiece
  frames the piece and its moves no nearer than 0.62 of the radius before
  the tour, and a desktop starts 1.4 times further back than a phone
  (about 18 then, against 28 on a phone): zoomed in closer than that, a
  pick pulled the camera out to it. Now the radius is the nearer of the
  two. tests/e2e-first-game-tour.mjs (desktop, back a step).
- **The tour's look at a picked piece: aimed from where it ends, in the
  middle, and always in a little** (user, the tour in pictures: "So I tap
  the piece and then the camera zooms to where the board is and the
  selected piece is almost off the screen to the right"). In, never out
  kept the nearer distance but took the target fitFootInRegion found for
  its own, further one; with the room off the screen's middle (beside the
  card at the left of a wide screen, or under it on a phone) what it framed
  slid off the room's middle by the ratio of the two, away from the card:
  to the right edge on a desktop zoomed in (0.93 across), down on a phone.
  fitFootInRegion now takes the furthest it may go (hi0) as well as the
  nearest (lo0), aims from the distance it ends at, and says whether all
  of the stretch is in the room there (`inside`); held too near for the
  piece and its moves, frameTourPiece puts the piece alone in the middle.
  Its zoom is from the whole board as it fills the room the card leaves
  (fitted the same way, from the lesson's pitch): a fifth of the way in at
  least, half at most. The old floor, 0.62 of the radius before the tour,
  was further out than the board's own view on a desktop and on a
  large-text foldable, so a pick there didn't come in at all. And the
  tour's card goes to the left only on a landscape screen (FirstGameTour.jsx
  side: 900 wide and a fifth wider than tall): just over 900 on a foldable
  (912 x 930), the room beside the card was a strip down the right edge
  and the piece framed in it. tests/e2e-first-game-tour.mjs (desktop, back
  a step; a foldable just over 900, large text).
- **The see-through lens looks at the board, not the view (user, a phone
  screenshot of the City, a dithered hole in the blocks behind the
  board: "The peering lens for when you're at a low angle is showing up
  anywhere. So there's some kind of glitch that's causing it to not go
  away when it's not supposed to be there.").** The City's and Noir's
  buildings dissolve in a cone round the line from the camera to uFocus
  (ciudad-models.js SEE_CUT, ciudad-city.js seeRoof, noir-city.js
  seeThrough). uFocus was the view's target, and their `freeCamera`
  reach (22, 26) lets two fingers take that out into the streets, so the
  lens cut the city wherever the camera aimed. themes/see-lens.js
  aimLens now puts it on the board: the view's target pulled onto the
  slab (in the board's frame, its face, y 0), and uLens shuts the cone as
  the target goes out past the slab's edge (open to 1.5, shut by 4.5).
  So it opens only where something stands between the camera and the
  board (low views); high over the board, or out over the city, it cuts
  nothing. Down in a street looking away from the board, the buildings
  there stay whole now (the old lens cut them too, the same fault).
  Plano's blocks already went by the board (plano-city.js fadeBlocks).
  tests/e2e-see-lens.mjs.

Other camera facts: near plane raised `0.1 → 1` (fixes a depth-sort
flicker during rotation, 10x tighter near:far ratio); max pitch capped at
`1.25` rad (was `1.45`) specifically to stay clear of a Futuris
translucent-piece depth-sort artifact at grazing angles (§7, not fully
fixed at the rendering level, this is the accepted mitigation). Pre-game
camera auto-fits between masthead and dock (bisects on vertical gap AND
horizontal width, board capped at 84% viewport width) and vertically
centers within that band; `handleReset` sets `theta`/`phi` to the same
literal defaults a fresh page load uses, deliberately NOT via
`topDownView()` (which sets an unrelated near-vertical `phi` that once
leaked into the setup-screen fit and produced a too-close New Game zoom).
Current Player View fits only the current player's own pieces; Top-Down
View fits the whole board plate; both share a `fitRadiusToCorners`
bisection core and are captured once at Begin Game, not live-refit on
window resize. Begin Game now opens every game in **Top-Down View** by
default (changed from Current Player View) and calls `recenterView()`
immediately.


- **Hold to end: the first one teaches (2026-10-20; user: "The first
  time that somebody wants to manually stop a piece and not use its
  second move, and you press and hold on it, it should last longer or be
  more prominent in some way, just to kind of teach them how it's done.
  First and only the first time.").** chassis/ElCabeza3D.jsx: till a
  hold has once been held to its end (localStorage
  `el-cabeza:hold-to-end-learned`, and a module flag for a visit that
  can't store it), a press on the moved piece takes HOLD_END_FIRST_MS
  (1.5 s, not 650 ms) and draws the teaching ring (data-first="true"):
  14 px larger, thicker, lit (a cream drop-shadow glow), a thin ring
  breathing round it, and under "Keep holding to end your turn" a second
  line, "When the ring closes, your turn ends. Let go to keep playing."
  (testid hold-to-end-teach). Let go early and it's still to learn; once
  one completes (holdDoneRef, h.first) it's marked learned and every hold
  after is the usual one. `__EC_TEST_HOLD_MS__` still overrides the
  time. tests/e2e-hold-to-end.mjs: the first hold the teaching one,
  ending after 1.3 s or more, then learned; the phone (seeded as learned)
  the usual one.
- **Hold to end always on** (2026-10-22; user: "Hold to End should be a
  default, always-on mechanic. The toggle is unnecessary"). HOLD_END_KEY,
  loadHoldToEnd / saveHoldToEnd, the holdToEnd state and its ref, the
  dock's switch and the bar menu's Toggle are gone; onDown arms the hold
  and a tap on the moved piece (or the square it's headed for) gives the
  note, never ends the turn. End turn is unchanged. e2e-hold-to-end: no
  switch in the dock or the phone's menu, a tap still the note, End turn
  ends it, and on the phone a stored "0" from the old switch is passed
  over (the note, then a held touch ends the turn).
- **The floating End turn goes once a turn's been ended by holding**
  (2026-11-03; user, of the button by Undo move: "Isn't this end turn
  button redundant now that we can long press on a piece?"; picked "B.
  Hide it once you've ended a turn by holding. New players still see it.
  The game already remembers when you've used the hold, so after that the
  button stays gone. Undo move stays where it is."). holdKnown state
  (from holdLearned(), el-cabeza:hold-to-end-learned, set by the first
  hold held to its end) and endTurnFloat = stopHereFloat && showPoints &&
  !holdKnown. Only the floating button (stop-here-float): End turn stays
  in the calm menu's Game, the dock's panel (end-turn-dock), the phone's
  control bar (shell-end-turn) and the check alert's held turn. The
  walkthrough's and rules' "or press End turn" stay true (the menu's).
  e2e-hold-to-end: there for a new player; after the first hold, gone,
  Undo move left, the dock's End turn ends the turn.

- **A finger whose lift never arrived** (2026-10-21; user's video, home
  from the trip: "Something screwed up the spin, zoom, pan. The single
  finger is panning everything, but I'm trying to continue playing the
  game and it won't let me. Something locked something else out"). The
  board counts fingers in the input effect's `active` map (pointerdown
  adds, pointerup / pointercancel removes). The den's home card is put
  away by the first tap anywhere; that tap's pointerdown starts the
  settle-in (den-fx.js settleIn), whose lock blocks every pointer event
  at the window but the bulb, so the same tap's pointerup never reached
  the canvas: a ghost finger, and every touch after it a second finger,
  a two-finger pan (and no taps). Two fixes. The chassis (onDown): a
  primary pointerdown (`isPrimary`: no other finger of that kind is down)
  lets go of any others still counted, as if cancelled (onCancel: the
  hold to end, a set-out drag, slide/pivot/undo drags dropped too); this
  covers every lock that eats a lift (the order paper, the store's and
  Futuris's locks too). The settle-in lets a pressed finger it never saw
  go down (moves with buttons, the lift) through, as the TV lure's lock
  already did; the order paper's lock is left as it was (its taps must
  not reach the board; the chassis guard clears what it leaves). Test
  hook `__DEN_HOME_NOW__` (the home card and settle-in without the trip).
  tests/e2e-ghost-finger.mjs (Futuris and the den: a lift swallowed at
  the window, then one finger turns, no pan; the den's own way: the card,
  a tap on the board, the bulb, then one finger turns). Without both
  fixes the den's way reproduced it (turned 0, slid 2.97).

- **The store's Room view stuck on, its tilt with it** (2026-10-21;
  user's phone video of the store's first game: "Am I wrong here, but in
  the tutorial, playing the game in the tutorial, the up-down tilt seems
  reversed"). The video: finger up rose to overhead, down sank to the
  horizon, at the board; a finger's rule (grabLatch) is the other way,
  except in the Room view (`cam.current.dollhouse`: "the tilt goes the
  other way"). The flag is set by roomView() and cleared in applyCamera
  once the camera is back inside the theme's `freeCamera.room` box; the
  den has one, the store has none (its freeCamera is zoom limits and the
  dollhouse preset only), so in the store a pinch back in from the Room
  view left the flag on, and every drag at the board tilted the Room
  view's way; a view put back with the flag on it (the walkthrough's end,
  restoreTourCam; Show me's way back, checkCamRef) brought it back too.
  Reproduced on a phone (412x915, CDP touches): Room view, radius in to
  30, flag still on, finger up phi 0.85 -> 0.42. Now applyCamera, for a
  theme with no room box: the flag clears once the camera's goal and view
  radius are both under 0.75 x the dollhouse radius (the store's: 61.5 of
  82); tilting alone keeps it, as in the den. The Room view itself keeps
  its own tilt. tests/e2e-touch-in-game.mjs (Nova's store, Big Glutts'
  page): the Room view, finger up there toward overhead; a real
  two-finger pinch back in ends it, finger up toward the horizon again;
  the flag put back at the board's distance goes by itself. Note: the
  touch test's own pose() sets dollhouse false, which is why it never saw
  this.

- **The turn goes one way everywhere** (2026-10-21; user, back in the den
  home from the manager: "We're having that same issue with the rotation.
  If I start rotating at the top of the screen and then cross the 50%
  threshold to the bottom, it reverses and vice versa. Check to make sure
  this never happens anywhere globally."). The turn was a turntable
  (grabLatch, since 244b111): begun above the board's middle on screen a
  drag right turned it one way, begun below it the other, latched for
  the drag. The lower half had felt reversed again and again: the store
  (4903bee, user: "if you drop below the halfway point on the screen, it
  is reversed", fixed for the store alone with theme.dragTurnOneWay, then
  undone for a finger by da27afd), the Room view home from the trip, back
  from the other realities (each time only the middle's measuring was
  changed). Measured first: a single drag never reversed (den, Futuris,
  Big Glutts' page, the City; finger and mouse; the den on the user's own
  route: store revisited, the clerk, Go home confused), but a drag begun
  low turned the other way from one begun high. Now grabLatch's turn is
  +1 always (a drag right turns the board as its far side goes, as from
  the top), any pointer, every world, board view and Room view, before a
  game and in one; the tilt rules unchanged. theme.dragTurnOneWay gone
  (tienda.js), Futuris's summon drag (futuris-summon.js) one way too.
  e2e-drag-latch: begun low, right and up across the middle, as from high
  (low = 1 for every page); e2e-touch-in-game: begun below the middle,
  right: theta up too (before Begin and in a game).

- **?turntest: the three ways, to pick from** (2026-10-22; user, a phone
  video of 8b16028's one way in the den: "Are you sure you fixed the spin
  / turn??"). Measured from the video (scratchpad spin2/track.py: the
  "show taps" dot, and the scene's turn as the grid's 4th-power gradient
  angle, unwrapped): swipes along the bottom (0.84 of the screen), across
  the middle (0.72) and high in a low view (0.30) all turned it the same
  way for the same swipe, no flip within a drag (the few opposite frames
  are the view's easing lag at turnarounds). So the one way is live; what
  reads wrong is that along the bottom the near edge goes against the
  finger. chassis/turn-test.js: `?turntest` (kept for the tab in
  sessionStorage, `?turntest=0` off) puts a chip at the top, A far edge
  (one way, grab.theta 1, the default), B near edge (one way, -1), C where
  you touch (the old turntable: aboveAxis, the board's centre through the
  camera, latched); the pick kept for the tab. grabLatch takes clientY
  again for C. Temporary: an open reminder in PROJECT_MEMORY.md until the
  user picks.

- **The turn: where you touch** (2026-10-22; user, of ?turntest's three
  ways: "'C. Where you touch' seems the most correct option, but there's
  still the issue of reversal when crossing the vertical, mid-screen
  boundary"). C was the old turntable, kept from touch-down: past the
  middle the side under the finger went against it, and a stir round the
  board (right along the top, down the side, left along the bottom) turned
  back on the way along the bottom. chassis/turn-where.js: sideAt (at
  touch-down: 1, the far side, above the board's middle on screen through
  the camera as it is; -1, the near side, below; behind the camera all of
  it's beyond) and sideAsItGoes (every move: the other side once the
  pointer's more than 7% of the view's height, at least 24 px, into the
  other half; inside that band the side it had, so a drag along the middle
  keeps its way). grabLatch and onMove (chassis), Futuris's summon drag
  (futuris-summon.js) both use it; any pointer, board and Room view, before
  and in a game; the tilt rules unchanged. turn-test.js and the chip gone.
  Supersedes "The turn goes one way everywhere" above (8b16028) and the
  ?turntest note. The walkthrough's board card already draws it this way
  (a fingertip on the near edge, a mouse's on the far one). Tests:
  e2e-drag-latch (begun high theta up, begun low theta down, high to low
  and low to high one change over past the middle, along the middle steady;
  play and Room view), e2e-touch-in-game (begun below: theta down).
  Confirmed on the user's phone (2026-10-22): "The spin feels right now, no
  reversal crossing the middle". This is the settled rule: don't change the
  turn's direction rules again without the user asking.

- **Home from the closed store, facing the fireplace** (2026-10-28; user,
  with a phone screenshot of the home card over the den seen straight at
  the fire: "If it's not already set this way, it needs to be made sure that you need to ensure that when you return from the abandoned Big Glutz department store and you're back home and you're like, you know, a game nobody has ever heard of. I like it when the camera angle is such that you can see the fireplace, because he mentions the fireplace and having it within view emphasizes that. So the camera should always be in this position when you return back after the unsuccessful store visit."). It wasn't always so: the trip ended in the Room
  view at whatever heading the room had before it (after the call,
  wherever the camera had been). Now (den-fx.js homeView, from the trip's
  onReturn) the Room view at heading 0, square on to the fireplace (the
  north wall): the fire at the top in the middle, the card, the coffee
  table and its board, the near sofa below. Set while it's still black,
  the eased view with it, so it fades up there without swinging round. The
  user's screenshot is this view exactly; the same on phones and
  computers, and for any board (the room's walls are fixed: RZ 88). The
  ?scene=glutts preview ends there too. Tests: e2e-story (desktop, the
  whole trip with the room turned 2.3 off while away: heading 0, the eased
  view too, the fire up top in the middle by __DEN_FIRE_AT__; and a phone,
  the trip pinned by __DEN_TRIP_PIN__, turned 1.9 off: the same, then the
  card).

- **The slide arrow's lab, and a press that lands on a hidden marker**
  (2026-10-29; user: "Slide drag indicator arrows should be more visible,
  like always on top... But let's test 5 implementations to see the best
  way before making any changes"). Today's arrow (slideArrowGroup,
  updateSlideArrow) sits at the piece's foot, inside it, at y 0.16: only
  its head shows past the piece's side, so behind a tall piece, or
  pointing away from the camera, it can't be seen. Nothing in the game
  changed: with ?arrowlab (sessionStorage `el-cabeza:arrow-lab` keeps it
  on for the tab; ?arrowlab=N picks one, the last looked at kept in
  localStorage `el-cabeza:arrow-lab-version`; ?arrowlab=0 or the bar's ✕
  off) the chassis lazy-loads chassis/arrow-lab.js and updateSlideArrow
  hands it { piece, dir, candidate } in place of lighting its own arrow:
  1 On top (a flat arrow on the piece's top, outlined, depthTest off:
  flat because a round one seen from low down pointing away is a pin, its
  cone a disc; the store's camera showed it), 2 See-through (today's
  round arrow, bigger, at half the piece's height, with a copy drawn
  only where it's behind something: depthFunc GreaterDepth), 3 Sign above
  (a flat sign floating over the piece, bobbing via frameHooks, still
  under reduced motion), 4 Path (an arrow on the board onto the squares
  it moves into, each outlined, over everything), 5 Screen (an SVG over
  the canvas, re-projected each frame, at least 96 px, dots running).
  The review page compared them mid-drag in the den, the store, Futuris
  and a phone. Picked (user: "go with arrow 4, path"): 4, Path, is the
  game's own arrow now in every world (chassis/slide-path.js
  buildSlidePath, which the lab's 4 draws with too): updateSlideArrow
  builds it into slideArrowGroup once per piece (where it stands) and way,
  keyed in userData.key, and only keeps it lit while the pointer moves;
  the old round arrow at the piece's foot is gone. Its squares are those
  the piece moves into (maskAt: not those it keeps, not an odd shape's
  empty corners); userData.slidePath.cells counts them. The lab's other
  four stay in ?arrowlab, as the menu lab's did. Test: tests/e2e-arrow-lab.mjs
  (no lab: today's arrow; each version shows on the drag for the right
  piece and way, drawn as it says, today's unlit, gone when dragged back;
  a switch while one shows; a real slide with the lab on; kept on reload;
  ✕ leaves). The lab's object is named "arrow-lab" in boardGroup and
  `window.__ARROW_LAB__.shown.drawn` says "over" / "through" / "page".
  Found on the way, then fixed (user: "Yes, fix it", to "let the piece
  you press win over a marker behind it"): pick() let a move marker
  (ghost) win over a piece for every click and press (kept so a click on
  an enemy piece crushes it), so in a tilted view a ray through your own
  tall picked piece reached the marker on the board behind it: the press
  never armed the slide drag (the drag turned the camera) and a second
  click played that hidden move (the store, a Chato on 4,4 went to 6,4).
  Now, for clicks and presses, a piece nearer than every marker the ray
  meets is what was pressed: the picked piece is always itself; another
  piece standing on a marker's own squares (a crush's or a shove's
  target; the ghost hit's userData.cand, markerUnder() with maskAt) is
  still that move, as a click on it always was, even where the ray misses
  the marker's plane under it; any other piece is itself. A marker nearer
  than every piece still wins; hover (respectDepth) is unchanged. Test:
  tests/e2e-hidden-marker.mjs (a point on the picked Chato found by
  casting rays as pick() does, a marker behind it; the press arms the
  slide, the click plays nothing; a marker in the open still plays; a
  click on the enemy Cabeza where the roll lands crushes).

## A refused move's note: the slide drag armed for the refused ways (2026-11-02)

- (Since 2026-11-02 the note is its own setting, Why not, not the Piece
  guide's: read "Why not" for "the Piece guide" below; docs/memory/piece-guide.md.)
- User's pick A1: with the Piece guide on, a press on the chosen piece
  arms the slide drag (slideDrag) for every way a slide could go, not
  only the legal ones: `dirs` (legal, and the diagonal shoves the rules
  refuse, as before) and `refused` (every other way the laws allow, each
  with its reason from engine/why-not.js whyNotSlide). onMove: a legal way
  within ~60° still wins, exactly as before; only when none does, the
  nearest refused way within ~60° shows its X (slideBlockGroup, placed by
  placeBoardX on the reason's `cells`, over `top` cube levels). onUp: let
  go there, nothing moves and showWhyNot puts up the note (the X kept).
- So with the guide on, a drag starting on the chosen piece is a slide
  gesture even when no slide is legal (it used to orbit the camera when
  nothing was armed). With the guide off nothing changed. A Cabeza is
  never armed (it steps by markers). A pivot's preference ignores a drag
  armed only for refused ways (`preferred: !slideDrag ||
  !slideDrag.dirs.length || nearArm`).
- The note: whyNot state, placed every frame by a frame hook (beside the
  X on a computer, above it on a phone). Since 2026-11-03 up till a click
  or a tap outside it (user: "leave why not pop-up cards open until ...
  you click outside of it"): a press let go within DRAG_DEAD_ZONE_PX
  (capture; the tap still acts on the board), or Escape; a drag, a
  pinch, the wheel or a press on the note (it takes presses now) leave
  it; no timer. Also put away by another piece chosen, the board changed
  (a move, an undo), the turn, Why not off (docs/memory/piece-guide.md). A press of an own piece
  with no move (whyNoMove) shows it at the piece, with no X.
- A drag back toward the square the moved piece started the turn on is
  Undo Move (undoDragTarget, checked first in onMove), except when the
  same way points at a slide (slidesThatWay: the slide gesture's own
  pick, a legal way within ~60deg first, then the nearest refused one).
  Any slide the rules allow that way is that slide (user, 2026-11-10,
  after a roll with 3 actions, 2 left, a slide's cost: "I want to slide
  it, but it's just taking the drag as a reversal of the move I just
  made"). Anything else that way undoes, as soon as the drag's past the
  dead zone. At a push the rules refuse (slideThatWay `{ refused }`: a
  reason with `pushed` or `blockers`), Why not's note follows once the
  undo has landed (handleUndoTurn's `then(board)`, whyNotRef.showTaken):
  titled "Move taken back", the reason after it in the past ("Not enough
  actions. Sliding here pushes the Pink Cabeza: 3 actions (slide 2, push
  1). You had 2 left."; chassis/why-not.js `taken`), the X on the square
  the push aimed at, said to the restored board with nothing chosen (so
  the undo doesn't put it away), kept clear of the piece that went back
  (`avoid`). User, 2026-11-11, of the two ways offered: "It should undo
  your move and show the note". (After a move a push is always refused:
  a slide and a push are 3 actions, and a moved piece has 2 at most. The
  case: a Monolith phone clip, a Hombro rolled down round the other
  side's Cabeza and dragged back up into it: "my hombro cannot push the
  opponent's cabeza here. It keeps wanting to flip it back up"; from
  2026-11-10 to 11-11 that showed the X and the note and didn't undo.)
  With Why not off nothing's refused-armed, so it just undoes. The Undo
  Move button always undoes. Test: e2e-why-not 1b, 1c.
- Tests: tests/e2e-why-not.mjs (section 1b: the Hombro, on a computer and
  by touch; a drag back with nothing in the way still undoes);
  tests/e2e-shoving.mjs section 5 (the diagonal X now stays with its note
  until the next click).

## The board alone after a moment's stillness (2026-11-23)

User: "During gameplay, if the board is not touched for 4 seconds, all
hover-over menus, navpads, or displays disappear. They fade out quickly.
If the board is touched again to rotate it or anything, they will come
back as per normal. This allows careful scrutiny or study of the current
game state without distraction."

chassis/idle-fade.js, from ElCabeza3D (useIdleFade: in play, after Begin,
not a replay, the walkthrough or the Singularity). Four seconds with
nothing pressed, moved, scrolled or typed: html.ec-idle, and IDLE_UI (the
corners, the points, the turn's line and its Undo, the corner menu's tab,
the world's title, the piece in the corner, the music, the phone's bar,
the Lab's read-out, the City's clock) fades out in 0.35 s and lets presses
through to the board. The next press anywhere brings it all back and does
what it would have (a drag turns the view). Held up while a menu, sheet,
question, the check alert, the tour or the result is showing (KEEP_UP),
and through a story scene (which hides the controls its own way); then it
looks again four seconds on. A mouse moving counts as a touch.
tests/e2e-idle-fade.mjs.

## Solid to the camera: the store's and the den's pieces, board and table (2026-11-24)

User, with a video of the store's tour (a pinch in: into the light pieces,
through the board, under the table to the store's floor): "The zoom in is
too extreme here ... you can't zoom in through the board, through the
pieces. That's ridiculous ... I like being able to zoom in a lot, but this
is too much. Maybe we need to just be like right up on top of a piece, but
not beyond." Of four ways offered: "A + C for zoom, den too".

The cause: a room to look round (theme.freeCamera) lets a pinch come to
zoomMin 4.5 (the board worlds 9) and the two-finger lift (`lift`) move the
view's target down to yMin (the store -14, the den -8), so the pinch's
fingers drifting up the screen sank the view under the board and the
camera, 4.5 off it, went in after it.

- A, stop at whatever's in front: theme.freeCamera.solids() (the table
  under the board, in the board's frame: tienda.js the display table,
  standard.js the den's coffee table, each down to its floor) with the
  board's slab and each piece as drawn (boxes in the board's frame from
  their visible meshes, decals and soft shadows left out; only within
  SOLID_NEAR 18 of the target). applyCamera's solidOut: along the view's
  line from the target out, the camera kept outside every box grown by
  SOLID_CLEAR 1.4 (the near plane is a unit ahead of it, and cut what was
  nearer); out at once, back in eased (a fifth of the way a frame) as the
  view turns away. Render only: the goal's radius is left as asked, and
  solidLimitRef (the pushed distance) is where a pinch or the wheel starts
  (zoomBase), so zooming back out answers at once.
- C, the view above the tabletop: a hand's move of the view (panBy: the
  two-finger pull and lift, a mouse's right-drag) never brings it below
  the board's top over the board, the table's over the rest of it
  (tableFloorAt); a view the world set lower may be raised by a hand, not
  sunk further; off the table as low as yMin still (the store's low
  shelves, the den's pit). Not in the frame's clamp, for every view: it
  was first, and it moved the store's opening shot (from 66 off it looks
  at a point 2.87 inside the table, tienda-fx OPENING_VIEW), so the slow
  pan, which turns from that framing, never started (e2e-store-pan).
- Measured (scratch zoom-check.mjs, a 412 phone): right over a piece at
  radius 2 looking down, the camera held 3.2 off (1.4 above the piece);
  a view set 14 under the board, the camera still above it; low in an
  aisle or the pit, left be; 40 random close views over the board in
  each, the camera nowhere in a piece, 1.59 at nearest, never under 2.35
  above the board. Every other world as it was (no solids).
  tests/e2e-zoom-pan.mjs 8: the pinch of the video (fingers spreading as
  they drift up) and those views, in the store and the den.


## The drag takes the way it lines up with best (2026-11-28)

User, a screenshot of the den (House rules, 15 x 16, 3 actions), Light's
Arco Chico dragged straight ahead into a new piece, told "No pushing on a
diagonal": "This push by the ash arch straight forward is being
interpreted with the new piece as being diagonal. Obviously the piece is
parallel to the piece that's pushing it, so it should just push straight
up ... We need to check and see what's causing this logic error."

- The rules were right, the note wasn't. The other side's Cabeza stood
  just ahead of the arch's left end, beside the new piece: straight ahead
  the arch meets both, 1 cube and 4, together as many as its own 5, and a
  piece only pushes pieces with fewer cubes (engine/why-not.js says
  "heavy"). The new pieces push like any other (a probe: the flat arch
  pushes each of them straight ahead in every way they stand, 88 of 88).
- The note came from the drag. Its ways were the slides the rules allow,
  with the diagonal shoves they refuse (blockedDiagonalShoves, the X)
  listed among them, and only when none of those was within 60 degrees of
  the drag were the other refused ways (Why not's) looked at. With 3
  actions a diagonal push (slide 2, push 1) is affordable, so it's
  listed: a drag straight ahead was 50 degrees off it (dot about 0.63)
  and took it, though the straight way lined up exactly. (With 2 actions
  the diagonal costs too much, stays with the refused ways, and the
  straight way's reason won.)
- Now chassis/ElCabeza3D.jsx dragWay: of the eight, the way the drag lines
  up with best (within ~60 degrees): a slide the rules allow, a refused
  diagonal shove's X, or (Why not on) any other refused way, its reason; a
  near tie (0.03) goes to the allowed way. onMove and slideThatWay (the
  drag back toward the start square) both use it.
- tests/e2e-why-not.mjs 1d: the user's arrangement on the Lab's board (the
  flat Arco Chico, the Pink Cabeza ahead of its left end, a Pink Diestro
  ahead of the rest, 3 actions, diagonal slide on): dragged straight ahead,
  the X, then "Can't push the Pink Cabeza and the Pink Diestro / Together
  they have 5 cubes, and your Arco Chico has 5", nothing moved; dragged on
  the diagonal, still "No pushing on a diagonal".

## Four fingers put the controls away; several fingers are never a tap (2026-11-29)

User: "when playing on a touch surface mode or device, a 3-finger tap will
toggle the UI on or off. It will time out automatically as before, but if
I want it, it might off until it's turned back on again. I can do the
3-finger tap. Let's make it a 4-finger tap."

- chassis/idle-fade.js fourFingerTaps (document, touch events, capture,
  passive), installed by useIdleFade while a game's in play: four fingers
  down at once (never a fifth), none moving more than 28 px, all up within
  FOUR_TAP_MS (600) of the first touching, timed by the touches' own
  timestamps; a touchcancel is no tap. It toggles html.ec-ui-off, which
  hides IDLE_UI exactly as ec-idle does (`html:is(.ec-idle, .ec-ui-off)`)
  but which no touch, move, wheel or key takes off: only the next
  four-finger tap, which then wakes them (up, and the four-second clock
  started again, so they time out as before). Its end (useIdleFade's
  cleanup: the game over, a new game's Begin, a replay, the walkthrough)
  brings them back. The four-finger listener runs in a test's browser even
  without window.__EC_IDLE_MS__ (only the clock needs it).
- The board took the last finger up of any several-finger touch for a tap
  (onUp only skipped lifts while two or more were still down): four
  fingers over a piece chose it, and a pinch whose last finger lifted over
  a piece chose it too (over a move's marker it would have made the move).
  Now the canvas handlers count `manyFingers` (more than one finger on the
  board in this touch: set in onDown, `active.size > 1`, kept for a later
  non-primary finger, cleared when the last one's up or cancelled); onUp,
  for the last of several, is no tap, and drops a slide, pivot or undo drag
  the first finger began (they'd have committed on that lift). Only fingers
  the board sees count: a thumb resting off the board (a tablet's edge, on
  an overlay) leaves a tap on the board a tap.
- tests/e2e-idle-fade.mjs (Futuris on the foldable, real CDP touches):
  four fingers over a piece of the side to move put the controls away and
  don't choose it; one finger still turns the board, and a tap, stillness
  and a tap leave them away; four fingers again bring them back (nothing
  chosen), and four seconds' stillness fades them as before; a pinch whose
  last finger lifts over the piece doesn't choose it; one finger's tap
  still does.
- Things over the board that a world's own page puts there, outside the
  chassis, need their own place in IDLE_UI. The Lab's bar of directions
  (apps/lab.jsx `lab-bar`, LAB 02 MONOLITH ‹ ›) had none, and stayed when
  four fingers put the rest away (user, with it ringed: "When I did the
  four-finger tap, the circled menu in red did not disappear."); it's in
  IDLE_UI now (it fades with the stillness too), and its panel of
  directions open (`lab-panel`) is in KEEP_UP. A sweep of every world on
  the foldable with html.ec-ui-off set (2026-11-30: the Lab, Cromo, Plano,
  Luna, Noir, the City, Parrish, Lluvia, Futuris, the store, the den)
  found nothing else left over the board. tests/e2e-idle-fade.mjs (the
  Lab's Monolith: four fingers away and back, stillness, its panel).

## The H key: the controls away from a keyboard, and Hide controls · H in the menu (2026-11-30)

User: "Add a keyboard equivalent of the four-finger tap: the H key. - H
toggles the game's controls exactly like the four-finger tap does (the
same html.ec-ui-off and the same list): pressing H puts them away, and
they stay away until H is pressed again. Moving or clicking the mouse
doesn't bring them back. Same rules as the four-finger tap: only in a
game, and they come back when the game ends or the next one begins. -
Escape also brings them back, so someone who hid them by accident always
has a way out. - H does nothing while typing in a text field (like the
preset name fields), with Ctrl/Cmd/Alt held, or when the key auto-repeats
from being held down. - In the Lab, merge its existing H ("Hide
interface") into this so H means the same thing in every world. - Make it
findable, since we don't do hidden gestures: add a "Hide controls · H"
item to the in-game menu. With a mouse, that menu item is the way to hide
the controls; H or Escape brings them back."

- chassis/idle-fade.js hKey (window keydown, capture), installed by
  useIdleFade beside the four-finger tap while a game's in play: H runs
  the same toggle (put), so html.ec-ui-off on or off, and no mouse move,
  click, wheel or other key takes it off. Not while typing (the event's
  target or the focused element an INPUT, TEXTAREA, SELECT or
  contenteditable: the preset name fields), with Ctrl, Cmd or Alt held,
  as a held key repeats (e.repeat), or mid-composition (IME). Shift or
  Caps Lock is still H. The key is e.key h or H; on a keyboard without
  Latin letters, the key where H is (e.code KeyH).
- Escape, while the controls are away, brings them back and does nothing
  else (stopImmediatePropagation at the window's capture): not Focus
  turned off, a sheet shut or the Lab's panel closed; a second Escape does
  those. With the controls up, Escape is left alone. In the browser's full
  screen the browser takes the first Escape (out of full screen) and the
  page never sees it: H, or Escape again, brings them back.
- Findable: ElCabeza3D's dock panel has Hide controls · H after Focus
  (`hide-controls`, data-dock-role "hide") while `controlsHideable` (what
  useIdleFade is on with); menu-fan.js readDock reads it as the "hide"
  action (fan-icons.js `hide`, an eye struck through), in the View card
  under Focus (CALM_WITH view; an action companion is a row like a
  toggle's) and in More's Board group; the phone bar's menu has it in View
  (MobileShell `shell-menu-hide-controls`, ctl.onHideControls). Pressed:
  the panel or menu shut, then hideControls({ say: true }): the controls
  away and, for three seconds, `controls-hidden-note`, "Controls hidden.
  Press H or Esc to bring them back." (on a touch screen, (hover: none)
  and (pointer: coarse): "Tap with four fingers to bring them back."),
  gone as soon as they're back.
- For other pages: idle-fade.js exports hideControls({ say }),
  showControls(), controlsCanHide(), controlsHidden(), and CONTROLS_EVENT
  ("el-cabeza:controls" on window, detail { can, off }), told when a game
  starts or stops being one they can be put away in, and when they go or
  come back.
- The Lab's own H (Hide interface: body.lab-ui-hidden, hidden with
  visibility, its bar left up) is gone: H is every world's H. Its panel's
  button is Hide controls · H (`lab-toggle-ui`; disabled outside a game,
  "In a game"), which shuts the panel and puts the controls away; Reset
  presentation calls showControls().
- Tests: tests/e2e-idle-fade.mjs "[cromo, keyboard and mouse: the H
  key]" (1366×768: H before a game does nothing; H away; the mouse
  moving, a click and the wheel leave them away; H back; Escape back; a
  held H's repeats nothing; Ctrl+H and Alt+H nothing; H typed in the
  corner card's preset name is letters in the name; the ring's View card
  row hides them and says "Press H or Esc"; Escape back and the note gone;
  the game won brings them back), "[lab, keyboard: its H is every world's
  H]", and in Nova with a mouse: Focus on, H, Escape: the controls back
  and Focus still on; a second Escape: Focus off. tests/e2e-lab.mjs (the
  panel's button), tests/e2e-nova-mobile.mjs (the phone menu's row: away,
  four fingers said, Escape back).

## Room made for a piece out past the board's edge (2026-12-10)

User, of an arm two squares out past the side of a phone's screen (Stop
past the edge, Cantilever pivot's third choice): "Yes, make the camera
zoom out, But if the user chooses to manually zoom back in, it'll keep
whatever zoom level they changed it to, as long as it wasn't like just an
accidental touch. I don't know if it's just a slight or incremental that
could have been interpreted as just an accident. You can keep it zoomed
out to per your suggestion. However, if they choose to rotate the board or
zoom in to where it's no longer able to be seen, then that's fine. They can
leave it like that and then zoom out again manually."

chassis/ElCabeza3D.jsx, after topDownView: `edgeFitCheck()` runs 120 ms
after every change of `pieces`, 300 ms after a resize, and 400 ms after a
game or replay begins. Every piece whose box runs past the board
(`row < 0`, `col < 0`, past rows/cols) is measured with measureBoxPx from
where the camera's headed (cam.current, not the eased view): its box
corners, from the board to `z * PIECE_SCALE`, inside the canvas less
viewInsetsRef (the phone's bars) and 14 px. Not all inside: the distance
that fits them is bisected (up to zoomMaxFor()), at the same heading,
pitch and aim, and the camera glides there (glideRef `{ ms: 900 }`).
edgeFitRef keeps `before` (the camera it zoomed out from) and `auto`
(where it put it). Nothing past the edge any more, or it all fits from
`before` again: back to `before`. Not while the camera's somewhere of its
own: awaitingBegin, setting out, the Room view (dollhouse), Show me
(checkCamRef) or the tour (tourCamRef).

The player's own view: `edgeFitLetGo()` runs when the last finger or the
mouse button lifts (onUp, onCancel, 60 ms later, after a two-finger flick
has chosen its view) and 450 ms after the wheel stops. The camera's goal
against `auto` (EDGE_FIT_SLIP: a tenth of the distance, 0.17 rad of turn
(about 10 degrees), 0.1 of tilt, half a unit of pan): more than a slip
sets `mine`, and nothing moves the camera for it again until no piece is
past the edge (then `mine` is dropped, the view left as it is) or a view
is chosen: Current Player View and Top-Down View call `edgeFitRearm()`
(the state cleared, then a check from their own framing); the Room view
just clears it. A slip glides back to `auto` (500 ms). Nothing turns the
board on its own during play (only setup, the view buttons and the
framings above), so a change of the goal is the player's.

Normal games never see it: with nothing past the edge, the check is a
filter and a reset. Test: tests/e2e-edge-camera.mjs (phone-wide Futuris:
out two squares, the zoom out, the arm on screen, a wheel slip back, the
arm back home and the camera with it, out again, a deliberate zoom in
kept through the other side's move, Current Player View; and Over the
board, never moved).
