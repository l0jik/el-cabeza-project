# Assessment and plan

The ten points the project was asked to open with. Detail is in [`spec/`](spec) (the old game's behaviour, file by file) and [`FEATURES.md`](FEATURES.md) (366 features, with a status column still to be filled in).

## 1. What the game is

Two sides, ten by ten squares, five pieces each: the **Cabeza** (a disc that steps one square any way), and four blocks that move by tipping over an edge: Turrito 1×1×1, Flaco 1×1×2, Chato 1×2×2, Opa 2×2×2. Two actions a turn, on one piece. You win by crushing the other Cabeza under a block, or by walking your own to the far row. "El Cabeza" is that game; any other rule or piece makes it "Cabeza Nova":

- 18 piece types, of 1 to 8 cubes, up to 20 of a kind.
- Laws: orthogonal and diagonal slides, shoving (three settings), cantilever pivot (three settings), three actions, split movement over two or three pieces, punto, **closed corners** (whether a Cabeza may slip diagonally between two pieces that meet at that corner), singularities (one or two linked pairs), missing squares.
- Boards from 6 to 20 squares a side in either direction, openings standard, shuffled or placed by hand, presets.
- Around it: undo and redo, hold to end a turn, check alert, piece guide, why-not explanations, move log, replays from a pasted log, autosave, three languages, two people at one board or a computer at three levels.

## 2. The worlds

Twenty: **places** Den, Ciudad, Noir, Lluvia, Luna, Big Glutts, Monolith; **materials** Futuris, Cromo, Orinoco, Watermark; **print** Plano, Swiss, Corporate Swiss, Minimal Mono, New Typography, De Stijl, Brutalist, Neo-Brutalist, Ultimate Fusion. All are kept, each to have its own geometry, light, sound, type and piece material. Nothing about a world depends on a story any more: every one is open from the start.

## 3. The computer player, and keeping its strength

A minimax search over whole turns with alpha-beta pruning, iterative deepening inside a time budget, a cache of scored positions, a crush-threat and "no way out" analysis on top, and hand-tuned weights per level. It was rebuilt on integer boards and typed arrays with incremental updates, not translated, and then held to the original:

- **Rules**: 1,289,210 moves listed by both, over 400 random games under random laws: identical, in the same order.
- **Evaluation**: 24,748 position scores and 71,790 whole turns: identical.
- **Search**: at the same depth with time to spare, the same turn is chosen in every tested position, at all three levels, in 1.3 to 6.2 times less time (`tests/search.test.ts`, on this machine).
- **Whole matches, old against new, at real time limits** ([`AI.md`](AI.md)): Hard won 31, lost 8, drew 1. Medium 39, 39 and 2, an equal; with a quarter of the time, as on a slower machine, 37, 2 and 1. Easy, held to two turns ahead so that it stays easy, 21, 15 and 4.

It runs in a worker. Taking a move back, or changing worlds, cancels it at once.

## 4. The old Three.js architecture

One 17,174-line React component held the rules' glue, the renderer, input, animation, all dialogs and the game loop; world code was a set of hooks into it. Pages were built per world (12 pages, 1.5 to 3.3 MB of script each), and changing world changed page.

## 5. What cost it performance

1. It drew continuously: in the Futuris page, frames kept coming with nothing moving (`scripts/bench.mjs`). On a battery that never stops.
2. A second live WebGL context for the spinning piece in the corner, a third for piece pictures.
3. React state changed on every pointer move and every landing, re-rendering a component of thousands of lines. (One forced layout this caused, which its notes call "the biggest single stall of a move" on a slow phone, had already been fixed there.)
4. Eight meshes and materials per move marker, about 100 draws with many moves; dashes, debris and glass layers each their own mesh.
5. Pointer picking by testing every triangle of every piece.
6. Allocation and disposal in every effect, so garbage collection landed on the landing.
7. Danger, crush lines and escapes: three full searches on the main thread at each render.
8. Blurred panels over a moving canvas, endless shadow animations, layout polling.

## 6. Chances taken

One page and one renderer with worlds loaded when visited; a board that draws only when something moves; picking computed from the rules' own cubes; markers as a single instanced draw; the danger analysis in its own worker; rule diagrams played by the real rules; one settings registry behind menu, shortcuts and tooltips.

## 7. The new architecture

```
core/          rules on integers: poses, positions, moves. No DOM, no three.js
game/          match, undo, records, options, set-out, why-not, threats
ai/            search and evaluation; worker + client
scene/         renderer, camera, table of pieces, markers, picking, the world contract
worlds/        one folder each, behind that contract
interaction/   pointer and touch sorted into intentions
audio/         engine; worlds only supply a voice
app/           the session: who may do what, when; settings
ui/            Preact, reading the session's signals
```

Each layer knows only those above it in this list, apart from `app`, which joins them. Three libraries run in the page: three.js, Preact and Preact signals. The rest of `dependencies` is font files, loaded by the worlds that use them.

## 8. Look and interface

One interface, dressed by each world's own type, colours and corner radius: a high-contrast display face for names and a plain sans for everything read. Quiet: a name, two buttons and a turn bar round the board; the rest one press away. Controls fade when nobody steers. Movement is spring-driven and short, and calms down when the device asks.

## 9. Phases

| Phase | State |
|---|---|
| 1 Discovery and specification | done |
| 2 Technical foundation | done |
| 3 Game and computer player, verified | done |
| 4 Worlds | all twenty built and played; small gaps listed in FEATURES.md |
| 5 Interface | done |
| 6 Polish and optimisation | done as far as software drawing can show; needs real devices |
| 7 Validation | done on one machine, see TESTING.md; real devices, other browsers and listening outstanding |

## 10. Questions for the owner

None stopped the work. The first is answered; the others have a default in place:

1. **A side with no legal move** when its turn comes has lost: the owner's decision. The old game passed the turn, and had no rule for neither side being able to move. An old replay in which somebody passed now ends at that point.
2. **A diagonal slide through a singularity** can crush a Cabeza without the old game's check alert noticing. Here it is noticed, a deliberate departure, checked against trying every move on 1,112 boards.
3. **Online play** existed in code, relay included, but was never deployed (its address is a placeholder), so it is left out rather than shown as a dead end. Is it wanted in the first release?
4. **Cloud saves** likewise; a save file does the job for now.
