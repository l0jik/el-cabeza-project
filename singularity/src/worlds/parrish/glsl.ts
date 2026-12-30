/**
 * The painter's shaders. The picture the camera sees is footage; these repaint it.
 * Footage alpha says what a pixel belongs to: 0 the world, 0.75 the board, 1 a piece.
 */
const NOISE = `
  float hash1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash1(i), hash1(i + vec2(1., 0.)), f.x), mix(hash1(i + vec2(0., 1.)), hash1(i + vec2(1.)), f.x), f.y); }
  float luma(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
  // The flow is kept as a doubled angle, since a stroke has no front.
  vec2 along(vec4 f) { vec2 d = f.xy * 2. - 1.; float a = .5 * atan(d.y, d.x); return vec2(cos(a), sin(a)); }
  float pieceOf(float a) { return smoothstep(.85, .95, a); }`;
const RAMP = `
  uniform vec3 field[6];
  vec3 ramp(float x) { x = clamp(x, 0., .9999) * 5.; int i = int(x); return mix(field[i], field[i + 1], fract(x)); }`;
const DEPTH = `
  uniform sampler2D depth; uniform vec2 lens;
  float nearness(vec2 uv) { return max(lens.x - lens.y * texture2D(depth, uv).x, 0.); }`;
export const SCREEN = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const head = (...parts: string[]) => `precision highp float; varying vec2 vUv;${NOISE}${parts.join('')}`;

/** Slow fields of colour leaning on one diagonal, with a low light in them. */
export const SKY = `${head(RAMP)}
  uniform mat4 unproject; uniform vec3 eye, blot, blot2, dawn; uniform float drift, bias, dawnLevel;
  float h3(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1., 0., 0.)), f.x), mix(h3(i + vec3(0., 1., 0.)), h3(i + vec3(1., 1., 0.)), f.x), f.y),
               mix(mix(h3(i + vec3(0., 0., 1.)), h3(i + vec3(1., 0., 1.)), f.x), mix(h3(i + vec3(0., 1., 1.)), h3(i + vec3(1.)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.02 + vec3(5.1, 1.7, 9.3); a *= .5; } return s; }
  void main() {
    vec4 w = unproject * vec4(vUv * 2. - 1., 1., 1.);
    vec3 d = normalize(w.xyz / w.w - eye), q = vec3(d.x * 1.2 + d.y * .9, d.y * 3. - d.x * .6, d.z * 1.2) * 1.4;
    vec3 s = vec3(fbm(q * 1.3 + vec3(drift, 0., 0.)), fbm(q * 1.3 + vec3(3.1, drift, 7.)), fbm(q * 1.3 + vec3(9., 2., drift)));
    float f = fbm(q + s * 1.8 + vec3(0., drift * .6, 0.)) * 1.35 - .18 + d.y * .22 + bias;
    vec3 c = ramp(f);
    c = mix(c, blot, smoothstep(.62, .72, fbm(q * 2.3 + s + 11.)) * .65);
    c = mix(c, blot2, smoothstep(.64, .74, fbm(q * 1.9 - s + 23.)) * .6);
    // The light sits low, broken by the same drifting forms.
    float low = exp(-pow((d.y + .3 - .3 * s.x) * 2.8, 2.)) * smoothstep(.34, .62, s.y);
    gl_FragColor = vec4(mix(c, dawn, low * dawnLevel), 1.);
  }`;

/** Develops the footage: film response, display values, the painted sky behind. */
export const DEVELOP = `precision highp float; varying vec2 vUv;
  uniform sampler2D footage, sky;
  #include <common>
  #include <tonemapping_pars_fragment>
  void main() {
    vec4 s = texture2D(footage, vUv);
    vec3 c = ACESFilmicToneMapping(s.rgb);
    c = mix(1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, c * 12.92, step(c, vec3(.0031308)));
    gl_FragColor = s.a < .5 ? vec4(texture2D(sky, vUv).rgb, 0.) : vec4(c, s.a);
  }`;

