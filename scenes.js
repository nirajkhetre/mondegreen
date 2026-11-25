// Listen-mode scenes. Each is a full-screen world: one fragment shader (WebGL2) for the light and motion, plus a few
// real objects (a cassette, a crowd, VU meters...) that react to the music. Colours come from the album cover
// (uC0 deep shade, uC1..uC3 its strongest hues). Motion runs on the BEAT CLOCK, not on wall time:
// uBT counts beats (2.5 = halfway through the third beat), uPhase is where we are inside the beat, uBar counts bars.
const GLSL = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uTime, uBT, uPhase, uBar, uKick, uEnergy, uLow, uHigh, uWarp, uProg, uTempo;
uniform vec3 uC0, uC1, uC2, uC3;
out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y); }
float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.02 + 17.1; a *= .5; } return v; }
vec3 vivid(vec3 c) { return c / max(max(c.r, c.g), max(c.b, .2)); }
vec3 finish(vec3 col, vec2 p, float grain) {
  col *= 1. - .32 * dot(p, p);
  col += (hash(gl_FragCoord.xy + fract(uTime * 7.) * 91.) - .5) * grain;
  return col;
}
`

const FRAG = {
  // the cover's colours as a liquid that flows with the tempo and swells on every kick
  aurora: `void main() {
    vec2 p = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
    float t = uBT * .05 + uTime * .004;
    vec2 q = vec2(fbm(p * 1.3 + vec2(0., t)), fbm(p * 1.3 + vec2(5.2, -t)));
    vec2 r = vec2(fbm(p * 1.7 + 2.2 * q + vec2(1.7, 9.2) + .4 * t), fbm(p * 1.7 + 2.2 * q + vec2(8.3, 2.8) - .3 * t));
    float f = fbm(p * 1.5 + 2.6 * r + .12 * uKick);
    vec3 c1 = mix(uC1, vivid(uC1), .6), c2 = mix(uC2, vivid(uC2), .6), c3 = mix(uC3, vivid(uC3), .6);
    vec3 col = mix(uC0 * 1.4 + .03, c1, smoothstep(.15, .75, f));
    col = mix(col, c2, smoothstep(.3, .9, length(q)) * .8);
    col = mix(col, c3, smoothstep(.45, 1., r.y) * .7);
    col *= .6 + .5 * f + .25 * uKick * (.4 + uLow);
    o = vec4(finish(col * .8, p, .035), 1.);
  }`,

  // synthwave: the sun sits on the horizon, its stripes step down a notch every beat, stars flip on the beat,
  // the grid rolls one line per beat, and a dark haze on the road keeps the lyrics clean
  drive: `void main() {
    vec2 p = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
    float hz = .1;
    vec3 deep = mix(vec3(.03, .01, .09), uC0, .35), hot = mix(vec3(1., .28, .62), vivid(uC1), .4), cool = mix(vec3(.2, .9, 1.), vivid(uC2), .35);
    vec3 col;
    if (p.y > hz) {
      float h = p.y - hz;
      col = mix(hot * .8, deep, smoothstep(0., .36, h));
      vec2 g = floor(p * 110.); float s = hash(g);
      col += step(.9965, s) * (.45 + .55 * step(.5, fract(s * 7. + floor(uBT) * .37))) * smoothstep(.04, .25, h);
      vec2 sc = p - vec2(0., hz + .13); float d = length(sc), R = .19 * (1. + .035 * uKick);
      vec3 sun = mix(vec3(1., .88, .35), hot, smoothstep(.17, -.17, sc.y));
      float cut = step(0., sin((sc.y + floor(uBT) * .006 + uPhase * .006) * 90.) + (sc.y + .01) * 16.);
      col = mix(col, sun, smoothstep(R, R - .003, d) * (sc.y > .03 ? 1. : cut));
      col += hot * .3 * exp(-max(d - R, 0.) * 9.) * (1. + .9 * uKick);
      float m = hz + .06 * fbm(vec2(p.x * 2.4, 1.)) + .035 * fbm(vec2(p.x * 7., 3.)) - .01;
      if (p.y < m) col = deep * .5 + hot * .2 * smoothstep(m - .01, m, p.y);
    } else {
      float z = .3 / (hz - p.y + .002);
      vec2 gp = vec2(p.x * z * 2.4, z - uBT);
      vec2 gd = abs(fract(gp) - .5) / max(fwidth(gp), 1e-4);
      float line = 1. - min(min(gd.x, gd.y), 1.);
      float fog = exp(-z * .08);
      col = mix(deep * .2, deep * .7, fog) + line * mix(cool, hot, .35) * fog * (1. + 1.1 * uKick);
      col += hot * .3 * exp(-(hz - p.y) * 18.);
      col *= 1. - .72 * exp(-pow(p.x / 1.05, 2.) - pow((p.y + .21) / .14, 2.));
    }
    col *= .93 + .07 * sin(gl_FragCoord.y * 1.4);
    o = vec4(finish(col, p, .03), 1.);
  }`,

  // club lasers: every beat each beam snaps to a new mark with a quick sweep; colours rotate every bar
  rave: `void main() {
    vec2 p = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
    float smoke = fbm(p * 2. + vec2(uBT * .04, -uBT * .06));
    vec3 col = vec3(.01, .008, .02) + mix(uC0, vivid(uC3), smoke) * .1 * smoke;
    vec2 org = vec2(0., -.6);
    float beat = floor(uBT), sweep = smoothstep(0., .22, uPhase);
    bool fan = mod(uBar, 4.) > 2.5;
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      float a0 = (hash(vec2(fi, beat - 1.)) - .5) * 1.5, a1 = (hash(vec2(fi, beat)) - .5) * 1.5;
      float ang = fan ? (fi - 3.) * .2 * (1. + .25 * sin(uBT * 3.1416)) : mix(a0, a1, sweep);
      vec2 dir = vec2(sin(ang), cos(ang)), v = p - org;
      float along = dot(v, dir), across = abs(v.x * dir.y - v.y * dir.x);
      int ci = (i + int(uBar)) % 3;
      vec3 c = vivid(ci == 0 ? uC1 : ci == 1 ? uC2 : uC3);
      float on = step(0., along) * exp(-along * .55);
      col += c * exp(-across * (250. - 130. * uKick)) * on * (.45 + .95 * uKick) * (.6 + .5 * uEnergy);
      col += c * .045 * exp(-across * 10.) * on * (.3 + smoke);
    }
    col += vivid(uC1) * .05 * uKick;
    o = vec4(finish(col, p, .04), 1.);
  }`,

  // a warm, dim room: lamp glow breathing on the beat, bokeh lights pulsing one after another, dust in the light
  lounge: `void main() {
    vec2 p = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
    float ar = uRes.x / uRes.y;
    vec3 warm = vec3(1., .6, .28), col = mix(vec3(.05, .03, .022), uC0 * .45 + vec3(.03, .015, .0), .5);
    vec2 lp = vec2(.42 * ar, .46);
    float lamp = exp(-length(p - lp) * 2.1);
    col += warm * .5 * lamp * (.86 + .16 * uKick);
    for (int i = 0; i < 16; i++) {
      float fi = float(i);
      vec2 c = vec2((hash(vec2(fi, 1.)) * 2. - 1.) * ar * .5, hash(vec2(fi, 2.)) - .5);
      c += vec2(sin(uBT * .05 + fi), cos(uBT * .04 + fi * 1.3)) * .05;
      float r = .03 + .07 * hash(vec2(fi, 3.)), d = length(p - c);
      float breathe = .55 + .45 * exp(-fract(uBT * .25 + fi * .125) * 4.);
      col += mix(warm, vivid(i % 2 == 0 ? uC1 : uC2), .3) * .1 * smoothstep(r, r * .8, d) * breathe;
    }
    vec2 g = p * 46. + vec2(uTime * .35, -uTime * .6), fp = fract(g) - .5;
    col += warm * step(.985, hash(floor(g))) * smoothstep(.16, 0., length(fp)) * lamp * 2.4;
    o = vec4(finish(col, p, .05), 1.);
  }`,

  // warp speed over a nebula in the cover's colours; each kick punches you forward (uWarp), the nebula drifts per beat
  cosmos: `void main() {
    vec2 p = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
    float n = fbm(p * 1.5 + vec2(uBT * .012, 0.)), n2 = fbm(p * 3. - uBT * .02 + n);
    vec3 col = uC0 * .15 + mix(vivid(uC1), vivid(uC2), n2) * .42 * smoothstep(.32, .85, n) + vivid(uC3) * .24 * smoothstep(.5, .95, n2);
    for (int L = 0; L < 5; L++) {
      float fl = float(L), z = fract(uWarp * .22 + fl * .2);
      vec2 sp = p * mix(16., .7, z) + fl * 13.7;
      vec2 id = floor(sp), f = fract(sp) - .5;
      vec2 off = vec2(hash(id + 1.), hash(id + 2.)) - .5;
      float d = length(f - off * .7), star = smoothstep(.05 * (1. - z) + .012, 0., d) * step(.72, hash(id));
      col += vec3(.82, .87, 1.) * star * smoothstep(0., .25, z) * smoothstep(1., .75, z) * 1.5;
    }
    o = vec4(finish(col, p, .03), 1.);
  }`,

  // Swiss poster: warm paper, one bold circle that glides to a new spot every bar and swells on the beat
  mono: `void main() {
    vec2 p = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
    vec3 col = vec3(.945, .93, .9);
    float bp = smoothstep(0., .18, fract(uBT * .25));
    vec2 a = vec2(.42 + .28 * hash(vec2(uBar - 1., 1.)), -.16 + .32 * hash(vec2(uBar - 1., 2.)));
    vec2 b = vec2(.42 + .28 * hash(vec2(uBar, 1.)), -.16 + .32 * hash(vec2(uBar, 2.)));
    vec2 c = mix(a, b, bp);
    float R = .2 * (1. + .07 * uKick), d = length(p - c);
    vec3 acc = mix(vivid(uC1), vec3(.95, .25, .2), .25);
    col = mix(col, acc, smoothstep(R, R - .003, d));
    o = vec4(finish(col, p * .4, .03), 1.);
  }`,

  // an eclipse: a black disc (where the lyrics sit) with a corona in the cover's colours; a ring leaves it on every beat
  halo: `void main() {
    vec2 p = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
    vec3 col = vec3(.02, .018, .03);
    float d = length(p), a = atan(p.y, p.x), R = .3 * (1. + .015 * uKick);
    vec3 cor = mix(vivid(uC1), vivid(uC2), .5 + .5 * sin(a * 2. + uBT * .5));
    float fl = .7 + .3 * fbm(vec2(a * 3., uBT * .2));
    col += cor * exp(-max(d - R, 0.) * (8. - 3.5 * uKick)) * fl * (.75 + .6 * uKick) * step(R, d);
    col += vivid(uC3) * .08 * exp(-d * 1.6);
    float rr = R + uPhase * .5;
    col += cor * .5 * (1. - uPhase) * exp(-abs(d - rr) * 160.) * (.3 + uKick);
    col = mix(col, vec3(0.), smoothstep(R, R - .004, d));
    o = vec4(finish(col, p, .025), 1.);
  }`,

  // rooftop at night: three layers of skyline, windows switching on and off in time, beacons blinking on the beat, rain
  rooftop: `void main() {
    vec2 uv = gl_FragCoord.xy / uRes, p = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
    float ar = uRes.x / uRes.y;
    vec3 col = mix(uC0 * .5 + vec3(.03, .03, .07), vec3(.008, .008, .02), uv.y);
    col += mix(vivid(uC1), vec3(1., .5, .3), .5) * .2 * exp(-uv.y * 3.5);
    vec2 mc = vec2(ar * .43, .37); float md = length(p - mc);
    col += vec3(1., .96, .88) * smoothstep(.055, .05, md) * (1. - .55 * smoothstep(.05, .0, length(p - mc - vec2(.022, .012)))) + vec3(.6, .7, 1.) * .07 * exp(-md * 7.);
    for (int L = 0; L < 3; L++) {
      float fl = float(L), wdt = .07 + fl * .035;
      float x = p.x / wdt + fl * 31.7, id = floor(x), fx = fract(x);
      float top = mix(-.2, .12, hash(vec2(id, fl + 1.))) - fl * .1;
      if (p.y < top && fx > .05 && fx < .95) {
        col = mix(vec3(.05, .05, .09), vec3(.01, .01, .016), fl / 2.);
        vec2 wp = vec2(fx * 5., (top - p.y) / (.022 + fl * .006));
        vec2 wid = floor(wp), wf = fract(wp);
        float on = step(.58, hash(wid + id * 7.13 + fl));
        on = abs(on - step(.9, hash(wid + id + floor(uBT) * 1.37)));
        float win = step(.22, wf.x) * step(wf.x, .78) * step(.28, wf.y) * step(wf.y, .78) * step(.6, wp.y);
        vec3 wc = mix(vec3(1., .8, .48), vivid(uC2), step(.82, hash(wid * 3.1 + id)));
        col += wc * win * on * (.55 - fl * .12) * (1. + .25 * uKick);
        if (hash(vec2(id, fl + 9.)) > .78) {
          float bd = length(vec2((fx - .5) * wdt, p.y - top - .012));
          col += vec3(1., .12, .1) * smoothstep(.007, 0., bd) * (.2 + .8 * exp(-uPhase * 4.));
        }
      }
    }
    float cx = floor(p.x * 150.), sp = .5 + .6 * hash(vec2(cx, 3.));
    float y = fract(hash(vec2(cx, 1.)) - uTime * sp * .45), dd = uv.y - y;
    float streak = step(0., dd) * step(dd, .07) * (1. - dd / .07) * step(.62 - .3 * uEnergy, hash(vec2(cx, 7.)));
    col += vec3(.55, .65, .85) * .25 * streak * smoothstep(.5, .3, abs(fract(p.x * 150.) - .5));
    o = vec4(finish(col, p, .03), 1.);
  }`,

  // arena: haze, spotlights from the truss swinging to new marks every two beats, the screen glow spilling out
  arena: `void main() {
    vec2 p = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
    vec3 col = vec3(.012, .01, .02);
    float hz = fbm(p * 1.6 + vec2(uBT * .03, 0.));
    col += mix(uC0, vivid(uC3), hz) * .07;
    float step2 = floor(uBT * .5), ph2 = smoothstep(0., .3, fract(uBT * .5));
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      vec2 org = vec2((fi - 2.5) * .3, .53);
      float ang = mix((hash(vec2(fi, step2 - 1.)) - .5) * 1.1, (hash(vec2(fi, step2)) - .5) * 1.1, ph2);
      vec2 dir = vec2(sin(ang), -cos(ang)), v = p - org;
      float along = dot(v, dir), across = abs(v.x * dir.y - v.y * dir.x), cone = .015 + along * .16;
      int ci = (i + int(uBar)) % 3;
      vec3 c = vivid(ci == 0 ? uC1 : ci == 1 ? uC2 : uC3);
      col += c * smoothstep(cone, cone * .15, across) * step(0., along) * exp(-along * .9) * (.16 + .3 * uKick) * (.55 + .5 * hz);
    }
    col += vivid(uC1) * .1 * exp(-length((p - vec2(0., .13)) * vec2(.55, 1.)) * 3.) * (1. + .8 * uKick);
    o = vec4(finish(col, p, .035), 1.);
  }`,
}

// ---- small helpers for the objects in each scene ----
const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild }
const spring = (k, d) => ({ x: 0, v: 0, to(t, dt) { for (let n = Math.max(1, Math.round(dt * 60)); n--;) { this.v = (this.v + (t - this.x) * k) * d; this.x += this.v } return this.x } })
const rnd = s => { let x = Math.sin(s * 127.1) * 43758.5453; return x - Math.floor(x) }
const setText = (root, sel, t) => root.querySelectorAll(sel).forEach(n => { n.textContent = t })
const BLANK_IMG = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
const setArt = (root, url) => root.querySelectorAll('img.cover').forEach(i => { i.src = url || BLANK_IMG })

// four dots: where we are in the bar
function beatDots() {
  const e = el('<div class="beats"><i></i><i></i><i></i><i></i></div>'), dots = [...e.children]
  let last = -1
  return { e, update: c => { const n = c.bpm ? c.inBar : -1; if (n !== last) { last = n; dots.forEach((d, i) => d.classList.toggle('on', i === n)) } } }
}
function bpmTag() {
  const e = el('<div class="bpm"><b>--</b><span>BPM</span></div>'), b = e.querySelector('b')
  let last = ''
  return { e, update: c => { const t = c.bpm ? String(Math.round(c.bpm)) : '--'; if (t !== last) { last = t; b.textContent = t } } }
}
function spectrumBars(n) {
  const e = el(`<div class="spec">${'<i></i>'.repeat(n)}</div>`), bars = [...e.children]
  return { e, update: c => c.spectrum && bars.forEach((b, i) => b.style.setProperty('--v', (c.spectrum[Math.floor(i * 24 / n)] || 0).toFixed(2))) }
}

// a cassette: the reels turn while it plays, and the tape winds from left to right as the song goes on
function cassette() {
  const teeth = cx => [0, 60, 120, 180, 240, 300].map(a => `<rect x="${cx - 2}" y="104" width="4" height="7" rx="1" fill="#1b1a22" transform="rotate(${a} ${cx} 120)"/>`).join('')
  const e = el(`<svg class="cassette" viewBox="0 0 320 200">
    <rect x="4" y="4" width="312" height="192" rx="14" fill="#1c1a24" stroke="#08070b" stroke-width="4"/>
    <rect x="20" y="16" width="280" height="104" rx="9" fill="#f3ebd9"/>
    <rect class="stripe" x="20" y="16" width="280" height="15" rx="7"/>
    <text class="ct" x="34" y="56"></text><text class="ca" x="34" y="77"></text>
    <text class="side" x="282" y="56" text-anchor="end">A</text>
    <rect x="68" y="90" width="184" height="60" rx="30" fill="#0c0b10" stroke="#2d2a36" stroke-width="3"/>
    <circle class="pl" cx="114" cy="120" r="30" fill="#3b2a22"/><circle class="pr" cx="206" cy="120" r="16" fill="#3b2a22"/>
    <g class="rl"><circle cx="114" cy="120" r="12" fill="#ece6da"/>${teeth(114)}<circle cx="114" cy="120" r="4" fill="#0c0b10"/></g>
    <g class="rr"><circle cx="206" cy="120" r="12" fill="#ece6da"/>${teeth(206)}<circle cx="206" cy="120" r="4" fill="#0c0b10"/></g>
    <path d="M58 196 L76 164 H244 L262 196" fill="#272430"/><circle cx="100" cy="182" r="5" fill="#0c0b10"/><circle cx="220" cy="182" r="5" fill="#0c0b10"/>
    <circle cx="18" cy="18" r="4" fill="#3a3744"/><circle cx="302" cy="18" r="4" fill="#3a3744"/><circle cx="18" cy="182" r="4" fill="#3a3744"/><circle cx="302" cy="182" r="4" fill="#3a3744"/>
  </svg>`)
  const pl = e.querySelector('.pl'), pr = e.querySelector('.pr'), rl = e.querySelector('.rl'), rr = e.querySelector('.rr')
  let a = 0, b = 0
  return {
    e, title: d => { setText(e, '.ct', (d.title || 'side a').slice(0, 26)); setText(e, '.ca', d.artist || '') },
    update: c => {
      const L = 14 + 26 * (1 - c.prog), R = 14 + 26 * c.prog
      pl.setAttribute('r', L.toFixed(1)); pr.setAttribute('r', R.toFixed(1))
      if (c.playing) { a = (a + c.dt * 1400 / L) % 360; b = (b + c.dt * 1400 / R) % 360 } // smaller pack spins faster, like real tape
      rl.setAttribute('transform', `rotate(${a.toFixed(1)} 114 120)`); rr.setAttribute('transform', `rotate(${b.toFixed(1)} 206 120)`)
    },
  }
}

// a speedometer that reads the tempo; the needle kicks on every beat
function gauge() {
  const ticks = Array.from({ length: 15 }, (_, i) => { const a = -120 + i * (240 / 14), big = i % 2 === 0; return `<line x1="100" y1="${big ? 22 : 27}" x2="100" y2="34" stroke="${i > 10 ? '#ff4f8b' : '#f3ebd9'}" stroke-width="${big ? 3 : 2}" transform="rotate(${a} 100 100)"/>` }).join('')
  const nums = [60, 100, 140, 180].map(v => { const a = (-120 + (v - 60) / 140 * 240) * Math.PI / 180; return `<text x="${(100 + Math.sin(a) * 52).toFixed(1)}" y="${(104 - Math.cos(a) * 52).toFixed(1)}" text-anchor="middle">${v}</text>` }).join('')
  const e = el(`<svg class="gauge" viewBox="0 0 200 150">
    <circle cx="100" cy="100" r="90" fill="#0f0c18" stroke="#2c2840" stroke-width="5"/>
    <path d="M24 136 A90 90 0 1 1 176 136" fill="none" stroke="var(--accent)" stroke-width="2" opacity=".5"/>
    ${ticks}<g class="nums">${nums}</g>
    <text class="lbl" x="100" y="128" text-anchor="middle">BPM</text>
    <line class="needle" x1="100" y1="100" x2="100" y2="30" stroke="#ff4f8b" stroke-width="4" stroke-linecap="round"/>
    <circle cx="100" cy="100" r="8" fill="#f3ebd9"/>
  </svg>`)
  const needle = e.querySelector('.needle'), s = spring(0.08, 0.82)
  return { e, update: c => { const v = c.bpm ? Math.min(200, Math.max(60, c.bpm)) : 60; const a = s.to(-120 + (v - 60) / 140 * 240 + 7 * c.kick, c.dt); needle.setAttribute('transform', `rotate(${a.toFixed(2)} 100 100)`) } }
}

// a crowd: two rows of people bouncing on the beat; hands go up when the song gets loud (some holding phone lights)
function crowd({ phones = false, rows = 2 } = {}) {
  let figs = '', id = 0
  for (let r = 0; r < rows; r++) {
    const n = r ? 19 : 27, s = r ? 1.25 : 0.85, base = r ? 300 : 240, fill = r ? '#040306' : '#0d0a14'
    for (let i = 0; i < n; i++, id++) {
      const x = (i + 0.2 + rnd(id) * 0.6) * (1600 / n), hy = base - 118 * s - rnd(id + 5) * 18 * s
      const up = rnd(id + 9) > 0.35, phone = phones && up && rnd(id + 13) > 0.55, side = rnd(id + 17) > 0.5 ? 1 : -1
      const arm = up ? `<g class="arm" data-t="${(0.25 + rnd(id + 21) * 0.6).toFixed(2)}"><path d="M${x + side * 20 * s} ${hy + 40 * s} Q${x + side * 34 * s} ${hy - 10 * s} ${x + side * 28 * s} ${hy - 62 * s}" stroke="${fill}" stroke-width="${13 * s}" stroke-linecap="round" fill="none"/>${phone ? `<circle class="ph" cx="${x + side * 28 * s}" cy="${hy - 70 * s}" r="${5 * s}"/>` : ''}</g>` : ''
      figs += `<g class="fig" data-a="${(6 + rnd(id + 3) * 14).toFixed(1)}" data-o="${rnd(id + 7).toFixed(2)}">${arm}
        <circle cx="${x}" cy="${hy}" r="${19 * s}" fill="${fill}"/><path d="M${x - 40 * s} ${base + 40} Q${x - 38 * s} ${hy + 30 * s} ${x} ${hy + 28 * s} Q${x + 38 * s} ${hy + 30 * s} ${x + 40 * s} ${base + 40}Z" fill="${fill}"/></g>`
    }
  }
  const e = el(`<svg class="crowd" viewBox="0 0 1600 300" preserveAspectRatio="xMidYMax slice">${figs}</svg>`)
  const list = [...e.querySelectorAll('.fig')].map(g => ({ g, a: +g.dataset.a, o: +g.dataset.o, arm: g.querySelector('.arm'), up: spring(0.08, 0.8) }))
  return {
    e, update: c => {
      for (const f of list) {
        const y = -f.a * c.kick * (0.5 + c.energy) - 3 * Math.sin((c.bt + f.o * 2) * Math.PI)
        f.g.setAttribute('transform', `translate(0 ${y.toFixed(1)})`)
        if (f.arm) { const s = f.up.to(c.energy > +f.arm.dataset.t ? 1 : 0.05, c.dt); f.arm.style.opacity = s.toFixed(2); f.arm.setAttribute('transform', `translate(0 ${((1 - s) * 60).toFixed(1)})`) }
      }
    },
  }
}

// a row of LEDs: a chase that moves two steps per beat, switching pattern every bar
function ledStrip(n, cls = '') {
  const e = el(`<div class="leds ${cls}">${'<i></i>'.repeat(n)}</div>`), cells = [...e.children]
  let key = ''
  return {
    e, update: c => {
      const beat = Math.floor(c.bt), bar = Math.floor(c.bt / 4), k = `${beat}|${c.phase < 0.5}`
      if (k === key) return
      key = k
      const step = beat * 2 + (c.phase < 0.5 ? 0 : 1)
      cells.forEach((d, i) => d.classList.toggle('on', bar % 2 ? (i + step) % 4 === 0 : Math.abs(((i - step) % n + n) % n) < 3))
    },
  }
}

// VU meters: the left needle follows the bass, the right one the highs
function vuMeters() {
  const face = (label) => `<svg viewBox="0 0 120 74"><rect x="2" y="2" width="116" height="70" rx="6" fill="#f1e6cc" stroke="#3a2a1c" stroke-width="3"/>
    <path d="M22 54 A44 44 0 0 1 98 54" fill="none" stroke="#3a2a1c" stroke-width="2"/><path d="M80 34 A44 44 0 0 1 98 54" fill="none" stroke="#c2362b" stroke-width="5"/>
    <text x="60" y="66" text-anchor="middle">${label}</text><line class="nd" x1="60" y1="66" x2="60" y2="20" stroke="#1d1410" stroke-width="2.2"/></svg>`
  const e = el(`<div class="vu">${face('VU · L')}${face('VU · R')}</div>`), nds = [...e.querySelectorAll('.nd')], s = [spring(0.18, 0.7), spring(0.18, 0.7)]
  return { e, update: c => [c.low, c.high].forEach((v, i) => nds[i].setAttribute('transform', `rotate(${s[i].to(-48 + 96 * Math.min(1, v), c.dt).toFixed(1)} 60 66)`)) }
}

// the cover as a planet: it turns slowly, a ring catches light on the beat
function planet() {
  const e = el('<div class="planet"><div class="ring back"></div><div class="surf"></div><div class="shade"></div><div class="ring front"></div></div>'), surf = e.querySelector('.surf')
  let x = 0
  return {
    e, art: url => { if (url) surf.style.backgroundImage = `url("${url}")` },
    update: c => { if (c.playing) x = (x + c.dt * 1.6) % 200; surf.style.backgroundPositionX = `${x.toFixed(2)}%`; e.style.setProperty('--k', c.kick.toFixed(3)) },
  }
}

// a cat on the ledge, tail swishing in time
function cat() {
  const e = el(`<svg class="cat" viewBox="0 0 1600 260" preserveAspectRatio="xMinYMax slice">
    <path d="M0 210 H1600 V260 H0Z" fill="#040308"/><path d="M0 200 H1600 V214 H0Z" fill="#0c0a12"/><path d="M0 200.5 H1600" stroke="rgba(255,226,180,.22)" stroke-width="1.5"/>
    <path d="M1380 200 V120 h10 v80 M1355 120 h60" stroke="#0c0a12" stroke-width="6" fill="none"/><circle class="beacon" cx="1385" cy="114" r="5" fill="#ff3b30"/>
    <g transform="translate(120 -62) scale(1.32)">
      <path class="tail rim" d="M88 196 C140 190 150 150 128 128" stroke-width="14" stroke-linecap="round" fill="none"/>
      <path class="tail" d="M88 196 C140 190 150 150 128 128" stroke="#040308" stroke-width="11" stroke-linecap="round" fill="none"/>
      <path class="body" d="M40 200 C30 160 40 120 60 112 C66 96 64 84 66 74 L76 88 C82 86 92 86 98 88 L108 74 C110 86 108 98 112 112 C130 122 128 170 112 200Z" fill="#040308"/>
      <circle cx="78" cy="102" r="3" fill="var(--accent)"/><circle cx="96" cy="102" r="3" fill="var(--accent)"/>
    </g></svg>`)
  const tails = e.querySelectorAll('.tail'), beacon = e.querySelector('.beacon')
  return { e, update: c => { tails.forEach(t => t.setAttribute('transform', `rotate(${(14 * Math.sin(c.bt * Math.PI)).toFixed(1)} 88 196)`)); beacon.style.opacity = (0.25 + 0.75 * Math.exp(-c.phase * 4)).toFixed(2) } }
}

// ---- the scenes: shader + objects + how lyrics sit ----
const SCENES = {
  aurora: {
    name: 'Aurora', who: 'any song, any mood',
    mount(root) {
      const dots = beatDots(), bpm = bpmTag(), spec = spectrumBars(32)
      const card = el(`<div class="card"><div class="glow"></div><img class="cover" alt="">
        <svg class="ring" viewBox="0 0 104 104"><rect class="track" x="2" y="2" width="100" height="100" rx="7"/><rect class="fill" x="2" y="2" width="100" height="100" rx="7" pathLength="100"/></svg>
        <b class="t"></b><span class="a"></span><div class="meta"></div></div>`)
      card.querySelector('.meta').append(bpm.e, dots.e)
      card.append(spec.e)
      root.append(card)
      const ring = card.querySelector('.ring .fill')
      return {
        title: d => { setText(card, '.t', d.title || 'Press play'); setText(card, '.a', d.artist || '') },
        update: c => { dots.update(c); bpm.update(c); spec.update(c); ring.style.strokeDasharray = `${(c.prog * 100).toFixed(2)} 100`; card.style.setProperty('--k', c.kick.toFixed(3)) },
      }
    },
  },
  drive: {
    name: 'Midnight Drive', who: 'retro romantics, night drives',
    mount(root) {
      const tape = cassette(), g = gauge()
      const left = el('<div class="dash left"></div>'), right = el('<div class="dash right"></div>')
      left.append(tape.e); right.append(g.e); root.append(left, right)
      return { title: tape.title, update: c => { tape.update(c); g.update(c) } }
    },
  },
  rave: {
    name: 'Rave', who: 'party people, loud tracks', word: true,
    mount(root) {
      const top = ledStrip(40, 'top'), bot = ledStrip(40, 'bottom'), people = crowd(), dots = beatDots()
      const counter = el('<div class="counter"></div>'); counter.append(dots.e)
      root.append(top.e, people.e, bot.e, counter)
      return { update: c => { top.update(c); bot.update(c); people.update(c); dots.update(c) } }
    },
  },
  lounge: {
    name: 'Vinyl Lounge', who: 'cozy, lo-fi, late evenings',
    mount(root) {
      const vu = vuMeters()
      const deck = el(`<div class="deck"><img class="cover sleeve" alt=""><div class="plinth"></div>
        <div class="platter"><div class="record"><img class="cover label" alt=""><i></i></div></div>
        <svg class="arm" viewBox="0 0 60 220"><circle cx="30" cy="26" r="20" fill="#cfc9be"/><circle cx="30" cy="26" r="9" fill="#8d877d"/>
          <path d="M30 26 L30 168 L42 196" stroke="#d9d3c8" stroke-width="7" fill="none" stroke-linecap="round"/>
          <rect x="32" y="190" width="20" height="26" rx="4" fill="#2a2a2e" transform="rotate(-25 42 203)"/></svg>
        <div class="led"></div><div class="speed">33⅓</div></div>`)
      deck.append(vu.e); root.append(deck)
      const rec = deck.querySelector('.record'), arm = deck.querySelector('.arm'), led = deck.querySelector('.led')
      let spin = 0, spinV = 0, armA = 0
      return {
        update: c => {
          spinV += ((c.playing ? 200 : 0) - spinV) * Math.min(1, c.dt * 1.6); spin = (spin + spinV * c.dt) % 360
          rec.style.rotate = `${spin.toFixed(1)}deg`
          armA += ((c.playing ? 12 + 18 * c.prog : -4) - armA) * Math.min(1, c.dt * 2.5); arm.style.rotate = `${armA.toFixed(2)}deg`
          led.style.opacity = (0.3 + 0.7 * c.kick).toFixed(2); vu.update(c)
        },
      }
    },
  },
  cosmos: {
    name: 'Cosmos', who: 'dreamers, big feelings',
    mount(root) { const pl = planet(); root.append(pl.e); return { art: pl.art, update: pl.update } },
  },
  mono: {
    name: 'Mono', who: 'minimal, clean, daytime',
    mount(root) {
      const dots = beatDots(), bpm = bpmTag()
      const page = el(`<div class="swiss"><div class="rule h"></div><div class="rule v"></div>
        <div class="corner tl">mondegreen<br>listen mode</div><div class="corner tr"></div>
        <div class="corner bl"><b class="t"></b><br><span class="a"></span></div><div class="corner br"><span class="time"></span></div>
        <div class="progress"><i></i></div></div>`)
      page.querySelector('.tr').append(bpm.e, dots.e); root.append(page)
      const bar = page.querySelector('.progress i'), time = page.querySelector('.time')
      const mm = ms => `${String(Math.floor(Math.max(0, ms) / 60000)).padStart(2, '0')}:${String(Math.floor(Math.max(0, ms) / 1000) % 60).padStart(2, '0')}`
      return {
        title: d => { setText(page, '.t', d.title || 'Press play'); setText(page, '.a', d.artist || '') },
        update: c => { dots.update(c); bpm.update(c); bar.style.width = `${(c.prog * 100).toFixed(2)}%`; time.textContent = `${mm(c.pos)} / ${mm(c.dur)}` },
      }
    },
  },
  halo: {
    name: 'Halo', who: 'minimal, late night, focus',
    mount(root) {
      const dots = beatDots(), foot = el('<div class="halo-foot"></div>')
      foot.append(dots.e); root.append(foot)
      return { update: dots.update }
    },
  },
  rooftop: {
    name: 'Rooftop', who: 'night owls, rainy days',
    mount(root) { const k = cat(); root.append(k.e); return { update: k.update } },
  },
  arena: {
    name: 'Arena', who: 'big choruses, singalongs', word: true,
    mount(root) {
      const people = crowd({ phones: true }), lamps = ledStrip(14, 'truss')
      const screen = el('<div class="lcd"><div class="frame"></div></div>')
      root.append(screen, lamps.e, people.e)
      return { update: c => { people.update(c); lamps.update(c); screen.style.setProperty('--k', c.kick.toFixed(3)) } }
    },
  },
}
// ---- Late Night Texts: a sketchbook drawing. A guy leans back in his chair at his PC, headphones on, and the
// song is texting him: the lyrics arrive as a hand-drawn chat on his monitor. He is drawn completely still; the
// beat lives in the room (sound lines off the headphones, the speaker, string lights, the city, the steam).
// Layers: the drawing (paper, watercolour washes, hatching, ink), the beat effects, the monitor's chat.
FRAG.texts = `void main() { o = vec4(.945, .918, .86, 1.); }` // the drawing covers the whole frame

const INK = '#2b2533'
function seeded(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
// an ink line drawn twice, the second pass a hair off, like a pen going over it again
const ink = (d, w = 2.6, o = 0.9) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${o}"/>`
const inked = (d, w = 2.6) => ink(d, w) + `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${(w * 0.55).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" opacity=".45" transform="translate(1.4 .9)"/>`
const wash = (d, c, o) => `<path d="${d}" fill="${c}" opacity="${o}"/>`
const keep = d => `<path d="${d}" fill="#fff"/>` // reserve the paper under a foreground object, as a painter would
const hatch = (d, p, o) => `<path d="${d}" fill="url(#${p})" opacity="${o}"/>`

