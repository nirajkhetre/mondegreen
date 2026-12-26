// Letters made of something: liquid metal that flows from one line into the next; and for full screen a fogged window, sunlight on a wall
// and a record. Each line is drawn once with the page's own fonts, the graphics card works out how far every point is from
// an edge and how thick the letters would be if they were filled, and one small shader per material does the rest.
// What's sung is a pure function of the song's position (every point of a line knows the moment it's sung), so seeking and
// pausing can never knock it out of step. Plain WebGL2, no library. Lengths are CSS pixels, y points up.
const Matter = (() => {
  const SPAN = 1024, ROWS = 4
  const WIDTHS = [['extra-condensed', 62.5], ['condensed', 75], ['semi-condensed', 87.5], ['normal', 100], ['semi-expanded', 112.5], ['expanded', 125], ['extra-expanded', 150]]
  const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))

  const VERT = '#version 300 es\nin vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }'
  const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n'
  // where the edge is: each point keeps the way to the nearest one, handed on from further and further neighbours
  const SEED = HEAD + `uniform sampler2D t; out vec4 o;
void main() { ivec2 p = ivec2(gl_FragCoord.xy); float a = texelFetch(t, p, 0).r, lo = 1., hi = 0.; vec2 g = vec2(0.);
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { float v = texelFetch(t, p + ivec2(x, y), 0).r; lo = min(lo, v); hi = max(hi, v); g += vec2(x, y) * v; }
  bool edge = (a > .003 && a < .997) || (a >= .997 && lo < .003) || (a <= .003 && hi > .997);
  o = vec4(edge && length(g) > 1e-4 ? normalize(g) * (.5 - a) : vec2(900.), a, 0.); }`
  const HAND = HEAD + `uniform sampler2D t; uniform int s; out vec4 o;
void main() { ivec2 p = ivec2(gl_FragCoord.xy), z = textureSize(t, 0) - 1; vec4 b = texelFetch(t, p, 0); float bd = dot(b.xy, b.xy);
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { ivec2 q = p + ivec2(x, y) * s; if (q != clamp(q, ivec2(0), z)) continue; vec2 v = texelFetch(t, q, 0).xy + vec2(x, y) * float(s); float d = dot(v, v); if (d < bd) { bd = d; b.xy = v; } }
  o = b; }`
  // how thick the letters are: a film blown up inside their outline (its square is what's kept here)
  const FILL = HEAD + `uniform sampler2D t, m; uniform float s; out vec4 o;
void main() { vec2 p = gl_FragCoord.xy, z = vec2(textureSize(t, 0)); float h = 0.; vec2 k = vec2(s, 0.);
  h += texture(t, (p + k.xy) / z).r + texture(t, (p - k.xy) / z).r + texture(t, (p + k.yx) / z).r + texture(t, (p - k.yx) / z).r;
  h += texture(t, (p + k.xx) / z).r + texture(t, (p - k.xx) / z).r + texture(t, (p + vec2(s, -s)) / z).r + texture(t, (p + vec2(-s, s)) / z).r;
  o = vec4((h / 8. + .75 * s * s) * smoothstep(.3, .7, texture(m, p / z).b), 0., 0., 0.); }`
  const CAST = HEAD + `uniform sampler2D t, h; uniform float k; out vec4 o;
void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 v = texelFetch(t, p, 0); o = vec4(min(length(v.xy), 400.) * (v.z > .5 ? -1. : 1.) * k, sqrt(max(texelFetch(h, p, 0).r, 0.)) * k, 0., 0.); }`

  const COMMON = HEAD + `out vec4 o;
uniform sampler2D A, Aat, B, Bat, art, haze, back; // A: the line that's on, B: the one before it
uniform vec2 res, box; uniform float ppx, rad, lift;
uniform vec4 slab, rowA, rowB; // slab: centre, half size. row: how many, how high, the song's position in the line, the letters' thickness
uniform vec2 from; uniform float since, span, big, reach, two, deep; // from: where the old line hangs. since: ms into the change, span: how long it takes
uniform float time, clock, kick, energy, chorus, low, high, hasArt, spin, prog, day; uniform vec3 glow, lit, c0, c1, c2;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y); }
float fbm(vec2 p) { return .5 * noise(p) + .27 * noise(p * 2.03 + 7.1) + .15 * noise(p * 4.1 + 3.7) + .08 * noise(p * 8.3); }
float rr(vec2 q, vec2 b, float r) { vec2 d = abs(q) - b + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
float lum(vec3 c) { return dot(c, vec3(.3, .59, .11)); }
vec2 shape(sampler2D t, vec2 q) { vec2 u = (q - vec2(0., lift)) / box + .5, c = clamp(u, 0., 1.); vec2 s = texture(t, c).xy; return u == c ? s : vec2(max(s.x, 0.) + length((u - c) * box), 0.); }
// for a point: when it's sung (ms into the line), when its word starts, how long it's held, and which word it is
vec4 times(sampler2D t, vec4 row, vec2 q) {
  float r = clamp(floor(row.x * .5 - (q.y - lift) / row.y), 0., row.x - 1.), x = clamp((q.x / box.x + .5) * ${SPAN}. - .5, 0., ${SPAN - 2}.); vec4 a = texelFetch(t, ivec2(int(x), int(r)), 0);
  return vec4(mix(a.x, texelFetch(t, ivec2(int(x) + 1, int(r)), 0).x, fract(x)), a.yzw); }
float near(vec2 q) { float y = clamp(rowA.x * .5 - (q.y - lift) / rowA.y - .5, 0., rowA.x - 1.), f = smoothstep(0., 1., fract(y)); vec2 h = vec2(0., (rowA.x * .5 - .5 - floor(y)) * rowA.y + lift);
  return mix(smoothstep(-60., 190., rowA.z - times(Aat, rowA, vec2(q.x, h.y)).x), smoothstep(-60., 190., rowA.z - times(Aat, rowA, vec2(q.x, h.y - rowA.y)).x), f); }
float ease(float x) { x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
// how far the change is at a point: it runs along the line, or out from the middle when a new part of the song begins
float turned(vec2 q) { float e = clamp(q.x / reach + .5, 0., 1.); if (big > .5) e = abs(e - .5) * 2.; return ease(since / span * 1.7 - e * .7); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
vec2 shapeB(vec2 q) { return two > .5 ? shape(B, q) : vec2(900., 0.); }
vec3 hz(vec2 u) { return texture(haze, u).rgb; }
float grain() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5; }
`
  const LOOSE = `
void main() { // nothing behind it: the letters, a thin dark edge and the shade they throw
  vec2 q = (gl_FragCoord.xy - .5 * res) * ppx - slab.xy; vec2 b = abs(q - vec2(0., lift)); if (since > span && (b.x > slab.z + 20. || b.y > slab.w + 20.)) { o = vec4(0.); return; }
  float cov, d; vec3 c = metal(q, cov, d); float sh = .42 * smoothstep(rowA.w * 1.7, -rowA.w * .4, body(q + vec2(0., 5.)).x), rim = .62 * clamp(1.9 - d / ppx * .8, 0., 1.);
  o = vec4(clamp(c + grain() / 200., 0., 1.) * cov, cov + (1. - cov) * max(sh, rim));
}`
  const FULL = `
void main() { vec2 q = (gl_FragCoord.xy - .5 * res) * ppx; o = vec4(clamp(surface(q - slab.xy, -1e3) + grain() / 160., 0., 1.), 1.); }`

  // ---- the materials ----
  const LIQUID = `
float tube(float d, float w) { float x = clamp(-d / w, 0., 1.); return w * sqrt(x * (2. - x)); }
vec2 body(vec2 q) { // distance to the liquid's edge and its height. While a line changes, the old one lets go of its shape, runs together and closes into the new one
  float w = rowA.w, s = turned(q), a = rowA.z - times(Aat, rowA, q).x; vec2 n = shape(A, q);
  float d = n.x - w * .22 * exp(-pow((a - 30.) / 120., 2.)) - w * .05 * chorus, h = n.y * sqrt(clamp(d / min(n.x, -.3), 0., 1.3));
  if (since > span) return vec2(d, h);
  float k = sin(3.14159 * s), wob = (noise(q * .05 + time * 1.4) - .5) * w * 1.1 * k; vec2 g = shapeB(q + from + vec2(0., s * s * w * 1.4)); float gone = g.x + s * s * w * 2.5 + wob + w * 2. * smoothstep(.84, 1., s), come = n.x + (1. - s) * (1. - s) * w * 2.5 + wob + w * 2. * smoothstep(.16, 0., s);
  float hb = g.y * sqrt(clamp(gone / min(g.x, -.3), 0., 1.3)), ha = n.y * sqrt(clamp(come / min(n.x, -.3), 0., 1.3)); d = mix(smin(gone, come, w * (.2 + (4.4 + 2. * big) * k)) - w * (.55 + .95 * big) * k, d, step(.9999, s));
  if (big > .5) for (int i = 0; i < 9; i++) { float f = float(i), e = hash(vec2(f, 3.)), e2 = hash(vec2(f, 8.)), t = since / 1000. - .06 - .10 * e; if (t < 0. || t > .75) continue; // and for a new part it splashes
    vec2 p = vec2((f / 8. - .5) * reach * .62, 0.) + vec2((f / 8. - .5) * reach * 1.1 + (e - .5) * 120., 150. + 120. * e2) * t + vec2(0., -460.) * t * t; d = smin(d, length(q - p) - w * (.6 + .6 * e2) * (1. - pow(t / .75, 3.)), w * 1.5); }
  return vec2(d, mix(max(max(ha, hb), tube(d, w)), max(ha, hb), 1. - k));
}
vec3 studio(vec3 r) { // what the metal mirrors: a dark room, one wide light above, a strip on the left, the cover across the room
  float a = time * .11; float w = .35 * sin(a * 1.3); r.xz = mat2(cos(w), sin(w), -sin(w), cos(w)) * r.xz; float y = r.y + .04 * sin(r.x * 3. + a * 5.) + .05 * kick;
  vec3 k = hz(vec2(.5 + r.x * .42, .5 + r.y * .42)), c = mix(vec3(.02, .021, .026), k * .62 + .04, smoothstep(-1., -.52, y)); // the floor, lit by the cover
  c *= 1. - .85 * smoothstep(-.60, -.40, y);                                                // the dark where floor meets wall
  c = mix(c, vec3(.84, .87, .92) * .84 + k * .16, smoothstep(-.40, -.24, y));               // the horizon, hard as in chrome
  c = mix(c, vec3(.36, .385, .44) * .62 + k * .46, smoothstep(.14, .80, y));                // the wall above it
  c += vec3(1.05, 1.03, 1.) * smoothstep(.58, .68, y) * smoothstep(.95, .86, y) * smoothstep(.85, .6, abs(r.x + .15)); // the wide light
  c += (.4 + .5 * k) * smoothstep(.09, .05, abs(r.x + .72)) * smoothstep(-.4, -.1, y);      // the strip
  return c;
}
vec3 metal(vec2 q, out float cov, out float d) {
  float st = max(1., rowA.w * .34); vec2 e = vec2(st, 0.), b = body(q); d = b.x; cov = clamp(.5 - d / ppx, 0., 1.); if (cov <= 0.) return vec3(0.);
  vec2 g = vec2(body(q + e.xy).y - body(q - e.xy).y, body(q + e.yx).y - body(q - e.yx).y) / (2. * st); g *= min(1., 3.2 / max(length(g), 1e-4));
  vec4 t = times(Aat, rowA, q); float a = rowA.z - t.x, on = smoothstep(-30., 70., a), wet = step(0., a) * exp(-a / 300.); if (since < span) { float s = turned(q); on = mix(1., on, smoothstep(.45, 1., s)); }
  g += vec2(sin(a * .030) * .55, cos(a * .021 + q.y * .1) * .25) * wet + .05 * vec2(noise(q * .02 + time * .3) - .5, noise(q * .02 + 9. - time * .25) - .5) * 2.;
  vec3 N = normalize(vec3(-g, 1.)), V = normalize(vec3(-q.x / 1100., -q.y / 1100., 1.)), R = reflect(-V, N);
  vec3 c = studio(R); c = pow(c, vec3(1.12)) * 1.06;
  c = max(c, (vec3(.36, .37, .40) + .22 * hz(vec2(.5 + N.x * .4, .5 + N.y * .4))) * smoothstep(-rowA.w * .30, -rowA.w * .02, d)); // the whole edge catches a little light, so a dark reflection never eats the letter
  float f = pow(1. - N.z, 3.); vec3 asleep = mix(vec3(.30, .31, .335), vec3(.52, .53, .56), clamp(N.y * .7 + .35, 0., 1.)) * (.62 + .38 * N.z) + .10 * smoothstep(.75, .95, N.y);
  c = mix(asleep, c, on) + mix(glow, vec3(1.), .35) * exp(-pow((a - 10.) / 60., 2.)) * .55 * step(-200., a);
  return c * (.94 + .10 * chorus + .05 * kick * on);
}
#ifdef WHOLE
vec3 room(vec2 q) { vec2 u = q * ppx / ppx / 900.; float far = length((q + vec2(0., 60.)) * vec2(.8, 1.)) / 900.; vec3 c = mix(vec3(.085, .088, .098), vec3(.035, .036, .042), smoothstep(0., 1.05, far)); return c + hz(vec2(.5 + u.x * .5, .5 + u.y * .5)) * .085 * smoothstep(1.2, .1, far) * (.8 + .5 * energy); }
vec3 surface(vec2 q, float e) {
  float cov, d, c2_, d2; vec3 c = room(q), k = metal(q, cov, d); float base = -deep * .5 - rowA.y * .10; // the letters stand on a dark, still pool
  if (q.y < base + 2. && cov <= 0.) { float y = base - q.y; vec2 w = vec2(sin(y * .11 - time * 1.6) * (1. + y * .02), sin(y * .07 + time) * 1.5) * (1. + 2.5 * kick); vec3 r = metal(vec2(q.x, 2. * base - q.y) + w, c2_, d2); c = mix(c, r, c2_ * .30 * exp(-max(y, 0.) / (rowA.y * .85))); }
  else c *= 1. - .35 * exp(-max(d, 0.) / (rowA.w * 1.2));
  return mix(c, k, cov);
}
#endif`

  // ---- full screen only ----
  const CITY = HEAD + `out vec4 o; uniform vec2 res; uniform float time, kick, energy; uniform vec3 glow, c0, c1, c2;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() { // a street at night, far out of focus, in the cover's colours
  vec2 u = gl_FragCoord.xy / res, p = vec2(u.x * res.x / res.y, u.y); vec3 c = mix(vec3(.030, .036, .058), vec3(.060, .056, .076), smoothstep(.1, .8, u.y)) + c0 * .05;
  for (int l = 0; l < 3; l++) { float s = l == 0 ? 3.2 : l == 1 ? 5.2 : 8.5; vec2 g = p * s + float(l) * 7.3 + vec2(time * (.006 + .004 * float(l)), 0.), i = floor(g);
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 k = i + vec2(x, y); float h = hash(k + float(l) * 31.), h2 = hash(k * 1.7 + 5.); float yy = (k.y + .5 - float(l) * 7.3) / s; if (h > .62 - .22 * smoothstep(.75, .25, yy)) continue;
      vec2 at = k + .5 + (vec2(h2, hash(k + 9.)) - .5) * .8; float r = .24 + .26 * hash(k + 3.), d = length(g - at); vec3 col = h2 < .34 ? mix(c1, vec3(1., .72, .42), .35) : h2 < .62 ? c2 : h2 < .85 ? vec3(1., .74, .46) : glow;
      float tw = .75 + .25 * sin(time * (.4 + h2) + h * 40.), disc = smoothstep(r, r - .06, d); c += col * disc * (.60 + .40 * smoothstep(r * .4, r, d)) * tw * (l == 0 ? .20 : l == 1 ? .30 : .40) * smoothstep(1.02, .55, yy) * smoothstep(-.1, .2, yy) * (.85 + .25 * energy + .12 * kick); } }
  o = vec4(c, 1.); }`
  const RAIN = `
// one sheet of drops: some sit and shrink, a few let go and run. xy: which way they bend the light, z: how much of a drop is here, w: the clean track a runner leaves
vec4 drops(vec2 p, float s, float speed) {
  vec4 r = vec4(0.); vec2 g = p * s, i = floor(g), f = fract(g) - .5; float h = hash(i + s), h2 = hash(i * 1.3 + 2. + s); vec2 c = (vec2(h, h2) - .5) * .62; float life = fract(h * 7. + time * .035), rad = (.07 + .17 * h2) * smoothstep(0., .12, life) * smoothstep(1., .55, life);
  if (h < .70) { vec2 d = (f - c) * vec2(1., .86); float k = length(d) / max(rad, .001); if (k < 1.) { r.xy = d / rad; r.z = smoothstep(1., .82, k); } }
  vec2 q = vec2(p.x * s * .55, p.y * s * .10); float col = floor(q.x), hc = hash(vec2(col, 17. + s)); q.y += time * speed * (.35 + hc) * .1 + hc * 9.; float cell = floor(q.y), hh = hash(vec2(col, cell)); if (hh < .42) {
    float fy = fract(q.y), y0 = .16 + .10 * hc, sway = sin(p.y * s * 1.3 + hc * 20.) * .10 + sin(p.y * s * 3.1 + hh * 9.) * .035, x = (fract(q.x) - .5) - (hh - .21) * .9 - sway; vec2 d = vec2(x / .55, (fy - y0) / .10); float k = length(vec2(d.x, d.y > 0. ? d.y * .72 : d.y)) / .20;
    if (k < 1.) { r.xy = d / .20; r.z = max(r.z, smoothstep(1., .8, k)); }
    r.w = smoothstep(.085, .05, abs(x)) * smoothstep(y0, y0 + .03, fy) * smoothstep(.98, .5, fy); }
  return r; }
float runs(sampler2D t, vec2 q, vec4 row, float w) { float cw = w * 1.9, k = floor(q.x / cw), h = hash(vec2(k, 7. + row.x)), x = (fract(q.x / cw) - .5) + sin(q.y * .035 + h * 30.) * .10, a = row.z * .8 - (q.x / box.x + .5) * 1200.; if (h < .66 || a < 0.) return 0.;
  float len = (h - .60) * 330. * (1. - exp(-a / (1500. + 2500. * h))); for (int j = 1; j <= 7; j++) if (shape(t, q + vec2(0., len * float(j) / 7.)).x < -w * .25) return smoothstep(.17, .10, abs(x)) * smoothstep(0., 4., len); return 0.; }
vec3 street(vec2 u, float l) { return textureLod(back, clamp(u, .002, .998), l).rgb; }
vec3 surface(vec2 q, float e) {
  vec2 full = res * ppx, u = (q + slab.xy) / full + .5, p = (q + slab.xy) / 100.; float w = rowA.w, s = turned(q), a = rowA.z - times(Aat, rowA, q).x, in_ = smoothstep(.34, 1., s), off_ = 1. - smoothstep(0., .62, s); vec2 n = shape(A, q); bool was = false;
  if (two > .5) { vec2 g = shapeB(q + from); if (g.x + (1. - off_) * w * 3. < n.x + (1. - in_) * w * 3.) { n = g; in_ = off_; a = rowB.z - times(Bat, rowB, q + from).x; was = true; } } // the old words fog over while the new ones are drawn
  // a finger writes on the fogged glass: a faint trace first, then wiped clear as it's sung
  float edge = (noise(q * .045) - .5) * w * .26 + (noise(q * .13) - .5) * 1.2, dn = n.x + edge, wipe = smoothstep(1.5, -1.5, dn + (was ? (1. - in_) * (w * .4 + 9. * noise(q * .09)) : 0.)) * in_;
  float sung = smoothstep(-30., 70., a), clear = wipe * mix(.30, 1., sung);
  vec2 z = q + (was ? from : vec2(0.)); vec2 g_ = (was ? vec2(shape(B, z + vec2(1.5, 0.)).x - shape(B, z - vec2(1.5, 0.)).x, shape(B, z + vec2(0., 1.5)).x - shape(B, z - vec2(0., 1.5)).x) : vec2(shape(A, z + vec2(1.5, 0.)).x - shape(A, z - vec2(1.5, 0.)).x, shape(A, z + vec2(0., 1.5)).x - shape(A, z - vec2(0., 1.5)).x)) / 3. * smoothstep(-w, 0., n.x);
  // water gathers under the strokes and some of it runs down
  float run = runs(A, q, rowA, w) * s; if (two > .5) run = max(run, runs(B, q + from, rowB, w) * (1. - s));
  clear = max(clear, run * .95);
  vec4 d1 = drops(p, 1.15, 1.), d2 = drops(p + 3.3, 2.3, 1.5), d3 = drops(p + 8.1, 4.6, .6); clear = max(clear, max(max(d1.z, d2.z), max(d1.w, d2.w * .8)));
  vec2 bend = d1.xy * d1.z * .11 + d2.xy * d2.z * .08 + d3.xy * d3.z * .05; float drop = max(max(d1.z, d2.z), d3.z * .7);
  vec3 fog = street(u + bend * .3, 5.2) * .62 + street(u, 6.5) * .55 + vec3(.115, .125, .145) + (fbm(q * .012 + 4.) - .5) * .030; fog += (noise(q * 1.1) - .5) * .014;
  vec3 seen = street(u - bend * (1. + .5 * drop), 1.2 + 1.5 * drop) * (1.7 + 1.1 * drop) + .012; seen += street(u, 4.) * .25;
  // letters read as light against the fog: the street's own light, lifted
  vec3 letter = street(u + g_ * .012, .6) * 1.9 + street(u, 5.) * .7 + mix(glow, vec3(1.), .5) * (.40 + .08 * energy + .06 * kick) + exp(-pow((a - 30.) / 80., 2.)) * .22;
  vec3 c = mix(fog, seen, clear); c = mix(c, letter, wipe * mix(.42, .93, sung));
  c += smoothstep(2.6, .2, abs(dn - .8)) * in_ * (.05 + .30 * sung * max(0., dot(g_, vec2(-.5, .8)))) - smoothstep(6., 1., abs(dn - 5.)) * in_ * .045;  // the ridge of water a finger pushes aside
  c += drop * (.10 * smoothstep(.2, .9, dot(bend, vec2(-3., 5.))) - .07 * smoothstep(.2, .9, dot(bend, vec2(3., -5.)))) * 2.; c += run * (1. - wipe) * .05; c *= 1. - .34 * smoothstep(.45, 1.05, length((u - .5) * vec2(1.15, 1.)));
  return c;
}`

  const LEAVES = HEAD + `out vec4 o; uniform vec2 res; uniform float time, kick, energy;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() { // the shadow of a tree outside: leaves on a few twigs, stirred by a wind that rises with the music
  vec2 p = (gl_FragCoord.xy - .5 * res) / res.y; float s = 0.; float wind = .5 + .9 * energy;
  for (int b = 0; b < 4; b++) { float fb = float(b); vec2 from = vec2(b < 2 ? 1.02 : -1.02, .62 - .36 * mod(fb, 2.)), dir = normalize(vec2(b < 2 ? -1. : 1., -.32 + .22 * hash(vec2(fb, 1.)))); float sway = sin(time * (.55 + .1 * fb) + fb * 2.) * .035 * wind + sin(time * 1.3 + fb) * .010 * wind;
    for (int i = 0; i < 11; i++) { float fi = float(i), k = (fi + .5) / 11., h = hash(vec2(fi, fb)); vec2 at = from + dir * k * (.62 + .18 * hash(vec2(fb, 7.))) + vec2(0., sway * k * 3.); float side = mod(fi, 2.) < 1. ? 1. : -1., an = atan(dir.y, dir.x) + side * (.65 + .35 * h) + sin(time * (1.1 + h) + fi) * .13 * wind; vec2 ax = vec2(cos(an), sin(an)), q = p - at; float L = .070 + .050 * h, x = dot(q, ax) / L, y = dot(q, vec2(-ax.y, ax.x)) / L;
      float w = .36 * sqrt(max(0., x * (1. - x))) * (1.25 - .5 * x) * 1.6; s = max(s, smoothstep(.03, -.03, abs(y) - w) * step(0., x) * step(x, 1.)); }
    vec2 q = p - from; float x = dot(q, dir), y = dot(q, vec2(-dir.y, dir.x)) - sway * x * 3.; s = max(s, smoothstep(.0052, .002, abs(y)) * step(0., x) * step(x, .68)); }
  o = vec4(s, s, s, 1.); }`
  const SUN = `
vec3 surface(vec2 q0, float e) { // the words are cut out of a blind, and the sun throws them on the wall. It moves with the real time of day
  vec2 q = q0; vec2 full = res * ppx; float plaster = fbm(q * .012) * .6 + fbm(q * .06 + 5.) * .4, tooth = noise(q * .55); float s = ease(since / span), a = rowA.z - times(Aat, rowA, q).x; // between two lines a small cloud passes: what's cut out goes soft and dim, and comes back sharp as the next words
  vec3 dawn = vec3(1.06, .80, .62), noon = vec3(1.04, .98, .88), dusk = vec3(1.10, .74, .46), moon = vec3(.70, .80, 1.02); // day: 0 dawn, 1 noon, 2 evening, 3 night
  vec3 sun = day < 1. ? mix(dawn, noon, day) : day < 2. ? mix(noon, dusk, day - 1.) : mix(dusk, moon, day - 2.), shade = day < 2. ? mix(vec3(.665, .640, .610), vec3(.675, .530, .475), clamp(day - 1., 0., 1.)) : mix(vec3(.675, .530, .475), vec3(.150, .165, .225), day - 2.);
  shade = mix(shade, shade * (.62 + .8 * mix(vec3(lum(lit)), lit, .7)), .10);
  float leaves = textureLod(back, (q + slab.xy) / full + .5, 2.4).r, sharp = textureLod(back, (q + slab.xy) / full + .5, 1.).r; leaves = mix(leaves, sharp, .35);
  float on = smoothstep(-60., 190., a), pen = 1.8 + 1.6 * smoothstep(-300., 300., q.x), n = shape(A, q).x, in_ = smoothstep(.38, 1., s), soft_ = pen + 26. * (1. - in_);
  float word_ = smoothstep(soft_, -soft_, n) * in_, light = word_ * mix(.30, 1., on), left_ = 1. - smoothstep(0., .62, s); if (two > .5 && left_ > 0.) { float p2 = pen + 26. * (1. - left_); light = max(light, smoothstep(p2, -p2, shapeB(q + from).x) * left_); } float cloud = two * big * sin(3.14159 * s), spill = (exp(-max(n, 0.) / 30.) * .045 + exp(-max(n, 0.) / 120.) * .035) * near(q) * in_;
  float pane = 0.; { vec2 w = q + slab.xy + vec2(q.y * .22, 0.); vec2 g = abs(w - vec2(0., 0.)) - full * vec2(.455, .40); pane = smoothstep(18., -18., max(g.x, g.y)); } // a window's worth of softer light round them
  vec3 c = shade * (.955 + .09 * plaster + (tooth - .5) * .018) * (1. - .12 * leaves * pane) + sun * pane * .085 * (1. - leaves);
  float lum_ = light * (1. - .52 * leaves); c += sun * lum_ * (day > 2.5 ? .74 : .47) * (1.02 + .10 * kick * on + .08 * chorus) * (.95 + .10 * plaster); c += sun * spill * (1. + .6 * energy);
  c += sun * exp(-pow((a - 60.) / 110., 2.)) * word_ * .10; return c * (1. - .20 * smoothstep(.5, 1.15, length((q + slab.xy) / full * 1.35))) * (1. - .16 * cloud);
}`

  const VINYL = `
vec3 surface(vec2 q, float e) { // a record on a bright table: its grooves are this song, the needle is where the song is
  vec2 full = res * ppx, w = q + slab.xy; float H = full.y; vec2 at = vec2(-full.x * .235, -H * .005), v = (w - at); v.y /= .94; float R = min(H * .405, full.x * .235), r = length(v) / R, an = atan(v.y, v.x);
  vec3 table = mix(vec3(.925, .928, .930), vec3(.865, .870, .878), smoothstep(-.2, 1., length((w - vec2(-full.x * .2, H * .2)) / full.x))) + (noise(w * .8) - .5) * .006; vec3 c = table;
  c *= 1. - .34 * exp(-max(0., length((w - at + vec2(-R * .05, R * .075)) * vec2(1., 1.04)) - R) / (R * .055)) - .14 * exp(-max(0., length(w - at + vec2(-R * .1, R * .16)) - R) / (R * .18));
  float cov = clamp(.5 - (r - 1.) * R / ppx, 0., 1.);
  if (cov > 0.) { float wob = .0022 * sin(an + spin * 6.2832); float k = (r - .36) / .60, prg = clamp(1. - k, 0., 1.);
    vec4 g = texture(back, vec2(clamp(prg, 0., 1.), .5)); // the song wound outside in: loudness as it was heard, and its parts
    float fine = sin((r + wob) * R * 3.1) * .5 + .5, far = smoothstep(.9, 2.2, 1. / ppx * 1.); vec2 L1 = vec2(cos(an - 2.25), cos(an - 5.35)); // two lights: the bow-tie shine a record has
    float shine = pow(abs(cos(an - 2.2)), 26.) * .85 + pow(abs(cos(an - .75)), 60.) * .35, body_ = .050 + .020 * g.r;
    vec3 rec = vec3(body_) + vec3(.92, .95, 1.) * shine * (.17 + .13 * g.r) * (.72 + .28 * fine) + mix(vec3(0.), lit, .8) * .06 * g.g; rec += shine * (vec3(.5 + .5 * cos(r * 9. + vec3(0., 2., 4.))) - .5) * .05;
    rec *= 1. - .55 * g.b * step(0., k) * step(k, 1.); rec = mix(rec, vec3(.045) + shine * .14, smoothstep(.985, 1., k) + smoothstep(.0, -.02, k)); rec += .10 * smoothstep(.012, 0., abs(r - .985)) * (.5 + .5 * sin(an + 2.2));
    if (prg > prog && k > 0. && k < 1.) rec *= .96; float ring = smoothstep(.004, .0, abs(prg - prog) * .60); rec += ring * mix(lit, vec3(1.), .25) * .75 * step(0., k);
    float la = clamp(.5 - (r - .335) * R / ppx, 0., 1.); if (la > 0.) { float s = -spin * 6.2832; vec2 z = mat2(cos(s), sin(s), -sin(s), cos(s)) * (v / R / .335); vec3 lab = hasArt > .5 ? texture(art, z * .5 + .5).rgb : mix(lit, vec3(1.), .12 * (z.y + 1.)); lab *= .96 + .05 * shine; lab *= 1. - .25 * smoothstep(.96, 1., length(z)); rec = mix(rec, lab, la); }
    float hole = clamp(.5 - (r - .021) * R / ppx, 0., 1.); rec = mix(rec, vec3(.80, .81, .83) * (.75 + .35 * smoothstep(-.02, .02, v.y / R)), hole); c = mix(c, rec, cov); }
  { // the arm swings in as the song goes on
    vec2 piv = at + vec2(R * 1.17, R * .80); float pr = .36 + .60 * (1. - prog); float D = length(piv - at), LL = D * .985; float ca = clamp((D * D + LL * LL - pr * pr * R * R) / (2. * D * LL), -1., 1.), base_ = atan(at.y - piv.y, at.x - piv.x), th = base_ + acos(ca); vec2 dir = vec2(cos(th), sin(th)), z = w - piv; z.y /= .97; float x = dot(z, dir), y = dot(z, vec2(-dir.y, dir.x)); vec2 zs = z + vec2(-R * .03, R * .045); float xs = dot(zs, dir), ys = dot(zs, vec2(-dir.y, dir.x));
    float arm = rr(vec2(x - LL * .47, y), vec2(LL * .47, R * .0125), R * .0125), head = rr(vec2(x - LL * .965, y + R * .0), vec2(R * .062, R * .030), R * .010), tail = rr(vec2(x + R * .13, y), vec2(R * .065, R * .050), R * .02), hub = length(z) - R * .105;
    float sh = min(min(rr(vec2(xs - LL * .47, ys), vec2(LL * .47, R * .0125), R * .0125), rr(vec2(xs - LL * .965, ys), vec2(R * .062, R * .030), R * .010)), min(rr(vec2(xs + R * .13, ys), vec2(R * .065, R * .050), R * .02), length(zs) - R * .105)); c *= 1. - .30 * smoothstep(R * .035, -R * .02, sh);
    vec3 steel = mix(vec3(.60, .615, .635), vec3(.97, .975, .98), smoothstep(-1., .55, y / (R * .0125))) * mix(1., .72, smoothstep(.5, 1., y / (R * .0125)));
    c = mix(c, vec3(.30, .305, .315) + .28 * smoothstep(-1., 1., y / (R * .05)), clamp(.5 - tail / ppx, 0., 1.)); vec3 hb = mix(vec3(.80, .81, .825), vec3(.965), smoothstep(-1., 1., z.y / (R * .105))); hb = mix(hb, vec3(.72, .73, .75), smoothstep(1.2, 0., abs(hub + R * .035) / ppx * .5) * .5); c = mix(c, hb, clamp(.5 - hub / ppx, 0., 1.)); c = mix(c, steel, clamp(.5 - arm / ppx, 0., 1.)); c = mix(c, mix(vec3(.13, .135, .145), vec3(.30), smoothstep(-1., 1., y / (R * .03))), clamp(.5 - head / ppx, 0., 1.)); c = mix(c, lit, clamp(.5 - rr(vec2(x - LL * 1.012, y), vec2(R * .012, R * .012), 1.) / ppx, 0., 1.)); }
  // the words, printed on the table beside it
  float s = ease(since / span), th = (1. - s) * (big > .5 ? 1.5 : .62), ph = -s * (big > .5 ? 1.5 : .62); vec2 z = w - at; // each line is carried round by the record: the old one off, the new one on
  vec2 qa = mat2(cos(th), sin(th), -sin(th), cos(th)) * z + at - slab.xy; float a = rowA.z - times(Aat, rowA, qa).x, n = shape(A, qa).x, in_ = smoothstep(.25, .9, s), left_ = 1. - smoothstep(0., .6, s); vec3 ink_ = vec3(.082, .085, .092);
  vec3 k = mix(table * .74, ink_, smoothstep(-20., 60., a)); k = mix(k, lit, exp(-pow((a - 60.) / 130., 2.)) * step(-20., a)); if (two > .5 && left_ > 0.) c = mix(c, ink_, clamp(.5 - shapeB(mat2(cos(ph), sin(ph), -sin(ph), cos(ph)) * z + at - slab.xy + from).x / ppx, 0., 1.) * left_); return mix(c, k, clamp(.5 - n / ppx, 0., 1.) * in_);
}`

  // weight, size (px on the desktop), row height, padding; `paper` scenes are light. Full screen sets its own size.
  const KINDS = {
    liquid: { code: LIQUID, font: '880 %s Anybody', size: 58, row: 1.1, pad: [16, 10], thick: 0.095, wide: true },
    rain: { code: RAIN, font: '700 %s Anybody', row: 1.16, thick: 0.08, wide: true, back: [CITY, 768, 432, 30] },
    sun: { code: SUN, font: '800 %s Anybody', row: 1.1, thick: 0.09, wide: true, paper: true, back: [LEAVES, 640, 360, 60] },
    vinyl: { code: VINYL, font: '820 %s Anybody', row: 1.08, thick: 0.09, wide: true, paper: true, side: true },
  }

  const pen = document.createElement('canvas').getContext('2d')
  /** Each word's printed width: stretched by how long it's held, against the rest of its line. */
  function stretch(L, K, timed) {
    const per = L.words.map(w => w.d / Math.max(1, [...w.w].length)), mid = [...per].sort((a, b) => a - b)[per.length >> 1] || 100
    return per.map(d => { const want = !K.wide || !timed || L.credit ? 100 : 100 * clamp((d / mid) ** 0.5, 0.75, 1.35); return K.wide ? WIDTHS.reduce((a, b) => Math.abs(b[1] - want) < Math.abs(a[1] - want) ? b : a)[0] : 'normal' })
  }
  const known = new Map() // measuring a word is the slow part, so it's done once
  function span1(K, w, s) {
    const k = `${K.font}|${s}|${w}`; let x = known.get(k)
    if (x === undefined) { if (known.size > 4000) known.clear(); pen.font = K.font.replace('%s', '100px'); pen.fontStretch = s; known.set(k, x = pen.measureText(w).width) }
    return x
  }
  /** Break a line into rows and find its size. Everything is worked out at 100 px. */
  function lay(L, K, timed, room, tall, most, cap) {
    const ss = stretch(L, K, timed), words = L.words.map((w, i) => { const k = w.back ? 0.78 : 1; return { t: w.t, d: Math.max(120, w.d), w: w.w, sp: w.sp !== false, s: ss[i], wd: span1(K, w.w, ss[i]) * k, k } })
    const gap = j => words[j].sp ? 27 : 2, span = (i, e) => { let a = 0; for (let j = i; j < e; j++) a += words[j].wd + (j < e - 1 ? gap(j) : 0); return a }
    let best = null
    for (let n = 1; n <= Math.min(most, words.length); n++) { // the most even break into n rows, by trying widths
      let lo = Math.max(...words.map(w => w.wd)), hi = span(0, words.length), cut
      const pack = W => { const rows = []; let i = 0; while (i < words.length) { let e = i + 1; while (e < words.length && span(i, e + 1) <= W) e++; rows.push([i, e]); i = e } return rows }
      for (let k = 0; k < 14; k++) { const W = (lo + hi) / 2; pack(W).length <= n ? hi = W : lo = W }
      cut = pack(hi + 0.01); if (cut.length < n && n > 1) continue
      const size = Math.min(cap, room / hi * 100, tall / (n * K.row))
      const lone = n > 1 && span(...cut.at(-1)) < hi * 0.45 ? 0.8 : 1 // a word left alone on the last row looks like a mistake
      if (!best || size * lone > best.score * 1.06) best = { cut, size, score: size * lone, wide: hi }
      if (size * lone >= cap * 0.985) break
    }
    return { rows: best.cut.map(([i, e]) => ({ words: words.slice(i, e), wide: span(i, e) })), size: best.size, wide: best.wide * best.size / 100, gap, all: words }
  }

  function make(canvas, kind, full) {
    const K = KINDS[kind], gl = canvas.getContext('webgl2', { antialias: false, alpha: !full, premultipliedAlpha: true, powerPreference: 'high-performance' })
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null
    gl.getExtension('OES_texture_float_linear')
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x }, side = gl.getExtension('KHR_parallel_shader_compile')
    const prog = frag => {
      const p = gl.createProgram(), f = sh(gl.FRAGMENT_SHADER, frag), U = {}; gl.bindAttribLocation(p, 0, 'a'); gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, f); gl.linkProgram(p)
      return { p, u: n => U[n] ??= gl.getUniformLocation(p, n), ok: false, ready() { if (this.ok) return true; if (side && !gl.getProgramParameter(p, side.COMPLETION_STATUS_KHR)) return false; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${kind}: ${gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p)}`); return this.ok = true } }
    }
    const P = { seed: prog(SEED), hand: prog(HAND), fill: prog(FILL), cast: prog(CAST), main: prog(COMMON.replace('out vec4 o;', (full ? '#define WHOLE\n' : '') + 'out vec4 o;') + K.code + (full ? FULL : LOOSE)) }
    if (K.back) P.back = prog(K.back[0])
    canvas.style.visibility = 'hidden'
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

    const tex = (w, h, fmt, linear = true, mips = 1) => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mips, fmt, w, h)
      const f = linear ? gl.LINEAR : gl.NEAREST
      for (const [k, x] of [[gl.TEXTURE_MIN_FILTER, mips > 1 ? gl.LINEAR_MIPMAP_LINEAR : f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, x)
      return { t, w, h, fb: null }
    }
    const into = x => { if (!x.fb) { x.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, x.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x.t, 0) } else gl.bindFramebuffer(gl.FRAMEBUFFER, x.fb); gl.viewport(0, 0, x.w, x.h) }
    const bind = (P, n, unit, x) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x.t); gl.uniform1i(P.u(n), unit) }
    const draw = () => gl.drawArrays(gl.TRIANGLES, 0, 3)

    // ---- casting: a line of words becomes a shape ----
    const sheet = document.createElement('canvas'), ink = sheet.getContext('2d')
    let box = [0, 0], q = 1, T = null, slots = [], work = [], job = null
    /** The room a line has, and the textures for it. They're kept until the window changes size. */
    function size() {
      const w = canvas.clientWidth, h = canvas.clientHeight, dpr = devicePixelRatio
      const room = full ? K.side ? w * 0.42 : w * 0.78 : Math.min(820, w - 190), tall = full ? h * (K.side ? 0.5 : 0.52) : 58 * 2.4
      const next = { room, tall, b: [Math.ceil(room + (full ? h * 0.12 : 60)), Math.ceil(tall + (full ? h * 0.14 : 50))] }, k = Math.min(dpr, (full ? 1500 : 1300) / next.b[0])
      const W = Math.round(next.b[0] * k), H = Math.round(next.b[1] * k)
      if (T && T.W === W && T.H === H && T.room === room) return false
      for (const x of [...slots.flatMap(s => [s.cast, s.at]), ...work]) { gl.deleteTexture(x.t); if (x.fb) gl.deleteFramebuffer(x.fb) }
      T = { ...next, W, H }; box = next.b; q = W / next.b[0]; sheet.width = W; sheet.height = H
      work = [tex(W, H, gl.RGBA16F), tex(W, H, gl.RGBA16F), tex(W, H, gl.R16F), tex(W, H, gl.R16F), tex(W, H, gl.R8)]
      slots = [0, 1, 2].map(() => ({ cast: tex(W, H, gl.RG16F), at: tex(SPAN, ROWS, gl.RGBA32F, false), line: null, rows: 1, rh: 60, wide: 0, high: 0, thick: 5, t0: 0 }))
      return true
    }
    /** Draw a line, find its edges and thickness, and write down when each part of it is sung. The line after this one is
     *  made ahead of time in small steps, one a frame (`soft`), so a frame never waits for it. */
    const cast = (...a) => { job = null; for (const _ of steps(...a)); }
    function* steps(s, L, timed, soft) {
      const cap = full ? innerHeight * (K.side ? 0.115 : 0.2) : L.credit ? K.size * 0.72 : K.size, times = new Float32Array(SPAN * ROWS * 4); let edges = []
      ink.setTransform(1, 0, 0, 1, 0, 0); ink.fillStyle = '#000'; ink.fillRect(0, 0, T.W, T.H); ink.fillStyle = '#fff'
      s.line = null; s.t0 = L.t
      if (L.blank) { edges = [[{ x0: 0, x1: 1, t: 1e9, d: 1, id: 0 }]]; Object.assign(s, { rows: 1, rh: old?.rh || 60, wide: old?.wide || 0, high: old?.high || 60, thick: old?.thick || 5 }) } // nothing
      else if (L.dots) { // nobody sings: three drops, filled one after the other until the voice comes back
        const r = full ? innerHeight * 0.022 : 9, step = r * 4.6; s.rows = 1; s.rh = r * 5; s.wide = step * 2 + r * 2; s.high = s.rh; s.thick = r * 0.8
        for (let j = 0; j < 3; j++) { const x = (j - 1) * step * 1 + (K.side && full ? -box[0] / 2 + r * 3 + step : 0); ink.beginPath(); ink.arc((x + box[0] / 2) * q, T.H / 2, r * q, 0, 7); ink.fill(); edges.push({ x0: x - r, x1: x + r, t: L.t + L.d * (j + 0.3) / 3.3, d: Math.min(700, L.d / 4), id: j }) }
        edges = [edges]
      } else {
        if (soft) for (const [i, x] of stretch(L, K, timed).entries()) { span1(K, L.words[i].w, x); yield }
        const l = lay(L, K, timed, T.room, T.tall, full ? 4 : 2, cap), k = l.size / 100, rtl = RTL.test(L.words[0].w)
        s.rows = l.rows.length; s.rh = l.size * K.row; s.wide = l.wide; s.high = s.rh * s.rows; s.thick = l.size * K.thick
        let id = 0
        for (const [i, r] of l.rows.entries()) {
          let x = K.side && full ? -box[0] / 2 + box[0] * 0.03 : -r.wide * k / 2; if (rtl) x += r.wide * k
          const y = T.H / 2 - (s.high / 2 - s.rh * (i + 0.5) - l.size * 0.345) * q, row = []
          for (const w of r.words) {
            const wd = w.wd * k; if (rtl) x -= wd
            ink.font = K.font.replace('%s', `${100 * w.k}px`); ink.fontStretch = w.s; ink.textBaseline = 'alphabetic'
            ink.setTransform(k * q, 0, 0, k * q, (x + box[0] / 2) * q, y); ink.fillText(w.w, 0, 0)
            if (soft) yield
            row.push({ x0: x, x1: x + wd, t: w.t, d: w.d, id: id++ }); x += rtl ? -(w.sp ? 27 : 2) * k : wd + (w.sp ? 27 : 2) * k
          }
          edges.push(row)
        }
      }
      let bmp = null
      if (soft) { createImageBitmap(sheet, { imageOrientation: 'flipY' }).then(b => { bmp = b }, () => { job = null }); yield }
      for (let r = 0; r < ROWS; r++) { // sung from the left edge of each word to its right (or the other way round)
        const row = edges[Math.min(r, edges.length - 1)], back = row.length > 1 ? row[1].x0 < row[0].x0 : !L.dots && RTL.test(L.words[0].w)
        for (let i = 0; i < SPAN; i++) {
          const x = ((i + 0.5) / SPAN - 0.5) * box[0]; let w = row[0], bd = 1e9
          for (const e of row) { const d = Math.max(e.x0 - x, x - e.x1); if (d < bd) { bd = d; w = e } }
          const f = clamp((x - w.x0) / (w.x1 - w.x0), -0.06, 1.06), o = (r * SPAN + i) * 4
          times[o] = w.t + (back ? 1 - f : f) * w.d * 0.92 - s.t0; times[o + 1] = w.t - s.t0; times[o + 2] = w.d; times[o + 3] = w.id
        }
      }
      gl.bindTexture(gl.TEXTURE_2D, s.at.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SPAN, ROWS, gl.RGBA, gl.FLOAT, times)
      while (soft && !bmp) yield
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !bmp); gl.bindTexture(gl.TEXTURE_2D, work[4].t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RED, gl.UNSIGNED_BYTE, bmp || sheet); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      bmp?.close(); if (soft) yield
      gl.disable(gl.BLEND)
      let [a, b, h, g] = work
      gl.useProgram(P.seed.p); into(a); bind(P.seed, 't', 0, work[4]); draw()
      gl.useProgram(P.hand.p); for (let st = full ? 256 : 64; st >= 1; st >>= 1) { into(b); bind(P.hand, 't', 0, a); gl.uniform1i(P.hand.u('s'), st); draw(); [a, b] = [b, a] }
      const f = s.thick * q
      gl.useProgram(P.fill.p); bind(P.fill, 'm', 1, a); into(h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
      for (const st of [.55, .55, .55, .4, .4, .4, .4, .28, .28, .28, .28, .2, .2, .2, .2].map(v => Math.max(1, v * f)).concat(Array(10).fill(1.5), Array(6).fill(1))) { into(g); bind(P.fill, 't', 0, h); gl.uniform1f(P.fill.u('s'), st); draw(); [h, g] = [g, h] }
      gl.useProgram(P.cast.p); into(s.cast); bind(P.cast, 't', 0, a); bind(P.cast, 'h', 1, h); gl.uniform1f(P.cast.u('k'), 1 / q); draw(); s.line = L
    }

    // ---- the song's colours and its cover ----
    const S = Bounce.Spring, lin = v => [...v], col = { glow: new S([1, .64, .56], 3), lit: new S([.85, .26, .18], 3), c0: new S([.1, .1, .12], 2), c1: new S([.6, .35, .3], 2), c2: new S([.35, .4, .6], 2) }
    const cover = tex(256, 256, gl.RGBA8, true, 9), haze = tex(64, 64, gl.RGBA8), hazeWas = tex(64, 64, gl.RGBA8), groove = K.side ? tex(256, 1, gl.RGBA8) : null, wound = new Uint8Array(256 * 4)
    let hasArt = 0, artN = 0
    function wash(draw2d) { // the cover, very soft: painted larger than its frame, so the edges stay full
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.filter = 'blur(5px)'; draw2d(g); g.filter = 'none'
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.bindTexture(gl.TEXTURE_2D, haze.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    }
    const css = c => `rgb(${c.map(v => Math.round(clamp(v) * 255))})`
    function plain() { const { lit, c1, c2 } = col; wash(g => { g.fillStyle = css(c2.to); g.fillRect(-9, -9, 82, 82); g.fillStyle = css(lit.to); g.beginPath(); g.arc(14, 12, 30, 0, 7); g.fill(); g.fillStyle = css(c1.to); g.beginPath(); g.arc(56, 54, 26, 0, 7); g.fill() }) }

    // ---- what's on it now ----
    let cur = null, old = null, came = -1e9, lines = null, timed = true, first = true, slow = 0, quick = 0, turn = 0, backAt = -1e9, span = 600, big = 0
    const deep = new S(60, 9), place = { x: 0, y: 0, next: 0 }, back = K.back ? tex(K.back[1], K.back[2], gl.RGBA8, true, 9) : null
    const free = () => slots.find(s => s !== cur && s !== old) || slots[0]

    const api = {
      canvas, kind, get up() { return Object.values(P).every(p => p.ready()) }, paper: !!K.paper, scale: 1, wide: 0, high: 0,
      lyrics(l, o = {}) { lines = l; timed = o.timed !== false; job = null; for (const s of slots) if (s !== cur && s !== old) s.line = null },
      /** The line that's on now. `next` is drawn ahead, in a quiet moment, so the change itself costs nothing. */
      show(L, now, soon, info = {}) {
        if (!T) return false
        api.soon = soon
        if (cur?.line === L) return true
        old = cur && !cur.line?.blank ? cur : null; cur = null; came = now; big = info.big ? 1 : 0; span = big ? 1050 : clamp((info.room || 500) * 1.15, 420, 900)
        let s = slots.find(s => s.line === L && s !== old); if (!s) cast(s = free(), L, timed)
        cur = s; return true
      },
      /** Where it hangs (-1, 0, 1 for each side), and the room kept under the words for the line after. */
      anchor(x, y, next) { Object.assign(place, { x, y, next }) },
      paint(tones, palette) {
        const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
        col.glow.set(rgb(tones.glow)); col.lit.set(tones.lit)
        const p = palette || [tones.lit.map(v => v * 0.2), tones.lit, tones.lit.map(v => v * 0.55 + 0.1), tones.set.map(v => v * 0.7)]
        col.c0.set(p[0]); col.c1.set(p[1]); col.c2.set(p[2]); if (!hasArt) plain()
        if (first) for (const k in col) col[k].jump(col[k].to)
      },
      art(url) {
        const n = ++artN; if (!url) { hasArt = 0; return plain() }
        const i = new Image(); i.src = url
        i.decode().then(() => {
          if (n !== artN || gl.isContextLost()) return
          const k = Math.min(i.width, i.height), at = [(i.width - k) / 2, (i.height - k) / 2, k, k], c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage(i, ...at, 0, 0, 256, 256)
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.bindTexture(gl.TEXTURE_2D, cover.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
          wash(g => g.drawImage(i, ...at, -6, -6, 76, 76)); hasArt = 1; api.wake?.()
        }).catch(() => {})
      },
      /** The record's grooves: how loud the song was where it has been heard, and where its parts are. */
      wind(parts, dur) { if (!groove) return; for (let i = 0; i < 256; i++) { const t = (i + 0.5) / 256 * dur, x = dur && parts?.find(x => t >= x.t && t < x.end); wound[i * 4] = 110 + 60 * Math.sin(i * 2.1) * Math.sin(i * 0.7); wound[i * 4 + 1] = x?.kind === 'chorus' ? 255 : 0; wound[i * 4 + 2] = dur && (!x || x.kind === 'break') ? 200 : 0; wound[i * 4 + 3] = 255 } api.woundNew = true },
      settle() { came = -1e9; old = null },
      frame(f) {
        if (gl.isContextLost()) return
        for (const k in P) if (!P[k].ready()) return
        if (canvas.style.visibility) canvas.style.visibility = ''
        const dt = f.dt, w = Math.round(canvas.clientWidth * devicePixelRatio * api.scale), h = Math.round(canvas.clientHeight * devicePixelRatio * api.scale); if (!w || !h) return
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
        if (size()) { const L = cur?.line; cur = old = null; if (L) { cast(cur = slots[0], L, timed); came = -1e9 } }
        const since = f.now - came; if (old && since >= span) old = null
        if (!old) { if (job) { if (job.run.next().done) job = null } else if (api.soon && since > span && !slots.some(s => s.line === api.soon)) job = { run: steps(free(), api.soon, timed, true) } }
        const more = place.next && !full ? place.next : 0
        const W = canvas.clientWidth, H = canvas.clientHeight, sized = x => [(x?.wide || 100) / 2 + (K.pad?.[0] || 0), ((x?.high || 60) + more) / 2 + (K.pad?.[1] || 0)]
        const hang = ([w, h]) => full ? [K.side ? W * 0.252 : 0, H * (K.side ? 0 : 0.015)] : [place.x * (W / 2 - 34 - w), place.y > 0 ? H / 2 - 22 - h : place.y < 0 ? -H / 2 + 30 + h : 0]
        const A = cur || slots[0], B = old || slots[1], half = sized(A), [cx, cy] = api.at = hang(half), was = hang(sized(B)); api.wide = half[0] * 2; api.high = half[1] * 2; deep.set(A.rows * A.rh); if (first && cur) deep.jump(deep.to)
        if (f.playing) turn += dt * 0.5556 // 33 1/3 a minute
        if (P.back && f.now - backAt > 1000 / K.back[3]) { // what's behind the glass, or the tree outside: small, and not on every frame
          backAt = f.now; const B = P.back; gl.useProgram(B.p); into(back); gl.uniform2f(B.u('res'), back.w, back.h); gl.uniform1f(B.u('time'), f.time); gl.uniform1f(B.u('kick'), f.kick * f.punch); gl.uniform1f(B.u('energy'), f.energy)
          for (const k of ['glow', 'c0', 'c1', 'c2']) if (B.u(k)) gl.uniform3fv(B.u(k), col[k].x); draw(); gl.bindTexture(gl.TEXTURE_2D, back.t); gl.generateMipmap(gl.TEXTURE_2D)
        }
        if (groove) { const i = Math.floor(clamp(f.prog, 0, 0.999) * 256); if (f.playing) { const v = 90 + 165 * f.energy; wound[i * 4] = v; api.woundNew = true } if (api.woundNew) { api.woundNew = false; gl.bindTexture(gl.TEXTURE_2D, groove.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, wound) } }
        const M = P.main, one = (n, v) => { const l = M.u(n); if (l) gl.uniform1f(l, v) }
        gl.useProgram(M.p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h)
        bind(M, 'A', 0, A.cast); bind(M, 'Aat', 1, A.at); bind(M, 'B', 5, B.cast); bind(M, 'Bat', 6, B.at); bind(M, 'art', 2, cover); bind(M, 'haze', 3, haze); if (back || groove) bind(M, 'back', 4, back || groove)
        gl.uniform2f(M.u('res'), w, h); gl.uniform2f(M.u('box'), box[0], box[1]); one('ppx', canvas.clientWidth / w); gl.uniform4f(M.u('slab'), cx, cy, ...half)
        gl.uniform4f(M.u('rowA'), A.rows, A.rh, cur ? f.p - A.t0 : -1e6, A.thick); gl.uniform4f(M.u('rowB'), B.rows, B.rh, f.p - B.t0, B.thick); gl.uniform2f(M.u('from'), cx - was[0], cy - was[1])
        one('since', f.now - came); one('span', span); one('big', big); one('two', old ? 1 : 0); one('reach', Math.max(A.wide, old?.wide || 0, 120) + 30); one('deep', deep.step(dt)[0]); one('time', f.time); one('kick', f.kick * f.punch); one('energy', f.energy); one('chorus', f.chorus || 0); one('low', f.low || 0); one('high', f.high || 0); one('hasArt', hasArt); one('spin', turn % 1); one('prog', f.prog || 0); one('day', f.day ?? 1); one('lift', more / 2)
        for (const k in col) { const v = col[k].step(dt); if (M.u(k)) gl.uniform3fv(M.u(k), v) }
        draw(); if (cur) first = false
      },
      fit(ms, due = 0) { // quality follows the frame time down when more than a quarter of the frames are slow, and comes back up
        if (ms > Math.max(24, due * 1.6) && ms < 200) { slow++; quick = 0 } else { slow = Math.max(0, slow - 0.34); if (++quick > 900 && api.scale < 1) { api.scale = Math.min(1, api.scale + 0.2); quick = 0 } }
        if (slow > 24) { slow = 0; api.scale = Math.max(0.6, api.scale - 0.2) }
      },
      drop() { gl.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove() },
    }
    plain()
    return api
  }
  /** `fs-` styles fill the screen. */
  const of = style => { const k = style.replace('fs-', ''); return KINDS[k] && (style.startsWith('fs-') || KINDS[k].size) ? k : null }
  return Object.assign(make, { KINDS, of, lay, RTL })
})()
