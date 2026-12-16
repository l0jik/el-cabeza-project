/* Reads every results file of the complexity study and writes
   results/summary.json: the numbers the report is made from.

     node research/complexity/analyze.mjs

   Definitions (as in the report):
   - Step options: the legal single steps open to the player to move at
     each point of a turn (any piece the split allows, any legal move
     within the actions left), over every point of every random game.
   - Turn options: the distinct positions a whole turn can end in (every
     legal sequence of up to 3 actions over up to 3 pieces, each end
     position once, no passing), Arimaa's measure; exact counts on turns
     sampled at random (each turn with the same chance, so the average is
     over turns), the game's first turn kept apart.
   - Game-tree complexity, as Allis (1994): b^d, b the average turn
     options and d the average game length in turns: log10 = d log10 b.
     Shown too with b the geometric mean (d times the mean of log10 b),
     which a few huge turns can't pull up.
   - Positions: Knuth's estimator, the mean of the products of the
     counts, in log10, with a bootstrap 95% interval; times 2 for the side
     to move. The bound: each piece's count alone on the board, multiplied.
   - AI ladder: per pairing, wins with sides swapped; Elo from all games
     at once (Bradley-Terry, Random at 0), 95% intervals by bootstrap over
     games. A game at the turn cap or stuck is a problem, not a result. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BOARDS, AI, PLAYERS, RANDOM, POSITIONS, TURN_CAP } from "./config.mjs";
import { mulberry32 } from "./lib.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RESULTS = process.env.COMPLEXITY_RESULTS || path.join(HERE, "results");
const setup = JSON.parse(fs.readFileSync(path.join(RESULTS, "setup.json"), "utf8"));

function load(job) {
  const dir = path.join(RESULTS, job);
  const out = new Map();
  if (!fs.existsSync(dir)) return [];
  for (const f of fs.readdirSync(dir).sort()) {
    if (!f.endsWith(".jsonl")) continue;
    for (const line of fs.readFileSync(path.join(dir, f), "utf8").split("\n")) {
      if (!line.trim()) continue;
      try { const r = JSON.parse(line); out.set(r.i, r); } catch (e) { /* torn line */ }
    }
  }
  return [...out.values()].sort((a, b) => a.i - b.i);
}

const sum = (a) => a.reduce((x, y) => x + y, 0);
const mean = (a) => (a.length ? sum(a) / a.length : null);
const sd = (a) => { if (a.length < 2) return null; const m = mean(a); return Math.sqrt(sum(a.map((x) => (x - m) ** 2)) / (a.length - 1)); };
const quantile = (sorted, q) => { if (!sorted.length) return null; const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos); return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo); };
const r = (x, d = 2) => (x === null || x === undefined || !Number.isFinite(x) ? x : +x.toFixed(d));
function describe(values) {
  const s = values.slice().sort((a, b) => a - b);
  return { n: s.length, mean: r(mean(s)), sd: r(sd(s)), min: s[0] ?? null, p10: r(quantile(s, 0.1)), p25: r(quantile(s, 0.25)), median: r(quantile(s, 0.5)), p75: r(quantile(s, 0.75)), p90: r(quantile(s, 0.9)), max: s[s.length - 1] ?? null };
}
function histogram(values, edges) {
  const counts = edges.slice(0, -1).map(() => 0);
  for (const v of values) { for (let k = 0; k < edges.length - 1; k++) if (v >= edges[k] && v < edges[k + 1]) { counts[k]++; break; } }
  return { edges, counts };
}
// Wilson 95% interval for k of n.
function wilson(k, n) {
  if (!n) return null;
  const z = 1.96, p = k / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d, h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return { rate: r(p, 4), lo: r(c - h, 4), hi: r(c + h, 4) };
}
const log10MeanExp = (logs) => { const m = Math.max(...logs); return m + Math.log10(mean(logs.map((v) => 10 ** (v - m)))); };
const PHASES = ["0", "1-9", "10-49", "50-99", "100-199", "200-499", "500-999", "1000+"];
const phaseOf = (t) => (t < 1 ? "0" : t < 10 ? "1-9" : t < 50 ? "10-49" : t < 100 ? "50-99" : t < 200 ? "100-199" : t < 500 ? "200-499" : t < 1000 ? "500-999" : "1000+");

