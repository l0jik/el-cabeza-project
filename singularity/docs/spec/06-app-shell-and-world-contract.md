# 06. App shell, pages, keeping a game, and the world contract

Sources: `build/build.js`, `apps/unified.jsx`, `apps/title-screen.js`, `apps/lab.jsx`, `chassis/in-app.js`, `chassis/ElCabeza3D.jsx` (C), `themes/*.js`. From reading, not from running.
Tags: [ESSENTIAL] [VISUAL] [NARRATIVE - drop] [BAGGAGE - drop] [BUG] [PERF COST] [OPPORTUNITY].

## 1. Pages (build/build.js)

- 12 page bundles = 20 worlds: standard (den), futuris, cromo, plano, luna, ciudad, noir, lluvia, parrish (2 looks), nova, lab (9 looks), tienda. Shared esbuild chunks. [BAGGAGE - drop]: the new version is **one page, one renderer, lazily loaded worlds**.
- Redirect pages to keep honouring: `el-cabeza-unified.html` to nova, `el-cabeza-neon.html` to futuris, query and hash kept.
- Also emitted: marketing pages from `front/` (images in `assets/front`, piece silhouettes as SVG), a PWA manifest (`display: fullscreen`, theme `#120C08`, start page nova) with 180 / 192 / 512 / maskable icons, `noindex`, MP3 and Opus twins of every sound, self-hosted caption faces.
- The AI worker's source is inlined as text into each page [BAGGAGE - drop]; use a module worker.

## 2. URL parameters

| Keep | Meaning |
|---|---|
| `world` | opens that world (`neon` = futuris) |
| `theme` | Lab look (`lab-bauhaus` = `lab-monolith`) |
| `lang` | en / es / vi for this visit |
| `join`, `restore` | online room code; cloud-save code |
| `nova` | opens the custom rules |
| `time` | the City's hour |
| `quality`, `fps` | device tier override; read-out |
| `title` | force the title screen (`title=auto` = as an ordinary player, for tests) |
| `relay` | developer relay address |

Drop: `tour`, `fresh`, `restart=story`, `jump=hall`, `scene` [NARRATIVE - drop]; `switcher`, `arrowlab`, `menulab`, `cabeza`, `marker(s)`, `paint`, `look`, `roll`, `slide`, `motion`, `shadows`, `nogl`, `why` [BAGGAGE - drop].

The title screen is skipped when the visit is already inside something (`fresh, switcher, world, scene, jump, restart`), on Back/Forward, and under browser automation unless asked for.

## 3. The unfinished game [ESSENTIAL] (unified.jsx:348)

- `el-cabeza:game:<place>` = `{v:1, place, at, rules:{board, laws, holes, missing}, game: snapshot}`; one per world.
- Written on `visibilitychange` to hidden, `pagehide`, a world change, Back and Leave game. Restored when that world opens (title: Continue). Removed when the game is over or not begun.
- Not kept for online games, replays, or the lesson.
- [BUG] Only Nova's own places (den, Futuris, City) kept one. Reloading Cromo, Noir, Luna, the Lab and the rest lost the game. The rewrite keeps **every** world's, and since a world switch carries the game, one saved game plus the world it was in is enough.
- `rules.laws` must carry `closedCorners`.

## 4. Back and leaving [ESSENTIAL]

- A history step is pushed on mount. The first Back opens "Leave El Cabeza?" (z 4600, 360 px): "Your game is kept: Continue on the title screen picks it up." / "Back again closes it." Keep playing (focused) / Leave game. Escape or the backdrop stays. A second Back leaves.
- Leave game returns to the title screen (800 ms fallback if navigation stalls).

## 5. Loading and switching a world

- Lazy import behind a pill "Loading {world}...". [BUG] A failed load just clears the pill: say so and offer Try again.
- `document.title`, the `theme-color` meta and `<html lang>` follow the world and language.
- Carried across a switch: the whole game (03 s9.5), mute, and the camera's side. Audio is muted while the tab is hidden, and the player's own mute is restored after.
- CRT transition between den and Futuris: swap at 380 ms in, done at 1292 ms out [VISUAL, optional].
- [NARRATIVE - drop] The hidden 4 s hold on the masthead (CONNECT / DISCONNECT) that swaps den and Futuris. It is still live in the old code, though 20 s5.1 lists it as removed. Also drop `realityGate`, `lockExtrasUntilSingularity`, `firstGameTour` (store), `deactivateSingularityBoardFx`.
- **New Game choice** (C:12339): after a real win in a custom game, "Retain" starts the same game at once, "Reconfigure" opens the sheet filled in; otherwise straight to setup. Online, only the host can (05 s7.5).

## 6. Device behaviour

- **Wake lock** (C:3166) [ESSENTIAL]: screen kept on while the page shows, released after **10 minutes** with no touch, key or wheel, asked again on the next one and on return to the tab. In the Android app, `window.ElCabezaApp.keepScreenOn`.
- Context menu and long-press callout suppressed everywhere except in text fields.
- First tap goes full screen where asked (`fullscreenOnFirstTap`), unless the device lost its picture that way before (`elcabeza-device:no-auto-fullscreen`).
- Android app (user agent contains `ElCabezaApp`): no full-screen button; fonts from local `fonts/q-<key>.css`; an update note from `el-cabeza-app.json`, put off with `el-cabeza:update-skipped`.
- Native keyboard height arrives as the event `el-cabeza:keyboard` `{height}`: the open sheet glides up 240 ms, margin 12, never less than 80 px left; guessed .46 of the height (portrait) or .3 (landscape) when nothing is reported.
- Saves gather every key starting `el-cabeza:`, `elcabeza.` or `ec:`. Window events `el-cabeza:focus`, `:tienda-try-it`, `realities-open`, `realities-stay` look like keys and are not.

