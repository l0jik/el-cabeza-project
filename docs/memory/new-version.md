## The new version (`singularity/`)

El Cabeza and Cabeza Nova built again from nothing: TypeScript, three.js of
today, Preact, Vite; the same rules, computer player and twenty worlds, no
story. Its own documents are the place to look: singularity/README.md, and
in singularity/docs/ ASSESSMENT.md (what was decided and why), FEATURES.md
(every feature of the old game and how far it's come: 377 rows), WORLDS.md
(how to write a world), TESTING.md, PERFORMANCE.md, AI.md and spec/ (how
the old game behaves). The old game is in the folders above it; nothing in
either depends on the other but the tests that compare the two. The website
has both ("The website", below).

### Where it came from, and that it's here now (2026-12-31)

It was begun 2026-12-30 in another of the user's sessions ("Pivot arrows
and movement markers", branch claude/dreamy-darwin-zvtbui), from this
branch's last commit (29076fa), so all that had been asked for here was its
starting point. User, 2026-12-31: "look at all the other code from today.
I'm getting confused here. There's multiple code sessions happening. Look
at all the ones for El Cabeza and make sure that all of the changes that I
accidentally put into other code sessions are all incorporated into the one
we're currently in." That was the only other session with work on the game:
48 commits, all under singularity/, brought in whole (this branch moved
straight on to its last one, 5fe1d70, nothing to resolve). It goes on here.

**It's the game the user plays.** Asked about Futuris's background, I showed
them "today" on the website's version, and they had to say so with a
picture: "The current game that I'm playing does not show them at all."
How to tell the two apart in a picture: the new one has the world's name and
the rules in a line under the title, a loudspeaker, a grid and a menu at the
top right, and at the foot a panel, "Your turn · Choose a piece", with an
End turn button; the old one has the corner badge, the ruleset read-out and
the points' lamps. When they speak of "the game", look here first, and say
which one is meant.

**What a reply to the user ends with**: two links, the play page and the
app's download, with its version. Not the long list of the older game's
pages, which every reply here had ended with since the days when that was
the game (user, 2026-12-31: "why are you showing me all the links like
before? I thought that in the other chat you were giving me the APK to
either play it live or to download the APK, and now we're getting all the
links again like the old way"):
`**Play:** [El Cabeza](https://l0jik.github.io/el-cabeza-project/new/) ·
**App:** [download version N](https://github.com/l0jik/el-cabeza-project/raw/claude/artifact-code-update-u6amyw/singularity/download/cabeza-singularity.apk)`
Until 2027-01-02 the first was the play page on claude.ai
(https://claude.ai/artifact/UEZ5VCpsXj8T3gifq9VKgf), which only the user can
open; then they asked for "a single link that I can give the newest version to
another individual", and a private one beside it would be the wrong one to
send. That page stays, and is kept up to date: what the user saved there
(settings, rules, a game going on) is on that page alone.

### Working on it

- `cd singularity && npm ci`, `NO_HMR=1 npx vite --port 5199`,
  `npm test` (two minutes), and with the page served
  `node tests/browser/run.mjs [names]`: about twenty minutes in all, in
  three parts side by side (turns moves walks undo setout light; rough
  sheets help alert speaker keyboard; opening ways swipes back plain woods
  fits); crush by itself, or with WORLDS= in parts. SIZE=fold is the open
  fold, 852 x 883; run what touches the screen's layout there too.
- CI does all of it after a push that touches the folder
  (.github/workflows/new-version.yml), builds the app from source, and
  drives it and Chrome on two Androids (tests/android.mjs). The older
  game's two workflows leave such a push alone, and one of docs only.
- GitHub's machine draws a picture in a second or more, and the first runs
  failed a dozen checks that pass here, all of them asked too soon. So in
  tests/browser/run.mjs the picture is drawn at a third of its size where
  no test reads it, and `wait(ms)` is time as the page has had it: a frame
  counts for a tenth of a second at most, as it does in the game's own
  clock. Ask for `wait`, never for the wall's time, and let nothing depend
  on a sound and a loading page ending in a certain order.
- Tests on GitHub fell over now and then with "Execution context was
  destroyed, most likely because of a navigation" (runs 53038685637 and
  53052919949), always while a call of the test's was waiting for its first
  `import()` in the page. Nothing had been loaded anew: the browser's own
  words were "Promise was collected". The Chromium of Playwright 1.56.1
  (141) lets go of a promise that only the test is waiting for. The same
  step over and over on GitHub's machines: 5 falls in 91 rounds with it,
  none in 82 with Playwright 1.63.0, which the workflow uses since, as this
  repository does. When a test falls over, tests/browser/run.mjs prints
  what went on in the page and the browser's own last error: go by those,
  not by Playwright's sentence.
- In run 53058836517 the Android 14 phone didn't open Chrome again after the
  first of the two checks in it had closed it: a picture of its home screen,
  no page to drive, the game never asked for. tests/android.mjs now starts
  Chrome once more, there and where Android closes it under the game, and
  prints what Android says about it: if it stays away twice, read that.
- Whatever measures Futuris' picture switches its glitches off first (the
  world's option `faults`): one of them thins the glass, and on GitHub's slow
  machine it was running as the test looked through it (run 53044209517:
  0.64 came through where 0.23 was wanted; the same here with that glitch
  held half way).
- `?debug` gives the page `window.singularity` { session, stage, settings }.
  `session.configure(options)` deals a moment later, so wait before
  `begin()`; holes may be moved to where the rules allow them, so ask
  `session.match.rules` where they are. `session.failure.value` "fit" is a
  board too full, and then the last deal is played.

### Putting it out

Two things, both by hand, after each change:

- The play page, the user's private page "El Cabeza" on claude.ai (find it
  with the Artifact tool's list; the one with some 196 files under a/).
  `npm run build:link` makes dist-link/: index.html is the page, the rest
  its files, under the same names every time. Building the last commit
  again gives byte for byte what's there, so compare with `diff -rq` and
  send only the files that differ. (A name exported from a shared file,
  scene/kit.ts above all, renames things in two dozen others: what one
  world alone uses stays in its own folder.)
- The Android app, singularity/download/cabeza-singularity.apk ("Cabeza
  Singularity", beside the old game's app). `npm run build:app` needs the
  Android SDK, which this environment's network has no way to; without it
  `python3 singularity/scripts/refill-app.py` puts dist-link/ into the app
  that's there, one version up, signed the same (zipalign and apksigner
  from apt). It refuses if android/ has changed since.

### What was asked for in this session, in the new version

All of it but what FEATURES.md calls partial, missing or dropped: it was
begun from this branch's last commit. Checked one by one 2026-12-31: the
title by the rules (El Cabeza, Cabeza Nova), the Cabeza's corner rule with
its switch, the computer player's levels as last tuned here (Medium's 150 ms
first look and all), presets and a replay to watch. Not there: Parrish's
painted "cabeza nova" (its titles are set in type, WORLD-053), the Lab's
nine read-outs (WORLD-069), playing online, the story. And one that was
missing and wanted, brought over that day:

- **A name being typed clear of the phone's keyboard**
  (singularity/src/ui/keyboard.ts, watchKeyboard, from
  chassis/keyboard-room.js; nova-on-phones.md has how phones behave). The
  same but for two things. A sheet here grows shorter with the page and
  scrolls, so the field is scrolled into the sheet's own view again each
  time it's looked at (bringIn; a hand's own scrolling is told from ours
  by where ours ended). And the app says nothing of its keyboard: in it,
  as in full screen, no word in 700 ms means a guess, and there without
  asking whether a finger is what points: Android 14's emulator (its web
  view 113) wouldn't call it one, and the field stayed covered (CI
  53017198047; Android 16 slid). With Back pressed the sheet waits up there
  till the name's kept or left, since nobody says the keyboard's gone: the
  older app tells its page (MainActivity.java tellKeyboard), and this one
  could, with a build of its shell. On the open fold a sheet stands at the
  side: when the page gets shorter under a finger its top stays and its
  height changes, so both are looked at (liesElsewhere); the press on Keep
  was lost there until SIZE=fold ran the keyboard test.