// the drawing's shapes, shared by washes, reserves and ink
const SK = {
  window: 'M80 80H440V430H80Z',
  curtain: 'M30 55 C52 180 38 330 52 520 L114 520 C102 330 120 180 106 55Z',
  deskTop: 'M120 695 L1920 695 L1920 780 L60 780Z', deskFront: 'M60 780 L1920 780 L1920 842 L60 842Z',
  under: 'M0 842 L1920 842 L1920 1080 L0 1080Z',
  bezel: 'M748 138 H1532 V592 H748Z M760 150 V578 H1520 V150Z',
  neck: 'M1118 592 L1162 592 L1168 705 L1112 705Z', base: 'M1020 712 A120 16 0 1 0 1260 712 A120 16 0 1 0 1020 712Z',
  speaker: 'M772 600 H842 V705 H772Z', keyboard: 'M900 730 L1250 730 L1266 770 L884 770Z',
  mouse: 'M800 754 A22 13 0 1 0 844 754 A22 13 0 1 0 800 754Z',
  mug: 'M1430 694 L1430 742 C1440 752 1470 752 1480 742 L1480 694Z', pot: 'M178 640 L252 640 L244 700 L186 700Z',
  shade: 'M1640 466 L1704 444 L1740 526 L1652 548Z', cone: 'M1652 548 L1740 526 L1880 762 L1540 762Z',
  poster: 'M1585 112 H1795 V322 H1585Z', sign: 'M1596 350 H1804 V432 H1596Z',
  // him, seen from behind: high-backed chair, hoodie, short hair, headphones, right hand resting on the mouse
  chair: 'M350 1080 L352 700 C352 646 382 614 432 608 L610 608 C662 614 690 646 690 700 L692 1080Z',
  hoodL: 'M452 612 C404 616 350 642 322 690 C304 724 298 770 302 830 C320 822 340 806 352 790 L352 700 C352 650 380 622 430 616Z',
  hoodR: 'M594 614 C648 616 700 640 722 684 C738 716 748 756 752 796 C754 812 744 822 728 822 C712 822 700 812 696 796 L690 762 L690 700 C690 652 660 620 612 616Z',
  forearm: 'M712 792 C730 772 760 752 792 740 L808 768 C784 780 760 800 744 818Z',
  hand: 'M790 736 C804 726 828 726 840 734 C850 742 848 756 836 762 C822 768 800 768 792 760Z',
  hood: 'M452 616 C462 600 492 594 522 594 C552 594 584 600 594 616 C570 640 476 642 452 616Z',
  nape: 'M484 570 L560 570 L566 612 L478 612Z',
  hair: 'M436 520 C428 450 462 388 522 384 C584 388 618 450 610 520 C606 548 596 566 582 576 C566 568 548 572 534 580 C516 572 498 574 484 580 C466 568 448 550 436 520Z',
  cupL: 'M394 548 A24 46 0 1 0 442 548 A24 46 0 1 0 394 548Z', cupR: 'M598 548 A24 46 0 1 0 646 548 A24 46 0 1 0 598 548Z',
  band: 'M420 540 C414 420 470 370 520 370 C572 370 628 420 622 540',
}
const HIM = ['chair', 'hoodL', 'hoodR', 'forearm', 'hand', 'nape', 'hood', 'hair', 'cupL', 'cupR']

