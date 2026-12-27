## 11. Fragile areas / edge cases to tread carefully around

- **Overlay text collisions in tests.** The Victory Placard, Move Log
  popup, and Info overlay are all **always mounted** (opacity/
  pointerEvents toggled, never conditionally rendered), and share
  similar button text ("Move Log", "Copy Move Log," etc.). This has
  caused real Playwright strict-mode ambiguity at least twice. New tests
  should scope by a stable `data-testid` ancestor, not text alone.
- `page.evaluate(() => el.click())` in tests bypasses real CSS
  pointer-events/visibility and can produce a false positive by matching
  a hidden element — this once masked a real self-introduced regression
  (a dock button that had actually been deleted). Prefer real
  `page.locator(...).click()`; reach for the programmatic-click
  workaround (needed for a known sandbox quirk where the full-viewport
  board canvas intercepts real clicks on some absolutely-positioned
  buttons) only alongside a scoped/exact-text selector check too.
- Any WebGL canvas pixel-readback in a test (dock hitbox measurement,
  future visual assertions) must copy into a 2D canvas **within the same
  `requestAnimationFrame`** as the draw — these canvases have no
  `preserveDrawingBuffer`.
- The masthead title is deliberately split into per-letter `<span>`s —
  several Futuris effects (scanline `background-clip: text`, phosphor
  ghosting, per-letter flash/desync, raster tear) address individual
  glyphs and depend on this structure; don't collapse it back to a plain
  text node. At very small sizes (the relocated badge) the scanline's
  fixed-pixel stripe period can land entirely on a transparent band and
  make letters vanish — the relocated badge deliberately falls back to
  plain solid text via an `.ec-masthead-relocated` class hook; keep that
  escape hatch.
- Any CSS transform-*animating* class applied to the masthead's **outer**
  wrapper fights React's own inline transform on that same element (used
  for the setup→corner-badge position/scale transition) — glitch/jitter
  effects must animate a separate **inner** ref (`titleFxRef`), never the
  outer positioned wrapper, or a glitch pulse visibly snaps the corner
  badge to full size mid-game.
- The Futuris dock-piece "trapezoidal double image" fix (§7's depth-only
  pre-pass) is currently only applied to the dock preview piece — if
  translucent pieces are ever rendered spinning/tumbling somewhere else,
  this same fix will likely be needed there too.

