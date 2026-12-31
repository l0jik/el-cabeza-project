# Project Singularity

El Cabeza / Cabeza Nova built again from nothing: the same game, rules, computer player and worlds, on a new foundation. The original in the folder above is untouched, and nothing here depends on it except the tests that compare the two.

```
npm install
npm run dev        # play at the address it prints
npm test
npm run build      # into dist/, any static host will do
npm run preview
npm run build:link # into dist-link/, in few files, for hosts that limit them
npm run build:app  # the Android app; needs the Android SDK and gradle
python3 scripts/refill-app.py  # without them: today's dist-link/ into the app in download/, one version up
```

Useful in the address: `?world=luna`, `?lang=es`, `?quality=low`, `?fps`, `?nova` (opens the rules).

## Where things are

| Folder | Holds |
|---|---|
| `src/core` | Rules and pieces. No browser, no drawing |
| `src/game` | A match: turns, undo, options, setting out, replays, threats |
| `src/ai` | The computer player, in a worker |
| `src/scene` | Canvas, camera, table, pieces in motion. Knows no particular world |
| `src/worlds` | Twenty looks, each loaded when visited, and `lacquer`, the table of the plain game. How to write one: `docs/WORLDS.md` |
| `src/interaction` | Pointer, touch, keys |
| `src/audio` | Sound, made in the browser or recorded; `credits.ts` lists every recording |
| `src/ui` | Everything that is not the board |
| `src/opening` | The first screen: the emblem until it is pressed, then the set arriving on a table of black lacquer, with sounds of its own. The emblem is recoloured from the original's `tools/splash/lib/logos.js`. Its music is arranged from CC0 recordings of single notes by `scripts/opening/arrange.py`: a swell for each game, something quiet that goes round for as long as the screen is up, and a close. Links with `?world=`, `?nova` or `?still` skip it |
| `src/app` | Joins the rest. `plain` in `settings.ts` is the bare game that El Cabeza, then Play, leads to |
| `android` | The Android app: one full-screen page served from inside the app, no permissions, no network. Installs beside the original's |

## Documents

- `docs/ASSESSMENT.md`: the old game examined, what was decided and why, phases
- `docs/FEATURES.md`: every feature of the old game, and how far it has come here
- `docs/TESTING.md`, `docs/PERFORMANCE.md`, `docs/AI.md`: what was checked and measured, and what was not
- `docs/spec/`: how the old game behaves, in detail

## Before it is published

The owner has confirmed the rights to the den's, the store's and the Parrish worlds' music and to the notes of the Parrish pieces. Two background recordings, the den's fireplace and Watermark's wind and birds, still have no licence on record. They are marked in `src/audio/credits.ts`.