/** Which way the brush goes at each point, how much of the board is near, and how strong an edge is. */
export const FLOW = `${head()}
  uniform sampler2D view; uniform vec2 texel; uniform float seed;
  void main() {
    float L[25]; float near = 0.;
    for (int j = 0; j < 5; j++) for (int i = 0; i < 5; i++) {
      vec4 s = texture2D(view, vUv + (vec2(float(i), float(j)) - 2.) * texel * 2.);
      L[j * 5 + i] = luma(s.rgb); near += s.a;
    }
    float E = 0., F = 0., G = 0.;
    for (int j = 1; j < 4; j++) for (int i = 1; i < 4; i++) {
      float gx = L[j * 5 + i + 1] - L[j * 5 + i - 1], gy = L[(j + 1) * 5 + i] - L[(j - 1) * 5 + i], w = (i == 2 && j == 2) ? 2. : 1.;
      E += w * gx * gx; F += w * gx * gy; G += w * gy * gy;
    }
    float disc = sqrt(max(0., .25 * (E - G) * (E - G) + F * F)), l1 = .5 * (E + G) + disc, l2 = .5 * (E + G) - disc;
    vec2 grad = vec2(F, l1 - E); grad = dot(grad, grad) < 1e-10 ? vec2(1., 0.) : normalize(grad);
    vec2 t = vec2(-grad.y, grad.x);
    // Where nothing leads the brush it sweeps up the rising diagonal, turning slowly across the picture.
    float lead = smoothstep(.004, .03, sqrt(l1)) * smoothstep(.05, .35, (l1 - l2) / (l1 + l2 + 1e-4));
    float a = 2. * (.6 + (noise(vUv * vec2(2., 2.6) + seed * .002) - .5) * 1.1);
    vec2 d = normalize(mix(vec2(cos(a), sin(a)), vec2(t.x * t.x - t.y * t.y, 2. * t.x * t.y), lead) + vec2(1e-5, 0.));
    gl_FragColor = vec4(d * .5 + .5, near / 25., clamp(sqrt(l1) * 4., 0., 1.));
  }`;

/** The colours, laid down along the flow and drawn towards the palette. Alpha is the drawn line. */
export const OIL = `${head(RAMP, DEPTH)}
  uniform sampler2D view, flow, echo; uniform vec2 texel; uniform float seed, gamma, edge; uniform vec3 lift, shade, sun;
  vec3 grade(vec3 c, float subject, float piece) {
    float l = luma(c), sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    c = mix(vec3(l), c, 1. + (.25 + .5 * piece) * (1. - smoothstep(.1, .55, sat)));
    // Glazed in the old way: cool colour in the shadows, sun in the lights.
    c = mix(c, c * .6 + shade * (.1 + 1.1 * l), subject * mix(.6, .12, piece) * (1. - smoothstep(.1, .42, l)));
    // Pieces are modelled a little harder than life, so their planes part.
    c *= mix(1., mix(.72, 1.06, smoothstep(.42, .8, l)), piece);
    c = mix(c, c * mix(vec3(1.), sun, .9) * 1.08, subject * smoothstep(.45, .85, l));
    c = pow(clamp(c, 0., 1.), vec3(mix(gamma, .95, subject)));
    vec3 up = lift * mix(1., .6, subject);
    return clamp(up + (1. - up) * c, 0., 1.);
  }
  void main() {
    vec4 f = texture2D(flow, vUv), here = texture2D(view, vUv);
    float subject = f.z, piece = pieceOf(here.a), wob = (hash1(floor(vUv * 64.) + seed) - .5) * .18;
    vec2 t = along(f); t = vec2(t.x * cos(wob) - t.y * sin(wob), t.x * sin(wob) + t.y * cos(wob));
    vec2 go = t * texel * mix(2.4, 1.35, subject), over = vec2(-t.y, t.x) * texel * mix(2.2, 1.2, subject);
    // Two halves, one each side of the stroke; the calmer one wins. Neither mixes a piece with what is behind it.
    vec3 m0 = here.rgb * .05, m1 = m0, s0 = here.rgb * here.rgb * .05, s1 = s0; float w0 = .05, w1 = .05;
    for (int k = -3; k <= 3; k++) for (int r = 1; r <= 2; r++) {
      float w = exp(-float(k * k) / 8.);
      vec4 a = texture2D(view, vUv + go * float(k) + over * float(r)), b = texture2D(view, vUv + go * float(k) - over * float(r));
      float wa = w * (1. - abs(pieceOf(a.a) - piece)), wb = w * (1. - abs(pieceOf(b.a) - piece));
      m0 += a.rgb * wa; s0 += a.rgb * a.rgb * wa; w0 += wa;
      m1 += b.rgb * wb; s1 += b.rgb * b.rgb * wb; w1 += wb;
    }
    m0 /= w0; m1 /= w1;
    float q0 = w0 / (1. + pow(dot(abs(s0 / w0 - m0 * m0), vec3(900.)), 2.)), q1 = w1 / (1. + pow(dot(abs(s1 / w1 - m1 * m1), vec3(900.)), 2.));
    vec3 c = (m0 * q0 + m1 * q1) / (q0 + q1);
    // Pieces keep more of themselves than the board does, light ones most of all.
    float pale = smoothstep(.45, .65, luma(here.rgb)), lit = piece * pale, own = piece + lit;
    c = mix(c, here.rgb, mix(.1, .24, subject) + .08 * own);
    vec4 e = texture2D(echo, vUv);
    c = mix(c, e.rgb, e.a * (1. - piece) * .9);
    c = mix(c, ramp(luma(c) * .92 + .04), mix(.2, .24, subject) * (1. - .35 * own));
    float z = nearness(vUv), lap = nearness(vUv + vec2(texel.x, 0.)) + nearness(vUv - vec2(texel.x, 0.)) + nearness(vUv + vec2(0., texel.y)) + nearness(vUv - vec2(0., texel.y)) - 4. * z;
    float drawn = smoothstep(.06, .2, -lap / max(z, 1e-4)) * here.a * mix(.62, mix(.83, 1., pale), piece);
    if (edge > 0. && lit > 0.) {
      float nb = 0.;
      for (int i = 0; i < 8; i++) { float a = float(i) * .7854; nb += pieceOf(texture2D(view, vUv + vec2(cos(a), sin(a)) * texel * 2.2).a); }
      drawn = max(drawn, lit * smoothstep(0., 2.5, 8. - nb) * edge);
    }
    gl_FragColor = vec4(grade(c, subject, piece), drawn);
  }`;

