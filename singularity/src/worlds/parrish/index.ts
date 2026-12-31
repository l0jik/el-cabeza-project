/**
 * Parrish: one oil painting that moves, in two palettes. The wooden set is lit and
 * filmed as usual, then the whole picture is repainted. No sea, no ship, no terrace:
 * only colour, slow and leaning, with the board and the pieces painted into it.
 */
import '@fontsource/cinzel/latin-500.css';
import '@fontsource/cinzel/latin-700.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource/cormorant-garamond/latin-700.css';
import { Color, Matrix4, Vector3, type Material, type Mesh, type Object3D } from 'three';
import type { Layout } from '../../scene/layout';
import { castShadows, lamps, studio } from '../../scene/kit';
import { CUBE, SLAB } from '../../scene/layout';
import type { Voice } from '../../audio/voice';
import type { MarkerSkin, Skin, World, WorldContext, WorldScene } from '../../scene/world';
import { woodSet } from '../tienda/wood';
import { splash } from './crush';
import { ORINOCO, WATERMARK, type Look, type Rgb } from './looks';
import { Painter, SHOWN } from './painter';
import { Ripple } from './ripple';
import { orinoco, watermark } from './voice';

const FONTS = { display: "'Cinzel', 'Cormorant Garamond', serif", text: "'Cormorant Garamond', 'Palatino Linotype', Georgia, serif", title: { weight: 500, tracking: '0.08em', upper: true }, radius: 1 } as const;

