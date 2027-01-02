## Odd-shaped pieces: the shape system, Codo, Arco, Shoving (user-approved plan)

Agreed with the user, built in this order: 1) shape system, 2) Codo,
3) Arco, 4) Shoving law.

**Shape system (engine/shapes.js).** A piece keeps its bounding box
(row/col/w/h/z). An odd-shaped piece also carries `vox`, a canonical sorted
cube list "x,y,l;…" (x = column offset, y = row offset, l = level). Box
pieces have no `vox` and behave exactly as before.
- **Occupancy is 3D:** `piecesClash` compares per-square level bitmasks
  (`maskAt`). A box fills its footprint from the ground up. This is what
  makes overhangs and openings work: a piece 1 cube tall fits under a
  1-high overhang, and a Cabeza there is sheltered, not crushed.
  `pieceOccupancyVerdict` and `translatedCandidate` (rules.js) use it.
- **Rolling:** `rollVox` turns the cubes about the bbox's bottom edge.
  E: x'=l, l'=w-1-x; W: x'=z-1-l, l'=x; S/N the same on rows. The bbox
  moves like a box's. This is an exact inverse pair (undo relies on it).
  A tight bbox guarantees at least one cube is on the ground.
- **Ground cells only** (`groundCellsOf`) count for Missing Squares and
  Black Holes: an overhang may hang over either. Only a 1×1 piece can
  enter a hole, so odd shapes never do.
- **Swept path:** `rollSweepClashes` samples each cube's quarter-turn in
  the roll plane with a SAT test. It runs only when `anyOddShape(pieces)`,
  so box-only games are unaffected. Consequence: a piece can't ROLL into
  or out from under an overhang (its top edge would swing through it).
  It can get there by a Cabeza step or a Slide.
- `sameState` also compares `vox`; ai.js applyMove/undoMove copy `vox`.
- Rendering (engine/geometry.js, all centered on the bbox like
  makeRoundedBox, so pieceCenter/pivotFor/roll animation are unchanged):
  - `makePolycubeSmooth(piece, unit, radius, grow)`: the body. ONE
    seamless solid with the same rounded edges as a box piece: every
    odd piece is flat (one cube thick), so it is the shape's outline
    swept through its thickness, with exact normals. The cubes only
    explain a piece's size; they must never show as seams (user). Used
    for the chassis body (both themes, EDGE_RADIUS), Standard's grown
    silhouette shell, and the MATTER models. A shape that isn't flat or
    has a hole falls back to `makePolycubeRounded`.
  - `makePolycubeGeometry`: outside faces only, so EdgesGeometry traces
    just the real outline (Futuris's shell, the MATTER models' edges).
  - `makePolycubeRounded` (merged rounded cubes): fallback only. It
    showed grooves at the seams, and as Standard's shell those grooves
    cast thin self-shadow lines across the pieces.
- `cubeCount` (weight for landing audio; "bigger" for Shoving).
- Tests: `tests/shapes.smoke.mjs`.

**Codo** (`PIECE_META.codo`, log label "Co") is 3 cubes in an L.
- Poses: standing, flat, or balanced on one cube; all 12 are reached by
  rolling.
- Each roll costs 1 point. It crushes only with a cube landing ON a
  Cabeza. It never drops into a Black Hole.
- MATTER: a roster counter from 0 to 4 (default 0). It replaced the inert
  "L-Pentomino" checkbox.
- Openings: `PIECE_ORIENTATIONS.codo` holds 8 starting poses, each with
  `vox` (standing ×4, flat ×4, never balanced). `generateAnomalySetup`
  mirrors Light's cubes with `mirrorVox`.
- Test-only hooks (set `window.__EC_TEST_HOOKS__`):
  `__EC_TEST_SET_PIECES__`, `__EC_TEST_PIECES__`, `__EC_TEST_MOVE__`,
  `__EC_TEST_SCREEN_POS__`.
- Tests: `tests/e2e-codo.mjs` (a sheltered Cabeza under a real roll; the
  AI with Codos) and the theme-futuris smoke test (mirrored openings).

**Arco** is one MATTER counter from 0 to 4 (default 0) plus a size
choice, `matter.arcoSize` ("chico" / "alto" / "ancho"), which applies to
every Arco in the game.
- The size choice is a segmented control (testids `arco-size-*`), and it
  replaced the inert "Arch" checkbox.
- Each size is its own piece type (`ARCO_SIZES` in engine/constants.js),
  each rolling for 1 point:

| Type | Label | Cubes | Size | Opening |
|---|---|---|---|---|
| `arcoChico` | AC | 5 | 3 wide × 2 tall | 1 wide |
| `arcoAlto` | AA | 7 | 3 wide × 3 tall | 1 wide × 2 tall |
| `arcoAncho` | AN | 6 | 4 wide × 2 tall | 2 wide |

- Whatever fits the opening can stand in it (3D occupancy), and a Cabeza
  there is sheltered.
- Openings (`PIECE_ORIENTATIONS`): upright across the row. The Chico and
  Ancho can also lie flat as a U, opening north or south. The Alto is too
  deep for the 2-row home band, so it always starts upright. Placed by
  hand, every way it can stand (engine/placement.js `setOutPoses`): 12
  each, lengthwise too, opening sideways, upside down, on its end.
- The summary and variants read "Arco Alto" etc. (`rosterItemLabel`).
- A piece inside an upright Arco blocks the Arco from tipping sideways,
  because its leg would sweep through it. It can still roll along its
  length.
- Tests: the Arco cases in `tests/shapes.smoke.mjs` and
  `tests/e2e-odd-pieces.mjs` (renamed from e2e-codo.mjs), and the size
  control in `tests/e2e-singularity.mjs`.

**Shoving LAW** (`laws.shoving`). Rewritten to the user's rule (user
report: "an Opa could not displace a standing Flaco, it seems to judge by
height"). It never judged by height; the Opa was refused for three other
reasons: an Opa shove costs 3 points (above a 2-point turn), a roll lands
2 deep so a 1-square push left the piece under the Opa, and only ONE piece
could ever be in the way. The rule now, confirmed with the user:

