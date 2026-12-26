## 3. Game AI (the in-game opponent, not "Claude")

`engine/ai.js`: minimax with iterative deepening (loop breaks early the
moment `Math.abs(score) >= AI_WIN_SCORE` — a forced win/loss found at a
shallow depth can't be improved by searching deeper), make/unmake move
mutation on **one** cloned pieces array (not a fresh array per node —
this was a real optimization, see §4), killer-move (2/ply) + history
heuristic move ordering layered on top of crush/win-first ordering, then
static eval. Runs on a **dedicated Worker thread**
(`engine/ai-worker.js`), essential because Hard-tier search can occupy
the thread for up to 4.3s; falls back to in-thread only if the worker
script tag is missing (e.g. running straight from source, not a built
`dist/` file). Public contract — `{ pieceId, dirs }` — is depended on by
the chassis and tests; don't change its shape without updating both.

`AI_WIN_SCORE = 1_000_000`, `AI_OPENING_TURNS = 6` (extra `openingJitter`
for the first 6 turns specifically to avoid a memorizable/repetitive
opening). Three difficulty tiers, each with `maxDepth`/`timeBudgetMs` and
its own eval weights (`twoStepBias`, `cabezaRepeatBias`, `blockAdvance`,
`turritoBonus`, `wall`, `centrality`, `jitter`, `openingJitter`):

| tier | maxDepth | timeBudgetMs |
|---|---|---|
| easy | 3 | 450 |
| medium | 8 | 1200 (was 2200) |
| hard | 11 | 2800 (was 4300, then 3500) |

(The cuts are explained in the AI_DIFFICULTY comments; in the fast rules
Hard also checks past its time, see "Hard from two reported games".)

**Important context if retuning these:** Medium's `wall` weight (2.0) and
Hard's (4) exist because a real reported game was reconstructed
move-by-move from its log and showed the AI leaving a 3.5-column-wide
corridor open for 10+ turns while `wall: 0` gave the eval nothing that
could see a gap as dangerous — `blockAdvance`/`turritoBonus` only reward
a block for advancing toward its OWN goal, never for covering the
opponent's corridor. If Hard/Medium play is reported as leaving gaps
again, this is the mechanism to look at first, and the fix should
similarly be grounded in a reconstructed real game, not a guessed weight
bump — several of the numbers in this table are explicitly flagged in
comments as "reasoned but unverified extrapolation," not measured.

### Fast games: 3 Actions, Split Movement, Slides (third reported game)
The user's record (Medium, Light; Dark human won by a Turrito crush):
Rayo, 2x3, Chato, Turrito, 1x3 and a Cabeza a side, 3 Actions, Slides,
Split Movement, Cantilever Pivot, Shoving by slides only. Medium shuffled
all game (a Rayo slid north then south, a Chato south/north/south, the
Cabeza south/north/south), then walked its Cabeza into the Turrito's
three rolls south. What was wrong, and what changed (engine/ai.js):
- **Every tier searched one turn.** Each side has 500-3000 turns, and
  depth 2 orders the reply to every root turn it keeps (24 for Medium),
  each as costly as all of depth 1: ~20 s. It ran to the deadline and was
  thrown away. Now findBestAiTurn doesn't start depth 2 when
  `0.35 * kept * depth1Ms` exceeds the time left (minimaxSearch returns
  `width`); Medium answers in about 0.4 s there instead of 2.2 s.
- **Threats stopped at two rolls.** `blockTurnReach` walks each enemy
  block's whole turn (legalMovesFor with the points left: rolls, pivots,
  slides, not past a shove), each place once, cutting lines that can't
  end on or beside a target; crushes and roll landings feed `threatened`
  and the attacked squares (route cost, room to run). cabezaInDanger
  uses it too. Eval cost in these rules ~0.35 -> ~1.1 ms; in the classic
  rules it got cheaper (in-place apply/undo instead of copying the board).