- Sound levels a test reads just after a heavy moment (the hall's hand-off
  to the void, a scene's first frames) must come from a history the page
  keeps, not from where node's round trips happen to land: GitHub's
  runner can hold the page up for most of a second there. The hall's
  preverb and echo meters (den-hall.js, test hooks only) both keep the
  last ~0.7 s as per-2048-sample RMS by age (`env`), and e2e-hall-sound
  reads its windows from those (2026-10-29: run 40804464153 on 0ed78cb
  read no echo at all between 0.1 and 0.6 s with the old 43 ms meter).
- A tap outside the dock panel folds the dock away too (its outside-tap
  closer), so a test that taps out of something laid over it (the move
  log sheet) must wait for the dock's `data-open` to go false before it
  reopens it and clicks inside: read once after a fixed 600 ms, GitHub's
  runner (run 40807614892, e2e-dock-moments) still saw it open, skipped
  the reopen, and the New Game click landed on the board as it folded.
  Playwright counts a faded-out panel's buttons as visible; "board-canvas
  intercepts pointer events" on a dock button means the dock was shut.
  (run-e2e.mjs now also prints a thrown test's error, what it was waiting
  for and its own line, which a click's long call log used to push out.)
- Two readings the same don't mean something's at rest: a glide that has
  begun is drawn where it started for its first frames, and on a busy
  machine (Lluvia, about 3 frames a second without a graphics chip) those
  are longer than the time between the readings. Four tests fell for it
  (2026-12-26 and 27): android-keyboard and e2e-keyboard measured a card
  before its slide's first frame; dock-helpers' waitForDockCorner said the
  dock's piece was at rest in the middle of the screen, so e2e-dock-
  moments' mouse hovered over nothing eight times (runs 45463391842, never
  explained then, and 52033524543; given that place, the helper says word
  for word what those did); and keyboard-helpers' clearOfKeyboard gave the
  slide a fixed 700 ms, so in the store (run 52039425729, e2e-tienda) the
  field still read 544 and, the very next reading, its button 276, slid
  clear (the page here held to two frames a second gives those numbers
  exactly). tests/at-rest.mjs is for any test that needs a thing at rest:
  `gliding` (is it, or what it's on, on its way to another place),
  `frames` (two drawn between one reading and the next) and, best of all,
  `reads` (read till it says what's wanted, twice running). Read the place
  again for each new try. The den, the Singularity's sphere, the setup
  sheet's piece viewer and the title's corner were read the same way, and
  use it too, though none of those had failed yet.
- A test that sets a scrollTop, or calls an element's click(), says nothing
  of whether a player can: e2e-lab set the read-out's "as the wheel would",
  and the wheel had never moved it (theme-lab.md, 2026-12-27). Turn the
  wheel (page.mouse.wheel), draw a finger (CDP Input.dispatchTouchEvent;
  synthesizeScrollGesture moved nothing here), press by place. And
  `overscroll-behavior: contain` on a list with nothing to scroll still
  stops a wheel or a finger over it from scrolling what it's in.
- Don't count repeated CSS-animation moments (a shake, a pulse) by their
  `animationstart` events: under load the event can come seconds late,
  and an animation restarted before its start event fires starts just
  once, so a count by events comes up short (GitHub's run 40811627534 on
  e877fa5: e2e-try-it saw 5 of the flyer's 6 shakes). Count them at the
  source behind `__EC_TEST_HOOKS__` (tienda-overlay.js's shake() bumps
  `window.__TD_SHAKES__`) and check separately that the animation plays
  at all.
- **The chassis's default export is a check, not the scene** (2026-11-06,
  the lost-picture round, 10-solved-bugs.md). `ElCabeza3D` asks
  `webglWorks()` (chassis/gl-watch.js; one throwaway context, lost at
  once) and renders `ElCabeza3DScene` only when the browser will make
  WebGL; otherwise PictureOut's "won't start" card. Hooks belong in
  ElCabeza3DScene. Both renderers (the board's, the corner piece's) are
  watched with `watchGL`; a new long-lived renderer elsewhere (a theme's
  own scene) isn't, and needs its own watch if it should get the card.
  A test that loses a context must keep the WEBGL_lose_context extension
  from before the loss: a lost context gives no extensions, so asking
  then and calling restoreContext() does nothing (an earlier probe here
  concluded "no recovery" from exactly that).
- **Anything new over the board in play goes in PLAY_UI** (2026-11-08,
  nova-story.md). The chassis's `PLAY_UI` (test ids) is what steps aside
  through every story scene; `STORY_SCENES` the page flags that mean a
  scene has the screen. A new floating control left out of PLAY_UI stays
  up through the hall, the look round, the call and the rest (Undo move
  and End turn did, a month, unnoticed); a new scene that takes the
  camera or the taps should flag the page (a class on html, dropped in
  its dispose) and be added to STORY_SCENES. The hall's own list
  (den-hall.js) and standard.js's corner rules hide the corner's buttons
  for their scenes; PLAY_UI is only the game's own things.
- **…and in IDLE_UI, to fade when the board's left still** (2026-11-23,
  chassis/idle-fade.js). Four seconds without a press, a move, a wheel or
  a key in a game, html.ec-idle fades IDLE_UI out and lets presses
  through; the next one brings it back. A new control that should go with
  the rest goes in IDLE_UI, a world's own page's too, outside the chassis
  (the Lab's bar of directions had been left up, 2026-11-30); a new
  sheet, menu or question that's read
  while it's up goes in KEEP_UP (checked as shown: most sheets are always
  in the page, faded out); a new scene in its SCENES as in STORY_SCENES.
  A test's browser (navigator.webdriver) has it only with
  window.__EC_IDLE_MS__: a test that waits four seconds and then presses
  a corner would otherwise find it faded and let through
  (tests/e2e-idle-fade.mjs asks for it). On a touch screen a four-finger
  tap puts the same IDLE_UI away under html.ec-ui-off, which no touch
  takes off, till the next four-finger tap (2026-11-29; 05-camera-input.md).
  From a keyboard the H key does the same, and Escape brings them back
  (2026-11-30): a new key handler leaves H alone (hKey has it at the
  window's capture, before anything else, and doesn't stop it) and skips
  text fields as hKey does; a page that hides its own controls goes
  through hideControls/showControls (idle-fade.js), not a class of its
  own (the Lab's old lab-ui-hidden was one, and left its bar up).
- **A test pressing a wedge of the menu ring waits out its first quarter
  second** (2026-11-30). chassis/menu-fan.js mountCalm lets go of a click
  on a wedge within 250 ms of the ring being made (`born`), so the press
  that opened it can't press what comes up under it too. A test that
  clicks a wedge as soon as the ring is in the page passes or not by a
  few milliseconds: e2e-idle-fade's View on CI (a4336fb, shard 6) landed
  inside it and never pressed again. Wait for the ring shown (its stage's
  opacity 1, e2e-rings' `out`) and a little more, and press again if no
  card comes (not if it's out: a second press puts it away).
- **The last finger of several is no tap** (2026-11-29, ElCabeza3D's
  canvas handlers, `manyFingers`). onUp treats a lift as a tap only when
  the touch never had a second finger on the board; before, a pinch or a
  four-finger tap chose the piece under the last finger up. A new
  several-finger gesture on the board gets this for free; one that should
  end in a tap would have to say so there.
- **Clamp before Math.pow on anything read back from geometry**
  (2026-12-09, cromo-fx.js, the cube under Cromo's board; user: "Why is
  this black band ... It should just fade in. I mean, it's all one
  piece"). The cube's fade was 1 - 0.9 * depth^1.25 with depth worked out
  from the BoxGeometry's own positions, float32: its top row came out a
  hair under 0, Math.pow of a negative to a fractional power is NaN, and
  a NaN vertex colour draws black: a band round the cube's top, from
  every angle. Depth is clamped to 0..1 now (the cube also 6 mm narrower
  than the slab and tucked 0.06 up into it, so no edge of it shows past
  the slab's). Any value from a geometry's positions (or a matrix, or a
  shader's derivative) fed to pow, sqrt or log goes through a clamp
  first. Test: e2e-cromo (no NaN in the cube's colours, its top row the
  board's own).
- **The way into the Singularity is two sounds: the code and its
  recordings** (2026-11-09, 03c-singularity-transition.md). On a light
  machine (a phone, a Chromebook, two cores or fewer, 4 GB or less) the
  toll, the toll's hum, the fall and the summons' last clap play from
  assets/futuris/way-in-*.mp3, rendered from the code by
  tools/singularity_way_in.mjs; a desktop makes them live. Change any of
  them (playSingularityBell, the hum, the roar, the pull, lastClap and its
  reverbs, their levels) and run the tool again, then opus_twins.py and
  the build, or the phones and Chromebooks keep the old sound. WAY_IN in
  futuris.js holds the parts' lengths, loops and scales the tool and the
  game share.

## Reduced motion stops movement, not information (2026-11-15)

A device that asks for reduced motion (prefers-reduced-motion) gets the
game calmer: the title's splash before Begin, camera glides, the tour's
pulses and marching dashes. Not the store's slow pan nor Begin's
playback back to the board (with its squeeze and settle): the user chose
them anyway ("Play the pan and rewind even with reduced motion",
2026-11-15; tienda-fx.js panOk, apps/title-screen.js fetchRewind and
rewindOut, the title's CSS keeps only the splash before Begin still). But a thing that takes turns or points
somewhere says something, and putting it still lost what it said (user,
on a laptop that asks for it, in the store's tour: "all of the icons are
highlighted. It does not move through them sequentially. And then the
legend in the upper left corner, it's not highlighting"; "the green arrow
animation does not trigger. It just stays still"). So: a colour or a ring
coming and going in turn keeps its turns (FirstGameTour ecTourLit,
ecTourTurn); a glide becomes a step on the same beat (the arrow to the
back row, sweepCol). When adding a reduced-motion rule, stop the movement
and keep what it shows.

