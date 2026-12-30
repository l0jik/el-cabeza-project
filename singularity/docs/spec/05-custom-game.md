# 05. Custom game: options, setup generation, presets, manual placement, the Singularity sphere

Sources read in full: `themes/rules-selections.js` (RS), `themes/futuris-singularity.js` (FS), `themes/reality-gate.js` (RG), `themes/presets.js` (PR), `themes/fit-alert.js` (FA), `themes/pivot-guide.js` (PG), `themes/piece-showcase.js` (PS), `themes/futuris-unease.js`, `chassis/shove-settings.js` (SS), `chassis/set-out.js` (SO), `chassis/KeepRules.jsx`, `engine/anomaly.js` (AN), `engine/placement.js` (PL), `SINGULARITY_DESIGN.md`. Read in part: `engine/rules.js` (RU), `themes/futuris.js` (FU), `chassis/ElCabeza3D.jsx` (EC). Read at commit `29076fa` (2026-12-28), the same commit as the remote's newest branch, `claude/artifact-code-update-u6amyw`; `main` is older (2026-09-25).

Tags: [ESSENTIAL] [VISUAL] [NARRATIVE - drop] [BAGGAGE - drop] [BUG] [PERF COST] [OPPORTUNITY].

## 0. Read this first

1. **[ESSENTIAL] The owner's requested rule already exists: `closedCorners`, "Closed corners".** user: "Add rules toggle switch for Cabeza pieces allowed / not allowed to move diagonally between pieces touching at their corners", and again for this rebuild: "a rule implementation that will toggle whether the Cabeza can move diagonally between pieces that meet at the corner." Port it, and give it a visible switch. Exact behaviour in 1.3.
2. One plain selection object describes a whole custom game. Everything (engine laws, setup, presets, New Game, titles, summaries) derives from it. Build one schema and one menu. The old code has two schemas (shared, and the sphere's own) kept in step by converters; that is the source of several bugs. [BAGGAGE - drop]
3. `RG`'s "Cabeza Nova" sheet is the best existing model for the menu (all options, one scroll). The sphere is the best existing *entrance*. Both edit the same choices.
4. Everything is symmetric: both sides have identical rosters, and every setup, missing square and singularity is a 180° point mirror.
5. Narrative gating of the menu (`storyOver()`, `rulesOpen`, `?nova`, LostNudge) must not be ported. Every option is always available.

## 1. The selection model [ESSENTIAL] (RS:131-235)

### 1.1 Fields

| Field | Type / range | Default | Meaning |
|---|---|---|---|
| `counts[type]` | integer, per-type range in 1.2 | classic five = 1, rest 0 | pieces **per side** |
| `laws[key]` | boolean, keys in 1.3 | all false; `punto` true in `defaultSelections()` | house rules |
| `shove.onRolls` | boolean | false | shoves by rolls too, or slides only |
| `shove.own` | boolean | false | a shove may push your own pieces |
| `shove.chain` | boolean | false | pieces behind are pushed too |
| `rows`, `cols` | 6..20 each | 10, 10 | rows = distance between sides; cols = home row width |
| `missing` | boolean | false | missing squares on |
| `missingCount` | 1..5 | 1 | **pairs** |
| `missingSpots[]` | `{row,col,random}` | [] | one per pair; partner implied |
| `holeSets` | 1 or 2 | 1 | linked singularity pairs |
| `holeSpots[]` | `{row,col,random}` | [] | index = set (colour) |
| `holeAnyExit` | boolean | false | only meaningful with 2 sets |
| `pivotPastEdge` / `pivotStopPastEdge` | mutually exclusive booleans | false | use one enum `"over"|"swing"|"stop"` in the rebuild |
| `random` | boolean | false | shuffled start |
| `halfStart` | boolean | false | start anywhere in own half |

- Mirror of a cell: `(rows-1-row, cols-1-col)`.
- `random:true` on a spot = rolled by the game, may be rerolled. `random:false` = placed by the player's hand, kept.
- **Two baselines.** `defaultSelections()` (what Reset gives) has **Punto on**. `standardSelections()` ("El Cabeza", the classic game) has **every law off, Punto included**.
- `effective(sel)` zeroes the settings of anything switched off (shove settings with shoving off, spots with the feature off, any-exit with one set, and so on). Always compare selections through it.
- `normalizeSelections` clamps every number and fills missing keys. Its handling of `arco`/`arcoSize`, `size`, `holeSpot`, and shove `v:2`/`ownOnRolls` is legacy. [BAGGAGE - drop] unless old localStorage presets are to be imported.
- Not in the selection: opponent, AI difficulty, "place pieces manually" and its "my half". These are player/device preferences and are never saved in a preset.

### 1.2 Pieces (RS:32-58; sphere copy FS)

Range 0..40 per side (40 = 2 × 20), except Cabeza **1..2**. The order below is the display order. The last eight can cantilever-pivot and are grouped at the end deliberately so the guide can point at them.

| Key | Label | Default | Description copy |
|---|---|---|---|
| `cabeza` | Cabeza | 1 | "The one to protect. Steps one square any way." |
| `turrito` | Turrito | 1 | "1 cube. Rolls one square." |
| `flaco` | Flaco | 1 | "2 cubes long. Tips up to stand, and back down." |
| `chato` | Chato | 1 | "A 1×2 slab, 2 tall." |
| `opa` | Opa | 1 | "The big 2×2×2 cube. Rolls two squares; 2 actions." |
| `block1x3` | 1×3 Block | 0 | "3 cubes in a row." |
| `block2x3` | 2×3 Block | 0 | "A 2×3 slab of 6 cubes." |
| `arcoChico` | Arco Chico | 0 | "5 cubes · 3 wide, 2 tall · opening 1 wide. A Cabeza in its opening is sheltered." |
| `arcoAlto` | Arco Alto | 0 | "7 cubes · 3 wide, 3 tall · opening 1 wide, 2 tall. A Cabeza in its opening is sheltered." |
| `arcoAncho` | Arco Ancho | 0 | "6 cubes · 4 wide, 2 tall · opening 2 wide. A Cabeza in its opening is sheltered." |
| `codo` | Codo | 0 | "3 cubes in an L. Its overhang can shelter a Cabeza." |
| `hombro` | Hombro | 0 | "4 cubes: a Codo with one standing on its corner." |
| `cruce` | Cruce | 0 | "4 cubes in a T." |
| `bota` | Bota | 0 | "4 cubes in an L: a Codo with one more on an arm." |
| `rayo` | Rayo | 0 | "4 cubes in an S." |
| `zeta` | Zeta | 0 | "5 cubes in a Z." |
| `zurdo` | Zurdo | 0 | "4 cubes twisting left, the Diestro in a mirror." |
| `diestro` | Diestro | 0 | "4 cubes twisting right, the Zurdo in a mirror." |

- The sheet's shorter notes for the classic five are all "In the classic game".
- **No army cap.** user: "drop it, so the only limit is whether the pieces fit, with a short note that big armies weaken the computer". Over 10 a side, show: "Big armies weaken the computer: it sees fewer turns ahead in its thinking time, and its turns can take longer." The design doc's 10-piece cap is stale.
- Old AI timings recorded beside it: 10 a side about 0.5 s on Easy; 30-40 a side on 20×20 1.5-4 s; 28 on 14×14 4-9 s; Hard 4-13 s. [OPPORTUNITY]

### 1.3 House rules / laws (RS:71-100)

All default off, except Punto in `defaultSelections()`. Copy is verbatim.

| Key | Name | Note |
|---|---|---|
| `slide` | Orthogonal slide | "Move a piece one open square along its row or column (not corner to corner) without tipping it. 2 actions (a roll is 1)." |
| `diagonalSlide` | Diagonal slide | "Move a piece one open square corner to corner without tipping it. 2 actions. On its own, or with Orthogonal slide for all eight ways. Never shoves." |
| `blackHoleSquares` | Singularity squares | "Two linked squares: a one-square piece that goes in one comes out beside the other. Ends the turn. One set or two." (Shown under Board, not Rules.) |
| `shoving` | Shoving | "Moving into pieces with fewer cubes, all together, pushes them along: a slide one square, a roll just past where it lands. Never diagonally, even with Diagonal slide. 1 action more. Choose whether rolls shove too, or only slides, whether a shove may push your own pieces, and whether pieces behind block it or are pushed along too." |
| `cantileverPivot` | Cantilever pivot | "A Codo, Hombro, Cruce, Bota, Rayo, Zeta, Zurdo or Diestro standing on one cube turns a quarter turn round it. Not while it's caught in a narrow Arco's opening (a Chico or an Alto); under an Arco Ancho, it can. 1 action. Choose whether a piece may swing, or stop, out past the board's edge." |
| `threeActions` | 3 actions per turn | "3 actions a turn instead of 2." |
| `splitMovement` | Split movement, 2 pieces | "Spend a turn's actions on up to two pieces." |
| `splitThree` | Split movement, 3 pieces | "Spend a turn's 3 actions on up to three pieces, one action each. Brings 3 actions per turn." |
| `punto` | Punto (komi) | "The side that opens has one action fewer on the game's first turn, to blunt the first strike: one action with 2 a turn, two with 3. On by default unless you turn it off; the standard game has no handicap." |
| **`closedCorners`** | **Closed corners** | **"A Cabeza can't step diagonally between two pieces that touch at their corners. Off, it can slip between them."** |

**Closed corners, exact rule [ESSENTIAL]** (RU:675-694, applied at RU:702; explained in `engine/why-not.js:165`; AI at `engine/ai.js:912, 1197`):
- Off (default) = the Cabeza may slip through, as it always could. On = refused.
- For a diagonal step `(dr, dc)` look at the two squares beside the path: `(row+dr, col)` and `(row, col+dc)`. The step is illegal only when **both** hold a piece.
- Any two pieces count, of either side, in any mix. A single large piece covering both squares counts too (the code does not require two different ids).
- "Holds a piece" means the Cabeza could not stand there because of a cube at its own level. An Arco's span or a Codo's overhang above an empty square does **not** close the corner.
- The board's edge, a missing square and a singularity never close a corner.
- It also stops a diagonal step into a singularity. It applies to Cabeza steps only, not to Diagonal slide by blocks.
- The AI, move highlighting, threat detection and the "why can't I" explanation must all use the same function. Rules card adds: "If either square beside its path is open, it can."
- [OPPORTUNITY] A small two-state picture (Cabeza passing / blocked between two blocks touching at the corner) by the switch; phrasing "On: blocked. Off: allowed" avoids the double negative.

### 1.4 Dependencies when toggling (RS:508-560) [ESSENTIAL]

| Action | Side effect |
|---|---|
| `blackHoleSquares` on | fill its spots at random (section 2.3) |
| `splitThree` on | `splitMovement` off, `threeActions` on |
| `splitMovement` on | `splitThree` off (`threeActions` untouched) |
| `threeActions` off | `splitThree` off |
| `shoving` on while `shove.onRolls` is false (the default) | `slide` on |
| `slide` off while shoving on and `onRolls` false | `shove.onRolls` becomes true |
| `shove.onRolls` set false | `slide` on |
| `diagonalSlide` | independent of everything (it once needed Orthogonal slide; no longer) |

**All rules** switch: "Every rule under Rules below, on or off at once."
- On: toggles each law that is off, in order, skipping `splitMovement`, so you end with split **3**; if `splitMovement` was already on, it is kept and `splitThree` skipped.
- Off: turns each off, then restores the player's shove settings (which the off cascade would have altered).
- Reads as on when every law is on, with either Split counting. Singularity squares and Missing squares are excluded, being board features.

### 1.5 Selection to engine laws (RS:563)

`{...laws, splitThree: splitThree && threeActions, splitMovement: splitMovement || splitThree, shoveOnRolls, shoveOwn, shoveChain, holeAnyExit: holesOn && holeSets===2 && holeAnyExit, pivotPastEdge: pivotOn && swing, pivotStopPastEdge: pivotOn && stop}`

### 1.6 Shoving settings (SS, 118 lines)

user, 2026-10-21: "Make the orange highlighted buttons the default, globally." Those are the bold ones.

| Group | Options |
|---|---|
| Shoves on | Slides and rolls / **Slides only** |
| Shoves push | All pieces / **Only opponents** |
| Pieces behind | Pushed too / **Block** |

A live sentence under them says what currently happens:

| State | Sentence |
|---|---|
| slides only | "Only slides can shove." + (diagonal on) "Diagonal slides never shove." + "A roll into a piece is just blocked." |
| rolls allowed, Orthogonal slide off | "Only rolls can shove: Orthogonal slide is off, so there are no slides to shove with." |
| same, Diagonal slide on | "Only rolls can shove: Orthogonal slide is off, and diagonal slides never shove." |
| both | "Slides and rolls can both shove." + (diagonal on) "Diagonal slides never shove." |
| + only opponents | "A shove pushes only your opponent's pieces: one of your own pieces in the way blocks the move." |
| + chain | "Pieces behind the ones pushed are pushed along too, the whole line, as long as all of it together has fewer cubes than the piece pushing." |

Cost note (sphere): "A shove adds 1 action: a shoving roll costs 2, a shoving slide 3, and an Opa shove 3 (its move already costs 2). Anything costing 3 needs 3 Actions Per Turn." The owner had the separate "shoving slide needs 3 actions" callout removed everywhere; do not bring it back as a warning.

### 1.7 Pivot setting: "The board's edge" (RS:311-328)

| Value | Label | Copy |
|---|---|---|
| over (default) | Over the board | "A piece turns only where its arm stays over the board." |
| swing | Swing past the edge | "Where a quarter turn would leave its arm out past the edge, it can go on round, a half turn the long way (2 actions), as long as it stops over the board." |
| stop | Stop past the edge | "Any part of a piece held up in the air may stay out past the edge, as long as every cube standing on the board is on a square of it. A piece can turn, slide, roll or be pushed out there, and back." |

### 1.8 Warnings (RS:572), shown under the rule concerned; none blocks Play

- Pivot on, no pivot-capable piece chosen: "Only a Codo, Hombro, Cruce, Bota, Rayo, Zeta, Zurdo or Diestro can pivot. Order one under Pieces."
- Rolls shove, an Opa chosen, not 3 actions: "An Opa's shove costs 3 actions, so Opas only shove with 3 actions per turn."
- Slides only but Orthogonal slide off: "Slides only needs Orthogonal slide. Check it, or let rolls shove too." (Normally unreachable given 1.4.)

**Pivot guide** (PG): when Cantilever pivot is switched on with no pivot piece, the warning flashes twice (0.6 s each, from 60 ms); at 1310 ms the list scrolls to the pivot pieces (380 ms extra if another panel must open), centred on their middle row; 550 ms later those rows flash three times. Tapping the warning ("Show me") replays it. Suppressed for 1500 ms when All rules caused the switch. [VISUAL]

## 2. The board

### 2.1 Size

- Width (cols) "Across a home row" and Length (rows) "From one side to the other", 6..20 each; quick squares 8×8, 10×10, 12×12.
- Label is `cols × rows` in the shared menu but `rows × cols` on the sphere. [BUG] Use width × length everywhere.
- On a size change: random spots are rerolled; hand-placed spots stay if still valid (RS:443).
- Standard opening is centred: `colOffset = floor((cols - SETUP_WIDTH)/2)`; Light is the 180° mirror.

### 2.2 Missing squares and singularities: validity (`spotProblem`, RS:340) [ESSENTIAL]

Checked in this order; first failure wins.

| Code | Condition | Applies | Message |
|---|---|---|---|
| `off` | outside the board | both | none |
| `centre` | cell is its own mirror (odd × odd board) | both | "The middle square has no partner. Pick another." |
| `taken` | cell or mirror used by the *other* feature | both | "That square is cut out." / "That square is a singularity." |
| `backRow` | row not in `2..rows-3` | singularity | "Singularities can't go in either side's two back rows." |
| `near` | Chebyshev distance ≤ 1 from another set's hole or its mirror | singularity | "Singularities need a square between them." |
| `wall` | remaining squares not all orthogonally connected (4-neighbour flood fill over the whole board) | missing | "That would cut the board in two: every square must still be reachable." |

- Missing squares may be in home rows; the pieces are then set out round them.
- [BUG, minor] `near` does not check a hole against **its own mirror**. On a 6-long board, or near the centre, a hole and its partner can touch, and an exit landing on the partner is illegal (RU:268-283), so some entries are silently dead. Check it too in the rebuild.

### 2.3 Filling spots (`fillSpots(sel, kind, reroll=false)`, RS:362-399) [ESSENTIAL]

1. `count` = `missingCount`, or `holeSets`.
2. Keep hand-placed spots that are still valid, in list order.
3. Unless `reroll`, keep random spots that are still valid.
4. Roll the rest: up to 40 rolls, each trying up to 200 uniformly random cells. A rolled cell and its mirror must be off the standard opening for this board size, off the other feature, and valid.
5. A kept spot keeps its **slot index**, so a singularity set keeps its colour; new ones fill the empty slots.
6. If it cannot fill, it returns fewer (even none) without an error. [OPPORTUNITY] say so.

- Hand-placed spots may sit on the standard opening's squares; rolled ones may not.
- When it runs: feature switched on; count changed; Random pressed; size changed (`reroll`); loading a preset (`readyToUse` rerolls random spots only).
- **Random** button (RS:401): rerolls random spots, keeps hand-placed ones; if *all* are hand-placed, rerolls everything.
- Changing 2 sets to 1 keeps a hand-placed one first (RS:412).

### 2.4 Singularity options and copy

- Switch: "Singularity squares". Sets: 1 / 2. Set colours: Set 1 amber `#FFB23F`, Set 2 blue `#5CC8FF`.
- 1 set: "A singularity and its partner. A piece that goes into one comes out of the other, one square past it on the same side it went in from, and its turn ends."
- 2 sets: "Two pairs, each with one singularity on each half of the board (a pair shares a colour). A piece that goes into a singularity may come out of either one on the other half: you choose which singularity. It comes out the normal way, one square past that singularity on the same side it went in from, under the usual rules."
- 2 sets, any exit: "Two pairs (a pair shares a colour). A piece that goes into a singularity may come out of any of the other three, the one on its own half too: you choose which singularity, not where it lands. It comes out the normal way, one square past that singularity on the same side it went in from, under the usual rules."
- Extra switch, 2 sets only: "Exit from any other singularity"; "Off: can only exit from singularities on the other half of the board." / "On: can exit from any other singularity on the board."

### 2.5 Missing squares options

- Switch "Missing squares": "Pairs of squares cut out of the board." Pairs 1..5: "Random unless you mark them." Button "Mark them".
- Status line for either feature: "Placed at random." / "Placed by hand." / "Placed by hand and at random." Button for singularities "Place them".

### 2.6 The square picker (RG, SpotPicker) [ESSENTIAL]

- Whole board drawn flat from Dark's side (rows and columns reversed). Cell px = `max(14, min(min(innerWidth-64, 560)/cols, max(160, 0.5·innerHeight)/rows))`.
- Edits a **draft**; Done commits, Cancel discards, Random rerolls the draft.
- Titles: "Mark the squares to cut out" / "Place the singularities".
- Missing: tap a free square adds the pair, tap a hand-marked one removes it, tap a dashed (random) one keeps it as hand-placed. Full: "All {n} pairs are marked. Unmark one, or add a pair."
- Singularities: Set 1 / Set 2 buttons aim the taps; a tap moves the aimed set's hole; a tap on a hole aims at its set. user: "press the square, see the one you've pressed, and then click done to confirm". Status: "Now placing Set 1 (amber): tap a square for its singularity." Aimed set pulses (1.3 s), the other sits at opacity .45.
- Both the square and its mirror are drawn at once. Generic refusal: "Pick another square."
- Owner's button words on record: "Select" opens a picker, "Random" rolls; never "roll", "re-roll" or "choose spot" (docs/memory/03d-sphere-menu.md:180).
- [OPPORTUNITY] mark squares directly on the live 3D board instead of a flat grid.

## 3. Setup generation [ESSENTIAL]

### 3.1 Start depth (RS:447-470, 675)

`half = max(1, floor(rows/2))`; an odd middle row belongs to nobody.

| Situation | Rows from own edge |
|---|---|
| Placed manually, back rows | `min(3, half)` |
| Placed manually, "my half" | `half` |
| `halfStart` | `half` |
| otherwise | `min(2, half)` |

When laying out: `halfStart` without manual placement uses `half`. Otherwise use the smallest depth from 2 up to the start depth at which the pieces fit, falling back to 2 (so a big army for manual placement is dealt only as deep as needed).

### 3.2 Applying a selection (RS:686-710), in this order

1. Resize the board. 2. Set active laws (**before** laying out: the safety test plays under them). 3. Collect chosen spots that are on the board. 4. Compute depth.
5. Pieces: if the roster is not the classic five, or `random`, or depth > 2, use `generateAnomalySetup(roster, chosen, {depth})`. Otherwise the standard opening, unless a chosen spot or its mirror lies under it; then generate.
6. Missing squares: chosen ones that are clear of pieces and keep the board connected; the rest rolled. 7. Singularities likewise, avoiding missing squares. 8. Store the summary.

**New Game** replays the stored snapshot: same laws, size, roster and concrete spots; a shuffled or custom roster is dealt afresh.

### 3.3 Random layout (`generateAnomalySetup`, AN) 

- Input: roster `[{type,count}]`, blocked cells (their mirrors are blocked too), depth clamped to `1..floor(rows/2)`.
- Sort instances by largest possible footprint area, descending.
- Up to **300 attempts**. Each: per piece pick one random pose among those with `h ≤ depth` and `w ≤ cols`; try rows and columns in independently shuffled order; take the first free spot. If any piece has no spot, the attempt fails. (Only the one picked pose is tried.)
- Occupancy is the **bounding rectangle** `w × h`, even under an Arco or a Codo's overhang. So a dealt piece never starts beneath another.
- Light = mirror: `row = rows - row - h`, `col = cols - col - w`, voxels mirrored 180°.
- **Safety test**, with a full turn (ignoring Punto) under the active laws: no Cabeza capturable on the first turn; and, if depth > 2, no first turn that ends the game at all (including walking to the far row). One side is checked; the mirror covers the other.
- First unsafe-but-legal layout is remembered. After 300 attempts: try the deterministic packer; use it if safe, or if there is no remembered layout; else the remembered one; if nothing fits, the classic five at random; else the standard opening. The menus prevent getting that far.
- Ids: `dark-flaco`, `dark-flaco-1`, `dark-flaco-2`...; the Light twin has the same suffix. Placement depends on this pairing.
- Uses unseeded `Math.random`. [OPPORTUNITY] seed it: shareable, replayable setups and testability.

### 3.4 The packer (`packHomeBand`, AN) and "do they fit"

- One pose per distinct footprint; biggest first; backtracking column by column; identical pieces forced into order; cut off when the minimum remaining area exceeds free cells; budget 200,000 steps. Returns placements or null. A blown budget also reads as "doesn't fit".
- `piecesFit`: classic five, not shuffled, no blocked cells in the band: always true. Otherwise pack for real.
- `minColsFor`: narrowest width 6..20 that fits, ignoring marked squares, or null.
- [PERF COST] The old menus run `piecesFit`/`minColsFor` synchronously on render, up to 15 packs of 200k steps. Memoise by roster + board, or put it in a worker.

### 3.5 Starting poses (AN:34-146) [ESSENTIAL data]

`w` = columns, `h` = rows, `z` = height. Voxels `x,y,level`.

| Type | Poses (w×h×z, then voxels) |
|---|---|
| turrito, cabeza | 1×1×1 |
| flaco | 1×2×1; 2×1×1; 1×1×2 |
| chato | 1×2×2; 2×1×2; 2×2×1 |
| opa | 2×2×2 |
| block1x3 | 1×3×1; 3×1×1; 1×1×3 |
| block2x3 | 2×3×1; 3×2×1; 2×1×3; 1×2×3; 3×1×2; 1×3×2 |
| codo 2×1×2 | `0,0,0;0,0,1;1,0,0` / `0,0,0;1,0,0;1,0,1` |
| codo 1×2×2 | `0,0,0;0,0,1;0,1,0` / `0,0,0;0,1,0;0,1,1` |
| codo 2×2×1 | `0,0,0;0,1,0;1,1,0` / `0,0,0;1,0,0;1,1,0` / `0,0,0;0,1,0;1,0,0` / `0,1,0;1,0,0;1,1,0` |
| arcoChico | 3×1×2 `0,0,0;0,0,1;1,0,1;2,0,0;2,0,1`; 3×2×1 `0,0,0;0,1,0;1,0,0;2,0,0;2,1,0`; 3×2×1 `0,0,0;0,1,0;1,1,0;2,0,0;2,1,0` |
| arcoAlto | 3×1×3 `0,0,0;0,0,1;0,0,2;1,0,2;2,0,0;2,0,1;2,0,2` (upright only) |
| arcoAncho | 4×1×2 `0,0,0;0,0,1;1,0,1;2,0,1;3,0,0;3,0,1`; 4×2×1 `0,0,0;0,1,0;1,0,0;2,0,0;3,0,0;3,1,0`; 4×2×1 `0,0,0;0,1,0;1,1,0;2,1,0;3,0,0;3,1,0` |
| rayo | 3×1×2 `0,0,0;1,0,0;1,0,1;2,0,1`; 3×1×2 `0,0,1;1,0,0;1,0,1;2,0,0`; 3×2×1 `0,0,0;1,0,0;1,1,0;2,1,0`; 3×2×1 `0,1,0;1,0,0;1,1,0;2,0,0` |
| zeta (all 3×1×3) | `0,0,0;0,0,1;1,0,1;2,0,1;2,0,2`; `2,0,0;2,0,1;1,0,1;0,0,1;0,0,2`; `1,0,0;2,0,0;1,0,1;0,0,2;1,0,2`; `0,0,0;1,0,0;1,0,1;1,0,2;2,0,2` |
| hombro (all 2×2×2) | `0,0,0;1,0,0;0,1,0;0,0,1`; `1,0,0;0,0,0;1,1,0;1,0,1`; `0,1,0;1,1,0;0,0,0;0,1,1`; `1,1,0;0,1,0;1,0,0;1,1,1` |
| cruce | 3×2×1 `0,0,0;1,0,0;2,0,0;1,1,0`; 3×2×1 `1,0,0;0,1,0;1,1,0;2,1,0`; 3×1×2 `0,0,0;1,0,0;2,0,0;1,0,1` |
| zurdo | all 12 rotations of `0,0,0;1,0,0;0,0,1;0,1,1` |
| diestro | all 12 rotations of `0,0,0;0,0,1;1,0,0;1,1,0` |
| bota | all 24 rotations of `0,0,0;1,0,0;2,0,0;0,1,0` (16 fit two rows) |

- "All rotations" order: most ground cubes, then smallest h, smallest w, voxel string. user on these three: "Any of the twelve ways, so long as nothing protrudes outside the perimeter of the game board."
- Random starts avoid balancing on one cube, except the Zeta's first two poses (as the owner drew it) and Zurdo/Diestro/Bota.

### 3.6 Setup switches and copy

| Label | Copy |
|---|---|
| Shuffled start (sphere: Randomized Start) | "The pieces set out in a random order." / "Begin with a random Anomaly-style layout instead of the standard formation." |
| Anywhere in your half | "Each side's pieces start at random anywhere in its own half, up to the middle line, not only in its two home rows." |
| Place pieces manually | "Place your pieces yourself before the game; the other side mirrors yours." |
| Pieces in (sub-choice of manual) | Back 3 rows / My half |

**Anomaly button** (FU:3303-3470): on the setup screen, deals the current roster afresh every tap, keeping clear of missing squares and singularities. Uses the two home rows always. If the result has a different roster (fallback happened), the board is left alone. Tooltip "Generate a random, rotationally-symmetric opening layout"; after a tap, "A new layout. Tap again for another." Offer it in every world as a **Shuffle** button. [OPPORTUNITY]
- [BUG, minor] It ignores Anywhere in your half: depth is always 2 there.

## 4. When the pieces do not fit [ESSENTIAL] (FA)

user: "there needs to be a pop-up ... calling attention to that, because it's hidden in just small text".

- Appears the moment a change stops them fitting (more pieces, narrower board, marked squares in the home rows, shuffled start). Not when a menu opens already unfit; not again for each further change. Closes itself when they fit.
- Play is greyed with `aria-disabled` but still answers a press by reopening the pop-up. By Play: "Too many pieces for this board ›".
- Title "Too many pieces for this board". Two figures: "Board width now" → "Width they need".
- Sentence: "{n} pieces a side won't fit in two home rows {cols} squares wide." Variants: "the back three rows", "half a board"; "... round the squares marked there."; "..., even 20 squares wide."
- Then "The game can't start until they fit." or "Move the marked squares, or take some pieces out."

| Button | Shown when |
|---|---|
| "Make the board {n} wide" | a wider board would do |
| "Take some pieces out" | always; scrolls to the piece list and flashes it |
| "Start them anywhere in my half" | they would fit in the half at this size. Intro: "They'd fit if each side's pieces could start anywhere in its half, up to the middle line." |
| "Place them myself in my half" | same; turns manual placement and My half on |

- Card 400 px; backdrop fade .16 s; card pop .24 s `cubic-bezier(.2,.9,.3,1.15)`; Escape, × and outside tap close only it; focus returned. Sheet-only colours fallback `#16181d` / `#ff9f43`. [VISUAL]
- Inline messages under the piece list: "These pieces need a board at least {n} wide. Widen it below." / "These pieces won't set out on any board. Take some off."

## 5. Placing pieces manually [ESSENTIAL] (PL; SO; EC:4630-5075, 13940-14080)

user: "a toggle(?) / way to manually place pieces before the start of a match ... If playing against AI, it will automatically preserve rotational symmetry ... If the newly moved piece displaces a piece ... placed outside the board until the user returns to place it". Of five mock-ups they chose drag, or tap then a square; back three rows or own half; two players mirrored too; and "Same as last time".

### 5.1 Model

- State `{side, half, pieces, bench}`, pure functions. `side` = you against the computer; with two humans, the side that moves first. The other side is always the mirror.
- Zone: Dark rows `[0,n)`, Light `[rows-n,rows)`, `n = half ? floor(rows/2) : min(3, floor(rows/2))`.
- A spot is legal if the piece is inside the zone and nothing under it **or its mirror** is missing or a singularity.
- Entering with pieces already deeper than three rows switches My half on.

| Operation | Behaviour |
|---|---|
| `place(id,row,col)` | Your pieces it lands on each move into the squares just vacated, if they fit wholly inside them in their pose (nearest by Manhattan distance), else go to the bench. A piece from the bench vacates nothing, so it always benches. Real shape collision here, not bounding boxes. |
| `putBack(id)` | bench piece to its last squares if free |
| `turn(id)` | next pose; clamp inside the zone; if standing on a bad square, nearest legal anchor to its old middle (+0.5 penalty for overlapping your own pieces); skip poses that cannot stand; overlapped pieces swap or bench |
| `setHalf(false)` | pieces outside three rows go to the bench |
| Standard | everything back as it began (keeping My half) |
| Undo | history of 80 steps |

- **Turn poses** (`setOutPoses`): boxes use 3.5's list. Voxel pieces use **all** rotations: each starting pose followed by its quarter turns, then the rest with 2+ ground cubes, steadiest first. One-cube balances only where 3.5 has them. user: placing manually "is not showing all possible placement iterations" (hence all).
- **Readiness** at Begin, both sides, full turn: bench not empty → `bench`; a Cabeza capturable first turn → `danger`; a Cabeza can reach the far row first turn → `walk`; any other first-turn ending → `danger`.
- **Same as last time**: stored on Begin as Dark's view with rows, cols, half, poses. Offered only for the same roster on the same size; also refused if a missing square now lies there.

### 5.2 Interaction

- Drag a piece (board or bench): it lifts 0.3 and follows; target squares light; nearest legal anchor within 1.6 squares; farther sets it down nowhere.
- Tap a piece: choose it, dots on every free anchor. Tap a dot (within 0.75 square) to move. Tap the chosen piece again to turn it (or release it if it has one pose). Tap another of yours: the chosen one is set onto it.
- Keys: arrows move the aim (screen-relative, to the next legal anchor), Enter sets, R turns, Escape releases.
- Camera: tips to polar angle 0.42 rad from your side, board plus bench fitted between banner and bottom bar (24-step bisection on radius); Back restores the previous camera; Begin hands over to the game's.
- Sounds: select, deselect, blocked, and the world's landing knock on set-down.

### 5.3 Banner copy

Kicker "Before the game · Place pieces manually".

| State | Title | Hint |
|---|---|---|
| idle | "Drag a piece where you want it" | "Or tap it, then a dot. Whatever it lands on waits on the bench until you place it. {who} mirrors every move." ({who} = "The computer" or the other side's name) |
| chosen | "Your {piece}: where to?" | "Tap a dot to move it there, or another of yours to set it there." + "Tap the {piece} again to turn it." |
| turned | "Your {piece}, turned" | same |
| swapped | "Your {piece} and {pieces} swapped places" | "{who} swapped its pair too." |
| just benched | "Your {pieces} to the bench" | "Drag it back onto the board, or tap it, then a dot." |
| bench waiting | "Place your {piece}" | "Drag it from the bench, or tap it, then a dot." |
| bench piece chosen | "Place your {piece}" | "Tap a dot to set it there, or drag it onto the board." |
| Begin: bench | "Your {piece} is still on the bench" | "Begin waits until every piece is on the board: tap a dot to set it there, or drag it on." |
| Begin: danger | "A Cabeza could be crushed on the first move" | "Ringed in red: the Cabeza and what can reach it. Move one of them, then Begin." |
| Begin: walk | "A Cabeza could reach the far row on the first move" | "Ringed in red: the Cabezas that could walk there. Move yours back, or a piece into its way, then Begin." |

- Buttons: Undo, Put it back (bench only), Turn, Standard, Same as last time, Anywhere in my half (phone: "My half"), Back, Begin. "{n} on the bench" under Begin, which dims to .55 but still answers.
- Desktop: banner max 640 px, buttons inside. Below 600 px wide: banner on top, buttons in a horizontally scrolling bar at the bottom.
- Edge stripe 4 px: accent `#f2b33d`, warn `#e8862a`, danger `#e5392d`.

### 5.4 Board marks (SO) [VISUAL]

- Zone wash opacity .16 with dashed edge (dash .3, gap .18, width .07; dark underlay .12, `#24170c`); labels "YOUR ROWS" / "YOUR HALF" / "BENCH" (IBM Plex Mono 600). Free dots radius .115 on dark .17; aimed squares fill .45; danger ring .085.
- Bench: tray beyond your edge, gap .5, depth 2.3, spacing .45, opacity .4, second row when wider than the slab.
- [PERF COST] Every dash is its own mesh and material. Use one shader quad or instancing.

## 6. The setup menu (RG "Cabeza Nova" sheet)

### 6.1 Entry

- "El Cabeza": "The classic game: five pieces each, the standard 10x10 board." Starts `standardSelections()` at once.
- "Cabeza Nova": "Every piece, rule and board. Set it up, then play." Opens the sheet with the last-used choices (`el-cabeza:nova-setup`).
- `storyOver()`, `rulesOpen`, `?nova` gating. [NARRATIVE - drop]

### 6.2 Section order

1. **Remembered**: Saved presets, Recent (section 7).
2. **All rules** switch.
3. **Who's playing**: Human / Computer plays {side}; "How well it plays" (difficulty).
4. **Pieces, each side**: per row a 66×50 picture button (opens the 3D viewer), name, note, stepper with 40 px buttons. Total "{n} pieces a side.", fit messages, big army note.
5. **Rules**: switch per law with its note; shoving and pivot settings open beneath when on; warnings.
6. **Board**: size quick picks, Width, Length, Shuffled start, Anywhere in your half, Place pieces manually (+ Pieces in), Missing squares (+ pairs, marking), Singularity squares (+ sets, any exit, placing).
7. Foot, always visible: fit line, **Reset** (to `defaultSelections`, Punto on), **Play**.

[OPPORTUNITY] A live 3D board preview beside the sheet that re-deals as choices change, and rule search/filter: the sheet is long and the owner once missed pieces below the fold.

### 6.3 Piece pictures and viewer (RG; PS)

- Sheet: 18 stills 132×100, one short-lived WebGL context, built 450 ms after opening; FOV 26, azimuth .72, elevation .48; ambient .65, directional 1.15 at (3,4,3), fill .3; the world's own pieces.
- Sphere: 168 px stills, FOV 28, azimuth .72, elevation .42, fit 1.15.
- Viewer: opens out of the still (420 ms, `cubic-bezier(.2,.8,.2,1)`), returns into it. Square, `min(82vw, 56vh, 460px)`. Turns .35 rad/s; drag .012 rad/px, pitch ±1.2, carry decays at 2.2/s, pitch settles upright at .8/s. Backdrop blur 9 px. Hint "Drag to turn · tap outside to close". Escape closes only the viewer. user: "3D blow up piece inspections in the setup for every page".
- Futuris glass: `#1b2833`, roughness .2, metalness .35, clearcoat 1; emissive `#4DE8FF` .07; edge lines `#8ef3ff` .95; key 1.6 white, rim 1.4 `#4DE8FF`; exposure 1.15 ACES; a painted studio environment.
- [PERF COST] A second and third WebGL context alongside the board's. In the rebuild render thumbnails and viewer with the main renderer (render target / scissor view).

### 6.4 Skin tokens per world (RG:136-201) [VISUAL]

| World | surface | ink | muted | accent / its ink | radius | display / body font | picker cells A/B | warn |
|---|---|---|---|---|---|---|---|---|
| den | `#F3E7CD` | `#2B1D12` | `#6B5843` | `#B4501A` / `#FFF4E2` | 8 | Fraunces 800 / Libre Franklin | `#E3CDA2` `#B98A5B` | accent |
| futuris | `rgba(8,11,16,.94)` | `#DDF6FF` | `#7FA3B8` | `#22E4FF` / `#02070B` | 3 | Chakra Petch 700 | `#0E2230` `#081620` | `#FFB454` |
| store | `#EFE6CD` | `#2E2118` | `#6E5D4A` | `#A33F33` / `#F7EEDB` | 2 | Bodoni Moda 800 / Libre Franklin | `#D8BD8E` `#9C6B45` | accent |
| lluvia | `rgba(10,7,16,.95)` | `#F3ECFF` | `#B9B2C8` | `#FF3DBB` / `#FFF4FB` | 4 | Saira Extra Condensed 800 / Saira Condensed | `#1C1430` `#110B1F` | accent |
| cromo | `rgba(20,21,24,.97)` | `#E9EAEC` | `#9A9DA3` | `#D4D8DE` / `#0B0B0C` | 3 | Michroma 400 / Barlow | `#3A3C41` `#25262A` | `#FFB454` |
| plano | `#1D4C8A` | `#EEF6FF` | `#A9C6EC` | `#EEF6FF` / `#0F2A52` | 0 | Architects Daughter / IBM Plex Mono | `#2A5D9E` `#163F75` | `#FFD27A` |
| luna | `rgba(13,17,24,.97)` | `#E8ECF2` | `#9AA6B6` | `#FF7A1A` / `#0B0D12` | 6 | Jost 600 / IBM Plex Sans | `#8A8780` `#5F5C56` | accent |
| noir | `rgba(14,14,15,.97)` | `#ECECEC` | `#A2A2A2` | `#ECECEC` / `#0B0B0C` | 0 | Bebas Neue / Courier Prime | `#3A3A3A` `#1E1E1E` | `#E5392D` |
| ciudad | `#F4F4F0` | `#24313D` | `#5E6E7E` | `#2F4458` / `#FFFFFF` | 8 | Overpass 800 | `#BCBAB4` `#5A6A78` | `#C2412C` |
| parrish | `#F6ECD6` | `#1D2C5E` | `#5A6A9A` | `#1D2C5E` / `#F2D293` | 2 | Cinzel 700 / Cormorant Garamond | `#E8B75A` `#2348A8` | `#A33F33` |
| lab | reads the Lab world's own CSS tokens | | | | | | | accent |

## 7. Presets, recents, titles, New Game

### 7.1 Storage [ESSENTIAL] (PR)

| localStorage key | Content |
|---|---|
| `el-cabeza:configurations` | saved presets, newest first |
| `el-cabeza:recent-setups` | last **5** games' rules |
| `el-cabeza:nova-setup` | last choices in the sheet |
| `el-cabeza:start-position` | `hand` / `standard` |
| `el-cabeza:set-out-half` | `1` / `0` |
| `el-cabeza:set-out-last` | last manual layout |

- Entry `{id, name, savedAt, sel}` (plus `selections`, the sphere's shape [BAGGAGE - drop]). Shared by every world. Opponent and difficulty are never stored.
- Same name, ignoring case, replaces. Name max 60; suggested name max 40. Blocked storage: "Couldn't save — this browser is blocking storage."
- **Same rules?** Compare `rulesKey`: `effective()` without random spots, hand spots sorted. Used to light the matching preset and dedupe recents.
- Recents are noted whenever a game begins (not a replay, not online), including one started any other way: the rules are read back off the board.
- Using a preset rerolls its random spots and keeps hand-placed ones.

### 7.2 Copy

- Use → "✓ Selected" while the sheet equals it. After Use: "Set to “{name}”: change anything below, or Play."
- ★ removes: "Let go of “{name}”? It's no longer a saved preset, in any world." Keep it / Let it go.
- Recent header: "Your last five games' rules. ☆ keeps one for good, with a name." ☆ opens "Keep it as", Cancel / Keep.
- End of a non-standard game (KeepRules): "This game: {name}", "☆ Keep these rules", "Keep these rules as", Cancel / Save, "★ Kept as “{name}”", "In Saved presets when you next set up a game".
- Dates: Today / Yesterday / "Nov 27". Description: "2 laws · 6 pieces · 10 × 10", "The classic game", "No laws".
- **Suggested name**, joined by " · ", trimmed from the end to 40 characters: first two laws + "+n" (or "All rules"); pieces ("1×3 Block for Flaco", "+Codo", "no Opa"); board size; "missing squares"; "singularities"; "anywhere in your half" / "shuffled start"; Punto.

### 7.3 Title rule [ESSENTIAL]

user: "If it's standard rules, it should say El Cabeza. If there are *any* non-standard rules or pieces being used, then it should say Cabeza Nova." Applies to the masthead, rules card and menus. Placing manually alone keeps "El Cabeza". Punto alone makes it Cabeza Nova.

### 7.4 In-game summary (`variantsOf`, RS:604)

"Shoving (slides only, only opponents, whole lines)", "Cantilever pivot (swings past the edge)" / "(stops past the edge)", "Start anywhere in each half" / "Randomized start", "{n}× Piece", "12 × 10 board", "Missing squares (3 pairs)", "Singularity squares (2 sets, exit from any other singularity)".

### 7.5 New Game (EC:12145-12390, 17050-17150)

- After a real win in a custom game: card "NEW GAME" with the summary and **Retain Current Game Settings** (starts at once) / **Reconfigure Game Settings** (opens the menu filled in). Otherwise New Game replays the setup without asking. Opponent and difficulty carry over. A "Reset rules" control returns to the plain game at the starting board size.
- [BUG, from reading; not run] `beginCustomGame` (RS:715-722) treats `defaultSelections()` as "plain" and registers nothing to replay. That baseline has Punto **on**. So a Punto-only game replays without Punto on New Game and is not offered Retain. Compare with `standardSelections()` instead.

## 8. The Singularity: the sphere entrance [VISUAL] (FS; FU)

### 8.1 Art direction

1. A secret way into the rules: the Futuris board collapses into a black hole, and inside it is one dark sphere.
2. Black body, thin cyan photon ring, nothing solid behind it.
3. Mood on record: "peaceful, almost trance-like".
4. The violence is all before it: bell, dark, collapse, then total silence.
5. The words MATTER, LAWS, TOPOLOGY are light painted on the sphere, not a HUD.
6. Dragging the sphere is the whole navigation.
7. The first view is its north pole, words out of sight: you find them by turning it.
8. Saved configurations hide at the south pole.
9. Few, tiny, steady stars; the owner asked for fewer.
10. Palette: cyan `#4de8ff`, pale `#dffaff`, violet `#8a5cff`, deep blue `#0b1a3a`, black.

### 8.2 Way in

- On the setup screen: button "Custom rules ›" (title "New pieces, laws and boards: SINGULARITY"), or five taps on the masthead within 2500 ms. Either shows a screen-filling SINGULARITY button for 12 s; a tap outside dismisses it with a dissonant radar ping; one click commits.
- For the rebuild: make this the optional cinematic entrance to the same sheet; also offer a direct one.

| Phase | Length | What happens |
|---|---|---|
| Toll | 2000 ms | cathedral bell, hum begins, black curtain eases in; objects built and shaders compiled behind it |
| Collapse | 3600 ms | curtain out over 650 ms; board folds and is swallowed; roar |
| Blackout | 900 ms | hard cut; audio to silence on the same frame |
| Sphere | fades in 2000 ms | stays until begun or left |

Escape or Back leaves at any phase. Reconfigure goes straight to the sphere with choices filled in. Frame step capped at 250 ms.

### 8.3 Collapse, `u` = 0..1

- Warp plane 96×96 segments, 1.35 × slab, additive wireframe: swirl 3.4, contraction .72, depth 1.45 × span, falloff `pow(1-r, 2.2)`; violet (.541,.361,1), cyan (.302,.910,1), deep blue (.039,.102,.29).
- Horizon ball radius `.3 + 1.25u²`; 128 px glow ring; 8 streak sprites `#8a5cff`/`#4de8ff` at .55.
- 5 blast rings, life 700-1200 ms, spawned every `120 + 500(1-u)` ms. 90 debris cubes of .16, life 500-1200 ms, gravity 14. Pieces shrink by .7 and tumble. Board folds (scale .9, rotation -.55) by u = .75.
- Camera: swings 1.3 rad left to elevation 1.36 by u = .42, then dives (power 2.1) with .9 roll. The page's own UI scales, turns up to ±28° and blurs 7 px.
- From u = .55 full-screen strobe `#4de8ff #8a5cff #dfeaff #0b1a3a`. **Accessibility: there is no reduced-motion or photosensitive alternative.** Replace the strobe with a slow glow and skip the collapse under `prefers-reduced-motion`. [OPPORTUNITY]
- [PERF COST] 90 debris materials and meshes: use one InstancedMesh.

### 8.4 The sphere

| Item | Value |
|---|---|
| Body | radius 6, 64×48 segments, black; Fresnel rim power 2.5, colour (.4,.85,1), breathing `1 + .22 sin(phase)`, 1.1 rad/s |
| Words | 2048×1024 equirect canvas, additive; Chakra Petch 700 88 px, sub-line IBM Plex Mono 28 px; hovered `#dffaff` with glow blur 40, idle `rgba(142,243,255,.5)` |
| Placement | v = .5 **fixed**; u = .5, .5 ± 1/3; order shuffled each visit |
| Hit area | ray to UV; half-width u .13, v .12 |
| Sub-lines | "TAP TO CONFIGURE"; "{n} LAWS ACTIVE"; "ROSTER CUSTOMIZED"; "{rows} × {cols} BOARD"; "MISSING SQUARES ×n" |
| South pole | CONFIGURATIONS decal 7.2×2.6, "{n} SAVED" / "TAP TO SAVE ONE", counter-rotated to stay upright |
| Stars | 240 at 2.6 px (.7) and 36 at 4 px (.85), `#dbe9ff`, radius 30-55, no size attenuation |
| Arrival | starts 55% nearer the camera, cubic ease 2 s, centred, sized to the fitted board view, north pole facing you |
| Drag | .005 rad/px, dead zone 12 px, smoothing 9 while dragging, 6.5 after release |
| Triple tap | 3 taps within 650 ms on bare sphere → summary |
| Back | opacity .28 until hovered |

- Rejected approach, recorded at length in docs/memory/03d: recomputing the words' latitude each frame to keep them centred made them compress at the poles. Paint them at fixed latitude; the drag does the rest.
- Hint behind a faint "?": "The sphere opens with its north pole toward you — drag upward to bring the glowing categories round. Tap one to configure it. Saved CONFIGURATIONS sit at the south pole — keep dragging upward to reach them. Triple-tap open space on the sphere to finish."

### 8.5 Panels

- Panel `clamp(280px,84%,440px)`, max 72vh, `rgba(4,10,18,.94)`, border `rgba(102,217,255,.35)`; "TAP OUTSIDE TO CLOSE"; sticky "▼  MORE BELOW" (the owner had missed pieces under the fold).
- MATTER = pieces + Setup (Randomized Start, Anywhere In Your Half, Place Pieces Manually). LAWS = All Laws, laws, settings, "i" opens the rule card. TOPOLOGY = Rows, Cols, Missing Squares, Singularity Squares.
- Drum roller for numbers: item heights 36/28/26, radii 58/44/40; one step per item height dragged; ▲▼; clamps, does not wrap.
- Its square picker shows only the player's half; "◇ SELECTED" then closes after 780 ms.
- Summary: TOPOLOGY / LAWS / MATTER lines, OPPONENT (Human / AI · Photon (dark) / AI · Plasma (light)) and difficulty, **Begin Game** (gradient `#8ef3ff`→`#4de8ff`), "◂ Edit Settings".
- Configurations: "Save current", Load / Delete, "Delete this configuration?", "No saved configurations yet.", "Saved/Replaced/Deleted “{name}”.". Load jumps to the summary.

### 8.6 Sound

- Bell, hum rising through toll and collapse, roar, hard cut; then the menu is **silent** apart from select, open and blocked cues. The bell may ring past the cut.
- `futuris-unease.js` (heartbeat; 2640 Hz ring; `el-cabeza-futuris-sphere-drone.mp3`, loop 1.0-22.5 s, level .425) belongs to the first-visit story. [NARRATIVE - drop]; the drone is reusable as ambience, but the owner's setting is silence.

### 8.7 Story parts to leave out [NARRATIVE - drop]

LostNudge (FS:3944-4287): hand-drawn card, unravelling menu, heartbeat, blocked Back/Escape/Begin; assets `el-cabeza-lost-hand-*.webp`. The unravel CSS is only an effect idea.

### 8.8 Rendering cost

- 2048×1024 word texture redrawn and uploaded on every label or hover change. Use three small text planes or an SDF.
- Sphere objects are never disposed after leaving. Raycasts on every mouse move. Every selection change re-renders the full overlay tree. A test hook clones the selections each frame.
- Resting draw calls are few (sphere, decal, two point sets); the collapse is the heavy part (90+ debris meshes, rings, sprites, all transparent).

## 9. Bugs and mismatches not to carry over

| # | Issue |
|---|---|
| 1 | [BUG] Punto-only game not registered for replay (7.5) |
| 2 | [BUG] Singularity can touch its own partner (2.2) |
| 3 | [BUG] Sphere shows size as rows × cols, elsewhere cols × rows |
| 4 | [BUG] TOPOLOGY sub-line says "MISSING SQUARES" when only singularities are on at 10×10 |
| 5 | [BUG] LAWS count includes singularity squares, which live under TOPOLOGY |
| 6 | [BUG] Sphere preset name field takes 60 characters, saves 40 |
| 7 | [BUG] Sphere rejects a hand-placed spot on the standard opening; the shared menu accepts it and deals round it. Use the shared behaviour |
| 8 | [BUG] Sphere's fit check ignores singularities and Randomized Start |
| 9 | Sphere starts from defaults each visit; the sheet remembers. Remember |
| 10 | Punto default differs: Reset gives it on, the classic game off. Deliberate; explain it in the UI |
| 11 | Exhausted packer budget looks like "doesn't fit" (3.4) |
| 12 | Unfilled random spots fail silently (2.3) |

Stale statements in `SINGULARITY_DESIGN.md` and old headers: menus "inert", 10-piece cap, one black hole at the centre, L-pentomino. Still open ideas there: a rotatable cube board and non-rectangular boards. [OPPORTUNITY]

## 10. Acceptance checklist

- [ ] Closed corners: visible switch, off by default; on refuses a step only when both side squares are held at the Cabeza's level; AI, highlights and explanations agree.
- [ ] Every row of 1.4 has a unit test; All rules on then off restores shove settings.
- [ ] 1,000 random deals per roster: symmetric, no overlap, no first-turn loss when a safe layout exists.
- [ ] 6×6, 6×20, 20×6, 20×20 and odd × odd boards; five missing pairs plus two singularity sets.
- [ ] Preset round trip: hand-placed spots stay, random ones reroll, matching preset lights.
- [ ] Punto-only game: New Game keeps Punto.
- [ ] Manual placement: swap, bench, turn, half, undo, same as last time, all three refusals.
- [ ] No option is locked behind story progress.
