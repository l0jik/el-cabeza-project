# Feature inventory

Every feature found in the old game, plus known problems and chances, one line each. Specs are in `spec/`; "07 s3" means section 3 of the file whose name starts with 07. IDs are permanent: add at the end of a group, never renumber. **Status is left empty** for whoever builds or checks the feature.

The owner's requested rule, the toggle for the Cabeza slipping diagonally between pieces that meet at a corner, is in **bold**: the rule, and its switch.

| Cat | Meaning | Rows |
|---|---|---|
| 1 | essential gameplay | 111 |
| 2 | essential AI | 16 |
| 3 | world / visual | 76 |
| 4 | UI | 59 |
| 5 | narrative, drop | 9 |
| 6 | technical baggage, drop | 9 |
| 7 | bug or performance problem | 53 |
| 8 | opportunity | 33 |

366 rows: GAME 66, AI 21, CAM 38, UI 52, CUSTOM 39, WORLD 76, AUDIO 32, APP 42.

How this was checked: the old source was searched for state, click and key handlers, gestures, theme hooks, storage keys, URL parameters and pages, and each was matched to a spec by reading. Nothing was run in a browser.

## GAME: Rules, turns, winning, records

| ID | Behaviour | Cat | Spec | Status |
|---|---|---|---|---|
| GAME-001 | Standard game: 10 x 10, five pieces a side (Cabeza, Turrito, Flaco, Chato, Opa), Light a 180-degree turn of Dark | 1 | 07 s1 | |
| GAME-002 | Win by crushing the last enemy Cabeza, or by walking your own Cabeza to the far row | 1 | 07 s6 | |
| GAME-003 | Two action points a turn; costs: roll 1, step 1, slide 2, any Opa move 2, push +1 | 1 | 07 s2 | |
| GAME-004 | Blocks roll over an edge N/E/S/W, swapping height and side | 1 | 07 s3 | |
| GAME-005 | Cabeza steps one square any of eight ways onto an empty square, and never crushes | 1 | 07 s3 | |
| GAME-006 | **Closed corners toggle: on, the Cabeza can't step diagonally between two pieces that meet at the corner; off (default), it can** | 1 | 07 s3; 20 s1 | |
| GAME-007 | Closed corners obeyed everywhere: moves, markers, AI, check alert, safe squares, set-out, replay code, online | 1 | 01 s10 | |
| GAME-008 | Tapping the closed diagonal keeps the Cabeza chosen, plays the soft "no" and, with Why not on, shows the note | 1 | 20 s1; 04 s2 | |
| GAME-009 | Rolling onto a lone enemy Cabeza crushes it | 1 | 07 s3 | |
| GAME-010 | Pieces occupy cubes, not squares: a piece can shelter under an overhang or in an arch | 1 | 07 s1 | |
| GAME-011 | Odd-shaped pieces may not sweep through others while rolling | 1 | 07 s3 | |
| GAME-012 | A piece caught in a narrow arch can't pivot | 1 | 20 s4.1; 07 s3 | |
| GAME-013 | Orthogonal slide law | 1 | 07 s3; 05 s1.3 | |
| GAME-014 | Diagonal slide law, independent of the orthogonal one, never shoves | 1 | 07 s3; 05 s1.3 | |
| GAME-015 | Shoving law: heavier movers push lighter pieces | 1 | 07 s4 | |
| GAME-016 | Shoving choice: slides only, or slides and rolls | 1 | 05 s1.6 | |
| GAME-017 | Shoving choice: only opponents, or anyone | 1 | 05 s1.6 | |
| GAME-018 | Shoving choice: pieces behind block, or the whole line is pushed | 1 | 07 s4; 05 s1.6 | |
| GAME-019 | X on the square while dragging a push that is refused only for being diagonal | 4 | 07 s10; 02 s7.1 | |
| GAME-020 | Cantilever pivot law: quarter turn on one standing cube | 1 | 07 s3 | |
| GAME-021 | Pivot at the board's edge: over the board, swing past, stop past | 1 | 07 s3; 05 s1.7 | |
| GAME-022 | Three actions per turn law | 1 | 05 s1.3 | |
| GAME-023 | Split movement over two pieces | 1 | 01 s3.8 | |
| GAME-024 | Split movement over three pieces, one action each | 1 | 01 s3.8; 05 s1.4 | |
| GAME-025 | Punto: opener has one action fewer on the first turn; never in the standard game | 1 | 20 s4.1 | |
| GAME-026 | Missing squares, 1-5 mirrored pairs, never cutting the board | 1 | 07 s6; 05 s2.2 | |
| GAME-027 | Singularity squares: a one-square piece goes in one and out beside the other; ends the turn | 1 | 07 s5 | |
| GAME-028 | Two sets of singularities; the player picks which exit | 1 | 07 s5; 05 s2.4 | |
| GAME-029 | Exit from any other singularity (option) | 1 | 07 s5 | |
| GAME-030 | Turritos and Cabezas can be pushed into a singularity | 1 | 07 s4 | |
| GAME-031 | One or two Cabezas a side; losing one of two isn't the end | 1 | 07 s6 | |
| GAME-032 | Every game waits for Begin; side and first mover chosen in setup | 1 | 01 s2.1; 01 s2.2 | |
| GAME-033 | Turn stays open while the piece (or another, with split) can still move, then passes by itself | 1 | 01 s3.6; 07 s6 | |
| GAME-034 | End the turn early: hold the moved piece, End turn button, or menu | 1 | 01 s3.7 | |
| GAME-035 | First-time "you still have actions left" question | 4 | 01 s3.7; 03 s4.4 | |
| GAME-036 | Going out and coming back refunds the points | 1 | 01 s3.6 | |
| GAME-037 | A turn that changes nothing isn't a turn; no passing | 1 | 01 s3.7; 20 s4.1 | |
| GAME-038 | No legal move at all: hand the turn over quietly and log it | 7 | 20 s6; 01 s3.7 | |
| GAME-039 | Net-zero void must also check that nothing was crushed | 7 | 01 s3.7 | |
| GAME-040 | Undo move: one step back, points refunded, mid-turn or into the last turn | 1 | 01 s5 | |
| GAME-041 | Undo turn: the whole last turn, past the computer's reply | 1 | 01 s5 | |
| GAME-042 | Undo a win or an ended game | 1 | 01 s5 | |
| GAME-043 | Drag a piece back to take back the turn in progress | 1 | 01 s5; 02 s7.3 | |
| GAME-044 | Online, only your own unfinished turn can be undone | 1 | 01 s5; 03 s10.4 | |
| GAME-045 | Redo | 8 | 01 s5 | |
| GAME-046 | Undo rewinds the computer's memory too | 7 | 01 s5 | |
| GAME-047 | Check alert: lists enemy pieces that could crush your Cabeza next turn | 1 | 01 s4; 03 s5.3 | |
| GAME-048 | Check alert marks safe squares green and advises | 1 | 03 s5.3 | |
| GAME-049 | Turn is held if your own move leaves the Cabeza in reach | 1 | 03 s5.3 | |
| GAME-050 | Show me: plays the attack, with its own camera, then puts the view back | 1 | 03 s5.3; 02 s4.5 | |
| GAME-051 | Check alert online says "the computer" | 7 | 03 s5.3 | |
| GAME-052 | Why not: a refused move gets an X and a one-line reason | 1 | 01 s8; 04 s2 | |
| GAME-053 | Move log with notation, copy as text | 1 | 01 s7; 03 s13.1 | |
| GAME-054 | Replay codes `ECR1`, old ones keep playing | 1 | 04 s5.1; 01 s7.1 | |
| GAME-055 | Replay played through the real rules; malformed codes refused with a plain message | 1 | 04 s5.3 | |
| GAME-056 | Old text logs readable without a code | 1 | 04 s5.4 | |
| GAME-057 | Replay player: play, pause, step, speeds 0.5-4, play on from the end | 1 | 04 s5.7; 03 s13.2 | |
| GAME-058 | Last finished game kept for replay | 1 | 04 s5.8 | |
| GAME-059 | End game by hand, no winner | 1 | 01 s2.5 | |
| GAME-060 | New Game: same setup again; after a custom win, Retain or Reconfigure | 1 | 01 s2.6; 05 s7.5 | |
| GAME-061 | Punto-only game isn't replayed with Punto | 7 | 05 s7.5 | |
| GAME-062 | Game carried across a world switch, mid-turn | 1 | 03 s9.5; 01 s2.7 | |
| GAME-063 | Hot-seat, against the computer, online: one kind of game with different players | 1 | 01 s1 | |
| GAME-064 | Online by six-letter code over a relay | 1 | 04 s8; 03 s10.4 | |
| GAME-065 | Relay was never deployed: hide online and cloud saves until it is | 7 | 20 s6 | |
| GAME-066 | Immutable positions and a typed game state instead of refs and effects | 8 | 01 s13; 20 s13 | |