- The pieces in the way are everything overlapping the mover's landing:
  one, or several SIDE BY SIDE (a Turrito and a Cabeza abreast against an
  Opa's face are both pushed).
- Legal only when the mover's mass (cubes, `cubeCount`) is GREATER than
  the COMBINED mass of the pieces in the way. Mass, never height (an Opa,
  8, pushes a standing Flaco, 2, though they're equally tall).
- A SLIDE pushes them exactly 1 square. A ROLL pushes each just clear of
  where the roller lands (a piece right against a rolling Opa goes 2, one
  in the far half of its landing goes 1). Rolls and slides both shove.
- LINES ARE NEVER PUSHED: any piece in a pushed piece's path (even one
  that's itself in the mover's way) blocks the shove. Every square passed
  over must be on the board and not a Missing Square.
- Any piece standing on one square can be pushed into a Black Hole,
  whatever its height, as it can go in by itself; it comes out one square
  past the paired hole. (Since 2027-01-02, both games; until then only a
  Turrito or a Cabeza. User, of the why-not note that said so: "This is
  wrong. Any piece, regardless of height, that maintains 1-square footprint
  vertically can be pushed into a singularity.")
- A roll onto a lone enemy Cabeza stays a crush, not a shove.
- Being pushed onto the far row never wins.
- Cost unchanged (user's choice): `SHOVE_COST = 1` extra (`moveCost`),
  gated by `withinBudget`. A shoving slide costs 3, a shoving roll 2, an
  Opa shove 3: an Opa only shoves with 3 Actions Per Turn (the menus warn,
  `shove-opa-needs-three`).
- Push distance is fixed by the rule (the old "1 square / as far as it
  travels" setting is gone for good). WHICH MOVES SHOVE is a setting again
  (user request, 2026-09-27): "Slides and rolls" (the rule above; the
  default until 2026-10-21, see DEFAULTS below)
  or "Slides only" (a roll into a piece is simply blocked, as without the
  law). Engine: `ACTIVE_LAWS.shoveOnRolls` (default true) gates
  `rollShove` in legalRolls. Shared model: `sel.shove = { onRolls }`
  (`SHOVE_SETTINGS`, `lawsForEngine` passes `shoveOnRolls`,
  `shovingName` "Shoving (slides only)" in the summary); a save without
  it means slides and rolls, an old save's `onRolls: false` is kept, its
  `far` dropped. UIs: Tienda `tienda-shove-settings` /
  `tienda-shove-onRolls-on|off`; the sphere `shove-settings` /
  `shove-onRolls-on|off` (+ cost note); Lluvia `lluvia-shove-settings` /
  `lluvia-shove-onRolls-on|off`. Warnings: slides and rolls with an Opa and
  no 3 Actions `shove-opa-needs-three`; slides only without Slide
  `shove-needs-slide`, without 3 Actions `shove-needs-three`. Lluvia's LAWS
  panel now shows all law warnings too. Rules text follows the setting
  (RulesCards `shovingText`, the piece card).
- WHICH PIECES A SHOVE MAY PUSH is the second setting (user: "all pieces
  or only opponents", first for rolls; then "available for [slides] only
  as well ... written into the chassis", one choice for both): "All
  pieces" (default) or "Only opponents'": a slide or roll into one of its
  own side's pieces is blocked, as without the law (`tryShove` checks
  `ACTIVE_LAWS.shoveOwn`; shown with either Shoves on choice). Written
  once in `chassis/shove-settings.js` (SHOVE_SETTINGS, shoveOf, shoveLaws,
  shoveSummary, shoveChosen, shoveNow), read by rules-selections (the
  store, the gate menus), Futuris's sphere, Lluvia, the corner menu and the
  rules cards. Selection `shove: { onRolls, own }`; a save's old
  `ownOnRolls` keeps its answer; replay letter `o: 0` unchanged.
- DEFAULTS (user, 2026-10-21, a phone screenshot of the Cabeza Nova menu
  with Slides only and Only opponents ringed: "Make the orange
  highlighted buttons the default, globally. Right now, it's the other 2,
  but these should be the defaults."): "Slides only" and "Only
  opponents", `DEFAULT_SHOVE = { onRolls: false, own: false, v: 2 }` in
  chassis/shove-settings.js, which every menu starts from (the store's
  order form, the gate sheets, Futuris's sphere, Lluvia's terminal).
  Shoving switched on as it comes brings Orthogonal slide (Slides only
  needs it, the standing rule). Saves: `v: 2` marks a setting saved
  since; one without it still on both old defaults (slides and rolls,
  all pieces, or nothing saved) reads as today's, once, so a menu left as
  it was shows the new ones; any other old answer is kept (`shoveOf`).
  Slide switched off now flips Slides only to Slides and rolls only while
  Shoving's on (it did whenever, which moved untouched menus off the new
  default); All laws off keeps Shoving's setting as it was. The menus'
  buttons read the setting through `shoveOf`. The engine's own base is
  unchanged (`ACTIVE_LAWS.shoveOnRolls/shoveOwn: true`, what a law set
  without them gets: the engine tests, `__EC_LAWS__`); every game states
  both. Replay codes unchanged (`s: 0` / `o: 0`, absent meaning true), so
  a default game's code now carries both letters. Tests:
  rules-selections.smoke (defaults, old saves, Slide off with Shoving off,
  All off), e2e-tienda / e2e-gate / e2e-lluvia / e2e-singularity (the
  menus start on Slides only and Only opponents, Slide on with them).
- PIECES BEHIND is the third setting (user, 2026-10-23, of the Shove
  law card's "Anything behind them blocks": "add a chassis level rule
  toggle, or that allows anything behind a pushed block, a pushed piece.
  Usually a pushed piece is blocked if there's anything behind it. In
  this case, this rule that can be toggled will allow you to push however
  many blocks are in the path behind it, as long as the total number of
  cubes is less than the pushing piece."): "Block" (the default, the rule
  as it was) or "Pushed too": the whole line in the way goes along, as
  long as everything pushed, all together, has fewer cubes than the
  mover. Engine: `ACTIVE_LAWS.shoveChain` (default false) sends tryShove
  to `shoveLine` (rules.js). It takes pieces nearest first along the
  push, then round again for any that only a piece taken later runs into
  (an L wrapped round the pushed piece, an Arco over a Turrito). Each goes
  just clear of the landing and of those pushed ahead: a slide one
  square, a roll no further than its reach (the landing's depth). With
  Only opponents every piece of the line must be the other side's. The
  board's edge, a Missing Square, or a hole reached by anything that
  stands on more than one square stops the whole move; what stands on one,
  however tall, drops through (since 2027-01-02; before, only a Turrito or
  a Cabeza) and comes out past the paired hole, pushing nothing there. A
  final check: every end clear of the landing, of everything not pushed
  and of each other, and nothing not pushed passed over (rolls).
  Selection `shove: { onRolls, own, chain }` (`chain` false in a save
  from before); `shoveLaws` gives shoveChain; the summary adds ", whole
  lines"; LINE_PUSHED is the sentence in every menu's line, the rules
  text (shovingText) and the sphere's blurb; a new rules card "Shove a
  line" (an Opa sliding two Turritos). Test ids: the store
  `tienda-shove-chain-on|off`, the sphere `shove-chain-on|off`, Lluvia
  `lluvia-shove-chain-on|off`, the gate `gate-shove-line|block`. Replay:
  "shoveChain" in the code's law list `l` (VANILLA_LAWS false, so an old
  code blocks). shoveFromLaws now carries `v`: without it the corner menu
  read a game's settings as an old save and showed the defaults (a game
  of Slides and rolls / All pieces read Slides only / Only opponents).
  Tests: engine.smoke (lines on slides and rolls, the cube limit, gaps,
  beside the line, the edge, Only opponents, a hole, an L wrapped round,
  the AI finding a line shove), shove-line.smoke (3,000 random boards
  with L's and Arcos, half with singularities and Missing Squares: every
  shove on the board, nothing in one place, under the mover's cubes,
  along the move; and every shove legal with Block the same with Pushed
  too), replay.smoke, rules-selections.smoke, e2e-rules (19 tiles),
  e2e-gate / e2e-lluvia / e2e-tienda / e2e-singularity (the third row and
  its line). On a phone (390 wide) the row fits everywhere: the store's
  form on one line, Lluvia wrapping as its other rows do.

Other pieces:
- The move carries `shoves: [{ id, row, col, teleports }]`, one per
  pushed piece; `applyShoves(pieces, shoves)` (rules.js) moves them.
- ai.js applyMove/undoMove move every pushed piece; the net-zero checks
  and the split-turn dedupe treat a shove as the turn doing something.
- Chassis: commit and the follow-up move preview use `applyShoves`; step
  records carry `shoved: [ids]`; settleTurn never voids a turn that shoved.
- Animation: `animateStep(..., shoves)` glides each pushed piece on its
  own carrier over the same duration (`anim.current.push` is a list).
  Undo snaps them back when the turn is restored.
- `rollSweepClashes` (shapes.js) takes a list of pieces to ignore (the
  pieces a roll pushes).
- Tests: the Shoving block in `tests/engine.smoke.mjs` (Opa vs standing
  Flaco on a roll and a slide, side by side, lines, mass sums, height
  ignored, holes, edges, costs, crush, AI), `tests/e2e-shoving.mjs` (a
  slide, a roll, the Opa pushing a Turrito and a Cabeza side by side in
  the real game, an AI turn), and the no-settings checks in
  `tests/e2e-singularity.mjs`, `tests/e2e-tienda.mjs` and
  `tests/rules-selections.smoke.mjs`.

Audio: the collapse roar's peak was trimmed from 0.022 to 0.018. At the
end of the collapse the roar, the drone and the bell's tail sum; the
bell test measured up to 0.98 before the trim and ≤0.86 after.

**Anomaly button shuffles the game's own pieces.** `handleAnomaly`
(themes/futuris.js) builds its roster from the pieces on the board
(`rosterFromPieces`: Dark's pieces counted by type), not the classic
five. So a game set up on the sphere keeps its Codos, Arcos, extra
Cabezas and so on, and only their layout changes. A plain board still
gets the classic five. If the generator can't fit the roster, it falls
back to the classic five; in that case the button leaves the board
alone. Test: `tests/e2e-anomaly.mjs`.

**AI evaluation rework** (engine/ai.js). Reported problem: the AI leaned
on moving its Cabeza. Measured with the new AI-vs-AI simulator
`tests/ai-sim.mjs` (`node tests/ai-sim.mjs <classic|matter|holes> <tier>
<tier> <games> [timeScale]`, with `AI_OLD=<copy of ai.js>` for a
`tier:old` opponent and `AI_OVERRIDE` JSON for trial settings). It
isn't part of `npm test`, since a run takes minutes.

Old AI findings:
- The score was driven by "rows the lead Cabeza has advanced" (12 per
  row), so walking the Cabeza forward outscored anything a block could
  do. It moved the Cabeza in 30–58% of turns, and most games ended with
  that Cabeza crushed.
- With two Cabezas it only looked at the furthest one, so losing the
  other cost nothing (MATTER games lasted ~6 turns a side).
- It only ever feared crush threats and never valued making one.
- Under Split Movement (~1000 turns a side) it searched 1 turn ahead at
  every tier.

The new evaluation:
- **Route cost:** steps to the goal row around pieces' ground cubes and
  Missing Squares, +3 per square an enemy block could land on next
  (`cabezaRouteCost`, a ring-buffer Dijkstra).
- **Material:** 400 per Cabeza.
- **Mobility** over rolls and Cabeza steps (slides skipped for speed;
  they never crush).
- **Threats by side to move** (`evaluatePosition(..., toMove)`): a
  Cabeza the mover can crush is lost (last one: 20000). A threat to the
  mover costs 25, or a Cabeza if two are hit at once.

Search:
- A per-tier **beam** (Easy 0, Medium 8, Hard 12; ×3 at the root;
  game-ending turns are always kept).
- Depth-1 nodes reuse their ordering scores as leaf scores.
- Tie-safety checks are computed lazily.
- `lastSearchInfo.depth` reports the depth reached.

Rules speedups:
- Hole and Missing Square checks exit early when there are none.
- `rollVox` results are cached.
- The sweep check skips box-vs-box pairs and far pieces, and
  bounding-box rejects before SAT.

Results (sim, both colours):
- New Medium vs old Medium: 11/12 on the classic board, 12/12 in MATTER.
- New Easy vs old Easy: 13/20 classic (1 draw), 17/20 MATTER.
- Tier order holds: Hard beat Medium 7/8 on the classic board, and
  3 wins / 0 losses / 5 draws in MATTER. Medium beat Easy 12/16.
- Cabeza-only turns for Medium on the classic board fell to ~16–21%.

The style nudges (cabezaRepeatBias etc.) are unchanged.

**AI early stop** (findBestAiTurn, `earlyStop`, on by default). A
depth that runs out of time is thrown away, so searching it only burns
the CPU the 3D scene is competing for. The AI already runs on its own
Web Worker, and the main thread does no extra work while it thinks;
frames slow only from CPU contention. So more workers would make it
worse, not better.

The rule: stop once the depth just finished took more than 1.25× the
time left. A deeper search is never faster, so the next one can't
finish.

Measured from 102 recorded searches (per-depth times in
`lastSearchInfo.depthMs`):
- Predicting further ahead is unsafe: the next depth took 1.1× to 25×
  the last.
- This rule never lost a depth, and saved 4–13% of think time
  (Hard: ~0.2–0.5s).
- Live with/without comparison: 33 of 34 same move, 0 shallower.

**Cantilever Pivot LAW** (`laws.cantileverPivot`, the sphere's LAWS
checkbox).

Who can pivot: a piece standing on exactly ONE cube (`pivotCellOf`, which
means a Codo balanced on one cube; no Arco pose or box qualifies).

The move:
- A quarter turn about the vertical axis through that cube, as move
  keys `pivot-cw` / `pivot-ccw` (clockwise as seen from above, rows down
  the screen). Each costs 1 point and each undoes the other
  (`INVERSE_DIR`).
- A half turn is two quarter turns the same way, so the player picks
  which way round.
- `pivotPiece` (shapes.js) turns the cubes. `legalPivots` (rules.js,
  merged into legalMovesFor) needs the new pose on the board and clear
  of other cubes, plus no clash along the way (`pivotSweepClashes`).
- The swept check samples the arm at angles with the SAT test in the
  board plane. A one-square arm sweeps its destination and the diagonal
  between the headings. Only a piece with a cube at the arm's level (2+
  tall) blocks it, and swinging over the board edge is allowed.
- The arm never crushes: a Cabeza under it is sheltered.
- Caught in a narrow Arco, no turn at all (user, 2026-11-23: "If a piece
  is captured or caught between a narrow arch, whether it's tall or
  short, it should not be allowed to rotate. If it is caught underneath
  a laying down wide arch, it should be allowed. This is a global
  rule."). `caughtInNarrowArch` (shapes.js), checked first in
  `legalPivots`: a cube of the piece in the opening of an Arco Chico or
  an Arco Alto, any owner's, standing or lying, any way up. The opening
  is what the arch's own box (its footprint, its lowest to highest
  level) holds empty: the Chico's one square, the Alto's two. The Arco
  Ancho (opening two wide) never catches. Only pivots are refused; rolls
  and slides out of the opening are as before (the legs already block
  the sideways ones). Lying flat, the arch is one cube high, so an arm a
  level up over its opening isn't caught, and before this a Codo standing
  in a lying Chico's notch could swing its arm over the legs (the user's
  game, Futuris). The rule texts say it (LAW_TEXT and the Pivot card in
  RulesCards.jsx, rules-selections.js, the sphere's blurb), es and vi
  too. tests/shapes.smoke.mjs.

Chassis:
- The spin reuses the roll carrier with axis +Y through the planted cube
  (clockwise is a negative angle).
- `nextStateAfterDir` inverts it for undo.
- **Move cue: curved arrows** (user found the first version, a square
  marker on the destination, invisible/unclear). `buildPivotArrow`
  (chassis, module scope) draws, per legal way round, a tube arc plus
  a cone head, floating just above the piece. It sweeps round the
  planted cube from the arm toward its destination, in the owner's glow
  colour, breathing at rest and flaring near-white on hover.
- It returns the `{ root, setOpacity, tick, dispose }` indicator shape,
  so the ghost fade/hover code drives it, plus `hit`: a fatter invisible
  tube (kind "ghost") for picking. Being above the board it's nearer the
  camera than the roll markers, so a tap on the arrow always means the
  pivot.
- Test hook: `__EC_TEST_PIVOT_ARROW_POS__(dir)`.
- The view flips 180° with the player to move, so "clockwise" on screen
  depends on the side. The arrows are drawn in board space, so they're
  always right.
- The move log shows the keys (e.g. `Co: pivot-ccw.pivot-ccw`).

The AI finds pivots through legalMovesFor.

Not built from the design doc: the swipe gesture (the arrows are tapped).

Tests: the `[pivot]` block in tests/engine.smoke.mjs and
tests/e2e-pivot.mjs.

**Swing past the edge** (2026-12-10; user: "As a global rule, Cantilever
pieces should be able to swing outside the boundaries of the [board] ...";
asked whether the arm may stop out there or only pass out there on the
way: "b, but make it a toggleable rules option. Off by default."). A
switch of Cantilever pivot's own, under it in every menu while it's on
(the gate sheets, the store's order form, Lluvia's terminal, Futuris's
sphere): `sel.pivotPastEdge` (the sphere's `selections.pivotPastEdge`),
`ACTIVE_LAWS.pivotPastEdge` to the engine (lawsForEngine, only with the
law). Off, nothing changes: a swing must end with the whole piece over
the board. On, where a quarter turn one way would leave the arm out past
the edge, that way is a half turn the long way round instead: keys
`pivot-cw2` / `pivot-ccw2` (PIVOT_HALF_KEYS, constants.js;
`pivotQuartersOfKey` 2, `isPivotKey` and `pivotTurnOfKey` take them,
INVERSE_DIR pairs them), 2 points (moveCost: `move.quarters`, offered
only with 2 left, legalMovesFor), legal when it ends over the board clear
of every piece, the quarter out there clear of every piece on the board,
and neither quarter's sweep hits anything (pivotSweepClashes twice); not
when it would end where it began (a Cruce on its stem). It can't stop
half way, out past the edge. `pivotPiece(piece, turn, quarters)`. The
chassis: the half turn's swing 180° (1.6 x ROLL_MS), its arrow half round
out over the edge, a swipe that way takes it, Undo takes it back the same
way round, the check-show turns it too. Replays: in the code's law list
(VANILLA_LAWS), and a pasted log with a `pivot-cw2` reads it as on
(lawsSeen, 2 points). Said in the rules: PIVOT_PAST_EDGE's Off/On lines
(rules-selections.js), PIVOT_EDGE_TEXT on the Pivot card and in the
game's rules list (RulesCards.jsx pivotText), the Piece guide's line, the
corner menu's card ("Swing past the edge" On/Off under the law), "{law}
(past the edge)" in summaries; es and vi. Presets carry it (fromSphere,
toSphere, selectionOfGame, ENGINE_LAWS). Tests: `[pivot past the edge]`
in engine.smoke, replay.smoke, rules-selections.smoke, presets.smoke,
e2e-pivot (6: the arrows, the tap, 2 points, the log, Undo, off), and the
switch in each menu: e2e-pivot-guide (store, gate with Play, Lluvia),
e2e-singularity (sphere). (Since Stop past the edge, below, it's the
second of the setting's three choices: the menus' Switch rows became
three-choice controls, PIVOT_PAST_EDGE became PIVOT_EDGE, and its
summary reads "{law} (swings past the edge)".)

**Stop past the edge** (2026-12-10; user, while Swing past the edge was
being built: "Another configurable toggleable option would be to allow it
to end the turn outside of the board", then of the worry that a piece
hanging out could slide along the edge "like an upright flocko": "It can
slide even with a portion off the board. It can tip back onto the board.
But I think, so sliding should be allowed. Yeah, let's just try that."
Asked to "Explain all the options in more detail and then give me a
step-by-step checklist", the five picks: "One setting, 3 choices", "Any
raised part", "Any slide", rolls "May land partly out", pushes "Same as a
slide"). Cantilever pivot's own setting is now one setting, "The board's
edge", with three choices (PIVOT_EDGE, rules-selections.js): Over the
board (the default), Swing past the edge, Stop past the edge.
A selection keeps it as two booleans, `sel.pivotPastEdge` (Swing) and
`sel.pivotStopPastEdge` (Stop), never both (normalizeSelections;
pivotEdgeOf / setPivotEdge / pivotEdgeChoice), and the engine gets
`ACTIVE_LAWS.pivotStopPastEdge` (setActiveLaws clears pivotPastEdge when
it's set: the half turn the long way is two quarter turns then, either of
which may stop out there, so there's no half-turn move). The rule is
about where a piece stands, not how it got there: `placedOnBoard(piece)`
(rules.js; `stopPastEdge()` is the law on, with Cantilever pivot) is
inBounds, or, with Stop, every ground cube (groundCellsOf) on a square of
the board. Every move asks it in place of inBounds: rolls
(evaluateBlockLanding, rollShove), slides and steps (translatedCandidate),
pushed pieces (tryShove, shoveLine) and quarter turns (legalPivots; the
planted cube doesn't move, so a quarter turn is always placed). A box
stands on every square it covers, so only an odd shape hangs out; a
Cabeza (1x1) never does; a cube out there has only air under it, so it
crushes nothing and nothing lands on it, but two pieces' parts out there
clash like any cubes (piecesClash, the sweeps). Black-hole ejections stay
inBounds (only 1x1 pieces go through). why-not.js: "edge" marks the
ground cubes that would leave the board and carries `hangs`, and the
bubble adds "Only a part held up in the air may go past the edge."
The AI needs nothing: its grids mark only ground cubes. Replays: in the
code's law list (VANILLA_LAWS); a pasted log can't show it (its quarter
turns read like any, and the standard start has no piece that could hang
out). Said in the rules: PIVOT_EDGE's three choices with the chosen one's
words under them in every menu (gate `gate-pivot-edge-{over,swing,stop}`
and `gate-pivot-edge-note`; store `tienda-pivot-edge-*` and
`tienda-pivot-edge-now`; Lluvia `lluvia-pivot-edge-*` and
`lluvia-pivot-edge-now`; sphere `law-pivot-edge-*` and
`law-pivot-edge-now`), PIVOT_STOP_TEXT on the Pivot card and in the
game's rules list (pivotText), the Piece guide's line ("its arm may stop
out past the board's edge"), the corner card ("The board's edge" with the
choice's name), "{law} (stops past the edge)" in summaries; es and vi.
Presets carry it (fromSphere, toSphere, selectionOfGame, ENGINE_LAWS).
Drawn: every world draws a part past the edge as it is, checked with a
piece hanging past each edge in all twenty of Other realities (the twelve
pages the site builds, Parrish's two looks, the Lab's nine designs) and in
Cabeza Nova's page in its four worlds, wide and on a phone (user, of "All
twelve worlds" in the report: "What did you mean by this?" It had meant
the twelve pages, and Nova's page, Parrish's second look and eight of the
Lab's designs hadn't been looked at yet; they were then, before saying
so again). In Noir it can cover the board's letters,
and a 2-long arm past a side edge on a phone, or past the far edge in a
wide window, reached the screen's edge until the camera was made to make
room for it (the same day, docs/memory/05-camera-input.md, "Room made for
a piece out past the board's edge"). Tests: `[stop past the edge]` in engine.smoke,
replay.smoke (a game that hangs out replays from its code),
rules-selections.smoke, presets.smoke, e2e-pivot (7: the arrows, the tap,
1 point, Undo, the turn ending out there, a slide along the edge),
e2e-pivot-guide, e2e-singularity.

**Hard's thinking time: 4300 -> 3500ms** (user request, to shorten the
stretch where the AI and the 3D scene compete for the CPU). Sim vs
Medium on the classic board, both colours:
- 3500ms / beam 12: 7 wins, 0 losses, 3 draws.
- 3000ms / beam 10: 5–5. 3000ms / beam 8: 4 wins of 10.

**Free detours (user rule: "any move that returns to a previous position
should not deduct a movement point").** The chassis commit keeps
`turnTrailRef`: one entry per move this turn, each holding the board plus
the turn's bookkeeping (points used, moved ids, steps, notation, selected
piece) from just before that move.

When a human's move recreates one of those boards, the turn rewinds to
it. The points spent since are refunded, and the steps and notation are
trimmed. Back at the turn's start, the turn is simply open again, with
the piece still selected.

Examples: roll E then W, pivot there and back, or a Split turn's second
piece stepping home.

Limits:
- A crush or shove is never rewound.
- AI turns are excluded: its plans never detour, and its replay counts
  the points it planned with.

The old "rolled out and back voids the turn" branch in settleTurn only
triggers now when the detour happens to end the turn some other way.

**Pivot input, round 2.**
- Arrows are thicker (tube 0.1 square).
- The invisible tap tube is much fatter (0.42 square radius), so near
  misses no longer hit the roll markers under the arm.
- New **swipe** (`pivotDrag` in the pointer effect). Armed on pointerdown
  on one of the player's pivot-eligible pieces: the selected one, or any
  of theirs before the turn starts.
- A swipe across the arm, where the sine between the arm's on-screen
  vector and the swipe is over 0.55, picks cw/ccw from its screen sense.
  That's safe because the camera always looks down on the board, so
  screen clockwise is board clockwise. It claims the gesture, lights the
  matching arrow via hoverShadow, and commits on release.
- With a Slide also armed: grab near the arm to pivot, near the base to
  slide (`preferred`).
- Tests: tests/e2e-pivot.mjs 1b (pivot back is free), 1c (swipe) and 5
  (roll out and back is free).

**Futuris piece occlusion (depth twin).** Futuris's glass bodies don't write
depth (self-z-fighting fix), so translucent pieces were layered whole,
by their centres. A balanced Codo over a 1x3 painted its base over the
1x3 standing in front of it; no single order works when an arm is in
front and a base behind.

The fix is in `buildPieceVisual`: every body gets a child "depth twin"
(same geo, shared `PIECE_DEPTH_MATERIAL`, colorWrite off, depthWrite on,
renderOrder 0.5: after the grid's -10, before bodies at 1). Each body
now only shows where nothing stands in front of it, per pixel, and the
grid still shows through the glass. It's never picked (picking isn't
recursive) and casts no shadow.

The glass look is kept by a **see-through layer** (user: "this must be
addressed" after the twins alone made pieces read solid).
`seenThroughCopy` adds a copy of each body and outline with
`depthFunc: GreaterDepth` and renderOrder 0.7. It draws only what lies
BEHIND the frontmost surface (its own back edges, other pieces further
back); the front glass (renderOrder 1) then blends over it. Behind
things show through dimmed, as through glass, but can never paint over
a piece in front. The frontmost surfaces fail "greater", so nothing is
drawn twice. The copies' materials are disposed with the originals'
(the material "dispose" event). Standard's pieces are opaque, so it's
unaffected.

Only behind glass (2026-11-13; user, a phone screenshot of Futuris, a
black hole's orb on the square in front of a tall glass piece and a
block, both painted over it, outlines and all: "These are not layered
correctly."). "Greater" passed behind anything nearer, so a solid thing
in front of every piece (the orb and its ring: opaque, drawn before the
twins) was taken for glass and the pieces behind it painted over it.
Now the twins mark the stencil (1, ReplaceStencilOp where they lay their
depth down: a piece the nearest thing there) and the copies draw only
where it's marked (EqualStencilFunc, nothing written). Where a solid
thing is nearer than any piece, no twin passes and nothing's painted.
Left: a piece's glass, then something solid behind it, then another
piece further back; that last one is seen over the solid thing through
the front glass (one depth buffer can't hold both). Nothing else in the
game uses the stencil; Futuris renders straight to the canvas, which has
one. tests/e2e-glass-layers.mjs (the orb's face the same with a tall
piece behind it as without, 125 apart before; glass in front of the orb
still drawn over it; a piece behind another's glass still seen through
it).

**Clearance rule** (user, confirmed by Q&A), in `rollSweepClashes`
(shapes.js):
- A Cabeza never blocks another piece's swing (it's lower than a cube).
  It is still sheltered, and still can't be landed on except by a crush.
- Nor, since 2026-10-08 (the user's choice: "swing over 1-tall pieces"),
  does a piece one cube tall (other.z <= 1) where it stands on the
  roller's own side of the edge it tips over: the roll rises over it (in
  the animation the swinging cube briefly passes through its top). Asked
  because a flat Cruce couldn't stand up on its stem with a Flaco lying
  beside the stem (its bar's end swept through the Flaco). Beyond that
  edge, where the roller comes down, it's in the way as ever (the user,
  the same day: a Hombro came down onto a Cabeza through the Turrito
  beside it, "it should have only been able to travel over the Flaco").
  Taller pieces in the way, and anything on the landing, still stop it.
  Pivots are as they were.
- A piece sheltered wholly under an overhang or in an opening blocks the
  roll only if it reaches the underside (`leavesClearance`): its top
  level must be at least the lowest roof cube above it. For example, a
  Turrito in an Arco Alto's 2-tall opening never blocks, and a standing
  1x2 there does.
- A piece that fills the gap still only blocks the moves that swing into
  it; rolling away stays open.
- Pivot sweeps skip Cabezas too.
- Tests: the clearance block in tests/shapes.smoke.mjs.

**Points-left counter** (option 1 of the user's choices).
- Toggled by an icon in the dock's bottom-right corner (`points-toggle`),
  left of Sound, or in its place when a theme has no audio.
- Remembered in localStorage `el-cabeza:show-points`; off by default.
- During play (hidden while the dock panel is open) it shows one dot
  per point of `turnBudget()` at the bottom centre, labelled "Action points", dimmed (filled 0.55, spent 0.28) per feedback (`points-counter`,
  `data-left`). Filled dots use the player's accent (Futuris cyan/amber,
  glowing) or body colour (Standard); spent dots are hollow. (Since
  2026-10-29 each side's dots are its pieces' colour in every world:
  08-visual-invariants.md.)
- `pointsPulse` flashes it when a free detour refunds points.
- Test: tests/e2e-points.mjs (both themes).
- Counter lifetime (user): shown from Begin Game until the next game's
  setup (`!awaitingBegin`), so it stays up through the win placard and
  the ended screen. After the game ends it holds that game's last turn
  (`pointsFinal { player, left }`, set in both win branches of commit and
  in handleEndActiveGame; cleared by the New Game reset). Leaving via New
  Game, Singularity or a theme switch clears it.
- Dots are 9px with a 5px gap.

**Dock "who's playing" line** (`dock-players`). From Begin Game onward
(`!awaitingBegin`), the dock's footer strip (the one Sound's icon sits
in) shows e.g. "DARK: AI (HARD) │ LIGHT: YOU", or "Human" for both
sides. It's absolutely placed with an ellipsis before the corner icons,
so the dock never grows (user: docks as small as practicable).

Pivot test fix: taps target a real cube via `__EC_TEST_CUBE_POS__(row,
col, level)`. The Codo's bounding-box centre is the inner corner of its
L, where a tap can slip through the notch at some camera angles, which
made e2e-pivot flaky in the full suite.
- e2e-points closes the dock the way a player would (`closeDock`). In
  Standard the dock can reopen by hover right after Begin Game, when it
  folds back under a pointer still resting on the button; the counter
  hides under an open dock. That's existing Standard dock behaviour.

**Readability pass (user):**
- `dock-players` is now 11px in the dock's text colour (`COLORS.charcoal`)
  at 0.8, from 9px slate at 0.75.
- INFO button (revealed by tapping the title) is 10px, and 11.5px in the
  top-right corner phase (from 8px).
- The relocated masthead is a 0.22-opacity watermark and the button
  lives inside it, so while `infoBtnVisible` the masthead comes up to
  0.9 (1 in the other phases) over 0.3s, then fades back over 1.1s.

**Standard dock reopening after Begin Game (fixed).** The dock piece had
`onPointerLeave={handleDockPiecePointerUp}`, so a pointer leaving it
counted as a tap and opened the dock. After Begin Game the panel folds
back into the piece under a pointer still resting on the button; the
piece then slides to its corner, "leaving" the pointer inside the hitbox,
and the dock reopened. `handleDockPiecePointerLeave` now only ends a drag
and cancels the hover timer, never opening the dock.

**AI piece fixation (user report).** In a 3-action MATTER game the AI
moved its Turrito in ~21 of 27 turns, shuffling S.S.S / N.N.N. Causes:
- Shallow search: 1–2 turns deep with 3 actions + slides + pivots, so
  development rarely pays off within the horizon.
- The Turrito is the cheapest piece to reposition for threats and blocks.
- The legacy `turritoBonus` (Medium 0.9, Hard 1.6) specifically rewarded
  advancing it.

Fixes:
- `turritoBonus` is 0 in all tiers.
- New root-only `pieceRepeatBias` (Easy 8, Medium 6, Hard 5) × consecutive
  AI turns that piece has moved. It generalizes `cabezaRepeatBias` to the
  other pieces, with the same exemptions (danger resolution, crush/win).
  `findBestAiTurn`'s 6th param is `pieceStreaks` (id -> streak); the
  chassis tracks it in `aiPieceStreaksRef` and passes it through the
  worker.
- Sim `user` scenario (`tests/ai-sim.mjs`) mirrors the reported game.

Results, new vs previous:
- Longest same-piece run fell from 15 to ≤3–6.
- Medium in the user setup: 9–5 (2 draws). Easy: 7–5.
- Classic Medium: 5–5.


## Interlocked pieces run into each other (2026-10-21)

User (a phone video of the City at 10 PM, two Arcos lying as U's, each
one's leg in the other's gap): "We've got some Z fighting happening when
two Arcos are laying down next to each other. Not really sure how we can
handle this. Give me some ideas."

Why: every block is drawn at PIECE_SCALE (0.87 a cube) about its own
middle, on squares SQUARE_SIZE (1.056) wide (engine/geometry.js
voxCubeCenters; the City's voxModel the same), so each cube sits
(1.056 - 0.87) = 0.186 nearer its piece's middle per square out from it.
A leg in another piece's gap shrinks toward its own middle, the gap's
walls toward theirs: the two legs overlap by 0.186 (18% of a square),
roofs at one height, so they flicker (z-fighting); in the wood worlds
one block sinks into the other. Every world, every interlock of that
kind (a U's gap, the 2-wide Ancho's too); nested L corners don't.
Reproduced with __EC_TEST_SET_PIECES__ (light arcoChico row 4 col 3
"0,0,0;0,1,0;1,0,0;2,0,0;2,1,0", dark row 5 col 4
"0,0,0;0,1,0;1,1,0;2,0,0;2,1,0").

Offered (a sheet of mock-ups made by moving the live meshes): 1 pressed
together, what real pieces would do (each slides 0.093 toward the other
so each leg sits exactly in the other's gap, touching; every world,
shapes unchanged; recommended); 2 one roof always on top (a hair higher:
stops the flicker, still overlapping); 3 slim the legs where they meet
(to keep the usual gap they'd lose ~40%); 4 odd pieces drawn
square-to-square (14% longer, a length change on standing up); 5 a rule
against interlocking.

Picked 1 (user: "go with this.: Press them together (recommended)").
Built: engine/shapes.js pressOffsets(pieces) -> Map id -> { x, z } (world
units, a drawing offset only; the squares stay the rules'): every
piece's cubes at their drawn places (box pieces as their cubes, Cabezas
left out), each pair of other pieces' cubes on one level in squares side
by side or corner to corner checked, an overlap split between the two
pieces along the way it's smaller so they just touch, a few passes,
capped at 0.3. Two interlocked Arco Chicos: 0.093 each, toward each
other; a box beside an Ancho's leg in its opening 0.0465 each; ordinary
neighbours, a box in a Chico's opening: none. The chassis
(ElCabeza3D.jsx pressRef): the pieces effect sets each cache entry's
pressTo; a frame hook (t.frameHooks) eases mesh and shell there (80 ms,
not while anim.current); animateStep begins by taking the press off the
pieces it moves and their partners (unpress; below), so a move's
animation and the rebuild after it work from the squares as before. Every world (the theme visuals are the
entry's mesh and shell). tests/e2e-press.mjs (Futuris, the City):
middles 0.870 apart, not 1.056; one rolls away, the other back on its
squares.

Kept (user, having seen the options sheet again: "Commit: Arcos: keep
"press them together""): option 1 stays as built; the other four are
set aside.
(tests/e2e-press.mjs reads the roll once it's recorded, polling the
mover's square, not at a fixed 2.2 s: CI run 39616086474 read the City's
roll before it was done; here it took 2.9 s, and 5.2 s at a sixth of the
speed.)

Only the pieces a move moves let go (2026-11-13; user, a recording of the
Lab's De Stijl, blue blocks pressed into a red Arco hopping as the red
Cabeza slid across the board: "Do you see how the blue pieces wiggle when
the red Cabeza moves? That must be fixed."). unpressAll() took every press
off as any move began, so every pressed piece on the board jumped 0.093
back onto its squares at each move's start and eased back after its
landing: about 5 px on that phone, there and back, every move. Now
animateStep calls unpress(ids): off the mover and any it shoves, and off
any piece whose press the board without them would change (pressOffsets
on the cache's pieces, the movers left out), so a mover's partner still
lets go with it as before; every other press stays, and a Cabeza (never
pressed) moves none. tests/e2e-press.mjs (Futuris, the City, the Lab's De
Stijl): a Cabeza slides elsewhere and both Arcos are where they're drawn
every frame (it failed on the old code, 0.093 off in each world, and
reads 0.0000 now); then one rolls away and the other lets go.

## The Zurdo, the Diestro and the Bota (2026-11-27)

User, with a photo of wooden pieces, two circled: "Let's do a global
implementation of the addition of these two piece types. Ask me any
questions before you begin, if you need guidance or clarity." Then, a
third circled: "Actually, let's implement this one as well. Basically an L
shape. Like an elbow, but with one additional block on one end."

- **The two**: four cubes each on a path that turns through all three
  directions (the Soma cube's two screws), each the other in a mirror: no
  turn makes one the other (tests/shapes.smoke.mjs checks all 24 turns).
  Named by the user's pick, the **Zurdo** (left-handed) and the **Diestro**
  (right-handed): along the path, the third step against the cross of the
  first two (in the world's X, Y, Z: vox x, level, row) is -1 for every way
  the Zurdo stands, +1 for the Diestro. As the photo had them: the Zurdo a
  bar of two on the board with a bar of two on its left end held out toward
  you (`ZURDO_VOX` "0,0,0;1,0,0;0,0,1;0,1,1"), the Diestro a column of two
  with a bar at its foot beside it pointing at you (`DIESTRO_VOX`
  "0,0,0;0,0,1;1,0,0;1,1,0"). Each stands 12 ways, all in a 2×2×2 box: 4
  on three cubes, 4 on two, 4 balanced on one.
- **The Bota** (the user's name for the L: "boot"): a row of three and a
  fourth beside one end (`BOTA_VOX` "0,0,0;1,0,0;2,0,0;0,1,0"). 24 ways: 8
  flat, 4 on its edge, 4 upright on its foot, 8 balanced on one cube (the
  foot held out at the top, or a bar held up on the foot).
- **Rules** (user: like the Hombro and the Cruce): a roll is 1 action,
  balanced on one cube each pivots (Cantilever Pivot), each crushes a
  Cabeza only with a cube landing on it, and weighs 4 cubes in a push. All
  of it was already the shape system's (rollVox, pivotCellOf,
  rollSweepClashes, cubeCount); PIVOT_CAPABLE (rules-selections),
  PIVOT_CAPABLE_ROSTER (the sphere) and PIVOTERS (RulesCards) list them,
  and every text that names the pivot pieces reads "Codo, Hombro, Cruce,
  Bota, Rayo, Zeta, Zurdo or Diestro" (es "... Zurdo o Diestro", vi "...
  Zurdo hoặc Diestro").
- **Starts** (user: "Any of the twelve ways, so long as nothing protrudes
  outside the perimeter of the game board"; the Bota likewise):
  PIECE_ORIENTATIONS holds every way of each (`everyWay`: the steadiest
  first, then the fewest rows deep, then the narrowest), each inside its
  own box, so nothing hangs past the board. generateAnomalySetup now draws
  only from the ways that fit its home rows (o.h <= depth): the Bota's 8
  lying lengthwise are 3 deep (16 of its 24 in two rows). Hand placement
  (setOutPoses) offers every way, balanced ones too, steadiest first. A
  side's opening is the other's turned 180° (mirrorVox), which keeps a
  hand: each side's Zurdo is a Zurdo.
- **Everywhere else**: PIECE_META (labels Zu, Di, Bo: a replay code names
  pieces by label), the menus' rows (PIECE_OPTIONS: Codo, Hombro, Cruce,
  Bota, Rayo, Zeta, Zurdo, Diestro, the pivot pieces together at the end;
  notes "4 cubes in an L", "4 cubes twisting left/right"), the sphere's
  MATTER rows, icons (top views: the Bota's L of four, the twins' mirror Ls
  of three) and roster builder (futuris.js), the store's catalog (49 T
  4416-4418, 45¢), Lluvia's signs (靴 boot, 左 left, 右 right), the display
  poses (piece-showcase POSES: every still, viewer, the gate's and the
  Lab's isometric pictures and the store's wood photos, as the photos had
  them, the Bota flat), the gate's PICTURE_TYPES, the Monolith's rock
  (PIECE_FORMS: the Bota a pillar with its foot out, face on; the twins as
  photographed), the rules cards (PIECE_TEXT), es and vi. Their bodies in
  every world are the shape system's: makePolycubeSmooth3D for the twins
  (not flat), the flat sweep for the Bota.
- The front page's row (tools/front_pieces.mjs "lineup", 4300 x 800 so
  the pieces keep their size; front-8 and front-28 use it): all eighteen,
  the Bota upright on its foot after the Codo (a boot in profile), the
  Zurdo and the Diestro at the end as a mirrored pair, three cubes down
  and the fourth up at the back (P.botaUp 12, P.zurdo 0, P.diestro 3).
  Captions "All eighteen pieces in a row.", the names list, front-28's
  "Eighteen pieces". Packed with ffmpeg (PIL is broken here):
  alphaextract + cropdetect (skip=0) for the drawn box, a 24 px margin,
  premultiply, lanczos to 1800 wide, unpremultiply, libwebp quality 86,
  compression_level 6 (35 KB).
- Tests: shapes.smoke (twins never one another, mirrors, hands in every
  way, ground counts, four rolls, east-and-back, pivots), placement.smoke
  (every way offered, steadiest first), theme-futuris.smoke (300 setups:
  each twin itself on both sides, all its ways seen), rules-selections
  (18 types), e2e-singularity (18 rows in order, 18 stills, the eight
  that pivot lit together at the end), e2e-gate (18 pictures), e2e-lluvia
  (18 pictures), e2e-pivot-guide (eight pivot pieces), e2e-monolith (every
  shape in the land), e2e-closeups (every world draws the three solid).

