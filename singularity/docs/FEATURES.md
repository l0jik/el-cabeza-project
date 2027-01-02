# Feature inventory

Every feature found in the old game, plus known problems and chances, one line each. Specs are in `spec/`; "07 s3" means section 3 of the file whose name starts with 07. IDs are permanent: add at the end of a group, never renumber. The Status column says how far each has come:

- **tested** (261): an automated test, or somebody saw it work in the running page;
- built (54): in the code, not watched working;
- partial (29): some of it, the note says what is absent;
- missing (7): not made. All are ideas the old game did not have either (Cat 8);
- dropped (30): left out on purpose: the storyline, hidden or duplicate menus, online play (its relay was never deployed), and old machinery.

Watched in software rendering on one Linux machine only. Nobody has listened to any sound, and no phone, Safari or Firefox was used.

The owner's requested rule, the toggle for the Cabeza slipping diagonally between pieces that meet at a corner, is in **bold**: the rule, and its switch.

| Cat | Meaning | Rows |
|---|---|---|
| 1 | essential gameplay | 111 |
| 2 | essential AI | 16 |
| 3 | world / visual | 80 |
| 4 | UI | 62 |
| 5 | narrative, drop | 9 |
| 6 | technical baggage, drop | 9 |
| 7 | bug or performance problem | 54 |
| 8 | opportunity | 40 |

381 rows: GAME 67, AI 21, CAM 38, UI 59, CUSTOM 39, WORLD 81, AUDIO 32, APP 44.

How this was checked: the old source was searched for state, click and key handlers, gestures, theme hooks, storage keys, URL parameters and pages, and each was matched to a spec by reading. Nothing was run in a browser.

## GAME: Rules, turns, winning, records

| ID | Behaviour | Cat | Spec | Status |
|---|---|---|---|---|
| GAME-001 | Standard game: 10 x 10, five pieces a side (Cabeza, Turrito, Flaco, Chato, Opa), Light a 180-degree turn of Dark | 1 | 07 s1 | **tested**: setup and options unit tests against the original; seen in page |
| GAME-002 | Win by crushing the last enemy Cabeza, or by walking your own Cabeza to the far row | 1 | 07 s6 | **tested**: match unit tests; crush win in browser |
| GAME-003 | Two action points a turn; costs: roll 1, step 1, slide 2, any Opa move 2, push +1 | 1 | 07 s2 | **tested**: rules and match unit tests |
| GAME-004 | Blocks roll over an edge N/E/S/W, swapping height and side | 1 | 07 s3 | **tested**: rules compared with original; browser moves |
| GAME-005 | Cabeza steps one square any of eight ways onto an empty square, and never crushes | 1 | 07 s3 | **tested**: rules and corners unit tests |
| GAME-006 | **Closed corners toggle: on, the Cabeza can't step diagonally between two pieces that meet at the corner; off (default), it can** | 1 | 07 s3; 20 s1 | **tested**: corners.test.ts on and off; browser both ways |
| GAME-007 | Closed corners obeyed everywhere: moves, markers, AI, check alert, safe squares, set-out, replay code, online | 1 | 01 s10 | **tested**: Everywhere listed except online, which is left out |
| GAME-008 | Tapping the closed diagonal keeps the Cabeza chosen, plays the soft "no" and, with Why not on, shows the note | 1 | 20 s1; 04 s2 | **tested**: Note seen in browser; the soft no not heard |
| GAME-009 | Rolling onto a lone enemy Cabeza crushes it | 1 | 07 s3 | **tested**: Unit tests and browser |
| GAME-010 | Pieces occupy cubes, not squares: a piece can shelter under an overhang or in an arch | 1 | 07 s1 | **tested**: Rules compared with the original |
| GAME-011 | Odd-shaped pieces may not sweep through others while rolling | 1 | 07 s3 | **tested**: Rules and why-not unit tests |
| GAME-012 | A piece caught in a narrow arch can't pivot | 1 | 20 s4.1; 07 s3 | **tested**: Rules compared with the original |
| GAME-013 | Orthogonal slide law | 1 | 07 s3; 05 s1.3 | **tested**: Unit tests; drag slides in browser |
| GAME-014 | Diagonal slide law, independent of the orthogonal one, never shoves | 1 | 07 s3; 05 s1.3 | **tested**: Unit tests against the original |
| GAME-015 | Shoving law: heavier movers push lighter pieces | 1 | 07 s4 | **tested**: Unit tests against the original |
| GAME-016 | Shoving choice: slides only, or slides and rolls | 1 | 05 s1.6 | **tested**: Unit tests against the original |
| GAME-017 | Shoving choice: only opponents, or anyone | 1 | 05 s1.6 | **tested**: Unit tests against the original |
| GAME-018 | Shoving choice: pieces behind block, or the whole line is pushed | 1 | 07 s4; 05 s1.6 | **tested**: Unit tests against the original |
| GAME-019 | X on the square while dragging a push that is refused only for being diagonal | 4 | 07 s10; 02 s7.1 | **tested**: Was not there: the X came only on release. Now shown while dragging; seen in the page appearing and going when the finger points elsewhere |
| GAME-020 | Cantilever pivot law: quarter turn on one standing cube | 1 | 07 s3 | **tested**: Unit tests; drag pivots in browser |
| GAME-021 | Pivot at the board's edge: over the board, swing past, stop past | 1 | 07 s3; 05 s1.7 | **tested**: Rules, options and record unit tests |
| GAME-022 | Three actions per turn law | 1 | 05 s1.3 | **tested**: Match and rules unit tests |
| GAME-023 | Split movement over two pieces | 1 | 01 s3.8 | **tested**: Match unit tests |
| GAME-024 | Split movement over three pieces, one action each | 1 | 01 s3.8; 05 s1.4 | **tested**: Match unit tests |
| GAME-025 | Punto: opener has one action fewer on the first turn; never in the standard game | 1 | 20 s4.1 | **tested**: Match and options unit tests |
| GAME-026 | Missing squares, 1-5 mirrored pairs, never cutting the board | 1 | 07 s6; 05 s2.2 | **tested**: Setup and options unit tests |
| GAME-027 | Singularity squares: a one-square piece goes in one and out beside the other; ends the turn | 1 | 07 s5 | **tested**: Unit tests; browser moves test |
| GAME-028 | Two sets of singularities; the player picks which exit | 1 | 07 s5; 05 s2.4 | **tested**: Rules unit tests; picking an exit not tried by hand |
| GAME-029 | Exit from any other singularity (option) | 1 | 07 s5 | **tested**: Rules unit tests |
| GAME-030 | Any piece standing on one square, however tall, can be pushed into a singularity | 1 | 07 s4 | **tested**: Rules unit tests, and every move of random games against the original engine, which has the same rule |
| GAME-031 | One or two Cabezas a side; losing one of two isn't the end | 1 | 07 s6 | **tested**: Match unit tests |
| GAME-032 | Every game waits for Begin; side and first mover chosen in setup | 1 | 01 s2.1; 01 s2.2 | **tested**: Browser tests start from setup every time |
| GAME-033 | Turn stays open while the piece (or another, with split) can still move, then passes by itself | 1 | 01 s3.6; 07 s6 | **tested**: Match unit tests |
| GAME-034 | End the turn early: hold the moved piece, End turn button, or menu | 1 | 01 s3.7 | **tested**: Hold, button and Enter in browser |
| GAME-035 | First-time "you still have actions left" question | 4 | 01 s3.7; 03 s4.4 | **tested**: New; sheets browser test |
| GAME-036 | Going out and coming back refunds the points | 1 | 01 s3.6 | **tested**: Match unit tests |
| GAME-037 | A turn that changes nothing isn't a turn; no passing | 1 | 01 s3.7; 20 s4.1 | **tested**: Match unit tests |
| GAME-038 | No legal move when a side's turn comes: that side loses (the owner's rule; the original passed the turn) | 7 | 20 s6; 01 s3.7 | **tested**: Match, record and search unit tests; result and undo in rough |
| GAME-039 | Net-zero void must also check that nothing was crushed | 7 | 01 s3.7 | **tested**: Match unit test: no refund after a crush |
| GAME-040 | Undo move: one step back, points refunded, mid-turn or into the last turn | 1 | 01 s5 | **tested**: Unit and browser, also mid-air |
| GAME-041 | Undo turn: the whole last turn, past the computer's reply | 1 | 01 s5 | **tested**: Browser turns test |
| GAME-042 | Undo a win or an ended game | 1 | 01 s5 | **tested**: Match unit tests |
| GAME-043 | Drag a piece back to take back the turn in progress | 1 | 01 s5; 02 s7.3 | **tested**: Dragged a moved Flaco back with the mouse, with and without slides allowed: the turn was undone both times |
| GAME-044 | Online, only your own unfinished turn can be undone | 1 | 01 s5; 03 s10.4 | dropped: Online play left out |
| GAME-045 | Redo | 8 | 01 s5 | **tested**: Unit and browser |
| GAME-046 | Undo rewinds the computer's memory too | 7 | 01 s5 | **tested**: Match unit test on habits after going back |
| GAME-047 | Check alert: lists enemy pieces that could crush your Cabeza next turn | 1 | 01 s4; 03 s5.3 | **tested**: Threats unit tests; browser help test |
| GAME-048 | Check alert marks safe squares green and advises | 1 | 03 s5.3 | **tested**: Green squares, crosses and advice seen |
| GAME-049 | Turn is held if your own move leaves the Cabeza in reach | 1 | 03 s5.3 | **tested**: Browser moves test |
| GAME-050 | Show me: plays the attack, with its own camera, then puts the view back | 1 | 03 s5.3; 02 s4.5 | **tested**: New; pieces and camera restored in help test |
| GAME-051 | Check alert online says "the computer" | 7 | 03 s5.3 | dropped: Online play left out |
| GAME-052 | Why not: a refused move gets an X and a one-line reason | 1 | 01 s8; 04 s2 | **tested**: Why-not unit tests; note and X seen |
| GAME-053 | Move log with notation, copy as text | 1 | 01 s7; 03 s13.1 | **tested**: Record unit tests; copy button not pressed |
| GAME-054 | Replay codes `ECR1`, old ones keep playing | 1 | 04 s5.1; 01 s7.1 | **tested**: Codes compared with the original both ways |
| GAME-055 | Replay played through the real rules; malformed codes refused with a plain message | 1 | 04 s5.3 | **tested**: Bad texts refused in unit and browser |
| GAME-056 | Old text logs readable without a code | 1 | 04 s5.4 | **tested**: Record unit tests |
| GAME-057 | Replay player: play, pause, step, speeds 0.5-4, play on from the end | 1 | 04 s5.7; 03 s13.2 | **tested**: Plays and returns in browser; speeds not each tried |
| GAME-058 | Last finished game kept for replay | 1 | 04 s5.8 | **tested**: After a real win the row showed in Watch and opened the replay |
| GAME-059 | End game by hand, no winner | 1 | 01 s2.5 | **tested**: Browser turns test |
| GAME-060 | New Game: same setup again; after a custom win, Retain or Reconfigure | 1 | 01 s2.6; 05 s7.5 | partial: New game keeps rules in setup; no Retain or Reconfigure question |
| GAME-061 | Punto-only game isn't replayed with Punto | 7 | 05 s7.5 | built: Classic options leave Punto off; not checked by replaying |
| GAME-062 | Game carried across a world switch, mid-turn | 1 | 03 s9.5; 01 s2.7 | **tested**: rough: world changed mid-move and mid-turn |
| GAME-063 | Hot-seat, against the computer, online: one kind of game with different players | 1 | 01 s1 | **tested**: Friend and computer, switched mid-game; online left out |
| GAME-064 | Online by six-letter code over a relay | 1 | 04 s8; 03 s10.4 | dropped: Relay never deployed |
| GAME-065 | Relay was never deployed: hide online and cloud saves until it is | 7 | 20 s6 | **tested**: No online or cloud entry anywhere in the interface |
| GAME-066 | Immutable positions and a typed game state instead of refs and effects | 8 | 01 s13; 20 s13 | **tested**: Match and positions; unit tests |
| GAME-067 | Tap any place the piece can get to this turn, more than one step off, and it goes there step by step | 8 | asked for by the owner | **tested**: Unit tests against the rules in 90 random games; browser test, desktop and phone |

