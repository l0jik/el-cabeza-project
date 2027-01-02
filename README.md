# El Cabeza

A two-player abstract board game of rolling and tipping blocks, played in
the browser in several worlds (themes): Standard (a 1975 den), Futuris,
Cromo, Lluvia, Tienda (a 1970s department store), the Theme Lab, and
**Nova**, which strings the den, the store and Futuris together into a story.

**There are two versions in this repository.** The new one, built again from
nothing, is in [`singularity/`](singularity/README.md); what follows here is
about the older one.

Live: <https://l0jik.github.io/el-cabeza-project/new/> is the new version;
<https://l0jik.github.io/el-cabeza-project/> has both, and says which is
which. <https://l0jik.github.io/el-cabeza-project/story/> is the link to send
for the older one's story. Of the older one each world is a page of its own
(`el-cabeza-nova.html?scene=revelation` and `?scene=glutts` jump to two of
the story's scenes).

## Layout

| Directory | What's in it |
|---|---|
| `engine/` | Rules, board geometry, piece shapes, the AI (run in a Web Worker). Pure, no DOM. |
| `chassis/` | The shared React component (`ElCabeza3D.jsx`): game state, camera, input, the Three.js scene, the dock; plus the phone layout and the rules cards. |
| `themes/` | One module per world (look, sound, ambient effects, menus) and the subsystems they share. |
| `apps/` | One entry per page: a chassis plus a theme (`unified.jsx` is Nova). |
| `assets/` | Recordings, photographs and textures, with sources in `*/src/`. |
| `tools/` | The scripts that make the processed assets from their sources. |
| `tests/` | Node smoke tests (`*.smoke.mjs`) and Playwright end-to-end tests (`e2e-*.mjs`). |
| `site/` | The website's first page, with both versions (`tools/site.mjs` puts the site together). |
| `build/` | `build.js`: the pages bundled (esbuild) into `dist/`, each page's script beside it and the code they share in shared chunks. `npm run size` (`-- --android`): what an app of the game would weigh. |

## Commands

```sh
npm ci
npm run build          # dist/el-cabeza-*.html (+ the files beside them)
npm run test:engine    # fast Node checks (seconds)
npm run test:e2e       # build, then every browser test (tests/run-e2e.mjs; long)
node tests/run-e2e.mjs e2e-story e2e-den   # just some of them
```

Pushing to `main` or the working branch deploys the older version's `dist/`
to GitHub Pages (`.github/workflows/deploy-pages.yml`), after the engine
tests pass, and with it the new version as it last passed all of its checks.

## Docs

- `ARCHITECTURE.md`: the layers and the theme plugin interface.
- `PROJECT_MEMORY.md`: the index of the design notes (`docs/memory/`): the decisions, the history and the pitfalls.
- `SINGULARITY_DESIGN.md`: the Singularity sequence.
- `AUDIT.md`: the 2026-10 codebase audit and what's left from it.
