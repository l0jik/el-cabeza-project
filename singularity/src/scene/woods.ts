/** The sixteen woods a wooden set can be cut from: what each looks like, in terms timber.ts knows how to draw. Lengths are in cubes. */
import type { Player } from '../core/types';

export interface Wood {
  id: string;
  name: string;
  /** The tree it comes from. */
  latin: string;
  from: string;
  /** Early wood, late wood, and the other colour the heartwood drifts to. */
  pale: string; deep: string; tone: string;
  /** How far it drifts, 0 to 1. */
  drift: number;
  /** Growth rings: how many to a cube, how plain, how sudden, how uneven; and where the heart of the tree lies. */
  rings: number; late: number; sharp: number; uneven: number; heart: readonly [number, number];
  /** How the grain wanders, across and how quickly along. */
  sway: number; along: number;
  /** Dark lines laid along some of the rings: colour, share of the rings, width as a part of a ring, strength. */
  ink?: { color: string; share: number; wide: number; full: number };
  /** Open vessels: width and length, share of the places they could be, colour, strength. */
  pore: { size: number; long: number; share: number; color: string; full: number };
  /** Fine lengthwise streaks. */
  fibre: number;
  /** Bands of grain leaning either way, and ripples across it: both catch the light as the piece turns. */
  ribbon?: number; curl?: { deep: number; rate: number };
  /** The rays cut through: the lace of leopardwood. */
  fleck?: { color: string; rim: string };
  /** The hieroglyphs of snakewood. */
  skin?: { color: string };
  /** Sawn from strips of cane pressed together, not from a trunk: width and thickness of a strip, how much they differ, and the joints of the cane: how far apart, their colour. */
  cane?: { wide: number; thick: number; vary: number; joint: number; color: string };
  /** How dark the end grain is against the sides, how shiny the finish. */
  end: number; rough: number; coat: number;
  /** The colour it has from across the room, for swatches and to tell two apart. */
  look: string;
}

