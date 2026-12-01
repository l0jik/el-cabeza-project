## Nova's story: the store, home, and the TV into Singularity (user plan, Sep 27)

User: Tienda is "where the game starts... the basic game"; "purchase and
bring home" takes you to the living room, "where we're going to have
access to everything"; "to get to Singularity... there's a TV in that
room... click the on switch... that's going to take you into
Singularity". Asked, the user chose: Nova becomes the story (one link,
opening in the store; the separate pages stay as they are); the next
visit opens at home with the store reachable and "Start the story over";
the store's Custom rules becomes a look-only catalog of the five pieces;
every store game is the classic game; the purchase any time, and offered
after a store game; the TV: a 1975 wood console, the power knob, the tube
warming up from a dot, snow and a test pattern, the picture pulling you
in; leaving Singularity, back in the den as the set switches off.

- **Places** (apps/unified.jsx `THEMES`): `tienda` the store (Tienda's
  theme with `story: STORE_STORY`), `standard` home (the den, Standard's
  theme with Tienda's printed matter: `useSetupExtras`,
  `renderSetupExtras`, `renderExtraOverlays`, `shellSetupActions` from
  tienda.js with `story: HOME_STORY`), `futuris` Singularity. The first
  place is the store unless `localStorage["el-cabeza:story"]` says
  `{ owned: true }` (apps/novaStory.jsx `readOwned`/`saveOwned`).
  The chassis keeps its theme object while mounted, so the story's
  handlers reach the app through module-level bridges (`storyBridge`,
  `tvBridge`) the app keeps pointed at its current handlers.
- **The store** (tienda-overlay.js with `x.story.mode === "store"`): the
  lid as ever on a first visit; "See the pieces" (the lid, the dock's
  setup row, the bar) opens `PieceCatalog` (`tienda-catalog`): the five
  pieces, photograph (tap: the 3-D viewer), catalog number, what each
  does, the price; Close or "Purchase and bring home". Below the setup
  row, "Purchase and bring home · $7.97" (`story-purchase`); in a game
  the sales slip has it (`tienda-slip-purchase`); after a game ends
  (finished or ended), the clerk's offer at the top (`tienda-offer`, ×
  dismisses); the bar menu's "Purchase and bring home"
  (`shell-menu-purchase`). No title hold in the store.
- **The purchase** (apps/novaStory.jsx `StoryCut`, kind "purchase"): the
  purchase is saved at once; the screen dims, the register rings it up
  (Nova's own sound engine: `sfx.register`, keys, ratchet, bell, drawer,
  the printer's hammers line by line, the tear; unifiedTransition.jsx
  `playRegister`), the tape prints out of a slot line by line (today's
  date in 1975, 1 EL CABEZA No.4417 7.97, tax .48, total 8.45, cash
  10.00, change 1.55) and is torn off; a tap skips to the black. Black,
  "Later, at home.", and under the black the den is mounted; the cut waits
  for it (`cut.arrived`, set by the app's effect after the new chassis's
  mount effects) plus two frames and a moment to read, then fades up.
  "Back to the store" ("Back at the store.") and "Start the story over"
  ("Once more, from the top shelf.": the purchase forgotten, the lid back on,
  `tiendaTheme.resetLid()`) are the same fade without the register.
  Arriving by a cut, the place's sound comes up (the store's; the den's
  room), or at the next tap if the browser holds it back
  (`story.arrived()`: false | "cut" | "fresh", read once).
- **Home**: the dock's setup row is Custom rules (the whole order form) +
  Begin Game, and under it "Back to the store" · "Start the story over"
  (`story-back-to-store`, `story-restart`); the bar has Custom rules below
  Begin Game and the menu "Turn on the TV", "Back to the store", "Start
  the story over". The order form's carbon copy (the slip) shows at home
  only in a game with ordered rules.
- **Each place starts with the classic game**: a scene change (a cut or
  the CRT transition) puts the engine's module state (laws, board size,
  black holes, missing squares) back to what the page booted with
  (`restoreBootRules`), since a remount leaves it alone.
- **The television** (themes/den-tv.js, placed by den-room.js, run by
  den-fx.js): a walnut color console of 1975 on a plinth: the curved
  picture tube in a black bezel with a chrome line, a brushed-gold panel
  (Aurora, SOLID STATE COLOR, the VHF selector with channels 2–13 round
  it, the UHF dial, the power knob with OFF · ON / VOLUME and a pilot
  light), a grille along the bottom, rabbit ears with a UHF loop, a
  snapshot in a frame. Lit like the console (it's visited up close), the
  screen a small shader: the dead tube's grey-green glass; switched on
  (`powerOn`), the knob turns with a click, a dot opens to a line and the
  whole screen (brighter while squeezed), snow, the test pattern (color
  bars, the reverse strip and low band, circle and cross-hair,
  "SINGULARITY · CANAL 99 · TEST") and the station's tone; its light on
  the room (an additive halo; a blue point light on better devices).
  Switched off (`powerOff`): the picture folds to a line, then a dot that
  fades. Sounds (den-audio.js, behind the Music switch): the switch's
  click, the degauss thump, the line whine (15.7 kHz, faint), the snow's
  hiss by phase, the tone, the pop going off.
- **Into Singularity**: a tap on the set (ambient `pickScene` → "tv",
  then `sceneTap`; the chassis lets a theme handle its own scene taps) or
  the bar menu's "Turn on the TV" (`shell-menu-switch-theme` at home;
  `tvBridge.press`). In Nova (`helpers.tv.portal()` true when nothing
  else is under way) the camera goes over to the set as it warms up
  (`cameraOverride`, fitting the set to the screen's width and height,
  up to 70 away on a tall phone), and once the pattern has held 0.7 s,
  the dive: the picture swirls toward the circle's middle and turns to
  Singularity's colours as the camera goes right up to the glass; 1.5 s
  in, `tv.enter()` → Nova's `beginTransition()` (the CRT transition into
  Futuris, no CONNECT prompt). A tap on the set before the dive turns it
  off again. On Standard's own page (no `tv` helper) the set simply turns
  on and off.
- While the camera visits the set, the title and the dock's piece step
  aside (den-fx toggles `html.ec-tv-visit`; standard.js styleSheet). A tap
  on the board or the coffee table with the set behind them is the
  board's (pickScene checks they're nearer). The set's printing and
  pattern are drawn in fixed frames (256 x 352, 512 x 384) scaled to the
  power-of-two canvas, so letters and the circle keep their shape. The
  phone menu's theme item is now "Turn on the TV" at home and "Back to
  the den" in Futuris (same testid, `shell-menu-switch-theme`).
- **Back out**: Nova's "out" transition sets `tvBridge.returning`; the
  den mounts with the camera at the set showing the pattern, and 1.8 s
  later it switches off as the camera goes back to the board.
- **Tests**: `tests/e2e-story.mjs` (the whole story on a desktop and a
  phone's bar); the Nova tests that expect the den set the story as owned
  in their init scripts. Test hooks: `__DEN_TV__()`, `__DEN_TV_PRESS__`.

- **Closing time in the store** (themes/tienda-shopping.js StorePA, the
  first visit): the PA's ten minutes to closing (the lights down a step),
  then, in real minutes from it, five, four, three and two to go, and at
  one Big Glutts' notice over the store (logo, stripes, "We're going to
  have to ask you to leave. Please take all purchases to the front
  registers.", the lights down another step): its button checks out (the
  purchase), "Just a minute" (or Escape) puts it away until three more of
  the player's moves, then it's back, "The store is now closed." Tests
  shorten a minute with `__EC_TEST_CLOSING_MINUTE_MS__` (e2e-store-nudge).
  In a game it all comes sooner (2026-10-20, user: "encouraged to
  purchase the game and leave the store 3 moves after they have started
  playing once the tutorial has been completed"): in stock, closing time
  and the notice ("The store is now closing.") after the player's first,
  second and third moves since the walkthrough (MOVES), whichever's
  first, the moves or the clock.
- **The first game in the store** (2026-10-17): a new player is Ash and
  opens, against the computer as Walnut on Easy (tienda.js
  defaultOpponent), and their first Try a Demo Game is walked through
  (chassis/FirstGameTour.jsx, tienda.js firstGameTour: the story's store
  before the game's bought; once a device, `el-cabeza:first-game-tour`).
  Since 2026-10-18 each card lights up what it speaks of (rings on the
  board, the goal row lit, labels and arrows over the screen) and a tap
  on a piece picks nothing while a card's up. Tests that try a game there
  as a new player meet it: skip it (`tour-skip`) or seed the key "done"
  (e2e-touch-in-game does); `tests/e2e-first-game-tour.mjs` goes through
  it. Tests of how pieces move on Big Glutts' own page that play Walnut
  first seed the store's old sides (`el-cabeza:opponent` { aiPlayer:
  "light", aiDifficulty: "easy", humanStartSide: "dark" }: e2e-outline,
  e2e-outside-dismiss, e2e-slide-sounds).