/* ---------- random-player games ---------- */
function analyzeRandom(key) {
  const games = load(`random-${key}`);
  if (!games.length) return null;
  const ok = games.filter((g) => !g.problem);
  const problems = games.filter((g) => g.problem).map((g) => ({ i: g.i, ending: g.ending, turns: g.turns }));
  const endings = {};
  games.forEach((g) => { endings[g.ending] = (endings[g.ending] || 0) + 1; });
  const lengths = ok.map((g) => g.turns);
  const darkWins = ok.filter((g) => g.winner === "dark").length;
  // Step options.
  const step = {};
  for (const k of ["1", "2", "3"]) {
    let n = 0, s = 0, ss = 0;
    for (const g of games) { n += g.steps[k][0]; s += g.steps[k][1]; ss += g.steps[k][2]; }
    step[k] = { points: n, mean: r(s / n), sd: r(Math.sqrt(ss / n - (s / n) ** 2)) };
  }
  let allN = 0, allS = 0;
  for (const g of games) for (const k of ["1", "2", "3"]) { allN += g.steps[k][0]; allS += g.steps[k][1]; }
  const stepByPhase = {};
  for (const ph of PHASES) {
    let n = 0, s = 0;
    for (const g of games) if (g.byPhase[ph]) { n += g.byPhase[ph][0]; s += g.byPhase[ph][1]; }
    if (n) stepByPhase[ph] = { turns: n, meanFirstStep: r(s / n) };
  }
  const firstHist = {};
  for (const g of games) for (const [bin, c] of Object.entries(g.firstHist)) firstHist[bin] = (firstHist[bin] || 0) + c;
  const actions = [0, 0, 0, 0];
  games.forEach((g) => g.actions.forEach((c, k) => { actions[k] += c; }));
  const stepsPerGame = ok.map((g) => g.steps["1"][0] + g.steps["2"][0] + g.steps["3"][0]);
  // Turn options: the turn-weighted sample (t > 0), and the opening.
  const samples = games.flatMap((g) => g.samples.map((s) => ({ ...s, game: g.i })));
  const later = samples.filter((s) => s.t > 0);
  const opening = samples.filter((s) => s.t === 0);
  const pos = later.map((s) => s.pos);
  const logs = later.map((s) => Math.log10(Math.max(1, s.pos)));
  const turnByPhase = {};
  for (const ph of PHASES) {
    const ss = later.filter((s) => phaseOf(s.t) === ph).map((s) => s.pos).sort((a, b) => a - b);
    if (ss.length) turnByPhase[ph] = { samples: ss.length, mean: r(mean(ss), 0), median: r(quantile(ss, 0.5), 0) };
  }
  const B = mean(pos), Bg = 10 ** mean(logs), d = mean(lengths);
  return {
    games: games.length, decided: ok.length, problems, endings,
    length: describe(lengths), lengthHist: histogram(lengths, [0, 50, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000, 3000, TURN_CAP + 1]),
    firstPlayer: { wins: darkWins, ...wilson(darkWins, ok.length), byEnding: Object.fromEntries(["crush", "goal"].map((e) => [e, { dark: ok.filter((g) => g.ending === e && g.winner === "dark").length, light: ok.filter((g) => g.ending === e && g.winner === "light").length }])) },
    stepOptions: { mean: r(allS / allN), byStep: step, byPhase: stepByPhase, firstStepHist: firstHist, stepsPerGame: describe(stepsPerGame) },
    actionsPerTurn: { one: actions[1], two: actions[2], three: actions[3], none: actions[0] },
    openingRedraws: sum(games.map((g) => g.redraws)), voidedTurnsRedrawn: sum(games.map((g) => g.voided)),
    turnOptions: {
      samples: later.length, lowerBounds: later.filter((s) => s.lowerBound).length,
      mean: r(B, 0), geometricMean: r(Bg, 0), ...Object.fromEntries(Object.entries(describe(pos)).filter(([k]) => k !== "mean")),
      log10Hist: histogram(logs, [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6]),
      byPhase: turnByPhase, winningShare: r(sum(later.map((s) => s.win || 0)) / Math.max(1, sum(pos)), 6),
      opening: { samples: opening.length, ...describe(opening.map((s) => s.pos)) },
      msPerCount: describe(samples.map((s) => s.ms)),
    },
    gameTree: {
      d: r(d, 1), b: r(B, 0), log10: r(d * Math.log10(B), 0), log10Geometric: r(d * mean(logs), 0),
      perStep: { steps: r(mean(stepsPerGame), 1), b: r(allS / allN), log10: r(mean(stepsPerGame) * Math.log10(allS / allN), 0) },
    },
  };
}