## AI: The computer

| ID | Behaviour | Cat | Spec | Status |
|---|---|---|---|---|
| AI-001 | Easy: shallow, quick, forgiving, varied | 2 | 20 s9.1; 07 s8 | |
| AI-002 | Medium: deeper, checks its choice against every reply | 2 | 20 s9.1; 07 s8 | |
| AI-003 | Hard: deepest, also avoids threats it couldn't answer | 2 | 20 s9.1; 07 s8 | |
| AI-004 | Searches whole turns in a worker, best answer so far when time is up | 2 | 07 s8 | |
| AI-005 | Evaluation: route home, danger, mobility, development, wall, room to run | 2 | 07 s9 | |
| AI-006 | Sees every law, Closed corners included, in both moves and evaluation | 2 | 07 s9; 07 s8 | |
| AI-007 | Sees walk-homes and falls through singularities coming | 2 | 07 s9; 07 s8 | |
| AI-008 | Looks for forced crushes | 2 | 07 s8 | |
| AI-009 | Doesn't shuffle the same piece or walk the Cabeza every turn | 2 | 07 s8; 20 s9.2 | |
| AI-010 | Openings vary (extra chance for six turns) | 2 | 07 s8 | |
| AI-011 | First move no sooner than 500 ms, search starts at once | 2 | 01 s6 | |
| AI-012 | Thinking time capped by level, with grace on big boards | 2 | 20 s9.1 | |
| AI-013 | A change of level or an undo cancels the search | 7 | 01 s6 | |
| AI-014 | Fallback search on the main thread freezes the page | 7 | 01 s6; 01 s13 | |
| AI-015 | Threat queries for the interface: who, how, where is safe | 2 | 07 s10 | |
| AI-016 | Unfinished search depths never discard a better answer | 2 | 07 s8; 20 s9.2 | |
| AI-017 | A computer turn that nets to zero must not repeat for ever | 7 | 01 s3.7 | |
| AI-018 | Big armies weaken the computer; say so in setup | 2 | 05 s1.2; 20 s9.3 | |
| AI-019 | Strength checked by recorded matches between levels | 2 | 20 s9.3; 20 s8.2 | |
| AI-020 | Stronger play with large armies | 8 | 20 s6 | |
| AI-021 | Hint or "best move" request | 8 | 07 s10 | |