### Futuris's light (2026-12-31)

User, with a picture marked in red and yellow: "I saw these, what looked
like diagonal, like lines running through the grid... Is there a way that
we can dissipate the glow so as to not create that sort of grid effect?"

- The glow was the nearest line's, `max(halos.x, halos.y)`: a crease
  wherever two lines are equally near, which is both diagonals of every
  square. Now every line's light is added up (lattice.ts, `tubes`): that of
  a row of light tubes 0.04 above the glass, which has a closed form, a
  constant over cosh less cos, with no nearest line in it and so no seam
  anywhere; at the line and half a square off it's as bright as before. A
  tube that fails takes its own light out of the sum (`tube`). The squares
  lit round a landing were creased the same way (`plate`).
- Measured across a diagonal: how far the dip has filled a fourth of the way
  out, of what it has all the way out. A smooth dip has filled 1/16
  (0.0625); it was 0.16, it's 0.06 (tests/browser/light.mjs).

And "beams of darkness below the board", as they remembered them:

- The older game draws a black square column under every missing square
  (03d-sphere-menu.md). The new version does too, in worlds with no drawing
  of their own for one; Futuris has one (cuts.ts, `shaft`), and lost it.
  Now `beam`: a volume, the eye's way through it walked in eight steps,
  sharp where it leaves the board, blurred and thin 13 units down. The
  first try, flat black columns as in the older game, stood there like
  table legs, and they'd said "it didn't sit on a pedestal".
- **Under the missing squares only.** I'd put one under every black hole
  as well, for "the black holes or the gaps in the board, or the empty
  spaces"; user, 2026-12-31: "No, on Futurus, there is supposed to be no
  beam going down to the black hole, only the empty square. Black hole is
  just the sphere bending time-space around it on the grid. Nothing
  expands below."
- The background had gone from #0f151c behind the board to #07080c at the
  foot of the screen, darker below the board than the older game's, and
  black on that isn't seen. haze.ts: a faint light with its middle a third of
  the way up the screen, the top as dark as before, grey on the black and
  white board. In the screen's own space, so it stays put as the board turns.
- What a frame costs, drawn by the processor on a phone-sized page: the
  same on a plain board; a tenth more with six missing squares and four
  black holes seen from low down.

And the pieces see-through again:

- User, the same day: "You have kept the semi-transparency of the playing
  pieces in Futurus, right?", and then "Agreed, the pieces don't seem to be
  very transparent anymore". The glass was as thin as ever, and there was
  nothing in it: no grid behind a piece, no piece behind another. It had
  been so since the world was written (8b3576a); its own first comment
  promised the lattice.
- Why: three.js draws everything that isn't `transparent` before anything
  that is, whatever its renderOrder. The pieces' depth is laid down by a
  mesh that draws no colour, and that one wasn't: it came before the
  lattice, which then failed the depth test behind every piece. (The older
  game's twin is `transparent`: themes/futuris.js, PIECE_DEPTH_MATERIAL.)
- Now (futuris/layers.ts) the pieces are drawn one after another, the
  farthest first, each with its depth, its glass, its lines and its halo
  together, after the marks on the board (5) and before what flies over it
  (6). So the lattice, the landing marks, a black hole with its rings and
  the pieces behind all show through, dimly; one in front covers one behind
  pixel by pixel; and of its own far side a piece shows the edges, no more
  (below). The order is worked out
  just before each picture (`farthestFirst`): one thing can't hide another
  if a plane along the board's axes parts them with the eye on the other's
  side. For boxes that's always right (unit test: 60 random boards, seen
  from anywhere); two odd shapes that reach round each other have no right
  order, some 2 in 100 of the overlaps, and then one just isn't seen
  through the other. The light round a black hole has its place in the
  same order. The older game did it with the stencil and two copies of
  every piece; this takes neither.
- **How much of what's behind it the glass lets through is the owner's
  number**: 23% dark, 16.2% pale (opacity 0.77 and 0.838, index.ts). It had
  been 28% and 21.2% for an hour (the pale one the older game's own 0.788),
  and then: "Keep the back edges showing, but decrease piece ransparency by
  5%." Taken as five points of a hundred. light.mjs holds it to that.
- **A piece's own back edges show** (futuris/edges.ts). The other session
  had taken them out the day before ("Pieces are drawn as one solid",
  0436ce9): with nothing else to be seen in the glass they read as lines
  dividing the piece. With the grid in it they read as its far side. The
  user asked to see both ways, was shown them side by side, and chose this,
  though I'd have kept them hidden (seen straight on, the far foot of a
  block is a line across its front). Every edge knows the two faces it runs
  between; those whose faces are both turned away are drawn before the
  piece's own depth, and the glass dims them like anything behind it.
