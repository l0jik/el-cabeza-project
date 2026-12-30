/** The store's measurements. One unit is about 5 cm; the board lies at y = 0 on a table 15 high. */
export const FLOOR = -15.375, CEIL = FLOOR + 82;
export const EAST = 430, BACK = -410, FRONT = 300;
/** Two broad aisles cross under the table; seven floor tiles to each side. */
export const TILE = 6.1, AISLE = 7 * TILE;
export const RUN = { depth: 20, height: 33, section: 24.4, pitch: 54, first: 52.5 } as const;
/** Ceiling lights: one to every six feet by eight. */
export const LAMP = { dx: 36.6, dz: 48.8, w: 24.4, d: 12.2 } as const;
export const FOG = { color: '#cbc3ad', near: 240, far: 1050 } as const;
