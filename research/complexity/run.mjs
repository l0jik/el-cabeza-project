/* The complexity study's runner: one worker of one job, until a deadline.

     node research/complexity/run.mjs setup
     node research/complexity/run.mjs <job> <worker> <minutes>
     node research/complexity/run.mjs status

   Jobs: random-19, random-10, random-std, positions-19, positions-10,
   positions-std, ai-19, ai-std (std: the standard game; the 10 x 10
   18-piece ladder, ai-10, was dropped for it). A job's items are
   numbered and shared: a worker takes the lowest one not done, not held
   in another worker's checkpoint and not claimed (an empty file in
   .claims/<job>/, made atomically; chunk.sh clears them before a chunk),
   so no worker idles while another has a queue. Each finished item is
   one line in results/<job>/w<w>.jsonl; its seed depends on the job and
   the item only, never on the worker. An AI game is checkpointed after
   every turn (results/<job>/w<w>.ckpt.json), and its worker picks it up
   first next time, so one stopped by its deadline or by the machine
   going away goes on where it was. Nothing is lost but the turn in hand. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
import { BOARDS, LAWS, SINGULARITY_SETS, TURN_CAP, RANDOM, TURN_COUNT_LIMIT_MS, POSITIONS, PLAYERS, AI } from "./config.mjs";
import {
  mulberry32, seedOf, configure, pickSingularities, placeStart, randomTurn, countTurnPositions, aiTurn, newAiMemory,
  positionPieces, samplePosition, aloneCounts, setOpeningTurn, reachableStates,
} from "./lib.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
// (COMPLEXITY_RESULTS: somewhere else, for a trial run.)
const RESULTS = process.env.COMPLEXITY_RESULTS || path.join(HERE, "results");
const SETUP = path.join(RESULTS, "setup.json");
fs.mkdirSync(RESULTS, { recursive: true });

const [cmd, workerArg, minutesArg] = process.argv.slice(2);

/* ---------- setup: the singularities, placed once ----------
   A board already in setup.json is never touched; one added to config.mjs
   later (the standard game) is added to it. */
// (The standard game: each piece's reachable squares and poses, which its
// position count draws from; see lib.mjs reachableStates.)
const statesFor = (board, order) => {
  if (board.start !== "standard") return null;
  const cache = new Map(order.map((p) => [p.id, reachableStates(p.start)]));
  return (pc) => cache.get(pc.id);
};
if (cmd === "setup") {
  const had = fs.existsSync(SETUP) ? JSON.parse(fs.readFileSync(SETUP, "utf8")) : null;
  const out = had || { made: new Date().toISOString(), engineCommit: execSync("git rev-parse HEAD", { cwd: HERE }).toString().trim(), laws: LAWS, sets: SINGULARITY_SETS, boards: {} };
  let added = 0;
  for (const key of Object.keys(BOARDS)) {
    if (out.boards[key]) { console.log(`${key}: kept as it is`); continue; }
    const board = BOARDS[key];
    const holes = board.singularities ? pickSingularities(board, SINGULARITY_SETS) : [];
    configure(board, holes);
    const order = positionPieces(board);
    const statesOf = statesFor(board, order);
    const alone = aloneCounts(order, statesOf);
    out.boards[key] = {
      rows: board.rows, cols: board.cols, startRows: board.startRows, singularities: holes, positionOrder: order.map((p) => p.id), aloneCounts: alone,
      ...(had ? { added: new Date().toISOString(), engineCommit: execSync("git rev-parse HEAD", { cwd: HERE }).toString().trim() } : {}),
      ...(board.laws !== LAWS ? { laws: board.laws, start: board.start, roster: board.roster } : {}),
      ...(statesOf ? { aloneCountsEverywhere: aloneCounts(order) } : {}),
    };
    added++;
    console.log(`${key}: ${holes.length ? `singularities at ${holes.map((h) => `row ${h.row + 1}, col ${h.col + 1}`).join(" and ")} (1-based)` : "no singularities"}`);
  }
  if (added) fs.writeFileSync(SETUP, JSON.stringify(out, null, 1) + "\n");
  process.exit(0);
}