/** Where a piece was a moment ago it still hangs in the air, dissolving. Markers lie flat, so they leave nothing. */
export const ECHO = `${head()}
  uniform sampler2D last, view, depth; uniform vec2 texel; uniform float keep; uniform mat4 unproject;
  void main() {
    vec4 p = texture2D(last, vUv) * .4 + (texture2D(last, vUv + vec2(texel.x, 0.)) + texture2D(last, vUv - vec2(texel.x, 0.)) + texture2D(last, vUv + vec2(0., texel.y)) + texture2D(last, vUv - vec2(0., texel.y))) * .15;
    vec4 now = texture2D(view, vUv), w = unproject * vec4(vUv * 2. - 1., texture2D(depth, vUv).x * 2. - 1., 1.);
    float piece = pieceOf(now.a) * step(.03, w.y / w.w);
    gl_FragColor = vec4(mix(p.rgb, now.rgb, piece), max(piece, p.a * keep));
  }`;

/** One layer of strokes: a grid of them, each finding its own place, direction, colour and length. */
export const STROKE_VERTEX = `precision highp float;
  uniform sampler2D oil, flow, view;
  uniform vec2 size, origin, stroke, where; uniform vec3 keep, accents[8];
  uniform float seed, layer, columns, spacing, tolerance, jitter, diagonal, accent, boil, bend, wander, scale;
  varying vec2 vAt, vEnds, vDir; varying vec3 vColor; varying float vPiece, vRnd, vWide, vGold;
  ${NOISE}
  float off(vec2 p, vec3 c) { return step(tolerance, distance(texture2D(oil, p / size).rgb, c)); }
  void main() {
    float id = float(gl_InstanceID); vec2 cell = origin + vec2(mod(id, columns), floor(id / columns));
    vec2 r1 = hash2(cell + vec2(layer * 17.31, 3.7)), r2 = hash2(cell.yx * 1.37 + vec2(layer * 5.13, 9.1)), rb = hash2(cell + vec2(seed * .917, layer * 7.7)) - .5;
    vec2 c = (cell + .5 + (r1 - .5) * .9 + rb * boil) * spacing, uv = c / size;
    vec4 f = texture2D(flow, uv);
    vPiece = pieceOf(texture2D(view, uv).a);
    vAt = vec2(0.); vEnds = vec2(-1., 1.); vDir = vec2(1., 0.); vColor = vec3(0.); vRnd = vGold = 0.; vWide = 1.;
    if (f.z < where.x || f.z > where.y || f.w < keep.x || r2.x > keep.y) { gl_Position = vec4(2., 2., 2., 1.); return; }
    vec2 r3 = hash2(cell * .71 + vec2(layer * 2.9, 1.3)), t = along(f), lean = vec2(.8, .6);
    if (dot(t, lean) < 0.) t = -t;
    t = normalize(mix(t, lean, diagonal) + vec2(1e-4, 0.));
    float a = (r3.x - .5) * wander + rb.y * .25 * boil;
    t = vec2(t.x * cos(a) - t.y * sin(a), t.x * sin(a) + t.y * cos(a));
    vec2 n = vec2(-t.y, t.x);
    float k = scale * (.75 + .5 * r2.y), len = stroke.x * k * (.6 + .9 * hash1(cell * 1.91 + layer)), wide = stroke.y * k, bow = (r2.x - .5) * 2. * bend;
    vec3 c0 = texture2D(oil, uv).rgb;
    // It stops short of where the colour changes, ahead, behind and to the sides.
    float ahead = min(1. - .45 * off(c + t * len * .5, c0), 1. - .75 * off(c + t * len * .25, c0));
    float behind = min(1. - .45 * off(c - t * len * .5, c0), 1. - .75 * off(c - t * len * .25, c0));
    wide *= 1. - .45 * max(off(c + n * wide * .5, c0), off(c - n * wide * .5, c0));
    float x = position.x < 0. ? position.x * behind : position.x * ahead;
    vec2 p = c + t * (x * len * .5) + n * (position.y * wide * .5 + bow * x * x * len * .18);
    gl_Position = vec4(p / size * 2. - 1., 0., 1.);
    vAt = vec2(x, position.y); vEnds = vec2(-behind, ahead); vDir = t; vWide = wide; vRnd = r1.x * 37. + r2.y * 11.;
    vColor = c0 * (1. + (r3.y - .5) * jitter + rb.x * jitter * .3 * boil) * (1. + (r1.y - .5) * jitter * vec3(.6, 0., -.7));
    if (r2.y * .37 + r3.x * .63 < accent) {
      float which = fract(r1.x * 7.13 + r3.y * 3.1);
      vColor = mix(vColor, accents[int(which * 8.)], .62);
      vGold = step(.875, which);
    }
  }`;