## AI: The computer

| ID | Behaviour | Cat | Spec | Status |
|---|---|---|---|---|
| AI-001 | Easy: shallow, quick, forgiving, varied | 2 | 20 s9.1; 07 s8 | **tested**: Same choices as original; matches in docs/AI.md |
| AI-002 | Medium: deeper, checks its choice against every reply | 2 | 20 s9.1; 07 s8 | **tested**: Search unit test against original |
| AI-003 | Hard: deepest, also avoids threats it couldn't answer | 2 | 20 s9.1; 07 s8 | **tested**: Search unit test against original |
| AI-004 | Searches whole turns in a worker, best answer so far when time is up | 2 | 07 s8 | **tested**: Worker replies in browser; time cut not tested |
| AI-005 | Evaluation: route home, danger, mobility, development, wall, room to run | 2 | 07 s9 | **tested**: Scores identical to original in ai-core |
| AI-006 | Sees every law, Closed corners included, in both moves and evaluation | 2 | 07 s9; 07 s8 | **tested**: Random-law comparisons and corners.test.ts |
| AI-007 | Sees walk-homes and falls through singularities coming | 2 | 07 s9; 07 s8 | **tested**: Threats and search unit tests |
| AI-008 | Looks for forced crushes | 2 | 07 s8 | **tested**: Search compared with original |
| AI-009 | Doesn't shuffle the same piece or walk the Cabeza every turn | 2 | 07 s8; 20 s9.2 | **tested**: Streaks fed to both engines, same choice |
| AI-010 | Openings vary (extra chance for six turns) | 2 | 07 s8 | **tested**: Same dice, same choice as original |
| AI-011 | First move no sooner than 500 ms, search starts at once | 2 | 01 s6 | built: 500 ms pause in code, not timed |
| AI-012 | Thinking time capped by level, with grace on big boards | 2 | 20 s9.1 | built: In levels; grace on big boards not timed |
| AI-013 | A change of level or an undo cancels the search | 7 | 01 s6 | **tested**: rough: opponent change and undo while thinking |
| AI-014 | Fallback search on the main thread freezes the page | 7 | 01 s6; 01 s13 | **tested**: No main-thread search; failure offers a retry |
| AI-015 | Threat queries for the interface: who, how, where is safe | 2 | 07 s10 | **tested**: Threats unit tests and alert in page |
| AI-016 | Unfinished search depths never discard a better answer | 2 | 07 s8; 20 s9.2 | built: In search; not tested on its own |
| AI-017 | A computer turn that nets to zero must not repeat for ever | 7 | 01 s3.7 | **tested**: Match unit test: no refund for the computer |
| AI-018 | Big armies weaken the computer; say so in setup | 2 | 05 s1.2; 20 s9.3 | **tested**: Options unit test of the warning; not seen on screen |
| AI-019 | Strength checked by recorded matches between levels | 2 | 20 s9.3; 20 s8.2 | built: Recorded in docs/AI.md; not rerun by me |
| AI-020 | Stronger play with large armies | 8 | 20 s6 | missing: Not measured beyond classic armies |
| AI-021 | Hint or "best move" request | 8 | 07 s10 | missing: No hint command |

## CAM: Camera, input, motion

