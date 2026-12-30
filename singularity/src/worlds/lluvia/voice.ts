import type { Voice } from '../../audio/voice';
import rain from './assets/rain.mp3';

/** Rain far below, slow chords in the air, and a single string from a window across the street. */
export const voice: Voice = {
  substance: 'glass', pitch: 0.9, room: { seconds: 4.2, level: 0.3, tone: 0.35 }, ambience: 'rain',
  loop: { url: rain, level: 0.07 },
  far: [{ what: 'pad', every: [7.5, 7.5], wide: 0.3 }, { what: 'strings', every: [24, 52], wide: 0.6 }],
};