export const STROKE_FRAGMENT = `precision highp float;
  uniform sampler2D flow, view; uniform vec2 size; uniform float knife, stay, alpha, seed, scale;
  varying vec2 vAt, vEnds, vDir; varying vec3 vColor; varying float vPiece, vRnd, vWide, vGold;
  ${NOISE}
  void main() {
    vec2 at = gl_FragCoord.xy; float near = texture2D(flow, at / size).z, clear = stay > .5 ? 1. - smoothstep(.45, .85, near) : 1.;
    if (clear <= 0.) discard;
    float u = (vAt.x - vEnds.x) / max(vEnds.y - vEnds.x, 1e-3), y = vAt.y, grooves = max(1., vWide / 2.6), a; vec3 c;
    vec2 light = vec2(-.7071, .7071), n = vec2(-vDir.y, vDir.x);
    if (knife > .5) {
      // A palette knife: square ends, scraped thin in streaks towards the lift, a ridge down each edge.
      float e = abs(y), streak = noise(vec2(u * 1.4 + vRnd, y * grooves * .55)), ridge = smoothstep(.72, .95, e);
      a = (1. - smoothstep(.55, 1., e)) * smoothstep(0., .04, u) * (1. - smoothstep(.8, .98, u + .12 * noise(vec2(y * 3. + vRnd, vRnd))));
      a *= mix(1., smoothstep(.12, .5, streak), .6 * smoothstep(.25, 1., u));
      c = vColor * (.92 + .16 * streak) * (1. + dot(n * sign(y), light) * .16 * ridge + .05 * ridge);
    } else {
      // A brush: round where it came down, grooved by its bristles, dry where it lifted.
      float half_ = mix(.72, 1., smoothstep(0., .2, u)) * mix(1., .5, smoothstep(.6, 1., u));
      float dry = noise(vec2(u * 1.2 + vRnd * 2.3, y * grooves * .8 + vRnd));
      a = (1. - smoothstep(.62, 1., abs(y) / half_)) * smoothstep(0., .07, u) * (1. - smoothstep(.9, 1., u)) * (1. - smoothstep(.5, .95, u) * smoothstep(.4, .75, dry) * .9);
      c = vColor * (.93 + .14 * noise(vec2(u * 2.5 + vRnd, y * grooves + vRnd * 1.7))) * (1. + dot(n * y * .9 + vDir * (u - .5) * .3, light) * .12);
    }
    if (vGold > .5) { c *= .8 + .5 * noise(at / 1.7 + vRnd); a *= smoothstep(.25, .5, noise(at / 9. + vRnd)); }
    // A stroke keeps to its own side of a piece's edge, and that edge is cut afresh by hand each time.
    if (near > 0.) {
      vec2 cut = at + (vec2(noise(at / 9. + seed * 7.31), noise(at / 9. + seed * 3.17 + 41.)) - .5) * 3. * scale;
      a *= 1. - abs(vPiece - pieceOf(texture2D(view, cut / size).a));
    } else a *= 1. - vPiece;
    a *= clear * alpha;
    gl_FragColor = vec4(c * a, a);
  }`;

