// The logo, made real: the lyrics are raised out of a porcelain page like keys, and a ball lands on every word the moment
// it's sung and presses it in. Held words are printed wider and the ball rides along them; between lines it keeps the
// beat on the spot. Plain WebGL2, no library. Letters are ray-marched from distance fields drawn with the page's own
// fonts, so any language the lyrics come in works. Units are ems. Everything the ball and the words do is a pure function of the
// song position, so seeking, pausing and nudging the sync can never knock it out of step.
const Bounce = (() => {
  const E = 112, TW = 1792, TH = 180, BASE = 0.36 // atlas: pixels per em, slot size, baseline height
  const SLOTS = 8, WORDS = 12, GAP = 1.36, UP = 0.17, IN = 0.035, R = 0.31 // rows on the page, words per row, row spacing, a word's height before and after it's sung, ball radius
  const WIDTHS = [['extra-condensed', 62.5], ['condensed', 75], ['semi-condensed', 87.5], ['normal', 100], ['semi-expanded', 112.5], ['expanded', 125], ['extra-expanded', 150]]
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t
  const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x) }

  /** Critically damped: quick to answer, never overshoots. */
  class Spring {
    constructor(v, speed = 5) { this.x = [v].flat(); this.to = [...this.x]; this.v = this.x.map(() => 0); this.speed = speed }
    set(v) { this.to = [v].flat(); return this }
    jump(v) { this.x = [v].flat(); this.to = [...this.x]; this.v.fill(0) }
    step(dt) {
      const w = this.speed, e = Math.exp(-w * dt)
      this.x.forEach((x, i) => { const d = x - this.to[i], k = this.v[i] + w * d; this.x[i] = this.to[i] + (d + k * dt) * e; this.v[i] = (this.v[i] - w * k * dt) * e })
      return this.x
    }
  }

  const VERT = '#version 300 es\nin vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }'
  const FRAG = `#version 300 es
precision highp float; precision highp int;
#define ROWS ${SLOTS}
#define WORDS ${WORDS}
out vec4 o;
uniform int aa; uniform vec2 size; uniform vec3 eye, ex, ey, ez; uniform float zoom, night, shift; uniform vec2 pan;
uniform highp sampler2D atlas;
uniform int first, slot[ROWS];   // the nearest row on the page, and where each row sits in the atlas (-1: none)
uniform vec4 word[ROWS * WORDS]; // height, how far it is lit (x), glow, how much of it is there
uniform vec4 ball, squash; uniform float ballOn, bare; // bare: no page, only what stands on it and the shade it throws
float veil, gloom, hug; bool loose;
uniform vec3 set, plain, lit, ballCol, warm; uniform vec4 screen; uniform float shows; // the display lying on the page: centre x and z, half width and half height; how much of it is there
const float SLAB = .30, BV = .045, TOP = ${(UP + 0.03).toFixed(3)}, GAP = ${GAP.toFixed(3)};
const vec3 L = normalize(vec3(-.62, .66, -.42)); // the key light: low from the left and a little behind, so every edge is drawn

float panel(vec3 d, vec3 c, vec3 u, vec2 s, float soft) {
  float k = dot(d, c); if (k <= .02) return 0.;
  vec2 q = abs(vec2(dot(d, u), dot(d, cross(c, u)))) / k, e = smoothstep(s + soft, s - soft * .8, q);
  return e.x * e.y;
}
vec3 studio(vec3 d, float rough) { // soft boxes in a pale room
  float s = .05 + rough * 1.1, g = smoothstep(-1., .9, d.y);
  vec3 c = mix(set * .55, set * .80, g);
  c *= 1. - .6 * panel(d, normalize(vec3(-1., -.05, .1)), vec3(0, 0, 1), vec2(.5, 1.5), s) - .6 * panel(d, normalize(vec3(1., -.1, .05)), vec3(0, 0, 1), vec2(.5, 1.5), s);
  c += 1.5 * panel(d, normalize(vec3(-.30, 1., -.75)), vec3(1, 0, 0), vec2(.95, .34), s);
  c += 1.1 * panel(d, normalize(vec3(-.95, .55, -.1)), normalize(vec3(.1, 0, -.95)), vec2(.30, .8), s);
  c += .8 * panel(d, normalize(vec3(.95, .40, -.3)), normalize(vec3(.3, 0, .95)), vec2(.10, .9), s);
  return mix(c, c * mix(vec3(.10), lit * .22, .4), night);
}
int cell(vec3 p) { int r = int(floor((.42 - p.z) / GAP)) - first; return r < 0 || r >= ROWS ? -1 : slot[r] < 0 ? -1 : r; }
float inkAt(int r, vec3 p) { // signed distance to the letters lying on row r, in ems
  vec2 q = vec2((p.x + ${(TW / E / 2).toFixed(1)}) * ${E}., (-p.z - float(first + r) * GAP + ${BASE}) * ${E}.);
  if (q.x < 1. || q.x > ${TW - 1}. || q.y < 1. || q.y > ${TH - 1}.) return .2;
  return textureLod(atlas, vec2(q.x / ${TW}., (q.y + float(slot[r]) * ${TH}.) / ${TH * SLOTS}.), 0.).r; // a fixed level: asking for slopes inside the loops would unroll them, and triple the start-up
}
int wordAt(int r, float x) { return r * WORDS + int(texelFetch(atlas, ivec2(clamp(int((x + ${(TW / E / 2).toFixed(1)}) * ${E}.), 0, ${TW - 1}), slot[r] * ${TH} + 2), 0).g + .5); }
float ink(vec3 p, out int w) { int r = cell(p); w = -1; if (r < 0) return .2; w = wordAt(r, p.x); return inkAt(r, p); }

float slab(vec2 q, float r) { vec2 a = abs(q - screen.xy) - screen.zw + r; return length(max(a, 0.)) + min(max(a.x, a.y), 0.) - r; }
float shadow(vec3 p) { // the letters between p and the key light, softer the farther they are; then the ball
  float s = 0.;
  for (int i = 1; i <= 7; i++) {
    float t = float(i) * .036 + .004; vec3 q = p + L * t; int w; float d = ink(q, w); if (w < 0) continue;
    float over = smoothstep(-.012, .03, word[w].x - q.y);
    s = max(s, over * smoothstep(.012 + .22 * t, -.012 - .16 * t, d));
  }
  s = 1. - .80 * s;
  if (shows > .01) {
    float m = 0.; for (int i = 1; i <= 5; i++) { float t = float(i) * .1; vec3 q = p + L * t; m = max(m, smoothstep(.02 + .34 * t, -.02 - .3 * t, slab(q.xz, .34)) * step(q.y, SLAB + .02)); }
    s *= 1. - .78 * m * shows;
  }
  vec3 c = ball.xyz - p; float t = dot(c, L);
  if (t > 0. && ballOn > 0.) { float m = length(c - L * t), b = .03 + .17 * t; s *= 1. - .86 * ballOn * smoothstep(ball.w + b, ball.w - b, m) * ball.w * ball.w / pow(ball.w + b * .5, 2.); }
  return s;
}
float under(vec3 p, vec3 n) { vec3 d = ball.xyz - p; float l = length(d); return 1. - .75 * ballOn * pow(ball.w / max(l, ball.w), 2.) * max(dot(n, d) / l, 0.); }

vec3 page(vec3 p) {
  int w; float d = ink(p, w), s = shadow(p), occ = under(p, vec3(0, 1, 0)); vec3 tint = vec3(1); hug = 0.;
  if (w >= 0) {
    float h = clamp(word[w].x / ${UP}, 0., 1.), near = exp(-max(d, 0.) / .055) * smoothstep(.2, .1, d);
    occ *= 1. - .42 * near * h; hug = exp(-max(d, 0.) / .045) * smoothstep(0., .25, h) * word[w].w;
    tint = mix(vec3(1), mix(vec3(1), lit * 1.2, .7), .34 * exp(-max(d, 0.) / .05) * smoothstep(.2, .1, d) * smoothstep(-.1, .1, word[w].y - p.x) * word[w].w);
  }
  if (shows > .01) occ *= 1. - .5 * shows * exp(-max(slab(p.xz, .34), 0.) / .22);
  gloom = 1. - s * occ; vec3 c = set * mix(warm, vec3(1), s) * occ * tint;
  return mix(c, set * (.35 + .65 * s) * occ + lit * (1. - tint.g) * .8, night);
}

// March the page: the letters' colour and coverage (soft at the silhouette, so no stair-steps), then the page behind them
vec3 ground(vec3 ro, vec3 rd, float px, out float hit) {
  hit = 1e5; veil = 0.; if (rd.y > -.002) return loose ? vec3(0) : set;
  float t = max((TOP - ro.y) / rd.y, 0.), tf = -ro.y / rd.y, best = 1e5, bt = t, d; int w, bw = -1; vec3 p;
  for (int i = 0; i < 30; i++) {
    p = ro + rd * t; d = .2; float a = ink(p, w);
    if (w >= 0) {
      vec2 q = vec2(a + BV, p.y - word[w].x + BV);
      d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - BV;
      if (d < best) { best = d; bt = t; bw = w; }
      if (d < .001) break;
    }
    t += max(d * .9, .004); if (t > tf) break;
  }
  p = ro + rd * tf; hit = tf;
  float far = smoothstep(4.4, 7.4, -(p.z - shift) / GAP), e = px * bt, cov = bw < 0 ? 0. : smoothstep(e, 0., best) * smoothstep(0., .3, word[bw].w);
  vec3 c = far < 1. ? mix(page(p), set, far) : set; if (loose) { c = vec3(0); if (far < 1.) veil = clamp((gloom * .52 + hug * .78 - .03) / .97, 0., .92) * (1. - far); }
  if (cov <= 0.) return c;
  hit = mix(tf, bt, cov); p = ro + rd * bt; w = bw;
  int r = cell(p); if (r < 0) return c;
  const float h = .026; float a = inkAt(r, p);
  vec2 g = vec2(inkAt(r, p + vec3(h, 0, 0)) - inkAt(r, p - vec3(h, 0, 0)), inkAt(r, p + vec3(0, 0, h)) - inkAt(r, p - vec3(0, 0, h))); g /= max(length(g), 1e-4);
  vec2 q = vec2(a + BV, p.y - word[w].x + BV);
  vec3 n = q.x > 0. && q.y > 0. ? normalize(vec3(g.x * q.x, q.y, g.y * q.x)) : q.x > q.y ? vec3(g.x, 0, g.y) : vec3(0, 1, 0);
  float on = smoothstep(.04, -.04, p.x - word[w].y), nv = max(dot(n, -rd), 0.);
  vec3 al = mix(plain, lit, on), v = reflect(rd, n);
  float s = 1., occ = under(p, n) * mix(.72, 1., smoothstep(-.02, word[w].x, p.y));
  vec3 dl = ball.xyz - p; float tl = dot(dl, L);
  if (tl > 0.) { float m = length(dl - L * tl), b = .03 + .17 * tl; s *= 1. - .86 * ballOn * smoothstep(ball.w + b, ball.w - b, m) * ball.w * ball.w / pow(ball.w + b * .5, 2.); }
  float f = .035 + .6 * pow(1. - nv, 5.);
  vec3 k = al * mix(warm, vec3(1), s * .999) * (.52 + .68 * max(dot(n, L), 0.) + .06 * n.y) * occ + f * studio(v, mix(.34, .16, on)) * occ;
  k = mix(k, k * .35 + lit * on * (.75 + .5 * word[w].z), night);
  if (loose) { veil = mix(veil, 1. - far, cov); return k * cov * (1. - far); }
  return mix(c, mix(k, set, far), cov);
}
vec4 theScreen(vec3 ro, vec3 rd, float px) { // a thin aluminium slab with a dark glass face; the picture on it is the page's own HTML, laid over by JS
  if (shows < .01 || rd.y > -.002) return vec4(0);
  float t = (SLAB - ro.y) / rd.y, d = slab((ro + rd * t).xz, .34), e = px * t, bt = t, bd = d;
  float tf = -ro.y / rd.y; for (int i = 0; i < 24 && d > .002 && t < tf; i++) { t += max(d * .9, .006); d = slab((ro + rd * t).xz, .34); if (d < bd) { bd = d; bt = t; } }
  float a = smoothstep(e, -e * .3, bd); if (a <= 0.) return vec4(0);
  vec3 p = ro + rd * bt; float edge = slab(p.xz, .34); vec2 g = vec2(slab(p.xz + vec2(.01, 0), .34) - slab(p.xz - vec2(.01, 0), .34), slab(p.xz + vec2(0, .01), .34) - slab(p.xz - vec2(0, .01), .34)); g /= max(length(g), 1e-4);
  bool face = p.y > SLAB - .004; vec3 n = face ? normalize(vec3(g.x * smoothstep(-.035, 0., edge), 1., g.y * smoothstep(-.035, 0., edge))) : normalize(vec3(g.x, .12, g.y));
  float glass = face ? smoothstep(-.045, -.06, edge) : 0.; vec3 v = reflect(rd, n);
  vec3 metal = vec3(.56, .57, .585) * studio(v, .22) * (face ? 1. : mix(.55, 1., p.y / SLAB)), c = mix(metal, vec3(.006) + (.04 + .5 * pow(1. - max(dot(n, -rd), 0.), 5.)) * studio(v, .05), glass);
  return vec4(c, a * shows);
}
// the ball: how much of the pixel it covers, where, and the ray it mirrors
float theBall(vec3 ro, vec3 rd, float px, out vec3 p, out vec3 n, out vec3 v) {
  p = n = v = vec3(0); if (ballOn < .01) return 0.;
  vec3 ax = squash.xyz, oc = ro - ball.xyz; float k = squash.w, kk = 1. / sqrt(k), oa = dot(oc, ax), da = dot(rd, ax); // squashed along ax, volume kept
  vec3 a = (oc - ax * oa) / kk + ax * oa / k, b = (rd - ax * da) / kk + ax * da / k;
  float A = dot(b, b), B = dot(a, b), D = B * B - A * (dot(a, a) - ball.w * ball.w), tc = -B / A, m = length(a + b * tc) - ball.w, e = px * tc;
  if (m > e) return 0.;
  float t = D > 0. ? (-B - sqrt(D)) / A : tc;
  vec3 q = a + b * t; n = normalize((q - ax * dot(q, ax)) / kk + ax * dot(q, ax) / k); p = ro + rd * t; v = reflect(rd, n);
  return smoothstep(e, -e, m) * ballOn;
}
vec3 steel(vec3 rd, vec3 n, vec3 v, vec3 seen) {
  if (v.y < -.01) seen = mix(seen, studio(v, .1), smoothstep(-.25, 0., v.y));
  return ballCol * (studio(n, .95) * .8 * mix(.5, 1., smoothstep(-1., .3, n.y)) + 1.1 * max(dot(n, L), 0.)) + mix(.06 + .94 * pow(1. - max(dot(n, -rd), 0.), 5.), 1., .55) * seen * mix(vec3(1), ballCol * 1.4 + .35, .5);
}
vec3 film(vec3 x) { return mix(x, .72 + .28 * tanh((x - .72) / .28), step(.72, x)); } // straight up to the highlights, then a soft shoulder
void main() {
  vec3 c = vec3(0); float px = 1.25 / (size.y * .5 * zoom);
  vec3 rd, g, p, n, v; float b = 0., h, A = 0., cover = 0.;
  // twice round for every ray: the page itself, then what the ball mirrors of it. One loop, so the page is built into the shader once, not twice
  for (int i = 0; i < aa * 2; i++) {
    if (i % 2 == 0) { // a rotated grid: 1, 2 or 4 rays a pixel, as the graphics card allows
      int k = i / 2; vec2 j = aa == 1 ? vec2(0) : aa == 2 ? (k == 0 ? vec2(.25) : vec2(-.25)) : vec2(k == 0 ? -.125 : k == 1 ? .375 : k == 2 ? .125 : -.375, k == 0 ? -.375 : k == 1 ? -.125 : k == 2 ? .375 : .125);
      vec2 uv = (((gl_FragCoord.xy + j) * 2. - size) / size.y) - pan; rd = normalize(ex * uv.x + ey * uv.y + ez * zoom); b = theBall(eye, rd, px, p, n, v); g = vec3(0);
    }
    bool mirror = i % 2 == 1, look = mirror ? b > 0. && v.y < -.01 : b < .995; vec3 a = vec3(0); veil = 0.; loose = bare > .5 && !mirror;
    if (look) a = ground(mirror ? p + n * .01 : eye, mirror ? v : rd, mirror ? .02 : px, h);
    if (!mirror) { g = a; cover = veil; continue; }
    vec4 m = theScreen(eye, rd, px); g = mix(g, m.rgb, m.a);
    if (b > 0.) g = mix(g, steel(rd, n, v, look ? a : studio(v, .03)), b);
    c += min(g, 2.); A += mix(cover, 1., b);
  }
  c /= float(aa); if (bare > .5) { A /= float(aa); o = vec4(pow(film(max(c / max(A, 1e-3), 0.)), vec3(1. / 2.2)) * A, A) * smoothstep(0., .12, gl_FragCoord.y / size.y); return; }
  float edge = length((gl_FragCoord.xy / size - vec2(.42, .6)) * vec2(1., .9)); c *= 1.03 - mix(.13, .55, night) * smoothstep(.2, .95, edge);
  c = pow(film(max(c, 0.)), vec3(1. / 2.2));
  float gr = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); // dither: soft gradients without bands
  o = vec4(c + (gr - .5) / 255., 1.);
}`

  // ---- letters: text -> distance field ----
  const INF = 1e20
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(TW, TH) : document.createElement('canvas')
  const cx = cv.getContext('2d', { willReadFrequently: true })
  const outer = new Float64Array(TW * TH), inner = new Float64Array(TW * TH), field = new Float32Array(TW * TH * 2), f = new Float64Array(TW), z = new Float64Array(TW + 1), v = new Uint16Array(TW)
  function pass(g, off, step, n) { // one line of the exact distance transform (Felzenszwalb & Huttenlocher)
    v[0] = 0; z[0] = -INF; z[1] = INF; f[0] = g[off]
    for (let q = 1, k = 0, s; q < n; q++) {
      f[q] = g[off + q * step]
      do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2 } while (s <= z[k] && --k > -1)
      v[++k] = q; z[k] = s; z[k + 1] = INF
    }
    for (let q = 0, k = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; g[off + q * step] = f[r] + (q - r) ** 2 }
  }
  const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/
  const font = '800 80px Anybody, "Segoe UI Variable Display", "Segoe UI", "Nirmala UI", "Yu Gothic UI", "Malgun Gothic", "Microsoft YaHei UI", sans-serif'
  const measure = (w, s) => { cx.font = font; cx.fontStretch = s; return cx.measureText(w).width / E }

  /** Split a song into rows that fit the set, and lay every word out: the longer it's sung, the wider it's printed. */
  function layout(lines, max, timed = true) {
    const rows = []
    for (const l of lines) {
      if (!l.text) continue
      const per = l.words.map(w => w.d / Math.max(1, [...w.w].length)).sort((a, b) => a - b), mid = per[per.length >> 1] || 100
      const words = l.words.map(w => {
        const want = !timed ? 100 : 100 * clamp((w.d / Math.max(1, [...w.w].length) / mid) ** 0.55, 0.7, 1.5)
        const s = WIDTHS.reduce((a, b) => Math.abs(b[1] - want) < Math.abs(a[1] - want) ? b : a)[0]
        return { w: w.w, t: w.t, d: Math.max(120, w.d), s, wd: measure(w.w, s), sp: w.sp }
      })
      // the most even way to break the line: fewest rows first, then the least ragged
      const n = words.length, best = [[0, 0]]
      for (let e = 1; e <= n; e++) {
        best[e] = [Infinity, 0]
        for (let b = e - 1, wide = 0; b >= 0 && e - b <= WORDS; b--) {
          wide += words[b].wd + (e - b > 1 ? 0.3 : 0)
          if (wide > max && e - b > 1) break
          const cost = best[b][0] + 400 + (max - Math.min(wide, max)) ** 2
          if (cost < best[e][0]) best[e] = [cost, b]
        }
      }
      const cut = []; for (let e = n; e > 0; e = best[e][1]) cut.unshift(words.slice(best[e][1], e))
      for (const c of cut) rows.push({ words: c, line: l, first: c === cut[0] })
    }
    rows.forEach((r, i) => {
      const gaps = r.words.map((w, j) => j === r.words.length - 1 ? 0 : w.sp === false ? 0.02 : 0.3)
      let total = r.words.reduce((a, w, j) => a + w.wd + gaps[j], 0)
      r.scale = Math.min(1, max / total); r.z = -i * GAP
      const rtl = RTL.test(r.words[0].w); let x = (rtl ? 1 : -1) * total * r.scale / 2
      r.words.forEach((w, j) => { const wd = w.wd * r.scale; w.x0 = rtl ? x - wd : x; w.x1 = w.x0 + wd; x += (rtl ? -1 : 1) * (wd + gaps[j] * r.scale); w.row = i; w.k = j })
      r.half = total * r.scale / 2
    })
    return rows
  }

  /** Draw a row and turn it into a distance field. That's 25 ms of work, so rows still far off are printed a few milliseconds
   *  a frame; a row that's needed now is printed at once. There is one press: `desk` says what's on it, and for whom. */
  let desk = null; const now = () => performance.now()
  const rush = r => { desk = null; const g = press(r); for (;;) { const x = g.next(); if (x.done) return x.value } }
  function* press(r) {
    let t0 = performance.now(); const long = () => performance.now() - t0 > 2.5, back = () => { t0 = performance.now() }
    cx.fillStyle = '#000'; cx.fillRect(0, 0, TW, TH); cx.fillStyle = '#fff'; cx.textBaseline = 'alphabetic'
    for (const w of r.words) { cx.font = font; cx.fontStretch = w.s; cx.save(); cx.translate((w.x0 + TW / E / 2) * E, TH - BASE * E); cx.scale(r.scale, r.scale); cx.fillText(w.w, 0, 0); cx.restore(); yield }
    // only the columns the row covers are worked out; everything else is simply far away
    const A = clamp(Math.floor((TW / E / 2 - r.half) * E) - 20, 0, TW), n = clamp(Math.ceil((TW / E / 2 + r.half) * E) + 20, 0, TW) - A
    const px = cx.getImageData(A, 0, n, TH).data; yield; const out = field.fill(0.2); back()
    for (let i = 0; i < n * TH; i++) {
      const a = px[i * 4] / 255
      outer[i] = a >= 1 ? 0 : a <= 0 ? INF : Math.max(0, 0.5 - a) ** 2; inner[i] = a >= 1 ? INF : a <= 0 ? 0 : Math.max(0, a - 0.5) ** 2
    }
    for (const g of [outer, inner]) {
      for (let x = 0; x < n; x++) { pass(g, x, n, TH); if (long()) { yield; back() } }
      for (let y = 0; y < TH; y++) { pass(g, y * n, 1, n); if (long()) { yield; back() } }
    }
    for (let i = 0; i < n * TH; i++) outer[i] = Math.sqrt(outer[i]) - Math.sqrt(inner[i])
    const at = new Uint8Array(TW)
    for (let x = 0; x < TW; x++) { const e = x / E - TW / E / 2; let b = 0, bd = 1e9; r.words.forEach((w, j) => { const d = Math.max(w.x0 - e, e - w.x1); if (d < bd) { bd = d; b = j } }); at[x] = b }
    for (let y = 0; y < TH; y++) { // flipped (texture rows go up) and softened a touch, so walls are smooth and corners look moulded
      const line = (TH - 1 - y) * TW, u = y ? -n : 0, d = y < TH - 1 ? n : 0
      if (long()) { yield; back() }
      for (let x = 0; x < TW; x++) out[(line + x) * 2 + 1] = at[x]
      for (let x = 0; x < n; x++) {
        const i = y * n + x, l = x ? -1 : 0, q = x < n - 1 ? 1 : 0
        out[(line + A + x) * 2] = clamp((outer[i] * 4 + (outer[i + l] + outer[i + q] + outer[i + u] + outer[i + d]) * 2 + outer[i + l + u] + outer[i + q + u] + outer[i + l + d] + outer[i + q + d]) / 16 / E, -0.2, 0.2)
      }
    }
    return out
  }
  // ---- the ball's path ----
  /** Every landing in the song, in order. Long words are ridden; long waits are filled with bounces on the next word. */
  function path(rows, beat) {
    const all = rows.flatMap(r => r.words), hits = []
    all.forEach((w, i) => {
      const next = all[i + 1], room = next ? next.t - w.t : 1e9, wd = w.x1 - w.x0
      const ride = w.d > 480 && room > 560 ? Math.min(w.d, room - 300) - 60 : 0
      const x = ride ? w.x0 + Math.min(0.3, wd * 0.25) : (w.x0 + w.x1) / 2, x2 = ride ? w.x1 - Math.min(0.25, wd * 0.2) : x
      const leave = w.t + ride
      hits.push({ t: w.t, leave, w, x, x2, big: w.k === 0 && rows[w.row].first && !!rows[w.row].line.fresh })
      if (!next) return
      const wait = next.t - leave
      if (wait > 1500) for (let n = Math.floor((wait - 620) / beat); n >= 1; n--) hits.push({ t: next.t - n * beat, leave: next.t - n * beat, w: next, x: ride0(next), x2: ride0(next), ghost: true })
    })
    if (all[0]) for (let n = 1; all[0].t - n * beat > -4000 && n < 400; n++) hits.unshift({ t: all[0].t - n * beat, leave: all[0].t - n * beat, w: all[0], x: ride0(all[0]), x2: ride0(all[0]), ghost: true })
    return hits
    function ride0(w) { return (w.x0 + w.x1) / 2 }
  }

  function make(canvas, { max = 12.4, bare = false } = {}) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: bare, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false })
    if (!gl) return null
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x }
    const pr = gl.createProgram(), side = gl.getExtension('KHR_parallel_shader_compile')
    gl.bindAttribLocation(pr, 0, 'a')
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr)
    // the very first start makes the graphics card build the shader, which takes seconds: the window doesn't wait for it
    let ready = false; canvas.style.visibility = 'hidden'
    const built = () => {
      if (side && !gl.getProgramParameter(pr, side.COMPLETION_STATUS_KHR)) return false
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(gl.getAttachedShaders(pr)[1]) || gl.getProgramInfoLog(pr))
      gl.useProgram(pr); canvas.style.visibility = ''; return ready = true
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG16F, TW, TH * SLOTS)
    for (const [k, x] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, x)
    const U = {}, u = n => U[n] ??= gl.getUniformLocation(pr, n)

    let rows = [], hits = [], beat = 540, next = null, slow = 0, quick = 0
    const slots = new Array(SLOTS).fill(null) // which row each atlas slot holds
    const rise = new Spring(0, 7), rest = new Spring(0, 9), lean = new Spring([0, 0], 3)
    const cam = new Spring([0, 0, 0], 3.4), col = {}
    const camera = { x: 0, pitch: 47, dist: 20, turn: 0, aimZ: -1.2, zoom: 4.2, panX: 0, panY: -0.12, far: 5, back: 1.95 }, view = Object.fromEntries(Object.entries(camera).map(([k, x]) => [k, new Spring(x, 4)]))
    const lin = c => c.map(x => Math.max(0, x) ** 2.2)
    const colors = { set: [0.918, 0.926, 0.934], plain: [0.97, 0.97, 0.975], lit: [0.93, 0.26, 0.2], ball: [0.08, 0.09, 0.1], warm: [0.75, 0.78, 0.86] }
    for (const k in colors) col[k] = new Spring(lin(colors[k]), 3)
    const screen = { x: 19, z: -1.2, w: 12.8, h: 7.2 }, night = new Spring(0, 3), ballOn = new Spring(1, 5)
    let first = true, lens = null, shut = 0

    const api = {
      get on() { return !first }, get up() { return ready || built() }, // it has drawn its first page; it could
      drop() { gl.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove() },
      hot: null, // the word under the mouse: it lifts a little
      /** The word at a point of the canvas (0..1), or null. */
      at(u, v) {
        if (!lens || !rows.length) return null
        const { eye, ex, ey, ez, zoom, px, py } = lens, a = canvas.width / canvas.height, X = ((u - 0.5) * 2 * a - px) / zoom, Y = ((0.5 - v) * 2 - py) / zoom
        const d = ez.map((e, j) => e + ex[j] * X + ey[j] * Y); if (d[1] > -1e-3) return null
        const k = (UP - eye[1]) / d[1], x = eye[0] + d[0] * k, z = eye[2] + d[2] * k, r = rows.find(r => z < r.z + 0.3 && z > r.z - 1)
        return r && slots.includes(r.words[0].row) ? r.words.find(w => x > w.x0 - 0.12 && x < w.x1 + 0.12) || null : null
      },
      /** Next or back was pressed: the words sink at once, and come back if the song turns out to stay. */
      sink() { rise.set(0); clearTimeout(shut); shut = setTimeout(() => { if (!next) rise.set(1) }, 1500) },
      canvas, camera, colors, screen, aa: 2, scale: 1, onscreen: null, hits: () => hits,
      /** A new song: the old words sink into the page, then the new ones rise out of it. */
      lyrics(lines, { bpm, timed } = {}) { next = { lines: (lines || []).filter(l => l.text && l.words?.length), bpm, timed }; rows.length ? rise.set(0) : rise.jump(0) },
      /** The tempo, once it's known: the ball keeps time with it while nobody sings. */
      tempo(bpm) { const b = clamp(bpm ? 60000 / bpm : 540, 360, 800); if (Math.abs(b / beat - 1) > 0.03) { beat = b; plot() } },
      lean(x, y) { lean.set([x, y]) },
      paint(c) { for (const k in c) if (col[k]) { colors[k] = c[k]; col[k].set(lin(c[k])) } },
      look(v, jump) { for (const k in v) { camera[k] = v[k]; jump ? view[k].jump(v[k]) : view[k].set(v[k]) } },
      night(x, jump) { jump ? night.jump(x) : night.set(x) },
      settle() { if (next) swap(); rise.jump(1); for (const k in col) col[k].jump(lin(colors[k])); first = true },
      frame({ p, dt = 0.016, playing = true }) {
        if (!ready && !built()) return
        if (next && rise.x[0] < 0.02) { swap(); rise.set(1) }
        const up = rise.step(dt)[0], still = rest.set(playing ? 0 : 1).step(dt)[0], [lx, ly] = lean.step(dt)
        // where the ball is
        let i = 0, lo = 0, hi = hits.length - 1
        while (lo <= hi) { const m = (lo + hi) >> 1; if (hits[m].t <= p) { i = m; lo = m + 1 } else hi = m - 1 }
        const h = hits[i], n = hits[i + 1]
        let bx = 0, by = 0.8, bz = 0, target = 0, sq = [0, 1, 0, 1]
        const need = new Set()
        if (h) {
          target = h.w.row
          for (let k = Math.max(0, (hits[i + 1] && p >= h.leave ? hits[i + 1].w.row : target) - 2), e = k + SLOTS; k < e; k++) if (rows[k]) need.add(k)
          let made = 0
          for (const k of need) if (!slots.includes(k)) {
            const s = slots.findIndex(x => x === null || !need.has(x)); if (s < 0) break
            let out = null
            if (first || k <= target + 1) { if (made++ && !first) break; out = rush(rows[k]) } // at most one new row a frame
            else {
              if (!desk || now() - desk.at > 400) desk = { row: rows[k], at: now(), run: press(rows[k]) }
              if (desk.row !== rows[k]) continue
              desk.at = now(); const x = desk.run.next(); if (!x.done) break
              desk = null; out = x.value
            }
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, s * TH, TW, TH, gl.RG, gl.FLOAT, out); slots[s] = k
            if (!first) break
          }
          const since = p - h.t, X = 0.30 // the ball meets a word a little above its baseline
          if (p < h.leave || !n) {
            const k = h.leave > h.t ? clamp(since / (h.leave - h.t)) : 0
            bx = mix(h.x, h.x2, smooth(k)); by = height(h.w, p) + R; bz = rows[h.w.row].z - X
          } else {
            const T = n.t - h.leave, k = clamp((p - h.leave) / T), hop = Math.min(bare ? 2.25 : 9, clamp((T / 1000) ** 2 * 3.2, 0.3, 2.1) + (n.w.row !== h.w.row ? 0.35 : 0) + (n.big ? 0.9 * smooth((T - 260) / 500) : 0)) // and it leaps into a new part
            const y0 = mix(height(h.w, p), IN, k) + R, y1 = UP + R
            bx = mix(h.x2, n.x, k); by = mix(y0, y1, k) + 4 * hop * k * (1 - k); bz = mix(rows[h.w.row].z, rows[n.w.row].z, k) - X
            target = n.w.row
            const vy = (y1 - y0 + 4 * hop * (1 - 2 * k)) / T * 1000, vx = (n.x - h.x2) / T * 1000, sp = Math.hypot(vx, vy)
            sq = [vx / (sp || 1), vy / (sp || 1), 0, 1 + clamp(sp * 0.008, 0, 0.1)]
          }
          if (still > 0.001) { const w = target === h.w.row ? h.w : n.w; by = mix(by, height(w, p) + R, still); bz = mix(bz, rows[w.row].z - X, still); sq[3] = mix(sq[3], 1, still) } // paused: it comes to rest
          const hit = (1 - still) * Math.exp(-Math.max(0, since) / 55) * (h.ghost ? 0.10 : 0.17)
          if (hit > 0.02) sq = [0, 1, 0, 1 - hit]
          if (sq[3] < 1) by -= R * (1 - sq[3])
        }
        const tz = rows[target]?.z || 0
        cam.set([bx * 0.05, 0, tz]); if (first || Math.abs(cam.x[2] - tz) > GAP * 6) cam.jump([bx * 0.05, 0, tz])
        const [sx, , cz] = cam.step(dt), V = {}
        for (const k in view) { if (first) view[k].jump(camera[k]); V[k] = view[k].step(dt)[0] }
        const el = Math.min(90, V.pitch + ly) * Math.PI / 180, az = (V.turn + lx) * Math.PI / 180, shows = V.x > 0.5 ? 1 : 0, zoom = V.zoom * Math.min(1, canvas.width / canvas.height / 1.45), aim = [sx * (1 - shows) + V.x, 0, cz + V.aimZ], out = Math.cos(el) * V.dist
        const eye = [aim[0] + Math.sin(az) * out, Math.sin(el) * V.dist, aim[2] + Math.cos(az) * out]
        let ez = aim.map((a, j) => a - eye[j]); const l = Math.hypot(...ez); ez = ez.map(a => a / l)
        const ex = [Math.cos(az), 0, -Math.sin(az)] // stays level, also straight down
        const ey = [ex[1] * ez[2] - ex[2] * ez[1], ex[2] * ez[0] - ex[0] * ez[2], ex[0] * ez[1] - ex[1] * ez[0]]

        let wave = null; for (let k = i; k >= 0 && k > i - 9 && p - hits[k].t < 1600; k--) if (hits[k].big && p >= hits[k].t) { wave = hits[k]; break }
        const ring = (w, k) => { if (!wave) return 0; const e = (p - wave.t) / 1000 - Math.hypot((w.x0 + w.x1) / 2 - wave.x, (rows[k].z - rows[wave.w.row].z) * 1.4) / 15; return e > 0 && e < 0.9 ? 0.17 * Math.sin(e * 17) * Math.exp(-e * 5.5) : 0 }
        const from = Math.max(0, target - 2), sv = new Int32Array(SLOTS).fill(-1), wv = new Float32Array(SLOTS * WORDS * 4)
        slots.forEach((k, s) => {
          if (k === null || !need.has(k)) return
          sv[k - from] = s
          // words rise out of the page as their line comes near, and sink back into it one line after they were sung
          const ahead = (cz - rows[k].z) / GAP, here = (m, n) => smooth(up * 1.9 - Math.abs(k - target) * 0.13) * smooth((V.far - ahead) / 1.7 - (bare ? 0.35 * m / n * smooth(ahead * 2) : 0)) * smooth((V.back + ahead) / 0.9 + (bare ? 0.5 * (m / n - 0.5) : 0))
          rows[k].words.forEach((w, m, all) => { const g = here(m, all.length); w.up = mix(w.up || 0, w === api.hot ? 1 : 0, 1 - Math.exp(-dt * 16)); wv.set([Math.max(0, height(w, p) + 0.07 * w.up + ring(w, k)) * g + 0.001, p < w.t ? -99 : p > w.t + w.d ? 99 : mix(w.x0 - 0.06, w.x1 + 0.06, clamp((p - w.t) / w.d)), p >= w.t ? Math.exp((w.t - p) / 260) : 0, g], ((k - from) * WORDS + m) * 4) })
        })
        first = false; lens = { eye, ex, ey, ez, zoom, px: V.panX, py: V.panY }
        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.uniform1i(u('aa'), api.aa); gl.uniform2f(u('size'), canvas.width, canvas.height); gl.uniform3fv(u('eye'), eye); gl.uniform3fv(u('ex'), ex); gl.uniform3fv(u('ey'), ey); gl.uniform3fv(u('ez'), ez)
        gl.uniform1f(u('zoom'), zoom); gl.uniform2f(u('pan'), V.panX, V.panY); gl.uniform1f(u('shift'), cz); gl.uniform1f(u('night'), night.step(dt)[0])
        gl.uniform4f(u('screen'), screen.x, cz + screen.z, screen.w / 2, screen.h / 2); gl.uniform1f(u('shows'), shows)
        if (shows) api.onscreen?.([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { // where the display's glass lands on the canvas, 0..1
          const q = [screen.x + a * (screen.w / 2 - 0.06), 0.30, cz + screen.z + b * (screen.h / 2 - 0.06)].map((v, j) => v - eye[j]), dot = e => q[0] * e[0] + q[1] * e[1] + q[2] * e[2], k = zoom / dot(ez), asp = canvas.width / canvas.height
          return [(dot(ex) * k + V.panX) / asp / 2 + 0.5, 0.5 - (dot(ey) * k + V.panY) / 2]
        })); else api.onscreen?.(null)
        gl.uniform1i(u('first'), from); gl.uniform1iv(u('slot'), sv); gl.uniform4fv(u('word'), wv)
        gl.uniform4f(u('ball'), bx, by, bz, R); gl.uniform4fv(u('squash'), sq); gl.uniform1f(u('bare'), bare ? 1 : 0); gl.uniform1f(u('ballOn'), h ? ballOn.step(dt)[0] : 0)
        gl.uniform3fv(u('set'), col.set.step(dt)); gl.uniform3fv(u('plain'), col.plain.step(dt)); gl.uniform3fv(u('lit'), col.lit.step(dt)); gl.uniform3fv(u('ballCol'), col.ball.step(dt)); gl.uniform3fv(u('warm'), col.warm.step(dt))
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      },
      /** Fit the canvas to its box; `ms` is how long the last frame took (`due`: was meant to take), and quality follows it down (and back up). */
      fit(ms, due = 0) {
        if (ms > Math.max(24, due * 1.6) && ms < 200) { slow++; quick = 0 } else { slow = Math.max(0, slow - 0.34); if (++quick > 900 && (api.scale < 1 || api.aa < 2)) { if (api.scale < 1) api.scale = Math.min(1, api.scale + 0.2); else api.aa = 2; quick = 0 } }
        if (slow > 24) { slow = 0; if (api.aa > 1) api.aa = 1; else api.scale = Math.max(0.6, api.scale - 0.2) }
        const w = Math.round(canvas.clientWidth * devicePixelRatio * api.scale), h = Math.round(canvas.clientHeight * devicePixelRatio * api.scale)
        if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h }
      },
    }
    function plot() { for (const r of rows) for (const w of r.words) w.ghosts = null; hits = path(rows, beat) }
    function swap() { if (next.bpm) beat = clamp(60000 / next.bpm, 360, 800); rows = layout(next.lines, max, next.timed); next = null; slots.fill(null); plot(); first = true }
    // how high a word stands: raised until the ball presses it in, where it stays; ghosts (keeping time) only tap it
    function height(w, p) {
      const e = (p - w.t) / 1000
      if (e >= 0) return Math.max(0.004, IN + (UP - IN) * Math.exp(-26 * e) - 0.045 * Math.exp(-7 * e) * Math.sin(Math.min(20 * e, 6.283)))
      let d = UP
      for (const q of w.ghosts ??= hits.filter(q => q.w === w && q.ghost)) { const e = (p - q.t) / 1000; if (e >= 0 && e < 0.6) d -= 0.07 * Math.exp(-7 * e) * Math.sin(Math.min(20 * e, 3.14)) }
      return d
    }
    return api
  }
  return Object.assign(make, { layout, path, Spring })
})()
if (typeof module !== 'undefined') module.exports = Bounce
