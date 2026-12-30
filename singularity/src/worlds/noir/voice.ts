import type { Voice } from '../../audio/voice';
import engine from './assets/car-engine.mp3';
import tyres from './assets/car-tyres.mp3';
import rain from './assets/rain.mp3';
import siren1 from './assets/siren-1.mp3';
import siren2 from './assets/siren-2.mp3';
import thunder from './assets/thunder-1.mp3';

/** Rain on stone, a typewriter under the fingers, and now and then the city: a V8 on a wet street, a siren, thunder. */
export const voice: Voice = {
  substance: 'stone', pitch: 0.92, manner: 'typewriter', room: { seconds: 1.6, level: 0.2, tone: 0.3 }, ambience: 'rain',
  loop: { url: rain, level: 0.19 },
  far: [
    { what: [[{ url: engine }, { url: tyres }]], every: [22, 60], level: 0.2, fade: 8, dull: [5200, 900], wide: 0.85, passes: [7, 12] },
    { what: [{ url: siren1 }, { url: siren2 }], every: [55, 120], level: 0.1, fade: 9, dull: [2800, 1300], wide: 0.7 },
    { what: [{ url: thunder }], every: [80, 200], level: 0.36, fade: 6, dull: [3600, 1400], wide: 0.4 },
  ],
};