- **A free walk home wasn't seen**: `walksHome` in evaluatePosition, the
  side to move wins if a Cabeza of its is within `maxStepsFor("cabeza")`
  plain steps of its goal row (attacked squares don't count).
- **Exact reply check at depth 1** (`verifyReplies`, Medium and Hard; Easy
  keeps its mistakes): when the search ended one turn deep, the
  best-scoring turns are checked in order against every opponent turn
  (generateTurns, so Split Movement pairings and shoves too) and the
  first with no game-ending reply is played (at least three checked, up
  to 40; checkOneTurnChoice).
- **Shuffling**: `backtrackBias` (Easy 10, Medium 10, Hard 8) per piece
  put back where it stood at the start of one of the AI's last 3 turns,
  in fast games only (see below).
  The chassis keeps `aiPlacesRef` (snapshots of `placeKey`), passes
  `recentPlaces` through the worker to findBestAiTurn.
- **Openings**: a shuffled opening could let the first move crush a
  Cabeza (a standing 2x3 rolls three rows at a time; 2 of 30 openings in
  these rules). generateAnomalySetup now rejects those (cabezaInDanger,
  under the laws in force: Futuris's sphere now sets the laws before the
  pieces, like rules-selections.js).
Tests: tests/ai-threats.smoke.mjs (three-roll threats, walk home, the
one-turn decision judged by every Dark reply, the opening guard);
tests/ai-sim.mjs scenario `fast` (reports `piecesPutBack`).
Measured (ai-sim `fast`, Medium new vs the previous Medium): 15-1 across
both colours. But new vs new drew at 80 turns, safe and aimless, so:
- **Forced crushes** (`forcedCrush`, Medium and Hard; findForcedCrush):
  at a one-turn search, a turn after which the opponent's Cabeza is in
  reach and every reply leaves it in reach is played (+5000). Its replies
  that move their Cabeza are tried first. vs the pushed Medium: 13-4 (3
  draws) over 20 games.
- **`threatBonus`** (the value of a threat the side to move must answer,
  25 as always): 60 measured no better (12-6, 2 draws), so it stays 25.
- The attacked-square marks follow every first roll again, as the
  two-roll check did.
- **The put-back cost is for fast games only** (Split Movement or 3
  Actions, where the AI searches one turn and the shuffling happened).
  In the classic game it cost Medium strength: over 24 classic games
  each against the pre-change Medium, 9-13 (2 draws) with it, 15-9
  without. findBestAiTurn zeroes `backtrackBias` outside fast games.
- The reply check and the forced-crush search (`checkOneTurnChoice`) run
  only when the search ended one turn deep (findBestAiTurn, after the
  loop, from depth 1's `rootScores`): a deeper search saw the replies
  itself, and the checks were costing the classic game a little depth.
- Final settings, confirmed: fast rules vs the first pushed version of
  these fixes 9-3; classic rules vs the pre-change Medium 8-8 (with the
  24-game 15-9 above, even to slightly better). The first push (e177682)
  still had the put-back cost in the classic game.
- Side effect: Easy's opening in the classic setup with Split Movement is
  now a two-piece turn in about 12 games of 30 (it was about 20 of 30;
  the attacked-square marks changed its taste, mostly for a Flaco W.W).
  tests/e2e-ai-split.mjs waits for a two-piece opening, so it now tries
  up to ten fresh games instead of four (four failed about one run in
  eight).

### Hard from two reported games (2026-10-16): verify till a turn holds, a net one turn further
The user's setup both times: 14 rows by 13 columns, every law (Split
Movement with three pieces, Slides, Black holes, Cantilever Pivot,
3 Actions, Shoving, Punto), ten pieces a side, Hard as Walnut (dark).
Game 1's replay code is kept in tests/ai-net.smoke.mjs. The analysis
scripts were in that session's scratchpad, hardgame/ (replay.mjs replays
a code with the real engine, `CODE=./code2.txt` for the second game;
solver.mjs and solve54.log, the exact two-turn check of the 28th turn),
and go with it; the smoke test's replay is the place to start again.

Game 1, the user won (crush, 30 turns each). What lost it:
- In these rules Hard only ever finishes depth 1: 3,934 root turns at
  its 28th turn, evaluatePosition 1.2 ms each, 4.6 s for them all. Its
  choice rests on the evaluation and the reply check (checkOneTurnChoice).
- Its 29th turn: 2 of 2,576 turns held (both Cruce moves). The
  best-scoring ones all fell to a Split Movement reply (an Arco steps
  aside, a 2x3 comes down on the Cabeza), which blockTurnReach can't
  see; the old check stopped after three past the deadline and played
  the best-scoring: lost at once.
- The real mistake was its 28th: block1x3:S cabeza:W cabeza:W walked
  the Cabeza into a pocket within reach of a Turrito that had come
  through a black hole. No reply ended the game at once, but one won by
  force (solve54.log: lost in two). 28 of 3,934 turns survived the next
  reply; of the 20 the exact check got through, only the retreat
  cabeza:N cabeza:NE cabeza:NE held a turn further (none of its 1,994
  replies made a threat).
- blockTurnReach didn't follow a block through a black hole, so
  cabezaInDanger missed a crush by a block coming out of the far hole.

