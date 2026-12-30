/** Four kinds of printed matter: one grid, four hands. */
import type { World } from '../../scene/world';
import { corporate } from './corporate';
import { mono } from './mono';
import { swiss } from './swiss';
import { typography } from './typography';

export const worlds: Record<string, World> = { swiss, corporate, mono, typography };
