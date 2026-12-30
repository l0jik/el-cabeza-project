/**
 * The den, on a wet night in 1975. The lamps are on and the fire is going; the board lies on a
 * mosaic coffee table in a sunken conversation pit. Light is warm, comes from where the lamps
 * are, and stays where it is while you walk round.
 */
import '@fontsource-variable/fraunces/full.css';
import { AmbientLight, Color, DirectionalLight, Frustum, Group, HemisphereLight, Matrix4, Mesh, PMREMGenerator, Scene, Sphere, Vector3 } from 'three';
import type { Ruleset } from '../../core/types';
import type { Step } from '../../game/match';
import { castShadows, LEGACY } from '../../scene/kit';
import type { Layout } from '../../scene/layout';
import type { World, WorldScene } from '../../scene/world';
import { CEIL, FLOOR, LAMPS, PIT, RX, RZ, SWAGS } from './light';
import { house, pit, stepAside } from './room';
import { flames, glows, hands, picture, pictures, roomMaterial, wetGlass, type Mood } from './surfaces';
import { CoffeeTable, tableWidth } from './table';
import { blockLook, Board, Dust, pocket, sawn } from './wood';
import fireside from './assets/fire.opus';
import sheet from './assets/table.webp';

const den: World = {
  id: 'den', name: 'The Den',
  about: 'A wet night in 1975: the fire, the lamps, the game',
  sides: { dark: 'Walnut', light: 'Ash' },
  skin: {
    plate: true,
    page: '#1a120b', ink: '#2b1d12', soft: '#6b5338', panel: '#f3e7cd', line: '#d3bf98', accent: '#b0461a', onAccent: '#fff4e2',
    dark: '#4a2c1c', light: '#a5742c',
    display: "'Fraunces Variable', Georgia, serif", text: "'Hanken Grotesk Variable', system-ui, sans-serif",
    title: { weight: 800, tracking: '0.01em' }, radius: 8, scheme: 'light',
  },
  swatch: ['#3a2415', '#c0632c', '#d3a13b', '#6b7536'],
  light: 'place', exposure: 1.15,
  camera: {
    pitch: 0.98, tallPitch: 0.9, maxPitch: 1.42, zoomMin: 5, clearance: 0.6,
    free: { reach: 70, low: -6, high: 30, zoomMax: 140 }, room: { radius: 118, pitch: 0.78 },
    walls: { x: RX - 9, z: RZ - 9, low: PIT + 1.5, high: CEIL - 4.2 },
  },
  voice: { substance: 'wood', room: { seconds: 0.6, level: 0.22, tone: 0.5 }, ambience: 'room', loop: { url: fireside, level: 0.12 } },

  async create(ctx): Promise<WorldScene> {
    const { tier, renderer } = ctx, root = new Group(), rooms = new Group(), time = { value: 8 }, mood: Mood = { dim: { value: 1 }, fire: { value: 1 } };
    ctx.scene.background = new Color(0x0b0704);
    const [map, lid] = await Promise.all([pictures(tier === 'low' ? 256 : 512, tier === 'low' ? 2 : 8), picture(sheet)]);
    const material = roomMaterial(map, mood), fixed = await house(material), sunk = new Group();
    sunk.add(rooms);
    root.add(sunk);
    const place = (o: Mesh, side: string) => { o.userData['side'] = side; rooms.add(o); return o; };
    for (const [side, m] of fixed.meshes) place(m, side);
    place(flames(0, FLOOR + 3.6, -RZ + 3.2, tier === 'low' ? 2 : 4, time, mood), 'wallN');
    const window = place(wetGlass(48, 40, time, mood), 'wallE'), [long, short] = hands(material);
    window.position.set(RX + 0.3, FLOOR + 20, 0);
    for (const [i, h] of [short, long].entries()) place(h, 'wallN').position.set(0, FLOOR + 34, -RZ + 5.62 + i * 0.04);
    rooms.add(glows([
      ...SWAGS.map((l) => ({ at: l.at, size: 26, color: 0xff8c30, level: 0.9 })),
      ...LAMPS.slice(2, 5).map((l) => ({ at: new Vector3(l.at.x, l.at.y + 3, l.at.z), size: 24, color: 0xffa04a, level: 0.55 })),
      { at: new Vector3(66, FLOOR + 29, -31), size: 18, color: 0xffb060, level: 0.6 },
      { at: new Vector3(0, FLOOR + 8, -RZ + 6), size: 40, color: 0xff6418, level: 0.75, fire: true },
    ], mood));

    // The two globes over the pit light the board, one stronger; the room itself gives the rest.
    const key = new DirectionalLight(0xffe2bd, 1.05 * LEGACY), other = new DirectionalLight(0xffc894, 0.3 * LEGACY), sky = new HemisphereLight(0xffe0bc, 0x4a2c18, 0.07 * LEGACY), air = new AmbientLight(0xffe6cc, 0.02 * LEGACY);
    key.position.set(11, 15, 8); other.position.set(-12, 14, -10);
    root.add(key, other, sky, air);
    const lights = [key, other, sky, air].map((l) => [l, l.intensity] as const);

    const board = new Board(renderer, tier), table = new CoffeeTable(lid, tier, time);
    const dust = new Dust();
    root.add(board.root, dust.mesh);
    sunk.add(table.root);

    let half = 0, wide = 0, building = 0, gone = false, layout = ctx.layout;
    const dig = async (width: number): Promise<void> => {
      const turn = ++building, made = await pit(material, fixed.blocks, width);
      if (gone || turn !== building) { for (const m of made.meshes.values()) m.geometry.dispose(); return; }
      for (const o of [...rooms.children]) if (o.userData['dug']) { o.removeFromParent(); (o as Mesh).geometry.dispose(); }
      for (const [side, m] of made.meshes) place(m, side).userData['dug'] = true;
      half = made.half;
      ctx.wake();
    };
    const setBoard = (now: Layout, rules: Ruleset) => {
      layout = now;
      board.set(now, rules);
      table.set(now);
      const width = tableWidth(now);
      for (const [l, size] of [[key, ctx.shadowSize], [other, ctx.shadowSize / 2]] as const) castShadows(l, now, size, l === key ? 2.2 : 3, width * 0.62);
      if (width !== wide) { wide = width; return dig(width); }
      return Promise.resolve();
    };
    await setBoard(ctx.layout, ctx.rules);

    // Lacquer and glaze reflect the room itself.
    const mirror = new Scene(), gen = new PMREMGenerator(renderer);
    mirror.background = new Color(0x120a05);
    mirror.add(rooms);
    const target = gen.fromScene(mirror, 0.012, 0.5, 300, { size: tier === 'low' ? 128 : 256, position: new Vector3(0, 2, 0) });
    gen.dispose();
    sunk.add(rooms);
    ctx.scene.environment = target.texture;
    ctx.scene.environmentIntensity = 0.8;

    // What moves by itself, and where it is: it only asks for frames while it can be seen.
    const alive = [new Sphere(new Vector3(0, FLOOR + 9, -RZ + 3), 9), new Sphere(new Vector3(RX, FLOOR + 20, 0), 26)], view = new Frustum(), m4 = new Matrix4();
    let focus = 0, goal = 0, glow = 0, tint = new Color(0xffffff), minute = -1;
    const tell = (): void => {
      const d = new Date(), m = d.getMinutes() + d.getSeconds() / 60;
      if (d.getMinutes() === minute) return;
      minute = d.getMinutes();
      long.rotation.z = (-m / 30) * Math.PI; short.rotation.z = (-(d.getHours() % 12) - m / 60) * (Math.PI / 6);
      ctx.wake();
    };
    tell();
    const clock = setInterval(tell, 5000);

    const winning = { dark: new Color(0xff9a50), light: new Color(0xffe2a0) }, plain = new Color(0xffe2bd);
    return {
      root, pieces: 'solid',
      piece: (p) => blockLook(p, tier),
      setBoard: (l, r) => { void setBoard(l, r); },
      hole: (_at, i) => pocket(Math.floor(i / 2)),
      gap: () => sawn(),
      marker: {
        animated: !ctx.reducedMotion,
        // Gold let into the wood between two dark lines, with a slow throb of lamplight round it; a crushing move is red and doubled.
        glsl: `
          float beat = ${ctx.reducedMotion ? '.55' : '.5 - .5 * cos(time * 5.4636)'}, k = smoothstep(0., .35, age), d = sdBox(p, h - .13) - .035, in2 = sdBox(p, h * .5) - .02;
          vec3 gold = mix(vec3(.84, .43, .045), vec3(1., .66, .16), max(hot, beat * .6)), red = mix(vec3(.6, .035, .012), vec3(.95, .11, .04), max(hot, beat * .5)), c = mix(gold, red, crush), ink = vec3(.016, .006, .002);
          float inlay = line(d, .085), edge = line(d, .165), second = crush * line(in2, .085), second2 = crush * line(in2, .16);
          float halo = exp(-abs(d) * 7.) * (.25 + .4 * beat + .3 * hot) * k, fill = smoothstep(.01, -.01, d) * mix(.2, .5, hot);
          float dark = max(edge, second2) * .9, bright = max(inlay, second), a = max(max(dark, bright), max(halo, fill));
          return vec4(mix(mix(c, ink, dark), c, bright), a);`,
        arrow: { dark: 0xf0b23a, light: 0xfff0cc },
      },
      update(dt) {
        const { camera } = ctx.camera;
        time.value += dt;
        const t = time.value;
        mood.fire.value = 0.92 + 0.07 * Math.sin(t * 7.3) + 0.06 * Math.sin(t * 13.1 + 1.3) + 0.05 * Math.sin(t * 2.1);
        stepAside(rooms, camera, half);
        let busy = table.shades.update(dt);
        if (dust.update(dt)) busy = true;
        if (focus !== goal || glow > 0) {
          focus = Math.abs(goal - focus) < 0.004 ? goal : focus + (goal - focus) * (1 - Math.exp(-dt * (ctx.reducedMotion ? 20 : 4)));
          glow = Math.max(0, glow - dt / 2.6);
          const e = focus * focus * (3 - 2 * focus), lift = Math.sin(Math.PI * glow) ** 2;
          mood.dim.value = 1 - 0.93 * e;
          table.focus = e;
          sunk.position.y = -0.55 * e;
          key.color.copy(plain).lerp(tint, lift * 0.8);
          for (const [l, level] of lights) l.intensity = level * (1 + 0.45 * lift) * (l === key ? 1 : 1 - 0.25 * e);
          if (goal !== focus || lift === 0) ctx.reshade();
          busy = true;
        }
        view.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        return busy || (!ctx.reducedMotion && focus < 0.5 && alive.some((s) => view.intersectsSphere(s)));
      },
      onPieces: (pieces) => table.shades.pieces(pieces, layout, 'now'),
      onCarry: (id) => table.shades.lift(id),
      onLift(step: Step) { table.shades.lift(step.id); for (const p of step.pushes) table.shades.lift(p.id); },
      onLand(step: Step) { table.shades.pieces(step.after, layout, 'soon'); },
      onCrush(step) { if (ctx.reducedMotion) return; const [x, , z] = layout.rest(step.to); dust.puff(x, z); ctx.wake(1); },
      onWin(winner) { tint = winning[winner]; glow = 1; ctx.wake(3); },
      setFocus(on) { goal = on ? 1 : 0; ctx.wake(1.5); },
      dispose() {
        gone = true;
        clearInterval(clock);
        for (const o of rooms.children) { const m = o as Mesh; m.geometry.dispose(); if (m.material !== material) (m.material as typeof material).dispose(); }
        material.dispose(); map.dispose(); target.dispose();
        board.dispose(); table.dispose(); dust.dispose();
        for (const l of [key, other]) l.dispose();
      },
    };
  },
};

export const worlds: Record<string, World> = { den };
