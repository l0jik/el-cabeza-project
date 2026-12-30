import { stone } from '../../audio/kits';
import type { Voice } from '../../audio/voice';
import drags from './assets/drags.mp3';
import falls from './assets/falls.mp3';
import hits from './assets/hits.mp3';

/** Real stone in the open, and nothing else: the silence round it is part of it. */
export const voice: Voice = { substance: 'stone', pitch: 0.72, room: { seconds: 1.6, level: 0.24, tone: 0.3 }, ambience: 'none', kit: stone(hits, falls, drags) };
