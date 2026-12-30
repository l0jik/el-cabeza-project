# 13. Worlds: Ciudad ("The City"), Noir, Parrish (two looks: Orinoco, Watermark)

Sources read in full: `themes/ciudad*.js` (12 files), `themes/noir*.js` (7), `themes/parrish*.js` (6). Looked up where the look depends on it: `themes/see-lens.js`, `themes/tienda-quality.js`, `themes/wood-set.js` (Parrish's board and pieces), parts of `chassis/corner-menu.js`, `side-names.js`, `points-glow.js`, `device-fit.js`, `realities.js`.
All numbers were read from code. Nothing was rendered or profiled for this document: draw-call and stroke counts marked "computed" are arithmetic from the code.

Units: world units (u). Square `SQ` = 1.056 u, slab margin .42, slab thickness .375, top at y = 0. Pieces scaled `PS` = .87 per cube. Cabeza disc: diameter `CAB_D` = 1.0304 x .84 = .8655 (radius `R` = .433), height `CAB_H` = .246 x .84 = .2066. `EX`, `EZ` = slab half sizes (5.7 at 10x10). +X columns, +Z toward the light side's end.

Tags: [ESSENTIAL] [VISUAL] [NARRATIVE - drop] [BAGGAGE - drop] [BUG] [PERF COST] [OPPORTUNITY]

## 0. Shared by these worlds

### 0.1 Registry

| Reality id | Name shown | Line in the switcher | Sides (dark / light) | Swatches |
|---|---|---|---|---|
| `ciudad` | "The City" (user: "Name = The City") | "Glass towers and cranes, alive at the hour you pick." | Slate / Chalk ("grey-blue" / "white") | `#5A6A78` / `#ECEAE4` |
| `noir` | "Noir" | "Rain on a 1940s city at night, in black and white." | Shadow / Silver | `#2B2B2B` / `#C4C4C4` |
| `parrish-orinoco` | "Tá muid beo" (user's name) | "A painted terrace by the sea, in cobalt, cream and gold." | Walnut / Ash | `#4A2C1C` / `#D9B77E` |
| `parrish-watermark` | "Go deo na ndeor" (user's name) | "The same terrace in wine and umber, the light gone low." | Walnut / Ash | same |

[BUG] Both Parrish lines describe a terrace that no longer exists: the world is pure abstract paint (user: "no theme, zero theme"). Rewrite the copy (e.g. "The board afloat in paint: cobalt, cream and gold."). Same stale words in the sound menu ("The terrace").

| | Action dots dark / light | Corner-piece "your move" glow dark / light |
|---|---|---|
| ciudad | `#7f92a3` / `#efede7` | `#a9c8ff` / `#ffd08a` |
| noir | `#8a8a8a` / `#d6d6d6` | `#c8c8c8` / `#ffffff` |
| orinoco | `#8a5632` / `#d9b77e` | `#d9b77e` for either side |
| watermark | `#a0653a` / `#d4a86c` | `#d4a86c` for either side |

### 0.2 Behaviour that is common and easy to miss [ESSENTIAL]

- **The board turns, not the camera.** The camera always looks down -z; yaw is `boardGroup.rotation.y`. City, sky dome, sun/moon, ground, traffic, rain manholes hang off `boardGroup` or are rotated by its yaw each frame, so shadows stay put on the board. If the rebuild orbits the camera instead, all of this simplifies: keep world and lights fixed. In that case keep Noir's decorative *sky* moon where a low view meets it (section 2.6: it was camera-fixed, while the *key light* turned with the board).
- **Colour management differs.** The old three mixed fog after output encoding (fog and sky hexes were final sRGB values) and used `outputEncoding`. In modern three, set fog/sky as sRGB `Color`s and compare to the reference images; do not copy light intensities blindly (also `useLegacyLights` / physical units changed: directional intensities need roughly x PI, tune by eye).
- **Reference images** (colour-match targets): `assets/front/world-ciudad-golden.webp`, `world-ciudad-night.webp`, `world-noir.webp`, `world-parrish.webp`.
- Quality tiers `low | mid | high` (`tienda-quality.js`): low = maxTex < 4096, memory <= 2, weak GPU regex, software renderer, or coarse pointer with <= 4 cores / <= 3 GB; mid = coarse pointer or short side < 700; else high. Settings: DPR cap 1.25 / 1.75 / 2, shadow map 1024 / 2048 / 4096, board texture 1024 / 2048 / 2048.
- All scene randomness uses seeded LCG (`s = s*16807 % 2147483647`), so a given board size always gives the same city.
- No ambient object casts shadows or takes taps. Moving casters would force the shadow map to redraw every frame (static-shadow caching). Exception: pieces.

### 0.3 The see-through lens (City and Noir) [ESSENTIAL] (see-lens.js; ciudad-models.js SEE_CUT; noir-city.js seeThrough)

Backdrop buildings between camera and board dissolve in a cone so you can go low without losing the board.

- Focus point = view target pulled to the nearest point of the slab (in board space, y = 0). `past` = how far the target is outside the slab. Openness `uLens = 1 - smoothstep((past - 1.5) / (4.5 - 1.5))`: fully open to 1.5 u outside the slab, shut by 4.5.
- Fragment: `seg = focus - cam; L = |seg|; t = dot(p - cam, dir)`. If `0 < t < L - 1.5`: `r = (1.3 + .045 t) * uLens`, `edge = smoothstep(r, r - .35, distanceToAxis)`, discard when 4x4 Bayer(gl_FragCoord) < edge.
- Applies to facades and roofs of the backdrop only. Never to pieces, ground or lamps.
- History: it used to follow the raw target and cut holes in the city when panning (user: "The peering lens for when you're at a low angle is showing up anywhere. So there's some kind of glitch"). Keep the clamping.
- Camera override in both worlds: camera y is kept >= `max(.35, roofAt(x, z) + .45)` so the free camera never enters a building.

### 0.4 Audio graph shape (City and Noir)

`sources -> channel gate -> (ambGain -> amb -> intro) or sfx .75 -> master -> compressor (thr -14 dB, 3:1, attack 4 ms, release 200 ms) -> volume -> out`. Each channel has a gate **and** a reverb-send gate, so muting a channel also mutes its echo. `intro` ramps 0 -> 1 in 3 s at Begin. `setZoom(z)` raises street sound as the camera comes in. End-of-game `beginFadeOut` = master linear to 0 in 3 s (default); resume 0.6 s. Loops: files carry `LOOP_PAD` .3 s of their own wrap at both ends; loop between (first non-silent sample + .3) and (last - .3), start at a random offset.

[BUG, both] `setMuted(false)` while winding down sets master back to 1 and undoes the fade. [BAGGAGE - drop] ~14 no-op Futuris methods (`playArc`, `startSingularityHum`, ...) each theme must export.

---

# 1. CIUDAD ("The City")

## 1.1 Art direction in ten lines

1. The board is a city district: each square a block of dark asphalt or a park, lawn, plaza, court, subway or building site; the streets between squares are the grid.
2. Pieces **are buildings** that tumble: white mid-century / glass towers against slate-blue ones. The Cabeza is a low rotunda with a glass dome.
3. Around it, a dense low-rise modern city to a hazy horizon: glass, punched-window, mid-mod and brutalist blocks, tree-lined, with moving cars and people.
4. An architect's scale model come alive: small, crisp, clean, slightly desaturated. Not photoreal, not toy.
5. Five hours of day, picked from a small clock; the light sweeps between them in 2.4 s. The city is the same, only light and life change.
6. Day: warm-white sun, long soft shadows, pale haze. Golden hour: peach fog. Overcast: flat pearl. 10 PM: deep navy, warm homes and cool offices lit window by window.
7. Night never dies: lights go out slowly over a long game (user's idea), never beyond 80%.
8. Tower cranes swing, steel frames get welded; when a piece lands on a park the park reappears elsewhere.
9. UI is road-sign: Overpass, white on deep slate-blue plates with a thin inner white rule; crane yellow for "non-standard".
10. Sound is real recorded streets per hour, with distant New York gridlock and occasional horns, "but not overwhelming" (user).

## 1.2 Palette and UI skin (ciudad.js:44-97, 609-651)

| Token | Value | Token | Value |
|---|---|---|---|
| paper | `#F4F4F0` | ink | `#24313D` |
| paper alt | `#E6E7E2` | muted | `#5E6E7E` |
| sign plate (primary) | `#2F4458` | flag yellow | `#E8B81B` (focus ring `#F2C230`) |
| page bg / deep | `#AEB6BD` / `#3E4C5A` | danger | `#D8442E` |
| hairline / faint | `rgba(36,49,61,.30)` / `.10` | accents dark / light | `#3E4E5E` / `#7D8D9A` |
| modal backdrop | `rgba(30,40,52,.45)` | modal surface | `rgba(244,244,240,.97)` |
| loading gradient | `#C9CFD4` -> `#8E979F` | glow cyan / amber | `#9fc2e0` / `#ffd28a` |

- Fonts: Overpass 400/600/700/800 (titles, buttons), Overpass Mono 400/600 (captions, numbers). Google Fonts link: self-host in the rebuild.
- Masthead `#F7F7F4`, weight 800, tracking .14em, scale 1.0.
- Primary button: Overpass 800 16px, .12em, uppercase, white on `#2F4458`, radius 7, inner white rule inset 3.5 px at .92 alpha. Caption Overpass Mono 12px `#5E6E7E`.
- Corner rules tab "Rules" and card: sign plate at head ("This game · by order" / "Rules"), sections "Laws in force", "Pieces, each side", "The district", footer "not the standard set" with yellow 9x9 mark, link "Full rules ›". Paper card radius 12, shadow `0 18px 44px rgba(16,24,34,.32)`; counts in tags `rgba(47,68,88,.1)`, changed ones filled `#E8B81B`.
- Dock words: views "Street", "Aerial" ("Skyline" third, for a room view); end game "Call it a day"; new game "Break ground"; move log "City record"; replay "Watch a record"; plain rules "Zoning code"; next game "Break new ground".
- Sound channels: **The city** ("Real streets recorded, a different one each hour"), **Pieces** ("The buildings moving, landing, crushing").

## 1.3 Camera and lights (ciudad.js:97-108, ciudad-fx.js)

- `maxPitch` 1.32 rad; free camera: target reach 22 u, y -.5..6; camera room box x +-34, y -1..120, z +-34.
- Lights: ambient 0; hemisphere (per hour); key directional at 25 u along the hour's direction, rotated with board yaw; fill `#dce6f0` `.08*(1-n)+.03`; back `#fff` `.12*(1-n)+.04`, where n = night 0..1. One shadow-casting light. Fog near = camera distance + 3, far = distance + 56 (+48 when clouds > .6).

## 1.4 Time of day [ESSENTIAL] (ciudad-time.js, ciudad-hud.js)

User: "implement city as it currently is. Maybe just have a toggle switch to switch between the different times of day. It's all essentially the same map". Then: "Maybe the time of day switch can be a clock".

| Hour (id) | Clock | Sky stops (0 zenith .. 1 horizon) | Fog | Sun colour, intensity, dir | Hemi sky/ground, int | Glow | Clouds | Ground outside |
|---|---|---|---|---|---|---|---|---|
| Morning (default) | 8:40 AM | `#6a94c4`, .55 `#aec4d8`, `#e6e2d8` | `#e2e0d8` | `#fff4e4` 2.4 (-9,12,7) | `#dce6f0`/`#7a7468` .55 | .55 | .25 | `#6a665e` |
| Afternoon | 2:10 PM | as morning | `#e4e0d6` | `#ffe8cc` 2.4 (10,10,6) | same | .5 | .3 | `#6a665e` |
| Golden Hour | 7:05 PM | `#5a7eb0`, .5 `#c8b4a0`, `#f4d2a8` | `#f0d4b0` | `#ffc088` 2.6 (-14,7,-3) | `#e8d0b8`/`#5a5248` .45 | 1 | .35 | `#5e5446` |
| Overcast | 3:30 PM | `#9aa6b2`, .6 `#c4ccd2`, `#e0e2e0` | `#d8dcdc` | `#f4f6f8` 1.1 (-6,14,5) | `#e4e8ec`/`#6a6c6e` .95 | 0 | 1 | `#62645f` |
| 10 PM (`night`) | 10:00 PM | `#03060d`, .5 `#0a1324`, .82 `#1c2640`, `#3a3452` | `#141a2c` | `#9db2dc` .3 (-9,14,7) | `#283858`/`#0a0a0c` .42 | 0 | - | `#0c0c0e` |

Exposure 1, night 1.2.

- Change: 2400 ms smoothstep across all values, interruptible from the current mix. Night windows come late going in (`max(0,(k-.25)/.75)`) and leave early going out (`min(1,k/.75)`).
- Stored under `elcabeza.ciudad.time`; the URL `?time=` overrides (aliases). Everything (light, sky, window plan, street lamps, car lamps, recorded loop, board markers) follows one "night" scalar plus the hour id.
- **Clock chip**: fixed top right, z 13; top 78 px + safe area (phone <= 560 px: 46 px), right 16 / 10 px; also clears the replay bar (`--ec-replay-clear`). 40 px high plate `#2F4458`; small analogue clock + hour name uppercase + caret; phone: clock only, 42x42. Opacity .6 at rest, 1 on hover, first tap, focus or expanded (user: "Dim the circled buttons ... a tap or hover before a click on a mouse will raise them 100% again").
- Tap opens a 236 px card, "Time of day" / "The city": a 156 px dial with five 34 px round marks at their hour-hand positions (radius 78), a radiogroup; hour name 17 px 800 and clock under it. Stays open until an outside tap or Escape. Hands always sweep **forward** in step with the light. Dial face turns lit cream `#fff2d4` when night > .5. `aria-label` "Time of day: {hour}, {clock}. Change it".

## 1.5 Sky and ambient effects (ciudad-fx.js)

- Dome r 150, follows the camera, no fog. Gradient by `d.y / .62`; sun glow `pow(m,48)*.42 + pow(m,6)*.12` x glow; disc smoothstep .99955-.9998; clouds fbm 4 octaves drifting (.006, .002)/s; haze under the horizon.
- Reflections: one PMREM environment per hour (4x256 vertical gradient plus a sun sphere r 4 at 44 u), cached; swapped at k >= .5. [PERF COST] generation hitch; pre-warmed at idle. [OPPORTUNITY] bake 5 tiny env maps at load or use one env with intensity/tint uniforms and cross-fade.
- **Lights-out over a long night** [ESSENTIAL, owner's idea]: `uOut` += 2% per minute of play at 10 PM, max 80%, from Begin; per-frame dt capped at 1000 ms. Offices go a floor at a time, homes a flat at a time. Pieces' own windows exempt. User: "At 10 p.m. in the city, the longer you play, every minute of gameplay, another 1% of the lights should be turned off in the buildings", later doubled to 2%, and "Do not go fully dark at 100 minutes".
- Landing dust: 6 sprites, 1300 ms, ring radius .42-.58, `#d8d4cc` (night `#8a8a8c`). Landing is inferred by polling positions (held 3 frames; skipped if > 2 pieces move at once). [OPPORTUNITY] drive it from a real "landed" event.
- Selection: additive pool on the ground, size `2.2*footprint + .6`, opacity `.32 + .3n + .05 sin(now/400)`, eased .15 per frame [BUG: frame-rate dependent easing], y .018.

## 1.6 The board (ciudad.js:44-262, ciudad-lots.js)

Canvas 2048 px over `SLAB_MAX` (1024 on low); emissive glow canvas half that. Seed 2651.

| Element | Spec |
|---|---|
| Asphalt | `#30323a`; grit 1 speck / 60 px² (white .05, black .14) |
| Street width | .17 u centred on grid lines |
| Block | kerb `#c4c2bc` .025 wide; walk `#bcbab4` tone x .97-1.03; flags joint every .11; 90 wear specks |
| Centre dashes | `#d8d0c0`, .13 long, gap .11, width .015, starting .15 in |
| Crossings | `#ddd6c6`, 6 stripes on each side of each corner |
| Goal rows | zebra stripes on the outer street: width `sq/14`, height .78 of the street, `rgba(232,228,218,.9)` |
| Coordinates | letters A.. on columns, numbers `ROWS - row`, Overpass 700, `min(band*.62, sq*.24)`, `rgba(236,232,222,.78)`; far edge and right edge rotated 180 deg |
| Night glow | lamp pools at every other interior corner R .75 `rgba(255,207,138,.42)`; edge lamps R .9 `rgba(255,214,150,.5)` |
| Slab material | roughness .92; at night albedo x .3, emissive x .9 n; sides `#34363c` rough .85 |

No grid lines and no piece outlines: the streets are the grid.

**Lots** [ESSENTIAL for charm]: about 50% of free squares carry a low lot; the rest are plain paved blocks.
- Bag, shuffled: park x4, lawn x3, plaza x2, subway, court, construction. Plus always 2 tower cranes and 1 steel frame, placed on the free squares farthest from pieces (maximise min distance to pieces; distance between sites counted half).
- Colours: grass `#86a06a`, path `#d2c8ae`, water `#7894a2`, plaza `#d8ccb6`, courts `#62788a` / `#a87460`, site `#8e7a5e`, subway `#d2cbbd` with a red globe `#d8282a`. All relief stays low except trees, cranes and the frame, so squares read as empty.
- Cranes `#d4aa3a`: mast heights 5.6-7.0 and 4.0-5.2, jib 2.6-3.2, offset (+.18, -.16) in the square; jib swings .5-1.4 rad over 7000 ms smoothstep, first after 9-29 s, then each 25-60 s. Red beacons and lit cab at night.
- Steel frame `#8e4a36`: 4 floors, bulbs, flickering welder with sparks at night.
- **Displacement**: a piece standing on a lot > 420 ms removes it; the *same* lot reappears on another free square (cranes/frame: the farthest; others: random, preferring Chebyshev distance >= 2 from pieces), growing `scale.y` 0 -> 1 in 900 ms (cranes 2000 ms) smoothstep. Lost only if there is no free square. Laid out afresh each new game, and while the setup changes before Begin.
- User: "Cranes heights don't always have to be the same ... once placed it remains in that square until displaced by a playing piece"; "whenever one of those is destroyed, that same piece that gets run over needs to reappear somewhere else on the map"; "They just can't look like the buildings"; "Partially constructed I-beam structure skeleton".
- [PERF COST] Each lot move repaints the 2048 canvas and re-uploads all of it plus mipmaps. Each lot = 2-8 meshes (one per material). [OPPORTUNITY] tile atlas + per-square index data texture (one 4x4..20x20 upload), instanced props by kind.

## 1.7 The pieces as buildings [ESSENTIAL] (ciudad-models.js)

- Grid of windows: 4 floors per cube; bays per cube: mid-mod 6, punched 5, full glass 5, curtain wall 6 (6 floors), brutal 3.
- Families:

| | light (Chalk) | dark (Slate) |
|---|---|---|
| walls | `#eceae4 #f2f1ec #e2e2dc #dfe4e6 #e8e4da` | `#5e6e7e #546474 #687886 #4e5e6c #5a6a76` |
| glass / highlight | `#5a6e7a #66798a #4e6270` / `#b8c8d2` | `#1e262e #26303a #222a32` / `#6a7a88` |
| accent panels | `#b8c4cc #a8b6c0 #c8ccc8 #9aa8b2` | `#7e8e9a #6a7a88 #8a9aa6 #5a6a78` |
| slab / roof | `#f6f5f0` / `#d8d8d2` | `#4a5664` / `#44505c` |
| tower glass / hi / frame | `#9fb2c0` / `#e4ecf2` / `#eef0ee` | `#26323e` / `#5c7084` / `#3a4652` |

- Five models: **sections** (floors in groups 3,2,4,2,3,4 shifted .04 alternately), **grid**, **fins** (every .11), **balcony**, **curtain**. Chosen by hash(piece id + ":265"), tint too, so the standard five on each side all differ and each kind differs from its opposite number.
- The 1x3 block is always the glass tower (user: "entirely glass, like, maybe, like, a 1x3, which would be the tallest piece"), with crown `#f6f0e2` and a red mast light at night.
- Lobby: bottom `min(.12, height*.18)`, inset .05, lit `.06 + .26n`. Roof with plant room; antenna if height > 1.2. Polycube (vox) pieces: vertical runs per cell, hidden faces skipped, a roof on each column.
- The building follows the piece's **pose**: rebuilt upright for the new orientation after landing; during the roll the old building tips as a rigid body and is swapped at rest. So a piece on its side is a different, equally upright building with the same tint.
- Hit area: an invisible box/disc the size of the piece; Cabeza hit cylinder height `max(.24, top + .02)`.
- User corrections: "having transparency issues" (a floor slab closes the underside so you never see through a building); windows were "too random ... like black and white Rubik's cubes" (hence windows grouped by floor and flat).
- [PERF COST] Per piece and pose: an atlas canvas pair (40 px per cell, 28 low), merged geometry of about 6 materials; cached forever, never evicted [BUG: unbounded GPU memory in long games with many custom pieces]. [OPPORTUNITY] shared trim-sheet atlas per side, one instanced/merged mesh per piece with window coordinates in attributes; pose change = geometry swap only.

**Windows at night by plan** [ESSENTIAL, the best idea in this world]. Emissive map = window shapes in white; a shader decides which are lit from (building seed, floor, face, column):

| Rule | Value |
|---|---|
| Offices: floor lit | occupancy .22 +- .15 per building |
| ... a lit floor | 60% the whole floor, else a run of 35-65% from one end; lone desk 2.5% on dark floors |
| Homes: flats of 2 or 3 windows | occupancy .65 +- .15 (max .8); in a lit flat one room certain, others 68% |
| TV blue `rgb(.34,.46,1)` | 8% of lit flats |
| Lit stairwell column | 35% of residential buildings, front face |
| Dark buildings | 12% of the backdrop at 3% occupancy; never a piece |
| Switching over | 12% of floors / 15% of flats ever change; period 90-300 s, in the other state 15% of it |
| Strength | (offices .46-.72, homes .55-.95)^2.2 x 1.15 |

Colours: offices `#f0e2c4 #e2e4ea #ead9b8 #d9e0ea #f2dcb0`; homes warm `#ffc477 #ffb862 #ffd496 #f5c27e #ffcf8a #ffdcaa`; cool `#dfe6f2 #cfdbee #f2dcb8 #ffd8a0 #c9d7ef`. Light side: always warm; dark side: 40% of buildings warm.
- User: "cut the total lights on by 20%"; "there's a little bit too many lights on"; "City lights at night should be dimmer the farther from the user's perspective": all night emissive x `clamp(((viewR + 1)/d)^2.2, .1, 1)`.
- Anti-flicker (user: "when you rotate the board, the lights in the windows flicker"): round interpolated integer varyings (`floor(v + .5)`, or `flat` varyings now), and when a pixel spans .3-.8 of a window (fwidth) blend to the building's mean light.

**Cabeza = "glassdome" rotunda** (ciudad-rotundas.js:279). User: "The cabeza for city maps themes will be number 6, glass dome... make the glass dome slightly larger, the diameter. Do not increase the height... Give it a third less rib supports".
- Base step; stone hall r .36 h .14 with 24 windows x 2 rows (.03 x .04 at y .038 and .095); cornice r .37; terrace rail of 48 posts; glass dome r .23 h .20 opacity .32; 16 ribs (tube .0028), 5 rings at theta 1.32, 1.08, .84, .6, .38 + oculus ring at .16; inside, an inverted mirror cone (r .07, h .17) and two spiral ramps of 1.1 turns.
- Steel `#e9ecee` (light) / `#9aa6b0` (dark); night: dome emissive `.02 + .32n`, windows `.03 + .9n`, inner glow `#ffe6c0`. Light side's model turned 180 deg so its front faces the opponent.
- 20 other Cabezas (`?cabeza=`; kit files) [BAGGAGE - drop, or OPPORTUNITY: a cosmetic picker].

## 1.8 Move markers (ciudad.js:293-600)

Day and night differ, cross-fading with the night scalar. User: "Do the yellow & black construction tape with the orange cones"; "the orange cones should only be on any red and white stripe indicator. The yellow and black do not need the cones anymore"; "Night can have it's normal move markers... Only day time needs the construction tape".

| | Move | Crush |
|---|---|---|
| Day | taped square: 45 deg stripes `#111111`/`#ffd000`, tape width .14 centred at .8 of the half extents, wash `#141414` .1 | stripes `#d6221a`/`#f6f6f2`, plus an X of tape corner to corner, wash `#d6221a` .16, 4 cones `#ff6a13` (h .19, base r .05, white band) at the corners |
| Night | parking-bay line `#f4f6f8` w .024 at .86 extents, corners heavier (w x1.9, length .42), wash .16 | yellow `#f2c230` w .04, wash .2, box-junction hatch both diagonals at -.5, 0, .5 (w .03, k .85) |

- Tape crawls one stripe period per 2600 ms; wash breathes `.85 + .15 sin(now/480)`; night `.86 + .14 sin(now/480)`.
- Marker strength from the host: normal .5, hover .95, crush .8; multiplied by 2 and clamped here because owner found them weak ("they're white. They're kind of hard to see on the background of the game board").
- 7 alternative markers behind `?markers=` [BAGGAGE - drop]. [BUG/a11y] crawl and breathing ignore reduced motion.

## 1.9 The city around (ciudad-city.js, ciudad-life.js)

- Blocks on pitch 2.92 with streets .36 wide, out to 46 u; first street `EX + .34` from centre; ground at y -.06; outer plane to 260 u `#6e6c66`.
- Four facade styles x 2 texture variants = 8 materials, tile 6 bays x 12 floors:

| Style | Height u | Colours |
|---|---|---|
| glass curtain | 1.5-6 | mullion `#9aa2a8`, glass `#6a7a86`/`#b0bec8`, spandrel `#7a8a96` |
| punched | 1-4.5 | wall `#dcdad4`, glass `#4e5e6a` |
| mid-mod | 1.2-4 | wall `#c8ccd0`, panels `#9aa8b2 #b0b8be`, glass `#3a4a56` |
| brutal | .8-3 | wall `#a8a6a0`, glass `#2a3036` |

- Near ring (< 3.2 u from the slab): 62% open lots (park x2, plaza, parking, lawn), the rest only .6-1.1 high: keeps the board visible. Beyond: 86% built, 1-3 buildings per block; height x .7 within 14 u, x 1-1.35 beyond 24.
- Ground: one 1472² canvas (16 px/u; low 10) + quarter glow; night albedo x .24. Night roofs x .42, facades x .62.
- Trees instanced: trunk `#6a5440`, crowns `#5f7e4a #6a8a52 #567446 #728e58 #4e6a3e`. Lamps .5 high instanced `#3a3e44`, heads as Points `#ffd9a0` size .55, pools R 1.1.
- Draw calls (computed): about 8 facade + 4 roof + 2 tree + 1 post + 1 point + 2 ground = 18. This part is already efficient.
- Traffic: instanced cars, 8% buses, bikes, people. Two lanes keeping right; cars .55-.8 u/s, gap 4.5-7.5; body .11 long, x 1.45. Car colours `#a85a4a #d8d0c0 #3a3a3e #5a6e84 #c4a056 #7a7e80 #e8e2d4 #6a8296`. Range 22 u (low 16).
- On the board's streets: 55% chance per lane, .3-.42 u/s, fading over .35 u at the edges. A street a multi-square building straddles is closed (cars fade, rate 4/s); all board traffic fades out while a piece moves (5/s). 26% (low 16%) of free blocks have 1-3 people at a corner; they vanish when it is taken.
- Skin tones span `#f1d3bd ... #3f281a`: owner's rule, "people span the human range of skin (the rule for every scene)" [ESSENTIAL].
- Night: 2 white head and 2 red tail Points per car, lit bus windows.
- [PERF COST] every instance matrix is recomputed in JS and uploaded each frame. [OPPORTUNITY] move along lanes in the vertex shader from (start, dir, speed, phase, length) + time; per-lane open/shut factor in a small uniform array.

## 1.10 Audio (ciudad-audio.js)

| File (`assets/ciudad/`) | s | mp3 / opus KB |
|---|---|---|
| city-morning | 42.6 | 512 / 314 |
| city-afternoon | 56.6 | 680 / 415 |
| city-golden | 56.6 | 680 / 426 |
| city-overcast | 41.4 | 497 / 300 |
| city-night | 42.6 | 512 / 358 |
| honks (sprite) | 32.4 | 389 / 323 |

- Bed gain .16; whole ambience x .7 (user: "ambient city noises should be reduced 30%") x `(.75 + .35 zoom)`; hour cross-fade 2.4 s. Echo: 1.1 s, decay^3, one-pole .55, wet .18.
- Horns (user: "The city needs more like gridlock traffic sound with honking ... like downtown New York ... but not overwhelming"; "find real sounds, not synthesized"):

| Hour | honks/min | answered | jam chorus | nearness |
|---|---|---|---|---|
| morning | 2.5 | .15 | .03 | .5 |
| afternoon | 5 | .35 | .10 | 1 |
| golden | 6 | .40 | .12 | 1 |
| overcast | 3.5 | .25 | .06 | .7 |
| night | .7 | .05 | 0 | 0 |

- One honk: `dist` 0-.55 near or .55-1 far (far when random > nearness); level `.2 * 10^(-14 dist/20)` (night x .6); low-pass `7500 - 5600 dist`; echo send `.12 + .25 dist`; pan +-.85; rate .94-1.06. An answer comes .25-1.55 s later, 35% of those bring a second.
- Honk sprite `[start, length, kind]`: `[0,2.484,car] [2.834,2.036,lean] [5.22,2.55,lean] [8.12,.505,car] [8.975,.784,car] [10.109,.706,car] [11.165,.418,far] [11.933,.786,car] [13.069,2.488,car] [15.907,.937,car] [17.194,1.103,car] [18.648,.274,street] [19.272,.847,street] [20.469,1.268,street] [22.088,1.829,jam] [24.267,1.95,jam] [26.567,1.95,jam] [28.867,1.255,jam] [30.472,1.518,jam]`. `far` only for far honks; `jam` only for the chorus.
- Synthesised fallback city (file:// only) [BAGGAGE - drop].

Piece cues (Web Audio; m = cubes, clamped 1-8):

| Cue | Recipe |
|---|---|
| select | noise band 3800 Hz Q2 .025 s @ .05 + sine 1320 Hz .09 s @ .02 at +20 ms (crossing button) |
| deselect | band 3000 Hz .02 s @ .03 |
| blocked | two car toots at 0 and .17 s: saw 415 + 523 Hz, .11 s @ .022 / .016 |
| roll | saw 70 -> 110 Hz / m^.2, low-pass 300, over the roll's duration, plus a creak |
| landing | thud 95 Hz / m^.3 @ `.1 + .015 log2 m` + 2600 Hz grit |
| capture | thud 55 Hz @ .24, rubble noise low-pass 2200 -> 300 over 1.4 s, 9 scattered thuds |
| win | 261.6, 329.6, 392, 523.3 stepped .08 s, then 784, with crowd noise band 1700 Hz |
| start / end | hum rising 1.4 s / falling 1.3 s |
| dock | lift chime 1046.5 / 784 Hz; rules page: noise band 1800 -> 4200 |

**Credits that must be kept** (CC BY): gezortenplotz "NYC_street level" CC BY 3.0 (freesound 44796); saphe "street scene 3" and "street scene 1" CC BY 4.0 (173955, 150993). Others CC0 / public domain; full table in `assets/ciudad/src/CREDITS.md`.

---

# 2. NOIR

## 2.1 Art direction in ten lines

1. A 1940s American city, midnight, in the rain, on black-and-white film. **Strictly neutral greys.**
2. **One colour in the whole world: the red neon HOTEL sign** `#ff2a2a`, on one light-side building; red is reused only for "crush" and tiny UI marks.
3. The board is wet black asphalt: a few city blocks with streetcar rails, manholes, puddles and pools of lamplight.
4. Pieces are masonry buildings: near-black brick with pale quoins against pale limestone; a third of windows lit behind venetian blinds, some with a fedora in silhouette.
5. The Cabeza is a round newsstand with a street clock at ten to midnight.
6. Light: a cold hard moon from high left, white light pools, reflections in the road. Contrast first.
7. Air: slanting rain, drifting cloud over the moon, searchlights sweeping, steam from manholes, an elevated train, one lone period car at a time.
8. Film print: heavy vignette and moving grain; distant lightning, then thunder.
9. UI is a title card: Bebas Neue capitals and Courier Prime on black in a double white rule; words from the film set ("Cut", "Another take").
10. Sound: real rain on pavement first; a V8 passing, the El, a mechanical siren; pieces are typewriter, door knocks and a flashbulb.

User: "Can the grid of Noir be made to look like city streets appropriate to the time / theme / setting?"

## 2.2 Palette and UI skin (noir.js:40-120, 400-475)

| Token | Value | Token | Value |
|---|---|---|---|
| surface / alt | `#121213` / `#19191a` | ink / muted | `#ECECEC` / `#A2A2A2` |
| page / deep | `#0B0B0C` / `#050505` | hairline / faint | `rgba(236,236,236,.3)` / `.12` |
| accents dark / light | `#B8B8B8` / `#FFFFFF` | neon, danger, crush | `#ff2a2a` (UI red dot `#D7262E`) |
| chips dark / light | `#2B2B2B` / `#C4C4C4` | ink on accent | `#0B0B0C` |
| backdrop | `rgba(0,0,0,.62)` | modal surface | `rgba(18,18,19,.97)` |

- Fonts: Bebas Neue (titles, buttons), Courier Prime 400/700/italic (captions). Masthead scale 1.1.
- Primary button: Bebas 19 px, .2em, `#0B0B0C` text on `#F2F2F2`, radius 0, white border plus a second outline ring (double rule).
- Corner tab "RULES" with a small glowing red dot; card head "— THIS GAME —" / "THE RULES OF THE GAME", sections "THE LAWS", "THE PIECES (each side)", "THE BOARD", dotted leaders between piece and count; non-standard marked with a red `*`: "* not the standard set"; link "RULES ›".
- Dock words: "Wide shot", "Bird's-eye", ("Set"); end "Cut"; new "Another take"; log "The script"; replay "Run a reel"; plain rules "Production code"; next "Next scene".
- Sound channels: **Rain** ("The rain on the street, and the thunder"; user: "it definitely will need its own volume toggle"), **The city** ("The cars going by, the El, a siren far off"), **Pieces** ("The typewriter, the knocks, the flashbulb").

## 2.3 Camera and lights

- `maxPitch` 1.36; free camera reach 26, y -.5..6; room +-40, y -1..120 (user: "The field, the panning field, needs to be increased dramatically").
- Exposure .95. Ambient .03; hemi `#4a4a50`/`#0a0a0a` .28; moon key `#f2f4ff` 1.65, dir (-7,11,5), shadow caster; fill `#cfd4dc` .12; back `#fff` .5 (gives rim on black buildings). Fog `#222225`, near camera distance + 2, far + 52.

## 2.4 The board (noir.js:122-380)

2048 colour + half-size roughness + half-size emissive canvases.
- Streets .18 wide `#0d0d0e`; walk `#262627`, .05 wide; kerb `#a8a8a8`; block paving `#1f1f20`, each lot cut in 4 slabs.
- Wetness lives in the **roughness map**: drifts, puddles on 36% of squares at roughness 30/255, gutter puddles to 34% of edges; metalness .05. This plus the moon and lamps is what sells the scene.
- Street furniture: setts and streetcar rails down the middle column and row, manholes 9%, drains to 20%, two-line crossings.
- Lettering Bebas `rgba(230,230,230,.72)`; goal rows: stripes `sq/6` wide `rgba(225,225,225,.5)`. Lamp pools radius 1.7 squares, emissive .85. Sides `#3a3a3a`.
- Extra grid: dashed centre lines `#d8d8d8` .2 opacity, dash .07 gap .06, y .05.

## 2.5 Pieces (noir-models.js)

| | dark (Shadow) | light (Silver) |
|---|---|---|
| wall | brick `#2b2b2b`, bricks x .78-1.16 | ashlar `#c4c4c4`, joints every half floor |
| trim / cornice | `#9a9a9a` / `#8c8c8c` | `#e4e4e4` / `#ececec` |
| glass / roof | `#0a0a0a` / `#232323` | `#0e0e0e` / `#6e6e6e` |

- 4 bays x 4 floors per cube. Window .44 x .62 of its cell with lintel and sill; stone sill course at each floor.
- 34% lit, tones `#f4f4f4 #e6e6e6 #d2d2d2`; blinds drawn as black lines, 30% partly raised; 9% of lit windows show a silhouette (45% fedora, 30% long hair). Unlit: half show a faint blind.
- Ground floor on faces that reach the street: shopfront, 55% lit, dark door.
- Dark brick gets **pale quoins** (alternating 14/9 px) so black masses keep their edges: owner had complained of unreadable black masses. [ESSENTIAL]
- Emissive 1.05. Roof: cornice, parapet, bulkhead, chimney; water tower 75% when standing tall / 40% when wide; fire escape if >= 3 floors.
- **HOTEL** blade sign: vertical red neon, height `min(.7Y, 1)`, only on the light side's `chato` piece (the `Y > 3 floors` test is always true, one cube is 4 floors). It disappears when that piece is crushed or absent from a custom set (noir-models.js:340). [OPPORTUNITY] fall back to another light piece so the one red never disappears, with red glow sprite.
- Cabeza: newsstand drum r .215 h .27, signs NEWS / PAPERS, headline sheets EXTRA, MURDER, STRIKE, FOG, RAID, LATE, FINAL, SCANDAL; dome; street clock on a post, y .6, ten to midnight; enamel `#141414` / `#e2e2e2`. Hit height .42.
- [PERF COST] each piece: 4 facade materials with their own two canvases, separate roof parts, unmerged: 15-20 draws a piece, about 150-250 for a full set, doubled by the shadow pass. The biggest saving in this world: one atlas and one merged mesh per piece.

**Markers** (noir.js:382): additive light pool 2.3x the square at .42; edge strips at .86 extents, w .026, .85; crush: neon red pool .5, strips .045, X w .05 at .9; breathes `.88 + .12 sin(now/520)`.

## 2.6 Environment (noir-city.js, noir-fx.js)

- Ring street 1.9 wide round the slab, then blocks 4.4 with streets 1.7, to 46 u. Four faces: brick `#222222`/`#383838`, stone `#989898`/`#5c5c5c`, tile 16x16 windows at .25 u per cell, lit .24-.3. Heights: < 8 u 4-11 floors, < 18 u 7-20, beyond 10-34 (floor .25).
- Skyline: 64 towers (low 36), 24-88 floors, at 54-94 u. 320 puddles (low 140); lamps on corners (Points `#fff6e6` .55); instanced water towers x 2.2. Ground: 1472² colour + half rough + quarter glow.
- **El**: trestle over the second street on -x, deck y 2.3; 6 cars of 1.45 u at 5.2 u/s every 46 s, alternating direction, headlight.
- Sky dome: base `mix((.133,.133,.145),(.02,.02,.022), smoothstep(-.02,.55,y))`, fbm cloud drift (.012,.004); moon at (.42,.30,-.86) in camera frame, disc .99945-.9997, halo `pow 220 * .55 + pow 18 * .12`, dimmed by passing cloud.
- Rain: 1500 line segments (low 700) fully in the vertex shader; speed 7.5-11.5, streak (.05,-.36,.02), wind drift, colour .82 grey, opacity .3, box = slab + 10 wide, 9 high. One draw. Good as is.
- 3 searchlights: cones r 3.2 -> .16, length 70, at (-34,-40), (30,-46), (-6,-54), sway .32 sin(.11 t), alpha .16 fading along the length, Fresnel edge.
- Steam: 2 manholes x 9 sprites with separate materials [PERF COST: 18 transparent draws; instance].
- Landing: two ripple rings scale .9 and .7 (second +180 ms), 1100 ms, opacity .55. Selection pool `2.4 x footprint + .6`, opacity .55 +- .05.
- Lightning: first after 9-29 s, then every 22-62 s; 520 ms flicker (u < .12: 1, < .22: .25, < .32: .8, then decay); sky x .55; DOM white flash x .85; thunder .9-2.7 s later. [BUG/a11y] not disabled under `prefers-reduced-motion`; must be, and cap flash luminance.
- Print overlays (DOM, full screen): radial vignette clear to 50%, `rgba(0,0,0,.7)` at corners; 160 px noise tile at .07, stepping 5 steps per .6 s; the grain stands still under reduced motion (noir-fx.js:181). [PERF COST] an animated full-screen compositing layer. [OPPORTUNITY] one post pass (vignette + grain).

## 2.7 Period cars (noir-traffic.js, noir-cars.js) [ESSENTIAL for the owner]

User: "Occasionally have a post-war sedan or coupe, most notably 4-door sedans and low-slung coupes produced by American manufacturers like Ford, Buick, Cadillac, Chevrolet, and Chrysler between 1935 and 1950".

- **One car at a time.** First after 4-10 s; afterwards 15-45 s of empty street. A crossing takes about half a minute.
- Kinds: `sedan41` (Cadillac/Buick), `fastback46` (Fleetline), `coupe40` (Ford), `shoebox49` (Ford), `airflow37` (Chrysler), `taxi` (10%; pale `#a9a9ab`, checker band, lit TAXI sign). Paints, weighted to black: `#0b0b0c` x3, `#1d1d1f #2c2c2e #4a4a4c #6d6d70 #9a9a9c`; 18% get a roof of another paint. Length .3 u bumper to bumper.
- Route: 70% along the ring street, quarter turn into a board street, across, quarter turn out; 30% (or if every street is shut) just past on the ring. Ring at .95 u out from the slab, lane offset .3, keep right. Board streets are one-way, direction alternating by index (odd = reversed). Entry and exit sides random. Run-up 3.2 u.
- Speeds u/s: turning .38, street .62, ring .78, interpolated along the path.
- Closed streets: any street a piece straddles **on the ground**, or beside a missing square or black hole. No car enters while a piece moves; a car on the board fades out in 500 ms if a piece starts moving.
- Fades in/out over .7 u by ordered dither, so nothing pops.
- Lights: beam decal (2x width, 1.7x length, .32), head sprites `#fff4dc` .07 u, tails `#c8c8c8` .035 u (grey, not red: the hotel keeps the only red), **plus constant-screen-size points** (.011 / .007) so a car still reads from high above. Soft shadow blob decal instead of a cast shadow.
- Models are procedural: side elevations extruded with rounded bevels, in metres (SPECS, noir-cars.js:61-147). Materials: paint rough .3 metal .3, chrome `#d8d8d8` rough .18 metal .85, glass `#0b0c0e`, whitewalls `#e6e6e6`, canvas grilles.
- [PERF COST] about 10 material groups per car, each cloned per rig, + 2 decals + 8 sprites = about 20 draws; geometry built on the main thread (extrude, self-intersection test O(n²), merge) causes a hitch, hidden by preparing the next car 1.5 s after the last. [OPPORTUNITY] **bake the six cars once to a GLB** with a script that runs noir-cars.js (vertex colours + one material + one small grille atlas = 1-2 draws).

## 2.8 Audio (noir-audio.js)

| File (`assets/noir/`) | s | mp3 / opus KB | Use |
|---|---|---|---|
| rain | 57.6 | 922 / 601 | loop, gain .19, fades in 2 s |
| thunder-1, -2 | 9.7, 19.5 | 117, 234 / 59, 140 | gain .42 |
| car-engine, car-tyres | 5.6, 4.0 | 68, 48 / 42, 32 | loops |
| car-rev | 2.5 | 30 / 19 | one-shot |
| siren-1, -2, -3 | 14.4, 11.8, 30.6 | 145, 119, 307 / 110, 85, 237 | gain .13 |

- Echo: 1.6 s, decay^2.6, one-pole .72 (dark), wet .2. Street level `.7 + .4 zoom`.
- Rain: user, "make sure you get some better rain sounds"; earlier "Reduce the hiss on Noir". Under it brown noise low-pass 700 at .04. **Tension** (game closeness, 0-1) makes the rain up to 30% louder, time constant 1.2 s.
- Thunder: random clap, rate .86-1.08, `far` 0-1: low-pass `4200 - 2800 far`, gain `.42 (1 - .45 far)`, pan +-.4, echo .35. On the Rain channel.
- Car (user: "add car sounds, real recordings"), updated every 60 ms: gain `.24 x fade x (5/max(5,d))^.8`; pan +-.85; low-pass `2000 + 9000 (5/d)^.7` clamped 600-12000; engine rate `.75 + .92 v` at .8; tyre rate `.75 + .4 v`, level `1.1 min(1.2, v/.62)`. Rev one-shot when speed rises through .45; steady engine ducks to 12% beneath it.
- Siren (user: "Noir needs better time-period appropriate police sirens"): first 35-65 s, then every 55-120 s; 25% near (low-pass 3400, gain 1, echo .45), else far (low-pass 1300-2000, gain x .4, echo 1); rate .94-1.04 drifting 1.012 -> .988; pan crosses from +-(.35-.8) to -.3 of that.
- Synth extras: gutter drips every 2.5-7.5 s (2-6 sines 900-1600 Hz rising x1.9 in 30 ms @ .006); the El every 38-68 s (brown noise low-pass 260 @ .09 for 7-10 s + joint clatter 700/620 Hz every .42-.5 s). [BUG] El audio is on its own timer, unrelated to the visible train every 46 s. Tie them.

| Cue | Recipe |
|---|---|
| select / deselect | typewriter key @ .06 / .035: band 3200-4100 Hz 30 ms, band 900 Hz 50 ms at +12 ms (.6), thud 160 Hz (.35) |
| blocked | two door knocks: thud 140 @ .07, 130 @ .06 at +160 ms |
| roll | brown noise band `260/m^.25` Q .9, peak `.06 + .01 m` at 30% |
| landing | thud `110/m^.3` @ `.09 + .015 log2 m` + splash (high-pass 2400 -> 900, .42 s @ `.03 + .005 m`) |
| capture | flashbulb: band 2600 Hz 60 ms @ .12 + whine 4200 -> 9000 Hz .6 s @ .008; at .35 s door slam thud 70 @ .2 |
| win | A minor ninth, notes 110, 130.8, 164.8, 196, 246.9 every 50 ms, 4.5 s; 493.9 at .6 s, 440 at .9 s |
| start / end | projector: saw 30 <-> 96 Hz low-pass 600, gate clicks 6 -> 24 per s; 1.4 / 1.3 s |
| dock open / close | 9 blind slats, bands 2600+120i / 3600-120i Hz, every 22 / 27 ms |
| rules open/close/tab | page turn band 1800 -> 4200 @ .03 / .025; key @ .025 |

Thud = sine 1.8f -> f in 50 ms, decay .3 s + brown noise low-pass 500.

**Credits to keep**: lonemonk "1951 Mercury" CC BY 4.0 (62566), CGEffex "Old Police Siren" CC BY 4.0 (121902); kyles, craigsmith, Breviceps CC0.

---

# 3. PARRISH (looks: Orinoco "Tá muid beo", Watermark "Go deo na ndeor")

## 3.1 Art direction in ten lines

1. The game is an **oil painting that moves**. Board, pieces and world are all repainted, stroke by stroke.
2. Reference: Enya's "Orinoco Flow" video and "Watermark" cover: "the feeling and style of the references, not their things". No sea, ship, terrace or props: "no theme, zero theme"; board and pieces "are a part of the painting, that move".
3. The world is slow, drifting fields of colour leaning on the rising diagonal, laid in wide palette-knife sweeps with stray accents and gold leaf.
4. **Stop-motion**: a new painting 8 times a second, held between. This rhythm is the identity.
5. The board is the 1975 walnut-and-maple set with walnut and ash blocks, seen through the paint in small careful strokes, so the game stays readable.
6. A moving piece leaves a dissolving painted afterimage.
7. **Orinoco**: high-key, airy, milky: sky blue, cobalt, turquoise, sage, lemon, mauve, rose, cream, gold.
8. **Watermark**: candle-low: wine, crimson, umber, a weathered teal patina, cream only in the lights, crimson-dark edges.
9. Menus are painted paper with ragged edges, gold fillet, Cinzel capitals and Cormorant Garamond; buttons are single loaded brush strokes. The masthead is the owner's own hand lettering.
10. Sound is a long soft hall, "think Enya": pieces speak as short vocal/string stabs whose pitch falls as they get bigger, over a very quiet soundtrack.

**Keep the two looks as two separate, equally weighted worlds sharing one engine.**

## 3.2 The two looks (parrish-looks.js:17-41)

Values are 0-1 display RGB.

| | Orinoco | Watermark |
|---|---|---|
| field ramp F0..F5 (dark to light) | (.14,.27,.56) (.36,.54,.80) (.42,.70,.74) (.62,.76,.90) (.95,.92,.84) (.96,.90,.64) | (.04,.015,.02) (.16,.035,.045) (.30,.12,.07) (.48,.06,.09) (.56,.28,.16) (.78,.68,.54) |
| bias | .08 | -.10 |
| blot 1 / 2 | mauve (.64,.52,.64) / sage (.60,.75,.60) | patina (.38,.47,.45) / umber (.24,.14,.10) |
| accents (last = gold leaf) | (.96,.93,.84) (.97,.91,.62) (.60,.75,.60) (.66,.52,.62) (.24,.42,.76) (.90,.58,.56) (.42,.70,.72) (.86,.70,.38) | (.56,.08,.12) (.36,.05,.08) (.62,.32,.20) (.42,.50,.48) (.84,.76,.62) (.74,.20,.18) (.28,.17,.12) (.80,.62,.34) |
| lift (shadows) / gamma | (.15,.19,.27) / .86 | (.05,.03,.035) / .95 |
| glow / vignette | .22 / (.62,.52,.60) | .16 / (.28,.08,.10) |
| light-piece outline `pieceEdge` | .95 (user: light pieces all but vanished on light squares) | 0 |
| key / fill / back | `#fff4e2` 1.05 / `#c8dcff` .35 / `#ffe2d0` .3 | `#ffdcb8` 1.0 / `#c89a9a` .3 / `#ff9a80` .35 |
| ambient / hemi | `#f4f6ff` .16; `#d6e6ff`/`#9ccfc8` .7 | `#ffe8e0` .1; `#d8b0a0`/`#4a1a14` .55 |
| loading bg | `#9DBEE6` -> `#3E7FA8` | `#3A0C12` -> `#140405` |

Light directions (board frame): key (.62,.72,.42), fill (-.6,.45,.65), back (-.45,.4,-.8) at 15/13/13 u, rotating with the board. Default view pitch 1.10 (1.14 on tall screens; shared default .86): lower than elsewhere so the painted world shows behind the board. Camera far 2400.

## 3.3 Board, pieces, markers

- Board, blocks, brass, missing square and black hole are the shared 1975 wood set (`wood-set.js`; see the den/store spec). Essentials: walnut `#744429` and maple `#B8935E` squares with grain turned 90 deg between neighbours, walnut frame `#4E2F1A`, holly stringing, a fold line across the middle; blocks in 3D procedural wood sampled in object space (grain follows rolls), bevel .055, clearcoat, thin dark back-face shell .009 as silhouette.
- **Markers are Parrish's own** (user: the set's beige ones were hard to tell from the board): wash plane 1.7x half extents + dark-edged frame at .92 (.13 dark under .09 colour), y .03.

| | main | edge | wash |
|---|---|---|---|
| Orinoco move | `#5fa2f0` | `#1f2f58` | .34 |
| Watermark move | `#e6283f` | `#2e060c` | .36 |
| Watermark crush | gold `#e8b75a`, plus inner frame at .6 | `#2a0a0c` | .22 |
| Orinoco crush | the wood set's red double frame `#b04a3a` with throb (1150 ms) | | |

Watermark's crush is gold precisely because its normal moves are red. Keep.

- The 2D dock's floating piece must be painted too (user: "The 3D floating button should look like the pieces on the board when in this theme"): a second painter in cut-out mode with the board's exact brush size, ACES, exposure 1.15. [PERF COST] a second WebGL context running the whole painter. [OPPORTUNITY] render it as an inset with the same renderer.

## 3.4 The painted world (parrish-scene.js:47-111)

- For view direction d: `q = 1.4 (1.2x + .9y, 3y - .6x, 1.2z)`; warp `w` = three 5-octave fbms of `1.3q` drifting at t = .012/s; `f = fbm(q + 1.8w)`; `f = 1.35f - .18 + .22 d.y + bias`; colour = six-stop ramp(f); then blot 1 where `fbm(2.3q + w + 11)` in .62-.72 (65%), blot 2 where `fbm(1.9q - w + 23)` in .64-.74 (60%).
- Six 5-octave 3D noises per pixel, so it is rendered at half the scene's resolution first and sampled by the dome. It moves so slowly that [OPPORTUNITY] a 256² octahedral map refreshed once per painting, or even every few seconds, would look identical.

## 3.5 The painter [ESSENTIAL] (parrish-paint.js)

**Rhythm**: 8 paintings/s; between them nothing is drawn at all. User: stop-motion is the default, at 8. Alternative "boil" (scene smooth, strokes re-seeded at 8 Hz) behind `?motion=boil` [BAGGAGE, or an accessibility/performance option]. Under reduced motion strokes are frozen (seed fixed, boil 0).

Alpha encodes the subject: world 0, board .75, pieces 1. In the rebuild prefer a small ID attachment (MRT).

Passes for one painting (W x H = drawing buffer; s = .72 high, .62 mid, .55 low):

| # | Pass | Size | Notes |
|---|---|---|---|
| 1 | sky colour | s/2 | section 3.4 |
| 2 | scene + depth | s | the live 3D scene with shadows |
| 3 | flow | s/2 | 25 taps: structure tensor direction, subject coverage, edge strength. Default direction .6 rad + noise |
| 4 | oil | s | two-sided Kuwahara along the flow, 7 x 2 x 2 = 28 taps; each side of a piece edge samples only its own side; grade (lift, gamma, cream lights); pulls colours toward the look's ramp by luminance (20% world, 34% subject, a quarter less on pieces); echo; line where inverse depth jumps |
| 5 | echo memory | s | pieces' colours, half-life .6 s, slight spread; drawn only where no piece is, at .92 |
| 6 | glow | 1/4 | threshold .78-1, two 5-tap blurs, added |
| 7 | base + strokes | full | five instanced stroke layers, below |
| 8 | finish | full | multiplied: rotoscoped line .53, canvas weave 3%, contact shadow round piece bases (24 taps, dark .5), vignette .38-.76 |

Stroke layers, px at a 900 px short side (scale = `max(.6, shortSide/900)`):

| Layer | Spacing | Size | Where | Colour tol. | Jitter | Diagonal | Accent | Boil | Tool | Alpha |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 52 | 240 x 72 | world | .6 | .2 | .6 | 18% | .08 | knife | .82 |
| 2 | 30 | 110 x 34 | world, 85% | .45 | .16 | .45 | 12% | .12 | knife | .82 |
| 3 | 26 | 64 x 16 | world edges, 45% | .3 | .1 | .3 | 5% | .2 | brush | .85 |
| 4 | 10 | 36 x 12 | subject | .22 | .13 | .12 | 6% | .3 | brush | .92 |
| 5 | 6 | 17 x 6 | subject edges, 90% | .15 | .09 | 0 | 3% | .35 | brush | .90 |

- Each stroke: jittered grid point, turned along the flow and toward direction (.8,.6), coloured from the oil at its middle, shortened to 25-55% where the colour ahead/behind differs beyond tolerance, narrowed where it changes at the sides.
- Knife: square-ended, streaks thin toward the lift, ridge on both edges. Brush: round start, tapering tail, bristle grooves, dry end, lit from upper left. Gold leaf: broken, glinting.
- **Pieces stay on top**: a stroke never crosses a piece's silhouette; the silhouette itself is re-cut with 3 px noise each painting. Pieces are kept more defined than the board, light pieces twice as much. This is what keeps the game playable: [ESSENTIAL].

[PERF COST], the heaviest world:
- Strokes at 1440x900 (computed): 551 + 1519 + 2052 + 13 195 + 36 391 = about 53 700 instances, each doing about 10 texture reads in the vertex shader, most then discarded off screen because layers 4 and 5 cover the full grid though only the board needs them.
- User: "Both Parrish boards graphically run very slowly on low resource / power laptops". Mitigation in place: DPR cap 1 / 1.25 / 1.5 by tier, floor .6, governor steps -.15 / +.1 judged per painting (a painting should cost under 1000/45 ms to step up, over 1000/28 ms steps down).
- All cost lands on one frame in about eight: a hitch 8 times a second in any smooth UI.
- [OPPORTUNITY] (a) dispatch only strokes over the subject: restrict layers 4-5 to the board's screen bounds, or build an indirect list in a WebGPU compute pass; (b) spread the work: scene + flow on one frame, oil next, world strokes, subject strokes, then swap; there are ~7 frames of slack at 60 Hz; (c) cache world layers 1-3 when the camera is still and repaint them at 4 Hz; (d) shadow map only when a piece moved.
- Fallback per-pixel "dabs" for GPUs without vertex textures [BAGGAGE - drop with WebGL2].

[BUG/feel] In stop mode everything in the canvas, including camera drag, hover markers and rolls, updates at 8 Hz while input is 60 Hz. It is the wanted look, but consider raising to 12 Hz (or boil) *while the user is dragging the camera*, returning to 8 at rest. Ask the owner first.

## 3.6 UI skin (parrish.js:83-668)

| Token | Orinoco | Watermark |
|---|---|---|
| paper / alt | `#F4EAD5` / `#EADCC0` | `#3A0F14` / `#4A161B` |
| ink / muted | `#1D2C5E` / `#5A6A9A` | `#F1E2C4` / `#C9A78A` |
| gold (fillets) | `#B8862E` | `#C8964A` |
| paint / ink on it | `#24418F` / `#F6E7C1` | `#E3CB98` / `#3A0C12` |
| glaze | `rgba(232,183,90,.3)` | `rgba(214,160,84,.24)` |
| caption gold | `#8A5A1E` | `#E2B36E` |
| page / deep | `#0E1A3D` / `#081128` | `#140405` / `#0A0203` |
| backdrop | `rgba(8,14,38,.55)` | `rgba(14,3,5,.6)` |

- Fonts: Cinzel 500/600/700; Cormorant Garamond 500/600/700 + italic.
- **Masthead**: owner's lettering used as a mask (`title-mask.webp`, aspect 3.1504), filled with that look's painted texture, drifting in 16 steps over 2 s (8 fps again); opacity .97 / .93. With non-standard rules it becomes "Cabeza Nova" (`title-nova-mask.webp`, 1.3296x wider) (user approved: "Yes"). Never redraw the lettering. Scale 1.3; corner badge opacity 42% (settled by the user after .264, .42, .53, .62, .55), 6.9em wide; rules heading 8em.
- **Panels**: `menu-paint-*` tiled at 512 px, soft diagonal light, ragged edge by `menu-edge.webp` as a 9-slice mask (slice 64, 16 px), 1 px gold line inset 9 px, no shadow, no radius.
- **Buttons**: `border-image` strokes behind the words, not masks (a mask cut the letters). Quiet = glaze stroke; picked and primary = paint stroke; unpicked choice = words only over a thin dry line (user: with both painted "it's hard to know which one is currently selected"). Four stroke variants, varied by position (user: "all too much the same").
- End turn / Undo float: the side's **wood** cut to one brush stroke (`button-stroke.webp`), Cinzel 600 12 px .11em, min height 46.
- Primary: Cinzel 700 15 px .16em uppercase; Orinoco lettering `#F2D293`, Watermark `#3A0C12`. Captions Cormorant italic 600 17 px.
- Points counter without paper behind it (user: "I like it more without the paper"), 9.5 px, beads 10 px, soft halo.
- Full-screen button: plain icon at .5 in full screen (user: a disc at 60% "was still way too bright"); hover rules only for real mice. Dock corner piece .8, in full screen .6.
- "Difficulty" label sits above Easy / Medium / Hard (user: "kind of like the umbrella for those three").
- Dock words: "At the easel", "From above"; end "Lay down the brush"; new "A fresh canvas"; log "The sketchbook"; replay "Watch a canvas"; plain rules "The plain rules"; next "Another canvas".
- Corner tab "The Rules" + "the standard game · ten by ten" (numbers in words); card kicker = the look's Irish name in capitals ("TÁ MUID BEO" / "GO DEO NA NDEOR"), title "The Rules of Play", ornament "— ◆ —", sections "THE LAWS", "THE PIECES · EACH SIDE", "THE BOARD", footer "in gold: not the standard set", link "The rules ›". At rest the tab is .5 opacity, scale .8, one line.
- [BAGGAGE - drop] 300 lines of `!important` overrides matching inline styles. In the rebuild these become theme tokens and component slots: `panelSurface`, `panelEdgeMask`, `buttonStroke[variant]`, `titleNode`.

## 3.7 Audio (parrish-audio.js)

| File (`assets/parrish/`) | s | mp3 / opus KB | Role |
|---|---|---|---|
| piece-stabs (sprite) | 26.1 | 212 / 204 | all piece voices |
| intro | 16.8 | 258 / 189 | opening, once per visit |
| outro | 17.6 | 251 / 190 | leaving; music 10.5 s then hall tail |
| soundtrack-orinoco "Dodhéanta an Ghrian" | 209.9 | 3359 / 2282 | loop |
| hums "Ôm Nhau Vĩnh Cửu" | 210.2 | 3364 / 2354 | Watermark song 1 |
| na-seas "Ná seas ag mo uaigh is ná goil" | 177.3 | 2837 / 1989 | Watermark song 2 |
| evening | 192.7 | 2312 / 1447 | Watermark ambience, loop .25-192.35 s |

Rights: the owner supplied the stabs, intro, outro and songs; the code calls intro and outro the opening and end of "Orinoco Flow". Unlike City and Noir, there is no credits entry here. **Flag to the owner before any public or commercial release**; the evening wind is "freesound_community, forest wind and birds".

Channels (both looks): place / Pieces / Soundtrack.
- **"The terrace"** (Orinoco; "The breeze, the birds, the pool, the opening and the close") or **"The evening"** (Watermark; "The wind in the trees, the opening and the close"); **Pieces** "The wood on the board"; **Soundtrack**, hint = song titles joined by " · ", slider starts at 20%.
- Master compressor -16 dB, 3:1, 5 ms, 250 ms.

**Pieces: the bigger the piece, the deeper the note** [ESSENTIAL]. `size` = landing weight from cubes and contact face; `t = ln(size)/ln 12` clamped.
- 35% of the time a 2-3 note phrase: t < .12 bright (s7p1-6), < .5 middle (s7p5-8), else deep (s7p9-12).
- size < 1.15 (single cube, Cabeza): one of 16 bright notes. Else one of the five of 17 pitch-sorted notes nearest `t`. Never one of the last four heard.
- Landing of size >= 6 / 8 / 10: 50% a deep pair s5p9 / s5p13 / s5p12.
- Levels: select .17; deselect .12 at rate .94, low-pass 2400; blocked two muffled lows .15, .11 at +110 ms (low-pass 1200, 1000); **roll silent** (user: the run of notes stuttered); landing `.17 + .03 log2 cubes`; capture s5p23 at .24, held back 40 ms so that a winning capture plays only the win; wins `winEdge` (Cabeza reached the far side) or `winCapture` at .32; start s5p21, hand-ended game s5p22 at .16 (not within 2.5 s of a win); rules open/close s5p10 .09 / s5p11 .08; tab s5n7 .05.
- Hall: generated 4.2 s impulse, 28 ms pre-delay, dark part decaying over 3.8 s, bright over 1.3 s, 5 early reflections; send .8; piece moves x 1.25 (user: "a little tiny bit more reverb").

Sprite `name: [start, length]`: s1n1 [.1,.12] s1n2 [.47,.12] s1n3 [.84,.11] s1n4 [1.2,.11] s1n5 [1.56,.14] s1n6 [1.95,.12] s2n1 [2.32,.12] s2n2 [2.69,.12] s2n3 [3.06,.12] s2n4 [3.43,.12] s2n5 [3.8,.13] s3n3 [4.18,.12] s3n4 [4.55,.12] s3n5 [4.92,.12] s3n6 [5.29,.12] winEdge [5.66,.42] winCapture [6.33,.38] s5n6 [6.96,.2] s5n7 [7.41,.2] s5p9 [7.86,.44] s5p10 [8.55,.43] s5p11 [9.23,.51] s5p12 [9.99,.41] s5p13 [10.65,.72] s5p21 [11.62,.89] s5p22 [12.76,.74] s5p23 [13.75,.63]; s6n1..s6n12 start 14.63 + .37(i-1), length .12; s7p1 [19.07,.48] s7p2 [19.8,.32] s7p3 [20.37,.3] s7p4 [20.92,.29] s7p5 [21.46,.31] s7p6 [22.02,.45] s7p7 [22.72,.31] s7p8 [23.28,.33] s7p9 [23.86,.33] s7p10 [24.44,.3] s7p11 [24.99,.3] s7p12 [25.54,.31].
Notes high to low: s5n7 s1n4 s3n4 s1n1 s1n3 s2n3 s5n6 s2n2 s1n6 s3n5 s3n6 s3n3 s1n2 s2n4 s2n1 s1n5 s2n5. Bright 16: first four of those + s6n1..s6n12. Trim each slice to its first sample above 1e-3 within +-50 ms (encoder delay).

**Place**: Orinoco is synthesised (sea bed, surf every 5.5-11.5 s, breeze, leaves, songbirds, swallows, gulls 50%), trimmed to .7 (user: too loud at 100%). Watermark plays `evening` at .045 (user: "way, way down") and has no gulls or sea.

**Soundtrack**: from Begin, gain .5 x slider. User: "very low on the overall audio mix so as to not be distracting". One song loops seamlessly; two songs alternate with a 3 s gap, song 1 fading over its last 6 s, next one fetched 25 s ahead. Now-playing strip: title, time, pause (120 ms fade, exact position kept, survives a new game), forward, back (restart if > 3 s in, else previous; Orinoco has only restart). **Only one song may ever sound** (user: "you have 2 playing at the same time"): schedule ends on the audio clock, not timers.

**Opening and leaving**: the intro plays on the first gesture once per visit at .6, dropping to .25 when a game begins. Choosing another world: soundtrack out in .6 s, outro swells in over 3 s (equal power to .7; user: it "cuts to that music too harshly"), screen veil to .85 of `rgb(8,17,40)` / `rgb(10,2,3)` over 10.5 s, **then** the switcher opens (user: "the closing music needs to complete before it goes back to the menu switcher"). Any tap or key (not Tab) skips it; with sound off or muted: 1.2 s. Choosing to stay lifts the veil in .8 s and brings the soundtrack back; the outro tail rings on under the switcher.
[OPPORTUNITY] this 10.5 s wait is at odds with "every world a freely choosable place": open the switcher at once and let the outro ring under it, or keep the wait only on request. Needs the owner's word, since it was an explicit wish.

[BUG] Sliders: intro and outro sit on the "place" slider, so turning the terrace down silences them; intended by the owner. [BUG] `muted`/slider at 0 still fetches multi-megabyte songs. Load the soundtrack lazily when its slider is above 0.

---

# 4. Assets: what to reuse

| Keep | Path | Size |
|---|---|---|
| City beds and honks | `assets/ciudad/*.opus` (mp3 fallback) | 2.1 MB all; load only the current hour |
| Noir recordings | `assets/noir/*.opus` | 1.3 MB all |
| Parrish audio | `assets/parrish/*.opus` | 8.7 MB all; stream songs, do not decode 210 s to PCM (about 80 MB each in memory at 48 kHz stereo) |
| Title lettering | `title-mask.webp`, `title-nova-mask.webp`, `title-paint-{orinoco,watermark}.webp` | 21, 32, 34, 37 KB |
| Menu paint | `menu-paint-*`, `menu-edge`, `menu-brush`, `menu-stroke-*` (16), `button-stroke` | about 200 KB |
| World shots | `assets/front/world-*.webp` | reference and switcher |

Not needed: `assets/*/src` (originals; keep in the repo for provenance with CREDITS.md), tools output variants. No textures or models exist as files for City and Noir: everything is drawn in code at start-up. [OPPORTUNITY] bake: Noir cars to GLB, facade atlases to KTX2, so entering a world does not cost canvas painting on the main thread.

# 5. Cost summary

| | Ciudad | Noir | Parrish |
|---|---|---|---|
| Shadow light | 1, up to 4096 | 1, up to 4096 | 1, up to 4096 |
| Backdrop draws (computed) | about 18 + 10-15 traffic | about 20-25 + car 20 + steam 18 + beams 3 | dome only |
| Pieces | about 6 materials each | **15-20 each** | 2 each (block + shell) |
| Lots | **2-8 draws each, about 40 lots** | - | - |
| Big canvases | board 2048 + 1024, ground 1472, atlas per piece-pose | board 2048 + 2 x 1024, ground 1472 + 736 + 368, 8 canvases per piece | board 2048 x 2 |
| Per-frame CPU | all traffic matrices | car, El, steam sprites | light |
| GPU heavy | PMREM at hour change; full board re-upload when a lot moves | overdraw: beams, steam, pools, DOM grain | **about 53 700 strokes + 28-tap oil + full-res finish, 8 times a second** |

Priorities for the rebuild:
1. Parrish: cull subject strokes to the board; spread one painting over several frames; single renderer for the dock piece.
2. Noir: one merged mesh + one atlas per piece; bake cars; one post pass for grain and vignette.
3. City: instanced lots + data-texture board; shader-driven traffic; evictable piece cache.
4. All: worlds as lazily loaded chunks with full disposal; shared modules for lens, window plan, soft glow texture, audio graph.

# 6. Drop / keep list

- [NARRATIVE - drop] nothing in these files is plot. The City doubles as a backdrop for Nova's page (`?world=ciudad`, `nova` flag in the registry): only the routing goes; the world stays, unlocked, like the others.
- [BAGGAGE - drop] URL switches (`?markers=`, `?cabeza=`, `?motion=`, `?paint=raw`, `?look=`: replace with real settings and two world ids), test hooks (`__NOIR_TRAFFIC__`, `__PARRISH_SKY__`, ...), stub audio methods, file:// synth fallbacks, unused `MUSIC_URL` channel, stale comments about a colonnade, pool, pillar and terrace.
- [ESSENTIAL] the five hours and clock; lots that relocate; window plan and lights-out; one-red rule; period cars one at a time; rain on its own slider; 8 fps painting; owner's lettering; pitch by size; soundtrack strip; the lens.
- [OPPORTUNITY] accessibility pass the old code lacks: reduced motion should stop lightning, marker crawl, searchlights, crane swings and lower Parrish to a static painting refreshed on change; sound cues are never the only signal.
- Rules interplay: Noir closes streets beside missing squares and black holes and City closes only straddled ones; both must read board size, topology and the new corner-diagonal Cabeza option from the engine. Nothing in these worlds assumes orthogonal Cabeza paths: move markers are drawn per target square, so a diagonal corner step needs no theme change.