What changed (de0c2fb):
- `endingLine(pieces, side)` (exported, with `canEndGame`): can `side`
  end the game on its coming turn, exactly as
  `generateTurns(...).some((t) => t.endsGame)` answers it, by a search
  that moves only pieces that can still matter (distance bounds per
  piece), each line once (memo on the moved pieces' states, the points
  spent, which pieces moved). Returns the line, [{ id, from, to,
  shoved }]. Checked: the reported game's 2,581 positions (144 ms ->
  8.8 ms each) and 76,000 positions of random games (26,162 where the
  side could end it), 0 mismatches; about 13x faster than generateTurns
  (0.4 ms vs 5 ms). Once, before those, a random game gave one mismatch
  (endingLine yes, generateTurns no: the safe way round) that never came
  back (setups use Math.random; scratchpad equiv/ending.mjs dumps such a
  position now). If it's ever seen again, that's where to start.
- Medium's reply check uses endingLine (same answers, sooner).
- Hard (`verifyGraceMs` 1500) and Medium (800, since "Medium on big
  boards" below): check past their time until a turn holds.
  A line found after a turn is kept as its region (lineRegion: the boxes
  it uses, a square wider), and any other turn that doesn't touch it
  (turnTouches) is passed over without a search: it leaves the line
  standing.
- The net (`netGuard`, `netGraceMs` 2500, `netMax` 3; opponentNet and
  hasAnswer): a turn that holds is looked at one turn further. If some
  reply makes a threat (one block's, cabezaInDanger; only blocks the
  reply could have changed are walked again) that no turn of Hard's
  answers (hasAnswer: the Cabeza's own steps first, then the turns that
  touch the line), the turn is netted and the next that holds is
  looked at; a square the Cabeza was netted on is skipped after. If all
  are netted, the first that held is played.
- blockTurnReach follows black holes (a box with two sides of one,
  canDrop, aims at the far hole when a target stands beside it).
- Speed, exact (same arithmetic in the same order, so the same answers):
  shapes.js rollSweepClashes keeps each shape's sweep (sweepOf) and
  first checks the obstacle is near; pivotSweepClashes keeps its trig;
  rules.js blackHoleVerdict and overlapsMissingSquare return at once
  when no hole or missing square is in the box. Checked on 3,626
  positions: 510,560 sweep and 7,618 pivot calls and 127,659
  legalMovesFor calls the same; legalMovesFor 2.2x faster.
- On the game's positions Hard now plays the retreat at its 28th turn
  (about 6.2 s) and a Cruce move at its 29th.
- tests/ai-net.smoke.mjs (in test:engine): the game's code; endingLine
  against generateTurns at all 120 side-positions; the two turns that
  hold at the 29th; the net after the 28th as played and none after the
  retreat; a black-hole crush seen by legalMovesFor, cabezaInDanger and
  cabezaThreats.
Measured, new Hard against the old (scratchpad aisim/sim.mjs: the repo's
engine against an untouched copy of the one before, engine-old/; the
user's setup without Punto and game 1's roster; colours alternating;
140 turns a draw): 8 wins, 3 losses, 3 draws over 14 games (as dark
4-2-1, as light 4-1-2). Its thinking, turn-weighted: 4.1 s a turn on
average against 3.1 s, at most 7.8 s against 7.3 s. CI for de0c2fb:
Deploy #777 and Browser tests #97 (all eight shards) green.
Walk home seen coming (user: "Teach Hard to see the walk-home coming";
two of those three losses were walks home, game 12 after the light Cabeza
went through a black hole into dark's half, in at (9,9), out at (4,2)):
- opponentNet counts a walk home as a threat: their Cabeza ending a reply
  within maxStepsFor("cabeza") rows of its goal row (nearHome), looked at
  only when such a Cabeza exists (walkers: within two turns' steps of
  home, or a turn's steps from a hole) and only when the reply moved it or
  a piece in a box around its way home; then endingLine(opp) says whether
  it can walk in. Replies that bring a Cabeza near home are tried first.
- cabezaRouteCost routes through black holes: a step onto a hole lands
  one square past the far hole, back along the way it came, and costs a
  whole turn's steps (HOLE_STEPS_MAX = 6 caps it; ROUTE_RING is fixed at
  HOLE_STEPS_MAX + ATTACKED_STEP_COST + 2 so Punto's short first turn never
  reallocates the ring), so a Cabeza beside a hole whose far side is near
  home is that much nearer to the evaluation.
- hasAnswer got fast enough for the net check's 2.5 s: the turns that met
  earlier threats (answers, ANSWERS_KEPT = 8) are tried first by
  answerHolds (each step replayed as the rules allow it now), and a turn
  of ours that ends the game (endingLine(me)) answers anything; in game
  12's late positions the check had taken 3 to 34 s; the net two turns
  before the walk is now found in 1.2 s.
Checked: tests/ai-net.smoke.mjs sections 5 (Light's Cabeza beside a hole
whose far side is a step from home reads nearer home through it, but not
home this turn) and 6 (four rows out on an open board, a reply that
brings it within a turn of home is a net; seven rows out it isn't); game
12 again from turn 84 (aisim/an/cont12.mjs, the changed Hard as dark
against the same opponent): it now wins by a crush at turn 94 instead of
losing to the walk; 12 games of the changed Hard against the Hard before
it (aisim/sim2.mjs, the user's setup, colours alternating,
scratchpad/aisim/w2-a and w2-b): 10 wins and 2 losses (both losses
crushes, none a walk home), 5-1 as dark, 5-1 as light. Thinking: about 4.2 s a
turn on average against 3.7 s, at most 7.2 s against 7.7 s.
Two sets of black holes (user, the same day: "add the option to increase
the number of black hole sets to 2"): every place here that assumed
exactly two holes reads the holes' ways out (rules.js holeExits) instead:
holesInto(t) gives the holes a one-square piece can drop into to come
out beside a target (both strike-aim lists: blockTurnReach's and the
net check's), routeHolesFor(rows, cols) the holes as squares with where
each lets out, for cabezaRouteCost (a step into a hole relaxes each way
out; its buckets hold n * 8 + 40 now). generateTurns needs nothing: the
other set's way out is its own move key ("E-x"). Checked in
tests/black-hole-sets.smoke.mjs: a Turrito beside one hole threatens a
Cabeza beside the other set's far hole (seen with two sets, not with the
one pair), a Cabeza beside a hole reads nearer home with the other set's
way out, and Medium takes the way out nearer home.
Exit from any hole (ACTIVE_LAWS.holeAnyExit, the switch under two sets):
holeExits adds the other set's hole on the hole's own half, so holesInto
and routeHolesFor follow it with nothing else changed; routeHolesFor's
cache is keyed on the law as well as the holes and the board (else a
game after a game with the other setting would route by the old exits).
generateTurns needs nothing: the third way out is its own key ("E-y").
Checked in black-hole-sets.smoke: the computer's turns include it, and a
Cabeza beside a hole whose own half's partner hole is near home reads
nearer with the switch on and as before with it off again.

Game 2, Hard won (played before de0c2fb was live, so the old Hard). Its
Cabeza went into the black hole at (4,10) on its 32nd turn (C:
SW.SW.SE) and came out at (8,1), deep in the user's half; at its 35th it
stood at (10,5), three steps from its goal row, with a way under the
user's standing Arco Ancho, and walked home at its 36th. The user's
35th (Ch: S.S.S) left the way open; 13 of their 876 turns closed it
(AN: slide-N, one action, puts the arch's leg on the square it walked
under). The user never had a turn that ended the game. The check alert
reads cabezaThreats only (a single block's crush on your own Cabeza):
it says nothing of the other side's Cabeza walking home.

### Measured strengths (complexity study, 2026-12-18)

The AI ladder in research/complexity (report.html; raw games in
results/ai-19 and results/ai-std) is the baseline for tuning the
strengths. 200 games a pairing, sides swapped, four games at once on four
cores, engine at e7452f2. Elo above a random player (Bradley-Terry):

- Standard game (10 x 10, five pieces, every law off): Easy +1,041 (a
  floor: Easy won all 200 against Random), Medium +1,201, Hard +1,339,
  Hard given 10 s +1,446. Steps: +160, +138, +107. Mean search depth (in
  whole turns): Easy 2.5, Medium 3.9, Hard 4.0, Hard 10 s 4.9; time a
  turn Easy 0.23-0.34 s, Medium 1.0 s, Hard 2.4 s, Hard 10 s 8.7 s. Hard
  10 s beat Hard 65% (95%: 58% to 71%). Opener won 50.8%.
- 19 x 19, full roster, every law on: Easy +850, Medium +983, Hard
  +1,398. Steps: +133, +415: Medium sits near Easy. Every strength
  searches depth 1 (scoring a turn's ~15,800 options takes the whole
  budget), and each overruns its budget: Easy 1.1-1.4 s against 0.45 s,
  Medium 1.7-1.8 s against 1.2 s, Hard 4.7-5.3 s against 2.8 s. Opener won
  55.5% (95%: 52.0% to 58.9%).

### Medium on big boards (2026-12-19)

User: "Tune big boards" (after the study; before it, "can we use the data
gathered from this process to refine the AI difficulties to be more in
line with their indicated strengths?"). The standard game's steps were
already even (+160, +138); on 19 x 19 full stretch Medium sat near Easy
(+133, then +415 to Hard). Medium now has `verifyGraceMs` 800
(AI_DIFFICULTY.medium): at a one-turn search it checks its best turns
until one holds, up to 0.8 s past its time, as Hard does, without Hard's
net. Its budget (1.2 s) is unchanged. Target: halfway between Easy and
Hard on the study's 19 x 19 board (about +1,124: 83% against Easy, 17%
against Hard, 69% against the old Medium).

Measured in the scratchpad (tune/: the study's own setup and game loop,
lib.mjs aiTurn; candidates added to AI_DIFFICULTY in memory, engine/ai.js
untouched until chosen; four games at once on four cores):

- 19 x 19, full roster, every law on: against the old Medium 15 of 17
  (88%; 95%: 66% to 97%), against Easy 36 of 40 (90%; 77% to 96%),
  against Hard 8 of 40 (20%; 10% to 35%). Each interval holds the
  target. One rating fitted to all 97 games (maximum likelihood on the
  study's scale, likelihood-ratio interval): +1,210 (+1,120 to +1,300),
  about two-thirds of the way from Easy to Hard (49% to 82%); from the
  80 against Easy and Hard alone, +1,185 (+1,084 to +1,286). Halfway or
  a little above, so left as is. Think time 1.66 s a turn against the
  old Medium's 1.65 s in the same games (1.67 s and 1.83 s in the games
  against Easy and Hard); a game's slowest turn no worse (median 10.4 s
  against 11.8 s); the slowest turn of the 80 games 42 s, inside what
  every level shows on this board (the study's: Easy 70 s, Medium 55 s,
  Hard 63 s; the overrun below). Games against Hard take about 35
  minutes (median 449 turns, the longest 68 minutes), so the 40-game
  runs ended detached, without the two-hour chunks.
- At a quarter of the speed (16 games at once on four cores, like the 4x
  throttled phone; 3,527 turns timed in parts with an instrumented copy):
  the check took 0.23 s a turn against the old Medium's 0.07 s, at most
  2.7 s against 0.55 s. Usually it checks one turn (the first holds); at
  most 49. Every long turn (the old Medium's up to 74 s, the new one's up
  to 59 s) was the search running past its time before the check began,
  at every level: the study's slow turns on 19 x 19 (Medium had a turn
  over 10 s in 146 of its 400 games), not this. That overrun was the
  root loop walking the unscored turns: fixed since (see "Long pauses on
  big boards").
- The standard game is unmoved: 80 games against the old Medium, 44 won
  (55%; 44% to 65%), 1.00 s a turn against 1.01 s, depth 3.91 against
  3.92. Its only one-turn-deep turns (80 of 4,422) were each winner's
  last turn (a found win stops the search), played alike either way.
- Tried and dropped: the same with Hard's net (netGuard, netGraceMs 1200,
  netMax 2) and jitter 1.0: 9 of 15 against the old Medium (60%), 2.9 s
  a turn.

### Long pauses on big boards (2026-12-21)

User: "Yes", to "Should I look into the long AI pauses on big boards
next?" (after the Medium tuning above, whose runs had turns of a minute
and more at every level there). Measured in the scratchpad (pause/: a
copy of engine/ai.js that times each part of every search; 19 x 19 full
stretch, the levels against each other, four games at once on four
cores; every turn over 4 s saved with its position):

- Before: 30 minutes, 1,778 turns. Average think Easy 0.84 s (budget
  0.45 s), Medium 1.91 s (1.2 s), Hard 5.73 s (2.8 s); slowest 8.6 s,
  30.6 s, 40.0 s; 30 turns over 10 s. Every one of them was the root loop
  after the time-cut scoring (capRoot): the turns left unscored, sorted
  last, were still walked one by one (applied, nudged, compared), each
  with a cabezaInDanger (it walks every enemy block's whole turn) while
  the AI's own Cabeza stood threatened, about 1 ms a turn over up to
  20,000 turns: 7.5 s of the 8.6, 28.4 of the 30.6, 34.5 of the 40.0.
  None of them can be chosen over a scored turn.
- Now (minimaxSearch): an unscored turn goes straight onto the one-turn
  check's list (rootScores, at -Infinity as before), and the danger check
  runs only where its answer counts, a two-step turn at a level with
  twoStepBias (Hard). The same turn every time: all 675 saved positions
  played by both versions under a counting clock (each performance.now()
  a fixed step, so the time cuts fall alike) with the same random
  numbers. The 80 slowest replayed in real time: Hard 12.5 s on average
  to 5.6 s (worst 49.9 s to 6.8 s), Medium 16.9 s to 2.0 s (42.1 s to
  3.7 s), Easy 9.7 s to 1.3 s; the walk itself at most 0.25 s. Then 15
  minutes of games with the shipped code (1,019 turns): average think
  Easy 0.87 s, Medium 1.59 s, Hard 5.10 s; slowest 1.8 s, 3.0 s, 6.0 s;
  none over 10 s (30 before); the walk at most 35 ms.
- Left as it was: listing the turns (generateTurns, 0.4 to 2 s a turn at
  full speed for 13,000 to 19,000 turns a side, 95% of them moving two
  pieces; four times that on a phone). It takes most of Easy's and
  Medium's time before a turn is scored: Easy scores only its first 32
  turns in most turns there. Profiled: generateSplitTurns' record (its
  end-position keys) about 20%, shoveLine about 19%, rollSweepClashes
  15%. A faster listing leaves every level more time to score, so every
  level would play stronger on big boards and the ladder would need
  measuring again. Hard's checks after the search (2.4 s a turn on
  average: verifyGraceMs 1.5 s, netGraceMs 2.5 s) are its design.

### Faster turn listing (2026-12-21)

User: "Speed up the turn listing too" (after the long pauses above, whose
report left the listing as the rest of the wait on big boards). On 19 x 19
full stretch, generateTurns took 1.4 s a turn for about 17,000 turns (95%
of them moving two or three pieces), most of Easy's and Medium's time
before a turn was scored. Profiled (scratchpad gen/: prof.mjs, profsum.mjs):
94% in generateSplitTurns' walk; legalMovesFor about 70% of it (rolls'
pushes 29%, the roll sweep 17%, pivots 12%), the end-position keys
(record) 20%. Most legalMovesFor calls come with one point left (the
third step of a three-point turn, for the one or two pieces already
moved).

