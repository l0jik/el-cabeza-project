import type { Voice } from '../../audio/voice';
import muzak from './assets/muzak-1974.mp3';
import coupon from './assets/reel-2-coupon-gloss-reverie.mp3';
import twilight from './assets/reel-3-twilight-at-the-atrium.mp3';
import morning from './assets/reel-4-tuesday-morning-at-the-atrium.mp3';
import night from './assets/reel-5-tuesday-night-at-the-emporium.mp3';
import clearance from './assets/reel-6-midday-clearance-sale.mp3';

/** Tubes humming, shoppers and a till some aisles off, and a tape running slow in the ceiling. */
export const voice: Voice = {
  substance: 'wood', room: { seconds: 2.6, level: 0.22, tone: 0.35 }, ambience: 'store',
  music: { level: 0.45, through: 'ceiling', under: 0.8, gap: [4, 7], tracks: [
    { title: 'Coupon Gloss Reverie', url: coupon }, { title: 'Muzak, 1974', url: muzak }, { title: 'Twilight at the Atrium', url: twilight },
    { title: 'Tuesday Morning at the Atrium', url: morning }, { title: 'Tuesday Night at the Emporium', url: night }, { title: 'Midday Clearance Sale', url: clearance },
  ] },
};