export const COPY = 'precision highp float; varying vec2 vUv; uniform sampler2D source; void main() { gl_FragColor = vec4(texture2D(source, vUv).rgb, 1.); }';
export const BRIGHT = `${head()}
  uniform sampler2D source; void main() { vec3 c = texture2D(source, vUv).rgb; gl_FragColor = vec4(c * smoothstep(.78, 1., luma(c)), 1.); }`;
export const BLUR = `precision highp float; varying vec2 vUv; uniform sampler2D source; uniform vec2 go;
  void main() {
    vec3 s = texture2D(source, vUv).rgb * .227 + (texture2D(source, vUv + go * 1.3846).rgb + texture2D(source, vUv - go * 1.3846).rgb) * .3162
      + (texture2D(source, vUv + go * 3.2308).rgb + texture2D(source, vUv - go * 3.2308).rgb) * .0703;
    gl_FragColor = vec4(s, 1.);
  }`;

/** Line, contact shadows, canvas and darkened edges, with the glow of the lights over them. */
export const FINISH = `${head(DEPTH)}
  uniform sampler2D canvas, oil, flow, view, glow; uniform vec2 size; uniform vec3 vignette; uniform float seed, scale, glowLevel;
  void main() {
    vec2 at = vUv * size, t = along(texture2D(flow, vUv)), weave = at / (2.4 * max(scale, .6));
    float broken = .6 + .4 * smoothstep(.3, .6, noise(vec2(dot(at, t), dot(at, vec2(-t.y, t.x))) * vec2(.05, .4) / scale + seed * 3.1));
    vec3 k = mix(vec3(1.), vec3(.45, .4, .44), texture2D(oil, vUv).a * broken * .62);
    k *= 1. - ((sin(weave.x * 3.14159) * sin(weave.y * 3.14159) * .5 + .5) * .5 + noise(weave * .9) * .5) * .035;
    float here = texture2D(view, vUv).a;
    if (here > .5 && here < .85) {
      float z = 1. / max(nearness(vUv), 1e-5), sum = 0., spin = hash1(vec2(seed, 3.7)) * 6.2832;
      for (int i = 0; i < 8; i++) for (int j = 1; j <= 3; j++) {
        float a = spin + float(i) * .7854, r = float(j) / 3.; vec2 p = vUv + vec2(cos(a), sin(a)) * r * 15.3 * scale / size;
        sum += pieceOf(texture2D(view, p).a) * (1. - smoothstep(.0077, .022, abs(1. / max(nearness(p), 1e-5) - z) / z)) * (1.15 - r * .6);
      }
      k *= 1. - .5 * smoothstep(0., 1., sum / 8.);
    }
    k *= mix(vec3(1.), vignette, smoothstep(.38, .76, length(vUv - .5)) * .7);
    gl_FragColor = vec4(texture2D(canvas, vUv).rgb * k + texture2D(glow, vUv).rgb * glowLevel, 1.);
  }`;