## CAM: Camera, input, motion

| ID | Behaviour | Cat | Spec | Status |
|---|---|---|---|---|
| CAM-001 | One right-handed board frame, world attached to the ground, the camera orbiting | 1 | 02 s1; 02 s3 | |
| CAM-002 | The old engine turns the board under fixed lights in some worlds | 7 | 10 s6; 13 s0.2 | |
| CAM-003 | Orbit by dragging empty space, damped | 1 | 02 s3.6 | |
| CAM-004 | Pinch zooms on the fingers; two fingers pan | 1 | 02 s3.7 | |
| CAM-005 | Wheel and trackpad zoom, pan and turn | 1 | 02 s3.8 | |
| CAM-006 | Wheel zoom anchored at the cursor | 8 | 02 s3.8 | |
| CAM-007 | Twist to turn the board; inertia | 8 | 02 s3.7; 02 s3.6 | |
| CAM-008 | Two-finger flick up or down: Player or Top view; two-finger double tap (or double right-click): full screen | 4 | 02 s3.9; 02 s3.8 | |
| CAM-009 | Player view, Top view, Room view | 1 | 02 s4.1 | |
| CAM-010 | Views fitted to the free part of the screen, clear of bars | 1 | 02 s4.2 | |
| CAM-011 | Every game opens in Top view, facing the first mover | 1 | 02 s4.3; 01 s2.2 | |
| CAM-012 | View widens when an arm hangs past the edge | 1 | 02 s4.4 | |
| CAM-013 | Free rooms: wander limits, solid things, walls slid along | 3 | 02 s3.5; 11 s13.1 | |
| CAM-014 | Tap a piece to choose it, tap a marked square to move | 1 | 02 s8; 01 s3.2 | |
| CAM-015 | Drag to slide, swipe to pivot | 1 | 02 s7.1; 02 s7.2 | |
| CAM-016 | Hold to end the turn, with a ring (long the first time) | 1 | 02 s7.4 | |
| CAM-017 | One pointer arbiter decides tap, drag, hold, orbit | 1 | 02 s6 | |
| CAM-018 | Input during a move is queued, not lost | 1 | 02 s8.1 | |
| CAM-019 | Lost pointer-ups leave a ghost finger | 7 | 20 s6 | |
| CAM-020 | Hover shows the landing (mouse only) | 4 | 02 s5.1 | |
| CAM-021 | Markers: one per legal move, stronger for a crush, one per hole exit | 1 | 02 s9 | |
| CAM-022 | Curved arrows for pivots | 1 | 02 s9.1 | |
| CAM-023 | Roll animated about the real edge, eased, weight by size | 1 | 02 s10; 02 s10.1 | |
| CAM-024 | Slides and Cabeza steps glide without tipping | 1 | 02 s10 | |
| CAM-025 | Shoved pieces move from contact, not before | 8 | 02 s10.3 | |
| CAM-026 | Falling into and rising out of a singularity shown | 8 | 02 s10.3 | |
| CAM-027 | Crushed Cabeza visibly flattened | 8 | 02 s10.3 | |
| CAM-028 | Interlocked odd shapes are pressed together instead of overlapping on screen | 3 | 02 s11 | |
| CAM-029 | Undo played backwards, step by step | 1 | 02 s10.5 | |
| CAM-030 | Pieces set by hand: drag from bench, snap, turn, put back | 1 | 02 s7.5; 05 s5.2 | |
| CAM-031 | Geometry rebuilt on every move | 7 | 02 s1.1; 02 s15 | |
| CAM-032 | Markers leak GPU memory | 7 | 02 s9 | |
| CAM-033 | Render only when something changes; one frame loop | 7 | 02 s14; 01 s13 | |
| CAM-034 | Extra WebGL contexts for the dock piece, viewer, swatches | 7 | 02 s15; 03 s7 | |
| CAM-035 | Time-based easing everywhere (several fades are per frame) | 7 | 02 s3.5; 16 s6; 13 s1.5 | |
| CAM-036 | Reduced motion: shorter moves, no flashes, calm ambience | 4 | 02 s10; 13 s6; 10 s7.2 | |
| CAM-037 | Keyboard play: choose and move a piece without a pointer | 8 | 02 s8.2; 03 s17 | |
| CAM-038 | Screen reader names and announcements | 8 | 03 s17 | |

## UI: Interface