const setup = fs.existsSync(SETUP) ? JSON.parse(fs.readFileSync(SETUP, "utf8")) : null;
if (!setup) throw new Error("run `node research/complexity/run.mjs setup` first");

const jobs = {
  "random-19": { board: "19", items: RANDOM[19].games, run: runRandom },
  "random-10": { board: "10", items: RANDOM[10].games, run: runRandom },
  "random-std": { board: "std", items: RANDOM.std.games, run: runRandom },
  "positions-19": { board: "19", items: POSITIONS[19].samples, run: runPositions },
  "positions-10": { board: "10", items: POSITIONS[10].samples, run: runPositions },
  "positions-std": { board: "std", items: POSITIONS.std.samples, run: runPositions },
  "ai-19": { board: "19", items: AI[19].pairings.length * AI[19].gamesPerPairing, run: runAi },
  "ai-std": { board: "std", items: AI.std.pairings.length * AI.std.gamesPerPairing, run: runAi },
};

function doneItems(job) {
  const dir = path.join(RESULTS, job);
  const done = new Set();
  if (!fs.existsSync(dir)) return done;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith(".jsonl")) continue;
    for (const line of fs.readFileSync(path.join(dir, f), "utf8").split("\n")) {
      if (!line.trim()) continue;
      try { done.add(JSON.parse(line).i); } catch (e) { /* a torn last line: redone */ }
    }
  }
  return done;
}

/* ---------- status ---------- */
if (cmd === "status") {
  for (const [job, j] of Object.entries(jobs)) {
    const done = doneItems(job);
    const dir = path.join(RESULTS, job);
    const ckpts = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".ckpt.json")).length : 0;
    let problems = 0;
    if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (f.endsWith(".jsonl")) for (const line of fs.readFileSync(path.join(dir, f), "utf8").split("\n")) if (line.includes('"problem":true')) problems++;
    console.log(`${job}: ${done.size}/${j.items}${ckpts ? `, ${ckpts} game(s) mid-way` : ""}${problems ? `, ${problems} PROBLEM(S)` : ""}`);
  }
  process.exit(0);
}

/* ---------- random-player games ---------- */
function bucketOf(t) {
  return t < 1 ? "0" : t < 10 ? "1-9" : t < 50 ? "10-49" : t < 100 ? "50-99" : t < 200 ? "100-199" : t < 500 ? "200-499" : t < 1000 ? "500-999" : "1000+";
}
async function runRandom(i) {
  const seed = seedOf(cmd, i);
  Math.random = mulberry32(seed);
  const p = RANDOM[job.board].turnSampleP;
  const start = placeStart(board);
  const pieces = start.pieces;
  const steps = { 1: [0, 0, 0, Infinity, 0], 2: [0, 0, 0, Infinity, 0], 3: [0, 0, 0, Infinity, 0] };
  const byPhase = {};
  const firstHist = {};
  const actions = [0, 0, 0, 0];
  const samples = [];
  let player = "dark", t = 0, ending = null, voided = 0;
  for (; t < TURN_CAP && !ending; t++) {
    setOpeningTurn(t);
    try {
      if (t === 0 || Math.random() < p) {
        const s0 = performance.now();
        const c = countTurnPositions(pieces, player, TURN_COUNT_LIMIT_MS);
        samples.push({ t, player, pos: c.positions, win: c.winning, nodes: c.nodes, ms: Math.round(performance.now() - s0), ...(c.timedOut ? { lowerBound: true } : {}) });
      }
      const r = randomTurn(pieces, player);
      voided += r.redrawn;
      r.stepOptions.forEach((n, k) => {
        const s = steps[k + 1];
        s[0]++; s[1] += n; s[2] += n * n; s[3] = Math.min(s[3], n); s[4] = Math.max(s[4], n);
      });
      if (r.stepOptions.length) {
        const b = bucketOf(t);
        const ph = byPhase[b] || (byPhase[b] = [0, 0, 0, 0]);
        ph[0]++; ph[1] += r.stepOptions[0];
        const bin = Math.floor(r.stepOptions[0] / 10) * 10;
        firstHist[bin] = (firstHist[bin] || 0) + 1;
      }
      actions[Math.min(3, r.steps)]++;
      if (r.ended) ending = r.ended;
      else player = player === "dark" ? "light" : "dark";
    } finally {
      setOpeningTurn(-1);
    }
  }
  if (!ending) ending = "cap";
  const winner = ending === "goal" || ending === "crush" ? player : null;
  for (const k of Object.keys(steps)) if (!steps[k][0]) steps[k][3] = 0;
  return {
    seed, turns: t, winner, ending, problem: ending === "cap" || ending === "stuck",
    redraws: start.redraws, voided, steps, byPhase, firstHist, actions, samples,
  };
}