function sketchDesk() {
  const r = seeded(11)
  // short hair: strands sweep out and down from the crown and taper at the nape, clipped to the silhouette
  let hair = ''
  for (let i = 0; i < 42; i++) {
    const a = Math.PI * (0.06 + 0.88 * i / 41) + (r() - 0.5) * 0.08, len = 110 + r() * 90
    const x0 = 528 + (r() - 0.5) * 16, y0 = 424 + (r() - 0.5) * 12
    const x1 = x0 - Math.cos(a) * len, y1 = y0 + Math.sin(a) * len * 0.95, bend = (r() - 0.3) * 26
    hair += `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)} Q${((x0 + x1) / 2 + bend).toFixed(1)} ${((y0 + y1) / 2 - 10).toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}" stroke="${r() < 0.2 ? '#8a7466' : INK}" stroke-width="${(1 + r() * 1.5).toFixed(2)}" opacity="${(0.4 + r() * 0.45).toFixed(2)}" fill="none" stroke-linecap="round"/>`
  }
  // rain on the window, the city outside, wood grain on the desk
  let rain = ''
  for (let i = 0; i < 70; i++) { const x = 84 + r() * 352, y = 86 + r() * 330; rain += ink(`M${x.toFixed(1)} ${y.toFixed(1)} l-5 ${(14 + r() * 16).toFixed(1)}`, 1, 0.28) }
  let city = '', cx = 80
  while (cx < 440) { const w = 26 + r() * 44, h = 50 + r() * 110; city += `M${cx.toFixed(1)} 430 V${(430 - h).toFixed(1)} H${Math.min(440, cx + w).toFixed(1)} V430Z `; cx += w + 2 }
  let grain = ''
  for (let i = 0; i < 9; i++) { const y = 704 + i * 8.5 + r() * 3; grain += ink(`M${(150 + r() * 200).toFixed(0)} ${y.toFixed(1)} C 600 ${(y - 2).toFixed(1)} 1100 ${(y + 3).toFixed(1)} ${(1500 + r() * 400).toFixed(0)} ${y.toFixed(1)}`, 0.8, 0.22) }
  let keys = ''
  for (let i = 1; i < 4; i++) { const y = 730 + i * 10, a = 900 - i * 4, b = 1250 + i * 4; keys += ink(`M${a} ${y} L${b} ${y}`, 1, 0.5) }
  for (let i = 1; i < 14; i++) keys += ink(`M${900 + i * 25} 730 L${884 + i * 27.3} 770`, 0.8, 0.35)
  // string lights, pinned at five points and sagging between
  const pins = [[20, 40], [500, 48], [1000, 36], [1480, 46], [1900, 38]]
  let wire = `M${pins[0][0]} ${pins[0][1]}`
  pins.slice(1).forEach(([x, y], i) => { const [px, py] = pins[i]; wire += ` Q${(px + x) / 2} ${Math.max(py, y) + 46} ${x} ${y}` })
  const leaves = [[214, 640, -38, 120], [214, 640, -12, 130], [214, 640, 14, 120], [214, 640, 40, 96], [214, 640, -60, 86]]
    .map(([x, y, a, l]) => { const rad = (a - 90) * Math.PI / 180, ex = x + Math.cos(rad) * l, ey = y + Math.sin(rad) * l, nx = -Math.sin(rad) * 16, ny = Math.cos(rad) * 16; return `M${x} ${y} Q${((x + ex) / 2 + nx).toFixed(1)} ${((y + ey) / 2 + ny).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)} Q${((x + ex) / 2 - nx).toFixed(1)} ${((y + ey) / 2 - ny).toFixed(1)} ${x} ${y}` })
  const stitches = [395, 645].map(x => ink(`M${x} 662 L${x + (x < 500 ? -2 : 2)} 1080`, 1.4, 0.5).replace('stroke-linecap="round"', 'stroke-linecap="round" stroke-dasharray="7 7"')).join('')

  return el(`<svg class="sketch" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice">
  <defs>
    <clipPath id="sk-hairclip"><path d="${SK.hair}"/></clipPath>
    <filter id="sk-ink" x="-2%" y="-2%" width="104%" height="104%">
      <feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="2" seed="3" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="3.4" xChannelSelector="R" yChannelSelector="G" result="d"/>
      <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="1" seed="8" result="g"/>
      <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -.75 0 0 0 1.25" result="gm"/>
      <feComposite in="d" in2="gm" operator="in"/>
    </filter>
    <filter id="sk-wash" x="-3%" y="-3%" width="106%" height="106%">
      <feTurbulence type="fractalNoise" baseFrequency=".011" numOctaves="3" seed="5" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="20" xChannelSelector="R" yChannelSelector="G" result="d"/>
      <feGaussianBlur in="d" stdDeviation="1.3" result="b"/>
      <feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="11" result="t"/>
      <feColorMatrix in="t" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -.3 0 0 0 1.06" result="tm"/>
      <feComposite in="b" in2="tm" operator="in"/>
    </filter>
    <filter id="sk-paper"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="2" seed="2"/><feColorMatrix type="matrix" values="0 0 0 0 .55  0 0 0 0 .5  0 0 0 0 .42  0 0 0 .5 -.12"/></filter>
    <filter id="sk-wobble" x="-3%" y="-3%" width="106%" height="106%"><feTurbulence type="fractalNoise" baseFrequency=".04" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="2.4" xChannelSelector="R" yChannelSelector="G"/></filter>
    <filter id="sk-print"><feColorMatrix type="saturate" values=".35"/><feComponentTransfer><feFuncR type="discrete" tableValues=".16 .45 .7 .93"/><feFuncG type="discrete" tableValues=".15 .42 .68 .91"/><feFuncB type="discrete" tableValues=".2 .45 .66 .86"/></feComponentTransfer></filter>
    <pattern id="sk-h1" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><path d="M0 0V9" stroke="${INK}" stroke-width="1.3"/></pattern>
    <pattern id="sk-h2" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-42)"><path d="M0 0V8M0 0H8" stroke="${INK}" stroke-width="1.2"/></pattern>
    <pattern id="sk-h3" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(70)"><path d="M0 0V5" stroke="${INK}" stroke-width="1.1"/></pattern>
    <radialGradient id="sk-wall" gradientUnits="userSpaceOnUse" cx="1140" cy="380" r="1080">
      <stop offset="0" class="sk-acc" stop-opacity=".2"/><stop offset=".28" stop-color="#6170ae" stop-opacity=".3"/>
      <stop offset=".62" stop-color="#34407a" stop-opacity=".62"/><stop offset="1" stop-color="#1e2550" stop-opacity=".82"/>
    </radialGradient>
  </defs>
  <rect width="1920" height="1080" fill="#f1eadb"/>

  <!-- the room -->
  <g class="sk-washes" filter="url(#sk-wash)">
    <path d="M0 0 H1920 V700 H0Z" fill="url(#sk-wall)"/>${wash('M0 698 H124 L62 780 V842 H0Z', '#1e2550', 0.8)}
    ${wash('M80 80H440V430H80Z M396 150a26 26 0 1 0 .1 0Z', '#1a2146', 0.82)}${wash(city, '#0f1430', 0.8)}
    ${wash(SK.curtain, '#94535a', 0.62)}
    ${keep(SK.poster)}${wash(SK.sign, '#efe1bb', 0.7)}
    ${wash(SK.deskTop, '#b9874e', 0.5)}${wash(SK.deskFront, '#7b5130', 0.62)}${wash(SK.under, '#211a36', 0.62)}
    ${wash('M1500 842 H1760 V1080 H1500Z', '#3a2c46', 0.4)}
    ${wash('M1532 160 L1600 180 L1600 600 L1532 592Z', '#1e2550', 0.35)}
    ${wash(SK.bezel, '#1f1c27', 0.9)}${wash(SK.neck, '#36323f', 0.82)}${wash(SK.base, '#36323f', 0.72)}
    ${wash('M760 700 Q1140 668 1520 700 L1520 740 Q1140 712 760 740Z', 'var(--accent)', 0.16)}
    ${keep(SK.speaker)}${wash(SK.speaker, '#36323f', 0.78)}${wash('M785 666a22 22 0 1 0 44 0a22 22 0 1 0 -44 0Z', '#18151f', 0.75)}
    ${keep(SK.keyboard)}${wash(SK.keyboard, '#4a4658', 0.62)}${wash(SK.mouse, '#4a4658', 0.72)}
    ${wash(SK.mug, '#c9c3d8', 0.55)}${wash('M1430 694 A25 7 0 1 0 1480 694 A25 7 0 1 0 1430 694Z', '#5a3824', 0.75)}
    ${wash(SK.pot, '#c2643f', 0.68)}${leaves.map(d => wash(d, '#5e8f5f', 0.6)).join('')}
    ${wash('M270 682 H400 V700 H270Z', '#a8574f', 0.6)}${wash('M280 666 H392 V682 H280Z', '#5f7fa0', 0.6)}${wash('M266 650 H396 V666 H266Z', '#d9b35a', 0.6)}
    ${wash(SK.cone, '#f2b864', 0.24)}${wash('M1540 762 A160 22 0 1 0 1860 762 A160 22 0 1 0 1540 762Z', '#f2b864', 0.32)}${wash(SK.shade, '#e8c26e', 0.72)}
  </g>
  <g filter="url(#sk-ink)">${ink('M1690 217 m-74 0 a74 74 0 1 0 148 0 a74 74 0 1 0 -148 0 M1690 217 m-50 0 a50 50 0 1 0 100 0 a50 50 0 1 0 -100 0 M1690 217 m-20 0 a20 20 0 1 0 40 0 a20 20 0 1 0 -40 0', 1.6, 0.55)}${ink('M1612 300 l12 -26 l8 16 M1760 140 c10 -8 20 -4 22 6', 1.4, 0.5)}</g>
  <image class="poster-art" x="1585" y="112" width="210" height="210" preserveAspectRatio="xMidYMid slice" filter="url(#sk-print)" transform="rotate(2.5 1690 217)"/>

  <g filter="url(#sk-ink)">
    ${hatch(SK.under, 'sk-h2', 0.24)}${hatch(SK.deskFront, 'sk-h1', 0.2)}
    ${hatch('M1532 170 L1596 188 L1596 590 L1532 584Z', 'sk-h1', 0.25)}${hatch('M0 0 H60 V700 H0Z', 'sk-h1', 0.22)}${hatch('M1860 0 H1920 V700 H1860Z', 'sk-h1', 0.22)}
  </g>

  <g class="sk-lines" filter="url(#sk-ink)">
    ${inked('M72 72 H448 V438 H72Z', 3)}${inked(SK.window, 2)}${ink('M260 80 V430 M80 255 H440', 4)}${ink('M396 150a26 26 0 1 0 .1 0', 1.6)}
    ${inked('M54 438 H466 V458 H54Z', 2.2)}${rain}${ink(city, 1, 0.4)}
    ${inked(SK.curtain, 2.2)}${ink('M60 70 C74 200 64 360 74 512 M86 66 C98 200 90 360 98 516', 1.2, 0.5)}${ink('M18 55 H500', 3)}
    ${ink(wire, 1.6, 0.8)}
    ${inked(SK.poster, 2)}${ink('M1572 106 l48 12 M1760 104 l44 -6 M1574 330 l40 -10', 9, 0.18)}
    ${inked(SK.sign, 2)}
    ${inked('M120 695 L1920 695', 2.4)}${inked('M60 780 L1920 780', 2.6)}${inked('M120 695 L60 780 L60 842 L1920 842', 2.4)}${ink('M80 842 V1080 M104 842 V1080', 2.4, 0.7)}${grain}
    ${ink('M1500 842 V1080 M1760 842 V1080 M1500 950 H1760 M1620 900 h24 M1620 1010 h24', 1.8, 0.7)}
    ${inked('M748 138 H1532 V592 H748Z', 3)}${ink('M760 150 H1520 V578 H760Z', 1.6, 0.8)}${ink('M1134 585 a3 3 0 1 0 .1 0', 2, 0.6)}
    ${inked(SK.neck, 2.2)}${inked(SK.base, 2.2)}
    ${inked(SK.speaker, 2.2)}${ink('M785 666a22 22 0 1 0 44 0a22 22 0 1 0 -44 0 M797 666a10 10 0 1 0 20 0a10 10 0 1 0 -20 0 M800 623a7 7 0 1 0 14 0a7 7 0 1 0 -14 0', 1.6)}
    ${inked(SK.keyboard, 2.2)}${keys}${ink('M904 730 C880 716 860 714 846 722', 1.2, 0.5)}
    ${inked(SK.mug, 2.2)}${ink('M1430 694 A25 7 0 1 0 1480 694 A25 7 0 1 0 1430 694 M1480 704 C1498 704 1500 730 1480 732', 2)}
    ${inked(SK.pot, 2.2)}${leaves.map(d => ink(d, 1.8)).join('')}${ink('M214 640 L214 610', 1.6)}
    ${inked('M270 682 H400 V700 H270Z M280 666 H392 V682 H280Z M266 650 H396 V666 H266Z', 1.8)}${ink('M286 682 V700 M380 666 V682 M290 650 V666', 1, 0.5)}
    ${ink('M1790 760 L1776 600 L1700 494', 4.5)}${ink('M1790 760 L1776 600 L1700 494', 1.6, 0.45).replace('opacity', 'transform="translate(4 2)" opacity')}${ink('M1750 762 A40 9 0 1 0 1830 762 A40 9 0 1 0 1750 762', 2.2)}
    ${ink('M1776 600a7 7 0 1 0 .1 0 M1700 494a6 6 0 1 0 .1 0', 2.2)}${inked(SK.shade, 2.2)}
    ${inked(SK.mouse, 2)}
  </g>
  <text class="sk-sign" x="1700" y="404" text-anchor="middle">late night</text>

  <!-- him: drawn on his own paper so nothing in the room shows through -->
  ${HIM.map(k => `<path d="${SK[k]}" fill="#f1eadb"/>`).join('')}
  <g class="sk-washes" filter="url(#sk-wash)">
    ${keep(SK.chair)}${wash(SK.chair, '#2f3248', 0.84)}${wash('M352 700 C352 646 382 614 432 608 L452 608 L430 1080 L350 1080Z', '#191b2c', 0.45)}
    ${wash('M660 640 C680 660 688 690 690 720 L692 1080 L676 1080 L672 700Z', 'var(--accent)', 0.18)}
    ${keep(SK.hoodL)}${keep(SK.hoodR)}${keep(SK.forearm)}${keep(SK.hand)}
    ${wash(SK.hoodL, '#c08a3c', 0.72)}${wash(SK.hoodR, '#c99440', 0.7)}${wash(SK.forearm, '#c99440', 0.7)}
    ${wash('M322 700 C308 740 302 790 304 826 L340 804 L342 720Z', '#7a4f1f', 0.35)}${wash('M696 796 C700 812 712 822 728 822 C744 822 754 812 752 796 L740 800 C730 806 712 806 704 796Z', '#7a4f1f', 0.4)}
    ${wash(SK.hand, '#e0a983', 0.62)}
    ${keep(SK.nape)}${wash(SK.nape, '#d9a27e', 0.6)}
    ${keep(SK.hood)}${wash(SK.hood, '#9c6b2c', 0.75)}
    ${keep(SK.hair)}${wash(SK.hair, '#241a18', 0.86)}${wash('M584 410 C610 440 618 500 606 552 L592 552 C600 500 596 450 576 418Z', 'var(--accent)', 0.22)}
    ${keep(SK.cupL)}${keep(SK.cupR)}${wash(SK.cupL, 'var(--accent)', 0.78)}${wash(SK.cupR, 'var(--accent)', 0.85)}
  </g>
  <g filter="url(#sk-ink)">
    ${hatch('M352 700 C352 646 382 614 432 608 L452 608 L430 1080 L350 1080Z', 'sk-h1', 0.4)}
    ${hatch('M484 570 L560 570 L562 592 L482 592Z', 'sk-h3', 0.35)}
    ${hatch('M322 700 C308 740 302 790 304 826 L340 804 L342 720Z', 'sk-h1', 0.35)}
  </g>
  <g class="sk-lines" filter="url(#sk-ink)">
    ${inked(SK.chair, 3)}${stitches}
    ${inked(SK.hoodL, 2.6)}${inked(SK.hoodR, 2.6)}${ink('M716 700 C726 730 734 760 738 790', 1.4, 0.5)}
    ${inked(SK.forearm, 2.6)}${ink('M784 746 L798 772', 2)}${ink('M738 800 C756 786 774 776 790 768', 1.2, 0.5)}
    ${inked(SK.hand, 2.2)}${ink('M808 732 L826 738 M804 742 L830 748 M802 752 L826 756', 1.2, 0.55)}
    ${inked(SK.nape, 1.8)}${inked(SK.hood, 2.4)}${ink('M470 622 C500 612 544 612 574 622', 1.4, 0.6)}
    <g clip-path="url(#sk-hairclip)">${hair}</g>${inked(SK.hair, 2.4)}
    ${ink(SK.band, 9)}${ink(SK.band, 4, 0.35).replace('opacity', 'class="band-hi" opacity')}${inked(SK.cupL, 2.6)}${inked(SK.cupR, 2.6)}
    ${ink('M404 548 A14 34 0 1 0 432 548 A14 34 0 1 0 404 548 M608 548 A14 34 0 1 0 636 548 A14 34 0 1 0 608 548', 1.6, 0.6)}
    ${ink('M416 594 C412 604 410 610 406 616', 2)}
  </g>
  <rect class="sk-grain" width="1920" height="1080" filter="url(#sk-paper)"/>
</svg>`)
}

