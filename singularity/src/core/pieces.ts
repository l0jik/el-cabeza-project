import { allTurns } from './poses';
import type { PieceType } from './types';

/** Integer codes used by the search core; the order is arbitrary but fixed. */
export const PIECE_TYPES = [
  'cabeza', 'turrito', 'opa', 'flaco', 'chato', 'block1x3', 'block2x3',
  'codo', 'arcoChico', 'arcoAlto', 'arcoAncho', 'rayo', 'zeta',
  'hombro', 'cruce', 'zurdo', 'diestro', 'bota', 'block1x4',
] as const satisfies readonly PieceType[];

export const CABEZA = 0, TURRITO = 1, OPA = 2, ARCO_CHICO = 8, ARCO_ALTO = 9;
export const typeCode = (t: PieceType): number => PIECE_TYPES.indexOf(t);

export const PIECE_NAMES: Record<PieceType, { name: string; abbr: string }> = {
  cabeza: { name: 'Cabeza', abbr: 'C' },
  turrito: { name: 'Turrito', abbr: 'T' },
  opa: { name: 'Opa', abbr: 'O' },
  flaco: { name: 'Flaco', abbr: 'F' },
  chato: { name: 'Chato', abbr: 'Ch' },
  block1x3: { name: '1×3 Block', abbr: '1x3' },
  block1x4: { name: '1×4 Block', abbr: '1x4' },
  block2x3: { name: '2×3 Block', abbr: '2x3' },
  codo: { name: 'Codo', abbr: 'Co' },
  arcoChico: { name: 'Arco Chico', abbr: 'AC' },
  arcoAlto: { name: 'Arco Alto', abbr: 'AA' },
  arcoAncho: { name: 'Arco Ancho', abbr: 'AN' },
  rayo: { name: 'Rayo', abbr: 'Ra' },
  zeta: { name: 'Zeta', abbr: 'Ze' },
  hombro: { name: 'Hombro', abbr: 'Ho' },
  cruce: { name: 'Cruce', abbr: 'Cr' },
  zurdo: { name: 'Zurdo', abbr: 'Zu' },
  diestro: { name: 'Diestro', abbr: 'Di' },
  bota: { name: 'Bota', abbr: 'Bo' },
};

export interface Orientation { w: number; h: number; z: number; vox?: string }

/** Every way a shape can stand, the steadiest first. */
const everyWay = (vox: string): Orientation[] =>
  allTurns(vox)
    .sort((a, b) => b.ground - a.ground || a.h - b.h || a.w - b.w || (a.vox < b.vox ? -1 : 1))
    .map(({ w, h, z, vox: v }) => ({ w, h, z, vox: v }));

