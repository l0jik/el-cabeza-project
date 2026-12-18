# Cabeza Nova: complexity and depth study

A measurement of Cabeza Nova, played by the game's own engine
(`engine/`), for comparison with chess, Go, shogi, checkers, Othello and
Arimaa. Three setups (`config.mjs`: what was agreed, and why; nothing
here changes the game):

- **19 x 19** (Go's size): one of every piece kind a side (18), random
  legal starts in each side's three back rows, every law on, one set of
  singularities placed once.
- **10 x 10, 18 pieces**: the same on Nova's usual board (starts in each
  side's half), as a baseline: random games and positions only (its AI
  ladder was dropped for the standard game's).
- **The standard game**: Nova's 10 x 10 game as a new game starts: the
  five standard pieces a side in the standard opening, every law off (one
  piece a turn, up to two rolls), no singularities.

Files:

- `lib.mjs`: the engine driver: starts, a turn's legal steps, the random
  player, the exact count of a turn's distinct end positions, the game's
  own AI as the game calls it, where a piece can get to on its own, and
  the position sampler.
- `run.mjs`: one worker of one job until a deadline (`setup`, `status`,
  `random-19|10|std`, `positions-19|10|std`, `ai-19|std`). A job's items
  are a shared queue (claims in `.claims/`); results go one line per game
  or sample to `results/<job>/w<worker>.jsonl`; an AI game in progress is
  checkpointed every turn in `results/<job>/w<worker>.ckpt.json` and
  resumed first by its worker.
- `chunk.sh <minutes> [jobs]`: four workers, each through the jobs in
  turn, until the minutes run out; copies `live/` (where workers write,
  not kept by git) to `results/` and commits every 30 minutes. Run it
  again to carry on: finished items are skipped, a checkpointed game is
  resumed. Killing its process stops it cleanly (workers finish the turn
  in hand and save).
- `validate.mjs [--reach] [--board=19|10|std]`: checks the study's code
  against the engine's own (whole-turn counts against the game's turn
  generator, sampled positions against its clash, edge and singularity
  tests, starts, and with `--reach` where each piece can get to).
- `analyze.mjs`: reads every results file and writes `results/summary.json`.
- `report.mjs`, `text.mjs`, `published.json`: the report page,
  `report.html`, for all three setups (`COMPLEXITY_RESULTS` and
  `COMPLEXITY_REPORT` change where it reads and writes).
- `results/setup.json`: the singularities (placed once, by the game's own
  picker, kept for every game), the engine commit, the laws, each board's
  position-count order.

To carry on after a restart:

    node research/complexity/run.mjs status
    research/complexity/chunk.sh 112