// the beat's marks on the drawing: sound lines off the headphones, the speaker thumping, string lights and city windows
// blinking in time, steam off the mug. Drawn in the same wobbly ink, and the wobble re-rolls every few frames (line boil).
function sketchFx() {
  const r = seeded(29), pins = [[20, 40], [500, 48], [1000, 36], [1480, 46], [1900, 38]]
  let bulbs = ''
  for (let s = 0; s < 4; s++) {
    const [x0, y0] = pins[s], [x1, y1] = pins[s + 1], cx = (x0 + x1) / 2, cy = Math.max(y0, y1) + 46
    for (let k = 1; k < 8; k++) {
      const t = k / 8, u = 1 - t, x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1
      bulbs += `<g class="sk-bulb"><circle cx="${x.toFixed(1)}" cy="${(y + 12).toFixed(1)}" r="15" class="glow"/><path d="M${x.toFixed(1)} ${(y + 2).toFixed(1)} c-6 4 -6 14 0 17 c6 -3 6 -13 0 -17Z" fill="#fff8e6" stroke="${INK}" stroke-width="1.4"/></g>`
    }
  }
  let lit = ''
  for (let i = 0; i < 34; i++) lit += `<rect class="sk-win" x="${(88 + r() * 340).toFixed(0)}" y="${(330 + r() * 92).toFixed(0)}" width="5" height="7"/>`
  const arcs = side => [0, 1, 2].map(i => { const x = side < 0 ? 382 - i * 14 : 658 + i * 14, d = 22 + i * 10; return `<path class="sk-arc" data-i="${i}" d="M${x} ${548 - d} Q${x + side * (8 + i * 4)} 548 ${x} ${548 + d}" stroke="${INK}" stroke-width="2.4" fill="none" stroke-linecap="round"/>` }).join('')
  return el(`<svg class="sketch-fx" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice">
    <defs><filter id="sk-boil" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="2" seed="1" class="boil"/><feDisplacementMap in="SourceGraphic" scale="3" xChannelSelector="R" yChannelSelector="G"/></filter></defs>
    <g filter="url(#sk-boil)">
      ${bulbs}${lit}
      <g class="sk-sound left">${arcs(-1)}</g><g class="sk-sound right">${arcs(1)}</g>
      <g class="sk-thump"><circle cx="807" cy="666" r="26" stroke="${INK}" stroke-width="2.2" fill="none"/><circle cx="807" cy="666" r="31" stroke="${INK}" stroke-width="1.4" fill="none" opacity=".6"/></g>
      <g class="sk-steam"><path d="M1446 684 c-10 -14 10 -24 0 -38 s10 -24 0 -36" stroke="${INK}" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".5"/><path d="M1464 680 c-8 -12 8 -20 0 -32 s8 -20 0 -30" stroke="${INK}" stroke-width="1.4" fill="none" stroke-linecap="round" opacity=".4"/></g>
    </g>
  </svg>`)
}

