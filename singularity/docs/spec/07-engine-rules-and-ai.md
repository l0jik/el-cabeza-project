# 07. Engine: exact rules of movement, and how the computer thinks

Sources: `engine/rules.js`, `engine/constants.js`, `engine/shapes.js`, `engine/ai.js`. From reading. The player-facing wording is in 04 and 05; setup generation in 05 s3; difficulty table and evidence in 20 s9; turn flow in 01.
Tags as in 01. Everything in Part A is [ESSENTIAL].

# PART A. RULES

## 1. Position

- A piece = type, owner (dark / light), top-left `row, col`, box `w` (columns) x `h` (rows) x `z` (height in cubes), and `vox` (its cubes) when it isn't a plain box.
- Dark starts at row 0 and its goal row is `rows - 1`; Light the reverse. `N` is towards row 0.
- **Standard opening**, four columns wide, centred (`floor((cols - 4)/2)`), Dark at row, column offset: Flaco 0,0 (1x2x1); Turrito 0,1; Cabeza 0,2; Chato 0,3 (1x2x2); Opa 1,1 (2x2x2). (Sizes are w x h x z.) Light is Dark turned 180 degrees.
- **Occupancy is per cube.** Two pieces clash only if they share a cube, so a piece may stand under another's overhang. "Ground cells" are the squares with a cube at level 0: only those count for missing squares, holes and the board's edge.

## 2. Points

- 2 points a turn; 3 with 3 actions per turn. With Punto, one fewer on the very first turn of the game.
- Roll 1. Cabeza step 1. Pivot quarter turn 1, half turn past the edge 2. Slide 2. **Any Opa move 2** (roll or slide). A push adds 1 (once per move). So an Opa's push needs 3.
- A move you can't pay for is not offered.

## 3. Moves

**Roll** (every piece but the Cabeza), N/E/S/W: tips over its edge, swapping height with the side it rolls along. East: `col += w`, `w <-> z`. West: `col -= z`, swap. South: `row += h`, `h <-> z`. North: `row -= z`, swap.
Legal when the landing: is on the board; stands on no missing square; touches no hole (unless a one-square piece drops into it, s5); and shares no cube with another piece, or shares cubes with exactly one, an **enemy Cabeza**, which is **crushed**. When any odd-shaped piece is on the board, the cubes must also not sweep through another piece on the way over.

**Cabeza step**, all eight ways, one square, onto an empty square only. It never crushes, whether by stepping or out of a hole. It may step under an overhang.

**Closed corners** (`closedCorners`, off by default): with it on, a diagonal step is refused when **both** squares beside the step, `(row+dr, col)` and `(row, col+dc)`, hold a piece at the Cabeza's own level: any pieces, either side's, or one piece on both. The edge, missing squares, holes and overhangs close nothing. It also bars a diagonal step into a hole. Blocks' diagonal slides are not affected. Off = the Cabeza slips between. Full acceptance list: 20 s1.

**Slide** (laws): Orthogonal and Diagonal are separate. One square without tipping, any block; never crushes except out of a hole. The Cabeza gains nothing from them.

**Pivot** (law): an odd piece standing on exactly one cube turns a quarter turn about it. The new pose and the swing must be clear of other pieces; never crushes; not when caught in the opening of an Arco Chico or Alto. The board's edge setting: arm must stop over the board (default); **swing past** (if a quarter would end outside, a half turn the long way for 2 is offered, unless it ends in the same pose); **stop past** (any raised cube may hang outside as long as every ground cube is on the board; then applies to every kind of move).

## 4. Shoving (law)

