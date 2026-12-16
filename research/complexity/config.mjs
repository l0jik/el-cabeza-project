/* The complexity study's setup, as agreed with the user (2026-12-16).
   Nothing here changes the game: it is the setting the game's own engine
   is driven with by lib.mjs and run.mjs.

   - Boards: 19 x 19 (the study, to match Go) and Nova's usual 10 x 10
     (the baseline).
   - Pieces: one of every kind in the roster (PIECE_META, 18 kinds) per
     side, the Cabeza included.
   - Start: each side drawn at random, legally, independently, within its
     own starting area: on 19 x 19 the three back rows the opening
     formation uses (rows 0-2 and 16-18); on 10 x 10, where 18 pieces
     can't fit three rows of 10 (0 of 200 tries), the side's half (rows
     0-4 and 5-9), what the game itself does for an army too big for its
     back three rows (user's pick). Poses: the game's set-out poses
     (placement.js setOutPoses). Nothing standing on a singularity. An
     opening where either side could end the game on its first turn is
     drawn again, as the game's own random setups do (anomaly.js
     generateAnomalySetup; user's pick): on 10 x 10, with the halves
     touching, about 2% of draws let the opener and 8% the second player;
     on 19 x 19 none (0 of 300).
   - Laws: every one on (user): orthogonal and diagonal slide; shoving on
     slides and rolls, any piece, pieces behind pushed too ("Pushed too",
     user's pick); Cantilever pivot with Stop past the edge (user's pick);
     3 actions per turn with Split movement across 3 pieces (user's pick);
     Punto (komi); Singularity squares, one set.
   - Singularities: one set (a square and its mirror), placed once at
     random by the game's own picker and kept for every game
     (results/setup.json).
   - End: only the game's own: the last Cabeza crushed, or a Cabeza's own
     move onto its goal row. No stall rule; TURN_CAP is a safety net only,
     and a game reaching it is a problem to report, not a result. */
export const LAWS = {
  slide: true,
  diagonalSlide: true,
  shoving: true,
  shoveOnRolls: true,
  shoveOwn: true,
  shoveChain: true,
  cantileverPivot: true,
  pivotPastEdge: false,
  pivotStopPastEdge: true,
  threeActions: true,
  splitMovement: true,
  splitThree: true,
  punto: true,
  blackHoleSquares: true,
  holeAnyExit: false,
};

// The standard game (user, 2026-12-16: added in place of the 10 x 10
// AI ladder, "Default rules"): Nova's own 10 x 10 game as a new game
// starts, the five standard pieces a side in the standard opening
// (rules.js initialPiecesFor), every law off (chassis resetGame): one
// piece a turn, up to two rolls; no slides, pushes, pivots or
// singularities.
export const STANDARD_LAWS = {};

export const BOARDS = {
  19: { key: "19", rows: 19, cols: 19, startRows: 3, startLabel: "the three back rows", laws: LAWS, roster: "all", start: "random", singularities: true },
  10: { key: "10", rows: 10, cols: 10, startRows: 5, startLabel: "the side's half (5 rows)", laws: LAWS, roster: "all", start: "random", singularities: true },
  std: { key: "std", rows: 10, cols: 10, startRows: 2, startLabel: "the standard opening", laws: STANDARD_LAWS, roster: "standard", start: "standard", singularities: false },
};

export const SINGULARITY_SETS = 1;
export const TURN_CAP = 5000;

// Random-player games: the raw counts. Each turn's exact whole-turn count
// is taken with probability TURN_SAMPLE_P (and always on a game's first
// turn), a turn-weighted sample.
export const RANDOM = {
  19: { games: 2000, turnSampleP: 0.01 },
  10: { games: 2000, turnSampleP: 0.02 },
  std: { games: 2000, turnSampleP: 0.02 },
};
// A whole-turn count that runs longer than this is kept as a lower bound.
export const TURN_COUNT_LIMIT_MS = 120000;

// Position-count samples (Knuth's sequential estimator).
export const POSITIONS = { 19: { samples: 4000 }, 10: { samples: 4000 }, std: { samples: 4000 } };

// The AI ladder. Players: "random" (lib.mjs randomTurn), the game's own
// AI strengths as shipped (engine/ai.js AI_DIFFICULTY), and "hard10",
// Hard given 10 s a turn (the deep rung; user's pick, for 10 x 10, now
// the standard game's).
export const PLAYERS = {
  random: { kind: "random", label: "Random" },
  easy: { kind: "ai", tier: "easy", label: "Easy" },
  medium: { kind: "ai", tier: "medium", label: "Medium" },
  hard: { kind: "ai", tier: "hard", label: "Hard" },
  hard10: { kind: "ai", tier: "hard", timeBudgetMs: 10000, label: "Hard, 10 s a turn" },
};
// (The 10 x 10 ladder of the 18-piece setup was dropped for the standard
// game's, its deep rung with it; user, 2026-12-16.)
export const AI = {
  19: { gamesPerPairing: 200, pairings: [["random", "easy"], ["easy", "medium"], ["medium", "hard"], ["easy", "hard"]] },
  std: { gamesPerPairing: 200, pairings: [["random", "easy"], ["easy", "medium"], ["medium", "hard"], ["easy", "hard"], ["hard10", "hard"]] },
};

// Workers per job (one per core); fixed, so each item has one worker.
export const WORKERS = 4;
