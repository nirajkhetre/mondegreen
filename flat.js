// Looks drawn piece by piece on a flat canvas: Wave (a plucked string), Motion (a camera over type), Pen (one line of ink) and
// Subtitle (a pull of focus). There is never anything behind the words: every letter carries its own thin dark edge, so it reads
// on a white page and on a dark game alike. Letters are drawn once and kept, so a frame is only a few hundred copies.
const Flat = (() => {
  const { clamp, mix, out, soft, spring, chance, APART } = Stage
  const EDGE = '#141519', RTL = Matter.RTL, TAU = Math.PI * 2
  const css = (c, a = 1) => `rgb(${c.map(v => Math.round(clamp(v) * 255)).join(' ')} / ${a})`
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const long = (font, px, s, text) => { pen.font = font.replace('%s', `${px}px`); pen.fontStretch = s || 'normal'; return pen.measureText(text).width }

  /** Set a line in rows: every letter (or word) knows where it stands, which word it belongs to and when that is sung. */
  function setLine(K, L, timed, room) {
    const l = Matter.lay(L, K, timed, Math.min(K.room, room), K.tall || 140, K.rows, L.credit ? K.size * 0.74 : K.size), k = l.size / 100, rh = l.size * K.row, rtl = RTL.test(L.words[0].w), n0 = l.rows.length
    const o = { units: [], words: [], at_: [], size: l.size, rows: n0, wide: l.wide, high: rh * n0, rtl }; let n = 0
    l.rows.forEach((r, ri) => {
      let x = -r.wide * k / 2; if (rtl) x += r.wide * k; const y = (ri - (n0 - 1) / 2) * rh + l.size * 0.34; o.at_.push({ half: r.wide * k / 2, y })
      for (const w of r.words) {
        const wd = w.wd * k, px = l.size * w.k; if (rtl) x -= wd; const word = { t: w.t, d: w.d, i: o.words.length, x: x + wd / 2, wide: wd, row: ri }; o.words.push(word)
        const ls = K.split && APART.test(w.w) ? [...w.w.normalize('NFC')] : [w.w]; let from = 0
        for (let j = 0; j < ls.length; j++) { const to = j === ls.length - 1 ? wd : long(K.font, px, w.s, ls.slice(0, j + 1).join('')); o.units.push({ n: n++, w: word, text: ls[j], px, st: w.s, row: ri, j: ls.length > 1 ? j / (ls.length - 1) : 0.5, x: x + (from + to) / 2, y, wide: to - from }); from = to }
        x += rtl ? -(w.sp ? 27 : 2) * k : wd + (w.sp ? 27 : 2) * k
      }
    })
    for (const u of o.units) u.k = clamp(0.5 + (rtl ? -1 : 1) * u.x / o.wide)
    return o
  }
  /** Where it hangs: from the side of the screen it was put on (y points down). */
  function seat(o, p, W, H, pad) {
    const sw = o.wide / 2 + (pad?.[0] || 0), sh = o.high / 2 + (pad?.[1] || 0), low = p.next
    o.x = W / 2 + p.x * (W / 2 - 34 - sw); o.y = p.y > 0 ? 22 + sh : p.y < 0 ? H - 30 - low - sh : H / 2 - low / 2
    return { wide: sw * 2, high: sh * 2 + low, at: [o.x - W / 2, H / 2 - (o.y + low / 2)] }
  }

  // ---- Wave: a string the letters stand on. It's a real string (the wave equation), and they are thrown and caught by it ----
  const N = 120
  const wave = {
    font: '800 %s Anybody', size: 44, row: 1.45, wide: true, split: true, rows: 2, room: 780, pad: [34, 8],
    init: c => { c.strings = [0, 1].map(() => ({ y: new Float32Array(N), v: new Float32Array(N), half: 0, x: 0, base: 0, on: 0 })); c.colour = 0 },
    place(c, o) { for (const u of o.units) Object.assign(u, { h: 0, v: 0, r: 0, state: 0 }) },
    begin(c, o) {
      const go = clamp(o.room, 320, 760) * 0.62; o.go = go; if (c.gone.length) for (const s of c.strings) s.push = { at: c.now, big: o.big, amp: o.amp }
      c.speed = N / (go / 1000)
      for (const u of o.units) u.on = (o.big ? Math.abs(u.x) / (o.wide / 2 + 1) * 0.8 : u.x / o.wide + 0.5) * go + 40
      const was = c.gone.at(-1); if (was) for (const u of was.units) u.off = (o.big ? Math.abs(u.x) / (was.wide / 2 + 1) * 0.8 : u.x / was.wide + 0.5) * go
    },
    draw(c, f, dt) {
      const { g, cur, gone } = c, up = c.place.y > 0 ? 1 : -1 // near the top of the screen they drop instead of flying off it
      const kick = f.beat !== c.beat && f.kick > 0.3; c.beat = f.beat
      const word = cur?.words.findLast(w => f.p >= w.t), hit = word && word !== c.word && f.p - word.t < 200 ? word : null; c.word = word
      const held = word && f.p < word.t + word.d && word.d > 420 && f.p - word.t > 160 ? word : null
      c.strings.forEach((s, r) => {
        const wants = cur && r < cur.rows, row = wants ? cur.at_[r] : null
        const to = wants ? row.half + 30 : 0, glide = 1 - Math.exp(-dt * 9)
        if (!s.on && wants) { s.x = cur.x; s.base = cur.y + row.y + 13 }
        s.half += (to - s.half) * glide; s.on += ((wants ? 1 : 0) - s.on) * glide; if (wants) { s.x += (cur.x - s.x) * glide; s.base += (cur.y + row.y + 13 - s.base) * glide }
        const node = x => clamp((x - s.x) / s.half / 2 + 0.5) * (N - 1), knock = (at, much, wide = 4) => { for (let i = 1; i < N - 1; i++) s.v[i] += much * Math.exp(-(((i - at) / wide) ** 2)) }
        if (s.push) { const a = s.push.amp * (s.push.big ? 1500 : 950) * up; if (s.push.big) knock(N / 2, a, 5); else knock(4, a, 4); s.push = null }
        if (hit && hit.row === r) knock(node(cur.x + hit.x), 330 * c.punch * (0.6 + 0.6 * f.energy), 3 + hit.wide / 60)
        else if (kick && wants) knock(N * (0.3 + 0.4 * chance(f.beat)), 130 * c.punch * (0.5 + f.energy), 9)
        const n = Math.max(1, Math.ceil((c.speed || 300) * dt / 0.7)), h = dt / n, k = ((c.speed || 300)) ** 2, damp = Math.exp(-h * 4.2), { y, v } = s
        const at = held && held.row === r ? node(cur.x + held.x) : -1
        for (let j = 0; j < n; j++) {
          for (let i = 1; i < N - 1; i++) v[i] = (v[i] + (y[i - 1] - 2 * y[i] + y[i + 1]) * k * h - y[i] * 60 * h) * damp
          if (at > 0) { const a = Math.sin(f.now / 1000 * TAU * 6.5) * 2600 * h * c.punch * (0.4 + f.vocal); for (let i = Math.max(1, at - 6 | 0); i < Math.min(N - 1, at + 7); i++) v[i] += a * Math.exp(-(((i - at) / 3) ** 2)) } // a held note keeps it singing
          for (let i = 1; i < N - 1; i++) y[i] = clamp(y[i] + v[i] * h, -46, 46)
        }
      })
      const at = (s, x) => { const i = clamp((x - s.x) / s.half / 2 + 0.5) * (N - 1.001), a = Math.floor(i); return [mix(s.y[a], s.y[a + 1], i - a), mix(s.v[a], s.v[a + 1], i - a), (s.y[Math.min(N - 1, a + 2)] - s.y[Math.max(0, a - 1)]) / (s.half * 2 / N * 3)] }
      for (const o of [...gone, ...(cur ? [cur] : [])]) for (const u of o.units) {
        const s = c.strings[u.row], t = f.now - o.at; if (!s) continue
        if (o.off != null && u.state < 2 && f.now - o.off > u.off) { u.state = 2; const a = o.next?.amp || 1, side = chance(u.n + o.i * 9) - 0.5; u.fly = f.now; u.v = up * (o.next?.big ? 560 : 430) * (0.8 + 0.5 * chance(u.n * 3)) * (0.6 + 0.4 * a); u.vx = side * 130 + (o.next?.big ? u.x * 0.7 : 70); u.vr = side * 9; u.dx = 0 }
        if (u.state === 2) { u.v += 1250 * dt; u.h += u.v * dt; u.dx += u.vx * dt; u.r += u.vr * dt; const k = clamp((f.now - u.fly) / 520); u.o = 1 - k * k; u.s = 1 - 0.25 * k; continue }
        if (t < u.on) { u.o = 0; continue }
        const [y, v, slope] = at(s, o.x + u.x)
        if (!u.state) { u.state = 1; u.h = y; u.v = -150 * o.amp; u.born = f.now }
        u.v += 1700 * dt; u.h += u.v * dt; if (u.h >= y) { u.h = y; u.v = Math.min(u.v, v) }
        u.r += (Math.atan(slope) * (u.h > y - 2 ? 1 : 0.3) - u.r) * (1 - Math.exp(-dt * 22)); u.dx = 0
        u.s = spring(f.now - u.born, 2.6, 0.5); u.o = clamp((f.now - u.born) / 90)
      }
      // the string, then all the edges, then the letters
      c.strings.forEach(s => {
        if (s.on < 0.02 || s.half < 8) return
        const line = new Path2D(); for (let i = 0; i < N; i++) { const x = s.x + (i / (N - 1) * 2 - 1) * s.half, y = s.base + s.y[i]; i ? line.lineTo(x, y) : line.moveTo(x, y) }
        g.setTransform(c.q, 0, 0, c.q, 0, 0); g.globalAlpha = s.on; g.lineCap = g.lineJoin = 'round'
        g.strokeStyle = css([0.075, 0.08, 0.095], 0.9); g.lineWidth = 9; g.stroke(line); g.strokeStyle = css(c.glow); g.lineWidth = 4 + 1.6 * f.kick * c.punch; g.stroke(line)
        for (const e of [-1, 1]) { g.beginPath(); g.arc(s.x + e * s.half, s.base, 6.5, 0, TAU); g.fillStyle = EDGE; g.fill(); g.beginPath(); g.arc(s.x + e * s.half, s.base, 4, 0, TAU); g.fillStyle = '#f6f5f1'; g.fill() }
      })
      for (const pass of [0, 1]) for (const o of [...gone, ...(cur ? [cur] : [])]) for (const u of o.units) if (u.o > 0.01) c.letter(o, u, pass, f, o.x + u.x + (u.dx || 0), c.strings[u.row].base - 13 + u.h, u.r, u.s, u.s, u.o)
    },
  }

  // ---- Subtitle: the old line goes out of focus and the new one comes into it ----
  const silk = {
    font: '600 %s "Segoe UI Variable Display"', size: 33, row: 1.26, rows: 2, room: 720, pad: [10, 6], soft: true, edge: 2.4, wait: '#b4b6bb',
    draw(c, f) {
      for (const pass of [0, 1]) for (const o of [...c.gone, ...(c.cur ? [c.cur] : [])]) for (const u of o.units) {
        const t = f.now - o.at, late = o.off == null ? u.k * Math.min(240, o.room * 0.45) : 0
        const i = out((t - 90 - late) / (o.big ? 900 : 620)), e = o.off == null ? 0 : soft((f.now - o.off - u.k * 90) / 330), blur = Math.max(1 - i, e), a = (1 - (1 - i) ** 2) * (1 - e) ** 1.3; if (a < 0.01) continue
        const z = 1 + (1 - i) * (o.big ? 0.16 : 0.05) + e * 0.05, y = (1 - i) * (o.big ? 0 : 7) - e * 7, hop = o.off == null ? c.hop(u.w, f) : 0
        c.letter(o, u, pass, f, o.x + u.x * z, o.y + u.y + y - hop * 1.5, 0, z, z, a, blur)
      }
    },
  }

  // ---- Motion: every line is its own small poster on one endless wall, and the camera flies from each to the next ----
  const SERIF = '420 %s Fraunces', HEAVY = '880 %s Anybody'
  const motion = {
    font: HEAVY, size: 60, rows: 3, room: 700, pad: [8, 8], own: true, edge: 3.2,
    init: c => { c.cam = { x: 0, y: 0, a: 0, z: 1 }; c.from = null; c.dir = 0 },
    lay(c, o, L) {
      const latin = APART.test(L.text) && !/[^\p{sc=Latin}\p{sc=Zyyy}\p{sc=Zinh}]/u.test(L.text), small = latin ? `italic ${SERIF}` : HEAVY.replace('880', '600')
      const W = L.words.map((w, i) => ({ i, w: w.w, t: w.t, d: Math.max(140, w.d), sp: w.sp !== false, n: [...w.w].length }))
      const score = w => Math.min(w.d, 1400) * (w.n > 2 ? 1 : 0.35) + w.n * 40, key = L.credit ? -1 : W.reduce((a, w) => score(w) > score(W[a]) ? w.i : a, 0)
      const wide = (w, font, px) => long(font, px, 'normal', w.w), H = c.H, room = Math.min(motion.room, c.W - 90), rtl = RTL.test(L.words[0].w), units = []
      /** Set some words in rows inside a box: as large as they fit. Returns how wide it came out. */
      const block = (ws, font, rows, high, most) => {
        const w100 = ws.map(w => wide(w, font, 100)), all = w100.reduce((a, b) => a + b + 24, -24), n = Math.min(rows, ws.length), cut = [[]]; let at = 0
        ws.forEach((w, j) => { if (cut.at(-1).length && at + w100[j] / 2 > all / n * cut.length && cut.length < n) cut.push([]); cut.at(-1).push(j); at += w100[j] + 24 })
        const rowW = cut.map(r => r.reduce((a, j) => a + w100[j] + 24, -24)), px = Math.min(high / cut.length / 1.06, most / Math.max(...rowW) * 100, 44)
        return { ws, cut, rowW, px, font, w100, wide: Math.max(...rowW) * px / 100, high: cut.length * px * 1.06 }
      }
      const put = (b, x, y, side) => b.cut.forEach((r, i) => { // side: -1 rows end at the right edge, 1 they start at the left, 0 centred
        const rw = b.rowW[i] * b.px / 100; let at = x + (side < 0 ? b.wide - rw : side > 0 ? 0 : (b.wide - rw) / 2)
        for (const j of rtl ? [...r].reverse() : r) { const w = b.w100[j] * b.px / 100; units.push({ w: b.ws[j], text: b.ws[j].w, font: b.font, px: b.px, x: at + w / 2, y: y + (i + 0.78) * b.px * 1.06, wide: w }); at += w + 0.24 * b.px }
      })
      const before = W.slice(0, Math.max(0, key)), after = key < 0 ? [] : W.slice(key + 1), K = W[key]
      const plan = !K || W.length < 2 ? 'one' : ['side', 'stack', 'side', 'steps'][(o.i + (o.part || 0)) % 4]
      const big = (px, x, y, font = HEAVY) => { // the word that carries the line: letter by letter, large
        const ls = APART.test(K.w) ? [...K.w.normalize('NFC')] : [K.w]; let at = x
        ls.forEach((ch, j) => { const w = long(font, px, 'normal', ls.slice(0, j + 1).join('')) - long(font, px, 'normal', ls.slice(0, j).join('')); units.push({ w: K, text: ch, font, px, x: at + w / 2, y, wide: w, key: true, j: ls.length > 1 ? j / (ls.length - 1) : 0 }); at += w })
      }
      const kw = K ? wide(K, HEAVY, 100) : 0
      if (plan === 'one') { const b = block(W, HEAVY, 2, 104, room); put(b, -b.wide / 2, -b.high / 2, 0) }
      else if (plan === 'side') { // small words | the big one | small words
        let px = Math.min(104, room * 0.62 / kw * 100); const cap = px * 0.74, free = room - kw * px / 100, share = before.length / Math.max(1, before.length + after.length)
        const a = before.length && block(before, small, 3, cap * 1.12, Math.max(90, free * mix(0.35, 0.65, share) - 14)), b = after.length && block(after, small, 3, cap * 1.12, Math.max(90, free * mix(0.65, 0.35, share) - 14))
        const [l, r] = rtl ? [b, a] : [a, b], all = (l ? l.wide + 14 : 0) + kw * px / 100 + (r ? r.wide + 14 : 0); let x = -all / 2
        if (l) { put(l, x, -l.high / 2 - 2, -1); x += l.wide + 14 } big(px, x, cap / 2); x += kw * px / 100 + 14; if (r) put(r, x, -r.high / 2 - 2, 1)
      } else { // stacked: what leads up to it, the big word, what follows; or the same as steps
        const px = Math.min(92, 520 / kw * 100), w = kw * px / 100, a = before.length && block(before, small, 1, 34, Math.max(w, 300)), b = after.length && block(after, small, 1, 34, Math.max(w, 300)), step = plan === 'steps' ? 0.5 : 0
        const high = (a ? a.high + 4 : 0) + px * 0.74 + (b ? b.high + 8 : 0); let y = -high / 2
        if (a) { put(a, step ? -w / 2 - a.wide * 0.28 : -a.wide / 2, y, 1); y += a.high + 4 } y += px * 0.74; big(px, -w / 2, y); y += 8; if (b) put(b, step ? w / 2 - b.wide * 0.72 : -b.wide / 2, y - 3, 1)
      }
      const x0 = Math.min(...units.map(u => u.x - u.wide / 2)), x1 = Math.max(...units.map(u => u.x + u.wide / 2)), y0 = Math.min(...units.map(u => u.y - u.px * 0.78)), y1 = Math.max(...units.map(u => u.y + u.px * 0.2))
      units.forEach((u, n) => { u.n = n; u.x -= (x0 + x1) / 2; u.y -= (y0 + y1) / 2 })
      for (const w of W) { const mine = units.filter(u => u.w === w); w.x = mine.reduce((a, u) => a + u.x, 0) / mine.length; w.wide = mine.reduce((a, u) => a + u.wide, 0) }
      return { units, words: W, wide: x1 - x0, high: y1 - y0, rows: 1 }
    },
    begin(c, o) { // where on the wall this one hangs, and how the camera gets there
      const was = c.gone.at(-1), last = was?.hang || { x: 0, y: 0, a: 0 }, d = c.dir++ % 4, dx = ((was?.wide || 300) + o.wide) / 2 + 120, dy = ((was?.high || 100) + o.high) / 2 + 90
      const s = Math.cos(last.a), k = Math.sin(last.a), go = o.big ? [dx * 0.75, dy * 1.1] : d === 0 ? [dx, 0] : d === 1 ? [0, dy] : d === 2 ? [dx, -dy * 0.3] : [0, -dy]
      o.hang = was ? { x: last.x + go[0] * s - go[1] * k, y: last.y + go[0] * k + go[1] * s, a: last.a + (o.big ? (c.dir % 2 ? 1 : -1) * Math.PI / 2 : 0) } : last
      c.from = { ...c.cam, sx: c.sx ?? o.x, sy: c.sy ?? o.y }; c.flew = c.now; c.time = clamp(o.room * 1.15, 420, o.big ? 1000 : 820)
    },
    draw(c, f) {
      const { cur, gone, cam } = c; if (cur) {
        const t = (f.now - c.flew) / c.time, k = t >= 1 ? 1 : t < 0.42 ? 0.5 * (t / 0.42) ** 3 : 1 - 0.5 * ((1 - t) / 0.58) ** 3.4 // it leaves gently, whips across, and settles
        const h = cur.hang, w = cur.words.findLast(x => f.p >= x.t) || cur.words[0], into = clamp((f.p - cur.words[0].t) / Math.max(1, cur.words.at(-1).t + cur.words.at(-1).d - cur.words[0].t))
        c.look = c.look || 0; c.look += ((w ? w.x * 0.05 : 0) - c.look) * 0.04
        Object.assign(cam, { x: mix(c.from.x, h.x, k), y: mix(c.from.y, h.y, k), a: mix(c.from.a, h.a, k), z: (1 - 0.34 * Math.sin(Math.PI * clamp(k)) * (cur.big ? 1.3 : 0.8)) * (1 + 0.035 * into + 0.02 * f.kick * c.punch) }); c.sx = mix(c.from.sx, cur.x, k); c.sy = mix(c.from.sy, cur.y, k)
      }
      const s = Math.cos(cam.a), n = Math.sin(cam.a)
      for (const pass of [0, 1]) for (const o of [...gone, ...(cur ? [cur] : [])]) {
        const h = o.hang, away = o.off == null ? 1 : 1 - soft((f.now - o.off - c.time * 0.22) / (c.time * 0.45)); if (away <= 0.01) continue
        for (const u of o.units) {
          const since = f.p - u.w.t, ha = Math.cos(h.a), hn = Math.sin(h.a), show = (x, y, a, z, op, only) => { const wx = h.x + x * ha - y * hn - cam.x, wy = h.y + x * hn + y * ha - cam.y; c.letter(o, u, pass, f, c.sx + (wx * s + wy * n) * cam.z, c.sy + (-wx * n + wy * s) * cam.z, a + h.a - cam.a, z * cam.z, z * cam.z, op * away, 0, only) }
          if (o.off == null) { const g = clamp((since + 170) / 90), come = soft((f.now - c.flew) / c.time * 1.6 - 0.5); if (g < 1) show(u.x, u.y, 0, 1, (1 - g) * come, 'hollow') } // what's coming is already on the wall, hollow
          if (since < -110 && o.off == null) { u.seen = false; continue } if (o.off != null && !u.seen) continue; u.seen = true
          let x = u.x, y = u.y, a = 0, z = 1, op = 1
          if (u.key) { const k = spring(since + 90 - u.j * Math.min(260, u.w.d * 0.5), 2.3, 0.42); z = mix(0.2, 1, k); y += (1 - k) * u.px * 0.5; a = (1 - k) * (u.n % 2 ? 0.5 : -0.5); op = clamp(k * 2); z *= 1 + 0.05 * c.hop(u.w, f) }
          else { const k = out((since + 110) / 380), way = (u.w.i + o.i) % 3; op = clamp((since + 110) / 120); if (way === 0) y += (1 - k) * u.px * 0.9; else if (way === 1) x -= (1 - k) * 46; else { a = (1 - k) * -0.7; y -= (1 - k) * u.px * 0.4 } }
          show(x, y, a, z, op)
        }
      }
    },
  }

  // ---- Pen: letters as one stroke. A font's letter is thinned to its middle line, the line is followed the way a hand would,
  // smoothed, and drawn as a round tube of ink ----
  const traced = new Map()
  function trace(word, font) {
    const key = font + word, had = traced.get(key); if (had) return had
    if (traced.size > 500) traced.clear()
    const em = 88, wide = long(font, em, 'normal', word), m = pen.measureText(word), l = Math.ceil(Math.max(0, m.actualBoundingBoxLeft)) + 4, w = l + Math.ceil(Math.max(wide, m.actualBoundingBoxRight)) + 5, base = Math.ceil(m.actualBoundingBoxAscent) + 5, h = base + Math.ceil(m.actualBoundingBoxDescent) + 5
    const cv = pen.canvas; if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h) }
    pen.font = font.replace('%s', `${em}px`); pen.fontStretch = 'normal'; pen.fillStyle = '#000'; pen.fillRect(0, 0, w, h); pen.fillStyle = '#fff'; pen.textBaseline = 'alphabetic'; pen.fillText(word, l, base)
    const px = pen.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h); let live = []
    for (let i = 0; i < w * h; i++) if (px[i * 4] > 110) { a[i] = 1; live.push(i) }
    const R = [-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1] // round a point, from the top
    for (let more = true; more;) { // thin it from both sides until one line is left (Zhang & Suen)
      more = false
      for (const half of [0, 1]) {
        const off = []
        for (const i of live) {
          let n = 0, turns = 0; for (let k = 0; k < 8; k++) { const x = a[i + R[k]]; n += x; if (!x && a[i + R[(k + 1) % 8]]) turns++ }
          if (n < 2 || n > 6 || turns !== 1) continue
          const [t, , r, , b, , e] = R.map(o => a[i + o]); if (half ? t * r * e || t * b * e : t * r * b || r * b * e) continue
          off.push(i)
        }
        for (const i of off) a[i] = 0; if (off.length) { more = true; live = live.filter(i => a[i]) }
      }
    }
    const left = new Set(live), near = i => R.map(o => i + o).filter(j => left.has(j)), strokes = []
    let at = null
    while (left.size) { // start where a hand would: at a loose end, as far to the left and as near as can be
      let best = -1, bs = 1e9; for (const i of left) { const x = i % w, y = i / w | 0, ends = near(i).length, s = x * (at ? 0.6 : 1) + (at ? 0.5 * Math.hypot(x - at[0], y - at[1]) : y * 0.1) + (ends <= 1 ? 0 : 30); if (s < bs) { bs = s; best = i } }
      const pts = []; let i = best, dx = 1, dy = 0
      const joint = R.map(o => i + o).find(j => a[j] && !left.has(j)); if (joint) pts.push([joint % w, joint / w | 0])
      while (i >= 0) {
        left.delete(i); const x = i % w, y = i / w | 0; pts.push([x, y]); const b = pts[Math.max(0, pts.length - 7)]; if (pts.length > 2) { const q = Math.hypot(x - b[0], y - b[1]) || 1; dx = (x - b[0]) / q; dy = (y - b[1]) / q }
        let go = -1, bd = -0.35; for (const j of near(i)) { const ex = j % w - x, ey = (j / w | 0) - y, d = (ex * dx + ey * dy) / Math.hypot(ex, ey) + (ex && ey ? 0 : 0.08); if (d > bd || pts.length < 3 && go < 0) { bd = d; go = j } }
        if (go >= 0) for (const j of near(i)) if (j !== go && near(j).length <= 1 && R.some(o => j + o === go)) left.delete(j) // the odd corner a thinned line leaves
        if (go < 0) { const end = R.map(o => i + o).find(j => a[j] && !left.has(j) && !pts.slice(-4).some(p => p[0] === j % w && p[1] === (j / w | 0))); if (end) pts.push([end % w, end / w | 0]) }
        i = go
      }
      at = pts.at(-1); if (pts.length < 7 && strokes.length && joint) continue // a hair, not a stroke
      let p = pts; for (let r = 0; r < 14; r++) p = p.map((v, k) => k && k < p.length - 1 ? [(p[k - 1][0] + 2 * v[0] + p[k + 1][0]) / 4, (p[k - 1][1] + 2 * v[1] + p[k + 1][1]) / 4] : v)
      const s = [p[0]]; for (const v of p) if (Math.hypot(v[0] - s.at(-1)[0], v[1] - s.at(-1)[1]) > 2.4) s.push(v); s.push(p.at(-1))
      strokes.push(s.map(v => [(v[0] - l) / em, (v[1] - base) / em]))
    }
    let len = 0; for (const s of strokes) { s.from = len; for (let k = 1; k < s.length; k++) len += Math.hypot(s[k][0] - s[k - 1][0], s[k][1] - s[k - 1][1]); s.to = len += 0.02 }
    const r = { strokes, len }; traced.set(key, r); return r
  }
  /** The part of a word's line between a and b (0..1), added to a path. */
  function part(path, T, a, b, x, y, px) {
    const A = a * T.len, B = b * T.len
    for (const s of T.strokes) {
      if (s.to <= A || s.from >= B) continue
      let at = s.from, down = false
      for (let k = 1; k < s.length; k++) {
        const p = s[k - 1], q = s[k], d = Math.hypot(q[0] - p[0], q[1] - p[1]), e = at + d; if (e > A && at < B) {
          const i = d ? clamp((A - at) / d) : 0, j = d ? clamp((B - at) / d) : 1
          if (!down) { path.moveTo(x + mix(p[0], q[0], i) * px, y + mix(p[1], q[1], i) * px); down = true } path.lineTo(x + mix(p[0], q[0], j) * px, y + mix(p[1], q[1], j) * px)
        } at = e
      }
      if (s.length <= 3 && down) path.lineTo(x + s[1][0] * px + 0.1, y + s[1][1] * px)
    }
  }
  const HAND = '400 %s "Segoe Script", "Segoe UI", "Nirmala UI", "Yu Gothic UI", "Malgun Gothic", "Microsoft YaHei UI"'
  const ink = {
    font: HAND, size: 50, row: 1.35, rows: 2, room: 760, pad: [16, 12], thin: 0.105,
    place(c, o) { for (const u of o.units) { u.T = trace(u.text, HAND); u.x0 = u.x - u.wide / 2 } },
    ahead(L) { for (const w of L.words) if (!traced.has(HAND + w.w)) { trace(w.w, HAND); return true } }, // one word a frame, long before it's needed
    draw(c, f) {
      const { g } = c, all = [...c.gone, ...(c.cur ? [c.cur] : [])]; g.setTransform(c.q, 0, 0, c.q, 0, 0); g.lineCap = g.lineJoin = 'round'
      for (const o of all) {
        const edge = new Path2D(), body = new Path2D(), guide = new Path2D(), px = o.size, t = f.now - o.at; let tip = null
        for (const u of o.units) {
          const w = u.w, quick = Math.min(w.d * 0.96, 90 + u.T.len * 130), to = clamp((f.p - w.t + 40) / Math.max(120, quick)), k = 1 - (1 - to) * (1 - to * 0.35)
          const from = o.off == null ? 0 : soft((f.now - o.off - u.k * Math.min(300, (o.next?.room || 400) * 0.5)) / 340), pull = o.off == null ? 0 : (f.now - o.off) / 1000
          const y = o.y + u.y - 26 * pull * pull * (o.next?.big ? 3 : 1), x = o.x + u.x0
          if (o.off == null) { u.done = k; const g0 = clamp((t - u.k * o.room * 0.6) / 300); if (k < 1 && g0 > 0) part(guide, u.T, k, Math.max(k, g0), x, y, u.px) }
          if (u.done > from) { part(body, u.T, from, u.done, x, y, u.px); if (o.off == null && k > 0 && k < 1) tip = u }
        }
        const lw = px * ink.thin, w = o.wide / 2 + 20, fill = g.createLinearGradient(o.x - w, 0, o.x + w, 0), turn = (f.now / 9000) % 1; for (let i = 0; i <= 6; i++) fill.addColorStop(i / 6, css(c.ramp((i / 6 + turn + (o.part || 0) * 0.33) % 1)))
        g.globalAlpha = 1
        g.strokeStyle = 'rgb(20 21 25 / .55)'; g.lineWidth = 4.4; g.stroke(guide); g.strokeStyle = 'rgb(244 243 240 / .92)'; g.lineWidth = 1.7; g.stroke(guide)
        g.strokeStyle = 'rgb(18 19 23 / .9)'; g.lineWidth = lw + 4; g.stroke(body); g.strokeStyle = fill; g.lineWidth = lw; g.stroke(body)
        g.save(); g.translate(-lw * 0.12, -lw * 0.2); g.strokeStyle = 'rgb(255 255 255 / .62)'; g.lineWidth = lw * 0.24; g.stroke(body); g.restore() // the light along the top of the ink
      }
    },
  }

  const LOOKS = { wave, silk, motion, pen: ink }

  function make(canvas, kind) {
    const K = LOOKS[kind], g = canvas.getContext('2d'); if (!g) return null
    let lines = null, timed = true, sprites = new Map(), pal = null, tones = null, soonAt = null
    const c = {
      g, K, W: 0, H: 0, q: 1, now: 0, cur: null, gone: [], place: { x: 0, y: 0, next: 0 }, punch: 0.7, glow: [1, 0.65, 0.56], ramps: null,
      /** The song's colours one after the other and round again, all light enough to read on black. */
      ramp(k) { const r = c.ramps || [c.glow], i = k * r.length, a = r[Math.floor(i) % r.length], b = r[(Math.floor(i) + 1) % r.length]; return a.map((v, j) => mix(v, b[j], soft(i % 1))) },
      /** How far up a word is while it's sung (0..1). */
      hop(w, f) { const s = f.p - w.t; return s <= 0 || s > w.d + 260 ? 0 : s < w.d ? out(s / 130) * (1 - 0.35 * soft(s / 420)) : 0.65 * (1 - soft((s - w.d) / 260)) },
      /** One letter: pass 0 draws its dark edge, pass 1 the letter. Colour goes from waiting to sung as the voice gets to it. */
      letter(o, u, pass, f, x, y, a, sx, sy, op, blur = 0, only) {
        const font = u.font || K.font, px = u.px || o.size
        const one = (color, k) => {
          if (k < 0.01) return
          const draw = (b, k) => { const s = sprite(u.text, font, px, u.st, color, b); if (k < 0.01) return; g.globalAlpha = k; const q = c.q, co = Math.cos(a), si = Math.sin(a); g.setTransform(q * co * sx, q * si * sx, -q * si * sy, q * co * sy, x * q, y * q); g.drawImage(s.c, -s.x - u.wide / 2, -s.y, s.w, s.h) }
          if (K.soft && blur > 0.02) { const b = blur * 2, i = Math.min(1, Math.floor(b)), r = clamp(b - i); draw(i, k * (1 - r) ** 0.7); draw(i + 1, k * r ** 0.7) } else draw(0, k)
        }
        if (only) return pass || one(only, op)
        if (!pass) return one('edge', op)
        const s = f.p - u.w.t, sung = clamp((u.key || kind === 'motion' ? 1 : s / Math.min(220, u.w.d))), on = sung * (s < u.w.d + 60 ? 1 : 1 - soft((s - u.w.d - 60) / 320))
        if (sung < 1) one('ahead', op); one('sung', op * sung * (on < 1 ? 1 : 0.999)); one(u.key ? 'glow' : 'on', op * (u.key ? 1 : kind === 'silk' || kind === 'motion' ? 0 : on))
      },
    }
    function sprite(text, font, px, s, color, blur) {
      const k = `${text}|${font}|${px.toFixed(1)}|${s || ''}|${color}|${blur}`; let x = sprites.get(k); if (x) return x
      if (sprites.size > 1500) sprites.clear()
      const q = c.q * (kind === 'motion' ? 1.25 : 1.1), hollow = color === 'hollow', edge = color === 'edge' || hollow ? (K.edge || 3.4) : 0, soft = [0, 3.5, 8][blur] * px / 33, pad = Math.ceil(px * 0.34 + edge * 2 + soft * 2.4), w = Math.ceil(long(font, px, s, text) + pad * 2), h = Math.ceil(px * 1.5 + pad * 2), cv = document.createElement('canvas'); cv.width = Math.ceil(w * q); cv.height = Math.ceil(h * q)
      const p = cv.getContext('2d'); p.scale(q, q); p.font = font.replace('%s', `${px}px`); p.fontStretch = s || 'normal'; p.textBaseline = 'alphabetic'; if (soft) p.filter = `blur(${soft * q}px)`
      const y = pad + px * 1.08
      if (edge) { p.lineJoin = 'round'; p.lineWidth = edge * 2; p.strokeStyle = p.fillStyle = 'rgb(19 20 24 / .9)'; if (!soft) { p.shadowColor = 'rgb(0 0 0 / .32)'; p.shadowBlur = 5 * q; p.shadowOffsetY = 1.6 * q } p.strokeText(text, pad, y); p.shadowColor = 'transparent'; p.fillStyle = 'rgb(19 20 24)'; p.fillText(text, pad, y); if (hollow) { p.lineWidth = 2.6; p.strokeStyle = 'rgb(244 243 240 / .9)'; p.strokeText(text, pad, y); p.fillText(text, pad, y); p.globalCompositeOperation = 'destination-out'; p.fillStyle = 'rgb(0 0 0 / .45)'; p.fillText(text, pad, y) } }
      else { p.fillStyle = color === 'ahead' ? K.wait || '#a9acb3' : color === 'sung' ? '#fbfaf6' : css(c.glow); p.fillText(text, pad, y) }
      sprites.set(k, x = { c: cv, x: pad, y, w: cv.width / q, h: cv.height / q }); return x
    }
    /** A line of the song as pieces that know where they stand and when they're sung. */
    function compose(L, info) {
      const o = { ...info, L, off: null, at: c.now, units: [], words: [], size: K.size }
      if (L.dots || L.blank) { o.dots = !!L.dots; o.wide = 70; o.high = 26; o.rows = 0; return settle(o) }
      Object.assign(o, K.lay ? K.lay(c, o, L) : setLine(K, L, timed, c.W - 110)); K.place?.(c, o); return settle(o)
    }
    const settle = o => { Object.assign(api, seat(o, c.place, c.W, c.H, K.pad)); return o }
    function dots(o, f) { // nobody sings: three beads that fill until the voice is back
      const t = f.now - o.at, L = o.L, v = clamp((f.p - L.t) / L.d) * 3
      for (let j = 0; j < 3; j++) {
        const k = o.off == null ? spring(t - 160 - j * 90, 2.4, 0.5) : 1 - out((f.now - o.off - j * 40) / 240); if (k <= 0.01) continue
        const x = o.x + (j - 1) * 24, y = o.y - 7 * (f.beat % 3 === j ? f.kick * c.punch : 0), r = 6.2 * k
        g.setTransform(c.q, 0, 0, c.q, 0, 0); g.globalAlpha = 1; g.beginPath(); g.arc(x, y, r + 2.6 * k, 0, TAU); g.fillStyle = 'rgb(19 20 24 / .9)'; g.fill(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = '#9a9da4'; g.fill()
        const q = clamp(v - j); if (q > 0) { g.beginPath(); g.arc(x, y, r * out(q), 0, TAU); g.fillStyle = css(c.glow); g.fill() }
      }
    }
    const api = {
      canvas, kind, paper: false, scale: 1, wide: 0, high: 0, at: [0, 0], get up() { return true },
      lyrics(l, o = {}) { lines = l; timed = o.timed !== false; soonAt = null },
      show(L, now, soon, info = {}) {
        if (!resize()) return false
        c.now = now; api.soon = soon; if (c.cur?.L === L) return true
        const was = c.cur; c.cur = null; if (was) { was.off = now; c.gone.push(was); while (c.gone.length > 2) c.gone.shift() }
        const o = compose(L, info); if (was) was.next = o; c.cur = o; if (!o.rows) o.units = []; else K.begin?.(c, o)
        return true
      },
      anchor(x, y, next) { Object.assign(c.place, { x, y, next: next && kind !== 'motion' ? 22 : 0 }) },
      paint(t, p) {
        tones = t; pal = p; c.glow = hex(t.glow); sprites.clear()
        const light = v => hex(Stage.tones('#' + v.map(x => Math.round(clamp(x) * 255).toString(16).padStart(2, '0')).join('')).glow) // the cover's own hues, each light enough to read on black
        const all = p ? p.slice(1).map(light) : [], own = all.filter(v => Math.max(...v) - Math.min(...v) > 0.12); c.ramps = own.length ? [c.glow, ...own] : [c.glow, c.glow.map(v => mix(v, 1, 0.5))]
      },
      art() {}, wind() {}, settle() {}, fit() {},
      frame(f) {
        if (!resize()) return
        c.now = f.now; c.punch = f.punch; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, canvas.width, canvas.height)
        c.gone = c.gone.filter(o => f.now - o.off < 1300)
        const cur = c.cur, sings = cur && cur.rows ? cur : null, all = [...c.gone, ...(cur ? [cur] : [])]
        for (const o of all) if (o.dots) dots(o, f)
        const gone = c.gone; c.gone = gone.filter(o => o.rows); c.cur = sings; K.draw(c, f, Math.min(1 / 24, f.dt)); c.gone = gone; c.cur = cur
        if (api.soon && api.soon !== soonAt && f.now - (cur?.at || 0) > 500) { if (!K.ahead?.(api.soon)) soonAt = api.soon }
      },
      drop() { canvas.remove(); sprites.clear() },
    }
    function resize() {
      const W = canvas.clientWidth, H = canvas.clientHeight, q = devicePixelRatio; if (!W || !H) return false
      if (canvas.width !== Math.round(W * q) || canvas.height !== Math.round(H * q)) { canvas.width = Math.round(W * q); canvas.height = Math.round(H * q); Object.assign(c, { W, H, q }); sprites.clear(); const L = c.cur?.L; if (L) { const i = { ...c.cur }; c.gone = []; c.cur = null; const o = compose(L, { i: i.i, part: i.part, big: i.big, room: i.room, amp: i.amp }); c.cur = o; if (o.rows) K.begin?.(c, o) } }
      return true
    }
    K.init?.(c)
    return api
  }
  return Object.assign(make, { of: style => LOOKS[style] ? style : null, trace, setLine, seat, css, hex })
})()