| ID | Behaviour | Cat | Spec | Status |
|---|---|---|---|---|
| CAM-001 | One right-handed board frame, world attached to the ground, the camera orbiting | 1 | 02 s1; 02 s3 | **tested**: Orbit in browser |
| CAM-002 | The old engine turns the board under fixed lights in some worlds | 7 | 10 s6; 13 s0.2 | built: Lights follow the camera by world setting; not checked |
| CAM-003 | Orbit by dragging empty space, damped | 1 | 02 s3.6 | **tested**: Browser turns test |
| CAM-004 | Pinch zooms on the fingers; two fingers pan | 1 | 02 s3.7 | **tested**: Pinch in help test; two-finger pan not tried |
| CAM-005 | Wheel and trackpad zoom, pan and turn | 1 | 02 s3.8 | **tested**: Wheel zoom tested; trackpad pan and turn not |
| CAM-006 | Wheel zoom anchored at the cursor | 8 | 02 s3.8 | **tested**: The board point under the cursor stayed put to 0.001 units through a wheel zoom |
| CAM-007 | Twist to turn the board; inertia | 8 | 02 s3.7; 02 s3.6 | **tested**: Twist turns the board, now also in help.mjs. A false twist on quick pulls was fixed. Inertia is only the damping tail |
| CAM-008 | Two-finger flick up or down: Player or Top view; two-finger double tap (or double right-click): full screen | 4 | 02 s3.9; 02 s3.8 | **tested**: Flick up and down change the view and fill the screen with the board (swipes test, six screens), in the middle of what one sees, a camera's strip at the top or the side counted in (the plain game on seven screens), two-finger double tap and double right-click ask for full screen (counted with a stand-in). Double right-click … |
| CAM-009 | Player view, Top view, Room view | 1 | 02 s4.1 | **tested**: Player and Top tested; Room view not |
| CAM-010 | Views fitted to the free part of the screen, clear of bars | 1 | 02 s4.2 | **tested**: On a phone, an open fold or a tablet the board fills it, no piece lost, and the whole screen with the controls away (unit: eleven screens, six boards; swipes test); on a desk it keeps some air |
| CAM-011 | Every game opens in Top view, facing the first mover | 1 | 02 s4.3; 01 s2.2 | **tested**: New games open from above; seen |
| CAM-012 | View widens when an arm hangs past the edge | 1 | 02 s4.4 | **tested**: With a Codo's arm past the edge the camera went from 15.58 to 18.47 and back after undo; seen. In the hand it steps back for whatever would be out of sight, a tower at the edge too |
| CAM-013 | Free rooms: wander limits, solid things, walls slid along | 3 | 02 s3.5; 11 s13.1 | built: Not walked through by me |
| CAM-014 | Tap a piece to choose it, tap a marked square to move | 1 | 02 s8; 01 s3.2 | **tested**: Browser turns test |
| CAM-015 | Drag to slide, swipe to pivot | 1 | 02 s7.1; 02 s7.2 | **tested**: Browser moves test |
| CAM-016 | Hold to end the turn, with a ring (long the first time) | 1 | 02 s7.4 | **tested**: Browser turns test, ring seen |
| CAM-017 | One pointer arbiter decides tap, drag, hold, orbit | 1 | 02 s6 | **tested**: rough and help browser tests |
| CAM-018 | Input during a move is queued, not lost | 1 | 02 s8.1 | **tested**: A tap on the next square during a slowed roll was kept and played on landing |
| CAM-019 | Lost pointer-ups leave a ghost finger | 7 | 20 s6 | **tested**: Cancelled touch, then a tap still works |
| CAM-020 | Hover shows the landing (mouse only) | 4 | 02 s5.1 | **tested**: Hovering a piece showed its markers without choosing it; seen |
| CAM-021 | Markers: one per legal move, stronger for a crush, one per hole exit | 1 | 02 s9 | **tested**: Markers checked against rules in help test; exits not counted |
| CAM-022 | Curved arrows for pivots | 1 | 02 s9.1 | **tested**: Back at the owner's wish, thin and faint, on the chosen piece only, with the outlines' switch; tapped, or the arm dragged |
| CAM-023 | Roll animated about the real edge, eased, weight by size | 1 | 02 s10; 02 s10.1 | **tested**: Roll seen mid-air in Show me; weight not judged |
| CAM-024 | Slides and Cabeza steps glide without tipping | 1 | 02 s10 | built: Motion code; not watched closely |
| CAM-025 | Shoved pieces move from contact, not before | 8 | 02 s10.3 | built: Not watched |
| CAM-026 | Falling into and rising out of a singularity shown | 8 | 02 s10.3 | **tested**: Turrito seen shrinking into the hole and standing at the far exit, in Mono |
| CAM-027 | Crushed Cabeza visibly flattened | 8 | 02 s10.3 | built: Not looked at in this round |
| CAM-028 | Interlocked odd shapes are pressed together instead of overlapping on screen | 3 | 02 s11 | built: pressed() in motion.ts; not seen |
| CAM-029 | Undo played backwards, step by step | 1 | 02 s10.5 | **tested**: Each kind of move runs back along its own path at its own pace, turns round if still in the air, no jump (unit, 219 positions; browser undo in den, swiss, luna) |
| CAM-030 | Pieces set by hand: drag from bench, snap, turn, put back | 1 | 02 s7.5; 05 s5.2 | **tested**: Browser setout test |
| CAM-031 | Geometry rebuilt on every move | 7 | 02 s1.1; 02 s15 | built: Pieces kept between moves; not measured |
| CAM-032 | Markers leak GPU memory | 7 | 02 s9 | built: Instanced markers; memory.mjs not run by me |
| CAM-033 | Render only when something changes; one frame loop | 7 | 02 s14; 01 s13 | built: Partly confirmed: 0 frames in 2 s at rest in Mono. Other worlds not measured, so it stays built |
| CAM-034 | Extra WebGL contexts for the dock piece, viewer, swatches | 7 | 02 s15; 03 s7 | built: Pictures drawn without a second WebGL context |
| CAM-035 | Time-based easing everywhere (several fades are per frame) | 7 | 02 s3.5; 16 s6; 13 s1.5 | built: Updates take elapsed time; world code not audited |
| CAM-036 | Reduced motion: shorter moves, no flashes, calm ambience | 4 | 02 s10; 13 s6; 10 s7.2 | **tested**: View jumps at once; calm ambience not checked |
| CAM-037 | Keyboard play: choose and move a piece without a pointer | 8 | 02 s8.2; 03 s17 | **tested**: sheets test: arrows, Enter, end of turn |
| CAM-038 | Screen reader names and announcements | 8 | 03 s17 | partial: Button and dialog names checked; no real screen reader |

## UI: Interface

