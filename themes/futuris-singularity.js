/* The Singularity cinematic — Part 1 of SINGULARITY_DESIGN.md: the
   collapse of the board into a wormhole funnel, the hard silent cut to
   black, and the draggable Fresnel-glow sphere that follows. Split out
   of themes/futuris.js (already 6000+ lines before this) as its own
   self-contained module; it touches futuris.js at exactly four seams —
   see the comments at each call site in that file.

   State lives in two places that must agree on one shared object:

   - React state (`phase`, via useSingularityPhase, called from
     useSetupExtras) drives what the DOM overlay renders.
   - `three.current.singularity` (a plain object, NOT React state) is
     the bridge that lets useSingularityPhase's triggers reach the
     actual 3D animation, which runs inside mountAmbientEffects's own
     per-frame tick (see advanceSingularityScene, called from
     themes/futuris.js's tick). Both hook invocations close over the
     identical `three.current` object — that's what makes the bridge
     work without new chassis plumbing beyond exposing `three` to
     useSetupExtras (see chassis/ElCabeza3D.jsx).

   The sphere's surface carries real UV-mapped MATTER/LAWS/TOPOLOGIES
   text with a checkbox each (buildSphereTextTexture/drawSphereLabels),
   hit-tested via an actual raycast against the rotated geometry
   (hitTestSphereTap) rather than a flat DOM overlay — the interaction
   itself is real. What's NOT real: nothing is behind those checkboxes.
   MATTER/LAWS/TOPOLOGIES as rules systems don't exist yet, so a tap
   only flips the drawn checkbox and redraws the texture; there is no
   downstream state this feeds. */

import React from "react";
// (React's, each element's words in the player's language: chassis/i18n.js.)
import { createElement } from "../chassis/i18n-jsx/jsx-runtime.js";
import { t as say, tr, onLanguage } from "../chassis/i18n.js";
import * as THREE from "three";
import {
  SLAB_X, SLAB_Z, MIN_BOARD_DIM, MAX_BOARD_DIM, setActiveLaws, getBoardDimensions, ARCO_SIZES,
  setBlackHoles as setActiveBlackHoles, setMissingSquares as setActiveMissingSquares,
} from "../engine/constants.js";
import { pickBlackHoleSquares, pickBlackHoleSets, holesTouch, pickMissingSquares, blackHoleRowAllowed, initialPiecesFor, missingSquaresKeepPath } from "../engine/rules.js";
import { ensureThumbs, pieceThumb, PieceViewer } from "./piece-showcase.js";
import { markSingularitySeen, singularitySeen } from "../engine/journey.js";
// The lost card's hand (LostNudge): the user's wireframe hand, and its skin
// (tools/lost_hand.py).
// The lost hand's two pictures: files beside the page (build.js), not
// inlined, since few visits get that far (83 KB; user: "move forward with
// all", the efficiency review). Loaded as the visit begins (LostNudge),
// seconds before the card can show them.
const lostHandWireUrl = "el-cabeza-lost-hand-wire.webp";
const lostHandSkinUrl = "el-cabeza-lost-hand-skin.webp";
import { createUnease, createDrone } from "./futuris-unease.js";
import { guideToPivots } from "./pivot-guide.js";
import { FitAlert } from "./fit-alert.js";
import { shoveNow, allLawsOn, setAllLaws, HOLE_SETS_TEXT, HOLE_ANY_EXIT, PIVOT_EDGE, pivotEdgeOf, setPivotEdge, pivotEdgeChoice, BIG_ARMY, BIG_ARMY_NOTE, MAX_OF_A_KIND, HALF_START, startDepthFor, halfDepth, bandOf } from "./rules-selections.js";
import { packHomeBand } from "../engine/anomaly.js";
// (The Saved presets are every world's, kept in this shape and the sphere's.)
import { readPresets, savePreset, removePreset, fromSphere, toSphere, suggestName, NAME_MAX } from "./presets.js";
import { SHOVE_SETTINGS, DEFAULT_SHOVE, shoveOf, shoveLaws, shoveSummary } from "../chassis/shove-settings.js";
import { sideNamesFor, sideLabel, sideDotStyle } from "./side-names.js";

const SIDE = sideNamesFor("futuris"); // Photon / Plasma

// TOLLING is the lead-in the player triggers by clicking the revealed
// SINGULARITY invite: the cathedral bell tolls and a black curtain fades
// up over the still-visible board for SINGULARITY_TOLL_MS, then it hands
// off to COLLAPSING (which fades the curtain back out to reveal the warp).
export const PHASES = { IDLE: "idle", TOLLING: "tolling", COLLAPSING: "collapsing", BLACKOUT: "blackout", SPHERE: "sphere" };

// The bell-toll / fade-to-black lead-in length before the collapse begins.
const SINGULARITY_TOLL_MS = 2000;

const COLLAPSE_DURATION_MS = 3600;
/* The most one frame moves the collapse on (user, on a laptop: "The sound
   drops out, and then the next thing you actually hear is the ringing
   when you see the sphere"). The collapse ran on the wall clock, so a
   frame that took seconds (its first, building the whole fall and
   compiling its shaders, on a slow machine's graphics) found it over on
   the next one: straight to the black and the hard cut, the fall and its
   sound never there. Now a long frame moves it on by this much at most:
   the fall, and its sound, always play out. (A quarter of a second: at
   four frames a second or better it keeps the wall clock's time, so a
   slow machine's fall isn't stretched; a stall of seconds moves it on by
   no more than that.) */
const COLLAPSE_STEP_MAX_MS = 250;
// Progress fraction where the palette starts cooling toward uniform
// blue ("deeper collapse" in the design doc) — no separate phase, just
// a second curve read off the same progress value.
const COOL_BREAKPOINT = 0.55;
// How long pure black holds before the sphere fades up. The fade
// itself is deliberately slow (SPHERE_FADE_IN_MS) — the hard cut is
// the jarring beat; the reveal on the far side of it is the calm one.
const BLACKOUT_DWELL_MS = 900;
const SPHERE_FADE_IN_MS = 2000;
const PULSE_SPEED = 1.1; // rad/s-ish — the sphere's slow breathing rate
// How fast the sphere's ACTUAL angular velocity chases its target
// (see updateSphereVisuals) — one exponential-smoothing rate used for
// both easing up to speed while dragging (acceleration) and easing
// back down, whether that's toward a slower drag or toward zero after
// release (deceleration). Lower = weightier/smoother, higher = more
// instant. Per feedback that raw, unsmoothed pointer-driven rotation
// ("Radians of rotation per pixel... " applied directly every event)
// read as too sensitive/twitchy — this replaced that entirely rather
// than only smoothing the post-release coast.
const DRAG_VELOCITY_SMOOTHING = 9;
// After release only: a slightly gentler decay so a flick keeps coasting a
// little longer (a bit more momentum for spin-to-navigate). Dragging itself
// still uses DRAG_VELOCITY_SMOOTHING, so grab-feel is unchanged.
const RELEASE_VELOCITY_DECAY = 6.5;
const ZERO_DRAG_VELOCITY = { x: 0, y: 0 };
// Radians of rotation per pixel of pointer movement, per second of
// drag — the raw input this converts into a TARGET velocity that
// DRAG_VELOCITY_SMOOTHING above then eases the sphere toward, rather
// than applying directly. Halved from an initial 0.01 per earlier
// feedback that the sphere was too sensitive once a drag was
// recognized (see DRAG_VELOCITY_SMOOTHING's own comment for the
// smoothing pass added on top of that, later, for the same reason).
const DRAG_ROTATE_SENSITIVITY = 0.005;
// Accumulated pointer movement, in px, before a drag starts rotating
// the sphere at all. Raised from an original 3px, alongside the
// smoothing above, per feedback that the drag was too sensitive —
// matches TAP_MOVE_THRESHOLD_PX below exactly (see its own comment)
// so nothing can wobble the sphere on what still counts as a tap.
const DRAG_DEAD_ZONE_PX = 12;

/* ---------------------------------------------------------------------
   Shaders. First custom ShaderMaterial usage in this codebase — kept
   small and commented since there's no prior art here to follow.
--------------------------------------------------------------------- */

// Pulls a subdivided plane's vertices radially toward its center and
// down in Z, scaled so the outer rim stays anchored (rigid) while the
// center does the moving — "board/pieces stay rigid, the floor plane
// warps into a funnel" per the design doc.
const WARP_VERTEX = `
  uniform float uProgress;
  uniform float uMaxRadius;
  uniform float uThroatDepth;
  uniform float uTime;
  varying float vRadial;
  varying float vRoil;
  void main() {
    vec3 pos = position;
    float r = length(pos.xy);
    float rNorm = clamp(r / uMaxRadius, 0.0, 1.0);
    vRadial = rNorm;

    // Everything below is scaled by pull, so the outer rim stays put
    // while the middle does the collapsing.
    float pull = uProgress * pow(1.0 - rNorm, 2.2);

    // Swirl: the closer to the throat, the further round it has been
    // dragged. This is what turns a passive dent into something that
    // reads as actively spinning matter down a drain.
    float swirl = pull * 3.4;
    float cs = cos(swirl), sn = sin(swirl);
    pos.xy = mat2(cs, -sn, sn, cs) * pos.xy;

    // Radial contraction toward the throat.
    vec2 dir = r > 0.0001 ? normalize(pos.xy) : vec2(0.0);
    pos.xy -= dir * pull * uMaxRadius * 0.72;

    // Roil: two interfering travelling waves riding the funnel wall, so
    // the surface churns rather than sliding smoothly down a cone.
    float roil = sin(r * 5.5 - uTime * 5.0) * 0.55 + sin(r * 11.0 + uTime * 3.1) * 0.28;
    vRoil = roil;
    pos.z -= pull * uThroatDepth + roil * pull * uMaxRadius * 0.14;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

// Violet/cyan near the rim early on, cooling to a uniform blue past
// uCool — "deeper collapse: palette cools to a more uniform blue".
const WARP_FRAGMENT = `
  uniform float uProgress;
  uniform float uCool;
  varying float vRadial;
  varying float vRoil;
  void main() {
    vec3 violet = vec3(0.541, 0.361, 1.0);
    vec3 cyan = vec3(0.302, 0.910, 1.0);
    vec3 deepBlue = vec3(0.039, 0.102, 0.29);
    vec3 rimColor = mix(violet, cyan, vRadial);
    vec3 color = mix(rimColor, deepBlue, uCool);
    // Wave crests flare brighter than troughs, so the roil in the
    // vertex stage reads as moving light and not just moving geometry.
    color += vec3(0.35, 0.55, 0.9) * max(vRoil, 0.0) * uProgress * 0.5;
    // Fades out at the very edge so the mesh doesn't hard-cut against
    // the board it overhangs.
    float edge = 1.0 - smoothstep(0.82, 1.0, vRadial);
    float alpha = mix(0.35, 1.0, uProgress) * (1.0 - vRadial * 0.3) * edge;
    gl_FragColor = vec4(color, alpha);
  }
`;

// A thin Fresnel rim sharpened into a "photon ring" (not a broad
// accretion-disk glow), modulated by a slow breathing pulse — mirrors
// the existing CSS-custom-property-driven turn-halo pulse, just via a
// shader uniform since this is a real 3D object.
const SPHERE_VERTEX = `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec2 vUv;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mv.xyz);
    vUv = uv;
    gl_Position = projectionMatrix * mv;
  }
`;
// uTextMap is the MATTER/LAWS/TOPOLOGIES canvas texture (buildSphereTextTexture),
// equirectangular-mapped onto the same UV space THREE.SphereGeometry
// already provides — no custom UV authoring needed. Added additively
// (never blended/subtracted) so the texture's own black background
// contributes nothing and the text reads as the surface glowing from
// within, the same visual language as the rim itself.
const SPHERE_FRAGMENT = `
  uniform float uPulsePhase;
  uniform float uPulseAmount;
  uniform vec3 uRimColor;
  uniform sampler2D uTextMap;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec2 vUv;
  void main() {
    float rim = 1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
    rim = pow(rim, 2.5);
    float breathe = 1.0 + uPulseAmount * sin(uPulsePhase);
    vec3 color = uRimColor * rim * breathe;
    vec4 text = texture2D(uTextMap, vUv);
    color += text.rgb * text.a;
    gl_FragColor = vec4(color, 1.0);
  }
