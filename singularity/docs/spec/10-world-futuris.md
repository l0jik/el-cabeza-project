# 10. World: Futuris

Sources read in full: `themes/futuris.js` (7279 lines, "F"), `themes/futuris-summon.js` ("S"), `themes/futuris-summon-audio.js` ("SA"), `themes/futuris-unease.js` ("U"). Where the look depends on the host, the relevant bits of `chassis/ElCabeza3D.jsx` ("X") were looked up. `futuris-singularity.js` (the setup sphere, its collapse and its MATTER/LAWS/TOPOLOGIES screens) is NOT covered here.
Units: world units (u). 1 board square = **1.056 u**, slab margin 0.42 u, slab thickness 0.375 u, top face at y = 0, +X = columns, +Z = rows toward Light's side. Pieces are scaled 0.87 u per cube (not per square). dB filter Q values are Web Audio's (low/high-pass Q in dB).

## 0. Art direction in ten lines

1. A near-black slab of machined glass-metal hanging in an empty blue-black void. No floor, room, horizon, stars or props. [ESSENTIAL]
2. Its identity is **light drawn as line**: a cyan lattice glowing on the slab, with a soft baked halo round every line.
3. Pieces are "digital glass": smoky translucent solids with razor-thin luminous edges. You see the lattice, the back edges and other pieces through them.
4. Two sides, two temperatures: **Photon** (dark side) is black-teal glass with electric cyan edges; **Plasma** (light side) is frosted pale steel with a restrained burnt-orange edge.
5. Lighting is distant city glow, not daylight: ice-white key, faint violet fill, very low ambient, real soft shadows on the slab.
6. Mood: quiet, nocturnal, analogue machine. Vangelis / Blade Runner sub-bass; "half-heard electrical misfires".
7. Motion is rare and subtle: tiny ripples through the lattice when a piece lands, an occasional arc, an x-ray scan through some pieces every minute or so.
8. The UI is a CRT/VHS terminal: Chakra Petch display type, IBM Plex Mono labels, scanlined glyphs, occasional tears, hold-rolls and flickers on the title.
9. Restraint is the owner's constant correction: nearly every effect was dimmed, slowed or made rarer ("glitch & blink less", "reduce screen flashing, seizure-inducing animations by 30%", "must be toned down & slowed down").
10. What makes it Futuris and not generic neon: black negative space, 1 px lines, one hue per owner, and analogue decay instead of clean sci-fi UI.

Reference image: `assets/front/world-futuris.webp` (1800x1125). Pixel values measured from it, **use as the colour-match target**:

| Where | sRGB on screen | Where | sRGB on screen |
|---|---|---|---|
| background upper centre | `#141921` | Photon Opa top / front | `#15313e` / `#0f2633` |
| background left / corner | `#0f151c` / `#07080c` | Photon Flaco front | `#0d2934` |
| slab margin / front face | `#0a0f1b` / `#060911` | Plasma Opa top / front | `#98a0a6` / `#878f9a` |
| ordinary cell centre | `#0f1924` | Plasma Flaco front | `#7e8692` |
| goal cell centre | `#0f2432` | shadow on slab | `#04080b` |
| lattice crossing (peak) | `#9ac0d1` | border line (peak) | `#b8daea` |

## 1. Identity and names [ESSENTIAL]

| Item | Value | Source |
|---|---|---|
| id / name / line | `futuris` / "Futuris" / "The board in light, at the edge of the Singularity." | themes/realities.js:33 |
| Former id | `neon` (saved-world migration `neon -> futuris`) | realities.js:160 |
| Side names | dark = **Photon**, light = **Plasma**; swatches `#0D1116`, `#FFFFFF`; plain descriptors "dark"/"light" | themes/side-names.js:32 |
| Action dots | Photon `#4bb3c3`, Plasma `#eef2f5` (user: "action point counter colors reflect the pieces they are standing in for") | points-glow.js:32 |
| Corner piece call after a game | Photon `#4de8ff`, Plasma `#ffb454` | points-glow.js:69 |
| Corner piece picture side | light | corner-menu.js:674 |
| Dock words | views "POV", "Orbit", ("Room", unused: no room); focus "Dim"; end "Disconnect"; new "Reboot"; log "Trace log"; replay "Watch a trace"; plain rules "Purge rules"; next "Next link" | F:2441 |
| Corner menu look | `"futuris"` cyan ruleset readout (section 8.4) | F:2440 |
| Presets saving | on here (`savesPresets`) | F:505 |
| Extras lock until the sphere is visited | `lockExtrasUntilSingularity` [NARRATIVE - drop] every piece, law and board is open from the start | F:501 |

## 2. Palette (F:49-134) [ESSENTIAL]

Note the token names in the old code are misleading ("cream" is near-black, "charcoal" is ice-white in CSS but near-black in the 3D table). Rename in the rebuild.