| ID | Behaviour | Cat | Spec | Status |
|---|---|---|---|---|
| UI-001 | Status line in plain words: whose turn, thinking, you win/lose and why | 1 | 01 s2.3; 03 s4.1 | |
| UI-002 | Action points counter in each side's colour, can be hidden | 4 | 03 s4.2 | |
| UI-003 | Undo move and End turn float near the thumb | 4 | 03 s4.3 | |
| UI-004 | End turn button vanishes for some mouse users | 7 | 03 s4.3 | |
| UI-005 | Dock corner piece opens the menu; glows when it is your turn | 4 | 03 s7 | |
| UI-006 | Radial "Calm Rings" menu with the main actions | 4 | 03 s8; 04 s9.1 | |
| UI-007 | More list for rarer actions; every entry has a plain tip | 4 | 03 s8.3; 03 s8.4 | |
| UI-008 | Control bar as another layout, for phones, chosen in the menu | 4 | 03 s10 | |
| UI-009 | Layout choice remembered | 4 | 03 s1; 03 s10 | |
| UI-010 | Undo, moves and world switching stay reachable while the computer thinks | 4 | 03 s4.5 | |
| UI-011 | Corner menu: this game's laws, pieces and board, what is not standard marked | 4 | 03 s11; 04 s9.2 | |
| UI-012 | Corner menu dressed per world | 3 | 03 s11.3 | |
| UI-013 | Rules overlay: Quick, Costs, This game, Moves, Your turn, Piece guide | 4 | 04 s1 | |
| UI-014 | Rules open at the law or piece asked about | 4 | 04 s1.1; 03 s15 | |
| UI-015 | Animated move diagrams | 3 | 04 s1.7; 04 s1.9 | |
| UI-016 | Exact law texts, Closed corners included | 4 | 04 s1.6 | |
| UI-017 | About: inventors, history, credits | 4 | 03 s15 | |
| UI-018 | Piece guide card for the chosen piece, on a switch | 4 | 03 s5.1; 04 s1.11 | |
| UI-019 | Why not switch, on by default | 4 | 03 s5.2; 01 s1.1 | |
| UI-020 | Check alert card: dismiss by tap or swipe, chip to bring it back | 4 | 03 s5.3 | |
| UI-021 | Switch notes say what a switch just became | 4 | 03 s5.4 | |
| UI-022 | Masthead: El Cabeza, or Cabeza Nova as soon as anything differs | 4 | 20 s2.1; 05 s7.3 | |
| UI-023 | Masthead shrinks and fades in play; tap opens the rules | 4 | 03 s3 | |
| UI-024 | Controls fade after 4 s still; any input brings them back and still acts | 4 | 03 s6.2 | |
| UI-025 | Hide controls (H, four fingers) | 4 | 03 s6.3 | |
| UI-026 | Focus: the room dims, the board stays lit (den only so far) | 4 | 11 s15; 03 s6.1 | |
| UI-027 | Focus in every world | 8 | 06 s7.3 | |
| UI-028 | Full screen button; first tap can enter; a refusal is remembered | 4 | 03 s6.1; 06 s6 | |
| UI-029 | Other realities button needs a second tap within 3 s | 4 | 03 s6.1 | |
| UI-030 | Win card with what to do next | 4 | 03 s9.4; 01 s2.4 | |
| UI-031 | Volume sliders, vertical, one per channel and one for all | 4 | 03 s14 | |
| UI-032 | A master volume of 0 doesn't survive a reload | 7 | 03 s1 | |
| UI-033 | Now-playing strip and music chip | 4 | 03 s14 | |
| UI-034 | Save and carry: file, and code when a server exists | 4 | 03 s13.3; 04 s7 | |
| UI-035 | Saved file leaks the cloud write token | 7 | 04 s7 | |
| UI-036 | Save errors found by matching English words | 7 | 03 s13.3 | |
| UI-037 | English, Spanish (Argentina), Vietnamese, switched live | 4 | 04 s10; 20 s10 | |
| UI-038 | Untranslated fragments; copy keyed by English sentence | 7 | 03 s16; 20 s10 | |
| UI-039 | Keys: Ctrl+Z, H, F, R, Esc, arrows in menus | 4 | 03 s17 | |
| UI-040 | Escape closes the topmost thing only | 4 | 03 s17 | |
| UI-041 | Side names and swatches per world, plain "dark/light" words where needed | 4 | 20 s2.3 | |
| UI-042 | Toasts and cards can be flicked away | 4 | 03 s5.3; 14 s8 | |
| UI-043 | Safe areas, small screens, large text | 4 | 03 s2; 14 s11 | |
| UI-044 | Cards never cover the X or the piece they speak of | 4 | 03 s5.2 | |
| UI-045 | Lesson: optional first game, step by step, skippable, repeatable | 4 | 04 s4; 20 s5.4 | |
| UI-046 | Lesson marks and pictures over the board | 4 | 04 s4.4; 04 s4.5 | |
| UI-047 | Lesson's coach character, clerk and store story | 5 | 04 s4.6 | |
| UI-048 | Tooltips on hover, never on touch alone | 4 | 03 s5.4 | |
| UI-049 | Focus trapped in dialogs, and returned after | 8 | 03 s17 | |
| UI-050 | One registry of commands and settings feeds every menu | 8 | 03 s0 | |
| UI-051 | One settings screen with everything in one place | 8 | 03 s1 | |
| UI-052 | Colour-blind safe marks: shape as well as colour for crush and safe | 8 | 13 s6; 03 s5.3 | |

## CUSTOM: Custom game

