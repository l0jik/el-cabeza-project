# 15. Worlds: the Theme Lab (nine looks), with the Monolith in depth

Sources read in full: `themes/lab/*.js` (specs "SP", factory "FA", scene "SC", ambient "AM", hud "HU", css "CS", audio "AU", paint "PA", monoliths "ML", monolith-ground "MG", monolith-markers "MM", monolith-sounds "MS", rockforms "RF", roughcut "RC", hewn "HE"), `apps/lab.jsx` ("LJ"), `docs/memory/theme-lab.md` ("TM"). There are no `themes/lab*.js` files outside the folder. Chassis lights ("X") looked up in `chassis/ElCabeza3D.jsx`.

Units: 1 square = **1.056 u**; slab margin 0.42; slab thickness 0.375; board top y = 0; default slab 11.4 x 11.4; piece cube = 0.87; Cabeza disc r 0.4328, h 0.2066 (1.0304 and 0.246, both x0.84). +X = columns, **+Z = Light's end, -Z = Dark's end**. Half-footprint of a move marker: `hx = cols*1.056*0.94/2` (0.496 for one square), `hz` likewise.

## 0. What this is, and the correction to the brief

- "Theme Lab" is **not a user-configurable look editor**. It is **nine fixed art directions** over the same game, each a data record, switchable live **without resetting the game** (LJ:1-16). Player-facing settings in the Lab are only: which direction, sound on/off, volume, reset view, full screen, hide controls. [ESSENTIAL]
- Each is offered as its own world (`lab-swiss`, `lab-monolith`, ...) in the world list. Former ids to migrate: `lab-bauhaus` -> `lab-monolith`; `?theme=elementarism` -> Swiss (unknown id = first) (LJ:42, TM:10-19).
- There were ten; owner: "Completely remove the Elementarism theme. Delete it." Do not revive it. Bauhaus was replaced by the Monolith on request.
- There is essentially no story here. The only gating is the shared "reality gate" (LJ:35-37) [NARRATIVE - drop].
- [OPPORTUNITY] Because every direction is data, section 9 lists the whole parameter space with the ranges in use: a real "make your own look" editor could be built on it. It would be a new feature, not parity.

| # | id | Name (short) | One-liner in world list | Tagline | Sides dark / light |
|---|---|---|---|---|---|
| 01 | swiss | Swiss Design (SWISS) | A rational grid, one red, nothing extra. | The International Typographic Style: a rational grid, one red, nothing extra. | Black / White |
| 02 | monolith | Monolith | Great stones on a barren plain, at dusk. | Great stones on a barren plain at dusk: basalt against sandstone, the board cut into the rock itself. | Basalt / Sandstone (descriptors "dark"/"light") |
| 03 | destijl | De Stijl | Mondrian's black lines and primary fields. | Mondrian's order: black structure raised, white fields recessed, primaries where they mean something. | Red / Blue |
| 04 | brutalist | Brutalism | Raw concrete: poured, cast, stencilled. | Béton brut. Poured, cast, stencilled. Mass over ornament. | Iron / Concrete ("dark"/"light") |
| 05 | newTypography | New Typography | The board set like a Tschichold page. | After Tschichold: the page is the architecture, the board a figure set into it. | Ink / Paper ("dark"/"light") |
| 06 | corporateSwiss | Corporate Swiss | A 1960s information system, consoles and all. | A 1960s information system: departure board, annual report, engineering console. | Navy / Platinum |
| 07 | neoBrutalist | Neo-Brutalism | Flat paint, thick outlines, hard shadows. | Flat paint, thick outlines, hard offset shadows, and a lot of nerve. | Pink / Yellow |
| 08 | minimalMono | Minimal Mono | Black, white, and almost nothing else. | Reduction to the edge of disappearance. Black, white, and the grey of opacity. | Black / White |
| 09 | ultimateFusion | Ultimate Fusion | Swiss, De Stijl and Brutalism in one machine. | Swiss measure, De Stijl structure, Brutalist mass: one architectural machine. | Charcoal / Bone |

Reference stills (512x384, low setup view, a loose preview piece in front): `assets/den/channels/lab-<id>.jpg` (9 to 34 KB each). [ESSENTIAL as look targets] They are partly stale: the numbers in their bar date from the ten-look era, and Brutalism's shows a stray concrete block since removed. The Monolith's is current.

---

## 1. Colour and light: read this before porting any hex value [ESSENTIAL]

The old renderer is three.js r128 with **no colour management and linear (raw) output**: hex colours go into the lighting sum unconverted and come out unconverted. Lights use the pre-r155 convention (a white light of intensity 1 hitting a white matte face square-on gives exactly 1.0). A straight copy into the latest three.js will look wrong.

- Port either (a) with `ColorManagement.enabled = false`, `outputColorSpace = LinearSRGBColorSpace` and light intensities x PI, for a faithful first pass, or (b) properly managed, colours tuned against the stills. Prefer (b) for the Monolith, (a) or unlit/baked materials for the flat looks.
- r128 ACES divides exposure by 0.6 internally, as current three does.
- `toneMapping: "none"` in Swiss, De Stijl, New Typography, Neo-Brutalism, Minimal Mono ("the flat graphic directions want their whites white"); ACES in the rest (AM:26-31).

Light rig, shared by all worlds (X:6691-6839): ambient, hemisphere, `key` directional from (9, 13, 5) casting the only shadow (map 4096 / 2048 / 1024 by tier; ortho half-extent max(9.5, slabMax*1.414/2+1.5), near 1, far 40, bias 0, normalBias 0.004, radius 1.6), `fill` from (-7, 5, 10), `back` from (-5, 4, -11).

Total light multiplier each face receives (computed; >1 clips to white when tone mapping is off):

| Look | Top | +Z | -Z | +X | -X |
|---|---|---|---|---|---|
| swiss | 1.35 | .93 | .68 | .93 | .74 |
| monolith (ACES 0.95) | 1.58 | .71 | 1.30 | .78 | .86 |
| destijl | 1.47 | .95 | .70 | .95 | .74 |
| brutalist (ACES 1.1) | 1.77 | .86 | .39 | 1.14 | .40 |
| newTypography | 1.31 | .89 | .66 | .90 | .70 |
| corporateSwiss (ACES 1.25) | 1.88 | 1.07 | .80 | 1.10 | .79 |
| neoBrutalist | 1.36 | .98 | .78 | .95 | .83 |
| minimalMono | 1.25 | .93 | .76 | .94 | .80 |
| ultimateFusion (ACES 1.18) | 1.84 | .95 | .62 | 1.12 | .59 |

[BUG] Consequence: pale boards in the un-tone-mapped looks **blow out to pure white**. Measured in the stills: New Typography's parchment `#F3ECDD` renders `#ffffff`; Neo-Brutalism's lavender checker (`#D8CCFF` / `#CDBEFF`) and its mint goal rows (`#B6F2D2`) render as white, so **its goal rows and checker are all but invisible**. In the rebuild make the tops of flat looks reproduce the authored hex (unlit board plus a shadow layer), and check with the owner's eye: intended colour versus the white he has been seeing.

Measured on-screen targets (sRGB from the stills):

| Look | Background | Board | Dark piece top | Light piece top |
|---|---|---|---|---|
| swiss | `#ffffff` | `#fffffd` | `#1f1f1f` | white |
| destijl | `#ffffff` | white | front `#e12b20` | front `#1841aa` |
| brutalist | floor `#c5c4c2` | `#d4d3d1` | front `#0a0907` | front `#adaca8` |
| corporateSwiss | `#2d476c`, hot corner `#aab8c3` | `#203457` | `#111d37` | front `#585f65` |
| neoBrutalist | `#c8f2dc` | `#ffffff` (should be lavender) | `#ff52a7` | `#ffef5b` |
| minimalMono | `#ffffff` | white | `#0e0e0e` | white |
| ultimateFusion | `#848077` | `#dcdbd7`, frame `#454336` | front `#171614` | bone |
| monolith | sky `#79626c`, low sky `#866c75`, horizon `#3d3c4a` | `#8d7a74` | far basalt `#151821` | sunlit top `#fffdc6` |

---

# PART A. THE MONOLITH

## 2. Art direction in ten lines [ESSENTIAL]

1. A cracked, barren rock plateau at dusk, seen from close to the ground, with huge natural stones round the horizon. "imposing unreal topography & terrain ... as if being viewed from ground level".
2. **There is no board object.** Ten by ten squares are chiselled, crookedly, into the level floor of the plateau itself. "Make the board a seamless part of the ground."
3. Two palettes from the land: **basalt** (blue-black grey) and **sandstone** (warm tan). "2 contrasting color palettes ... like a natural board game".
4. Pieces are rough-cut stones with flat fractured facets and sharp arrises; no two alike; no symbols on them.
5. Light: cool moonlight as key from above, blue sky in the shadows, a strong low ember-orange rim from the dusk behind Dark's end.
6. Sky: near-black zenith going to dusty mauve-rose at the horizon behind Dark's end, thin crescent moon, first stars, low dark cloud banks.
7. Every shape in the piece set stands enormous in the landscape as weathered geology (arches, fins, balanced rocks).
8. The whole world (land, sky, moon, lights) is **one place**; the player walks round it. Nothing spins like a turntable.
9. Mood: silent, ancient, heavy. The sound is recorded real stone, low and massive, with an echo off distant rocks.
10. UI: carved inscription capitals (Cinzel) in bone on night-stone slabs, one ember accent.

