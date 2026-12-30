# 11. World: Standard ("The Den, 1975"), the wooden set, and the shared world modules

Source read in full: `themes/standard.js`, `wood-set.js`, `wood-sfx.js`, `den-*.js`, `realities.js`, `reality-gate.js`, `piece-showcase.js`, and shared `rules-selections.js`, `fit-alert.js`, `presets.js`, `pivot-guide.js`, `side-names.js`, `points-glow.js`, `tienda-quality.js`, `chassis/device-fit.js`, `chassis/shove-settings.js`. Line cites are to those files at HEAD 29076fa.

Tags: [ESSENTIAL] keep behaviour. [VISUAL] look only. [NARRATIVE - drop]. [BAGGAGE - drop]. [BUG]. [PERF COST]. [OPPORTUNITY]. Quotes marked "user:" are the owner's own words.

Contents: 0 place vs story. 1 art direction. 2 coordinates. 3 theme tokens. 4 lights. 5 board. 6 pieces. 7 markers and special squares. 8 room. 9 textures. 10 stereo. 11 coffee table. 12 television. 13 camera. 14 interactions. 15 focus. 16 frame loop. 17 audio. 18 UI skin. 19 world picker. 20 setup sheet. 21 fit alert, presets, piece viewer. 22 device tiers and governor. 23 assets. 24 cost. 25 drop list. 26 bugs and opportunities.

---

## 0. Place versus story

| Part | Verdict |
|---|---|
| Room, fire, clock, lamps, rain picture, console, coffee table, props, armchair, book, doorway and hall as set dressing | PLACE, keep |
| Tap a lamp = "Lights low" focus; tap leaflet/box = rules; tap book = look at its cover; tap stereo = music | PLACE, keep |
| TV power knob, snow, test pattern, turning the dial through pictures of the other worlds | PLACE, keep, **ungated** (old code allows the dial only after the story) |
| Telephone on the credenza | PLACE as a prop. Its ringing, shaking and lifting handset are story |
| World picker, setup sheet | keep, all gates removed |
| TV "luring" you (haunting, tugs, flying papers, blast, white-out, dive), captions, commercial-as-plot, special-order form on the leaflet, phone call, drive to the store, hall walk and rift, Investigate, void, ending, crawl, "Restart story", settle-in pan, "home" card, all locks | [NARRATIVE - drop] |

Narrative gates sitting inside otherwise good code (remove them all): `lockExtrasUntilSingularity: true` (standard.js), the `ec-den-lock` / `ec-tv-visit` classes used to hide the dock, room view disabled during the call, the channel dial dead until after the story, `storyOver()` in the setup sheet and picker, picker `lockMs`, "Restart story".

---

## 1. Art direction (ten lines)

1. A wood-panelled American den, a rainy night in 1975. You sit in a sunken conversation pit; the board lies on a square mosaic coffee table in its middle.
2. Mood: home, warm, safe, a little sleepy. Nothing blinks for attention except the squares you may move to.
3. Palette: chocolate, walnut, rust, burnt orange, harvest gold, avocado, cream. The only blue is the night in the glass door and the TV tube.
4. Light: many small pools of amber (two hanging globes, three table lamps, an arc lamp, a fire) falling off quickly into brown dark. Nothing is evenly lit. The fire is brightest.
5. Materials: satin-lacquered veneer, wide-wale corduroy, shag, fieldstone, brass, smoked acrylic, glazed ceramic.
6. The board is a real folding chess-type board (inlaid walnut and maple, walnut frame, brass latches and hinges, a seam across its middle).
7. The pieces are solid blocks cut from a 3D wood grain: walnut against olive ash. Rings show on end grain, stripes on long faces, and the grain turns with the block.
8. Movement: pieces have weight. Blocks roll and knock; the disc and anything that slides only glides.
9. UI is printed matter of the period: cream card, printed double rules, Bodoni/Caprasimo/Fraunces, little terracotta shadows under buttons.
10. Sound: a crackling fire with silences in it, a clock that ticks the real second, wood on wood, and records on the stereo.

---

## 2. Coordinates and scale [ESSENTIAL] (den-room.js:40-90, engine/constants.js)

- World unit: 1 board square = `SQUARE_SIZE` 1.056. In room terms 1 unit is about 5 cm; `FT = 6.1` units.
- Origin: centre of the board's top face, y up. x follows columns, z follows rows, +z towards Light's end. The room is authored in the *board's* frame and is a child of the board group: turning the board shows as walking round the pit. For the rewrite: orbit the camera, leave room and board static (same picture, static matrices). [OPPORTUNITY]
- `MARGIN` 0.42, `SLAB_THICKNESS` 0.375, `SLAB_X = cols*1.056+0.84`, `SLAB_MAX` = larger of the two (11.4 at 10x10).

| Constant | Value | At 10x10 |
|---|---|---|
| TABLE_H | 8.4 | |
| PIT_DEPTH | 7.2 | |
| PIT_FLOOR | -SLAB_THICKNESS - 8.4 | -8.775 |
| FLOOR (yF) | PIT_FLOOR + 7.2 | -1.575 |
| CEIL (yC) | FLOOR + 49 | 47.425 |
| RX, RZ (half room) | 100, 88 | |
| TW (table side) | SLAB_MAX + 16 | 27.4 |
| PH (pit half-width) | TW/2 + 22 | 35.7 |
| HALL | x 60..78 doorway, height 41, wall 5, depth 34, west end x 40 | |

- Compass: north = -z (fireplace), south = +z (TV, stereo, doorway), east = +x (glass door), west = -x (wallpaper, credenza).
- The pit and table grow with the board; the room's walls do not. Max board 20 (SLAB_MAX 21.96) still fits (PH 41).

---

## 3. Theme tokens (standard.js:30-120, 240-300)

| Token | Value |
|---|---|
| chocolate / walnut / rust | #3A2415 / #5C3A21 / #9C4A26 |
| burntOrange / harvestGold / avocado | #C0632C / #D3A13B / #6B7536 |
| cream / card / creamAlt | #F3E7CD / #EADBBB / #E6D5B2 |
| ink / soft ink | #3A2415 / #7A5A3C (30% soft, 10% faint) |
| page background, deep | #2A1C12, #1A120B; pre-load gradient #4A3322 to #1A120B |
| side colours for flat UI | dark #4A2C1C, light #D9B77E |
| slab edge lines | 0x2a1a10 |
| pivot arrows | 0xd3a13b (one way), 0xf3e7cd (other) |
| modal | backdrop rgba(20,12,6,.5), surface rgba(243,231,205,.98) |
| dock corner opacity | 0.6 (user found .35 hard to see) |
| fog / background | 0x1c130c, linear 150..420 / 0x140d08 |
| Title face | Fraunces, SOFT 100, WONK 1, opsz 144, 800, #F3E2BE |

Side names [ESSENTIAL] (side-names.js): dark = **Walnut** (hint "dark"), light = **Ash** (hint "light"); shown as "Walnut (dark)". Dark is always listed first, is the near side and opens by default. Dot: 10 px circle in the side's colour with a 1 px rgba(128,128,128,.75) ring. The words must be themed everywhere (user: "all references to dark and light" changed to fit the theme).

Action-point lights (points-glow.js): dark #8A5632, light #D9B77E. User: "action point counter colors reflect the pieces they are standing in for"; glowing while unspent, not glowing once used. World light used for the end-of-game call: dark #FF8A2A, light #FFD98A.