| ID | Behaviour | Cat | Spec | Status |
|---|---|---|---|---|
| UI-001 | Status line in plain words: whose turn, thinking, you win/lose and why | 1 | 01 s2.3; 03 s4.1 | **tested**: Seen in play and lesson |
| UI-002 | Action points counter in each side's colour, can be hidden | 4 | 03 s4.2 | partial: Dots shown; no switch to hide them |
| UI-003 | Undo move and End turn float near the thumb | 4 | 03 s4.3 | **tested**: In the turn bar on every size |
| UI-004 | End turn button vanishes for some mouse users | 7 | 03 s4.3 | **tested**: Always in the bar; greyed until usable |
| UI-005 | Dock corner piece opens the menu; glows when it is your turn | 4 | 03 s7 | dropped: Replaced by one menu button |
| UI-006 | Radial "Calm Rings" menu with the main actions | 4 | 03 s8; 04 s9.1 | dropped: Replaced by one plain menu |
| UI-007 | More list for rarer actions; every entry has a plain tip | 4 | 03 s8.3; 03 s8.4 | partial: Menu has tips on most, not every, entry |
| UI-008 | Control bar as another layout, for phones, chosen in the menu | 4 | 03 s10 | dropped: One layout that fits every screen |
| UI-009 | Layout choice remembered | 4 | 03 s1; 03 s10 | dropped: No layouts to choose from |
| UI-010 | Undo, moves and world switching stay reachable while the computer thinks | 4 | 03 s4.5 | **tested**: rough: undo and world change while thinking |
| UI-011 | Corner menu: this game's laws, pieces and board, what is not standard marked | 4 | 03 s11; 04 s9.2 | **tested**: Under the name and in rules, This game |
| UI-012 | Corner menu dressed per world | 3 | 03 s11.3 | **tested**: Seen in Swiss and Mono only |
| UI-013 | Rules overlay: Quick, Costs, This game, Moves, Your turn, Piece guide | 4 | 04 s1 | partial: Three tabs; no separate costs or piece guide tab |
| UI-014 | Rules open at the law or piece asked about | 4 | 04 s1.1; 03 s15 | built: openRules takes a topic; not tried |
| UI-015 | Animated move diagrams | 3 | 04 s1.7; 04 s1.9 | **tested**: Rolls tip, slides slide; every kind of move checked in a unit test; pieces drawn as one solid, no lines between cubes; Closed corners shows a Cabeza stopped, with a red cross; seen in the rules sheet |
| UI-016 | Exact law texts, Closed corners included | 4 | 04 s1.6 | **tested**: Closed corners tile and text seen |
| UI-017 | About: inventors, history, credits | 4 | 03 s15 | built: In Settings; contents not checked |
| UI-018 | Piece guide card for the chosen piece, on a switch | 4 | 03 s5.1; 04 s1.11 | **tested**: Card seen; switch not toggled |
| UI-019 | Why not switch, on by default | 4 | 03 s5.2; 01 s1.1 | **tested**: Note seen by default; switch not toggled |
| UI-020 | Check alert card: dismiss by tap or swipe, chip to bring it back | 4 | 03 s5.3 | **tested**: The alert is in the turn's panel; a tap anywhere else, or Esc, puts it and its signs away for that turn and those attackers; a badge on the panel brings it back. No swipe |
| UI-021 | Switch notes say what a switch just became | 4 | 03 s5.4 | partial: Switches have fixed notes, not state messages |
| UI-022 | Masthead: El Cabeza, or Cabeza Nova as soon as anything differs | 4 | 20 s2.1; 05 s7.3 | **tested**: Changes with rules; seen |
| UI-023 | Masthead shrinks and fades in play; tap opens the rules | 4 | 03 s3 | **tested**: Pressing the name opened the rules at This game; fade seen |
| UI-024 | Controls fade after 4 s still; any input brings them back and still acts | 4 | 03 s6.2 | **tested**: Fade measured after 4.8 s in page |
| UI-025 | Hide controls (H, four fingers) | 4 | 03 s6.3 | **tested**: H, Esc and four fingers; fingers that land one by one and drift leave the view as it was |
| UI-026 | Focus: the room dims, the board stays lit (den only so far) | 4 | 11 s15; 03 s6.1 | built: Not looked at by me |
| UI-027 | Focus in every world | 8 | 06 s7.3 | partial: Shown only where a world supports it; count unknown |
| UI-028 | Full screen button; first tap can enter; a refusal is remembered | 4 | 03 s6.1; 06 s6 | partial: Button built; no first-tap entry or remembered refusal |
| UI-029 | Other realities button needs a second tap within 3 s | 4 | 03 s6.1 | dropped: Worlds sit behind the menu; nothing is lost |
| UI-030 | Win card with what to do next | 4 | 03 s9.4; 01 s2.4 | **tested**: Card seen after a crush win and after an ended game. The watch button did nothing after a game with no turns; it is now greyed |
| UI-031 | Volume sliders, vertical, one per channel and one for all | 4 | 03 s14 | **tested**: Five faders seen, horizontal; Music added |
| UI-032 | A master volume of 0 doesn't survive a reload | 7 | 03 s1 | **tested**: All sounds set to 0, page reloaded, still 0 |
| UI-033 | Now-playing strip and music chip | 4 | 03 s14 | built: In Settings and menu; not seen with music playing |
| UI-034 | Save and carry: file, and code when a server exists | 4 | 03 s13.3; 04 s7 | **tested**: File out and in; cloud code left out |
| UI-035 | Saved file leaks the cloud write token | 7 | 04 s7 | dropped: No cloud token exists to leak |
| UI-036 | Save errors found by matching English words | 7 | 03 s13.3 | **tested**: Errors are codes; bad file refused in browser |
| UI-037 | English, Spanish (Argentina), Vietnamese, switched live | 4 | 04 s10; 20 s10 | **tested**: Switched live in sheets test |
| UI-038 | Untranslated fragments; copy keyed by English sentence | 7 | 03 s16; 20 s10 | **tested**: A test fails for any sentence without Spanish or Vietnamese; Vietnamese accepted by the owner |
| UI-039 | Keys: Ctrl+Z, H, F, R, Esc, arrows in menus | 4 | 03 s17 | **tested**: R, H, Enter, arrows, Esc tried; Ctrl+Z and F not |
| UI-040 | Escape closes the topmost thing only | 4 | 03 s17 | **tested**: One sheet at a time in browser |
| UI-041 | Side names and swatches per world, plain "dark/light" words where needed | 4 | 20 s2.3 | **tested**: White and Black seen in two worlds only |
| UI-042 | Toasts and cards can be flicked away | 4 | 03 s5.3; 14 s8 | partial: Sheets drag away; notes close by button or tap |
| UI-043 | Safe areas, small screens, large text | 4 | 03 s2; 14 s11 | **tested**: 360x640, 390x844, 740x360; large text not tried |
| UI-044 | Cards never cover the X or the piece they speak of | 4 | 03 s5.2 | **tested**: Note beside the X, seen on four sizes |
| UI-045 | Lesson: optional first game, step by step, skippable, repeatable | 4 | 04 s4; 20 s5.4 | **tested**: New: src/ui/lesson.tsx, four sizes; also in rules |
| UI-046 | Lesson marks and pictures over the board | 4 | 04 s4.4; 04 s4.5 | partial: Words with ordinary markers; no pictures of its own |
| UI-047 | Lesson's coach character, clerk and store story | 5 | 04 s4.6 | dropped: Storyline left out on purpose |
| UI-048 | Tooltips on hover, never on touch alone | 4 | 03 s5.4 | built: Hover-only styles; not seen |
| UI-049 | Focus trapped in dialogs, and returned after | 8 | 03 s17 | **tested**: Tab trap and focus return in sheets test |
| UI-050 | One registry of commands and settings feeds every menu | 8 | 03 s0 | built: commands.ts feeds menu and keys |
| UI-051 | One settings screen with everything in one place | 8 | 03 s1 | **tested**: Seen in three languages |
| UI-053a | Landing marks: an outline for each roll or step, and for a slide where the piece cannot roll; no dots or straight arrows; the whole place under the pointer or a resting finger; Next step (default), All (also lights every square within reach, each step further out fainter by the same factor) or Off, which draws nothing; an on/off switch in the menu | 4 | this edition | **tested**: Seen in five worlds; turning them off, tapping places with none drawn and the finger's preview in the browser test |
| UI-052 | Colour-blind safe marks: shape as well as colour for crush and safe | 8 | 13 s6; 03 s5.3 | **tested**: Crosses for unsafe squares, seen; crush mark not judged |
| UI-053 | This game: its world, board, opponent, pieces and every rule in force, first in the menu | 8 | new | **tested**: sheets test; pictures in Cromo |
| UI-054 | Loudspeaker beside the menu, from the first lesson on: a tap silences, a long press opens the volume and the same finger can set it; in a world with music its tracks as well, to choose, pause and skip | 8 | new; owner's request | **tested**: tests/browser/speaker.mjs, four sizes, and the den, Big Glutts, Orinoco and Watermark with a mouse and a finger |
| UI-055 | Light on the squares and arrows in a colour of their own where the outlines' is too near the board's or the piece's (Den, De Stijl, Fusion, Ciudad, Monolith, Lluvia) | 8 | new | **tested**: Pictures of all six before and after |
| UI-056 | Den, Lights low: the board floating over the table throws one whole shadow, not a loose stripe | 8 | new | **tested**: Pictures before and after, also with missing squares and singularities |
| UI-057 | What is being typed (a name for a set of rules, a pasted log) stands clear of a phone's keyboard: its sheet slides up, and down again after | 4 | asked for by the owner; the old game's chassis/keyboard-room.js | **tested**: keyboard test, five ways a phone tells or does not tell of its keyboard; android.mjs on CI's emulators |
| UI-054 | On a phone set to larger text, the name and every panel still fit | 8 | new | **tested**: text test at 1.3; fits test at 1.3 in all worlds |

## CUSTOM: Custom game

