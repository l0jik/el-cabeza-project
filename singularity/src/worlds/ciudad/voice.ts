import type { Cut, Far, Loop, Voice } from '../../audio/voice';
import afternoon from './assets/city-afternoon.mp3';
import golden from './assets/city-golden.mp3';
import morning from './assets/city-morning.mp3';
import night from './assets/city-night.mp3';
import overcast from './assets/city-overcast.mp3';
import honks from './assets/honks.mp3';

/** Where each horn is in its file: start and length in seconds. The last is a whole jam. */
const HORNS: readonly Cut[] = ([
  [0, 2.484], [2.834, 2.036], [5.22, 2.55], [8.12, 0.505], [8.975, 0.784], [10.109, 0.706], [11.165, 0.418], [11.933, 0.786], [13.069, 2.488], [15.907, 0.937],
  [17.194, 1.103], [18.648, 0.274], [19.272, 0.847], [20.469, 1.268], [22.088, 1.829],
] as const).map(([from, long]) => ({ url: honks, from, long }));
/** Drivers losing patience `often` times a minute; `near` is how close it gets. */
const horns = (often: number, answered: number, near = 0.2): Far => ({ what: HORNS, every: [30 / often, 90 / often], level: near, fade: 14, dull: [7000, 1900], wide: 0.85, answered });
const hour = (url: string, often: number, answered: number, near?: number): Loop => ({ url, level: 0.16, far: [horns(often, answered, near)] });

/** Real streets, one for each hour. */
export const voice: Voice = {
  substance: 'concrete', pitch: 0.95, room: { seconds: 1.1, level: 0.18, tone: 0.55 }, ambience: 'city',
  loop: { by: 'time', first: 'golden', of: {
    morning: hour(morning, 2.5, 0.15), afternoon: hour(afternoon, 5, 0.35), golden: hour(golden, 6, 0.4), overcast: hour(overcast, 3.5, 0.25), night: hour(night, 0.7, 0.05, 0.05),
  } },
};