Owner's own list to keep in mind (TM:399-405, MG:1-10): "Prehistoric stone wilderness. Alien sandstone landscape. Ancient eroded badlands. Surreal geological formations. Fossilized-looking terrain. Desolate stone wilderness. Monumental natural sculptures. Sharp, fractured rock surfaces. Irregular geometric rock structures. Polygonal stone formations. Jagged ridgelines and fractured plateaus. Massive angular boulders. Naturally sculpted stone corridors. Interlocking rock formations." Real-world reference: the jointed rock of **Muley Point, Utah**.

Owner's rejections and corrections (all binding):

| Wish | Where |
|---|---|
| "No, the blocks, themselves need to be rough-hewn, not perfect looking" then "must be more rough cut than they currently are" | TM:541 |
| "Remove the spirals off of the cabeza pieces. They look stupid." -> Cabeza bare | SP:122 |
| "I don't want just the board to spin ... when you rotate the board the entire 3D world rotates instead of just the board" | ML:9 |
| Grid: "It's like sawtooth. We're not looking for sawtooth ... a long, kind of slightly arcing crack. As long as the overall grid is adhered to, there can be more variety" | MG:79 |
| "The ground should look ... more messed up. I mean, more cracks, I guess, hairline cracks ... weathering and erosion" | MG:492 |
| "make the background ones more varied, and make sure that all the different shapes of the pieces, including Cabeza Nova, are represented" | ML:14 |
| Markers: "Let's do dressed margin with a subdued firelight", then "Dim the move markers on monolith by 25%" | MM:548 |
| "Whenever any piece move, this ring shows up ... I don't think I like it" -> no ring on ordinary moves | AM:279 |
| "Why is the selection ring changing sizes?" -> ring size from squares, never from a rotated bounding box | AM:58 |
| Sound: "non-synthesizer generated. I want real massive: thud / boom / scraping"; "These are massive monolithic stones slamming down"; "Rolling should not make a slide sound"; slide sound "only for pieces slides or for the cabeza" | AU:240 |
| No flavour line after a game ("Set in stone." removed) | X:14961 |

## 3. Monolith identity and palette (SP:80-158) [ESSENTIAL]

Also FA:92-99, `themes/side-names.js:41-49`, `themes/points-glow.js:48-83`.

| Token | Value | Token | Value |
|---|---|---|---|
| page bg | `#14161C` | accent (dusk ember) | `#D98C5F` |
| bg secondary | `#1C1F27` | accent 2 (moonlight) | `#8EA2C4` |
| surface (slabs) | `#22252E` | accent 3 (sandstone gold) | `#C7A06A` |
| text (bone) | `#E9E4D8` | board surface / grid | `#5A5A5C` / `#17181B` |
| text secondary | `#A39E95` (HUD labels `#C9C3B8`) | basalt UI swatch / its ink | `#2C2E33` / `#E9E4D8` |
| border | `#454955`, 1 px, radius 2 | sandstone swatch / its ink | `#C4A47A` / `#1E1F23` |
| shadow | 0 16px 36px rgba(0,0,0,.55) | black hole | `#08090B` |
| Action dots | basalt `#8d939e`, sandstone `#e2c79c` | corner call after a game | basalt `#9fb4d9`, sandstone `#f0a868` |

- Type: display Cinzel 500/700/900 (weight 700, tracking .06em); body and mono Alegreya Sans 400/500/700/800; labels uppercase, tracking .22em. UI transitions 320 ms `cubic-bezier(.2,.7,.2,1)`.
- Words: views "Player", "Plan", "Room" (Room unused: no room); end game "Leave the stones"; new game "Raise the stones"; move log "Carvings"; plain rules "Old ways"; next "Next". Tooltips must still say plainly what each is.
- Lights: ambient `#7d86a6` .14; hemi sky `#5d6a92` / ground `#2a221d` .34; key `#c6d0ec` .86; fill `#7a88b2` .18; back `#ff9a72` **1.15**. ACES, exposure .95.
- Side buttons and chips are filled with their stone's colour and lettered in its ink, at full strength, the pick ringed (FA:92-99).

## 4. Monolith camera [ESSENTIAL]

Source: SP:152, ML:26-34, X (free camera).

- Player view pitch **1.12 rad** from vertical (others 0.5 to 0.84), so land and sky enter the top of the picture. Plan view is top-down.
- Drag down to **1.45 rad** (almost ground level; the usual limit is 1.25).
- Free camera: target may wander **20 u** from the board, target y -0.5 to 6. Camera body confined to a box in the land's own frame: x and z in [-24, 24], y in [0.9, 120] (SP:152). Every rock lies outside it or under 0.9, so the camera can never enter stone.
- The old engine turned the board and kept camera heading fixed, then turned land, sky and lights along with it, which is visually identical to a true orbit. **In the new engine simply orbit the camera and keep land and lights still.** [BAGGAGE - drop] all of the light counter-rotation in ML:962-984.

## 5. Monolith land

All geometry is generated from fixed seeds: "the same land every visit". Detail tiers: weak device (tier low) versus normal.

[OPPORTUNITY, strongly recommended] Generate once offline and ship as compressed GLB plus KTX2 (or generate in a worker and cache). The recipe is pure functions with no DOM apart from three painted sheets. Keep the parameters below as the art spec either way.

### 5.1 Layout [ESSENTIAL]

Source: ML:26-50, `floorRect`, `ledgeLine`, `groundAt`, `terrainGeometry`.

| Zone | Extent |
|---|---|
| Floor | level y = 0, rectangle half-size `(slabX/2 + 0.55, slabZ/2 + 0.5 + 2.3 + 0.45)` = 6.25 x 8.95 on 10x10 (board plus the setting-out bench at each end) and every polygonal plate that rectangle touches, so its outline is ragged, never a rectangle |
| Plateau of plates | from the floor out about 12 u (6 to 17 by direction: `12 + 7*(noise-.5) + 3*(noise-.5)`) |
| Broken slope | two ledges, drops 1.3 to 2.2 and 1.8 to 3.2, about 6 u wide, then scree |
| Plain | rolling +-1.2 (long wave, freq .016) and +-0.45 (freq .07), out to radius 170 |
| Tall rock | nothing nearer than radius **37** (24*sqrt2 + 3) |
| Sky dome | radius 150; fog linear 40 to 148, `#3e3c4b` |

Rebuilt when the board size changes (synchronously). [BUG, minor] The tall formations are not re-seated then: their foot heights keep the first board's ground.

### 5.2 Plates (MG:262-488)

- Voronoi of points on a jittered grid, spacing 2.15 (weak 2.8), jitter +-47%, over |x|,|z| <= 40; beyond 3 u from the floor 30% of points are dropped so plates vary in size.
- Floor cells: y = 0, no crack between neighbours, no tilt; outer edge inset .035 with a wall to -0.9.
- Plateau plate top height: `.03 + .1*ease(d/2.5) + .4*ease((d-1)/9)*(.3..1) +- .1`, clamped .02 to .7; 8% stand .15 to .35 higher; tilt +-.025 (25% of them +-.08). Crack gap `.03 + min(.09, d*.004) + up to .025` a side. Bevel .05 to .13 wide, dropped .025 to .075. 28% of larger plates (area over 1.2) are split in two by a crack. 5% beyond d = 4 are missing (a pit). Slope plates tilt down the slope .06 to .24.
- Shading flat, facet by facet. Walls at 60% of the top's colour, bevels 108%.
- Colour: pale slickrock (.55,.52,.47) under the board, blending with distance (22% at the board to 84% by 10 u out) toward basalt (.30,.31,.33) at -Z and sandstone (.70,.58,.45) at +Z, a ragged noise boundary, times .88 to 1.12 mottle. "dark and light stones both read on it".
- Cost: 418 plates / about 11,100 triangles normal, 228 / 6,000 weak.

### 5.3 The chiselled grid (MG:50-260) [ESSENTIAL: the board's identity]

A transparent painted sheet over the floor at y = .003 (+.32 u margin; 168 px/u, max 2048; weak 92 px/u). Lit, not emissive.

- Each line is cut in **runs** of one to five squares; each run picks a style, never knowingly twice in a row (one re-draw), and ends within +-.035 u of true. Never more than about a tenth of a square off.

| Style | Share of 12 | Length sq | Width x | Floor darkness | Lit wall | Chips | Shape |
|---|---|---|---|---|---|---|---|
| arc | 3 | 2-5 | .75-1.05 | .92 | .85 | .30 | bows .045 to .10 u to one side |
| chisel | 2 | 1-3 | 1.05-1.35 | 1 | 1.05 | .10 | near straight, crisp |
| worn | 2 | 1-3 | 1.25-1.6 | .5 | .4 | .18 | wide, soft, wanders +-.04 |
| kinked | 2 | 1-2.5 | .7-.95 | 1 | .75 | .5 | 1 to 3 turns, straight legs, offsets +-.075 |
| step | 1 | 1-2 | .8-1.05 | .95 | .9 | .4 | sidesteps .045 to .08 partway |
| fine | 2 | 1-3 | .36-.5 | 1 | .4 | .12 | narrow ragged crack; never used on the border |

