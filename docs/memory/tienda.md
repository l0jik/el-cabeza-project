## Tienda (built): a 1975 department store round the board

User brief: re-theme the whole game as suburban America, 1974-75 (a
discount department store, earth tones, fluorescent light, Muzak, a
faintly liminal quiet but never horror; no disco, no parody; CRT only on
real screens), and make it right on every phone, tablet, laptop and
desktop. Built as its own theme and page (dist/el-cabeza-tienda.html);
Nova and the other themes are untouched. The user's two posters are the
box art and an ad standee (assets/tienda/*.jpg).

- **Files.** themes/tienda.js (palette PERIOD/COLORS, board and
  lacquered wood pieces with procedural grain that follows a roll
  (grainTurns), gold move frames, the whole UI restyled as printed paper
  via styleSheet), tienda-store.js (the store: baked vertex-colour
  lighting on unlit materials, geometry merged by material, instanced
  troffers/goods; the display table sized to the board), tienda-fx.js
  (attaches store+table to boardGroup so turning the board is walking
  round the table; fog; the frame-rate governor; the flickering tube),
  tienda-textures.js (every sign, box, card and floor painted on
  canvases), tienda-overlay.js (the box lid on load, the catalog ORDER
  FORM = custom rules), tienda-audio.js, tienda-quality.js,
  themes/rules-selections.js + engine/anomaly.js (the custom-rules model
  shared with Lluvia).
- **Chassis hooks added for it.** `theme.viewPitch` (camera pitch; the
  store must show behind the table), `theme.rulesColors` (overrides for
  the rules sheet's text: Tienda's harvest gold is too light on cream),
  `movelog-sheet` / `victory-placard` test ids. On narrow phones the
  pre-game dock piece narrows (`min(260px, 100vw - 184px)`) so it no
  longer covers How to play (was untappable at 390px wide, all themes).
- **Device fit.** tienda-quality.js picks low/mid/high once (coarse
  pointer, cores, memory, GPU name, texture limit; software renderers
  like SwiftShader/llvmpipe are low; `?quality=` forces one). The tier
  sets the pixel-ratio cap, shadow and texture sizes, clearcoat, store
  detail and the TV wall. The governor in tienda-fx.js lowers the pixel
  ratio when frames run slow and raises it within the cap when they
  don't. Page is edge to edge (viewport-fit=cover) with safe-area
  margins. Built minified.
- **Sound.** Store ambience (ballast hum, air, far-off carts, register,
  PA chime and a voice you can't make out), wood/brass/paper SFX, and
  the ceiling-speaker music. The music alternates between:
  (1) **the tape**, the user's upload "Mall Music Muzak - Mall of 1974 -
  03 Third Floor Spending Spree" (Internet Archive item
  MallMusicMuzakMallOf1974), converted to mono 22 kHz 40 kbps MP3
  (assets/tienda/muzak-1974.mp3). The user asked for "that backrooms
  sound": it plays at 0.94 speed (a semitone flat) with tape wow,
  lowpassed at 3.1 kHz, through the speaker chain with an extra send to
  the long hall reverb. It's a file BESIDE the page
  (dist/el-cabeza-tienda-muzak.mp3, copied by build.js `files`), not
  inlined: inlining doubled the page to 2.2 MB. Prefetched 2.5 s after
  load (not on save-data), decoded at the first store start; picks up
  where it stopped after a game. Opened as a lone file (file://) the
  fetch fails and only the arrangements play.
  (2) **written arrangements**, composed live (compose(): 4 tunes, 7
  keys). A wide chord with no voicing in range used to return null and
  throw about one start in seven (silencing the music); fixed, and
  tests/tienda-music.smoke.mjs now covers every key × 60 seeds.
  Test flags: `__TIENDA_MUSIC_ONLY__ = "tape" | "arrangements" | "none"`,
  `__TIENDA_AUDIO__()` (with `__EC_TEST_HOOKS__`). Levels were matched by
  recording the master output: tape -25 dB, arrangements -24.7 dB,
  ambience alone -39.5 dB.
- **Tests.** tests/e2e-tienda.mjs serves dist/ over HTTP (like Pages):
  ten screens 320×568 to 1920×1080 (lid fits and opens, store and tier,
  sound starts on the tap, masthead on screen, How to play reachable, no
  sideways scroll), the order form and a custom 12×12 game on a phone and
  a laptop, a game to a win (points tag, placard, register-tape Move Log,
  tape stops in place, New Game keeps one store), and the page alone
  without its tape. The software renderer here is slow: clicks can take
  20 s, so the test gives actions 30 s. Audio clicks heard in headless
  recordings are the sandbox starving the audio thread while it renders
  the store on the CPU (they fall on 128-sample block edges and vanish
  with a tiny window), not the code.
- **Rules leaflet = a 1975 newspaper circular (user request: "printed on a
  newspaper advertisement flyer from that era. Creases, micro tears").**
  All CSS in tienda.js styleSheet over the chassis's info-overlay card,
  plus `ensureNewsprint()` (tienda-textures.js: a seamless canvas tile of
  groundwood newsprint: yellowed grey-cream, cloudy formation, fibres,
  dark shives) as `--tienda-newsprint`. Grounded in how the paper aged
  (lignin left in groundwood oxidises: yellow, edges browner and brittle)
  and how circulars were printed (soft black + one spot red, screened
  halftone tints, plates slightly off register). Details: browned edges
  (inset shadows) and two foxing blotches; a letter fold (creases at a
  third and two thirds, one valley one ridge) then in half, drawn by
  `::after` over the text (ink lighter on the ridges) with worn spots
  where folds cross; a torn outline from `tornEdge()` = clip-path
  polygon in `calc(% + px)` so damage is the same size on any screen:
  flaked edges, tears where each fold meets the edge, a chipped corner;
  the back page's ad mirrored and faint in `::before` (show-through); a
  red masthead band with reversed-out type and a halftone fade (three
  rows of shrinking dots); the name in heavy Franklin with an off-register
  red drop; an Oxford rule; red bold side heads (`rulesColors`). No outer
  shadow (clip-path would cut it); the dimmed store separates it.
- **Smoke test and opening screens.** tests/e2e-smoke.mjs now passes
  through a theme's own opening first (Lluvia: Straight to the board;
  Tienda: Open the box). Lluvia's smoke had failed since the descent
  opening landed (04ca297): its dock click hit DESCEND.
- **Tape on file://.** The page doesn't try to fetch the tape when opened
  straight from disk (the browser refuses and logs an error); it plays
  the arrangements.
- **Custom board size in the order form (user: "customize the board size,
  not just three presets").** The rules model (themes/rules-selections.js,
  shared with Lluvia) now holds `rows` and `cols` (6–20 each, `clampDim`),
  not one `size`; Lluvia's square buttons set both. Tienda's Board section:
  a live diagram (squares to scale, home rows shaded), Width (squares
  across a home row) and Length steppers, and square quick picks
  8/10/12/16/20 (`tienda-size-N`). Summary reads width × length.
  - **Fit.** Each side starts in its two home rows, so the width limits
    the order. `packHomeBand(roster, cols)` (engine/anomaly.js) is an exact
    backtracking packer (largest first, identical pieces in order, area
    cut-off; instant). The form uses `piecesFit`/`minColsFor`: if the
    pieces won't fit it says so, disables Place order, and offers "Make
    it N wide". generateAnomalySetup also packs deterministically before
    its old fallback: the random placer alone used to swap some tight
    orders for the classic five (e.g. 2 Opas, 2 Rayos, an Arco, a Flaco,
    a Turrito and the Cabeza, 10 wide: 3 times in 10). Test:
    tests/rules-selections.smoke.mjs.
  - **Board texture on resize (a bug the presets already had).** Tienda
    paints its squares into the board texture, and the chassis resize
    rebuilt the plate but reused the material, so an 8×8/12×12/custom
    board showed 10×10 squares stretched. New opt-in chassis hook
    `theme.boardTextureFollowsSize`: resizeBoardPlate repaints the texture
    and rebuilds the slab materials (disposing the old maps it no longer
    uses). Other themes draw squares as a grid (already rebuilt), so they
    don't opt in. e2e-tienda checks plate and paint proportions match.
    (Not all of them: Cromo engraves its grid into the texture and Lluvia
    paints its road lines there, Futuris its goal rows, and those three
    showed a second grid, stretched from 10 x 10, until they opted in on
    2026-12-11; see 03b-board-dimensions.md.)
- **Sample the wares: 3-D wood pieces in the order form (user request,
  like Futuris's MATTER viewer).** themes/tienda-showcase.js, on the pattern
  of piece-showcase.js (POSES now exported from there): catalog-photo
  stills of each piece in walnut (one short-lived WebGL context for all),
  a "3-D" tag; tapping one (`tienda-view-KEY`) raises the live model out
  of the photo (`tienda-piece-viewer`), turning slowly, drag to turn,
  Walnut / Olive ash buttons, catalog number, price and note; tap outside
  or Escape puts it back into the photo (whose spot shows dashed while
  it's out). The wood is the board's own: `woodMaterial` (now exported
  from tienda.js), the store's light strengths (`lights`) and the
  chassis's renderer settings (ACES, 1.15), so walnut matches the table
  (brighter studio lights had made it orange). Test hook
  `window.__TIENDA_PIECE_VIEWER__` (yaw, wood).

- **The opening's slow pan (2026-10-20; user: "When tienda opens on
  first / new game the store should be slowly panning from left to right
  120°", a soft bounce at each end, stopped by the player's hand, back to
  panning "after about 10 seconds").** tienda-fx.js PAN_*: the camera, at
  the opening framing, goes round the table 60° either side of
  OPENING_VIEW, rightward first, about 40 s for the 120°; past an end a
  soft spring turns it back. It turns through the lid. A press on the
  scene, a drag, a pinch, the wheel, a view button or anything open over
  the store stops it; ten seconds after the last, it glides back onto
  its arc and goes on (the card's glow still cues at 6 s). Before the
  first game only; with reduced motion too (2026-11-15, user: "Play the
  pan and rewind even with reduced motion"); not under the tests unless
  asked (__EC_TEST_PAN__). tests/e2e-store-pan.mjs.
- **The cart and the standee changed places (2026-10-20; user: "In
  Tienda / store theme, swap the locations of the silver shopping cart
  and the El Cabeza advertising standee").** tienda-store.js: the
  standee (its stand and its NOW IN STOCK card follow it) now stands at
  (36, 24), turned to face the table (atan2(-36, -24)), where the cart
  was; the cart is at (-34, -30), turned half round (π − 0.7) so it sits
  to the table as it did. From the opening framing the standee is at
  the back on the left; the cart is by the camera's right, so at the far
  right end of the opening pan (+60°) its basket is in the foreground at
  the bottom left (the standee stood there before). standeeAside (the
  fade when the camera's in it or close behind it) keys off the
  standee's own place, so it moved with it. Same in the store after the
  story (the housewares ad).
- **The Try it! card's glow without the line (2026-10-20; user: "The
  card glow on the table has ... a distinct line as it pans ... the glow
  is not correct", a phone screenshot circling the card's right side).**
  Two faults, found in close-ups round the card (the camera's target on
  a leaf, radius 16, every 20 degrees from -60 to 60):
  the haze, a sprite facing the camera from the tent's middle, cut
  through the near leaf, so the part of the card behind its plane was
  washed blue and the rest not, the line moving across the card as the
  view turned; and each rim was a solid, hard-edged leaf of light just
  inside the tent, seen as a flat blue fill through the open ends and a
  sharp sliver at the edges. tienda-store.js now: while it glows
  (setGlow, k > 0.002) the leaves, fronts and backs, go transparent
  (opacity 1, still writing depth) with renderOrder 4, the haze at 3
  before them, the rims and the pool at 5 after; so the haze is behind
  the card wherever the card is. The rim texture is worked out per pixel
  (256x206): brightest at the leaf's edge, falling away outside it, gone
  0.14 in from it (nothing inside), gone at its own edges and fading out
  toward the table. The haze fades out a little below its middle (the
  table cuts it at 0.53 of its half-height seen from level, lower from
  above). Looked at from -60 to 60 degrees close up, and through the pan
  on a desktop and a phone.
- **The order form's stamp, seen (2026-10-20; user: "it is frequently
  over dark areas where you simply cannot see the stamp. There has to be
  a way to make the stamp more visible and maybe have it stick just maybe
  half a second longer").** tienda-overlay.js .td-filled-stamp: no longer
  multiplied into the form (mix-blend-mode multiply, faded red, a 0.2
  paper wash, so over the piece photographs and the dark section bars it
  vanished); full red (#A33F33) on a slip of the form's paper (0.97),
  a soft paper margin and a drop shadow to lift it, larger (clamp(26px,
  7vw, 52px)), each line kept whole (nowrap; the box may use 94% of the
  form, not the half an absolutely placed box gets, so "Take to store"
  isn't broken over three lines on a phone). Up half a second longer:
  tdFormAway at 2.6 s (was 2.1), onPlace at 3.2 s (was 2.7; 1.4 s with
  reduced motion, was 0.9). Same for the store's "Order filled" and the
  special order's "Take to store".
- **"Crush opponent's Cabeza" (2026-10-20; user, a screenshot of the
  tour's card 2 of 8: "Red circle on top indicates that the word should
  be changed to "opponent's". The lower red circle shows where it should
  read, " Crush opponent's Cabeza"").** chassis/FirstGameTour.jsx ways:
  "2. Crush opponent's Cabeza with one of your blocks."; the board's tag
  (ElCabeza3D.jsx way-2): "2 · Crush opponent's Cabeza". The other
  lines keep the side's name ("to Walnut's back row", the crush card's
  own title "2. Crush Walnut's Cabeza."): only the circled two changed.

- **The PA's cards swipe away** (2026-10-20; user: "You should be able to
  swipe dismiss these after about 3 seconds"): tienda-shopping.js
  useSwipeAway, from 3 s up (SWIPE_AFTER_MS; __EC_TEST_PA_SWIPE_MS__):
  left, right or up, past 28% of the width or 28 px up or flicked, off it
  goes; sooner it gives 15% and springs back; a drag never taps (the
  mouse's click at the end swallowed). `translate` for the offset, the
  entrance's fill `backwards` (its held end frame had hidden the fade).
- **The walkthrough's words** (2026-10-20): the Cabeza "can step up to two
  squares a turn, in any direction, even diagonally" (user: "one square at
  a time" read as one a turn); "your opponent" after the welcome names
  Walnut once (user: "This should say your opponent ... not walnut");
  board labels "Opponent's ...". The welcome card keeps Walnut's name
  ("Your opponent, the computer, plays Walnut"; asked, the user: "This
  can be left as-is").
- **The opponent's first move, watched** (2026-10-20; user: "The camera
  should slowly pan in to watch the opponent's piece move"): the tour's
  foe step glides in (1.8 s) on the planned piece and its path, the move
  starting 2 s in, steps 0.9 s apart; then from-and-to framed under the
  "moved" card (ElCabeza3D.jsx frameTourBoxes, TOUR_FOE_*). The PA holds
  its words while the walkthrough's up (html.ec-tour-up).
- **Asked to leave three moves after the walkthrough** (2026-10-20; user:
  "The user will be encouraged to purchase the game and leave the store 3
  moves after they have started playing once the tutorial has been
  completed, because it seems like they're just kind of stuck in a low
  light situation with no game momentum"): tienda-shopping.js counts the
  player's own turns once the walkthrough's over (movesSinceTour, across
  the visit's games); in stock after the first, closing time (the lights
  down) after the second, Big Glutts' notice after the third ("The store
  is now closing."), each once the computer's answered and the card
  before it is down. The clock's timings stay for a player who doesn't
  play.
- **Just a minute, then back** (2026-10-20; user: "Yes, have.Just a
  minute bring it back after a few moves."): Big Glutts' notice put off
  (Just a minute or Escape) comes back three of the player's moves later
  (MOVES.again, PA.back), "The store is now closed.", and again after
  each Just a minute; with no moves it stays away.
- **Two fingers on the board card** (2026-10-20; user: "a good place to
  also mention the two-finger panning, up, down, left, right ... I want
  to be super concise"): card 7 of 8 now reads "Drag one finger to turn
  it all the way around, two to move it up, down or sideways. Pinch to
  zoom in or out." (a mouse: "right-drag to move it"; the chassis pans
  on a right-drag or Alt-drag). The board's label below stays "Drag to
  turn · pinch to zoom" (a third item won't fit a phone).
- **‹ Back on the walkthrough** (2026-10-20; user: "small back button on
  the tutorial if somebody goes forward and then they want to revisit a
  step earlier. Wanted to be subtle though, but still within theme"):
  from card 2, a quiet "‹ BACK" just left of Next (tienda.js: the red
  button's Franklin caps, muted ink, no box); on your first turn (8 of 8)
  it goes back to card 7 until a piece has moved. The crush close-up and
  the camera follow the step, so going back works as going on does.
- **The Room view button is a zoom-out glass** (2026-10-21; user, of six
  drawn: "Go with option 4, Zoom out"): the chassis's room-view-corner
  (every world with the Room view: the store and the den) draws a
  magnifier with a minus, not the house ("It kind of makes people think,
  go home"); title "Zoom out: up over the whole room". And card 4 (the
  crush) lost "Here it is, up close." (user: "It's unnecessary").
- **Card 6 in the user's words** (2026-10-21; user, with the turn
  card's first two sentences circled: "Each turn, select a piece to roll
  on its edge either once or twice. <i>Note</i>: the Opa (large cube)
  only rolls on its edge once due to its large size."): so it reads in
  the standard game (two actions for one piece), the Note on its own
  line with "Note" in italics where there's an Opa. Other setups (more
  actions, shared pieces) keep "Each turn you get N actions...".
- **Card 3 shows the Cabeza big first** (2026-10-21; user, a phone
  screenshot of "1. Get your Cabeza across.": "start it with an enlarged
  image of it and then have it zoom down back into where it belongs on
  the board to kind of really emphasize to them what it is that they're
  looking at"): as the card comes up, a copy of your Cabeza's own meshes
  (the crush card's way: the same materials, nothing compiled) grows in
  big in the middle of the room the card leaves (0.42 of its width, 0.36
  of its height, at most 260 px; a little over halfway from the camera to
  its square), tipped back 0.5 rad to show its rim and rocking slowly,
  "YOUR CABEZA" under it (the label follows it: tag at { intro }); held
  till 2.4 s, then down it comes over 1.15 s (eased both ways), shrinking
  and laying flat into its yellow ring, its shadow from 60% of the way,
  a little hop as it lands (0.3 s); the real one, hidden till then, takes
  over and only then is the arrow to the green row drawn. Each time the
  card comes up (Back too); not with reduced motion; Next mid-way puts it
  away (the real one shown). chassis tourCabIntro / tourCabRef /
  tourCabObjRef; hooks: __EC_TEST_TOUR__().cabIntro { phase in|hold|down|
  settle, px, x, y, realPx, realX, realY }, __EC_TEST_TOUR_CAB_SLOW__ to
  slow it for a look. Phone 163 px across against 30 on the board;
  desktop 229 against 56. tests/e2e-first-game-tour.mjs checks it.
- **The arrow to the back row slides along it** (2026-10-23; user, a
  phone screenshot of card 3 with the arrow circled in red: "Have the
  arrow of the arrowhead of this long green arrow kind of slide across
  the back to indicate that anywhere on the back row is valid. I mean,
  even though it's all highlighted green, having the arrow point at that
  one specific point might be a little bit misleading."): the arrow from
  your Cabeza (card 3 only, key "path"; card 2 had it too until the user: "do not put the green arrow that runs across, that points to the back row. That should only be on the following slide, 3 of 8. 2 of 8 is not necessary.") carries sweep { lo: 0, hi:
  BOARD_COLS - 1 }; TourMarks (FirstGameTour.jsx SWEEP, sweepCol) holds
  its head 0.7 s on the square straight up from the Cabeza (where it
  always pointed), then glides it to the row's farther end and on between
  the two ends, a full crossing 2.4 s (smoothstep) and 0.3 s at each end,
  the line swinging with it. It starts over each time the arrow's drawn
  anew (card 3 once the Cabeza's come down; Back); still with reduced
  motion. Any square of the back row wins (engine: candidate.row ===
  GOAL_ROW). The head's path carries data-head (tests).
  tests/e2e-first-game-tour.mjs (sweepLog, sweepFor) reads the tip every
  frame against __EC_TEST_SQUARE_POS__ (card 2: no arrow at all, its back row still lit, user: "Keep the green row on card 2"); card 3's held at first straight up from the Cabeza, then reaching
  both end squares and turning back twice in 7.2 s, on the row's line
  throughout; with reduced motion (desktop) stepping end to end on the
  same beat, no glide (2026-11-15: held still, it said one square).
- **No label over what it names** (2026-10-21; user, a phone screenshot
  of card 4 with OPPONENT'S CABEZA over the copied Cabeza: "Opponent's
  cabeza flag is obscuring the actual piece a little bit too much.
  Perhaps it needs to be moved down off it to the right a little bit"):
  the label is set to the piece's right, but on a phone it's too long
  for the room there, and the screen's edge pushed it back over the
  piece. TourMarks (chassis/FirstGameTour.jsx offOwn) now ends each
  round of its layout by moving a label that covers its own anchor to
  just below it (or above, with no room below; where it is with room for
  neither), where the edge let it be: so OPPONENT'S CABEZA sits under
  the piece and to its right, its arrow up to it. Every card's labels
  get the rule. A test build marks each label with data-anchor (what it
  names, on the screen); tests/e2e-first-game-tour.mjs checks no label
  covers its own on any card, and that this one's to the right.
- **The menu, after the first exchange** (2026-10-21; user, two phone
  screenshots, the in-game menu's foot icons circled and the corner piece
  circled: "An addendum to the tutorial should be about the UI or user
  interface. For example, the lower right hand corner has the 3D spinning
  piece. Maybe there should be a page or two in the tutorial explaining
  like what that's for, when it opens up, what the buttons inside of it
  do, that sort of thing"): the other side's card now ends "Before your
  next move, a quick look at your menu." with Next (was Got it), and three
  cards follow (FirstGameTour.jsx TOUR_MENU, banded "Your menu · N of 3"):
  1. "Your menu is in the corner." The piece ringed (its corner box less
     26 px all round: the box runs past the screen's edges, the piece in
     its middle) and labelled TAP TO OPEN YOUR MENU, calling as it does
     after a game (the chassis's dockCall, dockCallTour: lit, its light
     round it, a hop now and then). "The spinning piece at the lower right
     opens it: the menu you started this game from. Tap it now." / "Tap
     anywhere outside the menu to put it away again." / "When a game ends,
     the piece glows like this until you open it: your next game starts
     from there." Open it (or a tap on the piece) opens it, bounce and all.
  2. "Inside your menu." The menu stays open under the card; rows in the
     menu's own words: Undo turn, Views (the world's words: Your side,
     From above, and The aisle), Check alert, Put them down
     (dockWords.endGame). Lit one at a time, round and round, 2.6 s each:
     a ring round the control on the menu and its line's label on the card
     in the rings' yellow, together (both start as the card comes up;
     TURN_S, turnFrames). All at once, five rings ran into each other: the
     controls sit about 8 px apart. (Hold to end was a fifth row till its
     switch went, 2026-10-22: always on now, see below.)
  3. "The buttons along the bottom." Each of the menu's foot buttons
     drawn on the card as the menu draws it (FOOT_ICONS) with what it does
     (Control bar where offered, Piece guide, Actions left, Sound; Move
     costs too till its switch went, 2026-11-20), each ringed on the menu in turn as
     its glyph on the card lights, and "That's the tour. Your move: tap
     any of your pieces to see what it does. Good luck!" (was "Your
     turn:"; user, 2026-10-22: "Change the word circled in red to
     'move'"); Got it puts the
     menu away and ends it. With reduced motion, the rings and the
     card's lines take their turns all the same (2026-11-15: all at once,
     the user read it as broken).
  The cards keep with the menu: a tap outside it puts it away and brings
  back card 1; Back from card 2 closes it; from card 1, back to the other
  side's card. The board picks nothing while they're up (tourCardUp), and
  the camera stays where the other side's move left it. In the control
  bar layout (no corner piece) there are none (the other side's card says
  Got it as before; switching to the bar mid-way ends the tour). A piece
  picked on the other side's card still ends the tour, these skipped.
  Chassis: tourMenuRows / tourMenuFoot say what's lit, in order, for the
  rings and the card both; tourShown allows the menu open on "panel" and
  "foot"; a tap on the tour's card doesn't put the menu away; geo.rect({
  el, inset }); data-testid="undo-turn"; data-dock-foot on the foot's
  buttons. tests/e2e-first-game-tour.mjs (phone: each card, every ring
  round its control, a full round lit one at a time with the matching
  line, a tap outside, Back, Open it, Got it; desktop: a mouse's words,
  the card beside the open menu); e2e-store-nudge walks the new cards.
- **The control bar from the menu's cards, shown for now** (2026-10-21;
  user, a screenshot of the classic dock open and the tour gone:
  "Selecting the non-classic doc when in the new menu tutorial, it got rid
  of the tutorial. And I don't know, that seems like there should be a way
  back, or just to have it show it temporarily while you're doing the
  tutorial"): the menu's Control bar (layout-toggle) pressed on one of the
  menu's cards no longer ends the tour (it did: the cards had nothing to
  point at in the bar). The bar comes up for now, not kept (apps/unified.jsx
  onLayoutChange(v, { preview }) skips localStorage el-cabeza:nova-layout),
  with a card of its own (FirstGameTour.jsx TOUR_BAR, banded "Your menu"):
  "The control bar." / "Your menu, laid out another way: your turn in a bar
  along the foot of the screen, everything else behind ☰ at the top
  right." / "To have the spinning piece back any time: ☰, then Use the
  classic dock."; the bar ringed (inset 8, it's the screen's width), ☰
  ringed and labelled THE REST OF THE MENU, the card kept below ☰ (its
  clear list). "‹ Back to the tour" (the classic dock again, still not
  kept) or the bar's own ☰ > Use the classic dock brings the menu back
  open on the card it was on (tourBarFromRef); "Keep it, end the tour"
  ends it with the bar kept as the layout. tests/e2e-first-game-tour.mjs:
  both ways back on a phone, the layout key untouched; Keep it on a
  desktop, the key "bar".
- **Oxford commas** (2026-10-21; user, card 7 with a blue comma after
  "down": "The red circle with the blue comma indicates where an Oxford
  comma should be placed."): "up, down, or sideways", and every list the
  walkthrough makes of three or more ("The Turrito, the Flaco, the
  Chato, and the Opa"); two stay "X and Y".
- **The walkthrough in pictures, no reading** (2026-11-22; user: "Create
  a version of the instructions that has no reading, just shows
  pictures."). A switch on every card (FirstGameTour.jsx ModeSwitch,
  tour-mode-words / tour-mode-pictures, aria-pressed): words or pictures,
  kept on the device (localStorage el-cabeza:tour-pictures "on"/"off";
  setTourPictures, useTourPictures: the card and TourMarks hear it at
  once). A link sets it: ?tour=pictures (or =words), read once and dropped
  from the address; with ?fresh, after its reload. In pictures each card
  is one picture (chassis/TourPictures.jsx TourPicture: tour-picture,
  data-picture the step, "pieces" as pieces, lesson or waiting), 320 x 140
  on a dark ground: the board's squares from above, blocks and the disc
  from the side, a piece from a corner, the sides' woods (SIDE_NAMES
  swatch), yours ringed yellow, the other side's red, the winning row
  green, and the tour's own pills (a person, you; a computer, the other
  side; a pointing hand, tap; a lock, boxed in; a trophy, the win; tick
  and cross badges). Moving (SMIL: a block tipping over its edge, a crush
  flattening the disc, a tap's ripple, a fingertip round the board, a
  pinch, an hourglass, the hold ring closing); with reduced motion none of
  it is drawn and the arrows say it. Welcome: the opening from above, a
  person pill and a computer pill each with its side's wood. Ways: 1, the
  disc up to the green row, a trophy; 2, a block rolling onto the red
  disc, a trophy. Goal: the arrow's head sliding along the green row (a
  two-way arrow over it, still); the Cabeza's reach, every square within
  the turn's actions, eight arrows, the action lights. Crush: yours onto
  theirs, a trophy; theirs onto yours, a cross. Blocks: a roll over its
  edge, tick; straight, not corner to corner, cross; a disc onto a disc,
  cross. Turn: you, then the computer, then you; a light over each roll;
  the Opa's one roll under two; hold till the ring closes, or End turn's
  tick. Board: one finger round, two along, a pinch (a mouse's left
  button, right button, wheel). Your move: a hand tapping a yellow piece,
  its arrows; a boxed-in one locked. A piece picked: it from a corner, a
  roll (or the Cabeza's step) per move with its lights over it, then
  tap an arrow's square; after a move, again, End turn or hold; can't
  move, a lock and another piece. The other side: an hourglass; its move,
  where from, an arrow, its computer pill, then your turn (or the menu's
  piece). The menu: tap the corner piece, the fan, tap outside. Inside
  it: tiles lit one at a time on the rings' own beat, also after a switch
  mid-card (turnAnim's t0, how long the card has been up): you and the
  computer, View, Sound, More (the classic panel: undo, views, check
  alert, end game). More: its groups' icons (the classic foot: its
  buttons, then on and off). The control bar: the bar, ☰, back to the
  piece. The menu's icons are its own (chassis/fan-icons.js, the fan's
  table moved out of menu-fan.js, which loads late). The card itself:
  dots for where you are (tour-dots data-n/data-of: 8; the menu's 3
  after its piece's icon), the switch, a cross (Skip / End), a back
  chevron, and the main button an icon (next, play for Let's play, a tick
  for Got it, back and the piece for Back to the tour): the same testids,
  named in words for a screen reader (aria-label "Next", "Let's play",
  ..., in the tables), the card's words kept for it out of sight
  (tour-title, tour-words). The board's labels: each tag gets icon keys
  from the chassis (tag(..., icon)), TourPictures' TagIcons when the
  pictures are on (data-tag-mode). pieceLesson gives cost and times too.
  tests/e2e-first-game-tour.mjs (142 checks): the switch, each card a
  picture with nothing to read but the two ways' numbers (and, since
  2026-11-23, Steve's few words: below), the dots, the buttons, the
  labels, a lesson, words again; ?fresh&tour=pictures on a desktop, held
  still with reduced motion.
- **The walkthrough's words bigger** (2026-11-22; user: "On the
  tutorial, the words need to be bigger on the screen"): FirstGameTour.jsx
  TYPE, about a fifth up (the body 13/14 px to 16/17, a phone's and a
  wider screen's; titles 20/22, the welcome's 23/26; the band 11.5, the
  rows' names 11, the buttons 13.5, Skip 14.5; the board's labels 12.5);
  the card wider where there's room (TOUR_CARD_W: 500 at most at the top,
  was 440; 400 at the left of a screen 900+ wide, was 360), so it isn't
  much taller. The store's print (tienda.js) to match: its red band 12 px
  (was 10), its labels 12.5 (10.5), its Back 12.5 (10.5), the card's
  padding 14/17/13. The words/pictures switch sits beside the title (the
  band left whole: the store prints it across the card's head).
- **How would you like to learn?** (2026-11-22; user: "give an
  opportunity for the user to initially select either full instructions
  or brief instructions. So I'm not sure if the brief is the right word to
  use"; of five namings mocked up, "full step-by-step instructions / at a
  glance pictures only"). Try a Demo Game brings first the tour's question
  card (FirstGameTour.jsx TOUR_CHOOSE, step "choose"; the computer waits
  as for any card, tourCardUp): the band, "How would you like to learn?",
  two tiles side by side, "Full step-by-step instructions" (a small card
  of words, WordsPreview, the band in the world's red) and "At a glance:
  pictures only" (the welcome card's own picture, TourPicture preview),
  and Skip the tour (Escape too). A tile sets the tour's way
  (setTourPictures, kept on the device) and goes on to the welcome card,
  in words or in pictures; the switch on every card after it still
  changes it. No Next, no Back on it, and no Back to it from the welcome.
  A link that says how (?tour=pictures, ?tour=words) skips the question
  (tourChoiceGiven). testids tour-choose-words / tour-choose-pictures,
  tour-choice-words / tour-choice-pictures (the tiles' pictures); es
  "¿Cómo querés aprender?", vi "Bạn muốn học theo cách nào?".
  tests/e2e-first-game-tour.mjs (its begin() answers it, words unless
  told; the question's own checks on a phone and a desktop), and the
  tests that meet the tour's first card (e2e-first-look, e2e-story,
  e2e-fullscreen, e2e-store-nudge).
- **Steve B. coaches the pictures** (2026-11-23; user: "The new picture
  instructions are good, but there should be a really brief
  encapsulation as to what you're seeing for each of the pictures. Make
  it look like Big Lots is showing you how to do this. ... We're looking
  for concise because this is not the step-by-step full instructions";
  of five styles mocked up, D, the clerk's marker: "maybe the words need
  to be closer to the pictures. There's too much arrow action happening
  here. Maybe there could be like a, you know, a zoom in portrait of like
  just the clerk, Steve B. His glasses can be, you know, kind of askew";
  then "more friendly and more disheveled", drawn, "C, Shaggy, but
  slightly messier, period. And his glasses do need be askew. Perhaps the
  left lens a little too high, the right lens a little too low"; and of
  three layouts, "1 · In the corner: one coaching line in a bubble.").
  chassis/TourCoach.jsx, when the tour's copy says coach "steve" (tienda.js
  FIRST_GAME_TOUR; its coachBand "Big Glutts shows you how" across the
  pictures card's head, as the words' band is; card data-coach).
  CoachPicture wraps TourPicture:
  his face (SteveFace: steveSvg(mood), the mock-up's drawing made once a
  mood from seeded curves: the lopsided mop, its tufts and a loose curl,
  the specs tipped about the bridge, the pencil, the mustard shirt, a
  collar point up, the crooked name tag; grin, hmm, wince) at the
  picture's lower left, 48 of its 320 units across, 12 over its edge;
  his line beside it in a cream bubble, its tail to him (Patrick Hand,
  15 to 20 px with the picture, wrapping; the phone's text size on top);
  and on the picture his notes (coachFor(t), per picture, pictureOf(t)):
  each a box [x, y, w, h] in the picture's units in its free space, by
  what it names, its words in his marker (Patrick Hand 13 units, tilted
  3 degrees, a dark halo), yours yellow, theirs red, the goal green, the
  menu's plain, set at the box's top, middle or bottom. fitNote: the
  largest size up to the drawn one that fits the box (no word wider, no
  more lines than it holds; a binary search), after every drawing, a
  resize and the font's arrival, so a longer language or the phone's 1.5x
  text shrinks a note in place (data-fit), never over what's drawn. No
  note in his corner (x under 44, y over 126). His lines: "Hi, I'm Steve!"
  over "Let me show you how to play the game." (two lines, the user's,
  2026-11-23) / "There's two ways to win a game of El
  Cabeza." / "One way: get your disc across in one piece." / "Keep an eye
  on your disc. They'll try to squash it!" (2026-11-23, the user's words
  made shorter, as asked) / "Blocks only roll on their edge. Easy!" (user:
  "add the part about on their edge") / "You go first!" /
  "Look from any side you like!" / "Your move! Tap a piece." / "Hang on,
  it's thinking!" / a piece's: "Now tap a lit square!" (boxed in, a
  wince: "Boxed in! Try another piece."; moved once: "Roll again, or end
  your turn.") / the other side's / the menu's three and the bar's. The
  notes as the user's example ("your small block crushes your opponent's
  disc, you win ... their cube rolls onto your disk, you lose"): the
  crush's "your block rolls onto their disc… you win!" and "their block
  rolls onto your disc… you lose."; the others a few words each ("reach
  the far row", "never corner to corner", "pinch to zoom", the piece's
  name and "rolls just once", ...). The card's words stay for a screen
  reader as ever (the notes aria-hidden, his line read); es and vi for
  all. The font: fontsHref("family=Patrick+Hand"), the den's (the app
  has it). testids tour-coach (data-picture), tour-coach-face
  (data-mood), tour-coach-line, tour-coach-notes, [data-note] (data-box,
  data-fit). tests/e2e-first-game-tour.mjs: coachOf/coachOk on each card
  (the band, his face over the corner, the bubble beside it, one to four
  notes of eight words at most, on the picture, clear of each other and
  his corner, fitting), the crush's two, your move's, the Opa's; a
  laptop's (a mouse's words); a foldable's open screen, 898 x 930, the
  text 1.5x: every card's notes fit, none below half size, the card whole
  on the screen.
- **Steve shuts the music off, and is bigger** (2026-11-23; user:
  "During the tutorial, is there a way to mute the audio? I've had some
  testers say that the music that's playing over the store loudspeakers
  is annoying or distracting. I like it, but I want to give them the
  option of turning it off during the tutorial."; of the options, "How
  about when the tutorial first starts? Steve says something about it ...
  It has to be ... concise"; of five lines mocked up, "D. My managers at
  lunch.", then "I wanted to say, I can turn that off. My managers at
  lunch, not just managers at lunch."; and "I want the images of Steve to
  be bigger too", "Make Steve the largest size of the options you
  gave"; then "It's not clear what he's saying. Like he's like, don't like
  the music either? ... And I can turn it off. You know, my manager's at
  lunch."; and "when if they choose to turn the music off, then the all
  other noises for that scene need to be reduced to 9%"). It was
  already possible, hidden: the menu's speaker, Music (the ceiling
  speakers) to the left. Now the tour's first card, "How would you like
  to learn?", has Steve (TourCoach.jsx SteveSays, his face 76/320 of the
  card's width, a "hmm") under the two tiles: "Don't like the music
  either? I can turn it off. My manager's at lunch." and a red button in
  his bubble, Turn it off (tour-music-off); tapped, the music fades out
  over 1.6 s and the store's own sounds (its air, lights, far-off
  shoppers, its PA) with it down to 9% (the store sounds' level held at
  0.09 at most, heard as its square), the pieces' as they were, for that
  visit only: the store's engine holds it (tienda-audio setTourHush; a new
  engine each visit, ElCabeza3D remounted with the world), the sound
  menu's saved levels untouched (ElCabeza3D setTourMusic, tourHush; a
  level chosen in the sound menu ends it). (First it was the sound
  menu's own levels, saved, and silenced the store's later scenes; user,
  of the clerk's: "There's no sound. Did you accidentally turn the sound
  off for this scene as well?". loadChannelLevels gives back a saved
  music 0 with store 0.09 once, el-cabeza:tour-hush-undone;
  tests/e2e-clerk.mjs seeds it and hears the scene at full.)
  and he grins, "Ahh. Much better.", Music back on (tour-music-on, quiet)
  bringing both back at the levels they had; back on, he says (user: "And Steve
  should say, probably for the best, my manager actually likes the
  music.") "Probably for the best. My manager actually likes the music.",
  Turn it off again beside it (tour-music data-turned). The store's sounds (its PA, the
  far-off shoppers) and the pieces' stay on. Only where the world's sound
  has a music channel (tour.music) and it was heard as the card came up
  (musicOfferRef): with the music, or all sound, off already, no offer.
  tour-music, data-music on/off. es "¿A vos tampoco te gusta la música?
  Puedo apagarla. Mi jefe salió a almorzar." / "Apagala"; vi "Bạn cũng
  không thích nhạc này à? Mình tắt được đấy. Quản lý của mình đi ăn trưa
  rồi." / "Tắt đi". And on every picture card, Steve
  bigger (the largest of the sizes mocked up, the buttons beside him):
  76 of the picture's 320 units (110 px on a foldable's open screen, 82 on
  a phone), 13 over its edge, the card's buttons (tour-nav) beside him
  under his bubble (CoachPicture's nav), so the card is no taller; his
  corner for the notes now x under 66. tests/e2e-first-game-tour.mjs: the
  offer, Turn it off (the music's gates 0, the store's at 9% (0.0081
  heard), the pieces' 1,
  the level kept), Music back on; none with the music off already; coachOk
  with the bigger face and the buttons beside him.
- **The turn card in Steve's steps** (2026-11-23; user, with a photo of
  the pictures' turn card: "This part seems a little busy and perhaps
  convoluted. Maybe Steve needs to break it down, be a little bit more
  explanatory, and take it in steps."). TourCoach.jsx coachFor("turn")
  gives `parts`: each a line, a face, its notes and `focus`, the part of
  the picture it's about. Next goes through them (FirstGameTour: the
  card's Next is Steve's next point till his last, its Back his point
  before; partOf keeps which, per card: the first coming from the card
  before, the last coming back from the card after), then on to the next
  card. The picture lit only where the point is (Focus: a mask cut round
  it, the rest dimmed, a yellow edge, moving to the next part; still with
  reduced motion), only that point's notes on it, and pips in his bubble
  for where you are. The store's game (two actions, the Opa): "You go
  first, then the computer." (the row of turns; no note) / "Pick a block.
  Roll it once or twice." (up to 2 rolls) / "The big block is heavy: it
  rolls just once." (the big one rolls once; a "hmm") / "Don't want to
  move your piece twice? You don't have to! Press and hold it to end your
  turn." (user: "instead of done early? have him say, don't want to move
  your piece twice? You don't have to!"; hold it to end early); with other laws,
  the lines and parts to match (one action, three, shared, no Opa).
  tour-coach data-part / data-parts, tour-coach-focus data-box. es and
  vi. tests/e2e-first-game-tour.mjs: the four points, each its line, its
  part lit and its note; Back on the card; nextCard() through them.
- **The tour teaches the hold, not End turn** (2026-11-23; user: "What's
  this tap to check crap? Don't teach them something that's not going to
  be used in the actual game. ... when you're playing the real game, you
  can press and hold to end your turn or not move the piece a second
  time, but there's no checkbox, there's no check mark. Why are you
  including that in the tutorial?"). The green tick was the floating End
  turn button's (ElCabeza3D endTurnFloat: shown with the points, after a
  move with more to do, only till the player has once ended a turn by
  holding, holdKnown; the user's long since had). Out of the tour, in
  words and pictures alike: the turn card's picture and a moved piece's
  (TourPictures Turn, Lesson: the hold ring alone, the EndTurn drawing
  gone), Steve ("Don't want to move your piece twice? You don't have to!
  Press and hold it to end your turn."; a moved piece, "Roll again, or
  hold it to end your turn."), the words' turn card ("To end it sooner,
  hold the piece you moved until its ring closes."), the status after a
  move ("One action left: move it again, or hold the piece until its ring
  closes."), and the ring and label the board's marks put round the End
  turn button. The button itself and the rules cards' mention of it are
  as they were (asked).
- **Steve's hello in two lines, the goal card in two steps, and his
  thanks** (2026-11-23). The user: "Hi, I'm Steve!\nLet me show you how
  to play the game." and "Also, when the tutorial is over, the last thing
  that Steve should say is, and thank you for shopping at Big Glutts! and
  he should have a huge grin on his face."; and, circling the goal card's
  right half, "It's not clear that this graphic indicates that this is
  the movement of the cabeza or disk. It's too generalized. People might
  assume that this is how all pieces move. Let's tighten this up."
  - A line may be lines (coachFor's `line` an array): each its own, a
    block in his bubble (`data-line`), each looked up in the language's
    table as it is. The welcome's two.
  - A new face, `beam` (MOODS): eyes shut in happy arcs, cheeks up, the
    widest open grin, teeth and tongue, its corners level.
  - The tour's last card (TourCoach lastCard: the menu's foot card; with
    no menu shown, the other side's card's Got it) has one step more
    (coachFor wraps coachSays): the card's own line, then, beaming, "And
    thank you for shopping at Big Glutts!", the card's notes kept, Got it
    after it. FirstGameTour takes `parts` from any coached card now (it
    was the cards before you play), its Next "tour-next" till the last
    step. In pictures only: the words tour has no Steve after the first
    card (offered to the user).
  - The goal card in two steps, each its half lit (Focus): "One way: get
    your disc across in one piece." (far row wins!); then "Only your disc
    moves like this: one square any way, once or twice a turn." (one
    action: "once a turn"; three or more: "up to {n} times a turn"), its
    notes "only your disc" over the steps' squares (the grid starts 16
    down, room for it), "any way!" and "2 steps a turn". Back from the
    crush card comes to its second step. The disc in its middle beats as
    the far row's disc does (TourPictures Goal, TopPiece beat): the same
    disc.
  - Focus's mask its own id (useId): two coached pictures on one page (a
    mock-up's) each dim their own.
  - es, vi. tests/e2e-first-game-tour.mjs: the two lines; the goal's two
    steps, each its line, half and notes, and Back to its last; the last
    card's thanks in pictures, the beam, Got it only then; the foldable at
    1.5x text through every step of every card.
- **The demonstration is the basic game, and the tour teaches it alone**
  (2026-11-23; user: "So Steve should only be giving instructions in the
  tutorial about how to play the basic game. There should be no
  introduction of anything other than what's in the basic game. So no 3
  moves per piece or anything like that. And I've seen some of that
  there, so we need to lock that down."; then "Go ahead, keep the menu
  part as is."). Found: with the basic rules nothing in the tour went past
  them; its words, pictures and Steve followed whatever laws were on (3
  actions, a split turn, Punto, a law's extra moves in a piece's lesson),
  and nothing held the demonstration to the basic rules but each place
  starting from the page's own.
  - Locked (ElCabeza3D, firstLook): while the store's demonstration waits
    on Begin, no law, black hole or cut square, the 10 by 10 board and the
    standard opening, put back if anything else came (isBasicGame); Begin
    sets nothing out by hand (startsByHand: a Manual start kept from
    another game is passed over, the button says Try a Demo Game).
  - Stripped: the tour's facts are the basic game's, no law's. Steve
    (TourCoach coachSays N = 2, no split; a lesson's times at most 2), the
    pictures (Turn, Goal, Lesson), the words (the turn card: "Each turn,
    select a piece to roll on its edge either once or twice." and the
    Opa's note; no Punto line; a piece's lesson without the laws' Also
    rows), the board's label (2 actions a turn); the tour object no longer
    carries budget, split or punto. The variant lines' translations gone.
  - The menu cards kept as they were (asked).
  - tests/e2e-first-game-tour.mjs "the store's demonstration: the basic
    game, locked": every law on, a 12 by 10 board and a Manual start kept
    (__EC_LAWS__, __EC_BOARD__, el-cabeza:start-position), the store's
    game basic before Begin and after, nothing set out, and on every card
    and step to the first move, and a piece picked, no three, shared turn,
    Punto, slide, pivot or shove. __EC_TEST_RULES__ (new): the laws, the
    board, holes, cut squares, the Manual start.
- **Where a piece can go, as the board shows it** (2026-11-23; user:
  "Steve says to roll a block to a square that's lit. That is not
  accurate. In the demo, there's a yellow highlighting around pieces, but
  then when you can move a piece, you need to be more accurate with the
  description as to what the move indicators are showing. It's not a lit
  square. What other possibilities can we use here for his wording? And
  it has to be concise, though."). The store's indicators: a yellow arrow
  curving from the picked piece to each place it can land, that place
  outlined in gold; a tap there (the ghost's plane, GHOST_SCALE) moves it.
  The lesson picture's last panel drawn so (TourPictures Lesson: the piece
  in its square, an arrow to the next, that one outlined, the hand on it;
  a disc for the Cabeza, a block for the rest). Steve's line ("Now tap a
  lit square!"), of four offered (an arrow's point, its tip, where one
  ends, an outlined square): the user, "Get rid of the arrows and go with
  D." then "No, wait, don't get rid of the arrows because they're only
  going to be there just for the tutorial, but definitely go with D.":
  "Tap an outlined square to move there!" ("Click..." with a mouse), as
  the board marks it once the tour's arrows are gone (they're the tour's
  marks, TourMarks; the outlines the game's own). es "¡Tocá una casilla
  con contorno para moverla ahí!", vi "Chạm vào một ô có viền để đi tới
  đó!".
- **The squares a piece can go to throb** (2026-11-23; user, of "Tap an
  outlined square to move there!": "But there's different outlines.
  There's the yellow outline around the piece itself, the active piece,
  and then there's the fainter, much fainter outlines indicating where the
  piece can roll to. So maybe those faint outlines can kind of have like a
  throb"). themes/wood-set.js buildMoveIndicator, the store's and the
  den's alike (one wood set): over the thin gold frame, a wider warm amber
  band with a dark rim, all of a piece's squares together, coming and
  going every 1.15 s (THROB_MS, a sine), full once the marker's faded in
  whatever its resting light, swelling 7% as it brightens; with reduced
  motion its light alone. The picked piece's yellow ring stays steady and
  round-cornered, the squares' square. The chassis already ticked each
  marker every frame (indicator.tick(now)). __EC_TEST_MARKERS__ gives each
  marker's light (its brightest part now); tests/e2e-first-game-tour.mjs
  samples it across a throb (0.48 to 0.92 seen).
- **Restart story brings the walkthrough back** (2026-11-24; user: "The
  tutorial now seems to be missing on a fresh playthrough."). A fresh
  start (?fresh) showed it as ever (checked as a player, no test hooks:
  the box, the ring menu's Try a Demo Game, "How would you like to
  learn?"); but the tour is kept as done on the device (TOUR_KEY) once
  finished or skipped, and Restart story, the app's only way to start
  over (the realities menu's, and another page's ?restart=story), forgot
  the story and not that, so the store's demonstration went unexplained.
  Now both forget it too (FirstGameTour forgetTourDone, apps/unified.jsx
  restartStory and the ?restart=story start); the first card asks words
  or pictures again as it always does. tests/e2e-journey.mjs (both ways,
  the flag gone), tests/e2e-first-game-tour.mjs (Escape, then
  ?restart=story: Try a Demo Game, the tour again).
- **No skipping the walkthrough** (2026-11-24; user: "Reference the side
  chat about the skipping the tutorial button. Just get rid of it
  altogether. Just completely remove the skip the tutorial button."; the
  side chat itself not reachable from here). Gone from FirstGameTour:
  Skip the tour (the first card's link, the cards' link in words, the X
  in pictures), Escape (which skipped it from the cards before play),
  End the tour (the in-game cards' link and X: the same way out under
  another name) and the bar card's Keep it, end the tour (its Back to the
  tour stays). It ends only with its last card's Got it. The chassis's
  tour.skip gone; tests that are after the game, not the tour, end it by
  __EC_TEST_END_TOUR__ (tests: e2e-first-look, e2e-story). The labels'
  translations gone. Restart story brings it back (above), so a story
  played again walks through again.
- **The walkthrough on every demo game; skippable after the first time**
  (2026-11-24; user: "Whenever you click play a demo game, it should
  always have the tutorial. However, any subsequent, so only the very
  first time you go through the tutorial, you should not be able to skip
  it. If you ever subsequently go through the tutorial after hitting play
  a demo game, there should be a way to skip the tutorial."). Supersedes
  the two entries below it (no skipping at all; Restart story forgetting
  it).
  - Try a Demo Game starts it every time (ElCabeza3D triggerBeginGame no
    longer asks tourDone). TOUR_KEY now means gone through once (Got it
    at its end; a skip after that marks it again).
  - The first time (TOUR_KEY unset): nothing skips it or ends it early,
    Escape included; the first look (the menu locked but See the pieces
    and Try a Demo Game) only then (firstLook = tourPending &&
    !tourDone()).
  - After (tour.skippable): Skip the tour on the first card and the cards
    before play (in pictures, the X), Escape there; End the tour on the
    cards once playing; Keep it, end the tour on the bar's card.
  - Every game it walks through (tourPending) is the basic game, the lock
    as before, and starts standard (no Manual set-out).
  - Restart story keeps TOUR_KEY (not the first time); ?fresh forgets it
    (a new player). forgetTourDone gone.
  - Tests about the store's game, not its tour, keep it away with
    window.__EC_TEST_NO_TOUR__ (with __EC_TEST_HOOKS__; set where they
    seed TOUR_KEY done: device-fit, first-look, floor-seams, idle-fade,
    menu-lab, menu-tips, press, rings, store-nudge, touch-in-game).
    e2e-first-game-tour: a second demo game has Skip the tour, End the
    tour once playing; after Restart story, the X in pictures and Escape
    skip it; the first time none of them. e2e-store-nudge skips the
    second walkthrough; e2e-journey: a restart keeps it gone through.
- **The store's signs in view again** (2026-11-22; user: "In Tienda /
  store, the maximum vertical zoom / ceiling seems to be lower than
  before.... There is wall signage that can no longer be seen. Is there a
  way to increase vertical zoom more without breaking anything?"; asked to
  hear the risks first, then "Let's go with 1 and 2"). The view's height
  limit (freeCamera.yMax 30) hadn't changed: since the pinch kept the
  board under the fingers (2026-11-03), two fingers only slid the view
  along the floor, so a phone could no longer raise it. 1: two fingers
  drawn down raise the view up the walls again, in the store and the den
  (freeCamera.lift; the zoom still closes in on the fingers). 2: the
  store's view tilts lower, maxPitch 1.38 (was the 1.25 default), the
  walls' signs seen more face on. Risks said then: the two-finger slide
  moves up the walls rather than along the floor in those two rooms;
  lifted, the board can leave the screen (the views bring it back); low,
  things near the camera (the standee by the table) can cut into the
  view's foot. docs/memory/05-camera-input.md; tests/e2e-zoom-pan.mjs 6, 7.
- **Try a Demo Game** (2026-11-22; user: "when it first opens and
  there's the wooden button, the pill-shaped button says try a game,
  change it to try a demo game"): tienda.js beginLabel; es "Probar una
  partida demo", vi "Chơi thử một ván demo"; the tests that find the
  button by its words, /Begin Game|Try a Demo Game/.
- **The closing announcement names the game** (2026-11-22; user: "It says
  take it to the register. Change the word it to your new El Cabezon game
  to the register"; El Cabeza, the game's name): the PA's line under the
  closing words (and each later one's, five minutes down to two), tienda-shopping.js,
  "Take your new El Cabeza game to the register ›" (was "Take it to the
  register ›"); es "Llevá tu nuevo juego El Cabeza a la caja ›", vi "Mang
  trò chơi El Cabeza mới của bạn ra quầy thu ngân ›".
- **The lights' thought** (2026-10-21; user: "When the lights get turned
  down while you're at the store, when you're first playing the game for
  a new user or new player, maybe a thought bubble should come up saying,
  "Oh, I get turning down the lights. I guess they want us out of here.
  Something like that. Give me some possible options."): at the closing
  words (the first dim), 1.8 s on, one of the story's cards (den-cards.js
  dealCard, as the den's thoughts) just under the PA's caption: "Huh, the
  lights are going down. Guess it's closing time." (of six wordings
  offered, the user: "5."; first built with their own line, "Oh… they're
  turning down the lights. I guess they want us out of here."), 5.2 s,
  then gone; put away with the
  store or under Big Glutts' notice. Once a player
  (localStorage el-cabeza:lights-thought). tienda-shopping.js
  LIGHTS_THOUGHT / lightsThought.
- **Just a minute, once** (2026-10-21; user: "You should not be allowed
  to hit just a minute a second time."): PA.waited, once a visit; when the
  notice comes back ("The store is now closed.") it has no Just a minute
  and Escape doesn't put it away: the register's the only way out.
- **The notice half a minute sooner** (2026-10-21; user: "Have the last
  we are closing pop-up, the big one, show up about 30 seconds
  sooner."): by the clock, Big Glutts' notice comes 8.5 minutes after the
  ten-minute words (30 s after "two minutes until closing"), not 9
  (NOTICE_EARLY = 0.5 of a minute, so a test's shortened minute scales
  it). Its heading still says "The store closes in one minute." The
  moves' way (the third move after the walkthrough) is as it was.
  e2e-store-nudge times it against its own shortened minute (2 s; 0.25
  to 0.8 of one, it was a whole one). Not against the minute between
  three and two as it went: on a loaded CI runner each card can come a
  few frames late by its own amount (CI on 22b90f4: that minute 0.98 s
  of 1.2, the notice 0.79 s after the two, 0.81 by it), though the app
  keeps the clock from PA.closingAt and never drifts.
- **Recorded PA candidates** (2026-10-21; user: "See if you can find any
  other audio online for store announcements."): seventeen Freesound
  recordings (CC0 / CC BY only; three NC ones left out) on a listening
  page, https://claude.ai/artifact/PSwYauL9AJTy1sKN76WbAy, each heard as
  recorded or through the store's own PA path (the farBus chain, as
  tienda-audio.js builds it), chimes optionally leading into the game's
  mumbled voice. Picks on paper (not heard): YleArkisto's Helsinki Airport
  ding-dong, taped 4 March 1971 (#347217, CC BY 4.0, needs a credit);
  nigelcoop's store chimes, one before and one after (#238428, CC0);
  aprilariesman's "clean up on aisle 13" (#509394, CC0) for far-off
  announcements. The rule offered: a recorded chime can replace the bells
  everywhere, but under the cards (playPage: the page to Aisle 9, the
  countdown) keep the made-up voice, since a real one says other words;
  real voices only for the cardless far-off ones (paAnnouncement from
  scheduleEvent, the end-of-game closing). Nothing in the game changed
  yet. Freesound previews: cdn.freesound.org/previews/<id/1000>/<id>_<user
  id>-hq.mp3, reachable only through the web-fetch agent (this machine
  gets 403); Pixabay, Wikimedia Commons and the Internet Archive weren't
  reachable.
- **The mural over the way out** (2026-10-21; user: "Instead of 'Thank
  you - Please Come Again' There should be a Big Glutts themed in-store
  exit mural on the wall 'Thank you for shopping at Big Glutts!'"): the
  front wall's THANK YOU — PLEASE COME AGAIN sign (an atlas sign) is gone;
  painted on the front wall's own texture instead (tienda-textures.js
  exitMural, called from tienda-store.js frontWall extras): the four
  stripes (brown outside, mustard in) coming up from each EXIT sign (x ±70)
  and over the top just under the ceiling, rounded corners, on a cream
  field; "Thank you for shopping at" in Libre Franklin 800 italic, rust;
  "Big Glutts!" in Caprasimo (the logo's face), brown with the gold
  shadow. Caprasimo is in the store's @import (tienda.js styleSheet) and
  FONT_FACES (tienda-fx.js); since the theme's @import can land after the
  first asking, the faces are asked for again at 2.5, 6 and 12 s and the
  lettering repainted if more faces have loaded. Then the receipt and
  the sales slip too (user, after a sheet of each as it was and with the
  mural's words: "change both"): the register tape's last lines are
  THANK YOU FOR SHOPPING AT / BIG GLUTTS! (apps/novaStory.jsx
  receiptLines; two lines on its 30 columns, so the tape is 12 lines, two
  a burst of the printer), and the store look's sales slip (chassis/
  corner-menu.js, the "Your order" tab) ends THANK YOU FOR SHOPPING AT /
  BIG GLUTTS!, where it said THANK YOU — COME AGAIN. Tests: e2e-story
  (twelve lines, the thanks), e2e-tienda (the slip's thanks).
- **No price tag at the top left** (2026-10-21; user, a phone screenshot
  of the walkthrough's card with the "● EL CABEZA $7.97" tag circled over
  it: "Maybe this price tag up here can be done away with. That way the
  tutorial frame would have more room. And it just seems kind of
  superfluous because there's other opportunities to purchase it, other
  ways to do it, right?"): gone, with the shelf ticket it unfolded into
  (tienda-shopping.js ShopCorner draws only the cart now, once one's in
  it; the PA no longer sends td-pa-speak to fold it). Still to buy with:
  the dock's Put one in the cart / Check out (and the phone bar's), the
  catalog's Purchase and bring home (after the walkthrough), each PA card
  (a tap fills the cart or checks out), Big Glutts' closing notice, and
  the cart at the top left. The walkthrough's card keeps below the cart
  if one's up (tienda.js FIRST_GAME_TOUR clear ".td-shop"; the in-stock
  PA can fill it before Try a Demo Game), otherwise it sits at the top (12 px
  on a phone). Tests: e2e-story (no tag in a game; Put one in the cart
  from the dock after New Game, then Check out), e2e-store-nudge (a game
  is on: end-game, not the tag).

- **Hold to end, always on; said on card 6** (2026-10-22; user, a
  screenshot of "Inside your menu." with HOLD TO END lit: "Hold to End
  should be a default, always-on mechanic. The toggle is unnecessary. As
  long as it is clearly explained somewhere, this can be removed, unless
  you know of a good reason to keep it."). No reason found to keep it:
  End turn is always there as the one tap that ends a turn, so nobody
  needs the old tap-to-end. The switch is gone from the dock in play
  (hold-to-end-switch), the bar's menu (shell-menu-hold) and the menu
  card's rows (four now); el-cabeza:hold-to-end is no longer read, so an
  "off" kept from before is passed over. Said in the walkthrough: card 6
  (the turn) ends "To end it sooner, hold the piece you moved until its
  ring closes, or press End turn." (budget over one), and the first move's
  status line "One action left: move it again, or press End turn, or hold
  the piece until its ring closes." Also: How to play's "hold the piece you
  moved, or press End turn", the tap's note, the first hold's teaching
  ring. Fits on a 360x640 phone with the board in view. (Since
  2026-11-03 the floating End turn goes once a turn's been ended by
  holding, user's pick; End turn stays in the menu: docs/memory/
  05-camera-input.md.)
- **Walking in, one even rise; the music 20% lower** (2026-10-23; user:
  "When you enter the Tienda / store, the sound starts low, then suddenly
  jumps up ...maybe b/c the A/C kicks in or.....something....I think the
  audio should come in a more graduated way. Also, the store music audio
  ceiling should be reduced 20%."). The jump was the first reel: once
  fetched and decoded it came in over 50 ms, onto the hum and the air
  already up (they had come up on fades of their own, the store bus over
  2.5 s, the hum 2.5 s, the air 4 s, the speakers 3 s). Measured over
  HTTP with the first reel held back 6 s (scratchpad store/measure.mjs,
  run.sh; an analyser on the store's output, the mean power each quarter
  second): the air at -54 dB, then the reel's landing +12 dB in a quarter
  second and +8 dB more over the next. Now (themes/tienda-audio.js
  swell, ENTRY_IN 5 s): walking in, the hum and the air rise together on
  the ambience bus, and the music, whenever its first reel starts (or the
  first arrangement, with no reel), rises the same way on its own over
  5 s; one fade each, nothing stacked (stacked fades bunch the rise up at
  the end). The swell is an even climb in loudness (an exponential curve,
  about 8 dB in each of its last three quarters), in short straight steps
  so a ramp() can take over (a pause, a game's end). The store bus is at
  its level at once on entry; a later startStore (a game begun, an undo)
  doesn't cut a swell short (tapeSwellUntil, musicSwellUntil). Measured
  after: from -87 dB at the press to the music's level at about 8 s
  (reel late) or 6 s (reel ready), never more than about 3 dB a quarter
  second. MUSIC_VOLUME 0.3 -> 0.24 (the speakers, after the crunch: the
  tape and the arrangements, and their reverb sends; "N% lower" as
  always, the level times 1 - N; the store's compressor, at -16 dB,
  isn't reached at these levels).
- **"Let's play!" on the flyer, and ways to make it seen** (2026-10-23;
  user, a phone screenshot of the Try it! flyer, "LET'S PLAY ›" circled in
  red: "Add an exclamation point after let's play, and then also there
  needs to be a way to attract the user's attention to it because it is
  kind of small at the bottom of the page. Give me some options."). The
  line reads "Let’s play! ›" (themes/tienda-overlay.js FLYER_HTML; the
  same 11 px line, fading in at the 5 s hold, pulsing faintly). Six ways
  to draw the eye to it, each live on the real flyer (its CSS, paper,
  photo and cut edges copied) over the store as a phone sees it (450 x
  1000, captured with the flyer hidden), the cue 2 s after it lands
  there (5 s in the game): A, a red pen loop drawn round it twice, the
  way shoppers marked the Sunday circular (my pick); B, a clip-out
  coupon, scissors running along its dashed line, "Free demonstration
  game, Aisle 9, No purchase necessary"; C, a yellow sale burst "Free!
  Let's play!" stuck on the bottom corner, wiggling now and then; D, a
  full-width red bar in the 3 DAYS ONLY! sticker's style, breathing,
  a shine over it; E, the order form's pointing hand (Noto Sans Symbols
  2) poking at it; F, the store's own blue tap-me glow (Try a Demo Game's)
  round it as a pill. https://claude.ai/artifact/NyehatFyneA1yEWqN8Ruf4
  (scratchpad flyer-go/page). The user: "Let's go with A, circled in red
  pen, but make the circle a bit messier and have it redraw the line
  until the user selects it. Have it redraw differently each time." In
  the game now (tienda-overlay.js penLoop, circleGo): the line 13.5 px,
  full strength as taps start to count (5 s); then a red pen loop
  (#C8281E, 2-2.7 px, multiplied into the paper) draws round it in 0.75
  to 1.05 s, held 1.4 to 2.1 s, fades in 0.38 s, and another, until the
  flyer's tapped. Each one new: from about one o'clock anticlockwise,
  1.12 to 1.45 times round, its width and height 14-19 and 9-12.5 px off
  the line's, two wobbles and a shake at random phases, tipped up to 4
  degrees, the second lap drifting wider or tighter and rising or
  falling, set down 10% short and lifted with a 12% flick. Reduced
  motion: one loop, still. tests/e2e-try-it.mjs: circled, then circled
  again differently.
- **A shake at any tap till "Let's play!" is circled** (2026-10-27; user:
  "When you tap on the flyer, it just turns it blue. I would rather it
  just be, I want it to shake no matter where you tap until the play a
  game is circled at the bottom."). The blue was the browser's own tap
  flash: the flyer and its veil hang off document.body, outside
  .td-layer's transparent tap highlight, and a tap on it in the five
  second hold did nothing else. Now in the hold a tap on it shakes it
  as one beside it does (decided as the finger comes down, so a tap
  begun in the hold is a shake even if it lifts after; a click with no
  pointerdown, or Enter, Space or Escape, shakes too); once "Let's
  play!" is in and its loop starts, a tap on it goes on to the menu as
  before and one beside it still shakes. No tap highlight on the flyer
  or the veil, no text selection, no long-press callout. Read as
  "until it's circled" (the hold), not "only Let's play! itself
  counts" (wrong: superseded by the next entry). tests/e2e-try-it.mjs
  counts the shakes (the sheet's
  tdTryNudge starting): the early click, a finger on it in the hold, the
  click at four seconds, the tap beside it after; and no blue, no
  selection. Each is waited for (up to 2.5 s): the animation starts on
  the next frame drawn, 200-260 ms after the tap here with the store
  rendered in software, so a fixed 150 ms read found none.
- **Only the circled "Let's play!" puts the flyer away** (2026-10-27;
  user: "After it's circled, a tap on the flyer shouldn't do anything.
  It should still shake it. They have to actually press where Let's
  Play is circled."). tienda-overlay.js: the card's pointerdown decides
  (play(): free, and the target inside .go); anything else is a shake,
  before the hold ends or after, on the flyer or beside it. .go holds an
  empty .hit span, inset -16px -24px, so the press lands anywhere in the
  red loop and a little round it (the loop runs 14-19 px out either side,
  9-12.5 above and below; its svg takes no taps). The flyer's cursor is
  the default now, a pointer only over "Let's play!". The keyboard is
  unchanged: Enter, Space or Escape once it's free (the flyer itself is
  the focus). tests/e2e-try-it.mjs: circled, a tap on the flyer's middle
  and one 40 px above the line shake it, the press on the line opens the
  menu (no shake).
- **In the store, full screen always comes back** (2026-10-23; user, a
  phone screenshot of the tour's "Your menu is in the corner" card:
  "These pages during the tutorial or in Tienda should always
  auto-maximize."). Measured with real taps (scratchpad flyer-go
  fs-probe.mjs): the store's pages kept full screen all the way to the
  tour's cards; only once the player had come out of it themselves (the
  corner button, or a two-finger double-tap, easy to make by accident in
  the tour's two-finger lessons) did they stay out, as everywhere
  (fullscreenDeclined). Now in the store (Nova's story at the store, and
  Tienda's own page: tienda-overlay.js setup extras fullscreenAlways) and
  whenever the first game's tour is under way, a tap puts it back even
  then (chassis ElCabeza3D fullscreenAlwaysRef); the button still takes
  it out, till the next tap. Elsewhere (Standard, the den) the player's
  choice stands. tests/e2e-fullscreen.mjs: Tienda's taps after coming
  out put it back; Nova's store, the corner button then the tour's Next.
- **The order form's X, drawn and in the middle** (2026-10-27; user, a
  phone screenshot of the form's rules: "Is it me, or are the X's in those
  checkboxes not centered correctly? Maybe a little bit too high?").
  Measured on it (a 1080-wide phone, about 3 px a CSS px): the X 9 px from
  each side but 1-2 px from the box's top and 15-16 from its bottom. The
  mark was a typed "✕" (U+2715) in Courier, which hasn't one: the phone's
  fallback font drew it where its own metrics put it, high, though the
  line itself was centered (e2e-gate measured the text's line box, never
  its ink, so it passed). Now CHECK_X (tienda-overlay.js), an svg 22 px
  square, its two strokes 2 to 20, 2.6 wide, currentColor (#1F3A6B): the
  old one's size (19.7 px across on the phone, 19.6 drawn) and weight, and
  in the box's middle in any browser (9 px all round at 2.75 px a CSS px).
  e2e-gate: the box holds the svg (no text), 22 px, blue, its middle the
  box's within 1 px.

- **The Actions lights in the first game's tag colours** (2026-10-29;
  user: "Action counter in fresh game / tutorial should be yellow to match
  the yellow color chosen for user piece label tags & same for
  opponent--colors should match"). The store's lights were harvest gold
  (dark) and the register's green (light); now yours are the YOU tags'
  yellow #ffd23f and the computer's its tags' red #ff5470
  (FirstGameTour.jsx TOUR_TONES mine and foe), whichever side you play:
  themes/points-glow.js POINTS_GLOW_YOU { you, them } for tienda/store,
  exported as theme.pointsGlowYou; the chassis's pointsGlowOf(side) reads
  it when there's a youSide (the computer or online), on the desktop
  counter, the phone bar and the ember glow. Two people at one screen keep
  the sides' pair, now Ash yellow and Walnut red (the first game's sides).
  Test: e2e-first-game-tour (yours #ffd23f at the actions card; Walnut's
  #ff5470 as soon as the counter names it after End turn).

- **The cart card glows** (2026-10-31; user: "When you put one in your
  cart, in the upper left-hand corner, you have a cart that shows the red
  button that says one's in your cart, and then checkout. That needs to
  glow to direct the user's attention to it."). tienda-shopping.js .td-cart:
  tdCartGlow, a slow blue glow (2.4 s, after its arrival bump), still for
  reduced motion. Test: e2e-story (its animation is tdCartGlow once one's
  in the cart).
- **The shopping cart's crossbar** (2026-10-31; user: "The shopping cart
  in the tienda needs to have like a crossbar at the bottom between the
  two parallel bars that hold the wheels to make it look more
  realistic."). tienda-store.js buildCart: a bar across the two wheel
  rails at the front casters, a hair thinner than the rails (0.3 against
  0.35) so where it meets them no faces share a plane.

- **The records stand clear of each other** (2026-11-15; user, of the
  store on a laptop: "When you near the TVs, there's a table that has, I
  guess, some books on it. When you rotate the screen, you can see some,
  looks like Z fighting on the top of them."). The record bin's 20
  sleeves (the court's south-east corner, by the TV endcap) and the
  records endcaps' 14 a shelf stood face out in one plane (turned a
  quarter: thin across the row), overlapping their neighbours, their tops
  at one height: 1932 pairs of sleeves sharing space at the high tier.
  Now each stands a step behind the one before, more than its own
  thickness (bin 0.43, racks 0.37), turned a hair at most (the same
  number of rr() calls, so the rest of the store's layout is as it was).
  tests/e2e-store-records.mjs. On every device; seen on a laptop, whose
  wheel takes the camera in close.


## The clerk comic and the receipt, at any size of words (2026-11-23)

User, in the app (the phone's large font): of the comic, "Look at the
top of this image, it's getting cut off now. Why is this happening? This
wasn't like this before, and I think the following frame also has the
same issue."; with a video of its last panel, "Why is this not fitting
on the screen correctly?"; of the receipt, "The printing on the store
receipt isn't correct; it runs off either edge." The cause: the app
takes the phone's font size (docs/memory/android-app.md).

- The comic (themes/tienda-overlay.js ClerkScene): the clipping sized by
  what's on it, measured. Room above it for the time's caption, the
  longest one's, set unseen (`.td-clerk-sizer`), so the panel holds still
  from frame to frame with a caption or none; under the panel the tallest
  caption-and-Next yet; the photograph as tall as the screen leaves. At
  the last panel the two ways out are taller: the clipping draws in to
  make room (eased, 0.35 s, after its first size). The layer centres it
  while it fits and, taller than the screen, starts it at the top, the
  rest a scroll away (centred, its top went where it couldn't be scrolled
  to).
- The receipt (apps/novaStory.jsx StoryCut): the tape 40ch wide (300 px
  for normal-sized words), its 30 columns 30ch, so it grows with the
  words; on a screen without the room, the margins give first, then its
  type a little smaller (to fit across, and all twelve lines over the
  register); its height the printed lines' as drawn (a fixed 18.75 px a
  line cut the last ones off).


## Steve's words on a phone, and the counter's side word (2026-11-24)

- **Steve's bubble larger on a slab phone** (user, a screenshot of the
  welcome card with his bubble circled: "Without affecting overall
  layout, the text needs to be larger when you're on a single screen slab
  phone because it's kind of small and older people might not be able to
  see it very well."). chassis/TourCoach.jsx bubbleFont(k, scale): as
  before 13.6 px a unit of the card's width (k), 15 to 20 px, and on a
  narrower card no smaller on the screen than min(19, 11.2 + 6.4k): 17 px
  at 360 wide (k 0.91), 18 at 412 (k 1.06), 19 at a desktop's card (k 1.4,
  where 13.6k gives the same). Measured card by card in pictures before
  choosing: at 412, 18 px gives a few cards a line more (the welcome's
  second sentence was already within 15 px of its bubble's width), but the
  tallest card, the hold one at three lines, stays three: the card's
  tallest 9 px taller; at 360, 18 px gave the hold card a fourth line
  (+30 px), 17 px none (+6). `scale` is the phone's own large-text
  setting as found on the bubble (its size on the screen over the one it
  was given, textScale; CoachPicture's fit pass and SteveSays' measure),
  counted toward that size: at 1.5x the bubble stays 22.5 px; added on
  top it was 27 px and the first card 515 px tall. The card's arrangement
  is as it was.
- **The counter's side word inside its tag** (user, the store on a slab
  phone, "(LIGHT)" circled under the counter: "Text wrap is causing text
  to fall outside of button."). The chassis's counter puts the side's
  word ("(light)", "(dark)") small under the name at 600 px and narrower,
  positioned out of the flow so the counter keeps its width clear of the
  corner piece; the store's tally tag had no room for it, nor the wood
  set's cream pill (themes/standard.js: the den, Standard). Both, there:
  padding-bottom calc(0.8lh + 6px), the word from the name's left edge
  (centred under "ASH", wider than it, it pressed the tag's left edge at
  large text), and the unused-actions note at calc(41px + 1.8lh) to
  clear the deeper tag. lh because, under the phone's large-text setting
  (as tests emulate it, -webkit-text-size-adjust 150%), em and rem stay
  as they were while lh, ex, cap and ch grow with the letters. Measured
  at 412 wide, normal and 1.5x: the word 3 to 5 px inside, the note 5 to
  8 px clear. tests/e2e-tienda.mjs checks it in the store's game on its
  390-wide phone; the cream pill was measured, not tested.
- **Steve's badge a quarter bigger** (2026-11-25; user: "Increase the size
  of the Steve avatar badges."). chassis/TourCoach.jsx FACE 76 to 95 of
  the picture's 320 units (CoachPicture and SteveSays both): 102 px on a
  412 phone (was 81), 133 on a desktop's card (was 106). Still OVER 13
  over the picture's lower edge, so the face grows down and along it: it
  covers none of the pictures' notes (the nearest end at 126, his corner
  starts at 127; the corner rule now x under 90) and only more of the
  bottom strip it already sat on (the turn card's ground line). The bubble
  beside him a little narrower: on a 412 phone the first card and "Pick a
  block" take a line more, the tallest card (the hold one, three lines)
  as it was; on a 360 phone the hold card goes to four (+19 px); the
  large-text foldable's tallest card 543 px of its 930.

## A piece picked in the tour: in the middle, in on it (2026-11-26)

- **The picked piece no longer framed at the right edge** (user: "Steve
  says your move, tap a piece. So I tap the piece and then the camera
  zooms to where the board is and the selected piece is almost off the
  screen to the right. I'm not sure why it did that. It needs to
  actually", the message ending there). Two causes. The camera kept a
  nearer distance (in, never out) but aimed from its own further one, so
  the piece slid away from the card by the ratio: on a desktop zoomed in,
  0.93 of the way across. And the card went to the left on any screen
  900 wide or more: a foldable open just over 900 with large text had the
  board's room a strip down the right edge, the Chato framed 0.77 across
  with the board cut off. Now the camera aims from where it ends
  (chassis/ElCabeza3D.jsx frameTourPiece, fitFootInRegion's hi0), the card
  is at the left only on a landscape screen (FirstGameTour.jsx side), and
  a pick always comes in a little: a fifth to a half of the way from the
  whole board in the card's room (the user's first ask: "it'll zoom in on
  the OPA"; on a desktop and the large-text foldable it hadn't at all).
  Details in 05-camera-input.md.


## The clerk comic as large as the screen allows (2026-11-28)

User, the Pixel 10 Pro Fold's inner screen with its large font, the
comic's tenth panel low on the screen: "the comic book style cell images
... they just seem kind of small. They're not centered vertically ...
especially on the very last one ... that image is really small ... take
up as much space as they can without having to scroll in any direction."

- Measured there (898 x 930, words at 150%): the photograph 473 x 604, 65%
  of the height, 178 px empty above it and 16 below on most panels; the
  last 415 x 529 (57%). Room for the longest time caption ("Later that day
  at everyone's favorite department store, Big Glutts...", 164 px at that
  size) was kept above every panel, so it held still, low and smaller;
  the most a caption-and-Next had needed under it was kept too; and the
  last panel's two ways out wrapped in the clipping's narrow margin,
  drawing the panel in.
- Now (themes/tienda-overlay.js ClerkScene) each frame is measured for
  itself: room above for its own time caption if it has one (else 20 px,
  CLIP_TAPE_ROOM, for the tapes' ends), its own caption-and-Next under the
  panel (the most it needs that frame, so it settles), and at the end the
  two ways out as a row of their own under the clipping (.td-clerk-actions
  out of the paper, the dialog as wide as the screen: side by side where
  they fit, each its own line where they don't); the photograph as tall
  as the rest leaves, eased from frame to frame (0.35 s). The layer
  centres it. The 420 px cap on smaller screens is gone. The tapes' ends
  ran past a phone's screen and let it scroll sideways: the layer clips
  sideways (overflow-x hidden).
- After, the foldable: 604 x 771 (83%), 11 px above and 15 below; the
  first panel (its caption and "You hand over the order form...") 65%,
  "Moments later..." 74%; the last 592 x 755 (81%), with "Go home,
  confused... with your form" too (both on one row). A Chromebook's
  1366 x 768: 79%, the last 78%. A phone is as wide as it can be (the
  panel 342 px on a 390 px screen), now centred.
- The photographs are 368 x 474, all there is (the storyboard sheets they
  were cut from are 1536 x 1024 with several panels each): larger, they're
  a little softer, under the print's dots.
- tests/e2e-clerk.mjs: the foldable with its large font, every frame on
  the screen, nothing to scroll; with no time caption, the photograph at
  least 78% of the height and centred; the last at least 75%, its two ways
  out under the clipping, the longer way home too.