`;

/* ---------------------------------------------------------------------
   Lazy construction — built once on first collapse, then just
   shown/hidden on repeat visits (nothing about the sphere's state needs
   to persist across a fresh open, and there's no real menu content yet
   to warrant rebuilding from scratch each time).
--------------------------------------------------------------------- */

function buildWarpMesh() {
  const segs = 96;
  // Deliberately overhangs the real plate: the warp field reads as
  // something acting ON the board from outside it, and gives the blast
  // rings somewhere to travel out across.
  const spanX = SLAB_X * 1.35, spanZ = SLAB_Z * 1.35;
  const geo = new THREE.PlaneGeometry(spanX, spanZ, segs, segs);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uMaxRadius: { value: Math.max(spanX, spanZ) * 0.5 },
      uThroatDepth: { value: Math.max(spanX, spanZ) * 1.45 },
      uCool: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: WARP_VERTEX,
    fragmentShader: WARP_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    wireframe: true, // the "wireframe wormhole throat" look, directly off the warped geometry
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.08; // just above the grid it's replacing
  mesh.visible = false;
  return mesh;
}

/* The singularity itself, at the bottom of the funnel (user: the dive
   into the funnel's centre should look like a black dot that rapidly
   becomes larger): an opaque black ball (it hides the funnel's lines
   behind it; no fog, which greyed it) with a thin glowing ring round its edge, so it reads
   against the funnel's dark blue. Sunk with the throat, swelling as it
   swallows; the camera ends up so close it fills the frame, and the
   event-horizon cut to black lands on black. */
function buildHorizon() {
  const group = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 18), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide, fog: false }));
  // (Both sides: at the very end the camera near plane cuts into it, and
  // its inside is as black.)
  group.add(ball);
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  // (The ball's edge sits at 0.74 of the ring's radius.)
  grad.addColorStop(0, "rgba(160,230,255,0)");
  grad.addColorStop(0.7, "rgba(160,230,255,0)");
  grad.addColorStop(0.75, "rgba(225,250,255,1)");
  grad.addColorStop(0.82, "rgba(110,200,255,0.55)");
  grad.addColorStop(1, "rgba(80,120,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const ringMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false });
  const ring = new THREE.Sprite(ringMat);
  group.add(ring);
  group.visible = false;
  return { group, ball, ring, ringMat };
}
// Where it is and how big, at collapse progress u.
function horizonAt(s, u) {
  const depth = s.warpMesh ? s.warpMesh.material.uniforms.uThroatDepth.value : 20;
  const top = s.warpMesh ? s.warpMesh.position.y : 0;
  return { y: top - depth * 0.9 * u, r: 0.3 + 1.25 * u * u };
}
function updateHorizon(s, u, now) {
  const hz = s.horizon;
  if (!hz) return;
  const { y, r } = horizonAt(s, u);
  hz.group.visible = true;
  hz.group.position.set(0, y, 0);
  hz.ball.scale.setScalar(r);
  hz.ring.scale.setScalar(r / 0.37);
  hz.ringMat.opacity = Math.min(1, u * 3) * (0.75 + 0.25 * Math.sin(now / 85));
}

function makeGlowTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

// Cheap additively-blended billboards on a parametric spiral — no
// shader needed, just per-frame position/opacity updates in the same
// tick that drives uProgress (the established pattern for theme-owned
// per-frame 3D effects, per the fxItems arrays elsewhere in this file).
function buildStreaks(count = 8) {
  const tex = makeGlowTexture();
  const group = new THREE.Group();
  const items = [];
  for (let i = 0; i < count; i++) {
    const material = new THREE.SpriteMaterial({
      map: tex,
      color: i % 2 ? 0x8a5cff : 0x4de8ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(0.55, 0.55, 1);
    group.add(sprite);
    items.push({ sprite, material, baseAngle: (i / count) * Math.PI * 2, speed: 1.4 + Math.random() * 0.8 });
  }
  group.visible = false;
  return { group, items };
}

/* Shockwave rings that punch outward across the warp field each time
   the collapse "bites" — the blast-radius half of the splash. Pooled
   and reused rather than allocated per burst; a ring with opacity 0 is
   simply idle. */
function buildBlastRings(count = 5) {
  const group = new THREE.Group();
  const items = [];
  for (let i = 0; i < count; i++) {
    const geo = new THREE.RingGeometry(1, 1.06, 96);
    const material = new THREE.MeshBasicMaterial({
      color: i % 2 ? 0x8a5cff : 0x4de8ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, material);
    mesh.rotation.x = -Math.PI / 2;
    group.add(mesh);
    items.push({ mesh, material, active: false, born: 0, life: 1 });
  }
  group.visible = false;
  return { group, items };
}

/* Digital artifact splash: small hard-edged shards flung out of the
   throat, each tumbling and fading. Deliberately unlit boxes with flat
   emissive-looking colors rather than sprites — they should read as
   fragments of the board's own geometry being torn off, not as soft
   particles. */
function buildDebris(count = 90) {
  const group = new THREE.Group();
  const items = [];
  const geo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  for (let i = 0; i < count; i++) {
    const material = new THREE.MeshBasicMaterial({
      color: i % 3 === 0 ? 0x8a5cff : i % 3 === 1 ? 0x4de8ff : 0xdfeaff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, material);
    mesh.visible = false;
    group.add(mesh);
    items.push({ mesh, material, active: false, vel: new THREE.Vector3(), spin: new THREE.Vector3(), born: 0, life: 1 });
  }
  group.visible = false;
  return { group, items };
}

function spawnBlastRing(s, now, strength) {
  const ring = s.blastRings.items.find((r) => !r.active);
  if (!ring) return;
  ring.active = true;
  ring.born = now;
  ring.life = 700 + Math.random() * 500;
  ring.peak = 0.5 * strength;
  ring.maxScale = s.warpMesh.material.uniforms.uMaxRadius.value * (0.9 + Math.random() * 0.5);
  ring.mesh.position.set(0, 0.12 + Math.random() * 0.3, 0);
}

function spawnDebrisBurst(s, now, strength, count) {
  let spawned = 0;
  for (const d of s.debris.items) {
    if (spawned >= count) break;
    if (d.active) continue;
    d.active = true;
    d.born = now;
    d.life = 500 + Math.random() * 700;
    d.peak = 0.55 + Math.random() * 0.45;
    const angle = Math.random() * Math.PI * 2;
    const speed = (2.5 + Math.random() * 6) * strength;
    d.vel.set(Math.cos(angle) * speed, 2 + Math.random() * 5 * strength, Math.sin(angle) * speed);
    d.spin.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
    d.mesh.position.set(Math.cos(angle) * 0.35, 0.25, Math.sin(angle) * 0.35);
    d.mesh.scale.setScalar(0.5 + Math.random() * 1.4);
    d.mesh.visible = true;
    spawned++;
  }
}

function buildStarfield() {
  const RADIUS_MIN = 30, RADIUS_MAX = 55;
  const glow = makeGlowTexture();
  /* Stars a fixed size on screen (sizeAttenuation off: size in pixels),
     never by distance. The shell's radius (30-55) is about where the
     camera stands (a phone's view is ~44 out), so with sizes that grew
     as they neared the camera, a star that happened to fall close to it
     swelled into a bright blown-out blob (user's screenshot: two of
     them round the sphere). Two layers, a few brighter, for depth. The
     soft sprite keeps each a round dot, not a square. */
  const layer = (count, size, opacity) => {
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = RADIUS_MIN + Math.random() * (RADIUS_MAX - RADIUS_MIN);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      map: glow,
      color: 0xdbe9ff,
      size,
      sizeAttenuation: false,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return new THREE.Points(geo, material);
  };
  const stars = new THREE.Group();
  // About a third of the first field (700 + 100): space round the sphere
  // should read as emptier (user: fewer stars).
  stars.add(layer(240, 2.6, 0.7), layer(36, 4, 0.85));
  stars.visible = false;
  return stars;
}

/* MATTER / LAWS / TOPOLOGIES, distributed equally around the sphere's
   equator (not stacked — see the earlier single-column/stacked-list
   layouts this replaces) as three plain root labels, no checkbox on
   any of them. Each opens a real DOM holographic overlay (see
   renderCategoryOverlay) holding its actual sub-items; the root label
   itself just dims or glows depending on whether that category holds
   any user selection (isCategoryActive). Real UV-mapped canvas text,
   hit-tested against the actual rotated sphere geometry via a raycast
   (categoryAtUv) rather than a flat overlay, so the text still visibly
   distorts under rotation the way the design doc describes.

   The three u-slots themselves are fixed — one sits at u=0.5, which is
   the longitude the BLACKOUT->SPHERE auto-centering raycast (see
   advanceSingularityScene) rotates to face the camera, so whichever
   label occupies that slot is always the one greeting the player on
   settle; the other two sit a third of the way around in each
   direction, reached by dragging. WHICH label occupies which slot is
   randomized fresh each time the cinematic starts (see
   shuffleRootLabels/startCollapse) — every hold-to-commit reveals the
   three menus in a new arrangement rather than MATTER always greeting
   the player. Also note CanvasTexture's flipY (unchanged from the
   earlier layout) — canvas-Y = height*(1-v) samples at v, not
   canvas-Y = height*v. */
const ROOT_LABEL_DEFS = [
  { key: "matter", label: "MATTER" },
  { key: "laws", label: "LAWS" },
  { key: "topologies", label: "TOPOLOGY" },
];
const ROOT_LABEL_U_SLOTS = [0.5, 0.5 - 1 / 3, 0.5 + 1 / 3];

// A fresh random assignment of the three labels to the three fixed
// u-slots — called once per cinematic entry (startCollapse), so a
// re-hold after escaping (or a fresh game) can land on a different
// arrangement. Not called mid-cycle: the arrangement stays fixed for
// the whole time the sphere is up, exactly like the original static
// layout did, just re-rolled at the start of each new visit.
function shuffleRootLabels() {
  const defs = [...ROOT_LABEL_DEFS];
  for (let i = defs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [defs[i], defs[j]] = [defs[j], defs[i]];
  }
  return defs.map((def, i) => ({ ...def, u: ROOT_LABEL_U_SLOTS[i] }));
}

// The pre-shuffle layout (MATTER front, LAWS/TOPOLOGIES flanking) —
// used only as a placeholder before the first real shuffle exists
// (the very first texture draw, before t.singularity is even built;
// see buildSphereTextTexture) since it's overwritten within the same
// visit by the dirty-flag redraw once real state is available.
const DEFAULT_ROOT_LABELS = ROOT_LABEL_DEFS.map((def, i) => ({ ...def, u: ROOT_LABEL_U_SLOTS[i] }));

// A category's display word, e.g. for the overlay's own heading —
// looked up from ROOT_LABEL_DEFS rather than just uppercasing the key
// itself, since the two aren't always identical (the "topologies" key
// displays as "TOPOLOGY", singular).
function categoryDisplayLabel(key) {
  if (key === "configurations") return "CONFIGURATIONS";
  return ROOT_LABEL_DEFS.find((d) => d.key === key)?.label || key.toUpperCase();
}
const TEXT_TEXTURE_W = 2048, TEXT_TEXTURE_H = 1024;
// The label band's total v-extent (title + status line), unchanged
// from the earlier fixed band's own width (0.82-0.58).
const LABEL_V_HALF_WIDTH_BAND = 0.12;
// The sphere's actual geometric equator — not a guess: THREE.SphereGeometry's
// default UV mapping puts v=0.5 exactly at the midpoint between its two
// poles for a standard full sphere (thetaStart=0, thetaLength=Math.PI),
// regardless of camera position or the sphere's own current rotation.
// Earlier versions of this tried to derive the center from wherever the
// camera happened to be looking (via a raycast), which is a different
// thing entirely — that tracks the CAMERA's elevation, not the sphere's
// own equator, and is why the words sat too high (an elevated,
// downward-tilted camera looks at a point above true center). Fixed,
// not per-session state.
const LABEL_CENTER_V = 0.5;
// How far in u (as a fraction of the full 0..1 wrap) a tap can land
// from a label's center and still count as hitting it — comfortably
// under 1/6 (half of the 1/3 spacing between labels) so the gaps
// between labels stay genuinely neutral "bare sphere" space, which is
// exactly where the triple-tap-to-finalize gesture lives (see
// registerBareTap) without fighting a label's own hit region.
const LABEL_U_HALF_WIDTH = 0.13;

const DEFAULT_BOARD_DIM = 10; // matches the engine's fixed board before any TOPOLOGIES choice

// LAWS — the independent toggles from SINGULARITY_DESIGN.md's Part 2,
// plus Diagonal Slide (a modifier on Slide).
const LAWS_ITEMS = [
  { key: "splitMovement", label: "Split Movement, 2 Pieces", blurb: "Split a turn's actions between up to two pieces instead of one." },
  // (User: a three-piece limit as its own choice, one Split Movement or
  // the other; it brings 3 Actions, a point a piece.)
  { key: "splitThree", label: "Split Movement, 3 Pieces", blurb: "Split a turn's 3 actions between up to three pieces, one action each. Brings 3 Actions Per Turn." },
  { key: "slide", label: "Orthogonal Slide", blurb: "Move a piece one open square along its row or column (north, south, east or west, not corner to corner) without tipping it. Costs 2 actions (a roll costs 1)." },
  { key: "diagonalSlide", label: "Diagonal Slide", blurb: "Move a piece one open square corner to corner without tipping it. Costs 2 actions. On its own, or with Orthogonal Slide for all eight ways. A diagonal slide never shoves." },
  // (A law to the engine, a feature of the board to a player: set in
  // TOPOLOGY with the board, under Missing Squares, not in LAWS, and All
  // Laws leaves it alone, user: `board`.)
  { key: "blackHoleSquares", label: "Singularity Squares", board: true, blurb: "Two linked squares. A one-square piece that enters one comes out beside the other, on the same side it went in. Ends the turn." },
  { key: "cantileverPivot", label: "Cantilever Pivot", blurb: "A piece balanced on one cube (only a Codo, Hombro, Cruce, Bota, Rayo, Zeta, Zurdo or Diestro can be) turns a quarter turn around it. Not while it's caught in a narrow Arco's opening (a Chico or an Alto); under an Arco Ancho, it can. Costs 1 action. Choose whether a piece may swing, or stop, out past the board's edge." },
  { key: "threeActions", label: "3 Actions Per Turn", blurb: "3 actions per turn instead of 2." },
  // (On by default: a game begun here is never the standard game.)
  { key: "punto", label: "Punto (Komi)", def: true, blurb: "The side that opens has one action fewer on the game's first turn, to blunt the first strike: one action with 2 a turn, two with 3. On by default unless you turn it off; the standard game has no handicap." },
  { key: "shoving", label: "Shoving", blurb: "Moving into pieces with fewer cubes, all together, pushes them along: a slide one square, a roll just past where it lands. Never diagonally, even with Diagonal Slide. Anything behind them blocks, unless set to push the line behind too. Costs 1 extra action. Choose whether rolls shove too, or only slides, whether a shove may push your own pieces, and whether pieces behind block or are pushed along (the whole line, as long as all of it together has fewer cubes than the piece pushing)." },
  // (User: "Add rules toggle switch for Cabeza pieces allowed / not allowed
  // to move diagonally between pieces touching at their corners": off,
  // allowed; on, not. rules-selections.js LAW_OPTIONS.)
  { key: "closedCorners", label: "Closed Corners", blurb: "A Cabeza can't step diagonally between two pieces that touch at their corners. Off, it can slip between them." },
];

// The Shoving law's game-start settings (selections.shove), shown under
// its checkbox, are the chassis's (chassis/shove-settings.js): which moves
// shove (with slides only, a roll into a piece is simply blocked), and
// which pieces a shove may push, a slide's or a roll's (user: "all pieces
// or only opponents"; with opponents' only, one of your own in the way
// blocks the move).
const shovesOnRolls = (selections) => shoveOf(selections.shove).onRolls;
// "Shoving (slides only)" etc. for the summary / variants.
function lawLabel(item, selections) {
  if (item.key === "cantileverPivot" && pivotStopPastEdgeOf(selections)) return say("{law} (stops past the edge)", { law: item.label });
  if (item.key === "cantileverPivot" && pivotPastEdgeOf(selections)) return say("{law} (swings past the edge)", { law: item.label });
  return item.key === "shoving" ? say("Shoving ({how})", { how: shoveSummary(selections.shove, tr) }) : item.label;
}
// Cantilever Pivot's own setting, the board's edge (user's checklist: "One
// setting, 3 choices"; themes/rules-selections.js PIVOT_EDGE): Over the
// board, Swing past the edge (selections.pivotPastEdge) or Stop past the
// edge (selections.pivotStopPastEdge), under its checkbox while it's on.
const pivotPastEdgeOf = (selections) => !!(selections.laws.cantileverPivot && selections.pivotPastEdge && !selections.pivotStopPastEdge);
const pivotStopPastEdgeOf = (selections) => !!(selections.laws.cantileverPivot && selections.pivotStopPastEdge);
// What setActiveLaws gets: the law checkboxes plus Shoving's settings and,
// with two sets of black holes, where they let out.
function lawsForEngine(selections) {
  const l = selections.laws, three = !!(l.splitThree && l.threeActions);
  return { ...l, splitThree: three, splitMovement: !!l.splitMovement || three, ...shoveLaws(selections.shove), holeAnyExit: holeAnyExitOf(selections), pivotPastEdge: pivotPastEdgeOf(selections), pivotStopPastEdge: pivotStopPastEdgeOf(selections) };
}
// Two sets of black holes, a piece coming out of any of the other three
// (the box under Sets), not only the two on the far half.
const holeAnyExitOf = (selections) => !!(selections.laws.blackHoleSquares && selections.blackHole.sets === 2 && selections.blackHole.anyExit);

// Footprints (col,row cells, all one layer) used only to draw the
// small isometric icon next to each MATTER item — see renderPieceIcon.
// The five originals match their real starting orientation in
// engine/rules.js's STARTING_LAYOUT (w x h in board cells); the four
// new types have no real engine geometry yet (SINGULARITY_DESIGN.md
// Part 2 describes them only as rules, not authored geometry), so
// these are representative shapes, not the eventual real footprint
// mask data — good enough for "what does this roughly look like",
// which is all a selection-menu icon needs to do.
const PIECE_FOOTPRINTS = {
  cabeza: [[0, 0]],
  turrito: [[0, 0]],
  flaco: [[0, 0], [0, 1]],
  chato: [[0, 0], [0, 1]],
  opa: [[0, 0], [1, 0], [0, 1], [1, 1]],
  codo: [[0, 0], [0, 1], [1, 1]],
  block1x3: [[0, 0], [0, 1], [0, 2]],
  block2x3: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]],
  // The design doc's "non-convex shape with a genuine hollow/void" —
  // a 3-wide arch with its center cell empty is the simplest icon that
  // actually reads as an arch rather than a plain block.
  arch: [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]],
  rayo: [[0, 0], [1, 0], [1, 1], [2, 1]],
  zeta: [[0, 0], [0, 1], [1, 1], [2, 1], [2, 2]],
  hombro: [[0, 0], [1, 0], [0, 1]],
  cruce: [[0, 0], [1, 0], [2, 0], [1, 1]],
  bota: [[0, 0], [1, 0], [2, 0], [0, 1]],
  // (The twins seen from above: three squares in an L, one the other in
  // a mirror, turned away from the Hombro's.)
  zurdo: [[1, 0], [0, 1], [1, 1]],
  diestro: [[0, 0], [0, 1], [1, 1]],
};

// MATTER — every piece type, one row each with a count (0-4; the
// Cabeza 1-2, one is always required). The five originals start at one
// each, everything else at none. The 1×3 and 2×3 blocks began as on/off
// checkboxes; they are counts like the rest now (a saved configuration
// with a box ticked loads as a count of 1 — see normalizeSelections).
// `view` is the model the row's 3D still and viewer show
// (themes/piece-showcase.js).
// `detail` is the row's one-line description.
const MATTER_ROSTER = [
  { key: "cabeza", label: "Cabeza", min: 1, max: 2, default: 1, icon: "cabeza", view: "cabeza", detail: "The one to protect. Steps one square any way." },
  { key: "turrito", label: "Turrito", min: 0, max: MAX_OF_A_KIND, default: 1, icon: "turrito", view: "turrito", detail: "1 cube. Rolls one square." },
  { key: "flaco", label: "Flaco", min: 0, max: MAX_OF_A_KIND, default: 1, icon: "flaco", view: "flaco", detail: "2 cubes long. Tips up to stand, and back down." },
  { key: "chato", label: "Chato", min: 0, max: MAX_OF_A_KIND, default: 1, icon: "chato", view: "chato", detail: "A 1×2 slab, 2 tall." },
  { key: "opa", label: "Opa", min: 0, max: MAX_OF_A_KIND, default: 1, icon: "opa", view: "opa", detail: "The big 2×2×2 cube. Rolls two squares; 2 actions." },
  { key: "block1x3", label: "1×3 Block", min: 0, max: MAX_OF_A_KIND, default: 0, icon: "block1x3", view: "block1x3", detail: "3 cubes in a row." },
  { key: "block2x3", label: "2×3 Block", min: 0, max: MAX_OF_A_KIND, default: 0, icon: "block2x3", view: "block2x3", detail: "A 2×3 slab of 6 cubes." },
  // The Arco (an arch — see engine/constants.js), in each of its three
  // sizes, each its own row (user): any mix of them in a game.
  { key: "arcoChico", label: "Arco Chico", min: 0, max: MAX_OF_A_KIND, default: 0, icon: "arch", view: "arcoChico", detail: "5 cubes · 3 wide, 2 tall · opening 1 wide. A Cabeza in its opening is sheltered." },
  { key: "arcoAlto", label: "Arco Alto", min: 0, max: MAX_OF_A_KIND, default: 0, icon: "arch", view: "arcoAlto", detail: "7 cubes · 3 wide, 3 tall · opening 1 wide, 2 tall. A Cabeza in its opening is sheltered." },
  { key: "arcoAncho", label: "Arco Ancho", min: 0, max: MAX_OF_A_KIND, default: 0, icon: "arch", view: "arcoAncho", detail: "6 cubes · 4 wide, 2 tall · opening 2 wide. A Cabeza in its opening is sheltered." },
  // (The pieces that can pivot, together at the end: the pivot warning
  // points at them, user.)
  // The Codo: MATTER's first odd-shaped piece (a 3-cube L — see
  // engine/shapes.js).
  { key: "codo", label: "Codo", min: 0, max: MAX_OF_A_KIND, default: 0, icon: "codo", view: "codo", detail: "3 cubes in an L. Its overhang can shelter a Cabeza." },
  // The Codo's family: a fourth cube at its corner, standing up (the
  // Hombro) or flat out the back (the Cruce, a T).
  { key: "hombro", label: "Hombro", min: 0, max: MAX_OF_A_KIND, default: 0, icon: "hombro", view: "hombro", detail: "4 cubes: a Codo with one standing on its corner." },
  { key: "cruce", label: "Cruce", min: 0, max: MAX_OF_A_KIND, default: 0, icon: "cruce", view: "cruce", detail: "4 cubes in a T." },
  // (And the Bota: a fourth on the end of an arm.)
  { key: "bota", label: "Bota", min: 0, max: MAX_OF_A_KIND, default: 0, icon: "bota", view: "bota", detail: "4 cubes in an L: a Codo with one more on an arm." },
  // The Rayo (4-cube S/Z) and the Zeta (5-cube Z).
  { key: "rayo", label: "Rayo", min: 0, max: MAX_OF_A_KIND, default: 0, icon: "rayo", view: "rayo", detail: "4 cubes in an S." },
  { key: "zeta", label: "Zeta", min: 0, max: MAX_OF_A_KIND, default: 0, icon: "zeta", view: "zeta", detail: "5 cubes in a Z." },
  // The twins: four cubes turning through all three ways, each the other
  // in a mirror.
  { key: "zurdo", label: "Zurdo", min: 0, max: MAX_OF_A_KIND, default: 0, icon: "zurdo", view: "zurdo", detail: "4 cubes twisting left, the Diestro in a mirror." },
  { key: "diestro", label: "Diestro", min: 0, max: MAX_OF_A_KIND, default: 0, icon: "diestro", view: "diestro", detail: "4 cubes twisting right, the Zurdo in a mirror." },
];
// No cap on a side's pieces but whether they fit (user, of "11 pieces a
// side: 10 at most": "drop it, so the only limit is whether the pieces
// fit, with a short note that big armies weaken the computer"): MATTER's
// pieces must set out in a side's two home rows on the chosen board, round
// any missing squares marked there, as the other worlds' menus ask it
// (rules-selections.js piecesFit). Only a roster of MATTER's own is
// placed that way (finalizeSingularityBegin); the original five fit any board.
// `depth`: the start's rows, deeper with Anywhere In Your Half or placed by
// hand (matterDepth).
function matterFits(sel, cols = sel.topologies.cols, depth = matterDepth(sel)) {
  if (!isCategoryActive("matter", sel)) return true;
  const roster = MATTER_ROSTER.map((p) => ({ type: p.key, count: sel.matter.roster[p.key] || 0 })).filter((r) => r.count > 0);
  const rows = sel.topologies.rows, keys = new Set();
  if (sel.topologies.missingSquares) {
    sel.missingSquare.spots.forEach((s) => [[s.row, s.col], [rows - 1 - s.row, sel.topologies.cols - 1 - s.col]].forEach(([r, c]) => {
      if (c < 0 || c >= cols) return;
      if (r < depth) keys.add(r * cols + c);
      if (r >= rows - depth) keys.add((rows - 1 - r) * cols + (cols - 1 - c));
    }));
  }
  return !!packHomeBand(roster, cols, [...keys], depth);
}
/* How many rows from its edge a side's pieces start in (rules-selections.js
   startDepth): two; with MATTER's Anywhere In Your Half, up to the middle;
   placed by hand (`ctl`, the sphere's startCtl), where they may be placed. */
function matterDepth(sel, ctl = null) {
  return startDepthFor(sel.topologies.rows, sel.matter.halfStart, ctl && { byHand: !!ctl.byHand, half: !!ctl.half });
}
// How deep they're laid out (rules-selections.js layoutDepth): through
// the half with Anywhere In Your Half (unless placed by hand); else the two
// home rows if they hold them, or the fewest rows that do.
function matterLayoutDepth(sel, ctl = null) {
  const half = halfDepth(sel.topologies.rows), home = Math.min(2, half);
  if (sel.matter.halfStart && !(ctl && ctl.byHand)) return half;
  for (let d = home; d <= half; d++) if (matterFits(sel, sel.topologies.cols, d)) return d;
  return home;
}
// The narrowest board MATTER's pieces fit, or null for none.
function matterMinCols(sel, depth = matterDepth(sel)) {
  for (let c = MIN_BOARD_DIM; c <= MAX_BOARD_DIM; c++) if (matterFits(sel, c, depth)) return c;
  return null;
}
// What's wrong, for the too-many-pieces pop-up (fit-alert.js), or null.
function matterProblem(sel, ctl = null) {
  const depth = matterDepth(sel, ctl);
  if (matterFits(sel, sel.topologies.cols, depth)) return null;
  const rows = sel.topologies.rows, band = bandOf(depth, rows);
  return {
    total: MATTER_ROSTER.reduce((n, p) => n + (sel.matter.roster[p.key] || 0), 0), cols: sel.topologies.cols, need: matterMinCols(sel, depth), max: MAX_BOARD_DIM,
    marked: !!sel.topologies.missingSquares && sel.missingSquare.spots.some((p) => p.row < depth || p.row >= rows - depth),
    band, inHalf: band !== "half" && matterFits(sel, sel.topologies.cols, halfDepth(rows)),
  };
}
// The pop-up as the sphere's panels are drawn.
const FUTURIS_FIT_LOOK = {
  backdrop: "rgba(2,6,12,0.66)", surface: "rgba(4,10,18,0.96)", ink: "#dffaff", muted: "rgba(207,216,220,0.75)", accent: "#4de8ff", accentInk: "#04141c", warn: "#ffb454",
  line: "rgba(102,217,255,0.35)", lineW: "1px", radius: "6px", display: "'Chakra Petch', sans-serif", displayWeight: 700, body: "'IBM Plex Sans', sans-serif",
  caps: "uppercase", track: "0.1em", glow: "0 0 12px rgba(255,180,84,0.45)", shadow: "0 0 60px rgba(77,232,255,0.18), 0 20px 50px rgba(0,0,0,0.6)",
};

const matterFitText = (sel, depth = matterDepth(sel)) => {
  const need = matterMinCols(sel, depth);
  if (!need) return "These pieces won't fit on any board. Take some out.";
  return say(depth > 2 ? "These pieces won't fit on a board {cols} squares wide: they need one at least {need} wide (TOPOLOGY)." : "These pieces won't fit in two home rows {cols} squares wide: they need a board at least {need} wide (TOPOLOGY).", { cols: sel.topologies.cols, need });
};

// The roster's names for the summary / variants.
function rosterItemLabel(p) {
  return p.label;
}

function createDefaultSelections() {
  return {
    laws: Object.fromEntries(LAWS_ITEMS.map((i) => [i.key, !!i.def])),
    matter: {
      roster: Object.fromEntries(MATTER_ROSTER.map((p) => [p.key, p.default])),
      // Opt-in random opening layout (Anomaly-style). Off = the standard
      // fixed formation; on = a fresh randomized placement at Begin Game.
      randomizeStart: false,
      // Anywhere in your half (user: "an option to allow pieces ...
      // anywhere on your side of the board"): a randomized placement
      // through each side's half, up to the middle line.
      halfStart: false,
    },
    // missingSquares (the enable toggle) lives here, in topologies, not
    // as its own LAW — it changes the board's physical shape/playable
    // area rather than a movement rule, same category as rows/cols.
    topologies: { rows: DEFAULT_BOARD_DIM, cols: DEFAULT_BOARD_DIM, missingSquares: false },
    // Black Hole Squares placement: null = auto (random-but-fair, the
    // default), or { row, col } = a manually-chosen cell on the player's
    // side of the board, whose 180-degree mirror is the paired hole (see
    // the picker in renderPairedSquarePicker and buildBlackHolePlacement).
    // `sets`: one set of holes or two (user: "add the option to increase
    // the number of black hole sets to 2"); `second`, the second set's
    // spot as { row, col, random }, or null; `anyExit`, with two sets, a
    // piece comes out of any of the other three holes, not only the far
    // half's two.
    blackHole: { manual: null, random: false, sets: 1, second: null, anyExit: false },
    // Missing Squares placement — its own top-level field rather than
    // nested under topologies for the same reason blackHole isn't nested
    // under laws: the picker logic is generic and only visually lives
    // inside its category's overlay, not structurally bound to it.
    // `count` pairs (1-5) are wanted; `spots` holds the player's-side half
    // of each placed pair ({row,col,random}), hand-picked or rolled at
    // random — each one's 180-degree mirror is its partner.
    missingSquare: { spots: [], count: 1 },
    // The Shoving law's settings (only matter while it's on).
    shove: { ...DEFAULT_SHOVE },
    // Cantilever Pivot's board's edge setting (only matters while it's
    // on): Swing past the edge, or Stop past the edge, never both.
    pivotPastEdge: false,
    pivotStopPastEdge: false,
  };
}

function isCategoryActive(key, selections) {
  // (Black Hole Squares lights TOPOLOGY, where it's set, not LAWS.)
  if (key === "laws") return LAWS_ITEMS.some((i) => !i.board && selections.laws[i.key]);
  if (key === "matter") {
    if (selections.matter.randomizeStart || selections.matter.halfStart) return true;
    return MATTER_ROSTER.some((p) => selections.matter.roster[p.key] !== p.default);
  }
  if (key === "topologies") {
    return (
      selections.topologies.rows !== DEFAULT_BOARD_DIM ||
      selections.topologies.cols !== DEFAULT_BOARD_DIM ||
      selections.topologies.missingSquares ||
      !!selections.laws.blackHoleSquares
    );
  }
  return false;
}

function summarizeCategory(key, selections) {
  if (key === "laws") {
    const n = Object.values(selections.laws).filter(Boolean).length;
    return n ? say(n > 1 ? "{n} LAWS ACTIVE" : "{n} LAW ACTIVE", { n }) : "TAP TO CONFIGURE";
  }
  if (key === "matter") {
    return isCategoryActive("matter", selections) ? "ROSTER CUSTOMIZED" : "TAP TO CONFIGURE";
  }
  if (key === "topologies") {
    if (!isCategoryActive("topologies", selections)) return "TAP TO CONFIGURE";
    const { rows, cols, missingSquares } = selections.topologies;
    const sized = rows !== DEFAULT_BOARD_DIM || cols !== DEFAULT_BOARD_DIM;
    const n = selections.missingSquare.count;
    const missingText = n > 1 ? say("MISSING SQUARES ×{n}", { n }) : tr("MISSING SQUARES");
    if (sized && missingSquares) return `${rows} × ${cols} · ${missingText}`;
    if (sized) return say("{rows} × {cols} BOARD", { rows, cols });
    return missingText;
  }
  return "";
}

// "Missing squares (3 pairs)" — each pair is a spot plus its mirror.
function missingSquaresLabel(count) {
  return say(count === 1 ? "Missing squares ({n} pair)" : "Missing squares ({n} pairs)", { n: count });
}

/* The specials this game actually started with (the chassis's
   currentVariants: the New Game card's line, Plain rules, a replay),
   grouped by category, ACTIVE ones only, using the same label tables the
   sphere menu shows so names match. Returned as a flat list of
   {key,label,items} groups; a group is omitted when it has no active
   items. (The game's rules in play are the corner menu's,
   chassis/corner-menu.js, read from the engine.) */
function buildVariantsSnapshot(selections) {
  const groups = [];
  const lawItems = LAWS_ITEMS.filter((i) => !i.board && selections.laws[i.key]);
  const laws = lawItems.map((i) => lawLabel(i, selections));
  // keys: each law's own key (the rules card it has).
  if (laws.length) groups.push({ key: "laws", label: "LAWS", items: laws, keys: lawItems.map((i) => i.key) });

  const matter = [];
  // (Anywhere in your half is randomized too: said once.)
  if (selections.matter.halfStart) matter.push("Start anywhere in each half");
  else if (selections.matter.randomizeStart) matter.push("Randomized start");
  MATTER_ROSTER.forEach((p) => {
    const n = selections.matter.roster[p.key];
    if (n !== p.default) matter.push(`${n}× ${rosterItemLabel(p, selections)}`);
  });
  if (matter.length) groups.push({ key: "matter", label: "MATTER", items: matter });

  const { rows, cols, missingSquares } = selections.topologies;
  const topoItems = [];
  if (rows !== DEFAULT_BOARD_DIM || cols !== DEFAULT_BOARD_DIM) topoItems.push(say("{rows} × {cols} board", { rows, cols }));
  if (missingSquares) topoItems.push(missingSquaresLabel(selections.missingSquare.count));
  // (Set with the board; two sets say so, as the other menus' summaries do.)
  if (selections.laws.blackHoleSquares) topoItems.push(selections.blackHole.sets === 2 ? (holeAnyExitOf(selections) ? "Singularity Squares (2 sets, exit from any other singularity)" : "Singularity Squares (2 sets)") : "Singularity Squares");
  if (topoItems.length) groups.push({ key: "topologies", label: "TOPOLOGY", items: topoItems });
  return groups;
}

// How many mirrored pairs of Missing Squares a game may have (5 pairs =
// 10 squares).
const MAX_MISSING_PAIRS = 5;

// The 180-degree point-symmetric partner of a cell — the paired hole for
// a manually-placed one, the same mirror createInitialPieces uses.
function mirrorCell(row, col, rows, cols) {
  return { row: rows - 1 - row, col: cols - 1 - col };
}

// Does any piece's footprint cover this cell?
function cellOccupied(pieces, r, c) {
  return (pieces || []).some((p) => r >= p.row && r < p.row + p.h && c >= p.col && c < p.col + p.w);
}

// Is this cell one of the OTHER paired-square feature's already-resolved
// squares? See buildPairedSquarePlacement's own comment for why.
function cellReserved(avoid, r, c) {
  return (avoid || []).some((a) => a.row === r && a.col === c);
}

/* Shared by Black Hole Squares and Missing Squares: the two paired
   squares for a game — the player's manual pick plus its mirror when one
   was placed AND both cells are free of pieces AND free of the OTHER
   feature's own squares (`avoid`, if both are active in the same game);
   otherwise the automatic random-but-fair pair (`pick`, either
   pickBlackHoleSquares or pickMissingSquares — same shape, different
   engine state). The fallback keeps a manual pick from ever landing on a
   piece or on the other feature's square — e.g. a randomized/custom
   opening the picker couldn't preview, a pick made stale by a later
   board-size change, or the two features' squares having been chosen to
   coincide. */
function buildPairedSquarePlacement(manual, rows, cols, pieces, avoid, pick, rowAllowed = () => true) {
  if (manual && manual.row < rows && manual.col < cols && rowAllowed(manual.row, rows)) {
    const m = mirrorCell(manual.row, manual.col, rows, cols);
    const distinct = !(m.row === manual.row && m.col === manual.col);
    if (
      distinct &&
      !cellOccupied(pieces, manual.row, manual.col) && !cellOccupied(pieces, m.row, m.col) &&
      !cellReserved(avoid, manual.row, manual.col) && !cellReserved(avoid, m.row, m.col)
    ) {
      return [{ row: manual.row, col: manual.col }, { row: m.row, col: m.col }];
    }
  }
  return pick(pieces || [], rows, cols, avoid || []);
}

/* One set or two: each chosen spot's pair while it's still free (and, for
   the second set, a square clear of the first's all round); any set left
   is rolled (pickBlackHoleSets). */
function buildBlackHolePlacement(selections, rows, cols, pieces, avoid) {
  const b = (selections && selections.blackHole) || {};
  const sets = b.sets === 2 ? 2 : 1;
  const out = [];
  [b.manual, sets === 2 ? b.second : null].forEach((m) => {
    if (!m) return;
    const pair = buildPairedSquarePlacement(m, rows, cols, pieces, (avoid || []).concat(out), () => [], blackHoleRowAllowed);
    if (pair.length && !pair.some((q) => out.some((o) => holesTouch(o, q)))) out.push(...pair);
  });
  return pickBlackHoleSets(pieces || [], rows, cols, sets, avoid || [], out);
}

/* Missing Squares' version, for up to five pairs: every chosen spot
   (hand-picked or rolled) that's still free of pieces and of `avoid` and
   keeps a path across the board is kept as-is, and any spot that isn't
   is replaced by a fresh random pair — so the game always gets `count`
   pairs when the board has room for them. */
function buildMissingSquaresPlacement(selections, rows, cols, pieces, avoid) {
  const ms = (selections && selections.missingSquare) || { spots: [], count: 1 };
  const out = [];
  (ms.spots || []).forEach((p) => {
    if (out.length >= ms.count * 2 || p.row >= rows || p.col >= cols) return;
    const m = mirrorCell(p.row, p.col, rows, cols);
    if (m.row === p.row && m.col === p.col) return;
    if (cellOccupied(pieces, p.row, p.col) || cellOccupied(pieces, m.row, m.col)) return;
    if (cellReserved(avoid, p.row, p.col) || cellReserved(avoid, m.row, m.col)) return;
    if (cellReserved(out, p.row, p.col)) return;
    const pair = [{ row: p.row, col: p.col }, m];
    if (!missingSquaresKeepPath([...out, ...pair], rows, cols)) return;
    out.push(...pair);
  });
  while (out.length < ms.count * 2) {
    const pair = pickMissingSquares(pieces || [], rows, cols, avoid || [], 200, out);
    if (!pair.length) break;
    out.push(...pair);
  }
  return out;
}

// Circular distance in u-space (u wraps at 0/1, since the sphere's
// longitude is a loop) — plain Math.abs would wrongly treat a label
// near u=0 and a tap near u=1 as far apart when they're actually
// adjacent on the sphere.
function circularUDist(a, b) {
  const d = Math.abs(a - b) % 1;
  return Math.min(d, 1 - d);
}

// Which root label (if any) a raycast hit's UV landed on — null for
// anywhere else on the sphere, including the gaps between labels,
// which is deliberately "bare sphere" (rotates on drag, counts toward
// triple-tap-to-finalize on a clean tap; see registerBareTap).
function categoryAtUv(uv, rootLabels) {
  if (uv.y < LABEL_CENTER_V - LABEL_V_HALF_WIDTH_BAND || uv.y > LABEL_CENTER_V + LABEL_V_HALF_WIDTH_BAND) return null;
  for (const entry of rootLabels || DEFAULT_ROOT_LABELS) {
    const u = ((entry.u % 1) + 1) % 1;
    if (circularUDist(uv.x, u) < LABEL_U_HALF_WIDTH) return entry.key;
  }
  return null;
}

function drawRootLabels(canvas, ctx, selections, rootLabels) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const titleFont = "700 88px 'Chakra Petch', sans-serif";
  const subFont = "400 28px 'IBM Plex Mono', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const y = canvas.height * (1 - LABEL_CENTER_V);
  for (const entry of rootLabels || DEFAULT_ROOT_LABELS) {
    const active = isCategoryActive(entry.key, selections);
    const u = ((entry.u % 1) + 1) % 1;
    const x = u * canvas.width;
    ctx.font = titleFont;
    if (active) {
      // Bright glow: a soft canvas shadow doubling as the "this
      // category holds a real selection" signal, since there's no
      // checkbox left on the root label to carry that any more.
      ctx.shadowColor = "rgba(142,243,255,0.9)";
      ctx.shadowBlur = 40;
      ctx.fillStyle = "#dffaff";
    } else {
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(142,243,255,0.5)";
    }
    ctx.fillText(tr(entry.label), x, y - 20);
    ctx.shadowBlur = 0;
    ctx.font = subFont;
    ctx.fillStyle = active ? "rgba(223,250,255,0.75)" : "rgba(142,243,255,0.4)";
    ctx.fillText(tr(summarizeCategory(entry.key, selections)), x, y + 34);
  }
}

function buildSphereTextTexture(markLabelsDirty) {
  const canvas = document.createElement("canvas");
  canvas.width = TEXT_TEXTURE_W;
  canvas.height = TEXT_TEXTURE_H;
  const ctx = canvas.getContext("2d");
  drawRootLabels(canvas, ctx, createDefaultSelections(), DEFAULT_ROOT_LABELS);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  /* Canvas text drawn before the webfonts finish loading silently falls
     back to a generic sans-serif — a real, easy-to-miss bug with canvas
     text generally, not specific to this file. Rather than redrawing
     with these defaults again (the real, current selections live on
     t.singularity, not reachable from here), just flag dirty — the
     next frame's updateSphereVisuals redraws from whatever the actual
     current selections are and clears the flag. */
  if (typeof document !== "undefined" && document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { if (markLabelsDirty) markLabelsDirty(); });
  }
  return { canvas, ctx, texture };
}

/* ---- CONFIGURATIONS: saved rule presets ----
   A configuration is a named snapshot of the sphere's rule selections
   (LAWS, MATTER, TOPOLOGY, and hand-placed Black Hole / Missing Square
   spots) — NOT the opponent, which is remembered separately by the
   chassis. Every world's Saved presets, kept on this device by
   themes/presets.js (readPresets, savePreset, removePreset; the sphere's
   own shape kept with each, as `selections`); blocked storage just means
   "no saved configurations." */
// Merge a saved selections object onto today's defaults, key by key, so a
// configuration saved before a newer option existed still loads cleanly
// (the new option just takes its default) and unknown keys are dropped.
// A configuration saved when the 1×3 and 2×3 blocks were on/off boxes:
// a ticked box becomes a count of 1 (unless a count was saved too).
function migrateRoster(roster, matterSrc) {
  const old = matterSrc && matterSrc.newPieces;
  const saved = matterSrc && matterSrc.roster;
  ["block1x3", "block2x3"].forEach((k) => {
    if (old && old[k] === true && !(saved && typeof saved[k] === "number")) roster[k] = 1;
  });
  // (Before each Arco size had its own row: one Arco count, of one size.)
  if (saved && typeof saved.arco === "number" && saved.arco > 0) {
    const type = (ARCO_SIZES.find((a) => a.key === matterSrc.arcoSize) || ARCO_SIZES[0]).type;
    if (typeof saved[type] !== "number") roster[type] = Math.max(0, Math.min(4, saved.arco));
  }
  return roster;
}
function normalizeSelections(saved) {
  const d = createDefaultSelections();
  const pick = (base, src) => {
    const out = { ...base };
    if (src && typeof src === "object") {
      Object.keys(base).forEach((k) => { if (typeof src[k] === typeof base[k] || (base[k] === null && src[k] && typeof src[k] === "object")) out[k] = src[k]; });
    }
    return out;
  };
  const cell = (m) => (m && Number.isInteger(m.row) && Number.isInteger(m.col) ? { row: m.row, col: m.col } : null);
  const src = saved || {};
  const matterSrc = src.matter || {};
  return {
    laws: pick(d.laws, src.laws),
    matter: {
      roster: migrateRoster(pick(d.matter.roster, matterSrc.roster), matterSrc),
      randomizeStart: typeof matterSrc.randomizeStart === "boolean" ? matterSrc.randomizeStart : d.matter.randomizeStart,
      halfStart: typeof matterSrc.halfStart === "boolean" ? matterSrc.halfStart : d.matter.halfStart,
    },
    topologies: pick(d.topologies, src.topologies),
    blackHole: {
      manual: cell(src.blackHole && src.blackHole.manual), random: !!(src.blackHole && src.blackHole.random),
      sets: src.blackHole && src.blackHole.sets === 2 ? 2 : 1,
      second: src.blackHole && cell(src.blackHole.second) ? { ...cell(src.blackHole.second), random: !!src.blackHole.second.random } : null,
      anyExit: !!(src.blackHole && src.blackHole.anyExit),
    },
    // Same key order as createDefaultSelections, so a loaded
    // configuration compares equal to the live selections it came from.
    missingSquare: normalizeMissingSquare(src.missingSquare, cell),
    // Which moves shove and which pieces a shove pushes; a save without
    // them: today's defaults, slides only and only opponents (a save from
    // when the pieces choice was for rolls only keeps its answer). An
    // older save's push distance is dropped (the rule fixes it).
    shove: shoveOf(src.shove),
    pivotPastEdge: !!src.pivotPastEdge && !src.pivotStopPastEdge,
    pivotStopPastEdge: !!src.pivotStopPastEdge,
  };
}
// Missing Squares' saved shape: { spots, count }. A configuration saved
// back when only one pair existed ({ manual, random }) loads as a single
// spot with a count of 1.
function normalizeMissingSquare(src, cell) {
  const m = src && typeof src === "object" ? src : {};
  const raw = Array.isArray(m.spots) ? m.spots : m.manual ? [{ ...m.manual, random: !!m.random }] : [];
  const spots = [];
  raw.forEach((q) => {
    const c = cell(q);
    if (c && !spots.some((o) => o.row === c.row && o.col === c.col)) spots.push({ ...c, random: !!q.random });
  });
  const n = Number.isInteger(m.count) ? m.count : spots.length || 1;
  const count = Math.min(MAX_MISSING_PAIRS, Math.max(1, n));
  return { spots: spots.slice(0, count), count };
}
// Short human summary for a saved configuration's list row.
function describeSelections(sel) {
  const groups = buildVariantsSnapshot(sel);
  return groups.length ? groups.map((g) => `${g.label}: ${g.items.join(", ")}`).join("  ·  ") : "Standard rules";
}

// The CONFIGURATIONS label: a flat decal fixed at the sphere's SOUTH pole
// (the three categories sit on the equator). Not painted into the sphere's
// equirectangular text texture — text there smears badly at a pole — but
// its own plane, a child of the sphere group so it rotates with it; drag
// the sphere upward to tip the pole toward you.
const CONFIG_LABEL_W = 7.2, CONFIG_LABEL_H = 2.6;
function drawConfigLabel(ctx, canvas, count) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const active = count > 0;
  ctx.font = "700 92px 'Chakra Petch', sans-serif";
  ctx.shadowColor = "rgba(142,243,255,0.9)";
  ctx.shadowBlur = active ? 36 : 0;
  ctx.fillStyle = active ? "#dffaff" : "rgba(142,243,255,0.55)";
  ctx.fillText(tr("CONFIGURATIONS"), canvas.width / 2, canvas.height * 0.42);
  ctx.shadowBlur = 0;
  ctx.font = "400 32px 'IBM Plex Mono', monospace";
  ctx.fillStyle = active ? "rgba(223,250,255,0.75)" : "rgba(142,243,255,0.4)";
  ctx.fillText(count ? say("{n} SAVED", { n: count }) : tr("TAP TO SAVE ONE"), canvas.width / 2, canvas.height * 0.78);
}
function buildConfigLabel() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024; canvas.height = 370;
  const ctx = canvas.getContext("2d");
  drawConfigLabel(ctx, canvas, 0);
  const texture = new THREE.CanvasTexture(canvas);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(CONFIG_LABEL_W, CONFIG_LABEL_H),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, side: THREE.FrontSide })
  );
  // Plane faces +Z with text-up +Y; tip it so it faces -Y (outward at the
  // south pole) with text-up +Z — upright once the sphere is dragged up
  // (rotation.x toward -90deg) to bring the pole around to the camera.
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(0, -6.03, 0);
  mesh.renderOrder = 2;
  // Parented to a pivot on the pole axis that cancels the sphere's own
  // left/right spin every frame (see updateSphereVisuals), so the words
  // always read upright when the pole is tipped toward you instead of
  // coming around at whatever angle the sphere happened to be spun.
  const pivot = new THREE.Group();
  pivot.add(mesh);
  return { pivot, mesh, canvas, ctx, texture };
}

/* The sphere's size on screen. It sits at the board's middle, so left to
   itself its size followed wherever the camera was when the cinematic
   began: the board's fitted view, or far smaller if the player had
   zoomed out (the user: "the sphere is much smaller now"). On arrival
   and every frame after, its frame is scaled by how much farther (or
   nearer) the camera is than at the board's fitted view on this screen
   (the chassis's three.current.boardFitScale), so it always has the size
   it has there, the size it was designed at. */
const SPHERE_RADIUS = 6;
function fitSphereToScreen(t, s) {
  if (!s.sphereFrame) return;
  const k = typeof t.boardFitScale === "function" ? t.boardFitScale() : 1;
  s.sphereFrame.scale.setScalar(Number.isFinite(k) && k > 0 ? k : 1);
  /* Its arrival (user: out of the wormhole it's big and close, and
     moves away from you to where it rests): it comes up 55% of the way
     from its place toward the camera, and eases back (cubic) over the
     same ~2 s it fades in. The camera stays put; only the sphere moves,
     along the line between them, so it shrinks toward the same spot. */
  const age = s.sphereArriveAt ? (performance.now() - s.sphereArriveAt) / SPHERE_FADE_IN_MS : 1;
  const reduced = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rest = sphereRest(t, s, reduced);
  if (age < 1 && t.camera && !reduced) {
    const e = 1 - Math.pow(1 - Math.max(0, age), 3);
    s.sphereFrame.position.copy(t.camera.position).sub(rest).multiplyScalar(0.55 * (1 - e)).add(rest);
  } else {
    s.sphereFrame.position.copy(rest);
    s.sphereArriveAt = 0;
  }
}

/* Where it rests: in the middle of the screen (user, after the black
   hole: "when you first arrive on that, it should be centered on the
   screen"; at the board's middle the camera's framing for the board had
   it above centre, 36-41% down a phone), as deep as the board's middle,
   so its size is the same; and while the lost card (the hand) is up,
   slid up just clear of it ("if it's making room for when the hand shows
   up, then it can slide up at that point"; LostNudge sets
   s.lostCardTop). The slide eases (sphereLiftY, the height on the screen
   it's at, -1 to 1, a quarter-second ease); a new arrival starts it in
   the middle. */
const LIFT_EASE_S = 0.25;
function sphereRest(t, s, reduced) {
  const cam = t.camera, el = t.renderer && t.renderer.domElement;
  const rect = el && el.getBoundingClientRect();
  if (!cam || !rect || !rect.height) return new THREE.Vector3(0, 0, 0);
  cam.updateMatrixWorld();
  const depth = new THREE.Vector3(0, 0, 0).project(cam).z;
  let want = 0;
  if (typeof s.lostCardTop === "number") {
    // Its radius on the screen there, and the room above the card.
    const mid = new THREE.Vector3(0, 0, depth).unproject(cam);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion).multiplyScalar(SPHERE_RADIUS * s.sphereFrame.scale.x);
    const r = Math.abs(mid.clone().add(up).project(cam).y) * rect.height / 2;
    const y = Math.max(r * 0.6, Math.min(rect.height / 2, s.lostCardTop - rect.top - 16 - r));
    want = 1 - (2 * y) / rect.height;
  }
  const now = performance.now();
  const dt = Math.min(0.1, Math.max(0, (now - (s.sphereLiftAt || now)) / 1000));
  s.sphereLiftAt = now;
  s.sphereLiftY = s.sphereLiftY == null || reduced ? want : s.sphereLiftY + (want - s.sphereLiftY) * (1 - Math.exp(-dt / LIFT_EASE_S));
  return new THREE.Vector3(0, s.sphereLiftY, depth).unproject(cam);
}

function buildSphere(markLabelsDirty) {
  const geo = new THREE.SphereGeometry(SPHERE_RADIUS, 64, 48);
  const text = buildSphereTextTexture(markLabelsDirty);
  const uniforms = {
    uPulsePhase: { value: 0 },
    uPulseAmount: { value: 0.22 },
    uRimColor: { value: new THREE.Vector3(0.4, 0.85, 1.0) },
    uTextMap: { value: text.texture },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: SPHERE_VERTEX, fragmentShader: SPHERE_FRAGMENT });
  const mesh = new THREE.Mesh(geo, material);
  const group = new THREE.Group();
  group.add(mesh);
  const configLabel = buildConfigLabel();
  group.add(configLabel.pivot);
  group.visible = false;
  if (typeof document !== "undefined" && document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { if (markLabelsDirty) markLabelsDirty(); });
  }
  return { group, mesh, material, uniforms, text, configLabel };
}

function ensureSingularityObjects(t) {
  const s = t.singularity;
  if (s.built) return;
  s.built = true;
  /* All the collapse FX are parented to the SCENE, not to boardGroup —
     the board itself now folds and sinks into the funnel (see
     updateBoardFold), and anything parented to it would shrink right
     along with it instead of staying the fixed thing it falls into.
     Losing boardGroup's heading rotation costs nothing here: every one
     of these is radially symmetric about the throat. */
  s.warpMesh = buildWarpMesh();
  t.scene.add(s.warpMesh);
  s.horizon = buildHorizon();
  t.scene.add(s.horizon.group);
  s.streaks = buildStreaks();
  t.scene.add(s.streaks.group);
  s.blastRings = buildBlastRings();
  t.scene.add(s.blastRings.group);
  s.debris = buildDebris();
  t.scene.add(s.debris.group);
  s.sphere = buildSphere(() => { s.labelsDirty = true; });
  // (Its painted labels again, in the language the player changes to.)
  onLanguage(() => { s.labelsDirty = true; });
  // A parent frame turned (on arrival, see faceSphereNorthPole) so the
  // camera always sits on its +Z side — the sphere's own tilt/spin (and
  // the drag that drives them) then read the same whichever side of the
  // board the camera happens to be on.
  s.sphereFrame = new THREE.Group();
  s.sphereFrame.add(s.sphere.group);
  t.scene.add(s.sphereFrame);
  s.starfield = buildStarfield();
  t.scene.add(s.starfield);

  // Snapshot the real grid's material opacities once so the collapse
  // can cross-fade them out and the escape hatch can restore them —
  // theme.makeGrid()'s LineSegments materials are already
  // transparent:true, so this is a direct opacity write, no
  // restructuring of the real board needed.
  if (!t.singularityGridMaterials) {
    t.singularityGridMaterials = [];
    t.boardGroup.traverse((obj) => {
      if (obj.isLineSegments && obj.material && obj.material.transparent) {
        if (obj.material.userData.singularityBaseOpacity === undefined) {
          obj.material.userData.singularityBaseOpacity = obj.material.opacity;
        }
        t.singularityGridMaterials.push(obj.material);
      }
    });
  }
}

/* ---------------------------------------------------------------------
   Per-frame advance — called every frame from themes/futuris.js's
   mountAmbientEffects tick, regardless of phase (a no-op cost check
   when idle).
--------------------------------------------------------------------- */

function updateCollapseVisuals(t, u, dt, now) {
  const s = t.singularity;
  s.warpMesh.visible = true;
  s.warpMesh.material.uniforms.uProgress.value = u;
  s.warpMesh.material.uniforms.uCool.value = Math.max(0, (u - COOL_BREAKPOINT) / (1 - COOL_BREAKPOINT));
  s.warpMesh.material.uniforms.uTime.value = (now - s.collapseStartedAt) / 1000;

  updateBlastRings(s, u, now);
  updateDebris(s, dt, now);
  updateHorizon(s, u, now);
  updateBoardFold(t, u);
  updateCollapseCamera(t, u, now);
  updateChromeSuction(s, u);

  const fadeU = Math.min(1, u / 0.2);
  t.singularityGridMaterials.forEach((m) => {
    m.opacity = m.userData.singularityBaseOpacity * (1 - fadeU);
  });

  s.streaks.group.visible = true;
  const outerR = s.warpMesh.material.uniforms.uMaxRadius.value * 0.9;
  const innerR = outerR * 0.08;
  s.streaks.items.forEach((it) => {
    const angle = it.baseAngle + u * it.speed * 6;
    const radius = outerR - (outerR - innerR) * Math.pow(u, 0.8);
    it.sprite.position.set(Math.cos(angle) * radius, 0.3 + u * 1.5, Math.sin(angle) * radius);
    it.material.opacity = Math.min(1, u * 2.5) * 0.35;
  });

  // Rigid per-mesh transforms only (translate/scale/tumble) — never
  // vertex deformation, per the design doc's "no per-piece mesh
  // deformation" constraint. A new array, not the chassis's anim.current
  // (a single-slot, one-piece-at-a-time mechanism — wrong shape for
  // ~10 pieces converging at once).
  if (!s.collapseItems) {
    s.collapseItems = (t.pieceGroup.children || []).map((mesh) => ({
      mesh,
      basePos: mesh.position.clone(),
      baseScale: mesh.scale.clone(),
      baseQuaternion: mesh.quaternion.clone(),
      tumbleAxis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
      tumbleSpeed: 2 + Math.random() * 3,
    }));
  }
  const pull = Math.pow(u, 1.6);
  s.collapseItems.forEach((it) => {
    it.mesh.position.set(
      it.basePos.x * (1 - pull * 0.9),
      it.basePos.y - pull * 1.2,
      it.basePos.z * (1 - pull * 0.9)
    );
    const scale = Math.max(1 - pull * 0.7, 0.05);
    it.mesh.scale.set(it.baseScale.x * scale, it.baseScale.y * scale, it.baseScale.z * scale);
    it.mesh.rotateOnAxis(it.tumbleAxis, it.tumbleSpeed * dt * pull);
  });

  if (s.audio) s.audio.continueSingularityHumThroughCollapse(u);
}

/* Rings fire on a schedule that tightens as the collapse accelerates,
   each one expanding and fading as it goes. Ring 0 fires almost
   immediately so the collapse opens with a bang rather than easing in. */
function updateBlastRings(s, u, now) {
  s.blastRings.group.visible = true;
  if (now >= (s.nextRingAt || 0)) {
    spawnBlastRing(s, now, 0.4 + u);
    // 620ms between early rings down to ~120ms at the throat.
    s.nextRingAt = now + 120 + 500 * (1 - u);
  }
  s.blastRings.items.forEach((r) => {
    if (!r.active) return;
    const frac = (now - r.born) / r.life;
    if (frac >= 1) {
      r.active = false;
      r.material.opacity = 0;
      return;
    }
    const scale = 0.25 + r.maxScale * Math.pow(frac, 0.55);
    r.mesh.scale.set(scale, scale, scale);
    r.material.opacity = r.peak * (1 - frac) * (1 - frac);
  });
}

/* Shards are thrown outward, arc over, and are then dragged back down
   and inward — the "splash" reads as material escaping the throat and
   being reclaimed by it, not as a fountain. */
function updateDebris(s, dt, now) {
  s.debris.group.visible = true;
  if (now >= (s.nextDebrisAt || 0)) {
    const u = Math.min(1, (now - s.collapseStartedAt) / COLLAPSE_DURATION_MS);
    spawnDebrisBurst(s, now, 0.5 + u, 5 + Math.floor(u * 10));
    s.nextDebrisAt = now + 90 + 260 * (1 - u);
  }
  s.debris.items.forEach((d) => {
    if (!d.active) return;
    const frac = (now - d.born) / d.life;
    if (frac >= 1) {
      d.active = false;
      d.mesh.visible = false;
      d.material.opacity = 0;
      return;
    }
    d.vel.y -= 14 * dt; // gravity
    // Pulled back toward the throat, harder the longer it's been out.
    d.vel.x -= d.mesh.position.x * 3.2 * dt;
    d.vel.z -= d.mesh.position.z * 3.2 * dt;
    d.mesh.position.addScaledVector(d.vel, dt);
    d.mesh.rotation.x += d.spin.x * dt;
    d.mesh.rotation.y += d.spin.y * dt;
    d.material.opacity = d.peak * (1 - frac);
  });
}

/* Camera judder and pull-in. Written straight onto the live camera
   rather than the chassis's cam goal: this tick runs AFTER the
   chassis's own applyCamera() and before the render, so a per-frame
   offset here is purely visual and needs no cleanup — the next frame's
   applyCamera() recomputes the real position from scratch, which is
   also exactly what restores the camera on escape, for free. */
/* The board doesn't just sit there being warped around any more — it
   folds along both horizontal axes, tumbles, and sinks down the throat
   with everything still on it. rotation.y is deliberately untouched:
   that's the heading applyCamera rewrites every frame. */
function updateBoardFold(t, u) {
  const g = t.boardGroup;
  if (!g) return;
  // All of it gone into the singularity by three quarters of the way, so
  // the dive's last stretch is at the dot alone (it would otherwise hang
  // between the diving camera and the dot).
  const k = Math.min(1, u / 0.75);
  const bite = Math.pow(k, 1.7);
  // Squashed harder across X than Z, so it creases rather than simply
  // shrinking — a plate buckling as it goes in, not a dissolve.
  g.scale.set(Math.max(0.01, 1 - 0.99 * bite), Math.max(0.01, 1 - 0.8 * bite), Math.max(0.01, 1 - 0.99 * Math.pow(k, 1.4)));
  g.rotation.x = 0.9 * bite;
  g.rotation.z = -0.55 * bite;
  g.position.y = (t.singularity ? horizonAt(t.singularity, u).y : -14) * Math.pow(k, 1.8);
}

/* The way in (user: swing out wider to the left, then dive on a
   straighter path into the funnel's centre, the singularity a black dot
   that rapidly grows). From wherever the camera was: first a wide swing
   round to the screen's left, out and up, banking into the turn, the
   look easing from the board down to the dot; at the top of it, a moment
   hung over the mouth of the funnel, then the dive: a straight line down
   at the dot, quickening, rolling a little as it goes, to just short of
   its edge (where it fills the frame) for the cut to black. The judder is
   scaled to how far the dot is, so it never knocks the line off course. */
const DIVE_SWING_END = 0.42; // of the collapse: the swing, then the dive
const DIVE_SWING = -1.3; // radians round to the left
const DIVE_TOP_ELEVATION = 1.36; // nearly overhead at the top of the swing
function updateCollapseCamera(t, u, now) {
  const camera = t.camera;
  const s = t.singularity;
  if (!camera || !s) return;
  const V3 = THREE.Vector3;
  // (Once per collapse: its start slides on over long frames.)
  if (!s.diveCam || s.diveCam.at !== s.collapseRun) {
    const p = camera.position;
    const r0 = Math.max(1, p.length());
    s.diveCam = { at: s.collapseRun, r0, az0: Math.atan2(p.x, p.z), el0: Math.asin(Math.max(-1, Math.min(1, p.y / r0))) };
  }
  const c = s.diveCam;
  const smooth = (k) => k * k * (3 - 2 * k);
  const swingAt = (k) => {
    const e = smooth(k);
    const az = c.az0 + DIVE_SWING * e;
    const el = c.el0 + (DIVE_TOP_ELEVATION - c.el0) * e;
    const r = c.r0 * (1 + 0.3 * e + 0.25 * Math.sin(Math.PI * k));
    return new V3(r * Math.cos(el) * Math.sin(az), r * Math.sin(el), r * Math.cos(el) * Math.cos(az));
  };
  const hz = horizonAt(s, u);
  const dot = new V3(0, hz.y, 0);
  let pos, target, roll;
  if (u < DIVE_SWING_END) {
    const k = u / DIVE_SWING_END;
    pos = swingAt(k);
    // The look lags the swing (it's carried out to the left with the
    // camera and only comes round to the dot at the top), so the board
    // and its funnel slide across the frame as the camera sweeps out.
    const start = swingAt(0);
    const drift = new V3(pos.x - start.x, 0, pos.z - start.z).multiplyScalar(0.5 * Math.sin(Math.PI * Math.min(1, k * 1.15)));
    target = new V3(0, 0, 0).lerp(dot, smooth(k)).add(drift);
    roll = -0.22 * Math.sin(Math.PI * k);
  } else {
    const k = (u - DIVE_SWING_END) / (1 - DIVE_SWING_END);
    const top = swingAt(1);
    const end = horizonAt(s, 1);
    const endDot = new V3(0, end.y, 0);
    const stop = endDot.clone().add(top.clone().sub(endDot).normalize().multiplyScalar(end.r * 1.12));
    pos = top.lerp(stop, Math.pow(k, 2.1));
    target = dot;
    roll = 0.9 * Math.pow(k, 1.6) + Math.sin(now / 70) * 0.04 * k;
  }
  const shake = 0.012 * pos.distanceTo(dot) * (0.35 + 1.6 * u * u);
  pos.x += (Math.random() - 0.5) * shake;
  pos.y += (Math.random() - 0.5) * shake;
  pos.z += (Math.random() - 0.5) * shake;
  camera.position.copy(pos);
  // Up: the world's up as seen along the look (well defined even looking
  // nearly straight down), turned by the roll about the look itself.
  const f = target.clone().sub(pos).normalize();
  const up0 = new V3(0, 1, 0).addScaledVector(f, -f.y);
  if (up0.lengthSq() < 1e-6) up0.set(Math.sin(c.az0), 0, Math.cos(c.az0));
  up0.normalize();
  const side = new V3().crossVectors(f, up0);
  camera.up.copy(up0.multiplyScalar(Math.cos(roll)).addScaledVector(side, Math.sin(roll)));
  camera.lookAt(target);
}

/* camera.up is persistent state, unlike camera.position — applyCamera()
   rewrites position every frame but reads `up` as it finds it, so the
   roll updateCollapseCamera applies would otherwise survive the
   cinematic and leave the board sitting at a dutch angle forever. */
function resetCameraRoll(t) {
  if (t.camera) t.camera.up.set(0, 1, 0);
}

/* Same class of persistent state as camera.up: applyCamera only ever
   rewrites boardGroup.rotation.y, so the fold's scale, position and
   other two rotation axes survive until something puts them back. */
function resetBoardFold(t) {
  const g = t.boardGroup;
  if (!g) return;
  g.scale.set(1, 1, 1);
  g.rotation.x = 0;
  g.rotation.z = 0;
  g.position.y = 0;
}

/* The masthead and dock get sucked in too, not just faded — scaled
   down toward the funnel's screen position (the viewport centre, where
   the board sits) while spinning and blurring out. Uses the standalone
   scale/rotate/translate CSS properties rather than `transform`, which
   React owns on these elements (the dock's own translateX(-50%)
   centring lives there) and would be clobbered by writing to it. */
function updateChromeSuction(s, u) {
  if (!s.chromeRefs) return;
  const bite = Math.pow(u, 1.3);
  const scale = Math.max(0.05, 1 - 0.95 * bite);
  const spin = 28 * bite;
  const blur = 7 * bite;
  const fade = Math.max(0, 1 - Math.pow(u, 0.75) * 1.25);
  // The masthead and the floating dock piece both get pulled into the
  // funnel. NOT the dock panel (cardRef): it's hidden during setup, and
  // its opacity is React-owned — animating it here and clearing it on
  // teardown left the panel stranded visible once the game began.
  [s.chromeRefs.titleWrapRef, s.chromeRefs.dockPieceMountRef].forEach((ref, i) => {
    const el = ref && ref.current;
    if (!el) return;
    el.style.transformOrigin = "50% 50%";
    el.style.scale = String(scale);
    el.style.rotate = `${i ? spin : -spin}deg`;
    el.style.filter = `blur(${blur}px)`;
    el.style.opacity = String(fade);
    el.style.pointerEvents = "none";
  });
}

/* Full-screen digital chaos over the last stretch of the collapse,
   painted into the chassis's existing FX overlay slot (a DOM layer
   sitting directly over the canvas). Hard strobing colour hits rather
   than a smooth wash — this is the bit that's meant to feel like the
   picture itself is breaking up right before the cut. Inline styles
   only, all cleared on the way out, so the theme's own class-driven
   VHS effect that shares this element is unaffected. */
const CHAOS_COLORS = ["#4de8ff", "#8a5cff", "#dfeaff", "#0b1a3a"];
function updateScreenChaos(s, u) {
  const el = s.chromeRefs && s.chromeRefs.fxOverlayRef && s.chromeRefs.fxOverlayRef.current;
  if (!el) return;
  if (u < 0.55) return;
  const bite = (u - 0.55) / 0.45;
  // Strobe probability and intensity both climb; between hits the
  // overlay drops back to fully transparent, so it reads as flicker.
  if (Math.random() < 0.15 + 0.7 * bite) {
    el.style.background = CHAOS_COLORS[Math.floor(Math.random() * CHAOS_COLORS.length)];
    // Climbs hard at the end: the frame right before the cut should be
    // barely legible, so the cut lands on something already breaking up
    // rather than on a clean picture.
    el.style.opacity = String(0.04 + Math.random() * (0.25 + 0.5 * bite * bite));
  } else {
    el.style.opacity = "0";
  }
}

function clearScreenChaos(s) {
  const el = s.chromeRefs && s.chromeRefs.fxOverlayRef && s.chromeRefs.fxOverlayRef.current;
  if (!el) return;
  el.style.background = "";
  /* Explicitly 0, NOT "" — the chassis sets opacity:0 on this element as
     a React inline style, so clearing the property outright doesn't
     restore that, it removes it, and the theme's own .ec-fx-overlay
     scanline layer underneath becomes permanently visible over the
     whole game. (Which is exactly what happened the first time.) */
  el.style.opacity = "0";
}

function updateSphereVisuals(t, dt) {
  const s = t.singularity;
  // Redrawn only on demand (a checkbox/drum change, a fonts-ready
  // callback, or the initial default paint), not every frame — the
  // canvas is cheap but there's no reason to touch it 60x/s when
  // nothing about the selections changed.
  if (s.labelsDirty && s.sphere) {
    drawRootLabels(s.sphere.text.canvas, s.sphere.text.ctx, s.selections, s.rootLabels);
    s.sphere.text.texture.needsUpdate = true;
    const cl = s.sphere.configLabel;
    drawConfigLabel(cl.ctx, cl.canvas, readPresets().length);
    cl.texture.needsUpdate = true;
    s.labelsDirty = false;
  }

  // Finalizing (triple-tap) hides the sphere itself per the spec, but
  // the starfield stays as the summary menu's backdrop.
  s.sphere.group.visible = s.sphereMenuStage !== "summary";
  s.starfield.visible = true;
  if (s.sphereMenuStage === "summary") return; // nothing left to animate

  // The words are painted onto the sphere's surface at its fixed
  // geometric equator (LABEL_CENTER_V) — never re-centered here.
  // Dragging rotates the sphere itself, words and all, exactly like
  // spinning a globe: tilt it far enough and the equatorial band
  // rotates up toward a pole and out of legible view, rather than the
  // text sliding around to keep facing the camera. (An earlier version
  // of this function re-picked the latitude to draw on every frame to
  // chase wherever the camera looked — that made the words visibly
  // compress as the sphere tipped, since each frame sampled a
  // different, more pole-adjacent ring instead of the same ring just
  // turning away. This is the corrected model.)

  // Actual angular velocity eases toward a target every frame — the
  // SAME smoothing whether that target is "whatever the live drag
  // currently implies" (giving real acceleration: a sudden flick
  // doesn't instantly snap the sphere to full speed) or zero (giving
  // real deceleration: releasing, or simply holding still mid-drag,
  // eases the spin down instead of it either freezing solid or
  // dropping to zero the instant the last pointermove stops arriving).
  // Replaces the previous model, which applied each pointermove's
  // rotation directly and instantly — exactly what read as "too
  // sensitive," since every raw, sometimes-jittery browser pointer
  // event drove the sphere 1:1 with zero smoothing.
  const target = s.dragging ? s.dragTargetVelocity : ZERO_DRAG_VELOCITY;
  const smoothing = 1 - Math.exp(-dt * (s.dragging ? DRAG_VELOCITY_SMOOTHING : RELEASE_VELOCITY_DECAY));
  s.dragVelocity.x += (target.x - s.dragVelocity.x) * smoothing;
  s.dragVelocity.y += (target.y - s.dragVelocity.y) * smoothing;
  s.sphere.group.rotation.x += s.dragVelocity.x * dt;
  s.sphere.group.rotation.y += s.dragVelocity.y * dt;
  if (s.sphere.configLabel) s.sphere.configLabel.pivot.rotation.y = -s.sphere.group.rotation.y;

  s.pulsePhase = (s.pulsePhase || 0) + dt * PULSE_SPEED;
  s.sphere.uniforms.uPulsePhase.value = s.pulsePhase;
}

/* On arrival the sphere turns its NORTH pole straight at the camera.
   1. The parent frame turns so the camera sits on the frame's +Z side.
   2. With the sphere level, a raycast through its on-screen center finds
      which longitude faces the camera, and the spin (rotation.y) puts the
      front root label (u = 0.5) there.
   3. The tilt (rotation.x) then tips the north pole up to meet the
      camera's line of sight, elevation included. Dragging upward tips it
      back down to the equator, landing on that front label. */
function faceSphereNorthPole(t, s) {
  if (!s.sphere || !t.camera) return;
  const g = s.sphere.group;
  const d = t.camera.position.clone().sub(g.getWorldPosition(new THREE.Vector3()));
  if (s.sphereFrame) s.sphereFrame.rotation.y = Math.atan2(d.x, d.z);
  g.rotation.set(0, 0, 0);
  if (s.sphereFrame) s.sphereFrame.updateMatrixWorld(true);
  if (t.raycaster && t.pointer) {
    const ndc = g.getWorldPosition(new THREE.Vector3()).project(t.camera);
    t.pointer.set(ndc.x, ndc.y);
    t.raycaster.setFromCamera(t.pointer, t.camera);
    const hits = t.raycaster.intersectObject(s.sphere.mesh);
    if (hits.length && hits[0].uv) g.rotation.y = (hits[0].uv.x - 0.5) * Math.PI * 2;
  }
  // In the frame the camera is at (0, d.y, horizontal distance); tilting
  // by θ about X carries the pole (0,1,0) to (0, cos θ, sin θ).
  g.rotation.x = Math.atan2(Math.hypot(d.x, d.z), d.y);
  s.northPoleTilt = g.rotation.x;
}

function teardownSingularityScene(t) {
  const s = t.singularity;
  if (!s) return;
  if (s.warpMesh) s.warpMesh.visible = false;
  if (s.horizon) s.horizon.group.visible = false;
  if (s.streaks) s.streaks.group.visible = false;
  if (s.sphere) s.sphere.group.visible = false;
  if (s.starfield) s.starfield.visible = false;
  if (s.blastRings) {
    s.blastRings.group.visible = false;
    s.blastRings.items.forEach((r) => { r.active = false; r.material.opacity = 0; });
  }
  if (s.debris) {
    s.debris.group.visible = false;
    s.debris.items.forEach((d) => { d.active = false; d.material.opacity = 0; d.mesh.visible = false; });
  }
  s.nextRingAt = 0;
  s.nextDebrisAt = 0;
  clearScreenChaos(s);
  resetCameraRoll(t);
  resetBoardFold(t);
  // Pieces were moved by direct mesh mutation (position/scale/rotation),
  // not through the normal pieces-state render path, so nothing else
  // restores them automatically — put every piece back exactly where
  // the collapse found it.
  if (s.collapseItems) {
    s.collapseItems.forEach((it) => {
      it.mesh.position.copy(it.basePos);
      it.mesh.scale.copy(it.baseScale);
      it.mesh.quaternion.copy(it.baseQuaternion);
    });
  }
  s.collapseItems = null;
  // Level the sphere again: a visit that tipped it up to the south-pole
  // CONFIGURATIONS label must not make the next visit open pole-first with
  // the equator labels out of view. (Spin around the pole is re-aimed on
  // arrival anyway.)
  if (s.sphere) s.sphere.group.rotation.x = 0;
  s.dragVelocity = { x: 0, y: 0 };
  s.dragTargetVelocity = { x: 0, y: 0 };
  s.dragging = false;
  s.pulsePhase = 0;
  // Every fresh visit starts back at the root labels, not wherever a
  // previous visit left off (mid-overlay, or past the triple-tap
  // finalize with the sphere hidden) — the same "each visit is
  // independent" reasoning teardown already applies to drag momentum
  // and pulse phase above.
  s.sphereMenuStage = "labels";
  s.activeCategory = null;
  s.selections = createDefaultSelections();
  s.tapTimestamps = [];
  s.labelsDirty = true;
  s.blackHolePicker = false;
  s.blackHolePickConfirm = null;
  s.missingSquaresPicker = false;
  s.missingSquaresPickConfirm = null;
  s.configHover = null;
  s.configNotice = null;
  s.configPendingDelete = null;
  s.loadedConfigName = null;
  if (t.singularityGridMaterials) {
    t.singularityGridMaterials.forEach((m) => { m.opacity = m.userData.singularityBaseOpacity; });
  }
  if (s.blackDivRef && s.blackDivRef.current) {
    s.blackDivRef.current.style.transition = "";
    s.blackDivRef.current.style.opacity = "0";
  }
  if (s.chromeRefs) {
    [s.chromeRefs.titleWrapRef, s.chromeRefs.dockPieceMountRef].forEach((ref) => {
      if (ref && ref.current) {
        const el = ref.current;
        el.style.transition = "";
        el.style.opacity = "";
        el.style.pointerEvents = "";
        // Everything updateChromeSuction touched, back to the stylesheet's
        // own values — note `transform` is deliberately never in this
        // list, because it's React's and was never written to.
        el.style.scale = "";
        el.style.rotate = "";
        el.style.filter = "";
        el.style.transformOrigin = "";
      }
    });
  }
  s.chromeHidden = false;
  if (typeof window !== "undefined") {
    window.__EC_TEST_SINGULARITY__ = { phase: PHASES.IDLE, sphereRotationY: null };
  }
}

export function advanceSingularityScene(t, now, chromeRefs) {
  const s = t.singularity;
  // TOLLING is a pure DOM/audio lead-in (bell + fading black curtain over
  // the still-normal board) — no 3D scene work, no chrome suction, no
  // object building until the collapse proper begins.
  if (!s || !s.phase || s.phase === PHASES.IDLE || s.phase === PHASES.TOLLING) return;
  ensureSingularityObjects(t);
  const dt = s.lastTickAt ? Math.min((now - s.lastTickAt) / 1000, 0.05) : 0.016;
  s.lastTickAt = now;

  // The overlay only takes over the 3D canvas — the masthead and dock
  // are separate DOM layers stacked ABOVE it, so they have to be dealt
  // with explicitly or they'd still show through once the black cutout
  // fades for the sphere reveal. They're animated per-frame by
  // updateChromeSuction (below) rather than simply faded, so they get
  // pulled into the funnel along with everything else.
  if (chromeRefs && !s.chromeHidden) {
    s.chromeHidden = true;
    s.chromeRefs = chromeRefs;
    [chromeRefs.titleWrapRef, chromeRefs.dockPieceMountRef].forEach((ref) => {
      if (ref && ref.current) {
        // No CSS transition: every frame writes its own value, and a
        // transition would just smear them against each other.
        ref.current.style.transition = "none";
      }
    });
    // A direct sphere entry (enterSphereDirect, the RECONFIGURE path out
    // of the Win -> New Game dialog) skips the whole collapse that would
    // normally suck the masthead/dock away frame by frame across
    // COLLAPSING -- this is the first tick chromeRefs is available, and
    // the phase is ALREADY sphere, so snap them straight to updateChromeSuction's
    // own u=1 end state instead of leaving them lingering, fully visible,
    // behind the sphere overlay.
    if (s.phase === PHASES.SPHERE) updateChromeSuction(s, 1);
  }

  switch (s.phase) {
    case PHASES.COLLAPSING: {
      // (Test-only: held at a given point, for pictures of the way in.)
      const held = typeof window !== "undefined" && window.__EC_TEST_HOOKS__ && typeof window.__EC_TEST_COLLAPSE_U__ === "number" ? window.__EC_TEST_COLLAPSE_U__ : null;
      // (A long frame moves it on by COLLAPSE_STEP_MAX_MS at most: the
      // start slides forward by the rest, and everything that reads the
      // time since the start reads the fall's own clock.)
      if (s.collapseTickAt != null && now - s.collapseTickAt > COLLAPSE_STEP_MAX_MS) s.collapseStartedAt += now - s.collapseTickAt - COLLAPSE_STEP_MAX_MS;
      s.collapseTickAt = now;
      const u = held != null ? held : Math.min(1, (now - s.collapseStartedAt) / COLLAPSE_DURATION_MS);
      updateCollapseVisuals(t, u, dt, now);
      updateScreenChaos(s, u);
      if (u >= 1) {
        // Land the visual cut and the audio cut on the SAME frame — no
        // cross-frame race between "screen looks black" and "sound goes
        // silent" (SINGULARITY_DESIGN.md: "the instant the black screen
        // is established... sudden, jarring, deliberate").
        s.phase = PHASES.BLACKOUT;
        s.blackoutStartedAt = now;
        t.boardGroup.visible = false;
        s.warpMesh.visible = false;
        if (s.horizon) s.horizon.group.visible = false;
        s.streaks.group.visible = false;
        s.blastRings.group.visible = false;
        s.debris.group.visible = false;
        clearScreenChaos(s);
        resetCameraRoll(t);
        if (s.blackDivRef && s.blackDivRef.current) {
          s.blackDivRef.current.style.transition = "none";
          s.blackDivRef.current.style.opacity = "1";
        }
        if (s.audio) s.audio.cutSingularityAudioToSilence();
        if (s.setPhase) s.setPhase(PHASES.BLACKOUT);
      }
      break;
    }
    case PHASES.BLACKOUT: {
      if (now - s.blackoutStartedAt >= BLACKOUT_DWELL_MS) {
        s.phase = PHASES.SPHERE;
        s.sphereArriveAt = performance.now();
        s.sphereLiftY = null; // (in the middle of the screen: sphereRest)
        /* Faces the checklist toward wherever the camera actually ends
           up, rather than assuming a fixed "u=0.5 is front-facing"
           longitude. That assumption doesn't hold: the sphere's own
           group always starts at rotation.y=0, but the CAMERA's
           position depends on cam.current.theta, which carries over
           from whatever the board's heading was (itself dependent on
           which side was set to move first — see the turn-pill toggle)
           — so "front-facing" genuinely varies run to run. By now
           (BLACKOUT has fully elapsed) the chassis's own applyCamera()
           has long since reverted the camera to its normal resting
           position, so this raycast reads the real, final geometry. */
        // Aims the front label, then turns the north pole to the player
        // — see faceSphereNorthPole (the raycast goes through the
        // sphere's own on-screen center, not the viewport's, since UI
        // chrome can make the sphere sit off-center).
        fitSphereToScreen(t, s);
        faceSphereNorthPole(t, s);
        // The blackout div is opaque and sits above the main canvas —
        // it has to fade back down for the sphere/starfield (already
        // rendering underneath it) to actually become visible. A soft
        // reveal here (unlike the instant collapsing->blackout cut,
        // which must stay a hard cut) matches "after the transition
        // settles" reading as a settling-in, not another jarring snap.
        if (s.blackDivRef && s.blackDivRef.current) {
          s.blackDivRef.current.style.transition = `opacity ${SPHERE_FADE_IN_MS}ms ease`;
          s.blackDivRef.current.style.opacity = "0";
        }
        if (s.setPhase) s.setPhase(PHASES.SPHERE);
      }
      break;
    }
    case PHASES.SPHERE: {
      fitSphereToScreen(t, s); // follows a turned phone or a resized window
      updateSphereVisuals(t, dt);
      break;
    }
  }

  // Test-only hook (consistent with this codebase's data-testid
  // convention for otherwise-unobservable state) — Playwright can't
  // read React/Three internals directly, and there's no DOM property
  // for "is the sphere rotating." Only ever populated while the
  // cinematic is running.
  if (typeof window !== "undefined") {
    window.__EC_TEST_SINGULARITY__ = {
      phase: s.phase,
      sphereRotationY: s.sphere ? s.sphere.group.rotation.y : null,
      sphereRotationX: s.sphere ? s.sphere.group.rotation.x : null,
      // How squarely the north pole faces the camera (1 = dead on).
      northPoleFacing: s.sphere && t.camera ? (() => {
        const c = s.sphere.group.getWorldPosition(new THREE.Vector3());
        const pole = new THREE.Vector3(0, 1, 0).transformDirection(s.sphere.group.matrixWorld);
        return pole.dot(t.camera.position.clone().sub(c).normalize());
      })() : null,
      stage: s.sphereMenuStage || null,
      activeCategory: s.activeCategory || null,
      selections: s.selections ? JSON.parse(JSON.stringify(s.selections)) : null,
      // This cycle's MATTER/LAWS/TOPOLOGIES -> u-slot arrangement (see
      // shuffleRootLabels) — exposed so tests can find a given category
      // deterministically instead of assuming a fixed layout.
      rootLabels: s.rootLabels ? s.rootLabels.map((r) => ({ key: r.key, u: r.u })) : null,
      // Where each root label's middle is on screen, and how squarely it
      // faces the camera (1 = dead on), so a test can tap the one it wants
      // as a player would (turning the sphere first if it's round the
      // back) rather than drag blind and hope the coast brings it to the
      // middle. Worked out only when read.
      get rootLabelSpots() {
        if (!s.sphere || !t.camera || !s.rootLabels) return null;
        const c = s.sphere.mesh.getWorldPosition(new THREE.Vector3()), theta = (1 - LABEL_CENTER_V) * Math.PI;
        return s.rootLabels.map((r) => {
          // (SphereGeometry's own mapping, u round from -x toward +z.)
          const phi = (((r.u % 1) + 1) % 1) * Math.PI * 2;
          const wp = new THREE.Vector3(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta)).multiplyScalar(SPHERE_RADIUS).applyMatrix4(s.sphere.mesh.matrixWorld);
          const facing = wp.clone().sub(c).normalize().dot(t.camera.position.clone().sub(wp).normalize());
          const ndc = wp.clone().project(t.camera);
          return { key: r.key, facing, x: ((ndc.x + 1) / 2) * window.innerWidth, y: ((1 - ndc.y) / 2) * window.innerHeight };
        });
      },
      // A spot of bare sphere for the triple tap, wherever the sphere is on
      // the screen now: on the face toward the camera, well clear of the
      // labels' band (v 0.38-0.62; this is v 0.85, toward the north pole).
      // (A fixed spot near the top of the screen stopped finding the sphere
      // once it came to rest in the middle: CI shard 1 on dd5f43d tapped
      // empty space.) Worked out only when read.
      get bareSpot() {
        if (!s.sphere || !t.camera) return null;
        const mesh = s.sphere.mesh;
        const cam = mesh.worldToLocal(t.camera.position.clone());
        const len = Math.hypot(cam.x, cam.z) || 1, theta = 0.15 * Math.PI;
        const wp = new THREE.Vector3((cam.x / len) * Math.sin(theta), Math.cos(theta), (cam.z / len) * Math.sin(theta)).multiplyScalar(SPHERE_RADIUS).applyMatrix4(mesh.matrixWorld);
        const ndc = wp.project(t.camera);
        return { x: ((ndc.x + 1) / 2) * window.innerWidth, y: ((1 - ndc.y) / 2) * window.innerHeight };
      },
      // Where the south-pole CONFIGURATIONS label is on screen and whether it
      // currently faces the camera (so a test can drag it into view and tap it).
      configLabel: (() => {
        const cl = s.sphere && s.sphere.configLabel;
        if (!cl || !t.camera) return null;
        const wp = new THREE.Vector3();
        cl.mesh.getWorldPosition(wp);
        const n = new THREE.Vector3(0, 0, 1).applyQuaternion(cl.mesh.getWorldQuaternion(new THREE.Quaternion()));
        const toCam = t.camera.position.clone().sub(wp).normalize();
        const ndc = wp.clone().project(t.camera);
        return { facing: n.dot(toCam), x: (ndc.x + 1) / 2 * window.innerWidth, y: (1 - ndc.y) / 2 * window.innerHeight };
      })(),
      collapseU: s.phase === PHASES.COLLAPSING
        ? Math.min(1, (now - s.collapseStartedAt) / COLLAPSE_DURATION_MS)
        : null,
    };
  }
}

/* ---------------------------------------------------------------------
   React-facing hook + overlay — the two seams useSetupExtras and
   renderExtraOverlays call into (themes/futuris.js).
--------------------------------------------------------------------- */

/* ---------------------------------------------------------------------
   DOM widgets for the holographic overlays and the summary menu —
   real interactive controls (checkboxes, a 3D drum-roller tumbler),
   unlike the sphere's own canvas-texture root labels. State they touch
   lives on t.singularity (the same plain bridge object the 3D side
   already uses — see the module header), not React state: a checkbox
   click mutates it directly and then calls the bump() function stashed
   on the bridge (see useSingularityPhase) to force the one re-render
   that shows the change, the same "plain bridge, force a React render
   when something needs to be seen" split the whole file already uses
   for phase/setPhase.
--------------------------------------------------------------------- */

const overlayTitleStyle = {
  margin: "0 0 14px",
  fontFamily: "'Chakra Petch', sans-serif",
  fontWeight: 700,
  fontSize: 17,
  letterSpacing: "0.12em",
  color: "#66d9ff",
  textShadow: "0 0 16px rgba(102,217,255,0.5)",
  textAlign: "center",
};
const sectionLabelStyle = {
  fontFamily: "'IBM Plex Mono', monospace",
  fontSize: 10.5,
  letterSpacing: "0.12em",
  color: "rgba(142,243,255,0.55)",
  textTransform: "uppercase",
  margin: "4px 0",
};
const chevronButtonStyle = {
  background: "transparent",
  border: "none",
  color: "rgba(142,243,255,0.7)",
  fontSize: 10,
  cursor: "pointer",
  padding: "2px 0",
  lineHeight: 1,
};

/* A small isometric-tile glyph built straight from a piece's footprint
   (PIECE_FOOTPRINTS) — so the MATTER menu shows what's actually being
   selected instead of naming it and hoping. Flat diamond tiles rather
   than extruded cubes deliberately: at the ~40px this renders at (nine
   of these on screen at once — four new pieces plus five roster
   wheels — leaves no room for a bigger one), a cube's side faces
   mostly just overlap their neighbors and blur the silhouette; a bare
   tile per occupied cell reads as the actual footprint shape at a
   glance, which is the one thing this icon needs to do. Same
   isometric placement math the real board's top-down camera angle
   already evokes, just drawn directly rather than rendered. */
const ISO_STEP_X = 13, ISO_STEP_Y = 8, ISO_TILE_W = 11, ISO_TILE_H = 6.5;
function isoTilePath(cx, cy) {
  const w = ISO_TILE_W, h = ISO_TILE_H;
  return `M ${cx},${cy - h} L ${cx + w},${cy} L ${cx},${cy + h} L ${cx - w},${cy} Z`;
}
function renderPieceIcon(footprintKey, size) {
  const cells = PIECE_FOOTPRINTS[footprintKey];
  if (!cells) return null;
  const h = createElement;
  const cols = cells.map((c) => c[0]);
  const rows = cells.map((c) => c[1]);
  const midCol = (Math.min(...cols) + Math.max(...cols)) / 2;
  const midRow = (Math.min(...rows) + Math.max(...rows)) / 2;
  const tiles = cells.map(([col, row], i) => {
    const cx = 50 + (col - midCol - (row - midRow)) * ISO_STEP_X;
    const cy = 32 + (col - midCol + (row - midRow)) * ISO_STEP_Y;
    return h("path", {
      key: i,
      d: isoTilePath(cx, cy),
      fill: "rgba(142,243,255,0.4)",
      stroke: "rgba(223,250,255,0.95)",
      strokeWidth: 1.5,
      strokeLinejoin: "round",
    });
  });
  return h(
    "svg",
    { width: size || 40, height: size || 40, viewBox: "0 0 100 64", style: { flexShrink: 0, display: "block" } },
    ...tiles
  );
}

/* A CSS-3D "drum roller" tumbler — a combination-lock-style wheel for
   an integer value, used for both TOPOLOGIES' board dimensions and
   MATTER's per-piece roster counts. Values clamp at min/max rather
   than wrapping — looping a board dimension or a piece count past its
   cap back around to the other end would read as a glitch, not a
   feature. Driven two ways, like a real date-picker wheel: a vertical
   drag (the actual "roll" feel the spec asks for) and +/- taps (what
   the e2e suite drives, since simulating an exact-value drag
   gesture reliably is much harder than clicking a button a known
   number of times). */
function DrumRoller({ id, label, value, min, max, onChange, compact, icon, inline, ariaLabel }) {
  const h = createElement;
  const dragRef = React.useRef(null);
  // inline: the small roller at the right of a MATTER row — no icon or
  // label of its own (the row has them), same drag and +/- behaviour.
  const ITEM_H = inline ? 26 : compact ? 28 : 36;
  const RADIUS = inline ? 40 : compact ? 44 : 58;
  const ANGLE_STEP = (2 * Math.asin(Math.min(1, ITEM_H / (2 * RADIUS))) * 180) / Math.PI;
  const clamp = (v) => Math.min(max, Math.max(min, v));

  function handlePointerDown(e) {
    e.stopPropagation();
    dragRef.current = { startY: e.clientY, startValue: value };
  }
  function handlePointerMove(e) {
    if (!dragRef.current) return;
    e.stopPropagation();
    const dy = e.clientY - dragRef.current.startY;
    const steps = Math.round(dy / ITEM_H);
    const next = clamp(dragRef.current.startValue + steps);
    if (next !== value) onChange(next);
  }
  function handlePointerUp(e) {
    e.stopPropagation();
    dragRef.current = null;
  }

  const items = [];
  for (let d = -2; d <= 2; d++) {
    const v = value + d;
    if (v < min || v > max) continue;
    items.push(
      h(
        "div",
        {
          key: v,
          style: {
            position: "absolute", left: 0, right: 0, top: "50%", height: ITEM_H,
            lineHeight: `${ITEM_H}px`, textAlign: "center",
            transform: `translateY(-50%) rotateX(${-d * ANGLE_STEP}deg) translateZ(${RADIUS}px)`,
            fontFamily: "'IBM Plex Mono', monospace",
            fontSize: d === 0 ? (inline ? 18 : compact ? 17 : 21) : inline ? 12 : 13,
            fontWeight: d === 0 ? 700 : 400,
            color: d === 0 ? "#dffaff" : "rgba(142,243,255,0.35)",
            backfaceVisibility: "hidden",
          },
        },
        String(v)
      )
    );
  }

  const chevron = inline ? { ...chevronButtonStyle, width: 48, height: 20, fontSize: 11, opacity: 1 } : chevronButtonStyle;
  return h(
    "div",
    { role: inline ? "group" : undefined, "aria-label": ariaLabel, style: { display: "flex", flexDirection: "column", alignItems: "center", gap: inline ? 0 : 2 } },
    !inline && icon && renderPieceIcon(icon, compact ? 38 : 46),
    !inline && label && h("span", { style: { ...sectionLabelStyle, margin: 0 } }, label),
    h(
      "button",
      { type: "button", "data-testid": `${id}-inc`, "aria-label": "One more", onClick: (e) => { e.stopPropagation(); onChange(clamp(value + 1)); }, style: { ...chevron, opacity: value >= max ? 0.25 : 1 } },
      "▲"
    ),
    h(
      "div",
      {
        "data-testid": `${id}-drum`,
        onPointerDown: handlePointerDown,
        onPointerMove: handlePointerMove,
        onPointerUp: handlePointerUp,
        onPointerCancel: handlePointerUp,
        style: {
          position: "relative", width: inline ? 48 : compact ? 58 : 74, height: ITEM_H * 1.5,
          perspective: 300, overflow: "hidden", touchAction: "none", cursor: "ns-resize",
          background: "rgba(102,217,255,0.06)",
          border: "1px solid rgba(102,217,255,0.28)",
          borderRadius: 4,
        },
      },
      h("div", { style: { position: "absolute", inset: 0, transformStyle: "preserve-3d" } }, ...items)
    ),
    h(
      "button",
      { type: "button", "data-testid": `${id}-dec`, "aria-label": "One fewer", onClick: (e) => { e.stopPropagation(); onChange(clamp(value - 1)); }, style: { ...chevron, opacity: value <= min ? 0.25 : 1 } },
      "▼"
    ),
    h(
      "span",
      {
        "data-testid": `${id}-value`,
        // Inline, the drum already shows the number; this stays for
        // screen readers (and the tests) without repeating it on screen.
        style: inline
          ? { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }
          : { fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, color: "rgba(142,243,255,0.5)" },
      },
      String(value)
    )
  );
}

function renderCheckboxRow(item, checked, onToggle, testId, onInfo = null) {
  const h = createElement;
  return h(
    "div",
    {
      key: item.key,
      "data-testid": testId,
      "data-checked": checked ? "true" : "false",
      onClick: () => onToggle(),
      style: { display: "flex", alignItems: "flex-start", gap: 12, padding: "9px 2px", cursor: "pointer" },
    },
    h("div", {
      style: {
        width: 24, height: 24, flexShrink: 0, marginTop: 2,
        border: `2px solid ${checked ? "#8ef3ff" : "rgba(142,243,255,0.5)"}`,
        background: checked ? "rgba(142,243,255,0.85)" : "transparent",
        borderRadius: 3,
      },
    }),
    item.icon && renderPieceIcon(item.icon, 40),
    h(
      "div",
      null,
      h(
        "div",
        { style: { fontFamily: "'Chakra Petch', sans-serif", fontWeight: 700, fontSize: 13.5, color: checked ? "#dffaff" : "rgba(207,216,220,0.9)", letterSpacing: "0.03em" } },
        item.label
      ),
      item.blurb &&
        h(
          "div",
          { style: { fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11, color: "rgba(207,216,220,0.58)", marginTop: 2, lineHeight: 1.4 } },
          item.blurb
        )
    ),
    // A small "i" at the row's end opens this rule's card (MOVES tab).
    onInfo &&
      h(
        "button",
        {
          type: "button",
          "data-testid": `${testId}-info`,
          "aria-label": say("How {name} works", { name: item.label }),
          onClick: (e) => { e.stopPropagation(); onInfo(); },
          style: {
            marginLeft: "auto", flexShrink: 0, width: 20, height: 20, marginTop: 3, padding: 0, borderRadius: "50%", cursor: "pointer",
            border: "1px solid rgba(142,243,255,0.3)", background: "transparent", color: "rgba(142,243,255,0.6)",
            fontFamily: "'IBM Plex Mono', monospace", fontSize: 10.5, lineHeight: "18px", fontStyle: "italic",
          },
        },
        "i"
      )
  );
}

/* The Black Hole Squares placement control, shown under its toggle in
   TOPOLOGY (with the board) once that law is on. By default the two holes are placed
   automatically (random but fair); this lets the player instead pick the
   cell on their own side of the board, its 180-degree mirror becoming the
   paired hole. Reads/writes t.singularity.selections.blackHole directly,
   the same live-bridge pattern the checkboxes use. */
/* Shared by Black Hole Squares and Missing Squares (both in TOPOLOGY):
   both place a manually-pickable, rotationally-mirrored pair of squares
   via an identical ghost-grid picker, differing only in text/testids and
   which selections field they read/write. `kind` picks one of these. */
const PAIRED_SQUARE_KINDS = {
  blackHole: {
    manualField: "blackHole",
    pickerFlag: "blackHolePicker",
    confirmFlag: "blackHolePickConfirm",
    title: "Place Singularity",
    pairedNoun: "singularity",
    cellPrefix: "bh-cell",
    placementTestid: "blackhole-placement",
    placeBtnTestid: "blackhole-place-btn",
    pickerTestid: "blackhole-picker",
    backdropTestid: "blackhole-picker-backdrop",
    cancelTestid: "blackhole-picker-cancel",
    confirmTestid: "blackhole-confirm",
  },
  missingSquare: {
    manualField: "missingSquare",
    pickerFlag: "missingSquaresPicker",
    confirmFlag: "missingSquaresPickConfirm",
    title: "Place Missing Square",
    pairedNoun: "missing square",
    cellPrefix: "missing-cell",
    placementTestid: "missing-placement",
    placeBtnTestid: "missing-place-btn",
    pickerTestid: "missing-picker",
    backdropTestid: "missing-picker-backdrop",
    cancelTestid: "missing-picker-cancel",
    confirmTestid: "missing-confirm",
  },
};

/* Generic accessors over the two features' selections shapes: Black
   Holes hold a { manual, random } spot and, with two sets, a `second`;
   Missing Squares a list of { row, col, random } spots (up to `count`).
   Each spot is the player's-side half of a pair; the 180-degree mirror is
   its partner. */
function otherPairedKind(kind) {
  return kind === "blackHole" ? "missingSquare" : "blackHole";
}
function pairedFeatureOn(sel, kind) {
  return kind === "blackHole" ? !!sel.laws.blackHoleSquares : !!sel.topologies.missingSquares;
}
function pairedCount(sel, kind) {
  return kind === "blackHole" ? (sel.blackHole.sets === 2 ? 2 : 1) : sel.missingSquare.count;
}
function pairedSpots(sel, kind) {
  if (kind === "blackHole") {
    const b = sel.blackHole;
    const out = b.manual ? [{ row: b.manual.row, col: b.manual.col, random: !!b.random }] : [];
    if (b.sets === 2 && b.second) out.push({ row: b.second.row, col: b.second.col, random: !!b.second.random });
    return out;
  }
  return sel.missingSquare.spots;
}
function setPairedSpots(sel, kind, spots) {
  if (kind === "blackHole") {
    const [p, q] = spots;
    const sets = sel.blackHole.sets === 2 ? 2 : 1;
    sel.blackHole = {
      ...(p ? { manual: { row: p.row, col: p.col }, random: !!p.random } : { manual: null, random: true }),
      sets,
      second: sets === 2 && q ? { row: q.row, col: q.col, random: !!q.random } : null,
      anyExit: !!sel.blackHole.anyExit,
    };
  } else {
    sel.missingSquare = { ...sel.missingSquare, spots: spots.map((p) => ({ row: p.row, col: p.col, random: !!p.random })) };
  }
}
// Every square (spots + mirrors) a list of spots covers on this board.
function spotCells(spots, rows, cols) {
  const out = [];
  spots.forEach((p) => {
    if (p.row < rows && p.col < cols) out.push({ row: p.row, col: p.col }, mirrorCell(p.row, p.col, rows, cols));
  });
  return out;
}
// Every square a feature currently covers — [] when it's off.
function pairedCells(sel, kind) {
  if (!pairedFeatureOn(sel, kind)) return [];
  const { rows, cols } = sel.topologies;
  return spotCells(pairedSpots(sel, kind), rows, cols);
}
// Rows a feature's spot may sit in: the player's side (the bottom
// floor(rows/2) rows — the mirror lands on top), and for Black Holes
// never either side's back two rows.
function pairedRowAllowed(kind, r, rows) {
  return r >= rows - Math.floor(rows / 2) && r < rows && (kind !== "blackHole" || blackHoleRowAllowed(r, rows));
}

/* "Random" is a real, concrete spot rolled NOW (and stored with
   random:true), not a deferral to Begin Game — so the other feature's
   picker, the summary and a saved configuration all see it. Rolled on the
   player's side (the mirror pairs on the far side), off the standard
   opening pieces for the chosen board size, off the other feature's
   squares, and — for Black Holes — out of both back two rows. Missing
   Squares also never wall off part of the board (missingSquaresKeepPath).
   A customized/randomized MATTER opening is placed around them at Begin
   Game; if a piece still ends up on one there, Begin falls back to a
   fresh roll.

   fillPairedSpots keeps every still-valid spot (hand-picked first, then
   random ones unless `rerollRandom`), trims to the feature's count —
   random spots go first — and fills any shortfall at random, each kept
   spot in its place in the list (a black hole's set keeps its colour). */
function fillPairedSpots(s, kind, rerollRandom) {
  const sel = s.selections;
  const { rows, cols } = sel.topologies;
  const count = pairedCount(sel, kind);
  const pieces = initialPiecesFor(rows, cols);
  const avoid = pairedCells(sel, otherPairedKind(kind));
  const current = pairedSpots(sel, kind);
  const kept = [];
  const fits = (p) => {
    if (!pairedRowAllowed(kind, p.row, rows) || p.col >= cols) return false;
    const m = mirrorCell(p.row, p.col, rows, cols);
    if (cellOccupied(pieces, p.row, p.col) || cellOccupied(pieces, m.row, m.col)) return false;
    if (cellReserved(avoid, p.row, p.col) || cellReserved(avoid, m.row, m.col)) return false;
    if (kept.some((q) => q.row === p.row && q.col === p.col)) return false;
    // (Two sets: a square clear of the other set's holes all round.)
    if (kind === "blackHole") return !spotCells(kept, rows, cols).some((q) => holesTouch(q, p) || holesTouch(q, m));
    return missingSquaresKeepPath(spotCells([...kept, p], rows, cols), rows, cols);
  };
  const slots = new Array(count).fill(null), extra = [];
  const take = (p, i, random) => {
    const spot = { row: p.row, col: p.col, random };
    kept.push(spot);
    if (i < count && !slots[i]) slots[i] = spot; else extra.push(spot);
  };
  current.forEach((p, i) => { if (!p.random && kept.length < count && fits(p)) take(p, i, false); });
  if (!rerollRandom) current.forEach((p, i) => { if (p.random && kept.length < count && fits(p)) take(p, i, true); });
  const playerSideStart = rows - Math.floor(rows / 2);
  for (let tries = 0; kept.length < count && tries < 40; tries++) {
    const pair = kind === "blackHole"
      ? pickBlackHoleSquares(pieces, rows, cols, avoid, 200, spotCells(kept, rows, cols))
      : pickMissingSquares(pieces, rows, cols, avoid, 200, spotCells(kept, rows, cols));
    if (!pair.length) break;
    const mine = pair.find((q) => q.row >= playerSideStart);
    if (mine) take(mine, count, true);
  }
  setPairedSpots(sel, kind, slots.map((p) => p || extra.shift() || null).filter(Boolean));
  return kept.length === count;
}
/* The Random button: re-rolls just the random spots, keeping hand-picked
   ones — or, when every spot is hand-picked, re-rolls them all. */
function randomizePairedSpots(s, kind) {
  const spots = pairedSpots(s.selections, kind);
  const allHand = spots.length >= pairedCount(s.selections, kind) && spots.every((p) => !p.random);
  if (allHand) setPairedSpots(s.selections, kind, []);
  return fillPairedSpots(s, kind, true);
}
// Black Hole Squares on or off (TOPOLOGY, with the board): on with no
// spot yet rolls a real one now.
function toggleBlackHoleSquares(s) {
  const sel = s.selections;
  sel.laws.blackHoleSquares = !sel.laws.blackHoleSquares;
  if (sel.laws.blackHoleSquares && !sel.blackHole.manual) fillPairedSpots(s, "blackHole", false);
}
// When the board size changes, spots that were rolled at random re-roll
// for the new size; hand-picked spots stay while they still fit.
function rerollRandomPairedSquares(s) {
  if (s.selections.topologies.missingSquares) fillPairedSpots(s, "missingSquare", true);
  if (s.selections.laws.blackHoleSquares) fillPairedSpots(s, "blackHole", true);
}

// Opens a rules card in the chassis's INFO overlay (chassis/RulesCards.jsx
// listens for this event; the name must match its OPEN_RULES_EVENT).
function openRulesCard(tab, focus = null) {
  window.dispatchEvent(new CustomEvent("el-cabeza:open-rules", { detail: { tab, focus } }));
}

// Pieces that can ever stand balanced on one cube (so can Cantilever
// Pivot): checked against every orientation in engine/shapes.js.
const PIVOT_CAPABLE_ROSTER = ["codo", "hombro", "cruce", "bota", "rayo", "zeta", "zurdo", "diestro"];

// A law that's on but can't do anything with the other settings, and
// why: shown under the law's own row.
function lawWarning(key, sel) {
  const laws = sel.laws || {};
  if (!laws[key]) return null;
  if (key === "cantileverPivot") {
    const roster = (sel.matter && sel.matter.roster) || {};
    if (!PIVOT_CAPABLE_ROSTER.some((k) => roster[k] > 0))
      return { testid: "law-warning-cantileverPivot", text: "Only a Codo, Hombro, Cruce, Bota, Rayo, Zeta, Zurdo or Diestro can pivot. Add one in MATTER." };
  }
  if (key === "shoving") {
    if (shovesOnRolls(sel)) {
      // Every Opa move costs 2 and a shove 1 more, so an Opa's shove is 3.
      const opas = (sel.matter && sel.matter.roster && sel.matter.roster.opa) || 0;
      if (opas > 0 && !laws.threeActions)
        return { testid: "shove-opa-needs-three", text: "An Opa's shove costs 3 actions, so Opas can only shove with 3 Actions Per Turn." };
      return null;
    }
    // Slides only: nothing shoves without Slide. (Nothing said of a shoving
    // slide's 3 actions: the user had that callout taken out everywhere,
    // rules-selections.js lawWarnings.)
    if (!laws.slide) return { testid: "shove-needs-slide", text: "SLIDES ONLY requires Orthogonal Slide. Turn it on, or choose SLIDES AND ROLLS." };
  }
  return null;
}

/* The Shoving law's settings, directly under its checkbox (like Black
   Hole placement under its own): which moves shove and which pieces a
   shove may push, and whether pieces behind block or are pushed too, each
   a two-way segmented control, and a note on what a shove costs. */
function renderShoveSettingsRow(t) {
  const s = t.singularity;
  const h = createElement;
  const sel = s.selections;
  if (!sel.shove || sel.shove.own === undefined || sel.shove.chain === undefined) sel.shove = shoveOf(sel.shove);
  const mono = { fontFamily: "'IBM Plex Mono', monospace" };
  return h(
    "div",
    {
      key: "shove-settings",
      "data-testid": "shove-settings",
      style: { margin: "0 0 6px 36px", padding: "9px 11px", border: "1px solid rgba(102,217,255,0.22)", borderRadius: 4, background: "rgba(102,217,255,0.05)", display: "flex", flexDirection: "column", gap: 8 },
    },
    ...SHOVE_SETTINGS.map((setting) =>
      h(
        "div",
        { key: setting.key, style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" } },
        h("div", { style: { ...mono, fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", color: "rgba(207,216,220,0.68)", minWidth: 96 } }, setting.name),
        h(
          "div",
          { role: "group", "aria-label": setting.name, style: { display: "flex", border: "1px solid rgba(102,217,255,0.35)", borderRadius: 4, overflow: "hidden" } },
          ...setting.options.map((opt, i) => {
            const on = shoveOf(sel.shove)[setting.key] === opt.value;
            return h(
              "button",
              {
                key: String(opt.value),
                type: "button",
                "data-testid": `shove-${setting.key}-${opt.value ? "on" : "off"}`,
                "aria-pressed": on ? "true" : "false",
                onClick: () => {
                  sel.shove = { ...sel.shove, [setting.key]: opt.value };
                  // "Slides only" needs Slide: it brings it (user).
                  if (setting.key === "onRolls" && opt.value === false) sel.laws.slide = true;
                  if (s.audio && s.audio.playSelect) s.audio.playSelect();
                  s.labelsDirty = true; s.bump();
                },
                style: {
                  ...mono, fontSize: 10, letterSpacing: "0.05em", textTransform: "uppercase",
                  padding: "6px 10px", cursor: "pointer", border: "none",
                  borderLeft: i ? "1px solid rgba(102,217,255,0.25)" : "none",
                  background: on ? "rgba(102,217,255,0.22)" : "transparent",
                  color: on ? "#dffaff" : "rgba(207,216,220,0.7)",
                },
              },
              opt.name
            );
          })
        )
      )
    ),
    h(
      "div",
      { "data-testid": "shove-now", style: { fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11.5, color: "#dffaff", lineHeight: 1.45 } },
      shoveNow(sel)
    ),
    h(
      "div",
      { style: { fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11, color: "rgba(207,216,220,0.68)", lineHeight: 1.45 } },
      "A shove adds 1 action: a shoving roll costs 2, a shoving slide 3, and an Opa shove 3 (its move already costs 2). Anything costing 3 needs 3 Actions Per Turn."
    )
  );
}
// Cantilever Pivot's own setting, the board's edge: its three choices, as
// Shoving's settings are laid out, the chosen one's words under them.
function renderPivotEdgeRow(t) {
  const s = t.singularity;
  const h = createElement;
  const sel = s.selections;
  const mono = { fontFamily: "'IBM Plex Mono', monospace" };
  const now = pivotEdgeOf(sel);
  return h(
    "div",
    {
      key: "pivot-edge",
      "data-testid": "law-pivot-edge",
      style: { margin: "0 0 6px 36px", padding: "9px 11px", border: "1px solid rgba(102,217,255,0.22)", borderRadius: 4, background: "rgba(102,217,255,0.05)", display: "flex", flexDirection: "column", gap: 8 },
    },
    h(
      "div",
      { style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" } },
      h("div", { style: { ...mono, fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", color: "rgba(207,216,220,0.68)", minWidth: 96 } }, PIVOT_EDGE.name),
      h(
        "div",
        { role: "group", "aria-label": PIVOT_EDGE.name, style: { display: "flex", flexWrap: "wrap", border: "1px solid rgba(102,217,255,0.35)", borderRadius: 4, overflow: "hidden" } },
        ...PIVOT_EDGE.choices.map((c, i) => {
          const on = now === c.key;
          return h(
            "button",
            {
              key: c.key,
              type: "button",
              "data-testid": `law-pivot-edge-${c.key}`,
              "aria-pressed": on ? "true" : "false",
              onClick: () => {
                setPivotEdge(sel, c.key);
                if (s.audio && s.audio.playSelect) s.audio.playSelect();
                s.labelsDirty = true; s.bump();
              },
              style: {
                ...mono, fontSize: 10, letterSpacing: "0.05em", textTransform: "uppercase",
                padding: "6px 10px", cursor: "pointer", border: "none",
                borderLeft: i ? "1px solid rgba(102,217,255,0.25)" : "none",
                background: on ? "rgba(102,217,255,0.22)" : "transparent",
                color: on ? "#dffaff" : "rgba(207,216,220,0.7)",
              },
            },
            c.name
          );
        })
      )
    ),
    h(
      "div",
      { "data-testid": "law-pivot-edge-now", style: { fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11.5, color: "#dffaff", lineHeight: 1.45 } },
      pivotEdgeChoice(sel).text
    )
  );
}
// The pivot pieces shown: the warning, then MATTER with the three lit.
function showPivotPieces(s) {
  if (s.pivotGuideCancel) s.pivotGuideCancel();
  s.pivotGuideCancel = guideToPivots({
    warnSel: '[data-testid="law-warning-cantileverPivot"]',
    rowSel: (k) => `[data-testid="matter-row-${k}"]`,
    goTo: () => {
      // (Not if it's been put right meanwhile, or the menu's gone.)
      if (s.sphereMenuStage !== "overlay" || s.activeCategory !== "laws" || !lawWarning("cantileverPivot", s.selections)) return;
      s.activeCategory = "matter";
      s.labelsDirty = true;
      s.bump();
    },
  });
}

function renderLawWarning(w) {
  return createElement(
    "div",
    {
      key: w.testid,
      role: "status",
      "data-testid": w.testid,
      ...(w.onTap ? { onClick: w.onTap, title: "Show me" } : {}),
      style: { cursor: w.onTap ? "pointer" : "default", margin: "0 0 8px 36px", fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11, lineHeight: 1.45, color: "rgba(255,214,150,0.85)", borderLeft: "2px solid rgba(255,196,110,0.55)", paddingLeft: 8 },
    },
    w.text
  );
}

function renderPairedSquarePlacementRow(t, kind) {
  const k = PAIRED_SQUARE_KINDS[kind];
  const s = t.singularity;
  const h = createElement;
  const sel = s.selections;
  const spots = pairedSpots(sel, kind);
  const count = pairedCount(sel, kind);
  // (Black holes with two sets pick as Missing Squares do: a draft, Done.)
  const multi = kind === "missingSquare" || count > 1;
  const openPicker = () => {
    s[k.pickerFlag] = true;
    s[k.confirmFlag] = null;
    s[`${k.pickerFlag}Pulse`] = 0; // no leftover caption pulse on reopen
    s[`${k.pickerFlag}WallPulse`] = 0;
    // The multi-spot picker edits a draft, committed on Done. The single
    // (Black Hole) picker commits as it goes, so Cancel puts back the spot
    // it opened with.
    if (multi) s.missingSquaresDraft = spots.map((p) => ({ ...p }));
    else s[`${k.pickerFlag}Orig`] = spots.map((p) => ({ ...p }));
    // (Two sets: taps move the first set's hole till another's picked.)
    if (kind === "blackHole") s.blackHoleAim = 1;
    if (s.audio && s.audio.playSingularityOpen) s.audio.playSingularityOpen();
    s.bump();
  };
  const btn = (extra) => ({
    fontFamily: "'IBM Plex Mono', monospace", fontSize: 10.5, letterSpacing: "0.06em", textTransform: "uppercase",
    padding: "7px 12px", borderRadius: 4, cursor: "pointer",
    border: "1px solid rgba(102,217,255,0.4)", background: "rgba(102,217,255,0.1)", color: "#dffaff",
    ...extra,
  });
  const where = (p) => say(multi && p.random ? "row {row}, column {col} (random)" : "row {row}, column {col}", { row: p.row + 1, col: p.col + 1 });
  let text;
  if (!spots.length) {
    text = "No free spot could be found — press Select to pick one on your side of the board, or to try Random there.";
  } else if (!multi) {
    text = say(spots[0].random ? "Placed at random on your side at {where}. Its mirror on the far side is the paired {noun}." : "Placed on your side at {where}. Its mirror on the far side is the paired {noun}.", { where: where(spots[0]), noun: k.pairedNoun });
  } else {
    text = say("Placed on your side at {where}. Each one's mirror on the far side is its pair.", { where: spots.map(where).join(" · ") });
    if (spots.length < count) text += " " + say(kind === "blackHole" ? "Only {n} of {total} found room." : "Only {n} of {total} fit without walling off part of the board.", { n: spots.length, total: count });
  }
  // One set of black holes or two (user: "add the option to increase the
  // number of black hole sets to 2").
  const setsDrum = kind === "blackHole"
    ? h(
        "div",
        { style: { display: "flex", alignItems: "center", gap: 14, marginBottom: 8 } },
        h(DrumRoller, {
          id: "blackhole-sets", label: "Sets", value: count, min: 1, max: 2, compact: true,
          onChange: (v) => {
            // (Hand-placed spots are kept first.)
            const keep = [...pairedSpots(sel, kind)].sort((a, b) => Number(a.random) - Number(b.random));
            sel.blackHole = { ...sel.blackHole, sets: v };
            setPairedSpots(sel, kind, keep);
            fillPairedSpots(s, "blackHole", false);
            s.labelsDirty = true; s.bump();
          },
        }),
        h(
          "div",
          { style: { fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11, color: "rgba(207,216,220,0.8)", lineHeight: 1.45 } },
          count === 2 ? "Two on your side, mirrored on the far side: four singularities in all." : "One on your side, mirrored on the far side."
        )
      )
    : null;
  const countDrum = kind === "missingSquare"
    ? h(
        "div",
        { style: { display: "flex", alignItems: "center", gap: 14, marginBottom: 8 } },
        h(DrumRoller, {
          id: "missing-count", label: "Pairs", value: count, min: 1, max: MAX_MISSING_PAIRS, compact: true,
          onChange: (v) => {
            sel.missingSquare = { ...sel.missingSquare, count: v };
            fillPairedSpots(s, "missingSquare", false);
            s.labelsDirty = true; s.bump();
          },
        }),
        h(
          "div",
          { style: { fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11, color: "rgba(207,216,220,0.8)", lineHeight: 1.45 } },
          say("{n} on your side, mirrored on the far side — {total} missing squares in all.", { n: count, total: count * 2 })
        )
      )
    : null;
  return h(
    "div",
    {
      key: k.placementTestid,
      "data-testid": k.placementTestid,
      style: { margin: "0 0 6px 36px", padding: "9px 11px", border: "1px solid rgba(102,217,255,0.22)", borderRadius: 4, background: "rgba(102,217,255,0.05)" },
    },
    countDrum,
    setsDrum,
    // How they work, as they're set (user: "an explanation on the setup
    // page for the two black holes, how they work").
    kind === "blackHole"
      ? h(
          "div",
          { "data-testid": "blackhole-explain", style: { fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11.5, color: "#dffaff", marginBottom: 8, lineHeight: 1.5, maxWidth: "62ch" } },
          count === 2 ? (sel.blackHole.anyExit ? HOLE_SETS_TEXT.any : HOLE_SETS_TEXT[2]) : HOLE_SETS_TEXT[1]
        )
      : null,
    // Two sets: out of any of the other three holes (user: "a toggle
    // switch that allows them to exit from any of the three other black
    // holes on the board").
    kind === "blackHole" && count === 2
      ? renderCheckboxRow(
          { key: "holeAnyExit", label: "Exit From Any Other Singularity", blurb: h(React.Fragment, null, HOLE_ANY_EXIT.off, h("br"), HOLE_ANY_EXIT.on) },
          !!sel.blackHole.anyExit,
          () => { sel.blackHole = { ...sel.blackHole, anyExit: !sel.blackHole.anyExit }; if (s.audio && s.audio.playSelect) s.audio.playSelect(); s.labelsDirty = true; s.bump(); },
          "blackhole-any-exit"
        )
      : null,
    h(
      "div",
      { "data-testid": `${k.placementTestid}-text`, style: { fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11, color: "rgba(207,216,220,0.8)", marginBottom: 7, lineHeight: 1.45 } },
      text
    ),
    h(
      "div",
      { style: { display: "flex", gap: 8, flexWrap: "wrap" } },
      h("button", { type: "button", "data-testid": k.placeBtnTestid, onClick: openPicker, style: btn() }, "Select")
    )
  );
}

/* The ghost-grid picker: a board-sized grid where the player taps a cell
   on their own side (the near/bottom half) to place their half of a
   rotationally-mirrored pair (a Black Hole or a Missing Square — see
   `kind`/PAIRED_SQUARE_KINDS). The 180-degree mirror on the far side is
   the paired square and lights up with the pick. Choosing plays a select
   cue, flashes the chosen pair with a "SELECTED" confirmation, then
   closes back to the category overlay. Sized to the ACTUAL board
   (getBoardDimensions), since TOPOLOGIES' size is not applied to real
   play. The center row of an odd board self-mirrors, so it's excluded
   from the selectable side.

   Missing Squares take up to `count` spots, so their picker is
   multi-select over a draft (s.missingSquaresDraft): tap to add or
   remove a spot, tap a random one to keep it, then Done — any spots
   left open are filled at random. A square that would wall off part of
   the board (missingSquaresKeepPath) can't be picked. */
function renderPairedSquarePicker(t, kind) {
  const k = PAIRED_SQUARE_KINDS[kind];
  const s = t.singularity;
  if (!s || !s[k.pickerFlag]) return null;
  const h = createElement;
  // The TOPOLOGIES-chosen size, not the live engine size: the resize is
  // only applied at Begin Game, so during setup the grid must reflect the
  // board the game WILL play on (which finalizeSingularityBegin then makes
  // real, and buildBlackHolePlacement/buildMissingSquaresPlacement read
  // back as getBoardDimensions).
  const sel = s.selections;
  const { rows, cols } = sel.topologies;
  const count = pairedCount(sel, kind);
  // (Black holes with two sets: picked over a draft, as Missing Squares,
  // a tap moving the hole of the set the buttons over the board are on.)
  const multi = kind === "missingSquare" || count > 1;
  const holeSets = kind === "blackHole" && count === 2;
  const aim = holeSets && s.blackHoleAim === 2 ? 2 : 1;
  const confirm = s[k.confirmFlag] || null;
  // The spots shown as chosen. Black Holes: a live confirm (a just-made
  // pick mid-flash), else the stored spot (reopened to change it) so the
  // player sees where it sits. Missing Squares: the working draft.
  let shown;
  if (multi) {
    shown = s.missingSquaresDraft || [];
  } else {
    const hl = confirm || pairedSpots(sel, kind)[0] || null;
    shown = hl ? [{ row: hl.row, col: hl.col, random: false }] : [];
  }
  const shownAt = (r, c) => shown.find((p) => p.row === r && p.col === c) || null;
  const mirrorOfShownAt = (r, c) => shown.find((p) => {
    const m = mirrorCell(p.row, p.col, rows, cols);
    return m.row === r && m.col === c;
  }) || null;
  const handCount = shown.filter((p) => !p.random).length;
  // Black Holes may never go in either side's back two rows (engine's
  // blackHoleRowAllowed), so those rows aren't pickable on your side —
  // and their mirrors are the far side's back rows, excluded with them.
  const backRowsBanned = kind === "blackHole";
  const selectableRow = (r) => pairedRowAllowed(kind, r, rows);

  // The OTHER paired feature's squares (spots and mirrors), if it's on —
  // shown in their in-game look and not pickable, so a Black Hole can't
  // be placed onto a Missing Square or vice versa.
  const otherKind = otherPairedKind(kind);
  const otherOn = pairedFeatureOn(sel, otherKind);
  const otherCells = pairedCells(sel, otherKind);
  const isOther = (r, c) => otherCells.some((o) => o.row === r && o.col === c);
  // In-game look underneath, with a red wash + red outline on top so the
  // cell reads as "this is that feature" AND "not allowed here."
  const redWash = "linear-gradient(rgba(255,70,70,0.3), rgba(255,70,70,0.3))";
  const otherStyle = {
    background: otherKind === "missingSquare"
      ? `${redWash}, rgba(215,236,245,0.85)`
      : `${redWash}, radial-gradient(circle, #07080b 45%, #aeb6c2 58%, #07080b 70%)`,
    border: "2px solid #ff5a5a",
    boxShadow: "0 0 9px rgba(255,90,90,0.75)",
  };
  // A tap on a blocked cell pulses the red caption below the grid (the
  // caption's key changes, restarting its CSS animation).
  const pulseKey = `${k.pickerFlag}Pulse`;
  const pulseBlocked = () => { s[pulseKey] = (s[pulseKey] || 0) + 1; s.bump(); };
  const wallPulseKey = `${k.pickerFlag}WallPulse`;
  const pulseWall = () => { s[wallPulseKey] = (s[wallPulseKey] || 0) + 1; if (s.audio && s.audio.playBlocked) s.audio.playBlocked(); s.bump(); };
  const fullPulseKey = `${k.pickerFlag}FullPulse`;
  const pulseFull = () => { s[fullPulseKey] = (s[fullPulseKey] || 0) + 1; s.bump(); };

  // Multi-select: the draft after adding a hand-picked spot at (r,c) — a
  // random spot gives way when the draft is already at the count — or
  // null when every spot is already hand-picked. Two sets of black holes:
  // the hole of the set aimed at moves there.
  const draftWith = (r, c) => {
    if (holeSets) {
      const d = shown.slice(), spot = { row: r, col: c, random: false };
      if (aim - 1 < d.length) d[aim - 1] = spot; else d.push(spot);
      return d;
    }
    const d = shown.slice();
    if (d.length >= count) {
      let i = -1;
      d.forEach((p, j) => { if (p.random) i = j; });
      if (i < 0) return null;
      d.splice(i, 1);
    }
    d.push({ row: r, col: c, random: false });
    return d;
  };
  const wallsOff = (r, c) => {
    if (!multi) return false;
    const d = draftWith(r, c);
    if (!d) return false;
    // Black holes: two sets' holes may not touch.
    if (kind === "blackHole") {
      const sets = d.map((p) => spotCells([p], rows, cols));
      return sets.some((a, i) => sets.some((b, j) => j > i && a.some((x) => b.some((y) => holesTouch(x, y)))));
    }
    return !missingSquaresKeepPath(spotCells(d, rows, cols), rows, cols);
  };

  const origKey = `${k.pickerFlag}Orig`;
  const close = () => {
    // Cancel: the single picker's Random commits as it goes, so put back
    // the spot it opened with (the multi picker only ever edits a draft).
    if (!multi && s[origKey]) { setPairedSpots(sel, kind, s[origKey]); s.labelsDirty = true; }
    s[origKey] = null;
    s[k.pickerFlag] = false; s[k.confirmFlag] = null; s.missingSquaresDraft = null; s.bump();
  };
  const finish = () => {
    if (!s[k.confirmFlag]) s[k.confirmFlag] = true;
    if (s.audio && s.audio.playSelect) s.audio.playSelect();
    s.bump();
    setTimeout(() => {
      s[k.pickerFlag] = false;
      s[k.confirmFlag] = null;
      s.missingSquaresDraft = null;
      s[origKey] = null;
      s.labelsDirty = true;
      s.bump();
    }, 780);
  };
  const pick = (r, c) => {
    if (confirm) return; // a pick is already confirming and about to close
    if (holeSets && shownAt(r, c)) {
      // (A hole: its set is the one taps move now.)
      s.blackHoleAim = shown.indexOf(shownAt(r, c)) + 1;
      s.bump();
      return;
    }
    if (multi) {
      const at = shownAt(r, c);
      if (at && !at.random) {
        s.missingSquaresDraft = shown.filter((p) => p !== at); // tap again to remove
      } else if (at) {
        s.missingSquaresDraft = shown.map((p) => (p === at ? { ...p, random: false } : p)); // keep a random one
      } else {
        const d = draftWith(r, c);
        if (!d) { pulseFull(); return; }
        s.missingSquaresDraft = d;
      }
      if (s.audio && s.audio.playSelect) s.audio.playSelect();
      s.bump();
      return;
    }
    // Black Holes: the tapped square is marked, its partner with it, and
    // the picker stays open for Done (user: "press the square, see the one
    // you've pressed, and then click done to confirm"). A tap on the
    // marked square leaves it (a random one becomes yours); one elsewhere
    // moves them. It commits as it goes, as Random does: Cancel puts back
    // the spot it opened with.
    const cur = pairedSpots(sel, kind)[0];
    if (cur && cur.row === r && cur.col === c && !cur.random) return;
    setPairedSpots(sel, kind, [{ row: r, col: c, random: false }]);
    s.labelsDirty = true;
    if (s.audio && s.audio.playSelect) s.audio.playSelect();
    s.bump();
  };
  // Done (multi-select): commit the draft, then fill any open spots at
  // random; the flash shows the final layout, random fills included.
  const done = () => {
    if (confirm) return;
    if (!multi) {
      // Keep the spot shown (tapped, or one Random just rolled); none at
      // all, one is rolled.
      if (!pairedSpots(sel, kind)[0]) fillPairedSpots(s, kind, false);
      const spot = pairedSpots(sel, kind)[0];
      if (!spot) { close(); return; }
      s[k.confirmFlag] = { row: spot.row, col: spot.col };
      finish();
      return;
    }
    setPairedSpots(sel, kind, shown);
    fillPairedSpots(s, kind, false);
    s.missingSquaresDraft = pairedSpots(sel, kind).map((p) => ({ ...p }));
    finish();
  };
  // Random, right here on the grid so the roll is visible: re-rolls the
  // random spots and keeps hand-picked ones — or re-rolls them all when
  // every spot is hand-picked (randomizePairedSpots). The multi picker
  // rolls into its draft (committed on Done, dropped on Cancel); the
  // single picker's spot changes straight away (Cancel puts it back).
  const randomize = () => {
    if (confirm) return;
    if (multi) {
      const committed = pairedSpots(sel, kind).map((p) => ({ ...p }));
      setPairedSpots(sel, kind, shown);
      randomizePairedSpots(s, kind);
      s.missingSquaresDraft = pairedSpots(sel, kind).map((p) => ({ ...p }));
      setPairedSpots(sel, kind, committed);
    } else {
      randomizePairedSpots(s, kind);
      s.labelsDirty = true;
    }
    if (s.audio && s.audio.playSelect) s.audio.playSelect();
    s.bump();
  };

  // A black hole's square (user: they were "kind of hard to see" as a dark
  // square): a black disc in a glowing ring, a hole and its partner in its
  // set's colour (amber, then blue), as the other setup menus mark them.
  const HOLE_RING = ["#FFB23F", "#5CC8FF"], HOLE_GLOW = ["rgba(255,178,63,0.85)", "rgba(92,200,255,0.85)"];
  const holeDisc = (ring) => `radial-gradient(circle closest-side, #000 0 50%, #0B0B0E 57%, ${ring} 64% 80%, rgba(0,0,0,0.85) 88%, transparent 100%)`;
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const other = isOther(r, c);
      const selectable = selectableRow(r) && !other;
      const chosen = shownAt(r, c);
      const mirrorOf = mirrorOfShownAt(r, c);
      const walled = selectable && !chosen && wallsOff(r, c);
      const isRandom = !!((chosen || mirrorOf) && (chosen || mirrorOf).random);
      const holeSet = kind === "blackHole" && (chosen || mirrorOf) ? Math.min(1, Math.max(0, shown.indexOf(chosen || mirrorOf))) : -1;
      let onClick;
      if (!confirm) onClick = walled ? pulseWall : selectable ? () => pick(r, c) : other ? pulseBlocked : undefined;
      cells.push(h("div", {
        key: `${r}-${c}`,
        "data-testid": `${k.cellPrefix}-${r}-${c}`,
        "data-selectable": selectable && !walled ? "true" : "false",
        "data-occupied-by": other ? otherKind : undefined,
        "data-chosen": chosen ? (chosen.random ? "random" : "hand") : undefined,
        "data-hole-set": holeSet >= 0 ? holeSet + 1 : undefined,
        "data-hole-live": holeSets && holeSet >= 0 && holeSet + 1 === aim ? "true" : undefined,
        "data-wall-blocked": walled ? "true" : undefined,
        onClick,
        style: other ? {
          aspectRatio: "1 / 1",
          borderRadius: 2,
          boxSizing: "border-box",
          cursor: "not-allowed",
          ...otherStyle,
        } : holeSet >= 0 ? {
          aspectRatio: "1 / 1",
          borderRadius: 2,
          boxSizing: "border-box",
          // (Whether it was placed at random isn't drawn: a dashed edge
          // said so, and was more puzzle than help, user. Two sets: the
          // pair a tap doesn't move dimmed.)
          border: "1px solid rgba(102,217,255,0.4)",
          background: `${holeDisc(HOLE_RING[holeSet])}, rgba(102,217,255,0.08)`,
          boxShadow: `0 0 10px ${HOLE_GLOW[holeSet]}`,
          opacity: holeSets && holeSet + 1 !== aim ? 0.45 : 1,
          // (The pair a tap places pulses, user: "it's not clear which one
          // you're selecting at any given time".)
          ...(holeSets && holeSet + 1 === aim ? { animation: "ecHoleLive 1.3s ease-in-out infinite", "--ring": HOLE_RING[holeSet] } : {}),
          cursor: confirm ? "default" : selectable ? "pointer" : "default",
        } : {
          aspectRatio: "1 / 1",
          borderRadius: 2,
          boxSizing: "border-box",
          // A randomly-placed spot (Missing Squares) shows dashed, so it
          // reads as "placed for you — tap to keep it."
          border: walled
            ? "1px dashed rgba(255,90,90,0.75)"
            : (chosen || mirrorOf) && isRandom
              ? "1px dashed rgba(174,182,194,0.8)"
              : `1px solid ${selectable ? "rgba(102,217,255,0.4)" : "rgba(120,140,170,0.16)"}`,
          background: chosen
            ? (isRandom ? "rgba(7,8,11,0.62)" : "#07080b")
            : mirrorOf
              ? (isRandom ? "rgba(174,182,194,0.3)" : "rgba(174,182,194,0.55)")
              : walled ? "rgba(255,70,70,0.1)"
                : selectable ? "rgba(102,217,255,0.08)" : "rgba(40,50,66,0.28)",
          boxShadow: chosen
            ? (isRandom ? "inset 0 0 6px rgba(0,0,0,0.9)" : "0 0 12px rgba(174,182,194,0.85), inset 0 0 7px rgba(0,0,0,0.95)")
            : mirrorOf && !isRandom ? "0 0 9px rgba(174,182,194,0.55)" : "none",
          cursor: confirm ? "default" : walled ? "not-allowed" : selectable ? "pointer" : "default",
        },
      }));
    }
  }

  const label = (text, color) => h(
    "div",
    { style: { fontFamily: "'IBM Plex Mono', monospace", fontSize: 9.5, letterSpacing: "0.14em", textTransform: "uppercase", color, textAlign: "center" } },
    text
  );

  return h(
    "div",
    {
      "data-testid": k.backdropTestid,
      onPointerDown: (e) => { e.stopPropagation(); if (!confirm) close(); },
      style: { position: "fixed", inset: 0, zIndex: 2300, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(2,5,10,0.55)" },
    },
    h(
      "div",
      {
        "data-testid": k.pickerTestid,
        onPointerDown: (e) => e.stopPropagation(),
        style: {
          width: "clamp(280px, 90%, 460px)",
          maxHeight: "86vh",
          overflowY: "auto",
          background: "rgba(4,10,18,0.96)",
          backdropFilter: "blur(10px)",
          border: "1px solid rgba(102,217,255,0.4)",
          borderRadius: 6,
          padding: "18px 18px 16px",
          boxShadow: "0 0 44px rgba(77,232,255,0.2)",
          boxSizing: "border-box",
          display: "flex", flexDirection: "column", gap: 10,
        },
      },
      h("h3", { style: overlayTitleStyle }, k.title),
      holeSets ? h("style", null, "@keyframes ecHoleLive{50%{box-shadow:0 0 0 3px var(--ring),0 0 18px var(--ring)}}@media (prefers-reduced-motion: reduce){[data-hole-live]{animation:none!important;box-shadow:0 0 0 3px var(--ring)!important}}") : null,
      // (Two sets: which set a tap places, the buttons in its colours, the
      // one being placed filled, and a line saying so.)
      holeSets
        ? h("div", { "data-testid": `${k.pickerTestid}-key`, role: "group", "aria-label": "The set a tap places", style: { display: "flex", alignItems: "center", justifyContent: "center", flexWrap: "wrap", gap: 8, fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", color: "rgba(207,216,220,0.8)" } },
          ...[0, 1].map((i) => h("button", {
            key: i, type: "button", "data-testid": `${k.pickerTestid}-aim-${i + 1}`, "aria-pressed": aim === i + 1 ? "true" : "false",
            onClick: () => { s.blackHoleAim = i + 1; s.bump(); },
            style: {
              display: "inline-flex", alignItems: "center", gap: 8, minHeight: 36, padding: "0 12px", borderRadius: 4, cursor: "pointer",
              fontFamily: "'IBM Plex Mono', monospace", fontSize: 10.5, letterSpacing: "0.08em", textTransform: "uppercase",
              border: `1px solid ${aim === i + 1 ? HOLE_RING[i] : "rgba(102,217,255,0.35)"}`,
              background: aim === i + 1 ? HOLE_RING[i] : "transparent",
              boxShadow: aim === i + 1 ? `0 0 12px ${HOLE_GLOW[i]}` : "none",
              color: aim === i + 1 ? "#04121a" : "rgba(207,216,220,0.75)",
              fontWeight: aim === i + 1 ? 700 : 400,
            },
          }, h("i", { style: { display: "inline-block", width: 14, height: 14, borderRadius: "50%", background: holeDisc(HOLE_RING[i]), boxShadow: `0 0 6px ${HOLE_GLOW[i]}` } }), say("Set {n}", { n: i + 1 }))))
        : null,
      holeSets
        ? h("div", { "data-testid": `${k.pickerTestid}-status`, "data-set": aim, style: { display: "flex", alignItems: "center", justifyContent: "center", gap: 8, textAlign: "center", fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600, fontSize: 12.5, color: "#dffaff" } },
          h("i", { style: { display: "inline-block", width: 14, height: 14, flex: "none", borderRadius: "50%", background: holeDisc(HOLE_RING[aim - 1]), boxShadow: `0 0 6px ${HOLE_GLOW[aim - 1]}` } }),
          say(aim === 1 ? "Now placing Set {n} (amber): tap a square on your side for its singularity." : "Now placing Set {n} (blue): tap a square on your side for its singularity.", { n: aim }))
        : null,
      label("Mirror · far side", "rgba(174,182,194,0.55)"),
      h(
        "div",
        {
          style: {
            display: "grid",
            gridTemplateColumns: `repeat(${cols}, 1fr)`,
            gap: 3,
            width: "100%",
          },
        },
        ...cells
      ),
      label(
        holeSets ? "Your side · pick a set, tap a square, then Done" : multi ? say("Your side · {n} of {total} selected", { n: handCount, total: count }) : "Your side · tap a square, then Done",
        confirm ? "rgba(142,243,255,0.5)" : "#8ef3ff"
      ),
      multi
        ? h(
            "div",
            {
              key: `full-hint-${s[fullPulseKey] || 0}`,
              "data-testid": `${k.pickerTestid}-hint`,
              style: {
                fontFamily: "'IBM Plex Mono', monospace", fontSize: 9.5, letterSpacing: "0.04em", lineHeight: 1.5,
                color: "rgba(207,216,220,0.65)", textAlign: "center", padding: "4px 6px", borderRadius: 4,
                animation: s[fullPulseKey] ? "ecBlockedPulse 0.9s ease-out" : "none",
              },
            },
            h("style", null, "@keyframes ecBlockedPulse{0%{background:rgba(255,70,70,0.55);box-shadow:0 0 18px rgba(255,90,90,0.9);transform:scale(1.04)}100%{background:rgba(255,70,70,0.08);box-shadow:none;transform:scale(1)}}"),
            holeSets
              ? "Choose a set, then tap a square on your side: that set's singularity moves there, its mirror on the far side with it. Tap a singularity to choose its set. A singularity and its partner share a colour; red-dashed squares are beside the other set's singularities."
              : handCount >= count
                ? say("All {n} are selected — tap one to remove it first, or press Random.", { n: count })
                : say("Tap up to {n}; tap one again to remove it. Any left open are placed at random when you press Done. Dashed squares were placed at random — tap one to keep it.", { n: count })
          )
        : null,
      backRowsBanned
        ? h("div", { "data-testid": `${k.pickerTestid}-backrows-note`, style: { fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: "0.06em", color: "rgba(207,216,220,0.68)", textAlign: "center" } }, "Singularities can't go in either side's back two rows.")
        : null,
      multi && cells.some((cEl) => cEl.props["data-wall-blocked"])
        ? h(
            "div",
            {
              key: `wall-note-${s[wallPulseKey] || 0}`,
              "data-testid": `${k.pickerTestid}-wall-note`,
              "data-pulse": String(s[wallPulseKey] || 0),
              style: {
                fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: "0.06em", lineHeight: 1.45,
                color: "#ff6b6b", textAlign: "center", padding: "6px 8px", borderRadius: 4,
                border: "1px dashed rgba(255,90,90,0.55)", background: "rgba(255,70,70,0.08)",
                animation: s[wallPulseKey] ? "ecBlockedPulse 0.9s ease-out" : "none",
              },
            },
            h("style", null, "@keyframes ecBlockedPulse{0%{background:rgba(255,70,70,0.55);box-shadow:0 0 18px rgba(255,90,90,0.9);transform:scale(1.04)}100%{background:rgba(255,70,70,0.08);box-shadow:none;transform:scale(1)}}"),
            kind === "blackHole"
              ? "┆ Red-dashed squares are beside the other set's singularities — two singularities need a square between them."
              : "┆ Red-dashed squares would wall off part of the board — there must always be a path through."
          )
        : null,
      otherOn && !otherCells.length
        ? h(
            "div",
            {
              "data-testid": `${k.pickerTestid}-random-note`,
              style: {
                fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: "0.06em", lineHeight: 1.45,
                color: "#ff6b6b", textAlign: "center", padding: "6px 8px", borderRadius: 4,
                border: "1px solid rgba(255,90,90,0.45)", background: "rgba(255,70,70,0.08)",
              },
            },
            otherKind === "missingSquare"
              ? "Missing Squares are on but have no spot yet — set one in Topology to see it here (singularities will never land on them either way)."
              : "Singularities are on but have no spot yet — set one in Topology to see it here (missing squares will never land on them either way)."
          )
        : null,
      otherCells.length
        ? h(
            "div",
            {
              key: `blocked-caption-${s[pulseKey] || 0}`,
              "data-testid": `${k.pickerTestid}-blocked-caption`,
              "data-pulse": String(s[pulseKey] || 0),
              style: {
                fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: "0.06em", lineHeight: 1.45,
                color: "#ff6b6b", textAlign: "center", padding: "6px 8px", borderRadius: 4,
                border: "1px solid rgba(255,90,90,0.45)", background: "rgba(255,70,70,0.08)",
                animation: s[pulseKey] ? "ecBlockedPulse 0.9s ease-out" : "none",
              },
            },
            h("style", null, "@keyframes ecBlockedPulse{0%{background:rgba(255,70,70,0.55);box-shadow:0 0 18px rgba(255,90,90,0.9);transform:scale(1.04)}100%{background:rgba(255,70,70,0.08);box-shadow:none;transform:scale(1)}}"),
            otherKind === "missingSquare"
              ? "▮ Missing Squares (set in Topology) — singularities can't go here."
              : "● Singularities (set in Topology) — missing squares can't go here."
          )
        : null,
      confirm
        ? h("div", { "data-testid": k.confirmTestid, style: { textAlign: "center", fontFamily: "'Chakra Petch', sans-serif", fontWeight: 700, fontSize: 13, letterSpacing: "0.12em", color: "#dffaff", textShadow: "0 0 10px rgba(142,243,255,0.7)" } }, "◇ SELECTED")
        : h(
            "div",
            { style: { display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" } },
            h(
              "button",
              { type: "button", "data-testid": `${k.pickerTestid}-random`, onClick: randomize, style: { fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", padding: "6px 16px", borderRadius: 4, border: "1px dashed rgba(174,182,194,0.7)", background: "transparent", color: "#cfd8dc", cursor: "pointer" } },
              "Random"
            ),
            h(
              "button",
              { type: "button", "data-testid": `${k.pickerTestid}-done`, onClick: done, style: { fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", padding: "6px 16px", borderRadius: 4, border: "1px solid rgba(102,217,255,0.5)", background: "rgba(102,217,255,0.14)", color: "#dffaff", cursor: "pointer" } },
              "Done"
            ),
            h(
              "button",
              { type: "button", "data-testid": k.cancelTestid, onClick: close, style: { fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", padding: "6px 16px", borderRadius: 4, border: "1px solid rgba(207,216,220,0.3)", background: "transparent", color: "rgba(207,216,220,0.75)", cursor: "pointer" } },
              "Cancel"
            )
          )
    )
  );
}

/* The holographic overlay a root-label tap opens — LAWS/MATTER get
   real checkboxes, TOPOLOGIES (and MATTER's own roster section) get
   drum rollers. Reads/writes t.singularity.selections directly (see
   the header comment above) rather than taking props from React
   state, since it's rendered straight from the bridge object by
   renderSingularityOverlay. Clicking outside its own panel (the
   backdrop) closes it and returns control to sphere rotation, per the
   spec — implemented as a full-screen backdrop with onPointerDown
   both closing AND stopping propagation, so it never also starts a
   sphere-rotate drag on the overlay div underneath it. */
/* The CONFIGURATIONS overlay: save the sphere's current rule selections
   under a name, and load / delete saved ones. Loading replaces the
   selections and jumps straight to the BEGIN GAME summary for review. */
function renderConfigurationsBody(t) {
  const s = t.singularity;
  const h = createElement;
  // Every world's Saved presets (themes/presets.js: this list, the corner
  // card's Save as preset, the end-of-game card's Keep these rules and
  // Cabeza Nova's sheet keep and show the same ones), newest first. One
  // kept here keeps the sphere's own shape of it as well.
  const configs = readPresets();
  const sphereSel = (c) => (c.raw && c.raw.selections && typeof c.raw.selections === "object" ? c.raw.selections : toSphere(c.sel));
  const suggested = suggestName(fromSphere(s.selections));
  const mono = { fontFamily: "'IBM Plex Mono', monospace" };
  const btn = (extra) => ({
    ...mono, fontSize: 10.5, letterSpacing: "0.06em", textTransform: "uppercase",
    padding: "7px 12px", borderRadius: 4, cursor: "pointer",
    border: "1px solid rgba(102,217,255,0.4)", background: "rgba(102,217,255,0.1)", color: "#dffaff",
    ...extra,
  });
  const ghost = { border: "1px solid rgba(207,216,220,0.3)", background: "transparent", color: "rgba(207,216,220,0.75)" };
  const notice = (text) => { s.configNotice = text; s.bump(); };

  const save = () => {
    const input = document.getElementById("ec-config-name");
    const name = ((input && input.value) || "").trim().slice(0, 40) || suggested;
    const done = savePreset(name, fromSphere(s.selections), { sphere: s.selections });
    if (!done) { notice("Couldn't save — this browser is blocking storage."); return; }
    const replaced = done.replaced;
    if (input) input.value = "";
    if (s.audio && s.audio.playSelect) s.audio.playSelect();
    s.labelsDirty = true;
    notice(say(replaced ? "Replaced “{name}”." : "Saved “{name}”.", { name }));
  };
  const load = (c) => {
    s.selections = normalizeSelections(JSON.parse(JSON.stringify(sphereSel(c))));
    s.loadedConfigName = c.name;
    s.configNotice = null;
    s.configPendingDelete = null;
    s.activeCategory = null;
    s.sphereMenuStage = "summary";
    s.tapTimestamps = [];
    s.labelsDirty = true;
    if (s.audio && s.audio.playSelect) s.audio.playSelect();
    s.bump();
  };
  const remove = (c) => {
    removePreset(c.id);
    s.configPendingDelete = null;
    s.labelsDirty = true;
    notice(say("Deleted “{name}”.", { name: c.name }));
  };

  return h(
    "div",
    { style: { display: "flex", flexDirection: "column", gap: 12 } },
    h("div", { style: { ...sectionLabelStyle, textAlign: "center", margin: "-6px 0 2px" } }, "Saved presets"),
    h(
      "div",
      { style: { display: "flex", gap: 8 } },
      h("input", {
        id: "ec-config-name",
        "data-testid": "config-name",
        type: "text",
        maxLength: NAME_MAX,
        placeholder: suggested,
        "aria-label": "Configuration name",
        onKeyDown: (e) => { if (e.key === "Enter") save(); },
        style: {
          ...mono, flex: "1 1 auto", minWidth: 0, fontSize: 12, color: "#dffaff",
          background: "rgba(102,217,255,0.06)", border: "1px solid rgba(102,217,255,0.35)",
          borderRadius: 4, padding: "7px 10px", outline: "none",
        },
      }),
      h("button", { type: "button", "data-testid": "config-save", onClick: save, style: btn({ flexShrink: 0 }) }, "Save current")
    ),
    h(
      "div",
      { style: { fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11, color: "rgba(207,216,220,0.68)", lineHeight: 1.45 } },
      "Saves the current LAWS, MATTER and TOPOLOGY choices (not the opponent) in this browser. Saving under an existing name replaces it. Your presets are the same in every reality."
    ),
    s.configNotice
      ? h("div", { "data-testid": "config-notice", style: { ...mono, fontSize: 10.5, color: "#8ef3ff", textAlign: "center" } }, s.configNotice)
      : null,
    configs.length
      ? h(
          "div",
          { style: { display: "flex", flexDirection: "column", gap: 8, marginTop: 4 } },
          ...configs.map((c) => {
            const key = c.id || c.name;
            const confirming = s.configPendingDelete === key;
            return h(
              "div",
              {
                key,
                "data-testid": "config-item",
                "data-name": c.name,
                style: { border: "1px solid rgba(102,217,255,0.22)", borderRadius: 4, background: "rgba(102,217,255,0.05)", padding: "9px 11px" },
              },
              h("div", { style: { fontFamily: "'Chakra Petch', sans-serif", fontWeight: 700, fontSize: 13, letterSpacing: "0.06em", color: "#dffaff" } }, c.name),
              h("div", { style: { ...mono, fontSize: 10, color: "rgba(207,216,220,0.68)", margin: "4px 0 8px", lineHeight: 1.5 } }, describeSelections(normalizeSelections(sphereSel(c)))),
              confirming
                ? h(
                    "div",
                    { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } },
                    h("span", { style: { ...mono, fontSize: 10, color: "#ff6b6b" } }, "Delete this configuration?"),
                    h("button", { type: "button", "data-testid": "config-delete-confirm", onClick: () => remove(c), style: btn({ border: "1px solid #ff5a5a", background: "rgba(255,70,70,0.12)", color: "#ffb3b3" }) }, "Delete"),
                    h("button", { type: "button", onClick: () => { s.configPendingDelete = null; s.bump(); }, style: btn(ghost) }, "Keep")
                  )
                : h(
                    "div",
                    { style: { display: "flex", gap: 8 } },
                    h("button", { type: "button", "data-testid": "config-load", onClick: () => load(c), style: btn() }, "Load"),
                    h("button", { type: "button", "data-testid": "config-delete", "aria-label": say("Delete {name}", { name: c.name }), onClick: () => { s.configPendingDelete = key; s.bump(); }, style: btn(ghost) }, "Delete")
                  )
            );
          })
        )
      : h("div", { "data-testid": "config-empty", style: { ...mono, fontSize: 11, color: "rgba(207,216,220,0.58)", textAlign: "center", marginTop: 4 } }, "No saved configurations yet.")
  );
}

function renderCategoryOverlay(t) {
  const s = t.singularity;
  if (!s || s.sphereMenuStage !== "overlay" || !s.activeCategory) return null;
  const h = createElement;
  const sel = s.selections;
  const category = s.activeCategory;
  const close = () => {
    s.activeCategory = null;
    s.sphereMenuStage = "labels";
    s.labelsDirty = true; // the label's own status line may have changed
    s.bump();
  };

  let body = null;
  if (category === "laws") {
    // One law switched, with what goes with it (the checkbox's own and All
    // Laws' alike).
    const flip = (key) => {
      sel.laws[key] = !sel.laws[key];
      // (Diagonal Slide stands on its own, user.)
      // One Split Movement or the other; three pieces brings 3
      // Actions, and goes with them (rules-selections.js toggleLaw).
      if (key === "splitThree" && sel.laws.splitThree) { sel.laws.splitMovement = false; sel.laws.threeActions = true; }
      if (key === "splitMovement" && sel.laws.splitMovement) sel.laws.splitThree = false;
      if (key === "threeActions" && !sel.laws.threeActions) sel.laws.splitThree = false;
      // Shoving on "Slides only" needs Slide: Shoving on with it set (the
      // default) brings Slide; Slide off while Shoving's on puts it back on
      // slides and rolls (not while it's off: rules-selections.js toggleLaw).
      if (key === "shoving" && sel.laws.shoving && shoveOf(sel.shove).onRolls === false) sel.laws.slide = true;
      if (key === "slide" && !sel.laws.slide && sel.laws.shoving && shoveOf(sel.shove).onRolls === false) sel.shove = { ...shoveOf(sel.shove), onRolls: true };
    };
    // Every law at once, first in LAWS (user: "a switch ... at the top of
    // all custom setting menus to turn all laws on"); rules-selections.js
    // says which, through this sphere's own switching.
    // (It keeps you here: no trip to MATTER for Pivot, its note says it.)
    const all = allLawsOn(sel);
    const allRow = renderCheckboxRow(
      { key: "allLaws", label: "All Laws", blurb: "Every law below, on or off at once." + (all && lawWarning("cantileverPivot", sel) ? " Cantilever Pivot needs a Codo, Hombro, Cruce, Bota, Rayo, Zeta, Zurdo or Diestro: add one in MATTER." : "") },
      all,
      () => { setAllLaws(sel, !all, (_, key) => flip(key)); s.labelsDirty = true; s.bump(); },
      "law-all"
    );
    body = h(
      "div",
      { style: { display: "flex", flexDirection: "column" } },
      h("div", { key: "all", style: { borderBottom: "1px solid rgba(142,243,255,0.25)", marginBottom: 4 } }, allRow),
      // (Black Hole Squares, a law to the engine, is set in TOPOLOGY with
      // the board, user: `board`.)
      ...LAWS_ITEMS.filter((item) => !item.board).flatMap((item) => {
        const row = renderCheckboxRow(
          item,
          sel.laws[item.key],
          () => {
            flip(item.key);
            s.labelsDirty = true; s.bump();
            // Pivot on with no Codo, Rayo or Zeta: the warning flashes,
            // then over to MATTER, where the three flash (pivot-guide.js).
            if (item.key === "cantileverPivot" && lawWarning("cantileverPivot", sel)) showPivotPieces(s);
          },
          `law-${item.key}`,
          () => openRulesCard("moves", item.key)
        );
        const warning = lawWarning(item.key, sel);
        if (warning && item.key === "cantileverPivot") warning.onTap = () => showPivotPieces(s);
        const settings = item.key === "shoving" && sel.laws.shoving ? [renderShoveSettingsRow(t)]
          : item.key === "cantileverPivot" && sel.laws.cantileverPivot
            ? [renderPivotEdgeRow(t)]
            : [];
        return [row, ...settings, ...(warning ? [renderLawWarning(warning)] : [])];
      })
    );
  } else if (category === "matter") {
    // One row per piece type: its 3D still (tap to see it in 3D), what
    // it is, and how many a side fields.
    const viewOf = (p) => p.view;
    ensureThumbs(MATTER_ROSTER.map(viewOf));
    const total = MATTER_ROSTER.reduce((n, p) => n + sel.matter.roster[p.key], 0);
    const depth = matterDepth(sel, s.startCtl);
    const fits = matterFits(sel, sel.topologies.cols, depth);
    body = h(
      "div",
      { style: { display: "flex", flexDirection: "column" } },
      h(
        "div",
        { style: { display: "flex", justifyContent: "space-between", alignItems: "baseline", margin: "0 2px 4px" } },
        h("div", { style: { ...sectionLabelStyle, margin: 0 } }, "Pieces per side"),
        h("div", { "data-testid": "matter-total", "data-total": String(total), style: { ...sectionLabelStyle, margin: 0, color: fits ? "rgba(223,250,255,0.85)" : "#ffb454" } }, String(total))
      ),
      // As many as fit (the note once it's a big army).
      !fits && h("div", { "data-testid": "matter-fit", style: { fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11.5, color: "#ffcf8a", margin: "0 2px 6px" } }, matterFitText(sel, depth)),
      total > BIG_ARMY && h("div", { "data-testid": "matter-big-army", style: { fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11.5, lineHeight: 1.4, color: "rgba(207,216,220,0.75)", margin: "0 2px 6px" } }, BIG_ARMY_NOTE),
      ...MATTER_ROSTER.map((p) => renderRosterRow(t, p, viewOf(p))),
      h("div", { style: { ...sectionLabelStyle, marginTop: 14 } }, "Setup"),
      renderCheckboxRow(
        { key: "randomizeStart", label: "Randomized Start", blurb: "Begin with a random Anomaly-style layout instead of the standard formation." },
        sel.matter.randomizeStart,
        () => { sel.matter.randomizeStart = !sel.matter.randomizeStart; s.labelsDirty = true; s.bump(); },
        "matter-randomize-start"
      ),
      // Anywhere in your half (user: "an option to allow pieces ... anywhere
      // on your side of the board"): where the game sets them out.
      renderCheckboxRow(
        { key: "halfStart", label: "Anywhere In Your Half", blurb: HALF_START.note },
        !!sel.matter.halfStart,
        () => { sel.matter.halfStart = !sel.matter.halfStart; s.labelsDirty = true; s.bump(); },
        "matter-half-start"
      ),
      // Place pieces manually (user: "is set out by hand in every relevant menu
      // now?"): the setup's Starting position, the same the dock and the
      // worlds' menus set; Begin then sets your pieces out first.
      s.startCtl && renderCheckboxRow(
        { key: "setOutByHand", label: "Place Pieces Manually", blurb: "Place your pieces yourself before the game; the other side mirrors yours." },
        s.startCtl.byHand,
        () => { s.startCtl.set(!s.startCtl.byHand); s.bump(); },
        "matter-by-hand"
      ),
      s.startCtl && s.startCtl.byHand && renderCheckboxRow(
        { key: "setOutHalf", label: "Anywhere In My Half", blurb: "Your pieces can go anywhere up to the middle of the board, not just your back three rows." },
        s.startCtl.half,
        () => { s.startCtl.toggleHalf(); s.bump(); },
        "matter-by-hand-half"
      )
    );
  } else if (category === "configurations") {
    body = renderConfigurationsBody(t);
  } else if (category === "topologies") {
    // Missing Squares' own manual-placement control sits directly below
    // its toggle (its own sub-option), as Black Hole Squares' does below
    // — only shown once the toggle is on.
    const missingRow = renderCheckboxRow(
      { key: "missingSquares", label: "Missing Squares", blurb: "One to five rotationally-mirrored pairs of squares no piece can ever enter or pass through." },
      sel.topologies.missingSquares,
      () => {
        sel.topologies.missingSquares = !sel.topologies.missingSquares;
        if (sel.topologies.missingSquares) fillPairedSpots(s, "missingSquare", false);
        s.labelsDirty = true; s.bump();
      },
      "topo-missingSquares"
    );
    // Black Hole Squares: a law to the engine, a feature of the board to a
    // player, so here under Missing Squares (user), its placement control
    // directly below it, its "i" the law's own card.
    const holesRow = renderCheckboxRow(
      LAWS_ITEMS.find((i) => i.key === "blackHoleSquares"),
      sel.laws.blackHoleSquares,
      () => { toggleBlackHoleSquares(s); s.labelsDirty = true; s.bump(); },
      "topo-blackHoleSquares",
      () => openRulesCard("moves", "blackHoleSquares")
    );
    body = h(
      "div",
      { style: { display: "flex", flexDirection: "column" } },
      h(
        "div",
        { style: { display: "flex", gap: 22, justifyContent: "center", padding: "6px 0 14px" } },
        h(DrumRoller, {
          id: "board-rows", label: "Rows", value: sel.topologies.rows, min: MIN_BOARD_DIM, max: MAX_BOARD_DIM,
          onChange: (v) => { sel.topologies.rows = v; rerollRandomPairedSquares(s); s.labelsDirty = true; s.bump(); },
        }),
        h(DrumRoller, {
          id: "board-cols", label: "Cols", value: sel.topologies.cols, min: MIN_BOARD_DIM, max: MAX_BOARD_DIM,
          onChange: (v) => { sel.topologies.cols = v; rerollRandomPairedSquares(s); s.labelsDirty = true; s.bump(); },
        })
      ),
      ...(sel.topologies.missingSquares ? [missingRow, renderPairedSquarePlacementRow(t, "missingSquare")] : [missingRow]),
      ...(sel.laws.blackHoleSquares ? [holesRow, renderPairedSquarePlacementRow(t, "blackHole")] : [holesRow])
    );
  }

  const pv = s.pieceViewer;
  const viewer = pv && h(PieceViewer, {
    key: `${pv.key}:${pv.type}`,
    type: pv.type, name: pv.name, detail: pv.detail, fromRect: pv.rect, closing: pv.closing,
    onClose: () => {
      if (!s.pieceViewer || s.pieceViewer.closing) return;
      // Return to where the still is now, not where it was when opened.
      const still = typeof document !== "undefined" && document.querySelector(`[data-testid="matter-view-${s.pieceViewer.key}"]`);
      if (still) s.pieceViewer.rect = still.getBoundingClientRect();
      s.pieceViewer.closing = true;
      s.bump();
    },
    onClosed: () => { s.pieceViewer = null; s.bump(); },
  });
  const overlay = h(
    "div",
    {
      "data-testid": "category-overlay-backdrop",
      onPointerDown: (e) => { e.stopPropagation(); close(); },
      // A real press anywhere on the overlay (capture phase, so it also
      // sees presses on the panel/controls that stopPropagation in bubble)
      // marks that a genuine interaction has begun.
      onPointerDownCapture: () => { s.categorySawPointerDown = true; },
      // Ghost-touch guard: swallow, in the capture phase (before any
      // control's own onClick), any click that arrives before such a real
      // press — i.e. the trailing click of the very tap that opened this
      // overlay. A deliberate tap always begins with its own pointerdown
      // on the overlay, so it passes through untouched.
      onClickCapture: (e) => {
        if (!s.categorySawPointerDown) { e.stopPropagation(); e.preventDefault(); }
      },
      style: { position: "fixed", inset: 0, zIndex: 2100, display: "flex", alignItems: "center", justifyContent: "center" },
    },
    h(
      "div",
      {
        "data-testid": "category-overlay",
        "data-category": category,
        "data-more": s.overlayMore ? "true" : "false",
        onPointerDown: (e) => e.stopPropagation(),
        // Whether there's more of the list below (the cue at its foot).
        ref: (el) => { if (el && typeof requestAnimationFrame !== "undefined") requestAnimationFrame(() => noteOverlayMore(s, el)); },
        onScroll: (e) => noteOverlayMore(s, e.currentTarget),
        style: {
          "--ec-guide": "#66d9ff", "--ec-guide-glow": "rgba(102,217,255,0.45)", "--ec-guide-bg": "rgba(102,217,255,0.12)",
          width: "clamp(280px, 84%, 440px)",
          maxHeight: "72vh",
          overflowY: "auto",
          background: "rgba(4,10,18,0.94)",
          backdropFilter: "blur(10px)",
          border: "1px solid rgba(102,217,255,0.35)",
          borderRadius: 6,
          padding: "20px 20px 18px",
          boxShadow: "0 0 40px rgba(77,232,255,0.16)",
          boxSizing: "border-box",
        },
      },
      h("h3", { style: overlayTitleStyle }, categoryDisplayLabel(category)),
      body,
      h(
        "div",
        { style: { marginTop: 16, textAlign: "center", fontFamily: "'IBM Plex Mono', monospace", fontSize: 9.5, color: "rgba(142,243,255,0.4)", letterSpacing: "0.08em" } },
        "TAP OUTSIDE TO CLOSE"
      ),
      renderMoreBelow(!!s.overlayMore)
    )
  );
  // Always the same shape, viewer or not: switching between a bare overlay
  // and a fragment made React rebuild the overlay each time the viewer
  // opened or closed, scrolling the list back to the top, so the model
  // shrank back to where its row no longer was.
  return h(React.Fragment, null, overlay, viewer || null);
}

/* More of the list below (user: the newest pieces, at the foot of
   MATTER's list, seemed not to be there at all; on a phone the panel
   shows six of fifteen, with no scrollbar till it's moved): while there
   is, a fade over the panel's foot and "▼ more below", stuck to its
   bottom edge; gone once the list's end is in view. Measured as the panel
   draws and as it scrolls (noteOverlayMore), a redraw only when it
   changes. */
function noteOverlayMore(s, el) {
  if (!el || !el.isConnected) return;
  const more = el.scrollHeight - el.clientHeight - el.scrollTop > 6;
  if (more !== !!s.overlayMore) { s.overlayMore = more; s.bump(); }
}
function renderMoreBelow(more) {
  const h = createElement;
  return h(
    "div",
    {
      "data-testid": "category-overlay-more",
      "aria-hidden": "true",
      style: {
        position: "sticky", bottom: -18, margin: "0 -20px -18px", padding: "26px 0 9px",
        textAlign: "center", pointerEvents: "none",
        background: "linear-gradient(rgba(4,10,18,0), rgba(4,10,18,0.96) 58%)",
        fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: "0.14em",
        color: "rgba(142,243,255,0.85)", textShadow: "0 0 8px rgba(102,217,255,0.55)",
        opacity: more ? 1 : 0, transition: "opacity 0.25s ease",
      },
    },
    "\u25BC  MORE BELOW"
  );
}

/* One MATTER row: the piece's 3D still (a button: it opens the viewer,
   which grows out of this very still — see PieceViewer), its name and
   what it is, and its count on a roller at the right. While the viewer
   shows this piece its still is emptied and ringed, so the socket the
   model left (and returns to) is plain to see. */
function renderRosterRow(t, p, viewType) {
  const h = createElement;
  const s = t.singularity;
  const sel = s.selections;
  const n = sel.matter.roster[p.key];
  const thumb = pieceThumb(viewType);
  const viewing = !!(s.pieceViewer && s.pieceViewer.key === p.key);
  const label = rosterItemLabel(p, sel);
  const detail = p.detail;
  return h(
    "div",
    {
      key: p.key,
      "data-testid": `matter-row-${p.key}`,
      "data-count": String(n),
      style: { display: "grid", gridTemplateColumns: "62px minmax(0, 1fr) auto", alignItems: "center", gap: 12, padding: "6px 2px", borderTop: "1px solid rgba(102,217,255,0.1)" },
    },
    h(
      "button",
      {
        type: "button",
        "data-testid": `matter-view-${p.key}`,
        "data-viewing": viewing ? "true" : "false",
        "aria-label": say("See the {piece} in 3D", { piece: label }),
        onClick: (e) => {
          e.stopPropagation();
          if (s.pieceViewer) return;
          s.pieceViewer = { key: p.key, type: viewType, name: label, detail, rect: e.currentTarget.getBoundingClientRect(), closing: false };
          if (s.audio && s.audio.playSelect) s.audio.playSelect();
          s.bump();
        },
        style: {
          width: 62, height: 62, padding: 0, display: "flex", alignItems: "center", justifyContent: "center",
          borderRadius: 10, cursor: "zoom-in",
          border: `1px solid ${viewing ? "#8ef3ff" : "rgba(102,217,255,0.22)"}`,
          background: "radial-gradient(circle at 50% 62%, rgba(77,232,255,0.16), rgba(4,10,18,0) 70%)",
          boxShadow: viewing ? "0 0 18px rgba(77,232,255,0.6), inset 0 0 12px rgba(77,232,255,0.35)" : "none",
          transition: "box-shadow 220ms ease, border-color 220ms ease",
        },
      },
      thumb
        ? h("img", { src: thumb, alt: "", width: 62, height: 62, draggable: false, style: { display: "block", width: 62, height: 62, opacity: viewing ? 0 : 1, transition: "opacity 160ms ease" } })
        : renderPieceIcon(p.icon, 44)
    ),
    h(
      "div",
      { style: { minWidth: 0 } },
      h("div", { style: { fontFamily: "'Chakra Petch', sans-serif", fontWeight: 700, fontSize: 14, letterSpacing: "0.03em", color: n > 0 ? "#dffaff" : "rgba(207,216,220,0.72)" } }, label),
      h("div", { style: { fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11.5, lineHeight: 1.4, color: "rgba(207,216,220,0.64)", marginTop: 2 } }, detail)
    ),
    h(DrumRoller, {
      id: `roster-${p.key}`, value: n, min: p.min, max: p.max, inline: true, ariaLabel: say("{what} count", { what: label }),
      onChange: (v) => { sel.matter.roster[p.key] = v; s.labelsDirty = true; s.bump(); },
    })
  );
}

/* Real Opponent/AI controls — aiPlayer/selectOpponent/aiDifficulty/
   setAiDifficulty/AI_DIFFICULTY/busy/aiThinking are the chassis's own
   state and setters, threaded through unchanged (see triggerBeginGame's
   own comment in chassis/ElCabeza3D.jsx), so picking one here is
   exactly as real as picking it on the normal dock — just styled to
   match the sphere's own holographic language instead of duplicating
   the dock's two-step picker/difficulty-row layout. */
function renderOpponentAiPicker(setupExtras) {
  const { aiPlayer, selectOpponent, aiDifficulty, setAiDifficulty, AI_DIFFICULTY, busy, aiThinking } = setupExtras;
  if (!selectOpponent || !AI_DIFFICULTY) return null;
  const h = createElement;
  const locked = busy || aiThinking;
  const pillStyle = (active) => ({
    fontFamily: "'IBM Plex Mono', monospace", fontSize: 10.5, letterSpacing: "0.06em", textTransform: "uppercase",
    padding: "7px 13px", borderRadius: 18,
    border: `1px solid ${active ? "#8ef3ff" : "rgba(102,217,255,0.3)"}`,
    background: active ? "rgba(142,243,255,0.18)" : "transparent",
    color: active ? "#dffaff" : "rgba(207,216,220,0.7)",
    cursor: locked ? "default" : "pointer", opacity: locked ? 0.5 : 1,
  });
  return h(
    "div",
    { style: { display: "flex", flexDirection: "column", gap: 8, alignItems: "center", margin: "4px 0 6px" } },
    h(
      "div",
      { style: { display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "center" } },
      // aria-pressed needs the literal string "true"/"false", not a raw
      // JS boolean — React only writes aria-*/data-* attributes verbatim
      // (no boolean-attribute coercion the way it handles e.g. disabled),
      // so a bare boolean here gets silently dropped instead of stringified.
      h("button", { type: "button", "data-testid": "opponent-human", "aria-pressed": String(aiPlayer === null), disabled: locked, onClick: () => selectOpponent(null), style: pillStyle(aiPlayer === null) }, "Human"),
      h("button", { type: "button", "data-testid": "opponent-ai-dark", "aria-pressed": String(aiPlayer === "dark"), disabled: locked, onClick: () => selectOpponent("dark"), style: pillStyle(aiPlayer === "dark") }, h("span", { "aria-hidden": "true", style: sideDotStyle(SIDE, "dark", 9) }), say("AI · {side}", { side: sideLabel(SIDE, "dark") })),
      h("button", { type: "button", "data-testid": "opponent-ai-light", "aria-pressed": String(aiPlayer === "light"), disabled: locked, onClick: () => selectOpponent("light"), style: pillStyle(aiPlayer === "light") }, h("span", { "aria-hidden": "true", style: sideDotStyle(SIDE, "light", 9) }), say("AI · {side}", { side: sideLabel(SIDE, "light") }))
    ),
    aiPlayer !== null &&
      h(
        "div",
        { style: { display: "flex", gap: 5 } },
        ...Object.entries(AI_DIFFICULTY).map(([key, cfg]) =>
          h(
            "button",
            {
              type: "button", key, "data-testid": `ai-difficulty-${key}`, "aria-pressed": String(aiDifficulty === key), disabled: locked,
              onClick: () => setAiDifficulty(key),
              style: { ...pillStyle(aiDifficulty === key), padding: "4px 9px", fontSize: 9.5 },
            },
            cfg.label
          )
        )
      )
  );
}

/* The final "BEGIN GAME" menu a triple-tap reveals: every modifier
   picked across the three categories, the real Opponent/AI picker, and
   a Begin Game button wired to finalizeSingularityBegin (which fires
   the chassis's own real game-start path, then tears down the
   cinematic — see useSingularityPhase). */
function renderSummaryPanel(setupExtras) {
  const { three, finalizeSingularityBegin } = setupExtras;
  const t = three && three.current;
  if (!t || !t.singularity || t.singularity.sphereMenuStage !== "summary") return null;
  const sel = t.singularity.selections;
  const h = createElement;

  const lawsOn = LAWS_ITEMS.filter((i) => !i.board && sel.laws[i.key]);
  const piecesChanged = MATTER_ROSTER.some((p) => sel.matter.roster[p.key] !== p.default);
  // (Placed by hand, they need only fit where they may be placed.)
  const depth = matterDepth(sel, t.singularity.startCtl);
  const fits = matterFits(sel, sel.topologies.cols, depth);
  // An optional piece that's off (a default of 0, still at 0 — the Codo)
  // is left out rather than listed as "0 Codo".
  const rosterLine = MATTER_ROSTER
    .filter((p) => p.default > 0 || sel.matter.roster[p.key] > 0)
    .map((p) => `${sel.matter.roster[p.key]} ${rosterItemLabel(p, sel)}`)
    .join(" · ");
  const boardLine = [
    `${sel.topologies.rows} × ${sel.topologies.cols}`,
    sel.topologies.missingSquares ? missingSquaresLabel(sel.missingSquare.count) : null,
    sel.laws.blackHoleSquares ? tr(sel.blackHole.sets === 2 ? (holeAnyExitOf(sel) ? "Singularity Squares (2 sets, exit from any other singularity)" : "Singularity Squares (2 sets)") : "Singularity Squares") : null,
  ].filter(Boolean).join(", ");
  const lineStyle = { fontFamily: "'IBM Plex Mono', monospace", fontSize: 11.5, color: "rgba(207,216,220,0.85)", lineHeight: 1.7 };
  const tagStyle = { color: "#66d9ff", letterSpacing: "0.08em" };

  return h(
    "div",
    {
      "data-testid": "singularity-summary-menu",
      onPointerDown: (e) => e.stopPropagation(),
      style: {
        position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)",
        width: "clamp(280px, 88%, 460px)", maxHeight: "84vh", overflowY: "auto",
        background: "rgba(4,10,18,0.92)", backdropFilter: "blur(10px)",
        border: "1px solid rgba(102,217,255,0.35)", borderRadius: 6,
        padding: "26px 22px 22px", boxSizing: "border-box", pointerEvents: "auto",
        boxShadow: "0 0 60px rgba(77,232,255,0.18)",
      },
    },
    h("h2", { style: { ...overlayTitleStyle, fontSize: 19 } }, "BEGIN GAME"),
    h(
      "div",
      { style: { display: "flex", flexDirection: "column", gap: 8, margin: "14px 0 18px" } },
      t.singularity.loadedConfigName
        ? h("div", { "data-testid": "summary-loaded-config", style: { ...lineStyle, color: "#dffaff" } }, h("span", { style: tagStyle }, "CONFIGURATION  "), t.singularity.loadedConfigName)
        : null,
      h("div", { style: lineStyle }, h("span", { style: tagStyle }, "TOPOLOGY  "), boardLine),
      h("div", { style: lineStyle }, h("span", { style: tagStyle }, "LAWS  "), lawsOn.length ? lawsOn.map((i) => lawLabel(i, sel)).join(", ") : "none"),
      h("div", { style: lineStyle }, h("span", { style: tagStyle }, "MATTER  "), piecesChanged ? "custom pieces" : "the original five"),
      h("div", { style: { ...lineStyle, fontSize: 10.5, color: "rgba(207,216,220,0.58)", paddingLeft: 4 } }, rosterLine)
    ),
    h("div", { style: { ...lineStyle, textAlign: "center" } }, h("span", { style: tagStyle }, "OPPONENT")),
    renderOpponentAiPicker(setupExtras),
    !fits && h("div", { "data-testid": "summary-fit", style: { fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11.5, lineHeight: 1.4, color: "#ffcf8a", marginTop: 14 } }, matterFitText(sel, depth)),
    h(
      "button",
      {
        type: "button",
        "data-testid": "singularity-begin-game",
        // (Greyed while the pieces won't fit, but it answers: the pop-up.)
        "aria-disabled": fits ? undefined : "true", "data-fits": fits ? "true" : "false",
        onClick: fits ? finalizeSingularityBegin : () => { t.singularity.fitAlert = true; t.singularity.bump(); },
        style: {
          marginTop: 18, width: "100%",
          fontFamily: "'Chakra Petch', sans-serif", fontWeight: 700, fontSize: 14,
          letterSpacing: "0.12em", textTransform: "uppercase",
          color: "#04141c", background: "linear-gradient(135deg,#8ef3ff,#4de8ff)",
          border: "none", borderRadius: 4, padding: "13px 0", cursor: "pointer", opacity: fits ? 1 : 0.45,
          boxShadow: "0 0 24px rgba(77,232,255,0.45)",
        },
      },
      "Begin Game"
    ),
    // Return to the sphere to change selections without abandoning setup:
    // unlike the top-left BACK (which exits to the dock), this keeps every
    // pick and just drops back to the rotating labels so a category can be
    // reopened, then a bare triple-tap comes back here to Begin.
    h(
      "button",
      {
        type: "button",
        "data-testid": "singularity-edit-settings",
        onClick: () => {
          t.singularity.sphereMenuStage = "labels";
          t.singularity.activeCategory = null;
          t.singularity.tapTimestamps = [];
          t.singularity.labelsDirty = true;
          if (t.singularity.bump) t.singularity.bump();
        },
        style: {
          marginTop: 10, width: "100%",
          fontFamily: "'Chakra Petch', sans-serif", fontWeight: 700, fontSize: 12,
          letterSpacing: "0.12em", textTransform: "uppercase",
          color: "#8ef3ff", background: "transparent",
          border: "1px solid rgba(102,217,255,0.5)", borderRadius: 4,
          padding: "10px 0", cursor: "pointer",
        },
      },
      "◂ Edit Settings"
    )
  );
}

/* The sphere's how-to text, hidden behind a short, faint line at the
   bottom middle of the screen: hovering it (or tapping it, on touch)
   shows the instructions just above it, with a link into the rules cards
   (chassis/RulesCards.jsx). Its pointerdown is stopped so a tap on it
   never starts a sphere drag or counts toward the triple-tap finish. */
const LABELS_HINT_TEXT =
  "The sphere opens with its north pole toward you — drag upward to bring the glowing categories round. Tap one to configure it. Saved CONFIGURATIONS sit at the south pole — keep dragging upward to reach them. Triple-tap open space on the sphere to finish.";
function LabelsHint() {
  const h = createElement;
  const [hover, setHover] = React.useState(false);
  const [pinned, setPinned] = React.useState(false);
  const open = hover || pinned;
  return h(
    "div",
    {
      "data-testid": "sphere-help",
      style: { position: "absolute", left: "50%", bottom: 18, transform: "translateX(-50%)", display: "flex", flexDirection: "column", alignItems: "center" },
      onPointerDown: (e) => e.stopPropagation(),
      onPointerUp: (e) => e.stopPropagation(),
      onPointerMove: (e) => e.stopPropagation(),
      onMouseEnter: () => setHover(true),
      onMouseLeave: () => setHover(false),
    },
    open &&
      h(
        "div",
        {
          "data-testid": "sphere-help-text",
          style: {
            position: "absolute", bottom: "100%", left: "50%", transform: "translateX(-50%)",
            width: "min(400px, calc(100vw - 32px))", textAlign: "center",
            paddingBottom: 10, boxSizing: "border-box",
          },
        },
        h(
          "div",
          {
            style: {
              background: "rgba(4,6,10,0.82)", backdropFilter: "blur(6px)",
              border: "1px solid rgba(102,217,255,0.26)", borderRadius: 4,
              padding: "12px 18px 10px", boxSizing: "border-box",
              fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11.5, lineHeight: 1.5,
              color: "rgba(207,216,220,0.8)",
            },
          },
          LABELS_HINT_TEXT,
          h(
            "button",
            {
              type: "button",
              "data-testid": "sphere-help-rules",
              onClick: (e) => { e.stopPropagation(); openRulesCard("quick"); },
              style: {
                display: "block", margin: "8px auto 0", padding: "2px 6px", background: "transparent", border: "none", cursor: "pointer",
                fontFamily: "'IBM Plex Mono', monospace", fontSize: 10.5, letterSpacing: "0.12em", textTransform: "uppercase", color: "#8ef3ff",
              },
            },
            "Game rules ›"
          )
        )
      ),
    h(
      "button",
      {
        type: "button",
        "data-testid": "sphere-help-button",
        "aria-label": "How the sphere works, and the game rules",
        "aria-expanded": open ? "true" : "false",
        onFocus: () => setHover(true),
        onBlur: (e) => { if (!e.currentTarget.parentElement.contains(e.relatedTarget)) { setHover(false); setPinned(false); } },
        onClick: (e) => { e.stopPropagation(); setPinned((p) => !p); },
        // A plain line, longer than an em dash, in place of a "?".
        style: { width: 44, height: 18, padding: 0, background: "transparent", border: "none", cursor: "help", display: "flex", alignItems: "center", justifyContent: "center" },
      },
      h("span", {
        style: {
          display: "block", width: 34, height: 1.5, borderRadius: 1,
          background: open ? "rgba(142,243,255,0.85)" : "rgba(142,243,255,0.35)",
          boxShadow: open ? "0 0 8px rgba(77,232,255,0.45)" : "none",
          transition: "background 160ms ease, box-shadow 160ms ease",
        },
      })
    )
  );
}

// A persistent escape hatch across every sphere sub-stage (labels,
// an open overlay, the summary menu) — the touch equivalent of Escape,
// unchanged in spirit from the original single-stage placeholder card's
// own Back button, just no longer tied to that card's layout.
// Ghosted until hovered, focused or pressed, with a quick fade either way.
function BackButton({ onExit }) {
  const h = createElement;
  const [lit, setLit] = React.useState(false);
  return h(
    "button",
    {
      type: "button",
      "data-testid": "singularity-back-button",
      "data-lit": lit ? "true" : "false",
      onClick: onExit,
      onMouseEnter: () => setLit(true),
      onMouseLeave: () => setLit(false),
      onFocus: () => setLit(true),
      onBlur: () => setLit(false),
      onPointerDown: () => setLit(true),
      style: {
        position: "absolute", left: 16, top: 16, zIndex: 2200,
        fontFamily: "'IBM Plex Mono', monospace", fontSize: 10.5,
        letterSpacing: "0.1em", textTransform: "uppercase",
        color: "#66d9ff", background: "rgba(4,6,10,0.6)",
        border: "1px solid rgba(102,217,255,0.4)", borderRadius: 3,
        padding: "7px 14px", cursor: "pointer", pointerEvents: "auto",
        opacity: lit ? 1 : 0.28,
        transition: "opacity 160ms ease",
      },
    },
    "Back"
  );
}
/* Lost in the Singularity (user): the story's first visit, and nothing
   touched for a while on the sphere: a card comes up in the sphere's own
   neon, wireframe: the player's own hand, its skin falling away into
   lines as they watch, reaching for a button that says I want out of here
   (which does). The hand is the user's own picture of it (assets/futuris,
   tools/lost_hand.py). Their own astonishment, a line or two. Once a
   visit. It's the only way out of this visit: no Back button in the
   corner (user), and Escape doesn't leave either; the card always comes
   (the menu coming apart, or 25 s untouched) and Begin Game waits for it.

   Before it, something going wrong (user picked three of the ideas): the
   menus open and work, so they're known for menus; a heartbeat and a
   ringing as the sphere comes up, the heartbeat gone in about three seconds, the ring sliding away in the room until about five and a half
   (futuris-unease.js; user, who also had the wireframe fingertip each
   touch used to leave taken out); and then the menu won't
   hold: its words scramble, its rows drift and tear, it flickers and folds
   shut by itself, and the card comes up. The user's industrial drone
   comes in the moment it starts to scramble, looped until the visit's
   over (it was 9.6 s after the sphere came up, a slow swell, whenever the
   menu came apart; user: "It should start as soon as the page scrambling
   starts"). The unravelling comes at the
   first of: a menu open a few seconds (6 s), three taps inside menus,
   eight touches in all, or the old 25 s with nothing touched. */
const LOST_MS = 25000;
const UNRAVEL_MS = 6000;
const LOST_CSS = `
.ec-lost { position: absolute; left: 50%; bottom: calc(15% + env(safe-area-inset-bottom)); z-index: 2150; width: min(360px, calc(100vw - 32px)); transform: translateX(-50%);
  box-sizing: border-box; padding: 14px 16px 16px; color: #cfeff7; pointer-events: auto;
  background: repeating-linear-gradient(0deg, rgba(102,217,255,0.05) 0 1px, transparent 1px 4px), rgba(3,8,14,0.86);
  border: 1px solid rgba(102,217,255,0.7); box-shadow: 0 0 22px rgba(102,217,255,0.35), inset 0 0 18px rgba(102,217,255,0.12);
  font-family: 'IBM Plex Mono', monospace; animation: ecLostIn 0.9s steps(6) both; }
.ec-lost::before, .ec-lost::after { content: ""; position: absolute; width: 12px; height: 12px; border: 2px solid #8ef3ff; }
.ec-lost::before { left: -3px; top: -3px; border-right: none; border-bottom: none; }
.ec-lost::after { right: -3px; bottom: -3px; border-left: none; border-top: none; }
@keyframes ecLostIn { 0% { opacity: 0; clip-path: inset(0 0 100% 0); } 60% { opacity: 1; } 100% { opacity: 1; clip-path: inset(0 0 0 0); } }
.ec-lost .l1 { font-family: 'Chakra Petch', sans-serif; font-weight: 700; font-size: 19px; letter-spacing: 0.04em; color: #e9fbff;
  text-shadow: -1.5px 0 rgba(255,60,140,0.7), 1.5px 0 rgba(60,220,255,0.8); animation: ecLostGlitch 2.6s steps(1) infinite 1s; }
.ec-lost .l2, .ec-lost .l3 { margin-top: 5px; font-size: 12.5px; line-height: 1.45; opacity: 0; animation: ecLostLine 0.6s ease both; }
.ec-lost .l2 { animation-delay: 1.1s; }
.ec-lost .l3 { animation-delay: 2.4s; color: rgba(142,243,255,0.8); font-style: italic; }
@keyframes ecLostLine { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
@keyframes ecLostGlitch { 0%, 88%, 100% { transform: none; } 90% { transform: translateX(2px) skewX(-8deg); } 93% { transform: translateX(-2px); } 96% { transform: translateX(1px) skewX(6deg); } }
.ec-lost .row { display: flex; align-items: center; margin-top: 12px; }
.ec-lost .hand { position: relative; flex: none; width: 170px; height: 105px; margin-right: -16px; z-index: 1;
  -webkit-mask-image: linear-gradient(to right, transparent 0, #000 26%); mask-image: linear-gradient(to right, transparent 0, #000 26%); animation: ecLostReach 1.6s cubic-bezier(.5,0,.3,1) infinite 3.6s; }
@keyframes ecLostReach { 0%, 100% { transform: translateX(0); } 40% { transform: translateX(9px); } 55% { transform: translateX(7px); } }
.ec-lost .hand img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; display: block; pointer-events: none; user-select: none; }
/* The lines come in as a scan sweeps over the hand; the skin flickers and
   falls away over them. */
.ec-lost .hand .wire { filter: drop-shadow(0 0 3px rgba(102,217,255,0.75)); clip-path: inset(0 100% 0 0); animation: ecLostScan 2.6s cubic-bezier(.3,.1,.3,1) forwards 0.5s, ecLostHum 3.2s ease-in-out infinite 3.2s; }
@keyframes ecLostScan { to { clip-path: inset(0 0 0 0); } }
@keyframes ecLostHum { 0%, 100% { filter: drop-shadow(0 0 3px rgba(102,217,255,0.75)); } 50% { filter: drop-shadow(0 0 7px rgba(102,217,255,1)); } }
.ec-lost .hand .skin { animation: ecLostSkin 3.2s steps(9) both 0.4s; }
@keyframes ecLostSkin { 0% { opacity: 1; } 30% { opacity: 0.75; } 45% { opacity: 0.9; } 62% { opacity: 0.35; } 75% { opacity: 0.6; } 88% { opacity: 0.12; } 100% { opacity: 0; } }
.ec-lost .hand::after { content: ""; position: absolute; top: -6%; bottom: -6%; width: 2px; left: 0; background: #c8f8ff; box-shadow: 0 0 8px 2px rgba(102,217,255,0.9);
  opacity: 0; animation: ecLostSweep 2.6s cubic-bezier(.3,.1,.3,1) forwards 0.5s; }
@keyframes ecLostSweep { 0% { left: 0; opacity: 1; } 95% { opacity: 1; } 100% { left: 100%; opacity: 0; } }
.ec-lost button { flex: 1; min-width: 0; padding: 12px 8px; cursor: pointer; font-family: 'Chakra Petch', sans-serif; font-weight: 700; font-size: clamp(11px, 3.3vw, 14px);
  /* Centred in its box (user): on a narrow phone it doesn't fit on one
     line, so it wraps to two balanced ones rather than running out past
     the right edge; the indent puts back the letter-spacing the last
     letter carries, so the words sit truly in the middle. */
  white-space: normal; text-wrap: balance; text-align: center; line-height: 1.25; text-indent: 0.08em;
  letter-spacing: 0.08em; text-transform: uppercase; color: #e9fbff; background: rgba(102,217,255,0.08); border: 1px solid #66d9ff;
  box-shadow: 0 0 12px rgba(102,217,255,0.4), inset 0 0 10px rgba(102,217,255,0.15); animation: ecLostPress 1.6s ease infinite 3.4s; }
@keyframes ecLostPress { 0%, 30%, 70%, 100% { background: rgba(102,217,255,0.08); } 42%, 55% { background: rgba(102,217,255,0.32); box-shadow: 0 0 22px rgba(102,217,255,0.8), inset 0 0 14px rgba(102,217,255,0.4); } }
.ec-lost button:hover, .ec-lost button:focus-visible { background: rgba(102,217,255,0.28); outline: none; }
/* Behind the card, over everything else: taps off the card go nowhere
   but to its button, which pulses. */
.ec-lost-shield { position: fixed; inset: 0; z-index: 2140; background: rgba(0,0,0,0.001); touch-action: none; }
.ec-lost button.nudge { animation: ecLostNudge 0.65s ease-out; }
@keyframes ecLostNudge { 0% { transform: scale(1); } 30% { transform: scale(1.08); background: rgba(102,217,255,0.45); box-shadow: 0 0 26px rgba(102,217,255,0.9); } 100% { transform: scale(1); } }
/* The menu coming apart: it flickers and tears, its rows drift off true,
   its words go to noise; then it folds shut like a set switched off. */
.ec-unravel { animation: ecUnFlick 0.9s steps(1) infinite, ecUnTear 0.42s steps(1) infinite; pointer-events: none !important;
  text-shadow: -2px 0 rgba(255,60,140,0.75), 2px 0 rgba(60,220,255,0.85); }
.ec-unravel .ec-drift { transition: transform 2.2s cubic-bezier(.4,0,.6,1), opacity 2.2s ease; transform: translate(var(--dx), var(--dy)) rotate(var(--dr)); opacity: 0.75; }
@keyframes ecUnFlick { 0%, 100% { opacity: 1; } 12% { opacity: 0.55; } 15% { opacity: 1; } 47% { opacity: 0.3; } 49% { opacity: 0.95; } 71% { opacity: 0.7; } }
@keyframes ecUnTear { 0%, 100% { clip-path: none; transform: none; } 20% { clip-path: polygon(0 0, 100% 0, 100% 38%, 0 38%, 0 41%, 100% 41%, 100% 100%, 0 100%); transform: translateX(-4px) skewX(-2deg); }
  45% { clip-path: none; transform: translateX(3px); } 70% { clip-path: polygon(0 0, 100% 0, 100% 64%, 0 64%, 0 70%, 100% 70%, 100% 100%, 0 100%); transform: skewX(3deg); } }
.ec-unravel.ec-fold { animation: ecUnFold 0.55s cubic-bezier(.6,0,.9,.4) forwards; }
@keyframes ecUnFold { 0% { transform: none; opacity: 1; filter: none; } 55% { transform: scale(1, 0.012); opacity: 1; filter: brightness(2.4); } 100% { transform: scale(0, 0.012); opacity: 0; filter: brightness(3); } }
/* (The summary menu is centred by its transform; the same, kept centred.) */
.ec-unravel.ec-centred { animation: ecUnFlick 0.9s steps(1) infinite, ecUnTearC 0.42s steps(1) infinite; }
.ec-unravel.ec-centred.ec-fold { animation: ecUnFoldC 0.55s cubic-bezier(.6,0,.9,.4) forwards; }
@keyframes ecUnTearC { 0%, 100% { clip-path: none; transform: translate(-50%, -50%); } 20% { clip-path: polygon(0 0, 100% 0, 100% 38%, 0 38%, 0 41%, 100% 41%, 100% 100%, 0 100%); transform: translate(calc(-50% - 4px), -50%) skewX(-2deg); }
  45% { clip-path: none; transform: translate(calc(-50% + 3px), -50%); } 70% { clip-path: polygon(0 0, 100% 0, 100% 64%, 0 64%, 0 70%, 100% 70%, 100% 100%, 0 100%); transform: translate(-50%, -50%) skewX(3deg); } }
@keyframes ecUnFoldC { 0% { transform: translate(-50%, -50%); opacity: 1; filter: none; } 55% { transform: translate(-50%, -50%) scale(1, 0.012); opacity: 1; filter: brightness(2.4); } 100% { transform: translate(-50%, -50%) scale(0, 0.012); opacity: 0; filter: brightness(3); } }
@media (prefers-reduced-motion: reduce) {
  .ec-unravel, .ec-unravel.ec-centred { animation: none; }
  .ec-unravel .ec-drift { transition: none; transform: none; }
  .ec-lost, .ec-lost *, .ec-lost .hand::after { animation: none !important; }
  .ec-lost .hand .skin { opacity: 0; } .ec-lost .hand .wire { clip-path: none; } .ec-lost .l2, .ec-lost .l3 { opacity: 1; }
}
`;
const GLITCH = "\u2588\u2593\u2592\u2591#%&@<>/\\|=+*\u00a7\u00a4";

function LostNudge({ stage, onExit, sing }) {
  const h = createElement;
  const [lost, setLost] = React.useState(false);
  const [card, setCard] = React.useState(false);
  const shown = React.useRef(false);
  const stageRef = React.useRef(stage);
  stageRef.current = stage;
  // How far it's gone: touches in all, taps inside menus, whether it's
  // come apart yet (once).
  const g = React.useRef({ taps: 0, menuTaps: 0, gone: false, t0: Date.now(), unease: null, timers: [] });
  React.useEffect(() => {
    if (typeof Image !== "undefined") [lostHandWireUrl, lostHandSkinUrl].forEach((u) => { const im = new Image(); im.src = u; });
    if (typeof document === "undefined" || document.getElementById("ec-lost-css")) return;
    const st = document.createElement("style"); st.id = "ec-lost-css"; st.textContent = LOST_CSS; document.head.appendChild(st);
  }, []);

  const showCard = () => {
    if (shown.current) return;
    shown.current = true;
    g.current.holding = false; // (the card's own shield takes over)
    // (The card shows over the sphere's labels: whatever menu was up goes,
    // and a piece's 3D close-up with it, user: it stayed over the card.)
    if (sing && sing.pieceViewer) { sing.pieceViewer = null; if (sing.bump) sing.bump(); }
    if (sing && sing.sphereMenuStage !== "labels") {
      sing.activeCategory = null;
      sing.sphereMenuStage = "labels";
      sing.labelsDirty = true;
      if (sing.bump) sing.bump();
    }
    setCard(true);
    if (g.current.unease) g.current.unease.set(1);
  };
  // The menu won't hold: scrambled, drifting, tearing, then folded shut;
  // then the card. With no menu up, straight to the card.
  const unravel = () => {
    const G = g.current;
    if (G.gone) return;
    // Whichever menu is up: a category's, or the summary with Begin Game
    // (user: they got through to a game and never saw the hand).
    const menuStage = sing && sing.sphereMenuStage;
    const sel = menuStage === "overlay" ? '[data-testid="category-overlay"]' : menuStage === "summary" ? '[data-testid="singularity-summary-menu"]' : null;
    const panel = sel && typeof document !== "undefined" ? document.querySelector(sel) : null;
    // None up (it came on with the sphere just turning): one opens by
    // itself, a moment to be read, and then comes apart (user: the menu
    // decaying wasn't seen; it went straight to the card).
    if (!panel && !G.forced && sing && sing.bump && menuStage === "labels") {
      G.forced = true;
      G.holding = true;
      sing.activeCategory = ["laws", "matter", "topologies"][(Math.random() * 3) | 0];
      sing.sphereMenuStage = "overlay";
      sing.tapTimestamps = [];
      sing.categorySawPointerDown = false;
      sing.bump();
      G.timers.push(setTimeout(() => unravelRef.current(), 1800));
      return;
    }
    G.gone = true;
    G.holding = true;
    setLost(true);
    // The drone with it, at once (user: "It should start as soon as the
    // page scrambling starts").
    if (G.drone) G.drone.start(0, 0.35);
    if (G.unease) G.unease.set(0.85);
    if (!panel) { showCard(); return; }
    panel.classList.add("ec-unravel");
    if (menuStage === "summary") panel.classList.add("ec-centred");
    panel.setAttribute("data-unravel", "on");
    // A piece's 3D close-up open over the MATTER menu (its own layer, over
    // everything) comes apart with it (user: the menu dissolved behind it
    // and it couldn't be got out of).
    const viewerEl = typeof document !== "undefined" ? document.querySelector('[data-testid="piece-viewer"]') : null;
    if (viewerEl) { viewerEl.classList.add("ec-unravel"); viewerEl.setAttribute("data-unravel", "on"); }
    const kids = [...panel.querySelectorAll(":scope > *, :scope > div > *")];
    kids.forEach((el, i) => {
      el.style.setProperty("--dx", `${(Math.random() * 2 - 1) * (10 + i * 2)}px`);
      el.style.setProperty("--dy", `${(Math.random() * 2 - 1) * 8 + i * 1.5}px`);
      el.style.setProperty("--dr", `${(Math.random() * 2 - 1) * 4}deg`);
    });
    // (A frame later, so the drift is a move, not a jump.)
    requestAnimationFrame(() => kids.forEach((el) => el.classList.add("ec-drift")));
    const texts = [];
    const walk = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.nodeValue.trim()) texts.push([n, n.nodeValue]);
    const SCRAMBLE_MS = 2300, start = Date.now();
    const still = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tick = setInterval(() => {
      if (still) return;
      const p = Math.min(1, (Date.now() - start) / SCRAMBLE_MS);
      texts.forEach(([n, orig]) => {
        n.nodeValue = [...orig].map((c) => (c.trim() && Math.random() < p * 0.75 ? GLITCH[(Math.random() * GLITCH.length) | 0] : c)).join("");
      });
    }, 85);
    G.timers.push(setTimeout(() => {
      clearInterval(tick);
      if (!panel.isConnected) { showCard(); return; }
      panel.classList.add("ec-fold");
      const v = typeof document !== "undefined" ? document.querySelector('[data-testid="piece-viewer"]') : null;
      if (v) { v.classList.add("ec-unravel"); v.classList.add("ec-fold"); }
      G.timers.push(setTimeout(() => {
        if (sing && sing.pieceViewer) sing.pieceViewer = null;
        if (sing && (sing.sphereMenuStage === "overlay" || sing.sphereMenuStage === "summary")) {
          sing.activeCategory = null;
          sing.sphereMenuStage = "labels";
          sing.labelsDirty = true;
          if (sing.bump) sing.bump();
        }
        G.timers.push(setTimeout(showCard, 350));
      }, 560));
    }, SCRAMBLE_MS));
    G.timers.push(tick);
  };
  const unravelRef = React.useRef(unravel);
  unravelRef.current = unravel;

  // The sound as the sphere comes up: a heartbeat and a ringing, fading
  // to silence by about three seconds in (user).
  React.useEffect(() => {
    const G = g.current;
    G.unease = createUnease(sing && sing.audio);
    G.unease.set(0.08);
    const fade = setTimeout(() => { if (G.unease) G.unease.stop(1.4, 3.4); }, 1600); // (the heartbeat gone at 3.0 s; the ring sliding away, its room with it, until about 5.6 s)
    // The drone, fetched now, comes in when the menu starts coming apart
    // (unravel), there for as long as this first visit lasts (user).
    G.drone = createDrone(sing && sing.audio);
    return () => {
      clearTimeout(fade);
      if (G.drone) G.drone.stop(1.2);
      G.timers.forEach((id) => { clearTimeout(id); clearInterval(id); });
      if (G.unease) G.unease.stop(0.8);
    };
  }, []);

  /* Once it starts coming apart it plays out to the end (user: too many
     taps, or taps in the wrong places, made it go away too quickly). The
     coming-apart menu lets touches through to its backdrop, and a tap
     there used to shut it on the spot, straight to the card. Now, from
     the menu opening by itself to the card, touches are held: nothing
     shuts it, opens another or turns the sphere. */
  React.useEffect(() => {
    const hold = (e) => {
      if (!g.current.holding || shown.current) return;
      const el = e.target;
      if (el && el.closest && el.closest(".ec-lost")) return;
      e.stopImmediatePropagation(); e.stopPropagation();
      if (e.cancelable) e.preventDefault();
    };
    const EV = ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "contextmenu"];
    EV.forEach((ev) => window.addEventListener(ev, hold, true));
    return () => EV.forEach((ev) => window.removeEventListener(ev, hold, true));
  }, []);

  // Every touch counts (toward the menu coming apart).
  React.useEffect(() => {
    const onDown = (e) => {
      if (e.target && e.target.closest && e.target.closest(".ec-lost")) return;
      const G = g.current;
      G.taps += 1;
      if (stageRef.current === "overlay") G.menuTaps += 1;
      if (G.menuTaps >= 3 || G.taps >= 8) unravelRef.current();
    };
    window.addEventListener("pointerdown", onDown, true);
    return () => window.removeEventListener("pointerdown", onDown, true);
  }, []);

  // Begin Game on this first visit doesn't begin: the menu comes apart
  // instead (the hand has to be seen first; after it, the way out).
  React.useEffect(() => {
    const block = (e) => {
      if (shown.current || !(e.target && e.target.closest && e.target.closest('[data-testid="singularity-begin-game"]'))) return;
      e.stopImmediatePropagation(); e.stopPropagation();
      if (e.cancelable) e.preventDefault();
      if (e.type === "click") unravelRef.current();
    };
    const EV = ["pointerdown", "pointerup", "click"];
    EV.forEach((ev) => window.addEventListener(ev, block, true));
    return () => EV.forEach((ev) => window.removeEventListener(ev, block, true));
  }, []);

  // A menu open a while (a category's, or the summary): it comes apart.
  React.useEffect(() => {
    if ((stage !== "overlay" && stage !== "summary") || g.current.gone) return undefined;
    const ms = typeof window.__EC_TEST_UNRAVEL_MS__ === "number" ? window.__EC_TEST_UNRAVEL_MS__ : UNRAVEL_MS;
    const id = setTimeout(() => unravelRef.current(), ms);
    return () => clearTimeout(id);
  }, [stage]);

  // The clock: anything touched or pressed on the sphere starts it again.
  React.useEffect(() => {
    if (lost) return undefined;
    const ms = typeof window.__EC_TEST_LOST_MS__ === "number" ? window.__EC_TEST_LOST_MS__ : LOST_MS;
    let id = 0;
    const arm = () => { clearTimeout(id); id = setTimeout(() => unravelRef.current(), ms); };
    const EV = ["pointerdown", "keydown", "wheel"];
    EV.forEach((e) => window.addEventListener(e, arm, true));
    arm();
    return () => { clearTimeout(id); EV.forEach((e) => window.removeEventListener(e, arm, true)); };
  }, [lost]);
  // The card, once up, stays until "I want out of here" is
  // pressed (user: a tap anywhere else used to put it away). A tap off it
  // lands on the shield behind it and makes its button pulse.
  const [nudge, setNudge] = React.useState(0);
  React.useEffect(() => {
    if (!nudge) return undefined;
    const id = setTimeout(() => setNudge(0), 700);
    return () => clearTimeout(id);
  }, [nudge]);
  // Escape doesn't leave on this visit (the card is the way out): taken
  // here, ahead of the sphere's own Escape, unless a rules card or the
  // piece viewer is open over it and wants it for itself.
  React.useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      if (document.querySelector('[data-testid="piece-viewer"]') || document.querySelector('[data-testid="info-overlay"][data-open="true"]')) return;
      // (The too-many-pieces pop-up takes it, to put itself away.)
      if (document.querySelector('[data-testid="singularity-fit-alert"]')) return;
      e.stopImmediatePropagation(); e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
  // The card's top, for the sphere to slide up clear of it (sphereRest).
  React.useEffect(() => {
    if (!card || !sing) return undefined;
    const mark = () => { const el = document.querySelector(".ec-lost"); sing.lostCardTop = el ? el.getBoundingClientRect().top : null; };
    mark();
    window.addEventListener("resize", mark);
    return () => { window.removeEventListener("resize", mark); sing.lostCardTop = null; };
  }, [card]);
  if (!card) return null;
  const swallow = (e) => { e.stopPropagation(); if (e.cancelable) e.preventDefault(); };
  return h(React.Fragment, null,
    h("div", {
      className: "ec-lost-shield", "data-testid": "singularity-lost-shield", "aria-hidden": "true",
      onPointerDown: (e) => { swallow(e); setNudge((n) => n + 1); },
      onPointerUp: swallow, onClick: swallow, onWheel: (e) => e.stopPropagation(), onContextMenu: swallow,
    }),
    h("div", { className: "ec-lost", "data-testid": "singularity-lost", role: "dialog", "aria-modal": "true", "aria-label": "Lost in the Singularity", onPointerDown: (e) => e.stopPropagation() },
    h("div", { className: "l1" }, "Wait… where am I?"),
    // (user's words, spacing and all)
    h("div", { className: "l2", style: { whiteSpace: "pre-wrap" } }, "My hand......!   Wha.........?!"),
    h("div", { className: "l3" }, "I can see straight through it…"),
    h("div", { className: "row" },
      h("div", { className: "hand", "aria-hidden": "true" },
        h("img", { className: "wire", src: lostHandWireUrl, alt: "", draggable: false }),
        h("img", { className: "skin", src: lostHandSkinUrl, alt: "", draggable: false })),
      h("button", { type: "button", "data-testid": "singularity-lost-out", className: nudge ? "nudge" : undefined, key: `out-${nudge}`, onClick: (e) => { e.stopPropagation(); onExit(); } }, "I want out of here"))));
}

function renderBackButton(exitSingularity) {
  return createElement(BackButton, { key: "singularity-back", onExit: exitSingularity });
}

/* Missing Squares first, then Black Hole Squares avoiding them — both
   against the pieces actually on the board. `prev` (a replay's last
   placement) is kept when still clear of every piece, so a persisted
   layout stays put game to game; otherwise it re-resolves. */
function resolvePairedSquares(sel, laws, placedPieces, prev) {
  const { rows, cols } = getBoardDimensions();
  const clear = (list) => list.length > 0 && list.every((q) => !cellOccupied(placedPieces, q.row, q.col));
  const missing = sel.topologies.missingSquares
    ? (prev && clear(prev.missing) ? prev.missing : buildMissingSquaresPlacement(sel, rows, cols, placedPieces))
    : [];
  const holesClear = (list) => clear(list) && !list.some((h) => missing.some((m) => m.row === h.row && m.col === h.col));
  const holes = laws.blackHoleSquares
    ? (prev && holesClear(prev.holes) ? prev.holes : buildBlackHolePlacement(sel, rows, cols, placedPieces, missing))
    : [];
  return { missing, holes };
}

export function useSingularityPhase({
  three, audio,
  aiPlayer, selectOpponent, aiDifficulty, setAiDifficulty, AI_DIFFICULTY,
  busy, aiThinking, triggerBeginGame, applyMatterRoster,
  // The setup's Starting position, the chassis's (MATTER's Setup).
  startByHand, onStartByHand, ownHalf, onToggleOwnHalf,
  // Black Hole Squares LAW — see finalizeSingularityBegin below.
  pieces, setBlackHoles,
  // Missing Squares TOPOLOGIES option — same reasoning, see
  // finalizeSingularityBegin below.
  setMissingSquares,
  // The specials snapshot's setter (the chassis's currentVariants) — see
  // finalizeSingularityBegin.
  setCurrentVariants,
  // TOPOLOGIES board resize — see finalizeSingularityBegin.
  applyBoardResize,
}) {
  const [phase, setPhase] = React.useState(PHASES.IDLE);
  // Whether this is the very first time in the sphere (read before the
  // line below marks it seen): the story's first visit gets a way out if
  // it lingers (LostNudge).
  const firstVisitRef = React.useRef(null);
  if (phase === PHASES.SPHERE && firstVisitRef.current === null) firstVisitRef.current = !singularitySeen();
  // The sphere's first opening unlocks the extras everywhere (engine/journey.js).
  React.useEffect(() => { if (phase === PHASES.SPHERE) markSingularitySeen(); }, [phase]);
  const blackDivRef = React.useRef(null);
  const tollTimerRef = React.useRef(null); // the toll -> collapse handoff timer
  const phaseSetterRef = React.useRef(setPhase);
  phaseSetterRef.current = setPhase;
  const dragStateRef = React.useRef({ lastX: 0, lastY: 0, lastT: 0, moved: 0 });

  // Forces the one re-render the DOM overlays (category checkboxes,
  // drum rollers, the summary menu) need after a plain mutation of
  // t.singularity's own fields — see the module comment above these
  // widgets. Stashed on the bridge object itself (mirroring
  // t.singularity.setPhase just below) so plain functions outside this
  // hook's closure (renderCategoryOverlay et al.) can reach it too.
  const [, setRenderTick] = React.useState(0);
  const bumpRef = React.useRef(() => {});
  bumpRef.current = () => setRenderTick((n) => n + 1);
  const bridge = three && three.current;
  if (bridge) {
    bridge.singularity = bridge.singularity || {};
    bridge.singularity.bump = () => bumpRef.current();
    // (For MATTER's Setup, outside this hook: the Starting position.)
    bridge.singularity.startCtl = onStartByHand ? { byHand: !!startByHand, set: onStartByHand, half: !!ownHalf, toggleHalf: onToggleOwnHalf } : null;
  }

  // startCollapse (below) is what actually wires the bridge object onto
  // three.current — not a mount-time effect here, deliberately: this
  // hook's own effects run (in React's per-component ordering) before
  // the chassis's scene-setup effect that assigns three.current its
  // real value, so anything written here at mount time would land on
  // the ref's placeholder object and be discarded when the chassis
  // replaces it. startCollapse runs long after mount (on a real user
  // gesture), by which point three.current is already the final object,
  // so it re-establishes every bridge field fresh each time rather than
  // relying on an earlier write surviving.
  /* The bell-toll lead-in the SINGULARITY invite click fires (see
     themes/futuris.js's commitSingularity): the cathedral bell tolls, a
     drone begins building, and a black curtain fades up over the
     still-visible board across SINGULARITY_TOLL_MS. When it's fully
     black, startCollapse takes over — and immediately fades the curtain
     back out so the collapse warp is what re-emerges from the dark,
     matching the user's "2s black -> then the collapse animation". */
  function startSingularityToll() {
    const t = three && three.current;
    if (!t) return;
    t.singularity = t.singularity || {};
    t.singularity.phase = PHASES.TOLLING;
    t.singularity.audio = audio;
    t.singularity.blackDivRef = blackDivRef;
    t.singularity.setPhase = (p) => phaseSetterRef.current(p);
    // The single enormous funereal toll, plus a drone that swells under
    // it for the whole lead-in (the collapse roar joins at startCollapse;
    // all three hard-cut together at the event horizon).
    if (audio.playSingularityBell) audio.playSingularityBell();
    if (audio.startSingularityHum) {
      audio.startSingularityHum();
      const humStart = performance.now();
      const humStep = () => {
        if (!t.singularity || t.singularity.phase !== PHASES.TOLLING) return;
        const p = Math.min(1, (performance.now() - humStart) / SINGULARITY_TOLL_MS);
        if (audio.updateSingularityHum) audio.updateSingularityHum(p);
        if (p < 1) requestAnimationFrame(humStep);
      };
      requestAnimationFrame(humStep);
    }
    setPhase(PHASES.TOLLING);
    /* The collapse made ready while the bell tolls and the curtain comes
       down, not on its own first frame: its objects built and its shaders
       compiled now (renderer.compile), so the fall doesn't open on a frame
       that takes seconds on a slow machine's graphics (see
       COLLAPSE_STEP_MAX_MS). The toll's sound is the audio thread's,
       already playing, and the curtain's fade the compositor's: a long
       frame here is neither heard nor seen. (Two frames on, past React's
       commit of the overlay.) */
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const tt = three && three.current;
      if (!tt || !tt.singularity || tt.singularity.phase !== PHASES.TOLLING) return;
      try {
        ensureSingularityObjects(tt);
        if (tt.renderer && tt.scene && tt.camera) tt.renderer.compile(tt.scene, tt.camera);
      } catch (e) { /* built on the collapse's first frame, as before */ }
    }));
    // The black curtain only exists once the overlay has mounted for the
    // TOLLING phase — wait a frame (two, to be safe past React's commit)
    // before driving its fade so the transition actually takes.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (blackDivRef.current) {
        blackDivRef.current.style.transition = `opacity ${SINGULARITY_TOLL_MS}ms ease-in`;
        blackDivRef.current.style.opacity = "1";
      }
    }));
    clearTimeout(tollTimerRef.current);
    tollTimerRef.current = setTimeout(() => {
      tollTimerRef.current = null;
      startCollapse();
    }, SINGULARITY_TOLL_MS);
  }

  function startCollapse() {
    const t = three && three.current;
    if (!t) return;
    t.singularity = t.singularity || {};
    t.singularity.phase = PHASES.COLLAPSING;
    t.singularity.collapseStartedAt = performance.now();
    t.singularity.collapseTickAt = t.singularity.collapseStartedAt;
    t.singularity.collapseRun = (t.singularity.collapseRun || 0) + 1;
    // If we arrived from the toll the curtain is fully black — fade it
    // back out so the collapsing board re-emerges from the dark rather
    // than the whole warp happening unseen behind an opaque curtain.
    if (blackDivRef.current) {
      blackDivRef.current.style.transition = "opacity 650ms ease-out";
      blackDivRef.current.style.opacity = "0";
    }
    t.singularity.lastTickAt = null;
    t.singularity.dragVelocity = { x: 0, y: 0 };
    t.singularity.dragTargetVelocity = { x: 0, y: 0 };
    t.singularity.dragging = false;
    t.singularity.audio = audio;
    t.singularity.blackDivRef = blackDivRef;
    t.singularity.setPhase = (p) => phaseSetterRef.current(p);
    // Every fresh entry starts back at the root labels with a clean
    // slate — see teardownSingularityScene's matching reset on exit.
    // A fresh random MATTER/LAWS/TOPOLOGIES arrangement too, so which
    // menu greets the player (and where the other two sit) isn't the
    // same every time.
    t.singularity.rootLabels = shuffleRootLabels();
    t.singularity.sphereMenuStage = "labels";
    t.singularity.activeCategory = null;
    t.singularity.selections = createDefaultSelections();
    t.singularity.tapTimestamps = [];
    t.singularity.labelsDirty = true;
    t.singularity.blackHolePicker = false;
    t.singularity.blackHolePickConfirm = null;
    t.singularity.missingSquaresPicker = false;
    t.singularity.missingSquaresPickConfirm = null;
    t.singularity.configHover = null;
    t.singularity.configNotice = null;
    t.singularity.configPendingDelete = null;
    t.singularity.loadedConfigName = null;
    // The roar layer runs alongside the hum for the whole collapse; the
    // hard cut stops it along with everything else.
    audio.startSingularityCollapseRoar();
    setPhase(PHASES.COLLAPSING);
  }

  /* RECONFIGURE entry point for the Win -> New Game dialog (see chassis's
     handleReset/resetGame and t.reconfigureSingularitySetup below): jumps
     straight to the sphere's root-label stage, pre-populated with a prior
     game's selections, skipping the discovery gesture AND the whole
     toll/collapse/blackout cinematic -- the player just finished a
     Singularity game and explicitly asked to reconfigure it, so the
     ceremony of "discovering" the sphere again would be pointless friction
     rather than payoff. Deliberately replicates only the END STATE the
     normal collapsing->blackout->sphere path leaves behind (board hidden,
     audio silent, chrome sucked away, phase SPHERE) rather than animating
     through it -- see advanceSingularityScene's own chrome-suction block
     for the one matching snap this needs on the far side. */
  function enterSphereDirect(prefilledSelections) {
    const t = three && three.current;
    if (!t) return;
    t.singularity = t.singularity || {};
    const s = t.singularity;
    s.audio = audio;
    s.blackDivRef = blackDivRef;
    s.setPhase = (p) => phaseSetterRef.current(p);
    s.lastTickAt = null;
    s.dragVelocity = { x: 0, y: 0 };
    s.dragTargetVelocity = { x: 0, y: 0 };
    s.dragging = false;
    s.pulsePhase = 0;
    s.collapseItems = null;
    // Same fresh-arrangement/root-labels reset startCollapse gives a
    // discovery visit -- reconfiguring shouldn't always land on the same
    // MATTER/LAWS/TOPOLOGIES layout either.
    s.rootLabels = shuffleRootLabels();
    s.sphereMenuStage = "labels";
    s.activeCategory = null;
    s.selections = prefilledSelections
      ? JSON.parse(JSON.stringify(prefilledSelections))
      : createDefaultSelections();
    s.tapTimestamps = [];
    s.labelsDirty = true;
    s.blackHolePicker = false;
    s.blackHolePickConfirm = null;
    s.missingSquaresPicker = false;
    s.missingSquaresPickConfirm = null;
    s.configHover = null;
    s.configNotice = null;
    s.configPendingDelete = null;
    s.loadedConfigName = null;
    // No collapse ran to hide the board or cut the audio -- do both
    // directly, landing in exactly the state the collapsing->blackout
    // edge produces on the normal path (see advanceSingularityScene).
    if (t.boardGroup) t.boardGroup.visible = false;
    resetCameraRoll(t);
    audio.cutSingularityAudioToSilence();
    if (blackDivRef.current) {
      blackDivRef.current.style.transition = "none";
      blackDivRef.current.style.opacity = "0";
    }
    // Faces the sphere toward the camera immediately, the same raycast
    // the blackout->sphere transition performs once the camera has
    // settled back to its resting position (already true here -- no
    // collapse camera roll ran to unsettle it).
    faceSphereNorthPole(t, s);
    // Lets the next tick's chrome-suction block (advanceSingularityScene)
    // know this is a fresh, not-yet-hidden arrival so it snaps the
    // masthead/dock straight to their fully-sucked-away end state -- see
    // that block's own comment.
    s.chromeHidden = false;
    s.phase = PHASES.SPHERE;
    setPhase(PHASES.SPHERE);
  }

  function exitSingularity() {
    // Cancel a pending toll->collapse handoff so an Escape during the
    // lead-in doesn't fire the collapse a beat after we've bailed out.
    clearTimeout(tollTimerRef.current);
    tollTimerRef.current = null;
    const t = three && three.current;
    if (t) {
      teardownSingularityScene(t);
      if (t.boardGroup) t.boardGroup.visible = true;
      if (t.singularity) t.singularity.phase = PHASES.IDLE;
    }
    /* Escaping mid-collapse has to kill the hum and the roar, which are
       still running — only the event-horizon cut stops them on the
       normal path, and it hasn't happened yet. Cutting first and then
       restoring the master level does both jobs regardless of which
       phase the exit came from. This is also the path a real triple-tap
       finalize takes (see finalizeSingularityBegin below) — resuming
       audio here is exactly "audio only returns once a game has
       actually begun" per the design doc, whether that's an Escape
       abandoning the whole thing or a real Begin Game commit. */
    audio.cutSingularityAudioToSilence();
    audio.resumeAudioAfterSingularity();
    setPhase(PHASES.IDLE);
  }

  // The summary menu's real BEGIN GAME button: fire the exact same
  // game-start path the dock's own Begin Game button does (Opponent/AI
  // were already applied live as they were picked, via the real
  // selectOpponent/setAiDifficulty setters below), then tear the
  // cinematic down so what's left is an already-armed game, not a
  // fresh, untouched setup screen. LAWS/MATTER/TOPOLOGIES' own
  // selections are NOT threaded any further than this summary — see
  // the module header for why this pass stops at "real selections,
  // real menu" rather than also building the rules/board-resize
  // engines behind them.
  function finalizeSingularityBegin() {
    // (Only pieces that fit: Begin is off until they do, matterFits.)
    const t0 = three && three.current;
    const sel0 = t0 && t0.singularity && t0.singularity.selections;
    if (sel0 && !matterFits(sel0, sel0.topologies.cols, matterDepth(sel0, t0.singularity.startCtl))) return;
    // Marks the game about to start as Singularity-originated — read by
    // themes/futuris.js's own board-FX tick (applySingularityBoardPalette)
    // for as long as this game is active, and cleared only by the chassis's
    // "Reset rules" control now (see deactivateSingularityBoardFx). Set
    // before triggerBeginGame so the retint is already in place the instant
    // the board becomes visible, not one frame later.
    const t = three && three.current;
    if (t) t.singularityGameActive = true;
    const liveSel = t && t.singularity && t.singularity.selections;
    if (liveSel) {
      // Snapshot the selections so a later New Game replays THIS game's
      // setup even if the sphere is reopened and fiddled with without
      // beginning again — selections are plain data, so a JSON clone is a
      // safe deep copy.
      const sel = JSON.parse(JSON.stringify(liveSel));
      const matterActive = isCategoryActive("matter", sel);

      // TOPOLOGIES first: board size must be applied before any pieces or
      // holes, since piece placement and hole placement both read the live
      // engine dimensions. Still awaiting Begin here, so the plate rebuild
      // + camera refit runs while the board is hidden.
      if (applyBoardResize) applyBoardResize(sel.topologies.rows, sel.topologies.cols);
      // MATTER's chosen roster (custom counts of the five originals; the
      // two rectangular new types) placed via the same Anomaly generator
      // the plain button uses. Randomized only when the player opted in or
      // customized — a plain default game keeps the standard formation.
      // A randomized opening is placed around the spots already chosen on
      // the sphere (hand-picked or rolled), so what was shown is what plays.
      const chosenSpots = [
        ...(sel.topologies.missingSquares ? sel.missingSquare.spots.map((p) => ({ row: p.row, col: p.col })) : []),
        ...(sel.laws.blackHoleSquares ? pairedSpots(sel, "blackHole").map((p) => ({ row: p.row, col: p.col })) : []),
      ];
      // LAWS: the sphere's checkboxes are plain booleans shaped like
      // ACTIVE_LAWS; this is where they actually take effect (and get
      // forwarded to the AI worker via setActiveLaws' shared mechanism).
      // Before the pieces are set out: a random opening is checked against
      // the laws it will be played under (engine/anomaly.js).
      const laws = setActiveLaws(lawsForEngine(sel));
      // How deep they're laid out: through the half with Anywhere In Your
      // Half; else the home rows, or as deep as an army to be placed by hand
      // needs (a New Game reads Place pieces manually as it is then).
      const depthNow = () => matterLayoutDepth(sel, t.singularity && t.singularity.startCtl);
      const placedPieces = (applyMatterRoster && applyMatterRoster(sel.matter, matterActive, chosenSpots, depthNow())) || pieces;
      // Missing Squares: resolved BEFORE Black Hole Squares below so the
      // two never land on the same cell — whichever is active second
      // treats the first's placement as reserved too (buildBlackHole-
      // Placement's own avoid param). Set on both the engine module state
      // and the chassis React copy from the same list, so enforced == drawn.
      // Placed against the pieces actually just placed (placedPieces), not
      // the render-time `pieces` — so no piece ever starts on one.
      const { missing, holes } = resolvePairedSquares(sel, laws, placedPieces, null);
      setActiveMissingSquares(missing);
      if (setMissingSquares) setMissingSquares(missing);
      // Black Hole Squares: ON always means the two-hole wormhole version.
      // Resolved ONCE here and reused on replay so the layout stays
      // identical game to game. Set on both the engine module state and the
      // chassis React copy from the same list, so enforced == drawn.
      setActiveBlackHoles(holes);
      if (setBlackHoles) setBlackHoles(holes);
      // Snapshot the active specials (the New Game card's line, and the
      // signal the chassis uses to show its Reset rules control — a null
      // snapshot means a plain game).
      const variants = buildVariantsSnapshot(sel);
      if (setCurrentVariants) setCurrentVariants(variants);

      // Register a replay of exactly this setup on three.current so the
      // chassis (a different module) can re-run it when New Game persists
      // the Singularity rules instead of resetting to a vanilla game — see
      // handleReset's keepSingularity branch. Board size + roster are
      // re-derived each time (a fresh, possibly re-randomized opening),
      // while the resolved missing squares/holes/variants are reused
      // verbatim.
      let lastSquares = { missing, holes };
      t.reapplySingularitySetup = () => {
        t.singularityGameActive = true;
        if (applyBoardResize) applyBoardResize(sel.topologies.rows, sel.topologies.cols);
        // A re-randomized opening avoids the previous squares; if a piece
        // still lands on one (e.g. the fixed formation), they re-resolve.
        const replayLaws = setActiveLaws(lawsForEngine(sel));
        const replayPieces =
          (applyMatterRoster && applyMatterRoster(sel.matter, matterActive, [...lastSquares.missing, ...lastSquares.holes], depthNow())) || pieces;
        lastSquares = resolvePairedSquares(sel, replayLaws, replayPieces, lastSquares);
        setActiveMissingSquares(lastSquares.missing);
        if (setMissingSquares) setMissingSquares(lastSquares.missing);
        setActiveBlackHoles(lastSquares.holes);
        if (setBlackHoles) setBlackHoles(lastSquares.holes);
        if (setCurrentVariants) setCurrentVariants(variants);
      };
      // The Win -> New Game dialog's RECONFIGURE path: re-enters the
      // sphere pre-populated with THIS game's real, structured selections
      // (sel itself -- not buildVariantsSnapshot's lossy display strings,
      // which is all setCurrentVariants above ever gets). The chassis
      // calls resetGame(false) (a vanilla reset back to pre-game setup)
      // immediately before this, so the sphere opens over a clean board
      // rather than the just-finished one.
      t.reconfigureSingularitySetup = () => enterSphereDirect(sel);
      // The choices the game began with, for keeping as a preset (the
      // chassis's setupNow; themes/presets.js).
      t.customSetup = fromSphere(sel);
    }
    if (triggerBeginGame) triggerBeginGame();
    exitSingularity();
  }

  React.useEffect(() => {
    if (phase === PHASES.IDLE) return;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      // A rules card or the piece viewer open over the sphere takes this
      // Escape for itself.
      if (document.querySelector('[data-testid="piece-viewer"]')) return;
      if (document.querySelector('[data-testid="info-overlay"][data-open="true"]')) return;
      exitSingularity();
    };
    window.addEventListener("keydown", onKey);
    // ABOUT's "The original El Cabeza" link (chassis/RulesCards.jsx
    // PLAY_ORIGINAL_EVENT) leaves the sphere too.
    const onOriginal = () => exitSingularity();
    window.addEventListener("el-cabeza:play-original", onOriginal);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("el-cabeza:play-original", onOriginal);
    };
  }, [phase]);

  // Drag-rotate the sphere — a direct port of the dock-piece pointer
  // pattern (chassis/ElCabeza3D.jsx), retargeted at the sphere group's
  // own rotation. Live velocity is stashed on t.singularity so the tick
  // (in mountAmbientEffects, a different closure) can decay it each
  // frame when not actively dragging. Only active while still browsing
  // the root labels — once an overlay or the summary menu is showing,
  // their own DOM stops propagation before it ever reaches here (belt),
  // and this stage check is the suspenders.
  // A tap (as opposed to a drag) under this much total pointer movement
  // either opens a category (hit a root label) or counts toward the
  // triple-tap-to-finalize gesture (hit bare sphere) — see
  // handleSphereTap. Kept exactly equal to DRAG_DEAD_ZONE_PX: anything
  // under it neither rotates the sphere nor fails to count as a tap,
  // so there's no gap where a touch can wobble the sphere yet still
  // resolve as a tap.
  const TAP_MOVE_THRESHOLD_PX = DRAG_DEAD_ZONE_PX;

  function handlePointerDown(ev) {
    const t = three && three.current;
    if (!t || !t.singularity || t.singularity.phase !== PHASES.SPHERE) return;
    if (t.singularity.sphereMenuStage !== "labels") return;
    t.singularity.dragging = true;
    t.singularity.dragTargetVelocity = { x: 0, y: 0 };
    dragStateRef.current = { lastX: ev.clientX, lastY: ev.clientY, lastT: performance.now(), moved: 0 };
  }
  // Hovering the south-pole CONFIGURATIONS label (mouse only — touch has
  // no hover; its overlay subtitle carries the same "saved presets" hint).
  function updateConfigHover(t, ev) {
    const s = t.singularity;
    const sphere = s.sphere;
    let hover = null;
    if (ev.pointerType === "mouse" && s.phase === PHASES.SPHERE && s.sphereMenuStage === "labels" && sphere && sphere.configLabel && t.raycaster) {
      t.pointer.set((ev.clientX / window.innerWidth) * 2 - 1, -(ev.clientY / window.innerHeight) * 2 + 1);
      t.raycaster.setFromCamera(t.pointer, t.camera);
      if (t.raycaster.intersectObject(sphere.configLabel.mesh).length) hover = { x: ev.clientX, y: ev.clientY };
    }
    const was = s.configHover;
    s.configHover = hover;
    if (!!was !== !!hover || (hover && was && (Math.abs(was.x - hover.x) > 6 || Math.abs(was.y - hover.y) > 6))) s.bump();
  }

  function handlePointerMove(ev) {
    const t = three && three.current;
    if (t && t.singularity && !t.singularity.dragging) updateConfigHover(t, ev);
    if (!t || !t.singularity || !t.singularity.dragging) return;
    const drag = dragStateRef.current;
    const now = performance.now();
    const dt = Math.max((now - drag.lastT) / 1000, 1 / 120);
    const dx = ev.clientX - drag.lastX;
    const dy = ev.clientY - drag.lastY;
    const moved = drag.moved + Math.abs(dx) + Math.abs(dy);
    dragStateRef.current = { lastX: ev.clientX, lastY: ev.clientY, lastT: now, moved };
    // Dead zone: the first several px of a drag don't rotate anything,
    // so an unsteady touch-down doesn't visibly nudge the sphere. Once
    // past it, every further px counts — this only ever suppresses the
    // very start of a gesture, not ongoing sensitivity (that's
    // DRAG_VELOCITY_SMOOTHING's job, applied every frame in
    // updateSphereVisuals).
    if (moved < DRAG_DEAD_ZONE_PX) { t.singularity.dragTargetVelocity = { x: 0, y: 0 }; return; }
    /* Time-normalized "speed physics" — the same pattern the dock-piece
       preview this was ported from actually uses (chassis/ElCabeza3D.jsx,
       (dx * sensitivity) / dt), NOT a plain delta*scale. That distinction
       matters here specifically: a naive delta*scale reads the raw size
       of whatever pointermove event happened to fire, and touch input
       can coalesce a fast real swipe into one single large-delta event —
       which would otherwise read as one enormous one-frame "velocity."
       Dividing by dt makes this genuine speed, robust to however few or
       many events the browser chose to deliver. This is only the
       TARGET the sphere's actual velocity eases toward each frame
       (updateSphereVisuals) — it is not applied to rotation directly
       here, which is what made every raw pointer event feel instant
       and twitchy before. */
    t.singularity.dragTargetVelocity = {
      x: (dy * DRAG_ROTATE_SENSITIVITY) / dt,
      y: (dx * DRAG_ROTATE_SENSITIVITY) / dt,
    };
  }
  function handlePointerUp(ev) {
    const t = three && three.current;
    if (!t || !t.singularity) return;
    const wasTap = ev && ev.type === "pointerup" && dragStateRef.current.moved < TAP_MOVE_THRESHOLD_PX;
    t.singularity.dragging = false;
    if (wasTap && t.singularity.sphereMenuStage === "labels") handleSphereTap(t, ev.clientX, ev.clientY);
  }

  // Opening a category is a real state transition (labels -> overlay),
  // not just a texture redraw — see renderCategoryOverlay for the DOM
  // side of it.
  function openCategoryOverlay(t, category) {
    const s = t.singularity;
    s.activeCategory = category;
    s.overlayMore = false; // (measured as it draws)
    s.sphereMenuStage = "overlay";
    s.tapTimestamps = [];
    s.configHover = null;
    // Any edit path invalidates "you're looking at configuration X".
    if (category !== "configurations") s.loadedConfigName = null;
    // Ghost-touch guard (see renderCategoryOverlay's capture handlers):
    // the tap that opened this overlay fires a trailing `click` once the
    // panel has rendered under the finger, which would otherwise toggle
    // whatever control landed there. That ghost click has NO preceding
    // pointerdown on the overlay (the opening press was on the sphere), so
    // start "hasn't seen a fresh press yet" and only let a click through
    // once a real pointerdown has landed on the overlay.
    s.categorySawPointerDown = false;
    s.bump();
  }
  // Test-only: a category opened as a tap on its label would (the sphere
  // can come up turned any way).
  if (typeof window !== "undefined" && window.__EC_TEST_HOOKS__) {
    window.__EC_TEST_OPEN_CATEGORY__ = (category) => {
      const t = three && three.current;
      if (!t || !t.singularity || t.singularity.sphereMenuStage !== "labels") return false;
      openCategoryOverlay(t, category);
      return true;
    };
  }

  // Three quick taps on BARE sphere (i.e. not on a root label — see
  // categoryAtUv/handleSphereTap) finalize every selection and reveal
  // the summary menu. Deliberately gated on landing outside a label's
  // own hit region rather than counted regardless of where the tap
  // lands: a label tap already has its own immediate, unambiguous
  // meaning (open that category), so routing it into a timing-based
  // triple-tap counter instead would make the two gestures race each
  // other. The gaps between labels are exactly the "bare sphere" this
  // gesture is meant to live on.
  const TRIPLE_TAP_WINDOW_MS = 650;
  function registerBareTap(t) {
    const s = t.singularity;
    const now = performance.now();
    s.tapTimestamps = (s.tapTimestamps || []).filter((ts) => now - ts < TRIPLE_TAP_WINDOW_MS);
    s.tapTimestamps.push(now);
    if (s.tapTimestamps.length >= 3) {
      s.tapTimestamps = [];
      s.sphereMenuStage = "summary";
      s.bump();
    }
  }

  // Raycasts the real, currently-rotated sphere geometry (not a flat
  // screen-space hitbox) using the same raycaster/pointer objects the
  // chassis already keeps on three.current for its own piece-picking —
  // this is what makes a label's hit-test agree with wherever it
  // actually is after however much dragging has happened.
  function handleSphereTap(t, clientX, clientY) {
    const sphere = t.singularity.sphere;
    if (!t.raycaster || !t.pointer || !t.camera || !sphere) return;
    t.pointer.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    t.raycaster.setFromCamera(t.pointer, t.camera);
    // The south-pole CONFIGURATIONS label sits just outside the sphere's
    // surface, so it's tested first.
    if (sphere.configLabel && t.raycaster.intersectObject(sphere.configLabel.mesh).length) {
      openCategoryOverlay(t, "configurations");
      audio.playSelect();
      return;
    }
    const hits = t.raycaster.intersectObject(sphere.mesh);
    if (!hits.length || !hits[0].uv) return;
    const category = categoryAtUv(hits[0].uv, t.singularity.rootLabels);
    if (category) {
      openCategoryOverlay(t, category);
      audio.playSelect();
    } else {
      registerBareTap(t);
    }
  }

  return {
    singularityPhase: phase,
    singularityFirstVisit: !!firstVisitRef.current,
    startSingularityToll,
    startCollapse,
    exitSingularity,
    finalizeSingularityBegin,
    blackDivRef,
    handleSingularityPointerDown: handlePointerDown,
    handleSingularityPointerMove: handlePointerMove,
    handleSingularityPointerUp: handlePointerUp,
    // Passed straight through so renderCategoryOverlay/renderSummaryPanel
    // (plain functions, not part of this hook's own closure) can read
    // the live bridge object and drive the real Opponent/AI/Begin Game
    // controls — see their own comments.
    three,
    aiPlayer, selectOpponent, aiDifficulty, setAiDifficulty, AI_DIFFICULTY, busy, aiThinking,
  };
}