/* ---------- positions ---------- */
function analyzePositions(key) {
  const s = load(`positions-${key}`);
  if (!s.length) return null;
  const side = Math.log10(2);
  // One estimate from a field of the samples: log10 (what the count
  // allows; for the standard game, each piece where it can get to), or
  // log10All (the standard game: every placement allowed).
  function estimate(field, deadField) {
    const live = s.filter((x) => !x[deadField]).map((x) => x[field]);
    const est = log10MeanExp(live.filter(Number.isFinite)) + Math.log10(live.length / s.length);
    const rng = mulberry32(7);
    const boots = [];
    for (let b = 0; b < 1000; b++) {
      const pickN = [];
      for (let k = 0; k < s.length; k++) { const x = s[Math.floor(rng() * s.length)]; pickN.push(x[deadField] ? -Infinity : x[field]); }
      const lv = pickN.filter(Number.isFinite);
      boots.push(log10MeanExp(lv) + Math.log10(lv.length / pickN.length));
    }
    boots.sort((a, b) => a - b);
    return { live, est, lo: quantile(boots, 0.025), hi: quantile(boots, 0.975) };
  }
  const e = estimate("log10", "dead");
  const alone = setup.boards[key].aloneCounts;
  const out = {
    samples: s.length, dead: s.length - e.live.length,
    log10Arrangements: r(e.est), ci95: [r(e.lo), r(e.hi)],
    log10Positions: r(e.est + side), log10PositionsCi95: [r(e.lo + side), r(e.hi + side)],
    log10Geometric: r(mean(e.live) + side), spreadOfSamples: describe(e.live.map((v) => r(v, 3))),
    log10Bound: r(sum(alone.map((n) => Math.log10(n))) + side),
  };
  if (s.every((x) => x.log10All !== undefined)) {
    const a = estimate("log10All", "deadAll");
    const everywhere = setup.boards[key].aloneCountsEverywhere;
    out.everyPlacement = {
      log10Positions: r(a.est + side), log10PositionsCi95: [r(a.lo + side), r(a.hi + side)],
      ...(everywhere ? { log10Bound: r(sum(everywhere.map((n) => Math.log10(n))) + side) } : {}),
    };
  }
  return out;
}

