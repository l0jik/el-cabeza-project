/**
 * A phone's graphics chip rounds what it blends across a triangle more roughly than a computer does. Here every such value is shaken in its last digits, another way at each pixel,
 * and the same picture drawn with and without it: nothing may change. A random number of a building's own, blended instead of handed over flat, turned the lit windows of Noir into
 * salt and pepper. WORLDS=den,tienda for other worlds than those that throw dice for their windows.
 */
export default async ({ p, shot, S, wait, ok }) => {
  if (p.viewportSize().width > 1000) return;
  const worlds = process.env.WORLDS?.split(',') ?? ['noir', 'lluvia', 'luna', 'ciudad'], url = p.url();
  await p.addInitScript(() => {
    const P = WebGL2RenderingContext.prototype, source = P.shaderSource, link = P.linkProgram, programs = [];
    P.shaderSource = function (shader, src) {
      if (this.getShaderParameter(shader, this.SHADER_TYPE) === this.FRAGMENT_SHADER) {
        const names = new Map();
        // three's own that may be declared without being there; none of them is a number to throw dice with.
        src = src.replace(/(flat\s+)?\bvarying\s+(?:(?:highp|mediump|lowp)\s+)?(float|vec[234])\s+([^;[\]]+);/g, (all, flat, type, list) => (flat ? all : `${all}\n${list.split(',').map((n) => n.trim()).filter((n) => !/^v(Normal|Tangent|Bitangent|LineDistance)$/.test(n)).map((n) => { names.set(n, type); return `#ifndef SHAKES_${n}\n#define SHAKES_${n}\n${type} blended_${n}() { return ${n}; }\n${type} shaken_${n};\n#define ${n} shaken_${n}\n#endif\n`; }).join('')}`));
        src = src.replace(/void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/, (main) => `uniform highp float shaking;\nhighp float die_(highp float k) { return fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + k) * 43758.5453) * 2. - 1.; }\n${main}\n${[...names].map(([n, type], i) => `#ifdef SHAKES_${n}\nshaken_${n} = blended_${n}() * (1. + shaking * ${type === 'float' ? `die_(${i}.1)` : `${type}(${[1, 2, 3, 4].slice(0, Number(type[3])).map((c) => `die_(${i}.${c})`).join(', ')})`});\n#endif`).join('\n')}\n`);
      }
      return source.call(this, shader, src);
    };
    P.linkProgram = function (program) { programs.push([this, program]); return link.call(this, program); };
    window.shake = (by) => {
      let n = 0;
      for (const [gl, program] of programs) {
        const at = gl.isProgram(program) && gl.getProgramParameter(program, gl.LINK_STATUS) ? gl.getUniformLocation(program, 'shaking') : null;
        if (!at) continue;
        const was = gl.getParameter(gl.CURRENT_PROGRAM); gl.useProgram(program); gl.uniform1f(at, by); gl.useProgram(was); n++;
      }
      return n;
    };
  });
  await p.setViewportSize({ width: 852, height: 883 });
  for (const id of worlds) {
    await p.goto(url.replace(/world=\w+/, `world=${id}`)); await p.waitForFunction((w) => { const s = window.singularity?.session; return s?.world.value?.id === w && !s.loading.value; }, id, { timeout: 60000 });
    await S(() => { const { session: s, stage: { rig }, settings } = window.singularity; settings.value = { ...settings.value, computer: null, first: 'light' }; s.playNova({ ...settings.value.options, cols: 12, rows: 13, codo: 1, rayo: 1, arcoChico: 1, hombro: 1 }); s.begin(); s.controlsHidden.value = true; s.look('player'); rig.settle(); });
    await wait(900);
    // From the player's seat, and from low behind it, where a city's houses stand close to the eye.
    for (const low of [false, true]) {
      const r = await S(async (low) => {
        const { stage } = window.singularity, { rig, renderer, scene } = stage;
        if (low) { Object.assign(rig.goal, { theta: rig.goal.theta - 0.12, phi: Math.min(rig.limits.maxPitch, 1.2), radius: rig.goal.radius * 1.12 }); rig.touched = true; rig.settle(); }
        stage.wake(0.5); await new Promise((r) => setTimeout(r, 700)); stage.paused = true; await new Promise((r) => setTimeout(r, 150));
        // Small until here (run.mjs), for the sake of slow machines; only what is compared is drawn in its full size.
        const small = renderer.getPixelRatio(); renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight, false);
        const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
        const look = (by) => { const px = new Uint8Array(w * h * 4), n = window.shake(by); renderer.render(scene, rig.camera); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return [px, n]; };
        const [a, shaders] = look(0), [b] = look(3e-6); window.shake(0);
        renderer.setPixelRatio(small); renderer.setSize(innerWidth, innerHeight, false); stage.paused = false; stage.wake();
        let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 24) n++;
        return { of: (n / (w * h)) * 100, shaders };
      }, low);
      ok(`${id}: a phone's rounding changes nothing ${low ? 'from low down' : "from the player's seat"}`, r.shaders > 5 && r.of < 0.01, `${r.of.toFixed(3)} % of the picture, ${r.shaders} shaders`); await shot(`${id}-${low ? 'low' : 'seat'}`);
    }
  }
};