export function renderSingularityOverlay(setupExtras) {
  if (!setupExtras) return null;
  const {
    singularityPhase: phase,
    exitSingularity,
    blackDivRef,
    handleSingularityPointerDown,
    handleSingularityPointerMove,
    handleSingularityPointerUp,
    three,
  } = setupExtras;
  if (!phase || phase === PHASES.IDLE) return null;
  const h = createElement;
  const t = three && three.current;
  const stage = t && t.singularity ? t.singularity.sphereMenuStage : "labels";
  // Too many pieces for the board (user: "there needs to be a pop-up"):
  // up when a change stops them fitting (not on the way in), away when
  // they fit; Begin Game brings it too (fit-alert.js).
  const sing = phase === PHASES.SPHERE && t && t.singularity && t.singularity.selections ? t.singularity : null;
  const fitProblem = sing ? matterProblem(sing.selections, sing.startCtl) : null;
  if (sing) {
    if (fitProblem && sing.fitWas === true) sing.fitAlert = true;
    if (!fitProblem) sing.fitAlert = false;
    sing.fitWas = !fitProblem;
  }

  return h(
    "div",
    {
      "data-testid": "singularity-overlay",
      "data-singularity-phase": phase,
      "data-singularity-stage": phase === PHASES.SPHERE ? stage : undefined,
      style: {
        position: "fixed",
        inset: 0,
        zIndex: 2000,
        // Nothing to interact with during collapse/blackout — letting
        // pointer events pass through would be harmless anyway (the
        // board is about to be hidden), but capturing them from the
        // sphere phase onward is what keeps the chassis's own
        // orbit-drag/wheel handlers from firing underneath, with zero
        // chassis changes: this div simply sits in front of the main
        // canvas in DOM stacking order.
        pointerEvents: phase === PHASES.SPHERE ? "auto" : "none",
        // Without this, a touch browser spends the first several
        // pixels of every drag deciding whether this is a page scroll
        // before recognizing it as a custom gesture at all — exactly
        // the "initial touch doesn't react, then catches up all at
        // once" feel reported against this drag. None of that
        // scroll/zoom behavior is wanted here regardless.
        touchAction: "none",
      },
      // Stops this from also bubbling to the chassis's document-level
      // "pointerdown outside the dock card" listener (see the fix in
      // the info-popup this overlay replaces) — same reasoning, same
      // fix, applied here too.
      onPointerDown: (e) => {
        e.stopPropagation();
        handleSingularityPointerDown(e);
      },
      onPointerMove: handleSingularityPointerMove,
      onPointerUp: handleSingularityPointerUp,
      onPointerCancel: handleSingularityPointerUp,
    },
    h("div", {
      ref: blackDivRef,
      style: { position: "absolute", inset: 0, background: "#000", opacity: 0 },
    }),
    // BACK: out to Futuris's board; in Nova, home to the den instead
    // (setupExtras.onSingularityBack, apps/unified.jsx: its transition
    // takes the whole page, sphere and all, so the sphere isn't torn down
    // first unless it can't go). Not on the story's first visit (user):
    // the hand's card is the way out there (LostNudge). Everywhere else
    // it stays: on a touch screen it's the only way out short of
    // beginning a game.
    phase === PHASES.SPHERE && !(setupExtras.onSingularityBack && setupExtras.singularityFirstVisit) && renderBackButton(setupExtras.onSingularityBack
      ? () => { if (!setupExtras.onSingularityBack()) exitSingularity(); }
      : exitSingularity),
    // The story's first visit, lingering: the way out, lit (LostNudge).
    phase === PHASES.SPHERE && setupExtras.onSingularityBack && setupExtras.singularityFirstVisit && h(LostNudge, {
      key: "lost",
      stage,
      sing: t && t.singularity,
      onExit: () => { if (!setupExtras.onSingularityBack()) exitSingularity(); },
    }),
    phase === PHASES.SPHERE && stage === "labels" && h(LabelsHint, { key: "sphere-help" }),
    phase === PHASES.SPHERE && stage === "labels" && t && t.singularity.configHover &&
      h("div", {
        "data-testid": "config-hover-hint",
        style: {
          position: "fixed", left: t.singularity.configHover.x + 14, top: t.singularity.configHover.y + 14,
          pointerEvents: "none", zIndex: 2050,
          fontFamily: "'IBM Plex Mono', monospace", fontSize: 10.5, letterSpacing: "0.08em",
          color: "#dffaff", background: "rgba(4,10,18,0.9)", border: "1px solid rgba(102,217,255,0.45)",
          borderRadius: 3, padding: "4px 8px",
        },
      }, "saved presets"),
    phase === PHASES.SPHERE && stage === "overlay" && t && renderCategoryOverlay(t),
    phase === PHASES.SPHERE && stage === "overlay" && t && renderPairedSquarePicker(t, "blackHole"),
    phase === PHASES.SPHERE && stage === "overlay" && t && renderPairedSquarePicker(t, "missingSquare"),
    phase === PHASES.SPHERE && stage === "summary" && renderSummaryPanel(setupExtras),
    sing && sing.fitAlert && fitProblem && h(FitAlert, {
      key: "fit", problem: fitProblem, look: FUTURIS_FIT_LOOK, testid: "singularity-fit-alert",
      onClose: () => { sing.fitAlert = false; sing.bump(); },
      onWiden: (n) => { sing.selections.topologies.cols = n; rerollRandomPairedSquares(sing); sing.labelsDirty = true; sing.fitAlert = false; sing.bump(); },
      // (To MATTER, where the pieces are.)
      onTakeOut: () => { sing.fitAlert = false; sing.activeCategory = "matter"; sing.sphereMenuStage = "overlay"; sing.labelsDirty = true; sing.bump(); },
      // Or anywhere in their half: MATTER's Anywhere In Your Half (placing
      // by hand, they go where you put them), or placed by you.
      onHalfStart: sing.startCtl && sing.startCtl.byHand ? null : () => { sing.selections.matter.halfStart = true; sing.labelsDirty = true; sing.fitAlert = false; sing.bump(); },
      onPlaceInHalf: sing.startCtl ? () => { const c = sing.startCtl; if (!c.byHand) c.set(true); if (!c.half) c.toggleHalf(); sing.fitAlert = false; sing.bump(); } : null,
    })
  );
}
