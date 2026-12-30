import { stabs } from '../../audio/kits';
import type { Voice } from '../../audio/voice';
import evening from './assets/evening.mp3';
import naSeas from './assets/na-seas.mp3';
import omNhau from './assets/om-nhau-vinh-cuu.mp3';
import sung from './assets/stabs.mp3';
import dodheanta from './assets/soundtrack-orinoco.mp3';

/** Every piece sings, the bigger the deeper, in a long hall; the song stays well behind it. */
const both: Voice = { substance: 'wood', pitch: 0.92, room: { seconds: 4.2, level: 0.55, tone: 0.45 }, ambience: 'wind', kit: stabs(sung) };
export const orinoco: Voice = { ...both, music: { level: 0.35, under: 0.5, gap: [2, 3], tracks: [{ title: 'Dodhéanta an Ghrian', url: dodheanta }] } };
export const watermark: Voice = { ...both, loop: { url: evening, level: 0.1, long: true }, music: { level: 0.35, under: 0.7, gap: [3, 3], tracks: [{ title: 'Ôm Nhau Vĩnh Cửu', url: omNhau }, { title: 'Ná seas ag mo uaigh is ná goil', url: naSeas }] } };