## 7. The world contract (what a world may supply)

The old engine calls about 60 optional hooks on a theme module. This is the full list; the rewrite should be a typed `World` interface with these groups and no others.

### 7.1 Look and words

`COLORS`, `HEX`, `EDGE_RADIUS`, `outlineYOffset`, `modalBackdrop`, `modalSurface`, `canvasGradientStart/End`, `titleFontFamily`, `mastheadScale`, `styleSheet`, `sideNames`, `sideSurface` (parrish, den, store, lab), `realityName`, `rulesColors` (lab, store), `cornerMenu` (skin), `dockWords`, `worldLight` / `pointsGlow` / `pointsGlowYou` (action dots), `beginLabel` (store), `soundCredits` (ciudad, cromo, noir, den, lab).

### 7.2 Scene

| Hook | Contract |
|---|---|
| `lights` | ambient, hemi, key, fill, back |
| `makeBoardTexture`, `boardTextureFollowsSize` | repaint on resize; every world should follow size |
| `buildSlabMaterials(boardTex)` | six materials |
| `makeGrid` | optional line grid. One grid only: a second, offset one was reported as a bug on big boards |
| `buildPieceVisual({piece, isDark, isDisc, geo, center, y})` | `{mesh, shell}` |
| `buildMoveIndicator({cx, cz, hx, hz, isCrush, dir})` | `{root, setOpacity, tick, dispose}` |
| `buildBlackHoleVisual({center, radius, index})`, `buildMissingSquareVisual({center, size, index})` | den, store, parrish, lab; the rest use the shared neutral ones |

### 7.3 Camera

`viewPitch` (parrish, den, store, lab), `maxPitch` (ciudad, luna, noir, store, lab; default 1.25), `freeCamera` (ciudad, luna, noir, den, store, lab), `focusMode` (den only) [OPPORTUNITY: all], `ownsPixelRatio` (parrish, den, store).

### 7.4 Life

`mountAmbientEffects(refs, helpers)` returns `armOnBegin, restart, tick(now), dispose, render(renderer, scene, camera)` (true = drew it itself: Parrish), `cameraOverride(camera, dt)`, `pickScene(raycaster)`, `sceneTap`, `sceneHover`, `setFocus`, `setMusicFocus`, `setMusicPlaying`, `newGameBegins`. Helpers: live scene, camera state, winding-down and awaiting-Begin flags, audio, move count, over, `beginGame`, `glideTo({theta, phi, radius, target}, ms)`.

- [OPPORTUNITY] Worlds find landings by polling mesh positions ("moved, then still for 3-4 frames"). Give them real events: `select, liftoff, land, crush, shove, teleport, turn, win, newGame, resize`.

### 7.5 Sound

- Flags: `hasAudio`, `createAudio`, `soundChannels` (table), `music` (den stereo), `slidesGlide` (cromo, Monolith), `woodPieces` (den, store), `computeTension(pieces)` (**Futuris only**: tension code in every other world is therefore never driven).

| World | Channels |
|---|---|
| Futuris | Ambience, Pieces, Interface |
| den | The room, Music (key `stereo`), Pieces |
| store | Music, Store sounds, Pieces |
| City | The city, Pieces |
| Noir | Rain, The city, Pieces |
| Parrish | The terrace / The evening, Pieces, Soundtrack |
| Cromo, Lluvia, Luna, Plano, Lab | one volume |

- Calls made by the engine: `ensureStarted, beginGameFadeIn, beginFadeOut(s), resetWindDown(true or "sfxOnly"), setMuted, setVolume, setChannelLevel, setChannelMuted, setZoom(0..1), setTension(0..1), dispose`; cues `playSelect(cubes), playDeselect(cubes), playBlocked, playRollStart(cubes, ms), playSlide(cubes, ms), playLanding(cubes, contact, drop), playCapture, playWin, playPowerOn, playPowerOff, playDockOpen/Close, playRulesOpen/Close/Tab(i)`; music `playMenu, fadeOutMenu, stopMenu, nowPlaying, skipNowPlaying, stopMusic`.
- [BUG] Futuris and the den square a slider's value, Noir, City and Parrish don't. Do it once in the shared mixer.
- [BUG] In several worlds un-muting after a game has ended undoes the wind-down.
- [BAGGAGE - drop] Futuris-only methods every world stubs (`playFlicker`, `playArc`, `playGlitch`, `singularity*`).

### 7.6 Interface extras

`renderSetupExtras`, `renderExtraOverlays`, `useSetupExtras`, `shellSetupActions` (futuris, store), `savesPresets` (futuris), `rulesInRoom` (den: the leaflet on the table replaces "?"), `rulesTabsHidden` (den and store hide "This game"), `dockCornerOpacity`, `dockCallGlow`, `mastheadBadgeOpacity`, `diffLabelAbove`, `createDockPainter` (parrish), `cornerAction` (Nova: "Other realities", which needs a second tap within a countdown so it can't be hit by accident; *user:* "it needs a double tap or countdown timer, too").

[BAGGAGE - drop] Hooks no world uses: `dockSettings`, `howToPlayCorner`, `mastheadCompact`, `setOutWords`.

## 8. Acceptance

- [ ] Begin a game in each of the 20 worlds, reload, Continue: same position, side, actions spent, rules, log.
- [ ] Back once asks, twice leaves; the game is still there.
- [ ] Switching world mid-turn keeps everything, disposes the old world's GPU and audio, and never leaves two musics playing.
- [ ] A world that fails to load says so and leaves the current one playable.
- [ ] Old links and page names open the right world.
- [ ] Screen stays awake in play and is released after ten idle minutes.
