/* Builds the study's report page from results/summary.json,
   results/setup.json and published.json:

     node research/complexity/report.mjs   ->  research/complexity/report.html

   The page is self-contained (its data inline, its charts drawn by its
   own script at the width they're given). Its words are written here,
   with every number read from the summary; text.mjs holds the prose.
   Three setups, each with its own colour in every chart: 19 x 19 and
   10 x 10 with the full roster and every law on, and the standard game. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TYPES, AI_DIFFICULTY } from "./lib.mjs";
import { PLAYERS } from "./config.mjs";
import { PIECE_META } from "../../engine/constants.js";
import { initialPiecesFor } from "../../engine/rules.js";
import { prose } from "./text.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RESULTS = process.env.COMPLEXITY_RESULTS || path.join(HERE, "results");
const OUT = process.env.COMPLEXITY_REPORT || path.join(HERE, "report.html");
const S = JSON.parse(fs.readFileSync(path.join(RESULTS, "summary.json"), "utf8"));
const pub = JSON.parse(fs.readFileSync(path.join(HERE, "published.json"), "utf8"));

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = (n, d = 0) => (n === null || n === undefined || !Number.isFinite(n) ? "–" : Number(n).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d }));
const pct = (x, d = 0) => (x === null || x === undefined || !Number.isFinite(x) ? "–" : `${(100 * x).toFixed(d)}%`);
const B19 = S.boards["19"], B10 = S.boards["10"], BS = S.boards.std;
const budgets = { easy: AI_DIFFICULTY.easy.timeBudgetMs, medium: AI_DIFFICULTY.medium.timeBudgetMs, hard: AI_DIFFICULTY.hard.timeBudgetMs, hard10: PLAYERS.hard10.timeBudgetMs };

// The setups, in the order every chart and key lists them.
const SERIES = [
  { key: "19", label: "19 × 19, full roster", css: "--s19" },
  { key: "10", label: "10 × 10, full roster", css: "--s10" },
  { key: "std", label: "Standard game", css: "--sstd" },
];

// The comparison: the published games, then Cabeza Nova's three setups.
function novaRow(b, key, label, short) {
  const R = b.random, P = b.positions, gtAi = b.gameTreeWithAiLength;
  return {
    game: label, short, key, nova: true, board: b.rows * b.cols,
    stateSpace: P ? P.log10Positions : null,
    gameTree: gtAi ? gtAi.log10 : R ? R.gameTree.log10 : null,
    plies: gtAi ? gtAi.d : R ? R.length.mean : null,
    pliesFrom: gtAi ? "ai" : "random",
    branching: R ? R.turnOptions.mean : null,
  };
}
const rows = [
  ...pub.games.map((g) => ({ game: g.game, short: g.game.replace(/ [(].*[)]/, ""), board: g.board, stateSpace: g.stateSpace, gameTree: g.gameTree, plies: g.plies, branching: g.branching, note: g.note, sources: g.sources })),
  novaRow(BS, "std", "Cabeza Nova, standard game", "Nova standard"),
  novaRow(B10, "10", "Cabeza Nova, 10 × 10, full roster", "Nova 10 × 10"),
  novaRow(B19, "19", "Cabeza Nova, 19 × 19, full roster", "Nova 19 × 19"),
];
const MIN_SAMPLES = 20; // a stage of the game with fewer turns counted isn't drawn
const DATA = {
  rows,
  series: SERIES.map((s) => ({ key: s.key, label: s.label, css: s.css })),
  phases: Object.fromEntries(SERIES.map(({ key }) => {
    const ph = S.boards[key].random ? S.boards[key].random.turnOptions.byPhase : null;
    return [key, ph ? Object.fromEntries(Object.entries(ph).filter(([, v]) => v.samples >= MIN_SAMPLES)) : null];
  })),
  lengths: Object.fromEntries(SERIES.map(({ key }) => [key, S.boards[key].random ? S.boards[key].random.lengthHist : null])),
  ai: Object.fromEntries(SERIES.map(({ key }) => {
    const A = S.boards[key].ai;
    if (!A) return [key, null];
    const re = A.pairings["random-easy"];
    return [key, { ratings: A.ratings, floor: !!(re && re.sweep) }];
  })),
};

// A full-roster board drawn: its squares, each side's starting area, the singularities.
function boardSvg(b) {
  const n = b.rows, cell = 10, pad = 1, W = n * cell + 2 * pad;
  const start = b.startRows;
  const holes = b.singularities;
  let s = `<svg class="board" viewBox="0 0 ${W} ${W}" role="img" aria-label="${n} by ${n} board: dark's starting area the top ${start} rows, light's the bottom ${start}, singularities at ${holes.map((h) => `row ${h.row}, column ${h.col}`).join(" and ")}">`;
  s += `<rect x="${pad}" y="${pad}" width="${n * cell}" height="${n * cell}" class="b-ground"/>`;
  s += `<rect x="${pad}" y="${pad}" width="${n * cell}" height="${start * cell}" class="b-dark"/>`;
  s += `<rect x="${pad}" y="${pad + (n - start) * cell}" width="${n * cell}" height="${start * cell}" class="b-light"/>`;
  for (let i = 0; i <= n; i++) s += `<line x1="${pad}" y1="${pad + i * cell}" x2="${pad + n * cell}" y2="${pad + i * cell}" class="b-line"/><line x1="${pad + i * cell}" y1="${pad}" x2="${pad + i * cell}" y2="${pad + n * cell}" class="b-line"/>`;
  for (const h of holes) {
    const cx = pad + (h.col - 0.5) * cell, cy = pad + (h.row - 0.5) * cell;
    s += `<circle cx="${cx}" cy="${cy}" r="${cell * 0.36}" class="b-hole"/><circle cx="${cx}" cy="${cy}" r="${cell * 0.16}" class="b-core"/>`;
  }
  return s + "</svg>";
}
// The standard game's opening, as the game sets it out (rules.js initialPiecesFor).
const ABBR = { opa: "Op", chato: "Ch", flaco: "Fl", cabeza: "Ca", turrito: "Tu" };
function standardBoardSvg(b) {
  const n = b.rows, cell = 10, pad = 1, W = n * cell + 2 * pad;
  const pieces = initialPiecesFor(b.rows, b.cols);
  const darkNames = pieces.filter((p) => p.owner === "dark").map((p) => PIECE_META[p.type].name);
  let s = `<svg class="board" viewBox="0 0 ${W} ${W}" role="img" aria-label="${n} by ${n} board, the standard opening: dark's ${darkNames.join(", ")} at the top, light's the same pieces turned about the centre at the bottom; no singularities">`;
  s += `<rect x="${pad}" y="${pad}" width="${n * cell}" height="${n * cell}" class="b-ground"/>`;
  for (let i = 0; i <= n; i++) s += `<line x1="${pad}" y1="${pad + i * cell}" x2="${pad + n * cell}" y2="${pad + i * cell}" class="b-line"/><line x1="${pad + i * cell}" y1="${pad}" x2="${pad + i * cell}" y2="${pad + n * cell}" class="b-line"/>`;
  for (const p of pieces) {
    const x = pad + p.col * cell + 0.9, y = pad + p.row * cell + 0.9, w = p.w * cell - 1.8, h = p.h * cell - 1.8;
    s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.6" class="p-${p.owner}"/>`;
    s += `<text x="${x + w / 2}" y="${y + h / 2 + 1.3}" text-anchor="middle" class="p-lab ${p.owner}">${ABBR[p.type] || PIECE_META[p.type].name.slice(0, 2)}</text>`;
  }
  return s + "</svg>";
}

const P = prose(S, pub, rows, { fmt, pct, budgets });
const roster = TYPES.map((t) => PIECE_META[t].name).join(", ");
const laws = [
  ["Orthogonal slide", "on"], ["Diagonal slide", "on"],
  ["Shoving", "on: on slides and rolls; any piece, yours or the opponent's; pieces behind pushed too"],
  ["Cantilever pivot", "on: Stop past the edge"], ["3 actions per turn", "on"], ["Split movement", "3 pieces"],
  ["Punto (komi)", "on: the opener's first turn one action short"], ["Singularity squares", "one set"],
];

const pow = (x) => (x === null || !Number.isFinite(x) ? "–" : `10<sup>${Number(x).toFixed(0)}</sup>`);
const cell = (label, v) => `<td data-l="${esc(label)}">${v}</td>`;
const table = `<div class="scroll"><table class="cmp stack"><thead><tr><th>Game</th><th>Board</th><th>Positions</th><th>Game tree</th><th>Choices a turn</th><th>Game length</th></tr></thead><tbody>${rows.map((r) => `<tr class="${r.nova ? `nova k${r.key}` : ""}">${cell("Game", `${r.nova ? `<i class="sw" style="background:var(--s${r.key})"></i>` : ""}${esc(r.game)}${r.sources ? `<sup>${esc(r.sources.map((s) => P.cite(s)).join(", "))}</sup>` : ""}`)}${cell("Board", `${fmt(r.board)} squares`)}${cell("Positions", pow(r.stateSpace))}${cell("Game tree", pow(r.gameTree))}${cell("Choices a turn", fmt(r.branching, r.branching < 10 ? 1 : 0))}${cell("Game length", `${fmt(r.plies)}${r.nova ? ` turns${r.pliesFrom === "random" ? " (random play)" : ""}` : " plies"}`)}</tr>`).join("")}</tbody></table></div>`;

const key = (keys) => `<div class="key">${SERIES.filter((s) => keys.includes(s.key)).map((s) => `<span><i style="background:var(${s.css})"></i>${esc(s.label)}</span>`).join("")}</div>`;
const withAi = SERIES.filter((s) => S.boards[s.key].ai).map((s) => s.key);
const floorNote = DATA.ai.std && DATA.ai.std.floor ? " In the standard game Easy beat Random in every game, so that setup's distance from Random is a floor (no interval is drawn for it) and only its steps above Easy are measured." : "";

const html = `<title>Cabeza Nova complexity study</title>
<meta name="claude:search" content="A research report measuring how complex and deep the board game Cabeza Nova is: the standard game as it's played, and at full stretch on 10 by 10 and on Go's 19 by 19 board, against chess, Go, shogi, checkers, Othello and Arimaa. Charts of game-tree size against number of positions, choices per turn, game length and AI skill ladders, with a comparison table, the method and its limits. Like the game-complexity tables in AI textbooks.">
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700&family=Jost:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light dark;
--bg:light-dark(#efe6d3,#0b0a09);--panel:light-dark(#f8f2e5,#15130f);--ink:light-dark(#1b1712,#eadfc9);--muted:light-dark(#5f5546,#b3a68f);
--line:light-dark(#d3c6ac,#2b261e);--gold:light-dark(#8a6513,#d7b25a);--gold-soft:light-dark(#e7d6a9,#3a3020);
--ref:light-dark(#6e6658,#8e836f);--dark-zone:light-dark(#d8ccb2,#26211a);--light-zone:light-dark(#ece2cc,#1c1813);
--s19:light-dark(#8a6513,#c0973a);--s10:light-dark(#2f5e9e,#6a95dc);--sstd:light-dark(#00897b,#1fae8f)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{background:var(--bg);color:var(--ink);font:16.5px/1.6 Jost,"Segoe UI",system-ui,sans-serif;margin:0;overflow-x:clip}
.band{padding-block:clamp(28px,4vw,60px);padding-left:max(5vw,16px,env(safe-area-inset-left,0px));padding-right:max(5vw,16px,env(safe-area-inset-right,0px))}
.wrap{max-width:1180px;margin:0 auto}
h1,h2{font-family:Cinzel,Georgia,serif;font-weight:700;line-height:1.08;text-wrap:balance;margin:0}
h1{font-size:clamp(30px,4.2vw,48px);max-width:22ch}
h2{font-size:clamp(24px,3vw,32px);margin-bottom:.6em}
h3{font:600 18px/1.3 Jost,system-ui,sans-serif;margin:1.4em 0 .4em}
p{max-width:68ch;margin:.5em 0 .9em}
.eyebrow{font:600 13px/1.2 Jost,system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--gold);margin:0 0 14px}
.lede{font-size:18.5px;color:var(--muted);max-width:62ch;margin-top:18px}
.hero{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:clamp(20px,4vw,56px);align-items:center}
@media(max-width:860px){.hero{grid-template-columns:minmax(0,1fr)}}
.figgroups{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr));gap:24px clamp(24px,4vw,56px);margin-top:clamp(24px,3.5vw,44px)}
.fg-title{font:600 13px/1.2 Jost,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:var(--muted);margin:0 0 12px;padding-bottom:8px;border-bottom:2px solid var(--fg)}
.figs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px 28px}
.fig b{display:block;font:500 clamp(24px,2.8vw,32px)/1.1 "IBM Plex Mono",ui-monospace,monospace;color:var(--ink)}
.fig b sup{color:inherit;font-size:.6em;margin-left:1px}
.fig span{display:block;font-size:14px;color:var(--muted);margin-top:4px}
.fig i{font-style:normal;font-size:13px;color:var(--ref)}
.chart{width:100%;display:block}
.chart text{font:12.5px Jost,system-ui,sans-serif;fill:var(--muted)}
.chart .lab{fill:var(--ink);font-size:13px}
.chart .lab.n{font-weight:600}
.chart .grid{stroke:var(--line);stroke-dasharray:2 4}
.panel{background:var(--panel);border-radius:14px;padding:clamp(14px,2.4vw,24px)}
.cols>figure.panel{align-self:start}
.tip{position:fixed;pointer-events:none;background:var(--ink);color:var(--bg);font-size:13px;padding:6px 9px;border-radius:7px;max-width:260px;z-index:5;opacity:0;transition:opacity .12s}
.scroll{overflow-x:auto}
table{border-collapse:collapse;width:100%;font-size:15px}
th{text-align:left;font-weight:600;color:var(--muted);border-bottom:2px solid var(--line);padding:8px 10px;white-space:nowrap}
td{border-bottom:1px solid var(--line);padding:9px 10px;font-variant-numeric:tabular-nums}
tr.nova td{background:var(--gold-soft)}
tr.nova td:first-child{font-weight:600}
.sw{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:8px;vertical-align:0}
sup{font-size:.68em;color:var(--muted);margin-left:2px}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:24px 40px}
.boards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:24px;margin-top:20px}
.board{width:100%;max-width:340px;display:block}
.b-ground{fill:var(--panel)}.b-dark{fill:var(--dark-zone)}.b-light{fill:var(--light-zone)}
.b-line{stroke:var(--line);stroke-width:.35}.b-hole{fill:var(--ink)}.b-core{fill:var(--gold)}
.p-dark{fill:var(--ink)}.p-light{fill:var(--panel);stroke:var(--ink);stroke-width:.6}
.p-lab{font:600 3.4px Jost,system-ui,sans-serif}.p-lab.dark{fill:var(--panel)}.p-lab.light{fill:var(--ink)}
figcaption{font-size:14px;color:var(--muted);margin-top:8px}
dl{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:6px 18px;margin:0}
dt{color:var(--muted)}dd{margin:0}
.key{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:14px;color:var(--muted);margin:6px 0 10px}
.key i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.note{font-size:14px;color:var(--muted)}
ol.src{font-size:14px;color:var(--muted);padding-left:1.2em}
a{color:var(--gold)}
@media(max-width:600px){table{font-size:13px}.stack thead{display:none}.stack tr{display:grid;padding-block:10px}.stack td{display:flow-root;border:0;padding:3px 0;padding-inline-start:8em;text-align:start}.stack td::before{content:attr(data-l);float:inline-start;width:7.5em;margin-inline-start:-8em;white-space:normal;color:var(--muted)}.stack td:empty{display:none}.figs{gap:16px 18px}}
@media(prefers-reduced-motion:reduce){.tip{transition:none}}
</style>
<script>new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true})</script>

<header class="band"><div class="wrap">
<div class="hero">
<div>
<p class="eyebrow">Cabeza Nova · complexity study</p>
<h1>${esc(P.headline)}</h1>
<p class="lede">${P.lede}</p>
</div>
<figure class="panel" style="margin:0">${key(["std", "10", "19"])}<svg class="chart" id="map" height="420" role="img" aria-label="Game-tree complexity against number of positions, as powers of ten, for checkers, Othello, chess, shogi, Go, Arimaa and Cabeza Nova's three setups"></svg>
<figcaption>${P.mapCaption}</figcaption></figure>
</div>
<div class="figgroups">${P.figGroups.map((gr, k) => `<div style="--fg:var(${k === 0 ? "--sstd" : "--s19"})"><p class="fg-title">${esc(gr.title)}</p><div class="figs">${gr.figures.map((f) => `<div class="fig"><b>${f.value}</b><span>${esc(f.label)}</span>${f.ref ? `<i>${f.ref}</i>` : ""}</div>`).join("")}</div></div>`).join("")}</div>
</div></header>

<section class="band"><div class="wrap">
<h2>${esc(P.tableTitle)}</h2>
${table}
<p class="note">${P.tableNote}</p>
</div></section>

<section class="band"><div class="wrap">
<h2>The three setups</h2>
<div class="cols">
<div>${P.setup}</div>
<div><h3 style="margin-top:0">Laws at full stretch</h3>
<dl>${laws.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
<p class="note">Pieces at full stretch, one of each per side: ${esc(roster)}. The standard game: every law off.</p></div>
</div>
<div class="boards">
<figure style="margin:0">${standardBoardSvg(BS)}<figcaption>The standard game: dark's Flaco (Fl), Turrito (Tu), Cabeza (Ca) and Chato (Ch) on its back row, the Opa (Op) in front; light's the same, turned about the centre. No singularities.</figcaption></figure>
<figure style="margin:0">${boardSvg(B10)}<figcaption>10 × 10, full roster: each side starts anywhere in its half; the singularity pair (gold) at ${B10.singularities.map((h) => `row ${h.row}, column ${h.col}`).join(" and ")}.</figcaption></figure>
<figure style="margin:0">${boardSvg(B19)}<figcaption>19 × 19, full roster: each side starts in its three back rows (shaded); the pair at ${B19.singularities.map((h) => `row ${h.row}, column ${h.col}`).join(" and ")}.</figcaption></figure>
</div>
</div></section>

<section class="band"><div class="wrap">
<h2>${esc(P.choicesTitle)}</h2>
<div class="cols"><div>${P.choices}</div>
<figure class="panel" style="margin:0">${key(["19", "10", "std"])}
<svg class="chart" id="phases" height="300" role="img" aria-label="Distinct end-of-turn positions by stage of the game, all three setups"></svg>
<figcaption>Distinct positions a whole turn can end in, by how far into the game the turn is (random-player games; the median of the turns sampled in each stage, on a log scale; stages with fewer than ${MIN_SAMPLES} turns counted are left out).</figcaption></figure></div>
</div></section>

<section class="band"><div class="wrap">
<h2>${esc(P.lengthTitle)}</h2>
<div class="cols"><div>${P.length}</div>
<figure class="panel" style="margin:0">${key(["19", "10", "std"])}
<svg class="chart" id="lengths" height="300" role="img" aria-label="How many turns random-player games lasted, all three setups"></svg>
<figcaption>Share of random-player games by length in turns.</figcaption></figure></div>
</div></section>

<section class="band"><div class="wrap">
<h2>${esc(P.depthTitle)}</h2>
<div class="cols"><div>${P.depth}</div>
<figure class="panel" style="margin:0">${key(withAi)}
<svg class="chart" id="ladder" height="320" role="img" aria-label="The AI's strengths as Elo ratings above a random player, with 95% intervals, on 19 by 19 and in the standard game"></svg>
<figcaption>Elo above the random player, fitted from every game at once; bars are 95% intervals.${floorNote}</figcaption></figure></div>
${P.pairingsTable}
</div></section>

<section class="band"><div class="wrap cols">
<div><h2>What it means</h2>${P.meaning}</div>
<div><h2>Limits of the method</h2>${P.limits}</div>
</div></section>

<section class="band"><div class="wrap">
<h2>How it was measured</h2>
<div class="cols">${P.method}</div>
<h3>Sources</h3>
<ol class="src">${P.sources}</ol>
<p class="note">${P.footer}</p>
</div></section>
<div class="tip" id="tip"></div>

<script>
{
const D = ${JSON.stringify(DATA)};
const NS = "http://www.w3.org/2000/svg";
const tip = document.getElementById("tip");
const el = (name, attrs, parent) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
const txt = (parent, x, y, s, cls, anchor) => { const t = el("text", { x, y, class: cls || "", "text-anchor": anchor || "start" }, parent); t.textContent = s; return t; };
const hover = (node, html) => {
  node.addEventListener("pointerenter", () => { tip.textContent = html; tip.style.opacity = 1; });
  node.addEventListener("pointermove", (e) => { tip.style.left = Math.min(innerWidth - 270, e.clientX + 14) + "px"; tip.style.top = (e.clientY + 14) + "px"; });
  node.addEventListener("pointerleave", () => { tip.style.opacity = 0; });
};
const css = (v) => "var(" + v + ")";
const SER = Object.fromEntries(D.series.map((s) => [s.key, s]));

const sup = (parent, x, y, exp, cls, anchor) => { const t = el("text", { x, y, class: cls || "", "text-anchor": anchor || "start" }, parent); t.appendChild(document.createTextNode("10")); const s = el("tspan", { dy: -5, "font-size": "9.5" }, t); s.textContent = exp; return t; };
function drawMap(svg) {
  svg.textContent = "";
  const W = svg.clientWidth, H = +svg.getAttribute("height"), m = { l: 58, r: 14, t: 16, b: 46 };
  const pts = D.rows.filter((r) => r.stateSpace !== null && r.gameTree !== null);
  const xMax = Math.ceil(Math.max(...pts.map((p) => p.stateSpace)) / 25) * 25 + 10;
  const yMax = Math.ceil(Math.max(...pts.map((p) => p.gameTree)) * 1.05 / 100) * 100;
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const x = (v) => m.l + (v / xMax) * pw, y = (v) => H - m.b - (v / yMax) * ph;
  const nice = (span, px, minPx) => [10, 25, 50, 100, 250, 500].find((s) => (s / span) * px >= minPx) || 500;
  const xs = nice(xMax, pw, 52), ys = nice(yMax, ph, 34);
  for (let v = 0; v <= xMax; v += xs) { el("line", { x1: x(v), x2: x(v), y1: m.t, y2: H - m.b, class: "grid" }, svg); sup(svg, x(v), H - m.b + 20, v, "", "middle"); }
  for (let v = 0; v <= yMax; v += ys) { el("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: "grid" }, svg); sup(svg, m.l - 8, y(v) + 4, v, "", "end"); }
  txt(svg, (m.l + W - m.r) / 2, H - 8, "number of positions", "", "middle");
  txt(svg, m.l + 4, m.t - 4, "game tree", "", "start");
  const boxes = [];
  const fits = (b) => b.x0 >= m.l && b.x1 <= W - m.r && b.y0 >= m.t - 2 && b.y1 <= H - m.b && !boxes.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
  for (const p of pts) boxes.push({ x0: x(p.stateSpace) - 8, x1: x(p.stateSpace) + 8, y0: y(p.gameTree) - 8, y1: y(p.gameTree) + 8 });
  const order = pts.slice().sort((a, b) => (b.nova ? 1 : 0) - (a.nova ? 1 : 0));
  for (const p of order) {
    const cx = x(p.stateSpace), cy = y(p.gameTree), name = p.short, w = name.length * (p.nova ? 7.4 : 7) + 4;
    // Nearby first; farther out (with a leader line) where it's crowded.
    const tries = [];
    for (const d of [0, 18, 36, 54, 72]) {
      tries.push([10 + d, 4], [-10 - d - w, 4], [-w / 2, -16 - d], [-w / 2, 22 + d], [10 + d, -14 - d], [10 + d, 20 + d], [-10 - d - w, -14 - d], [-10 - d - w, 20 + d]);
    }
    const box = (t) => ({ x0: cx + t[0], x1: cx + t[0] + w, y0: cy + t[1] - 13, y1: cy + t[1] + 3 });
    const spot = tries.find((t) => fits(box(t))) || tries[0];
    const bx = box(spot);
    boxes.push(bx);
    const lx = Math.max(bx.x0, Math.min(cx, bx.x1)), ly = Math.max(bx.y0, Math.min(cy, bx.y1));
    if (Math.hypot(lx - cx, ly - cy) > 16) el("line", { x1: cx, y1: cy, x2: lx, y2: ly, stroke: css("--line"), "stroke-width": 1 }, svg);
    txt(svg, bx.x0 + 2, cy + spot[1], name, "lab" + (p.nova ? " n" : ""), "start");
  }
  for (const p of pts) {
    const cx = x(p.stateSpace), cy = y(p.gameTree);
    el("circle", { cx, cy, r: p.nova ? 7 : 5, fill: p.nova ? css(SER[p.key].css) : css("--ref"), stroke: css("--panel"), "stroke-width": 2 }, svg);
    hover(el("circle", { cx, cy, r: 16, fill: "transparent" }, svg), p.game + ": about 10^" + Math.round(p.stateSpace) + " positions, game tree about 10^" + Math.round(p.gameTree));
  }
}

function drawPhases(svg) {
  svg.textContent = "";
  const W = svg.clientWidth, H = +svg.getAttribute("height"), m = { l: 58, r: 14, t: 12, b: 50 };
  const order = ["0", "1-9", "10-49", "50-99", "100-199", "200-499", "500-999", "1000+"];
  const series = D.series.filter((s) => D.phases[s.key]);
  const keys = order.filter((k) => series.some((s) => D.phases[s.key][k]));
  const all = series.flatMap((s) => keys.map((k) => D.phases[s.key][k] ? D.phases[s.key][k].median : null)).filter((v) => v);
  if (!all.length) return;
  const lo = Math.floor(Math.log10(Math.min(...all))), hi = Math.ceil(Math.log10(Math.max(...all)));
  const x = (i) => m.l + (i + 0.5) * (W - m.l - m.r) / keys.length, y = (v) => H - m.b - ((Math.log10(v) - lo) / (hi - lo)) * (H - m.t - m.b);
  for (let e = lo; e <= hi; e++) { el("line", { x1: m.l, x2: W - m.r, y1: y(10 ** e), y2: y(10 ** e), class: "grid" }, svg); txt(svg, m.l - 8, y(10 ** e) + 4, (10 ** e).toLocaleString("en-US"), "", "end"); }
  keys.forEach((k, i) => { if (W > 520 || i % 2 === 0) txt(svg, x(i), H - m.b + 18, k === "0" ? "1st" : k, "", "middle"); });
  txt(svg, (m.l + W - m.r) / 2, H - 8, "turn of the game", "", "middle");
  for (const s of series) {
    const ph = D.phases[s.key];
    const pts = keys.map((k, i) => ph[k] ? [x(i), y(ph[k].median), k, ph[k]] : null).filter(Boolean);
    el("path", { d: pts.map((p, i) => (i ? "L" : "M") + p[0] + " " + p[1]).join(" "), fill: "none", stroke: css(s.css), "stroke-width": 2 }, svg);
    for (const p of pts) { el("circle", { cx: p[0], cy: p[1], r: 4.5, fill: css(s.css), stroke: css("--panel"), "stroke-width": 2 }, svg); hover(el("circle", { cx: p[0], cy: p[1], r: 14, fill: "transparent" }, svg), s.label + ", turns " + p[2] + ": median " + Math.round(p[3].median).toLocaleString("en-US") + " end positions (" + p[3].samples + " turns counted)"); }
  }
}

function drawLengths(svg) {
  svg.textContent = "";
  const W = svg.clientWidth, H = +svg.getAttribute("height"), m = { l: 44, r: 10, t: 12, b: 50 };
  const series = D.series.filter((s) => D.lengths[s.key]);
  if (!series.length) return;
  const edges = D.lengths[series[0].key].edges, nb = edges.length - 1;
  const share = (h) => h.counts.map((c) => c / Math.max(1, h.counts.reduce((a, b) => a + b, 0)));
  const shares = series.map((s) => share(D.lengths[s.key]));
  const top = Math.max(...shares.flat());
  const bw = (W - m.l - m.r) / nb, y = (v) => H - m.b - (v / top) * (H - m.t - m.b);
  const stepV = top > 0.5 ? 0.2 : top > 0.3 ? 0.1 : 0.05;
  for (let v = 0; v <= top + 1e-9; v += stepV) { el("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: "grid" }, svg); txt(svg, m.l - 6, y(v) + 4, Math.round(v * 100) + "%", "", "end"); }
  const labs = edges.slice(0, nb).map((e, i) => (edges[i + 1] > 5000 ? e + "+" : e + "–" + (edges[i + 1] - 1)));
  const probe = txt(svg, 0, -20, labs.reduce((a, b) => (b.length > a.length ? b : a)), "", "start");
  const every = Math.max(1, Math.ceil((probe.getComputedTextLength() + 12) / bw));
  probe.remove();
  for (let i = 0; i < nb; i++) {
    const lab = labs[i];
    if (i % every === 0) txt(svg, m.l + (i + 0.5) * bw, H - m.b + 16, lab, "", "middle");
    const w = (bw - 4) / series.length;
    series.forEach((s, j) => {
      const v = shares[j][i]; if (!v) return;
      const xx = m.l + i * bw + 2 + j * w, yy = y(v);
      const r = el("rect", { x: xx, y: yy, width: Math.max(1, w - 2), height: Math.max(0, H - m.b - yy), rx: 2, fill: css(s.css) }, svg);
      hover(r, s.label + ": " + Math.round(v * 1000) / 10 + "% of games lasted " + lab + " turns");
    });
  }
  txt(svg, (m.l + W - m.r) / 2, H - 8, "turns in the game", "", "middle");
}

function drawLadder(svg) {
  svg.textContent = "";
  const W = svg.clientWidth, H = +svg.getAttribute("height"), m = { l: 118, r: 20, t: 10, b: 40 };
  const players = ["random", "easy", "medium", "hard", "hard10"];
  const label = { random: "Random", easy: "Easy", medium: "Medium", hard: "Hard", hard10: "Hard with 10 s" };
  const series = D.series.filter((s) => D.ai[s.key]);
  const vals = series.flatMap((s) => Object.values(D.ai[s.key].ratings).flatMap((r) => [r.elo, ...(r.ci95 || [])])).filter((v) => Number.isFinite(v));
  if (!vals.length) { txt(svg, W / 2, H / 2, "The AI games are still running.", "", "middle"); return; }
  const lo = Math.min(0, ...vals), hi = Math.max(...vals);
  const span = hi - lo || 1, step = span > 1200 ? 400 : span > 600 ? 200 : 100;
  const x = (v) => m.l + ((v - lo) / span) * (W - m.l - m.r);
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) { el("line", { x1: x(v), x2: x(v), y1: m.t, y2: H - m.b, class: "grid" }, svg); txt(svg, x(v), H - m.b + 18, (v > 0 ? "+" : "") + v, "", "middle"); }
  txt(svg, (m.l + W - m.r) / 2, H - 6, "Elo above the random player", "", "middle");
  const rowsP = players.filter((p) => series.some((s) => D.ai[s.key].ratings[p]));
  const rh = (H - m.t - m.b) / rowsP.length;
  const offs = series.length > 1 ? series.map((_, j) => (j - (series.length - 1) / 2) * 14) : [0];
  rowsP.forEach((p, i) => {
    const cy = m.t + (i + 0.5) * rh;
    txt(svg, m.l - 10, cy + 4, label[p], "lab", "end");
    series.forEach((s, j) => {
      const r = D.ai[s.key].ratings[p]; if (!r || !Number.isFinite(r.elo)) return;
      const yy = cy + offs[j];
      const real = r.ci95 && r.ci95[1] > r.ci95[0];
      if (real) el("line", { x1: x(r.ci95[0]), x2: x(r.ci95[1]), y1: yy, y2: yy, stroke: css(s.css), "stroke-width": 2 }, svg);
      el("circle", { cx: x(r.elo), cy: yy, r: 5, fill: css(s.css), stroke: css("--panel"), "stroke-width": 2 }, svg);
      const floor = D.ai[s.key].floor && p !== "random";
      hover(el("rect", { x: m.l, y: yy - 7, width: W - m.l - m.r, height: 14, fill: "transparent" }, svg), s.label + ", " + label[p] + ": " + (r.elo > 0 ? "+" : "") + r.elo + " Elo" + (real ? " (95%: " + r.ci95[0] + " to " + r.ci95[1] + ")" : "") + (floor ? "; Easy beat Random every game, so this is a floor" : ""));
    });
  });
}

const charts = [["map", drawMap], ["phases", drawPhases], ["lengths", drawLengths], ["ladder", drawLadder]];
const ro = new ResizeObserver((entries) => { for (const e of entries) { const f = charts.find((c) => c[0] === e.target.id); if (f) f[1](e.target); } });
for (const [id] of charts) ro.observe(document.getElementById(id));
if (document.fonts) document.fonts.ready.then(() => { for (const [id, f] of charts) f(document.getElementById(id)); });
}
</script>
`;
fs.writeFileSync(OUT, html);
console.log(`report written to ${path.relative(process.cwd(), OUT)} (${(html.length / 1024).toFixed(0)} KB)`);
