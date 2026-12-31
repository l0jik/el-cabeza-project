/**
 * The den, on a wet night in 1975. The lamps are on and the fire is going; the board lies on a
 * mosaic coffee table in a sunken conversation pit. Light is warm, comes from where the lamps
 * are, and stays where it is while you walk round.
 */
import '@fontsource-variable/fraunces/full.css';
import { AmbientLight, Color, DirectionalLight, Frustum, Group, HemisphereLight, Matrix4, Mesh, PMREMGenerator, Scene, Sphere, Vector3 } from 'three';
import type { Ruleset } from '../../core/types';
import type { Step } from '../../game/match';
import { asideOf, Crush } from '../../scene/crush';
import { castShadows, LEGACY } from '../../scene/kit';
import type { Layout } from '../../scene/layout';
import { splinters } from '../../scene/splinters';
import type { RoomObject, World, WorldScene } from '../../scene/world';
import { CEIL, FLOOR, LAMPS, PIT, RX, RZ, SWAGS } from './light';
import { house, pit, stepAside } from './room';
import { flames, glows, hands, picture, pictures, roomMaterial, wetGlass, type Mood } from './surfaces';
import { CoffeeTable, tableWidth } from './table';
import { enters, hinge, Stereo, Television, things, Visits, type Thing } from './things';
import { blockLook, Board, lookOf, pocket, sawn } from './wood';
import { voice } from './voice';
import { Dust } from '../tienda/dust';
import sheet from './assets/table.webp';

/** How far the aim may leave the board: as far as the book beside the armchair. */
const REACH = 76;
/** At rest the fire, the rain and the steam are drawn at half pace: slower than a hand needs, and no eye can tell. */
const PACE_MS = 24;
/** Where only the steam over the mug can be seen, as from above the board, a slower pace still does. */
const STEAM_MS = 80;

