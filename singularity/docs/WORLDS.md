# Building a world

A world decides how everything looks and sounds, never how anything behaves. Read, in this order:
`src/scene/world.ts` (the contract), `src/scene/kit.ts` (paint, studio reflections, lamps, disposal), `src/scene/looks.ts` (solid pieces),
`src/scene/markers.ts` (marker GLSL), `src/scene/layout.ts` (sizes), and `src/worlds/futuris/index.ts` as the worked example.

## Where it goes
`src/worlds/<from>/index.ts` exports `worlds: Record<id, World>`. Ids, names and folders are already listed in `src/worlds/index.ts`; a folder is picked up
as soon as it exists. Several looks that share machinery live in one folder. Split long worlds into files. Assets go in `src/worlds/<from>/assets/` and are
imported (`import url from './assets/x.jpg'`). Fonts come from `@fontsource/*` packages, imported by the world (`import '@fontsource/jost/500.css'`), latin
plus the subsets the package bundles; name the family in `skin`. Never fetch anything from another site at run time.

## The scene
- World units: one square is `Q` = 1.056, a cube is `CUBE` = 0.87, board top is y = 0, columns run +x, rows run +z. Light's home edge is +z.
- **The scene never turns; the camera goes round it.** `light: 'viewer'`: put lamps in `ctx.rig`; they and `scene.environment` turn with the camera, so light
  stays put on the screen, as in the old game (for objects in a void or studio). `light: 'place'`: put lamps in `root`; shadows then only change when a piece moves,
  which is far cheaper, and right for rooms and cities.
- `tone: 'none'` turns tone mapping off for flat graphic looks.
- Intensities in the specs are in the old renderer's units: `lamps()` converts them (x PI). Colours are sRGB hex as before. ACES tone mapping, `exposure` per world.
- Set `ctx.scene.background`, `ctx.scene.environment`, fog as needed. The stage disposes the scene's own objects and environment; dispose of anything shared or
  kept outside the scene yourself (use `Bin`).
- `pieces: 'solid'`: each piece's mesh is made once and tumbles with its surface fixed to it (like a real block). `'upright'`: made afresh for each way of
  standing (buildings), tipped while it rolls, swapped as it lands. All 18 shapes (`vox`) must look right, not only the classic five; so must every board size
  from 6x6 to 20x20, not always square. `setBoard` is called when that changes.
- `solidLook()` gives body, silhouette outline, wire and selection halo. If you write your own look, `highlight(0|1|2)` must be unmistakable but not garish.
- Marker GLSL gets `p` (scene units from the middle), `h` (half size), `crush`, `hot`, `age`, `time`. Both kinds must be readable on that world's board at a glance,
  and crush must differ from move by shape as well as colour.
- Black holes and missing squares have standard looks; give the world its own (`hole`, `gap`) wherever the standard one clashes or a native one would be better.
  The standard missing square goes on below the board as a column of dark; in a void the owner expects that of a world's own as well (Futuris's `beam`). Nothing goes on below a black hole.
- Light that falls off from several lines or edges is added up, never the nearest taken (`max`, `min`): that leaves creases where two are equally near, which
  the owner saw at full brightness as a second, diagonal grid. Where something fades in the dark, add `GRAIN` (futuris/haze.ts) to its colour, so that its steps don't show.
