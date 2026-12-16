# Cabeza Nova: complexity and depth study

A measurement of Cabeza Nova on a 19 x 19 board (Go's size), with Nova's
usual 10 x 10 as a baseline, played by the game's own engine
(`engine/`), for comparison with chess, Go, shogi, checkers, Othello and
Arimaa. The setup is in `config.mjs` (what was agreed, and why); nothing
here changes the game.

- `lib.mjs`: the engine driver: random legal starts, a turn's legal
  steps, the random player, the exact count of a turn's distinct end
  positions, the game's own AI as the game calls it, and the position
  sampler.
- `run.mjs`: one worker of one job until a deadline (`setup`, `status`,
  `random-19|10`, `positions-19|10`, `ai-19|10`). Results go one line per
  game or sample to `results/<job>/w<worker>.jsonl`; an AI game in
  progress is checkpointed every turn in `results/<job>/w<worker>.ckpt.json`.
- `chunk.sh <minutes> [jobs]`: four workers per job, one job after
  another, until the minutes run out. Run it again to carry on: finished
  items are skipped, a checkpointed game is resumed.
- `validate.mjs`: checks the study's code against the engine's own (the
  whole-turn count against the game's turn generator, sampled positions
  against its clash, edge and singularity tests, starts against the
  starting areas).
- `analyze.mjs`: reads every results file and writes `results/summary.json`.
- `results/setup.json`: the singularities (placed once, by the game's own
  picker, kept for every game), the engine commit, the laws.

To carry on after a restart:

    node research/complexity/run.mjs status
    research/complexity/chunk.sh 110
