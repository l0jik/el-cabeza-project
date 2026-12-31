/** Where the plain game is played: the wooden set on the black lacquer of the first screen, under the same lamp. There is nothing else here, and nothing else to hear. */
import '@fontsource/cinzel/latin-600.css';
import { Fog, Group } from 'three';
import { BLACK, furnish } from '../../opening/lacquer';
import { asideOf } from '../../scene/crush';
import type { World, WorldScene } from '../../scene/world';
import { blockLook, Board, pocket, sawn } from '../den/wood';
import { crush } from './crush';

/** Of what the polish shows on the first screen: enough to tell it is glass, too little to draw the eye from a move. */
const SHINE = 0.09;

const lacquer: World = {
  id: 'lacquer', name: 'Lacquer', about: 'The board, the pieces, and nothing else', apart: true,
  sides: { dark: 'Walnut', light: 'Ash' },
  skin: {
    page: '#060505', ink: '#f6dba0', soft: '#d6bd88', panel: '#100e0c', line: '#5d4a2b', accent: '#f6dba0', onAccent: '#1c1309', dark: '#6b432b', light: '#d3ab6d',
    display: "Cinzel, 'Hanken Grotesk Variable', serif", text: "'Hanken Grotesk Variable', system-ui, sans-serif", title: { weight: 600, tracking: '0.05em', upper: true }, radius: 3, scheme: 'dark',
  },
  swatch: ['#060505', '#e0b468'],
  light: 'place', tone: 'none', camera: { maxPitch: 1.4 },
  voice: { substance: 'wood', subdued: { level: 0.5, dull: 1900 } },
  create(ctx): WorldScene {
    const { tier, renderer } = ctx, root = new Group(), table = furnish(ctx.scene, renderer, tier, SHINE), board = new Board(renderer, tier);
    board.set(ctx.layout, ctx.rules);
    const haze = (ctx.scene.fog = new Fog(BLACK));
    root.add(board.root);
    return {
      root, pieces: 'solid', onto: [null, table.mirror],
      piece: (p) => blockLook(p, tier),
      crush: crush(ctx.reducedMotion, tier, { value: asideOf(table.lamp) }),
      setBoard: (l, r) => board.set(l, r),
      hole: (_at, i) => pocket(Math.floor(i / 2)),
      gap: () => sawn(),
      // Never seen: the plain game draws none.
      marker: { glsl: 'float d = sdBox(p, h - .13) - .035; return vec4(vec3(.88, .7, .4), line(d, .05) * smoothstep(0., .35, age));' },
      // The table is lost in the dark behind the board, from however far one looks.
      update() { const { radius } = ctx.camera.pose; haze.near = 1.09 * radius; haze.far = 2.1 * radius; },
      dispose() { table.dispose(); board.dispose(); },
    };
  },
};
export const worlds = { lacquer };