| Role | Value |
|---|---|
| surface (panels) | `#0B0F14` |
| surface alt | `#10151C` |
| ink | `#D9E7EC` |
| muted ink | `#5C7A88` |
| hairline / faint fill | `rgba(93,197,227,0.22)` / `rgba(93,197,227,0.10)` |
| page bg / deep | `#080B12` / `#020305` |
| accent Photon / Plasma / danger | `#4DE8FF` / `#FFB454` / `#FF3D7A` |
| chip fill Photon / Plasma | `#0D1116` / `#FFFFFF` (accent only as the chip's border/halo: "the piece, glowing") |
| ink on a bright accent | `#06090D` |
| modal backdrop / surface | `rgba(2,4,8,0.6)` / `rgba(8,11,16,0.88)` |
| canvas background | `radial-gradient(circle at 50% 35%, #141A22 0%, #10151C 70%, #05070a 100%)`, CSS behind a transparent WebGL canvas (X:13071) |

3D: slab texture base `#0b0f14`; piece bodies `#0d1116` / `#b9c4ce`; grid line `#24414c`; slab sides `#11151c`; cyan `#4de8ff`; amber `#ffb454`; Plasma outline `#cc5c0e` ("a darker, more saturated orange"); magenta `#ff3d7a`; border/structure `#3f6472`.

[BUG/minor] magenta (`glowMagenta`) was meant for capture markers but **nothing uses it**: the crush marker is the same cyan, only thicker and brighter (section 5). [OPPORTUNITY] use it.

### 2.1 Colour pipeline warning [ESSENTIAL]
The old game runs three r128: no colour management, **linear output with no sRGB encoding** in this world, legacy light units, ACES Filmic tone mapping at exposure **1.15** (X:6642). Hex values were tuned by eye in that pipeline. In current three.js (managed colours, sRGB output, physical lights) the same hexes and intensities will look different (washed-out glass, wrong light level). Either set `ColorManagement.enabled=false`, `outputColorSpace=LinearSRGBColorSpace` and multiply directional/ambient/hemisphere intensities by pi, or retune to the measured pixel table above. Recommended: retune under the managed pipeline, comparing with the reference image.

## 3. Board (F:267-480, F:3594; X:6846-7020) [ESSENTIAL]

| Part | Construction |
|---|---|
| Slab | box, cols x 1.056 + 0.84 by 0.375 by rows x 1.056 + 0.84 (10x10: 11.4 x 0.375 x 11.4). Receives shadow |
| Slab sides | standard material `#11151c`, roughness 0.55, metalness 0.3 |
| Slab top | physical material: canvas map, roughness 0.55, **clearcoat 0.65, clearcoatRoughness 0.15** ("glossy sheen on the board surface"), polygonOffset factor 0, units 3 |
| Top texture | canvas, longest side 2048 px, slab aspect; fill `#0B0F14`; goal rows (first and last) each cell washed `rgba(77,232,255,0.05)`; then a radial vignette (inner radius 0.2 x max side transparent, outer 0.72 x max side `rgba(0,0,0,0.35)`); max anisotropy |
| Grid lines | 1 px additive lines `#24414c`, opacity 0.507, y 0.004, depthWrite off, renderOrder -10 |
| Border | 1 px additive rectangle `#3f6472`, opacity 0.85, y 0.006, order -10 |
| Glow | additive plane over the playing area, y 0.009, opacity 0.7245, order -10, texture below |
| Slab wireframe | `#0d1116` at 0.45: bottom ring plus verticals stopping 0.06 below the top; top ring is a 0.025 u quad-frame **mesh** at y 0, polygonOffset -1/-4 (lines cannot be polygon-offset in WebGL; three Line-based attempts failed, docs/memory/07) |

**Glow texture recipe**: canvas longest side 1024 px at the grid's aspect; round caps; shadowColor `#4de8ff`; grid lines stroke `rgba(130,228,255,0.9775)`, width 2.53, shadowBlur 32.2; then the frame inset 3 px, stroke `rgba(150,235,255,0.95)`, width 4, blur 38. It is this texture, not the 1 px lines, that carries almost all of the visible lattice.

Subtleties:
- The grid must always draw before the pieces (fixed negative order). Otherwise distance sorting flips as the camera moves and the glass visibly "jumps" in brightness (F:411).
- The top texture must be **redrawn on a board-size change** (goal rows), not stretched (F:267).
- Grid glow and goal rows follow rows and columns separately (non-square boards).
- World-space grid showing "through" pieces by shader was tried and rejected: read as wireframe embossed on the side faces (F:362).
- The slab carries no row/column labels.

### 3.1 Monochrome board for customised games [VISUAL] (F:3786-3899)
Games started from the Singularity sphere retint only the board and lights; pieces stay cyan/amber. (user feedback: an earlier violet pass "fighting Futuris's own identity"; the weight-warp overlay was removed as busy.)

| Target | Colour | Target | Colour |
|---|---|---|---|
| grid lines | `#e6e6ee` | slab sides | `#0a0a0c` |
| border | `#ffffff` | key light | `#f2f2f6` |
| glow tint (multiplies the cyan map) | `#dcdce4` | fill light | `#d6d6de` |
| slab top tint | `#c9c9d2` | back light | `#eceef2` |

Restored in the same frame as a New Game that drops the customised set-up. The glow texture itself is cyan, so multiplying it with a grey leaves it cyan-ish: the board is only partly monochrome. [OPPORTUNITY] offer this as a board-colour choice ("Cyan / Mono") rather than a side effect.

### 3.2 Special squares
Futuris has no visuals of its own: it uses the host's neutral ones (X:8245 on).
- **Black hole**: glossy sphere r 0.42 sitting on the board, `#07080b`, emissive `#161b22` x0.35, roughness 0.22, metalness 0.55, casts shadow; torus ring r 0.4956, tube 0.0315, `#2a2f37`, emissive `#aeb6c2` x0.85, flat at y 0.02.
- **Missing square**: flush animated static overlay 0.96 of a square, mostly black with grey/silver sub-tiles re-rolling, plus a fading black shaft 21 u deep below.
- [OPPORTUNITY] the summons' photon-ring shader (section 10) is a far better, native black-hole look.

## 4. Pieces (F:3614-3783; X:8068-8092) [ESSENTIAL]

Geometry: rounded box of (w, z, h) x 0.87 u with edge radius **0.03**; odd shapes are one seamless rounded polycube; Cabeza is a cylinder, diameter 1.0304 x 0.84 = 0.8655, height 0.246 x 0.84 = 0.2066, 40 segments.

| | Photon | Plasma |
|---|---|---|
| Body colour | `#0d1116` | `#b9c4ce` |
| Roughness / metalness | 0.42 / 0.35 | 0.5 / 0.15 |
| Emissive / intensity | `#4de8ff` / 0.105 | `#ffb454` / 0.084 |
| Opacity | 0.788 | 0.788 (matched on purpose) |
| Outline | `#4de8ff` at 0.945 | `#cc5c0e` at 0.4 |

- Body: standard material, transparent, **depthWrite off**, casts but never receives shadow (acne).
- Outline: 1 px lines, edges (10 degree threshold) of a **sharp-cornered proxy** at the piece's true size, not of the rounded mesh (which gives zero or 700+ edges). Polycubes trace their outer polyhedron with coplanar faces merged; the disc traces its own cylinder (cap rings only).
- Flush with the body: no outline Y offset.

**Correct glass layering, in draw order** (this took several rounds; keep the result, not necessarily the method):

| Order | What | Depth / stencil |
|---|---|---|
| -10 | lattice, border, glow | tests, no write |
| 0 | ambient FX (they shine up through the glass) | tests, no write |
| 0.5 | each body again, colour off | writes depth; stencil := 1 where it passes |
| 0.7 | copy of body and of outline | depthFunc GREATER, stencil == 1: draws only what lies behind the frontmost glass |
| 1 | body and outline | normal test, no depth write |

Results required: a piece in front always covers one behind, per pixel (the "Codo over a 1x3" bug); you still see back edges and rear pieces dimmed through glass; the lattice shows through; a solid nearer than all pieces (a black hole orb) must not be treated as glass (user: "These are not layered correctly."). Known accepted flaw: glass, then a solid, then a further piece: the further piece shows over the solid.
[OPPORTUNITY] In a new renderer: a depth prepass plus one back-layer pass over **merged/instanced** pieces, or a two-layer depth peel, gives the same in about 6 draws rather than 50.

Cost per piece: 5 draws + 1 shadow draw, 4 unshared materials. 10 pieces = 50 + 10; the maximum has no cap on pieces per side (user: "drop it, so the only limit is whether the pieces fit").

## 5. Move marker: targeting reticle (F:3901-4224) [ESSENTIAL]

One per legal move, sized to the candidate footprint (w,h x square x 0.94). Four flat L brackets at y 0.025, corners of the footprint, arms pointing inward.

| Constant | Value |
|---|---|
| Arm length | 22% of the footprint side (per axis) |
| Thickness | 0.024; crush 0.03 |
| Core | `#4de8ff`, normal blending, one contiguous 6-vertex L (no doubled corner) |
| Halo | same vertex, arms and thickness x1.6, additive cyan |
| Entrance: slide | from 1.25x out to the corner, **160 ms**, ease-in-out quint, opacity 0 to 1 linearly; no vertical motion (an earlier fall-and-bounce was replaced on request) |
| then blink | 140 ms, opacity 1 - 0.85 sin(pi t) |
| then lock strobe | 3 x 100 ms; core colour lerps up to 50% to white, core opacity 1, halo 0.45 + 0.45 sin |
| Total | 600 ms, then host-driven opacity |
| Opacity mapping for request v | core = min(1, 0.35 + 0.9v); halo = min(1, 0.25 + 1.1v) ("subtle, but brighter than surrounding grid lines") |
| Requested v | normal 0.5, hovered 0.95; crush 0.8, hovered 1.0; fade 130 ms linear |
| Debris on arrival | each corner 60% chance: 4-6 cubes of 0.012-0.042, additive cyan 0.9, radial 0.6-1.7 u/s, up 0.9-1.8 u/s, gravity 5.5, life 260-520 ms, floor-clamped |

- Always cyan, for both players. Real elapsed time, dt clamped at 0.05 s. Both the slide and strobes run even with reduced motion [BUG].
- [BUG] On fade-out the +0.35/+0.25 floors mean the brackets never fade below about 35% and then vanish: v = 0 still yields visible opacity until disposal at 130 ms. Fix by multiplying the floor by the fade.
- [BUG] If the marker is removed during its 600 ms entrance, setOpacity is ignored until landed, so it stays full bright and pops off.
- Pivot moves use the host's curved arrow (tube 0.1056 u, y = piece height + 0.14) in the owner's cyan/amber.

[PERF COST] 8 meshes and 8 materials per marker plus an invisible hit plane, plus up to 24 separate debris meshes. With many moves: about 100 draws. Make it one instanced or shader-driven quad per footprint.

## 6. Lighting, camera, environment

Lights (F:3578; positions X:6695-6843):

| Light | Colour | Intensity (legacy units) | Position |
|---|---|---|---|
| ambient | `#ffffff` | 0.16 | |
| hemisphere | sky `#8fd8ff`, ground `#05070a` | 0.24 | |
| key (only shadow caster) | `#cfe9ff` | 1.02 | (9, 13, 5) |
| fill | `#b9a8ff` (the only violet) | 0.34 | (-7, 5, 10) |
| back | `#dfe8ff` | 0.18 | (-5, 4, -11) |

- Shadow: PCF soft, radius 1.6, bias 0, normalBias 0.004, ortho +/-9.5, near 1, far 40, map 4096/2048/1024 by tier. Redrawn only when a caster changes. The board (not the camera) turns, so light stays fixed in the room and shadows swing across the board as you orbit.
- Camera: host defaults, nothing world-specific. FOV 42, near 1, far 200, starting pitch 0.86 rad, orbit radius 17, min 9, max 55 (scaled by board size). No `freeCamera`, so no Room view. Pitch cap of about 1.25 rad exists partly because of glass sorting at grazing angles.
- No environment map: clearcoat reflects only the lights' highlights. [OPPORTUNITY] a tiny procedural dark studio env (two soft strips) would give the glass real presence at no per-frame cost.
- No fog, no particles, no room.

## 7. Board effects

### 7.1 Triggered by a move [ESSENTIAL feel, VISUAL detail] (F:578-826; call sites X:9201-9262)

accent = mover's `#4de8ff` or `#ffb454`.

| When | Effect | Cabeza too? |
|---|---|---|
| Lift-off | **release pulse**: soft radial sprite, black, normal blend, 1.4x footprint, y 0.011, 420 ms, peak 0.3, sine envelope ("weight lifting off") | yes |
| Lift-off | **glitch burst** at the origin centre, `#3f6472` | no |
| Touch-down | **apply pulse**: same sprite, accent, additive, 1.9x footprint, 650 ms, peak 0.2 | yes |
| Touch-down | **lattice ripple** and footprint bloom | no |
| Touch-down | **landing debris** (60% chance) | no |
| Touch-down | glitch burst, accent | no |

(Cabeza excluded because it rolls as a disc: the bits "read as stray specks appearing inside its body".)

- Glitch burst: 4-6 additive slivers, 0.03-0.08 by 0.3-0.8 of that, random rotation, within +/-0.25 u, y 0.02-0.32, life 180-400 ms, peak 0.55-0.9, linear fade from full.
- Debris: count round(3 + 3m + rand 2); cube (0.014-0.046) x (0.8 + 0.18m); speed (0.5-1.5) x (0.85 + 0.12m); up 0.8-1.6; gravity 5.5; life 260-520 ms; opacity 0.9 fading linearly.
- **Lattice ripple** (the signature landing): m = log2(w*h*z) = 0 Turrito, 1 Flaco, 2 Chato, 3 Opa. The actual grid lines within 2 squares of the footprint are resampled every 0.08 u and displaced vertically as a travelling wave; distance is **Chebyshev distance outside the footprint** (max of dx, dz), so the front follows the lattice and is never a circle.

```
y = A * exp(-(d - c t)^2 / 2s^2) * exp(-d/L) * exp(-t/tau) * sin(2 pi (d - c t)/lambda)
A   = (0.022 + 0.012 m) * r        r = random 0.85..1.15
c   = 1.3 + 0.15 m + rand 0.3 u/s  lambda = 0.3 sq   s = 0.24 sq
L   = 0.5 * mass^0.25 squares      tau = 0.55 + 0.15 m seconds
duration = 1100 + 220 m + rand 300 ms
line opacity = (0.18 + 0.07 m) r * (1 - frac), additive accent
footprint bloom (flat rectangle, y 0.013) = (0.14 + 0.055 m) r, linear to 0 over the first 35%
```
Owner: "must be toned down & slowed down & proportional to the weight/size of the piece".
[OPPORTUNITY] do it in the grid's vertex shader with a small uniform array of impacts: real grid lines move, zero CPU, no extra geometry. The well shader in section 10 already shows how.

### 7.2 Ambient board effects [VISUAL] (F:828-1719, tick F:2096-2386)
Only while a game is in progress. Pure decoration; never read or write game state. One-shot timers, first delay after Begin, then repeat interval:

| Effect | First (s) | Repeat (s) | Sound |
|---|---|---|---|
| Arc between two random pieces | 8.3-20 | 13.3-38.3 | arc static (9.4) |
| Crawling voxel mass | 80-200 | 220-600 | none |
| Floor wave | 40-90 | 75-165 | none |
| Digital-interior wave | 30-70 | 45-120 | none |

**Arc**: one of 7 styles picked uniformly, 1 px additive lines `#dff6ff` (helix `#9fe9ff`), y about 0.1-0.47. "color itself should stay downplayed".

| Style | Shape | Life ms | Peak, envelope |
|---|---|---|---|
| Snapping Spark | jagged: 7-10 segments, perpendicular jitter +/-0.275, along +/-0.06, 1-2 forks (12-28% of length) | 200-380 | 0.8 sine |
| Plasma Ribbon | quadratic Bezier, bow +/-0.25, 10 samples | 260-460 | 0.75 sine |
| Chaotic Discharge | 2-3 jagged strands x1.3, 15 ms apart | 200-360 | 0.6 sine |
| Rotating Helix | 2.5 turns, r 0.16 tapered, 24 samples | 260-440 | 0.75 sine |
| Pulsing Discharge | jagged | 320-480 | 0.8, 3 pulses x (1 - 0.3t) |
| Magnetically Driven | Bezier, bow 35-70% of span | 220-400 | 0.8 sine |
| Intermittent Contact | jagged x0.8 | 380-580 | 0.85, 2-3 on-windows of 5-13% |

**Crawling mass** ("stray electrons traversing a microchip"): sub-grid 3x3 per square. A crossing from one corner to another (inset 3 cells) in steps of 491 ms, total 5.8-7.6 s before hesitations; 25% of steps wait 0.8-2.4 steps longer ("it may sometimes even pause to think about which way it wants to move"). Each step spawns a fresh random flood-fill of 22-43 cells (skipped if < 12) near the path (+/-1.5 cells), life 1179 ms so about 2-3 overlap: the *shape reconfigures*, nothing translates. Per cell 3 additive layers: bloom 3.5x cell and halo 1.4x cell (soft sprite, `#8fe8ff`), core 0.95x flat square `#d6f9ff`; 25% of cells quarter size; per-cell brightness 0.55-1; global ceiling **0.26**; peaks 0.28-0.40 / 0.55-0.70 / 0.55-0.70 times those; envelope rise 25%, hold, fall from 60%; per-cell phase +/-0.12. The core must stay a crisp square (round textures were rejected).

**Floor wave**: random direction; 85% of cells; soft sprite 0.30-0.46 of a square, `#3f6472`, peak 0.14-0.22, life 650-900 ms, crossing in 1.8-2.8 s with 0-90 ms jitter; 45% of adjacent active pairs joined by a line, peak 0.07-0.11, 500-700 ms.

**Digital interior**: a run of 3-7 pieces chained by nearest neighbour, either direction, 260-460 ms apart; each piece gets one of two payloads 50/50:
- *X-ray lattice*: wire box/cylinder at 0.97 scale, 11 bars per 1.74 u (min 3, max 48 per axis), cyan peak 0.45, plus junction points (`#eaffff`, 0.032, peak 0.65). Two clipping planes sweep a visible band upward (open during the first 45%, close during the last 45%). Life 651-924 ms. Body opacity dips by 55-75%. Per-frame flicker x0.8-1.1.
- *Voxel shatter*: 2-9 solid cubes per axis (7 per 1.74 u, 0.86 size) in the piece's own material; 55-95% of them jump 0.5-1.4 cells on each axis and return, sweeping along a random axis; bounce sin(pi w) e^(-1.6w); life 700-1000 ms; opacity 0.92 sine; body dips 60-80%.

Envelopes must be clamped at 0 before birth (an old bug flashed pre-scheduled items).

Bugs to not carry over:
- [BUG] **Timers double.** After a finished game, New Game calls restart() (arms every chain) and Begin arms the board/VHS chains again without clearing. Handles are overwritten, so effects grow more frequent over a session and orphans survive leaving the world. Use one scheduler with named slots.
- [BUG] Crawl grid size is fixed at mount: wrong area after a board resize.
- [BUG] Floor wave silently never plays on boards under about 59 cells (needs 50 active cells after the random 85% thinning): never on 7x7 or smaller, sometimes skipped on 8x8.
- [BUG] Lattice and shatter fill the **bounding box**, so an L, arch or zigzag piece briefly shows cubes and wires where it has no body. Only the disc is handled.
- [BUG] They copy the piece's pose once: roll the piece during its 0.7-1 s and the lattice stays behind while the body stays dimmed on a moving mesh. The see-through copy never gets the opacity dip either.
- [BUG] prefers-reduced-motion does not gate any 3D effect, only DOM ones.

## 8. UI skin

### 8.1 Type and controls [ESSENTIAL]
- Display: `'Chakra Petch'` 300/500/600/700; labels and buttons `'IBM Plex Mono'` 11 px, uppercase, tracking 0.14em. Self-host the fonts (was a CSS `@import` from Google).
- Title: "EL CABEZA" by the standard rules, "CABEZA NOVA" with anything else. Regular size clamp(25px, 8.75vw, 163.75px) (= 1.25 x base clamp(20,7vw,131); owner said it read small), line-height 1.05, tracking 0.02em, weight 600, ink `#D9E7EC`, at 6vh centred. In play: fades to 0.16, after 2 s becomes a corner badge at 0.22 opacity, clamp(16px, 2.8vw, 52px).
- Buttons hover: `0 0 0 1px rgba(77,232,255,0.35), 0 0 14px rgba(77,232,255,0.16)`; none with reduced motion.
- Primary dock button: Chakra Petch 700, tracking 0.3em, bg `rgba(102,217,255,0.08)`, text `#DFFAFF`, 1 px `rgba(102,217,255,0.8)`, glow `0 0 12px rgba(102,217,255,0.45), inset 0 0 10px rgba(102,217,255,0.18)`, text-shadow `0 0 6px rgba(102,217,255,0.9)`; hover 20/14 px at 0.7/0.28.
- Caption line: IBM Plex Mono, tracking 0.08em, `rgba(102,217,255,0.75)`, prefixed "> ", trailing block cursor blinking 1.1 s in steps.

### 8.2 Setup buttons [ESSENTIAL] (F:3427-3523)
- "**Anomaly**" beside Begin Game, equal widths, never wrapping (outline button, 1.5 px, 9x16 px). Tooltip "Generate a random, rotationally-symmetric opening layout"; status line "A new layout. Tap again for another."; keeps the menu open. Setup only. Shuffles **the pieces this game has** (counts from Photon's side), avoiding black holes and missing squares; if the generator falls back to another roster, keep the current layout.
- "**Custom rules ›**" below, hairline border: opens the SINGULARITY invite. Tooltip "New pieces, laws and boards: SINGULARITY". On phones the same two actions in the bar.
- Hidden route: 5 title taps within 2.5 s, setup only (1 tap also shows Info for 4 s). [OPPORTUNITY] keep as an easter egg.

### 8.3 SINGULARITY invite [VISUAL, keep as entrance to the sphere] (F:3110-3176, 3322-3400, 3533)
- Full-screen backdrop z 1500, radial `rgba(6,10,18,0.82)` to `rgba(0,0,0,0.94)` at 72%, fade 320 ms. Word "SINGULARITY", Chakra Petch 400, clamp(1.9rem, min(13vmin, 9vw), 9rem) (9vw so all eleven letters fit a portrait phone), tracking 0.14em, scales in 0.88 to 1 over 420 ms cubic-bezier(.2,.8,.2,1); text appears over 900 ms with a 10 px blur clearing.
- Halo: square, 175% of the word's box, screen blend, concentric soft rings; both cycle over **14 s**: cyan dominant, grey dims, three near-black "gone dark" moments (22%, 58%, 90%), one white flash at 44%; halo breathes scale 0.96-1.05 and blur 1.6-3 px over 6 s. (user: halos were "cut off ... I would like for this to be extended out ... naturally throughout the entire page", hence square.)
- Reduced motion: no colour cycle, a 5 s breath (opacity 0.45-1 halo, 0.72-1 text).
- Closes itself after 12 s; any press elsewhere dismisses it with a radar ping (9.6). Click: bell, 2 s toll to black, 3.6 s collapse, sphere.
- [BAGGAGE - drop] the dock-sized `.ec-singularity-btn` styling is no longer used on its own; tooltip "???".

### 8.4 Corner menu "RULESET" (corner-menu.js:286-323)
Cut-corner panel `rgba(7,11,17,.9)`, 1 px `rgba(34,228,255,.55)`, drop shadow `0 0 10px rgba(34,228,255,.35)`, accent `#22E4FF`, ink `#DDF6FF`, muted `#7FA3B8`, 1/3 px cyan scan at 0.035. Tab: glowing diamond + "Ruleset" + "STANDARD · 10×10" or the count of laws. Card: "// active parameters", "RULESET", "LAWS 00", "PIECES per side 05", "BOARD", "NONE · STANDARD RULES", "Δ = not standard", "OPEN RULES ▸"; changed values prefixed "Δ ".

### 8.5 Analogue faults on the DOM [VISUAL] (CSS F:2452-3189, schedule F:1722-2094)
Owner's direction: fewer, softer. All off with reduced motion. Never apply to something hidden: a closed menu must not flash into view (F:1932).

| Fault | Target | Interval after first (s) | Animation |
|---|---|---|---|
| Permanent scanlined glyphs | title (not the small badge: lines swallow small letters) | always | 1 px of 3 at 50% black clipped to the text, +/-0.6 px cyan/white fringe |
| Flicker, 3 variants + faint hum blip | title | 13-56 | opacity dips to 0.10-0.6 in 0.7-1.6 s; if "phosphor" on, 2 px blur settling in 260 ms |
| One letter dims | letter | 11-38 | to 0.05 in 200 ms, hold 250-1150, back 420 ms |
| One letter tears + data static | letter | 16-39 | 130 ms, stepped, +/-6 px with horizontal slices |
| Spark (25%: two) + arc static | round the title | 18-52 | 3 px point `#f2fdff`, 600 ms, drifts +/-9, -6..-22 px |
| Jitter tear, 2 variants | title | 6-14 | 160/190 ms, stepped |
| Jitter tear | title, turn label or a visible button | 11-27 | same, removed at 260 ms |
| Vertical hold roll + data static | title | 30-66 | 480 ms, -14 to +9 px, scaleY 0.94-1.08 |
| VHS glitch, 6 variants + screen static + sound | open dock panel; full-screen overlay | 82-235 (first 37-88 after Begin) | 420-560 ms hard cuts incl. invert flashes |
| Scanimate or Vidicon burn + sound | open dock panel | 343-772 | 900 / 650 ms |
| Calm CRT aberrations (chromatic ghost, degauss, phosphor trail, curvature ripple), silent | open dock panel | 45-105 | 850-1100 ms, eased |
| Turn-dot halo breathing | turn dot | 3.5-10 | intensity 0.35-1.9 x 8 px glow |

- Per-game mix, re-rolled at Begin: title scanline overlay, phosphor, vignette, each 60%; at least one (fallback scanlines).
- Static overlay: `repeating-linear-gradient` cyan-white 1/3 px at 0.5, screen blend, SVG fractal noise (0.9, 2 octaves) at 0.5, peak opacity 0.55 for 420 ms.
- Two SVG displacement filters: turbulence 0.008x0.05, 2 octaves, seed 3, scale 26; and 0.015x0.02, 1 octave, seed 9, scale 34.
- [BUG] desktop turn dot has no glow that reads the halo intensity (only the phone bar uses it), so the breathing is invisible there.
- Recommendation: keep glyph treatment, letter dim/tear, title jitter, sparks and the **calm** aberrations; drop VHS variants C (invert flashes) and F, for photosensitivity. Offer an "Analogue faults: off / subtle / full" setting.

## 9. Audio (F:4276-7269) [ESSENTIAL identity: fully synthesised]

### 9.1 Graph and levels
```
hum, buzz, crackle -> ambient(gain by zoom) -\
random events -> 0.525 -> softclip tanh(2.3) -> lowpass 1050 Hz Q0.4 -> intro -> AMBIENCE gate -> master
piece cues -> PIECES gate --\
UI cues   -> INTERFACE gate -> x1.25 -> master (7.079 = +17 dB) -> out
bell bus (x2.34), summons tail (x8.85) -------------------------> out   (bypass master)
out = 40 Hz 24 dB/oct high-pass (Q -5.33, +2.33 dB) -> soft ceiling (linear to 0.7, tanh to 0.97, 4x oversampled)
```
- Channels (label, hint): **Ambience** "The hum, the static, the far-off sparks"; **Pieces** "Selecting, landing, capturing"; **Interface** "Menus, the rules, connecting". Slider value is squared; 50 ms smoothing. Mute 80 ms.
- All gains below are pre-master. In the rebuild fold +17 dB x 1.25 (total 8.85) into sane numbers.
- Context starts at a user gesture, capped to 48 kHz, resumed on visibility change and on any UI cue; iOS needs a silent 1-sample buffer inside the gesture. All cues must no-op safely without Web Audio.

### 9.2 Lifecycle
| Moment | Behaviour |
|---|---|
| Setup screen, first load | ambience silent; UI cues work |
| Begin | power-on chime; ambience 0 to 1 over 2 s |
| Win / capture ending | cue + power-off chime, everything fades over 3 s; schedulers stop |
| End game by hand | power-off, 2 s fade |
| New game | UI cues back at once, ambience stays at 0 until Begin |
| Undo out of an ending | full mix back over 0.6 s; wake a suspended context |

### 9.3 Ambient bed
- Hum: sines 55 (1.0) + 55.6 (0.55) + 27.5 Hz (0.6), lowpass 230 Hz swept +/-55 by a 47 s LFO, gain 0.05 with two breathing LFOs, periods 135 s (+/-0.009) and 193 s (+/-0.006), up to 1.6x faster with tension.
- Buzz: white noise, bandpass 1400 Q0.6, gain 0.00091, wandering every 5-14 s to 900-2700 Hz, 0.00042-0.00154 (tau 2.5 s).
- **Zoom is closeness**: t = clamp((zoomMax - radius)/(zoomMax - 9)); bed gain = 0.038 x (1.15/0.038)^(t^1.6), tau 0.5 s. At the nominal starting radius 17 (the fit may change it) about 0.47; at max zoom-in 1.15.
- Crackle near the board only: c = max(0,(t-0.7)/0.3)^2; grains x 0.0177c; brown-noise hiss (lowpass 900) at 5% of that. Grains of noise every 2.7-18 ms: 45% pop (bandpass 2.2-6.7 kHz Q3-8, 0.7-2 ms), 35% grit (0.5-1.9 kHz Q1.2-3.7, 1.3-4.5 ms), 20% crack (highpass 0.9-2.1 kHz, 2.2-5.3 ms, x1.4); amplitude 0.35-1.
- **Tension** 0-1 (F:240), purely atmospheric: max over both sides of: Cabeza missing or crushable now = 1; 0.7 x (1 - nearest enemy Chebyshev distance/3); 1 - rows to goal/3. [BUG] reads only one Cabeza per side and only the standard goal, so it is wrong with extra Cabezas or other win rules.
- [PERF COST] the grain loop runs about 100 times a second on main-thread timers, 3 nodes each, **even at zero gain** (any normal zoomed-out view). Use one looped pre-rendered crackle buffer (or an AudioWorklet) and stop it at zero.

### 9.4 Random events
Gap 4-14 s; 15% of the time +15-45 s. Never one of the last two. Random pan, 0.25-0.85 left or right. Weights (total 140):

| Event | Wt | Recipe (peak; times in s) |
|---|---|---|
| tick | 30 | noise bp 1-1.9k Q1.2, 0.022, 0.016-0.028 |
| static | 26 | noise hp 2.5-5.5k, 0.06-0.18, 0.02-0.032 |
| power fluctuation | 20 | sine 58-78, 0.16, 0.018 |
| stutter pop | 18 | 2-4 noise pops in 0.09, bp 0.5-4.5k Q3-7, 7 ms, 0.009-0.016 |
| sub pulse | 12 | sine 32-46, 0.02/0.05/0.3, 0.05 |
| pressure hiss | 7 | noise hp 1.2-2k, 0.7-1.3 swell, 0.022 |
| data burst | 5 | 4-8 clicks in 0.22, bp 1.8-4.2k Q4, 0.012-0.022 |
| relay click | 4 | noise bp 1.4k Q3, 0.027, 0.035 |
| metallic ring | 4 | noise bp 260-760 Q18-28, 0.5-1.0 decay, 0.03 |
| sub warble | 4 | sine 34-52, vibrato 3.5-6.5 Hz +/-4-9 Hz, 1.2-2.8, 0.05 |
| capacitor charge | 2 | triangle 120 -> 170-210 falters at 40-60% -> 55-75, lp 620, 0.18-0.32, 0.02 |
| arc | 2 | 0.5 s of dense crackle grains, first one a loud crack, 0.045-0.095, fades at both ends |
| swoosh | 2 | 4 partials (1, 1.5, 2.24, 2.98) of 46-72 Hz, lp 1400 -> 220, pan crossing, 3.2-5.6, 0.05 |
| chirp | 1 | triangle 130-240, 3-4 random steps biased downward, lp 340 + hiss, 0.012 |
| servo | 1 | triangle 180-230 grinding down to 65-100 in 5-8 steps, lp 300, 0.5-1.1, 0.012 |
| groan | 1 | noise bp Q9 340-480 -> 120-160, 0.7-1.3, 0.032 |
| clunk | 1 | triangle 90 -> 40 in 0.12, 0.05 |

Owner's rule: **nothing may climb** ("upward glissando... sounds like a stupid whoop in a Nintendo game... far more other-worldly & sinister"); must read as "subtle background electrical misfires", not "video game"; "all ambient sounds must fade to zero, not experience cutoff".
- Title flicker plays the power fluctuation; sparks and board arcs play the arc; tears/VHS play data burst + static. All via Ambience.
- [BUG] the arc's grains were pushed to 28-95% of Nyquist because it was "not high enough", but every event still goes through the 1050 Hz lowpass, which removes about 40 dB there. That is why it never got brighter. Give the arc its own unmuffled send.

### 9.5 Piece cues (Pieces channel)
| Cue | Recipe |
|---|---|
| Select | "tink": sine 8.2-9.4 kHz, 0.4 ms attack, 18 ms, 0.014 + x1.5 partial 0.005 (was 18 kHz; lowered so older ears hear it) |
| Deselect | noise bp 95 Hz Q1.8, 35 ms, 0.009, through hard tanh 7.5 |
| Blocked | sines 155.56 then 130.81 Hz, 85 ms apart, 160 ms decay, 0.07: a soft "no", not a buzzer |
| Roll start | silent by design |
| Capture (Cabeza crushed) | saw 260 -> 150 -> 46 Hz over 0.45 s, bandpass Q6 900 -> 110, lowpass 3000 -> 220, 0.036: "falling away" |
| Win | sine 440 -> 660, 0.5 s, 0.028, followed by the power-off chime |
| **Land** | glass/ice crack, "tik-crrk", below |

Landing (F:6823), n = cube count: level k = 0.15 (0.18 when n >= 8). Fundamental f = 10200/sqrt(n) x 0.96-1.04; 30% of hits are shifted a semitone up or down and warbled 7-11 cents and lengthened 50-80 ms.
- tik: noise highpass 6.4-8.2 kHz, 6 ms, 0.012k.
- crrk: 5-8 grains within 32 ms, bandpass (3.4-7.6 kHz)/n^0.1, Q5-11, 0.8-2.6 ms, (0.010-0.022)k.
- ring: sines f x 1, 1.83, 2.76, 3.6, peaks 0.020, 0.011, 0.007, 0.004 (x k), about 40-62 ms shrinking by 5 ms each.
- low: sine f/2, 32 ms, 0.006k, dry only.
- Wet 0.5 into a 0.32 s decay-2.8 noise room, returned at 0.3.
- Heavier = lower, not louder. For n = 1 the upper partials are 18.7, 28 and 37 kHz (inaudible): only f and f/2 matter.

### 9.6 Interface cues
| Cue | Recipe |
|---|---|
| Begin ("connect") | sine 70 -> 220, 0.7 s, 0.06; plus companion sine 140 -> 660 with 4-9 Hz warble (18% depth), rising to 0.05 at the very end, offset 0-0.25 s |
| End ("disconnect") | reversed: 220 -> 70, 0.4 s, swell to 0.16, release 0.4 s; companion 660 -> 140, 0.09, offset 0-0.15 |
| Dock open / close | saw 60 -> 32, 0.24 s, 0.0145 / reversed 0.3 s, 0.029 |
| Anomaly | two flat squares, 10.4 kHz 45 ms then 5.2 kHz 50 ms, 0.011 (no slide: "too much like a bird's peep") |
| Rules open / close | one plain struck sine + faint octave: D5 587 Hz 0.00845, 0.5 s / A4 440 Hz 0.0068, 0.42 s |
| Rules tab | G#6 1661 Hz tick, partial about x2.76, 64-76 ms, 0.0058, 10 near-identical takes, never the same twice running |
| About open | uncanny choir stab, 1.27 s: 8 notes (C3 E3 G3 B3 D4 C5 E5 G5) x 3 voices, saw/triangle through bandpasses 700 and 1150 Hz; E3 +42, B3 -33, E5 +27 cents off, all resolving to pure at 1.05 s; 11.5 s reverb, wet 1.0, dry 0.08 |
| About close | C3, G3, D4 sines, 1.1 s tail; leaving to another tab: 250 ms fade, no tail |
| Invite dismissed | radar ping: 1046 + 1109 Hz falling 14%, 0.55 s, mostly wet, 4.2 s room |
| Sphere open / close | sine 70 -> 900, 0.7 s, 0.08 / reversed 0.5 s, 0.12 |

### 9.7 The way into the sphere [VISUAL, keep as transition into free set-up]
Timeline: bell at the click, hum builds over a 2.0 s toll, 3.6 s collapse, then an absolute cut to silence while bell and thunder tails ring on.
- **Bell**: prime 66 Hz. Partials ratio:gain:decay(s) 0.5:.04:9.5, 1:.14:8, 1.19:.12:5.5, 1.5:.14:5, 2:.2:6, 2.55:.06:3, 3:.09:3.2, 4.1:.035:1.6, 5.43:.022:1, 1.013:.07:7.5, 1.414:.09:6.5, 2.12:.07:4.5, 3.37:.03:2; attack 12 ms below ratio 1.6, else 6. Triangle clang 246 Hz (0.05), x1.024 (0.05), x1.414 (0.028), 3.2 s. Strike: noise bp 1400 Q0.7, 0.10, 0.35 s. Lowpass 2600 -> 900 over 6 s; dry 0.32, wet 1.0 (highpassed at 110) into an 11.5 s room. Lows were cut because it crunched on phones.
- **Hum**: 19.5, 29, 39.2, 46 Hz sine/triangle, -10.5..+10.5 cents, 45 Hz high-pass; lowpass 70 -> 590, LFO 0.6 -> 6 Hz, pitch +14%, dry to 0.008, wet to 0.0765 into a 6.5 s room; random gate stutters in the second half.
- **Collapse**: brown-noise roar (bp 90 -> 1590), an air rush (bp 500 -> 3000, flutter 5 -> 22 Hz) and three saws from 110/165/220 Hz climbing two octaves. The air and saws exist because a phone cannot play the roar (user: "the audio that is supposed to accompany the transition when you go into the wormhole is still missing").
- **Prefer the recordings** for every device; they were rendered from this very code with full reverbs. Live synthesis needs 5 convolvers and dropped out on phones and Chromebooks.

| Asset (`assets/futuris/`) | Length | MP3 / Opus | Play at |
|---|---|---|---|
| way-in-bell | 14.0 s | 225 / 174 kB | gain 1/3 on the bell bus |
| way-in-hum | 5.6 s, loop 3.0-5.5 | 90 / 80 kB | gain 1/16 |
| way-in-fall | 6.5 s, loop 4.0-6.4 | 104 / 60 kB | gain 1/8, 80 ms crossfade from the hum |
| way-in-clap | 11.2 s | 180 / 109 kB | summons' last thunder [NARRATIVE] |
| sphere-drone | 23.6 s, loop 1.0-22.5 | 283 / 269 kB | 0.425; good optional sphere ambience |

Note MP3 decoder padding: hum/fall loop points assume the file's own time base; prefer Opus or re-export exact WAV-derived loops.

"Light reverb" devices (mono impulse, duration min(d, 0.4d + 0.5)): touch-only, ChromeOS, <= 2 cores or <= 4 GB (SA:74).

## 10. The summons (S, SA) [NARRATIVE - drop as a gate; OPPORTUNITY as spectacle]

What it was: on Nova's first arrival, a small black sphere appears over the middle of the board and is the only thing that responds. The board is shielded and the dock, how-to-play and fullscreen buttons are hidden until the sphere is tapped. **Drop the gate, the hidden UI, the shield and the visited flag.** The visuals are the best shader work in this world; reuse for the black-hole square, the invite, the sphere's transition or an idle "attract" mode.

| Element | Recipe |
|---|---|
| Timing | build clock runs 4x (user: "it just takes too long for it to get going"). Real times after a 0.3 s delay: sphere appears 0.10 s, pieces turn 0.33 (0.5 s), lift 0.43 (1.1 s), ring opens 0.43 (0.4 s), waves from 0.9 s, full strength at 12.2 s |
| Sphere | r 0.42 square, black, Fresnel rim (1 - n.v)^2.5 x (0.4, 0.85, 1.0), pulse 1 + 0.26 sin(1.1t) + 0.08 sin(7.3t) sin(2.9t); drawn last, no depth test |
| Photon ring | annulus 0.9r-1.9r facing the camera, additive: edge line exp(-(d/0.045)^2) with 1% shiver and flicker, glow 0.55 exp(-d/0.16), sparse noise jets, slow turn 0.35 rad/s |
| Height | highest point at which it sits below 60% up the screen and under the title, clamped 0.9 sq to 1.2 board spans, eased 300 ms |
| **Gravity well** | grid lines subdivided (36 per line, border 48, glow 64x64 plane) and lifted: y = A/(1 + (r/s)^2), s = 0.3 extent, A = 0.45 -> 1.8 squares over the build, breathing 12% + 5%, inward pull 5-12%, one ripple per clap; relaxes flat in 0.9 s |
| Pieces | turn 55% toward the sphere, lift 0.62 sq, bob +/-0.38 sq at 0.075-0.125 Hz (+0.17-0.24 Hz), drift 0.12 sq, tilt 4 degrees: "more ghosty drifty" |
| Shock waves | screen-space, max 6: radius 0.5 screen-heights/s, width 0.035 + 0.06r, amplitude 0.022 x strength x fade over 1.7, R/B offset +/-12%, blue tint to 0.22. Beats every 3.0 -> 1.1 s; the first beat and then 15% -> 100% of beats bring thunder and a wave ("shock waves only blast out when the thunder hits") |
| Melt | whole-frame wobble amplitude 0.003, periods about half a minute; pinch 0.004 |
| Camera | slow orbit 0.045 rad/s, creeping in to 72% of the radius (tau 25 s), pausing under the finger |
| Sound | E-minor hum down 7 semitones: 27.5, 41.2, 55, 65.4, 82.4 Hz x 3 detuned saws, lowpass 254 Hz, level = build^2; thunder = brown noise lowpass 300 -> 70 Hz, 2.6 s + 5 s room; phone mix cuts below 120 Hz with a soft ceiling |

Reduced motion: no waves, melt, drift, orbit; well at half height without breathing.
[PERF COST] an extra full-resolution MSAA target each frame plus 3 texture reads per pixel.
Owner's framing for the well: "like a sheet of spacetime pulled up toward the singularity". [OPPORTUNITY] the ideal rebuild makes the lattice **always** this deformable shader: landing ripples (7.1), black holes as permanent dimples on their squares, and a well during the sphere transition.

**Unease** (U) [NARRATIVE - drop]: first-visit heartbeat (sine 150 -> 52 Hz lub-dub, every 1.3 -> 0.72 s) and ear ringing (steady 2640 Hz, 2.6 s room). Do not carry over; the drone file is optional ambience. `lost-hand-skin.webp` / `lost-hand-wire.webp` belong to the same story beat: drop.

## 11. Rendering cost and rebuild budget

| Item | Draw calls now | Notes |
|---|---|---|
| Board | about 11 | slab counts 6 (one per face material) |
| 10 pieces | 50 + 10 shadow | 5 layers each, transparent; grows linearly with the roster |
| Move markers | 8 (+1 hit) per move | about 100 for a rich selection |
| Landing | 2 (ripple, bloom) + 1-2 pulses + 4-6 slivers + 3-14 cubes | Opa ripple rewrites about 2200 vertices on the CPU per frame for 1.8-2.1 s |
| Floor wave | about 145 for 2-4 s | one mesh + geometry + material each |
| Crawl mass | 130-390 for 6-10 s | 66-129 per generation, 2-3 overlapping; the "single hottest per-frame loop" |
| Digital interior | 1-2 per piece, up to 7 pieces | clipping planes, wire up to about 11x11x11, InstancedMesh with full matrix rewrite |

- [PERF COST] ranking: (1) crawl mass, (2) five-layer glass per piece, (3) crackle grain timer, (4) per-object allocation and disposal in every effect (GC hitches exactly at touch-down), (5) markers, (6) SVG displacement filters and full-screen blend during VHS faults, (7) 4096 shadow map, clearcoat.
- Textures: board 2048², lattice glow 1024², soft sprite 256². No image assets needed in the world itself.
- Rebuild target: under 25 draws at rest. One instanced soft-quad/square pool (sprite or flat, additive, per-instance colour, size, birth, life, peak, envelope) evaluated in the shader covers bursts, pulses, debris, floor wave and crawl; one line pool covers arcs; the lattice shader covers ripples. Render on demand when nothing animates, waking for effects.
- A real selective bloom pass is affordable now; if used, lower the baked glow so lines keep crisp cores ("bloom", never "blown-out gaussian blobs"), and leave it off on the low tier, where the baked glow is enough.
- Tiers used so far (DPR cap / shadow): low 1.25 / 1024, mid 1.75 / 2048, high 2 / 4096.

## 12. Reusable assets

| Path | Size | Use |
|---|---|---|
| `assets/front/world-futuris.webp` | 1800x1125, 30 kB | world picker card, colour target |
| `assets/den/channels/futuris.jpg` | 512x384, 14 kB | small thumbnail |
| `assets/futuris/way-in-*.opus|mp3` | see 9.7 | sphere transition |
| `assets/futuris/sphere-drone.opus|mp3` | see 9.7 | optional sphere ambience |
| `assets/futuris/src/industrial-pulse-drone-27456.mp3` | 671 kB | source only, do not ship |

## 13. Must-keep checklist

1. Black void, glowing lattice, tinted goal rows, glossy slab. 2. Glass pieces with correct per-pixel layering, back edges visible, 1 px luminous edges, cyan vs burnt orange. 3. Reticle: slide-in, blink, triple lock strobe, sometimes debris; crush thicker/brighter. 4. Lattice ripple scaled by weight and shaped by the footprint; nothing but soft pulses for the Cabeza. 5. Rare arcs, x-ray scans, crawling mass, floor wave, all dim. 6. Ambience that swells as you zoom in and crackles up close; glass-crack landings, lower for heavier pieces. 7. Terminal copy (Reboot, Disconnect, Trace log, Purge rules, POV, Orbit, Dim). 8. Anomaly and Custom rules open to everyone at once. 9. Three sound channels. 10. Reduced motion honoured for **3D effects too**, and no full-screen inversions.