/* ---------- the AI ladder ---------- */
function analyzeAi(key) {
  const cfg = AI[key];
  if (!cfg) return null; // (no ladder on this board: the 10 x 10 one was dropped)
  const games = load(`ai-${key}`);
  if (!games.length) return null;
  const pairings = {};
  for (const [A, B] of cfg.pairings) {
    const gs = games.filter((g) => g.pairing === `${A}-${B}`);
    const ok = gs.filter((g) => !g.problem);
    const aWins = ok.filter((g) => g.winnerPlayer === A).length;
    const aDark = ok.filter((g) => g.dark === A), aLight = ok.filter((g) => g.light === A);
    const w = wilson(aWins, ok.length);
    const elo = (p) => (p <= 0 ? -Infinity : p >= 1 ? Infinity : 400 * Math.log10(p / (1 - p)));
    const ms = (pl) => mean(gs.flatMap((g) => [g.dark === pl ? g.msPerTurn.dark : null, g.light === pl ? g.msPerTurn.light : null]).filter((x) => x !== null));
    const dep = (pl) => mean(gs.flatMap((g) => [g.dark === pl ? g.depth.dark : null, g.light === pl ? g.depth.light : null]).filter((x) => x !== null));
    pairings[`${A}-${B}`] = {
      A, B, games: gs.length, decided: ok.length, problems: gs.filter((g) => g.problem).map((g) => ({ i: g.i, ending: g.ending, turns: g.turns })),
      aWins, bWins: ok.length - aWins, aWinRate: w, sweep: ok.length > 0 && (aWins === 0 || aWins === ok.length), eloAminusB: w ? { est: r(elo(w.rate), 0), lo: r(elo(w.lo), 0), hi: r(elo(w.hi), 0) } : null,
      aAsFirst: wilson(aDark.filter((g) => g.winnerPlayer === A).length, aDark.length), aAsSecond: wilson(aLight.filter((g) => g.winnerPlayer === A).length, aLight.length),
      firstPlayerWins: wilson(ok.filter((g) => g.winner === "dark").length, ok.length),
      endings: { crush: ok.filter((g) => g.ending === "crush").length, goal: ok.filter((g) => g.ending === "goal").length },
      length: describe(ok.map((g) => g.turns)),
      msPerTurn: { [A]: r(ms(A), 0), [B]: r(ms(B), 0) }, depth: { [A]: r(dep(A)), [B]: r(dep(B)) },
    };
  }
  const ok = games.filter((g) => !g.problem);
  // Bradley-Terry by MM (Hunter 2004), Random fixed at 0 Elo.
  const players = [...new Set(cfg.pairings.flat())];
  // (A half win to each side of each pairing, a weak prior, keeps a
  // pairing won every time from sending the fit to infinity; such a
  // pairing is flagged, its Elo a lower bound.)
  function fit(gs) {
    const wins = Object.fromEntries(players.map((p) => [p, 0]));
    const n = {};
    for (const [a, b] of cfg.pairings) {
      wins[a] += 0.5; wins[b] += 0.5;
      const k = [a, b].sort().join("|");
      n[k] = (n[k] || 0) + 1;
    }
    for (const g of gs) {
      const [a, b] = [g.A, g.B];
      wins[g.winnerPlayer]++;
      const k = [a, b].sort().join("|");
      n[k] = (n[k] || 0) + 1;
    }
    let s = Object.fromEntries(players.map((p) => [p, 1]));
    for (let it = 0; it < 2000; it++) {
      const next = {};
      for (const p of players) {
        let den = 0;
        for (const q of players) { if (q === p) continue; const k = [p, q].sort().join("|"); if (n[k]) den += n[k] / (s[p] + s[q]); }
        next[p] = den ? Math.max(1e-9, wins[p] / den) : s[p];
      }
      const z = next[players[0]] || 1;
      s = Object.fromEntries(players.map((p) => [p, next[p] / z]));
    }
    const base = s.random ?? s[players[0]];
    return Object.fromEntries(players.map((p) => [p, 400 * Math.log10(s[p] / base)]));
  }
  const point = fit(ok);
  const rng = mulberry32(11);
  const boots = Object.fromEntries(players.map((p) => [p, []]));
  for (let b = 0; b < 300; b++) {
    const sample = [];
    for (const pr of cfg.pairings) {
      const gs = ok.filter((g) => g.pairing === `${pr[0]}-${pr[1]}`);
      for (let k = 0; k < gs.length; k++) sample.push(gs[Math.floor(rng() * gs.length)]);
    }
    const f = fit(sample);
    players.forEach((p) => boots[p].push(f[p]));
  }
  const ratings = Object.fromEntries(players.map((p) => {
    const bs = boots[p].filter(Number.isFinite).sort((a, b) => a - b);
    return [p, { label: PLAYERS[p].label, elo: r(point[p], 0), ci95: bs.length ? [r(quantile(bs, 0.025), 0), r(quantile(bs, 0.975), 0)] : null }];
  }));
  const top = Math.max(...players.map((p) => point[p]).filter(Number.isFinite));
  return {
    games: games.length, decided: ok.length, pairings, ratings,
    span: r(top - (point.random ?? 0), 0), classSteps200: r((top - (point.random ?? 0)) / 200, 1),
    firstPlayer: wilson(ok.filter((g) => g.winner === "dark").length, ok.length),
    endings: { crush: ok.filter((g) => g.ending === "crush").length, goal: ok.filter((g) => g.ending === "goal").length },
    lengthAmongAi: describe(ok.filter((g) => g.A !== "random" && g.B !== "random").map((g) => g.turns)),
  };
}