- **The store's menu at first** (2026-10-19; user: "For a first-time
  player on a new game, the only buttons that can be pressed if they hit
  the 3D rotating piece menu is the ones that are circled in red", See
  the pieces and Try a Demo Game): until the walkthrough's done (TOUR_KEY),
  the dock's setup is that first game's, the rest of the panel faded and
  not to be pressed (the chassis's firstLook; the bar's setup too); and
  the catalog's page (See the pieces) has no Purchase and bring home
  until then (user: "unless they have already gone through the tutorial
  and played the game a little bit first").
  tests/e2e-first-look.mjs. (It reads how faded each control looks once
  the panel's own 500 ms fade-in is done, dock-helpers
  waitForPanelSettled: CI run 39600509821 read See the pieces at 0.92,
  700 ms after the panel said it was open, the panel itself still
  fading; reproduced here unthrottled, 0.91.)

- **The title screen** (2026-10-19; apps/title-screen.js, in Nova's page
  ahead of the app): every plain open of Nova's page plays the Horizon ·
  Build splash (its buttons the last thing in, 6.9 s of video, once EL
  CABEZA and NOVA both are, user, 2026-10-20; a finger's tap counts as it
  lifts; the board's change slower and its ghost coming and going in the
  disc since, the last two breaths looped, 8.5 to 11.9 s), holds on the
  logo breathing, and offers Begin / Continue
  (/ Continue in <last world> and Other realities after the story) and
  Restart the story; the app mounts only once a choice is made
  (apps/unified.jsx fromTitle) and says when it's up (window.ecTitle.done).
  Only its buttons do anything (user: "you have to hit the buttons"): a
  tap elsewhere, held or while the video plays, chooses nothing; Escape
  skips the video on a keyboard. The first tap, click or key anywhere
  puts the page full screen (user: "That should be the first thing it
  does"; a page can't by itself). Added to a phone's home screen (the
  manifest, display fullscreen, build/build.js APP_HEAD) it opens full
  screen with no tap at all on Android, without Safari's bars on an
  iPhone.
  Never on the game's own ways into the page (?world=, ?scene=, ?switcher,
  ?restart=, ?jump=, Back) nor under automation; ?title forces it for a
  test, ?title=auto applies the player's rules. tests/e2e-title.mjs.
