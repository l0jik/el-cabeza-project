# 04 - Rules cards, tours, replay, saves, naming, i18n, menus, title

Sources: every file in `chassis/` except `ElCabeza3D.jsx` (its replay/saves sheets are read here only where they use these modules), `engine/replay.js`, `engine/journey.js`, `themes/presets.js`, `i18n/`, `apps/title-screen.js`. Paths are relative to the repo root; line numbers are for HEAD 29076fa.

Tags: [ESSENTIAL] keep the behaviour, [VISUAL] look only, [NARRATIVE - drop], [BAGGAGE - drop], [BUG], [PERF COST], [OPPORTUNITY]. "user:" quotes are the owner's words from code comments.

---

## 0. Read first

1. **The Cabeza corner-diagonal toggle already exists**: law key `closedCorners`, name "Closed corners", default **off** (engine/rules.js:675-693, engine/constants.js:407, themes/rules-selections.js:99). user: "Add rules toggle switch for Cabeza pieces allowed / not allowed to move diagonally between pieces touching at their corners." Carry it over whole, in every place listed in 1.6.
2. Rule sentences live in several places (rules cards, piece card, tour, why-not, menu notes, shove settings). [OPPORTUNITY] one typed copy table, one sentence per id.
3. Naming: only "El Cabeza" (standard rules) and "Cabeza Nova" (anything non-standard). user: "Refer to them both only by these names."
4. Drop entirely: engine/journey.js, `classic` rule variants, clerk Steve B. as a character, store cart/purchase/try-game items, "Restart the story", menu labs.
5. Every world, law, piece and board size must be choosable from the first visit: nothing here needs a lock once journey.js is gone.

---

## 1. Rules overlay (chassis/RulesCards.jsx)