| ID | Behaviour | Cat | Spec | Status |
|---|---|---|---|---|
| CUSTOM-001 | All laws, pieces and boards open from the start | 1 | 05 s0; 20 s5.3 | **tested**: All open in the sheet |
| CUSTOM-002 | Setup sheet: opponent, pieces, rules, board, presets, one page | 1 | 05 s6; 05 s6.2 | partial: One sheet; opponent stays on the first screen |
| CUSTOM-003 | 19 piece kinds (the original's 18 and the 1×4) with name, note, picture and count per side | 1 | 05 s1.2 | built: Options unit tested; the 18 rows not all seen |
| CUSTOM-004 | Cabeza 1-2, everything else 0-40, no army cap | 1 | 05 s1.2 | **tested**: Options unit tests |
| CUSTOM-005 | **Closed corners switch in the rules list, with its note and a small picture** | 1 | 05 s1.3 | **tested**: Switch flipped in browser; picture in rules sheet |
| CUSTOM-006 | All rules on or off at once | 1 | 05 s1.4 | **tested**: All rules flipped: every law came on in the match, Closed corners included |
| CUSTOM-007 | Dependent rules follow each other and say why | 1 | 05 s1.4; 05 s1.8 | **tested**: Options unit tests against original |
| CUSTOM-008 | Shoving and pivot open their own sub-settings | 1 | 05 s1.6; 05 s1.7 | built: Not opened in this round |
| CUSTOM-009 | Opponent, side and level chosen here too | 1 | 05 s6.2; 03 s9.1 | dropped: On the first screen, one place only |
| CUSTOM-010 | Board 6-20 each way, quick sizes 8, 10, 12 | 1 | 05 s2.1 | **tested**: Limits unit tested; quick sizes not pressed |
| CUSTOM-011 | Size written width x length everywhere | 7 | 05 s2.1 | **tested**: 10 × 10 seen; words.ts writes all sizes |
| CUSTOM-012 | Missing squares: count, random or picked by hand | 1 | 05 s2.5; 05 s2.6 | **tested**: Options unit tests; picker not pressed |
| CUSTOM-013 | Singularities: one or two sets, random or by hand | 1 | 05 s2.4; 05 s2.6 | **tested**: Options unit tests; picker not pressed |
| CUSTOM-014 | Spots checked: back rows, spacing, path kept open | 1 | 05 s2.2 | **tested**: Setup and options unit tests |
| CUSTOM-015 | A hole may touch its own partner on short boards | 7 | 05 s2.2 | **tested**: A hole beside its own partner is refused, which is what the row asks; covered in options.test.ts |
| CUSTOM-016 | Picker labelled for the wrong side | 7 | 14 s7.5 | **tested**: Squares named as on the board, both sides labelled |
| CUSTOM-017 | Pick squares on the real board | 8 | 05 s2.6 | missing: Small grid in the sheet, not the real board |
| CUSTOM-018 | Shuffled start, always symmetric | 1 | 05 s3.3 | **tested**: Setup and options unit tests |
| CUSTOM-019 | Anywhere in your half | 1 | 05 s3.6; 05 s3.1 | **tested**: Options unit tests |
| CUSTOM-020 | Anomaly: deals the same pieces a new opening each tap | 1 | 05 s3.6; 10 s8.2 | **tested**: There was no way to deal again: tapping Shuffled twice did nothing. Added a Random button under Opening, there whenever chance sets the pieces out; it deals anew in the page (sheets test) |
| CUSTOM-021 | Anomaly ignores Anywhere in your half | 7 | 05 s3.6 | **tested**: Shuffle with half depth in options unit tests |
| CUSTOM-022 | Openings leave no Cabeza in immediate danger | 1 | 05 s3 | **tested**: Setup unit tests |
| CUSTOM-023 | Pieces placed by hand, mirrored for the other side | 1 | 05 s5 | **tested**: Browser setout test |
| CUSTOM-024 | Set-out tools: Undo, Put back, Turn, Standard, Same as last time, My half | 1 | 05 s5.3 | **tested**: Undo, turn, as last time in browser; rest unit tested |
| CUSTOM-025 | Bench shows what is left; Begin explains why it waits | 1 | 05 s5.2; 05 s5.3 | **tested**: Setup unit tests; wording not seen |
| CUSTOM-026 | Doesn't fit: say so at once, offer fixes | 1 | 05 s4 | built: Fit unit tested; card not opened by me |
| CUSTOM-027 | Presets saved by name, shared by all worlds | 1 | 05 s7.1 | **tested**: Kept, restored and reloaded in sheets test |
| CUSTOM-028 | Last five games' rules, star to keep one | 1 | 05 s7.1 | built: Chips in sheet; star is Keep these rules |
| CUSTOM-029 | Suggested preset names | 1 | 05 s7.2 | **tested**: Suggested All rules for a game with every rule on, already selected for typing over |
| CUSTOM-030 | Keep these rules, from a running game | 1 | 04 s6; 05 s7 | built: Not tried from a running game |
| CUSTOM-031 | Last setup remembered as a draft | 1 | 05 s7.1; 03 s1 | **tested**: As last time offered in setout test |
| CUSTOM-032 | Piece viewer: the still grows into a turning model | 3 | 05 s6.3; 11 s21.3 | **tested**: Card opened for the Opa with its drawing; the turning itself was not watched |
| CUSTOM-033 | Sheet dressed per world, same content | 3 | 05 s6.4 | **tested**: Seen in Swiss and Mono only |
| CUSTOM-034 | Singularity sphere as another way into the same sheet | 3 | 05 s8; 10 s8.3 | built: World object opens a sheet; not tried |
| CUSTOM-035 | Sphere's fast full-screen strobe | 7 | 05 s8.3 | dropped: Strobe is unsafe and unneeded |
| CUSTOM-036 | Buying rules in Lluvia, order forms, locked extras | 5 | 12 s2.6; 14 s7.5 | dropped: Everything is open |
| CUSTOM-037 | Seeded setups that can be shared as a link | 8 | 05 s3.3 | missing: No link for a setup |
| CUSTOM-038 | Live preview of the opening while choosing. A rule moves nothing on it, nor does choosing who plays and who begins; a new piece finds a place beside the others, and a square marked under one moves that one, the fewest possible making way | 8 | 05 s6.2; asked for by the owner | **tested**: Options unit tests over random games; every rule's switch pressed twice with a dealt board (sheets test, desktop and phone) |
| CUSTOM-039 | Reopen the custom game from a replay code | 8 | 04 s5.1 | partial: Play on keeps the rules; no fresh game from a code |

## WORLD: The twenty places

| ID | Behaviour | Cat | Spec | Status |
|---|---|---|---|---|
| WORLD-001 | All 20 worlds free to enter from the first minute | 1 | 20 s3; 11 s19 | **tested**: All 20 worlds entered and played on in this round; nothing is locked |
| WORLD-002 | World picker with stills, names, one line each, "You are here" | 4 | 11 s19 | **tested**: Twenty pictures by shelf, the present one marked; used with a mouse |
| WORLD-003 | Change world mid-game and keep the game | 1 | 20 s3.3; 03 s9.5 | **tested**: Changed in mid-game and in mid-move |
| WORLD-004 | A live picture of each world in the picker | 8 | 11 s26 | missing: Still pictures only |
| WORLD-005 | Shared wooden set: board, blocks, inlays (den, store, Parrish) | 3 | 11 s5; 11 s6 | **tested**: Played in real games in den, store and both Parrish looks |
| WORLD-006 | Neutral missing square and singularity for worlds without their own | 3 | 10 s3.2 | **tested**: Standard hole and gap seen in Futuris before it got its own |
| WORLD-007 | Two sets of singularities told apart on every board | 7 | 11 s26 | **tested**: The pairs were identical in 11 worlds; fixed there and seen in pictures. The other nine already told them apart: Futuris, Cromo and both Parrish … |
| WORLD-008 | Den: wood-panelled room of 1975, conversation pit, board on a mosaic table | 3 | 11 s1; 11 s8 | **tested**: Room, pit and mosaic table seen in pictures and a game; colours held back at the owner's word (tone 'soft') |
| WORLD-009 | Den: fire, clock on real time, rain at the glass door, steam | 3 | 11 s8.5; 11 s8.6; 11 s11 | built: Fire seen; clock time, rain and steam not looked at closely |
| WORLD-010 | Den: walls and sofas step aside for the camera | 3 | 11 s13.3 | **tested**: Walls and ceiling gave way in room views from two sides |
| WORLD-011 | Den: lamps set the lights low | 3 | 11 s15 | **tested**: A real click on a den lamp dims the room and leaves the board lit, now that room touches work |
| WORLD-012 | Den: stereo with a lid, record and 8-track you can visit | 3 | 11 s10; 11 s14.1 | **tested**: Real clicks: record player and stereo answer; the 8-tracks are chosen in Settings |
| WORLD-013 | Den: television whose dial picks a world | 3 | 11 s12 | **tested**: Real clicks: the television turns on, changes channel, and its dial opens the choice of worlds |
| WORLD-014 | Den: leaflet and box open the rules; the book can be looked at | 3 | 11 s14 | **tested**: Real clicks: the papers open the rules, the book is visited, and the camera returns exactly |
| WORLD-015 | Den: room rebuilt whole on a board size change | 7 | 11 s26 | **tested**: 6x6 then 20x20 in one visit, room and table rebuilt |
| WORLD-016 | Den: haunting, phone call, drive, hall, void, ending | 5 | 11 s25 | dropped: Narrative |
| WORLD-017 | Futuris: luminous lattice, glossy dark slab, tinted goal rows | 3 | 10 s3 | **tested**: Pictures at 6, 10 and 20 squares; the lines' light adds up to one smooth glow, no creases from corner to corner of a square (light test, desktop and phone) |
| WORLD-018 | Futuris: layered glass pieces, cyan against orange; their own back edges, the lattice, the marks on the board and the pieces behind show dimly through them, as dimly as the owner set it | 3 | 10 s4 | **tested**: read off the picture through both sides' big blocks (light test, desktop and phone); a line along every edge of all eighteen shapes (unit test); the order they are drawn in, on random boards seen from anywhere (unit test); both sides in pictures |
| WORLD-019 | Futuris: reticle marker that locks on | 3 | 10 s5 | **tested**: Brackets and closed crush frame seen; triple strobe left out, single blink kept |
| WORLD-020 | Futuris: ripple through the grid lines on landing, by weight | 3 | 10 s7.1 | **tested**: Seen after rolls and shoves; strength, speed and reach by weight. Less than half as bright as it was, and shorter, as the owner asked |
| WORLD-021 | Futuris: arcs, floor wave, crawling mass, x-ray and voxel passes; a wave takes a piece apart into small glass cubes and puts it together again | 3 | 10 s7.2 | **tested**: Arcs, floor wave, crawling charge, x-ray and pieces that come apart in a wave all seen; all come round at the default setting; cubes only where a piece has a body |
| WORLD-022 | Futuris: ambient timers double after New Game | 7 | 10 s7.2 | dropped: Old bug; one timer per visit, cleared on leaving |
| WORLD-023 | Futuris: tube faults on the title and panels, with off / subtle / full | 3 | 10 s8.5 | **tested**: Name (9 kinds), open panel (6), turn panel and picture (2) seen; Off / Now and then / Often under World; inverting flashes left out on purpose |
| WORLD-024 | Futuris: bright inverted flashes | 7 | 10 s8.5 | dropped: Left out for photosensitivity |
| WORLD-025 | Futuris: black and white board as a choice | 8 | 10 s3.1 | **tested**: Option set in game; board and lights turn grey, pieces keep colour |
| WORLD-026 | Futuris: summons that must be answered before play | 5 | 10 s10 | dropped: Narrative gate |
| WORLD-027 | Futuris: singularity bending the lattice as spectacle | 8 | 10 s10 | **tested**: Lattice bends round each singularity, at 6 and 20 squares |
| WORLD-028 | Cromo: polished black stone, engraved grid, steel pieces, studio light | 3 | 12 s1.1; 12 s1.4; 12 s1.5 | **tested**: Pictures at 6, 10 and 20; stone pattern redone |
| WORLD-029 | Cromo: light sweeps the board; ring on landing | 3 | 12 s1.6 | **tested**: Ring on landing and sweep on win seen; idle sweeps left out |
| WORLD-030 | Lluvia: neon city in the rain behind the board, billboards, puddles | 3 | 12 s2.1; 12 s2.5 | **tested**: Played in a real game; billboards, signs and wet slab seen; sparse traffic at several heights that turns, seen and unit tested |
| WORLD-031 | Lluvia: rain, ripples, thunder and lightning | 3 | 12 s2.4 | built: Rain and ripples seen; lightning not caught in a picture |
| WORLD-032 | Lluvia: second renderer and hundreds of objects | 7 | 12 s2.5 | **tested**: One renderer; 43 draw calls and 77k triangles on classic board |
| WORLD-033 | Lluvia: descent into the city, optional and skippable | 3 | 12 s2.6 | **tested**: Descent seen in four stages; speed-up on lifting a piece not seen |
| WORLD-034 | Luna: moon ground continuous with the board, Earth and stars | 3 | 12 s3.3; 12 s3.4 | **tested**: Ground, Earth and stars all seen in one picture from the room view |
| WORLD-035 | Luna: pieces are base buildings, glass-domed Cabeza with people | 3 | 12 s3.5 | **tested**: Both sides seen; people in the dome not viewed close up |
| WORLD-036 | Luna: corridors join each side's buildings and re-route each move | 3 | 12 s3.6 | **tested**: Different routes seen after different positions |
| WORLD-037 | Luna: dust banks and lunar-gravity dust | 3 | 12 s3.3; 12 s3.7 | built: Dust runs on landing; not caught in a picture |
| WORLD-038 | Luna: rover that wanders, stops and samples | 3 | 12 s3.9 | **tested**: Slow pace, stop and crew outing seen; sampling pose not watched |
| WORLD-039 | Luna: ground recomputed on the main thread after each move | 7 | 12 s3.3 | **tested**: Only the board strip is redone; mostly 4 to 8 ms, loaded machine |
| WORLD-040 | Luna: props stand on big boards | 7 | 12 s3.8 | **tested**: Props clear of the board at 20x20, seen from above |
| WORLD-041 | City: pieces are buildings in a living city | 3 | 13 s1.7; 13 s1.9 | **tested**: Played, day and night pictures |
| WORLD-042 | City: five hours of the day on a clock you can set: a small one among the buttons at the top, opened out by a tap, the street clocks, and the menu's World | 3 | 13 s1.4; owner's request | **tested**: tests/browser/clock.mjs on six screens; real clicks on the street clock moved golden to overcast to night to morning, and the choice is now written to the settings |
| WORLD-043 | City: windows lit by a plan, going dark over a long night | 3 | 13 s1.7; 13 s1.5 | **tested**: Night pictures; darker after 40 simulated minutes |
| WORLD-044 | City: lots, traffic and people on the board keep clear of pieces | 3 | 13 s1.6; 13 s1.9 | built: Lots seen clear of pieces; street closing not watched |
| WORLD-045 | City: chosen hour forgotten on reload | 7 | 20 s6 | **tested**: Saved night in settings, reloaded, night came back |
| WORLD-046 | City and Noir: lens through buildings in the way | 3 | 13 s0.3 | built: Code in both worlds; the lens itself not clearly seen |
| WORLD-047 | Noir: wet black-and-white 1940s street, one red neon sign | 3 | 13 s2.1; 13 s2.5 | **tested**: Played; wet street and one red sign seen |
| WORLD-048 | Noir: one period car at a time, never where a piece stands | 3 | 13 s2.7 | built: Car passing never caught in a picture |
| WORLD-049 | Noir: moon, searchlights, El train, steam, lightning, film grain | 3 | 13 s2.6 | built: Grain and rain seen; train, searchlights, steam, moon, lightning not checked |
| WORLD-050 | Noir: 15-20 draws a piece | 7 | 13 s2.5 | **tested**: Two draws a piece; 36 calls in all on classic board |
| WORLD-051 | Parrish: board and world repainted as an oil painting, 8 paintings a second | 3 | 13 s3.5 | **tested**: Both looks played; painting rate not measured without a GPU |
| WORLD-052 | Parrish: two looks, Orinoco and Watermark, as two worlds | 3 | 13 s3.2 | **tested**: Orinoco and Watermark both played to a win |
| WORLD-053 | Parrish: own markers, painted masthead and menus | 3 | 13 s3.3; 13 s3.6 | partial: Own markers seen; title and menus are themed type, not painted |
| WORLD-054 | Parrish: too heavy for weak laptops | 7 | 13 s3.5 | partial: Low is sharp and adapts; speed on a weak laptop unmeasured |
| WORLD-055 | Plano: white line city on cyanotype blue, moving traffic | 3 | 16 s1; 16 s6 | **tested**: Played; traffic now clear of street names |
| WORLD-056 | Plano: drawn elevations, rotunda Cabeza, red-pencil marks | 3 | 16 s4; 16 s5 | **tested**: Elevations, rotunda, red-pencil marks and winning stamp seen |
| WORLD-057 | Plano: lettering and edge bubbles read from both sides | 3 | 16 s3; 16 s6 | **tested**: Pictures from both sides; bubbles and names upright from each |
| WORLD-058 | Plano: second offset grid | 7 | 16 s3 | **tested**: One paper grid, in line with the board on 6x6 |
| WORLD-059 | Store: Big Glutts, 1975, board on a display table | 3 | 14 s1; 14 s3 | **tested**: Store and display table seen, game played to a win |
| WORLD-060 | Store: clock, flickering tube, TV newscast with joke headlines | 3 | 14 s3.7 | built: Televisions seen on; headlines, clock and flicker not checked closely |
| WORLD-061 | Store: slow pan of the aisle before the first game | 3 | 14 s5 | **tested**: Stroll seen moving, stopped for good by a drag; goes on undisturbed while rules are changed (`tests/stroll.test.ts`) |
| WORLD-062 | Store: box lid, flyer, torn newspaper rules, order form | 3 | 14 s7.2; 14 s7.3; 14 s7.5 | partial: Boxes and card lead to rules; no torn newspaper or order form |
| WORLD-063 | Store: clerk, purchases, countdown, revisited shop | 5 | 14 s8 | dropped: Narrative |
| WORLD-064 | Lab: nine art directions over the same game, switched live | 3 | 15 s0; 15 s16 | **tested**: All nine looks played; switched mid-turn with position, turn and undo intact |
| WORLD-065 | Lab: Monolith, board chiselled into a rock plain at dusk | 3 | 15 s2; 15 s5 | **tested**: Seen from player, low and board views, 6x6 and 20x20; moon |
| WORLD-066 | Lab: Monolith pieces, each its own rough-cut stone; hearth markers | 3 | 15 s6; 15 s7.1 | **tested**: Stones, hearth markers, crush cross, holes and pits seen in play |
| WORLD-067 | Lab: Monolith's light contradicts its moon | 7 | 15 s5.6 | **tested**: One dusk light behind Dark's end; piece and rock shadows agree in pictures |
| WORLD-068 | Lab: the eight constructed looks' boards, grounds, pieces, marks | 3 | 15 s10; 15 s11; 15 s12; 15 s13 | **tested**: All eight seen in play; new selection marks, Brutalist and Fusion markers |
| WORLD-069 | Lab: in-game read-out in nine dresses | 3 | 15 s15 | partial: Only skins and Corporate's flap board; no nine read-out compositions, belongs to the interface |
| WORLD-070 | Make your own look from the Lab's parameters | 8 | 15 s9 | missing: No look editor; the spec calls it a new feature, not parity |
| WORLD-071 | Landing effect in each world, sized by weight | 3 | 12 s0.3; 06 s7.4 | partial: Den, store, Parrish have it; other worlds not checked |
| WORLD-072 | Move marker in each world, crush told apart by shape | 3 | 06 s7.2; 16 s5 | **tested**: Move and crush markers seen in 19 worlds in this round, with crush differing by shape; the Store's were seen by the rooms job |
| WORLD-073 | Worlds told of real events instead of polling meshes | 8 | 06 s7.4 | **tested**: Landing, crush, win and piece events drive all three worlds |
| WORLD-074 | Board and world follow any size from 6 to 20 | 7 | 12 s0.3; 20 s6 | **tested**: 6x6, 10x10, 20x20 in all three; non-square not tried |
| WORLD-075 | Old colour and light values converted for the current three.js | 7 | 12 s0.2; 15 s1; 10 s2.1 | **tested**: Futuris and Cromo set beside the original pictures; Luna only by eye |
| WORLD-076 | Lights and shadows that agree with the visible sun, moon or lamps | 8 | 15 s5.6 | **tested**: Luna shadows follow the sun; Futuris and Cromo shadows now fit board size |
| WORLD-077 | Cromo's end of a game: sparks and heat from a crushed Cabeza, cool light from one that arrives, horns and chimes | 3 | new | **tested**: undo test; pictures of both; heard in no test, only seen to play |
| WORLD-078 | Cromo's light side is brushed aluminum, not mirror chrome | 3 | changed: the owner found chrome too shiny | **tested**: pictures from two sides, at high and low quality |
| WORLD-079 | Futuris: under every missing square a beam of darkness, seen against a faint light behind the board; nothing under a singularity, which is only the sphere and the grid bent round it | 3 | asked for by the owner; 10 s3.2 (the old game had them under missing squares) | **tested**: light test, desktop and phone; pictures also from the side, in black and white, and with six of them |
| WORLD-080 | Every world, and the plain game's table: a crushed Cabeza breaks in the world's own material, in its side's colour: splinters and a leaping fire, price tags, a building down and pigeons up, a drawing undone, front pages, broken neon, a breached garden, burning cracks, paint, poster arcs, flip discs, dots, upset type, a composition taken apart, concrete, stickers, a press, splinters with gold dust | 3 | asked for by the owner | **tested**: in every one, that it is seen, that nothing is compiled in play, that it is gone at once when taken back, and that it ends (crush test, desktop and phone); pictures from close up and from the player's seat, of both sides', under three blocks, at high and low quality |
| WORLD-081 | Nothing hollow and nothing flickering: no wall without a side one can see, no two surfaces in one place, on a small board and a big one | 7 | owner's recordings of Ciudad | **tested**: tests/browser/solid.mjs, all twenty worlds from nine sides and every piece in every way it can stand; and planes.mjs, every triangle against the others of its plane |

## AUDIO: Sound

| ID | Behaviour | Cat | Spec | Status |
|---|---|---|---|---|
| AUDIO-001 | Audio starts at the first gesture and never breaks the game without it | 1 | 10 s9.1; 11 s17.1 | **tested**: Real page: first touch opens it; unit test with a browser that has no audio |
| AUDIO-002 | One shared mixer: world channels, master, squared once | 8 | 06 s7.5; 20 s4.5 | **tested**: Faders silence and restore place and music in page; squared once in desk.ts |
| AUDIO-003 | Channels per world, remembered between worlds | 4 | 06 s7.5 | partial: Five faders remembered, shared by all worlds; no separate set per world |
| AUDIO-004 | Cue for select, deselect, blocked, roll, slide, land, push, crush, win | 3 | 06 s7.5 | **tested**: All cues rendered and measured; roll, step, landing, crush also in the page |
| AUDIO-005 | Landing sound follows the piece's weight and contact face | 3 | 11 s17.5 | **tested**: Unit tests and measurements: heavier and wider is lower, made and recorded |
| AUDIO-006 | Cabeza and slides glide, no knock | 3 | 11 s17.5 | built: Glides rendered; the no-knock rule itself not checked on its own |
| AUDIO-007 | Ambience fades in at Begin, winds down at the end, back on undo | 3 | 10 s9.2; 12 s0.3 | **tested**: Real page: up at Begin, down after a win, back on undo |
| AUDIO-008 | Un-muting after the end undoes the wind-down | 7 | 12 s0.3; 13 s0.4 | **tested**: Real page: muted and unmuted after a win, stays silent |
| AUDIO-009 | Closeness changes the ambience | 3 | 10 s9.3; 06 s7.5 | built: Nearness opens the pieces and lifts the place; not measured this round |
| AUDIO-010 | Tension moves the ambience: only Futuris ever got it | 8 | 06 s7.5 | built: Every world's place rises up to 30% in danger; wired, not measured |
| AUDIO-011 | Muted while the tab is hidden, the player's own mute kept | 1 | 06 s5 | **tested**: Real page: context suspended and record paused when hidden, back when seen |
| AUDIO-012 | Futuris: hum, sparks and misfires, all synthesised | 3 | 10 s9.3; 10 s9.4 | **tested**: Hum background rendered 40 s and measured |
| AUDIO-013 | Futuris: glass landing, bell and collapse into the sphere | 3 | 10 s9.5; 10 s9.7 | partial: Landing there; turn, alert, refusal and ending are now current and static without notes; collapse and the way into the sphere absent |
| AUDIO-014 | Futuris: crackle timers running at zero volume | 7 | 10 s9.3 | **tested**: Zero volume: context suspended, no sounds made (checked entering Noir) |
| AUDIO-015 | Den: recorded fire, ticking clock, hourly melody | 3 | 11 s17.2; 11 s17.3 | built: Fire heard in page; clock 5 dB softer (measured), it and the melody only rendered in unit tests |
| AUDIO-016 | Den: records and 8-tracks, choose, pause, next | 3 | 11 s10; 11 s17.4 | built: Choose, pause, next; list of tracks in Settings and under the loudspeaker, seen, not heard |
| AUDIO-017 | Store: ceiling-speaker muzak, far-off shoppers, register | 3 | 14 s6.4; 14 s6.5 | **tested**: Reel plays in page; till seen in spectrogram; footsteps and trolley built |
| AUDIO-018 | Cromo: recorded damped steel | 3 | 12 s1.7 | **tested**: Recorded steel in page; cube landing under 0.3 s, no ringing |
| AUDIO-019 | Lluvia: pad score, rain, far strings | 3 | 12 s2.7 | **tested**: Rain heard in page; pad and string rendered and measured |
| AUDIO-020 | Luna: inside of the base, far radio | 3 | 12 s3.10 | **tested**: Background rendered; far radio visible in spectrogram |
| AUDIO-021 | City: real street recordings by hour, horns | 3 | 13 s1.10 | **tested**: Real page switches to the night street; horns visible in spectrogram |
| AUDIO-022 | Noir: rain with its own slider, V8, siren, typewriter and door knocks | 3 | 13 s2.8 | partial: Rain, engine, siren, thunder, typewriter, knocks done; rain has no own slider |
| AUDIO-023 | Parrish: vocal stabs, lower for bigger pieces; soundtrack | 3 | 13 s3.7 | **tested**: Notes and soundtrack in page; no repeat within four, bigger is deeper |
| AUDIO-024 | Parrish: owner's rights to the songs to be confirmed before publishing | 7 | 13 s3.7 | **tested**: Confirmed by the owner; credits say so |
| AUDIO-025 | Parrish: leaving waits for the outro | 7 | 13 s3.7 | dropped: Leaving never waits; intro and outro left out |
| AUDIO-026 | Plano: pencil, ruler, stamp, street outside | 3 | 16 s7 | partial: Pencil, stamp, bell, street done; no ruler knock, tram or bicycle bells |
| AUDIO-027 | Monolith: recorded stone, heavy landings, echo | 3 | 15 s8 | **tested**: Recorded stone in page; weight and echo measured; otherwise silent |
| AUDIO-028 | Lab: eight synthesised voices | 3 | 15 s14 | partial: Eight voices from made substances, not the old beep recipes |
| AUDIO-029 | Credits for recordings shown | 4 | 13 s2.8; 06 s7.1 | **tested**: Listed under About in Settings; a test fails if a world with recordings has no credit |
| AUDIO-030 | Never two musics at once, also across a world change | 1 | 20 s4.5; 06 s8 | **tested**: Players counted every 20 ms across worlds: never more than one music |
| AUDIO-031 | Audio cached and streamed, only the current world's | 7 | 13 s4 | **tested**: Real page: only the current world's files requested; music and long background streamed |
| AUDIO-032 | Captions for ambience | 8 | 14 s8 | missing: No captions; needs a setting and a place in the interface |

## APP: Shell, platform, housekeeping

| ID | Behaviour | Cat | Spec | Status |
|---|---|---|---|---|
| APP-001 | Title screen: Begin or Continue, languages, Other realities | 4 | 04 s11; 20 s4.6 | **tested**: The Art Deco emblem, El Cabeza and Press to start; then the opening (`src/opening`): on black lacquer the set climbs onto its board, then El Cabeza, Cabeza Nova, Continue, how to play and languages; the worlds once a game is picked. It starts with sound, after one tap where a browser asks for one, and a loudspeaker in the corner silences it. It is never without music: a swell of trembling strings, then something quiet that goes round, another pair for Cabeza Nova, and a close as either game is entered. Cabeza Nova stretches the board to 13 × 14, opens its holes and slides an Opa. Browser tests opening, ways and back |
| APP-002 | Every world's unfinished game kept and resumed | 1 | 06 s3 | partial: One game follows the player, not one per world |
| APP-003 | Only some worlds kept their game | 7 | 06 s3 | **tested**: The one game is kept in any world |
| APP-004 | Back asks before leaving, and keeps the game | 4 | 06 s4 | partial: Leaves without asking; the game is kept |
| APP-005 | Links: world, theme, lang, join, restore, nova, time, quality | 4 | 06 s2 | partial: No join or restore; time not tried, rest seen |
| APP-006 | Old page names forwarded | 4 | 06 s1; 20 s12 | partial: Old theme names in links; old page files not forwarded |
| APP-007 | One app with lazily loaded worlds, loading note, retry on failure | 8 | 06 s5 | **tested**: World files blocked on purpose: the card appeared, the game stayed, and a second try opened Cromo |
| APP-008 | World disposed fully on leaving | 7 | 06 s8; 13 s5 | built: Disposes on leaving; memory test not run by me |
| APP-009 | Old settings, presets and last game imported once | 4 | 20 s12; 04 s13 | **tested**: settings.test.ts; language and alert also in page |
| APP-010 | Every storage read survives blocked storage | 1 | 01 s1.1; 03 s1 | **tested**: With localStorage throwing, the page opened and a move was played |
| APP-011 | One versioned settings document | 8 | 03 s1 | **tested**: settings.test.ts with rubbish |
| APP-012 | Installable (manifest, icons, full screen) | 4 | 06 s1 | built: PNG and maskable icons made; not installed |
| APP-013 | Offline play with a service worker (none existed) | 8 | 20 s11 | **tested**: Production build of Swiss opened offline after one visit; streamed music is not kept |
| APP-014 | Android wrapper: keep awake, keyboard height, back, update note | 4 | 06 s6; 20 s11 | partial: android/: builds and installs beside the original; screen kept on, Back, saving and opening files. On an Android 14 emulator it installs and starts without errors, but that was too slow to see it draw; no phone yet; no update note |
| APP-015 | Screen kept awake in play, released after 10 idle minutes | 4 | 06 s6 | built: Request seen with a stand-in; release not timed |
| APP-016 | Phone keyboard never covers the field being typed in | 4 | 06 s6 | built: Viewport setting only; no real keyboard tried |
| APP-017 | Page menu and text selection suppressed over the game | 4 | 06 s6; 02 s3.8 | built: Styles and handler in place; no real phone |
| APP-018 | Quality tier picked by device, overridable | 4 | 11 s22 | **tested**: Quality by link and setting applied |
| APP-019 | Governor: even 30 fps first, then shadows, then pixels | 1 | 20 s7.2; 04 s12 | partial: Lowers only resolution; no even 30 fps or shadow step |
| APP-020 | Lost graphics context recovered without losing the game | 7 | 20 s6 | **tested**: rough: context lost and restored |
| APP-021 | Going full screen kills the picture on some phones | 7 | 20 s6; 04 s12 | built: Cannot be checked without such a phone |
| APP-022 | No-WebGL message | 4 | 04 s12 | **tested**: New; WebGL blocked by hand, message seen |
| APP-023 | Shadows redrawn only when a caster moves | 7 | 02 s14; 14 s9 | built: Shadows on demand in stage.ts |
| APP-024 | Textures and geometry baked or shared, few draws | 7 | 10 s11; 12 s3.12; 13 s5; 14 s9; 15 s17 | built: World work; draws not counted by me |
| APP-025 | Web fonts self-hosted; canvas lettering redrawn once loaded | 7 | 11 s26; 10 s8.1 | built: Fonts bundled; redraw not checked |
| APP-026 | Canvas signs redrawn on a language change | 7 | 20 s6 | built: World work; not checked |
| APP-027 | Typed world contract | 8 | 06 s7 | built: src/scene/world.ts; type check passes |
| APP-028 | Automated checks: rules, AI, browser play, touch, 20 worlds | 1 | 20 s8 | partial: Rules, AI, play, touch run; not all 20 worlds |
| APP-029 | fps read-out | 4 | 06 s2 | **tested**: Shown by ?fps in page |
| APP-030 | Story engine: journey, unlocks, clerk, realities gate, summons | 5 | 04 s14; 20 s5.3 | dropped: Storyline left out on purpose |
| APP-031 | Masthead hold that swaps den and Futuris | 5 | 06 s5 | dropped: Hidden trick; World is in the menu |
| APP-032 | Story and tour links, restart story | 5 | 06 s2 | dropped: Storyline left out on purpose |
| APP-033 | Commercial, comic, special orders and their pictures | 5 | 14 s8; 11 s25 | dropped: Storyline left out on purpose |
| APP-034 | Twelve page bundles, worker inlined as text, module copies | 6 | 06 s1 | dropped: One app, worlds loaded when visited |
| APP-035 | Arrow, menu, marker and Cabeza trial pages and their switches | 6 | 06 s2; 13 s6 | dropped: Trial pages not carried over |
| APP-036 | Test hooks on `window` | 6 | 11 s25; 20 s8.7 | built: One handle, in development or with ?debug |
| APP-037 | Window events as a message bus | 6 | 03 s1 | dropped: Signals instead of window events |
| APP-038 | Empty audio methods and unused theme hooks | 6 | 06 s7.5; 06 s7.6 | dropped: Not carried over |
| APP-039 | CSS overrides fought with `!important` | 6 | 13 s3.6 | built: One style sheet; remaining !important not counted |
| APP-040 | Legacy sound, fit and shove formats beyond one import | 6 | 03 s1; 03 s12 | dropped: Only the settings import remains |
| APP-041 | Fallbacks for devices without WebGL2 | 6 | 13 s3.5 | dropped: Plain message instead, see APP-022 |
| APP-042 | Removed features that must stay out (Elementarism, move costs, wheel flick and so on) | 6 | 20 s5.1 | dropped: Kept out on purpose; no full audit |
| APP-043 | Sixteen exotic woods for the pieces of the Den, Big Glutts, Orinoco and Watermark, for each side (new) | 8 | owner's request | **tested**: Worked out in the shader through the solid (`src/scene/timber.ts`, `woods.ts`); every wood seen close up; unit and browser tests woods |
| APP-044 | El Cabeza, then Play, leads at once into a bare game: light against the computer's dark on the black lacquer, no markers, notes or bars, only the pieces heard and softly, a small mark in the corner that ends it and leads back to the first screen (new) | 4 | owner's request | **tested**: `plain` in `src/app/settings.ts` sets the player's own settings aside without changing them; `src/ui/plain.tsx`, `src/worlds/lacquer`. Choose a world leads to the classic game with everything. The piece in hand keeps a faint outline; the ring still closes while a turn is ended by holding; a piece moved from the keyboard leans the way it would go. It is kept apart from an unfinished full game. Unit and browser tests plain |