export const WOODS: readonly Wood[] = [
  { id: 'gaboon', name: 'Gaboon Ebony', latin: 'Diospyros crassiflora', from: 'Gabon and Cameroon', pale: '#2f2620', deep: '#120d0b', tone: '#3a2a20', drift: 0.45, rings: 6, late: 0.5, sharp: 0.2, uneven: 0.8, heart: [-6, 2.4], sway: 0.14, along: 0.4,
    pore: { size: 0.012, long: 0.20, share: 0.40, color: '#050303', full: 0.7 }, fibre: 0.6, end: 0.7, rough: 0.34, coat: 0.7, look: '#1c1512' },
  { id: 'macassar', name: 'Macassar Ebony', latin: 'Diospyros celebica', from: 'Sulawesi', pale: '#6e4a32', deep: '#3a2317', tone: '#8a6446', drift: 0.55, rings: 11, late: 0.6, sharp: 0.3, uneven: 1.1, heart: [-7, 2.2], sway: 0.16, along: 0.3,
    ink: { color: '#120b08', share: 0.72, wide: 0.74, full: 0.96 }, pore: { size: 0.011, long: 0.18, share: 0.34, color: '#0d0705', full: 0.6 }, fibre: 0.4, end: 0.62, rough: 0.34, coat: 0.7, look: '#3b2418' },
  { id: 'wenge', name: 'Wenge', latin: 'Millettia laurentii', from: 'The Congo basin', pale: '#5b3d28', deep: '#22140c', tone: '#432c1c', drift: 0.4, rings: 17, late: 1, sharp: 0.12, uneven: 0.5, heart: [-8, 3], sway: 0.1, along: 0.35,
    pore: { size: 0.021, long: 0.33, share: 0.48, color: '#120a06', full: 0.75 }, fibre: 0.5, end: 0.62, rough: 0.5, coat: 0.3, look: '#38251a' },
  { id: 'ziricote', name: 'Ziricote', latin: 'Cordia dodecandra', from: 'Yucatán', pale: '#766450', deep: '#46382b', tone: '#584c42', drift: 0.7, rings: 5.4, late: 0.6, sharp: 0.3, uneven: 1.5, heart: [-1.9, 1.5], sway: 0.62, along: 0.5,
    ink: { color: '#0f0b09', share: 0.8, wide: 0.3, full: 0.95 }, pore: { size: 0.016, long: 0.18, share: 0.40, color: '#1a120d', full: 0.6 }, fibre: 0.35, end: 0.72, rough: 0.38, coat: 0.6, look: '#56452f' },
  { id: 'cocobolo', name: 'Cocobolo', latin: 'Dalbergia retusa', from: 'Pacific Central America', pale: '#925033', deep: '#5f2415', tone: '#ae7a48', drift: 0.85, rings: 7, late: 0.65, sharp: 0.3, uneven: 1.6, heart: [-2, 1.4], sway: 0.5, along: 0.42,
    ink: { color: '#1e0a07', share: 0.6, wide: 0.24, full: 0.92 }, pore: { size: 0.016, long: 0.22, share: 0.34, color: '#3a120a', full: 0.6 }, fibre: 0.3, end: 0.66, rough: 0.32, coat: 0.75, look: '#9a421c' },
  { id: 'bocote', name: 'Bocote', latin: 'Cordia gerascanthus', from: 'Mexico', pale: '#b08a52', deep: '#7b5c33', tone: '#957743', drift: 0.6, rings: 7, late: 0.5, sharp: 0.3, uneven: 1, heart: [-1.7, 1.2], sway: 0.44, along: 0.62,
    ink: { color: '#2a190d', share: 0.86, wide: 0.42, full: 0.92 }, pore: { size: 0.017, long: 0.20, share: 0.37, color: '#4a3118', full: 0.55 }, fibre: 0.32, end: 0.7, rough: 0.38, coat: 0.6, look: '#96713c' },
  { id: 'snakewood', name: 'Snakewood', latin: 'Brosimum guianense', from: 'Suriname', pale: '#834430', deep: '#5f2718', tone: '#98604a', drift: 0.5, rings: 5, late: 0.35, sharp: 0.2, uneven: 0.8, heart: [-5, 2], sway: 0.18, along: 0.5,
    skin: { color: '#1f0b07' }, pore: { size: 0.010, long: 0.12, share: 0.25, color: '#3f150b', full: 0.4 }, fibre: 0.36, end: 0.7, rough: 0.28, coat: 0.85, look: '#7d3420' },
  { id: 'padauk', name: 'African Padauk', latin: 'Pterocarpus soyauxii', from: 'West Africa', pale: '#98462a', deep: '#54200f', tone: '#a85f3a', drift: 0.8, rings: 4.5, late: 0.75, sharp: 0.2, uneven: 1.2, heart: [-4.5, 1.8], sway: 0.24, along: 0.35,
    pore: { size: 0.026, long: 0.42, share: 0.46, color: '#4a1409', full: 0.75 }, fibre: 0.55, ribbon: 0.28, end: 0.62, rough: 0.42, coat: 0.5, look: '#b03f1a' },
  { id: 'purpleheart', name: 'Purpleheart', latin: 'Peltogyne paniculata', from: 'The Guianas', pale: '#64384f', deep: '#3a1a2e', tone: '#785066', drift: 0.8, rings: 6, late: 0.7, sharp: 0.2, uneven: 1.2, heart: [-6, 2], sway: 0.18, along: 0.35,
    pore: { size: 0.015, long: 0.25, share: 0.40, color: '#33102a', full: 0.6 }, fibre: 0.5, ribbon: 0.3, end: 0.6, rough: 0.38, coat: 0.6, look: '#6f2c5b' },
  { id: 'bubinga', name: 'Bubinga', latin: 'Guibourtia tessmannii', from: 'Equatorial Africa', pale: '#8b5340', deep: '#652d21', tone: '#99684f', drift: 0.5, rings: 6.5, late: 0.4, sharp: 0.2, uneven: 0.9, heart: [-3, 1.6], sway: 0.36, along: 0.6,
    ink: { color: '#5a1f22', share: 0.55, wide: 0.2, full: 0.75 }, pore: { size: 0.014, long: 0.17, share: 0.46, color: '#3f150f', full: 0.55 }, fibre: 0.3, ribbon: 0.2, curl: { deep: 0.24, rate: 12 }, end: 0.64, rough: 0.36, coat: 0.65, look: '#944831' },
  { id: 'koa', name: 'Curly Koa', latin: 'Acacia koa', from: 'Hawaiʻi', pale: '#a9733f', deep: '#693d20', tone: '#bd8a50', drift: 0.7, rings: 4.6, late: 0.55, sharp: 0.3, uneven: 1.1, heart: [-3.4, 1.7], sway: 0.3, along: 0.4,
    ink: { color: '#4a2712', share: 0.4, wide: 0.24, full: 0.7 }, pore: { size: 0.019, long: 0.25, share: 0.39, color: '#4a2611', full: 0.6 }, fibre: 0.3, ribbon: 0.16, curl: { deep: 0.62, rate: 30 }, end: 0.66, rough: 0.34, coat: 0.75, look: '#a5672f' },
  { id: 'leopardwood', name: 'Leopardwood', latin: 'Roupala montana', from: 'Brazil', pale: '#7a4a33', deep: '#57301f', tone: '#835238', drift: 0.4, rings: 4, late: 0.3, sharp: 0.2, uneven: 0.6, heart: [-5, 2.4], sway: 0.16, along: 0.4,
    fleck: { color: '#c79c74', rim: '#4e2415' }, pore: { size: 0.014, long: 0.12, share: 0.29, color: '#3c1b10', full: 0.45 }, fibre: 0.28, end: 0.72, rough: 0.38, coat: 0.6, look: '#9a6446' },
  { id: 'zebrano', name: 'Zebrano', latin: 'Microberlinia brazzavillensis', from: 'Gabon', pale: '#c5a675', deep: '#a17c4c', tone: '#cbb083', drift: 0.4, rings: 10, late: 0.45, sharp: 0.3, uneven: 1, heart: [-8, 2.6], sway: 0.2, along: 0.42,
    ink: { color: '#3d2415', share: 0.92, wide: 0.4, full: 0.88 }, pore: { size: 0.021, long: 0.36, share: 0.41, color: '#6b4726', full: 0.6 }, fibre: 0.32, ribbon: 0.16, end: 0.72, rough: 0.42, coat: 0.5, look: '#ad8757' },
  { id: 'olivewood', name: 'Olivewood', latin: 'Olea europaea', from: 'The Mediterranean', pale: '#cba970', deep: '#a07a43', tone: '#b99058', drift: 0.7, rings: 6, late: 0.5, sharp: 0.3, uneven: 1.6, heart: [-1.6, 1.3], sway: 0.85, along: 0.75,
    ink: { color: '#5a3a1c', share: 0.62, wide: 0.26, full: 0.8 }, pore: { size: 0.009, long: 0.08, share: 0.29, color: '#8a622f', full: 0.35 }, fibre: 0.24, curl: { deep: 0.16, rate: 14 }, end: 0.76, rough: 0.36, coat: 0.65, look: '#c0975a' },
  { id: 'yellowheart', name: 'Yellowheart', latin: 'Euxylophora paraensis', from: 'The Amazon', pale: '#c39c4c', deep: '#94702c', tone: '#d2b064', drift: 0.8, rings: 5, late: 0.7, sharp: 0.2, uneven: 1.2, heart: [-5, 2], sway: 0.2, along: 0.35,
    pore: { size: 0.016, long: 0.30, share: 0.37, color: '#9a6a1c', full: 0.5 }, fibre: 0.42, ribbon: 0.24, end: 0.74, rough: 0.36, coat: 0.65, look: '#dba93a' },
  { id: 'bamboo', name: 'Moso Bamboo', latin: 'Phyllostachys edulis', from: 'China', pale: '#c9a263', deep: '#a57b41', tone: '#d3b077', drift: 0.3, rings: 3, late: 0, sharp: 0.3, uneven: 0.4, heart: [-9, 3], sway: 0.03, along: 0.2,
    cane: { wide: 0.31, thick: 0.105, vary: 0.2, joint: 2.1, color: '#6b4320' }, pore: { size: 0.018, long: 0.9, share: 0.6, color: '#7a5026', full: 0.7 }, fibre: 0.62, end: 0.8, rough: 0.38, coat: 0.6, look: '#d2ab68' },
];

/** A wood by its id, or null for the set a world comes with. */
export type WoodId = string | null;
export type Woods = Readonly<Record<Player, WoodId>>;
export const OWN_WOODS: Woods = { dark: null, light: null };
export const woodById = (id: WoodId | undefined): Wood | null => WOODS.find((w) => w.id === id) ?? null;