- Base width .062 u inside, .10 on the border, x(.7 to 1.3) by noise. 14% of runs carry a second thin crack that splits off and rejoins (.035 to .055 away, 32% width).
- Paint order: patchy fresh stone halo `rgba(246,238,224,<=.16)` 2.4x width; shaded wall `rgba(4,4,6,.5)` 1.2x; floor `rgba(30,27,24,.78)` .9x; core `rgba(8,8,9,.85)` .5x; lit wall `rgba(240,231,214,.52)` .3x, offset .4 to the **-x/-z** side (light arrives from +x/+z). Then chips (r .012 to .034, 7% big spalls .04 to .08), a worn pit at each true crossing (r .03 to .055), and about 0.6 hairline cracks per square, .08 to .38 long.
- Goal rows: only a shade darker, `rgba(16,13,11,.13)`, wavy edges. [OPPORTUNITY] Very hard to read at dusk; consider a slightly stronger wear cue.
- [OPPORTUNITY] Replace the painted highlight with a height/normal map so moon and ember light really rake the grooves.

### 5.4 Weathering

Source: ML `slickTexture`, `plateMaterial`; MG:490-621 (`wearSheet`).

Two layers: "wide enough to outlast the mipmaps" (one-texel lines vanish at play distance; keep cracks at least 1.5 to 3 texels).

1. **Tiling slickrock**, 1 tile = 4.5 u, 1024 px (512 weak), triplanar: base `#c2bcb3`, 70 mottles, pits with lit rims, a periodic net of crazing strong in patches, 60 wandering hairlines with lit lips, 12 sand pans `rgba(214,198,166,.3)`, 9 lichen clusters (grey-green `98,104,86`, pale yellow `196,194,140`), 6 salt patches, grain.
2. **One non-repeating wear sheet** over the floor and 2.6 u beyond (max 2048 px; weak 1024), multiply blend where mid-grey is neutral, only on up-facing surfaces: 46 sand drifts along floor edges, 22 dust, 34 desert varnish stains, 12 rust, 8 salt, 14 lichen clusters, 22 exfoliated patches (.25 to .85 u) with ragged stepped edges, 12 sandy pans, 13 crazing patches (.9 to 2.2 u), 16 long branching fractures (2.5 to 8 u, .035 to .06 wide: dusty halo, black core, lit -x/-z lip). **Faded over the board** to 35 to 70% strength so squares and pieces read.

### 5.5 Formations [ESSENTIAL that all piece shapes appear]

Source: ML `PIECE_FORMS`, `pieceRock`, `OTHER`, `MID`, `FAR`, `planLand`, `buildJob`, `shadowRibbon`; colours RF:210-216.

Every piece kind, 18 in all (5 standard, 13 Nova), stands as weathered rock, **basalt copies behind Dark's end (-Z), sandstone behind Light's (+Z)**, within +-1.25 rad of that end, nearest edge outside radius 37, centres out to about 37 + 34 + their own radius (more if crowded), cube size 5 to 7.4 u. Weak devices: one copy each, sides alternating. Poses:

