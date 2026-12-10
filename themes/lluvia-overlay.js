/* Lluvia's opening and its custom-rules city.

   The opening: over the sky above the clouds, "THE RULES ARE MADE DOWN
   THERE" and a DESCEND button. Descending plays the flythrough (the city
   engine's "descent" mode, with its own score): through the cloud deck,
   into the rain, down past the towers to the plaza, with a caption at
   each stage. It can be skipped, and the whole opening can be passed
   straight to the board.

   The city: three billboards on the plaza, MATTER, LAWS and TOPOLOGIES
   (tap one, or the matching button below), each opening a terminal panel
   of settings. BEGIN THE GAME applies them for real (board size first,
   then the pieces, the laws, missing squares and black holes, the same
   order Futuris's sphere uses) and starts the game. The rules then persist
   across New Game until Reset rules, and after a finished game "change the
   rules" brings the city back.

   All of this is a full-screen layer over the chassis while a game is
   still awaiting Begin; themes/lluvia.js shows it through
   renderExtraOverlays. Written with createElement, like Futuris's overlays,
   so the theme stays importable in plain Node for the smoke tests. */

import { usePivotGuide, useGuideHush } from "./pivot-guide.js";
import { FitAlert, useFitAlert, fitProblemOf } from "./fit-alert.js";
import React from "react";
// (React's, each element's words in the player's language: chassis/i18n.js.)
import { createElement } from "../chassis/i18n-jsx/jsx-runtime.js";
// (Words in the player's language: chassis/i18n.js.)
import { t as inWords, tr } from "../chassis/i18n.js";
import { PIECE_OPTIONS, RULE_LAWS, HOLES_LAW, SIZES, BIG_ARMY, BIG_ARMY_NOTE, piecesFit, minColsFor, startDepth, defaultSelections, cloneSelections, totalPieces, beginCustomGame, lawWarnings, toggleLaw, allLawsOn, setAllLaws, setShove, shoveNow, holeSetsOf, setHoleSets, holeSetsText, HOLE_ANY_EXIT, PIVOT_EDGE, pivotEdgeOf, setPivotEdge, pivotEdgeChoice, HALF_START } from "./rules-selections.js";
import { SHOVE_SETTINGS, shoveOf } from "../chassis/shove-settings.js";
import { LLUVIA } from "./lluvia-city.js";
import { bus } from "./lluvia-bus.js";
import { rulesOpen, openRealityGate, piecePicture, piecePicturesReady, usePieceInspect } from "./reality-gate.js";

const h = createElement;
const PINK = "#ff3dbb", CYAN = "#23e6ff", AMBER = "#ffb347";
const TUBE = (c) => `0 0 4px rgba(255,255,255,0.8), 0 0 10px ${c}, 0 0 22px ${c}, 0 0 40px ${c}`;
const TERM = { fontFamily: "'VT323', monospace", color: "#ffcf8a" };
// A Board row's words (wrapping at the left) and its [ ON ] (whole, at the right).
const ROW_WORDS = { flex: "1 1 auto", minWidth: 0, textAlign: "left" };
const ROW_FLAG = { flex: "none", whiteSpace: "nowrap", marginLeft: 10 };
const SAIRA = "'Saira Condensed', system-ui, sans-serif";
const SAIRA_X = "'Saira Extra Condensed', system-ui, sans-serif";
const ELITE = "'Special Elite', 'Courier New', monospace";
const JP = "'Dela Gothic One', 'Hiragino Kaku Gothic ProN', 'Noto Sans JP', 'IPAGothic', 'Yu Gothic', sans-serif";

/* ------------------------------------------------------------ settings */

/* The choices themselves, and applying them to a game, are shared with
   Tienda (themes/rules-selections.js); the city only adds its signs. */
const SIGN = { cabeza: "頭", turrito: "塔", flaco: "細", chato: "平", opa: "重", block1x3: "棒", block2x3: "板", codo: "肘", arcoChico: "弧", arcoAlto: "拱", arcoAncho: "橋", rayo: "雷", zeta: "乙", hombro: "肩", cruce: "十", bota: "靴", zurdo: "左", diestro: "右" };
// [key, name, sign, min, max, default]
const PIECES = PIECE_OPTIONS.map((p) => [p.key, p.name, SIGN[p.key], p.min, p.max, p.def]);
const LAWS = RULE_LAWS.map((l) => [l.key, l.name, l.note]); // (black holes are set with the board)
const clone = cloneSelections;
const totalOf = totalPieces;
export { defaultSelections };
export const beginCityGame = beginCustomGame;

/* ------------------------------------------------------------ pieces of UI */