- The outline moved with it: it had stood off the rounded corners by a
  pixel or two, and at the foot it lay 0.002 below the board's top, so that
  it came and went in dashes. Now it lies 0.007 inside the corners, on the
  rounding and above the board, and the glass is set back by a pixel's
  worth of its own slope (polygonOffset 1, 1, on the depth and the glass
  alike) or the far outlines broke into dashes instead.
- A frame seen low costs a quarter more when the processor draws it (25 to
  32 ms), since what's behind the pieces is now drawn; from above 5%.
  Putting them in order is well under a tenth of a millisecond.
- tests/browser/light.mjs reads it off the picture: a line's light through
  the big block against that beside it, the small block shown and hidden
  behind it, and that a chosen piece's halo doesn't fill it (it would, if
  the halo weren't `transparent` too).

### Rules and pieces: what a change moves (2026-12-31)

User: "In rules and pieces, I'm in futurist. Every time I change a rule,
just change the toggle, it reshuffles the pieces on the board. Why is it
doing that? I don't think it should do that."

- Every change in that sheet, and picking the opponent or who begins on the
  first panel, called `deal()`: the whole start thrown away and dealt again.
  With the standard formation nobody noticed, since there's only one of it;
  with other pieces (Cabeza Nova as it comes has nine a side) everything
  jumped, every time.
- Now (game/options.ts, `adjust`) whatever can stay where it stands stays.
  A rule moves nothing. A new piece finds a place beside the others; one
  taken out leaves them; squares are rolled clear of the pieces (`change`
  is told what's on the board), and one marked by hand under a piece moves
  that piece; the board grows and shrinks round them evenly. In a crowded
  home row others make way, as few as will do: a Codo more in Cabeza Nova
  moves 0.7 of 9 a side, an Opa 2.8.
- One exception, since a start in which somebody loses a Cabeza on the
  first turn is never dealt: where a new rule would make it one, the two
  Cabezas alone find another place. Never in 750 changes with the pieces in
  their home rows, about 1 in 100 when they're spread over half the board.
- Still dealt afresh: another choice under Opening, its Random button
  (there now whenever chance sets the pieces out, not for "Shuffled start"
  only, as changing something no longer does it), a new game, playing
  again, and the games proposed on the first screen.
- The options say where the rolled squares ended up (`asDealt`), so the
  little board in the sheet shows what's on the big one; they could differ
  before, when squares had to make way for pieces.
- Seen on the way, on phones: from 13 squares wide on, the little boards on
  which missing squares and black holes are picked wouldn't get narrower
  than what's written in them, and pushed that part of the sheet past the
  screen's edge. Their columns are `minmax(0, 1fr)` now;
  tests/browser/sheets.mjs measures the widest board, 20 × 20.
- And on CI's Android 16 the emulator's own home screen stopped answering;
  Android's word of it lay over the game and took every tap (run
  53026959704). tests/android.mjs turns such messages off and closes
  whoever they're about, unless it's the game or Chrome.

### Futuris: pieces that come apart, a burst, and calmer waves (2026-12-31)

User: "the animations in Futuris, F-U-T-U-R-I-S, where the pieces break
apart into and then reassemble quickly into smaller cubes. It doesn't look
right. The old animation from the previous version of the game looked
better. This just looks like it just has cubes popping out of it. I want it
to actually look like the pieces, like in some sort of fractured wave
formation, like quickly disassembling and reassembling into miniature
cubes."

- The older game turned the whole piece into cubes and jostled most of them;
  the new one drew only the few that jumped and left the glass whole. Now
  (worlds/futuris/crack.ts) a ragged wave goes through the piece. Each cell
  it meets (four to a cube's edge, finer in the Cabeza) lets go, flies out
  as a cube of the same glass, turns and snaps back; for just as long that
  much of the hull, its depth and its edge lines is left out in the shader.
  The seams light up ahead of the wave and heal behind it. A run goes on
  from piece to piece the way it's heading, and is all of one kind: three in
  five come apart, the others show their structure (scan.ts).

User: "The color waves that emanate from a piece falling in [Futuris] need
to be toned down. Also, there is an effect where it shows the large, massive
color waves moving across the underside of the board. Not the smaller one,
but the much larger macro one. That needs to be reduced as well in frequency
and brightness." "Ask questions if you're not absolutely certain as to what
I'm talking about." Asked with a labelled picture (A the rows of lights that
cross the whole floor by themselves, B the small wandering patch, C a big
landing's squares); the answer was A. Then: "colorway of B needs to be more
varied as well, and perhaps toned down slightly. I mean, as far as varied in
the sense of, like, I mean, yeah, it globs together, but maybe a little too
much. Sometimes there needs to be like trailing arms that, and the direction
it moves in needs to be more randomized."

- A landing: less than half as bright, and an Opa's squares go three squares
  out instead of five and a bit.
- A (`sweep`): under a third as bright, every 3 to 5½ minutes instead of 1
  to 2; the first after 70 s at the soonest.
- B (`crawl`, worlds/futuris/crawl.ts): three or four loose clumps instead
  of one round one, none to three arms that trail behind and curl, squares
  left on the way; it comes in from any side or starts on the floor, and
  rambles with turns of its own; two of five cold colours each time; a
  quarter dimmer. "Colorway" may have been dictation for "color wave", so
  both the colours and the shape vary.

User: "A crush on Futurus needs to have a theme-appropriate effect, similar
to the one that was implemented on Chromo. All boards need to have a
theme-appropriate effect for a crushed cabeza."

- scene/crush.ts is what they're all made with: `Bits`, thrown out from under
  the block, bouncing and coming to rest, every one of them worked out on
  the graphics chip; and `Stain`, a mark on the board. A world hands the
  table a `crush`; the table starts it, runs it, and ends it at once when
  the crush is taken back. With reduced motion nothing flies.
- Futuris (worlds/futuris/burst.ts): the disc of glass bursts in its own
  side's colour: slivers with their edges still lit, small cubes of light,
  and a front of fine squares through the floor.
- Nothing may be compiled in the middle of play: the shaders for all of it
  are made ready with the world (counted before and after: the same).

### Every board's own crush (2026-12-31)

"All boards need to have a theme-appropriate effect for a crushed cabeza."
What each one does, in its side's own colour or material:

- Den (scene/splinters.ts): the wood bursts into splinters, lumps and
  sawdust, cut from whatever wood the player chose, and the fire leaps.
  Big Glutts (tienda/crush.ts): the same, and a flurry of price tags.
- Ciudad (ciudad/crush.ts): a building comes down: rubble, slabs, panes, a
  cloud of dust down the streets, and a flock of pigeons that takes off and
  wheels round the place. Plano (struck.ts): the drawing is undone, its own
  lines and arcs fly off, and a red pencil scribbles the lot out; the
  APROBADO stamp waits till then.
- Noir (noir/crush.ts): front pages (EXTRA, MURDER) from under the block,
  shutter slats, a splash; lightning. Lluvia (lluvia/crush.ts): the tube
  breaks: glass, lengths of neon that stutter out, rain that leaps, rings.
- Luna (luna/crush.ts): the dome is breached: a rush of air as white ice,
  panes, and the garden in it, leaves, oranges and soil, at the moon's pace.
- Monolith (monolith/crush.ts): stone bursts, and the ground splits in
  cracks that burn, then cool, with embers out of them.
- Orinoco and Watermark (parrish/crush.ts): paint: a splash and gouts of it,
  blue in one, verdigris in the other with gold leaf; the brush paints all
  of it. (Wine red first, and that looked like blood.)
- Swiss, Corporate, Mono, New Typography (swiss/crush.ts): the arcs of a
  concert poster; a wave through a field of flip discs; the disc come apart
  into a sunflower's dots; a forme of type upset, with a heavy red rule.
- De Stijl, Brutalist, Neo-Brutalist, Fusion (bold/crush.ts): the squares
  round about take colours, blocks run off along the lines as in Broadway
  Boogie Woogie, and fields fly off; concrete, its bent iron, and a cracked
  slab; a comic burst and die-cut stickers; the press's hazard line, nuts,
  washers and enamelled plates.
- The plain game's lacquer table (lacquer/crush.ts), which had nothing at
  all: splinters of its walnut or ash, and gold dust and torn leaf, as it's
  sprinkled into lacquer, that glint under the lamp and settle.
- Cromo's sparks stay as they were (its own worlds/cromo/sparks.ts).

What making them taught:

- Made from close up they were right and, from the player's seat on a phone,
  four could hardly be seen. Look there first: 390 wide, the whole board.
- On bright ground added light only turns white: embers and sparks there are
  painted (normal blending).
- What lies flat needs `lies` to hold it clear of its own shadow and of the
  board, or it's cut to pieces by both.
- `onWin` comes in the same moment as the crush, and three worlds' own end
  (Monolith's puff, Noir's and Lluvia's lightning) wiped the crush out: it
  waits a second now, or stays away.
- The painted worlds film their scene on a canvas of their own, and the
  lacquer table's polish draws everything a second time: shaders made ready
  for the screen are made again for those, in the middle of play.
  `WorldScene.onto` tells the stage what to make them ready for.
- `?quality=low` (not tier=) shows a world as a weak phone has it.
- tests/browser/crush.mjs goes through all of them: it's seen (the picture
  with it and without it), nothing is compiled in play, taken back it's gone
  at once, and it ends. It works on a built game too.

### The board fills the screen (2026-12-31)

User, with a picture of a finished game on the open fold, seen from above:
"Something has happened to the 2-finger swipe down because it recenters the
board, but it's zoomed way out. Same with the 2-finger swept up. It's
supposed to fill the screen. Maybe it's not realizing it's on an open fold
phone, but it's supposed to take up as much of the screen as possible
without losing any of the items on the screen in both cases."

It was three things at once (43 % by 48 % of the screen in the user's
picture; 47 by 49 here): controls that were hidden were still made room for,
the result's card above all; a screen as wide as it's high counted as a
desk, whose board keeps some air (.84); and the fit reckoned with one height
for every piece, so nothing nearer was safe. Now, from above with the
controls away, 93 by 97 %; with them, 85 by 82; from the player's side the
whole width.

- **Rig.handheld** (src/scene/rig.ts): fingers, not a mouse. Set in main.tsx
  by `(pointer: coarse)` or the app's shell, and by the first touch
  (gestures.ts), for Android 14's web view calls no finger coarse. A desk
  keeps its shares and its sky. **upright**: an open fold has a phone's
  slant (Monolith's 1.35 for wide screens is nearly flat).
- **Rig.fill(theta, phi)**: as near as one can be with the slab and every
  piece in the free part of the screen (`standing()`, from the session's
  #standing), in its middle, a rim of 1 % (4 px at least). It's worked out,
  not searched for: on each axis the outermost corner on either side says
  how near the camera may come. (A search by steps, the first try, didn't
  settle at flat slants with one tower on the board; tests/framing.test.ts.)
  Which middle that is: the next section.
- **keepInSight**: after each step, if something would be out of sight or
  under a bar the view steps back (a tower of four in a corner costs 6 %),
  and comes in again when that's worth more than 6 %. Moves otherwise leave
  the picture alone. Not in a view of the player's own (`touched`), nor
  where something else leads the camera (`framed` is false: the attack
  acted out, the stroll through Big Glutts).
- **What the bars take** (src/ui/App.tsx useInsets): measured, the title's
  and the buttons' own feet; hidden controls take nothing, and hiding or
  showing them fits the view again, unless it's the player's own; the
  device's cut-out is kept clear (`--kept`, style.css); `look()` first
  measures the bars as they are (`session.measure`), whatever the last
  picture was fitted to. The insets glide (`#drawn`) with the camera.
- **So that nothing lies on the board**, on screens of 641 px and more in the
  hand (style.css, the block after the sideways phones'): what the chosen
  piece can do (345 letters at the most) is told in the title's place, not
  on a card over the corner; the badge of an alert put away is in the turn's
  panel, not above it; and that panel has one height for one line or two,
  so the picture needn't make room at each step.
  The longest guides take smaller letters (12.5 px down to 11) until they
  end above the board (src/ui/fit.ts useFitAbove).
- The printed worlds' pages (swiss/sheet.ts) are set for an upright screen
  on the fold, above and below the board, and beside it on a tablet as large
  as the nearer view leaves room for.
- Setting out by hand, the row beside the board is part of the picture.
- tests/browser/swipes.mjs: real strokes on six screens, the end of a game,
  a cut-out, towers, the guide and the badge, an own view, and a desk that
  keeps its air. A stroke must last no longer than a hand's and yet have
  pictures drawn in between, or it's no stroke: the events carry their own
  times.

### Windows that flickered (2026-12-31)

User, with a recording from the open fold, Noir seen from low down: "This
video demonstrates what looks like some Z fighting inside the windows of the
buildings in the foreground."

Not two surfaces fighting for one place, though it looks like it: the lit
windows were salt and pepper, with other grains in every picture. Whether a
window is lit, how brightly, how far its blind is down are dice thrown from
the building's own random number, and that number reached the pixels as a
`varying`, blended from corner to corner. It's the same at every corner, but
a graphics chip blends with few digits: neighbouring pixels get it some ten
millionths apart, and h1() makes of that another throw for each. Pictures
drawn by a computer's processor round more finely; here only a few windows
showed it, on a phone's chip nearly all.

- **What dice are thrown from goes to the pixels flat**: `flat varying`
  (three makes flat in and out of it). Noir's houses and pieces
  (noir/material.ts), Lluvia's towers (lluvia/city.ts), Luna's walls
  (luna/buildings.ts); Ciudad's houses had it. Where a pixel lies on the
  wall stays blended: which window that is changes at the window's edge
  only, and there's wall.
- tests/browser/rounding.mjs imitates the phone. Every blended value in every
  fragment shader is shaken in its last digits (three millionths), another
  way at each pixel, and the same picture drawn with and without it; fewer
  than one pixel in ten thousand may change. Before: 1.6 % of Noir's picture
  from the player's seat and 4.3 % from low down, 1.3 and 2.8 % of Lluvia's.
  All twenty worlds pass; those four run each time, WORLDS= for others. It
  sees nothing of two surfaces in one place, which Ciudad had as well: that's
  solid.mjs ("Hollow walls", below).
- With the view gliding by fifths of a pixel, Noir on the open fold: 27,077
  of three million pixels went up and down again from one picture to the
  next, all in windows; now 206, spread over the whole city.
- To see what else such a change does: the same moment drawn by both
  versions, clocks set and dice loaded. Only the windows differed.

### The loudspeaker shows the records (2027-01-01)

User: "when I click on the speaker icon in the parish board, so a single
press mutes it, long press pulls up the volume slider, but I want the long
press to also pull up the track selection as well. So in the parish boards,
but then have that apply to any other board. I'm not sure what other ones it
would apply to."

Four boards have music of their own: The Den (a record and five tapes), Big
Glutts (the store's six), Watermark (two songs) and Orinoco (one). On those
the long press opens the volume with the records under it: back, pause,
next, and the list, a tap on which puts one on; the panel stays for another.
The rest of the boards have the volume alone, as before. Whatever world gets
a `music` in its voice has this by itself.

- src/ui/records.tsx is the one thing for both places, here and in Settings.
  `brief`, here, leaves the one that's on to the list, and says by whom each
  is. With one song there's its name, pause, and a way back to its start,
  asked for in the older game ("Need a button to skip back to the beginning
  of the track."); Settings has it now too.
- Putting one on is heard: it undoes a mute, and a volume or a music fader
  drawn down to nothing gets its usual level back.
- The finger that opened the panel may go along and set the volume, as it
  could, or down to a record and be lifted on it. Which of the two is settled
  as it comes to the records, by whether it went further along or down; going
  down leaves the volume as it was.
- No longer than the screen: on a phone lying on its side the list scrolls,
  and opens where the one that's on can be seen.
- tests/browser/speaker.mjs finds the worlds with music by what they say of
  themselves, on a desk, a phone upright and on its side, a small one and an
  open fold, with a mouse and a finger.

### Ciudad's clock, back at the top (2027-01-01)

User: "In Ciudad, I need you to bring back the clock so I can change the time
of day on the fly. If it's in the menu somewhere, I have no idea where it is.
Point it out to me, but regardless, I want to have that little icon up in the
top as well. Click on it one time, it'll expand it out like it was in the old
one."

It was, and is, in the menu: World, then the first row, "Time of day". The two
street clocks beside the board set it too, an hour on for every tap. Neither
says so by itself.

- src/ui/clock.tsx: a small clock among the buttons at the top right, before
  the loudspeaker, showing the hour the city has. One tap opens its dial, with
  the five hours lying on it where they fall (morning, afternoon, golden hour,
  overcast, night), each with its picture; a tap on one sets it and leaves the
  dial open for another. The hands go round to it, forwards, as they do in the
  street. Escape, a tap elsewhere and the loudspeaker's panel close it; the
  arrow keys go round it.
- It's there in any world whose choices have a time (`at`, minutes after
  midnight, in `choices`; src/scene/world.ts). Today that's Ciudad alone. The
  times are the older game's (ciudad/hours.ts CLOCK), and the street clocks
  show the same.
- Four buttons instead of three: the title at the left gives up that much
  room, and on a phone as narrow as 360 they stand a little closer. The
  title's letters are fitted to the inside of its plate; before, where there
  is a plate, they ran 11 px over its margin.
- The row in the menu broke "Afternoon" and "Overcast" in the middle of the
  word on a phone. Four or more choices in a row now have smaller letters
  there, in every sheet (also "Automatic" in Settings), in the three languages
  down to 320 px.
- tests/browser/clock.mjs.

### Hollow walls, and two surfaces in one place (2027-01-01)

User, with recordings from the open fold: "Ciudad has More of the Z fighting
issue in the Windows. I thought that they'd been taken care of on the other
map. Noir." "It looks like it's happening at corners, mostly." And: "look at
the tops of these buildings. Do you see that line that's going around them? I
guess that's supposed to be like a small wall, but it's transparent except for
the line that I guess goes around the top. There's a problem here. I need you
to figure this out, fix it, and then double check to make absolutely sure that
there's not any other world that has a similar issue."

Another fault than Noir's the day before (above), though it looks the same:
this time there were two surfaces in one place. The report then had said the
other worlds didn't flicker; that test shook colours, not depth, and had a
board of 12 x 13 only.

- **Ciudad had a second, simpler way of building**, for boards of 15 squares
  and more, where every house was thought to be far off: glass painted into
  the wall's own plane, and every ledge, post and low wall with a front and a
  top alone. Glass and corner posts then took turns at being seen, and of the
  walls round the roofs there was nothing but the lit top. It's gone; the full
  buildings cost 87,000 triangles instead of 49,000 for 26 pieces, in a scene
  of 300,000. Noir had one too, with less harm; there it's for slow devices
  only now.
- **Corners**: glass and door openings are set back into the wall, and ran on
  to the corner, where they came out in the neighbour's openings. They stop as
  far from it as they are deep (ciudad/massing.ts `panes`, buildings.ts
  `lobby`).
- **Layers on the ground** (paths, lines, courts) lay 0.0008 apart. They're
  0.002 and more now: across a big board the depth has no finer steps.
- **Finer steps of depth**: what's nearer to the eye than half a unit was left
  out, however far off one was. It grows with the distance now, up to two
  (src/scene/rig.ts NEAR), which makes the steps up to four times finer. Never
  in a room, nor while a world leads the camera, nor so that it could reach a
  tall piece when one looks along the board from low down.

Then every world from nine sides, the rooms from four more, on a board of 10 x
10 and one of 18 x 18, and every piece in all 82 ways it can stand, from above
and below. Found and mended:

| World | What |
|---|---|
| Noir | window openings had no floor: from above one looked past the sill into the building; the newsstand's signs had no backs, and there was a slit under its dome; no undersides, which a roll shows (the Cabezas of Ciudad and Lluvia had none either) |
| Lluvia | four of the eight screens at the crossing lay in the wall's own plane; boards overlapped in one plane; on two walls two towers were drawn to every plot, one in the other; signs had no sides |
| Luna | odd shapes were boxes pushed through each other: walls in one place, windows cut in two. They're built storey by storey now, one wall all round (luna/buildings.ts `around`, `odd`) |
| Monolith | a far rock on the 18 x 18 board was open to one side, and one on 21 x 21 |
| The Den | from across the room the printed lid of the game box; a thread of carpet under the pit's wooden rim; leaves without an underside |
| Big Glutts | the pegboards at the ends of the shelves; price strips |

Futuris, Cromo, Orinoco, Watermark, Plano, Swiss Design, Corporate Swiss,
Minimal Mono, New Typography, De Stijl, Brutalist, Neo-Brutalist and Ultimate
Fusion had none of it.

- tests/browser/solid.mjs looks for both from now on. For holes each scene is
  drawn with its insides too, and the distance of everything as its colour:
  none may lie well in front of what the player sees there. For the other the
  depth of every pixel is shaken by four of its smallest steps, with dice
  thrown from what the surface hands its pixels, so that two within one draw
  are shaken apart too; the picture must stay the same. Single dots along an
  edge are no fault; patches are. The normal board is drawn in full, the big
  one as a phone draws it, and a room from across it too. On the version
  before it fails in Ciudad, Noir, Luna, Lluvia, Monolith and the Den (Big
  Glutts's pegboards were found by the same way of looking, in a picture twice
  the size). It looks into the scene under a painting, for Orinoco and
  Watermark, whose camera is shown the painting alone.
- src/worlds/monolith/land.test.ts: no rock on the plain is open to a side, on
  any size of board.

**The same, twenty times as large.** The test let single dots along an edge
pass. One row of them was the gold rim of Ciudad's street clock: built inside
out, so that beside the dial one looked into the case, and one pixel wide from
the player's seat. So every dot is now drawn again twenty times as large: an
opening grows into a patch there, a rounding error stays a dot. All twenty
worlds on both boards, every piece in its 82 ways from sixteen sides, and
every triangle held against every other in its plane:

| World | What |
|---|---|
| Ciudad | the clock's rim; the crane's ties and the digger's arm open along the top; roof boxes of one height standing in each other; posts with a side in the next wall's plane, over its bands of colour; ribs flush with the corner; the rim of the plate under a part that stands out; of the Cabeza's glass dome, seen from as low as the camera goes, the far ribs |
| Noir | corner stones, the cornice's last tooth and the shops' awnings open at the corner; the cornice and the low wall on it where they stop at a taller part; the stone band under a part that stands out over nothing; roofs and undersides that stopped at the cube and not at the wall where a part beside goes on up or down; the skylights had no gables; the water tanks' hoops and floors; the cars' noses, lamps and wheels. Each segment of a wheel was a parallelogram, so the white walls had teeth and the hubcaps weren't there at all |
| Lluvia | in the nook of an odd shape the neon tubes stood 0.004 off the glass: every tube was pulled towards the piece's middle, which there is out of the corner and not into the block. They're pulled to where the cubes are now (lluvia/blocks.ts `tubes`; blocks.test.ts looks into every nook of every shape) |
| Luna | the stripes round the houses had no edges; the end of a corridor at a garden's low deck, and its planters' ends |
| Monolith | where the rocks' edges are sharpened, a point moved too far turned a face over the next one |
| The Den | the television's glass dipped behind the cabinet's front along its rim; the bowl of the coffee spoon; the end of the step's wooden edge; the bookcases, the door's casing and the frames of the pictures, the loudspeakers and the television, where two boards of one width lay in one plane at every joint; over the books a slit to the wall, and along it a dotted line, the feet of the next row in the sheet |
| Big Glutts | the plinth of an end display in one plane with the display's sides; price strips, hanging signs, cards and record sleeves were two sheets with nothing between, stacked games had no tops; the posts and end panels of the far shelves, level with the wall's top |
| De Stijl | the coloured edges of the board reached 0.005 into the black slab, flush with its sides |

The other twelve had nothing even so. Each run of the test deals other odd
shapes in other turns, and throws other dice: it was one of GitHub's runs that
met Lluvia's tubes, and another that met the Den's bookcase, which every fifth
look found. Holding the triangles against each other had missed the bookcase
because it reached only 60 units from the board's middle, and the Den's walls
stand at 88 and 100; all twenty worlds were gone through again with the walls.
The flames in the Den show dots where they pass through the logs, and two
bushes in Luna's garden where a tomato sits in one: no faults.

**And without a picture (2027-01-02).** GitHub's run failed twice on a sports
ground in Ciudad: 21 flickering dots in the small picture, none when enlarged.
No fault of the city's: a renderer without a graphics chip sets corners to a
sixteenth of a dot (SUBPIXEL_BITS 4; a phone's chip 8), and for something 17
dots by 5, far off, that threw two surfaces together that are well apart. It
took a court dealt to one certain square, and daylight (Ciudad goes by the
clock), so the runs at night had been green. Now what flickers in patches has
to flicker enlarged as well.

But the same rounding can hide a real one: a sheet put exactly in the paving's
plane came out steadily apart from it, and was not found. So there's
tests/browser/planes.mjs, which looks at no picture: every triangle of a world
held against the others of its plane; where two overlap, face the same way,
look different and can be seen from somewhere (rays; the back of a wall means
inside), it fails. Seconds for a world, in all twenty after every push, and it
proves itself each time on two sheets put in one plane. In the city as it was
before its windows were mended it finds 19 kinds of overlap on the normal board
and 41 on the big one, the corners of the windows above all.

What it found today: in Ciudad an air-conditioning box on a low roof now and
then just in the next tower's wall (another at every size of board), and the
crane of a building site with its foot in the digger; in Noir a water tank
half in the house on its roof; in Big Glutts the joints of somebody's shopping
cart. All mended; the cities are otherwise dealt as before. And from a wrong
first guess: a lot in Ciudad that rises from the ground after a piece has left
it was stretched from nothing, so that its layers lay in one place for a tenth
of a second. It begins at a tenth of its height now.

All twenty worlds were searched at eight sizes of board then, from 8 x 8 to
20 x 20 and 19 x 12, the three cities at eighteen: nothing left in any. After
every push it's two sizes, 10 and 18, and the plain game's table besides,
which has no address of its own and is found through the front door.

### A link for somebody else, and the game on a Mac (2027-01-01)

User: "Do you have a live web link that you can give me that I can send to
somebody? And if I send them that link, how can I know that they will have
access to it? How can I know that they'll be able to click on it and then have
it open correctly in a web browser on their Macintosh computer or Apple
computer?"

- **The link to send is the website's**, since the day after: "The website",
  below. What follows about sharing is the play page's.
- The play page has a link of its own. It's private until the user opens it up:
  Share, at the top of the page, "Anyone with the link", "Copy link". Whoever
  has it needs no account then. A private window shows what a stranger sees.
  Once the page is public, each new version of it asks the user first.
- Nobody had ever opened the new version in Safari. singularity/tests/mac.mjs
  goes through the finished game now on GitHub's Macs (macOS 15 and 26) in
  Safari, Chrome and Firefox, as somebody has it who was sent the link: title,
  board, a move, the computer's answer, Ciudad's clock, all twenty worlds, and
  the same inside another site's page, which is how claude.ai shows it. The
  same steps run in Safari's engine on Linux (`node tests/mac.mjs webkit`,
  apt-get install webkit2gtk-driver), where everything passes and the worlds
  look as they do in Chromium.
- It needs Safari 16.4 (March 2023), Chrome 111 or Firefox 121, or newer: the
  3D library's static blocks, color-mix() and :has() (held against Mozilla's
  browser-compat-data).
- **GitHub's Macs are virtual, and in Safari no canvas works there**: painting
  a plain orange square and reading it back is refused (InvalidStateError; only
  a canvas kept in memory, `willReadFrequently`, can be painted), toDataURL()
  keeps Safari waiting for 15 seconds, after which every WebGL picture of the
  page is lost (found with the older game, which photographs its pieces that
  way), nothing of a canvas comes to the screen, and on macOS 26 no page at all, not
  even white words on green. WebGL draws, and can be read back. So the test
  first looks at a page with nothing of the game in it, and takes the game's
  pictures from its own canvas where the screen shows none (names ending in
  -drawn). What's painted on a canvas first (streets, lettering, some squares)
  is missing in those pictures; that's the Mac, not the game. In Chrome on the
  same Macs all of it is there. GitHub's Intel Macs hang on a plain
  page with one WebGL canvas, in Chrome too.
- **Ciudad didn't open there**: it made a pattern of a small painted sheet, the
  grit of its streets, and Safari gives an error where it can't copy a canvas.
  Only where canvases don't work: on GitHub's Intel Mac Safari can paint (it's
  WebGL that hangs there), and there the same call works. The grit is laid tile
  by tile now all the same, which looks alike to the dot and can't fail so.

### The website (2027-01-02)

Asked whether the new version should also go on the game's public website, next
to the older one: "Yes, put the new version on the website too, And make it
clear which one is which." And while it was being done: "I just want a single
link that I can give the newest version to another individual."

- **That link: https://l0jik.github.io/el-cabeza-project/new/** It opens the new
  version straight away, always the newest whose checks were all green; no
  account, nothing to share or to switch on. Sent in a chat it shows the name
  and a picture of four worlds (home/card.jpg).
- https://l0jik.github.io/el-cabeza-project/ is the site's first page (site/):
  the new version large, in its black and gold, the older one beside it in the
  brown of its den, with its list of pages; each with its Android app and the
  name that app has on a phone (Cabeza Singularity, El Cabeza). Every older page
  says "older version" in its title. The older addresses are as they were. The
  fifty drafts of a front page (front/) still wait for the user's pick.
- **The older version with the story has such a link too**:
  https://l0jik.github.io/el-cabeza-project/story/ (user, the same day: "give me
  the same kind of easily shareable live link for the old version has the
  story. Newest version of that."). It leads on to el-cabeza-nova.html, which is
  the newest the older game has, built with every push to it; a chat shows "El
  Cabeza Nova, with the story" and the title's own picture (home/story.jpg, a
  frame of its film; tools/site.mjs puts it into both pages, since the address
  a visitor ends up with, and may send on, is the page's own). Anybody new to it
  gets the title, "Begin" and the store; who has been there goes on where they
  were. version.txt says which commit the older game on the site is of.
  tests/site.mjs goes that way on the live site, from the title to the store and
  into the first game; and with `[mac look]` in a push's message so do Safari,
  Chrome and Firefox on a Mac of GitHub's (deploy-pages.yml, job `mac`; its log
  tells, for what fails in it doesn't fail the run; only a Mac that was never
  found colours it red), with the commercial late in the story as
  well. It first asks on the site's first page what the machine can do at all,
  and the story is then given what it lacks. On 2027-01-02 all of it passed on
  macOS 15 and 26, in Safari 27.2, Chrome 159 and Firefox 162, from the link to
  the first game. Of the commercial in Safari only its clock is known: the sound
  tells the time rightly there, and the film keeps to it. If a page doesn't come
  up there: `[mac look] [safari diary]`, or `node tests/site.mjs <address>
  safari look`, a diary of its WebGL pictures, and which call keeps it waiting.
- **The older game in other browsers than Chrome's kin** (tools/site.mjs,
  `elsewhere`: a few lines put into the website's copies of its pages, not into
  the game, whose app would be built anew for them and tell every phone of an
  update). *Firefox* draws no shape of a page inside a filter, as the way
  through the television asks (apps/unifiedTransition.jsx, three feImage), and
  pushed the picture 95 points aside there, with black at two edges; it gets
  black pictures instead, and the picture stays in place as in Chrome and Safari
  (where those three do nothing one can see). *Safari* lets a sound begin only
  within some five seconds of a tap, each sound anew, and a request for full
  screen uses the tap up. So "Begin" was silent there, and each new place of the
  story till the next tap; and the commercial, whose film keeps to its sound,
  could stand still. Now every tap first wakes what was asked for in vain and
  one spare AudioContext, put to sleep again and handed out as the next one: once
  woken in a tap it may be woken at any time. Music in an <audio> element still
  waits for the next tap. Found in Safari's engine on Linux
  (WebKitWebDriver), which has one fault of its own: getOutputTimestamp() is
  ahead by the sound's own running time, so the commercial stands still there.
  A real Firefox for such tests: Ubuntu 20.04's archive has 136 as a .deb
  (firefox, firefox-geckodriver; unpacked, not installed).
- It's the other build, `npm run build`: names with their content in them, type
  and icons in files, and the service worker (public/sw.js), so it also opens
  without a network once it has been visited. The play page and the app have
  `npm run build:link`.
- **How it gets there**: .github/workflows/deploy-pages.yml puts both games
  together (tools/site.mjs), since GitHub takes a site whole. It builds the new
  version from the last commit that new-version.yml was all green on. That
  workflow starts it itself when it is, as its last job; so a push to
  singularity/ is on the website some 25 minutes later, and one that fails
  never is. A push to the older game starts it as before.
- A Mac may not be free: GitHub then gives the job up after a quarter of an hour
  without having begun it ("The job was not acquired by Runner", no steps,
  "cancelled"), and the website waits with it. Ask for that one job again
  (`gh api -X POST repos/…/actions/jobs/<id>/rerun`); the website's job follows
  by itself.
- The older app isn't built again when nothing of the older game changed since
  (the commit in el-cabeza-app.json): its number would go up, and every phone
  that has it would be told of an update.
- The two share one address, and nothing else: saved things are under
  `el-cabeza:` and `singularity:`, the service worker keeps to new/, and the
  older game as an app from its web page (its manifest's scope, narrowed on the
  site) no longer opens links to the new one.
- Nothing on the site is for search engines (noindex), the new version
  included: the public launch still waits for Cabeza Nova's settled rules
  (PROJECT_MEMORY.md, Open reminders).
- This session can't reach l0jik.github.io. tests/site.mjs opens the live site on
  GitHub's machine after each deploy, as a visitor would: the first page and all
  its links, the new version from its first screen to a game in two ways and
  once more without a network, an older page's title. Its words are in the
  job `look`.

### The board in the middle of what one sees (2027-01-02)

User, with a recording from the app on the open fold, the plain game on its
black table: "2 finger up / down swipes aren't properly centering the
re-zoomed in board correctly, vertically."

The board was in the middle of what was left under the camera's strip (70 of
its 883 points) and under the plain game's small mark (48 more), which took a
bar's whole width. To the eye neither is a bar, for the table goes on behind
both: with 130 points over the board and 11 under it, it lay 59 too low, and
75 from the player's side. Now 74 and 74, and 188 and 188. The same sideways
(not the user's words, found on the way): with the fold turned round and the
camera at its side the board lay 35 too far over, 97 and 27. Now 74 and 74.

- **Insets.up, Insets.over** (src/scene/rig.ts): how much higher, and how
  much further left, than in the middle of the free part the picture is to
  be. useInsets (src/ui/App.tsx) reckons them from the strips alone: the
  middle is that of what one sees, less the game's own bars. Nothing may
  lie in a strip all the same.
- **Rig.spot**: the mark in the corner with 8 points round it. Nothing may
  lie under it, in outline, not by the box around it: from the player's side
  the board is narrow up there. The view steps back until it's clear (at
  most to twice as far).
- **GIVE** (1.12): for the middle's sake the board may be that much further
  off, no more; where that isn't enough it's as near the middle as it can be.
  From above on the fold the plain game's board is as large as it was (735
  points for 745). In the other worlds with the controls away it's 8 %
  smaller than it was, where the phone keeps a strip for the camera.
- While the pieces are being set out the picture stays in the middle of the
  free part: the sheet below is a bar like any other.
- tests/framing.test.ts (strips at the top, the foot and the sides, the
  limit, the mark), tests/browser/swipes.mjs (real strokes in the plain game
  on seven screens: as much over the board as under it, as much to its left
  as to its right, nothing under the mark by its outline, and large).

### Settings: no frame rate (2027-01-02)

User: "Get rid of the frame rate counter in settings". The switch is gone, and
what older settings or saves say of it is passed over. `?fps` in the address
still shows the figures, for work on the game (FEATURES.md APP-029).

### Pushed into a singularity, whatever its height (2027-01-02)

User, of the note that said "Only a Turrito or a Cabeza can be pushed into a
singularity.": "This is wrong. Any piece, regardless of height, that maintains
1-square footprint vertically can be pushed into a singularity."

So what may go in by itself may be pushed in: what stands on one square. In
both games: engine/rules.js and src/core/position.ts have to agree move for
move (tests/rules.test.ts, tests/whynot.test.ts), and the computer knows it
from there. The note says now: "Only a piece standing on a single square can
be pushed into a singularity." No older game or link changes: a move is kept
by its piece and its direction, and all that was allowed still is.
docs/memory/odd-shaped-pieces.md has the rule.

Seen on the way, in the new version: what was pushed by a roll into a hole two
squares off sank on the square before it, under the roller. It goes down in
the hole itself now (src/scene/table.ts #swallowing; tests/browser/moves.mjs
follows a Flaco and a tower of four, pushed by a slide and by a roll, and
taken back).

### The rain after a long standstill (2027-01-01)

Found by the test for hollow places, on GitHub's slow machine, not by the user:
"setValueCurveAtTime overlaps". A background recording (the rain, the city) is
played in passes, each planned when the last but one ends. If the page stands
still for longer than a pass, both fades of the next lie in the past; a browser
lets what's asked for in the past begin now, so they fall on one another, and
that it refuses. From then on every other pass was missing. A pass asked for
too late is joined where it would be by now (src/audio/ambience.ts `passAt`;
tests/audio.test.ts plays it with a clock that stands still for 3 seconds to
over an hour).

The crush test looked at Plano once, 0.18 s after the crush, when its strokes
of ink have only begun to fly: 0.25 to 0.3 % of the picture, at a limit of
0.25. At their fullest they're 0.3 to 0.5 %. It looks again now if it saw too
little.

The phone test on Android 14 met a phone out of breath, its screen a page
behind: once the page was taken from the app, which came back by itself; once
Back went to Chrome and not to the keyboard, and Chrome left the game. Both
are said in the log now and gone through once more. (In a browser Back does
leave the game without asking, FEATURES.md APP-004; the game is kept.)