- **Leave game, the game kept, Back** (2026-11-13; user: "Need a way to
  close the app, right? ... What are some good options?"; of the five
  offered: "go with your suggestion on the leave game. Although, where
  will leave game be put? With the back. Yes, with the back gesture.
  Okay, good. Yeah, I like that."). A page can't close itself on a phone
  (an iPhone never lets it), so: Leave game at the very foot of the dock
  menu's More list, under End game (chassis/menu-fan.js readDock, the
  host's leave; ElCabeza3D's onLeave, Nova's alone), and in the control
  bar's menu: the game kept and the page opened again on the title
  screen (?title), whose Continue (in the den, or the last world) opens
  the place and gives the game back. Back (the phone's gesture, a
  browser's button) during play or between games asks "Leave El Cabeza?"
  (apps/unified.jsx LeaveAsk: the game said to be kept; Keep playing /
  Leave game; Escape or a tap beside it keeps playing), and Back again
  closes the app: a step of the page's own history is put in as the app
  comes up (pushState, guard), the first Back lands on it, Keep playing
  puts it back; Leave game takes it back off first, so Back from the title
  closes the app too. The game kept (GAME_KEY, el-cabeza:game:<place>, one
  a place): the chassis's snapshot (snapshotGame, as the den's game is
  kept through Futuris) with the engine's rules (rulesNow: board, laws,
  holes, missing squares), whenever the page goes out of sight (a
  phone's own close, another app, a reload: visibilitychange, pagehide),
  at Back, at Leave game, and as the place is left for another (a cut;
  not the story begun again). Given back as the page first opens in that
  place (UnifiedApp's carry: putRules, then the snapshot as carry); a
  place reached later in the visit starts fresh, as ever. A game over or
  not begun forgets it; Restart the story (the title's, the realities
  menu's) forgets them all; ?fresh too (every el-cabeza: key), and Save &
  carry takes them along. Not kept: the store's (the story's own demo), a
  game online, a replay, the first game's tour (the snapshot's _online,
  _replaying, _touring). Words in es and vi. tests/e2e-leave.mjs.
- **The way out** (2026-10-21; user: "When clicking begin on the splash
  screen, it should play the animation in reverse. Like maybe begin like
  zooms out like vertically, and then as it's doing that, then everything
  goes in reverse"): the chosen button squeezes to a line and is gone as
  the splash plays backwards from the held logo to the board (2.8 s, a
  clip rendered from the video's own frames: tools/splash render.mjs
  rewind; assets/title/rewind*), the logo settling back down as it goes;
  the app comes up under it and the title fades once both are done.
  Escape cuts it short; the clip not there in time, the title fades as
  it did. (With reduced motion it plays all the same since 2026-11-15:
  user, "Play the pan and rewind even with reduced motion".)
  Slower since (2026-10-21; user: "When begin is pressed at the splash
  screen, the reverse sequence needs to go a little bit more slowly. It
  happens so fast you don't really get to see anything"): the 2.75 s
  clip ran the emblem coming apart (the video's 3.25 to 1.25 s, where
  nearly all the change is) in half a second, four times its speed. Now
  4.8 s, REWIND 0->8.5, 0.6->6.8, 1.35->5.2, 1.9->3.3, 3.6->1.25, 4.8->0:
  NOVA closes at twice the speed, the still emblem (3.5 to 5 s, nothing
  moving) goes by fast, the emblem comes apart at about its own speed
  (1.7 s of it), the board set down at 0.6x. Measured from the video
  (frame-to-frame change every 0.25 s) before choosing. rewind.mp4 2.7 MB,
  rewind-720.mp4 503 KB, rewind-720.webm 457 KB; first frame = title@8.5,
  last = title@0. The button's squeeze 0.8 s (was 0.55), its rules 0.65 s,
  the stage settling back 1.6 s (was 0.9); the stall guard 8 s (was 6).
  e2e-title checks the clip at 4.8 s.
  Smoother since (2026-10-22; user: "The splash screen animation is, it
  kind of gets hung up. I think I especially notice it when it's after
  begin is pressed and it goes back. It's not as smooth as it should
  be."). Measured frame by frame (scratchpad splash/measure.mjs: each
  video's requestVideoFrameCallback, the page's long tasks; a 412x915
  phone page at 2.625x), then with each suspect taken away: (1) the
  blurred room round the picture, a CSS blur(16px) on a canvas several
  screens in size, blurred again each time it was painted (every video
  frame): without it the video held 30 fps where it had dropped every
  other frame; (2) the app mounted 150 ms after Begin, under the
  playback: 7.5 s of long tasks (the longest 2.5 s) in its 4.8 s, a
  phone's graphics busy with the scene's first pictures; mounted after
  it instead, the playback ran 142 frames with one skip. Now the blur's
  drawn in the canvas itself (paint: the 64 x 52 picture in an offscreen
  canvas, drawn blurred, 2.4 px, into the shown one at 256 x 208; no CSS
  filter, kept only where a canvas can't blur, Safari before 18, class
  css-blur), painted 18 times a second at most; screenshots before and
  after differ by 6 of 255 at most. And the app's let in once the
  playback's over (rewoundNow -> letAppIn; at once with no clip, Escape
  or the stall guard), the board, its last frame, held
  still while it comes up; the title fades once it's up, as before.
  e2e-title checks the app came only once the playback was over, under
  the title still.
  And over a phone's line (its files are the 1080p ones: the splash
  4.4 MB, the playback 2.7 MB at 4.6 Mbit/s, which was only fetched once
  the menu came): the playback's fetched as soon as the splash is all in
  (fetchRewind on the splash's progress; at the menu at the latest), and
  plays only once it can play to its end without running dry
  (playsThrough: HAVE_ENOUGH_DATA or all of it buffered); not yet at
  Begin, it plays unseen while it comes in, the logo breathing on, then
  shows from its start; not in 3 s, the title fades without it. Measured
  over throttled lines (scratchpad splash/serve.mjs, a byte-range server
  like GitHub Pages; measure.mjs MEASURE_BASE, MEASURE_KBPS,
  MEASURE_TAP_AFTER); the local browser has no H.264, so it plays the
  720p WebM files, a sixth to an eighth of a phone's.
  The splash itself, over such lines, started with a little in and ran
  stop and go through the board's change (3 Mbit/s: 5.5 s on the poster,
  then four stops in its first 2 s, up to 0.3 s each; 1.5 Mbit/s: 11 s,
  then stops, then the stall guard's still logo). The browser's own
  "can play through" (canplaythrough, readyState 4) ran out the same way
  (its guess made while the game's 4.3 MB of scripts shared the line),
  and a first try that also counted "no data yet" as a browser that
  fetches only once played started it too soon, worse at 1.5 Mbit/s.
  Now it starts once it's in up to the menu (buffered from 0 to
  MENU_AT + 1 s, or all of it; the breathing after is light), the poster
  (its first frame) up meanwhile; 2.5 s on if the browser isn't fetching
  it at all (networkState not LOADING: one that fetches only once
  played, or a phone's preload cut to metadata); the stall guard counts
  from its start (MENU_AT + 6 s), and one that can't start by
  MENU_AT + 6 s from the page's start gets the still logo and the menu,
  as before. Measured after (local WebM, Begin the moment the menu's up):
  3 Mbit/s, the poster 8.7 s then the splash without a stop, the
  playback 144 frames without a skip; 1.5 Mbit/s, the still logo and
  menu at the guard, no stop and go, the playback the same; from files,
  as fast as before. e2e-title passes. And a line under 5 Mbit/s
  (navigator.connection.downlink) takes the 720p files, as Save Data does.
  The user, after: "The splash feels smooth now after pressing Begin."
  (2026-10-22).
- **The wide splash** (2026-10-23; user: "the splash screen for the game,
  when opened on large screens still uses the mobile splash screen. I
  thought a large screen version was created. If not, we'll need to do
  that."). None had been: every splash (the fifteen poster videos, the
  five logo videos, the title's) was 1080 x 1920, and a computer got that
  upright frame in the middle of its screen with the blurred room round
  it. Now tools/splash renders the Horizon · Build splash wide as well,
  1920 x 1080 (render.mjs --land, splash.html?land, lib/size.js LAND):
  the board on the left (820 wide, centred at 530,540: lib/board.js
  REST), the emblem where it was on it (logos.js L5 C 530,520, R 290; its
  ground lit a little to the right, 610,520, r 1500), the name on the
  right, EL CABEZA 680 wide centred at x 1450 (lockup.js TITLE.cx; base
  437, up to 363 as NOVA comes; NOVA's line at 480, 130 px), all else as
  the upright one and its timing the same to the frame (the menu at 6.9
  s, the loop 8.5 to 11.9 s, the playback the same REWIND). First tried
  with the name at 1420 and NOVA at 515: NOVA's left rule all but met the
  emblem's right-hand line (15 px apart in height, 24 across), so the
  emblem 30 px left, the name 30 px right and 35 px up; everything clear
  of the title screen's 5% edge fade. assets/title/ title-land.mp4
  (1080p60, 4.2 MB; the upright's 4.4), title-land-720.mp4 (720p30 crf 25,
  800 KB), title-land-720.webm (VP9 crf 36, 459 KB), poster-land.jpg (its
  first frame, 1280 x 720, 60 KB), rewind-land.mp4 (2.5 MB),
  rewind-land-720.mp4 (446 KB), rewind-land-720.webm (378 KB); build/build.js
  nova files el-cabeza-title-land*. apps/title-screen.js takes it on a
  screen more than 1.15 times as wide as it's tall (a computer's, a tablet
  or phone on its side; data-frame "wide", class land): the video as large
  as fits at 16:9, the room round it its own edges as before (the backdrop
  canvas 52 x 64, the picture 28 x 16 in it), the menu under the name on
  the right (its middle 75.5% across the frame, its top 55% down, NOVA
  ending at 49%), the picture not moved up for it; fit() scales the menu
  instead (--k): up to 1.5 times on a large screen (the picture's height
  over 800 px), smaller where it would run off the bottom (a phone on its
  side, Continue and the rest under it), 0.6 at least.
  Chosen as the page opens: a phone turned after keeps its first frame.
  (Scratch pipeline: scratchpad land/run.sh stills|rstills|video|rewind|
  encode|sounds|install.) tests/e2e-title.mjs: a desktop gets the wide
  files and the menu under the name; an upright phone the upright ones; a
  phone on its side (844 x 390) after the story, the wide splash with its
  whole menu on the screen.
- **The way out skipped on a laptop; ?why** (2026-11-15; user: "Laptop,
  the start fresh link does not do the reverse animation, putting the
  pieces back on the board. It just goes straight to open the box. What's
  going on? And why is this only happening on laptop? Because it works
  correctly on a Android phone."). Not seen in Chromium at a laptop's
  sizes (1366 x 768, 1920 x 1080: the wide files, 720p or 1080p), with
  the processor slowed 4x, over 6 to 30 Mbit/s lines, nor through the
  ?fresh start itself (scratchpad fresh/: probe.mjs, when.mjs, look.mjs):
  the playback plays and shows every time. The way out skips it without a
  word in three cases: the device asks for reduced motion (a setting of
  its own: the splash then keeps still from the start too), its file
  can't be played, or it isn't in in time after Begin. ?why (kept through
  ?fresh: read only once the title's sure to show) puts up a line over
  everything, a tap puts it away: played, or why not, with the file, the
  browser and system, the screen, the line's speed and reduced motion
  (apps/title-screen.js tell). Found on the way: the playback's file was
  asked for only when the menu came on a quick line (the splash's last
  progress event came before the last of it was counted, so "all in" was
  never seen there): now any of the splash's frames that finds it all in
  asks (rewindDue). The wait after Begin is 6 s (REWIND_WAIT; it was 3),
  and a file that fails gives up at once. tests/e2e-title.mjs "Begin's
  playback on a laptop" (on the old code: the file asked for at the
  menu's very millisecond; one in 4 s after Begin never shown).
- **The title's sounds** (2026-10-23; user: "I also want to add some audio
  to the splash screen... When BEGIN is clicked, perhaps a tiny
  acknowledgement, and when the pieces are placed on the board, each
  appropriate wood sound for the specific position they land in can also
  call in succession as they land, perhaps with some rarefied
  processing."). The splash had been silent (the user's own "Silent" for
  the first splashes). Two short files rendered offline from the game's
  own knocks (themes/wood-sfx.js, the solid slab's: tools/splash/
  sounds.mjs drives sounds.html in Chromium; ffmpeg to MP3 112k):
  begin.mp3, one soft Turrito knock and its ghost an octave up in a high,
  light room, peak 0.24 (1.6 s, 23 KB); landings.mp3, the way out's: each piece
  knocked down as the playback brings it back over its square, in the
  order they come (lib/v-build.js landingsOf: the three pieces cast into
  the emblem where their flights began, 1.65 s + 0.2 s each, then the
  other seven out of the disc, 1.2 s + 0.07 s each, the morph's own
  seconds, timed by the playback's clock, lib/rewind.js rewindTimeOf):
  2.41 s the light Opa, 2.63 the light Turrito, 2.88 the dark Flaco,
  2.92 the dark Chato, 3.01 the dark Turrito, 3.11 the dark Cabeza, 3.20
  the dark Opa, 3.30 the light Chato, 3.39 the light Cabeza, 3.48 the
  light Flaco; all of them settle down together after, at 3.99 s, without
  a sound. Each as the game lands it (landingSize: a Turrito's 1 square,
  a Flaco on its side 2, a Chato 2, an Opa 4 and its 8 cubes; a Cabeza
  brushes, it never knocks in the game), across the stereo by its column
  (the board's width as 0.9 of the pan, so these middle columns about
  0.3 either side), the far rows a little softer and further into the
  room; the "rarefied" part: the room (3.6 s of decaying noise, nothing
  under 420 Hz in it) and each knock's ghost an octave up, in the room
  alone. Peak 0.5 (8.4 s, 118 KB). The onsets measured in the file match the
  list to the millisecond. apps/title-screen.js: fetched as the menu
  comes; the context made and woken in the tap that chooses (a phone
  allows sound only from one; touchend and click wake it too), the knock
  at once, the landings started from where the playback is when it shows
  (its currentTime), faded with it if it's cut short (Escape, the stall
  guard), the context closed once they've rung out. The same for both
  frames (the same board, on the same clock). e2e-title, over HTTP (a page
  from disk can't fetch them): the knock at Begin, its context running;
  the landings from where the playback is.

- **No INFO from a tap on the title in the story** (2026-10-22; user,
  with a phone screenshot of Futuris's summons: "remove the info button
  from here. Summoning, I guess that's the name of this page, I forget.
  But remove the info button or disable it on the story."). A tap on EL
  CABEZA showed the masthead's INFO button for 4 s (chassis
  handleTitleClick) in every world, the summons too. The chassis takes a
  `titleInfo` prop now (default on); Nova's page passes the story's end
  (unified.jsx `titleInfo={ended}`), so nowhere on the story, the store,
  the den, the summons and the sphere, does a tap on the title bring it
  up; after the story it does again, and on every world's own page.
  The title taps still count toward Futuris's five-tap SINGULARITY.
  ?scene=summons and ?scene=lure play as the story (storyPreview: not
  ended), so they have none either. The button: data-testid
  masthead-info. Checked in a browser (scratchpad info/check.mjs): the
  summons by its link, fresh and from a finished story, INFO stays at 0;
  Nova ?world=futuris after the story and Futuris's own page, at 1.

- **No title badge in play till the story's been played through**
  (2026-10-31; user: "In the story mode, for a new player, the miniature
  masthead that floats off to the top right, keep that off, out of off
  screen for the entire duration of the tutorial and first playthrough.").
  The chassis takes a `titleBadge` prop (default on); Nova's page passes
  the story's end (unified.jsx `titleBadge={ended}`, beside titleInfo).
  Off, in play the title fades right out after Begin (0, not the usual
  0.16) and its relocated corner sits at top -400 with no pointer events
  (ElCabeza3D `badgeAway`), so the den's hold into Futuris, which follows
  the title's rect (MastheadHoldZone), goes above the screen with it.
  Away it doesn't glide (`mastheadMoves`: opacity only), so the full
  title comes back for the next game where it stands, fading in. Before
  a game the full title is there as ever; the phone bar's title (shell)
  is the bar's own and stays. Covers the store's tutorial, the den, the
  summons and Futuris while the story's on, and a restarted story
  (forgetStoryEnd). When the story ends (finishStory, as the realities
  menu opens) the badge slides back down to its faint top-right place.
  Tests: e2e-story (the store's first game: relocated, opacity 0, no
  events, above the screen), e2e-ending (the den's game with the story
  on, away; back in the den after the story, back at the top right).

- **Restart the story leaves nothing of the switcher behind**
  (2026-10-21; user, with a phone screenshot of the store's Standard
  Cabeza / Cabeza Nova card over the box: "Selecting Restart the Story at
  the bottom of the Theme Switcher has this menu overlay that can't be
  dismissed. This shouldn't be here."). A world reached from the
  switcher on another page marks the tab's visit (sessionStorage
  `el-cabeza:realities-visit`, realities.js goToWorld), which
  reality-gate.js storyOver counts as the story being over, so a world
  page keeps its way back; the restart forgot the story's own records but
  not that mark, and the store (whose gate card has no way past it) took
  the story as over. Now all three restarts forget it
  (realities.js forgetRealitiesVisit: unified.jsx restartStory, the
  ?restart=story start and the title's Restart the story), and a fresh
  start is a fresh mount even from the store to the store (the chassis's
  key `${themeName}#${freshN}`, freshN counting fresh cuts). Reproduced
  first (both ways, the card up), then green: tests/e2e-journey.mjs
  "Restart the story after the theme switcher".
- **Between scenes** (2026-10-20): the receipt prints to its end, taps
  or not (user: "so it can complete the animation"). The scene changes'
  lines and the clerk's clipping are in faces kept with the page
  (themes/faces.js; build/build.js FACE_FILES), never a place's Google
  sheet, and wait for them (a moment at most), so they keep one face
  from their first frame to their last (user: "whenever there's any of
  that sort of segue text font, there's something wrong with it"). The
  commercial waits on its first frame for the picture before its hold,
  its sound and "Wait… is that my house?" (user: "what are they reacting
  to"). The thought goes by the spot's own start too (den-fx.js
  HOUSE_CLEAR, 300 ms before it plays), not only HOUSE_MS after it came:
  with slow frames it came up late and was still up as the spot played
  (CI run 39461728058, e2e-den-spot; reproduced at 6x CPU throttling).
  After the commercial the order paper's ring comes up only once
  the camera's back on the table, the set off (user: "only appear once
  you've centered on the table"), and until it's up a press on the set
  doesn't go back into Futuris.

- **The set takes them** (2026-10-20; user: "Eventually, the TV has to
  pull the player into the TV ... short, quick ... a yell ... they get
  stretched out ... the camera moving ... toward the television"): the
  lure can be ignored a while, but after the blast, if the set's not
  been turned on, it pulls the player in itself (9 s on if the head's
  still held on it, else 20 s after they last went over or came away): a
  1.35 s rush from wherever the camera is into the glass, slow then all
  at once, the lens widening, the picture drawn out toward the set with
  streaks of light, the set's roar and his yell (the hall's shout), then
  Nova's own way into Futuris. den-fx.js PULL_*; tests/e2e-tv-pull.mjs.
- **The clerk's clipping on a big screen** (2026-10-20; user: its
  captions "are really small on a desktop or laptop ... Maybe not on the
  phone"): from 700 x 560 up the clipping grows with the screen's height
  and its lettering with it (the time's caption 15-21px, was 11px), with
  room kept above it for that caption (on a 768px-tall laptop it ran off
  the top); a phone's unchanged.

- **The pull into the TV is too abrupt** (2026-10-21; user: "Getting
  pulled into the TV against your will, it happens way too abruptly. Way
  too abruptly. We need to come up with something else there. I mean,
  it's fine, but it just happens way too abruptly."). As built: 9 s after
  the blast with the head held on the set (20 s after the last look
  otherwise), den-fx.js startPull yanks the camera into the glass in 1.35
  s (PULL_RUSH 1.15, PULL_ENTER 1.35), no warning. Offered: 1 two warning
  tugs (the view lurches at the set and snaps back, a thump and static,
  the second harder, a thought between), then the third drags you across
  the room and in (recommended); 2 the room goes first (loose things
  pulled in, then you); 3 one long slow drag that gathers speed; 4 the
  same pull slowed to ~4 s. Picked (user): "Combine 1 & 2 for TV pull."
  Built (themes/den-tug.js, den-fx.js startTugs / tugFrame / tugCamera):
  when the pull's due (same PULL_FIXED / PULL_LATE clocks) the build-up
  runs first, 9.5 s, then the rush as before. TUG (ms): 0 the first tug
  (the view lurches 9% of the way to the glass and springs back past
  where it was; a "thump" on the tube; audio tvHaunt "tug"; the papers
  on the coffee table shiver and slide toward the set); 1400 the card
  "Did the TV just… pull me?" (den-tug-think); 4200 the second (17%, a
  900 ms surge), the two score sheets and the Big Glutts circular lift
  off one after another and fly into the glass (a flash on the tube as
  each goes in, den-tv.js kick), the thought cut short; 6400 "Uh-oh…"
  (den-uhoh); 6900 the third, which doesn't let go: the console's sleeve
  (den-room.js buildConsole now places it by its own position and hands
  it out as stereo.sleeve), the newspaper on the pit floor and the
  "Moonlight Lounge" sleeve on the floor by the console go in, the view
  dragged to 42% of the way, catching twice (u 0.36, 0.7), shaking harder
  (the things go by the tug's clock: each wave from when it was due,
  tug.t0 + TUG.tug2 / TUG.drag, each thing off when it was due, not when
  a frame noticed; on a slowed machine the frames' lateness had added up
  and the floor's sleeve, due in at 9200, was still flying at the rush:
  CI shard 1 on 57e5c25, reproduced at 6x CPU throttling, in at 9219
  after)
  (audio "drag": a rising rumble and throb, scrapes; the music dragged
  down, den-audio.js musicGlitch); 9500 startPull(now, { keepHead }), the
  rush taking the camera from there (what's left of the lurch eases off
  as tvW rises; the head's held look kept so the rush starts from it).
  The camera's part runs in cameraOverride after placeCamera (tugAt:
  lurch toward den.tv.dive.target, never nearer than 6 units, the look
  kept, a 6-11 Hz shake mostly in the look). From the first tug nothing
  takes a tap, the set's included (onLock, onLockKey, pressTv), the head
  is yanked to the set if it wasn't on it (a 520 ms glance fix), the
  music stays pulled, the title and dock step aside (ec-tv-visit). The
  loose things exist only while the set lures (created with the room
  when `lure`), are put back if Nova can't go (held 8 s, then let go and
  the lure resumes), and go with the den. Hooks: __DEN_TV__().tug {s,
  lurch, shake, debris}, glassDist; __DEN_PULL_NOW__ starts the build-up;
  __DEN_TUG_SKIP__(ms). tests/e2e-tv-pull.mjs checks each beat. (Its
  first tug is measured against the view's distance from the glass at
  rest, read just before the build-up: CI's slow renderer logged its
  first frame 19 ms in, already lurching, and the 5% and 2.5% checks
  missed by a hair, run 39552534043; the lurch is looked for over 0-400
  ms at 3%, so a frame every 200 ms still sees it.)
  Seen from the coffee table (2026-11-15; user: "the camera must be
  situated to where the TV is seen. I was just doing some testing and
  encountered a situation where the TV was pulling in, but the camera
  was angled in such a way that the TV couldn't be seen, so the
  animation of papers being sucked into the TV and then the user
  subsequently being sucked into the TV didn't make any sense"). The
  build-up only turned the head to the set where the camera stood: from
  a view panned off into a corner, low, the sofa's back hid the set for
  most of it (2 of 11 looks found the glass drawn). Now startTugs, unless
  the camera's over watching the set (tvGoal), takes it back to the
  coffee table across it from the set (seatForPull: the heading that has
  the set straight ahead past the board, the board's own pitch and
  distance, out of the Room view; glided by the chassis's glideTo,
  SEAT_MS 1.4 s), the head turning to the set as it goes, and the build-
  up's clock waits till it's there and every visit (console, book,
  phone, set) has let go (SEAT_WAIT_MS 3 s at most): the papers fly away
  from you into the set, the drag and the rush go on from there. A head
  hold that's letting go counts as none. __DEN_TV__().tug.seating while
  it waits. tests/e2e-tv-pull.mjs: from the Room view, taken to the table
  first (189.7 -> 99.7 from the glass); from the corner, at the table at
  the first tug and the glass seen all through (16 of 16).
  Its last part, smoother (2026-10-22; user: "The last part of the
  pull into the TV still happens too abruptly. I'm not sure what's going
  on there. We need to figure out how to make that a bit smoother.
  Maybe the voice, the shout at the end, at least that needs to have
  some preverb on it."). Recorded first (scratchpad pull/cast.mjs and
  run.sh: a phone page over http, the composited frames with the page's
  own time stamped on them, the camera's distance from the glass and the
  den's output level each frame; sheet.py): the rush started from a
  standstill (the drag's lurch frozen as tvW took over with k^3), a
  second all but still, then a lunge in its last 0.2 s (to 200 units a
  second); Nova's transition opens on black, so the picture was cut to
  black at once; the shout jumped in 25 dB at once; and the den's audio
  context was closed with the den, 0.38 s after the glass, cutting his
  echo dead at -23 dB. Now (den-fx.js, den-tug.js, den-audio.js): the
  rush goes on from the drag at its own speed (tug.v, measured in
  tugCamera) gathering pace evenly to PULL_NEAR 5 at the glass (pullDist:
  tugCamera sets the distance, tvW only turns the view square on,
  smoothstep), 44 to 81 units a second, no stop, no lunge; PULL_RUSH 1.5
  s, PULL_ENTER 1.7 (was 1.15, 1.35); the dark closes in round the set
  from PULL_DARK 1.0 s (den-pull-dark, z 9990, a radial dark from past
  the corners to nothing, the middle dimming too) to all black at the
  glass, so the turn-on opens out of it; his shout comes with the hall's
  preverb (el-cabeza-hall-pre.mp3, 1.7 s of its own room run backwards),
  cued from the drag 1.9 s ahead (cueShout, both from one cue as the
  hall's are; SHOUT_TIMES from den-hall.js) so it lands 0.18 s into the
  rush (from disk, no recordings: none); the set's breath (tvHaunt
  "pull", secs) reaches the glass at 1.7 s; and the den's audio rings on
  after the den's gone (den-audio.js ringOut / dispose: the den's own
  sound faded over 0.25 s, the ear left till the echo's out, then the
  context closed). Measured: the swell from -39 dB 1.7 s ahead up into
  the shout at -14, the echo at -33 dB after the den's gone, silent
  before the context closes (4.2 s). tests/e2e-tv-pull.mjs: speeds (drag
  43, rush 47, 58, 68 a second), the dark (none before 0.95 s, all black
  when Nova's transition comes), the dark layer gone after; over http
  the preverb cued 1.900 s ahead from the drag, the shout due just into
  the rush, the den's context closed after his echo's end.
  The user, after: "The pull feels much smoother now." (2026-10-22).
  Where its streaks meet (2026-10-23; user: "The white lines that
  radiate outward as you're getting pulled into the TV, I'm not sure if
  those are supposed to indicate, I mean, what are those pointing to?
  Because I'm not sure, it's like kind of off screen. Is it supposed to
  be the screen itself, like showing those lines, like focusing there?
  What's up with those lines? Because something seems off there."). They
  are light pouring into the set's glass and were meant to meet on it.
  But the point was taken in placeCamera before the camera was placed
  for the frame: the chassis's lookAt had left the camera's matrices at
  the board camera's position with the last frame's turn. So the lines
  met where the set stood from over the table: on a 450 x 1000 phone at
  x 479, past the right edge, the glass at 217, still 120 px off it at
  the glass (on 1100 x 800 about 250 px right of the glass; 412 x 915,
  x 438 against 163); the dark closing in round that point too. Its aim was also
  den.tv.focus.target (the framing point, 3 left of the screen's middle),
  and the stretch's origin was read off the stretched box (origin = the
  point x the last frame's scale, 32% low by the end). Now pullFrame
  does the rush and the lens only, and pullDraw (in cameraOverride,
  after tugCamera) takes the glass's middle (dive.x, dive.y on
  focus.front) through the placed camera, as a fraction of the picture.
  pullStretch stretches about that, measured on the unstretched box (its
  box less the last frame's stretch), so the glass stays put and the
  streaks and the dark meet on it: 1-4 px from its middle all the way in
  on the phone and on 1100 x 800 (scratchpad pull-lines/probe.mjs, with
  the glass outlined over the frames). tests/e2e-tv-pull.mjs (aimLog,
  aimCheck): the streaks meet inside the glass's box, within 15% of its
  size from its middle, through the rush, in the 1100 x 800 pass and the
  412 x 915 phone pass (on the old code both fail, 1.86 and 1.83 of the
  glass's size off; on the fix 0.01).
  The test's frame log runs until the den's hooks go, and they go after
  the den: Nova swaps it out 380 ms into its transition (apps/unified.jsx
  beginTransition), React takes the den's page away before its clean-up
  runs, so a frame in between can find the den's canvas off the page and
  Futuris's the first canvas (CI shard 1 on 478671f, 2176 ms in: no
  stretch, the glass's box 0 x 0). The log reads the den's own canvas
  (__DEN_THREE__) and whether it's on the page (`shown`); "the picture
  drawn out" takes the last frame after 1 s with it shown.

- **The 3D piece out of the look round** (2026-10-29; user, a phone
  screenshot of Rings open over the den's coffee table: "Clicking the 3D
  floating menu piece opened the menu when I was first in the den, and
  the looking around confused cinematic was happening that probably
  shouldn't open anything. In fact, that the 3D button should be
  probably minimized at that point, I'm thinking."). The lure's lock
  (den-fx.js onLock) swallowed the starts of presses but not their
  lifts, and the dock's piece opens on a lift (handleDockPiecePointerUp,
  no press of its own needed), so a tap on it as the den looked round
  opened Rings. Now every press the lock swallows takes the rest of it
  with it, each finger's (swallowRest: a Set of pointer ids; the 700 ms
  tail for the mouse and touch events a browser makes of it ends at a
  new press once the hold's let go). And while the lock holds (the look
  round, the hold on the set after the blast, the tugs, the pull) the
  piece is minimized into its corner, as in play ("minimized" is the
  user's word for the corner badge), and deaf: the chassis's dockAside
  (helpers.dockAside from the den; dockPieceIsCorner for the "piece"
  view, pointer-events none, no bounce or menu, no after-game call
  meanwhile); through a visit to the set begun from it too; back in its
  place after (den-fx.js pieceAside, each frame). The look round waits
  while the dock's menu is out (sheets.up counts Rings, the lab's and
  the panel), and the blast's hold, the tugs and the pull put it away
  (sheets.close). Found on the way: the TV visit's step-aside made only
  the canvas deaf, but the piece's taps are its frame's
  ([data-dock-piece]), so the faded piece still took taps; standard.js
  makes the frame deaf too. The old build, tapped where the piece sat
  during the look round: the menu opened (e2e-tv-lure, which now checks
  the piece minimized and deaf, a tap where it was and on it in its
  corner opening nothing, the same through the hold and the visit, back
  in its place after, and on any visit its frame deaf;
  __DEN_OVER_TV__(x, y) keeps its taps off the set).
- **The check alert stops for the phone** (2026-10-21; user, a phone
  screenshot of the den after the trip, the CHECK / SHOW AGAIN chip
  circled: "showed up both, like right before I left to go get the pieces
  from the abandoned Big Gluts store, and then also when it came back, it
  was still there. If this happens during a game, before the phone
  rings, it needs to be stopped or turned off"). den-call.js sends
  `el-cabeza:check-quiet` as the phone starts ringing and again as it's
  answered; the chassis (checkQuiet) puts the alert standing then away
  for good, card and marks and chip (it's dismissed, and the chip isn't
  offered for that threat); another threat, or the next turn's, is news
  again; not while the turn's held (its card is the way on). Through the
  call and its "Free pieces?!" card the page is flagged html.ec-den-call,
  which hides any check card or chip (one could come up if the computer
  moved meanwhile); the trip hides its own as before. Tests:
  e2e-check-alert (the chip goes and nothing comes back for that threat;
  with the card up, the card goes and no chip; the threat gone and back,
  the card again).

- **The zoom-out glass is held off through the phone call** (2026-10-21;
  user: "Hitting the zoom out button when on the phone causes you to
  keep hanging on to the receiver, but you're floating up. It doesn't
  make sense. That button should be unable to be clicked during the phone
  sequence"). Why it floated: the held receiver is posed at the ear of
  the room's own camera (den-call.js earPose reads t.camera before the
  den's visit takes it over), so the Room view took it up over the room
  with you; seen from the phone, its cord ran up into the sky; let go of
  the phone, you were up there holding it. Now den-call.js holds the Room
  view off (`el-cabeza:room-view-lock`, { on, why, down }) from the first
  ring till the receiver's back on the cradle (stage done), or it gives up
  ringing, or the den goes. The chassis (roomLock) greys the corner glass
  (disabled; the den ghosts it at 0.32 as for the commercial, standard.js
  `button[...]:disabled`), the dock's Room view and the phone menu's row
  ("Not while you're on the phone" in their titles / detail), and
  roomView() does nothing. Going over to the phone (the slip) or picking
  it up while up in the Room view sends { down }: the camera comes back
  down to the board (recenterView), so the receiver lifts to you there,
  never over the room. Test hook: window.__EC_TEST_DEN_CALL__ before the
  page loads makes the den's first mount the special-order homecoming
  (the call to come) without the story's way there. Tests:
  e2e-den-phone (the glass and dock dead from the first ring; on the
  phone a click on it leaves the camera in the room, the receiver where
  it was; a tap away, the board with the receiver at your ear; hung up,
  the glass works; Room view first, then the slip or a pick-up: down to
  the board; the phone bar's menu row greyed, saying why). (The tap away
  mid-call no longer leaves the phone: next note.)
- **No full-screen switch on the phone** (2026-10-30; user: "When on the
  phone in your den, you should not be able to click the unmaximize
  button. That should be grayed out. In fact, just remove it during that
  scene."). While the call is on (html.ec-den-call: picked up till the
  "Free pieces?! Nice!" card goes, den-call.js onCall), the chassis's
  cut-scene stylesheet takes away the corner's full-screen button
  ([data-fullscreen-toggle]) and the control bar menu's Full screen row
  (shell-menu-fullscreen), display none; and toggleFullscreen does
  nothing then, so its hidden ways in (two-finger double tap, double
  right-click) can't take the page out of full screen mid-call either.
  Back after the call. tests/e2e-den-phone.mjs: before the call the
  button's there and a double right-click asks (counted, refused: the
  game's first tap may have taken the page full screen already, so a
  toggle may be an exit); on the line, no button and the same double
  right-click asks nothing; the bar menu's row gone on the line; the
  button back after. The old build failed both on-the-line checks.
- **On the line, the camera stays with the phone** (2026-10-23; user, a
  phone screenshot mid-call, "YOU: Okay. I'll be there." under the board
  with the Opa's card up: "During the phone call, I'm not sure where I
  touched, but I was able to get back to the table in the conversation
  pit. That probably shouldn't happen."). Why: den-fx.js onPhoneDown took
  any tap on the room away from the phone as "back to the board"
  (phoneVisit(false)), ringing or on the line, and Escape the same; back
  at the table, the next tap picked a piece. Now, on the line (den-call
  onLine(): stage "call", picked up till the receiver's on the cradle), a
  tap on the room is swallowed (nothing picked, the view kept) and Escape
  doesn't leave; while it rings, a tap away or Escape still goes back
  (you needn't answer). Picked up from elsewhere (the Room view, say),
  answer() takes the camera over to the phone too (onGoToPhone), so the
  whole call is seen from there; hung up, it comes back to the board as
  before. The receiver is posed after the den places the camera (den-call
  pose(), called from den-fx cameraOverride, as the bell's direction now
  is too): at the ear of the camera you see through, so at the phone it
  comes up to you there, low and to the right (posed in tick, it had gone
  to the room camera's ear, ~77 units off, out of frame from the phone,
  its cord trailing across the room). (The swallowed presses are kept by
  pointer id, a Set, so a two-finger press is let go of whole;
  pointercancel clears them.) Tests:
  e2e-den-phone (on the line a click away and Escape: still at the
  phone, the receiver at your ear, no piece card; hung up, back to the
  board; picked up from the Room view: down and over to the phone).
- **The receiver the right way up** (2026-10-27; user: "When the phone
  is picked up in the den, make sure that the cord is always on the
  bottom when it's picked up and brought to the ear. Right now it seems
  like it's when the phone receiver is being picked up, the cord is on
  the top, which would be upside down."). The handset (den-room.js) runs
  along its z, the cord and mouthpiece at +z; den-call.js earPose had
  that end up at the ear (+0.83 of straight up, measured over every
  camera angle), and the plain slerp from the cradle swung it over the
  top on the way. Now the ear pose has a half turn about the handset's
  own up (mouthpiece low, the caps' open faces still to your head), and
  the lift and the hang-up go by liftTurn: the earpiece end rising
  steadily from level to its height at your ear, its heading turned the
  short way, its roll about its length eased in, so the cord's end is
  never above the middle (scratch check over 720 camera angles: highest
  0.00 on the way, -0.42 at worst at the ear). Test: e2e-den-phone samples
  the cord end every frame from the tap till it's back on the cradle (245
  frames: highest 0, -0.87 at the ear).
- **New Game with the hall on its way goes straight on** (2026-10-27;
  user: "I'm currently in the den, waiting to be dragged into the
  hallway. While playing, I got the first alert of a problem in the
  hallway. But then, after that first alert, I finished the game, I
  lost, and then I hit new game. It set the board back up again, but the
  3D floating piece is there, and there's no way to start the game. It
  should, the 3D floating piece, when you hit new game in this instance,
  the 3D floating piece should immediately minimize and the game should
  be active. I selected retain the settings too, so there's an issue
  here. Look into it."). New Game (Retain too) went back to the setup,
  the dock piece big in the middle, waiting on Begin; the den's
  game had begun by the bulb (the settle-in), so there was no Begin to
  remember. (Replayed here, order form game, first alert, kept playing,
  lost, Retain, with and without the bulb's focus: a tap on the piece
  did open the panel and its Begin Game.) Now (chassis beginNextRef,
  06-dock-piece-preview.md): Retain Current Game Settings, in every
  world, and any New Game where the world's ambient says
  `newGameBegins()` (den-fx: the hall armed or settling, i.e. on its
  way) begin the next game a frame after its board's set up, as Begin
  would; the dock piece stays in its corner and the title small; the
  hall's count carries on. Tests: e2e-hall-after-game (scenario 2's New
  Game now begins at once; scenario 3, the user's: from the order form,
  the first alert, kept playing, the game over, New Game, Retain: under
  way with no Begin, the dock piece in its corner every frame, the
  title small, the hall waiting and counting a turn in it).
- **The title's hold, a press only** (2026-10-23; user, with a desktop
  screenshot of the den after the commercial, the special-order note up
  and CONNECT over it: "Right after the TV commercial plays, I was brought
  back to the conversation pit table correctly, with the blue ring being
  correct, etc. However, when I hovered the mouse over the masthead it
  triggered the old bridge to Futuris. The order form prompt had opened,
  but the CONNECT button also opened, so basically couldn't click on
  anything."). The hold zone over the title (apps/unifiedTransition.jsx
  MastheadHoldZone, in the den once the Singularity's been visited) began
  on the mouse entering it, so a mouse resting on the title for 4 s
  brought CONNECT up; the note's lock (tienda-overlay.js) stops every
  press but its own at the window, so neither CONNECT nor the note could
  be pressed, nor Escape. Now only a press begins it (the mouse's main
  button or a finger); hovering does nothing, and while the note holds
  the screen a press is stopped before it reaches the zone. (A quick click
  on the title now always passes through to the title, where after a
  rest over it it hadn't.) Tests: e2e-story (the note up: resting on the
  title, then a press held, no CONNECT), e2e-original (resting brings no
  CONNECT; a press held still does).
  Then CI's e2e-original (af606c8, shard 6): the press held 4.4 s brought
  no CONNECT. The hold completed only when its 4 s timer ran, and a busy
  page runs it late: on a loaded machine (three of four cores busy, here)
  0.8 s late, the release handled first, the hold cancelled (2 runs of 2);
  the mouse's arrival had started it a beat before the press, which had
  hidden the race. Now the hold is timed by the press's and the
  release's own event times (MastheadHoldZone stamp(): event.timeStamp,
  on performance.now()'s clock): let go after 4 s, it's held, timer or
  not, as a slow Chromebook needs too.
- **The still up as the set comes on** (2026-10-28; user: "The still of
  the commercial needs to show up on the TV screen 2 seconds earlier, and
  it can just be a frozen frame until it actually starts to play."). Back
  from the Singularity the first time, the set used to switch itself on
  into 2 s of snow (WAKE_TO_AD, gone), the commercial's first frame then
  locking in out of the snow and holding 4.2 s before it played. Now the
  dot opens straight onto that first frame (den-tv.js showCommercial
  `warm`: the raster opening over TV_TIMES.raster onto the picture, not
  onto snow) and it holds there, frozen, until it plays when it always
  has, 6.2 s after the set came on (den-fx.js PUSH_AFTER + HOUSE_HOLD);
  the push in and "Wait… is that my house?" where they were (PUSH_AFTER,
  2 s after the set came on, the thought HOUSE_AT after that). A picture
  slow to come still holds at least HOUSE_HOLD once it's there
  (showCommercial `hold`); none by AD_WAIT_MS, it plays on in the snow as
  before. Found on the way: the held frame had never been on the glass.
  three's VideoTexture (r128) uploads only when the video presents a new
  frame (requestVideoFrameCallback), and a video paused on its first frame
  presents none, so the hold was dark glass and the picture came only as
  it played (docs/memory/10-solved-bugs.md). den-commercial.js now puts
  the held frame up itself. Test: tests/e2e-den-spot.mjs (the first frame
  within 700 ms of the set coming on, frozen to the start, the glass read
  back with gl.readPixels all through the hold: bright and varied, mean
  84-100 and spread 67-86 where before the fix it was about 50 and 9-24;
  the start 5.7-7 s after the set came on).
- **"...everything!": the arms up, then out** (2026-10-28; user: "And
  during the, I guess, the epiphany, I forget what that section is
  called, when the figure is saying that they realize the light, answer
  lock, universe, and everything. When it says everything, their arms
  should go up, like, kind of like in front of them, but then like their
  arms are pivoted forward, and then their elbow, their forearms snap out
  forward from their elbows, not snap out, but you know what I mean.").
  The ending's fourth line ("The meaning of life, the universe.....
  everything!…", den-ending.js REVELATION, EVERY_LINE): as "everything"
  comes (its own time in the line, from the line's own reveal: afterDots,
  the first word after the run of dots, so "¡todo!" and "và mọi thứ"
  follow too; 1.2 s in, in English) the arms come up in front in a V, the
  elbows bent about 45°, the hands over the head, palms in (450 ms); a
  beat; then the upper arms pivot forward as the forearms swing out from
  the elbows (500 ms, eased in and landing softly: brisk, not a snap)
  till both reach out ahead, a little up and apart, palms up, the chest
  opening and the head lifting. Held through the line, back to the
  floating pose as it goes (before "…it's not 42!"). everything() in
  den-ending.js, blended after pose() like admit(). The V is wide so both
  arms read from the scene's camera, behind and to one side (narrower,
  the far arm hid behind the body). reveal() split into phrases() (the
  words and their times) and the HTML: the same times for all 24 lines in
  three languages. Test: tests/e2e-ending.mjs (state() everyAt, every,
  everyOut, armsFwd, elbows; every frame sampled in the page from before
  the word: up and bent first, then out and straight).
- **The captions between scenes, bold** (2026-10-31; user: "The font used
  in the interstitials during the story, like Home Again Confused, all
  those, it's hard to read. Maybe make it bold or something, or make it,
  we need to see about some other choices for fonts, because it's kind of
  difficult to read."). The StoryCut captions (apps/novaStory.jsx
  .ns-caption, .ns-sub; "EC Caption", Bodoni Moda from themes/faces.js)
  were weight 500, and at 24 to 44 px the browser picked Bodoni's display
  cut (its opsz axis, 6 to 96, follows the size): hairlines so thin on
  black that the H lost its stems ("IIome"). Now 700 and the text cut
  (font-variation-settings 'opsz' 11), the second line italic 500 in the
  same cut. Shown to the user beside seven other faces on a page (an
  Artifact, "Story Caption Faces": Libre Baskerville, Fraunces soft,
  Young Serif, Courier Prime, Libre Franklin, Bitter, Caprasimo), waiting
  on a pick; whichever is picked ships as a file beside the page, like
  the Bodoni (faces.js), never a stand-in while it loads.
- **The captions in Fraunces, soft** (2026-11-01; user: "go with option
  C, Fraunces soft, for the captions"). Option C of the page above, as it
  showed it: the line Fraunces 600 at optical size 40, the second line
  italic 400 at optical size 14, both SOFT 100 (Google's WONK default).
  The files are Google's own (the same request as the page's), cut at
  those two settings by tools/caption_face.py (fontTools instancer): four
  files, upright and italic, latin and Vietnamese (Google's split, each
  given its unicode-range in themes/faces.js), 55 KB together against
  344 KB variable and the Bodoni pair's 100 KB. Drawn beside the variable
  font in Chromium (en, es, vi, 44 and 24 px) they differ in a few edge
  pixels (rounding), the Vietnamese one not at all; the Vietnamese
  letters are its own now (Bodoni's file had none: the vi captions' ở, đ,
  ầ came from a stand-in). apps/novaStory.jsx: .ns-caption 600, .ns-sub
  italic 400, both 'EC Caption', Georgia, serif; no
  font-variation-settings (the files are fixed: another weight means a new
  cut). build.js FACE_FILES: el-cabeza-face-fraunces[-italic][-vietnamese]
  .woff2; the Bodoni caption files gone from assets/fonts (its OFL moved
  to tools/fonts, beside the splash tools' Bodoni italic); OFL-Fraunces.txt
  added. Test: e2e-story (all four files loaded before the caption comes
  up, the line at 600; every caption and second line in apps/unified.jsx,
  in English, Spanish and Vietnamese through chassis/i18n.js tr, in the
  face's own letters: each letter as wide with a monospace stand-in named
  after the face as with a serif one).
- **"El Cabeza" never split across lines at the end** (2026-10-31; user:
  "On the scroll at the very end, it says no matter where you are, El
  Cabeza will always be with you. El needs to be on the next line next to
  Cabeza."). den-ending.js oneName(): a no-break space between "El" and
  "Cabeza", put in after the translation (tr), so every language keeps
  it; in the crawl, and in the revelation's lines (phrases() keeps "El
  Cabeza" one word, its own span: GAP, any space but the no-break one).
  Test: e2e-ending (the crawl's "El Cabeza" one line box; lines 7 and 8
  each have it as one unit).
- **The TV's glowing pieces, smooth** (2026-10-31; user: "The glowing
  pieces that come out of the television, they need to not be segmented.
  They need to have smooth body."). The lure's phantoms (den-tv.js
  makePhantom) were wireframe outlines of each cube; now one solid body
  per piece (phantomBody: only the outer faces of its cubes, the shared
  inner ones dropped, vertices merged), drawn with a fresnel glow
  (PHANTOM_VS/FS: brighter at the rim, additive, no depth write), opacity
  through its uOpacity uniform.
- **The game's own things away through every story scene** (2026-11-08;
  user, a phone screenshot of the den's board with Undo move under it:
  "undo move button is not disappearing when you get diverted, your
  attention gets diverted toward the hallway. There are other situations
  where some of the new menus are not disappearing during the first time
  playthrough when they need to."). The scenes' lists of what steps aside
  (the chassis's, the hall's own) were written before Undo move and End
  turn (the turn buttons) existed, so those stayed up: through the hall's
  flare as the camera turns to the doorway, its choice and the walk in, a
  visit to the set (the book, the phone), the phone call and its "Free
  pieces?!", the trip's see-through start and end. Nor were the hold's
  ring and note, the end-turn question, the tour or the phone's bar in
  them. And three moments weren't scenes at all, everything left up and
  doing nothing: the den's look round as the set acts up (the stereo, the
  hall door, over the set, "Huh? What's going on?"), with its hold on the
  set after the blast, the tugs and the pull (den-fx.js lureLock); home
  from the trip, its card's 3.8 s hold; and the bulb to settle in by.
  Now one list in the chassis, `PLAY_UI` (the points, the turn buttons,
  the end-turn question, the hold's ring and note, the piece card, Why
  not and its pointer, the unused-points note, the check alert and its
  chip, the corner piece's call, the rules card, the tour's card and
  marks, the phone's bar and its hint), hidden (opacity 0, no taps)
  through every one of `STORY_SCENES`: html.ec-tv-visit, ec-hall-scene,
  ec-den-lock (new: lureLock toggles it), ec-home-card (new: homeCard,
  off as it's put away, ec-settle following at once), ec-settle,
  ec-order-paper, ec-commercial, ec-summon, and the trip, the ending and
  the clerk's layers (body:has). The CSS is made from the two lists
  (PLAY_UI_ASIDE). Through the look round the corner's buttons go too
  (standard.js: Room view, the bulb, the theme's action, How to play, the
  now-playing chip), as for the hall, all but the full-screen switch,
  the one thing besides the set the lock lets through; the dock's piece
  stays minimized (2026-10-29). While the phone only rings the game goes
  on, so they stay; the bar's menu (outside the bar) stays through the
  call (e2e-den-phone reads its rows). Probed scene by scene (a game with
  a move made, every fixed thing on the screen listed): before, the turn
  buttons were up through all of the above and the look round left
  everything; after, nothing of the game's in any of them, all back
  after. Test: tests/e2e-scene-aside.mjs (a phone: a visit to the set,
  home again and the bulb, the hall flaring, its choice, keep playing,
  the walk; a computer: the look round; a phone with the bar: the call).

## The hall's bubble at any size of words (2026-11-23)

The user's photo of the hall's second flare in the app (the phone's large
font): "Oh, for the love of…" broke before "of…", which sat alone under
it, the bubble's tail on the choice's card. themes/den-hall.js: the bubble
its words' width, in balanced lines, its room 24ch (which grows with the
words, as em doesn't); kept clear of the choice under it (the card made
unseen a moment and measured as the bubble comes up, so it doesn't move
when the card does); on a screen too short for both, as high as fits.

## The call's hang-up, and the bubbles a size smaller (2026-11-23)

- The receiver set down (user: "When the Phone is hung up in the den
  after talking to big gluts. It makes a beep like a modern phone turning
  off. That should be removed. It should just be the sound of a hand
  receiver being set down on a phone set"). den-call.js clunk(down): the
  handset's near end knocking onto its prong, the far end a beat after
  (75 ms), the hook switch under it and the set's body: noise through
  broad filters, no tone. The pair of sines (1070 and 1290 Hz) that stood
  for the bells' tinkle is gone: half a second of them rang like a phone
  switching off.
- The hall's bubble and the trip's thoughts a size smaller (user: "This
  text here is oh for the love of should be dropped down one size, and
  all other similar thought bubbles or speech bubbles accordingly"): the
  Patrick Hand bubbles, 30 px at most (from 36), clamp(20px, 5.4vw, 30px)
  (den-hall.js .den-hall-say, with its 6.3vh; den-trip.js .say). The
  thoughts on the story's cards (den-cards.js: the den's "Finally…", the
  store's lights) are cards, not bubbles, and kept their size.


## The phone's scene without the corner's two buttons (2026-11-28)

User, a screenshot of the den's call ("BIG GLUTTS, ON THE LINE") with the
zoom-out glass and the light bulb circled: "The buttons circled in red
should just simply be removed from this phone scene as they cannot be used
anyway." (On the line a tap on the room does nothing; the glass was
greyed and disabled from the first ring.) At the phone, from the slip or
picked up from anywhere, till the receiver's down and the view's back at
the board, the page is flagged (html.ec-den-phone, themes/den-fx.js
phoneVisit, cleared on dispose too) and both buttons are out of sight
(chassis/ElCabeza3D.jsx's style beside the points). The glass, from the
first ring (roomLock), is out of sight rather than greyed, still disabled
with its title saying why. Both are back as the view comes back.
tests/e2e-den-phone.mjs (from the first ring the glass out of sight; at
the phone and on the call both gone; hung up, both back).

## The realities' pictures: El Cabeza across every card (2026-12-01)

Each card in Other realities (themes/realities.js WORLDS, and the den's
television after the story) is a picture of its world's page with the
page's own EL CABEZA masthead at the top. The store's was a page of Big
Glutts' flyer with the store's name where the masthead is (user, of it:
"Big Glutts should be replaced with El Cabeza, like all other cards on
the other realities page. The circled portion shown here, along with it's
subtext / tagline can be fit into the image, as well, but having El
Cabeza as the card masthead should be kept consistent in the other
realities page."). tools/channel_shots.mjs bigGlutts now lays the store's
picture across the whole card, puts El Cabeza at its top on the store's
own masthead sign (Bodoni Moda on the cream card with its double rule,
themes/tienda.js .ec-title), and sets a corner of the flyer into the
picture's foot: the four earth-tone stripes, Big Glutts, "Your savings
headquarters", and the red FREE DEMO! sticker on it. The card's name
under the picture stays Big Glutts, the world's name.
Remade with `node tools/channel_shots.mjs store`, then made 512 x 384
(tools/channel_shots.py; where Pillow won't load, ffmpeg does the same:
`ffmpeg -i store.png -vf scale=512:384:flags=lanczos -q:v 3 store.jpg`).