/** The board says it is the board; pieces keep the 1 every solid thing writes. */
function markBoard(m: Material): void {
  if (m.userData['board']) return;
  m.userData['board'] = true;
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = function (s, r) { before.call(this, s, r); s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a = .75;'); };
  m.customProgramCacheKey = () => `${key}|board`;
}

function parrish(id: string, name: string, about: string, look: Look, skin: Skin, swatch: string[], marker: string, voice: Voice): World {
  return {
    id, name, about, wooden: true, sides: { dark: 'Walnut', light: 'Ash' }, skin: { ...skin, plate: true }, swatch, light: 'place', exposure: 1.15,
    camera: { pitch: 1.04, tallPitch: 1.0, maxPitch: 1.36 },
    voice,
    create: (ctx) => createParrish(ctx, look, marker),
  };
}

async function createParrish(ctx: WorldContext, look: Look, glsl: string): Promise<WorldScene> {
  const { scene, renderer } = ctx, camera = ctx.camera.camera;
  const tone = ([r, g, b]: Rgb) => new Color().setRGB(r, g, b, 'srgb');
  scene.environment = studio(renderer, tone(look.field[3]), tone(look.field[1]), [
    { color: tone(look.sun), level: 2.2, bearing: 40, height: 45, w: 7, h: 4 }, { color: tone(look.field[4]), level: 1, bearing: -110, height: 25, w: 8, h: 3 }, { color: tone(look.dawn), level: 0.9, bearing: 180, height: 14, w: 14, h: 2 },
  ], 0.06);
  const light = lamps({ ambient: look.ambient, hemisphere: look.hemisphere, key: look.key, fill: look.fill, back: look.back, from: [9.3, 10.8, 6.3], softness: 3 }, ctx.layout, ctx.shadowSize);
  ctx.rig.add(light);
  const wood = await woodSet(ctx.layout, ctx.rules, { tier: ctx.tier, woods: ctx.woods, floor: 0x120a08, select: look.select, halo: look.halo, brass: 0xe0983a, enamel: { colors: look.rings, broad: 0.08 } });
  const painter = new Painter(renderer, look, ctx.tier, ctx.reducedMotion);
  const ripple = new Ripple(look.ripple);
  scene.add(painter.sheet);
  wood.root.add(ripple.mesh);
  const claim = <T extends Object3D>(root: T): T => { root.traverse((o) => { const m = (o as Mesh).material; if (m) [m].flat().forEach(markBoard); }); return root; };
  claim(wood.root);

  const corners = Array.from({ length: 8 }, () => new Vector3());
  const measure = (l: Layout) => corners.forEach((c, i) => c.set((i & 1 ? 1 : -1) * (l.slabX / 2 + 0.1), i & 2 ? 4.4 * CUBE : -SLAB - 0.1, (i & 4 ? 1 : -1) * (l.slabZ / 2 + 0.1)));
  measure(ctx.layout);

  const before = new Matrix4();
  let layout = ctx.layout, shade = false, timer = 0, last = 0, moving = 0, wet = 0;

  return {
    root: wood.root, onto: [painter.film], pieces: 'solid', piece: wood.piece,
    marker: { glsl, tint: { dark: look.select, light: look.select }, weight: 2 } satisfies MarkerSkin,
    hole: (at, i) => claim(wood.hole(at, i)),
    gap: (at) => claim(wood.gap(at)),
    setBoard(l, rules) { layout = l; wood.setBoard(l, rules); measure(l); castShadows(light.key, l, ctx.shadowSize, 3); claim(wood.root); },
    onLand(step) { if (!ctx.reducedMotion && !step.crushes && ripple.land(step, layout)) ctx.wake(0.1); },
    crush: splash(ctx.reducedMotion, ctx.tier, look.splash),
    onCrush() { if (!ctx.reducedMotion) wet = 3; },
    /** The stage draws only the sheet; the scene itself is filmed here, when a painting is due. */
    update(dt, time) {
      const now = performance.now(), shadows = renderer.shadowMap;
      painter.judge(now - last);
      last = now;
      shade ||= shadows.needsUpdate;
      shadows.needsUpdate = false;
      // While paint is about it is painted as often as a piece that moves.
      wet = Math.max(0, wet - dt);
      if (ripple.update(dt) || wet || shade || !before.equals(camera.matrixWorld)) moving = now;
      before.copy(camera.matrixWorld);
      const busy = now - moving < 250;
      let painted = false;
      if (painter.painting && (busy || ctx.reducedMotion)) painter.finish();
      if (painter.painting) painter.carryOn();
      else if (painter.blank || painter.due(now, busy)) {
        camera.layers.set(0);
        scene.background = null;
        shadows.needsUpdate = shade;
        shade = false;
        painter.begin(scene, camera, corners, now, time);
        shadows.needsUpdate = false;
        if (busy || painter.blank || ctx.reducedMotion) painter.finish();
        painted = true;
      } else if (!busy && !ctx.reducedMotion) {
        // Nothing to do until the next painting: let the page rest.
        clearTimeout(timer);
        timer = window.setTimeout(() => ctx.wake(), painter.rest(now) - 8);
        camera.layers.set(SHOWN);
        // The pause says nothing about how fast this machine is.
        last = 0;
        return false;
      }
      camera.layers.set(SHOWN);
      // Without motion there is one painting for each change, and then stillness.
      return !(ctx.reducedMotion && painted);
    },
    dispose() {
      clearTimeout(timer);
      camera.layers.set(0);
      painter.sheet.removeFromParent();
      painter.sheet.geometry.dispose();
      painter.sheet.material.dispose();
      painter.dispose();
      wood.dispose(); ripple.dispose();
      // Its shadow map is a render target, which only the lamp itself lets go of.
      light.key.dispose();
    },
  };
}

/** A loose wash of colour inside a loaded, dark-edged stroke; a capture is a double frame with a cross. */
const paintMarker = (move: string, moveEdge: string, crush: string, crushEdge: string) => `
  vec3 c = mix(${move}, ${crush}, crush), e = mix(${moveEdge}, ${crushEdge}, crush);
  float d = sdBox(p, h * .92 - .04) - .04, i = sdBox(p, h * .58);
  float cross = min(abs(p.x * h.y - p.y * h.x), abs(p.x * h.y + p.y * h.x)) / length(h), in_ = step(i, 0.) * crush;
  float w = mix(.10, .13, hot), core = max(line(d, w), max(crush * line(i, .06), in_ * line(cross, .07))), rim = max(line(d, w + .06), max(crush * line(i, .11), in_ * line(cross, .13)));
  float wash = smoothstep(.01, -.03, d) * mix(.36, .62, hot);
  return vec4(mix(mix(c, e, rim * .9), c * 1.15, core), max(max(core, rim * .92), wash));`;

export const worlds: Record<string, World> = {
  orinoco: parrish('orinoco', 'Orinoco', 'A painting of air and light that never dries', ORINOCO, {
    page: '#0e1a3d', ink: '#1d2c5e', soft: '#4d5c8c', panel: '#f4ead5', line: '#cdb27a', accent: '#24418f', onAccent: '#f6e7c1', dark: '#5b3a2a', light: '#8a5a1e', ...FONTS, scheme: 'light',
  }, ['#7fb0dc', '#f3ead3', '#a38fae', '#24418f'], paintMarker('vec3(.04, .22, .95)', 'vec3(.01, .03, .13)', 'vec3(.80, .06, .03)', 'vec3(.12, .01, .01)'), orinoco),
  watermark: parrish('watermark', 'Watermark', 'The same painting by candlelight, in wine and umber', WATERMARK, {
    page: '#140405', ink: '#f1e2c4', soft: '#c9a78a', panel: '#3a0f14', line: '#7d4a34', accent: '#e3cb98', onAccent: '#3a0c12', dark: '#d9805a', light: '#eccf96', ...FONTS, scheme: 'dark',
  }, ['#2a090d', '#7a1420', '#61796f', '#e3cb98'], paintMarker('vec3(.85, .02, .04)', 'vec3(.03, .002, .004)', 'vec3(.92, .52, .10)', 'vec3(.03, .003, .004)'), watermark),
};