/** Every pose a piece may START a shuffled game in (all fit the two-row home band). */
export const ORIENTATIONS: Record<PieceType, readonly Orientation[]> = {
  flaco: [{ w: 1, h: 2, z: 1 }, { w: 2, h: 1, z: 1 }, { w: 1, h: 1, z: 2 }],
  turrito: [{ w: 1, h: 1, z: 1 }],
  cabeza: [{ w: 1, h: 1, z: 1 }],
  chato: [{ w: 1, h: 2, z: 2 }, { w: 2, h: 1, z: 2 }, { w: 2, h: 2, z: 1 }],
  opa: [{ w: 2, h: 2, z: 2 }],
  // Lying north-south these two are deeper than the two home rows, so the band rejects that at placement time.
  block1x3: [{ w: 1, h: 3, z: 1 }, { w: 3, h: 1, z: 1 }, { w: 1, h: 1, z: 3 }],
  block1x4: [{ w: 1, h: 4, z: 1 }, { w: 4, h: 1, z: 1 }, { w: 1, h: 1, z: 4 }],
  block2x3: [
    { w: 2, h: 3, z: 1 }, { w: 3, h: 2, z: 1 }, { w: 2, h: 1, z: 3 },
    { w: 1, h: 2, z: 3 }, { w: 3, h: 1, z: 2 }, { w: 1, h: 3, z: 2 },
  ],
  codo: [
    { w: 2, h: 1, z: 2, vox: '0,0,0;0,0,1;1,0,0' },
    { w: 2, h: 1, z: 2, vox: '0,0,0;1,0,0;1,0,1' },
    { w: 1, h: 2, z: 2, vox: '0,0,0;0,0,1;0,1,0' },
    { w: 1, h: 2, z: 2, vox: '0,0,0;0,1,0;0,1,1' },
    { w: 2, h: 2, z: 1, vox: '0,0,0;0,1,0;1,1,0' },
    { w: 2, h: 2, z: 1, vox: '0,0,0;1,0,0;1,1,0' },
    { w: 2, h: 2, z: 1, vox: '0,0,0;0,1,0;1,0,0' },
    { w: 2, h: 2, z: 1, vox: '0,1,0;1,0,0;1,1,0' },
  ],
  arcoChico: [
    { w: 3, h: 1, z: 2, vox: '0,0,0;0,0,1;1,0,1;2,0,0;2,0,1' },
    { w: 3, h: 2, z: 1, vox: '0,0,0;0,1,0;1,0,0;2,0,0;2,1,0' },
    { w: 3, h: 2, z: 1, vox: '0,0,0;0,1,0;1,1,0;2,0,0;2,1,0' },
  ],
  arcoAlto: [{ w: 3, h: 1, z: 3, vox: '0,0,0;0,0,1;0,0,2;1,0,2;2,0,0;2,0,1;2,0,2' }],
  arcoAncho: [
    { w: 4, h: 1, z: 2, vox: '0,0,0;0,0,1;1,0,1;2,0,1;3,0,0;3,0,1' },
    { w: 4, h: 2, z: 1, vox: '0,0,0;0,1,0;1,0,0;2,0,0;3,0,0;3,1,0' },
    { w: 4, h: 2, z: 1, vox: '0,0,0;0,1,0;1,1,0;2,1,0;3,0,0;3,1,0' },
  ],
  rayo: [
    { w: 3, h: 1, z: 2, vox: '0,0,0;1,0,0;1,0,1;2,0,1' },
    { w: 3, h: 1, z: 2, vox: '0,0,1;1,0,0;1,0,1;2,0,0' },
    { w: 3, h: 2, z: 1, vox: '0,0,0;1,0,0;1,1,0;2,1,0' },
    { w: 3, h: 2, z: 1, vox: '0,1,0;1,0,0;1,1,0;2,0,0' },
  ],
  zeta: [
    { w: 3, h: 1, z: 3, vox: '0,0,0;0,0,1;1,0,1;2,0,1;2,0,2' },
    { w: 3, h: 1, z: 3, vox: '0,0,1;0,0,2;1,0,1;2,0,0;2,0,1' },
    { w: 3, h: 1, z: 3, vox: '0,0,2;1,0,0;1,0,1;1,0,2;2,0,0' },
    { w: 3, h: 1, z: 3, vox: '0,0,0;1,0,0;1,0,1;1,0,2;2,0,2' },
  ],
  hombro: [
    { w: 2, h: 2, z: 2, vox: '0,0,0;0,0,1;0,1,0;1,0,0' },
    { w: 2, h: 2, z: 2, vox: '0,0,0;1,0,0;1,0,1;1,1,0' },
    { w: 2, h: 2, z: 2, vox: '0,0,0;0,1,0;0,1,1;1,1,0' },
    { w: 2, h: 2, z: 2, vox: '0,1,0;1,0,0;1,1,0;1,1,1' },
  ],
  cruce: [
    { w: 3, h: 2, z: 1, vox: '0,0,0;1,0,0;1,1,0;2,0,0' },
    { w: 3, h: 2, z: 1, vox: '0,1,0;1,0,0;1,1,0;2,1,0' },
    { w: 3, h: 1, z: 2, vox: '0,0,0;1,0,0;1,0,1;2,0,0' },
  ],
  zurdo: everyWay('0,0,0;1,0,0;0,0,1;0,1,1'),
  diestro: everyWay('0,0,0;0,0,1;1,0,0;1,1,0'),
  bota: everyWay('0,0,0;1,0,0;2,0,0;0,1,0'),
};