const den: World = {
  id: 'den', name: 'The Den',
  about: 'A wet night in 1975: the fire, the lamps, the game',
  sides: { dark: 'Walnut', light: 'Ash' }, wooden: true,
  skin: {
    plate: true,
    page: '#1a120b', ink: '#2b1d12', soft: '#6b5338', panel: '#f3e7cd', line: '#d3bf98', accent: '#b0461a', onAccent: '#fff4e2',
    dark: '#4a2c1c', light: '#a5742c',
    display: "'Fraunces Variable', Georgia, serif", text: "'Hanken Grotesk Variable', system-ui, sans-serif",
    title: { weight: 800, tracking: '0.01em' }, radius: 8, scheme: 'light',
  },
  swatch: ['#3a2415', '#c0632c', '#d3a13b', '#6b7536'],
  light: 'place', tone: 'soft', exposure: 1.15,
  camera: {
    pitch: 0.98, tallPitch: 0.9, maxPitch: 1.42, zoomMin: 5, clearance: 0.6,
    free: { reach: REACH, low: -6, high: 30, zoomMax: 140 }, room: { radius: 118, pitch: 0.78 },
    walls: { x: RX - 9, z: RZ - 9, low: PIT + 1.5, high: CEIL - 4.2 },
  },
  voice,

  async create(ctx): Promise<WorldScene> {
    const { tier, renderer } = ctx, root = new Group(), rooms = new Group(), time = { value: 8 }, mood: Mood = { dim: { value: 1 }, fire: { value: 1 } };
    ctx.scene.background = new Color(0x0b0704);
    const [map, lid] = await Promise.all([pictures(tier === 'low' ? 256 : 512, tier === 'low' ? 2 : 8), picture(sheet)]);
    const material = roomMaterial(map, mood), fixed = await house(material), sunk = new Group();
    sunk.add(rooms);
    root.add(sunk);
    const place = (o: Mesh, side: string) => { o.userData['side'] = side; rooms.add(o); return o; };
    // Parts that move are named after the wall they stand by: 'wallS:arm'.
    for (const [name, m] of fixed.meshes) place(m, name.split(':')[0]!);
    place(flames(0, FLOOR + 3.6, -RZ + 3.2, tier === 'low' ? 2 : 4, time, mood), 'wallN');
    const pane = place(wetGlass(48, 40, time, mood), 'wallE'), [long, short] = hands(material);
    pane.position.set(RX + 0.3, FLOOR + 20, 0);
    for (const [i, h] of [short, long].entries()) place(h, 'wallN').position.set(0, FLOOR + 34, -RZ + 5.62 + i * 0.04);
    rooms.add(glows([
      ...SWAGS.map((l) => ({ at: l.at, size: 26, color: 0xff8c30, level: 0.9 })),
      ...LAMPS.slice(2, 5).map((l) => ({ at: new Vector3(l.at.x, l.at.y + 3, l.at.z), size: 24, color: 0xffa04a, level: 0.55 })),
      { at: new Vector3(66, FLOOR + 29, -31), size: 18, color: 0xffb060, level: 0.6 },
      { at: new Vector3(0, FLOOR + 8, -RZ + 6), size: 40, color: 0xff6418, level: 0.75, fire: true },
    ], mood));

    const still = ctx.reducedMotion, moving = (name: string) => fixed.meshes.get(`wallS:${name}`)!;
    const television = new Television(mood, still, () => ctx.wake()), stereo = new Stereo(mood, moving('platter'), moving('arm'), still), visits = new Visits(ctx.camera, REACH);
    television.root.userData['side'] = 'wallS';
    place(stereo.lid, 'wallS');
    const about: Thing[] = things({ visits, television }), power = moving('power');
    hinge(power, -51.75, FLOOR + 10.6, 0);
    const shown: Record<string, boolean> = {}, home: RoomObject = { id: 'home', label: 'Back to the board', act: () => { visits.leave(); ctx.wake(); } };
    const papers: RoomObject = { id: 'papers', label: 'Rules', act: 'rules' };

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
    sunk.add(television.root);
    ctx.scene.environment = target.texture;
    ctx.scene.environmentIntensity = 0.8;

    // What moves by itself, and where it is: it only asks for frames while it can be seen.
    const steam = new Sphere(table.steam, 1.6), alive = [new Sphere(new Vector3(0, FLOOR + 9, -RZ + 3), 9), new Sphere(new Vector3(RX, FLOOR + 20, 0), 26)], view = new Frustum(), m4 = new Matrix4();
    let focus = 0, wanted = 0, glow = 0, leap = 0, timer = 0, tint = new Color(0xffffff), minute = -1;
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
      piece: (p) => blockLook(p, tier, ctx.woods()),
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
        tint: { dark: 0xf0b23a, light: 0xfff0cc }, light: { dark: 0xe39a1c, light: 0xe39a1c },
      },
      update(dt) {
        const { camera } = ctx.camera;
        time.value += dt;
        const t = time.value;
        leap = Math.max(0, leap - dt / 1.3);
        mood.fire.value = 0.92 + 0.07 * Math.sin(t * 7.3) + 0.06 * Math.sin(t * 13.1 + 1.3) + 0.05 * Math.sin(t * 2.1) + 0.7 * leap * leap;
        stepAside(rooms, camera, half);
        for (const o of rooms.children) shown[o.userData['side'] as string] = o.visible;
        television.root.visible = shown['wallS'] ?? true;
        visits.check();
        let busy = table.shades.update(dt);
        if (dust.update(dt)) busy = true;
        if (television.update(dt)) busy = true;
        if (stereo.update(dt, visits.at === 'stereo')) busy = true;
        power.rotation.z = television.on ? -0.75 : 0.9;
        // The lights come up while something across the room is being looked at.
        const goal = visits.at ? 0 : wanted;
        if (focus !== goal || glow > 0) {
          focus = Math.abs(goal - focus) < 0.004 ? goal : focus + (goal - focus) * (1 - Math.exp(-dt * (still ? 20 : 4)));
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
        clearTimeout(timer);
        if (!busy && !still && focus < 0.5) {
          const pace = alive.some((s) => view.intersectsSphere(s)) ? PACE_MS : view.intersectsSphere(steam) ? STEAM_MS : 0;
          if (pace) timer = window.setTimeout(() => ctx.wake(), pace);
        }
        return busy;
      },
      onPieces: (pieces) => table.shades.pieces(pieces, layout, table.shades.bare ? 'now' : 'soon'),
      onCarry: (id) => table.shades.lift(id),
      onLift(step: Step) { table.shades.lift(step.id); for (const p of step.pushes) table.shades.lift(p.id); },
      onLand(step: Step) { table.shades.pieces(step.after, layout, 'soon'); if (!still && !step.crushes && dust.land(step, layout)) ctx.wake(1); },
      crush: new Crush(still, splinters((lost) => lookOf(lost, ctx.woods()), tier, { value: asideOf(key.position) })),
      // The fire leaps at the blow.
      onCrush() { if (still) return; leap = 1; ctx.wake(1.5); },
      onWin(winner) { tint = winning[winner]; glow = 1; ctx.wake(3); },
      setFocus(on) { wanted = on ? 1 : 0; ctx.wake(1.5); },
      object(ray) {
        let first = Infinity, found: RoomObject | null = null;
        for (const b of table.papers) if (enters(ray, b) < first) { first = enters(ray, b); found = papers; }
        for (const t of about) { const d = shown[t.side] === false ? Infinity : enters(ray, t.box); if (d < first) { first = d; found = t.object; } }
        // Not through the furniture.
        if (found) for (const f of fixed.furniture) if (enters(ray, f) < first - 1.5) { found = null; break; }
        return found ?? (visits.at ? home : null);
      },
      dispose() {
        gone = true;
        if (visits.at) visits.leave();
        clearInterval(clock); clearTimeout(timer);
        for (const o of rooms.children) { const m = o as Mesh; m.geometry.dispose(); if (m.material !== material) (m.material as typeof material).dispose(); }
        material.dispose(); map.dispose(); target.dispose();
        board.dispose(); table.dispose(); dust.dispose(); television.dispose(); stereo.dispose();
        for (const l of [key, other]) l.dispose();
      },
    };
  },
};

export const worlds: Record<string, World> = { den };
