# 01 Game flow: setup, turn lifecycle, undo, AI scheduling, log, "Why not?"

Sources (paths under `/home/user/el-cabeza-project`): `F` = `chassis/ElCabeza3D.jsx`, `W` = `engine/why-not.js`, `WW` = `chassis/why-not.js` (its words), `R` = `engine/replay.js`, `P` = `engine/placement.js`.
Assigned range was F:1-5800. The turn-lifecycle core lies later (F:8753-9709, 9980-11020, 11692-12440, 12690-12860); it is covered here too.
Everything was established by **reading**; nothing was executed. Items tagged [BUG?] are inferred defects not reproduced.
Tags: [ESSENTIAL] [VISUAL] [NARRATIVE - drop] [BAGGAGE - drop] [BUG?] [PERF COST] [OPPORTUNITY].
Rules maths, shapes, constants and AI internals are out of scope here (lead already has them).

---

## 1. State model [ESSENTIAL] (F:1067-1480)

| State | Meaning |
|---|---|
| `pieces` | current board, including moves of the unfinished turn |
| `currentPlayer` | `"dark"` / `"light"` |
| `status` | `"playing"`; `"finished"` (real win); `"ended"` (manual End game) |
| `winner`, `winReason` | side or null; text |
| `selectedId`, `hoveredId`, `hoverShadow` | hoverShadow = direction key of hovered marker |
| `stepsUsed` | **points spent**, not number of moves |
| `turnSnapshot` | board at start of turn; null until the first move commits |
| `pendingSteps` | `[{pieceId, label, dir, shoved?: ids, from?, teleports?, shovedFrom?}]` this turn |
| `pendingNotation` | flat list of dirs this turn |
| `movedPieceIds` | distinct pieces moved this turn |
| `turnTrail` (ref) | per move, state *before* it: `{board, used, moved, steps, notation, selected}` |
| `turnHistory` | finished turns, see below |
| `log` | `[{player, notation, mark}]`, one per finished turn |
| `aiPlayer`, `aiDifficulty` | null / side; `easy` `medium` `hard` |
| `humanStartSide` | side that opens the next game (also vs AI) |
| `gameArmed` | false = setup ("awaitingBegin"); true after Begin |
| `busy`, `aiThinking`, `checkHold`, `replay`, `online` | transient |
| AI memory (refs) | Cabeza streak; per-piece consecutive-turn streaks; last 3 place snapshots |

`turnHistory` entry: `{pieces (before the turn), currentPlayer, log (before), status, winner, winReason, pieceId, dirs, steps, crushedPiece, trail}`.

[OPPORTUNITY] Replace with one pure reducer/state machine: `setup -> playing(idle | midTurn | animating | thinking | held) -> finished | ended`, history = initial position + list of turns; derive everything else. The old code mirrors laws/board/holes into engine module globals and must keep React copies in sync; pass an explicit `GameConfig` instead.

### 1.1 Persistence [ESSENTIAL]
All reads/writes wrapped in try/catch; failure is silent.

| localStorage key | Value | Default |
|---|---|---|
| `el-cabeza:opponent` | `{aiPlayer, aiDifficulty, humanStartSide}`, saved on each change | null / medium / dark |
| `el-cabeza:show-points` | points counter | on |
| `el-cabeza:piece-guide` | piece guide card | on |
| `el-cabeza:why-not` | "Why Not?" notes | on (user: "'Why Not?' Should always be turned on by default") |
| `el-cabeza:check-alert` | check alert | on |
| `el-cabeza:end-turn-coached` | set once any game finishes/ends | off |
| `el-cabeza:hold-to-end-learned` | set after the first completed hold | off |
| `el-cabeza:sound-levels` / `sound-master` | `{channel: 0..1}` / master | - |
| `el-cabeza:game:<place>` | unfinished game of a world, see 06 s3 | - |
| `el-cabeza:last-game` | `{v:1, code, winner, why: "crush"\|"goal", you: "win"\|"lose"\|null, turns, at}` | - |

Last game (chassis/last-game.js): written only on a real win/loss, never on End game, New Game mid-play or replay; kept until the next finished game.
Drop: `sound-channels` (legacy), `tour-hush-undone`, sessionStorage `menu-lab`, `arrow-lab` [BAGGAGE - drop].

---

## 2. Phases

