## Theme Lab (built): the same game in nine design directions (user request)

Page: `el-cabeza-lab.html` (apps/lab.jsx), built minified. It's a design
exploration, not a new game: nine complete visual systems over the one
chassis and engine, switchable live without touching the game. The nine
(ids in themes/lab/specs.js): 01 Swiss (`swiss`), 02 Monolith (`monolith`),
03 De Stijl (`destijl`), 04 Brutalism (`brutalist`), 05 New Typography
(`newTypography`), 06 Corporate Swiss (`corporateSwiss`), 07
Neo-Brutalism (`neoBrutalist`), 08 Minimal Mono (`minimalMono`), 09
Ultimate Fusion (`ultimateFusion`). (There were ten until 2026-10-16:
Elementarism, the fourth, was deleted, user: "Completely remove the
Elementarism theme. Delete it." Its spec, stylesheet, voice and what
only it drew went with it: the vector move marker, the diagonal planes
under the board, the brushed diagonal plate, the diamond mark, the
diagonal selection frame, the landing streak and the slice curtain; the
directions after it were renumbered. A saved or linked
?theme=elementarism opens Swiss. The second was Bauhaus until 2026-11-10:
the Monolith stands in its place, below; a saved or linked
?theme=bauhaus opens the Monolith.)

Architecture (engine → presentation adapter → config → primitives):
- `themes/lab/specs.js`: each direction as data: colors (semantic
  tokens), typography, spacing, borders, shadows, board, pieces,
  indicator/selection/landing kinds, ground, hud, animation, materials,
  lighting (incl. tone mapping + pitch), audio voice.
- `themes/lab/factory.js`: `makeLabTheme(spec)` returns an ordinary
  chassis theme module (same contract as themes/standard.js). The chassis
  can't tell it from any other theme.
- `themes/lab/paint.js`: every board, ground sheet, piece surface and
  piece mark painted on canvas (no assets). Board painters follow the
  live board size. Ground sheets are laid out in WORLD units around the
  board (right-hand band on wide screens, above/below on tall ones),
  since the camera looks straight down. Every painted texture registers
  a repaint; `repaintWhenFontsReady` repaints once the direction's web
  fonts arrive (canvas text drawn earlier uses a fallback face). Three
  r128 textures have no `userData`: use plain props (`__repaint`).
