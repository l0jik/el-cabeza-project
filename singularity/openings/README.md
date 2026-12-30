# Openings

The opening screen as it was chosen (the wooden set climbing onto its board on a plain floor), with three ways to tell of Cabeza Nova. Not part of the game yet: once one is chosen it moves into `src/` and this folder goes.
Build with `npx vite build -c openings/vite.config.ts` (into `dist-openings/`).
The music is written in `swell.ts` and kept as recordings in `music/`; `node openings/write-swell.mjs` makes them again (after any change to it, or to when a scene ends).