### 1.1 Shell and tabs [ESSENTIAL]
- Opened by window event `el-cabeza:open-rules`, detail `{ tab = "quick", focus }` (:20-33). `focus` = a law key or tile key; opens Moves scrolled to it.
- Tabs, in order: `about` "About", `quick` "Quick", `costs` "Costs", `game` "This game", `moves` "Moves", `turn` "Your turn". A world may hide some; a hidden one asked for falls back to `quick`. (:768-794, ElCabeza3D.jsx:4035)
- Tab row: centred, wraps, gap 4/14 px, margin-bottom 20; IBM Plex Mono 10.5px, 0.12em, uppercase, padding 4px 0; active = ink + 1px accent underline, others muted.
- Card type: IBM Plex Sans 14px/1.55. Labels: IBM Plex Mono 10.5px 0.12em uppercase.
- Overlay (ElCabeza3D.jsx ~16590): backdrop click and Escape close, no X on desktop; fade 0.3s; width clamp(280px,75%,560px), max-height 88vh; phone = bottom sheet min(620px,100%), 90vh (landscape 100vh-12px); masthead pinned, body scrolls. Above every other overlay.
- Colour roles from the world: `charcoal` ink, `slate` muted, `slateSoft` rule, `slateFaint` tint, `cream` paper, `accentDark`, `accentLight`, `accentDanger` (default `#c0392b`).
- `el-cabeza:play-original` event and "Playing in" world story text: [NARRATIVE - drop] (the world's name itself is useful).

### 1.2 Action dots [ESSENTIAL]
9px circles, gap 4, accent fill, opacity .75, glow `0 0 5px accentDark`. "Plus" (added cost) = hollow, 1.25px dashed accentLight, opacity .9. (:94-114)

### 1.3 Quick card (:119-148)
Grid `72px 1fr`, gap 10, rows 11 apart. `{n}` = actions this turn (2 or 3), followed by that many dots.

| Label | Text (bold marked) |
|---|---|
| Win | Get your **Cabeza** to the far row, or crush the enemy Cabeza by landing a block on it. |
| Must | **Move at least 1 piece, 1 time.** Skipping your turn is not allowed. |
| Turn | Spend up to **{n} actions** (dots) on one piece. You can stop after one move: hold the piece you moved, or press End turn. |
| Blocks | Every piece but the Cabeza. Tip over an edge: north, south, east or west. **1 action** a roll. |
| └ Opa (indented 12) | The big cube's move costs **2 actions**, and it moves once per turn. |
| Cabeza | Steps one square in any of 8 directions. **1 action**. It can't crush. |
| Free | Moving back to where you already were this turn costs nothing. |

[BUG] The Turn row always says "on one piece", also when Split Movement is on.

### 1.4 Costs card (:151-194)
Header box: "Actions per turn" / "2 · 3 with 3 Actions". Rows (name / sub / cost; LAW chip mono 8.5px boxed):

| Name | Sub | Cost | Law |
|---|---|---|---|
| Roll a block | Tip it over one edge | 1 | |
| Cabeza step | Any of 8 directions | 1 | |
| Opa move | Roll or slide; once per turn | 2 | |
| Slide | One square, no tipping | 2 | LAW |
| Pivot | Codo, Hombro, Cruce, Bota, Rayo, Zeta, Zurdo or Diestro on one cube | 1 | LAW |
| Shove | Added to the move that pushes | +1 | LAW |
| Back to an earlier spot | This turn only | free | |

Foot: "Anything costing 3 needs 3 Actions · actions don't carry over".

### 1.5 This game card (:197-250)
- Top: "Playing in" / world name (18px, 600).
- Each law on: 8px square bullet, bold name, 13px text; tap focuses its Moves tile. `splitMovement` is hidden when `splitThree` is on. Text comes from 1.6 with live variants.
- None: "No laws are on: this game plays the standard rules."
- Always: "Always true: win by reaching the far row or crushing the enemy Cabeza. Rolls and Cabeza steps cost 1, an Opa move 2."
- Chips (pill, mono 10px): "{rows} × {cols} board" when not 10x10; "{n} missing squares"; each piece type beyond the five.
- If any law: "Tap a law to see it move".
- [BUG] Size reads rows × cols here but cols × rows in the corner menu and replay sheet (corner-menu.js:73, ElCabeza3D.jsx replayVariants). Pick cols × rows everywhere.

### 1.6 Law texts, exact (:35-90) [ESSENTIAL]

| Key | Name | Text |
|---|---|---|
| splitMovement | Split Movement, 2 Pieces | Your actions can be shared between up to two pieces in one turn. |
| slide | Orthogonal Slide | Any piece can move one open square along its row or column (north, south, east or west, not corner to corner) without tipping. A slide costs 2 actions. |
| diagonalSlide | Diagonal Slide | Any piece can move one open square corner to corner without tipping, for 2 actions. On its own, or with Orthogonal Slide for all eight ways. A diagonal slide never shoves. |
| blackHoleSquares | Singularity Squares | Two linked singularities. A piece standing on one square that enters one comes out of the other, one square past it on the same side it went in, and the turn ends. With two sets, the player picks which singularity it comes out of, either one in the other half of the board (with Exit from any other singularity, any of the other three), and it comes out of that one the same way; a piece pushed in comes out of that singularity's own partner. |
| cantileverPivot | Cantilever Pivot | A Codo, Hombro, Cruce, Bota, Rayo, Zeta, Zurdo or Diestro balanced on one cube can turn a quarter turn around it, for 1 action. Not while it's caught in a narrow Arco's opening (a Chico or an Alto); under an Arco Ancho, it can. |
| threeActions | 3 Actions Per Turn | Each turn has 3 actions instead of 2. |
| splitThree | Split Movement, 3 Pieces | Your 3 actions can be shared between up to three pieces in one turn, one action each. |
| shoving | Shoving | A piece rolling or sliding into pieces with fewer cubes than it, all together, pushes them along, for 1 extra action. A slide pushes them one square; a roll pushes them just past where it lands. Never diagonally, even with Diagonal Slide. Nothing may be behind them. |
| punto | Punto (komi) | The side that opens has one action fewer on the game's first turn, to blunt the first strike: one action with 2 actions a turn, two with 3. Every turn after is whole. |
| closedCorners | Closed Corners | A Cabeza can't step diagonally between two pieces that touch at their corners. |

Live variants:
- **Singularities, 2 on the board**: "Two linked singularities. A piece standing on one square that enters a singularity comes out of the other, one square past it on the same side it went in, and the turn ends."
- **4 on the board**: "Two sets of linked singularities. A piece standing on one square that enters a singularity comes out of the singularity the player picks, {any of the other three | either one in the other half of the board}, one square past it on the same side it went in, and the turn ends; a piece pushed in comes out of that singularity's own partner." (first form when `holeAnyExit`)
- **Pivot + swing**: append "With Swing past the edge, where a quarter turn would leave its arm out past the board's edge, it can go on round instead: a half turn the long way, out past the edge and back over the board, for 2 actions."
- **Pivot + stop** (wins over swing): append "With Stop past the edge, any part of a piece held up in the air may stay out past the board's edge, as long as every cube standing on the board is on a square of it. A piece can turn, slide, roll or be pushed out there, and back."
- **Shoving, slides only**: "Slides only: a piece sliding into pieces with fewer cubes than it, all together, pushes them one square along, for 1 extra action (a shoving slide costs 3), never diagonally. A roll into a piece is blocked."
- **Shoving, behind**: pushed too -> "Pieces behind the ones pushed are pushed along too, the whole line, as long as all of it together has fewer cubes than the piece pushing."; else "Nothing may be behind them."
- **Shoving, only opponents**: append "A shove pushes only the opponent's pieces: one of your own pieces in the way blocks the move."

**Closed corners semantics** (engine/rules.js:685): only the Cabeza, only a diagonal step (dr and dc both non-zero). The body the Cabeza would have at (row+dr, col) must clash with some piece AND at (row, col+dc) with some piece. Clash is the 3-D cube test (`piecesClash`), so an overhang the Cabeza fits under does not count. One open side = the step is allowed. Off = always allowed. It appears in: setup menus (note: "A Cabeza can't step diagonally between two pieces that touch at their corners. Off, it can slip between them."), This game card, Moves tile, corner menu, why-not text, preset naming, replay `l` list, es/vi tables. AI must respect it through the shared move generator.

### 1.7 Moves card, layout (:253-319, :692-735) [ESSENTIAL content, VISUAL drawing]
- Caption: "From above, and from the side wherever a piece tips · a roll tips over an edge, a slide glides".
- Grid `repeat(auto-fill, minmax(180px,1fr))`, gap 8. Tile: 1px border, tint, padding 10, gap 6; SVG viewBox 120x60, height 64px; title mono 11px uppercase 600 + "LAW" tag + cost dots; text 12px/1.45 at .72 opacity.
- Focused (key or law matches; `shoving` lights three tiles): accent border, `0 0 12px` glow, `scrollIntoView({block:"center",behavior:"smooth"})`.
- **Single-panel**: 16-unit squares, origin (12,6), 6x3 default; grid lines glow .28. Piece = rect inset 2, fill .35, stroke 1.2. Ghost = dashed 2 2, .45. Disc r5 solid ink.
- **Two-panel** ("ABOVE" x28, "SIDE" x90, y7, 5.5px): divider x=59, y10-52. ABOVE: 12-unit squares, origin (4,12), 4x3, piece inset 1.5, stroke 1.1, disc r3.5. SIDE: floor y=48.5 from x64-116, columns x=66+12c, ticks 3 long, cubes 12x12 standing on y=48; holes/missing squares are gaps in the floor.
- Reduced motion: every animation 7.2s (half speed), never off.

### 1.8 Tiles in order (:321-606)
Notation: A(c,r) above grid, S(c) side column. Loop per 1.9.

| Key | Title / cost | Text | Drawing |
|---|---|---|---|
| roll | Roll / 1 | A block tips over one edge into the next square: north, south, east or west. | A: cube (1,1)->(2,1), ghost at target. S: cube rotates 90° about floor point S(1), ghost there |
| flaco | Tall pieces tumble / 1 | A standing Flaco tips over and lands lying down across the next two squares. Roll it on and it stands back up. | A: 1x1 at (0,1) (stroke 2) stretches to cover (1..2,1). S: two stacked cubes at x70 rotate about (82,48) |
| cabeza | Cabeza step / 1 | The Cabeza steps one square in any of 8 directions. It never crushes. | 3x3 grid at (36,6), 8 rays, disc at centre steps E, home, NW, home |
| opa | Opa / 2 | The big cube covers four squares and rolls two squares at once. Its move costs 2 actions, and it moves only once per turn. | 2x2 moves 2 squares; side 24x24 square rotates about S(2) |
| crush | Crush / - | Roll a block onto the enemy Cabeza's square to crush it. Crushing their last Cabeza wins. | Warn-coloured disc at (2,1) shrinks as cube lands; side 9x3 slab flattens |
| win | Reach the far row / - | Step your Cabeza onto the opponent's back row to win. | 5x3 grid at (20,6), top row washed alt .25 pulsing, disc steps up |
| free | Free way back / free | Change your mind: moving back to where you already were this turn gives the actions back. | Cube rolls out and back; two dots (102,20),(110,20), the second dims then refills |
| shelter | Shelter / - | A Cabeza can shelter under a Codo's overhang or in an Arco's opening. It never stops a piece rolling over it. | Codo: base + dashed overhang; disc slides under. S: cubes (70,36),(70,24),(82,24) |
| slide | Orthogonal Slide / 2 LAW | Any piece glides one square along its row or column (north, south, east or west, not corner to corner) without tipping, so a lying Flaco stays lying down (a roll would stand it up). Costs 2 actions. | 2x1 glides 1 E, ghost |
| diagonalSlide | Diagonal Slide / 2 LAW | A piece glides one square corner to corner without tipping. On its own, or with Orthogonal Slide for all eight ways. A diagonal slide never shoves. | 12x12 square goes (+16,-16) |
| shoving | Shove / +1 LAW | Rolling or sliding into pieces with fewer cubes, all together, pushes them along, for 1 extra action: a slide one square, a roll just past where it lands. Never diagonally. Anything behind them blocks, unless set to push a line. Set to slides only, a roll can't shove. | 2x2 slides, pushing a 1x1, together |
| shoveRoll | Shove by rolling / +1 LAW | A roll shoves too (unless the game is set to slides only; set to the opponent's pieces only, one of your own pieces in the way blocks it): the pieces go just past where it lands. Here a standing Flaco tips over and pushes a Turrito two squares. | flaco tile plus a cube pushed 24 units, kept just ahead of the falling corner |
| shoveLine | Shove a line / +1 LAW | Set to push pieces behind too, a shove pushes the whole line in its way, as long as all of it together has fewer cubes than the piece pushing: here an Opa slides two Turritos along one square. Otherwise anything behind them blocks. | 2x2 + two 1x1 slide together |
| cantileverPivot | Pivot / 1 LAW | A Codo, Hombro, Cruce, Bota, Rayo, Zeta, Zurdo or Diestro balanced on one cube turns a quarter turn around it. Its arm is held up, so it swings right over a Cabeza. Not while it's caught in a narrow Arco's opening (a Chico or an Alto); under an Arco Ancho, it can. + the swing and stop sentences (1.6) | Solid base (1,1), dashed arm N->E rotating 90° over a disc at (2,1), pivot dot r1.4; side arm grows out over the disc |
| blackHoleSquares | Singularity / - LAW | Only a piece standing on one square can enter: a Cabeza, a Turrito, or an upright Flaco or 1×3. It comes out of the other singularity on the same side it went in (here: in from the west, out to the west), and the turn ends. With two sets of singularities, it may come out of either one in the other half of the board (with Exit from any other singularity, any of the other three), the same way. | One row of 4; black r4.5 circles at columns 1 (IN) and 3 (OUT). Cube goes onto the hole, shrinks to .1; grows out of the other, rolls W. S: drops 14 into a gap, rises from the other, tips back |
| splitMovement | Split Movement, 2 Pieces / - LAW | Your actions can be shared between up to two pieces. Here a Turrito rolls for 1 action, then a lying Flaco rolls over its long side, one square, and stays lying down, for the other. With Split Movement, 3 Pieces (and 3 actions), up to three pieces, an action each. | Pieces numbered 1 and 2, second moves after the first |
| threeActions | 3 Actions / 3 LAW | Each turn has 3 actions instead of 2. A slide plus a roll now fits in one turn. | Three r7 dots at x40/60/80 fading in .25s apart |
| punto | Punto (komi) / - LAW | (1.6 text) + "One action is one roll or one Cabeza step: no Opa move, no slide." | Solid dot x48, dashed dot x72, "TURN 1 · ONE ACTION FEWER" |
| closedCorners | Closed corners / - LAW | A Cabeza can't step diagonally between two pieces that touch at their corners. If either square beside its path is open, it can. | 3x3 grid at (36,6); blocks (38,24) and (54,40) touching at a corner; disc at (44,46) leans (+5,-5) and returns; X flashes on the corner; dashed ghost disc at (60,30) |
| missing | Missing squares / - | A topology option: nothing can stand on a missing square, though an overhang may reach over one. A piece can't move onto it. | Dashed warn square (2,1); cube rolls up to it, tips 22°, falls back; X flashes; floor gap in side view |

[BUG] The punto tile says "One action is one roll..." though with 3 Actions the first turn has two.

### 1.9 Animation timing (:609-687) [VISUAL]
- Loop 3.2s ease-in-out: hold 0-15%, move to 45% (flat pieces narrow to scaleX .3 at 30% to read as a flip), hold to 80%, fade at 90%, jump back 91%, fade in 100%. Second split piece moves 45-70%.
- 3.6s: shelter, pivot, X, approach, singularity, nudge. 4s: free way back, refund dot. 4.8s: Cabeza step. 3s: dots.
- X flash: on 46-51% and 57-62%. Nudge: out by 44%, held to 62%, back 76%. Tip against a missing square: 22° at 46%, flat by 54%.
- All parts in one tile share one duration so above and side stay in step.
- [PERF COST] about 40 infinite CSS animations run while Moves is open; SVG transforms repaint. [OPPORTUNITY] pause off-screen tiles, or draw tiles with one shared mini-renderer fed by real engine moves so diagrams can never disagree with the rules.

### 1.10 Your turn card (:738-766)
Numbered 1-5 (22px circles):
1. **You must move at least 1 piece, 1 time.** Skipping your turn is not allowed.
2. Pick **one piece**. (With Split Movement, 2 Pieces, up to two.)
3. Spend your actions (dots) on its moves: a roll or Cabeza step is 1, a slide or any Opa move is 2, a pivot 1, a shove 1 more.
4. Changed your mind? Moving back to where you were this turn gives the actions back.
5. The turn ends when the actions run out, when nothing left can use them, or when you stop early after your first move: hold the piece you moved, or press End turn.

Callout: "Example: with 3 Actions, an Opa roll spends 2. The last action goes unused, because an Opa moves only once per turn. (With Split Movement, another piece could use it.)"

### 1.11 Piece guide card (:811-874) [ESSENTIAL]
`{ name, text, tile }` for the selected piece; "More" opens the tile. CRUSH = "Land on the enemy Cabeza to crush it." CUBE = "It crushes only with a cube that comes down on the Cabeza."

| Piece | Text | Tile |
|---|---|---|
| cabeza | Steps one square in any of 8 directions, 1 action a step. It never crushes. Reach the far row to win. | cabeza |
| turrito | Rolls one square north, south, east or west, 1 action a roll. CRUSH | roll |
| opa | The big cube rolls two squares at once. Its move costs 2 actions, once per turn. CRUSH | opa |
| chato | Rolls over one edge into the next squares, 1 action a roll. CRUSH | roll |
| flaco standing | Standing, it tips over and lands lying across the next two squares, 1 action. CRUSH | flaco |
| flaco lying | Lying down, it rolls one square, 1 action; rolled along its length it stands back up. CRUSH | flaco |
| block1x3 | Rolls over one edge, 1 action a roll. Standing on one square, it can enter a singularity. CRUSH | roll |
| block2x3 / other | Rolls over one edge, 1 action a roll. CRUSH | roll |
| codo | Three cubes in an L. Rolls for 1 action; its overhang can shelter a Cabeza. CUBE | shelter |
| arcoChico / Alto / Ancho | An arch. / A tall arch. / A wide arch. + Rolls for 1 action; a Cabeza in its opening is sheltered. CUBE | shelter |
| rayo / zeta | Four cubes in an S. / Five cubes in a Z. + Rolls for 1 action. CUBE | roll |
| hombro | Four cubes: a Codo with one standing on its corner. Rolls for 1 action. CUBE | roll |
| cruce | Four cubes in a T. Rolls for 1 action. CUBE | roll |
| bota | Four cubes in an L: a Codo with one more on an arm. Rolls for 1 action. CUBE | roll |
| zurdo / diestro | Four cubes twisting left, the Diestro in a mirror. / ...right, the Zurdo in a mirror. + Rolls for 1 action. CUBE | roll |

Law extras, appended in order (none of the slide/shove lines for the Cabeza):
- Slide: "Or slide one square{, diagonals too,| | corner to corner} without tipping, 2 actions." Opa: "It can also slide one square{, diagonals too| | corner to corner}, still 2 actions."
- Pivot (eight pivoters): "Or pivot a quarter turn on one cube, 1 action{.| ; its arm may stop out past the board's edge.| ; at the board's edge, a half turn the long way round, out past it, 2 actions.}"
- Shove: "{Sliding|Rolling or sliding} into {the opponent's } lighter pieces (fewer cubes, all together) shoves them {one square|along}, 1 action more." Nothing is said when set to slides only without Orthogonal slide.
- [OPPORTUNITY] add for the Cabeza when closedCorners is on: today its card says nothing.

`pieceLesson` (tour version, :889-906): `{name, what, moves, turn, aim, extra, cost, times}`; times = floor(budget/cost), min 1, worded once/twice/three times/four times. Names "Your Cabeza", "The Turrito" (small cube), "The Opa" (big cube), "The Chato" (flat block), "The Flaco" (long block).

---

## 2. Why-not notes (chassis/why-not.js) [ESSENTIAL]
On a refused move: an X on the aimed square with a bubble (title + body). Toggle "Why not". When a drag back undoes a move instead: title "Move taken back", body = "{title}. {body}" and past tense ("You had {n} left.").

Who: "your {piece}" / "the {side} {piece}". Lists use the language's own conjunction.

| Code | Title | Body |
|---|---|---|
| cost | Not enough actions | One of: "An Opa move costs {cost} actions." / "Its cheapest move costs {cost} actions." / "Sliding here pushes {pushed}: {cost} actions (slide {base}, push {push})." / "Rolling here pushes ... (roll {base}, push {push})." / "A slide costs {cost} actions." / "This move costs {cost} actions." + "You have none left. / 1 left. / {n} left." + if Punto turn one "The game's first turn has one action fewer." |
| heavy | Can't push {pushed} | "It has {mass} cubes, as many as your {piece}." / "...more than your {piece}'s {cubes}." / "Together they have..." / "With the pieces behind it, that's {mass} cubes, and your {piece} has {cubes}." + "A piece can only push pieces with fewer cubes{, all together}." |
| own | {who} is/are in the way | In this game a push moves only the other side's pieces. |
| inTheWay | {who} is/are in the way | A Cabeza only steps onto open squares. / In this game only a slide pushes, never a roll. / Pieces can't be pushed in this game. |
| noCrushBySlide | A slide can't crush | To crush {who}, roll a cube down onto it. |
| diagonalPush | No pushing on a diagonal | Pieces are only pushed straight along a row or a column. |
| closedCorner | Closed corner | "{a and b} touch at their corners, and in this game a Cabeza can't step between them." / one piece on both sides: "{who} closes the corner, and in this game a Cabeza can't step through it." |
| noRoom | Can't push {pushed} | edge: "It's at the edge of the board, with nowhere to go." missing: "The square behind it is missing." hole: "Only a piece standing on a single square can be pushed into a singularity." holeExit: "Its way out of the singularity is blocked." piece: "{who} is behind it, and lines of pieces aren't pushed in this game." / "{who} is in its way." else "It has no room to get out of the way." |
| edge | The edge of the board | Your {piece} can't roll/slide off the board. (+ with stop past edge: "Only a part held up in the air may go past the edge.") |
| missing | No square there | That square is missing from this board. |
| holeTooBig | Too big for the singularity | Only a piece standing on a single square can drop into a singularity. |
| holeExit | The way out is blocked | Your {piece} would come out of the singularity onto a square it can't take. |
| boxed | No move for your {piece} | Every way it could go is blocked: {causes}. (causes deduped: the edge of the board, a missing square, a singularity, a piece in its way as it rolls over, a closed corner, then pieces) |
| default | That way is blocked | Your {piece} can't go that way. |

## 3. Shoving settings (chassis/shove-settings.js) [ESSENTIAL]
| Key | Label | true / false | Default |
|---|---|---|---|
| onRolls | Shoves on | Slides and rolls / Slides only | Slides only |
| own | Shoves push | All pieces / Only opponents | Only opponents |
| chain | Pieces behind | Pushed too / Block | Block |

- user: "Make the orange highlighted buttons the default, globally."
- Choosing Slides only turns Orthogonal slide on; turning Orthogonal slide off switches back to Slides and rolls. No warning text about it (user: "a bit opaque ... we should take it out").
- Other couplings when laws are toggled (themes/rules-selections.js:508): 3 Pieces turns 2 Pieces off and 3 Actions on; 2 Pieces turns 3 Pieces off; 3 Actions off turns 3 Pieces off. Turning Shoving on while set to Slides only turns Orthogonal slide on.
- Engine default when a flag is absent is the opposite (rolls shove, all pieces): replays depend on it.
- Live sentence under the settings: "Only slides can shove. [Diagonal slides never shove.] A roll into a piece is just blocked." / "Slides and rolls can both shove. [...]" / "Only rolls can shove: Orthogonal slide is off, so there are no slides to shove with." / "...is off, and diagonal slides never shove." then the own and chain sentences.
- Save format migration (`v:2`, `ownOnRolls`): [BAGGAGE - drop] unless old saves are imported.

---

## 4. First-game tour (chassis/FirstGameTour.jsx) [ESSENTIAL idea; strip the store]

### 4.1 Flow
1. `choose`: "How would you like to learn?" Two picture tiles: "Full step-by-step instructions", "At a glance: pictures only". Not asked if the URL said `?tour=pictures|words` (parameter is then removed).
2. Seven cards: `welcome, ways, goal, crush, blocks, turn, board`. The computer does not move until these are done.
3. `pieces`: your real first turn. Picking a piece shows its lesson (rows Moves / A turn / Aim, title, sub). While the AI thinks: "Your opponent is moving." / "Your turn's next."
4. `foe`: the AI's reply, red arrow from where it stood.
5. Menu cards `menu, panel, foot` (and `bar` if the control bar is shown), when the dock is on screen.

- Band: "First game · {n} of {total}" (total 8: seven cards + pieces); then "Your menu · {n} of 3".
- Buttons: "Next ›", last card "Let's play ›", "‹ Back" (from the second card, aria "Back a step"), menu "Open it ›", foot "Got it", bar "‹ Back to the tour".
- Skip: first ever run has no skip and Escape does nothing (user: "you should not be able to skip it"). Once done: "Skip the tour" on cards (Escape too), "End the tour" later, bar card "Keep it, end the tour". [OPPORTUNITY] with "all player freedoms" the brief conflicts with this; confirm with the owner, suggest always skippable and offered rather than forced.
- Keys: `el-cabeza:first-game-tour`="done"; `el-cabeza:tour-pictures`="on|off".
- Always teaches the basic game (2 actions, no laws). user: "There should be no introduction of anything other than what's in the basic game."

### 4.2 Copy (:224-425)
| Card | Title | Body |
|---|---|---|
| welcome | Welcome to your first game of El Cabeza. | You play {side}: the {hint} pieces on your side, ringed in yellow. / Your opponent, the computer, plays {side}: the {hint} pieces across the board, ringed in red. / This short tour shows you how to play. The computer waits until you're ready. |
| ways | There are two ways to win. | 1. Get your Cabeza across the board to your opponent's back row. / 2. Crush opponent's Cabeza with one of your blocks. / Here's each one. |
| goal | 1. Get your Cabeza across. | This disc is your Cabeza. Bring it all the way to your opponent's back row, the far edge lit green, and you win. / It can step up to two squares a turn, in any direction, even diagonally. |
| crush | 2. Crush opponent's Cabeza. | Roll one of your blocks onto your opponent's Cabeza and it's crushed: you win. / Your opponent wins the same two ways, so keep your own Cabeza out from under their blocks. |
| blocks | Your four blocks. | {The Turrito, the Flaco, ...}, named on the board. / A block moves by rolling: it tips over one of its edges into the next squares, never corner to corner. / Only a block can crush. A Cabeza can't. |
| turn | You move first. / Your opponent moves first. | Each turn, select a piece to roll on its edge either once or twice. / *Note*: the Opa (large cube) only rolls on its edge once due to its large size. / When they're used up, your turn ends and your opponent moves. / To end it sooner, hold the piece you moved until its ring closes. |
| board | Turn the board any way you like. | touch: Drag one finger to turn it all the way around, two to move it up, down, or sideways. Pinch to zoom in or out. mouse: Drag across it to turn it all the way around, right-drag to move it up, down, or sideways. Scroll to zoom in or out. / It doesn't change the game: look from wherever helps. |
| pieces | Your move: tap (click) a piece outlined in yellow. | Each one moves its own way. Pick one to see its name, how it moves, and an arrow to every square it can reach. / {x} is boxed in for now: move another piece out of the way first. |
| foe | Your opponent's turn. / Your opponent moved its {pieces}. | Watch the board: the computer moves one of its pieces. / The red arrow shows where from. / Your turn again: tap any of your pieces to see what it does. Good luck! |
| menu | Your menu is in the corner. | The spinning piece at the lower right opens it: the menu you started this game from. Tap it now. / Tap anywhere outside the menu to put it away again. / When a game ends, the piece glows like this until you open it: your next game starts from there. |
| panel | Your menu. | Each one keeps its place. Tap one with choices and they open above it. Rows: Whose move, View, Sound, More ("Every setting, in one list."). |
| foot | Everything else is in More. | Tap More for one plain list, in groups: Game "End your turn, undo, and end the game (it asks first)."; Help on the board "{Check alert, Piece guide, Why not, and Actions left}."; Sound and language; Your games "Watch a replay, and save your progress."; Layout. Note: "That's the tour. Your move: tap any of your pieces to see what it does. Good luck!" |

- English lists use the Oxford comma (user request); goal body says "opponent", never the side's name (user: "the word should be changed to 'opponent's'").

### 4.3 Card layout [VISUAL]
- Width 500 max at top centre (100vw-32), or 400 at the left when innerWidth >= 900 and >= 1.2 x height. Narrow < 520. Keeps 8px below the corner tab. Radius 10, padding 13/16/12 (narrow 10/13/9), scrolls when too tall.
- Type [narrow, wide]: body 16/17, title 20/22, welcome 23/26, choice 17/19; sub 15, band 11.5, row 11, link 14.5, primary 13.5, board tag 12.5. (user: "the words need to be bigger on the screen")
- Enter 0.3s: from top -8px, or up 10px at the side. Words/pictures switch on every card (32x26 buttons).
- Lit rows (menu cards): each 2.6s in turn with .25s fades, `rgba(255,210,63,.62)`, in step with the ring on the real control. Kept with reduced motion (colour change, not movement).
- Picture mode: words remain in the DOM for screen readers; progress as dots (current 18px, others 7px).

### 4.4 Marks over the board (TourMarks, :842-1217) [ESSENTIAL idea]
- Tones: yours `#FFD23F`, foe `#FF5470`, goal `#3FDB7C`, can't move `#D9D0C1`; ink `#1B1209`; halo `rgba(22,14,6,.62)` under everything.
- Labels: pills mono 700 uppercase, 0.1em. Placed outward from the group's middle (gap 16, or 22 for a button), then a solver (max 24 passes): no overlap with each other, card, other targets; 6px screen margin; never over its own target (goes just below, else above). user: "obscuring the actual piece a little bit too much."
- Lines run from label edge to the target's ellipse; hidden if < 9px.
- Goal arrow sweeps the whole row, so no single square seems special: hold 700ms, 2400ms per crossing (smoothstep), rest 300ms at each end; reduced motion = steps on the same beat. user: "anywhere on the back row is valid".
- Board-turn arrows: near and far arcs, marching dashes 1.1s, fingertip r11 looping 2s with .12 fades. Touch drags the near edge right; mouse drags the far edge right (matches 9.4).
- Move arrows: quadratic, bend 0.2, head <= 15px. Button ring: +7px, radius 12, pulse 1.3s. Menu wedge: its own outline glows (blur 2.5+6+12, width 10).
- [PERF COST] every frame: getBoundingClientRect on card, obstacles and boxes, `querySelectorAll` per avoid selector, solver, and a triple-blur SVG filter that repaints whenever its path changes. [OPPORTUNITY] solve only when camera, layout or marks change; draw rings/arrows in the 3D scene as instanced overlays.
- The crush card runs a camera-cut demonstration on the real board, then restores it.

### 4.5 Pictures (chassis/TourPictures.jsx) [VISUAL, reusable]
Pure SVG, 320x140, ground `#2A2019`, squares `#94734E`/`#86663F`, board edge `#5A3F27`, white `#FFF7E6`, tray `rgba(255,247,230,.09)`; swatches = the world's piece colours (defaults `#D9B77E`, `#4A2C1C`). Digits only, no words. Reduced motion holds still. Parts: Grid, TopPiece, SideGround/SideBlock/SideDisc, IsoPiece, Arrow (halo +3), Pill, Badge, Hand, Dots, Tile, 24-unit icons.

Loops: roll 2.8s, keyTimes 0;.1;.28;.52;.88;1 (fade in, hold, turn 90° ease, hold, fade); squash to (1.14, .2) at 47-53%; burst at 50-80%; tap 1.6s with ring r3->15; pulse 1.3s.

| Picture | Shows |
|---|---|
| Welcome | 10x10 board (s 11.2) with the opening for both sides, ringed; pills person+swatch and computer+swatch |
| Ways | "1" disc -> green far row + trophy; "2" block rolls onto the foe's disc + trophy |
| Goal | 5x6 board, green arrow sweeping the far row (5.6s); right: 5x5 reach of the disc, 8 arrows, 2 dots |
| Crush | yours crushes theirs (trophy) / theirs crushes yours, .7s later (red no) |
| Blocks | roll (yes); four arrows, diagonal red no; disc onto disc red no |
| Turn | person -> computer -> person; two rolls with a light each; the Opa one roll with two lights; hold ring closing over 2.4s |
| Board | turn / pan / zoom, as fingers or as a mouse with the button lit |
| Pieces, Waiting, Foe, Lesson | tap a ringed piece, padlock on a boxed one; hourglass; where it was, arrow, where it is; how it moves with cost lights, then tap an outlined square / hold to end / locked |
| Menu, Panel, Foot, Bar | three small screens (tap, open, tap away); tiles lit in turn; More's groups; control bar |

- Opening used (own side at bottom, r/c on 10x10): flaco r8 c6 1x2, turrito r9 c5, cabeza r9 c4, chato r8 c3 1x2, opa r7 c4 2x2; opponent = 180° rotation.
- [BUG] pictures and coach always teach exactly 2 actions even if the running game differs (deliberate for the first game; do not reuse for a custom game without a parameter).

### 4.6 Coach (chassis/TourCoach.jsx) [NARRATIVE - drop the character]
Steve B., store clerk, SVG face with moods grin/hmm/beam/wince, 95 of 320 units, bubble in Patrick Hand 15-20px, handwritten notes placed on the picture. Drop face, name, "Big Glutts" lines, music offer. Keep the short lines as captions for picture mode and the idea of splitting a busy card into parts (focus mask `rgba(18,12,6,.64)`, moves .35s):
- ways "There's two ways to win a game of El Cabeza." notes: reach the far row / or crush their disc
- goal 1 "One way: get your disc across in one piece." (far row wins!) 2 "Only your disc moves like this: one square any way, once or twice a turn."
- crush "Keep an eye on your disc. They'll try to squash it!"; blocks "Blocks only roll on their edge. Easy!" (never corner to corner / a disc can't crush)
- turn, 4 parts: "You go first, then the computer." / "Pick a block. Roll it once or twice." / "The big block is heavy: it rolls just once." / "Don't want to move your piece twice? You don't have to! Press and hold it to end your turn."
- board "Look from any side you like!"; pieces "Your move! Tap a piece."; lesson "Tap an outlined square to move there!" / "Boxed in! Try another piece." / "Roll again, or hold it to end your turn."; waiting "Hang on, it's thinking!"

---

## 5. Replay (engine/replay.js; UI in ElCabeza3D.jsx:12385-12760, 13800-13920, 16235-16430) [ESSENTIAL]

### 5.1 Code format `ECR1.` + base64url(UTF-8 JSON), no padding
| Field | Meaning |
|---|---|
| v | 1 |
| b | [rows, cols] |
| l | law keys that are on: splitMovement, splitThree, slide, diagonalSlide, blackHoleSquares, cantileverPivot, threeActions, shoving, shoveChain, punto, holeAnyExit, pivotPastEdge, closedCorners, pivotStopPastEdge. Unknown ignored, absent = off |
| s: 0 | only when shoves are slides only |
| o: 0 | only when shoves push only opponents |
| h, m | singularity / missing squares [[row,col],...]. Holes pair by order |
| p | start pieces [id, type, owner, row, col, w, h, z, vox?]; owner "dark"/"light" |
| f | "d" or "l": who opened |
| t | one string per turn, steps `<piece index><move key>` joined by "." e.g. "3N.3E" |
| r | "d"/"l", only when won |

- Step regex `^(\d+)([A-Za-z][\w-]*)$`; index into `p`. splitThree implies splitMovement. A fresh standard code is 639 characters.
- Keep reading ECR1 for compatibility with codes players already copied; every new law must default to off when absent (that is how closedCorners was added). [OPPORTUNITY] ECR2 with setup as a compact preset, but always decode ECR1.

### 5.2 Decoding a paste (:128-200)
Find the tag anywhere in the text; try the unbroken run first, then join following lines one at a time (chat apps wrap codes) until a blank line or a line with a foreign character. First that parses wins. Else "The replay code in it is damaged or cut short. Copy the move log again and paste all of it."

### 5.3 Validation (playTurn + checkReplay, :232-312)
Every turn is replayed through the engine before anything moves. Returns ok, or the first bad turn (0-based), reason and how many turns before it are valid; those still play. Rules checked per step: turn not already over; piece exists; right side; split hand-over allowed (law on, points left, piece already moved or room under max pieces, has a legal move); move legal with points left. Teleport ends the turn; turn also ends when `turnContinues` is false. A turn moving one piece out and back with no shove is rejected. Turn index is set so Punto's short first turn applies. A move after a win is rejected.
Error strings: "a move after the turn was over", "a piece that isn't on the board", "a piece of the other side", "a second piece moved in the same turn", "{piece} can't make that move ({dir})", "an empty turn", "a turn that ends where it began", "a move after the game was won".
- **[BUG, verified by running it]** The start position is never checked, though the comment at :294 says it is. Codes with a piece at row 50, two pieces on one square, or a board of -3 x 0 all return `ok: true`, and a false winner in `r` is accepted without comparison. The new decoder must validate: size within the setup limits, all pieces in bounds and not clashing, at most the allowed roster, holes/missing in bounds, `r` equal to the played result.
- withSetup swaps global engine state and restores it in `finally`. [OPPORTUNITY] pure `play(state, move)`; also lets validation run in a worker.

### 5.4 Old text logs (:314-452)
Lines `3. Photon: T: N.E | Plasma: O: N  ·  Ch: E`; trailing × or ✦ stripped; — = no move. Side names matched against every world's names, the current one first. Laws inferred: slide keys, pivot keys (half turn = swing past edge), two groups = split, three labels = splitThree, more than 2 points = 3 actions. Shoving tried off, then on (both kinds). Standard 10x10 start only; each label resolved to whichever piece makes the turn legal.
Errors: "The move lines name more than two sides." / "The sides in it ({names}) aren't ones the game knows." / "Line {n} has the same side moving twice in a row." / "Turn {n} moves a piece this game doesn't start with ({pieces})." / "Turn {n} doesn't fit the rules from the standard start." / "The log goes on after the game was won." / "No moves found. Paste a move log copied with Copy Move Log."
- Can only infer the laws above: a legacy log can't show Punto, Closed corners or Stop past the edge. Candidate for [BAGGAGE - drop] if the owner agrees; every log copied since codes exist carries one.

### 5.5 Copy Move Log (ElCabeza3D.jsx:12396-12425)
Text: result line ("Result: you win, as {side} — {reason}" / "Result: {side} wins" / "Game ended manually, no winner" / blank), blank, one line per round (opener first, "—" if absent), blank, "Replay code (paste the whole log into Watch a replay): {code}" last. Button "Copy Move Log" -> "Move Log Copied" / "Copy Failed". Side names are the world's (move-key letters N/S/E/W etc. untranslated).

### 5.6 Watch a replay sheet (16235-16430)
- Title "WATCH A REPLAY"; width clamp(280px,90%,460px), max 86vh; click outside or Escape closes; fade .3s.
- **Last game card** if kept: "Last game", "{You won|You lost|{side} won} · {Cabeza crushed|Cabeza reached the far edge} · {n} turns", when ("5 minutes ago"), button "Watch a replay of the last game" (user's phrasing). Then "or paste a move log".
- Without one: "Paste a move log copied with Copy Move Log. It plays back on the board, both sides, from the first move."
- Textarea 6 rows (min 110px); live reading below: "Nothing pasted yet." / error / "{n} turns · {side} wins ({why}) | not finished · {laws, board} | standard rules". Partial: "Turn {n} doesn't fit the rules ({why}). The {n} turns before it can be watched." Legacy notes: "No replay code in it, so it's read from its moves, from the standard start." / "Its replay code is damaged or cut short, so ...".
- During a live game: "Watching a replay ends the game on the board."
- Buttons "Paste" (only if clipboard.readText exists), "Watch" / "Watch {n} turns" (disabled .4 opacity).

### 5.7 Playback (12640-12750)
- Reset, apply size, laws, holes, missing, pieces, opener; camera behind the opener (theta π for dark, 0 for light); Begin after 450ms.
- Pace at 1x, divided by speed: 650ms before a turn's first pick-up, 380ms pick to first move, 320ms between steps and before ending a short turn. Moves use the normal animations, at the same rate. Speeds .5, .75, 1, 1.5, 2, 4 (default 1).
- Bar, top centre pill: "Replay · turn {n} of {total}" / "Replay · end · {n} of {total}"; "A turn back", "Play"/"Pause", "Next turn" (only when paused), speed menu, stop ("Stop the replay here"; mid-turn it first finishes the turn: "Stopping after this turn") which hands the board over as a live game. Turn back only when the board is still, between turns; it also leaves the finished state. Pause finishes the step in flight. A move that can't be made: "Turn {n} couldn't be played here."
- [OPPORTUNITY] scrubber (cheap with pure state), continue playing from any turn, share as link.

### 5.8 Last game (chassis/last-game.js) [ESSENTIAL]
`el-cabeza:last-game` = `{v:1, code, winner, why:"crush"|"goal", you:"win"|"lose"|null, turns, at}`. Kept as a game finishes; not for End game, abandoned games, or replays; the same code keeps its first time. "ago": <45s now, then minutes, hours, days up to 7 (Intl.RelativeTimeFormat), then a date.

---

## 6. Naming and keeping rules (themes/presets.js, chassis/KeepRules.jsx, corner-menu.js:102-150) [ESSENTIAL]

- `el-cabeza:configurations` = saved presets `[{id, name, savedAt, sel, selections}]`, newest first (`selections` is the Futuris sphere's older shape: [BAGGAGE - drop], keep `sel`). `el-cabeza:recent-setups` = last **5** begun setups, deduped, newest first. One list for all worlds.
- Name max 60 characters; suggested name max 40 (then "…"). Same name ignoring case **replaces**. Blank -> suggested.
- A preset holds pieces, laws, shove settings, board size, missing squares, singularities, start mode. Not opponent, level or side.
- "Same rules" = equal effective settings; randomly placed squares are ignored, hand-placed compared in any order. Using a preset re-rolls its random squares.
- `gameTitle`: "El Cabeza" if fully standard (no law, not even Punto; five pieces; 10x10; no cuts, holes or shuffle; manual set-out is still El Cabeza), else "Cabeza Nova".
- `suggestName`, joined " · ": "All rules" | first two laws (+N) | game title; pieces against the five ("1×3 Block for Flaco", "2 Turrito", "+Codo", "no Opa", or "{n} pieces" if more than 2 changes); board size; "missing squares"; "singularities"; "anywhere in your half" | "shuffled start". Punto alone adds "Punto". Parts drop from the end to fit 40.
- `describeSetup`: "The classic game" or "{n} laws · {n} pieces · {cols} × {rows}". The three split/3-action options count as one law.
- Saving from: corner card ("Save as preset ›"), end card, setup menus. Player's own names are never translated or treated as markup.

End card (KeepRules): "This game: {name}" + "☆ Keep these rules" -> field "Keep these rules as", Cancel / Save (Enter saves; mouse selects all, touch puts the cursor at the end) -> "★ Kept as “{name}”" or "Replaced “{name}”." + "In Saved presets when you next set up a game". Already kept: shows the star line at once. Failure: "Couldn't save — this browser is blocking storage."
Corner card note: "These rules, pieces and board, kept on this device. They'll be in Saved presets when you next set up a game."

---

## 7. Saves (chassis/saves.js; sheet ElCabeza3D.jsx:16440-16570) [ESSENTIAL: file; optional: cloud]
- Record: `{app:"el-cabeza", format:1, version, savedAt, page, keys}`: every localStorage key starting `el-cabeza:`, `elcabeza.` or `ec:` except `el-cabeza:relay`.
- File `el-cabeza-save-YYYY-MM-DD.json`, load limit 2 MB, checked by `app` and `keys`. Loading removes all own keys, writes the save's, reloads after 600ms.
- Sheet "SAVE & CARRY": "Download a save", "Load a save…", cloud part, "Restoring replaces what this browser keeps.", Close. Notes: "Saved as {name}." "Loaded {n} things. Starting over on it…". Errors: "That isn't an El Cabeza save." "That file is too big to be a save." "The file couldn't be read."
- Cloud: POST/PUT/GET `{base}/saves[/CODE]`, 8-character code ABCD-EFGH, `X-Save-Token`, `?restore=CODE`. RELAY_URL is a placeholder (online-config.js:12), so cloud and online play are off in every build; the sheet says so.
- [BUG] The cloud record with its write token is itself under `el-cabeza:cloud-save`, so it goes into every file and cloud save: anyone given the code or file gets the right to overwrite that save. Keep tokens out of the exported record.
- [BUG] Load wipes own keys before writing; if storage fails midway the old state is gone. Write to a staging copy or roll back.
- New version: no story progress to save; one versioned settings document plus presets, last game, unfinished game. Rewrite the sheet's sentence "the story so far, ..." [NARRATIVE - drop].

## 8. Online play (chassis/online.js, online-config.js)
WebSocket client: ping every 20s; reconnect backoff min(10s, 1s x 2^tries) + up to 300ms jitter; `?join=` 6-character code; session kept in sessionStorage `el-cabeza:online`; `?relay=` override. Never deployed. Keep as an interface (Human / AI / Online stays an option) and hide it until a server exists, rather than showing a dead end.

---

## 9. Menus and controls

### 9.1 Dock menu, Calm Rings (chassis/menu-fan.js:1399-2173) [ESSENTIAL behaviour]
Current pick: user "A, with B in play". Few wedges in fixed places + More = one plain list. Before/after a game: half ring round the dock piece with the big button above. In play: quarter fan from the corner piece, board stays visible.

- Wedges: setup `opponent, first, start, extra` (fill: sound, language; max 4); play `view, sound` (fill: focus, movelog; max 2); over `opponent, movelog, view, replay` (fill: plainrules, sound). Plus More: far left of the half ring, top of the corner fan. Most wanted nearest the top.
- Sizes: names 14px, values 12px (15/13 when >= 900x620). Half: r0 64/68, r1 188/214 limited by screen; corner: r0 58/62, r1 206/232, angles -177° to -90°. 1.4° gaps. Labels are fitted inside wedges by measuring, moving, narrowing, then scaling 1 -> .6; words never break (user complaint). Grows with the phone's text size up to 1.6.
- Colours from the world: paper, ink, line; panel font. Open wedge inverted.
- Wedge with choices opens a card above the ring (width 360/400) with related items: opponent+level, start+half, view+focus+hide. Toggle flips in place. Open/one-off actions close the menu first. Disabled: pulse + "Not available right now." (2.6s note).
- More: bottom sheet < 640px wide, else 390px panel at the right. Groups: Game (opponent, level, first, start, half, endturn, undomove, undoturn, plainrules), Board (pieces, view, focus, hide, movelog), Help on the board (check, points, guide, whynot), Sound and language, Your games (replay, saves), Layout (bar), then End game in red (asks: "End this game?", "Keep playing"), Leave game. Rows 48px high; tapping a row's icon shows what it does (user request). Big button repeated at the foot.
- Tooltip: mouse 380ms (at once within 500ms of the last), keyboard focus, touch hold 450ms (that tap then does nothing), lingers 2.6s.
- Status line in play, once: "Your move" or "{side} to move", "You: {you} · Computer: {level}". user: "When I open this menu mid-game, I want to know who I am."
- Keys: arrows walk wedges, Enter/Space act, Escape closes tooltip/card/list/menu in that order. Backdrop tap closes. Motion .15s in, .12s out (layer removed at 260 ms); ignores the opening tap for 250ms. Resize re-lays it out and keeps what was open.
- [BAGGAGE - drop] The menu is a facade: it reads the hidden dock panel's DOM by data-testid and clicks its buttons (readDock, :152). New version: one typed settings model that every menu renders.
- [BAGGAGE - drop] FAN_VERSIONS 4.1-4.5 and mountFan (spinning wheel), chassis/menu-lab.js (`?menulab`), chassis/arrow-lab.js (`?arrowlab`), cart, store order form.

Setting help lines (:112-140): First move "Which side makes the first move. A tap switches it."; Opponent "Who you play: someone here with you, the computer, or someone online."; Level "How hard the computer plays."; Check alert "A warning when the computer could crush your Cabeza on its next turn."; Starting position "Standard: the set's own start. Manual: you place your pieces first."; My half "Your pieces may go anywhere up to the middle of the board."; Actions left "Dots that count the actions left in your turn."; Piece guide "A card that says what the chosen piece does."; Why not "When a move can't be made, an X on the square and a note saying why."; Control bar "Swap the floating piece for a bar of controls along the bottom."; View "Where the camera looks from."; Focus "The room dims and the board stays lit."; Hide controls "The board alone: every control put away. H, Esc or a four-finger tap brings them back."; End turn "Finish your turn now, actions left or not."; Undo move; Undo turn; End game; Move log; Plain rules "The next game with the plain rules."

Icons: chassis/fan-icons.js, 24-unit paths, stroke currentColor 1.7, round caps. Reusable as is.

### 9.2 Corner menu (chassis/corner-menu.js, CornerMenu.jsx) [ESSENTIAL]
- Tab top left (14px in), one summary line: "Standard game · 10 × 10" or "{n} laws · {n} pieces · {cols} × {rows}". 60% opacity until wanted: hover, or first touch raises it 5s and second touch opens (raise-on-tap.js). A mouse opens at once.
- Card 304px (404 with piece pictures): Opponent (level), laws with settings (tap -> rules tile), each side's pieces with changed counts marked, board (Size, Missing squares, Singularities, Singularity exits "Any other singularity"/"The other half"), "Change rules ›", "Save as preset ›", rules link.
- Counted from the engine and board, so right after a replay too; pieces = most either side has of a kind.
- Law lines: Orthogonal slide; Diagonal slide; Shoving + three settings; Cantilever pivot + "The board's edge: Over the board / Swing past the edge / Stop past the edge"; Split movement + "Pieces: Up to 2/3", "Actions: 2/3 a turn"; 3 actions per turn; Punto (komi); Closed corners.
- Steps aside for the check alert under 1000px. Parrish worlds: smaller and half opaque (user: "too obstructive / distracting").
- 11 world looks (fonts, colours, wording, numerals) as CSS strings, 676 lines. [VISUAL] New version: one component + per-world tokens (font, ink, paper, accent, heading text), not separate markup.

### 9.3 Phone shell (chassis/MobileShell.jsx)
- Constants: top 60, play bar 122, side panel max 340 (44% width). Landscape phone = w > h and h <= 520. >= 700 wide floats a 600px panel.
- Setup fields in order: First move; Opponent (Human / AI / Online); AI plays; Level; Check alert; Start (Standard / Manual); Pieces in (Back 3 rows / My half); Begin Game.
- Play bar: status, action lights (ember glow 2.6s), Undo move, End turn, Undo turn, view toggle. End game needs a second tap within 3500ms.

### 9.4 Input helpers [ESSENTIAL]
- turn-where.js: a drag turns the side of the board under the pointer; upper (far) half reverses theta. Dead band 7% of height (min 24px) keeps the side it had.
- idle-fade.js: controls fade after 4000ms without input (.35s), never while a menu, sheet, check alert or tour is open. H or a four-finger tap (<= 600ms, <= 28px travel) hides all controls; H, Esc or the same tap returns them; note shows 3s.
- keyboard-room.js: a card with a focused text field slides above the on-screen keyboard (240ms, 12px margin). [OPPORTUNITY] `visualViewport` + `interactive-widget=resizes-content` replaces most of its 277 lines.
- slide-path.js: slide preview = flat arrow (shaft .2, head .56 x .36) over an outlined cell path, `#66d9ff` on `#0a1a20`, unlit, drawn on top (user picked "arrow 4, path").
- set-out.js, Place pieces manually: own back three rows or own half; bench beside the board (gap .5, room 2.3, spacing .45); colours mustard `#f2b33d`, dark `#24170c`, refused `#e5392d`; keys `start-position`, `set-out-half`, `set-out-last`; other side mirrors.

### 9.5 Small widgets
- VolumeFader: vertical native range, height 112, 0 = off, speaker glyph by level.
- NowPlaying: title marquee (rest 1.6s, 28px/s), play/pause, skip, restart. [PERF COST] polls every 250ms; use events.
- Sound: Opus files with MP3 fallback, chosen once by canPlayType (sound-files.js).
- fps-readout.js: `?fps`. Useful; keep for development.

---

## 10. Languages (chassis/i18n.js, chassis/i18n-jsx/, i18n/es.js, i18n/vi.js) [ESSENTIAL]
- en, es (Argentine voseo; shown "Español · Argentina"), vi. Order: `?lang` -> `el-cabeza:language` -> navigator.languages -> en. Sets `<html lang>`. Changes live, no reload.
- **Key = the English line itself**, whitespace squeezed. Tables are lazy `import()`s, about 2,580 lines each, grouped by comments: title, game, replay, rules, tour, store/den/gate story, worlds, lab, menus, why-not, presets, hide controls, closed corners.
- API: `t(s, {holes})` (string hole values are looked up too), `tr(s)` whole line, else sentence by sentence, else English; `trIn("Play","music")` -> key "Play [music]"; `rich()` for `<b>`; `listOf()` via Intl.ListFormat, English Oxford comma only in the tour. Singular and plural are separate keys.
- A custom JSX runtime translates every string child, and a MutationObserver over the whole body translates DOM built by hand; `data-said` / `data-lang` opt out. [BAGGAGE - drop] [PERF COST] It also risks translating a player's own text, hence the `withName` workarounds.
- [OPPORTUNITY] typed message ids with a generated en/es/vi catalogue, missing keys failing the build (today `tools/i18n_strings.mjs` only lists them). Reuse the existing translations by mapping old English line -> id; drop the story sections. Use Intl.PluralRules.
- LanguageBadge: 30x30 button; list 236px titled "Language · Idioma · Ngôn ngữ", dot on the current.
- Spanish and Vietnamese lines are longer: the old code shrinks labels to fit (6.5px floor in places). Design controls with 40% slack.

---

## 11. Title screen (apps/title-screen.js)
- [NARRATIVE - drop] Begin the story / Restart the story / Other realities split and its rewind film. In the new version: Play / Continue / Worlds, all open at once.
- [ESSENTIAL] "Continue" = the unfinished game, with "where you left off" / "in {world}". Language line EN · ES · VI. Escape skips the film. First tap may request full screen. Only buttons choose, never a tap on the film.
- [VISUAL] Video splash: menu at 6.9s, loops 8.5-11.9s; land version when w > 1.15 h; 720 version when Save-Data, < 5 Mbps, < 900px or <= 2 GB memory. Colours bg `#120C08`, text `#EBCB93`, primary `#F2D9A4`, rule `#C29A5C`; Josefin Sans; fade out .7s.
- [PERF COST] A second blurred canvas copy of the video at 18fps as backdrop. The app loads while the film plays and is let in only when it ends (user: "it kind of gets hung up"). [OPPORTUNITY] render the title with the game's own Three.js scene: no video weight, and the board is already warm.

## 12. Rendering guards
- device-fit.js governor: samples of 30 frames, judged each 1s; slow < 42fps, fast > 56, crawl < 24. Order: hold an even 30fps, halve shadow map (min 512), then pixel ratio -.2 (x1.5 when crawling); back up +.15 after 8s, then 15s; a step undone within 12s becomes a ceiling. Remembered per tier and world in `el-cabeza:fit2`. Good design: keep, simplified, and prefer dynamic resolution first.
- shadow-watch.js: redraw shadows only when casters or lights changed, 1s backstop. Keep (`shadowMap.autoUpdate = false`).
- gl-watch.js, PictureOut.jsx: context lost -> "Bringing the picture back…"; after 4000ms card "The picture went out"; no WebGL -> "The 3D picture won't start". Loss within 6000ms of full screen turns off auto full screen on that device (`elcabeza-device:no-auto-fullscreen`). Keep the behaviour.
- font-links.js: Google Fonts, or local copies in the app. Self-host all in the new version.
- in-app.js: Android WebView detected by UA "ElCabezaApp", native wake lock. Keep the hook if the Android app continues.

## 13. Storage keys to keep (prefix `el-cabeza:`)
language, opponent, check-alert, piece-guide, why-not, show-points, sound-master, sound-levels, sound-channels, start-position, set-out-half, set-out-last, configurations, recent-setups, last-game, last-world, `game:<place>` (06 s3), nova-setup, nova-layout ("dock"/"bar"), lab-theme, update-skipped, end-turn-coached, cloud-save, first-game-tour, tour-pictures, hold-to-end-learned, fit2. (`el-cabeza:focus` is a window event, not a key.)
[NARRATIVE - drop]: story, journey, singularity-seen, special-order-noted, commercial-aired, clerk, clerk-done, order-paper-taken, tienda-*, realities-*, reality-gate, parrish-closing, lights-thought. [BAGGAGE - drop]: menu-lab*, arrow-lab*, fit, cromo-stone, `ec:*`.
[OPPORTUNITY] one validated document per concern, with a one-time import of the keys above so players keep presets, language and last game.

## 14. engine/journey.js [NARRATIVE - drop]
Whole file is unlock state (three flags, "classic" five-piece list, tests for what is still locked). Replace every check by "unlocked". The five classic keys remain only as the standard roster: cabeza, turrito, flaco, chato, opa.

## 15. Acceptance checks
1. Closed corners off: Cabeza slips between two corner-touching pieces. On: refused with the "Closed corner" note; allowed when either side square is open; an overhang it fits under does not close a corner; AI obeys; the replay code carries it.
2. An existing ECR1 code without closedCorners replays with the rule off.
3. Malformed codes (off-board, overlapping, bad size, wrong winner) are refused with a plain message.
4. Every law text in 1.6 appears on This game exactly when its setting is active, in all three languages.
5. A preset saved in one world is listed in every other; the same name replaces.
6. All worlds and options are reachable on a clean profile without finishing anything.
