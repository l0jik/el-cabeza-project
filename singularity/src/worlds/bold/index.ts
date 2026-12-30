/** Four looks that say it loudly: De Stijl, Brutalism, Neo-Brutalism, and the three schools in one machine. */
import type { World } from '../../scene/world';
import { brutalist } from './brutalist';
import { destijl } from './destijl';
import { fusion } from './fusion';
import { neobrutalist } from './neobrutalist';

export const worlds: Record<string, World> = { destijl, brutalist, neobrutalist, fusion };