| ID | Behaviour | Cat | Spec | Status |
|---|---|---|---|---|
| CUSTOM-001 | All laws, pieces and boards open from the start | 1 | 05 s0; 20 s5.3 | |
| CUSTOM-002 | Setup sheet: opponent, pieces, rules, board, presets, one page | 1 | 05 s6; 05 s6.2 | |
| CUSTOM-003 | 18 piece kinds with name, note, picture and count per side | 1 | 05 s1.2 | |
| CUSTOM-004 | Cabeza 1-2, everything else 0-40, no army cap | 1 | 05 s1.2 | |
| CUSTOM-005 | **Closed corners switch in the rules list, with its note and a small picture** | 1 | 05 s1.3 | |
| CUSTOM-006 | All rules on or off at once | 1 | 05 s1.4 | |
| CUSTOM-007 | Dependent rules follow each other and say why | 1 | 05 s1.4; 05 s1.8 | |
| CUSTOM-008 | Shoving and pivot open their own sub-settings | 1 | 05 s1.6; 05 s1.7 | |
| CUSTOM-009 | Opponent, side and level chosen here too | 1 | 05 s6.2; 03 s9.1 | |
| CUSTOM-010 | Board 6-20 each way, quick sizes 8, 10, 12 | 1 | 05 s2.1 | |
| CUSTOM-011 | Size written width x length everywhere | 7 | 05 s2.1 | |
| CUSTOM-012 | Missing squares: count, random or picked by hand | 1 | 05 s2.5; 05 s2.6 | |
| CUSTOM-013 | Singularities: one or two sets, random or by hand | 1 | 05 s2.4; 05 s2.6 | |
| CUSTOM-014 | Spots checked: back rows, spacing, path kept open | 1 | 05 s2.2 | |
| CUSTOM-015 | A hole may touch its own partner on short boards | 7 | 05 s2.2 | |
| CUSTOM-016 | Picker labelled for the wrong side | 7 | 14 s7.5 | |
| CUSTOM-017 | Pick squares on the real board | 8 | 05 s2.6 | |
| CUSTOM-018 | Shuffled start, always symmetric | 1 | 05 s3.3 | |
| CUSTOM-019 | Anywhere in your half | 1 | 05 s3.6; 05 s3.1 | |
| CUSTOM-020 | Anomaly: deals the same pieces a new opening each tap | 1 | 05 s3.6; 10 s8.2 | |
| CUSTOM-021 | Anomaly ignores Anywhere in your half | 7 | 05 s3.6 | |
| CUSTOM-022 | Openings leave no Cabeza in immediate danger | 1 | 05 s3 | |
| CUSTOM-023 | Pieces placed by hand, mirrored for the other side | 1 | 05 s5 | |
| CUSTOM-024 | Set-out tools: Undo, Put back, Turn, Standard, Same as last time, My half | 1 | 05 s5.3 | |
| CUSTOM-025 | Bench shows what is left; Begin explains why it waits | 1 | 05 s5.2; 05 s5.3 | |
| CUSTOM-026 | Doesn't fit: say so at once, offer fixes | 1 | 05 s4 | |
| CUSTOM-027 | Presets saved by name, shared by all worlds | 1 | 05 s7.1 | |
| CUSTOM-028 | Last five games' rules, star to keep one | 1 | 05 s7.1 | |
| CUSTOM-029 | Suggested preset names | 1 | 05 s7.2 | |
| CUSTOM-030 | Keep these rules, from a running game | 1 | 04 s6; 05 s7 | |
| CUSTOM-031 | Last setup remembered as a draft | 1 | 05 s7.1; 03 s1 | |
| CUSTOM-032 | Piece viewer: the still grows into a turning model | 3 | 05 s6.3; 11 s21.3 | |
| CUSTOM-033 | Sheet dressed per world, same content | 3 | 05 s6.4 | |
| CUSTOM-034 | Singularity sphere as another way into the same sheet | 3 | 05 s8; 10 s8.3 | |
| CUSTOM-035 | Sphere's fast full-screen strobe | 7 | 05 s8.3 | |
| CUSTOM-036 | Buying rules in Lluvia, order forms, locked extras | 5 | 12 s2.6; 14 s7.5 | |
| CUSTOM-037 | Seeded setups that can be shared as a link | 8 | 05 s3.3 | |
| CUSTOM-038 | Live preview of the opening while choosing | 8 | 05 s6.2 | |
| CUSTOM-039 | Reopen the custom game from a replay code | 8 | 04 s5.1 | |

## WORLD: The twenty places

