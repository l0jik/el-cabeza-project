/* Theme Lab: the 3-D presentation of one design direction.

   The chassis asks a theme for its board (texture, slab materials,
   grid), its pieces, its legal-move markers, its black holes and missing
   squares. These are those hooks, driven by a spec from specs.js. They
   only decide how things look: where anything is, and whether a move is
   legal, the chassis and the engine decide. */

import * as THREE from "three";
import {
  BOARD_ROWS, BOARD_COLS, SLAB_X, SLAB_Z, SLAB_THICKNESS, SQUARE_SIZE, OFF_X, OFF_Z,
  DISC_DIAM, DISC_H, PIECE_SCALE, CABEZA_SCALE, PIECE_META,
} from "../../engine/constants.js";
import { makeRoundedBox, makePolycubeSmooth, voxCubeCenters } from "../../engine/geometry.js";
import { paintBoard, pieceSurface, markTexture, squareName, paintGroundSheet } from "./paint.js";
import { createMonolithLand } from "./monoliths.js";
import { seedOf, snapTurn } from "./hewn.js";
import { cutStone, cellsOf, turnTo, stoneMaterial } from "./roughcut.js";
import { quality } from "../tienda-quality.js";
import { MONOLITH_MARKERS, markerKind, buildMonolithMarker } from "./monolith-markers.js";

const hex = (css) => new THREE.Color(css).getHex();

/* Many flat or raised boxes as one geometry: grids made of real strips
   and bars stay one draw call. Each box: centre x/z, width (x), depth
   (z), height, and base y. The bottom face is left off (never seen). */