Changes, each leaving the very same turns in the same order:
- A push the points left can't pay for isn't worked out: legalRolls
  (rollMove) and legalSlideSteps take legalMovesFor's `remaining`; a roll
  that pushes costs 2 (an Opa's 3), a slide that pushes 3. withinBudget
  used to drop them after the work. 1.8x on its own.
- End-position keys (generateSplitTurns' record): a shape as a short
  number, not its cube string; the crush and push parts only when a step
  crushed or pushed (the push part from the steps' own shoves); and a
  turn of two or three pieces with neither told apart by numbers, each
  piece's end pose packed into one (-1 when a value doesn't fit: the
  string key then), kept in nested maps (codesSeen).
- Pivots worked out once per shape (engine/shapes.js): pivotCellOf's
  planted cube, pivotPiece's turned pose (turnedPose, placed), and
  pivotSweepClashes' arm and reach (squares and half squares add exactly,
  so the reach is the same number). The roll sweep's obstacles are flat
  number pairs, not an array per cube.

Checked: a fingerprint of every turn listed (who moves, where, what it
crushes or pushes, in order) on 528 positions, the code before against
after (gen/bench.mjs with ROOT on a git-archive copy): 270 from saved and
random games on 19 x 19 full stretch, the standard game and 10 x 10 with
every law; 258 under other laws (no Split Three, rolls not pushing, no
push chains, no pushing one's own, Swing past the edge, no shoving, no
Split Movement) on 19 x 19 and 10 x 10, two sets of holes, 12 x 12. All
the same. Time: the 112 positions on 19 x 19 full stretch 158.9 s ->
51.7 s (1.42 s -> 0.46 s a listing, 3.1x); the other laws 1.5x-2.9x;
10 x 10 every law 2.4x; npm run test:engine 54 s -> 38 s.

With the listing quicker, every level scores more turns in its time on
big boards, so plays stronger there. 15 minutes of games on 19 x 19 full
stretch (1,670 turns; scratchpad pause/), against the same after the
long-pause fix: Easy 0.87 s a turn -> 0.54 s, turns scored (median)
32 -> 64; Medium 1.59 s -> 1.36 s, 64 -> 288; Hard 5.10 s -> 4.75 s,
544 -> 896; the listing itself 0.69 s -> 0.29 s, 1.03 s -> 0.43 s,
1.02 s -> 0.50 s. Slowest turns 1.2 s, 2.1 s, 5.8 s.

Medium's place after it (scratchpad tune/L1.sh, the confirmation's setup:
19 x 19 full stretch, 24 games each against Easy and Hard, four at once on
four cores): against Easy 24 of 24 (100%; 95%: 86% to 100%), against Hard
7 of 24 (29%; 15% to 49%). On the study's scale (Easy +850 and Hard
+1,398, both measured before the listing got faster, so only a yardstick
now; tune/edit/pool2.mjs): +1,300 (+1,171 to +1,428), about four-fifths
of the way from Easy to Hard (58% to 105%), where the confirmation's 80
games had +1,185, 61% (43% to 79%). From the two win rates alone (Easy to
Medium against Medium to Hard, half a game added to each side so the
sweep stays finite): 82%. Halfway (83% against Easy, 17% against Hard) is
now outside: the listing had taken most of Medium's 1.2 s, so Medium
gained most (turns scored 64 -> 288, Easy 32 -> 64, Hard 544 -> 896).
Think time in these games: Medium 1.30 s a turn against Easy and 1.36 s
against Hard (1.67 s and 1.83 s in the confirmation), slowest 2.4 s (42 s
there); Easy 0.53 s (slowest 1.2 s); Hard 5.15 s (slowest 5.9 s). Games
against Hard: median 519 turns and 31 minutes, the longest 1,690 turns
and 106 minutes. Retuned since: "Medium's one-turn limit on big boards"
below. The comment on AI_DIFFICULTY.medium's verifyGraceMs gives the
ladder before the faster listing.