const ICON = {
  back: h("svg", { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, h("path", { d: "M19 12H5" }), h("path", { d: "M11 6l-6 6 6 6" })),
  down: h("svg", { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, h("path", { d: "M12 5v14" }), h("path", { d: "M6 13l6 6 6-6" })),
  arrow: h("svg", { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, h("path", { d: "M5 12h14" }), h("path", { d: "M13 6l6 6-6 6" })),
  sound: h("svg", { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" }, h("path", { d: "M4 9h4l5-4v14l-5-4H4z" }), h("path", { d: "M16.5 8.5a5 5 0 0 1 0 7" }), h("path", { d: "M19 6a8.5 8.5 0 0 1 0 12" })),
  mute: h("svg", { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" }, h("path", { d: "M4 9h4l5-4v14l-5-4H4z" }), h("path", { d: "M17 9l5 5" }), h("path", { d: "M22 9l-5 5" })),
};
const column = { position: "absolute", left: "50%", transform: "translateX(-50%)", width: "min(100%, 460px)", boxSizing: "border-box" };
const termButton = (extra) => ({ height: 38, background: "rgba(255,179,71,0.08)", border: "1px solid rgba(255,179,71,0.5)", borderRadius: 3, color: "#ffcf8a", font: "400 22px 'VT323', monospace", cursor: "pointer", ...extra });

function Panel({ panel, sel, change, onClose, sound, pieceLook, onGoTo, start = null }) {
  const total = totalOf(sel);
  // Where they must fit: the start's rows (placed by hand, where they may be placed).
  const depth = startDepth(sel, start && { byHand: start.on, half: start.half });
  // Pivot on with no Codo, Rayo or Zeta: the warning flashes, then over to
  // MATTER, where the three flash (pivot-guide.js).
  const pivotHush = useGuideHush();
  const showPivots = usePivotGuide(lawWarnings(sel).some((w) => w.key === "cantileverPivot"), { quiet: pivotHush.quiet, warnSel: '[data-testid="law-warning-cantileverPivot"]', rowSel: (k) => `[data-testid="lluvia-matter-${k}"]`, goTo: () => onGoTo && onGoTo("matter") });
  // Each piece pictured as the city draws it (made once, a beat after the
  // panel opens; the sign stands in till then).
  const [, setPics] = React.useState(0);
  // A picture's tap: the piece large, in 3D, as the city draws it (user).
  const inspect = usePieceInspect("lluvia", pieceLook);
  React.useEffect(() => {
    if (panel !== "matter" || !pieceLook) return undefined;
    const id = setTimeout(() => { if (piecePicturesReady("lluvia", pieceLook)) setPics((n) => n + 1); }, 120);
    return () => clearTimeout(id);
  }, [panel]);
  const title = { matter: ["MATTER", "物質", CYAN, "#e6fdff"], laws: ["LAWS", "法則", PINK, "#fff0fa"], topologies: ["TOPOLOGIES", "位相", AMBER, "#fff4e0"] }[panel];
  let body;
  if (panel === "matter") {
    body = [
      h("div", { key: "t", style: { display: "flex", justifyContent: "space-between", fontSize: 18, padding: "4px 0 8px", color: "#a8783a" } },
        h("span", null, "PIECES PER SIDE"), h("span", { "data-testid": "lluvia-matter-total", style: { color: piecesFit(sel, sel.cols, depth) ? "#fff27a" : "#ff5a5a" } }, String(total))),
      ...PIECES.map(([k, name, sign, min, max]) => {
        const n = sel.counts[k];
        const set = (v) => { sound("key"); change((s) => { s.counts[k] = Math.max(min, Math.min(max, v)); }); };
        const pic = piecePicture("lluvia", k);
        return h("div", { key: k, "data-testid": `lluvia-matter-${k}`, style: { display: "grid", gridTemplateColumns: "58px minmax(0, 1fr) 44px 30px 44px", alignItems: "center", gap: 6, minHeight: 50, borderBottom: "1px solid rgba(255,179,71,0.12)", color: n ? "#ffe2b0" : "#8a6a3e" } },
          h("button", { type: "button", "data-testid": `lluvia-inspect-${k}`, "aria-label": inWords("{piece} in 3D", { piece: name }), title: inWords("See the {piece} in 3D", { piece: name }), disabled: !pic, onClick: (e) => { sound("key"); inspect.open(k, name, null, e); }, style: { position: "relative", width: 58, height: 44, display: "flex", alignItems: "center", justifyContent: "center", padding: 0, border: 0, background: "transparent", color: "inherit", cursor: pic ? "zoom-in" : "default" } },
            pic ? h("img", { src: pic, alt: "", "data-testid": `lluvia-pic-${k}`, style: { width: 58, height: 44, objectFit: "contain", filter: n ? "none" : "saturate(0.6) brightness(0.8)" } }) : null,
            h("span", { style: { position: pic ? "absolute" : "static", right: -2, bottom: -2, fontFamily: JP, fontSize: pic ? 12 : 17, color: CYAN, textShadow: "0 0 4px #000" } }, sign)),
          h("span", { style: { fontSize: 22 } }, name),
          h("button", { type: "button", "aria-label": inWords("Fewer {piece}", { piece: name }), "data-testid": `lluvia-matter-${k}-dec`, onClick: () => set(n - 1), style: termButton() }, "−"),
          h("span", { style: { textAlign: "center", fontSize: 24, color: "#fff27a" } }, String(n)),
          h("button", { type: "button", "aria-label": inWords("More {piece}", { piece: name }), "data-testid": `lluvia-matter-${k}-inc`, onClick: () => set(n + 1), style: termButton() }, "+"));
      }),
      // As many as fit in two home rows (the board's width is in
      // TOPOLOGIES; and deeper with Anywhere in your half, or placed by
      // hand), and the note once it's a big army.
      !piecesFit(sel, sel.cols, depth) && h("div", { key: "fit", "data-testid": "lluvia-fit", style: { padding: "10px 0 2px", fontSize: 18, lineHeight: 1.25, color: "#ff5a5a" } },
        minColsFor(sel, depth) ? inWords(depth > 2 ? "WON'T FIT {cols} WIDE. NEEDS {need}: WIDEN IT IN TOPOLOGIES." : "WON'T FIT IN TWO HOME ROWS {cols} WIDE. NEEDS {need}: WIDEN IT IN TOPOLOGIES.", { cols: sel.cols, need: minColsFor(sel, depth) }) : "WON'T FIT ON ANY BOARD. TAKE SOME OUT."),
      total > BIG_ARMY && h("div", { key: "big", "data-testid": "lluvia-big-army", style: { padding: "10px 0 2px", fontSize: 17, lineHeight: 1.25, color: "#a8783a" } }, BIG_ARMY_NOTE),
    ];
  } else if (panel === "laws") {
    const warnings = lawWarnings(sel);
    // Every law at once, first in the panel (user: "a switch ... at the top
    // of all custom setting menus to turn all laws on").
    const all = allLawsOn(sel);
    const allRow = h("button", {
      key: "all", type: "button", "data-testid": "lluvia-all-laws", "aria-pressed": all ? "true" : "false",
      onClick: () => { sound("key"); pivotHush.hush(); change((s) => { setAllLaws(s, !allLawsOn(s)); }); },
      style: { display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", alignItems: "center", gap: 10, width: "100%", minHeight: 56, padding: "6px 0 8px", background: "transparent", border: "none", borderBottom: "2px solid rgba(255,179,71,0.35)", textAlign: "left", cursor: "pointer", ...TERM },
    },
    h("span", { style: { display: "flex", flexDirection: "column" } }, h("span", { style: { fontSize: 22, color: "#ffe2b0" } }, "ALL LAWS"), h("span", { "data-testid": "lluvia-all-laws-note", style: { fontSize: 16, color: "#a8783a" } }, "Every law below, on or off at once.", all && warnings.some((w) => w.key === "cantileverPivot") ? " Cantilever pivot needs a Codo, Hombro, Cruce, Bota, Rayo, Zeta, Zurdo or Diestro: add one in MATTER." : "")),
    h("span", { style: { fontSize: 22, color: all ? "#fff27a" : "#7a6040", textShadow: all ? "0 0 8px rgba(255,242,122,0.7)" : "none" } }, all ? "[ ON ]" : "[OFF ]"));
    body = [allRow, ...LAWS.flatMap(([k, name, note]) => {
      const on = !!sel.laws[k];
      // A law that can't do anything with the other choices says why.
      const warn = warnings.filter((w) => w.key === k).map((w) => h("div", { key: w.testid, role: "status", "data-testid": w.testid, ...(w.key === "cantileverPivot" ? { onClick: showPivots, title: "Show me" } : {}), style: { fontSize: 17, color: "#ffb347", padding: "4px 0 8px 14px", borderBottom: "1px solid rgba(255,179,71,0.12)", cursor: w.key === "cantileverPivot" ? "pointer" : "default" } }, "! ", w.text));
      // Shoving's settings, the chassis's (chassis/shove-settings.js),
      // under its row while it's on: whether rolls shove too, or only
      // slides; and whether a shove, a slide's or a roll's, pushes any
      // piece or only the opponent's (user).
      const shove = shoveOf(sel.shove);
      const segBtn = (key, v, now, label) => h("button", {
        key: `${key}-${v}`, type: "button", "data-testid": `lluvia-shove-${key}-${v ? "on" : "off"}`, "aria-pressed": now === v ? "true" : "false",
        onClick: () => { sound("key"); change((s) => setShove(s, key, v)); },
        style: { height: 38, padding: "0 10px", border: "1px solid", borderRadius: 3, font: "400 20px 'VT323', monospace", cursor: "pointer", ...(now === v ? { background: AMBER, color: "#140a04", borderColor: AMBER } : { background: "transparent", color: "#ffcf8a", borderColor: "rgba(255,179,71,0.5)" }) },
      }, label);
      const shoveRow = k === "shoving" && on
        ? h("div", { key: "shove", "data-testid": "lluvia-shove-settings", style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "6px 0 10px 14px", borderBottom: "1px solid rgba(255,179,71,0.12)" } },
          ...SHOVE_SETTINGS.flatMap((st, i) => [
            ...(i ? [h("span", { key: `${st.key}-break`, style: { flexBasis: "100%", height: 0 } })] : []),
            h("span", { key: `${st.key}-h`, style: { fontSize: 17, color: "#a8783a", marginRight: 4 } }, st.name.toUpperCase()),
            ...st.options.map((o) => segBtn(st.key, o.value, shove[st.key], o.name.toUpperCase())),
          ]),
          h("span", { "data-testid": "lluvia-shove-now", style: { flexBasis: "100%", fontSize: 16, color: "#a8783a" } }, shoveNow(sel)))
        : null;
      // Cantilever pivot's own setting, the board's edge (user's checklist:
      // "One setting, 3 choices"), laid out as Shoving's: its three
      // choices, the chosen one's words under them.
      const edge = pivotEdgeOf(sel);
      const edgeBtn = (c) => h("button", {
        key: c.key, type: "button", "data-testid": `lluvia-pivot-edge-${c.key}`, "aria-pressed": edge === c.key ? "true" : "false",
        onClick: () => { sound("key"); change((s) => setPivotEdge(s, c.key)); },
        style: { height: 38, padding: "0 10px", border: "1px solid", borderRadius: 3, font: "400 20px 'VT323', monospace", cursor: "pointer", ...(edge === c.key ? { background: AMBER, color: "#140a04", borderColor: AMBER } : { background: "transparent", color: "#ffcf8a", borderColor: "rgba(255,179,71,0.5)" }) },
      }, c.name.toUpperCase());
      const edgeRow = k === "cantileverPivot" && on
        ? h("div", { key: "pivot-edge", "data-testid": "lluvia-pivot-edge", style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "6px 0 10px 14px", borderBottom: "1px solid rgba(255,179,71,0.12)" } },
          h("span", { style: { fontSize: 17, color: "#a8783a", marginRight: 4 } }, PIVOT_EDGE.name.toUpperCase()),
          ...PIVOT_EDGE.choices.map(edgeBtn),
          h("span", { "data-testid": "lluvia-pivot-edge-now", style: { flexBasis: "100%", fontSize: 16, color: "#a8783a" } }, pivotEdgeChoice(sel).text))
        : null;
      const row = h("button", {
        key: k, type: "button", "data-testid": `lluvia-law-${k}`, "aria-pressed": on ? "true" : "false",
        onClick: () => { sound("key"); change((s) => {
          toggleLaw(s, k); // (one Split movement at a time, and so on)
        }); },
        style: { display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", alignItems: "center", gap: 10, width: "100%", minHeight: 56, padding: "6px 0", background: "transparent", border: "none", borderBottom: "1px solid rgba(255,179,71,0.12)", textAlign: "left", cursor: "pointer", ...TERM },
      },
      h("span", { style: { display: "flex", flexDirection: "column" } }, h("span", { style: { fontSize: 22, color: "#ffe2b0" } }, name), h("span", { style: { fontSize: 16, color: "#a8783a" } }, note)),
      h("span", { style: { fontSize: 22, whiteSpace: "nowrap", color: on ? "#fff27a" : "#7a6040", textShadow: on ? "0 0 8px rgba(255,242,122,0.7)" : "none" } }, on ? "[ ON ]" : "[OFF ]"));
      return [row, ...(shoveRow ? [shoveRow] : []), ...(edgeRow ? [edgeRow] : []), ...warn];
    })];
  } else {
    const flag = (k, label, on = !!sel[k], flip = (s) => { s[k] = !s[k]; }) => h("button", {
      key: k, type: "button", "data-testid": `lluvia-topo-${k}`, "aria-pressed": on ? "true" : "false",
      onClick: () => { sound("key"); change((s) => { flip(s); }); },
      style: { display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", minHeight: 52, background: "transparent", border: "none", borderTop: "1px solid rgba(255,179,71,0.12)", cursor: "pointer", ...TERM, fontSize: 22, color: "#ffe2b0" },
    }, h("span", { style: ROW_WORDS }, label), h("span", { style: { ...ROW_FLAG, color: on ? "#fff27a" : "#7a6040" } }, on ? "[ ON ]" : "[OFF ]"));
    body = [
      h("span", { key: "l", style: { display: "block", fontSize: 18, color: "#a8783a", padding: "6px 0" } }, "BOARD SIZE"),
      h("div", { key: "s", style: { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, paddingBottom: 10 } },
        ...SIZES.map((n) => {
          const on = sel.rows === n && sel.cols === n;
          return h("button", { key: n, type: "button", "data-testid": `lluvia-size-${n}`, "aria-pressed": on ? "true" : "false", onClick: () => { sound("key"); change((s) => { s.rows = n; s.cols = n; }); },
            style: { height: 48, border: "1px solid", borderRadius: 3, font: "400 clamp(18px, 6vw, 24px) 'VT323', monospace", whiteSpace: "nowrap", padding: "0 4px", cursor: "pointer", ...(on ? { background: AMBER, color: "#140a04", borderColor: AMBER } : { background: "transparent", color: "#ffcf8a", borderColor: "rgba(255,179,71,0.5)" }) } }, `${n} × ${n}`);
        })),
      flag("missing", "Missing squares"),
      // (Black hole squares: a law to the engine, a feature of the board
      // here, under Missing squares, user; their place is rolled.)
      flag("holes", HOLES_LAW.name, !!sel.laws.blackHoleSquares, (s) => toggleLaw(s, "blackHoleSquares")),
      // One set or two (user: "add the option to increase the number of
      // black hole sets to 2"): with two, a piece that drops in comes out
      // of either hole on the other half; how they work said under them
      // (user: "an explanation on the setup page for the two black
      // holes"), and with two, the switch to let them out of any of the
      // other three.
      ...(sel.laws.blackHoleSquares ? [h("div", { key: "holesets", "data-testid": "lluvia-hole-sets", style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "4px 0 10px 14px", ...TERM } },
        h("span", { style: { fontSize: 17, color: "#a8783a", marginRight: 4 } }, "SETS"),
        ...[1, 2].map((n) => {
          const on = holeSetsOf(sel) === n;
          return h("button", {
            key: n, type: "button", "data-testid": `lluvia-hole-sets-${n}`, "aria-pressed": on ? "true" : "false",
            onClick: () => { sound("key"); change((s) => { setHoleSets(s, n); }); },
            style: { height: 38, minWidth: 44, padding: "0 12px", border: "1px solid", borderRadius: 3, font: "400 20px 'VT323', monospace", cursor: "pointer", ...(on ? { background: AMBER, color: "#140a04", borderColor: AMBER } : { background: "transparent", color: "#ffcf8a", borderColor: "rgba(255,179,71,0.5)" }) },
          }, String(n));
        }),
        h("span", { "data-testid": "lluvia-hole-explain", style: { flexBasis: "100%", maxWidth: "62ch", fontSize: 17, lineHeight: 1.2, color: "#c8955a" } }, holeSetsText(sel)))] : []),
      ...(sel.laws.blackHoleSquares && holeSetsOf(sel) === 2 ? [h("div", { key: "holeany", style: { paddingLeft: 14 } }, flag("holeAnyExit", HOLE_ANY_EXIT.name))] : []),
      flag("random", "Randomized start"),
      // Anywhere in your half (user: "an option to allow pieces ... anywhere
      // on your side of the board"): where the game sets them out.
      flag("halfStart", HALF_START.name),
      // Place pieces manually (user: "is set out by hand in every relevant menu
      // now?"): the setup's Starting position, not the order's, so it
      // flips the chassis's own choice, as the dock's Start does.
      ...(start ? [
        h("button", {
          key: "byhand", type: "button", "data-testid": "lluvia-topo-byhand", "aria-pressed": start.on ? "true" : "false",
          onClick: () => { sound("key"); start.set(!start.on); },
          style: { display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", minHeight: 52, background: "transparent", border: "none", borderTop: "1px solid rgba(255,179,71,0.12)", cursor: "pointer", ...TERM, fontSize: 22, color: "#ffe2b0" },
        }, h("span", { style: ROW_WORDS }, "Place pieces manually"), h("span", { style: { ...ROW_FLAG, color: start.on ? "#fff27a" : "#7a6040" } }, start.on ? "[ ON ]" : "[OFF ]")),
        ...(start.on ? [h("button", {
          key: "byhalf", type: "button", "data-testid": "lluvia-topo-byhalf", "aria-pressed": start.half ? "true" : "false",
          onClick: () => { sound("key"); start.toggleHalf(); },
          style: { display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", minHeight: 52, background: "transparent", border: "none", borderTop: "1px solid rgba(255,179,71,0.12)", cursor: "pointer", ...TERM, fontSize: 22, color: "#ffe2b0", paddingLeft: 14 },
        }, h("span", { style: ROW_WORDS }, "Anywhere in my half"), h("span", { style: { ...ROW_FLAG, color: start.half ? "#fff27a" : "#7a6040" } }, start.half ? "[ ON ]" : "[OFF ]"))] : []),
      ] : []),
    ];
  }
  return h("div", {
    "data-testid": `lluvia-panel-${panel}`,
    onPointerDown: (e) => e.stopPropagation(),
    style: { "--ec-guide": "#ffb347", "--ec-guide-glow": "rgba(255,179,71,0.45)", "--ec-guide-bg": "rgba(255,179,71,0.14)", ...column, bottom: 10, maxHeight: "74vh", display: "flex", flexDirection: "column", borderRadius: 8, background: "#0e0904", border: "1px solid rgba(255,179,71,0.55)", boxShadow: "inset 0 0 40px rgba(255,140,40,0.14), 0 0 40px rgba(0,0,0,0.8)", overflow: "hidden", ...TERM, width: "min(calc(100% - 20px), 460px)" },
  },
  h("div", { style: { display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", borderBottom: "1px dashed rgba(255,179,71,0.4)" } },
    // (On a phone the breadcrumb goes over the title, and CLOSE stays on
    // the panel: user, "check globally to see if this is happening
    // elsewhere and fix".)
    h("span", { style: { display: "flex", flexWrap: "wrap", alignItems: "baseline", columnGap: 10, rowGap: 2, minWidth: 0, flex: "1 1 auto" } },
      h("span", { style: { fontSize: 16, color: "#a8783a", whiteSpace: "nowrap" } }, "KV-OS >"),
      h("span", { style: { whiteSpace: "nowrap", fontFamily: SAIRA_X, fontWeight: 800, fontSize: 22, letterSpacing: "0.06em", color: title[3], textShadow: TUBE(title[2]) } }, title[0], " ", h("span", { style: { fontFamily: JP, fontSize: 17, color: title[2], textShadow: "none" } }, title[1]))),
    h("button", { type: "button", "data-testid": "lluvia-panel-close", onClick: onClose, style: { marginLeft: "auto", flexShrink: 0, whiteSpace: "nowrap", height: 36, padding: "0 10px", background: "transparent", border: "1px solid rgba(255,179,71,0.6)", borderRadius: 3, color: "#ffcf8a", font: "400 18px 'VT323', monospace", cursor: "pointer" } }, "CLOSE ✕")),
  // (Plain blocks, one under another: in a flex column, and in a grid, the
  // row buttons were sized without their text, held to their 56px least
  // height, so LAWS's notes ran over the next row.)
  h("div", { style: { overflowY: "auto", padding: "8px 14px 14px" } }, ...[].concat(body)),
  inspect.viewer);
}

/* ------------------------------------------------------------ the layer */

const CAPTIONS = { clouds: "Above the clouds, the air is still clean.", below: "Below them, it never stops raining.", street: "Down here, every rule has a price." };

export function LluviaOverlay({ start, x, sel: initialSel, onSelChange, onClose, pieceLook = null }) {
  const canvasRef = React.useRef(null);
  const ctlRef = React.useRef(null);
  const [phase, setPhase] = React.useState(start === "city" ? "city" : "ready");
  const [caption, setCaption] = React.useState("");
  const [panel, setPanel] = React.useState(null);
  const [muted, setMuted] = React.useState(false);
  const [leaving, setLeaving] = React.useState(false);
  const [sel, setSel] = React.useState(() => clone(initialSel));
  // Too many pieces for the board: the pop-up that says so (fit-alert.js;
  // user: "there needs to be a pop-up"). Placed by hand, they need only
  // fit where they may be placed.
  const fitProblem = fitProblemOf(sel, { byHand: !!x.startByHand, half: !!x.ownHalf });
  const [fitOpen, openFit, hideFit] = useFitAlert(!fitProblem);
  const soundStarted = React.useRef(start !== "city");

  React.useEffect(() => {
    bus.emit("overlay", true);
    const canvas = canvasRef.current;
    const ctl = LLUVIA.mount(canvas, {
      mode: start === "city" ? "city" : "descent",
      onCue: (n) => {
        // (After the story: down in the city, the gate's two buttons
        // instead of the signs, over the board.)
        if (n === "city" && gateNext) { setCaption(""); leave(() => openRealityGate()); }
        else if (n === "city") { setPhase("city"); setCaption(""); }
        else if (CAPTIONS[n]) { setPhase("flight"); setCaption(CAPTIONS[n]); }
      },
      onPick: (k) => { ctl.select(k); setPanel(k); },
    });
    ctlRef.current = ctl;
    return () => { ctl.destroy(); bus.emit("overlay", false); };
  }, []);

  const sound = (name) => ctlRef.current && ctlRef.current.sound(name);
  const change = (fn) => setSel((s) => { const n = clone(s); fn(n); onSelChange && onSelChange(n); return n; });
  const wakeSound = () => { if (!soundStarted.current) { soundStarted.current = true; ctlRef.current && ctlRef.current.start(); } };
  const openPanel = (k) => { wakeSound(); sound("select"); ctlRef.current && ctlRef.current.select(k); setPanel(k); };
  const closePanel = () => { sound("close"); ctlRef.current && ctlRef.current.select(null); setPanel(null); };
  // (After the story, or through the ?nova link: the gate next.)
  const gateNext = rulesOpen();
  // Leaving: fade the layer and the city's score, then let go of it.
  const leave = (then) => {
    setLeaving(true);
    if (ctlRef.current) ctlRef.current.setMuted(true);
    setTimeout(() => { then && then(); onClose(); }, 650);
  };
  const begin = () => {
    // (Too many pieces: the pop-up says so, fit-alert.js.)
    if (fitProblem) { sound("key"); openFit(); return; }
    sound("begin");
    leave(() => beginCityGame(sel, x, (s) => x.reopenCity && x.reopenCity(s)));
  };

  const vsAi = x.aiPlayer != null;
  const diff = x.aiDifficulty || "medium";
  const cycleOpponent = () => {
    sound("key");
    if (!vsAi) x.selectOpponent && x.selectOpponent("light");
    else if (diff === "easy") x.setAiDifficulty && x.setAiDifficulty("medium");
    else if (diff === "medium") x.setAiDifficulty && x.setAiDifficulty("hard");
    else { x.setAiDifficulty && x.setAiDifficulty("easy"); x.selectOpponent && x.selectOpponent(null); }
  };
  const total = totalOf(sel), wontFit = !!fitProblem;
  const lawsOn = LAWS.filter(([k]) => sel.laws[k]).length;

  const ready = phase === "ready" && h("div", { key: "ready", style: { position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(5,4,10,0.7) 0%, rgba(5,4,10,0.1) 40%, rgba(5,4,10,0.85) 80%)" } },
    h("div", { style: { ...column, top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 14, padding: "18px 22px 26px" } },
      h("span", { style: { fontFamily: ELITE, fontSize: 13, letterSpacing: "0.1em", color: AMBER } }, "CUSTOM RULES · NUEVA CIUDAD, 2091"),
      h("h1", { style: { margin: 0, fontFamily: SAIRA_X, fontWeight: 800, fontSize: "clamp(48px, 13vw, 72px)", lineHeight: 0.86, color: "#fff4fb", textShadow: TUBE(PINK) } }, "THE RULES", h("br"), "ARE MADE", h("br"), "DOWN THERE"),
      h("span", { style: { fontFamily: ELITE, fontSize: 14, lineHeight: 1.5, color: "#d9d2e6" } }, "Pieces, laws and the shape of the board are sold on the street. Headphones on."),
      h("button", { type: "button", "data-testid": "lluvia-descend", onClick: () => { ctlRef.current && ctlRef.current.start(); setPhase("flight"); },
        style: { height: 66, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 22px", border: `2px solid ${PINK}`, borderRadius: 4, background: "rgba(255,61,187,0.12)", color: "#ffe2f4", cursor: "pointer", boxShadow: "0 0 26px rgba(255,61,187,0.45), inset 0 0 20px rgba(255,61,187,0.18)" } },
        h("span", { style: { fontFamily: SAIRA_X, fontWeight: 800, fontSize: 30, letterSpacing: "0.12em" } }, "DESCEND"), ICON.down),
      h("button", { type: "button", "data-testid": "lluvia-straight-to-board", onClick: () => leave(gateNext ? () => openRealityGate() : null),
        style: { alignSelf: "center", padding: "10px 12px", background: "transparent", border: "none", color: "#b9b2c8", font: `600 15px ${SAIRA}`, letterSpacing: "0.06em", cursor: "pointer" } }, "Straight to the board ›")));

  const flight = phase === "flight" && h("div", { key: "flight", style: { position: "absolute", inset: 0 } },
    h("div", { style: { position: "absolute", inset: 0, pointerEvents: "none", background: "linear-gradient(180deg, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0) 12%, rgba(0,0,0,0) 86%, rgba(0,0,0,0.9) 100%)" } }),
    caption && h("span", { "data-testid": "lluvia-caption", style: { ...column, bottom: 96, padding: "0 24px", textAlign: "center", fontFamily: ELITE, fontSize: 17, lineHeight: 1.4, color: "#f3ecff", textShadow: "0 2px 10px #000" } }, caption),
    h("button", { type: "button", "data-testid": "lluvia-skip", onClick: () => ctlRef.current && ctlRef.current.skip(),
      style: { position: "absolute", right: 16, bottom: 26, height: 44, padding: "0 16px", background: "rgba(5,4,10,0.5)", border: "1px solid rgba(185,178,200,0.45)", borderRadius: 3, color: "#d9d2e6", font: `600 14px ${SAIRA}`, letterSpacing: "0.1em", cursor: "pointer" } }, "SKIP ›"));

  const signButton = (k, label, summary, col, bg, text, sub) => h("button", {
    key: k, type: "button", "data-testid": `lluvia-open-${k}`, onClick: () => openPanel(k),
    style: { height: 52, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: bg, border: `1.5px solid ${col}`, borderRadius: 3, color: text, cursor: "pointer" },
  }, h("span", { style: { font: `700 15px ${SAIRA}`, letterSpacing: "0.1em" } }, label), h("span", { style: { font: "400 15px 'VT323', monospace", color: sub } }, summary));

  const city = phase === "city" && h("div", { key: "city", style: { position: "absolute", inset: 0, pointerEvents: "none" } },
    h("div", { style: { ...column, top: 0, pointerEvents: "auto", display: "grid", gridTemplateColumns: "44px minmax(0, 1fr) 44px", alignItems: "center", gap: 6, padding: "12px 12px 34px", background: "linear-gradient(180deg, rgba(5,4,10,0.9) 0%, rgba(5,4,10,0) 100%)" } },
      h("button", { type: "button", "aria-label": "Back to the board", "data-testid": "lluvia-city-back", onClick: () => leave(), style: { width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", background: "transparent", border: "none", color: "#b9b2c8", cursor: "pointer" } }, ICON.back),
      h("div", { style: { display: "flex", flexDirection: "column", alignItems: "center", gap: 2 } },
        h("span", { style: { fontFamily: ELITE, fontSize: 12, letterSpacing: "0.1em", color: AMBER } }, "NUEVA CIUDAD · 2091"),
        h("span", { style: { fontFamily: SAIRA_X, fontWeight: 700, fontSize: 20, letterSpacing: "0.06em", color: "#f3ecff" } }, "Tap a sign to set the rules")),
      h("button", { type: "button", "aria-label": muted ? "Sound off" : "Sound on", onClick: () => { const m = !muted; setMuted(m); ctlRef.current && ctlRef.current.setMuted(m); }, style: { width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", background: "transparent", border: "none", color: "#b9b2c8", cursor: "pointer" } }, muted ? ICON.mute : ICON.sound)),
    !panel && h("div", { style: { ...column, bottom: 0, pointerEvents: "auto", display: "flex", flexDirection: "column", gap: 10, padding: "40px 14px 16px", background: "linear-gradient(180deg, rgba(5,4,10,0) 0%, rgba(5,4,10,0.92) 36%)" } },
      h("div", { style: { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 } },
        signButton("matter", "MATTER", `${total} pieces`, "rgba(35,230,255,0.7)", "rgba(35,230,255,0.07)", "#c8f8ff", wontFit ? "#ff5a5a" : "#7fdcef"),
        signButton("laws", "LAWS", `${lawsOn} ${lawsOn === 1 ? "law" : "laws"}`, "rgba(255,61,187,0.7)", "rgba(255,61,187,0.07)", "#ffd0ef", "#ef8fcf"),
        signButton("topologies", "TOPOLOGIES", `${sel.cols}×${sel.rows}`, "rgba(255,179,71,0.7)", "rgba(255,179,71,0.07)", "#ffe2b0", "#d9a45e")),
      h("button", { type: "button", "data-testid": "lluvia-opponent", onClick: cycleOpponent, style: { height: 40, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 14px", background: "rgba(5,4,10,0.6)", border: "1px solid rgba(185,178,200,0.35)", borderRadius: 3, color: "#d9d2e6", font: `600 14px ${SAIRA}`, letterSpacing: "0.1em", cursor: "pointer" } },
        h("span", { style: { color: "#8d86a0" } }, "OPPONENT"), h("span", null, vsAi ? inWords("CPU · {level}", { level: tr(diff).toUpperCase() }) : "HUMAN · PASS AND PLAY")),
      // (Greyed while the pieces won't fit, but it answers: the pop-up.)
      h("button", { type: "button", "data-testid": "lluvia-begin", "aria-disabled": wontFit ? "true" : undefined, "data-fits": wontFit ? "false" : "true", onClick: begin, style: { height: 60, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 22px", border: `2px solid ${AMBER}`, borderRadius: 4, background: "rgba(255,179,71,0.12)", color: AMBER, cursor: "pointer", opacity: wontFit ? 0.5 : 1, boxShadow: "0 0 22px rgba(255,179,71,0.35)" } },
        h("span", { style: { fontFamily: SAIRA_X, fontWeight: 800, fontSize: 26, letterSpacing: "0.12em" } }, wontFit ? "PIECES WON'T FIT" : "BEGIN THE GAME"), ICON.arrow)),
    panel && h("div", { style: { position: "absolute", inset: 0, pointerEvents: "auto" }, onPointerDown: closePanel },
      h(Panel, { panel, sel, change, onClose: closePanel, sound, pieceLook, onGoTo: (k) => { ctlRef.current && ctlRef.current.select(k); setPanel(k); },
        start: x && x.onStartByHand ? { on: !!x.startByHand, set: x.onStartByHand, half: !!x.ownHalf, toggleHalf: x.onToggleOwnHalf } : null })));

  return h("div", {
    "data-testid": "lluvia-overlay",
    "data-phase": phase,
    onPointerDown: wakeSound,
    style: { position: "fixed", inset: 0, zIndex: 2100, background: "#05040a", opacity: leaving ? 0 : 1, transition: "opacity 600ms ease", pointerEvents: leaving ? "none" : "auto", overflow: "hidden" },
  },
  h("canvas", { ref: canvasRef, "data-testid": "lluvia-overlay-city", style: { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", touchAction: "none" } }),
  h("div", { "aria-hidden": "true", style: { position: "absolute", inset: 0, pointerEvents: "none", background: "repeating-linear-gradient(180deg, rgba(0,0,0,0.16) 0 1px, rgba(0,0,0,0) 1px 3px)" } }),
  ready, flight, city,
  fitOpen && fitProblem && h(FitAlert, {
    problem: fitProblem, look: LLUVIA_FIT_LOOK, testid: "lluvia-fit-alert", onClose: hideFit,
    // (The city's sizes are square; the width alone does it.)
    onWiden: (n) => { sound("key"); change((s) => { s.cols = n; }); },
    // (To MATTER, where the pieces are.)
    onTakeOut: () => { hideFit(); if (panel !== "matter") openPanel("matter"); },
    // Or anywhere in their half: the city's (placing by hand, they go
    // where you put them), or yours.
    onHalfStart: x.startByHand ? null : () => { sound("key"); change((s) => { s.halfStart = true; }); },
    onPlaceInHalf: x.onStartByHand ? () => { sound("key"); if (!x.startByHand) x.onStartByHand(true); if (!x.ownHalf) x.onToggleOwnHalf(); } : null,
  }));
}
// The too-many-pieces pop-up as the city's terminals draw things.
const LLUVIA_FIT_LOOK = {
  backdrop: "rgba(3,2,6,0.72)", surface: "rgba(10,7,16,0.97)", ink: "#f3ecff", muted: "#b9b2c8", accent: AMBER, accentInk: "#140a04", warn: "#ff5a5a",
  line: "rgba(255,179,71,0.5)", lineW: "1.5px", radius: "4px", display: SAIRA_X, displayWeight: 800, body: SAIRA,
  caps: "uppercase", track: "0.08em", glow: "0 0 10px rgba(255,90,90,0.55)", shadow: "0 0 30px rgba(255,61,187,0.25), 0 20px 50px rgba(0,0,0,0.6)",
};
