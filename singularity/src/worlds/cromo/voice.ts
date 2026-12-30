import { steel } from '../../audio/kits';
import type { Voice } from '../../audio/voice';
import hits from './assets/hits.mp3';
import fanfare from './assets/fanfare.mp3';
import lost from './assets/lost.mp3';
import slides from './assets/slides.mp3';

/** Real steel, damped, in a small dark room. */
export const voice: Voice = { substance: 'metal', pitch: 0.92, room: { seconds: 0.6, level: 0.12, tone: 0.35 }, ambience: 'room', hushed: true, kit: steel(hits, slides, [fanfare, lost]) };
