# 12. Worlds: Cromo, Lluvia, Luna

Sources read in full: `themes/cromo{,-fx,-audio,-sounds}.js`, `themes/lluvia{,-fx,-audio,-bus,-overlay,-city}.js`, `themes/luna{,-fx,-audio,-corridors,-ground,-models,-rover,-sky}.js`. Shared facts come from targeted greps of the chassis (camera, lights), `side-names.js`, `points-glow.js`, `corner-menu.js`, `reality-gate.js`, `tienda-quality.js` and `docs/memory`. Bugs are from reading the code, not from running the game. Object, triangle and canvas counts marked (measured) come from building the scene graphs in memory, without a GPU. They are object counts before frustum culling, not GPU timings.

Tags: [ESSENTIAL] [VISUAL] [NARRATIVE - drop] [BAGGAGE - drop] [BUG] [PERF COST] [OPPORTUNITY].

---

## 0. Shared by the three worlds

### 0.1 Units and scene constants [ESSENTIAL]

| Thing | Value |
|---|---|
| Square / margin / slab thickness | 1.056 / 0.42 / 0.375 |
| 10x10 board | grid 10.56, slab 11.4, `OFF` (half grid) 5.28 |
| Piece scale / Cabeza scale / disc | 0.87 / 0.84 / diameter 1.0304, height 0.246 (drawn 0.8655 x 0.2066) |
| Roll and slide | 500 ms |
| Board top | y = 0; the board group turns about Y, the camera does not circle it |
| Boards | 6..20 per side, not necessarily square |

Chassis lights (positions; each world gives colour and intensity): key (9,13,5), fill (-7,5,10), back (-5,4,-11), hemisphere, ambient. One shadow map (key), PCFSoft, half-extent `max(9.5, slabMax*sqrt2/2 + 1.5)`, near 1, far 40, normalBias 0.004, radius 1.6, size by tier 1024/2048/4096, redrawn only when a caster changes (chassis/ElCabeza3D.jsx:6585-6840, 7160-7180). ACES filmic, exposure 1.15, canvas transparent over a CSS gradient. DPR cap by tier 1.25/1.75/2.

### 0.2 Porting colour and light to current three.js [ESSENTIAL]

Every value below was tuned on r128. Copying the numbers into a modern version changes the look:

- r128 has no colour management: hex values are used raw as linear numbers. Cromo and Lluvia also OUTPUT linear (no sRGB encode), so their hex values go through lighting and ACES and straight to the screen. Luna switches output to sRGB, exposure 1.05, and tags its colour textures sRGB, while its plain hex colours are still taken raw (so they show paler than the hex).
- Safest first step: `ColorManagement.enabled = false`, with output linear for Cromo/Lluvia and sRGB for Luna, match reference shots, then retune by eye.
- r128 legacy lighting: multiply directional/hemisphere/ambient intensities by PI for r155+.
- Envs are equirect canvases (converted to PMREM automatically). Set per material, not on the scene, because the 3D piece preview uses a second renderer.
- Custom shaders below write display-referred colours directly (not tone mapped in r128).

### 0.3 Shared behaviours

- **Landing detector** (cromo-fx.js:178-205, lluvia-fx.js:99-124): each frame compare each piece mesh's x,z (2 decimals) with last time; changed and then still for 4 frames = landed, spawn the ring once. First sight of a piece never rings; more than 2 changed in one frame = new board/undo, no rings. [BUG] counted in frames, so 33 ms at 120 Hz and 130 ms at 30 Hz. [OPPORTUNITY] Drive it from the engine's "move settled" event instead.
- **Board texture must be redrawn when the board changes size** (Cromo, Lluvia: `boardTextureFollowsSize = true`). User, of a 12x12: "additional lines onto the surface of the board, some like white lines ... they're offset from the actual grid ... It's as if you combined the two boards somehow" (cromo.js:180-187).
- **Silhouette shell** (Cromo, Lluvia): a slightly larger back-face-only copy, unlit; its floor is lifted 0.003 so its bottom does not fight the board at low angles (crawling dashes). Total at-rest lift = outline thickness + 0.003, removed before a roll. The shell casts shadow.
- **Audio contract**: created lazily on first gesture; `beginGameFadeIn` (ambience ramps 0 to 1 in 3 s, Cromo/Luna); game end: power-off cue + master fade to 0 in 3 s; undo of an ending: back to full in 0.6 s; new setup screen: effects back at once, ambience silent until Begin. Mute glides with 0.08 s time constant, volume 0.05 s. `zoom` is 0 (far) to 1 (close).
- `setTension` exists in all three but is never called for them (only Futuris exports `computeTension`, ElCabeza3D.jsx:8580). [BAGGAGE - drop] or [OPPORTUNITY].
- All the singularity/flicker/arc no-op audio methods. [BAGGAGE - drop]
- [BUG] Mute then unmute after a game has ended sets master back to full while winding down, so the still-running ambience returns under the result screen (all three `setMuted`). Unmute should respect the wind-down.

### 0.4 Names, colours, skin