// his monitor: a hand-drawn chat with the artist. Their lines come after a doodled typing bubble; his get written
// into the message box and sent. A sticky note slaps on when the song changes.
function sketchScreen() {
  return el(`<div class="sk-screen"><div class="sk-ui">
    <div class="sk-bar"><img class="cover sk-avatar" alt=""><div class="sk-who"><b class="artist"></b><span class="sub">online</span></div><span class="sk-dots">· · ·</span></div>
    <div class="thread"></div>
    <div class="typing"><i></i><i></i><i></i></div>
    <div class="compose"><span class="txt"></span><span class="caret"></span><span class="ph">write something…</span><span class="send">↑</span></div>
  </div><div class="sk-note"><b>now playing</b><span class="nt"></span></div></div>`)
}

SCENES.texts = {
  name: 'Late Night Texts', who: 'a sketchbook drawing: the song texts him at his desk',
  mount(root, env) {
    const art = sketchDesk(), fx = sketchFx(), scr = sketchScreen()
    root.append(art, fx, scr)
    scr.querySelector('.thread').append(env.stage) // the lyrics live on his monitor
    const $f = s => fx.querySelector(s), $s = s => scr.querySelector(s)
    const boil = $f('.boil'), bulbs = [...fx.querySelectorAll('.sk-bulb')], wins = [...fx.querySelectorAll('.sk-win')]
    const arcs = [...fx.querySelectorAll('.sk-arc')], thump = $f('.sk-thump'), steam = $f('.sk-steam')
    const typing = $s('.typing'), sub = $s('.sub'), txt = $s('.txt'), field = $s('.compose'), note = $s('.sk-note')
    let lastKey = '', lastLine = -2, noteT, sentAt = -1e9, frameN = 0
    return {
      art: url => { if (url) art.querySelector('.poster-art').setAttribute('href', url) },
      title: d => {
        setText(scr, '.artist', d.artist || 'mondegreen'); setText(scr, '.nt', d.title ? `${d.title} · ${d.artist}` : '')
        if (d.title) { note.classList.add('on'); clearTimeout(noteT); noteT = setTimeout(() => note.classList.remove('on'), 3600) }
      },
      update: c => {
        // line boil: the effects' wobble re-rolls a few times a second, like hand-drawn animation
        if (++frameN % 5 === 0) boil.setAttribute('seed', String(1 + (frameN / 5) % 7))
        const beat = Math.floor(c.bt), bar = Math.floor(c.bt / 4)
        if (`${beat}` !== lastKey) {
          lastKey = `${beat}`
          bulbs.forEach((b, i) => b.classList.toggle('on', bar % 2 ? (i + beat) % 3 === 0 : i % 4 === beat % 4))
          wins.forEach((w, i) => w.classList.toggle('on', ((i * 7 + beat * 3) % 11) < 6))
        }
        fx.style.setProperty('--tw', (0.4 + 0.6 * Math.exp(-c.phase * 3)).toFixed(3))
        // sound lines leave the headphones on each beat; the speaker thumps on the kick
        arcs.forEach(a => { const i = +a.dataset.i, k = Math.max(0, c.kick - i * 0.18); a.style.opacity = (c.playing ? k : 0).toFixed(3) })
        fx.style.setProperty('--push', `${(c.kick * 10).toFixed(1)}px`)
        thump.style.opacity = (c.playing ? c.kick : 0).toFixed(3)
        steam.setAttribute('transform', `translate(0 ${(-((c.now / 90) % 26)).toFixed(1)})`)
        steam.style.opacity = (0.9 - ((c.now / 90) % 26) / 30).toFixed(2)

        // the chat on his monitor
        const L = c.lines || []
        let ci = -1
        while (ci + 1 < L.length && L[ci + 1].t <= c.pos) ci++
        let ni = ci + 1
        while (ni < L.length && !L[ni].text) ni++
        const nx = L[ni], until = nx ? nx.t - c.pos : Infinity, theirs = ni % 2 === 0
        const isTyping = c.playing && nx && theirs && until > 0 && until < 2200
        typing.classList.toggle('on', !!isTyping); sub.textContent = isTyping ? 'typing…' : 'online'
        const typed = c.playing && nx && !theirs && until < 2600 ? nx.text.slice(0, Math.round(nx.text.length * Math.min(1, Math.max(0, 1 - (until - 350) / 2200)))) : ''
        txt.textContent = typed; field.classList.toggle('busy', !!typed)
        field.classList.toggle('long', !!typed && txt.offsetWidth > field.clientWidth - 60)
        if (ci !== lastLine) { if (ci >= 0 && ci % 2 === 1 && L[ci].text) sentAt = c.now; lastLine = ci }
        field.classList.toggle('sent', c.now - sentAt < 380)
      },
    }
  },
}