### 2.1 Setup (awaiting Begin) [ESSENTIAL] (F:4415-5150)
- **Every** game, two-player included, waits for an explicit "Begin Game".
- Board fully rendered; pieces cannot be selected or moved. Opponent, difficulty, starting side, rules, board, set-out are editable.
- The side that moves first sits nearest the viewer: camera theta goal = `pi` for dark, `0` for light.
- Camera pitch 0.86 rad, default radius 17. Setup fit: board placed between title and dock with 28 px padding, at most 84% of width, by 24-step bisection; recomputed at 950 ms and on resize unless the player has moved the camera.
- **Who starts**: tapping the status pill (title "Tap to switch which side moves first") flips `currentPlayer` and `humanStartSide` together, sets theta goal so the board turns (damped, not snapped), plays the select sound. Works vs AI too: the AI may open.
- Clicking "Human" while vs AI switches to two-player. Clicking it again while already two-player flips `humanStartSide` only. [BUG?] `currentPlayer` and the camera are not updated, so pill and preference disagree until reset. New version: one function for both.
- Choosing an opponent: leaves any online game, sets `aiPlayer`, returns to setup. After an AI side is chosen a confirmation overlay shows for 1300 ms, then the view offers Back and difficulty Easy / Medium / Hard.
- Opponent, difficulty and start side persist across New Game and reload.

### 2.2 Begin [ESSENTIAL] (F:4415)
Order: (host sends begin if online) -> begin fade-in and power-on sound -> armed = true -> capture view baselines -> **Top-Down view** toward the opener. The game opens top-down.
[VISUAL] Dock piece returns, at 200 ms moves to its corner; title fades and relocates to top right after 2000 ms.

View baselines (F:11225-11262, 11331), captured once at Begin so later resizes don't change what the buttons reset to:
| View | theta | phi | radius |
|---|---|---|---|
| Player view | mover's side near (pi / 0) | 0.86 | fit fraction 1.1 (fallback 12.5), x1.4 on fine pointers, x1 on coarse, clamped to zoom 9..max |
| Top-Down | mover's side near | 0.012 | whole board fit; 0.94 fraction on phone layout |
[OPPORTUNITY] Re-fit on orientation change; the pinned baseline is wrong after a phone rotates.

### 2.3 Status text [ESSENTIAL] (F:12836), first match wins
| Condition | Copy |
|---|---|
| won/lost against AI/online | `You win · {why}` / `You lose · {why}` |
| won, two-player or replay | `{side} wins · {why}` |
| ended manually | `Game ended` |
| AI turn | `{side} (AI) thinking…` |
| online, peer dropped / peer's turn | `The other player is reconnecting…` / `{side} (online) to move…` |
| own piece active | `{piece} · {n} roll(s) left` (Cabeza: `step(s) left`) |
| otherwise | `{side} to move` |

### 2.4 Win [ESSENTIAL] (F:8865 ff.)
- **Crush**: a move that crushes a Cabeza removes it. Game ends only when that owner has **no Cabeza left**; otherwise capture sound and play continues. Reason `Cabeza crushed`, log mark `×`.
- **Goal**: a Cabeza landing in its far row (dark: last row; light: row 0), including by teleport landing. Reason `Cabeza reached the far edge`, log mark `✦`. Crush is checked before goal.
- "You win / You lose" is used only when there is a "you" (AI, online). user: "Since I won ... it should say you win".
- On win: freeze points display, capture sound if crush, win sound, power-off sound, music fade 3 s, status finished, placard opens.
- **Placard**: 28 px side dot; uppercase title `YOU WIN` / `{SIDE} WINS`; reason; foe note (`Against the {level} AI` / `To the {level} AI`); buttons "Move Log" (closes placard, opens log) and "New Game"; "keep these rules" option. Escape or backdrop dismisses; any later tap on the board reopens it.

### 2.5 End game (manual) [ESSENTIAL] (F:12807)
- Label "End game". Ignored while busy/animating or not playing. Power-off sound, 2 s fade, selection cleared, points frozen, status `ended`, no placard. Board and log stay visible.
- [BUG?] Ending mid-turn leaves the already-made moves on the board but absent from log and history, so a replay ends at an earlier position. New version: log the partial turn or roll it back.

### 2.6 New Game [ESSENTIAL] (F:12339)
- After a **finished** game played with non-standard settings: dialog `NEW GAME`, a line listing them (`LABEL: a, b  ·  …`), buttons:
  - "Retain Current Game Settings": reset with the same rules and begin at once (next frame).
  - "Reconfigure Game Settings": reset to standard, then open the rule chooser **prepopulated** with the old settings.