| ID | Behaviour | Cat | Spec | Status |
|---|---|---|---|---|
| WORLD-001 | All 20 worlds free to enter from the first minute | 1 | 20 s3; 11 s19 | |
| WORLD-002 | World picker with stills, names, one line each, "You are here" | 4 | 11 s19 | |
| WORLD-003 | Change world mid-game and keep the game | 1 | 20 s3.3; 03 s9.5 | |
| WORLD-004 | A live picture of each world in the picker | 8 | 11 s26 | |
| WORLD-005 | Shared wooden set: board, blocks, inlays (den, store, Parrish) | 3 | 11 s5; 11 s6 | |
| WORLD-006 | Neutral missing square and singularity for worlds without their own | 3 | 10 s3.2 | |
| WORLD-007 | Two sets of singularities told apart on every board | 7 | 11 s26 | |
| WORLD-008 | Den: wood-panelled room of 1975, conversation pit, board on a mosaic table | 3 | 11 s1; 11 s8 | |
| WORLD-009 | Den: fire, clock on real time, rain at the glass door, steam | 3 | 11 s8.5; 11 s8.6; 11 s11 | |
| WORLD-010 | Den: walls and sofas step aside for the camera | 3 | 11 s13.3 | |
| WORLD-011 | Den: lamps set the lights low | 3 | 11 s15 | |
| WORLD-012 | Den: stereo with a lid, record and 8-track you can visit | 3 | 11 s10; 11 s14.1 | |
| WORLD-013 | Den: television whose dial picks a world | 3 | 11 s12 | |
| WORLD-014 | Den: leaflet and box open the rules; the book can be looked at | 3 | 11 s14 | |
| WORLD-015 | Den: room rebuilt whole on a board size change | 7 | 11 s26 | |
| WORLD-016 | Den: haunting, phone call, drive, hall, void, ending | 5 | 11 s25 | |
| WORLD-017 | Futuris: luminous lattice, glossy dark slab, tinted goal rows | 3 | 10 s3 | |
| WORLD-018 | Futuris: layered glass pieces, cyan against orange | 3 | 10 s4 | |
| WORLD-019 | Futuris: reticle marker that locks on | 3 | 10 s5 | |
| WORLD-020 | Futuris: ripple through the grid lines on landing, by weight | 3 | 10 s7.1 | |
| WORLD-021 | Futuris: arcs, floor wave, crawling mass, x-ray and voxel passes | 3 | 10 s7.2 | |
| WORLD-022 | Futuris: ambient timers double after New Game | 7 | 10 s7.2 | |
| WORLD-023 | Futuris: tube faults on the title and panels, with off / subtle / full | 3 | 10 s8.5 | |
| WORLD-024 | Futuris: bright inverted flashes | 7 | 10 s8.5 | |
| WORLD-025 | Futuris: black and white board as a choice | 8 | 10 s3.1 | |
| WORLD-026 | Futuris: summons that must be answered before play | 5 | 10 s10 | |
| WORLD-027 | Futuris: singularity bending the lattice as spectacle | 8 | 10 s10 | |
| WORLD-028 | Cromo: polished black stone, engraved grid, steel pieces, studio light | 3 | 12 s1.1; 12 s1.4; 12 s1.5 | |
| WORLD-029 | Cromo: light sweeps the board; ring on landing | 3 | 12 s1.6 | |
| WORLD-030 | Lluvia: neon city in the rain behind the board, billboards, puddles | 3 | 12 s2.1; 12 s2.5 | |
| WORLD-031 | Lluvia: rain, ripples, thunder and lightning | 3 | 12 s2.4 | |
| WORLD-032 | Lluvia: second renderer and hundreds of objects | 7 | 12 s2.5 | |
| WORLD-033 | Lluvia: descent into the city, optional and skippable | 3 | 12 s2.6 | |
| WORLD-034 | Luna: moon ground continuous with the board, Earth and stars | 3 | 12 s3.3; 12 s3.4 | |
| WORLD-035 | Luna: pieces are base buildings, glass-domed Cabeza with people | 3 | 12 s3.5 | |
| WORLD-036 | Luna: corridors join each side's buildings and re-route each move | 3 | 12 s3.6 | |
| WORLD-037 | Luna: dust banks and lunar-gravity dust | 3 | 12 s3.3; 12 s3.7 | |
| WORLD-038 | Luna: rover that wanders, stops and samples | 3 | 12 s3.9 | |
| WORLD-039 | Luna: ground recomputed on the main thread after each move | 7 | 12 s3.3 | |
| WORLD-040 | Luna: props stand on big boards | 7 | 12 s3.8 | |
| WORLD-041 | City: pieces are buildings in a living city | 3 | 13 s1.7; 13 s1.9 | |
| WORLD-042 | City: five hours of the day on a clock you can set | 3 | 13 s1.4 | |
| WORLD-043 | City: windows lit by a plan, going dark over a long night | 3 | 13 s1.7; 13 s1.5 | |
| WORLD-044 | City: lots, traffic and people on the board keep clear of pieces | 3 | 13 s1.6; 13 s1.9 | |
| WORLD-045 | City: chosen hour forgotten on reload | 7 | 20 s6 | |
| WORLD-046 | City and Noir: lens through buildings in the way | 3 | 13 s0.3 | |
| WORLD-047 | Noir: wet black-and-white 1940s street, one red neon sign | 3 | 13 s2.1; 13 s2.5 | |
| WORLD-048 | Noir: one period car at a time, never where a piece stands | 3 | 13 s2.7 | |
| WORLD-049 | Noir: moon, searchlights, El train, steam, lightning, film grain | 3 | 13 s2.6 | |
| WORLD-050 | Noir: 15-20 draws a piece | 7 | 13 s2.5 | |
| WORLD-051 | Parrish: board and world repainted as an oil painting, 8 paintings a second | 3 | 13 s3.5 | |
| WORLD-052 | Parrish: two looks, Orinoco and Watermark, as two worlds | 3 | 13 s3.2 | |
| WORLD-053 | Parrish: own markers, painted masthead and menus | 3 | 13 s3.3; 13 s3.6 | |
| WORLD-054 | Parrish: too heavy for weak laptops | 7 | 13 s3.5 | |
| WORLD-055 | Plano: white line city on cyanotype blue, moving traffic | 3 | 16 s1; 16 s6 | |
| WORLD-056 | Plano: drawn elevations, rotunda Cabeza, red-pencil marks | 3 | 16 s4; 16 s5 | |
| WORLD-057 | Plano: lettering and edge bubbles read from both sides | 3 | 16 s3; 16 s6 | |
| WORLD-058 | Plano: second offset grid | 7 | 16 s3 | |
| WORLD-059 | Store: Big Glutts, 1975, board on a display table | 3 | 14 s1; 14 s3 | |
| WORLD-060 | Store: clock, flickering tube, TV newscast with joke headlines | 3 | 14 s3.7 | |
| WORLD-061 | Store: slow pan of the aisle before the first game | 3 | 14 s5 | |
| WORLD-062 | Store: box lid, flyer, torn newspaper rules, order form | 3 | 14 s7.2; 14 s7.3; 14 s7.5 | |
| WORLD-063 | Store: clerk, purchases, countdown, revisited shop | 5 | 14 s8 | |
| WORLD-064 | Lab: nine art directions over the same game, switched live | 3 | 15 s0; 15 s16 | |
| WORLD-065 | Lab: Monolith, board chiselled into a rock plain at dusk | 3 | 15 s2; 15 s5 | |
| WORLD-066 | Lab: Monolith pieces, each its own rough-cut stone; hearth markers | 3 | 15 s6; 15 s7.1 | |
| WORLD-067 | Lab: Monolith's light contradicts its moon | 7 | 15 s5.6 | |
| WORLD-068 | Lab: the eight constructed looks' boards, grounds, pieces, marks | 3 | 15 s10; 15 s11; 15 s12; 15 s13 | |
| WORLD-069 | Lab: in-game read-out in nine dresses | 3 | 15 s15 | |
| WORLD-070 | Make your own look from the Lab's parameters | 8 | 15 s9 | |
| WORLD-071 | Landing effect in each world, sized by weight | 3 | 12 s0.3; 06 s7.4 | |
| WORLD-072 | Move marker in each world, crush told apart by shape | 3 | 06 s7.2; 16 s5 | |
| WORLD-073 | Worlds told of real events instead of polling meshes | 8 | 06 s7.4 | |
| WORLD-074 | Board and world follow any size from 6 to 20 | 7 | 12 s0.3; 20 s6 | |
| WORLD-075 | Old colour and light values converted for the current three.js | 7 | 12 s0.2; 15 s1; 10 s2.1 | |
| WORLD-076 | Lights and shadows that agree with the visible sun, moon or lamps | 8 | 15 s5.6 | |