function boxesGeometry(boxes) {
  const pos = [], nor = [], idx = [];
  let v = 0;
  const quad = (a, b, c, d, n) => {
    pos.push(...a, ...b, ...c, ...d);
    for (let i = 0; i < 4; i++) nor.push(...n);
    idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
    v += 4;
  };
  boxes.forEach(({ x, z, w, d, h, y = 0 }) => {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y0 = y, y1 = y + h;
    quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
    if (h > 0) {
      quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
      quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
      quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);
      quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/* Every grid line (both directions, borders included) as boxes of the
   given width/height, lifted to y. */
function gridLines(width, height, y, { borders = true, skipInner = false } = {}) {
  const boxes = [];
  for (let i = 0; i <= BOARD_COLS; i++) {
    const edge = i === 0 || i === BOARD_COLS;
    if ((edge && !borders) || (!edge && skipInner)) continue;
    boxes.push({ x: i * SQUARE_SIZE - OFF_X, z: 0, w: width, d: OFF_Z * 2 + width, h: height, y });
  }
  for (let i = 0; i <= BOARD_ROWS; i++) {
    const edge = i === 0 || i === BOARD_ROWS;
    if ((edge && !borders) || (!edge && skipInner)) continue;
    boxes.push({ x: 0, z: i * SQUARE_SIZE - OFF_Z, w: OFF_X * 2 + width, d: width, h: height, y });
  }
  return boxes;
}

/* The colour of each ground's far underlay (its sheet's own base). */
const UNDERLAY = { console: "#0E1C33", machine: "#2A2927", plinth: "#8B877F", mondrian: "#F4F2EC" };

export function createScene(spec) {
  const C = spec.colors;
  const P = spec.pieces;
  const EDGE_RADIUS = P.edgeRadius;
  const OUT = P.outline ? P.outline.t : 0;
  /* The shell's floor sits SHELL_LIFT above the board, not flush (as
     themes/wood-set.js: flush, a low view broke the line under a piece
     into crawling dashes). outlineYOffset is the whole at-rest lift. */
  const SHELL_LIFT = P.outline ? 0.003 : 0;
  /* Each side's edge-line colour, if it has one (pieceMaterial). */
  const edgeHex = (isDark) => (P.edges ? (isDark ? P.edges.dark : P.edges.light) : undefined);

  /* ---------------- board */
  function makeBoardTexture() { return paintBoard(spec); }

  function buildSlabMaterials(boardTex) {
    const B = spec.board;
    const Top = B.clearcoat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    const top = new Top({
      map: boardTex, roughness: B.roughness ?? 0.8, metalness: B.metalness ?? 0,
      ...(B.clearcoat ? { clearcoat: B.clearcoat, clearcoatRoughness: 0.2 } : {}),
      polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 3,
    });
    const side = () => new THREE.MeshStandardMaterial({ color: B.sideColor, roughness: Math.min(1, (B.roughness ?? 0.8) + 0.05), metalness: B.metalness ?? 0 });
    return [side(), side(), top, side(), side(), side()];
  }

  function makeGrid() {
    const group = new THREE.Group();
    const G = spec.board.grid;
    const col = hex(C.boardGrid);
    const op = spec.board.gridOpacity;
    const add = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.receiveShadow = true; group.add(m); return m; };
    const flat = (o = op, c = col) => new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o, depthWrite: o >= 1 });
    if (G === "hairline") {
      add(boxesGeometry(gridLines(0.012, 0, 0.05)), flat(), "grid-lines");
      add(boxesGeometry(gridLines(0.03, 0, 0.051, { skipInner: true })), flat(1), "grid-border");
    } else if (G === "ink") {
      add(boxesGeometry(gridLines(0.022, 0, 0.05)), flat(), "grid-lines");
      add(boxesGeometry(gridLines(0.05, 0, 0.051, { skipInner: true })), flat(1), "grid-border");
    } else if (G === "bars") {
      // De Stijl: the black structure stands up out of the enamel.
      const mat = new THREE.MeshPhysicalMaterial({ color: 0x0e0e0e, roughness: 0.3, clearcoat: 0.8 });
      const bars = add(boxesGeometry(gridLines(0.085, 0.07, 0)), mat, "grid-bars");
      bars.castShadow = true;
    } else if (G === "machined") {
      add(boxesGeometry(gridLines(0.018, 0, 0.05)), flat(0.75, 0x1c2127), "grid-lines");
      const hi = boxesGeometry(gridLines(0.008, 0, 0.051).map((b) => ({ ...b, x: b.x + 0.014, z: b.z + 0.014 })));
      add(hi, flat(0.5, 0xffffff), "grid-highlight");
    } else if (G === "groove") {
      add(boxesGeometry(gridLines(0.045, 0, 0.05)), flat(0.62, 0x1d1b19), "grid-lines");
      const hi = boxesGeometry(gridLines(0.012, 0, 0.051).map((b) => ({ ...b, x: b.x + 0.03, z: b.z + 0.03 })));
      add(hi, flat(0.28, 0xffffff), "grid-highlight");
    } else if (G === "engraved") {
      add(boxesGeometry(gridLines(0.01, 0, 0.05)), flat(op, 0xaec2e2), "grid-lines");
      add(boxesGeometry(gridLines(0.035, 0, 0.051, { skipInner: true })), flat(1, hex(C.accentPrimary)), "grid-border");
    } else if (G === "thick") {
      add(boxesGeometry(gridLines(0.06, 0, 0.05)), flat(1, 0x000000), "grid-lines");
    } else if (G === "crosshair") {
      // Only the crossings, as tiny crosses; the lines themselves are gone.
      const boxes = [];
      const arm = SQUARE_SIZE * 0.07, t = 0.008;
      for (let i = 0; i <= BOARD_COLS; i++) for (let j = 0; j <= BOARD_ROWS; j++) {
        const x = i * SQUARE_SIZE - OFF_X, z = j * SQUARE_SIZE - OFF_Z;
        boxes.push({ x, z, w: arm * 2, d: t, h: 0, y: 0.05 }, { x, z, w: t, d: arm * 2, h: 0, y: 0.05 });
      }
      add(boxesGeometry(boxes), flat(op, 0x000000), "grid-ticks");
    } else if (G === "channels") {
      // Fusion: deep structural channels, dark and raised, a Swiss-thin
      // measure line along each.
      const mat = new THREE.MeshStandardMaterial({ color: 0x252422, roughness: 0.7, metalness: 0.4 });
      const ch = add(boxesGeometry(gridLines(0.075, 0.055, 0)), mat, "grid-channels");
      ch.castShadow = true;
      add(boxesGeometry(gridLines(0.008, 0, 0.0565)), flat(0.9, hex(C.accentSecondary)), "grid-measure");
    }
    return group;
  }

  /* ---------------- pieces */
  function pieceMaterial(isDark, isDisc = false) {
    const m = isDark ? P.dark : P.light;
    const Mat = m.clearcoat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    const mat = new Mat({
      color: m.color, roughness: m.roughness, metalness: m.metalness || 0,
      ...(m.clearcoat ? { clearcoat: m.clearcoat, clearcoatRoughness: 0.08 } : {}),
    });
    const tex = pieceSurface(m.texture);
    if (tex) mat.map = tex;
    /* Edge lines (Minimal Mono: white on the black pieces, black on the
       white; user: "Black pieces in minimal mono need edge delineation
       because they're just a black mass", then "Minimal mono white
       pieces need the same thing, but just the opposite"). Matte black
       faces shade the same black whichever way they face, and lit matte
       white ones wash out to the same white, so nothing showed where the
       top met the sides. The rounded edges are painted in the side's
       edge colour instead: every facet that faces more than about 12
       degrees off the nearest axis of the piece's own frame, which is
       the fillet along every outside edge and never a flat face. The
       facet's own facing (from the slopes of its position across the
       screen), not the smoothed vertex normals: an odd piece's flat
       faces blend those across whole faces, and painted smears. The
       Cabeza's disc has no fillet; it gets rings (buildPieceVisual). */
    if (edgeHex(isDark) != null && !isDisc) {
      const edge = new THREE.Color(edgeHex(isDark));
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uEdgeColor = { value: edge };
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vPiecePos;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPiecePos = position;");
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vPiecePos;\nuniform vec3 uEdgeColor;")
          .replace("#include <color_fragment>", `#include <color_fragment>
            {
              vec3 an = abs(normalize(cross(dFdx(vPiecePos), dFdy(vPiecePos))));
              float onAxis = max(an.x, max(an.y, an.z));
              diffuseColor.rgb = mix(diffuseColor.rgb, uEdgeColor, 1.0 - smoothstep(0.96, 0.98, onAxis));
            }`);
      };
      mat.customProgramCacheKey = () => "lab-piece-edges";
    }
    return mat;
  }

  /* The face on top of a piece at rest, in its own frame: where to put
     the printed mark, and how big. */
  function topFace(piece, isDisc) {
    if (isDisc) return { x: 0, y: (DISC_H * CABEZA_SCALE) / 2, z: 0, w: DISC_DIAM * CABEZA_SCALE * 0.72, d: DISC_DIAM * CABEZA_SCALE * 0.72 };
    if (piece.vox) {
      const cs = voxCubeCenters(piece, PIECE_SCALE);
      const topY = Math.max(...cs.map((c) => c[1]));
      const c = cs.filter((q) => Math.abs(q[1] - topY) < 1e-4).sort((a, b) => a[2] - b[2] || a[0] - b[0])[0];
      return { x: c[0], y: c[1] + PIECE_SCALE / 2, z: c[2], w: PIECE_SCALE * 0.9, d: PIECE_SCALE * 0.9 };
    }
    return { x: 0, y: (piece.z * PIECE_SCALE) / 2, z: 0, w: piece.w * PIECE_SCALE * 0.9, d: piece.h * PIECE_SCALE * 0.9 };
  }

  /* Rough-cut stones (the Monolith's, pieces.hewn; user: "the blocks,
     themselves need to be rough-hewn, not perfect looking", then "The
     pieces on the board must be more rough cut than they currently
     are"): each piece a stone of its own (seeded by its id), cut out of
     its cubes along a score of planes, its facets shaded flat, never past
     its squares (roughcut.js); the odd-shaped ones too, and the Cabeza a
     round stone with no mark. Cut once and kept: a piece that rolls gets
     the same stone turned. The chassis hands back the mesh it rolled,
     turned a quarter, before building the piece again; that turn on the
     stone's last one is tried first, then the last one alone (a slide, a
     fall through a singularity), then whichever of a cube's 24 puts its
     cubes where they are now (an undo, a replay). So the same facets come
     down where they went over. */
  const hewnTurns = new Map(); // piece id -> { mesh, turn }
  const stones = new Map(); // piece id -> { stone, type, kind }
  const STONES_KEPT = 96;
  function roughGeometry(piece, isDark, isDisc) {
    if (!P.hewn) return null;
    const kind = (isDark ? P.dark : P.light).texture || "basalt", seed = seedOf(piece.id);
    let held = stones.get(piece.id), turn = null;
    if (held && held.type === piece.type && held.kind === kind) {
      const prev = hewnTurns.get(piece.id), tries = [];
      if (prev) tries.push(snapTurn(new THREE.Quaternion().copy(prev.mesh.quaternion).multiply(prev.turn)), prev.turn);
      turn = turnTo(held.stone, piece, tries);
    }
    if (!turn) {
      const detail = quality().detail;
      const stone = isDisc
        ? cutStone({ disc: { r: (DISC_DIAM * CABEZA_SCALE) / 2, h: DISC_H * CABEZA_SCALE }, stone: kind, seed, detail })
        : cutStone({ cells: cellsOf(piece), S: PIECE_SCALE, stone: kind, seed, detail });
      held = { stone, type: piece.type, kind };
      stones.delete(piece.id); stones.set(piece.id, held);
      if (stones.size > STONES_KEPT) { const [oldest] = stones.keys(); stones.get(oldest).stone.geo.dispose(); stones.delete(oldest); }
      turn = new THREE.Quaternion();
    }
    const geo = held.stone.geo.clone();
    if (1 - Math.abs(turn.w) > 1e-9) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(turn)); // (r128: no BufferGeometry.applyQuaternion)
    return { geo, turn, mat: stoneMaterial(pieceSurface((isDark ? P.dark : P.light).texture), 1 / PIECE_SCALE) };
  }

  function buildPieceVisual({ piece, isDark, isDisc, geo, center, y }) {
    const rough = roughGeometry(piece, isDark, isDisc);
    if (rough) geo.dispose(); // (the chassis's smooth one, not used)
    const mesh = new THREE.Mesh(rough ? rough.geo : geo, rough ? rough.mat : pieceMaterial(isDark, isDisc));
    if (rough) hewnTurns.set(piece.id, { mesh, turn: rough.turn });
    mesh.position.set(center.x, y, center.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // (The squares it stands on, cols x rows, for the marks round it:
    // ambient.js.)
    mesh.userData = { pieceId: piece.id, kind: "piece", cols: piece.w, rows: piece.h };

    if (P.mark) {
      const f = topFace(piece, isDisc);
      const meta = PIECE_META[piece.type] || { label: "?" };
      const tex = markTexture(spec, P.mark, {
        label: meta.label, owner: piece.owner, type: piece.type,
        square: Number.isFinite(piece.row) && Number.isFinite(piece.col) ? squareName(piece.row, piece.col) : "", w: Math.max(1, Math.round(f.w / f.d)), h: Math.max(1, Math.round(f.d / f.w)),
        isCabeza: piece.type === "cabeza",
      });
      if (tex) {
        const g2 = isDisc ? new THREE.CircleGeometry(f.w / 2, 40) : new THREE.PlaneGeometry(f.w, f.d);
        const m2 = new THREE.MeshStandardMaterial({
          map: tex, transparent: true, roughness: (isDark ? P.dark : P.light).roughness, metalness: 0,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false,
        });
        const decal = new THREE.Mesh(g2, m2);
        decal.rotation.x = -Math.PI / 2;
        // Each side's marks read upright from its own end of the board.
        if (isDark) decal.rotation.z = Math.PI;
        decal.position.set(f.x, f.y + 0.002, f.z);
        decal.userData = { kind: "mark" };
        mesh.add(decal);
        mesh.addEventListener("removed", () => { g2.dispose(); m2.dispose(); });
      }
    }

    if (isDisc && edgeHex(isDark) != null) {
      // The disc's two rims as thin rings (see pieceMaterial's edge lines).
      const R = (DISC_DIAM * CABEZA_SCALE) / 2, H = (DISC_H * CABEZA_SCALE) / 2;
      const ringGeo = new THREE.TorusGeometry(R, 0.012, 6, 64);
      const ringMat = new THREE.MeshStandardMaterial({ color: edgeHex(isDark), roughness: 1, metalness: 0 });
      for (const ry of [H, -H]) {
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = ry;
        ring.userData = { kind: "edge" };
        mesh.add(ring);
      }
      mesh.addEventListener("removed", () => { ringGeo.dispose(); ringMat.dispose(); });
    }

    let shell;
    if (P.outline) {
      const T = OUT;
      const shellGeo = isDisc
        ? new THREE.CylinderGeometry((DISC_DIAM * CABEZA_SCALE) / 2 + T, (DISC_DIAM * CABEZA_SCALE) / 2 + T, DISC_H * CABEZA_SCALE + T * 2, 40)
        : piece.vox
          ? makePolycubeSmooth(piece, PIECE_SCALE, EDGE_RADIUS + T, T)
          : makeRoundedBox(piece.w * PIECE_SCALE + T * 2, piece.z * PIECE_SCALE + T * 2, piece.h * PIECE_SCALE + T * 2, EDGE_RADIUS + T);
      shell = new THREE.Mesh(shellGeo, new THREE.MeshBasicMaterial({ color: isDark ? P.outline.dark : P.outline.light, side: THREE.BackSide, shadowSide: THREE.BackSide }));
      shell.castShadow = true;
      shell.position.set(center.x, y + T + SHELL_LIFT, center.z);
    } else {
      shell = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ visible: false }));
      shell.position.set(center.x, y, center.z);
    }
    shell.userData = { pieceId: piece.id, kind: "shell" };
    return { mesh, shell };
  }

  /* ---------------- legal moves */
  const dirVec = (dir) => {
    const s = String(dir || "");
    const m = s.match(/(?:^|[^A-Za-z])([NS]?[EW]?)(?:$|[^A-Za-z])/) || s.match(/([NSEW]{1,2})$/);
    const d = (m && m[1]) || "";
    return { x: (d.includes("E") ? 1 : 0) - (d.includes("W") ? 1 : 0), z: (d.includes("S") ? 1 : 0) - (d.includes("N") ? 1 : 0) };
  };

  function buildMoveIndicator({ cx, cz, hx, hz, isCrush, dir }) {
    const root = new THREE.Group();
    root.position.set(cx, 0, cz);
    const mats = [], geos = [];
    const basic = (color, extra = {}) => { const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, ...extra }); mats.push(m); return m; };
    const mesh = (geo, mat, y = 0.056) => { geos.push(geo); const m = new THREE.Mesh(geo, mat); m.position.y = y; root.add(m); return m; };
    const flatGeo = (boxes) => boxesGeometry(boxes.map((b) => ({ h: 0, y: 0, ...b })));
    const accent = hex(C.accentPrimary);
    // (The Monolith's, monolith-markers.js: its hearth, the dressed margin
    // and a subdued firelight; each of the five it was chosen from tried
    // with ?marker=<name> on the page.)
    const K = spec.ground === "monoliths" ? markerKind(spec.indicator) : spec.indicator;
    let tick = () => {};
    let level = 0;

    if (K === "corners") {
      // Swiss: four red corner marks, exact, no fill.
      const l = Math.min(hx, hz) * 0.42, t = isCrush ? 0.05 : 0.03;
      const bx = [];
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => {
        bx.push({ x: sx * (hx - l / 2), z: sz * (hz - t / 2), w: l, d: t }, { x: sx * (hx - t / 2), z: sz * (hz - l / 2), w: t, d: l });
      });
      mesh(flatGeo(bx), basic(accent));
      if (isCrush) mesh(flatGeo([{ x: 0, z: 0, w: hx * 0.5, d: 0.03 }, { x: 0, z: 0, w: 0.03, d: hz * 0.5 }]), basic(accent));
    } else if (Object.prototype.hasOwnProperty.call(MONOLITH_MARKERS, K)) {
      const mk = buildMonolithMarker(K, { hx, hz, isCrush, dir: dirVec(dir) });
      root.add(mk.group);
      mats.push(...mk.mats);
      geos.push(...mk.geos);
      tick = mk.tick;
    } else if (K === "recess") {
      // De Stijl: the field sinks, lined in yellow.
      mesh(flatGeo([{ x: 0, z: 0, w: hx * 1.9, d: hz * 1.9 }]), basic(0x0e0e0e, {}), 0.052);
      mesh(flatGeo([{ x: 0, z: 0, w: hx * 1.7, d: hz * 1.7 }]), basic(isCrush ? hex(C.accentPrimary) : hex(C.accentTertiary)), 0.054);
      mesh(flatGeo([{ x: 0, z: 0, w: hx * 1.45, d: hz * 1.45 }]), basic(0xf6f5f0), 0.056);
    } else if (K === "block") {
      // Brutalism: a thick black frame, and a solid block for a crush.
      const t = isCrush ? hx : 0.09;
      mesh(boxesGeometry([
        { x: 0, z: -hz + t / 2, w: hx * 2, d: t, h: 0.03, y: 0 }, { x: 0, z: hz - t / 2, w: hx * 2, d: t, h: 0.03, y: 0 },
        { x: -hx + t / 2, z: 0, w: t, d: hz * 2, h: 0.03, y: 0 }, { x: hx - t / 2, z: 0, w: t, d: hz * 2, h: 0.03, y: 0 },
      ]), basic(isCrush ? hex(C.accentSecondary) : 0x111111), 0.05);
    } else if (K === "glyph") {
      // New Typography: a red square bullet and a rule, set on the page.
      const s = Math.min(hx, hz) * 0.36;
      mesh(flatGeo([{ x: 0, z: 0, w: s, d: s }]), basic(accent));
      mesh(flatGeo([{ x: 0, z: hz * 0.62, w: hx * 1.4, d: 0.02 }]), basic(0x141210));
      if (isCrush) mesh(flatGeo([{ x: 0, z: 0, w: hx * 1.7, d: 0.05 }]), basic(accent));
    } else if (K === "brackets") {
      // Corporate Swiss: yellow bracket pairs and a centre tick.
      const t = 0.028, l = hz * 0.5;
      mesh(flatGeo([
        { x: -hx + t / 2, z: 0, w: t, d: l * 2 }, { x: -hx + 0.07, z: -l + t / 2, w: 0.14, d: t }, { x: -hx + 0.07, z: l - t / 2, w: 0.14, d: t },
        { x: hx - t / 2, z: 0, w: t, d: l * 2 }, { x: hx - 0.07, z: -l + t / 2, w: 0.14, d: t }, { x: hx - 0.07, z: l - t / 2, w: 0.14, d: t },
        { x: 0, z: 0, w: 0.12, d: t }, { x: 0, z: 0, w: t, d: 0.12 },
      ]), basic(isCrush ? 0xff5a36 : accent));
    } else if (K === "pop") {
      // Neo-brutalism: a mint tile with a black edge and a hard shadow.
      mesh(flatGeo([{ x: hx * 0.12, z: hz * 0.12, w: hx * 1.6, d: hz * 1.6 }]), basic(0x000000), 0.052);
      mesh(flatGeo([{ x: 0, z: 0, w: hx * 1.6, d: hz * 1.6 }]), basic(0x000000), 0.054);
      mesh(flatGeo([{ x: 0, z: 0, w: hx * 1.45, d: hz * 1.45 }]), basic(isCrush ? hex(C.accentPrimary) : 0x9ff0c8), 0.056);
    } else if (K === "crosshair") {
      // Minimal Mono: a small cross; a crush adds a hairline ring.
      const a = Math.min(hx, hz) * 0.22;
      mesh(flatGeo([{ x: 0, z: 0, w: a * 2, d: 0.012 }, { x: 0, z: 0, w: 0.012, d: a * 2 }]), basic(0x000000));
      if (isCrush) { const rg = new THREE.RingGeometry(a * 1.5, a * 1.5 + 0.014, 48); const r = mesh(rg, basic(0x000000)); r.rotation.x = -Math.PI / 2; }
    } else if (K === "slide") {
      // Fusion: a plate slides out from under the board toward the square
      // as the marker comes up, a yellow tongue with a red index.
      const v = dirVec(dir);
      const plate = new THREE.Group(); root.add(plate);
      const pg = boxesGeometry([{ x: 0, z: 0, w: hx * 1.7, d: hz * 1.7, h: 0.02, y: 0 }]);
      const ig = boxesGeometry([{ x: 0, z: 0, w: hx * 0.5, d: 0.05, h: 0.001, y: 0.02 }]);
      geos.push(pg, ig);
      const pm = basic(isCrush ? hex(C.accentPrimary) : hex(C.accentSecondary));
      plate.add(new THREE.Mesh(pg, pm));
      const im = new THREE.Mesh(ig, basic(isCrush ? 0xf2b705 : hex(C.accentPrimary)));
      plate.add(im);
      plate.position.y = 0.035;
      const from = { x: -v.x * SQUARE_SIZE * 0.9, z: -v.z * SQUARE_SIZE * 0.9 };
      let shown = 0;
      tick = () => {
        shown += (level - shown) * 0.18;
        const k = 1 - Math.pow(1 - Math.min(1, shown), 3);
        plate.position.x = from.x * (1 - k);
        plate.position.z = from.z * (1 - k);
      };
    }

    return {
      root,
      // The chassis's hot/cold opacity (about 0.35 cold, 0.9 hot) is
      // pushed up: these markers are printed and painted things, and at
      // a third of their strength they read as stains.
      // (A material's userData.k: its share of that; userData.flick: a
      // flicker its tick sets.)
      setOpacity(v) { level = v > 0.02 ? 1 : 0; mats.forEach((m) => { m.userData.base = Math.min(1, v * 2.1); m.opacity = m.userData.base * (m.userData.k ?? 1) * (m.userData.flick ?? 1); }); },
      tick(now) {
        tick(now);
        for (const m of mats) if (m.userData.flick != null) m.opacity = (m.userData.base || 0) * (m.userData.k ?? 1) * m.userData.flick;
      },
      dispose() { geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); root.traverse((o) => { if (o.geometry && !geos.includes(o.geometry)) o.geometry.dispose(); }); },
    };
  }

  /* ---------------- black holes and missing squares, in the theme's terms */
  /* The Monolith's: cut into its floor (the board is the rock there, level
     at 0: monolith-ground.js), not laid on it. A jagged outline, `r` out
     at `k` points, from fixed numbers. */
  const jagged = (r, k, seed, wob = 0.14) => {
    const pts = [];
    for (let i = 0; i < k; i++) { const a = (i / k) * Math.PI * 2, f = 1 - wob / 2 + wob * ((Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453) % 1 + 1) % 1; pts.push(new THREE.Vector2(Math.cos(a) * r * f, Math.sin(a) * r * f)); }
    return pts;
  };
  const CARVED = spec.ground === "monoliths";
  function carvedPit(center, outline, ring, seed) {
    const g = new THREE.Group();
    const pit = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(outline)), new THREE.MeshBasicMaterial({ color: hex(C.hole || "#08090B"), polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
    pit.rotation.x = -Math.PI / 2; pit.position.set(center.x, 0.005, center.z);
    g.add(pit);
    if (ring) {
      // Its broken rim: fresh stone, paler, a band round the pit. Its
      // outer edge kept outside the pit's at every angle (user, a phone
      // recording of a Singularity game in the Monolith: "possible Z
      // fighting or something else causing the artifacting, flashing of
      // the singularity hole at the on the bottom half of the player
      // screen."): jagged's wobble reaches 21% out (its % binds after the
      // *), so on some squares the pit's outline poked past the rim's
      // edge, the band's hole couldn't be cut, and the rim was drawn as a
      // whole disc over the pit, the two a five-thousandth of a square
      // apart, fighting for every pixel: a pale disc, the black flashing through.
      // (Same angles both: each of the rim's points at least 6% past the
      // pit's at its angle; else past its widest.)
      const widest = Math.max(...outline.map((q) => q.length()));
      const outer = jagged(ring.r, ring.k, seed + 7, 0.1).map((q, i) => q.clone().setLength(Math.max(q.length(), (ring.k === outline.length ? outline[i].length() : widest) * 1.06)));
      const shape = new THREE.Shape(outer);
      shape.holes.push(new THREE.Path(outline.slice().reverse()));
      const rim = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: ring.color, transparent: true, opacity: ring.opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
      rim.rotation.x = -Math.PI / 2; rim.position.set(center.x, 0.0052, center.z);
      g.add(rim);
    }
    return g;
  }
  function buildBlackHoleVisual({ center, radius }) {
    if (CARVED) {
      const g = carvedPit(center, jagged(radius, 22, center.x * 3.1 + center.z), { r: radius * 1.16, k: 22, color: hex(C.accentPrimary), opacity: 0.85 }, center.x + center.z * 1.7);
      g.name = `lab-${spec.id}-hole`;
      return g;
    }
    const g = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 48), new THREE.MeshBasicMaterial({ color: hex(C.hole || (spec.id === "minimalMono" ? "#000000" : C.textPrimary === "#EAE6DF" ? "#111111" : C.textPrimary)), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 }));
    disc.rotation.x = -Math.PI / 2; disc.position.set(center.x, 0.058, center.z);
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 1.02, radius * 1.14, 48), new THREE.MeshBasicMaterial({ color: hex(C.accentPrimary) }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(center.x, 0.059, center.z);
    g.add(disc, ring);
    g.name = `lab-${spec.id}-hole`;
    return g;
  }
  function buildMissingSquareVisual({ center, size }) {
    const s = size ?? SQUARE_SIZE;
    if (CARVED) {
      // The square broken out of the floor: a pit, its edges chipped.
      const h = s * 0.47, seed = center.x * 2.3 + center.z * 5.1, out = [];
      for (const [x0, z0, x1, z1] of [[-h, -h, h, -h], [h, -h, h, h], [h, h, -h, h], [-h, h, -h, -h]]) {
        for (let i = 0; i < 5; i++) { const t = i / 5, j = (((Math.sin(seed + out.length * 12.9898) * 43758.5453) % 1) + 1) % 1; out.push(new THREE.Vector2(x0 + (x1 - x0) * t - (x0 + (x1 - x0) * t) * j * 0.07, z0 + (z1 - z0) * t - (z0 + (z1 - z0) * t) * j * 0.07)); }
      }
      const g = carvedPit(center, out, null, seed);
      g.name = `lab-${spec.id}-missing`;
      return g;
    }
    const g = new THREE.Group();
    const pit = new THREE.Mesh(new THREE.PlaneGeometry(s * 0.98, s * 0.98), new THREE.MeshBasicMaterial({ color: hex(C.bgSecondary === "#FFFFFF" ? "#EDEDED" : C.bgSecondary), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 }));
    pit.rotation.x = -Math.PI / 2; pit.position.set(center.x, 0.057, center.z);
    const x = new THREE.Mesh(boxesGeometry([{ x: 0, z: 0, w: s * 0.9, d: 0.02, h: 0, y: 0 }]), new THREE.MeshBasicMaterial({ color: hex(C.textSecondary.startsWith("rgba") ? "#888888" : C.textSecondary) }));
    x.rotation.y = Math.PI / 4; x.position.set(center.x, 0.058, center.z);
    const x2 = x.clone(); x2.rotation.y = -Math.PI / 4;
    g.add(pit, x, x2);
    g.name = `lab-${spec.id}-missing`;
    return g;
  }

  /* ---------------- the ground: the composition the board is set into */
  function buildGround() {
    const group = new THREE.Group();
    group.name = `lab-${spec.id}-ground`;
    const below = -SLAB_THICKNESS - 0.002;
    const plane = (w, d, mat, y = below) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; group.add(m); return m; };
    const box = (x, z, w, d, h, color, y = below, extra = {}) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra }));
      m.position.set(x, y + h / 2, z); m.castShadow = true; m.receiveShadow = true; group.add(m); return m;
    };
    const R = Math.max(SLAB_X, SLAB_Z);
    const kind = spec.ground;
    // The Monolith's land (monoliths.js): its own ground, sky and fog, so
    // no underlay; it turns with the board (ambient.js hangs it on the
    // board group, ticks it, and sets its fog on the scene).
    if (kind === "monoliths") {
      const land = createMonolithLand();
      land.group.userData.land = land;
      land.group.userData.makeFog = land.fog;
      return land.group;
    }
    // A far underlay in the direction's ground colour, so the setup
    // screen's low view never runs off the edge of a sheet.
    const under = new THREE.Mesh(new THREE.PlaneGeometry(R * 16, R * 16), new THREE.MeshBasicMaterial({ color: hex(UNDERLAY[kind] || C.bgPrimary) }));
    under.rotation.x = -Math.PI / 2; under.position.y = below - 0.05; group.add(under);
    if (kind === "sheet" || kind === "typeSheet" || kind === "console" || kind === "machine") {
      const size = R * 3.2;
      const tex = paintGroundSheet(spec, kind, size);
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: kind === "console" ? 0.4 : 0.95, metalness: kind === "console" ? 0.5 : 0 });
      // (Its bare paper carries on past the painted sheet, the edge's own
      // colour: on a phone the picture moves down for a finished game's
      // read-out, and the sheet's end came into view at the top.)
      const more = 1.35;
      tex.repeat.set(more, more); tex.offset.set((1 - more) / 2, (1 - more) / 2);
      plane(size * more, size * more, mat);
      if (kind === "machine") {
        // The board sits in a heavy charcoal frame with a red index bar.
        box(0, 0, SLAB_X + 0.9, SLAB_Z + 0.9, 0.12, 0x242322, below, { metalness: 0.3 });
        box(-SLAB_X / 2 - 0.3, 0, 0.12, SLAB_Z * 0.4, 0.2, hex(C.accentPrimary), below);
      }
      if (kind === "sheet") box(0, 0, SLAB_X + 0.12, SLAB_Z + 0.12, 0.004, 0x000000, below);
    } else if (kind === "mondrian") {
      plane(R * 4, R * 4, new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.6 }));
      // The board is one rectangle in a larger composition: black bars run
      // out from it, and three fields take the primaries.
      const k = 0x0e0e0e, bw = 0.16;
      box(0, -SLAB_Z / 2 - 1.4, R * 3.2, bw, 0.12, k); box(0, SLAB_Z / 2 + 0.9, R * 3.2, bw, 0.12, k);
      box(-SLAB_X / 2 - 1.1, 0, bw, R * 3.2, 0.12, k); box(SLAB_X / 2 + 2.2, 0, bw, R * 3.2, 0.12, k);
      box(-SLAB_X / 2 - 2.6, -SLAB_Z / 2 - 2.8, 2.8, 2.6, 0.06, hex(C.accentPrimary));
      box(SLAB_X / 2 + 3.6, SLAB_Z / 2 + 2.2, 2.6, 2.4, 0.06, hex(C.accentSecondary));
      box(SLAB_X / 2 + 3.6, -SLAB_Z / 2 - 0.5, 2.6, 1.6, 0.06, hex(C.accentTertiary));
    } else if (kind === "plinth") {
      plane(R * 4, R * 4, new THREE.MeshStandardMaterial({ color: 0x8b877f, roughness: 1, map: paintGroundSheetConcrete() }));
      box(0, 0, SLAB_X + 1.2, SLAB_Z + 1.2, 0.5, 0x9c988f, below - 0.5 + 0.001, { roughness: 1 });
      // (No concrete block beside it any more: the size and colour of a
      // light piece, it read as one left off the board, user: "Why is that
      // piece just sitting out there outside of the board?")
    } else if (kind === "offsetSlab") {
      plane(R * 4, R * 4, new THREE.MeshBasicMaterial({ color: hex(C.bgPrimary) }));
      // The board's hard offset shadow: a black slab, down and to the right.
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(SLAB_X, SLAB_Z), new THREE.MeshBasicMaterial({ color: 0x000000 }));
      sh.rotation.x = -Math.PI / 2; sh.position.set(0.42, below + 0.003, 0.42); group.add(sh);
      [[-SLAB_X / 2 - 1.5, -SLAB_Z / 2 + 1, 0xff4f9a], [SLAB_X / 2 + 1.6, SLAB_Z / 2 - 1.4, 0x7b5cff], [SLAB_X / 2 + 1.2, -SLAB_Z / 2 - 0.4, 0xffe14d]].forEach(([x, z, col], i) => {
        const r = 0.8 + i * 0.2;
        const s2 = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color: 0x000000 })); s2.rotation.x = -Math.PI / 2; s2.position.set(x + 0.14, below + 0.004, z + 0.14); group.add(s2);
        const s1 = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color: col })); s1.rotation.x = -Math.PI / 2; s1.position.set(x, below + 0.006, z); group.add(s1);
      });
    } else {
      plane(R * 4, R * 4, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    }
    return group;
  }

  return {
    EDGE_RADIUS, outlineYOffset: OUT + SHELL_LIFT,
    makeBoardTexture, buildSlabMaterials, makeGrid, buildPieceVisual, buildMoveIndicator,
    buildBlackHoleVisual, buildMissingSquareVisual, buildGround, boxesGeometry,
  };
}

/* A concrete floor map for the Brutalist plinth's surroundings. */
let FLOOR = null;
function paintGroundSheetConcrete() {
  if (FLOOR) return FLOOR;
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, 512, 512);
  let s = 9;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(60,58,54,${r() * 0.25})`; g.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2); }
  g.strokeStyle = "rgba(40,38,34,0.35)"; g.lineWidth = 2;
  for (let k = 0; k <= 512; k += 128) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 512); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(512, k); g.stroke(); }
  FLOOR = new THREE.CanvasTexture(c);
  FLOOR.wrapS = FLOOR.wrapT = THREE.RepeatWrapping;
  FLOOR.repeat.set(6, 6);
  FLOOR.__shared = true;
  return FLOOR;
}