/* ---------- the number of positions ---------- */
let order = null, statesOf = null;
async function runPositions(i) {
  const seed = seedOf(cmd, i);
  Math.random = mulberry32(seed);
  if (!order) {
    const byId = new Map(positionPieces(board).map((p) => [p.id, p]));
    order = setup.boards[job.board].positionOrder.map((id) => byId.get(id));
    statesOf = statesFor(board, order);
  }
  const r = samplePosition(order, statesOf);
  const rec = { seed, log10: r.log10, counts: r.counts, dead: r.dead };
  // (The standard game: also the count with every placement allowed, for
  // what rolling's limits take away.)
  if (statesOf) { const all = samplePosition(order); rec.log10All = all.log10; rec.countsAll = all.counts; rec.deadAll = all.dead; }
  return rec;
}

/* ---------- the AI ladder ---------- */
function loadCkpt() {
  if (!fs.existsSync(ckptFile)) return null;
  try { return JSON.parse(fs.readFileSync(ckptFile, "utf8")); } catch (e) { return null; }
}
function saveCkpt(state) {
  const tmp = ckptFile + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(state));
  fs.renameSync(tmp, ckptFile);
}
async function runAi(i) {
  const cfg = AI[job.board];
  const P = cfg.pairings.length;
  const pairing = cfg.pairings[i % P];
  const g = Math.floor(i / P);
  const [A, B] = pairing;
  const seats = g % 2 === 0 ? { dark: A, light: B } : { dark: B, light: A };
  let st = loadCkpt();
  let rng;
  if (st && st.i === i) {
    rng = mulberry32(st.rng);
    Math.random = rng;
    console.log(`${cmd} w${worker}: resuming item ${i} at turn ${st.t}`);
  } else {
    const seed = seedOf(cmd, i);
    rng = mulberry32(seed);
    Math.random = rng;
    const start = placeStart(board);
    st = {
      i, seed, pairing: `${A}-${B}`, A, B, seats, t: 0, player: "dark", pieces: start.pieces, redraws: start.redraws,
      mem: newAiMemory(), ms: { dark: 0, light: 0 }, maxMs: { dark: 0, light: 0 }, depth: { dark: 0, light: 0 }, aiTurns: { dark: 0, light: 0 },
      cabezaTurns: { dark: 0, light: 0 }, wallBefore: 0,
    };
  }
  const startedWall = Date.now();
  let ending = null;
  while (st.t < TURN_CAP && !ending) {
    const spec = PLAYERS[seats[st.player]];
    let ended;
    if (spec.kind === "random") {
      setOpeningTurn(st.t);
      try { ended = randomTurn(st.pieces, st.player).ended; } finally { setOpeningTurn(-1); }
    } else {
      const r = await aiTurn(st.pieces, st.player, spec, st.t, st.mem);
      ended = r.ended;
      st.ms[st.player] += r.ms;
      st.maxMs[st.player] = Math.max(st.maxMs[st.player], r.ms);
      st.depth[st.player] += r.depth;
      st.aiTurns[st.player]++;
      if (r.cabeza) st.cabezaTurns[st.player]++;
    }
    if (ended) { ending = ended; break; }
    st.player = st.player === "dark" ? "light" : "dark";
    st.t++;
    st.rng = rng.state();
    // (A turn is one long synchronous search: let a SIGTERM's handler run
    // here, so a stop lands between turns with the game checkpointed.)
    await yieldToSignals();
    if (timeUp() || stopping) {
      st.wallBefore += Date.now() - startedWall;
      saveCkpt(st);
      return null;
    }
    saveCkpt(st);
  }
  if (!ending) ending = "cap";
  const turns = ending === "cap" ? st.t : st.t + 1;
  const winner = ending === "goal" || ending === "crush" ? st.player : null;
  if (fs.existsSync(ckptFile)) fs.unlinkSync(ckptFile);
  const avg = (side) => (st.aiTurns[side] ? +(st.ms[side] / st.aiTurns[side]).toFixed(0) : null);
  const avgDepth = (side) => (st.aiTurns[side] ? +(st.depth[side] / st.aiTurns[side]).toFixed(2) : null);
  return {
    seed: st.seed, pairing: st.pairing, A, B, dark: seats.dark, light: seats.light, turns, winner,
    winnerPlayer: winner ? seats[winner] : null, ending, problem: ending === "cap" || ending === "stuck",
    redraws: st.redraws, msPerTurn: { dark: avg("dark"), light: avg("light") }, maxMs: { dark: Math.round(st.maxMs.dark), light: Math.round(st.maxMs.light) },
    depth: { dark: avgDepth("dark"), light: avgDepth("light") }, cabezaTurns: st.cabezaTurns, wallBefore: st.wallBefore,
  };
}