const summary = { made: new Date().toISOString(), setup: { engineCommit: setup.engineCommit, laws: setup.laws }, boards: {} };
for (const key of Object.keys(BOARDS)) {
  const random = analyzeRandom(key), positions = analyzePositions(key), ai = analyzeAi(key);
  const b = BOARDS[key];
  const gtAi = ai && random && ai.lengthAmongAi.mean ? { d: ai.lengthAmongAi.mean, log10: r(ai.lengthAmongAi.mean * Math.log10(random.turnOptions.mean), 0), log10Geometric: r(ai.lengthAmongAi.mean * Math.log10(random.turnOptions.geometricMean), 0) } : null;
  summary.boards[key] = {
    rows: b.rows, cols: b.cols, startRows: b.startRows, singularities: setup.boards[key].singularities.map((h) => ({ row: h.row + 1, col: h.col + 1 })),
    standard: b.start === "standard", rules: Object.keys(b.laws || {}).length ? "every law on" : "every law off",
    targets: { random: RANDOM[key].games, positions: POSITIONS[key].samples, ai: AI[key] ? AI[key].pairings.length * AI[key].gamesPerPairing : 0 },
    random, positions, ai, gameTreeWithAiLength: gtAi,
  };
}
fs.writeFileSync(path.join(RESULTS, "summary.json"), JSON.stringify(summary, null, 1) + "\n");
for (const [key, b] of Object.entries(summary.boards)) {
  const R = b.random, P = b.positions, A = b.ai;
  console.log(b.standard ? "the standard game (10 x 10):" : `${key} x ${key}:`);
  if (R) console.log(`  random: ${R.games} games (${R.problems.length} problems), length mean ${R.length.mean} median ${R.length.median}; step options ${R.stepOptions.mean}; turn options mean ${R.turnOptions.mean} (geometric ${R.turnOptions.geometricMean}, ${R.turnOptions.samples} samples); game tree 10^${R.gameTree.log10} (geometric 10^${R.gameTree.log10Geometric}); first player ${R.firstPlayer.rate}`);
  if (P) console.log(`  positions: 10^${P.log10Positions} [${P.log10PositionsCi95.join(", ")}] from ${P.samples} samples (bound 10^${P.log10Bound})${P.everyPlacement ? `; every placement allowed 10^${P.everyPlacement.log10Positions} (bound 10^${P.everyPlacement.log10Bound})` : ""}`);
  if (A) console.log(`  ai: ${A.games} games; Elo ${Object.entries(A.ratings).map(([k, v]) => `${k} ${v.elo}`).join(", ")}; first player ${A.firstPlayer ? A.firstPlayer.rate : "-"}`);
}