## AUDIO: Sound

| ID | Behaviour | Cat | Spec | Status |
|---|---|---|---|---|
| AUDIO-001 | Audio starts at the first gesture and never breaks the game without it | 1 | 10 s9.1; 11 s17.1 | |
| AUDIO-002 | One shared mixer: world channels, master, squared once | 8 | 06 s7.5; 20 s4.5 | |
| AUDIO-003 | Channels per world, remembered between worlds | 4 | 06 s7.5 | |
| AUDIO-004 | Cue for select, deselect, blocked, roll, slide, land, push, crush, win | 3 | 06 s7.5 | |
| AUDIO-005 | Landing sound follows the piece's weight and contact face | 3 | 11 s17.5 | |
| AUDIO-006 | Cabeza and slides glide, no knock | 3 | 11 s17.5 | |
| AUDIO-007 | Ambience fades in at Begin, winds down at the end, back on undo | 3 | 10 s9.2; 12 s0.3 | |
| AUDIO-008 | Un-muting after the end undoes the wind-down | 7 | 12 s0.3; 13 s0.4 | |
| AUDIO-009 | Closeness changes the ambience | 3 | 10 s9.3; 06 s7.5 | |
| AUDIO-010 | Tension moves the ambience: only Futuris ever got it | 8 | 06 s7.5 | |
| AUDIO-011 | Muted while the tab is hidden, the player's own mute kept | 1 | 06 s5 | |
| AUDIO-012 | Futuris: hum, sparks and misfires, all synthesised | 3 | 10 s9.3; 10 s9.4 | |
| AUDIO-013 | Futuris: glass landing, bell and collapse into the sphere | 3 | 10 s9.5; 10 s9.7 | |
| AUDIO-014 | Futuris: crackle timers running at zero volume | 7 | 10 s9.3 | |
| AUDIO-015 | Den: recorded fire, ticking clock, hourly melody | 3 | 11 s17.2; 11 s17.3 | |
| AUDIO-016 | Den: records and 8-tracks, choose, pause, next | 3 | 11 s10; 11 s17.4 | |
| AUDIO-017 | Store: ceiling-speaker muzak, far-off shoppers, register | 3 | 14 s6.4; 14 s6.5 | |
| AUDIO-018 | Cromo: recorded damped steel | 3 | 12 s1.7 | |
| AUDIO-019 | Lluvia: pad score, rain, far strings | 3 | 12 s2.7 | |
| AUDIO-020 | Luna: inside of the base, far radio | 3 | 12 s3.10 | |
| AUDIO-021 | City: real street recordings by hour, horns | 3 | 13 s1.10 | |
| AUDIO-022 | Noir: rain with its own slider, V8, siren, typewriter and door knocks | 3 | 13 s2.8 | |
| AUDIO-023 | Parrish: vocal stabs, lower for bigger pieces; soundtrack | 3 | 13 s3.7 | |
| AUDIO-024 | Parrish: owner's rights to the songs to be confirmed before publishing | 7 | 13 s3.7 | |
| AUDIO-025 | Parrish: leaving waits for the outro | 7 | 13 s3.7 | |
| AUDIO-026 | Plano: pencil, ruler, stamp, street outside | 3 | 16 s7 | |
| AUDIO-027 | Monolith: recorded stone, heavy landings, echo | 3 | 15 s8 | |
| AUDIO-028 | Lab: eight synthesised voices | 3 | 15 s14 | |
| AUDIO-029 | Credits for recordings shown | 4 | 13 s2.8; 06 s7.1 | |
| AUDIO-030 | Never two musics at once, also across a world change | 1 | 20 s4.5; 06 s8 | |
| AUDIO-031 | Audio cached and streamed, only the current world's | 7 | 13 s4 | |
| AUDIO-032 | Captions for ambience | 8 | 14 s8 | |