Dock words (standard.js:286) [VISUAL]: views "My side", "Overhead", "The room"; focus "Lights low"; end game "Call it a night"; new game "Set them up again"; move log "Score pad"; replay "Watch a replay"; plain rules "Back to the box rules"; next game "Next game".

Other flags: Cabeza and slides glide, no knock; no corner "How to play" button because the leaflet in the room opens the rules (keep a keyboard-reachable equivalent); focus mode available.

---

## 4. Renderer and lights [ESSENTIAL look] (standard.js:125-186)

- ACES filmic tone mapping, exposure 1.15.
- Only the board, pieces, table with props, console and TV are lit in real time. The room itself is unlit with light baked in vertex colours (8.2).

| Light | Colour | Intensity |
|---|---|---|
| Ambient | 0xfff0dc | .14 |
| Hemisphere | sky 0xffeedb, ground 0x4a3420 | .44 |
| Key (directional, shadow) | 0xfff1de | .95 |
| Fill | 0xffdcb4 | .24 |
| Back | 0xffb070 | .22 |
| Console lamp (point) | 0xffc27a | 1.15, range 62, decay 2, at (34, yF+25, RZ-10) |
| TV (point, mid/high tier only) | 0xa8c0ff | 0 when off, .9 x screen light when on; range 46, decay 2 |

These numbers are for the old light units (pre-physical). In a current Three.js multiply punctual/directional by about pi and re-match by eye against `assets/den/channels/den.jpg`.

Environment map: a painted 1024x512 equirect canvas, pre-filtered. Vertical gradient ceiling to floor #3C2E22, #4A3424, #2A190E, #3A2413, then shag #3A4018, #22260E; soft amber blobs for the fire, table lamps and two swags; one dark blue rectangle for the glass door. It gives the lacquer its warm streaks. [OPPORTUNITY] 256x128 is enough.

---

## 5. Board [ESSENTIAL look] (wood-set.js:165-345, 482-560)

Geometry: a slab box SLAB_X x .375 x SLAB_Z, top at y 0, thin edge lines 0x2a1a10.

**Top texture** (square canvas grid, `ppu = RES / SLAB_MAX`, RES 1024 low tier, 2048 otherwise), drawn in this order:
1. Frame wood over all, long grain horizontal; the two side margins again with vertical grain.
2. Squares: walnut where `(r+c)%2==1`, else maple. Grain horizontal when `(r+c)%4 < 2`, seed `100 + r*31 + c*7`, density .9.
3. Glue lines on every grid line: rgba(40,24,14,.35), .008 u wide.
4. Stringing round the field: dark rgba(30,17,9,.9) at .012 u out, .016 wide; holly rgba(232,214,176,.85) at .05, .022 wide; dark .6 at .075, .010 wide.
5. Fold across the middle (z=0): dark rgba(24,14,8,.55) .016 u; pale line rgba(255,240,210,.16) .006 u below it.
6. Wear: radial rgba(255,240,215,.05) to 0 at 45% of the size.

**Roughness map** (same size): base grey 92; 900 random smudges at 5%; grid lines 170, .012 u; fold 190, .024 u.

| Wood | base | grain | figure |
|---|---|---|---|
| maple | #B8935E | #8A6538 | #A5804E |
| walnut | #744429 | #3E2415 | #58331E |
| frame | #4E2F1A | #26160C | #3A2213 |

**paintWood recipe** (reused for every plank, cabinet and beam): fill base; `max(2, lines/7)` broad bands 5-19% wide, base x.86 or x1.07, alpha .35-.65; `lines = across/3.2*density` long wavy lines, 72% grain colour (alpha .18-.52), 28% base x1.12 (alpha .14-.30), sine wander 1.5-4.5 cycles plus a 2.7x harmonic at 35%; 2-5 darker figure streaks, alpha .12-.30; pores `w*h/90*density`, 2-7 px long ticks, alpha .10-.28. RNG: `s = s*1664525 + 1013904223` (u32).

**Lacquer**: physical material roughness .42 (top: 1 x map; sides .5), clearcoat .55, clearcoat roughness .28, env intensity .55. Low tier: standard material without clearcoat. Side texture 1024x64 frame wood with a pale 3 px veneer line at the top and a dark line at the bottom.

**Grid**: none drawn; the squares are the grid. Only a hairline round the field: 0x1e1109, opacity .55, y .05.

**Brass** (0xc9a24a, metal 1, rough .34, env 1.1): at the middle of both long edges a latch plate 1.1 x (.62*thickness) x .05 and a knob .34 x .12 x .09; hinge barrels r .075 x 1.3 at both ends of the fold.

---

## 6. Pieces [ESSENTIAL look] (wood-set.js:95-345)

- Block edges rounded .055 (others in the app differ by world). Size = cubes x PIECE_SCALE .87. Disc: diameter 1.0304 x .84, height .246 x .84, 40 segments.
- Material: physical, roughness .46, clearcoat .5 (walnut) / .45 (ash), clearcoat roughness .32, env .5. Low tier: standard, roughness .42, env .55.
- Colour comes from a procedural 3D wood sampled at the object-space position, so no textures and correct end grain.

| | light tone | dark tone | streak | ringFreq |
|---|---|---|---|---|
| Walnut (dark side) | #4E2F1B | #24130A | #3A2213 | 7.5 |
| Olive ash (light side) | #B08A55 | #6E4E28 | #957343 | 5.5 |

Shader (3D value noise `n`, all in linear colour):

```
q      = p + grainOffset                       // per piece, from a hash of its id: x 0..7, y,z 0..1.5
warp   = n(q*(.45,2.4,2.4))*.7 + n(q*(1.1,7,7))*.2
r      = length(q.yz - (-2.6,1.3)) + warp*.22 + sin(q.x*1.3)*.04
ring   = fract(r*ringFreq)
late   = smoothstep(.62,.84,ring) * (1 - smoothstep(.9,1,ring))
fibre  = n(q.x*2, q.yz*60)*.6 + n(q.x*.9, q.yz*22)*.4
streak = smoothstep(.6,.92, n(q.x*.3, q.yz*4))
c      = mix(light, dark, late*.42 + (fibre-.5)*.34);  c = mix(c, streakColour, streak*.4)
roughness += late*.12
```

- **Grain must turn with the block.** The old code rebuilt a mesh after each roll and carried a 3x3 "grain turn" matrix (wood-set.js:572). With persistent piece objects whose orientation is the truth, this disappears: sample in the piece's own space. On undo the grain comes back too. [OPPORTUNITY]
- Silhouette: an inverted hull .009 larger, back faces only, flat colour 0x120a05 (walnut) / 0x2c1a0e (ash), casting the shadow. Its floor sits .003 above the board: flush with the board it z-fought into crawling dashes under a Cabeza seen low. Strip that lift at the start of a roll so the shell stays centred.
- Buttons for a side carry a strip of that side's wood (standard.js:187): 480x120, long face of a block, orthographic, ACES 1.15, JPEG .86. Text on walnut #F6EAD2 with a dark shadow; on ash #23150A with a pale halo. Old: one throwaway WebGL context per side [PERF COST]; render once in the main renderer to a target, or ship two small images.

---

## 7. Markers and special squares (wood-set.js:350-528)