for (const [k, s] of Object.entries(SCENES)) s.frag = FRAG[k]

// compile a scene's shader once, then draw it every frame with the current music values
function Scenes(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false })
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const NAMES = ['uTime', 'uBT', 'uPhase', 'uBar', 'uKick', 'uEnergy', 'uLow', 'uHigh', 'uWarp', 'uProg', 'uTempo']
  const progs = {}
  function program(name) {
    if (progs[name]) return progs[name]
    const sh = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`${name}: ${gl.getShaderInfoLog(s)}`)
      return s
    }
    const p = gl.createProgram()
    gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nin vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }'))
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, GLSL + SCENES[name].frag))
    gl.linkProgram(p)
    const u = {}
    for (const k of [...NAMES, 'uRes', 'uC0', 'uC1', 'uC2', 'uC3']) u[k] = gl.getUniformLocation(p, k)
    return (progs[name] = { p, u, a: gl.getAttribLocation(p, 'a') })
  }
  return {
    draw(name, v) {
      const { p, u, a } = program(name)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.useProgram(p)
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
      gl.uniform2f(u.uRes, canvas.width, canvas.height)
      for (const k of NAMES) gl.uniform1f(u[k], v[k])
      v.colors.forEach((c, i) => gl.uniform3f(u[`uC${i}`], c[0], c[1], c[2]))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
  }
}
