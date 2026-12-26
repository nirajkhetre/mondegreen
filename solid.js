// Looks that are things in space, drawn by the graphics card: Balloon (foil letters that fill with air), Ribbon (a satin ribbon
// with a line on each side) and Dust (words made of grains). Plain WebGL2, no library, nothing behind the words.
const Solid = (() => {
  const { clamp, mix, out, soft, spring, chance } = Stage, { setLine, seat, hex } = Flat, TAU = Math.PI * 2
  const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n'
  const NOISE = `float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y); }
`
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })

  // ---- Balloon ----
  // Every letter is worked out once: how far each point is from the edge, and how high a film blown up inside that edge stands.
  const EM = 80, CELL = 116, BASE = 84, SIDE = 2048
  const balloon = {
    font: '800 %s Anybody', size: 52, row: 1.24, rows: 2, room: 760, pad: [16, 10], split: true, wide: true, loose: 0.11,
    vert: `in vec2 a; in vec4 at, turn, uv, how; uniform vec2 res; uniform float shade; out vec2 q, t; out vec4 st; out float far; flat out mat3 M;
void main() { // at: centre and half size. turn: about x, y, z, and how big. uv: its place in the sheet. how: air, colour, there, wrinkles
  vec3 c = cos(turn.xyz), s = sin(turn.xyz); mat3 X = mat3(1, 0, 0, 0, c.x, s.x, 0, -s.x, c.x), Y = mat3(c.y, 0, -s.y, 0, 1, 0, s.y, 0, c.y), Z = mat3(c.z, s.z, 0, -s.z, c.z, 0, 0, 0, 1); M = Z * Y * X;
  vec3 p = M * vec3(a * at.zw * turn.w, 0.); float z = 1. / (1. - p.z / 620.); vec2 o = at.xy + p.xy * z + shade * vec2(1.5, -5. - 5. * how.x);
  gl_Position = vec4(o / res * 2., 0., 1.); q = a * at.zw; t = uv.xy + (a * .5 + .5) * uv.zw; st = how; far = turn.w; }`,
    frag: '#define FAT .019\n' + NOISE + `in vec2 q, t; in vec4 st; in float far; flat in mat3 M; uniform sampler2D sheet; uniform float shade, k, time, kick; uniform vec3 lit, c1, c2, glow; out vec4 o;
float high(vec2 t, float air) { vec2 s = texture(sheet, t).xy; return s.y * mix(.32, 1., air); }
vec3 room(vec3 r) { // a photographer's room: a wide soft light above, a strip at each side, the dark floor
  float y = r.y; vec3 c = mix(vec3(.34), vec3(.74), smoothstep(-.7, .5, y)); c *= 1. - .46 * smoothstep(.02, -.30, y) * smoothstep(-.95, -.45, y);
  c += 1.7 * smoothstep(.40, .66, y) * smoothstep(1.02, .84, y) * smoothstep(.85, .35, abs(r.x + .1)); c += .55 * smoothstep(.22, .06, abs(r.x + .74)) * smoothstep(-.6, .1, y) + .30 * smoothstep(.18, .05, abs(r.x - .82)) * smoothstep(-.5, .2, y);
  c += .30 * smoothstep(-.70, -.95, y); return c; }
void main() {
  vec2 s = texture(sheet, t).xy; float air = st.x, px = fwidth(s.x), d = s.x - FAT * air;
  if (shade > .5) { float a = smoothstep(.13, -.10, d) * .30 * st.z; o = vec4(0., 0., 0., a); return; }
  float cov = clamp(.5 - d / max(px, 1e-4), 0., 1.) * st.z; if (cov <= 0.) discard;
  vec2 e = vec2(1.5 / ${SIDE}., 0.); float h = 3. / ${EM}.;
  vec2 gd = vec2(texture(sheet, t + e.xy).x - texture(sheet, t - e.xy).x, texture(sheet, t + e.yx).x - texture(sheet, t - e.yx).x); gd /= max(length(gd), 1e-5);
  vec2 g = vec2(high(t + e.xy, air) - high(t - e.xy, air), high(t + e.yx, air) - high(t - e.yx, air)) / h;
  float along = dot(q, vec2(-gd.y, gd.x)) * .34, seam = smoothstep(-.13, -.02, d), limp = 1. - clamp(air, 0., 1.);
  float pinch = (noise(vec2(along + st.w * 9., d * 4.)) - .5) * 2.; g += vec2(-gd.y, gd.x) * pinch * seam * (.26 + .7 * limp);                    // the little folds where the foil is welded
  g += limp * .5 * (vec2(noise(q * .08 + st.w * 7.), noise(q * .08 + 40. + st.w * 7.)) - .5); // and with no air in it, it's crumpled
  vec3 N = normalize(M * vec3(-g * .92, 1.)), V = vec3(0., 0., 1.), R = reflect(-V, N); if (N.z < 0.) N = -N;
  vec3 skin = mix(mix(lit, c1, .0), c2, st.y), c = mix(room(R), vec3(mix(.42, .98, smoothstep(-.5, .7, N.y + .2 * N.x))), limp * .82); float l = dot(c, vec3(.3, .59, .11));
  vec3 foil = skin * (.30 + .86 * c) + pow(min(l, 2.) * .5, 3.) * .55; foil = mix(foil, mix(vec3(dot(foil, vec3(.3, .59, .11))), foil, .42) * .92 + .05, limp);                                 // awake it takes the song's colour; asleep it's dull
  float rim = pow(1. - clamp(N.z, 0., 1.), 2.2); foil = mix(foil, skin * skin * .34, rim * .5 * (1. - smoothstep(.2, 1., l))); foil = mix(foil, skin * skin * .20, smoothstep(-.020, .0, d) * .8);
  o = vec4(clamp(foil, 0., 1.), 1.) * cov; }`,
    setup(c) { c.sheet = c.tex(SIDE, SIDE, c.gl.RG16F); c.cells = new Map(); c.shelf = [0, 0]; c.quad = c.stream([2, 4, 4, 4, 4], ['a', 'at', 'turn', 'uv', 'how']) },
    cell(c, u) {
      const key = u.text + '|' + u.st; let x = c.cells.get(key); if (x) return x
      pen.font = this.font.replace('%s', `${EM}px`); pen.fontStretch = u.st || 'normal'; const wide = pen.measureText(u.text).width, w = Math.ceil(wide + 36)
      if (c.shelf[0] + w > SIDE) c.shelf = [0, c.shelf[1] + CELL]; if (c.shelf[1] + CELL > SIDE) { c.cells.clear(); c.shelf = [0, 0] }
      const h = CELL, cv = pen.canvas; if (cv.width < w || cv.height < h) { cv.width = Math.max(w, cv.width); cv.height = Math.max(h, cv.height) }
      pen.font = this.font.replace('%s', `${EM}px`); pen.fontStretch = u.st || 'normal'; pen.fillStyle = '#000'; pen.fillRect(0, 0, w, h); pen.fillStyle = '#fff'; pen.textBaseline = 'alphabetic'; pen.fillText(u.text, 18, BASE)
      const px = pen.getImageData(0, 0, w, h).data, n = w * h, A = new Float32Array(n), B = new Float32Array(n), a = new Float32Array(n)
      for (let i = 0; i < n; i++) { const v = a[i] = px[i * 4] / 255; A[i] = v >= 1 ? 0 : v <= 0 ? 1e9 : Math.max(0, 0.5 - v) ** 2; B[i] = v >= 1 ? 1e9 : v <= 0 ? 0 : Math.max(0, v - 0.5) ** 2 }
      for (const g of [A, B]) { for (let i = 0; i < w; i++) near(g, i, w, h); for (let i = 0; i < h; i++) near(g, i * w, 1, w) }
      // the film: a soap bubble's shape, first roughly on a coarse grid, then finely
      const fat = i => Math.sqrt(A[i]) - Math.sqrt(B[i]) < 0.019 * EM
      let H = null; for (const s of [4, 2, 1]) {
        const W = Math.ceil(w / s) + 2, T = Math.ceil(h / s) + 2, G = new Float32Array(W * T), m = new Uint8Array(W * T)
        for (let y = 1; y < T - 1; y++) for (let x = 1; x < W - 1; x++) { const X = Math.min(w - 1, (x - 1) * s + (s >> 1)), Y = Math.min(h - 1, (y - 1) * s + (s >> 1)); if (fat(Y * w + X)) { m[y * W + x] = 1; if (H) G[y * W + x] = H.g[Math.min(H.T - 1, (Y / H.s | 0) + 1) * H.W + Math.min(H.W - 1, (X / H.s | 0) + 1)] } }
        const f = s * s / EM / EM * 9, q = s > 1 ? 1.6 : 1.3; for (let r = 0; r < (s === 4 ? 40 : s === 2 ? 26 : 12); r++) for (let y = 1; y < T - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (m[i]) G[i] += q * ((G[i - 1] + G[i + 1] + G[i - W] + G[i + W] + f) / 4 - G[i]) }
        H = { g: G, W, T, s }
      }
      let S = new Float32Array(n), T = new Float32Array(n); for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) S[y * w + i] = Math.sqrt(Math.max(0, H.g[(y + 1) * H.W + i + 1]))
      for (const step of [1, w, 1, w]) { for (let i = 0; i < n; i++) T[i] = (S[Math.max(0, i - 2 * step)] + 4 * S[Math.max(0, i - step)] + 6 * S[i] + 4 * S[Math.min(n - 1, i + step)] + S[Math.min(n - 1, i + 2 * step)]) / 16; [S, T] = [T, S] }
      const data = new Float32Array(n * 2); for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) { const s = y * w + i, t = (h - 1 - y) * w + i; data[t * 2] = (Math.sqrt(A[s]) - Math.sqrt(B[s])) / EM; data[t * 2 + 1] = S[s] }
      const [X, Y] = c.shelf; c.shelf[0] += w; c.gl.bindTexture(c.gl.TEXTURE_2D, c.sheet.t); c.gl.texSubImage2D(c.gl.TEXTURE_2D, 0, X, Y, w, h, c.gl.RG, c.gl.FLOAT, data)
      c.cells.set(key, x = { uv: [X / SIDE, Y / SIDE, w / SIDE, h / SIDE], w, h, wide }); return x
    },
    ahead(c, L) { const o = c.next = c.set(L); const u = o.units.find(u => !c.cells.has(u.text + '|' + u.st)); if (u) this.cell(c, u); return !!u },
    draw(c, f, dt) {
      const all = [...c.gone, ...(c.cur ? [c.cur] : [])], list = [], up = c.place.y > 0 ? 0 : 1
      for (const o of all) for (const u of o.units) {
        const x = this.cell(c, u), k = u.px / EM, t = f.now - o.at, r = chance(u.n * 1.7 + o.i), since = f.p - u.w.t - u.j * Math.min(u.w.d * 0.55, 420)
        const come = spring(t - 150 - u.k * Math.min(420, o.room * 0.6), 1.5, o.big ? 0.42 : 0.6), fill = since <= 0 ? 0 : spring(since, u.w.d > 600 ? 1.4 : 2.5, 0.36), there = clamp((t - 150 - u.k * Math.min(420, o.room * 0.6)) / 140)
        let air = o.off == null ? (u.air = 0.1 + 0.95 * fill) : u.air ?? 1, X = o.x + u.x, Y = o.y + u.y, rz = 0, rx = 0, ry = 0, z = 1, op = there
        const bob = Math.sin(f.now / 900 + u.n * 0.55) * clamp(air), beat = f.kick * c.punch * clamp(air)
        Y += (1 - come) * (o.big ? 90 : 34); rx = (1 - come) * 1.3; Y -= 1.7 * bob * clamp(air) + 2.6 * clamp(air) * (since > 0 ? out(since / 260) : 0); rz = 0.035 * Math.sin(f.now / 1100 + u.n * 0.9) * clamp(air); ry = 0.10 * Math.sin(f.now / 1300 + u.n * 0.7); z = 1 + 0.025 * beat
        if (since > 0 && since < 420) z += 0.09 * Math.exp(-since / 110) * Math.cos(since / 46)
        if (o.off != null) { // let go: air rises, and foil without air comes down
          const s = Math.max(0, f.now - o.off - (o.next?.big ? 60 * r : u.k * Math.min(360, (o.next?.room || 500) * 0.55) + 60 * r)) / 1000, full = clamp(air) > 0.5 && up, go = o.next?.big ? 1.5 : 1
          Y -= full ? go * (170 * s + 520 * s * s) : -(520 * s * s); X += Math.sin(s * 5 + r * 9) * 16 * clamp(s * 2.5) * (full ? 1 : 0.4) + (r - 0.5) * 60 * s * go; rz += (r - 0.5) * 1.5 * s + 0.16 * Math.sin(s * 6 + r * 5) * clamp(s * 3); ry += (r - 0.5) * 2.4 * s; rx += full ? -0.5 * clamp(s * 2) : 2 * s; if (!full) air = Math.max(0, air - s * 2.4)
          op = 1 - soft((s - (full ? 0.34 / Math.sqrt(go) : 0.2)) / 0.3); z *= 1 - 0.12 * clamp(s); if (op <= 0) continue
        }
        const w = x.w / 2 * k, h = x.h / 2 * k, ox = 0, oy = (BASE - CELL / 2) * k // the sheet keeps letters on a line; the middle of the cell stands above it
        list.push([X - c.W / 2 + ox, c.H / 2 - Y + oy, w, h, rx, ry, -rz, z, ...x.uv, air, (u.w.i + (o.part || 0)) % 2 ? 1 : 0, op, r])
      }
      if (!list.length) return
      const { gl, P } = c, n = c.quad.fill(list.flatMap(r => [-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1].reduce((a, v, i) => (i % 2 ? a.push(v, ...r) : a.push(v), a), [])))
      P.use({ res: [c.W, c.H], time: c.time, kick: f.kick, lit: c.tone(0), c1: c.tone(1), c2: c.tone(1), glow: c.glow }); c.bind('sheet', 0, c.sheet)
      for (const s of [1, 0]) { gl.uniform1f(P.u('shade'), s); gl.drawArrays(gl.TRIANGLES, 0, n) }
    },
  }
  /** One line of the exact distance to the nearest edge (Felzenszwalb & Huttenlocher). */
  const V = new Uint16Array(4096), Z = new Float32Array(4097), F = new Float32Array(4096)
  function near(g, off, step, n) {
    V[0] = 0; Z[0] = -1e20; Z[1] = 1e20; F[0] = g[off]
    for (let q = 1, k = 0, s; q < n; q++) { F[q] = g[off + q * step]; do { const r = V[k]; s = (F[q] - F[r] + q * q - r * r) / (q - r) / 2 } while (s <= Z[k] && --k > -1); V[++k] = q; Z[k] = s; Z[k + 1] = 1e20 }
    for (let q = 0, k = 0; q < n; q++) { while (Z[k + 1] < q) k++; const r = V[k]; g[off + q * step] = F[r] + (q - r) ** 2 }
  }

  // ---- Ribbon ----
  // A strip of satin, one line printed on each side. A turn runs along it and the next line is there; for a new part it also throws a loop.
  const SEG = 260, BAND = 25 // BAND: half its height
  const ribbon = {
    font: '760 %s Anybody', size: 29, row: 1, rows: 1, room: 700, tall: 60, pad: [70, BAND], depth: true,
    vert: `in vec3 p, n; in vec3 s; uniform vec2 res; uniform float shade; out vec3 N, S, P;
void main() { float z = 1. / (1. - p.z / 900.); vec2 o = p.xy * z + shade * vec2(2., -9.); gl_Position = vec4(o / res * 2., -p.z / 600., 1.); N = n; S = s; P = p; }`,
    frag: NOISE + `in vec3 N, S, P; uniform sampler2D front, rear; uniform float shade, half_, sung, sungB, time, kick; uniform vec2 box; uniform vec3 inkA, inkB, clothA, clothB; out vec4 o;
void main() { // S: along (px), across (-1..1), how much of it is lit from inside a fold
  float end = half_ - abs(S.x), v = S.y, notch = end - 15. * (1. - abs(v)), e = fwidth(notch) + .001; float a = clamp(notch / e + .5, 0., 1.); if (a <= 0.) discard;
  if (shade > .5) { o = vec4(0., 0., 0., .20 * smoothstep(1., .55, abs(v)) * smoothstep(0., 26., end)); return; }
  bool f = !gl_FrontFacing; vec3 n = normalize(f ? N : -N), cloth = f ? clothA : clothB, ink = f ? inkA : inkB; float y = f ? v : -v;
  float rib = .5 + .5 * sin(S.x * 2.6), weave = noise(vec2(S.x * .9, v * 34.)); vec3 L = normalize(vec3(-.25, .75, .62)), H = normalize(L + vec3(0., 0., 1.));
  float dif = clamp(dot(n, L), 0., 1.), side = clamp(dot(n, normalize(vec3(.6, -.5, .6))), 0., 1.), t = dot(n, H), sheen = pow(clamp(t, 0., 1.), 22.), glint = pow(clamp(dot(n, normalize(vec3(.35, .25, .9))), 0., 1.), 60.);
  vec3 c = cloth * (.26 + .86 * dif + .14 * side) * (.965 + .035 * rib) * (.97 + .06 * weave); c += (cloth * .7 + .3) * (.42 * sheen + .22 * glint);
  float edge = smoothstep(.80, .83, abs(v)) * smoothstep(.90, .87, abs(v)); c = mix(c, c * 1.18 + .05, edge); c *= 1. - .35 * smoothstep(.93, 1., abs(v));                        // the woven border
  vec2 u = vec2(S.x, y * ${BAND}.) / box + .5; vec4 k = u == clamp(u, 0., 1.) ? (f ? texture(front, u) : texture(rear, u)) : vec4(0.);
  float at = f ? sung : sungB, on = smoothstep(at + 9., at - 9., S.x), here = exp(-pow((S.x - at) / 34., 2.)); vec3 w = mix(mix(c, ink, .56), ink * (.86 + .2 * dif) + .10 * sheen, on); w += .25 * here * (on > 0. && at < half_ ? 1. : 0.);
  c = mix(c, w, k.r); o = vec4(clamp(c, 0., 1.) * a, a); }`,
    setup(c) { c.strip = c.stream([3, 3, 3], ['p', 'n', 's']); c.sides = [0, 1].map(() => ({ t: null, line: null })); c.up = 0; c.half = 0; c.turnAt = -1e9; c.cloth = [0, 1] },
    print(c, o, side) {
      const h = BAND * 2, W = Math.ceil(o.wide + 40), q = Math.min(3, c.q * 1.25), cv = document.createElement('canvas'), S = c.sides[side], gl = c.gl; cv.width = Math.ceil(W * q); cv.height = Math.ceil(h * q); const p = cv.getContext('2d'); p.scale(q, q); p.fillStyle = '#000'; p.fillRect(0, 0, W, h); p.fillStyle = '#f00'; p.textBaseline = 'alphabetic'
      for (const u of o.units) { p.font = this.font.replace('%s', `${u.px}px`); p.fontStretch = u.st || 'normal'; p.fillText(u.text, W / 2 + u.x - u.wide / 2, h / 2 + o.size * 0.35) }
      if (S.t) gl.deleteTexture(S.t); S.t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, S.t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)
      S.box = [W, h]; S.line = o; S.colour = ((o.part || 0) * 2 + (o.i % 2)) % 4
    },
    begin(c, o) { c.up ^= 1; this.print(c, o, c.up); c.turnAt = c.now; c.turns = (c.turns || 0) + 1; c.long = clamp(o.room * 0.9, 420, 820); c.loop = o.big ? c.now : 0 },
    draw(c, f, dt) {
      const o = c.cur, last = c.gone.at(-1), show = o || last; if (!show || !c.sides[c.up].t) return
      const t = f.now - c.turnAt, to = o ? o.wide / 2 + 62 : 0, first = !c.half; c.x ??= show.x; c.y ??= show.y
      c.half += (to - c.half) * (1 - Math.exp(-dt * (o ? 7 : 9))); const g = 1 - Math.exp(-dt * 8); c.x += (show.x - c.x) * g; c.y += (show.y - c.y) * g; if (!o && c.half < 4) { c.half = 0; return }
      // walk along it: its direction, and how far it's turned over, at every step
      const L = c.half, ds = 2 * L / SEG, R = 23, loop = c.loop ? (f.now - c.loop) / 950 : 2, at = mix(-L - TAU * R, L + TAU * R, loop < 1 ? soft(loop) : 1), sweep = c.long, dir = o?.rtl ? -1 : 1
      const pts = []; let x = 0, y = 0, z = 0
      const land = t > sweep + 420 ? 1 : 0, wave = 2.2 + 2.6 * f.energy + 2 * f.kick * c.punch
      for (let i = 0; i <= SEG; i++) {
        const s = -L + i * ds, u = clamp((s - at) / (TAU * R) + 0.5), end = soft(1 - (L - Math.abs(s)) / 70), near = loop < 1 ? 1 : 0
        let a = 0.030 * wave * Math.cos(s * 0.011 - c.time * 1.5) + end * Math.sign(s) * 0.55 * Math.sin(c.time * 1.1 + (s > 0 ? 1.3 : 0)) - end * Math.sign(s) * 0.25; if (near) a += (c.place.y > 0 ? -1 : 1) * TAU * (u * u * (3 - 2 * u))
        const k = (t - (s * dir / L * 0.5 + 0.5) * sweep * 0.62) / (sweep * 0.55), turn = k <= 0 ? 0 : k >= 1 ? 1 : soft(k) + 0.05 * Math.sin(k * Math.PI * 2) * (1 - k)
        const th = Math.PI * (turn - 1) + 0.13 * Math.sin(s * 0.013 + c.time * 1.2) + end * 0.34 * Math.sign(s) * Math.sin(c.time * 0.8 + Math.sign(s))
        x += Math.cos(a) * ds; y += Math.sin(a) * ds; const lift = near && u > 0 && u < 1 ? 30 * Math.sin(Math.PI * u) * (u - 0.5) * 2 : 0
        pts.push([x, y, lift, a, th, s])
      }
      const mid = pts[SEG >> 1], cx = (pts[0][0] + pts[SEG][0]) / 2, cy = loop < 1 ? pts[0][1] + (pts[SEG][1] - pts[0][1]) / 2 : mid[1], data = [], flip = c.up // which side is up now
      const X = c.x - c.W / 2, Y = c.H / 2 - c.y
      for (const [px, py, pz, a, th, s] of pts) {
        const ct = Math.cos(th), st = Math.sin(th), bx = -Math.sin(a) * ct, by = Math.cos(a) * ct, bz = st, nx = Math.sin(a) * st, ny = -Math.cos(a) * st, nz = ct // across the band, and out of it
        for (const v of [-1, 1]) { const e = v * BAND; data.push(X + px - cx + bx * e, Y + py - cy + by * e, pz + bz * e, nx, ny, nz, s, v, 0) }
      }
      const { gl, P } = c, n = c.strip.fill(data), S = c.sides, A = S[flip], B = S[flip ^ 1].t ? S[flip ^ 1] : A, cols = c.cloths()
      const sung = l => { if (!l?.words.length) return -1e5; const w = l.words.findLast(w => f.p >= w.t), rtl = l.rtl ? -1 : 1; return !w ? -1e5 : w === l.words.at(-1) && f.p > w.t + w.d ? 1e5 : w.x - rtl * w.wide / 2 + rtl * w.wide * clamp((f.p - w.t) / w.d) }
      const from = Math.min(A.box[0], 1e9); P.use({ res: [c.W, c.H], half_: L, time: c.time, kick: f.kick, box: A.box, sung: A.line === o ? sung(o) : 1e5, sungB: 1e5, clothA: cols[A.colour], clothB: cols[B.colour], inkA: cols.ink[A.colour], inkB: cols.ink[B.colour] })
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A.t); gl.uniform1i(P.u('front'), 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, B.t); gl.uniform1i(P.u('rear'), 1); gl.uniform2f(P.u('boxB'), ...B.box)
      gl.disable(gl.DEPTH_TEST); gl.uniform1f(P.u('shade'), 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, n); gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniform1f(P.u('shade'), 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, n)
    },
  }
  ribbon.frag = ribbon.frag.replace('uniform vec2 box;', 'uniform vec2 box, boxB;').replace('vec2 u = vec2(S.x, y * ' + BAND + '.) / box + .5;', 'vec2 u = vec2(S.x, y * ' + BAND + '.) / (f ? box : boxB) + .5;')

  // ---- Dust ----
  // The grains of the old line are blown away and settle as the new one. Once they lie still, the letters are simply there, sharp.
  const GRAINS = 20000
  const dust = {
    font: '780 %s Anybody', size: 46, row: 1.2, rows: 2, room: 760, pad: [14, 8], wide: true,
    vert: NOISE + `in vec2 a; in vec4 path; in vec4 kind; uniform vec2 res, wind; uniform float q, since, span, amp, big, time; out vec4 col; flat out float size;
// a: which corner. path: from (x, y) to (x, y). kind: chance, how far along the line it starts and ends, is there a place to go to (1), to come from (2), both (3)
vec2 swirl(vec2 p) { float e = .7; return vec2(noise(p + vec2(0., e)) - noise(p - vec2(0., e)), noise(p - vec2(e, 0.)) - noise(p + vec2(e, 0.))) / e; }
void main() {
  float r = kind.x, go = clamp((since - span * (.44 * kind.y + .10 * r)) / (span * .50), 0., 1.), k = go * go * (3. - 2. * go), air = sin(3.14159 * k); vec2 p = mix(path.xy, path.zw, k);
  vec2 f = swirl(p * .011 + vec2(time * .25, r * .8)) + .5 * swirl(p * .027 + 5. + time * .4) + .30 * vec2(cos(r * 91.), sin(r * 57.)); p += (f * 62. + wind * (.5 + r)) * air * amp * (1. + 1.1 * big);
  if (kind.w < 1.5 && kind.w > .5) p += (1. - k) * (1. - k) * (vec2(-120., 60. * (r - .5)) + f * 80.); if (kind.w > 1.5 && kind.w < 2.5) p += k * k * (vec2(150., 70. * (r - .3)) + f * 90.);
  float there = kind.w > 2.5 ? 1. : kind.w > 1.5 ? 1. - k : k, rest = smoothstep(.985, 1., go) * step(1., mod(kind.w, 2.)); size = mix(.62, .95, air) * mix(.6, 1.35, fract(r * 7.3)) * q;
  vec2 o = p / res * 2. + a * (size + 1.6 * q) / (res * q) * 2.; gl_Position = vec4(o, 0., 1.); col = vec4(a * (size + 1.6 * q), there * (1. - rest) * smoothstep(0., .03, go), r); }`,
    frag: `in vec4 col; flat in float size; uniform vec3 glow, body; uniform float q; out vec4 o;
void main() { float d = length(col.xy), in_ = clamp(size - d + .5, 0., 1.), rim = smoothstep(size + 1.4 * q, size * .6, d) * .20; float w = fract(col.w * 13.7); vec3 c = w < .42 ? body : w < .76 ? glow : vec3(.10, .105, .125); o = vec4(c * in_, max(in_, rim)) * col.z; }`,
    // the line at rest
    vertB: 'in vec2 a; in vec4 at; uniform vec2 res; out vec2 u, w; void main() { u = a * .5 + .5; w = a * at.zw; gl_Position = vec4((at.xy + w) / res * 2., 0., 1.); }',
    fragB: NOISE + `in vec2 u, w; uniform sampler2D t; uniform float since, span, off, half_, p; uniform vec2 when[40]; uniform vec3 glow; out vec4 o;
void main() { vec4 s = texture(t, u); float e = w.x / half_ * .5 + .5, r = noise(w * .55) * .6 + noise(w * .16) * .4, k;
  if (off < 0.) k = clamp((since - span * (.44 * e + .47)) / (span * .13) + (r - .5) * 1.2, 0., 1.); else k = 1. - clamp((off - span * (.44 * e - .02)) / (span * .10) + (r - .5) * 1.4, 0., 1.);
  vec2 z = when[int(s.b * 255. / 6. + .5)]; float now = p - z.x, on = smoothstep(0., min(180., z.y), now), hot = on * (1. - smoothstep(z.y + 40., z.y + 380., now));
  vec3 c = mix(mix(vec3(.64, .655, .69), vec3(.985, .98, .965), on), glow, hot); float a = max(s.r, s.g * .92); o = vec4(mix(vec3(.072, .076, .092), c, s.r / max(a, .001)) * a, a) * k; }`,
    setup(c) { c.grain = c.stream([2, 4, 4], ['a', 'path', 'kind']); c.PB = c.program(this.vertB, this.fragB, ['a', 'at']); c.face = c.stream([2, 4], ['a', 'at'], c.PB); c.count = 0 },
    /** The line as a picture (letter, its dark edge, which word) and as places where grains lie, from left to right. */
    place(c, o) {
      if (o.pic) return
      const q = c.q * 1.1, W = Math.ceil(o.wide + 60), H = Math.ceil(o.high + 40), cv = document.createElement('canvas'); cv.width = Math.ceil(W * q); cv.height = Math.ceil(H * q); const p = cv.getContext('2d', { willReadFrequently: true }); p.scale(q, q); p.fillStyle = '#000'; p.fillRect(0, 0, W, H); p.globalCompositeOperation = 'lighter'; p.lineJoin = 'round'; p.textBaseline = 'alphabetic'
      for (const w of o.words) { p.fillStyle = `rgb(0 0 ${Math.min(39, w.i) * 6})`; const row = o.high / o.rows, y = H / 2 + (w.row - o.rows / 2) * row; p.fillRect(Math.round((W / 2 + w.x - w.wide / 2 - 6) * q) / q, Math.round(y * q) / q, Math.round((w.wide + 12) * q) / q, Math.round(row * q) / q) }
      for (const u of o.units) { p.font = this.font.replace('%s', `${u.px}px`); p.fontStretch = u.st || 'normal'; const x = W / 2 + u.x - u.wide / 2, y = H / 2 + u.y; p.strokeStyle = p.fillStyle = '#0f0'; p.lineWidth = 6.4; p.strokeText(u.text, x, y); p.fillText(u.text, x, y); p.fillStyle = '#f00'; p.fillText(u.text, x, y) }
      const px = p.getImageData(0, 0, cv.width, cv.height).data, on = []; for (let i = 0; i < px.length; i += 4) if (px[i] > 128) on.push(i / 4)
      const n = Math.min(GRAINS, on.length), at = new Float32Array(n * 2), xs = []; for (let i = 0; i < n; i++) { const j = on[Math.floor((i + chance(i)) / n * on.length)]; xs.push([(j % cv.width + 0.5) / q - W / 2, H / 2 - ((j / cv.width | 0) + 0.5) / q]) }
      xs.sort((a, b) => a[0] - b[0] + (a[1] - b[1]) * 0.02).forEach((v, i) => { at[i * 2] = v[0]; at[i * 2 + 1] = v[1] })
      o.grains = at; o.pic = cv; o.box = [W, H]
    },
    ahead(c, L) { if (c.next?.L === L) return false; c.next = c.set(L); c.next.L = L; this.place(c, c.next); return false },
    begin(c, o) {
      const was = c.gone.at(-1), A = was?.grains, B = o?.grains, a = A ? A.length / 2 : 0, b = B ? B.length / 2 : 0, n = Math.max(a, b), rows = new Float32Array(n * 6 * 10), corner = [-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]; let k = 0
      const at = (s, i, N, o) => { const j = N >= n ? i : Math.floor(i * N / n); return [s[j * 2] + o.x - c.W / 2, s[j * 2 + 1] + c.H / 2 - o.y] }
      for (let i = 0; i < n; i++) {
        const r = chance(i * 3 + 1), f = A && at(A, i, a, was), t = B && at(B, i, b, o), x = f || t, y = t || f, w = was || o, e = clamp((x[0] - w.x + c.W / 2) / w.wide + 0.5), row = [x[0], x[1], y[0], y[1], r, f ? e : clamp((t[0] - o.x + c.W / 2) / o.wide + 0.5), 0, f && t ? 3 : f ? 2 : 1]
        for (let j = 0; j < 12; j += 2) { rows[k++] = corner[j]; rows[k++] = corner[j + 1]; for (const v of row) rows[k++] = v }
      }
      c.count = c.grain.fill(rows); c.blown = c.now; const room = o?.room || 600; c.long = clamp(room * 1.25, 620, o?.big ? 1300 : 1050); c.gust = o?.big ? 1 : 0; c.amp = o?.amp || 1
      for (const x of c.pics || []) if (x !== was) c.gl.deleteTexture(x.tex); c.pics = [was, o].filter(x => x?.tex); if (o && !o.tex) { o.tex = c.picture(o.pic); c.pics.push(o) }
    },
    leave(c) { this.begin(c, null) },
    draw(c, f) {
      const { gl } = c, since = f.now - c.blown, was = c.gone.at(-1)
      const line = (o, off) => {
        const B = c.PB, when = new Float32Array(80); o.words.slice(0, 40).forEach((w, i) => { when[i * 2] = w.t; when[i * 2 + 1] = w.d })
        const n = c.face.fill([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1].flatMap((v, i, a) => i % 2 ? [] : [v, a[i + 1], o.x - c.W / 2, c.H / 2 - o.y, o.box[0] / 2, o.box[1] / 2]))
        B.use({ res: [c.W, c.H], since, span: c.long, off, half_: o.wide / 2, p: f.p, glow: c.glow }); gl.uniform2fv(B.u('when[0]'), when); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, o.tex); gl.uniform1i(B.u('t'), 0); gl.drawArrays(gl.TRIANGLES, 0, n)
      }
      if (was?.tex && since < c.long) line(was, since); if (c.cur?.tex) line(c.cur, -1)
      if (since < c.long * 1.06 && c.count) { c.grain.on(); c.P.use({ res: [c.W, c.H], q: c.q, since, span: c.long, amp: c.amp, big: c.gust, time: f.now / 1000 % 1000, wind: [46, 18], glow: c.glow, body: [0.97, 0.965, 0.95] }); gl.drawArrays(gl.TRIANGLES, 0, c.count) }
    },
  }

  const LOOKS = { balloon, ribbon, dust }

  function make(canvas, kind) {
    const K = LOOKS[kind], gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: kind === 'ribbon', depth: !!K.depth, powerPreference: 'high-performance' }); if (!gl) return null
    gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear'); const side = gl.getExtension('KHR_parallel_shader_compile')
    let timed = true, soonAt = null, beads = null
    const c = {
      gl, K, W: 0, H: 0, q: 1, now: 0, time: Math.random() * 90, cur: null, gone: [], next: null, place: { x: 0, y: 0, next: 0 }, punch: 0.7, glow: [1, 0.65, 0.56], tones: null, pal: null,
      program(v, f, names) {
        const p = gl.createProgram(), sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); return x }, U = {}
        names.forEach((n, i) => gl.bindAttribLocation(p, i, n)); const vs = sh(gl.VERTEX_SHADER, HEAD + v), fs = sh(gl.FRAGMENT_SHADER, HEAD + f); gl.linkProgram(p); let ok = false
        return { u: n => U[n] ??= gl.getUniformLocation(p, n), ready() { if (ok) return true; if (side && !gl.getProgramParameter(p, side.COMPLETION_STATUS_KHR)) return false; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${kind}: ${gl.getShaderInfoLog(fs) || gl.getShaderInfoLog(vs) || gl.getProgramInfoLog(p)}`); return ok = true },
          use(vals) { gl.useProgram(p); for (const n in vals) { const l = this.u(n), v = vals[n]; if (l) Array.isArray(v) ? v.length === 2 ? gl.uniform2fv(l, v) : gl.uniform3fv(l, v) : gl.uniform1f(l, v) } } }
      },
      /** A buffer that's filled anew when something moves. */
      stream(sizes, names) {
        const b = gl.createBuffer(), va = gl.createVertexArray(), all = sizes.reduce((a, b) => a + b, 0); let size = 0
        gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, b); let at = 0; sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, all * 4, at); at += n * 4 })
        return { on() { gl.bindVertexArray(va) }, fill(list) { gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, b); const d = list instanceof Float32Array ? list : new Float32Array(list); if (d.length > size) { size = d.length; gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW) } else gl.bufferSubData(gl.ARRAY_BUFFER, 0, d); return d.length / all } }
      },
      tex(w, h, fmt) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return { t } },
      picture(cv) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t },
      bind(n, unit, x) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x.t); gl.uniform1i(c.P.u(n), unit) },
      set: L => setLine(K, L, timed, c.W - 110),
      /** Strong colours of the cover, in the order it uses them; grey covers stay silver. */
      tone(i) { return c.strong[i % c.strong.length] },
      strong: [[0.93, 0.3, 0.22], [0.98, 0.72, 0.42]],
      cloths() { const s = c.strong, dark = v => { const m = v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11; return v.map(x => (m + (x - m) * 0.72) * 0.34 + 0.035) }, pale = v => v.map(x => mix(x, 1, 0.82)), a = s[0], b = s[1 % s.length], r = [a, pale(a), dark(b), b].map(v => v.map(x => clamp(x) ** 1.05)); r.ink = r.map(v => v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11 > 0.62 ? [0.09, 0.09, 0.11] : [1, 0.99, 0.965]); return r },
    }
    c.P = c.program(K.vert, K.frag, kind === 'balloon' ? ['a', 'at', 'turn', 'uv', 'how'] : kind === 'ribbon' ? ['p', 'n', 's'] : ['a', 'path', 'kind']); K.setup(c)
    const PD = c.program('in vec2 a; in vec4 at; uniform vec2 res; out vec2 w; flat out vec2 r; void main() { w = a * (at.z + 5.); r = at.zw; gl_Position = vec4((at.xy + w) / res * 2., 0., 1.); }', 'in vec2 w; flat in vec2 r; uniform vec3 glow; uniform float q; out vec4 o; void main() { float d = length(w), in_ = clamp((r.x - d) * q + .5, 0., 1.), rim = clamp((r.x + 2.6 - d) * q + .5, 0., 1.) * .9, f = clamp((r.x * r.y - d) * q + .5, 0., 1.); o = vec4(mix(mix(vec3(.07, .075, .09), vec3(.60, .615, .64), in_), glow, f) * rim, rim); }', ['a', 'at']); const dotsAt = c.stream([2, 4], ['a', 'at'])
    canvas.style.visibility = 'hidden'
    function compose(L, info) {
      const o = c.next?.L === L && !L.dots ? c.next : {}; Object.assign(o, info, { L, off: null, at: c.now }); c.next = null
      if (L.dots || L.blank) Object.assign(o, { dots: !!L.dots, wide: 70, high: 26, rows: 0, units: [], words: [] }); else { if (!o.units) Object.assign(o, c.set(L)); K.place?.(c, o) }
      Object.assign(api, seat(o, c.place, c.W, c.H, K.pad)); return o
    }
    const api = {
      canvas, kind, paper: false, scale: 1, wide: 0, high: 0, at: [0, 0], get up() { return c.P.ready() && PD.ready() && (!c.PB || c.PB.ready()) },
      lyrics(l, o = {}) { timed = o.timed !== false; soonAt = c.next = null },
      show(L, now, soon, info = {}) {
        if (!api.up || !resize()) return false
        c.now = now; api.soon = soon; if (c.cur?.L === L) return true
        const was = c.cur; c.cur = null; if (was) { was.off = now; c.gone.push(was); while (c.gone.length > 2) c.gone.shift() }
        const o = compose(L, info); if (was) was.next = o; c.cur = o; if (o.rows) K.begin?.(c, o); else if (was?.rows) K.leave?.(c)
        return true
      },
      anchor(x, y, next) { Object.assign(c.place, { x, y, next: next && kind !== 'ribbon' ? 22 : 0 }) },
      paint(t, p) {
        c.tones = t; c.glow = hex(t.glow); const css = v => '#' + v.map(x => Math.round(clamp(x) * 255).toString(16).padStart(2, '0')).join('')
        const own = p ? p.slice(1).filter(v => Math.max(...v) - Math.min(...v) > 0.14).map(v => Stage.tones(css(v))) : [], far = own.find(x => Math.hypot(...x.lit.map((v, i) => v - t.lit[i])) > 0.22)
        c.strong = Math.max(...t.lit) - Math.min(...t.lit) < 0.1 ? [[0.62, 0.64, 0.68], [0.86, 0.87, 0.89]] : [t.lit, far ? far.lit : hex(t.glow).map((v, i) => v * 0.8 + t.lit[i] * 0.2)]
      },
      art() {}, wind() {}, settle() {}, fit() {},
      frame(f) {
        if (gl.isContextLost() || !api.up || !resize()) return
        if (canvas.style.visibility) canvas.style.visibility = ''
        c.now = f.now; c.punch = f.punch; if (f.playing) c.time += Math.min(0.05, f.dt); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        c.gone = c.gone.filter(o => f.now - o.off < 1700); const cur = c.cur, gone = c.gone
        const list = []; for (const o of [...gone, ...(cur ? [cur] : [])]) if (o.dots) { const v = clamp((f.p - o.L.t) / o.L.d) * 3; for (let j = 0; j < 3; j++) { const k = o.off == null ? spring(f.now - o.at - 160 - j * 90, 2.4, 0.5) : 1 - out((f.now - o.off - j * 40) / 240); if (k > 0.01) for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [-1, 1], [1, -1], [1, 1]]) list.push(x, y, o.x + (j - 1) * 24 - c.W / 2, c.H / 2 - o.y + 7 * (f.beat % 3 === j ? f.kick * c.punch : 0), 6.2 * k, out(clamp(v - j))) } }
        c.gone = gone.filter(o => o.rows); c.cur = cur?.rows ? cur : null; gl.disable(gl.DEPTH_TEST); K.draw(c, f, Math.min(1 / 24, f.dt)); c.gone = gone; c.cur = cur
        if (list.length) { gl.disable(gl.DEPTH_TEST); const n = dotsAt.fill(list); PD.use({ res: [c.W, c.H], q: c.q, glow: c.glow }); gl.drawArrays(gl.TRIANGLES, 0, n) }
        if (api.soon && api.soon !== soonAt && f.now - (cur?.at || 0) > 700) { if (!K.ahead?.(c, api.soon)) soonAt = api.soon; if (c.next) c.next.L = api.soon }
      },
      drop() { gl.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove() },
    }
    function resize() {
      const W = canvas.clientWidth, H = canvas.clientHeight, q = devicePixelRatio; if (!W || !H) return false
      if (canvas.width !== Math.round(W * q) || canvas.height !== Math.round(H * q)) { canvas.width = Math.round(W * q); canvas.height = Math.round(H * q); Object.assign(c, { W, H, q }); c.next = soonAt = null; const was = c.cur; if (was) { c.gone = []; c.cur = null; const o = compose(was.L, { i: was.i, part: was.part, big: was.big, room: was.room, amp: was.amp }); c.cur = o; if (o.rows) K.begin?.(c, o) } }
      return true
    }
    return api
  }
  return Object.assign(make, { of: style => LOOKS[style] ? style : null })
})()
