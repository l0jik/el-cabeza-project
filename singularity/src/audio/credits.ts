/** Every recording that is played, who made it and on what terms, as recorded when it was collected. Shown under About. */
export interface Credit {
  /** Ids of the worlds it is heard in. */
  worlds: readonly string[];
  /** What it is, in a word or two. */
  what: string;
  /** Its own title, where the terms ask for it or it is a piece of music. */
  title?: string;
  by: string;
  licence: string;
  link?: string;
}

const CC0 = 'CC0 1.0', OWNER = 'Used with permission';
const sound = (n: number): string => `https://freesound.org/s/${n}/`;
/** Short enough recordings of one kind and one licence share a line. */
export const CREDITS: readonly Credit[] = [
  { worlds: [], what: 'Music of the first screen, arranged from single notes', by: 'Versilian Studios, Ivy Audio (versilian-studios.com)', licence: CC0 },
  { worlds: ['cromo'], what: 'Steel', by: 'j1987, kyles, Nox_Sound, deerlord, Pól (freesound.org)', licence: CC0 },
  { worlds: ['cromo'], what: 'Horns and chimes at the end of a game, arranged from single notes', by: 'Versilian Studios, Ivy Audio (versilian-studios.com)', licence: CC0 },
  { worlds: ['monolith'], what: 'Stone', by: 'vestibule-door, Nox_Sound, jackthemurray, magnuswaker, betchkal, Fission9, PostProdDog, Tim_Verberne (freesound.org)', licence: CC0 },
  { worlds: ['noir'], what: 'Rain', by: 'kyles, craigsmith (freesound.org)', licence: CC0 },
  { worlds: ['noir'], what: 'Sirens and thunder', by: 'craigsmith (freesound.org)', licence: CC0 },
  { worlds: ['noir'], what: 'Car engine, looped and pitched', title: '1951 Mercury-Idle and Throttle', by: 'lonemonk', licence: 'CC BY 4.0', link: sound(62566) },
  { worlds: ['noir'], what: 'Car tyres', by: 'Breviceps (freesound.org)', licence: CC0 },
  { worlds: ['ciudad'], what: 'Traffic, mixed and looped', title: 'NYC_street leve02l', by: 'gezortenplotz', licence: 'CC BY 3.0', link: sound(44796) },
  { worlds: ['ciudad'], what: 'A busy street, mixed and looped', title: 'street scene 3', by: 'saphe', licence: 'CC BY 4.0', link: sound(173955) },
  { worlds: ['ciudad'], what: 'A street at work, mixed and looped', title: 'street scene 1', by: 'saphe', licence: 'CC BY 4.0', link: sound(150993) },
  { worlds: ['ciudad'], what: 'Park, high street, birds and wind', by: 'yonts, jormarp, kvgarlic, felix.blume (freesound.org)', licence: CC0 },
  { worlds: ['ciudad'], what: 'Crickets and a restaurant', by: 'Lisa Redfern, stephan (soundbible.com)', licence: 'Public domain' },
  { worlds: ['ciudad'], what: 'Gridlock and horns', by: 'TRP, eyesplice, craigsmith, jasonlee3071, wanaki, DeVern, Brett+Butter, mudflea2, keweldog, Legnalegna55 (freesound.org)', licence: CC0 },
  { worlds: ['lluvia'], what: 'Rain', by: 'Made for this game', licence: 'Own work' },
  { worlds: ['den'], what: 'Fireplace', title: 'Aachen burning fireplace crackling fire', by: 'freesound_community', licence: 'Licence not recorded; to be confirmed' },
  { worlds: ['den'], what: 'Record', title: 'Dangerous Dashing', by: 'influentialdistortion257 (Suno)', licence: OWNER },
  { worlds: ['den'], what: 'Tape', title: 'Interesting Plus', by: 'Charlie C. & the Fresh Heaven Denizens', licence: OWNER },
  { worlds: ['den'], what: 'Tape', title: 'Late Night Chef the Ultimate Grilling Machine', by: 'Weiss Haus Trio', licence: OWNER },
  { worlds: ['den'], what: 'Tape', title: 'The Longest Song', by: 'Seven Minutes of Euphoria', licence: OWNER },
  { worlds: ['den'], what: 'Tape', title: 'Permafrost in your Bed', by: 'Subtle Silence Serenity', licence: OWNER },
  { worlds: ['den'], what: 'Tape', title: 'Parse', by: 'Rudimentary Pennies', licence: OWNER },
  { worlds: ['tienda'], what: 'Shop music', title: 'Mall of 1974: Third Floor Spending Spree', by: 'Internet Archive, item MallMusicMuzakMallOf1974', licence: OWNER, link: 'https://archive.org/details/MallMusicMuzakMallOf1974' },
  { worlds: ['tienda'], what: 'Shop music', title: 'Coupon Gloss Reverie; Twilight at the Atrium; Tuesday Morning at the Atrium; Tuesday Night at the Emporium; Midday Clearance Sale', by: 'Maker not recorded', licence: OWNER },
  { worlds: ['orinoco', 'watermark'], what: 'Notes of the pieces', by: 'Maker not recorded', licence: OWNER },
  { worlds: ['orinoco'], what: 'Song', title: 'Dodhéanta an Ghrian', by: 'Maker not recorded', licence: OWNER },
  { worlds: ['watermark'], what: 'Song', title: 'Ôm Nhau Vĩnh Cửu; Ná seas ag mo uaigh is ná goil', by: 'Maker not recorded', licence: OWNER },
  { worlds: ['watermark'], what: 'Wind and birds', title: 'forest wind and birds', by: 'freesound_community', licence: 'Licence not recorded; to be confirmed' },
];