/* ---------- one worker of one job ---------- */
const job = jobs[cmd];
if (!job) throw new Error(`unknown job ${cmd}`);
const worker = Number(workerArg);
const until = Date.now() + Number(minutesArg || 100) * 60000;
const board = BOARDS[job.board];
const holes = setup.boards[job.board].singularities;
const dir = path.join(RESULTS, cmd);
fs.mkdirSync(dir, { recursive: true });
const outFile = path.join(dir, `w${worker}.jsonl`);
const ckptFile = path.join(dir, `w${worker}.ckpt.json`);
const write = (rec) => fs.appendFileSync(outFile, JSON.stringify(rec) + "\n");
const timeUp = () => Date.now() > until;
let stopping = false;
const yieldToSignals = () => new Promise((r) => setImmediate(r));
process.on("SIGTERM", () => { stopping = true; });
process.on("SIGINT", () => { stopping = true; });

configure(board, holes);
const done = doneItems(cmd);
const claimsDir = path.join(RESULTS, ".claims", cmd);
fs.mkdirSync(claimsDir, { recursive: true });
const claim = (i) => { try { fs.closeSync(fs.openSync(path.join(claimsDir, String(i)), "wx")); return true; } catch (e) { return false; } };
// Items held in the other workers' checkpoints (their games mid-way).
const heldByOthers = new Set();
for (const f of fs.readdirSync(dir)) {
  const m = /^w(\d+)\.ckpt\.json$/.exec(f);
  if (!m || Number(m[1]) === worker) continue;
  try { heldByOthers.add(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).i); } catch (e) { /* torn: its worker redoes it */ }
}
// This worker's own game mid-way first, then the shared queue in order.
const own = loadCkpt();
const queue = own && !done.has(own.i) ? [own.i] : [];
for (let i = 0; i < job.items; i++) if (!own || i !== own.i) queue.push(i);
let finished = 0;
for (const i of queue) {
  if (done.has(i) || heldByOthers.has(i)) continue;
  if (!claim(i) && !(own && i === own.i)) continue;
  await yieldToSignals();
  if (timeUp() || stopping) break;
  const t0 = Date.now();
  const rec = await job.run(i);
  if (!rec) break; // stopped mid-game; checkpointed
  rec.i = i;
  rec.wall = Date.now() - t0;
  write(rec);
  finished++;
  console.log(`${cmd} w${worker}: item ${i} done in ${(rec.wall / 1000).toFixed(1)} s${rec.problem ? " (PROBLEM: " + rec.ending + ")" : ""}`);
}
console.log(`${cmd} w${worker}: ${finished} item(s) this chunk`);
process.exit(0);