- `themes/lab/scene.js`: grids as merged box strips (hairline, ink,
  raised De Stijl bars, machined, groove, engraved, thick, crosshair
  ticks, Fusion channels), slab materials, pieces (material + optional
  back-face outline shell + a printed mark on the top face: the
  Monolith's pecked spiral on the Cabeza, glyph letters, stencil codes
  with the square, serials, stickers, ID+coordinate; the Monolith's
  pieces rough-hewn, hewn.js), nine legal-move indicators (red corners,
  a little stone circle, recessed field, hard frames, bullet + rule,
  brackets, pop tile, crosshair, a plate that slides out from under the
  board), black holes/missing squares, and the ground composition
  (sheet, the Monolith's land, Mondrian bars, plinth, offset shadow slab,
  console, machine bed) with a far underlay so the low setup view never
  runs off a sheet (not the Monolith's: its plain is its own). Indicator opacity is the
  chassis's hot/cold value ×2.1 (at ×1 they read as stains).
- `themes/lab/ambient.js`: tone mapping/exposure per direction (flat
  ones use NoToneMapping so whites stay white), the ground, selection and
  hover markers (the chassis itself only shows moves), landing marks (a
  piece mesh rebuilt somewhere new = landed) and capture marks (id gone),
  Neo-Brutalism's hard offset shadows. The marks (fx) hang on the board
  group and turn with it, each drawn round the piece's own squares
  (cols x rows: scene.js puts the piece's w and h on its mesh's userData;
  else counted off its size, PIECE_SCALE to a square), placed at its
  footprint measured in the board's frame. They used to lie in the scene,
  sized off the mesh's box along the scene's axes rounded to whole
  squares: a piece is cut PIECE_SCALE (0.87) to a 1.056 square, so a
  3-long one measured 2.47 squares square-on and rounded down to 2, and a
  turn of 3 degrees widened its box past 2.5 and up to 3, the Monolith's
  ring jumping between the two as the board turned (user's recording,
  2026-11-12: "Why is the selection ring changing sizes?"); a frame round
  a long piece stayed square to the screen while the board turned under
  it. The hard shadows stay in the scene (shade), measured along its
  axes: their offset is the light's. The ground stays in the scene too
  (it doesn't turn when the board turns to face a player), except the
  Monolith's land: a ground carrying userData.land hangs on the board
  group and turns with it, sky and lights too; below.
- `themes/lab/hud.js` + `css.js`: one HUD markup (id, turn number, side
  to move, moves/points/pieces/taken/time, last six moves, result) that
  nine stylesheets compose nine ways; semantic custom properties on :root
  (--bg-primary, --accent-primary, --border-width, --shadow-x, ...);
  the chassis's own UI restyled from the tokens. Compact strip on phones
  (max-aspect 3/2 or < 900px), the turn number floated in a reserved
  column. Session clock/initial counts are module-level (carry across
  switches). Turn changes play the voice's turn cue.
- `themes/lab/audio.js`: ONE AudioContext for the page, made on the
  first gesture (or Begin Game) and kept across switches; eight
  synthesized voices and the Monolith's recorded stone; every sound is a
  short enveloped node chain (zero-start, zero-end), at most 24 at once,
  each released once on 'ended' OR by a timed backstop (headless Chrome
  never fires 'ended'); global volume + mute.

The carry (chassis): `ElCabeza3D` takes `carry` and `carryRef`.
`carryRef.current()` snapshots the game (pieces, turn, points spent,
turn snapshot, pending steps, log, history, holes, missing squares,
variants, winner, opponent, dock roll, camera) plus `settling` (a step
animating or the AI thinking). A mount with `carry` starts from it: no
opening replayed, dock in its corner, masthead relocated, view restored
(or top-down when `cam` is null: "reset presentation"). The engine's own
module state (board size, laws) is untouched by a remount. The lab waits
for `settling` to clear (≤ 4 s) before switching. The chassis also hands
themes a read-only `game` object in useSetupExtras (currentPlayer,
stepsUsed, turnBudget, log, status, winner, turns, selectedId,
hoveredId, pieceCount ...).

Lab controls: picker (01–10, swatches), ‹ › and [ ] step, 1–9/0 jump,
Random, Full screen, Hide controls · H (every world's H since
2026-11-30, chassis/idle-fade.js: in a game; H, Esc or four fingers bring
them back; 05-camera-input.md), Sound on/off (M) + volume,
Reset presentation (view + interface, never the game), Return to game,
L toggles the panel, Esc / outside press closes it. The theme is kept in
?theme= and localStorage. Each switch shows a short curtain in the new
direction's colours and transition language (wipe, rise, bars,
slam, set, flap, pop, fade, machine): its number and name, and under
them the first half of its materials line (to the ";"). The name block
is as wide as its words but never wider than the screen less 16px a
side, and both lines wrap, balanced (2026-11-11, user, a phone
screenshot of the Monolith's, its description one line running off both
sides: "The description needs to wrap. As you can see, staying a single
line, it runs it off both the left and right side, and all the ones in
the lab need to be checked for this."; it was `white-space: nowrap`, and
on a 360 to 412 phone the Monolith's, De Stijl's, Corporate Swiss's,
Ultimate Fusion's and, at 360, Swiss's ran off; an explicit `width:
max-content`, since a block set at left 50% otherwise shrinks to half the
screen). The line is translated whole, then cut (`t(materials)`): the
language tables know the whole line, and the cut half had stayed English
in Spanish and Vietnamese for all but the two without a ";". e2e-lab:
every direction's card on a 360 phone, in English and Spanish, 8px clear
of the edges, the long ones wrapped, Spanish translated.

Test: `tests/e2e-lab.mjs` (state identical across all nine switches,
mid-turn; play continues; switch during a step waits; the nine differ in
faces/accents/HUD; every control; sound starts only after a gesture and
releases its voices; phone compact HUD, no sideways scroll; the Actions
counter's words at least 4.5 to 1 against their plate or the page behind
them in all nine).

The Actions counter's words take the direction's --text-primary, so a
direction whose text is light over a light board loses them: Ultimate
Fusion's bone on its concrete and composite (2026-10-29, user: "Yes, fix
the Ultimate Fusion label"; about 3 to 1 in the test's view). Its counter
and the unused-actions note now sit on the machine's own plate, as its
read-out does (css.js CHROME.ultimateFusion: #1F1F1F, a 2px bone rule, a
4px hard shadow), the counter at bottom 16 (clear of End turn / Undo,
measured 8px on desktop, 18 on a phone), the note lifted to 56 over it,
and on a phone the note over two balanced lines (its wide Martian Mono
was cut short with an ellipsis on one). The other eight read at 8.8 to 1
or better bare.


The read-out's parts keep their own card's room (2026-10-31, user, with a
crop of Neo-Brutalism's move log, 12 down to 07, each number against the
card's thick left border: "the numbers in Neo-Brutalist are sitting on the
border; there should be buffer b/t the two."). HUD_BASE reset the move
log's list margins and indent as `.lab-hud .lab-log { margin: 0; padding:
0 }` and the stats' as `.lab-hud .lab-stats { ...; margin: 0 }`, both at
(0,2,0), above the (0,1,0) of a direction's `.lab-hud > *`, the rule that
makes each part a card with its padding and the space under it. So in the
five directions that draw cards (Neo-Brutalism, Brutalism, De Stijl,
Corporate Swiss, Ultimate Fusion) the log had no inner padding at all, its
numbers 0.5 to 2 px inside the border, and in the two Brutalisms the stats
card sat straight on the log card. The resets are at no weight now
(`.lab-hud :where(.lab-log)`, `.lab-hud :where(.lab-stats)`), so a
direction's own card rule wins and the others still lose the list's
defaults. A direction setting a part's spacing on purpose does it at
(0,2,0). Test: e2e-lab's
desktop walk through the nine (the log's numbers at least 6 CSS px inside
an edged card, at least 4 between the stats card and the log card when
both are bordered). Shots before and after in the scratchpad lablog/.

Put down in play, the turn alone (2026-11-20; user, a phone screenshot
of Neo-Brutalism in play, the lab's bar and the read-out under it
circled: "When in gameplay, this menu, when minimized, should be
smaller. Much smaller. Well, like maybe half the size of what it
currently is, and then if you tap on it, then you can expand it out.
It's just taking up too much screen real estate at this point."). In
play the read-out was already put down, half size under the bar
(hud.js data-compact "small", scale 0.5; a tap, or the mouse over it,
brings it up full size, "open", down again by itself after 12 s, but
never from under a name being typed in it: below, 2026-12-27); half
again by scale alone would be unreadable, so put down it now shows less:
whose move it is and the turn's number only, as wide as they are, a
small down-arrow after the words saying there's more (css.js HUD_BASE:
`.lab-hud[data-compact="small"]`, width max-content, every part but
.lab-turn and .lab-big display none, the turn's line unwrapped, ::after
"▾"; De Stijl's turn card is a grid, so there the arrow sits at its top
right). The theme, the numbers, the rules and the moves come up with it,
as before. On a phone-sized or near-square screen (880x914 like the
user's), the bar and the read-out together went from about 442x149 px
(134 to 191 tall across the nine) to 315x78 (67 to 89): half the height,
about 40% of the room. The lab's bar itself unchanged. tests/e2e-lab.mjs
(phone: four looks put down, the turn alone, about 25 px tall; a tap
brings up the numbers and the rules; a tap puts it down);
e2e-change-rules.mjs's labRules brings the read-out up before its rules.

Brought up, there to be read (2026-11-20; user, De Stijl's read-out
brought up on the near-square phone, the rules a small card in a wide
black field: "When it's maximized, though, the text should be bigger
too. It's still really small. There's a lot of menu space, but there's
no text taking up that room. I mean, it's there to be read. When you
want to make it go away, you make it go away, and then you don't have to
worry about it. But when you pull it up and you want to see it, you have
to be able to read it."). In the compact layout (css.js HUD_BASE), the
rules brought up (`.lab-rules[data-open="true"]`) no longer stop at 420
px but run across the read-out, and are zoomed, each look's own type and
spacing together: 1.3 on a phone, 1.7 where the screen is 600 px or more
each way (a law 13px to about 22, the card 420 px to about 770 to 860 on
an 880-wide screen), the numbers (.lab-stats) 1.35 there too. (First
1.15, 1.45 and 1.2; then the user: "I think we should maybe make the
text a little bit larger even.") The
rules' list keeps to the room below it on the screen (hud.js LabRules:
its max-height over the zoom, the 140 px floor counted on the screen).
A phone on its side keeps the phone's 1.3 (600 px tall at least for
more); there, as before the change, the list's floor runs it a little
past the foot. tests/e2e-lab.mjs (phone: brought up, about a third
larger; then 880x914, De Stijl: 1.7, across the read-out, the numbers
larger, all on the screen).

Clear of a camera in the screen (2026-12-26; seen in the user's recording
of De Stijl on a phone in full screen, a game over: 03 and the arrows
over the read-out's first row, the turn's number under them; asked "Want
me to move the Lab's read-out down below those buttons on those
phones?", user: "Yes"). The Lab's bar comes down below a camera
(env(safe-area-inset-top), 58 px there), and the read-out, set up and
with a game over, didn't: HUD_BASE's two `top`s now add it, 76 px on a
wide screen and 58 on a small one. In play it was clear already, placed
off the bar's own foot (hud.js place). But there it went to 12 px from
the left whatever the camera did, so with the phone on its side the
turn's number was in the camera's strip: it lines up with the bar's left
edge now. The same place as before on a screen with no camera in it.
tests/e2e-lab.mjs, the part "camera" (Chromium told of a camera:
Emulation.setSafeAreaInsetsOverride): in play, brought up, on its side,
and a game over in all nine; then no camera, 58 px as ever. The test
runs by parts now (`node tests/e2e-lab.mjs phone camera`). The title
before a game, large at the top, the same: under the bar's buttons there,
it now stands below them on an upright phone (css.js,
`[data-masthead="setup"]`: the chassis says the title's phase, "setup",
"fading" or "relocated"; 6vh as before where that's lower).

A game over, the board makes room for it (2026-12-27). Moved down there,
the read-out lay over the board's two far rows, where the winning Cabeza
stands (it had just fitted above the board; five of the nine were over it
already, New Typography's over half of it). On a phone the whole 3D
picture now glides down, the board as large as it was, till it stands
clear below the read-out, as far as the buttons at the foot let it, and
goes back for the next game: the chassis's boardBelow (the room the phone
bar's layout has always made, viewInsetsRef, its aim apart from its size:
three.current.aimView), asked by the read-out (hud.js). Not on a wide
screen, where it's beside the board. The finished read-out takes the
phone's whole width in every direction (New Typography's and Minimal
Mono's kept a narrow column and ran far down), and the page under the
board carries on past its painted sheet (scene.js, 1.35), whose end came
into view at the top. tests/e2e-lab.mjs "camera": the whole board in view
below it in all nine; back for the next game.

The game's name on the page (2026-12-26): Swiss's page and New
Typography's have it set large beside the board, El Cabeza or Cabeza Nova
as the title says (rules-access.md, The title says which game it is;
paint.js nameThePage). New Typography's Cabeza Nova is as long as the red
bar beside it, a little smaller than El Cabeza, which at that size ran up
into the title in the corner.

The pieces, a picture for every one (2026-11-20; user, De Stijl's list
brought up on the phone, each count at the far end of a wide column:
"Need to possibly bring the piece amounts closer to the piece itself.
Having the columns is that wide, it kind of makes it difficult to parse
the information."; of mock-ups, "I want to incorporate a little 3D, not
fully 3D, just a maybe isometric view of each type of piece with its
name and it's showing the amount on the board"; then "Let's just go with
option 3. So I assume if I chose 5 Opas, it'll have a 5 thumbnails of
Opas. Will that work? I guess you could always scroll just to see if
there's like a bunch that didn't fit on the screen."). In all nine,
LabRules (hud.js) lists each kind by its name, then a still of it for
every one of it on the board, side by side on one line, never broken
over two (user, of the first try, which wrapped them: "Pictures
shouldn't wrap ... They all have to be in their own row. So if there's
so many that the copies for a particular piece won't fit, then just
move that whole section down to the next line. Keep in mind, this new
menu style needs to work on regular slab phones, foldables, and
desktop."): a kind wider than its column takes the whole width, on a
line of its own below the kinds before it (hud.js measures each kind's
name, pictures and number against its column, on every render and when
the list's width changes, and sets data-wide; css.js spans it across);
wider than that too, its pictures overlap evenly to fit (each but the
last in a box that may shrink, the picture spilling over the next), the
last whole, the number after them; the list scrolls, as it did. The
number only where it isn't the standard game's (×5, marked * and said,
in the accent); a kind with none, one faint picture; no pictures yet,
the number. The stills: reality-gate.js isoPictures, by the look's own
buildPieceVisual (the factory hands the read-out `look`), isometric (an
orthographic camera down the board's diagonal, 35° from above, every
edge parallel), lit as the setup's stills; sizes true to each other among
the game's kinds (the largest fills the 176 px square, the smallest
brought up to 62% of it), each as tall as the others and as wide as its
piece and a little room either side (the space between copies), all
standing on one line. Drawn once a look and a set of kinds,
in a short-lived WebGL context, while nothing's asked of the screen
(requestIdleCallback, 2.5 s at most; straight away if the rules are
brought up first), and kept. In the side whose pieces read on the look's
page (hud.js pictureSide, the two sides' colours' contrast with
bgPrimary; in most looks one side's pieces all but vanish there): Dark's
in Swiss, Brutalism, New Typography, Neo-Brutalism and Minimal Mono;
Light's in the Monolith, De Stijl, Corporate Swiss and Fusion. A pale
metal piece (Corporate Swiss's, with nothing round it to mirror, dark
grey on navy) is given a plain bright room to mirror. Layout (css.js
HUD_BASE .pcs): as many columns of at least 15em as fit (two brought up
on the near-square screen, one on a phone or beside the board), each row
a line of the name (at least 4.6em), the pictures (3em tall), the
number. (Nothing is
captured in this game, user: "Pieces don't get captured in this game.":
a game's numbers stay as they began.) tests/e2e-lab.mjs: on a
Chromebook's screen, all nine (the pictures drawn, one a piece, faint for
none, in the side that reads, contrast at least 1.8 against the page,
Neo-Brutalism's pink on mint the lowest at about 2.1); five Opas a side
on two slab phones (390x844, 360x780), a foldable's cover screen
(344x882) and its open one (880x914), a laptop (1366x768) and a desktop
(1920x1080): five and ×5, every kind's pictures on one line inside its
row and the list, the Opas overlapping where even a line of their own
is too narrow; with two columns, the Opas on a line of their own across
both; the last reached scrolled to it, on the screen, nothing off the
side.

The rules above the moves, larger on a big screen (2026-11-11, user, a
screenshot of the Monolith's read-out brought up, its moves then its
rules: "On desktop / Chromebook / large screen, this text is too small &
difficult to read. Also, the rules should be on top and the movement
listing beneath. This should be consistent across all similar menu types
(I'm thinking only just Lab worlds)."). In all nine (one component,
hud.js): the Rules line (LabRules, in play) comes before the moves
(.lab-log), set off from them as from the numbers (`:where(.lab-hud
.lab-rules + .lab-log)`, a margin, padding and the look's rule, at no
weight, so the five card looks keep their cards). On a computer's or a
Chromebook's screen (BIG_SCREEN, `(min-width: 900px) and
(min-aspect-ratio: 1501/1000)`, the complement of the compact layout) the
rules and the moves are a quarter larger (`zoom: 1.25` on each: every
look's own type and spacing scaled together; the read-out's width kept,
lines rewrapped; a law 13px to about 16 on the screen, Minimal Mono's
11px moves to about 14). Brought up there, the read-out fits the screen:
taller than the room under the lab's bar, it scrolls as one, the rules
then the moves (LabHud's layout effect, every render; a scroll box only
when it must, as one clips the cards' shadows; back to its top when put
down; the wheel over it scrolls it, the board's zoom listens on the
canvas only). The rules' own list then has no height of its own; on a
phone (the moves put away) it still scrolls within the room below it, as
before. At 1366x768 all nine scroll a little (Brutalism's numbers alone
reach 494px); at 1920x1080 Swiss, the Monolith and Minimal Mono fit whole,
the two Brutalisms scroll about 50px. Other worlds have no such panel
(their rules are in the corner menu, chassis/corner-menu.js; their moves
in their own logs). Test: e2e-lab, the read-out on a Chromebook's screen
(1366x768, all nine: the rules above the moves, a law at least 15.5px and
a move at least 13.5 on the screen, the read-out within the screen, the
last move reached scrolled to its foot).

### The Monolith (02, in Bauhaus's place; 2026-11-10)

User, with a picture (great dark stones standing and leaning on a cracked,
barren plain at dusk, a crescent moon, a long shadow coming at you) and a
long pasted conversation about Muley Point's jointed rock and "imposing
unreal topography & terrain ... as if being viewed from ground level",
"2 contrasting color palettes ... like a natural board game": "I want to
replace Bauhaus with a something like this", then "again, we're getting
rid of Bauhaus and replacing it with something imposing & neolithic
monoliths". Of its sound: "I want the sound palette to be
non-synthesizer generated. I want real massive: thud / boom / scraping
sounds that follow the implementation instructions previously outlined,
per weight dictating pitch, etc." Seeing the first of it: "No, the
blocks, themselves need to be rough-hewn, not perfect looking."

- The sides are the land's two stones: Basalt (dark) and Sandstone
  (light), side-names.js; the dots basalt's grey and sandstone's sand,
  its corner calls the moon's light and the dusk's (points-glow.js).
  Cinzel (inscription capitals) over Alegreya Sans. Tokens: night-stone
  #14161C / #1C1F27 / #22252E, bone #E9E4D8, the dusk's ember #D98C5F,
  moonlight #8EA2C4, sandstone gold #C7A06A. Words: "Leave the stones",
  "Raise the stones", "Carvings", "Old ways", "The stones keep their
  silence.", "Set in stone." (es/vi in i18n).
- The land (themes/lab/monoliths.js, rockforms.js; all of it painted and
  modelled there, from fixed seeds, the same land every visit). Then
  (user): "I don't want just the board to spin ... when you rotate the
  board the entire 3D world rotates instead of just the board"; "the
  board to be chiseled into the surface of the ground"; "the megaliths of
  all different shapes that represent the different types of pieces in
  the game to be represented in the landscape ... natural formations of
  rocks ... like a natural landscape you feel like you're in"; "not just
  the five shapes, though"; "make the background ones more varied, and
  make sure that all the different shapes of the pieces, including
  Cabeza Nova, are represented".
  - It hangs on the chassis's board group (ambient.js: a ground with
    userData.land goes on t.boardGroup), as the den's room and Luna's
    ground do: the chassis turns the board, never the camera, so the
    whole place turns with it, sky and moon too. The key, fill and back
    lights are turned with it every tick (land.tick: their chassis
    positions, taken on the first tick, turned by the board's turn; put
    back on dispose), so a shadow stays where it falls and the painted
    long shadows always agree with the light. (So the dusk is low over
    Dark's end in the land: from Light's end you look into it, the
    stones dark against it and their shadows coming at you; from Dark's
    end it's behind you and warms every face toward you.)
  - The board a part of the ground (2026-11-10, user: "Make the board a
    seamless part of the ground"; "Right now it looks like an actual game
    board is just placed on the ground, but I want it to look more like
    ... a part of the contour of the earth itself, with the symmetry of
    the lines, albeit extremely crooked and jagged, chiseled into the
    ground itself"; and a list to keep in mind: "Prehistoric stone
    wilderness. Alien sandstone landscape. Ancient eroded badlands.
    Surreal geological formations. Fossilized-looking terrain. Desolate
    stone wilderness. Monumental natural sculptures. Sharp, fractured
    rock surfaces. Irregular geometric rock structures. Polygonal stone
    formations. Jagged ridgelines and fractured plateaus. Massive angular
    boulders. Naturally sculpted stone corridors. Interlocking rock
    formations."). monolith-ground.js:
    - The chassis's slab, its outline and the theme's grid hidden every
      tick (HIDE: ec-slab, ec-slab-edges, ec-top-ring, ec-grid; the
      chassis remakes them on a resize). Clicks never used the slab (a
      plane), so nothing else changes.
    - A plateau of polygonal plates round the board (plateField: a
      Voronoi of points on a jittered grid, some dropped away from the
      board so the plates come in every size; each convex cell taken in
      for a crack, its top a little tilted, a bevel broken round its rim,
      walls down to the crack's floor; now and then one split in two,
      one gone (a pit, never near the board), one stood up as a block).
      They rise from a step over the floor to 0.7 at most toward the
      plateau's edge (ledgeLine P out from the floor), then broken blocks
      sit on the slope down to the plain (groundAt, now the crack's
      floor at -0.5 under the plateau). One rock, shaded flat
      (rockMaterial over slickTexture: no way to it, as a flat of rock
      has none; the land's stone texture laid flat showed its streaks).
    - The board's floor: every plate the board and its set-out bench
      meet (floorRect: the slab and BENCH_GAP + BENCH_ROOM at each end,
      chassis/set-out.js), level at 0, no crack between them, so its edge
      lies out among the plates, as irregular as theirs. Its colour
      (plateColour) a pale slickrock both stones read on, going over to
      basalt toward Dark's end and sandstone toward Light's further out,
      a hint of each even under the board.
    - The grid chiseled in (grooveSheet: a canvas over the grid, clear but
      the grooves, laid at 0.003): each line cut in runs of a square or a
      few, each its own way (user, of the zigzag that came first: "It's
      like sawtooth. We're not looking for sawtooth. It's just kind of
      like sometimes there can be one with like a long, kind of slightly
      arcing crack. As long as the overall grid is adhered to, there can
      be more variety in how the cracking or the chiseling is done"):
      `arc` a long crack bowing gently to one side (2 to 5 squares), `chisel`
      a clean cut near straight, crisp, its fresh stone plain, `worn` a
      wide soft shallow stretch wandering a little, `kinked` a crack that
      turns once to thrice, each leg straight, `step` a cut that steps
      aside partway as along a fault, `fine` a narrow dark crack ragged
      only up close (never on the border). Each run starts where the last
      ended and heads for a new offset near true; width and look blend
      across the join; now and then a second crack splits off alongside
      and back. Never much more than a tenth of a square off true. Wide
      and narrow, the border's wider; fresh paler stone round it
      here and there where the skin broke, a shaded wall, a dark core, a
      lit wall (the moon's light from +x, +z; it turns with the land, so
      the painting always agrees with it); chipped lips, a spall now and
      then, a pit at each crossing (where the two crooked lines cross, not
      where a straight grid's would), hairline cracks off into the squares;
      the two goal rows a shade darker. Built again with the ground when
      the board changes size.
    - Weathered (2026-11-10, user: "The ground should look, I don't
      know, more messed up. I mean, more cracks, I guess, hairline
      cracks, just all the, you know, sort of weathering and erosion sort
      of effects you would see in this type of environment."). Two
      layers. The plates' tiled texture (slickTexture, a tile every 4.5)
      carries the fine, many-times weathering: crazing (a periodic net of
      hairline cracks, strong in patches and faint between), sixty
      wandering hairline cracks with a lit lip, small sandy pans with a
      rim dark on one side, lichen, salt. Its lines are 1.5 to 3 texels
      wide at 1024 (they were 0.7 to 1.6 before, and a line a texel wide
      is averaged away by the mipmaps at play distance: that's why the
      floor read clean). And one sheet that doesn't repeat, over the
      floor and 2.6 past it (monolith-ground.js wearSheet, 96 to a unit,
      46 on phones): long fractures, jagged and branching, a dusty halo,
      a dark core and the lip facing the moon lit; patches of crazing;
      the skin flaked off (exfoliation) in ragged steps; pans with sand
      in them; sand drifted against the floor's edges; varnish, rust and
      salt stains; lichen in clusters; over the board itself the lot
      fainter (to 0.55 to 0.7) so the squares and the pieces read. The
      plates' material (monoliths.js plateMaterial) multiplies the rock by
      twice the sheet's colour, by its alpha, where a face looks up and
      not down a crack: mid grey leaves it be, and the stone keeps its own
      colour under the rest. Built again with the ground.
    - Black holes and missing squares cut into the floor (scene.js
      carvedPit, the Monolith's only): a jagged pit at 0.005 (the other
      directions' discs stand at 0.058 over their slabs), a hole ringed in
      ember. The rim is a band, a ShapeGeometry with the pit's outline as
      its hole; its outer edge is kept at least 6% past the pit's at every
      angle (same 22 angles). jagged()'s wobble reaches 21% out (its % binds
      after the *), and where the pit's edge poked past the rim's, earcut
      couldn't cut the hole: the rim came out a whole disc 0.0002 over the
      pit (a five-thousandth of a square), the two fighting for each pixel
      (on 17 of 100 squares on a 10x10 board, 42 of 182 on 13x14): a pale
      disc, the black flashing through as the camera moved (user's
      recording, 2026-11-12). tests/e2e-monolith.mjs puts a hole on every
      square and checks no rim's triangles cover its pit's middle.
    - The plain beyond, polar rings out to R_OUT (170), past the sky
      (150); the fog (40 to 148) takes the edge.
  - Every piece's shape stands in it as natural rock (PIECE_FORMS: the
    standard five and Cabeza Nova's ten, each from its cube layout,
    engine/anomaly.js's, or a disc on edge): the Flaco and the 1x3
    fallen, the 2x3 a standing slab, the Turrito on a pedestal worn
    narrow under it, the arches upright, the Cruce on its stem. Each
    side's set behind its own end, within 1.25 rad of it: basalt beyond
    Dark's, sandstone beyond Light's, faced to the board. A weak device
    (quality() detail 0; SwiftShader counts) gets each shape once,
    sides alternating.
  - Between and beyond, other rock (OTHER): capped spires (hoodoos),
    fins, a slickrock dome broken into facets, balanced rocks (an angular
    block on a worn pedestal), massive angular boulders fallen together
    (polytope: a random convex block, broken on every side), a free
    arch, jointed shelves (Muley Point's), corridors (two walls, a
    narrow way between, their tops ragged) and a jagged ridgeline, 62 to
    112 out; mesas, buttes and ridgelines on the horizon, 112 to 150 (166
    at most).
  - rockforms.js: each formation a distance function (rounded boxes,
    ellipsoids, columns, smooth unions; a piece's from its cubes,
    cubesSdf), weathered (fracture planes cut first, then wear in two
    scales, bedding (strata), joints, a notch at the foot), meshed by
    surface nets, its ambient occlusion and its colours (STONE palettes:
    bands, desert varnish, lichen) baked per vertex, its map laid on
    triplanar in its own frame (rockMaterial; stable while the land
    turns), shaded flat (broken stone's facets).
  - Long shadows painted on the ground away from the dusk, stopped short
    of the platform (shadowRibbon); rubble and scree (three hewn shapes,
    instanced, coloured each).
  - Built after the land comes up, a few formations at a time (about
    28 ms of work, then the next on a timer; each lot merged into one
    mesh), so a switch to the Monolith never stalls; group.userData.ready
    and .stats (buildMs, vertices, batches) say when and what. Measured:
    a computer 52 formations in about 0.7 s of work, 91k rock vertices;
    a weak device 30 in about 0.2 s.
  - The sky dome (the dusk low over Dark's end, -z; night over the rest,
    stars, low cloud; never fogged or tone mapped, drawn first), the
    crescent moon low over Dark's end, a little right of a player's
    line, its bearing kept clear of rock (planLand underMoon: it's a few
    degrees up and drawn under everything, so a formation on its line
    hid it); the fog set on the scene while it's mounted (ambient.js
    puts the one before back).
- The camera: Player view at pitch 1.12 (lower than the other eight, so
  the land comes into the top of the picture), down to 1.45 by dragging
  (ground level), and free to walk the land (theme.freeCamera: reach 20,
  the camera kept in x, z within ROOM_HALF (24) and above ROOM_FLOOR
  (0.9), a box in the board's frame, so it turns with the land). Every
  rock stands outside it or under its floor: the tall ones from
  ROOM_CLEAR (37) out, past the box's corners; nothing of the ground or
  the rubble inside it rises past its floor (e2e-monolith looks at every
  point of the ground, rock and rubble).
- Rough-cut stones (roughcut.js; user, first: "No, the blocks, themselves
  need to be rough-hewn, not perfect looking"; then: "The pieces on the
  board must be more rough cut than they currently are", and "Remove the
  spirals off of the cabeza pieces. They look stupid."): every piece, the
  odd-shaped ones too, cut out of its own cubes as the land's formations
  are (cubesSdf, set a little in from its box so its lumps have room both
  ways), broken along a score of planes (its corners off unevenly, long
  facets down its arrises, each face split into facets off true, more on
  a bigger face; a bigger stone in bigger pieces), pitted, its breaks
  fresh (a third as worn as the skin no break touched: rockforms.js
  weathered `fresh`), bounded by its box (never past its squares), meshed
  by surface nets, its arrises then put back sharp (roughcut.js sharpen: a
  point where two or three of its planes meet, its breaks or a break and
  the block's face, goes onto all of them the least way; the mesh alone
  rounds them off by a cell), shaded flat, its
  colours baked per point at its own scale (stoneColour: bands, varnish,
  lichen, its hollows darker, flecks); its grain laid on from three sides
  in its own frame (stonePos, stoneNrm: it rolls with the stone). The
  Cabeza a round stone cut the same way, bare (the petroglyph mark gone).
  Cut once per piece and kept (scene.js stones, up to 96): a piece built
  again gets the same stone turned: the roll's turn on its last one
  (the chassis hands back the rolled mesh; hewn.js snapTurn), then its
  last turn alone, then whichever of a cube's 24 puts its cubes where they
  are now (roughcut.js turnTo: an undo, a replay); none fits, it's cut
  afresh. About 3 ms a cube's stone, 11 the Opa's, 15 a Hombro's, at a
  computer's detail. (The last round's flakes and baked tints on hewn
  boxes are gone; hewn.js only makes the land's rubble now. The piece
  maps still tile without a seam, paint.js `wrap`.)
- Its marks: the hearth for a legal move (below), an ember ring round
  the chosen piece (its radius half the piece's longer side in squares
  plus 0.16, whichever way the board is turned: ambient.js above), dust
  on a landing, the capture's ring where a piece was taken. (paint.js monolithSlab, the slab's painted face, is still the
  board texture the chassis makes, but the slab it's on is hidden.)
- Its move marker, the hearth (user, of the five below: "Let's do dressed
  margin with a subdued firelight."; spec indicator "hearth",
  monolith-markers.js): the dressed margin, and over it the firelight at
  0.42 of its strength, its flicker 0.6 as wide, its embers 0.4 as many
  and rising three quarters as far (the glow drawn after the margin, so
  the band's lit too); a crush, the margin's ember band and cross with
  the crush's firelight, subdued the same. All of it drawn at three
  quarters (MARKER_LEVEL 0.75; user: "Dim the move markers on monolith by
  25%."). It replaced the little circle
  of seven standing stones (lit, sandstone gold; a crush in ember with a
  capstone), gone from scene.js.
- The ring in the board's middle at every move (user: "Whenever any piece
  move, this ring shows up. Why does it do that? I don't think I like
  it."): the capture's ring (ambient.js burst "capture"), fired by
  mistake. A roll or a slide carries the moving piece's mesh off the
  pieces' group onto its carrier till it lands, so it went missing from
  the group, which read as taken; and its place had been measured the
  frame its mesh was built, before the renderer had given it a world
  matrix, so the board's middle. Now a piece is taken only once its mesh
  is gone from the scene (looked at every frame), and footprint() brings
  a mesh's world matrix up to date before measuring. Sampled frame by
  frame before and after (a phone, two rolls): the ring at 0,0 through
  each roll, then none; a real capture (a second Cabeza, so the game
  goes on) still rings where the Cabeza was. tests/e2e-monolith.mjs.
- Five move markers it was chosen from (user: "the potential move
  placement markers when you select a piece, I don't like those on the
  monolith. Show me 5 other options what we can choose. Something that
  might be thematic."), themes/lab/monolith-markers.js, tried with
  ?marker=NAME on the Lab's page (markerKind; scene.js buildMoveIndicator
  takes it for the spec whose ground is "monoliths"); the standing stones
  stay the spec's until the user picks. cupring (cup-and-ring marks: a
  cup pecked in each square, two rings, a channel back toward the coming
  stone, cup to cup along a long one), hand (a red-ochre hand stencil, as
  in the Cueva de las Manos, one a square, the fingers the way the stone
  goes), fire (a pool of firelight, flickering, embers rising), beam (a
  pale shaft of light on the square, its floor lit, dust turning in it),
  margin (a mason's drafted margin round the footprint, the chisel's
  strokes across it). Each crush drawn out to the corners and past the
  edges, where the Cabeza under it leaves rock showing: three rings and
  four corner cups glowing; deep red sprayed wide, a hand at each corner
  reaching in; a hotter, wider pool with the cracks glowing; the shaft
  red, the last of the sun; the margin in ember with a cross cut corner
  to corner. Each still tried with ?marker=NAME (the hearth's parts too:
  margin, fire). Painted once on canvases at 300 px a unit (a carving's depth
  a height field, its normal map lit by the moon; the paint and the
  glows plain), kept per kind, footprint and crush for the page; a
  material's userData.k its share of the chassis's opacity, userData.flick
  a flicker its tick sets (scene.js setOpacity, tick).
- On a phone the Lab's bar sits over the top of the screen, where the
  game puts its own notes (the check alert, its Show again chip, its
  note, the replay's bar); user, a Monolith phone screenshot, the bar
  over the chip, circled: "We have some menu overlap here that needs to
  be addressed." css.js, compact: --ec-shell-top set under the bar, so
  those come down below it; the chip, up all turn, on the bar's own row
  at the right, small, its words on two lines if the row is narrow
  (e2e-check-alert: the Lab on a phone).
- The HUD a stele: the turn number cut into a standing stone (incised
  figures, an ember edge), the rest carved small over the land with a
  shadow under every word; the Actions counter and note on slabs of their
  own (bone words bare over the lit plain could go under 4.5 to 1). The
  curtain: the dark comes down and the name rises in it ("rise").
- Sound: real stone, recorded (09-audio.md, the Monolith's voice). Slides
  glide, nothing struck (chassis theme.slidesGlide, as the wooden sets'
  woodPieces). Credited on the About card (spec.soundCredits;
  assets/monolith/src/CREDITS.md).
- Test: tests/e2e-monolith.mjs (served over http; the weight rules, the
  layout of the recordings; the land, at a weak device's detail and at a
  computer's (?quality=high): on the board group, every part there,
  every piece's shape (on both sides at a computer's), the other kinds,
  the board a part of the ground (the slab, outline and grid hidden, the
  floor level at 0 under the board and bench, the grid chiseled over the
  board), the fog, nothing in the camera's room (the plates too);
  turned, the lights turned with it; the rough-cut pieces (uneven faces,
  corners off, nothing past their squares, shaded flat, their own
  colours, the Cabezas bare) and a roll keeping one's shape, the
  recordings fetched and decoded,
  landings by face, weight and fall, rolls silent, the Cabeza's glide,
  the credits, old Bauhaus links). The channel picture
  (assets/den/channels/lab-monolith.jpg) is the low view from Light's
  end, nearly square on (the moon turns with the land: further round,
  it leaves the picture), shot once the rock is all built
  (tools/channel_shots.mjs `ready`).

## The read-out brought up: a name typed in it, and its rules' foot (2026-12-27)

Found by CI's browser tests (run 52044968362, slow enough to be caught by
it) and by looking further at what that showed; nobody had said so.

- It took a name with it. Brought up by a tap it folds away after twelve
  seconds with no press on it, and by the mouse as the mouse goes off it.
  Save as preset's name is typed in it, and the on-screen keyboard's keys
  are no press of the page's: "Friday" typed at a letter every two seconds,
  and the field, the name and the read-out were gone. Now never while
  something's being typed in it (hud.js, typingIn): the twelve seconds
  (UP_S) begin once the cursor's out of the field, or the board's been
  pressed with the cursor still in it; the mouse gone off it meanwhile,
  four (SAID_S), long enough to read that it's saved.
- It lay under the corner buttons (z 11, theirs 12): on a laptop or a
  phone, a press on the middle of Save as preset was one on Other
  realities. Brought up it's over them (13, css.js); put down it's clear of
  them.
- The wheel turned over its rules moved nothing on a laptop, in every
  direction, though the read-out was up to 580 px longer than the screen:
  the rules' list has overscroll-behavior: contain (so a phone's scroll
  stops at it), and a scroller with nothing to scroll of its own still
  keeps the wheel, or a finger, from what it's in. e2e-lab had set the
  read-out's scrollTop "as the wheel would". Where the read-out scrolls as
  one the list is no scroller now (overflow visible).
- A phone on its side, in New Typography, Minimal Mono and De Stijl: the
  numbers take most of the height, the list was given its least (140 px)
  all the same, and Change rules and Save as preset, at its foot, were off
  the screen. With less than that to give, the whole read-out scrolls as
  one there too (data-whole). New Typography and Minimal Mono keep a narrow
  column with the rules laid wider over the board, and a scroller cuts off
  what's wider than itself: scrolling as one, theirs is as wide as the
  rules and what's above them keeps its column (css.js narrowRules).

Looked at once in all nine directions, every rule on, on a phone (393 x
860, and on its side), a tablet (768 x 1024), a Chromebook (1280 x 720), a
laptop (1366 x 768) and a desktop (1920 x 1080): both links on the screen
and every part of each its own to press. Tests: e2e-lab "foot" (a laptop's
wheel, a finger on a phone on its side, two directions each) and "readout"
(the wheel, all nine); e2e-keyboard "stay".