**Move marker** [ESSENTIAL]. Flat frames at y .03, no tone mapping, no depth write. `hx,hz` = half size of the landing footprint.

| Part | Size | Colour |
|---|---|---|
| dark edge | .92 x half, band .08 | 0x24150b |
| inlay | .92 x half - .015, band .05 | gold 0xe2b54e |
| crush: band .07, plus a second frame at .62 | | red 0xb04a3a |
| throbbing glow | .92 x half + .012, band .19 | 0xffc22e (crush 0xe8674c) |
| glow's rim | +.035, band .035 | 0x24150b |

Throb: period 1150 ms, all of a piece's squares in step, `s = .5 - .5cos(2*pi*t)`; glow opacity `.95*s*k`, rim `.55*s*k`, `k = min(1, shown/.35)`; scale 1 + .07 s (none with reduced motion, light only). User: "maybe those faint outlines can kind of have like a throb". Fade in and out 130 ms (chassis).

**Missing square** [ESSENTIAL]: the square looks sawn out of the board. One 256 px picture on a .985 square plane at y .004: walls 17% deep showing 7 plywood plies (#C9A878 #8E6A40 #B99562 #6E4E2C #C4A070 #8A653A #B08A58), shaded .05 top, .3 right, .38 left, .55 bottom; floor dark Formica #2b1c11 under a radial shade; a 3 px pale lip on the left and top edges, dark on the other two. [OPPORTUNITY] cut it for real with geometry; the painted view does not change with the angle.

**Singularity square** [ESSENTIAL]: a felt-lined pocket: disc with radial #030202, #0c0806, #24170f and 2200 fluff specks; a brass torus ring r x 1.04, tube .085 r, flattened to .55, casting a shadow. Both sets look alike in the den [BUG-ish]: with two sets the player cannot tell which holes pair up on the board, although the picker colours them amber and blue. Tint the ring or felt by set.

---

## 8. The room [VISUAL] (den-room.js)

### 8.1 Light list for the bake (den-room.js:69)

Colours: AMBER (1,.6,.26), WARM (1,.72,.42), FIRE (1,.45,.16), MOON (.42,.52,.72). `r` = distance at which the light is halved.

| Lamp | Position | Colour | i | r |
|---|---|---|---|---|
| swag north-west | (-25, yF+29, -23) | AMBER | 1.0 | 24 |
| swag south-east | (23, yF+27, 25) | AMBER | .95 | 24 |
| credenza n / s | (-90, yF+22, -26 / 26) | WARM | .85 | 20 |
| stereo | (34, yF+26, 80) | WARM | .8 | 18 |
| hall | (69, yF+40, 106) | WARM | .55 | 15 |
| arc | (66, yF+29, -31) | WARM | .9 | 22 |
| fire | (0, yF+8, -79) | FIRE | 1.25 | 28 |
| window | (104, yF+22, 0) | MOON | .3 | 46 |

### 8.2 Bake formula (den-room.js:133)

Per vertex: start `(.13,.095,.07) + (.035,.028,.02)*(.5+.5*n.y)`; add each lamp `colour * i * max(0,(dot(n,l)+.25)/1.25) / (1+(d/r)^2)`; on upright faces multiply by `.62 + .38*sqrt(clamp((y-base)/9))` where base is the pit floor below floor level, else the floor. Big faces are cut every 4-16 units so the light can vary. No occlusion at all: light passes through furniture.
[OPPORTUNITY] Bake offline with a real path tracer into one or two lightmap atlases (plus AO) and ship a glTF; that is the largest available visual gain at no run-time cost. Or, keeping it procedural, move the bake to a worker.

### 8.3 Batching

Everything static is merged per material per group; plain colours fold into the vertex colours, so ~36 meshes became ~6. Groups: core, wallN/E/S/W, ceiling, sofaN/S/W (they hide separately, 13.3).

### 8.4 Pit and floors

- Room floor: avocado shag, a 3x3 grid minus the centre (shared edges, otherwise hairline gaps). Pit floor: rust shag. Pit walls: panelling. Walnut cap 2.4 wide, .6 high round the edge.
- Corduroy sofas on N, S and W: platforms 5 high, seat depth 12, seat cushions 3.2 high in runs of about 15, tops at pit+8, back cushions 10 high x 4 deep, rounding 1.2-1.4. West end cushions extend into the corners (user: no gap).
- Five pillows 6x6x1.8 (N: -.55, .35; S: -.3, .6; W: .1 of PH), alternating brown floral and cream zigzag.
- East: two shag steps 6 deep, 22 wide, 2.4 and 4.8 high, walnut nosings.

### 8.5 North wall: fire

- Panelling; fieldstone breast 44 wide, 5 deep, floor to ceiling; firebox 18 x 13; raised hearth 54 x 3 x 8; soot interior.
- Three split logs (lengths 13, 12, 9; radii 1, .92, .85) with lumpy, slightly bent procedural outlines, bark and ringed ends (user: make them look like wood); iron grate of 5 bars and 2 rails; ember bed plane 16 x 5.2 (user: "the orange slab made no sense").
- Mantel: rough-hewn beam 52 x 2.6 x 4.5 at yF+21.3 (user: panelling there looked ridiculous). Vases at x -20 gold, -16.5 orange, 18 green; marble candle at 14.
- Sunburst clock 22 x 22 at yF+34, hands 1.6 and 2.3 long, 0x2a1a0e, **showing the device's real local time** [ESSENTIAL].
- Either side (x 22..58): cabinet 14 high, shelves at yF+14, 24, 34, 43, two rows of books, vases above.
- Flames: 4 additive planes (w 5 or 7, h 8-11), x -5 + 3.4 i, turned (i-1.5)*.25; 2 on low tier. Shader: two noise layers scrolling up at 2.2 and 3.7/s, width (1-v)*.42+.04, colour (1,.25,.04) to (1,.8,.35).
- Flicker: `.85 + .06 sin(7.3t) + .05 sin(13.1t+1.3) + .04 sin(2.1t)`; drives the fire's glow sprite (26 units, 0xff8a3a, .5) and the embers' brightness .72 + .5(f - .7).

### 8.6 East wall: night

Glass door 48 x 40, dark bronze frame and one mullion; a painted night yard (one lit window far off); a rain-streak layer at .55 opacity, repeat 3 x 1.2, scrolling down .0016 **per frame** [BUG: speed follows the frame rate; use .096/s]. Drapes 15 x 45 in deep folds each side, brass rod. Rain is only a picture: user: "No rain any more" (the sound).

### 8.7 South wall: TV, stereo, doorway

- TV at x -40 (section 12); console at x 18 (section 10); gilt-framed sunset landscape 40 x 28 over it at yF+31; lamp at x 34; record sleeves leaning at x 51.
- Doorway x 60..78, 41 high, walnut casing, door open into a hall with *different* wallpaper (user: must not match the den's), ceiling light, small framed print. Keep as set dressing; nothing happens there now.

### 8.8 West wall

Floral paper; walnut credenza 66 x 12 x 10 on short legs, brass pulls; two gourd lamps at z ±26 (gold ceramic base 8.4, pleated shade 3.4/4.8 x 6); abstract painting 40 x 40 at yF+33; macramé hanger with a fern in the north-west corner. Telephone at z 7.5: Western Electric 500 in moss green 0x587658, 1.3 x life, rotary dial, handset on its cradle, coiled cord (user's photograph). Keep as a static prop; the cord's per-frame rebuild was only for lifting the handset.

### 8.9 Middle and ceiling

- Avocado velvet club chair at (70, -40) turned -.5; walnut end table; plaid ottoman; arc lamp (marble base, chrome arc, dome at (66, yF+30.5, -31)); rubber plant at (90, 38) in an avocado pot.
- Book on the end table: "Abstract Strategy: How the Masses Are Demanding the Future... Now!" by Dr. Alistair Finch-Hatton, 3.8 x 4.75 x 1, red ribbon, from the user's own photographs. Tappable (14).
- Popcorn ceiling, seven walnut beams every 22 units, two amber globes r 3.3 (0xffa24a) on cords. The globes and cords belong to the room, not the ceiling, and the cords run 400 units up, so with the roof off they do not vanish or end (user).
- Eight additive glow sprites, sizes 16, 16, 18, 18, 16, 12, 14, 26, opacity .40-.55, 0xffb870.

---

## 9. Procedural textures (den-textures.js)

All painted to canvas at load; ship as pre-rendered KTX2/WebP instead [OPPORTUNITY]. Size x tier scale (.5/.75/1), anisotropy 4. "Tile" = world units per repeat.

| Texture | px | tile | Recipe |
|---|---|---|---|
| panelling | 1024 | 48 | planks 7.5-13.5% wide in 4 browns #6A4127 #5C3820 #71472B #633D24, V-groove rgba(18,10,5,.9) + pale edge, pin knots |
| floral paper | 512 | 30 | #5E3A22 ground, 3x3 eight-petal daisies in #C0632C #D3A13B #9C4A26, 9 small cream ones |
| hall paper | 512 | 16 | cream #EAE0C4, 4x4 interlocked rings #6B7A34 and #C99A2E, dots #B5562A |
| fieldstone | 512 | 20 | 7x7 jittered warped Voronoi, 14 greys/buffs/browns, grit, quartz veins on 22%, sunk mortar, lit from upper left [PERF COST: per-pixel JS] |
| beam | 1024 | 16 | paintWood #5C3B22, 500 adze scallops, 3 knots, 12 long cracks |
| shag | 512 | 20 | ~18,700 curved strokes; avocado base #3D4619, rust base #6E2E12 [PERF COST] |
| popcorn | 256 | 12 | #E3D9C4 + 5200 dots |
| corduroy | 256 | 6 | #A4481F, 16 ribs |
| plaid / velvet | 256 / 128 | 7 / 6 | #5A3A22 bands / #5E6B2E noise |
| pillows, drapes | 128 x2, 256x512 | - | brown floral, cream zigzag; #B8752E with rust flowers, 6 folds |
| landscape, abstract | 512x352, 512 | - | sunset lake; quarter-circles in room colours |
| book row | 512x128 | - | 12 spine colours, gold bands, gaps |
| night yard, rain | 256x512 | - | navy sky, hedge, tree, window; 90 streaks, 160 beads |
| sunburst, shade, grille | 512, 128, 128 | - | 24 brass rays; pleats; woven cloth #8C6A42 |
| embers, bark, log end | 512x256, 256x512, 256 | - | ash, coals, cracks; 14 ridges with a charred half; rings |
| glow, contact shadow | 128 | - | radial falloffs |

Owner on the stone: a flat flagstone was tried and rejected; keep this rounded, mottled fieldstone.

---

## 10. Stereo console [ESSENTIAL + VISUAL] (den-room.js:1141-1440)

- Walnut cabinet 46 x 11.8 x 10 at x 18, top at yF+16. Receiver faceplate 17 wide: AM/FM dial (#3B2206/#6E4412, cream figures), red pointer, four knobs, 8-track slot, PROGRAM button, four program lights.
- Turntable under a smoked acrylic lid (0x3a2a20, .32). Platter with a record; tonearm.
- Speakers 8 x 16 x 7.5 each side. As you face it: philodendron trailing on the **left** (by the arc lamp), tenmoku bottle vase on the **right** (user swapped them for balance). On top an amber-glass ashtray and the sleeve "Sunset Drive".
- State: `open` (camera visiting) or a record playing lifts the lid to -1.15 rad; record playing swings the arm in and spins the platter at 33.333 rpm; 8-track playing shows the cartridge in the slot, program light 1 on 0xffb34a (off 0x3a1a0a); any music lights the dial (0x6a5a48 to white). Lid and arm ease `1 - exp(-3 dt)`.
- Tap record parts or 8-track parts: opens the music menu at that source and starts the visit (14.3).
- Metals use low metalness (.25-.35): with no env map on them, full metal renders black. Give them the env map in the rewrite.

Music menu data (standard.js:223-246): title "The stereo", hint "Records and tapes on the console", channel "stereo".

| Source (label, empty text) | Tracks (title, artist, file) |
|---|---|
| "Record player", "No records yet" | "Dangerous Dashing", influentialdistortion257, `1974_console_master` |
| "8-track", "No tapes yet" | "Interesting Plus", Charlie C. & the Fresh Heaven Denizens, `8track_1` |
| | "Late Night Chef the Ultimate Grilling Machine", Weiss Haus Trio, `8track_2` |
| | "The Longest Song", Seven Minutes of Euphoria, `8track_3` |
| | "Permafrost in your Bed", Subtle Silence Serenity, `8track_4` |
| | "Parse", Rudimentary Pennies, `8track_5` |

Each track plays once, then the next in a shuffled order that repeats. Pause keeps its place. Old: a track auto-started 1.2 s after the opening scene at level .4 (user wanted "normal music to hear"); in the rewrite start it after the first gesture, only if music is on.

---

## 11. Coffee table and props [VISUAL] (den-room.js:1642-2034)

- Top TW x 1.1, 40 x 40 ceramic mosaic on cream grout #D8CDB6 in a teak frame #5C3B22; colours by distance from the middle with scatter: #6B6B2E #8A7A2C #C98A2A #C2622A #8E3B1E #5A3420 (the user's pick, number 11 of 11). Plinth 3 in each side, 0x3d2414, **receives no shadows** (the board-tight shadow map cut off across it).
- Props round the board (about 7 units of room each side):

| Prop | Place | Notes |
|---|---|---|
| Game box 9 x 1.3 x 4.5 | far left | lid art `box-art.jpg`; tap = rules |
| Rules leaflet 5.4 x 4 | beside it, turned -.35 | "EL CABEZA", red rule, two text columns, two folds; tap = rules |
| Coffee mug | near right | mustard oatmeal #E4CF72, band of interlocked brown Ys, rust rims (user's photograph), avocado saucer with gold rings, spoon that truly rests on the rim |
| Steam | over the mug | one 1.2 x 2.4 sheet facing the camera, two wisps, max alpha .26 |
| Scotch tumbler | near left | cork coaster, three ice cubes mostly submerged (user) |
| Snack bowl | far right | teak; instanced: 70 peanuts, 16 pretzels, 30 squares, 10 rye chips, none poking through the bowl (user) |

---

## 12. Television (den-tv.js)

[VISUAL] Aurora "SOLID STATE COLOR" console, 36 x 20 x 13 walnut at x -40, screen centre (x+4.5, yF+15), curved glass 17.6 x 13 bulging 1.5, gold brushed control panel on the right as you face the set: VHF dial 2-13, UHF knob, power knob ("VOLUME", "OFF · ON"), pilot lamp (on 0xff3a1c, off 0x3a0d08). Rabbit ears, a framed beach snapshot.

Screen shader inputs to keep: raster (dot, line, full), snow (170 x 128 cells at 24 fps), pattern, scanlines (.8 + .2 sin at 130 lines), vignette, switch-off dot. Drop uLine, uTear, uDive, blast cone.

| Phase | ms |
|---|---|
| raster opens (line, then full height) | 1300 |
| snow | 1200 |
| pattern resolves out of snow | 800 |
| channel change snow blip | 320 |
| switch off: picture collapses | 450 |
| afterglow dot | 1400 |

- Knob angle -.9 off, +.75 on, eased 18/s. Dial turns 1/12 per channel. Halo opacity = light x .16.
- Test pattern: colour bars, circle, crosshair, a caption box reading "SINGULARITY" / "CANAL 99  ·  TEST". Reword the first line, e.g. "EL CABEZA".

**The set as a world picker** [ESSENTIAL, make it always available] (den-fx.js, den-tv.js): with the set on, each turn of the dial blips snow and shows a still of the next world; tapping the picture goes there. Channel numbers start at 02. Copy: "The dial: the channels" / "anywhere else to go back"; then "Channel {n}: {name}" / "the dial: next channel · the picture: go there". Dial glow breathes .55 + .35 sin(.004 now).

---

## 13. Camera

### 13.1 Limits [ESSENTIAL] (standard.js:92-111)

| | |
|---|---|
| view pitch at start of play | 1.0 rad from vertical; 1.08 when innerHeight > 1.25 x innerWidth |
| zoom | 4.5 .. 140 |
| target may roam | 70 units from the board; y -8..30; two-finger pull down lifts the view |
| "The room" view | dollhouse: radius 118, phi .78, roof off |
| room box | x ±91, y pit floor+1.5 .. ceiling-4.2, z ±79 |
| solid | the coffee table box |
| far plane | 900 |

When the wanted camera position is outside the box the camera slides **in along the line of sight** to the wall rather than stopping the zoom (user: "zoom like literally all the way to the ceiling, and not have it act weird"). The roof-off room view is exempt from the ceiling.

### 13.2 Good establishing shot

The user fitted this pose by hand for the opening (den-fx.js:1061): theta 3.1241, phi 1.134, radius 123.5, target (.7, 30, -11.97). Story use is dropped, but it is a good first view on entering the world and the framing of its picker still.

### 13.3 Walls step aside [ESSENTIAL] (den-room.js:1066)

- Hide a wall when the camera passes it: N z < -82, S z > 82, E x > 94, W x < -94; ceiling y > CEIL-3. Hidden groups are also not tappable.
- Sofas hide only when the camera is within 22 units behind their backs **and** the sight line to the board would pass through them. From across the room they stay (hiding them left a hole in the pit; user's video).
- Old switch is instant. [OPPORTUNITY] dither-fade over 150 ms.

---

## 14. Things you can touch [ESSENTIAL] (den-fx.js:2182-2300)

Pick order: rules leaflet/box (unless the board is nearer), lamps, book, stereo, TV. The board, pieces and table block anything behind them. A tap that drags more than the chassis threshold is an orbit, not a tap. On the TV, prefer a knob within 4 units over the whole-set box.

| Object | Mouse hover | Tap |
|---|---|---|
| Leaflet, box | 30 px "?" disc pops .4 to 1 in 220 ms, cubic-bezier(.34,1.56,.64,1) | opens the rules at the quick tab |
| Five lamps: stereo lamp, two credenza lamps, two globes | pointer | toggles "Lights low". **Not** the arc lamp (user's word) |
| Book | pointer | camera visit |
| Record player, 8-track | pointer | music menu + visit |
| TV power / dial / picture / set | pointer | on-off / next world / go there / camera visit |
| Telephone | none | nothing (was story) |

All need equivalents in the dock for keyboard and screen-reader users: rules, lights low, music, worlds.

### 14.1 Camera visits

Each visit has a weight w that eases `w += (goal-w)*(1-exp(-rate dt))`, then smoothstep, and blends from the player's own camera, which it returns to exactly.

| Visit | Rate /s | Framing |
|---|---|---|
| Stereo | 2.4 | target (18, yF+11, RZ-7), eye (18, yF+27, RZ-65); if aspect < .9: eye z -14, y +3, aim y -10. Lid opens when w > .6 |
| TV | 2.2 | fits half-width 22, half-height 15; leaving takes 3400 ms easeInOutCubic |
| Book | 2.0 | straight above the cover, page upright, cover height x 1.18 fills the view |

- During a visit the dock moves aside. Any tap elsewhere or Escape returns; the returning tap is swallowed so it cannot also move a piece.
- Book hint, once w > .6: "Tap anywhere to go back to the game".
- After the TV, square the camera to the nearest side of the board at the play pitch.

---

## 15. "Lights low" focus [ESSENTIAL] (den-fx.js:534-740; standard.js:400-440)

The room sinks into darkness and the board floats. Weight eases 2.4/s, then smoothstep = e. Suspended (eases out, then back) during any camera visit.

| Effect | At full |
|---|---|
| Fog | near to camDist + .8 SLAB_MAX, far +46 beyond that, colour to 0x070403, all x .72 |
| Table and props | colours x (1 - .58) |
| Flames | hidden from e .45 |
| Room and table | sink .975 below the board, drifting +/-.12 as sin(.0011 x ms) |
| Screen veil | rgba(7,4,3,.518); with blur support rgba(7,4,3,.432) + blur 1.4 px, saturate .7 |
| Extra blur on the table only | 1.2 px, cut out round board and pieces |
| Masthead | brightness .32, saturate .6, opacity .55 over .9 s |
| Dock | dims to .32/.22/.45 (.14 fullscreen), .9 on hover |

- Veil clear area: the board's projected bounds (up to height 2.2) + max(10 px, 5%), then a falloff of max(50 px, 30%). Rectangular, not elliptical: an ellipse put the board's corners in the dark (user).
- An invisible box under the slab casts the board's shadow; without it the pieces' shadows fell on the table "as if the board is transparent" (user).
- User tuning, in order: 40% less dark; then "the room a little darker, the blur mostly gone"; "blur the coffee table more. Anything underneath the board. Not the board itself. Don't add any additional shadows".
- [PERF COST] two full-screen `backdrop-filter`s, and an SVG mask string rebuilt on every camera move. [OPPORTUNITY] do veil and blur in one post pass with the board's stencil or depth.

---

## 16. Per-frame work in the den

Fire, ember and glow flicker; rain scroll; clock hands (once a second is enough); lid, arm, platter; steam facing; TV shader; wall and sofa visibility; focus; fire sound position every 100 ms. When nothing visible changes except the fire, the shadow map need not be redrawn.

---

## 17. Audio

### 17.1 Graph [ESSENTIAL] (den-audio.js:60-128)

`master (mute, tau .08)` > compressor (-16 dB, 3:1, attack 5 ms, release 250 ms) > out. Buses, each with the player's own slider:

| Channel (menu words) | Carries |
|---|---|
| room: "The room", "The fire and the clock" | fire, clock |
| stereo: "Music", "The record player and the 8-track" | music (.9), reverb send .12; TV sounds |
| pieces: "Pieces", "The wood on the board" | wood sounds, reverb send .22 |

Slider value is squared to gain. Small-room reverb: 600 ms stereo noise, 6 ms pre-delay, one-pole .45, decay (1-x)^2.4, return .3. The context is made on the first gesture and the fire starts then, also on the setup screen.

Room level = channel x (.85 + .15 x (1 - zoom)) x .35 while music plays (user: the music was lost under the room), following with tau .9. After the game ends the room winds down to .6, tau 1.5.

### 17.2 Fire (den-audio.js:154-248)

- `fire_loop.mp3`, loop .25..70.25 s, gain .2, random start, 2.5 s fade in.
- Position: gain `clamp((70/max(d,12))^1.2, .35, 2.5)`, pan to ±.8, tau .25, updated every 100 ms.
- Synth stand-in while loading: brown noise lp 260 gain .024; brown bp 420 Q.7 > lp 900 gain .02; crackles 2-6 ms bp 900-2600 Hz, level .05-.14, in runs of 1-8 spaced 8-53 ms, every 140-660 ms (30% up to 1740); one run in ten is a pop; a log settles every 22-52 s (lp 240, .12, .65 s).
- User: a steady hiss "made no sense", slow swells read as wind. Fire is *separate crackles with quiet between*.

### 17.3 Clock (den-audio.js:250-295)

- Ticks on the device's real seconds, tick and tock alternating. Tick: .042 x 22 ms (hp 380, bp 1900 Q7) + .028 x 30 ms bp 690. Tock: .05 x 30 ms bp 1350 + .04 x 45 ms bp 520.
- On the hour, once: the Westminster melody without the hour strokes. G#5 830.61, F#5 739.99, E5 659.26, B4 493.88; [E G# F# B] [E F# G# E] [G# E F# B] [B F# G# E]; beat .62 s, phrase 4 beats + .95 s; square .05 + octave triangle .025, attack 4 ms, ring 1.0 s (last 1.6), hp 460, peak 1900 +7 dB, lp 3600, soft clip, gain .2.

### 17.4 Music

Media element > lowpass 13 kHz (record) or 9 kHz (8-track) > level > stereo bus. All shipped tracks already carry their vinyl/tape treatment; no added noise.

### 17.5 Wood on wood [ESSENTIAL] (wood-sfx.js)

Mass = cubes 1..8; `size = contact * cbrt(mass)` (a 1x3 on its end 1.44, on its side 4.33).

- `hit(size, level, bright, board)`: four decaying sines at `1650/sqrt(size)*bright` x 1, 1.58, 2.43, 3.6; gains 1, .55, .3, .15; decays 50, 35, 22, 15 ms x (.8+.15 size); detune ±1.5%; plus a 12 ms click hp 2500 at .6 level.
- Board body, den ("solid"): noise bp `520/sqrt(.6s+.4)` Q1.4 gain 1.1, 35 ms; thud `115/sqrt(.4s+.6)` to 70 Hz, .6, 85 ms. (The store's "folding" board: 230/sqrt to 150 Hz .13 s, thud 90 to 55 .16 s.)

| Event | Sound |
|---|---|
| select | size .8, level .07, bright 1.15, board .2 |
| deselect | .9, .06, board .5 |
| blocked | 1.6/.06/.7, then +110 ms 1.8/.05/.65 |
| roll starts | noise bp 900/sqrt(m) Q1.1, gain .012+.003m, peak at 40% |
| slide, Cabeza move | noise bp 620/sqrt(m) Q.8, lp 1800, .01+.002m, up by 25%, held to 70%. **No knock** |
| landing | level .09+.03 log2(m) |
| capture | size 4, .2, board 1.4, bounces at 90, 200, 280, 340 ms |
| win | 523.25, 783.99, 1046.5 Hz at 0, .18, .36 s; .06, decay 1.1 s, 4th harmonic .012, .2 s |

User: Cabezas "should not have a tap or falling tone, as they are only slid"; "make slid blocks glide quietly too".

### 17.6 TV (den-audio.js:571-626, 983-992)

Knob: bp 2400 .22 35 ms + sine 140 to 60 Hz .18 100 ms. On: 60/120/180 Hz hum from +120 ms, .16/(i+1), 1.1 s; 15.7 kHz whine .006 for 1.2 s. Off: whine falls to 9 kHz; thump lp 500 .08 at +420 ms. Snow hiss: white bp 3800 Q.5, .07 x level (warming 1, snow 1, resolving .5, pattern .1). Station tone 1000 Hz .022 for 1.1 s.

---

## 18. UI skin [VISUAL] (standard.js:297-470)

Fonts: Fraunces (title), Bodoni Moda (booklet headings), Libre Franklin (text), Courier Prime, IBM Plex Sans (receiver), Caprasimo (captions, primary button).

- Panels: cream, 1 px rgba(58,36,21,.35), shadow 0 14px 34px.
- Corner buttons: 30 px circles rgba(243,231,205,.92), chocolate ink, opacity .85; focus "on" is a chocolate fill; the active room view is greyed.
- Primary: Caprasimo 18 px pill, #4A2A14 on #F3E6C4 text, hard shadow 0 4px 0 #B4451F; pressed moves down 2 px.
- Rules overlay looks like a 1970s booklet: #F4E9CF, radius 2 px, printed double rule by inset shadows (8/9/12/13 px), Bodoni Moda uppercase headings .08em, 14 px fade at the bottom of the scroll. The "game" tab is hidden.
- Period toast/card, from the story's cards but worth keeping (den-cards.js): #F3E6C4, 3 px #4A2A14 border, radius 16, shadow 6px 7px 0 #4A2A14, 13 px stripes #6B3A1E #B4451F #E07B22 #E9B23A, tilt 3 degrees, enters .7 s cubic-bezier(.2,1.6,.4,1), width min(66vw, 340px).
- Phones (max 600 px): the "unused points" note sits above the counter, bottom 41 px + 1.8 lh.

---

## 19. World picker [ESSENTIAL] (realities.js)

Order, ids, names and lines. Stills: `assets/den/channels/<id>.jpg`.

| id | Name | Line |
|---|---|---|
| den | The Den, 1975 | Home. The fire, the records, the set. |
| futuris | Futuris | The board in light, at the edge of the Singularity. |
| store | Big Glutts | Everyone's favorite department store, just like the day you found the game. |
| lluvia | Lluvia | A city in the rain, far below. |
| cromo | Cromo | Steel and stone, quiet and exact. |
| plano | Plano | The city drawn in white on blue, its streets alive. |
| luna | Luna | A moon base under the Earth, its corridors laid again every move. |
| noir | Noir | Rain on a 1940s city at night, in black and white. |
| ciudad | The City | Glass towers and cranes, alive at the hour you pick. |
| parrish-orinoco | Tá muid beo | A painted terrace by the sea, in cobalt, cream and gold. |
| parrish-watermark | Go deo na ndeor | The same terrace in wine and umber, the light gone low. |
| lab-swiss | Swiss Design | A rational grid, one red, nothing extra. |
| lab-monolith | Monolith | Great stones on a barren plain, at dusk. |
| lab-destijl | De Stijl | Mondrian's black lines and primary fields. |
| lab-brutalist | Brutalism | Raw concrete: poured, cast, stencilled. |
| lab-newTypography | New Typography | The board set like a Tschichold page. |
| lab-corporateSwiss | Corporate Swiss | A 1960s information system, consoles and all. |
| lab-neoBrutalist | Neo-Brutalism | Flat paint, thick outlines, hard shadows. |
| lab-minimalMono | Minimal Mono | Black, white, and almost nothing else. |
| lab-ultimateFusion | Ultimate Fusion | Swiss, De Stijl and Brutalism in one machine. |

"just like the day you found the game" (store) leans on the story; consider ending the line at "store".

- Title "Other realities". No subtitle (user removed "Every version of the game. Pick one."). Grid auto-fill min 210 px, gap 14, max 980 px, 4:3 pictures.
- Current world marked "You are here"; tapping it or Escape closes (user: no separate Stay button).
- "Continue in" + "{name} ›" for the last world played, saved when a game *begins* (`el-cabeza:last-world`; old ids neon and lab-bauhaus map to futuris and lab-monolith).
- Backdrop radial violet rgba(40,22,70,.72) to rgba(4,2,10,.94); fades in 900 ms, closes in 700 ms.
- Old worlds were separate pages, passing state through sessionStorage [BAGGAGE]. In the rewrite switching world should be able to keep the game in progress.

---

## 20. Setup sheet on entering a world [ESSENTIAL] (reality-gate.js, rules-selections.js)

Summary only; rule semantics belong to the rules spec.

**Gate card**: kicker = the world's name, two buttons, one link.
- "El Cabeza": "The classic game: five pieces each, the standard 10x10 board." Standard selections, no law, no first-turn handicap.
- "Cabeza Nova": "Every piece, rule and board. Set it up, then play."
- Link "Other realities".
- User: "The game name is "El Cabeza" and the new version is "Cabeza Nova". Refer to them both only by these names." In play the title says El Cabeza only when nothing at all differs from standard, otherwise Cabeza Nova (user).
- Shown when a world opens with no game under way, and from "Change rules".

**Den look for the sheet** (LOOKS.den, reality-gate.js:136): backdrop rgba(20,12,6,.58), surface #F3E7CD, ink #2B1D12, muted #6B5843, accent #B4501A with #FFF4E2 text, line rgba(43,29,18,.32) 1.5 px, radius 8, Fraunces 800 / Libre Franklin, board cells #E3CDA2 / #B98A5B. Every world has the same token set, so one component plus tokens suffices.

**Cabeza Nova sheet, top to bottom**
1. Saved presets; Recent (last five, a star keeps one under a name). The row matching the sheet is lit, "✓ Selected". Line: "Set to “{name}”: change anything below, or Play."
2. All rules, one switch: "Every rule under Rules below, on or off at once."
3. Who's playing: Human / Computer plays {side}; "How well it plays".
4. Pieces each side: steppers with 66 x 50 stills (tap = turntable viewer); total; big-army note past 10; fit warning.
5. Rules (below). Shoving and Cantilever pivot unfold sub-settings.
6. Board: quick sizes 8, 10, 12; Width "Across a home row", Length "From one side to the other", each 6..20; Shuffled start; Anywhere in your half; Place pieces manually [Back 3 rows / My half]; Missing squares 1-5 pairs; Singularity squares 1-2 sets, any-exit; Place them.
7. Footer: Reset, Play. Play is greyed but tappable when pieces do not fit and then explains (21.1).
Kept as a draft in `el-cabeza:nova-setup`.

**Rules list, in order** (rules-selections.js:71-100)

| key | Name | Default (Nova) | Links |
|---|---|---|---|
| slide | Orthogonal slide | off | needed by Shoving "Slides only" |
| diagonalSlide | Diagonal slide | off | stands alone |
| shoving | Shoving | off | with "Slides only" set, turns slide on |
| cantileverPivot | Cantilever pivot | off | edge: over / swing / stop |
| threeActions | 3 actions per turn | off | off also turns splitThree off |
| splitMovement | Split movement, 2 pieces | off | excludes splitThree |
| splitThree | Split movement, 3 pieces | off | brings threeActions, excludes splitMovement |
| punto | Punto (komi) | **on** | never in the standard game |
| closedCorners | **Closed corners** | off | |

**The diagonal rule the owner asked for already exists here.** "Closed corners": "A Cabeza can't step diagonally between two pieces that touch at their corners. Off, it can slip between them." Off = allowed, as always. On = a diagonal Cabeza step (also one into a singularity) is illegal when *both* squares beside the step hold a piece, of either side in any mix. A piece counts only where the Cabeza could not stand for it: an Arco's span overhead does not. The board's edge, a missing square or a singularity closes nothing (constants.js closedCorners, rules.js:685 `closedCorner`, mirrored in ai.js and replay codes). The owner's request this time is the same toggle ("a rule implementation that will toggle whether the Cabeza can move diagonally between pieces that meet at the corner"), so it must be present, visible and honoured by human moves, AI, hints, undo and replays in the new version. Consider a plainer name, since the owner may not have recognised this one: e.g. "Cabeza slips between corners", with the switch's sense stated in its note.

Selection details that are easy to miss
- Shoving defaults: Slides only, Only opponents, pieces behind Block (user: "Make the orange highlighted buttons the default, globally."). Turning Orthogonal slide off while Slides only is set moves Shoving to Slides and rolls.
- "All rules" picks splitThree, leaves Singularity squares and Missing squares alone, and "all off" keeps Shoving's sub-settings.
- Missing squares and singularities come in 180-degree pairs; hand-placed spots survive a size change if they still fit, random ones re-roll. Problems and copy: "Singularities can't go in either side's two back rows."; "Singularities need a square between them."; "That would cut the board in two: every square must still be reachable."; "The middle square has no partner. Pick another."
- Picker: set 1 amber #FFB23F, set 2 blue #5CC8FF; the active pair pulses 1.3 s, the other at .45; Random, Cancel, Done; dashed outline = rolled at random; "That square is cut out.", "That square is a singularity.".
- Warnings: "Only a Codo, Hombro, Cruce, Bota, Rayo, Zeta, Zurdo or Diestro can pivot. Order one under Pieces."; "An Opa's shove costs 3 actions, so Opas only shove with 3 actions per turn."; "Slides only needs Orthogonal slide. Check it, or let rolls shove too."
- Pivot guide (pivot-guide.js): turning Cantilever pivot on with no pivoting piece flashes the warning twice (600 ms each), after 1.31 s scrolls to those pieces, then flashes them three times. Not when "All rules" did it. Tap the warning to replay.
- Pieces: Cabeza 1-2; all others 0-40 per side, limited only by fit (user: "drop it, so the only limit is whether the pieces fit, with a short note that big armies weaken the computer"). The eight pivoting pieces stay together at the end of the list (user).

---

## 21. Shared small parts

### 21.1 "Too many pieces" pop-up [ESSENTIAL] (fit-alert.js)

User: "there needs to be a pop-up ... It needs to be brought to the user's attention what the situation is." Opens the moment a change stops the army fitting (not when the sheet opens already unfit) and on pressing Play while unfit; closes by itself once it fits. Contents: warning triangle (nudges twice), "Too many pieces for this board", two big numbers "Board width now" > "Width they need", a sentence ("{n} pieces a side won't fit in two home rows {cols} squares wide." with variants for the back three rows, half a board, marked squares, and no width being enough), "The game can't start until they fit.". Buttons: "Make the board {n} wide", "Take some pieces out", and where it helps "Start them anywhere in my half", "Place them myself in my half". Escape closes only the pop-up. In .16 s fade, .24 s pop.

### 21.2 Presets (presets.js)

`el-cabeza:configurations` (shared by all worlds; same name, any case, replaces) and `el-cabeza:recent-setups` (five, noted as a game begins, deduplicated by effective rules). Names up to 60 characters; a suggested name is composed ("1×3 Block for Flaco", "Shoving, Split movement · 12 × 12", "All rules"), max 40. Subtitle "2 laws · 6 pieces · 10 × 10" or "The classic game". Equality ignores settings of switched-off features and randomly rolled squares. Import old saves if the origin stays the same (the reader also accepts the older sphere format).

### 21.3 Piece viewer (piece-showcase.js) [ESSENTIAL]

Grows from the tapped still in 420 ms cubic-bezier(.2,.8,.2,1) to min(82vw, 56vh, 460 px); FOV 28; spins .35 rad/s; drag .012 rad/px, pitch ±1.2, inertia decays 2.2/s, pitch settles .8/s; backdrop blur 9 px; "Drag to turn · tap outside to close"; Escape closes. Stills: 132 x 100, FOV 26, azimuth .72, elevation .48, ambient .65, key 1.15 from (3,4,3), fill .3. Old: separate WebGL contexts for stills and viewer [PERF COST].

---

## 22. Device tiers and governor (tienda-quality.js, chassis/device-fit.js)

| | low | mid | high |
|---|---|---|---|
| pixel ratio floor..cap | .85..1.25 | 1..1.75 | 1..2 |
| shadow map | 1024 | 2048 | 4096 |
| board texture | 1024 | 2048 | 2048 |
| other textures x | .5 | .75 | 1 |
| clearcoat, metals, extra lights | no | yes | yes |

Detection: low if max texture < 4096, memory <= 2 GB, a known weak or software GPU, or touch with <= 4 cores or <= 3 GB; mid if touch or short side < 700; else high. `?quality=` overrides.

Governor [ESSENTIAL idea]: judge once a second over up to 120 frames; ignore frames over 250 ms unless five in a row; wait 1 s after each change. When the median is under 42 fps, or 25% of frames take a second refresh: **first hold an even 30 fps**, then halve the shadow map (to 512), then lower the pixel ratio by .2. If only frames that redraw shadows are slow, halve the shadow map first. Recover in reverse after 8 s of room (15 s after a relief), pixel ratio +.15; a step up undone within 12 s is not retried this visit. Remembered per tier and world in `el-cabeza:fit2`. User (about a jerky pan on a tablet): "increase the smoothness of the animation, yet ensuring that we get the maximum resolution".

---

## 23. Assets worth reusing

| Path | Bytes | Use |
|---|---|---|
| assets/den/1974_console_master.mp3 / .opus | 2,760,425 / 1,999,685 | record |
| assets/den/8track_1..5.mp3 / .opus | 1.8-1.95 M / 1.4-1.54 M each | tapes |
| assets/den/fire_loop.mp3 / .opus | 705,885 / 529,568 | fire (use the .opus; loop points as in 17.2) |
| assets/den/book-cover / book-fore / book-tail .jpg | 82,757 / 11,352 / 10,688 | the book |
| assets/den/channels/*.jpg (20) | 9-54 K each | picker and TV stills. Re-shoot from the new renderer |
| assets/tienda/box-art.jpg | 63,429 | game box lid |
| assets/fonts/fraunces-soft*.woff2, comic-neue-bold, bangers | - | faces (OFL) |

Stream music, never bundle it. Story-only: phone_ring, call-voice, car-*, commercial-*, crawl-drone, spot.*, spot-sound, trip/*, tv-glitch, void-music, assets/hall/*. The 30 s commercial (`spot.mp4`/`.webm` + `spot-sound.mp3`) is the user's own film; it could survive as a plain, non-plot TV channel [OPPORTUNITY, ask].

---

## 24. Rendering cost of the den (old)

| Item | Cost |
|---|---|
| Static room | a few dozen draw calls after merging; vertex count driven by the light-bake subdivision |
| Coffee table | about 30 unmerged lit meshes + 4 instanced [PERF COST] |
| Console, TV | merged per material, about a dozen draws each |
| Pieces | 2 draws each (body + hull), doubled in the shadow pass; the wood shader does 5 value-noise calls per pixel |
| Transparent layers | 8 glow sprites, 4 flames, rain, embers, clock, steam, lid, ashtray, 4 glass parts, TV halo: heavy overdraw looking north or south |
| Lights | 3 directional, 1-2 point, ambient, hemisphere on every lit pixel |
| Shadow map | up to 4096, redrawn whenever anything moves or the board turns |
| Load | about 30 canvases; fieldstone and shag dominate; vertex bake over 9 lamps; all rebuilt on **every board size change** |
| DOM | two backdrop blurs + SVG masks in focus |
| Contexts | throwaway WebGL contexts for GPU probe, 2 swatches, stills, viewer |

Targets for the rewrite: one renderer; the room as 1-3 lightmapped meshes; props merged; pieces instanced by shape with orientation in the instance; size change moves only pit, sofas and table; shadow camera fitted to board and pieces, redrawn only on movement.

---

## 25. Drop list (one line each)

| File or part | What it was |
|---|---|
| den-fx.js: lure, portal, haunt, blast, tugs, dive, wake, order paper, home card, settle-in | the pull into the TV and the return; captions such as "Huh? What's going on?", "Phew… I'm home." |
| den-tug.js | papers and sleeve flying at the set |
| den-ad-audio.js, den-commercial.js | the commercial synced to its sound |
| den-call.js | phone call from Big Glutts |
| den-trip.js | drive to the store |
| den-hall.js | hall flare after 4 moves, Investigate, walk, rift |
| den-ending.js | void, figure, revelation, crawl; second renderer with CPU-skinned body |
| den-audio.js: tvHaunt, setTvPull, musicGlitch, hallPull, phone*, holdForPhone, duckForCall, playOrderFilled, awayFromDen, ringOut, tvCommercial | story sound |
| den-room.js: orderForm, handset motion, cord rebuild, keepHall | story props |
| `?scene=` previews, about 40 `window.__DEN_*__` hooks, event-swallowing layers, no-op Futuris audio methods | [BAGGAGE] |

---

## 26. Bugs, traps and opportunities

1. [BUG] Rain picture scroll is per frame, not per second (8.6).
2. [BUG] Two sets of singularities look identical on the wooden board (7).
3. [BUG] Changing board size rebuilds the entire room, textures included.
4. [TRAP] Outline hull flush with the board z-fights; keep the .003 lift (6).
5. [TRAP] Table plinth must not receive shadows if the shadow map is board-tight (11).
6. [TRAP] Hidden walls must also be untappable (13.3).
7. [TRAP] The tap that ends a camera visit must not reach the board (14.1).
8. [TRAP] Panel, dial and test-pattern lettering must be redrawn, or baked, after the web fonts load.
9. [TRAP] Rolls sound, slides and Cabeza moves do not knock (17.5).
10. [OPPORTUNITY] Real lightmaps with occlusion; a flickering fire light on the pit; real cut-out squares; screen-space reflections of the lamps in the lacquer.
11. [OPPORTUNITY] Let the TV and the picker share one list and one set of live or freshly shot stills.
12. [OPPORTUNITY] Clock, hourly melody and night window could follow the player's local time (day outside in the daytime), as a setting; the evening look stays the default.