- A roll or an orthogonal slide that runs into other pieces pushes them if the mover has **strictly more cubes than all pushed together**. Never diagonal. A roll landing on a lone enemy Cabeza is a crush, not a push.
- Settings: also on rolls, or slides only; opponents only, or anyone; pieces behind block, or the whole line moves (`shoveChain`, everything pushed counts toward the mass).
- Distance: a slide pushes one square. A roll pushes each piece just clear of the landing (at most the landing's depth along the move). With a line, nearest first, each clear of what was pushed ahead of it.
- Every square a pushed piece crosses must be on the board, not missing, not occupied by an unpushed piece. If any pushed piece can't go, the whole move is refused.
- A pushed piece that stands on one square, however tall, drops into a hole and comes out of its partner (the owner's correction of 2027-01-02, in both games; it was a Turrito or a Cabeza alone); any other piece touching a hole stops the push. The mover can't push and drop in at once.
- Being pushed onto the goal row does not win.

## 5. Singularities (holes)

- 1 or 2 mirrored pairs, never in either side's two back rows; two sets' holes never touch, corners included.
- Only a piece standing on exactly **one square, and one square wide each way** may enter (Cabeza, Turrito, a standing Flaco or 1x3). Any other piece may not stand on one; an overhang may hang over it.
- It comes out one square past the far hole, on the side it entered from: `exit = far - direction`. That square must be on the board, not missing, not a hole, and free (or, for a block, hold a lone enemy Cabeza: a crush). Otherwise the entry is illegal.
- The turn ends there.
- One set: the partner. Two sets: either hole on the other half (own mirror first); with "Exit from any other singularity", also the other one on the same half. Each way out is a separate move the player picks. On an odd board's middle row the half is decided by column.

## 6. Turn and end of the game

- One piece a turn; Split movement lets 2 (or 3) different pieces share the points. The turn stays open while the moving piece can still move, or (split) another eligible piece can.
- **Win**: the last enemy Cabeza is crushed, or one of your Cabezas reaches the goal row by its own move. Losing one of two Cabezas is not the end.
- A turn that leaves the position exactly as it began isn't a turn (01 s3.7). No passing. No legal move: hand the turn over, log it (20 s6). (Superseded by the owner: that side loses.)
- Missing squares: 1-5 mirrored pairs; every remaining square must stay reachable by orthogonal steps, pieces ignored.

## 7. Refused-move reasons

`whyNotSlide`, `whyNoMove` and `whyNotCorner` in `engine/why-not.js` name the rule and squares; copy in 04 s2. In the rewrite one function should answer "legal, or why not".

# PART B. THE COMPUTER

## 8. Search [ESSENTIAL behaviour, implementation free]

- Iterative deepening alpha-beta over **whole turns**. Order: game-ending turns, previous best, killers by ply, evaluation, history (depth squared). An unfinished depth counts only for the root turns it completed.
- First look at the root is shared fairly between pieces and time-checked every 32 turns, so a slow phone still sees each piece's options; wins are never cut.
- Turns that crush or walk home (`endsGame`) are found exactly.
- **One-turn safety net** (Medium, Hard), used when only depth 1 fits (split, 3 actions, big boards): look for a forced crush (up to 30 threatening turns, each reply answered); then take the best-scoring turn that leaves the opponent no game-ending reply, for up to the grace time.
- **Hard only**: also pass over a turn after which the opponent has a threat no reply answers.
- Style at the root only, never against survival or a win: penalties for a two-step turn, moving the Cabeza again and again, the same piece again and again, and putting a piece back where it just was (faster rulesets only); small random jitter, larger for the first 6 turns. Values: 20 s9.1.
- The first-turn Punto budget applies only to the turn it belongs to, not inside the search.
- Runs in a worker; the old one falls back to the main thread [PERF COST].

## 9. Evaluation

| Term | Value |
|---|---|
| Route: steps the nearest Cabeza needs to its goal row, going round pieces, +3 for each square an enemy block could land on, a hole costing a whole turn; unreachable = 2 rows + 4 | 12 a step, difference |
| Each Cabeza | 400 |
| Each legal roll or Cabeza step | 1.5 |
| Side to move can crush your last Cabeza, or walk home now | 20,000 |
| ... one of several / two threatened at once | 360 / 320 |
| Threat the side to move must answer | 25 |
| Rows advanced per block (extra for a Turrito) | `blockAdvance`, `turritoBonus` |
| Widest gap between a side's blocks across the enemy Cabeza's remaining path | `wall` |
| Fewer than 3 safe squares to step to | `cabezaSafety` each |
| Nearness to the middle, 0-1 a piece | `centrality` |

- Threats are walked over a block's **whole** turn (slides and pivots included), not one roll. Two-piece (split) crushes are seen by the exact reply check, not by the evaluation.
- **Closed corners must be in the route and in the safe-step count**, as well as in move generation: a Cabeza can no longer count on slipping through, and a pair of corner-touching blocks becomes a wall. A missing square closes nothing there either.

## 10. Questions the interface asks the engine

| Question | Old function |
|---|---|
| Who could crush which Cabeza next turn | `cabezaThreats` |
| The shortest line that does it (Show me) | `crushLine` |
| Where can the Cabeza go, and is it safe there | `cabezaEscapes` |
| Can this side end the game now, and how | `endingLine` |
| Diagonal pushes refused only for being diagonal (X while dragging) | `blockedDiagonalShoves` |
| How far to nudge interlocked odd shapes so they don't overlap on screen | `pressOffsets` (02 s11) |

## 11. Acceptance

- [ ] Same legal moves as the old engine over thousands of random games with every law mixed, `closedCorners` included; make/unmake exact.
- [ ] `endingLine` agrees with full turn generation.
- [ ] Each level answers inside its time on 10x10; Hard beats Medium beats Easy.
- [ ] With closed corners on, no level proposes, or fears, a step between two corner-touching pieces.