| | Cromo | Lluvia | Luna |
|---|---|---|---|
| Menu line (realities.js:37-43) | "Steel and stone, quiet and exact." | "A city in the rain, far below." | "A moon base under the Earth, its corridors laid again every move." |
| Dark side | Steel, swatch #49433B, hint "dark" | Mưa (rain), #0B3B47, "teal" | Mare, #2C3038, "dark" |
| Light side | Chrome, #F2F3F5, "bright" | Nắng (sun), #FFD0EF, "pink" | Terra, #ECEEF0, "light" |
| Action dots dark / light | #b7ad9c / #f4f8ff | #4fb0d6 / #d65cc9 | #7c828c / #eceef0 |
| World light dark / light (corner piece's call after a game) | none | #3fe6ff / #ff4fa3 | #f2c14e / #ff8d3a |
| Title font, masthead scale | Michroma, 0.82 | Saira Extra Condensed 800, 1.2 | Jost 600 uppercase, 1 |
| Body font | Barlow | Saira Condensed | IBM Plex Mono (small print) / IBM Plex Sans |

UI palettes:

| Token | Cromo | Lluvia | Luna |
|---|---|---|---|
| panel surface / alt | #121315 / #17181B | #0C0A10 / #110D17 | #11151C / #171C25 |
| ink | #E6E8EC | #E9E4F2 | #E8ECF2 |
| muted ink | #8D9199 | #8D86A0 | #9AA6B6 |
| line soft / faint | rgba(164,168,176,.26/.10) | rgba(185,178,200,.24/.10) | rgba(232,236,242,.30/.12) |
| page / deep | #0B0B0C / #050505 | #05040A / #020104 | #05070B / #020305 |
| accent dark side | #B7AD9C | #23E6FF | #E0B030 |
| accent light side | #FFFFFF | #FF3DBB | #FF7A1A |
| danger | #D8583F | #FFB347 | #FF5A3A |
| ink on accent | #0D0E10 | #140A1C | #0B0D12 |
| modal backdrop | rgba(5,5,6,.62) | rgba(3,2,6,.62) | rgba(2,4,8,.62) |
| modal surface | rgba(20,21,24,.97) | rgba(14,9,4,.95) | rgba(14,18,26,.96) |
| canvas gradient | #2C2E33 to #0B0B0C | #1a1030 to #05040a (only while the city loads) | #05070B to #000000 |
| pivot arrow dark / light | #d9cfbf / #ffffff | #23e6ff / #ff3dbb | #e0b030 / #ff7a1a |

Lights (colour, intensity):

| | Cromo | Lluvia | Luna |
|---|---|---|---|
| ambient | #ffffff .06 | #6b5fa8 .12 | 0 |
| hemi sky/ground | #e9eef5 / #1a1a1a .32 | #6b5fa8 / #050409 .42 | #2a3240 / #0a0a0a .36 |
| key | #ffffff 1.35 | #b9c4ff .62 | #fff4e6 2.3 (the sun; its position is overridden, 3.2) |
| fill | #eef2f8 .32 | #ff5ac8 .34 | #9ab8ff .25 (from the Earth) |
| back | #ffffff .42 | #23e6ff .40 | 0 |

Dock words [VISUAL] (flavour; keep as optional labels):

| Role | Cromo | Lluvia | Luna |
|---|---|---|---|
| views | Stance, Plan, Hall | Street, Rooftop, City | Ground, Orbit, Base |
| end game | Lay down | Walk away | End mission |
| new game | Set the stones | Another round | New mission |
| move log | Engraved record | Case file | Mission log |
| replay | Watch a sitting | Watch a case | Watch a mission |
| plain rules | Bare rules | Strip the rules | Flight rules |
| next game | Next sitting | Next rival | Next mission |

Only the first two views exist here: none of the three has a "Room view".

---

## 1. CROMO

### 1.1 Art direction

1. The board is the lit top of one enormous black monolith that runs down and fades into darkness, "so the board reads as the top of something enormous rather than a plate on a table".
2. The stone is shungite: near black, glassy, softly cloudy, tiny silver flecks.
3. The grid is engraved: a dark groove with a thin lit lower lip, plus crisp pale lines.
4. Pieces are machined steel: mirror chrome (light) against warm dark gunmetal (dark).
5. All richness comes from reflection: a painted photo studio with softboxes.
6. Palette: black, charcoal, silver, a trace of warm grey. No saturated colour anywhere.
7. Light is a studio: strong white key, very low ambient.
8. Motion is sparse: a band of light rakes the surface every 9-16 s, a thin ring spreads from each landing.
9. Sound is real, short, damped steel over near silence.
10. UI is an engraved steel plate with screws, extended lettering, 3-4 px corners.

### 1.2 Owner's decisions [ESSENTIAL]

- One stone, not a choice: "it's not even a choice. It's just that's what the surface is for this reality". It is SHUNGITE after several reversals: "The one on the right, circled in red, is the board that I want". Standing note: "Show the two side by side, named, before changing it again" (cromo.js:3-15). Drop all Tungsten code and the old storage key.
- Dark pieces a step darker to tell from Chrome: "Go with 2" gives #564f45 (cromo.js:70-72).
- Dark side's action dots must match the pieces, not blue (points-glow.js:34-37).
- "It should just fade in. I mean, it's all one piece" (monolith seam/black band, cromo-fx.js:108-121).

### 1.3 Studio environment, 1024x512 equirect canvas (cromo.js:119-159)

Vertical gradient stops: 0 #6a6c72, .36 #3a3c41, .5 #24252a, .58 #16171a, .8 #1d1e22, 1 #0a0a0b. Then white softboxes `[azimuth, elevation, width, height (deg), level]`; each a vertical gradient alpha .55L, L at the middle, .55L; wrap at the seam:

`[0,84,360,12,.85] [0,62,150,16,1] [-90,22,9,46,.95] [95,18,34,30,.8] [180,8,80,5,.9] [32,12,6,26,1] [-150,30,18,10,.55] [-40,4,4,30,.75] [140,6,5,34,.7] [-120,2,3,22,.6] [70,0,3,20,.55] [90,-22,70,5,.5] [-90,-30,60,4,.42] [0,-26,50,4,.45] [180,-24,90,5,.5] [45,-48,120,10,.18] [-135,-50,110,10,.16]`

### 1.4 Board (cromo.js:101-309)

| Part | Spec |
|---|---|
| Canvases | colour + roughness, 2048 on the longer side |
| Base | rgb(28,29,32) x k; k = .82 + .4s; s = .55 n(5u) + .30 n(17u) + .15 n(60u), value noise seed 29, computed at 256x256 then scaled up |
| Roughness | .14 + .20(1 - s) |
| Flecks | 1400, rgba(215,220,230, .08..0.23), 1 px (85%) or 2 px |
| Goal rows | first and last row washed rgba(210,215,225,.045) |
| Groove | rgba(0,0,0,.9), 6 px; lit lip rgba(205,210,220,.42), 1.4 px offset +3.6 px in x and y; roughness groove rgb 215, 7 px (matte) |
| Top material | physical, metalness .35, roughness 1 x map, clearcoat .85, clearcoat roughness .08, env 1.2, polygon offset units 3 |
| Sides and monolith | #19191c, metalness .4, roughness .2, clearcoat .8 / .12, env 1.2 |
| Line grid | #c9cdd5 at .2, y .05; border #d5d9e0 at .42, y .06 |

Monolith (cromo-fx.js:104-152): box, width/depth = slab minus .003 each side, height H = max(slab X, Z), 18 vertical segments, top tucked .06 into the slab. Vertex shade `k = 1 - .9 * depth^1.25`, depth 0 top to 1 bottom, CLAMPED to 0..1 (an unclamped -epsilon gave NaN: the black band on 14x15). The slab's edge outline is hidden. [OPPORTUNITY] Slab + monolith can be one box, avoiding the seam entirely.

### 1.5 Pieces and marks (cromo.js:311-373)

| | Light (Chrome) | Dark (Steel) |
|---|---|---|
| colour | #f2f3f5 | #564f45 |
| metalness / roughness | 1 / .07 | 1 / .24 |
| clearcoat / its roughness | 0 | .5 / .18 |
| env intensity | 1.3 | 1.5 |

Edge radius .07. Shell #07080a, thickness .011: it "keeps two chrome pieces side by side from melting into one mirror".

Legal move: a flat hollow frame, #f2f4f7, max opacity .85, y .03, half size 90% of the footprint, line .028. Crush: outer line .05 plus a second frame at 62%, line .028. Static, fades only. (Note: a crush differs only by weight, not hue. [OPPORTUNITY] add the danger colour.)

### 1.6 Motion (cromo-fx.js)

Additive light must not touch canvas alpha: blend colour ONE/ONE, alpha ZERO/ONE. Plain additive "punched an opaque black square into the background" where a ring overhung the edge (57-68) [ESSENTIAL if the canvas is transparent].

- **Sweep**, top plane y .002: `d = dot(uv*2-1, dir) - pos; band = .65 exp(-d²/w) + .35 exp(-d²/(.06w)); grain = .82 + .18 sin(820u + 3 sin(37v))`, colour (1,.99,.97), w .06; pos -1.6 to 1.6 linear; strength peak x sin(PI u); random direction each time.
- Four side planes over the full height, .1% proud: dir (.25,-.97), w .045, start at 15% of the time, pos -1.4 to 1.4, strength .7 x peak x sin.

| Trigger | Peak | Duration | Next idle sweep |
|---|---|---|---|
| mounted | - | - | +4 s |
| idle | .075 | 2600-3500 ms | +9..16 s |
| Begin | .16 | 3200 ms | +9 s |
| game end | .20 | 4200 ms | idle sweeps stop |
| new setup | - | - | +3 s |

- **Landing ring**, plane half size `size*1.1 + .9` (size = half the larger footprint side), life 1100 + 250*size ms, radius .08 to .96 with ease-out cubic, width .035 + .05R, faint filled centre .25, strength .24(1-u)min(1,8u), white, y .003.

[PERF COST] Small: about 11 world objects (slab, monolith, 2 line sets, 5 sweep planes) + 2 per piece + 1 per ring; 2 board canvases of 2048² (32 MB before mips, about 43 with), env 2 MB, no extra lights. The 5 sweep planes are drawn even at strength 0: set `visible = false`. The full-screen fragment cost is clearcoat physical on the board.

### 1.7 Audio (cromo-audio.js, cromo-sounds.js)

**Recorded pieces, synthesized everything else.** User: "the sounds we currently have just sound too artificial ... They sound too, I don't know, 8-bit"; "I like the new sounds, but I want them to be more abbreviated"; "as far as the not allowed move sound, that's fine"; earlier: "too much like bells or chimes... metallic, but not so much reverb".

Reusable assets [ESSENTIAL] (CC0; keep the credit line, cromo.js:426):

| File | Size | Content |
|---|---|---|
| assets/cromo/cromo-hits.mp3 / .opus | 225 / 126 KB | 14.04 s mono 48 kHz, one hit per second: 0-4 clunk, 5-9 tick, 10-12 heavy, 13 big |
| assets/cromo/cromo-slides.mp3 / .opus | 107 / 71 KB | 7.63 s mono: glide loop .35-3.65 s; grind loop 4.35-7.25 s |

Attack = first sample over 2% of the slot's peak, minus 2 ms; end = last sample over .5%, plus 20 ms. Silent until decoded; never a synth stand-in.

Weights: m = cubes clamped 1..8, c = contact squares clamped 1..m, size = c * cbrt(m).
`rate = 1.08 / size^.22` · `level = .85 + .15*log2(m)/3` · `heavy = clamp((m-2)/5)` · `damp tau = .026 + .052*min(1, log2(size)/3)` · hold 30 ms, then exponential, stop at hold + 5.8 tau.

| Cue | Recipe |
|---|---|
| pick up | tick, rate 1.04 ±4%, gain .37, room .05 |
| put back | tick, rate .84 ±4%, gain .21 |
| roll start | SILENT (the landing is its sound) |
| landing | clunk (rate ±3%) .54*level; tick at 1.15 rate, .216*level, highpass 900; if heavy, heavy hit at .9 rate, .16*heavy*level, lowpass 2800; all damped |
| slide (Cabeza or any slid block) | first 60% of the glide (min .15 s); rate 1.1/cbrt(m); gain .11 + .04(m-1)/7; glide and grind crossfaded at equal power by h = clamp((m-1.5)/4), grind x1.3; swells 25% in, 30% out; NO landing after it |
| crush | big, rate .8, .31, tau .11; clunk, rate .6, .52, tau .08; ticks at .06/.12/.19 s (+0-20 ms), rate 1.25-.12i ±5%, gain .13/(1+.7i) |
| not allowed | synth "clack" 170 Hz .05, then 150 Hz .04 at +90 ms |
| win | plate 220, 329.6, 440, 659.3 Hz every .19 s, level .04, sustain 1.6, room .3 |
| power on | saw 55 Hz, lowpass 120 to 1800 in .9 s, to .018; plate 440 at .95 s, .035 |
| power off | plate 330, .03; saw 55, lowpass 1600 to 110 over .1-1.1 s, .016 |
| dock open / close | bandpassed noise 520 to 1500 in .24 s .014 / 1400 to 480 in .22 s .012 (Q 1.1) |
| rules open / close / tab | plate 1318.5 .022 / 987.8 .018 / 2637 ±1% .014 (sustain .7/.6/.45) |
| About | held sines 146.8, 220, 293.7 Hz, .008 each, 1.2 s in; out tau .35 |

Synth strike: sum of sines, attack 1.5 ms, exponential to 5e-5 at 4x decay.
Plate: ratios 1,1.47,2.09,2.56,3.39,4.18,5.43; decays .2,.13,.1,.075,.055,.042,.032; amps 1,.75,.62,.48,.36,.26,.18; + scrape (noise bandpass 3.3f Q7, .06 s) + 12 ms click (bandpass 5.5f Q1.4).
Clack: ratios 1,2.31,3.87,6.12; decays .22,.1,.065,.04; amps 1,.5,.32,.18; no scrape.

Graph: sfx .7 ("30% down, user"); compressor -14 dB, 3:1, 4 ms / .2 s; room: .6 s dark noise IR `(1-t)^4.5`, wet .12.
Ambience: noise lowpass 170 Hz .02; sines 55 + 55.35 + 110.2(.35) through lowpass 240 at .012; every 22-48 s one far bowl (110, 123.5, 146.8 or 164.8 Hz, .02, sustain 3, send 1.2); bed gain .8 + .3*zoom.

[BUG] Ambience reverb sends go straight to the room bus, past the intro fade, so after a finished game the bowl can ring faintly on the setup screen (cromo-audio.js:148-151, 338). Give ambience its own send behind its fade.

### 1.8 UI skin (corner-menu.js:403-436, reality-gate.js:157, cromo.js:394-407)

- Title: gradient text #ffffff, #d7dae0 44%, #8e939c 54%, #eceef2; spacing .06em. Same gradient fills the big button (ink #0D0E10, Michroma, .22em, 1 px #8e939c, inner top highlight, shadow 0 6 18 rgba(0,0,0,.45)). Caption: Barlow 11 px uppercase .24em #B7AD9C.
- Corner plate: brushed vertical hairlines (white 3.5%, 1 px of 3) over #4C4E54 to #2A2C30, radius 3, 1 px rgba(233,234,236,.28); a 9 px slotted screw each side of the tab, four on the card. Tab "Parameters" + rule summary; card "GAME PARAMETERS", sections "LAWS", "PIECES · EACH SIDE", "BOARD"; none: "Standard rules"; foot "not standard" in the same light ring as a changed count (user: "outline it ... like the green circled zero is") and "RULES ›".
- Setup modal: radius 3, accent #D4D8DE, shadow 0 24 60 rgba(0,0,0,.6), checker cells #3A3C41 / #25262A.
- On a narrow phone the title shrinks to fit beside the plate; it does not drop beneath it (user: "Push it back up, but just make it smaller").

Camera: default (no pan extension, max tilt 1.25 rad).

---

## 2. LLUVIA

### 2.1 Art direction

1. Tech-noir: a wet black asphalt slab floating over a living neon city at night, in the rain.
2. The city is the picture: tower canyons with thousands of small warm windows, a giant ziggurat with searchlights, flare stacks, animated billboards.
3. Signs in kanji, katakana, Spanish/English and Vietnamese set as chữ tròn (each syllable bowed into a lit disc).
4. Everything is mirrored in the wet street.
5. Sky and shadows are violet black; low haze is sodium orange-brown.
6. Three neons: pink #FF3DBB, cyan #23E6FF, amber #FFB347; sodium yellow #FFF27A means "you may move here".
7. Pieces are translucent neon glass, teal and magenta, outlined in pale tube light.
8. Rain streaks, ripples opening on the board, lightning in step with thunder.
9. Sound: a Vangelis-like pad score, recorded rain, a far đàn bầu.
10. UI: neon tube titles; amber terminal panels (VT323).

### 2.2 Board (lluvia.js:126-232)

Canvases 2048 on the longer side, computed at 384². Value noise seed 61. Puddle mask `clamp((fbm4(3.2u+4, 3.2v+1) - .5) * 9)`.

| Part | Spec |
|---|---|
| Colour | v = 30 + 22 n(240u) + 16(fbm3(8u) - .5); x(1 - .55 wet); blue = 1.05v + 3 |
| Roughness | .66 - .60 wet: puddles mirror the signs |
| Goal rows | rgba(255,242,122,.035) |
| Painted grid | rgba(210,218,235,.45), 3 px |
| Frozen ripples | 90 tries, in puddles only: ellipse 4-20 px, rgba(200,215,255,.3), 1.5 px |
| Top | physical, metalness .05, clearcoat .7/.15, env 1.5 |
| Sides | #0b0b0e, roughness .25, clearcoat 1/.1, env 1.2 |
| Line grid | #d2daeb .26, y .05; border #ff5ac8 .75, y .06; slab edge and top ring #ff5ac8 |

Env (nightEnv, 1024x512): gradient #1a1030, .47 #150d22, .53 #0a0812, #020203; 900 tiny lights at 40-52% height; panels [colour, az, el, w, h, alpha]: #ff2fb4 -70 15 30 22 1; #23e6ff 60 18 26 26 1; #ffb347 170 10 40 8 .9; #fff 0 70 30 8 .4; #ff2fb4 120 30 8 30 .8; #23e6ff -140 22 12 18 .7.

### 2.3 Pieces and marks (lluvia.js:234-297)

Dark #0fb4d6, light #d92a9e; same colour emissive at .14; roughness .06, metalness .1, clearcoat 1/.04, transparent opacity .82, env 1.8. Shell #7ff2ff / #ff7fd6, thickness .014. Edge radius .08.

Moves: the Cromo frame geometry, additive; ordinary #fff27a line .032; crush #ffb347 line .055 + inner 62% frame. Breathing `.85 + .15 sin(ms/380)`.

[PERF COST] Clearcoat + transparency per piece. [OPPORTUNITY] Opaque with emissive rim reads almost the same and avoids sort errors between overlapping glass pieces.

### 2.4 Scene life on the board (lluvia-fx.js)

- **Rain**: 520 line streaks #b8c6ff .26, in a square of half-size `.9*max(slab) + 3`, start y 10-13 (0-12 at first), length .25-.60, fall 11-17/s, drift x -.08 of the fall; recycled once the top end is under -1.5. CPU-updated each frame; attached to the turning board.
- **Drops**: every 150-410 ms (700-960 after the game), anywhere on 94% of the slab, plane half size .28-.46, 650 ms, peak .2, #c8d4ff.
- **Splash** on landing: half size `1.2*size + 1.1`, 900 ms, peak .34; dark #8ff4ff, light #ffb0e4. Ring radius .06 to .92 ease-out cubic, width .05 + .06R, strength peak(1-u)min(1,10u).
- **Lightning**: on a "thunder" event (delay s, level), flash at delay - 120 ms (light before sound), strength `min(1, .45 + 3*level)`; second flash 170-290 ms later at 70%. Each 220 ms, 15% attack, linear decay. Drives a CSS overlay `radial-gradient(ellipse at 50% 10%, rgba(210,220,255,.55), rgba(160,170,255,.12) 60%, transparent)` and hemisphere light x(1 + 2.5 lit).
- [ESSENTIAL] Respect reduced motion for flashes: the old code does not.
- [BUG] Rings use plain additive blending with alpha 1: the exact defect Cromo fixed (section 1.6). A splash overhanging the edge writes opaque alpha over the city. Avoid by rendering one opaque scene or keeping alpha.

### 2.5 The city (lluvia-city.js)

**Current architecture [PERF COST, the worst of the three worlds]:** a second full-screen WebGL canvas and renderer under the transparent board canvas; CSS filter `brightness(.62) saturate(1.05)`; a CSS vignette `radial-gradient(ellipse 75% 70% at 50% 45%, transparent 40%, rgba(5,4,10,.7))`; and a flash layer. Backdrop runs DPR .85 at 30 fps, or .6 at 24 fps when the device has 4 cores or fewer. While the rules overlay is open a THIRD renderer runs its own copy at up to DPR 2 (the backdrop pauses).

[OPPORTUNITY] One renderer: draw the city to a low-resolution target at 20-30 fps, composite behind the board, apply darkening/vignette in that shader. Best replacement for the mirror: a reflected render at quarter size, or stretched sign quads only.

#### Measured graph
469 objects: 2 instanced tower meshes (2418 boxes each), 235 sprites, 228 meshes, 3 point clouds, rain; 438 are transparent; about 60 k triangles; 73 canvases, 19 MB. No lights, no shadows. Of these: 107 beacons, 10 animated screens (uploaded about 7.5 times/s while in view), 93 mirrored meshes.
[OPPORTUNITY] Instance/batch: one atlas for all signs, one instanced glow quad, one instanced beacon. 469 becomes under 20.

#### Layout (metres-like units, seed 1977) [VISUAL]
- Grid cell 30, x -480..480, z -720..420; skip the avenue |x|<20 && z>-40, the plaza (radius 44 round (0,-20)), and the ziggurat ground (radius 170 round (-60,-620)). 1-3 towers a cell, 7-18 wide, height `12 + r^1.6 * (30 + 170 exp(-dist/380))`, 5% get +160 max.
- 7 megatowers 180-288 high piercing the clouds: (-120,-260) (90,-330) (-40,-420) (160,-150) (-210,-120) (230,-420) (20,-240).
- Avenue walls: 16 per side, x ±26-30, z from 16 every 20, height 14-74.
- Ziggurat at (-60,-620): 7 tiers, side 260-34i, top 26+30i; warm crown glow #ffc68a 90x40; 4 searchlight cones (length 320, #cfe0ff .35) swinging `z = .55 sin(.21t+ph)`, `x = .4 cos(.17t+ph)`.
- 11 flare stacks (x 120-380, z -40-260, 40-90 high), bursts every 3-9 s.
- Traffic: 700 points in 10 lanes (y 40-128, speed 18-32), warm one way, red the other. 16 spinners on ellipses (every 4th a police car flashing #3a6dff/#ff2a2a). 120 pedestrians as lit umbrella handles + faint canopies on the pavements (bobbing). 22 steam sprites.
- Cloud deck y 146-158 (3 layers, 3600 wide), smog y 62 (2 layers); 26 glows under the deck; sky sphere 2600, soft moon at (-700,900,-1600), 900 stars.
- Beacons on 70% of towers above 110: on when `sin(2.2t+ph) > .6`.

#### Tower shader (52-93)
Base (.028,.03,.038); warm foot `(.16,.07,.035) exp(-y/14)`. Windows from world position: cells 1.1 x 1.6, lit area x .22-.78, y .30-.72; lit chance per tower .06-.22 (avenue .16, megatowers .2, ziggurat .4), some towers with lit bands. Window colour warm (1,.66,.32), 28% cool (.72,.84,1), 2.5% pink, 2.8% cyan; brightness .62; about 1.5% flicker.

#### Atmosphere by camera height
Fog `1 - exp(-(D d)²)`, low haze #3a2218. Street fog #241a1f, D .0085; above clouds #0b0d1d, D .0012; inside the deck (y 150 ±14) #8a8a98, D +.05. Rain density fades out above the clouds.

#### Street
Asphalt plane at y .01, alpha .8 dry to .42 in puddles over the mirrored world; dashed centre line (.14 half width, 6 long), crosswalk z 20-26, expanding ripple rings.

#### Camera paths
- **Backdrop**: fov 58, from (0,4,150) looking at (0,42, z-130); x sways 3 sin(.05t); z drifts forward 1.2/s, modulo 60. [BUG] After 50 s it jumps back 60 units in one cut: ping-pong or fade.
- **Menu**: fov 62, (-1,6.5,36) looking (-1,33,-20), sway .8 sin(.13t), .25 sin(.21t); drag to look yaw ±.35 (.003/px), pitch -.2..+.25 (.002/px); a press moving under 8 px picks a billboard.
- **Descent**: 24 s; centripetal Catmull-Rom from (160,300,640) through (90,230,430) (40,168,300) (10,128,250) (-12,92,200) (-8,58,150) (4,30,108) (0,13,72) (0,7.5,44) to (0,6.5,36); time `.35 smoothstep(u) + .65u`; shake at the deck; a police car crosses at 9.4-12 s.

#### Signs
Vertical: ラーメン 酒 Phở Bò ホテル 薬局 義肢修理 Nhà Thuốc 営業中 麺 カベサ Mưa 雨 電気. Horizontal: CANTINA 24H, FARMACIA, NOODLES, HOTEL, TACOS · タコス, BAR, REPAIRS, KV. Heroes: "Điện Ảnh Sài Gòn", 薬局, "Phở Gà" (user asked for chicken pho: "no pho shop says that" of the old "Phở TPHCM"), 天国ホテル, 酒場.
Ads: 夢を売る / WE SELL DREAMS / KUROGANE·VALDEZ; 新しい肌 / NUEVA PIEL · NEW SKIN / PATCHED WHILE YOU WAIT; EL CABEZA / 頭を潰せ / CRUSH THEIR HEAD; 眠り / SUEÑO GARANTIZADO / SLEEP, GUARANTEED.
Fonts: Dela Gothic One (CJK), Saira Extra Condensed.

**Chữ tròn [ESSENTIAL to identity]** (183-263): a syllable's letters laid in a square (two rows from 5 letters), every letter's BODY (without its marks) at one height, marks in proportion, letters kept clear of the corners, then square-to-disc mapping (inverse elliptical grid). User complained when the marks broke ("the Vietnamese wasn't showing right"). [OPPORTUNITY] Pre-bake these discs and all signs into one atlas; no runtime fonts, no redraw when fonts arrive late (old code waits up to 1.8 s then repaints).

### 2.6 The opening and the rules city (lluvia-overlay.js)

This is scenery plus a real settings screen.

- [NARRATIVE - drop] every "rules are bought" idea: "Down here, every rule has a price.", "Pieces, laws and the shape of the board are sold on the street.", "Go down into the city and buy the rules", "NUEVA CIUDAD, 2091" as a plot place, the branch to the reality gate after the story (`rulesOpen`).
- [OPPORTUNITY] Keep the descent as an optional, always skippable flourish and keep the three billboards as Lluvia's diegetic way into the shared rules screen. Never required.

Old flow: `ready` (title "THE RULES ARE MADE DOWN THERE", DESCEND, "Straight to the board ›") to `flight` (captions: "Above the clouds, the air is still clean." at u .2-.3; "Below them, it never stops raining." after .33; third at .78; SKIP ›) to `city`. Leaving fades 600 ms, closes at 650 ms.

City screen: "Tap a sign to set the rules"; back, sound toggle; three buttons: MATTER 物質 cyan "{n} pieces", LAWS 法則 pink "{n} law(s)", TOPOLOGIES 位相 amber "{cols}×{rows}"; opponent row cycling "HUMAN · PASS AND PLAY" / "CPU · EASY" / MEDIUM / HARD; "BEGIN THE GAME", or "PIECES WON'T FIT" at 50% opacity, still pressable: it opens the explanation.

Billboards (192x448 screens): matter (-4.6,16,8) 5.8x14; topologies (7,33,-4) 6.8x16; laws (-1,60,-38) 11x26. Drawn: rotating wire cubes / scrolling law names / rippling grid mesh. Hover or selected: white border, glow .9.

Panel content to preserve as RULES (shared model, any skin) [ESSENTIAL]:

| Panel | Controls |
|---|---|
| MATTER | total (yellow, red when it will not fit); a row per piece: 3D thumbnail (tap = large 3D view), name, minus, count, plus, clamped to each piece's min/max; fit warning naming the needed width; big-army note |
| LAWS | list is data-driven, so a new law (such as the requested one letting the Cabeza move diagonally between pieces meeting at a corner) appears by itself. ALL LAWS first (user: "a switch ... at the top of all custom setting menus to turn all laws on"); each law with note and [ ON ] / [OFF ]; Shoving's settings and Cantilever pivot's 3-way board edge appear under them only while on; inline warnings for a law that cannot act |
| TOPOLOGIES | size grid; Missing squares; Black hole squares (Sets 1/2 with an explanation; with 2, any-exit); Randomized start; Anywhere in your half; Place pieces manually (then "Anywhere in my half") |

Pivot on with no piece that can use it: warning flashes, then the panel goes to MATTER and flashes the qualifying pieces. Tapping outside a panel closes it. Too many pieces: a pop-up offers widen, take some out, half start, or place by hand in your half (user: "there needs to be a pop-up"). On phones CLOSE must stay on the panel.

Missing in the old overlay: Escape handling and focus trapping. [OPPORTUNITY]

[BUG] SKIP does not cancel the descent's scheduled music and timers: `arrive()` plays again at 22.8 s and flight cues go on over the city (city.js:964-1003, 1219). Leaving early also lets a timer start the ambience interval on a closed audio context.
[BUG] The overlay's renderer is disposed without disposing geometries/textures (1224), and texture caches are shared between live renderers.

### 2.7 Audio (lluvia-city.js:671-1052, lluvia-audio.js)

Asset: `assets/lluvia/rain.mp3` 641 KB / `rain.opus` 429 KB, 40.03 s stereo 48 kHz seamless loop (trim encoder padding: first/last sample over 1e-4). Reuse. User: the old rain was "way too loud", "so intense": keep the trim at x.4 on top of the bed level.

Graph: master .9; compressor -16 dB 3:1; hall 4.2 s dark noise IR `(1-t)^2.6`, wet .55. "Street speaker" bus for the Vietnamese instruments: highpass 320, lowpass 2600, gain .7, panned.

| Bed | Level |
|---|---|
| rain | intended .13; with zoom .10 + .05(1 - zoom); then x.4; stand-in before it loads: noise 400-2400 Hz at .5 |
| drone | saws 55, 55.35 + sine 27.5 through lowpass 150, .06 |
| drips | every 70 ms a 55% chance of one: 30 ms noise bandpass 2-6 kHz Q8, .025 peak |

Score loop, every 7.5 s: a pad on the next of 4 chords (MIDI [50,57,62,65,69] [46,53,58,62,69] [43,50,55,58,65] [45,52,57,61,64]), 3 saws at -9/0/+8 cents, lowpass 420 to 1200 to 500, .018. On bars where i mod 3 = 1, or 15%: from the street, 50% đàn bầu phrase, 25% ghost voice, 25% zither run, panned ±.6. 30% siren (.012), 35% flyby (.05), 15% thunder (.12, 3 s ahead).

Instruments:
- Brass: 2 saws + square, lowpass 260 to 3200 at 1.4 s to 1500, Q2.2, vibrato 5.2 Hz to 14 cents by 2.2 s, .7 s attack.
- Bell: FM ratio 1.4, index 2.2f falling to .05f.
- Đàn bầu: sine + octave triangle .22, bend up at 42% and back by 80%, vibrato to 22 cents, lowpass 2600, 30 ms pluck.
- Ghost voice: 2 saws, vibrato 5.6 Hz 38 cents, formants 720/1150/2650.
- Big drum: 110 to 48 Hz in .35 s. Thunder: noise lowpass 900 to 120 in 1.2 s, 5 s.

| Cue | Recipe |
|---|---|
| pick up | square 880/1320/990 every 45 ms, .035, + thump 90 to 45 Hz .12 + soft đàn bầu D5 |
| put back | square 990/660, .025 |
| roll | whoosh for the move (min .2 s), .025 + .008m |
| landing | sine 1.6f to f, f = 46 + 24/m, .07 sqrt(m), .14 + .03m s; wet splash noise from 1500/sqrt(m), .035 + .01m; m >= 4 adds the big drum .06 + .01m |
| not allowed | square 180 then 150 Hz at +.1 s, .03 |
| crush | thunder .26, drum .28 and .22 at +.28 s, brass [38,45,50,53,57] 2.4 s .02 (and the sky flashes) |
| win | brass [50,57,62,66,69] 3 s .022; jingle (bells 76,83,80,88) at .5 s; far đàn bầu at 1.4 s |
| Begin | brass [50,57,62,66,69] 2.4 s, bell 73.4 Hz, drum .18, gong .035 |
| end | bell 146.8 .07, pad [38,45,50,53], falling whoosh |
| dock open/close | whoosh .32 s .03 / .26 s .022 |
| rules open/close/tab | bell C6 .03 / G5 .024 / key click |

- Slides use the roll and landing sounds here (no `slidesGlide`), so the Cabeza "lands". [OPPORTUNITY] A wet hiss glide.
- [BUG] The chassis calls `setZoom` every frame; it re-targets the rain gain to .10-.15 whenever a context exists, so rain plays on the setup screen before Begin and after a finished game, and the intended .13 never holds (lluvia-audio.js:94-98; ElCabeza3D.jsx:7892). It also queues an automation event per frame. Send only changes, gate on "in game".
- [BAGGAGE - drop] the whole "oan" profile (never selected): kèn, mõ, thanh la leads. Keep the recipes only if wanted as colour.

### 2.8 UI skin

- Title: #fff4fb, glow 4 px white + 10/22/40 px #ff3dbb. Big button: 20 px Saira Extra Condensed 800, .14em, tint .06, 1 px #ff3dbb, glows. Caption: Xanh Mono 15 px #ffb347: chosen because Special Elite lacks Vietnamese letters ("Mưa vẫn rơi") [ESSENTIAL for vi].
- Terminal panels: #0e0904, 1 px rgba(255,179,71,.55), radius 8, inner amber glow, VT323 16-24 px, "KV-OS >" prefix, max 460 px wide, 74vh, scan lines (1 px of 3 at .16).
- Corner sign: neon "LUẬT" + "Rules" + summary; card "LUẬT CHƠI", "the rules of the game"; sections Luật Laws, Quân cờ Pieces · each side, Bàn cờ Board; "pink = not standard"; the English half is hidden in Vietnamese. Kicker "Nueva Ciudad · 2091" is mild flavour: drop or keep as a place name only.
- Setup modal: rgba(10,7,16,.95), line rgba(255,61,187,.5) 1.5 px, radius 4, cells #1C1430 / #110B1F.

---

## 3. LUNA

### 3.1 Art direction

1. The game as a moon base: the board is not a plate, it is levelled ground on the Moon, continuous to the horizon.
2. Squares are marked in worn pale lines with small blue-lit studs at every corner.
3. Each piece is a building at its exact game size, squircle in plan with rounded tops: white with orange, charcoal with gold; rows of rounded ports, whole floors lit warm.
4. The Cabeza is a glass dome with a tiny kitchen garden and three people at work.
5. Each side's buildings are joined by ribbed inflatable corridors that deflate and re-inflate along a new route after every move: the signature of this world.
6. A low warm sun, long hard shadows, black sky, no ambient haze.
7. The real Earth low over the hills, the Milky Way across the sky.
8. Around: a gold-foil lander, solar rows, a dish, boulders, walkers, and a rover that truly wanders and stops for rock samples.
9. Sound is the inside of the base: air handlers, consoles, far radio.
10. UI: mission patch and checklist, orange on near-black.

### 3.2 View and light [ESSENTIAL]

- Output sRGB, exposure 1.05, no fog. Max tilt 1.4 rad (others 1.25) so the horizon shows.
- Free camera (luna.js:85-91): pan target within 40 of the centre, y -1..8; the camera itself held in x,z ±60, y -10..150, sliding along its line of sight. User: "the panning field needs to be increased dramatically for the Luna". Player View and Top-Down bring the board back.
- Camera kept at least .9 above the ground under it, applied after damping (luna-fx.js:305-311). Only y is changed, not the aim.
- Sun direction (12,3.95,2) normalised = 18° high, distance 25, turned -180° for the first view. **It turns with the board** so shadows stay on the ground: user: "glitching on shadows during screen movement" (174-187). Earth and stars stay with the view. Fill light comes from the Earth: direction left .26 rad, 5° up.
- [OPPORTUNITY] In the rewrite, orbit the camera instead of turning the ground: sun, shadow map, ground and rover become static, and shadows need no redraw while orbiting.

### 3.3 Ground (luna-ground.js)

- One heightfield, half extent 72; coordinate `sign(u)(14.4|u| + 57.6|u|³)` so vertices crowd near the board. Segments low/mid/high 300/420/560 = 180 k / 353 k / 627 k triangles, plus the 260x260 marks sheet (135 k). [PERF COST]
- Height: 5 sine swells (length, amplitude: 38 .42; 17 .2; 9 .09; 5 .035; 3 .012) + distant hills from radius 26 to 62 (about 1.5 + 1.2 lobes). Blended to nothing on the board: flat inside the grid +.5, full 3.4 further out, smoothstep.
- Craters: 730 (440 on low): 430 near within 24, 300 to 66; radius .16 + up to 1.4 (near board) / 3.2 / 6, times r^3.4; depth .18-.30 R; rim 30% of depth; 1 in 5 fresh with bright rim .1-.22.
- On the board: low roll of ±.045 and ±.011; 13 worn craters (R .25-1.3, depth .02 + .01R). User: "too flat ... we need some contour ... sometimes a portion of a building might have a small berm of moon dust up against it"; "Yes, now I see the contour on the game board. That's good".
- Re-settled after every move: a level pad under each piece (blend .32) and on each side, 45% chance by piece id, a dust bank .045-.09 high, crest .07 out, width .2: a piece keeps its banks as it moves.
- Material: regolith 1024² canvas (base #6f6c66, 30 000 specks, 200 pocks), one tile per 0.97 units (UV = x/11.67, repeat 12), roughness .97, vertex brightness .55-1.35.
- Marks: 2048 canvas + emissive canvas; lines #cfd1d3 at .55, about .024 wide; outer border .8; studs radius .032 pale #e9ecef in dark #3a3b3d, blue glow rgb(154,216,255). Laid +.003 over the ground.

Cost (measured in Node on this container, indicative): build 237/373/513 ms, each settle 26/45/49 ms on the main thread, i.e. dropped frames after EVERY move. [PERF COST]
[OPPORTUNITY] Static far mesh (30 k triangles) + a 128² board patch; pads and banks from a small height texture (or instanced berm meshes) sampled in the vertex shader; marks and studs in the ground's fragment shader. Keep one analytic `heightAt(x,z)` for pieces, marks, rover, dust.

Everything flat laid on the board must follow the ground: move pads, selection ring, check marks, black holes, missing squares are lifted by the highest of 5 samples (±.45) so dust does not swallow them (328-336) [ESSENTIAL].

### 3.4 Sky (luna-sky.js)

- Follows the camera. Dome 150; below the horizon a dusty (.075,.072,.068).
- Milky Way: 4096x2048 generated canvas (2048 on low): 1400 soft blobs, 16 000 stars, 240 dark lanes; tipped (.25,.9,.95); 32 MB before mips. [PERF COST] [OPPORTUNITY] Pre-bake to a 2048x512 band in KTX2/AVIF.
- Stars: 2800 (1600), three sizes 1.1/1.7/2.6 px x DPR.
- Earth: angular radius 3.6° at distance 120; custom shader: day map (squared), clouds with offset shadow, ocean glint (powers 260 and 22), city lights x1.3 on the night side, blue rim (.18,.42,1); atmosphere shell 1.12 #6fb4ff. Lit by its own sun (.85,.3,-.3). Shown only once all 4 maps are in. Faces the Atlantic. No rotation. [OPPORTUNITY] very slow spin of the clouds.

| Asset (1024x512 JPG, reuse) | KB |
|---|---|
| assets/luna/earth-day.jpg | 56 |
| assets/luna/earth-clouds.jpg | 68 |
| assets/luna/earth-lights.jpg | 28 |
| assets/luna/earth-rough.jpg | 51 |

### 3.5 Buildings (luna-models.js)

Palette: light wall #eceef0, accent #ff7a1a, glass #1a2a3a; dark wall #2c3038, accent #e0b030, glass #0e1620.

- **Roundover** for every cube piece: straight walls, corners a quarter superellipse radius .62 (or half the smaller side), exponent 4.2, top edge in .11, up .12 (max 45% of height). User: "make the Chato slightly less squared, somewhere in between the two. That should be the default roundover for all modular cube or polygon pieces".
- "nothing should be cylindrical. Everything should be squircle", EXCEPT "the cabeza should be round. Change that back", and corridor interchanges round too.
- Facade: bay = 1/3 cube, ONE storey per cube level (three made the Turrito "too tall"); port 70% x 20% of the bay, radius, sill colour .62 wall; an accent stripe under it; about 1 bay in 6 blank. Accent band at the foot and under the top; metal rings at each level of a standing piece.
- Lit windows: user: "it can't be every other light ... maybe an entire floor might be on, or an entire floor's lights might be off, or one corner of a building's lights are on". 25%: one corner run lit on all floors; otherwise per floor 30% all on, 27% all off, 43% a corner run of 18-50%. One warm colour per floor (#ffd9a0 #ffcf88 #ffe6c0 #ffc070), glow 1.3, a head-and-shoulders at 14% of lit ports.
- Roof kit (plant box, skylight #9ad8ff glow, mast, dish; Turrito: hatch): hidden when another piece stands over it (user: "a Turrito ... will have to fit underneath an overhang").
- Odd pieces: vertical runs become columns, horizontal runs become pods, lone cubes a Turrito body; overlapping parts are inset .004 to stop corner z-fighting.
- Every body has a floor: user: "the Flaco going transparent when it rolls" [ESSENTIAL].
- Hit target: an invisible box/cylinder; the Cabeza's is .45 tall so a tap on the dome works.

**Cabeza**: base r .433, .1 high, accent band; dome radius .8r, clear #d8ecff .21, emissive #7ac8ff .25, plus a Fresnel sheen (power 2.4, .6). User: "get rid of the birdcage look ... just give it maybe some more sheen". Inside: three curved beds, plants, a fruit tree, three people (walking in, kneeling, picking), one from each of three skin-tone bands, suits #d9520a / #c48a0a, a basket.

**People** (user: scale down, "even slightly smaller", "vary their heights a little"): height .115 ±8%. Smooth bodies from distance fields, corrected by the user: legs merge into the torso, "The people's arms are too long". Poses stand, walk, walk2, kneel, reach, carry. Generated at run time by surface nets, one per pose. [OPPORTUNITY] Export 6 poses once to a small GLB at 500-900 triangles; the current Cabeza is 57 k triangles (measured) for something 40 px wide.

Measured after merging: Turrito 5 objects / 4.6 k triangles, Flaco 7-8 / 6 k, Chato 7 / 5.7 k, Opa 8 / 6 k, Codo 4 / 8 k, Cabeza 30 / 57 k; every solid part also draws in the shadow pass. Buildings are cached per piece id AND pose for ever, each with two canvases. [PERF COST]
[OPPORTUNITY] One facade shader using world-size UVs and a seed (no canvases), one mesh per piece type, orientation by rotation.

NOTE: in the old version a building is a new one for each pose (ports always upright). A roll shows the old building tipping, then the upright version of the new pose. Preserve: windows must always read level at rest.

### 3.6 Corridors (luna-corridors.js) [ESSENTIAL identity]

User: "each side's own corridors, re-routed every move"; "Put the round inflatable tubes back as well"; interchange 91 "a little bit smaller"; "change the interchanges back to a circular like they were before".

**Router** (pure function of pieces, size, blocked = missing squares + black holes):
1. Light first, then dark. Start from the side's Cabeza (else its first piece).
2. If a joined and an unjoined building touch on the ground: a neck, cost .5, no path.
3. Else Dijkstra over free squares, state = square + direction, from all joined buildings and laid corridor squares: step 1; turn +.7; square next to an enemy building +.35; reuse of own corridor -.7; crossing the enemy's corridor +2.5, only straight across a straight run, never turning, ending or branching there, nor starting there.
4. Join the cheapest, repeat. Unreachable buildings are "stranded" and get a mast with a steady amber beacon on the roof.
5. An odd piece's overhang or arch opening is not a door: only its ground cubes are.
A key per side (squares + directions + links + stranded) tells whether anything changed.

**Look**: tube radius .09, bulges every .15 (`.86 + .16|sin|^.6`), a rib at each pinch, a .024 accent stripe on top; collar at each wall; at a turn or branch a drum radius .189 with accent band, low dome, warm lamp #ffd27a; a crossing is a grey #9aa0a7 hub banded orange and gold. Tubes follow the ground at radius + .026.

**Animation** (luna-fx.js:132-242): a move starts: that side's network and the crossings deflate to scale .11 in 240 ms (u²), then hide. At rest: ground settles, plan runs, a new network inflates .11 to 1 in 650 ms with a slight overshoot (`1 + 2.2(u-1)³ + 1.2(u-1)²`). A changed network that was still up deflates first in 220 ms. An unchanged one stays. Tubes scale radially, nodes as a whole.

Cost: a sample start-like layout gave 54 meshes a side, 19 k triangles, all casting (measured); each tube segment makes its own geometry each move. [PERF COST] [OPPORTUNITY] Instanced segment, elbow/hub, collar; or one tube-extrude shader with an `inflate` uniform.

[OPPORTUNITY] (inferred from code, not seen running) Corridors run over free squares, so they can cover the pads of legal moves. Consider thinning tubes on target squares while a piece is selected.

### 3.7 Selection, moves, dust

- **Selection ring**: accent of the side, .035 wide, .08 outside the footprint with .22 corners (Cabeza: circle radius .5), opacity `.6 + .25 sin(ms/300)`, hidden while moving, draped on the ground.
- **Move pad**: 86% of the footprint, #9ad8ff; edge .03 at .7; corner brackets (42% of the short half, 1.9x width) at 1; inner wash .13; breathing `.86 + .14 sin(ms/420)`. Crush: #ff6a3a, edge .05, wash .2, and an X through it.
- **Landing dust** (not for the Cabeza): 26 puffs (14 low), from the building's foot outward .5-1.4/s, up .35-1.15/s, gravity 1.62 (lunar), .06-.14 in size, 1.1-1.8 s, opacity .55. Correct ballistic arcs with no air drag. [PERF COST] one material per puff: use one instanced batch.

### 3.8 Around the base (luna-fx.js:44-112)

| Prop | Place and size |
|---|---|
| boulders | up to 60, radius 7-26, never on the board, .05-.45 (a few x2.4) |
| lander | (-10.6,-2.2), half scale: gold foil #c9a23a, four legs, grey top, lit orange pad ring, red and green lamps |
| solar rows | from (-12,5.4) 6x4; from (7.4,-11) 8x3; tilt -.8 rad; #1c2f6b |
| dish | (-9.6,7.8), 1.7 scale |
| two walkers | (-10,-2.7) and (-6.6,6.9), static mid-stride, with footprints |

Measured: 210 objects, 46 k triangles, 167 casting. Instance rocks, panels and prints: about 12 draws.
[BUG] Only boulders avoid the board. The rest is at fixed spots: a walker is on the board from 14 wide, the dish and solar rows by 19-20 (half grid 7.39 at 14, 10.56 at 20). Place props relative to the board's edge.

### 3.9 The rover (luna-rover.js)

User: "I want to see this rover slowly driving around, and I guess occasionally a driver or a second passenger get out and, I don't know, harvest some moon rock or something. Have it go all over the place."

| Rule | Value |
|---|---|
| Speed | .16/s, accelerate .06, brake .05; slower on bends (min 40%); turns in place .6 rad/s |
| Grid | .25 cells to radius 22; closed within 1.6 of the board, within .38 of anything, or slope over .3 |
| Cost | 1 + 5 slope + up to 4 near the board (so it does not circle it) |
| Legs | 4-11 long, to the least visited of 8 sectors, avoiding behind it; reject routes over 1.7x straight + 3 |
| Stops | first leg to a rock 2.5-7 away; then after 1 leg at 45%, always after 2; rocks .05-.3, not reused |
| Path | Dijkstra, straightened, centripetal Catmull-Rom, checked; Chaikin fallback |
| Tracks | two ribbons, a point every .04, last 6000 kept; opacity .3; starts with 5-9 units already behind it |
| Body | scale .55, height and tilt from 4 ground points, eased .2 s; dust puff every .22 s (not on low) |

Outing: park, amber beacon blinks (sin 7t); 1 s; one crew out of the BACK hatch, round the side, never through it; walk .11/s, two strides swapped every .3 s; kneel 5.5 s with chip dust every 1.1-1.7 s; stand .7 s with a sample case; walk back; in. 45% of outings a second comes out .7 s later and watches .17 aside. Drive on 1.2 s after the last is in. The two alternate. Outside the shadow map a soft long blob shadow (max .6) fades in under rover and crew.

It never blocks play or takes a tap. Cost: 30 objects at the start (measured), up to 14 crew figures cached over the first 5 s; about 100 ms to set up; a plan 10-25 ms (project notes). [OPPORTUNITY] Run planning in a worker or once offline: bake 30-40 legs. Never tie to game state.

### 3.10 Audio (luna-audio.js): all synthesized, no assets

Graph: sfx .75; compressor as Cromo; small metal room .7 s IR `(1-t)^3.2`, wet .16.

| Cue | Recipe |
|---|---|
| pick up / put back | sine 1320 60 ms .04 + 1760 at 70 ms .03 / 880 70 ms .03 |
| not allowed | square 170 Hz lowpass 900, two of .1 s at 0 and .13 s, .03 |
| roll (and slide) | servo: saw 140-260-190 Hz, lowpass 900 Q2, .95 of the move, .012 + .003m |
| landing | thud f = 120/m^.3 (from 1.8f in 50 ms, .32 s), .08 + .015 log2 m, + brown noise lowpass 420; seal hiss 4200 to 2200 Hz .35 s .008 |
| crush | thuds 60 Hz .16 and 48 Hz .10 at 90 ms; venting 6000 to 700 Hz 1.8 s .03 |
| win | radio tone 2525 Hz .25 s; chimes C5 E5 G5 C6 from .42 s every .16 s .035; tone 2475 at 1.5 s |
| power on | sine 70 to 240 in .9 s, hiss up, beeps 1320, 1568, 1976 from .95 s |
| power off | sine 240 to 60 in 1.1 s, hiss down |
| dock open/close | hiss 2600 to 4800 .28 s .014 / 4800 to 2200 .26 s .012 |
| rules open/close/tab | hiss + beep 1568 / hiss / beep 1175-1375 40 ms |
| About | held chord 110, 164.8, 220, 277.2, 329.6 at .005 |

The 2525/2475 Hz pair are Apollo's Quindar tones. [VISUAL identity]

Ambience (bed .7 + .4 zoom): brown noise lowpass 520 .06; noise bandpass 1900 .006; hum 58/116/174 Hz (.012/.006/.003), slowly breathing. Events (first after / then every): instrument beeps 4-9 s / 7-19 s; pump 12-22 / 22-48; airlock 30-55 / 45-85; radio 9-17 / 26-56 (tone in, 1.6-3.8 s of jittered band noise as chatter, tone out).

[BUG] The airlock's two thuds ignore the ambience bus and go to effects, and all ambience reverb bypasses the intro fade; since the timers restart on the setup screen after a finished game, a faint thud can be heard there (luna-audio.js:76-84, 155-160, 207).

### 3.11 UI skin

- Title #E8ECF2, Jost 600, uppercase, .22em. Big button: solid #FF7A1A, ink #0B0D12, border #FFB07A, radius 6, 3 px ring rgba(255,122,26,.18) + glow. Caption: IBM Plex Mono 11 px uppercase .16em #9AA6B6.
- Corner patch: 32 px squircle (31% radius), orange rim, grey moon and small blue Earth; "Mission rules" + summary on two lines (user found it "too long" on a phone). Card: "MISSION PARAMETERS", "Base rules"; laws with orange squircle ticks; "Laws", "Pieces · each side", "Board"; "not standard"; "Rules ›".
- Setup modal: rgba(13,17,24,.97), line rgba(232,236,242,.22), radius 6, cells #8A8780 / #5F5C56.

### 3.12 Cost summary (high tier, measured objects)

Ground 2 + sky 7 + props 210 + rover 30 + corridors about 108 + ten buildings about 100 (two Cabezas 60) = roughly 450-470 objects before culling; around 1.05 M triangles before the shadow pass; textures: ground canvases 36 MB, sky 33 MB. (The project's notes give about 590 a frame before its merging pass.) Target for the rewrite: under 60 draws and 200 k triangles.

---

## 4. Asset list worth keeping

| Asset | Use |
|---|---|
| assets/cromo/cromo-hits.{opus,mp3}, cromo-slides.{opus,mp3} | Cromo pieces |
| assets/cromo/src/CREDITS.md | licences (CC0) |
| assets/lluvia/rain.{opus,mp3} | Lluvia rain |
| assets/luna/earth-{day,clouds,lights,rough}.jpg | the Earth |
| assets/front/world-{cromo,lluvia,luna}.webp (30/106/157 KB) | world picker cards |

Fonts: Michroma, Barlow, Saira Condensed, Saira Extra Condensed, Dela Gothic One (subset), Xanh Mono, VT323, Jost, IBM Plex Mono. Self-host; the old CSS also imports them from Google Fonts at run time. Special Elite is needed only by the dropped captions.

## 5. Build order suggestion [OPPORTUNITY]

1. Cromo: cheapest, sets the reflection and material baseline, recorded-sound player.
2. Luna: `heightAt`, instanced corridors and the pure router (unit-testable), facade shader; then sky, props, rover.
3. Lluvia: sign atlas, single-renderer city target, then the optional descent.

Acceptance checks:
- 6x6, 14x15 and 20x20: no stretched grid, no black band, no props on the board.
- Undo, new game and replay jumps: no false landing rings.
- End, undo the end, end, new game, mute/unmute at each: no ambience outside a game.
- Low tilt, turning: Luna's shadows fixed to the ground; no crawling outline dashes.
- Vietnamese diacritics whole on signs and in the UI.

## 6. Source map

| Topic | Where |
|---|---|
| Cromo palette, lights, stone, pieces, skin | cromo.js:44-99, 101-309, 311-373, 394-435 |
| Cromo monolith, sweeps, rings | cromo-fx.js:57-68, 104-152, 178-205 |
| Cromo sound rules / graph and cues | cromo-sounds.js / cromo-audio.js:131-480 |
| Lluvia board, pieces, skin | lluvia.js:35-125, 126-232, 234-297, 299-411 |
| Lluvia rain, rings, lightning | lluvia-fx.js |
| Lluvia city graph, signs, score, camera | lluvia-city.js:52-263, 380-670, 671-1052, 1080-1130 |
| Lluvia overlay | lluvia-overlay.js |
| Luna theme, camera, move pads, skin | luna.js:40-91, 143-250 |
| Luna sun, corridors' animation, props, dust | luna-fx.js:44-112, 174-240, 300-336 |
| Luna ground / router / models / sky | luna-ground.js:39-230 / luna-corridors.js:20-116 / luna-models.js / luna-sky.js:19-150 |
| Luna rover / audio | luna-rover.js:41-52, 160-620 / luna-audio.js |