| Piece | Pose (second = Dark's variant) |
|---|---|
| Cabeza | a disc standing on edge, r 1.05 cube, half-thickness .32 cube |
| Turrito | a block balanced on a pedestal worn narrow |
| Opa | 2x2x2 block |
| Flaco | standing pillar; fallen column |
| Chato | upright fin 1x2x2 |
| 1x3 | pillar; fallen column |
| 2x3 | low slab; standing slab |
| Codo, three Arcos, Rayo, Zeta, Cruce, Bota | upright, broad face turned to the board (+-.25 rad); Codo an overhang, Arcos real arches, Zeta and Cruce balanced on one cube, Bota a pillar with its foot out |
| Hombro, Zurdo, Diestro | corner with spire; mirror-image stepped blocks |

Other rock, radius 62 to 112 (18; weak 9): 4 capped spires (hoodoos, 10 to 22 tall), 2 fin groups, 1 faceted dome, 2 balanced angular blocks, 3 heaps of fallen boulders, 1 free arch, 2 jointed shelves, 2 corridors, 1 jagged ridge. Horizon, 112 to 150 (166 at most): 4 mesas (10 to 25 tall, 16 to 34 wide), 4 buttes (17 to 33), 2 ridges.

- Stones (dark band / light band, 0 to 1 rgb): basalt (.19,.20,.22)/(.27,.28,.30); sandstone (.56,.46,.35)/(.70,.60,.46); redrock (.44,.31,.23)/(.60,.44,.32); cream (.60,.55,.45)/(.75,.69,.57); grey (.40,.39,.37)/(.52,.51,.48). Each with dark varnish streaking down steep faces (45%), lichen (.55,.60,.47) on tops, baked AO (.42 to 1), darker foot over the lowest 2.5 u.
- Making: signed distance shape; 4 to 10 fracture planes cutting 20 to 34% of the way in from the outline; two-scale noise wear; soft strata eaten back; 1 to 3 vertical joints; an undercut notch near the foot; meshed (surface nets), **flat shaded** ("smooth shading made every block look worn soft as clay"), triplanar grey detail texture (streaks, bedding, pits), 1 tile = 7.5 u.
- **Keep the moon's bearing clear** of tall rock (its angular width + .18 rad): it sits so low anything on its line hides it.
- Painted long shadows on the ground for any rock 6 u or taller: ribbon toward **+Z**, length min(1.7 x height, 64), 90% of the narrower side widening 45%, `rgba(6,6,10,.62)` fading to 0, cut off 3 u before the plateau.
- Rubble: 420 stones (170 weak), three angular shapes instanced; 30% small (.08 to .32) on plates, never on the floor or in cracks; the rest scree .25 to 2.45 on the plain.
- Built progressively after the land shows, up to 28 ms of work per timer slice, so rock pops in over the first second. [OPPORTUNITY] pre-bake, or fade in from fog.

### 5.6 Sky (ML:284-353)

- Equirect painting 2048x1024 (1024x512 weak), unfogged, not tone mapped: zenith `#0B0E16`, high `#161B29` at 45%, mid `#262B3F` at 80%, horizon band `#4A4656`; below the horizon the fog colour. Glow centred on -Z at the horizon: `#C98E93` .55, `#E2A98A` .6 (tighter), `#6E6177` .35 (wide). About 1,840 stars, denser at the zenith and away from the dusk, 4% larger. 22 low dark cloud banks `rgba(22,24,34,.55-.85)`, lit rose beneath near the dusk.
- Moon: direction (.32, .12, -.94), about 7 degrees up, a little right of a Light player's line; thin crescent `#ECE8DD`, lit on its lower left, disc about 3.7 degrees across, faint halo .18.
- [BUG / OPPORTUNITY] **The light contradicts the sky.** The "moonlight" key comes from (+9, 13, +5), but the moon hangs at -Z; painted rock shadows run toward +Z while piece shadows run toward -X/-Z. A coherent rig (key from the moon's side, higher than drawn, or dusk as the long-shadow light) would be a visible gain; the grooves' lit walls must then flip.
- Nothing in the sky or land moves. [OPPORTUNITY] very slow cloud drift, dust on the plain, a star or two twinkling; keep it nearly still.

## 6. Monolith pieces (RC, SC:209-247) [ESSENTIAL]

Main function: RC `cutStone`; texture PA:573-615.

- Each piece is **its own stone**, seeded by its id, cut inside its own cubes, so silhouette and footprint stay exact: never past its box.
- Recipe per stone (cube S = .87; "big" = sqrt(min side / S)): inset .035 S; 8 corner breaks .10 to .25 S x big, 12 arris facets .05 to .18 S x big, each face split into 2 to 3 + .6 x area facets off true .02 to .09 S; wear noise .03 S on old skin, 30% of that on fresh breaks; sandstone also gets soft bedding .018 S; arrises then snapped back sharp where planes meet.
- Odd shapes cut from their real cubes with inner corners slightly rounded. Cabeza: a round stone cut the same way (16 rim facets, 10 face facets), **bare**.
- Colour baked per vertex: bands (scale 3.2 / S), varnish, lichen, darker hollows, flecks .92 to 1.08, from the STONE tables above. Material: roughness .94, metal 0, flat shaded, grain triplanar in the stone's own frame (basalt: mottle, dark grains, pale vesicles; sandstone: rust blooms, grains). Bedding lives in the vertex colours so it runs through every face the same way.
- **The same stone turns with the piece**: a roll shows the same facets come down where they went over. In a new engine this is free if the mesh is kept and only its orientation changes. On undo or replay, choose whichever of the cube's 24 orientations matches the piece. [BAGGAGE - drop] the clone-and-rotate cache.
- Triangles normal / weak: Cabeza 4,570 / 2,050; Turrito 1,630 / 750; Flaco 2,840 / 1,270; Chato 4,530 / 2,040; Opa 6,610 / 3,070. Generation 3 ms (cube) to 15 ms (Hombro). [PERF COST] the Cabeza is over-tessellated for its size. [OPPORTUNITY] bake a few variants per kind plus normal maps.
- Two stones do read against floor and each other, but basalt in shadow at dusk is very dark; keep the ember rim strong.

## 7. Monolith marks

Source: AM `buildSelection`, `burst`; SC `carvedPit`, `buildBlackHoleVisual`, `buildMissingSquareVisual`.

| Mark | Spec |
|---|---|
| Selected piece | ember ring `#D98C5F`, .95, .05 u wide, outer radius `max(w,d)/2 + .16` where w,d = squares*1.056 - .1; inside it a glow disc at .16; y about .056. Hover: same at 45% |
| Landing | "dust": 18 flat grey chips `#6a6660`, .03 to .08 u, driven out .5 u from the footprint edge, 620 ms (fade in 15%, out 85%) |
| Crush only | ember ring from .9r to r growing 70%, 900 ms. Never on an ordinary move or merely because a mesh is animating |
| Black hole | cut into the floor: jagged 22-point pit `#08090B`, base radius .42 u (HOLE_RADIUS, wobbling to about +21%), rim ember .85, outer edge at least 6% beyond the pit **at every angle** (owner's flicker bug) |
| Missing square | jagged pit `#08090B`, .94 of a square, chipped edges, no rim |

### 7.1 Move marker: the "hearth" [ESSENTIAL]

Source: MM `marginSheet`, `fireSheet`, `buildMonolithMarker`, `MARKER_LEVEL`.

Two layers per destination footprint, everything at **.75** (MARKER_LEVEL), over the common hot/cold opacity (about .35 / .9, times 2.1, max 1; 130 ms fade).

1. **Dressed margin** (y .009): a chiselled band inside the footprint edge, .085 u wide (crush .10), edge uneven with spalls and chips, chisel strokes across the band, recessed with a normal map so the light rakes it; fresh stone (204,189,160) at .9. Middle left untouched.
2. **Subdued firelight** (y .012, additive): a warm pool over the footprint, uneven edge, gold to orange to red (255, 88-180, 22-72), alpha .48 at the heart, reaching .15 u out, **at .42 strength**; flicker 60% amplitude: `1 - .108 + .06*sin(7.3t)*sin(2.9t+1) + .048*sin(17.1t + sin(3.7t))`; about 3 embers a square (n = squares x 7 x .4), rising to .41 u.

**Crush** (enemy Cabeza there): margin glows ember (255,138-198,76, emissive `#ff7a3a` .75), a deep cross cut corner to corner, firelight redder, alpha .7, reaching .44 u beyond the square with twelve glowing cracks, three at each corner, so it reads round the Cabeza standing on it; about 5 embers a square, rising to .56 u.

Alternates built and rejected, reachable by `?marker=` [BAGGAGE - drop unless wanted as options]: `cupring` (cup-and-ring carvings), `hand` (red-ochre hand stencils), `fire`, `beam` (shaft of light, dust), `margin`. The earlier ring of small standing stones was disliked.

## 8. Monolith sound [ESSENTIAL]

"real stone, recorded", nothing synthesised. Slides grind; rolls are silent until they land. Ambient: none.

### 8.1 Assets (reuse as they are; all CC0; `assets/monolith/`)

| File | Size mp3 / opus | Contents |
|---|---|---|
| `monolith-hits` | 177 / 95 KB | 11 s mono, one hit per 1 s slot: 0-4 thuds, 5-8 knocks, 9-10 rubble thumps; each peak .708 |
| `monolith-falls` | 237 / 128 KB | 11.8 s stereo: smash 0-1.6; rockfall 1.6-9.2; tumble 9.2-11.8 |
| `monolith-drags` | 127 / 87 KB | 9 s mono, seamless loops: grind (stone door) .35-4.35; rub 5.15-8.45 |

Play a hit from its detected attack (first sample over 2% of slot peak, less 2 ms) to where it falls under .5% (plus 20 ms). Credits must be kept on the About card, exact text: "The Monolith's sounds are recordings of real stone, from freesound.org, all CC0, cut and levelled for the game: heavy thumps on stone by vestibule-door; rocks thrown on a pile of rocks by Nox_Sound; a brick dropped on bricks by jackthemurray; a concrete smash and a brick moved over rubble by magnuswaker; a rock slide on Cathedral Mountain by betchkal; rocks tumbling down stone stairs by Fission9; a heavy stone door by PostProdDog; and stone rubbed on stone by Tim_Verberne."

### 8.2 Weight rules (MS:55-94)

- `u` = cubes, 1 to 8. `contact` = squares of the face it lands on (max u). `size = contact * cbrt(u)` (u when contact unknown).
- `rate = .86 / size^.25` (.86 cube to .51 Opa), +-3%.
- `fall = (hypot(z0,z1) - z1)/2` cubes, z = height before/after (cube .21, Flaco tipped over .62, stood up .12, Opa .41; a piece set down .2).
- `slam = clamp(log2(u*max(.05,fall)/.2) / log2(3.3/.2))`; `level = .6 + .4*slam`; `deep = log2(size)/3`.
- Drag rate `1.15 / cbrt(u)`.

### 8.3 Cues (rate, gain; LP = lowpass; echo = send level)

Source: AU:240-345 (cues), AU `plainEcho`.

| Cue | Layers |
|---|---|
| Landing | thud at `rate`, .36*level, echo .26+.24*slam; **same** thud at rate*.55, (.18+.34*max(deep,slam))*level, LP 140; knock (not slot 6) at rate*.95, (.25+.05*slam)*level, LP 3200; if slam > .3 rubble at rate*.85, .3*(slam-.3)/.7*level, after 45-80 ms, echo .2 |
| Roll start | silence |
| Slide (Cabeza or a slid block) | loop for the glide (min .25 s; 25% in, hold to 70%, out), level .14 + .2*(u-1)/7; heavy = clamp((u-1.5)/4): rub at rate*1.1 x (1-heavy) + grind x heavy*1.2; **no landing hit** |
| Crush | smash .88 at .24 echo .3; thud .55 at .3 echo .25; same thud .30 at .42 LP 140; tumble 1.0 at .15 after 160 ms |
| Win | smash .5 at .3 echo .35; thud .45 at .32; rockfall .82 at .24 after 280 ms |
| Turn change | thud .78 at .09 LP 520 echo .45 |
| Select | knock 1.1 at .22 + thud 1.45 at .10 |
| Deselect / hover | knock .95 at .16 / knock 1.55 at .05 HP 400 |
| Refused | thud 1.45 at .2, thud 1.32 at .15 after 110 ms |
| Panel open / close | knock 1.25 at .08 / 1.05 at .07 |
| Entering the world | thud .6 at .5 echo .35; rubble .7 at .3 after 50 ms |

Echo off the stones: two taps, 190 ms LP 1300 x .42 and 410 ms LP 800 x .20 (no convolver). Every gain +-6%. Files fetched when the world opens, decoded on the first gesture; silent until ready, never a synth stand-in. A crush or win must not exceed the other worlds' loudest; the smash at full strength was 10 dB too hot.

---

# PART B. ALL NINE LOOKS: THE PARAMETER SPACE

## 9. Every parameter and the range in use (SP)

| Group | Parameter | Range or values across the nine |
|---|---|---|
| colors | bgPrimary, bgSecondary, surface, textPrimary, textSecondary, accentPrimary, accentSecondary, accentTertiary?, boardSurface, boardGrid, pieceDark, pieceLight, inkOnDark, inkOnLight, panelInk?, hole? | hex (Minimal Mono uses black at alpha) |
| typography | font url; display, body, mono stacks; displayWeight | 300 to 900 |
| | tracking / labelTracking / labelCase | -.04 to .06em / .02 to .22em / none, uppercase, lowercase |
| spacing | unit / gutter px | 4 to 8 / 16 to 28 |
| borders | width / radius / colour | 1 to 6 px / 0 to 10 px |
| shadows | x, y, blur, opacity, colour | 0-8, 0-16, 0-36 px, 0-1 |
| board | paint (texture recipe); grid (hairline, groove, bars, ink, engraved, thick, crosshair, channels); gridOpacity .55-1; sideColor; roughness .32-1; metalness 0-.7; clearcoat 0-.6 | |
| | goal, coords | [BAGGAGE] written but **never read**; the painter decides |
| pieces | edgeRadius .008-.07; outline thickness .006-.03 + two colours or none; inner edge colours or none; per side colour, roughness .18-1, metalness 0-.85, clearcoat 0-1, texture (iron, concrete, paintedMetal, composite, basalt, sandstone, none); mark (cabezaYellow, code, glyph, serial, sticker, idCoord, none); hardShadow; hewn | |
| marks | indicator (9), selection (9), landing (tick, dust, depress, inkBlot, scan, pop, clamp, none) | |
| ground | sheet, monoliths, mondrian, plinth, typeSheet, console, offsetSlab, void, machine | |
| hud | one composition each | |
| animation | speed 90 to 320 ms; ease; enter (curtain) | |
| lighting | toneMapping none/aces; exposure .95-1.25; pitch .5-1.12; ambient .12-.56; hemi .30-.46; key .42-1.55; fill .12-.34; back .06-1.15 | |
| audio | voice id | |
| words | views[3], endGame, newGame, moveLog, plainRules, nextGame | |

### 9.1 Colours and chrome geometry

Source: SP:27-495; dots and corner call from `themes/points-glow.js:48-83`. Hex values without `#`.

| | swiss | destijl | brutalist | newTypography |
|---|---|---|---|---|
| bg / bg2 / surface | F8F9FA / ECEDEE / FFFFFF | F4F2EC / FFFFFF / FFFFFF | B8B4AC / 9E9A92 / CFCBC3 | F1EADB / E6DDC9 / F7F1E4 |
| text / 2 | 000000 / 5C5F63 | 0E0E0E / 4A4A4A | 111111 / 3B3936 | 141210 / 5E5850 |
| accents | E63946 / 000000 | D7261E / 1B3FA0 / F2C914 | 111111 / FF3B00 | D0021B / 141210 |
| board / grid | F4F4F2 / 111111 | F6F5F0 / 0E0E0E | A9A59D / 2A2826 | F3ECDD / 141210 |
| piece UI dark / light | 111111 / FAFAF8 | D7261E / 1B3FA0 | 2B2A28 / C9C5BC | 141210 / F1EADB |
| ink on dark / light | FFFFFF / 000000 | FFFFFF / FFFFFF | D8D4CB / 161514 | F1EADB / 141210 |
| border | 1px r0 000000 | 6px r0 0E0E0E | 4px r0 111111 | 3px r0 141210 |
| shadow | none | none | 8 8 0 solid 111 | none |
| dots dark / light | 8c8c8c / ffffff | d7261e / 3a5ccc | 8e8b86 / d5d3ce | 8c8781 / f4ecdc |
| corner call | e63946 / ffffff | d7261e / 3d66ff | ff3b00 / e4ddd0 | d0021b / fff6e6 |

| | corporateSwiss | neoBrutalist | minimalMono | ultimateFusion |
|---|---|---|---|---|
| bg / bg2 / surface | 0F1D33 / 16284A / 1B2F52 | C9F2DD / FFF4D6 / FFFFFF | FFFFFF all | 2B2B2B / 1F1F1F / EAE6DF (panel ink 2B2B2B) |
| text / 2 | F2F4F7 / 8C9AB3 | 000000 / 2B2B2B | 000000 / black .45 | EAE6DF / A39E95 |
| accents | FFC400 / 5E6E88 | FF4F9A / 7B5CFF / FFE14D | 000000 / black .3 | C1121F / F2B705 / FDF0D5 |
| board / grid | 22385E / 8FA3C4 | D8CCFF / 000000 | FFFFFF / 000000 | E3DED5 / 2B2B2B |
| piece UI dark / light | 1A2B4A / D8DEE8 | FF4F9A / FFE14D | 0A0A0A / FFFFFF | 2B2B2B / EAE6DF |
| ink on dark / light | FFC400 / 0F1D33 | 000000 / 000000 | FFFFFF / 000000 | F2B705 / 2B2B2B |
| border | 1px r2 5E6E88 | 3px r10 000000 | 1px r0 black .14 | 3px r0 EAE6DF |
| shadow | 0 2 6 black .45 | 5 5 0 black | none | 6 6 0 0A0A0A |
| dots dark / light | 5d78a6 / c5cbd5 | ff62c6 / ffee5e | 8c8c8c / ffffff | 8b867f / ebe6dd |
| corner call | ffc400 / cfe0ff | ff4f9a / ffe14d | bfbfbf / ffffff | c1121f / f2b705 |

Derived rules (FA:55-122): selected button = accentPrimary with whichever of surface or ink contrasts better; modal backdrop .42 of black, white in Minimal Mono, else the text colour when the text is dark. Side buttons are filled in side colours with their own ink only in Monolith, De Stijl, Neo-Brutalism (owner: words were lost, "blue on red").

### 9.2 Type, pace, words

Source: SP:27-495.

| Look | Display / body / mono | Weight, tracking, label | Speed, ease | Curtain | Words: views; end; new; log; plain rules; next |
|---|---|---|---|---|---|
| swiss | Helvetica Neue, Inter Tight (all) | 800, -.035em; .02em as typed | 160 (.2,0,0,1) | wipe | Player, Plan; End; Restart; Record; Default rules; Next |
| destijl | Rubik Mono One / Karla / Karla | 400, .02em; .12em caps | 200 steps(4,end) | bars | Player, Plane; Close the plane; Recompose; Composition; Pure rules; Next |
| brutalist | JetBrains Mono (all) | 800, -.02em; .04em caps | 90 linear | slam | Player, Plan; Demolish; Pour again; Cast log; Raw rules; Next |
| newTypography | Archivo variable width 62-125 (all) | 900, -.04em; .14em caps | 180 (.25,.1,.25,1) | set (fade) | Player, Plan; Close the page; New page; Colophon; Plain setting; Next |
| corporateSwiss | Barlow Semi Condensed / same / Share Tech Mono | 700, .01em; .18em caps | 140 (.4,0,.2,1) | flap | Player, Plan; Cancel service; Next departure; Departure board; Standard timetable; Next service |
| neoBrutalist | Dela Gothic One / Lexend / Lexend | 400, 0; .04em caps | 120 (.3,1.6,.5,1) | pop | Me, Above; Bail; Go again!; Receipts; Plain rules; Next |
| minimalMono | DM Sans / DM Sans / DM Mono | 300, .01em; .2em lowercase | 260 (.4,0,.2,1) | fade | player, top; end; again; log; plain; next |
| ultimateFusion | Helvetica Neue, Schibsted Grotesk / same / Martian Mono | 900, -.03em; .1em caps | 200 (.65,0,.35,1) | machine | Player, Plan; Shut down; Run the machine; Machine log; Base rules; Next |

[OPPORTUNITY] "Helvetica Neue" exists only on Apple devices, so Swiss and Fusion look different elsewhere. Ship one bundled face.

### 9.3 Lights and pitch (colour intensity)

Source: SP `lighting` of each look; applied AM:26-31 and X:6691-6839.

| Look | Pitch | TM, exp | Ambient | Hemi sky/ground | Key | Fill | Back |
|---|---|---|---|---|---|---|---|
| swiss | .62 | none 1 | ffffff .42 | ffffff/dedede .34 | ffffff .62 | ffffff .2 | ffffff .1 |
| destijl | .70 | none 1 | ffffff .36 | ffffff/cccccc .34 | ffffff .78 | ffffff .24 | ffffff .2 |
| brutalist | .84 | ACES 1.1 | f0f0f0 .12 | e8ecf0/55524d .36 | ffffff 1.55 | dde4ec .12 | ffffff .1 |
| newTypography | .58 | none 1 | fffaf0 .4 | fffcf4/c8bca4 .34 | fff8ea .6 | ffffff .18 | ffffff .1 |
| corporateSwiss | .74 | ACES 1.25 | e6eeff .22 | dfe8ff/0f1d33 .46 | ffffff 1.2 | cfe0ff .34 | fff1c8 .4 |
| neoBrutalist | .72 | none 1 | ffffff .5 | ffffff/d8ccff .3 | ffffff .55 | ffffff .22 | ffffff .15 |
| minimalMono | .50 | none 1 | ffffff .56 | ffffff/ffffff .3 | ffffff .42 | ffffff .12 | ffffff .06 |
| ultimateFusion | .80 | ACES 1.18 | fff4e6 .16 | faf2e6/3a3836 .4 | fff3e0 1.4 | dfe6f0 .22 | ffe0b0 .3 |

These eight use the usual camera limits. **Their ground sheet does not turn with the board**: the board spins on a still page and the light stays put (AM:40-46). With a true orbiting camera the page would turn with the board, so sheet lettering beside it would be read from behind. Decide deliberately: keep world-fixed grounds re-oriented to the active player, or let the page be a place. The owner asked for "entire 3D world rotates" for the Monolith.

## 10. Boards (PA, SC:86-149)

Board texture 2048 px on the longer side in slab proportions, anisotropy 8, repainted when web fonts arrive. Top edge of the texture = -Z (Light's goal row / Dark's home). `sq` = a square, `pad` = margin. Coordinates: columns A, B, ... from -X; rows numbered from the +Z side, 1 up.

| Look | Surface | Grid | Goal rows | Marks, coordinates |
|---|---|---|---|---|
| swiss | F4F4F2, faint paper grain; rough .92 | hairlines .012 u at .55, border .03 | one red rule .035 sq at each row's inner edge | red registration square in the origin corner; column letters above, two-digit row numbers left, bold, .36 pad |
| destijl | F6F5F0 enamel, clearcoat .6, rough .4 | black bars .085 wide, **raised .07**, cast shadow | a shade cooler `rgba(20,30,60,.045)` | margin blocks: -Z edge blue 62% + yellow 38%; +Z edge yellow 30% + red 70%; black divider .24 pad (the goal wears the colour of the side that must reach it) |
| brutalist | A9A59D concrete, 26 dark + 14 light blotches, plank seams every .52 sq, pores; rough 1 | groove: dark .045 at .62 + light lip .012 at .28 offset (.03,.03) | darker second pour `rgba(40,38,34,.16)` | square name stencilled top left of every square (.15 sq, .4); margin "GOAL / CONCRETE" at -Z, "GOAL / IRON" at +Z |
| newTypography | F3ECDD parchment, fibre; rough .95; black sides | ink .022 at .8, border .05 | heavy red rule .05 sq at the inner edge | letters below, numbers left, Archivo 900 .5 pad |
| corporateSwiss | gradient 26406A to 1D3356, brushed; rough .32, metal .7 | engraved .01 `#aec2e2` .75, yellow border .035 | safety-yellow double rule (.03 + .012 sq) | micro codes top left of every square; ruler ticks in margins; "EL CABEZA · FIELD UNIT 10-A" |
| neoBrutalist | lavender D8CCFF / CDBEFF checker, half margin black; rough .6; black sides | black .06 | mint B6F2D2 | none |
| minimalMono | white, rough 1; sides `#c8c8c8` | only tiny crosses at crossings, arm .07 sq, .008 thick, .9 | four short ticks outside the board, .18 sq long, .9 | none |
| ultimateFusion | E3DED5 composite, stains, 260 scratches, worn paint, rust at the edge; rough .85, metal .08 | dark channels .075 wide, raised .055, a yellow .008 line along each | red strip .16 sq at -Z, yellow at +Z, along the outer edge, worn | square name lower right, Martian Mono .105 sq, .36 |

Owner, Minimal Mono: the board was "almost impossible to see": crosses went .35 to .9, sides white to light grey. Keep at least that.

## 11. Grounds (SC:510-580, PA:447-567)

All but the Monolith: ground plane just under the slab (-.377) plus a flat underlay 16 x slabMax wide so a low view never finds an edge. Printed sheets are 2048 px over 3.2 x slabMax, then 1.35x blank continuation. Lettering sits in a band to the right (starts slab edge + 1.5) and strips above and below.

| Look | Ground |
|---|---|
| swiss | F8F9FA paper with a very light 2-square grid (.07); a black sheet .06 u wider than the slab on every side draws a thin keyline under it; right: red square 1.6 u, the game's name in 800 weight one word a line, rule, "Spielbrett · Plateau · Board", "10 × 10 Felder · cases · squares", "2 Spieler · joueurs · players"; below: short red rule, "Internationaler Typografischer Stil" |
| destijl | F4F2EC; four long black bars .16 u extending the board into a composition; raised fields red (far left 2.8x2.6), blue (near right 2.6x2.4), yellow (far right 2.6x1.6) |
| brutalist | concrete paving `#8b877f` with joints; board on a plinth slab + 1.2, .5 thick, `#9c988f`. No loose block beside it (owner: "Why is that piece just sitting out there outside of the board?") |
| newTypography | F1EADB page; right: red bar .35 u and the title vertical in Archivo 900 2.2 u, "A GAME OF UNPARALLELED INTENTION", "TWO PLAYERS · ONE BOARD · NO CHANCE", thin black rule; above: rule + red "PLATE 06"; below: red tab + "DIE NEUE TYPOGRAPHIE — BOARD PLATE Nº 1" |
| corporateSwiss | brushed navy 132542 to 0C1A30, rough .4 metal .5 (gives the big soft highlight top left); 4 engraved bezel lines .15 u apart; right plate: yellow rule, "SYS 07", "FIELD UNIT 10-A", "MODEL EC-1964", "SER. 0407-1964", "PWR"/"LINK"/"GRID" with lamps FFC400, 46D38A, 46D38A; above a scale bar; below "EL CABEZA INFORMATION SYSTEMS · DIVISION OF GAMES" and a yellow rule |
| neoBrutalist | flat mint; the board's hard black offset shadow (.42, .42); three flat discs with black offset: pink r .8 left, violet r 1.0 right near, yellow r 1.2 right far |
| minimalMono | pure white, unlit; board edge barely visible |
| ultimateFusion | dark concrete bed 2E2D2B; charcoal frame slab + .9, .12 high, `#242322`; red index bar on its left; hazard strips .32 u above, below, and at right; stencil "UNIT 10", "FUSION", "LOAD 16", "PCS", "SWISS", "STIJL", "BRUT", red rule, big "10" |

- The name on Swiss's and New Typography's page follows the rules played ("El Cabeza" or "Cabeza Nova"); in New Typography it shrinks to fit the board's length.
- [BUG] stale or fixed copy: "PLATE 06" (New Typography is now 05), "SYS 07" (now 06), "UNIT 10"/"10" (now 09), "10 × 10 Felder" whatever the board size. Derive or change.
- `10-A`, `LOAD 16` etc. are decoration.

## 12. Pieces in the eight constructed looks (SC:151-318)

Marks: PA:617-684. Colours: SP `pieces`.

| Look | Dark (colour, rough, metal, coat) | Light | Edge r | Outline | Mark on top |
|---|---|---|---|---|---|
| swiss | 151515 .9 | f2f2ef .92 | .018 | .008 black | none; black pieces get `#f2f2ef` edge lines |
| destijl | d7261e .18 coat 1 | 1b3fa0 .18 coat 1 | .012 | .012 `#0e0e0e` | Cabeza only: yellow F2C914 disc |
| brutalist | 2f2d2a .62 metal .7 iron | bdb9b0 1 concrete | .008 | none | stencil "I/Ch" (side initial/piece code) and its square |
| newTypography | 181614 .85 | efe7d6 .9 | .02 | none | piece letter, Archivo 900; Cabeza's in red |
| corporateSwiss | 1d3050 .3 metal .8 | cfd6e2 .26 metal .85 | .024 | none | corner dot, "N-OPA" serial, square; tiny mono |
| neoBrutalist | ff4f9a .22 coat 1 | ffe14d .22 coat 1 | **.07** | **.03 black** | white round sticker, black ring and offset, letter, tilted -.12 / +.1 rad |
| minimalMono | 0a0a0a 1 | ffffff 1 | .03 | .006 `#0a0a0a` | none; **white edge lines on black, black on white** |
| ultimateFusion | 2d2c2a .55 metal .55 painted metal | e2ddd3 .9 composite | .015 | none | big letter (Cabeza red), rule, square below |

- Piece letters are the standard piece codes (O, F, Ch, T, C ...). Marks printed on the current top face, upright from the owner's own end (Dark's turned 180 degrees); on odd shapes, on one top cube (the frontmost row's first).
- The initial is the side's own name's (I/C, N/P). Marks showing a square must update after every move.
- **Edge lines are owner requests**: "Black pieces in minimal mono need edge delineation because they're just a black mass", "white pieces need the same thing, but just the opposite", "Swiss Design black / dark pieces need edging to help define their form similar to Mono". Old method: the fillet facets (more than about 12 degrees off axis) painted in the edge colour, plus thin torus rings (tube r .012) on the Cabeza's two rims. In a new engine use mesh edge lines.
- Outline: inverted hull, lifted .003 above the board to stop a crawling dashed line. Neo-Brutalism adds a hard black offset shadow under every piece: footprint x .98, offset (.12,.12) + 10% of lift, fixed to the light not the board.
- Metal looks have no environment map, so metals read dark grey. [OPPORTUNITY] a small neutral environment for Corporate Swiss and Fusion.
- [PERF COST] Up to six draw calls per piece (body, shell, mark, rings) and the shadow pass for body and shell; the square-stamped marks cache one texture per piece kind, side **and square** for the page's life, never freed.

## 13. Move markers, selection, landing

Source: SC:328-431 (moves), SC holes and missing squares after it, AM `buildSelection` and `burst`.

Common opacity as in 7.1. Flat shapes at y about .056. `h` = min(hx,hz).

| Look | Legal move | Crush version | Selected (hover = 45%) | Landing, 620 ms |
|---|---|---|---|---|
| swiss | four red corner marks, arm .42h, .03 thick | .05 thick + centre plus | red frame .035 | red frame flash |
| destijl | nested squares black 1.9 / yellow 1.7 / white 1.45 (x half-size) | yellow becomes red | yellow field with black border under the piece | field dims, frame dips 6% |
| brutalist | black frame .09, raised .03 | solid orange FF3B00 block | orange frame .09 with black offset (.07,.07) | dust chips, as the Monolith |
| newTypography | red square bullet .36h + thin black rule at .62 hz | + heavy red bar | red underline .07 below, hairline above | red bar under it |
| corporateSwiss | yellow [ ] brackets, centre tick | orange `#ff5a36` | yellow corner brackets, arm .34 | yellow scan line sweeps across |
| neoBrutalist | mint `#9ff0c8` tile, black border, black offset .12 | pink tile | violet frame, thick black, offset shadow .09 | black frame pops 25% |
| minimalMono | small black cross .22h, .012 | + hairline ring | tiny corners .09, at .7 | **none** |
| ultimateFusion | yellow plate with red index **slides out** from the piece's side (.9 square), ease-out cubic | red plate, yellow index | black frame, yellow hazard dashes on two sides, red index left | four yellow jaws clamp in |

- Crush in every look: ring in accent, .9r to r, +70%, 900 ms.
- Marks lie on the board, sized from the piece's squares, and turn with it.
- Black hole (eight looks): disc radius .42 in text colour (Minimal Mono black, Fusion `#111111`) + accent ring 1.02 to 1.14 r. [BUG] In **Corporate Swiss** the text colour is near white, so its black hole is a **white** disc. Missing square: panel of bgSecondary (`#EDEDED` when white) at .98 with an X in text secondary.

## 14. Sounds of the eight synthesised voices (AU)

Source: AU:225-239 (swiss), AU:346-472 (the rest). Some secondary filters are omitted here; the code is the full recipe.

Shared: one audio context for the page, max 24 voices (extra dropped), compressor -14 dB, 4:1, 4 ms / 180 ms, master .8, volume glide 40 ms. Envelope: linear in (4 ms tone, 2 ms noise), exponential to .0008 over `dur`. Gain +-8%, pitch +-1.2% unless "exact". `m` = (cubes-1)/7. Notation: wave freq[>end] dur ms gain; HP/LP/BP filter; "+N" = delay ms; `dist` = tanh(3.2x) x .9.

| Look | Select | Deselect | Refused | Roll | Land | Crush | Turn | Win |
|---|---|---|---|---|---|---|---|---|
| swiss | sq 1760 18 .07, sq 2637 14 .05 +30, HP 800 | sq 1318 16 .055 | 2x sq 220 45 .06 +70 LP 1200 | sq 440>392 60 .035 LP 2400 | sq 180-40m 30 .08 LP 900; noise HP 3000 10 .04 | sq 1046/784/523 50 .06 each +60 | sq 1568 12 .04 | sq 523/659/784/1046 90 .055 each +90 |
| destijl | sq 660,660,990 20 .06 +40 LP 1800 | sq 990,660 .05 | 2x sq 110 70 .07 +90 | 2x sq 330 20 .04 +50 | sine 90-20m 80 .16; sq 180 20 .04 | sq 1320/990/660/330 30 .06 +45 | sq 880 + 1320 30 .04/.03 | sq 523/784 x3 then 1046 (220) +70 |
| brutalist | noise BP 2400 q8 50 .16; saw 110 60 .05 dist LP 900 | noise BP 1600 q8 40 .12 | saw 55 180 .10 dist LP 400 | noise LP 400 (.8 of roll) .05; saw 70 .03 dist LP 300 | sine 55>40 220 .24+.06m; noise BP 900 q3 80 .16 | saw 80>40 450 .12 dist LP 1200>200; noise HP 1500 250 .07 | noise BP 3000 q12 30 .10 | saw 110+165+220 800 .05 dist LP 300>2000 |
| newTypography | key strike (noise HP 2500 12 .14 + BP 900 q2 30 .08) | key x.7 | 2 keys +50; sine 80 50 .08 | keys x.6, x.5 +60 | key; sine 120 50 .06 | 3 keys +40; noise BP 2400>700 120 .05 +120 | carriage: noise BP 800>2400 150 .045 | bell sine 2093 900 .10 + 4186 500 .03 |
| corporateSwiss (exact) | sine 1000 then 1500, 40 .06/.05 +50 | 1500 then 1000 | sine 440 120 .07 + sq 220 .025 | flutter 6 | sine 800 50 .06 | sine 1200/900/600 60,60,120 .07 +80 | flutter 12; sine 1000 30 .04 +230 | sine 1000/1250/1500/2000 80 .06 +100 |
| neoBrutalist | pop 900 (sine f>.3f 35 .16) | pop 600 .12 | sq 150 80 .06; pop 300 | pop 500 .08, 700 .07 +60 | pop 250 .08 + sine 90 60 .04, both into a .5 s room x.8 | pops 1200/900/600 .14 +50; noise HP 2500 | pop 1100 .10 | pops 600 to 1600 +60; sine 1600 300 .05 |
| minimalMono (exact) | note 62 120 .20 | note 55 100 .13 | 2x note 48 80 .14 +100 | silent | noise LP 180 50 .10; note 98 70 .075 | note 41 300 .26 | note 70 60 .07 | note 55 600 .18; 82.4 600 .14 +250 |
| ultimateFusion | sine 1200 30 .05; noise BP 2400 q6 30 .08 | sine 900 30 .045 | saw 60 150 .08 dist LP 500; sine 440 | noise LP 500 .04; sine 600>900 100 .03 | sine 55 200 .22+.05m; noise BP 1200 q3 60 .10; sine 1600 20 .035 +30 | saw 90>45 400 .09 dist LP 900>200; sine 1200, 900 | sine 1000 30 .04; noise BP 2800 q10 | saw 110 800 .05 dist LP 300>1800; sine 1000/1500/2000 |

- "flutter n" = n noise ticks HP 3000, 6 ms, .04, 18 ms apart. Minimal Mono "note" = sine f + 4th partial x.3 + 8th x.2 (70% length): added because owner found it "way too low".
- Neo-Brutalism's landing: owner asked for it "60% lower", with a small room that rings away.
- Hover, panel open and close are quieter single versions of select; Minimal Mono has none. An "entering" cue per look: rising pair or triad (swiss 1046/1568; destijl 660/990/1320; brutalist sine 60>42 300 .22; type strikes + bell; flutter 16 + 1000; pops 700/1100/1500; note 58 200 .16; sine 55 250 .2 + 1500).
- The turn cue is played whenever the player to move changes during play. No ambience or music in any of them.

---

# PART C. INTERFACE

## 15. In-game read-out (HUD), one markup, nine compositions [ESSENTIAL idea, VISUAL dress]

Source: HU:1-530, CS:120-294.

Contents, in order: look number and name; "Turn" + two-digit turn number; side to move ("{side} to move", "Set up", "Game over", " · AI" when the computer moves); numbers **Theme, Moves, Actions (used/budget, "—" in set-up), AI (level or "Off"), Time (mm:ss)**; the rules (in play); last six moves, newest first, with a side-coloured swatch; the result ("You win"/"You lose" or "{side} wins", reason, whom you beat).

- Owner decisions: pieces left/taken removed as uninformative; "the rules should be on top and the movement listing beneath"; labels never doubled ("[TURN]" once).
- Placement: fixed top left, 20 px / 76 px, width clamp(200px, 21vw, 290px) + safe areas; compact layout (aspect under 3:2 or width under 900): 10 px sides, top 58 px, moves list hidden, hidden entirely during set-up.
- **In play it folds away**: only whose turn and the turn number, at half scale, under the Lab bar with a "▾" (owner: "Much smaller ... maybe half the size"; "if you tap on it, then you can expand it"). Mouse hover opens it, leaving closes; tap toggles; auto-closes 12 s after the last touch. Glide .75 s `cubic-bezier(.3,.1,.2,1)`, from its top left corner. Never closes while a preset name is being typed (then 4 s after, if the mouse has left). Open it sits above the corner buttons.
- Open text must be **readable**: rules x1.3 on phones, x1.7 where the screen is at least 600 px both ways (numbers x1.35), x1.25 on desktop. Owner: "when you pull it up ... you have to be able to read it."
- Opened on desktop, taller than the screen: the whole panel scrolls as one. On a phone the rules list scrolls within the room left; under 140 px left, the whole panel scrolls.
- Finished game on a phone: the board picture slides down so the read-out doesn't cover the winning Cabeza, and back for the next game.
- Clock starts at Begin Game, stops at the end, and carries across look switches. A crush shakes the numbers +-3 px, 320 ms.
- [PERF COST] It re-renders every second and measures layout on every render. In the rebuild update only the clock text and measure on resize.

### 15.1 Rules block

- Folded: "Rules" + a summary + ▾/▴. Open: "Laws" (each a button opening its rule card; settings under it; "None: the standard rules"), "Pieces · each side", "Board" ("Size", "Missing squares n pair(s)"), "Change rules ›", and "Save as preset ›" (not for the standard game).
- Pieces: name, then **one isometric thumbnail per copy** ("if I chose 5 Opas, it'll have a 5 thumbnails"), **never wrapped** ("Pictures shouldn't wrap"): too wide for its column, the kind takes a full row; too wide still, thumbnails overlap evenly, the last whole. Count "×5*" only when non-standard, with key "* Differs from the standard game". Zero of a kind: one faint grey picture. Thumbnails use the look's own pieces, in the side that contrasts more with the page (dark in Swiss, Brutalism, New Typography, Neo-Brutalism, Mono; light in the rest).
- Save flow: field prefilled with a suggested name, Cancel / Save, note "These rules, pieces and board, kept on this device. They'll be in Saved presets when you next set up a game."; then "✓ Saved “{name}”." or "Replaced “{name}”."; already kept: "★ Saved as “{name}”"; error "Couldn't save — this browser is blocking storage."
- A look must not be the only place the rules can be read: the normal corner menu in other worlds has the same content. In the rebuild use one rules component everywhere, dressed by tokens.

### 15.2 The nine dresses (CS)

Source: CS:295-534.

| Look | Composition |
|---|---|
| swiss | bare text; giant 64-112 px turn number (-.055em); 4 px red rule over the turn line; hairlines; numbers and log index red; turn wipes in left to right |
| monolith | **a stele**: number 58-92 px Cinzel 900 incised in a slab (gradient 2B2E36 to 1D1F25, border 454955, 3 px ember inner left edge, radius 4 4 1 1, shadow 0 18 34), rest carved small straight over the land, every word with a dark text shadow (0 1px 2px .9, 0 0 12px .55); turn line with 3 px ember bar, rises 10 px; swatches are little standing stones 10x17 |
| destijl | black grid, 7 px gaps, white cells; red number cell, turn cell blue on Blue's turn, yellow note cell naming the selected piece; steps(4) reveal |
| brutalist | stacked blocks, 4 px black border, 8 px hard shadow; "[SYS]" bar inverted, "[Turn]"; turn on FF3B00, slams in from (-8,-8) |
| newTypography | condensed (width 62%) number 110-200 px; extended red tag for the turn, letters closing up from .6em; three-column numbers; big condensed move numbers; panel 220-320 px |
| corporateSwiss | departure board: split-flap characters on 0A1424, flipping 340 ms with 40 ms stagger; yellow captions; "SIDE TO MOVE"; "SETUP"/"OVER" |
| neoBrutalist | rounded cards 3 px border 5 px hard shadow; tilted -3 degrees yellow label; violet number card with outlined digits; turn card in the side's colour, pop-in; mint numbers card; dashed log lines; result tilted +2 degrees |
| minimalMono | 200 px of light DM Mono, lower case, greys .3 to .55; 44 px number; last three moves only; fades to .28 while a piece is selected |
| ultimateFusion | charcoal machine plate, 3 px bone border, 6 px hard shadow, bolts in corners, hazard header, 10 px red left bar on the number, bone turn strip sliding in |

Other chrome: dock panel gets a coloured top edge (swiss 4 px red, monolith 2 px ember, corporate 3 px yellow, fusion 8 px red, newTypography 6 px black, destijl inset 6 px black frame). Brutalism, Neo-Brutalism and Fusion buttons have hard offset shadows (4, 4, 3 px) and press into them; Neo's lift 2 px on hover. In Monolith and Fusion the Actions counter and "unused actions" note sit on **their own plates**, because bare light words over the lit scene fell under 4.5:1 (owner reported Fusion). Contrast at least 4.5:1 for these in every look.

Reduced motion: all UI motion off, curtain 1 ms.

## 16. Switching looks live [ESSENTIAL]

Source: LJ:30-419.

Owner freedom worth keeping, and worth extending to all worlds: **change the world mid-game with nothing lost** (position, turn, actions spent, history, log, undo, opponent, view).

- Bar at top left: "LAB 02 MONOLITH ▾", ‹, › (name hidden under 600 px; 36 px targets). Keys: [ ] step, 1 to 9 jump, L panel, M sound, H hide controls, Esc closes.
- Panel (620 px max): title, tagline, 5-column grid of looks (2 columns under 600 px) with four swatches each, Previous, Next, Random, Full screen (not in the app), "Hide controls · H"; Sound on/off, Volume 0-100, "Reset presentation" (view and interface, never the game), "Return to game"; notes: Palette, Type, Material, Sound. Closes on an outside press.
- Switch sequence: curtain in the new look's page colour with its number, name (28-76 px) and the first half of its materials line; wait for any step or AI thought to settle (up to 8 s), look again after 170 ms, swap, play the new look's entering cue, curtain out after 240 ms, done at 560 ms. Curtain transitions: wipe, rise (260 ms, name lifts 560 ms), bars (240 ms, 4 steps), slam (140 ms), flap (200 ms), pop (circle), machine (doors), fade. Its text must wrap within 16 px of the screen edge.
- Choice stored (`el-cabeza:lab-theme`) and in the URL `?theme=`.
- [BAGGAGE - drop] a separate page, a full remount per switch, and the separate Lab panel/HUD system if worlds share one shell. The nine looks can simply be worlds in the common picker, with ‹ › for quick comparison.

Materials lines: swiss "Matte polymer board, printed paper finish; flat matte tokens." · monolith "The board chiseled into the plateau's own rock; basalt and sandstone, rough cut." · destijl "Enamel fields, porcelain-glazed blocks, structural black bars." · brutalist "Raw board-formed concrete; cast iron and concrete monoliths." · newTypography "Parchment board, letterpress ink; printed type blocks." · corporateSwiss "Anodised aluminium, micro-engraved markings; machined components." · neoBrutalist "Flat painted board; glossy injection-moulded plastic tokens." · minimalMono "Pure matte white; pure matte black. Nothing else." · ultimateFusion "Weathered industrial composite, painted metal, raw stone channels."

---

## 17. Rendering cost and what to do instead

Counts read from the code; draw-call totals are estimates, not profiled.

| Item | Cost | Better |
|---|---|---|
| Monolith formations | 52 (weak 30), about 91k vertices, .7 s of main-thread work (figures from TM:521); merged per time slice, so roughly 25 rock meshes + up to 25 shadow meshes, each spanning the horizon (no culling) | bake to one or a few GLB meshes sectored by direction; LOD for horizon rock |
| Monolith ground | 296 x 43 polar mesh (about 25k tris) + 11k plate tris + 3 instanced rubble meshes (45k tris) + sky + moon + grid sheet; plates also cast into the shadow map every update | static geometry; only the pieces and the nearest plates cast |
| Triplanar everywhere | 3 texture reads per pixel + wear sheet, full-screen at a low camera | bake to UV textures near the board; single-projection for the flat floor |
| Canvases (Monolith) | grooves about 1880², wear about 1570x2048, sky 2048x1024, slickrock 1024², plain 1024², stone 512², all painted on the main thread at entry | ship as KTX2 for the default board; paint only the grid per board size |
| Hidden slab | **a 2048² board texture is still painted and the slab still built, then hidden every frame** | never create it |
| Move markers | per-pixel JS height field and normal map at 300 px/u on first use of each footprint and crush state; per-frame rewrite of ember buffers | one small shader or atlas |
| Dust landing | 18 separate meshes and materials (Monolith, Brutalism) | one instanced mesh |
| Per-frame scans | every frame loops all pieces; Neo-Brutalism recomputes every bounding box for shadows | event-driven from the game state |
| Real lights | 3 directional (1 shadowed) + hemi + ambient, every look | flat looks can be unlit plus one shadow; Monolith two directional + image-based sky |
| Grids | merged strips, 1 or 2 draw calls; good | keep, or draw in the board shader |

## 18. Bugs and dead weight

| Tag | Item |
|---|---|
| [BUG] | Neo-Brutalism goal rows/checker and New Typography parchment burn out to white (section 1) |
| [BUG] | Corporate Swiss black hole is near-white (section 13) |
| [BUG] | Stale numbering on New Typography, Corporate Swiss and Fusion grounds; "10 × 10" printed for any board size |
| [BUG] | Monolith light direction contradicts moon, dusk and painted shadows |
| [BUG] | Formations not re-seated after a board resize |
| [BUG] | Square-stamped mark textures and marker sheets never freed; the `0` key and "01-10" picker in the header comment (LJ:13-17) no longer exist |
| [BAGGAGE] | `board.goal`, `board.coords`, `landing: "ring"`, `grid: "machined"`, session `initial` and `gameKey`, slab painter `monolithSlab`, Bauhaus/ten-look remnants, five spare Monolith markers, r128 shader patches, `!important` overrides of inline styles |
| [NARRATIVE - drop] | the reality gate and unlocks in front of each look; nothing else here is story |

## 19. Reusable assets

- `assets/monolith/monolith-{hits,falls,drags}.{opus,mp3}` (keep, with credits); sources and licences in `assets/monolith/src/CREDITS.md`.
- `assets/den/channels/lab-*.jpg`: look references and world-picker placeholders; re-shoot for the new build.
- No models or image textures: everything visual is procedural.

## 20. Acceptance checklist

1. Monolith: from the Player view no board edge can be found; squares still countable; goal rows discernible.
2. All 18 piece shapes findable in the landscape; none hides the moon; the camera never enters rock.
3. Orbiting moves the whole world; shadows and sky stay consistent.
4. A rolled stone shows the same facets on its new face; no piece exceeds its squares; Cabezas bare.
5. Heavier and further-falling pieces land lower and louder; rolls silent until impact; Cabeza grinds with no thud.
6. Selection ring constant while orbiting; no capture ring on ordinary moves.
7. Black pieces in Swiss and Mono, and white in Mono, show their edges.
8. Goal rows identifiable in all nine looks; holes darker than the board in all nine.
9. Switching looks mid-turn preserves everything.
10. Text at least 4.5:1 over every scene; thumbnails never wrap.