- Otherwise: reset keeping the custom setup (openings are re-derived, so a random one may differ).
- Full reset to standard: all optional laws off (the engine's shove-on-rolls and shove-own default true, the settings screen's false: see the trap in 03 s12; the rewrite needs one default, the screen's), holes/missing squares cleared, 10x10, standard pieces.
- Reset tears down any running animation, clears streaks, places, history and log; camera returns to setup with damping 6 for 1000 ms.
- Title reads "El Cabeza" when fully standard, else "Cabeza Nova". (That is a mode name, not story; keep or rename by owner's choice.)

### 2.7 Changing rules or world mid-game
- Rules: dialog "Change the rules?" / "This game ends, and you choose El Cabeza or Cabeza Nova for a new one." / buttons "Change rules", "Keep playing". [ESSENTIAL]
- **World/theme: the game carries across** (F:11697): board, turn in progress, history, log, points, status and camera `{theta, phi, radius, target}` are preserved; the switch waits until no move is animating. A carried finished game does not reopen its placard. [ESSENTIAL] In the new version the game store must live outside the scene so this is automatic.
- Story gates (`rulesOpen/storyOver`, `realityGate`, `firstLook`, `singularityVisited`) [NARRATIVE - drop]: everything is available from the start.

---

## 3. A turn

### 3.1 Budget [ESSENTIAL]
- 2 points; 3 with Three Actions; one fewer on the game's first turn under Punto.
- Roll / Cabeza step 1; slide 2; any Opa move 2; half-turn pivot 2; quarter pivot 1; each push +1 (as the push law defines).
- "Opening turn" = history length 0 while playing. When evaluating the **other** side's threats, always use a full turn budget.

### 3.2 Selection [ESSENTIAL] (F:10955-11020)
A click = pointer moved at most 10 px. Orbiting starts beyond that.

| Tap on | Turn not begun | Mid-turn |
|---|---|---|
| own piece, not selected | select, select sound; if it has no move, "Why not?" note `boxed` | Split Movement: pass the rest of the turn to it if allowed (3.8); otherwise nothing |
| the selected / just-moved piece | deselect, deselect sound | shows the hold hint (3.7), keeps selection |
| enemy piece or empty square | deselect | piece remains the turn's piece, but its markers and card hide until it is tapped again, a move is made, or the turn changes |
| a legal marker | move | move |
| missing square with a piece selected | blocked sound, selection kept | same |
| closed-corner diagonal of own Cabeza | blocked sound + note, selection kept | same |

- Mouse hover on an own piece previews its markers while no turn is in progress. Selection beats hover.
- After the game, any board tap reopens the placard.

### 3.3 Markers [VISUAL] / conditions [ESSENTIAL]
- Shown only when: playing, not animating, your own turn, own piece, not replaying, not put away, points remain. They are recomputed for the **remaining** points.
- Rolls, steps, pivots and Cabeza moves get markers. **Slides do not**: they are made by dragging. Exception: slides into a hole when more than 2 holes give a distinct exit.
- Ghost footprint scale 0.94; opacity 0.5 idle, 0.95 hovered; crush 0.8 / 1; fade 130 ms.
- Pivot marker: curved arrow; tube radius 0.1 square, hit radius 0.42 square, height `z*0.87+0.14`, 24 segments, end pad 0.2 rad, cone head, breathing `0.88 + 0.12*sin(now/260)`.

### 3.4 Pointer gestures [ESSENTIAL]
| Gesture | Effect |
|---|---|
| Drag a **selected** piece | slide. Nearest of 8 directions with dot > 0.5; legal directions get a 0.03 tie bonus; arrow lights; commits on release; X on a refused one |
| Swipe across a pivoting piece's arm | pivot, when `abs(sin) > 0.55`; works on an unselected own piece too |
| Drag the moved piece back toward its turn-start square | undo whole turn (dot > 0.55, > 10 px), unless it lines up with a legal slide, which wins |
| One-finger / left drag elsewhere | orbit: theta 0.0046/px, phi 0.0038/px, phi clamp 0.012..1.25 |
| Two fingers; right- or alt-drag | pan / zoom; pan |
| Wheel | `exp(dy*0.0009)`, outward x1.8; ctrl-wheel 0.01; zoom range 9..55 |
| Two-finger double tap | fullscreen (each < 300 ms, < 12 px, gap < 400 ms) |
| Two-finger swipe down / up | Top-Down / Player view |
Camera damping 9. [OPPORTUNITY] Nothing on screen tells a new player slides are drags; add slide markers or a hint.

### 3.5 Making a move [ESSENTIAL] (F:9381)
1. Guards: piece exists, nothing animating, not busy, its owner is to move, foe pieces only by AI/online/replay plan, move is legal for the remaining points.
2. Busy; markers removed; for a non-terminal move with points left, precompute landing and follow-up moves for queued input.
3. Animate. **State commits only after the animation lands.**
4. Commit (3.6).

Animation:
| Item | Value |
|---|---|
| Roll, slide, step | 500 ms |
| Easing | `t<.5 ? 2t^2 : 1-(-2t+2)^2/2` |
| Residual slide during a roll | `smoothstep(t)^2`; must have zero velocity at t=1 or a visible snap appears |
| Pushed pieces | glide simultaneously with the mover |
| Pivot | rotation about the planted cube; half turn 1.6x duration |
| Cabeza, slides | flat glide |

**Queued input while animating** (F:10905): one slot. Tapping a projected next footprint queues that move; tapping the landing square (at least 500 ms after the marker tap) queues the hold hint; holding it queues "end turn". Drained on commit; starting a turn's first move clears it. [ESSENTIAL: keeps fast play fluid.]

### 3.6 Commit order [ESSENTIAL] (F:8865)
1. Apply mover, pushes, crush.
2. No Cabeza left for a side -> win (crush).
3. Mover is a Cabeza in its goal row -> win (goal).
4. Landing sound.
5. **Free detour** (human turns only; not replay; not when something was crushed or pushed): if the board now equals any earlier board of this turn, the turn rewinds to that point: points refunded, trail cut, counter flashes. If that is the turn's start, the turn is entirely open again with the piece still selected.
6. Otherwise append to trail and steps.
7. Teleporting always ends the turn.
8. Continue if any legal continuation exists with the remaining points; otherwise the turn **ends by itself**.

Step 5 compares every piece's position, dimensions and cubes, not merely the mover's. AI turns never get refunds.

If the turn auto-ends with points left, a note shows for 3600 ms: `{n} action(s) unused: {why}` where why is one of `an Opa moves only once per turn`, `only two|three pieces can move per turn`, `no move fits the actions left`. Pressing it opens the "Your turn" rules card; pressing elsewhere dismisses it.

### 3.7 Ending a turn early [ESSENTIAL]
There is no routine confirmation: spending the budget ends the turn. To stop with points left:

**Hold to end.** user: "Hold to End should be a default, always-on mechanic."
- Press and hold the piece that moved (or its landing square while animating) 650 ms; the first time ever 1500 ms with a larger ring.
- Cancelled by movement > 10 px, a second finger, or release. `vibrate(12)` on completion.
- Ring radius 40 mouse / 50 touch, +14 first time; stroke 5 / 7; fades in 140 ms after a 90 ms delay (so quick taps never show it); fill linear over the hold time. First-time extra ring breathes at 1000 ms.
- Words: `Keep holding to end your turn`; first time also `When the ring closes, your turn ends. Let go to keep playing.` Below the ring for mouse; above it for touch when room (user: "This message should be moved to where it's not underneath your finger").
- A plain tap on the moved piece shows for 4000 ms: `A tap keeps your turn going ({n} action(s) left). <b>Hold</b> the piece to end it.`

**"End turn" button.** Floating beside "Undo move" (bottom 50/60 px), shown while the points counter is on and hold hasn't been learned; also in dock / phone bar.
- Before any game has been completed, pressing it with points left asks: `You still have {n} action(s) left.` / `Are you sure you don't want to use it/them?` / "Keep playing", "End turn".
- It settles against the **last moved** piece, not the selected one.
- [OPPORTUNITY] Always show the button; a hidden gesture should not be the only visible route. It is also the accessible route.

**Net-zero void** (`settleTurn`, F:8816): one piece at most moved, nothing pushed, and it stands exactly as at turn start -> the turn does not pass, is not logged, selection clears. Mostly superseded by 3.6 step 5.
[BUG?] A crush isn't tested here: with several Cabezas a side, a piece that crushes one and ends the turn back home would have its turn voided though the victim is gone. Add "nothing crushed".
[BUG?] The rule also catches a computer turn that nets to zero: the turn doesn't pass and it searches the same position again.

**No legal move at all**: no pass rule exists. [BUG?] An AI answer of null returns silently, and a human with no moves cannot end the turn: the game stalls. New version: hand the turn over quietly and log it (20 s4.1, s6). The owner has ruled "This can't happen, period.": it is a guard, not a player-facing rule, and is not to be raised again.

### 3.8 Split Movement [ESSENTIAL] (F:11744)
- Off: after the first move only that piece can continue.
- On: mid-turn tap on another own piece hands it the rest of the points if: it is own; points remain; it has already moved this turn **or** fewer than the maximum pieces have moved (2, or 3 with Split Three); and it has a legal move for the points left.
- May return to an already moved piece. The turn stays open while any allowed piece could still move, even if the last one cannot.

### 3.9 End of turn
Append history, clear turn state, flip player, append log entry, send online. Next side's turn starts.

---

## 4. Check alert and turn hold [ESSENTIAL] (F:3595-3610, 5150 ff., 9108)
- Only when there is a "you" (AI/online) and the setting is on. On your turn, find every enemy piece able to crush your Cabeza with a full turn from here; updated as you move.
- Card: top centre, max 460 px, left border 4 px `#e5392d`, label `Check`.
  - One: `The <b>{a}</b> can tumble onto|slide onto|crush your Cabeza on the computer's next turn.` Two: `The a and the b…`. More: `Its pieces can crush {yours} on the computer's next turn.`
  - Advice: `Move your Cabeza to a green square, or block its way.` / `No square your Cabeza can reach this turn is safe: block its way if you can.` / `Your Cabeza can't move again this turn: block its way if you can.`
  - `Show me ▸` plays the crush line with a ghost; the camera moves, then returns. "Alert" switch turns the feature off.
- Board: arc/ghost of each threat; each square your Cabeza can still reach marked green (safe) or red.
- Dismiss: tap outside (< 10 px, < 800 ms) or swipe (> 70 px, or > 24 px above 0.5 px/ms; 200 ms exit). Remembered per turn + set of threats, so a new threat shows it again. Chip `Check · Show again` recalls it.
- **Hold**: when a turn would *auto-end* with your Cabeza in reach, it is not handed over. `Your turn waits: take it back and move another way, or end it as it is.` Buttons "Take it back" (`#e5392d`), "End turn". Not dismissible. An explicit End turn/hold bypasses it. Turning the alert off while held ends the turn.
- [PERF COST] Threats, crush lines and escapes are three full searches inside a render memo on the main thread. Move to the worker, cache by position.

---

## 5. Undo [ESSENTIAL] (F:11933-12200)

| Control | Scope | Notes |
|---|---|---|
| **Undo move** (Ctrl/Cmd+Z, floating button, dock) | last move only | mid-turn: animated in reverse, points refunded, counter flashes, earlier piece reselected. With one move made it equals undoing the turn. Between turns: takes back (AI reply first, then) your previous turn, left **open just short of its last move** if it had 2+ moves; else the whole turn |
| **Undo turn** | whole finished turn | vs AI walks back past AI turns to your latest one, so one press lands on your decision. Works after a win or End game: restores log, status, winner, hides placard, revives music |
| **Drag back** (3.4) | whole turn in progress | |

- Unlimited depth to the start of the game. No redo. [OPPORTUNITY] add redo.
- Disabled: during replay, while animating, on the opponent's turn, before Begin.
- **Online**: you may still take back moves of your own unfinished turn (Undo move, drag back); a finished turn is gone down the line and can't be (F:5545).
- The "Undo turn" button is only for finished turns: it is hidden mid-turn (F:14925). Mid-turn the whole turn comes back by dragging the piece back, or by repeating Undo move.
- Undo move is not offered after a win, only Undo turn. Win entries carry no trail, so the winning turn is always taken back whole. [OPPORTUNITY] store the trail.
- Reversal order: steps in reverse; crushed piece restored first, then 60 ms before reversing; teleports jump back (360 ms wait); pushed pieces put back (80 ms). Ctrl+Z ignored in text inputs and with Alt/Shift.
- Undo cancels a held turn and any queued input.
- [BUG?] AI streaks and recent places aren't rewound, so the AI may choose differently after undo.
- [BUG?] If the AI opened and you haven't played, Undo turn takes back only the AI's opening and it immediately plays again.
- [BUG?] After End game mid-turn, undo starts from a board containing unlogged moves.
All three vanish with immutable snapshots (position + AI memory) per move.

---

## 6. AI scheduling [ESSENTIAL] (F:9446-9688)
- Runs when: playing, armed, AI side to move, not animating/busy, no replay, no tutorial card open.
- Search starts **immediately**; the first move begins no sooner than **500 ms** after the turn began. user: "AI is spending too much time thinking on turn". Later moves of the same turn start 500 ms after the previous landed.
- Job identity = AI side + difficulty + log length + position. Re-renders reuse a running search; changing difficulty mid-think restarts it.
- Input: position, side, difficulty settings + `openingTurn`, Cabeza streak, turns played, per-piece streaks, last 3 place snapshots per piece. After choosing: Cabeza streak +1 if any step moves a Cabeza else 0; piece streaks kept only for pieces that moved.
- Worker request `{requestId, ..., board, laws, blackHoles, missingSquares}`; response `{requestId, turn | error}`. Worker missing or failing -> same search on the main thread.
- Result: `steps [{pieceId, dir}]` or `pieceId + dirs`. Played through the normal move path; a step on another piece reselects it first. If the plan is done and the turn is still open, it is settled.
- AI turns: no refund, no check hold, no unused-points note.
- Levels: Easy depth 3 / 450 ms; Medium depth 8 / 1200 ms (+800 ms verification); Hard up to about 4.3 s.
- [PERF COST] `JSON.stringify(pieces)` per effect run. [PERF COST] Superseded searches aren't cancelled; the next waits behind them. Use an abort flag or terminate/respawn the worker.
- [BAGGAGE - drop] Worker built from a Blob of inline script text; use a module worker.

---

## 7. Move log [ESSENTIAL]
- One entry per turn. Consecutive moves by one piece: `Label: k1.k2`; groups joined by two spaces, middle dot, two spaces. Mark `×` or `✦` for a win.
- Keys: `N S E W NE NW SE SW`; `slide-N` etc.; `pivot-cw`, `pivot-ccw`, with `2` for a half turn. Labels are the piece labels (`C`, `T`, `O`, `F`, `Ch`, ...).
- Shown as rows `{n, opener's move, other's move}`; **the side that opened is the first column**.
- Popup: 26 px rows, 5 visible, expanding to 15 on scrolling to the bottom.
- "Copy": plain text, then clipboard fallback `execCommand`; failure text reverts after 2500 ms:
```
Result: you win, as Dark — Cabeza crushed, against the medium AI
                                   (or "you lose, as X" / "X wins" / "Game ended manually, no winner")
1. Dark: C: N.N | Light: F: E
2. Dark: T: S | Light: —

Replay code (paste the whole log into Watch a replay): ECR1.xxxx
```
Avoid user-visible internal keys such as `slide-N` in a redesign, but keep reading them.

### 7.1 Replay code (R)
- `ECR1.` + base64url of JSON `{v:1, b:[rows,cols], l:[laws on], s:0?, o:0?, h: holes, m: missing, p:[[id,type,owner,row,col,w,h,z,vox?]], f:"d"|"l", t:["3N.3E", …], r?}`; `s`/`o` = 0 when push-on-rolls / push-own are off; turn steps are piece index + key.
- Parsing tolerates surrounding log text and line wrapping; old text-only logs are parsed best effort. Every move is validated through the rules before playback.
- [ESSENTIAL] Keep `ECR1` readable so saved games survive; `l` must include `closedCorners` (section 10).

### 7.2 Playback (F:12690)
- Speeds 0.5, 0.75, 1, 1.5, 2, 4. Between turns 650 ms, piece pick 380 ms, between moves 320 ms (all / speed); 450 ms initial pause. Animations scale too.
- Controls: play/pause, forward a turn, back a turn, speed, stop ("Stop the replay here"; finishes the current turn, "Stopping after this turn"). At the end: "Play on" (title "Hand the board back, to play on from here"), or "Close" if the game was over.

---

## 8. "Why not?" [ESSENTIAL] (W, WW, F:1740, 13670-13730)
Shown when a move is refused: releasing a refused drag; selecting a piece with no move; tapping a closed corner. Requires setting on, playing, your turn, no replay/tutorial. Never shown for impossible *rolls*, which simply have no marker [OPPORTUNITY: tap an unmarked neighbour to learn why].

Presentation [VISUAL]: X at the centre of the offending cells, scale 0.8, height `top*0.87 + 0.08`; bubble `min(270px, 100vw-32px)`, tag "WHY NOT", title 15 px/600, body 12.5 px, pointer line 2.5 px, 160 ms fade/scale from 0.96; gap 46 px mouse / 52 px touch. Side preference: mouse right, left, above, below; touch above, left, right, below; avoid covering the selected piece. Blocked sound. Dismissed by press elsewhere, Escape, or a board/selection change.

Interface: `whyNotSlide`, `whyNoMove`, `whyNotCorner` -> `{code, kind: slide|roll|step|move, dir, cells, top, ...}`; copy is separate from logic (keep that split).

Check order for a slide: edge -> missing square -> hole -> diagonal push -> own piece -> mass (single, then line) -> room behind -> final overlap. The first failure is reported.

| Code | Title | Body |
|---|---|---|
| cost | Not enough actions | `A slide costs {n} actions.` / `An Opa move costs…` / `This move costs…` / `Its cheapest move costs…` / `Sliding here pushes {x}: {n} actions (slide {a}, push {b}).` (roll likewise) + `You have none/1/{n} left.` + on a short first turn `The game's first turn has one action fewer.` |
| heavy | Can't push {x} | `It has {n} cubes, as many as your {piece}.` / `…more than your {piece}'s {m}.` / `Together they have…` / `With the pieces behind it, that's…` + `A piece can only push pieces with fewer cubes[, all together].` |
| own | {who} is in the way | `In this game a push moves only the other side's pieces.` |
| inTheWay | {who} is in the way | `A Cabeza only steps onto open squares.` / `In this game only a slide pushes, never a roll.` / `Pieces can't be pushed in this game.` |
| noCrushBySlide | A slide can't crush | `To crush {who}, roll a cube down onto it.` |
| diagonalPush | No pushing on a diagonal | `Pieces are only pushed straight along a row or a column.` |
| closedCorner | Closed corner | `{who} touch at their corners, and in this game a Cabeza can't step between them.` / single piece: `{who} closes the corner, and in this game a Cabeza can't step through it.` |
| noRoom | Can't push {x} | `It's at the edge of the board, with nowhere to go.` / `The square behind it is missing.` / `Only a piece standing on a single square can be pushed into a singularity.` / `Its way out of the singularity is blocked.` / `{who} is behind it, and lines of pieces aren't pushed in this game.` / `{who} is in its way.` / `It has no room to get out of the way.` |
| edge | The edge of the board | `Your {piece} can't roll|slide off the board.` (+ `Only a part held up in the air may go past the edge.`) |
| missing | No square there | `That square is missing from this board.` |
| holeTooBig | Too big for the singularity | `Only a piece standing on a single square can drop into a singularity.` |
| holeExit | The way out is blocked | `Your {piece} would come out of the singularity onto a square it can't take.` |
| boxed | No move for your {piece} | `Every way it could go is blocked: {causes}.` |
| blocked (default) | That way is blocked | `Your {piece} can't go that way.` |

Strictness: the pusher needs strictly **more** cubes than everything pushed. A refused push released toward the start square takes the turn back and is titled "Move taken back".

---

## 9. Setting pieces out before the game [ESSENTIAL] (F:4450-5068, 13940-14084; P)
Start is Standard or placed manually. user: "a toggle(?) / way to manually place pieces before the start of a match ... it will automatically preserve rotational symmetry".
- One side arranges (you vs AI; otherwise the first mover); the other side is always its **180-degree mirror**, for two players as well.
- Zone: back 3 rows, or with the "half" switch up to the middle (`floor(rows/2)`; an odd middle row belongs to nobody). An army that doesn't fit opens in half mode. Nothing may stand on missing squares or holes, on either side of the mirror.
- Drag, or tap a piece then a dot. A piece landed on moves into the squares just vacated if it fits inside them (a swap), else it goes to the **bench** beside the board. Tap the chosen piece again to turn it to its next pose.
- Snap: drag within 1.6 squares, tap within 0.75; lifted 0.3; camera phi 0.42.
- Keys: arrows, Enter, R (turn), Escape. Buttons: "Undo" (80 deep), "Put it back", "Turn", "Standard", "Same as last time", half switch, "Back", "Begin".
- "Begin" is refused, with offenders ringed red, if: a piece is on the bench; a Cabeza could be crushed on the first move; a Cabeza could walk to the far row on the first move.
- Copy: `Drag a piece where you want it` / `Or tap it, then a dot. Whatever it lands on waits on the bench until you place it. {who} mirrors every move.`; `Your {piece}: where to?`; `Your {a} and {b} swapped places`; `Your {piece} is still on the bench`; `A Cabeza could be crushed on the first move` / `Ringed in red: the Cabeza and what can reach it. Move one of them, then Begin.`; `A Cabeza could reach the far row on the first move`.
- Banner: top centre, max 640 px, left border 4 px (danger `#e5392d`, warning `#e8862a`, else accent). Below 600 px the buttons move to a bottom bar.
- The layout is saved on Begin and offered as "Same as last time" when it fits the board and army.

---

## 10. Closed corners: the diagonal toggle [ESSENTIAL]
user: "I also want to have a rule implementation that will toggle whether the Cabeza can move diagonally between pieces that meet at the corner."
**This already exists on the current branch** as law `closedCorners` (commit 2e331ab; engine/rules.js:685, rules-selections.js:99). Port it; do not design a second one.
- Label "Closed corners"; description `A Cabeza can't step diagonally between two pieces that touch at their corners. Off, it can slip between them.` Default **off**.
- On: a Cabeza's diagonal step is illegal when **both** squares orthogonally adjacent to start and target are occupied at the Cabeza's level, by pieces of any owner (or one piece covering both). One occupied square does not block. A span overhead (Arco) does not count; the board edge, missing squares and singularities close nothing. A diagonal step into a singularity is refused too.
- Tapping such a diagonal gives the blocked sound and the `closedCorner` note (F:10943).
- Must be respected by move generation, check threats, escapes, AI, set-out safety, replay and online. Required tests: both occupied (own+own, own+enemy, one piece covering both), one occupied, overhead span, step into a hole, corner beside the edge/hole/missing square, off.

---

## 11. Online play (F:4172-4379) [ESSENTIAL if kept]
- Relay with 6-letter codes, host and guest. Host's settings and position define the game; host plays the opening side. Turns sent as numbered piece-tagged steps and played through the same path as AI plans, starting 150 ms after arrival.
- No undo of a finished turn (your own unfinished one can be undone, section 5). Peer leaving ends the game as End game does. Reload resumes via sessionStorage.
- Copy at F:799-917 ("Host a game", "Join with a code", "Game code", "Copy a link", "Waiting for the other player…").

---

## 12. Other UI in the range
- **Points counter** [ESSENTIAL]: 14 px dots, gap 10, bottom 22 px, `{side} · Actions`; lit in the mover's piece colour, spent = dark bead; lit ones breathe a beat apart (off for reduced motion); 0.6 s flash on refund; freezes when the game ends.
- **Corner dock piece** [VISUAL][PERF COST]: slowly spinning piece whose colour shows whose turn it is (0.15/0.22/0.08 rad/s; fov 32; camera 0,0.55,3.4); opens the menu on hover/hold 500 ms or tap. Uses a **second WebGL renderer** running constantly. Draw it with the main renderer (scissor viewport), or as a static/CSS mark.
- **Menu** [BAGGAGE - drop]: the ring menu drives a hidden, still-mounted older panel by pressing its DOM buttons. Use one menu over real actions.
- **Focus / idle** [VISUAL]: F toggles focus mode (only where the world sets `focusMode`: the den alone; elsewhere F does nothing. [OPPORTUNITY] every world), Escape leaves; controls fade after 4 s idle; H or four fingers hides them; wake lock released after 10 min idle; first tap may request fullscreen; context menu suppressed; audio muted in hidden tabs.
- **Edge fit** [VISUAL] (F:11366): when a piece hangs past the board edge off screen, the camera glides out over 900 ms just enough and later returns. A deliberate manual change (more than 10% distance, 0.17 rad heading, 0.1 rad pitch or 0.5 square pan) wins until no piece overhangs.
- **Sound** [ESSENTIAL]: per-channel sliders, not toggles, plus master.
- **First-game tutorial** (F:3833-5850): goal, crushing, blocking, turn, board, pieces, then the opponent's first move with a camera glide (1800 ms, lead 2000 ms, 900 ms per move), then the menu. Marks: yours yellow, foe red, goal green; pulse `0.55+0.45*(0.5+0.5*sin(now/230))`, still for reduced motion. Keep an optional, short lesson; drop its story, shop and lock steps [NARRATIVE - drop].
- **Context loss** [ESSENTIAL]: a card tells the player when the GL context is lost. The new version should restore it itself, since state lives outside the scene.
- Story scenes CSS, `dockAside`, check-quiet, `tourHush`, den phone/call styles [NARRATIVE - drop]. `__EC_TEST_*` hooks, menu and arrow labs [BAGGAGE - drop].

---

## 13. Performance costs, most important first
1. One 17,174-line component holds all state: hover, each step, notes and thinking flags re-render everything, with effects that run on **every** render.
2. Second WebGL context for the dock piece, animating permanently.
3. Check alert searches (section 4) on the main thread at each position.
4. AI searches not cancelled when superseded; main-thread fallback can freeze the page for seconds.
5. Piece geometry and materials disposed and rebuilt after **every** move (F:8036): a move replaces the piece object, so its cache misses. Keep one mesh per piece and only set its transform/orientation.
6. Move markers created and destroyed per selection; pool them.
7. `JSON.stringify` signatures of positions and tutorial state in effects/renders.
8. `setInterval` 1000 ms measuring title fit; use ResizeObserver.
9. Continuous rendering while nothing changes; render on demand where a world has no ambient motion.
10. `backdrop-filter: blur(12px)` on many cards over a live canvas, costly on phones.

---

## 14. Acceptance checklist
- [ ] Begin required for every game; either side can open, also vs AI.
- [ ] Out-and-back moves refund points; a pushed or crushed piece prevents that.
- [ ] Turn auto-ends only when no legal continuation exists, including other pieces under Split Movement.
- [ ] Hold (650 / 1500 ms) and End turn button both work; tap never ends a turn.
- [ ] Undo move, undo turn (vs AI lands on your decision), undo after win, drag back.
- [ ] Input queued during animation is honoured.
- [ ] AI's first move at least 500 ms after its turn starts, never search time + 500 ms.
- [ ] No-legal-move position hands the turn over and is logged; nothing hangs.
- [ ] Crushing one of several Cabezas doesn't end the game.
- [ ] World switch mid-turn preserves everything.
- [ ] Closed corners on/off in rules, AI, check alert, replay.
- [ ] Old `ECR1` codes replay.

## 15. Questions for the owner
1. (Settled, do not ask: no legal move. See 3.7.)
2. End game mid-turn: keep the partial turn in the log, or take it back?
3. Keep online play in the first release?
