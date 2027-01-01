/** Drawn for this game on a 20-unit grid, one line weight, square ends: the same hand throughout. */
const P: Record<string, string> = {
  menu: 'M3 6h14M3 10h14M3 14h9',
  close: 'M5 5l10 10M15 5L5 15',
  back: 'M12 4l-6 6 6 6',
  next: 'M8 4l6 6-6 6',
  undo: 'M7 4L3 8l4 4M3 8h8.5a4.5 4.5 0 010 9H8',
  redo: 'M13 4l4 4-4 4M17 8H8.500a4.500 4.500 0 000 9H12',
  turn: 'M3 10.500l4.500 4.500L17 5.500',
  // The board seen from a player's seat, from above, and as a room.
  player: 'M6.500 5h7L17 15H3zM8.200 5L7 15M11.800 5L13 15M4.800 10h10.400',
  top: 'M4 4h12v12H4zM8 4v12M12 4v12M4 8h12M4 12h12',
  room: 'M3 8l7-4 7 4v9H3zM7 17v-5h6v5',
  focus: 'M10 3v2M10 15v2M3 10h2M15 10h2M7 10a3 3 0 106 0 3 3 0 10-6 0',
  world: 'M3 10a7 7 0 1014 0 7 7 0 10-14 0M3 10h14M10 3c2.500 2 2.500 12 0 14M10 3c-2.500 2-2.500 12 0 14',
  // A block with its grain, and the rings at its end.
  wood: 'M3 7l3-3h11l-3 3zM3 7h11v9H3zM14 7l3-3v9l-3 3M3 10.500c4-1.500 7 1 11 0M3 13.500c4-1.500 7 1 11 0',
  // A block tipping over its edge.
  rules: 'M4 16h12M4 16v-6h6v6M11.500 13.500l3.200-5.500-5.200-3',
  custom: 'M3 6h6M13 6h4M9 4v4M3 14h2M9 14h8M5 12v4M9 4h4v4H9M5 12h4v4H5',
  moves: 'M4 4h12M4 8h8M4 12h12M4 16h6',
  settings: 'M3 7h9M16 7h1M12 5v4h4V5zM3 13h1M8 13h9M4 11v4h4v-4z',
  sound: 'M3 8v4h3l4 3V5L6 8zM13 7.500c1.300 1.500 1.300 3.500 0 5M15.300 5.500c2.300 2.700 2.300 6.300 0 9',
  mute: 'M3 8v4h3l4 3V5L6 8zM13 8l4 4M17 8l-4 4',
  play: 'M6 4l10 6-10 6z',
  pause: 'M6 4v12M14 4v12',
  // The hours of a city: the sun coming up over the horizon, high, and going down; cloud; the moon.
  morning: 'M2.500 15.500h15M6.500 15.500a3.500 3.500 0 017 0M10 3v5M7.700 5.300L10 3l2.300 2.300M4 9.500l1.200 1.200M16 9.500l-1.200 1.200',
  afternoon: 'M6.500 10a3.500 3.500 0 107 0 3.500 3.500 0 10-7 0M10 2.500v1.800M10 15.700v1.800M2.500 10h1.800M15.700 10h1.800M4.700 4.700L6 6M14 14l1.300 1.300M15.300 4.700L14 6M6 14l-1.300 1.300',
  golden: 'M2.500 15.500h15M6 18h8M6.500 15.500a3.500 3.500 0 017 0M10 3v5M7.700 5.700L10 8l2.300-2.300M4 9.500l1.200 1.200M16 9.500l-1.200 1.200',
  overcast: 'M5.900 15.500h8.400a3.200 3.200 0 00.4-6.370A4.600 4.600 0 005.900 8a3.750 3.750 0 000 7.500z',
  night: 'M12.500 3.300a6.900 6.900 0 104.300 10.900A6 6 0 0112.500 3.300zM4.500 3v2.400M3.300 4.200h2.400',
  before: 'M5 4v12M15.500 4.500L8 10l7.500 5.500z',
  after: 'M15 4v12M4.500 4.500L12 10l-7.500 5.500z',
  stop: 'M5 5h10v10H5z',
  copy: 'M7 7h9v9H7zM4 13V4h9',
  check: 'M4 10.500l4 4L16 6',
  danger: 'M10 3l7.500 13.500h-15zM10 8v4M10 14v.600',
  eye: 'M2.500 10S5.500 5 10 5s7.500 5 7.500 5-3 5-7.500 5-7.500-5-7.500-5zM8 10a2 2 0 104 0 2 2 0 10-4 0',
  hide: 'M4 4l12 12M6 6.500C3.800 8 2.500 10 2.500 10s3 5 7.500 5c1.200 0 2.300-.300 3.200-.800M9 5.100c.300 0 .700-.100 1-.100 4.500 0 7.500 5 7.500 5s-.700 1.200-2 2.500',
  full: 'M4 8V4h4M12 4h4v4M16 12v4h-4M8 16H4v-4',
  star: 'M10 3l2.200 4.600 5 .700-3.600 3.500.900 5L10 14.400l-4.500 2.400.900-5L2.800 8.300l5-.700z',
  plus: 'M10 4v12M4 10h12',
  minus: 'M4 10h12',
  flag: 'M5 17V3M5 4h10l-2.500 3.500L15 11H5',
  dice: 'M4 4h12v12H4zM7.500 7.500h.010M12.500 7.500h.010M10 10h.010M7.500 12.500h.010M12.500 12.500h.010',
  save: 'M10 3v9M6 8.500l4 4 4-4M4 16h12',
  load: 'M10 13V4M6 7.500l4-4 4 4M4 16h12',
};
export type IconName = keyof typeof P;

export const Icon = ({ name, size = 20 }: { name: string; size?: number }) => (
  <svg class="icon" width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width={1.5} aria-hidden="true">
    <path d={P[name]} stroke-linejoin="miter" stroke-linecap="round" />
  </svg>
);
