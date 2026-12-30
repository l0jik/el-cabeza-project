# The computer opponent

## How it works

It plays whole turns, not single moves. For the side to move it lists every turn the points allow, scores the board after each, and looks at the best ones deeper: one turn ahead, then two, then three, until its time is up. Alpha-beta pruning skips what cannot matter. Medium and Hard follow only the best few turns at each step (8 and 12, three times as many for their own first turn); Easy follows all.

A board's score counts how close each Cabeza is to its far row, which Cabezas could be crushed next turn, how freely the pieces can move and, for the higher levels, how well the blocks guard. A little chance and a dislike of moving the same piece again keep games from repeating.

In rich rulesets there may be time for only one turn of look-ahead. Medium and Hard then check their choice exactly: does it let the other side win at once? Hard also asks whether it allows a threat with no answer.

It runs in a worker (`src/ai/worker.ts`), off the page's own thread.

## What was kept, what changed

The search, the scoring terms, the weights and each level's time are the original game's. With the same dice and no clock both choose the same turn in every position compared (`tests/search.test.ts`), score boards alike to the last bit and list the same turns in the same order (`tests/ai-core.test.ts`).

What is new is the cost. Boards are flat integer arrays, moves are made and taken back in place, and a board already scored is not scored again.

One mistake of the original is put right. It overlooked crushes made by a **diagonal slide through a black hole**, so the check alert could stay silent and an unsafe square could be called safe. Only games with both laws are affected. `tests/threats.test.ts` compares the new answer with trying every move of every block on 1,112 boards: no difference.

## Speed

Measured in Node 22 on 4 cores of a shared Xeon at 2.1 GHz, with other work running (load 2 to 3). Eight fixed boards for each line, the same for both engines. "Rich" is 10 x 10 with three points a turn, turns shared by two pieces, slides, pivots and shoving. Run it again with `node --import ./scripts/engines.mjs scripts/ai-bench.ts`.

With each level's real time. A board the new one looks up instead of scoring again is not counted.

| Rules, level | Turns ahead, old | new | Scored per second, old | new | Answer after, old | new |
|---|--:|--:|--:|--:|--:|--:|
| Classic, Easy (before it was held to two turns) | 2.9 | 3.0 | 32,467 | 66,616 | 265 ms | 54 ms |
| Classic, Medium | 4.1 | 5.9 | 30,293 | 63,097 | 1,112 ms | 1,012 ms |
| Classic, Hard | 4.5 | 6.0 | 29,946 | 60,688 | 2,484 ms | 2,396 ms |
| Rich, Easy | 1.0 | 1.0 | 2,733 | 6,129 | 202 ms | 42 ms |
| Rich, Medium | 1.0 | 1.9 | 3,081 | 21,069 | 563 ms | 816 ms |
| Rich, Hard | 1.0 | 2.4 | 3,101 | 20,569 | 2,276 ms | 1,834 ms |

The same choice, with no clock:

| Rules, level | Turns ahead | Old | New | Times faster |
|---|--:|--:|--:|--:|
| Classic, Easy | 2 | 46 ms | 12 ms | 4.0 |
| Classic, Medium | 4 | 567 ms | 92 ms | 6.2 |
| Classic, Hard | 4 | 1,091 ms | 169 ms | 6.5 |
| Rich, Easy | 1 | 211 ms | 13 ms | 16.9 |
| Rich, Medium | 1 | 275 ms | 19 ms | 14.7 |
| Rich, Hard | 1 | 305 ms | 24 ms | 12.9 |

## Strength

Whole classic games on the same machine, usually two at a time (load 2 to 5), at each level's real time unless it says otherwise. Games come in pairs from one opening with colours swapped; a quarter start from the standard opening, the rest from a shuffled one. Run more with `scripts/ai-match.ts`.

| First | Second | Games | Won | Lost | Drawn | Turns ahead |
|---|---|--:|--:|--:|--:|--:|
| Hard, new | Hard, old | 40 | **31** | 8 | 1 | 5.5 / 3.1 |
| Medium, new | Medium, old | 80 | 39 | 39 | 2 | 5.5 / 3.0 |
| Medium, new, a quarter of the time | Medium, old, a quarter of the time | 40 | **37** | 2 | 1 | 4.3 / 2.0 |
| Hard, new | Medium, new | 20 | **15** | 5 | 0 | 5.6 / 5.6 |
| Medium, new | Easy, three turns ahead | 60 | 29 | 30 | 1 | 5.5 / 2.9 |
| Medium, new | Easy as it is now, two turns ahead | 27 | **19** | 8 | 0 | |
| Easy as it is now | Easy, old | 40 | 21 | 15 | 4 | |
| Medium, old | Easy, old | 20 | **17** | 2 | 1 | 3.0 / 1.7 |

What this says:

- **Hard is clearly stronger than it was.**
- **Medium is as strong as it was on this machine, not stronger.** It gains little from looking further than about four turns: given eight times the time, it beat itself only 19 to 16. Looking at 16 turns a step instead of 8 made no difference either (13 to 12). On a slower machine, which the quarter-time games stand in for, the old Medium falls away and the new one does not.
- **Easy is held to two turns ahead.** The original allowed three but seldom had time for them; the new one always would, and then held Medium to a draw. At two it plays like the old Easy, and Medium beats it again.

The Medium pairing was planned as 40 games (18 to 22) and extended by 40; Medium against Easy was extended from 20 (7 to 12) to 60. All games played are counted. One Hard game was broken off when the machine stalled, and was played again.

## Not measured

- Play against people.
- Whole games under any rules but the classic ones. There the new engine looks further, but what that is worth has not been played out.
- Phones, and speed inside a browser's worker.
- Differences smaller than these numbers of games can show: in 40 games between equals, 25 to 15 is nothing unusual.