### Medium's one-turn limit on big boards (2026-12-26)

User: "Yes, retune Medium on big boards as you suggest." (to "Should I
retune Medium on big boards to sit halfway between Easy and Hard again?";
the suggestion: "Medium would weigh fewer moves on big boards, but only
where it can't look past its own move anyway. That leaves the standard
game, Easy and Hard untouched."). The faster listing had left Medium
four-fifths of the way from Easy to Hard on 19 x 19 full stretch (24 of 24
against Easy, 7 of 24 against Hard; above).

What changed (engine/ai.js):

- `oneTurnScoreMs`, 150 on AI_DIFFICULTY.medium (Easy and Hard have none).
  minimaxSearch's first look at the root (one turn deep) scores the turns
  piece by piece in rotation and reads the time every 32 turns. Once
  `oneTurnScoreMs` has passed since the scoring began, and never before
  `oneTurnScoreFloor` (the search's start plus Easy's whole time, 0.45 s),
  it looks once at the pace so far. If the turns left would not be done by
  the level's deadline, the scoring ends there (`cutAt`) just as if the
  time had run out: the rest go unscored onto the reply check's list. If
  they would be done, nothing is cut (the question is asked once), so a
  board where the first look finishes plays exactly as before.
- searchBestTurn: after a cut nothing deeper is searched (it couldn't
  finish), and checkOneTurnChoice's clock starts at the cut, not at the
  level's deadline: its 0.8 s (`verifyGraceMs`) runs from there.
- lastSearchInfo gains `scored` (turns scored at the first look) and
  `scoreCut`.
- Nothing else needed wiring: the level's settings reach the search whole
  (chassis/ElCabeza3D.jsx passes `{ ...AI_DIFFICULTY[aiDifficulty],
  openingTurn }`). The legacy copies (el_cabeza_3d.jsx,
  el-cabeza-futuris-3d.html) are untouched, as with the changes before.

Measured (scratchpad retune/: the study's setup and game loop, 19 x 19
full stretch, sides swapped, four games at once on four cores; match4.mjs,
tally3.mjs; the engine at 9830220 plus the change, the only commit since
being Closed corners, off in these games; "m150" is Medium with the
limit):

- Against Easy: 39 of 40, then 75 of 80 in recorded games: 114 of 120
  (95%; 95%: 89.5% to 97.7%). Before the limit 24 of 24.
- Against Hard: 2 of 12, then 1 of 40 in recorded games: 3 of 52 (5.8%;
  2.0% to 15.6%). Before the limit 7 of 24 (29%). So the limit weakens
  Medium against Hard (Fisher's exact test, p = 0.009) and not clearly
  against Easy (p = 0.6).
- Against the Medium before: 9 of 16 (56%; 33% to 77%), at 0.66 s a turn
  against 1.35 s.
- Turns scored at the first look (median): 96, as Easy (96 and 128 in its
  games against it), where the Medium before scored 320 and Hard about
  1,000.
  The scoring was cut on 98-99% of m150's turns. Its think time 0.59 s to
  0.68 s a turn (Easy 0.51 s to 0.55 s, Hard 4.8 s to 5.0 s), slowest
  turn 3.0 s.
- Where that puts it, from the two win rates alone (the method above):
  52% of the way from Easy to Hard (a rough 95% band, 39% to 64%); the
  Medium before 82%, the first tuning's confirmation 61%.
- Halfway is now about 95% against Easy and 6% against Hard, not the 83%
  and 17% shown to the user with the proposal. Those came from the
  study's scale (Easy +850, Hard +1,398: 548 apart, 274 each side). The
  levels measured directly are further apart: about 500 Elo from Easy to
  m150 and about 460 from m150 to Hard. No single rating on the study's
  scale holds both results, so the scale isn't used for it.
- Other settings: 250 ms 40 of 40 against Easy, 350 ms 14 of 14 (stopped
  early); neither played against Hard. Nothing under 150 ms was tried: it
  already leaves Medium about the scoring time Easy has after its own
  listing (0.45 s less about 0.3 s), and the two rates came out alike.

The reply check, recorded (patch2.mjs's build writes an event for each
check that didn't end on its first turn; cf.mjs, cf2.mjs, look5.mjs):

- Against Easy (80 games): the check ran on 8,744 turns and the
  best-scoring turn held at once on 99%. In 24 of the 75 wins a deeper
  check saved the game at least once (up to 114 turns tried before one
  held). Each of the 5 losses has exactly one turn where none was found.
- Against Hard (40 games): 7,663 turns, 71 ms a check on average. The
  best-scoring turn held at once on 7,399 (97%), it took more on 225,
  and none was found on 39: Medium's last turn of each lost game, always
  with a threat already standing. On 26 of those the 0.8 s ran out (after
  9 to 3,394 turns tried); on 13 the whole list was gone through and no
  turn held. ("Usually it checks one turn; at most 49" above was a
  quarter-speed measurement of games against the old Medium.)
- A cap on the turns the check tries (after N that fail, play the
  best-scoring) was the other lever looked at. Its effect on the same
  games is exact: a capped check plays as the uncapped one did until the
  first turn where it would stop short, and there it plays a turn known
  to leave a game-ending reply, which every level takes. Against Easy,
  wins of 80 by cap: 1: 51; 2: 56; 3: 60; 5 to 12: 61; 16: 62; 20: 64;
  24: 66; 28: 67; 32, 36: 68; 40, 44: 69; 48, 56: 70; 64: 71; 80, 100:
  74; none: 75. Against Hard every cap gives the same 1 of 40 (the game
  won never needed a second try). So a cap only moves Medium towards
  Easy, and with none it already stands halfway: not added. (The rule set
  beforehand: the cap that makes the two rates most alike; no cap if
  Medium won 2 or fewer of the 40 against Hard.)

Checked on a copy of exactly what went in (scratchpad retune/after.sh):

- tests/ai-net.smoke.mjs, section 7: the reported 14 x 13 game's 29th
  turn (2,576 turns for Dark) under a counting clock, so "in time" is the
  same on any machine. Without the limit the time itself cuts the scoring
  short; with it the scoring stops sooner and a legal turn is played
  sooner, one turn deep; where every turn can be scored in the time
  nothing is cut; it never stops before Easy's whole time; Medium has it,
  Easy and Hard don't.
- The same player with the limit off (equiv3.mjs): every saved position
  of the standard game (66) and of 10 x 10 with every law (92) and every
  fourth on 19 x 19 full stretch (28), each level, a counting clock and
  the same random numbers. 558 searches against HEAD, 0 different; 558
  against the copy the games were played on, 0 different, so HEAD (Closed
  corners in, off) plays as that copy did.
- In real time with Medium's own settings (probe3.mjs, the same positions,
  all 112 on 19 x 19). The standard game: no cut in 66 positions, every
  turn scored, depth 3.4. 10 x 10 with every law: no cut in 92; the first
  look finishes (972 turns, median) and the search stays one turn deep in
  86, as before; in 6 the listing alone takes the 1.2 s, with the limit
  or without. 19 x 19: cut in 103 of 112 (in the other 9 the listing took
  the time), 64 turns scored (median) against 256 without the limit,
  0.82 s a turn against 1.33 s.
- npm run test:engine, the build, e2e-ai-worker, e2e-ai-split,
  e2e-split-three, e2e-check-alert.

Not measured:

- Boards in between. The limit applies wherever Medium's first look can't
  finish in its time, whatever the board. On this machine 10 x 10 with
  every law finishes; on a phone a quarter as fast it may not, and Medium
  would then score fewer turns there than before. Only 19 x 19 full
  stretch was played.
- Slow devices on 19 x 19: where the listing alone takes the level's time
  the deadline ends the scoring at the first time check (32 turns), with
  the limit or without, so nothing changes there.
- Closed corners on: it isn't part of the study's "every law".
