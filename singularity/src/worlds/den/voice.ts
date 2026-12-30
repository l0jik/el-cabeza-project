import type { Track, Voice } from '../../audio/voice';
import fire from './assets/fire.mp3';
import dangerous from './assets/record-dangerous-dashing.mp3';
import interesting from './assets/tape-interesting-plus.mp3';
import chef from './assets/tape-late-night-chef.mp3';
import parse from './assets/tape-parse.mp3';
import permafrost from './assets/tape-permafrost-in-your-bed.mp3';
import longest from './assets/tape-the-longest-song.mp3';

const tape = (title: string, by: string, url: string): Track => ({ title, by, url, on: '8-track' });

/** The fire, the clock on the wall, and the stereo console with its one record and five tapes. */
export const voice: Voice = {
  substance: 'wood', room: { seconds: 0.6, level: 0.22, tone: 0.5 }, ambience: 'room',
  loop: { url: fire, level: 0.2 }, clock: true,
  music: { level: 0.24, under: 0.4, shuffle: true, gap: [2, 4], tracks: [
    { title: 'Dangerous Dashing', by: 'influentialdistortion257', url: dangerous, on: 'Record player' },
    tape('Interesting Plus', 'Charlie C. & the Fresh Heaven Denizens', interesting), tape('Late Night Chef the Ultimate Grilling Machine', 'Weiss Haus Trio', chef),
    tape('The Longest Song', 'Seven Minutes of Euphoria', longest), tape('Permafrost in your Bed', 'Subtle Silence Serenity', permafrost), tape('Parse', 'Rudimentary Pennies', parse),
  ] },
};