- A number the shader throws dice from (a house's own, for which of its windows are lit) goes there as `flat varying`, never blended: a phone's chip makes a
  blended one a little different at each pixel, and each pixel then throws its own. The owner saw lit windows flicker as if two surfaces fought for one place.
  `WORLDS=<id> node tests/browser/run.mjs rounding` draws a world the way such a chip does.
- **Nothing hollow.** A wall has its outside alone, so every side that can come into view must be there: the floor of a window's recess (one looks down on it), the back and
  the ends of a low wall on a roof, the back of a sign or a leaf, the underside of a piece (a roll tips it up). The owner saw Ciudad's low walls as a line in the air.
  What stands off a wall, be it a hair (a stripe, a hoop, a corner stone, a price strip), has edges as well, or from the side one looks in behind it.
- **Nothing in one place with another.** Two surfaces that face the same way lie at least 0.002 apart (more in a room: 0.02 on a table, 0.1 across a shop), or flicker, another
  way at every pixel. So nothing painted on ends in the wall's own plane, what is set back into a wall stops short of an outward corner by its own depth, and parts of a thing don't
  stand in each other. Where two boards meet (a shelf and its upright, the corner of a frame), one ends at the other's side, or is a hair narrower. Nor is there a second,
  simpler version of something the player can come close to, unless the device is slow.
  `WORLDS=<id> SHOTS=<dir> node tests/browser/run.mjs solid` finds both, and marks them in the pictures. `... planes` reckons the second from the triangles and is the surer of the two
  (the pictures here are drawn without a graphics chip, whose rounding can set two such surfaces apart). What is dealt at random keeps clear of its neighbours: what stands on a roof, of a tower's wall.
- A part of a sheet of pictures is cut out a few dots inside its edge, or the one next to it shows along the edge as a line of dots (the Den's books).
- Three draws whatever isn't `transparent` before everything that is, and only then goes by `renderOrder`. A mesh that lays down depth for see-through pieces
  must therefore be `transparent` itself, or the board's own lights are missing behind every piece. Glass shows only what was drawn before it: Futuris draws its
  pieces one by one, the farthest first (`futuris/layers.ts`); the owner missed the grid and the pieces behind at once.
- `update(dt, time)` returns true only if it wants the next frame too. **A world at rest must stop drawing** unless it is truly alive (rain, sea); a living world
  should be cheap per frame and honour `ctx.reducedMotion`.

## Budgets (the classic board, player's view; `scripts/look.mjs --stats`)
At most about 120 draw calls and 350,000 triangles in a place, half that for an object in a void; textures no larger than 2048; creation under about
400 ms of main-thread work on this machine (yield with `await` between big steps, `create` may be async). Merge static scenery by material
(`mergeGeometries` from three/examples/jsm/utils/BufferGeometryUtils.js), instance repeats, share materials. No allocation in `update`. No per-piece canvases:
share one texture per material. No second renderer, no post-processing passes unless the spec's look is impossible without, and then only on tier 'high'.
Use `ctx.tier` ('low' | 'mid' | 'high') to scale scenery and texture sizes.

## Quality bar
Better than the original in fidelity and performance, unmistakably the same place. Not homogenised: each world has its own light, materials, type, markers and sound.
Architectural precision; nothing cheap, glowy or generic. Restraint: the pieces and board come first and must stay the clearest thing on screen; the two sides
must be told apart at a glance, also by someone who is colour-blind. Follow the owner's corrections quoted in the specs: they are the most reliable guidance there is.
Drop storyline and narrative content.

`skin` must give readable text: at least 4.5:1 for `ink` and `soft` on `panel`, 3:1 for `accent` and both side colours on `panel`.

## Checking
`node scripts/look.mjs <id> <out.png> --scene=start|markers|custom|roll|setup [--theta --phi --radius] [--size=900x640] [--stats]` against the running dev server, then
look at the picture. Compare with the original's picture (`assets/front/world-*.webp`, `dist/el-cabeza-channel-*.jpg` at the repository root, or build and open the old page).
Look from the player's view, from above, from a low angle, close up, on a phone (390x844), with the custom board, and mid-roll. It renders in software: frame rates mean nothing there.

## Added since

- `object?(ray)` returns a thing in the room that can be touched (`{ id, label, act }`), asked only when the ray misses the board and pieces. `act` is `'rules' | 'worlds' | 'focus' | 'sound'` or a function. Labels are translated, so add them to `src/i18n/es.ts` and `vi.ts`.
- `onCarry?(id)`: a piece was picked up by hand before play.
- `crush?`: what a crushed Cabeza sets off, in the world's own material (`src/scene/crush.ts`: `Bits` that fly, bounce and lie still, `Stain` for a mark on the board, `Smoke`). The table starts it, runs it, and ends it when the crush is taken back. Each world has one (Cromo its own sparks); `tests/browser/crush.mjs` checks them. `onWin` follows in the same moment, so a world's own end must wait or stand aside.
- `onto?`: the targets the scene is drawn on, where that isn't the screen (`null`) alone: a painting's film, a mirror. Shaders are made ready for each; without it they are made again in the middle of play.
- `skin.plate: true` when words can't be read straight on the scene.
- The stage frees `root`, lights and their shadow maps, `scene.environment` and `scene.background` when a world is left. `pictureOf(target)` in the kit ties a render target to its texture.
- A world that draws at its own pace (a timer that calls `ctx.wake()`) no longer counts as slow.

## Wooden pieces

A world with `wooden: true` lets the player choose what its pieces are cut from. It asks `ctx.woods()` for every piece it makes and hands a chosen wood to `timberLook` (`src/scene/timber.ts`); with none chosen it uses its own. `Table.remake` makes one side's pieces anew when the choice changes. A new wood is one entry in `src/scene/woods.ts`, its name and origin in `src/i18n`, and a picture from `node scripts/woods.mjs`.