## APP: Shell, platform, housekeeping

| ID | Behaviour | Cat | Spec | Status |
|---|---|---|---|---|
| APP-001 | Title screen: Begin or Continue, languages, Other realities | 4 | 04 s11; 20 s4.6 | |
| APP-002 | Every world's unfinished game kept and resumed | 1 | 06 s3 | |
| APP-003 | Only some worlds kept their game | 7 | 06 s3 | |
| APP-004 | Back asks before leaving, and keeps the game | 4 | 06 s4 | |
| APP-005 | Links: world, theme, lang, join, restore, nova, time, quality | 4 | 06 s2 | |
| APP-006 | Old page names forwarded | 4 | 06 s1; 20 s12 | |
| APP-007 | One app with lazily loaded worlds, loading note, retry on failure | 8 | 06 s5 | |
| APP-008 | World disposed fully on leaving | 7 | 06 s8; 13 s5 | |
| APP-009 | Old settings, presets and last game imported once | 4 | 20 s12; 04 s13 | |
| APP-010 | Every storage read survives blocked storage | 1 | 01 s1.1; 03 s1 | |
| APP-011 | One versioned settings document | 8 | 03 s1 | |
| APP-012 | Installable (manifest, icons, full screen) | 4 | 06 s1 | |
| APP-013 | Offline play with a service worker (none existed) | 8 | 20 s11 | |
| APP-014 | Android wrapper: keep awake, keyboard height, back, update note | 4 | 06 s6; 20 s11 | |
| APP-015 | Screen kept awake in play, released after 10 idle minutes | 4 | 06 s6 | |
| APP-016 | Phone keyboard never covers the field being typed in | 4 | 06 s6 | |
| APP-017 | Page menu and text selection suppressed over the game | 4 | 06 s6; 02 s3.8 | |
| APP-018 | Quality tier picked by device, overridable | 4 | 11 s22 | |
| APP-019 | Governor: even 30 fps first, then shadows, then pixels | 1 | 20 s7.2; 04 s12 | |
| APP-020 | Lost graphics context recovered without losing the game | 7 | 20 s6 | |
| APP-021 | Going full screen kills the picture on some phones | 7 | 20 s6; 04 s12 | |
| APP-022 | No-WebGL message | 4 | 04 s12 | |
| APP-023 | Shadows redrawn only when a caster moves | 7 | 02 s14; 14 s9 | |
| APP-024 | Textures and geometry baked or shared, few draws | 7 | 10 s11; 12 s3.12; 13 s5; 14 s9; 15 s17 | |
| APP-025 | Web fonts self-hosted; canvas lettering redrawn once loaded | 7 | 11 s26; 10 s8.1 | |
| APP-026 | Canvas signs redrawn on a language change | 7 | 20 s6 | |
| APP-027 | Typed world contract | 8 | 06 s7 | |
| APP-028 | Automated checks: rules, AI, browser play, touch, 20 worlds | 1 | 20 s8 | |
| APP-029 | fps read-out | 4 | 06 s2 | |
| APP-030 | Story engine: journey, unlocks, clerk, realities gate, summons | 5 | 04 s14; 20 s5.3 | |
| APP-031 | Masthead hold that swaps den and Futuris | 5 | 06 s5 | |
| APP-032 | Story and tour links, restart story | 5 | 06 s2 | |
| APP-033 | Commercial, comic, special orders and their pictures | 5 | 14 s8; 11 s25 | |
| APP-034 | Twelve page bundles, worker inlined as text, module copies | 6 | 06 s1 | |
| APP-035 | Arrow, menu, marker and Cabeza trial pages and their switches | 6 | 06 s2; 13 s6 | |
| APP-036 | Test hooks on `window` | 6 | 11 s25; 20 s8.7 | |
| APP-037 | Window events as a message bus | 6 | 03 s1 | |
| APP-038 | Empty audio methods and unused theme hooks | 6 | 06 s7.5; 06 s7.6 | |
| APP-039 | CSS overrides fought with `!important` | 6 | 13 s3.6 | |
| APP-040 | Legacy sound, fit and shove formats beyond one import | 6 | 03 s1; 03 s12 | |
| APP-041 | Fallbacks for devices without WebGL2 | 6 | 13 s3.5 | |
| APP-042 | Removed features that must stay out (Elementarism, move costs, wheel flick and so on) | 6 | 20 s5.1 | |
