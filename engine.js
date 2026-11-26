// The lyric stage: one set of elements, seventeen looks (styles.css). The overlay drives it with the live song and
// beat; the settings window drives small copies with a demo song so every look previews live.
// Per frame it only flips classes on words as they're sung and sets a few CSS variables (--kick, --phase,
// --energy, --p); the looks do their motion in CSS from those, so frames stay cheap.
(() => {
  const SINGER = `<svg class="singer" viewBox="-62 -76 124 134">
    <defs>
      <radialGradient id="mg-skin" cx=".36" cy=".28" r=".8"><stop offset="0" stop-color="#fffefa"/><stop offset=".5" stop-color="#efe9dd"/><stop offset="1" stop-color="#b6ad9c"/></radialGradient>
      <radialGradient id="mg-glow"><stop class="aura-stop" offset="0" stop-opacity=".55"/><stop class="aura-stop" offset="1" stop-opacity="0"/></radialGradient>
      <radialGradient id="mg-shine" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></radialGradient>
    </defs>
    <circle class="aura" r="78" cy="4" fill="url(#mg-glow)"/>
    <circle class="ring" r="50" cy="4" opacity="0"/>
    <g class="bod">
      <path class="ink" transform="translate(5 5)" d="M0-48C30-48 48-26 48 6 48 36 30 52 0 52-30 52-48 36-48 6-48-26-30-48 0-48Z"/>
      <path fill="url(#mg-skin)" class="outline" d="M0-48C30-48 48-26 48 6 48 36 30 52 0 52-30 52-48 36-48 6-48-26-30-48 0-48Z"/>
      <ellipse cx="-17" cy="-29" rx="12" ry="6.5" fill="#fff" opacity=".75" transform="rotate(-28 -17 -29)"/>
      <g class="face">
        <ellipse class="cheek" cx="-26" cy="15" rx="8" ry="4.5"/><ellipse class="cheek" cx="26" cy="15" rx="8" ry="4.5"/>
        <g class="eyes">
          <g class="pills ink"><rect x="-19" y="-16" width="11" height="22" rx="5.5"/><rect x="8" y="-16" width="11" height="22" rx="5.5"/>
            <circle cx="-14.5" cy="-10.5" r="2.6" fill="#fff"/><circle cx="12.5" cy="-10.5" r="2.6" fill="#fff"/></g>
          <g class="arcs" opacity="0"><path d="M-21-2Q-13.5-15-6-2"/><path d="M6-2Q13.5-15 21-2"/></g>
        </g>
        <ellipse class="mouth ink" cx="0" cy="21" rx="6" ry="2"/>
      </g>
      <path class="band-ink" d="M-47 0C-52-78 52-78 47 0"/><path class="band" d="M-47 0C-52-78 52-78 47 0"/>
      <rect class="acc" x="-59" y="-17" width="19" height="35" rx="9.5"/><rect class="acc" x="40" y="-17" width="19" height="35" rx="9.5"/>
      <rect x="-59" y="-17" width="19" height="35" rx="9.5" fill="url(#mg-shine)"/><rect x="40" y="-17" width="19" height="35" rx="9.5" fill="url(#mg-shine)"/>
    </g>
  </svg>`

  const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
  const LEAD = 250 // a line shows this many ms before it's sung, so your eyes are there first
  const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
  const backOut = t => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2
  const FLICK = [0.15, 1, 0.3, 1, 0.55, 1] // neon tubes catching, 90 ms a step
  const spring = (k, d) => ({ x: 0, v: 0, step(t = 0) { this.v = (this.v + (t - this.x) * k) * d; this.x += this.v } })
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e }

  function Stage(root) {
    const mg = mk('div', 'mg')
    mg.innerHTML = SINGER + `<div class="words"><img class="art" alt=""><div class="tag hide"></div><div class="prev"></div>
      <div class="lines"></div><div class="next"></div><div class="bars">${'<i></i>'.repeat(24)}</div>
      <div class="steps">${'<i></i>'.repeat(16)}</div><i class="ball"><b></b></i><div class="line measure"></div></div>`
    root.append(mg)
    const $ = s => mg.querySelector(s)
    const W = $('.words'), linesEl = $('.lines'), nextEl = $('.next'), prevEl = $('.prev'), tagEl = $('.tag'), artEl = $('.art'), measure = $('.measure')
    const bars = [...mg.querySelectorAll('.bars i')]
    const steps = [...mg.querySelectorAll('.steps i')], ballEl = $('.ball'), stepLit = new Array(16).fill(-1e9)
    let ballX = null, ballAt = 0
    artEl.src = BLANK
    const sv = { bod: $('.bod'), eyes: $('.eyes'), pills: $('.pills'), arcs: $('.arcs'), face: $('.face'), mouth: $('.mouth'), aura: $('.aura'), ring: $('.ring') }
    const vars = {}
    const setVar = (k, v) => { if (vars[k] !== v) { vars[k] = v; mg.style.setProperty(k, v) } }
    let S = { style: 'sticker' }, lines = null, slot = '', words = [], dots = [], chars = [], lastBeat = 0, hop = 0, tagTimer, builtAt = null
    let lastSung = null, physAcc = 0, physAt = 0
    const FLAPS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

    function set(s) {
      S = s
      mg.dataset.style = s.style
      const h = s.x < 0.34 ? 'left' : s.x > 0.66 ? 'right' : 'center', v = s.y < 0.4 ? 'top' : s.y > 0.6 ? 'bottom' : 'mid'
      mg.className = `mg h-${h} v-${v}`
      mg.classList.toggle('no-next', !s.next); mg.classList.toggle('no-singer', !s.singer); mg.classList.toggle('no-tag', !s.tag)
      setVar('--punch', s.punch)
      slot = ''
    }

    function message(text, ms = 4500) {
      tagEl.textContent = text; tagEl.classList.remove('hide')
      clearTimeout(tagTimer); tagTimer = setTimeout(() => tagEl.classList.add('hide'), ms)
    }

    const mmss = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`
    function build(i, gap) {
      const before = W.offsetWidth
      const old = linesEl.querySelector('.line:not(.out)')
      if (old) { old.classList.add('out'); setTimeout(() => old.remove(), 520) }
      words = []; dots = []; chars = []
      if (!lines) { nextEl.replaceChildren(); prevEl.replaceChildren(); return }
      const el = mk('div', 'line'), L = lines[i]
      if (!gap && L?.text) {
        let ci = 0
        L.words.forEach((w, j) => {
          const s = mk('span', 'w'), h = hash(w.w + j)
          s.style.cssText = `--i:${j};--n:${w.w.length};--ws:${72 + h % 60}%;--rot:${(h >> 4) % 9 - 4}deg;--in:0`
          ;[...w.w].forEach((ch, k) => {
            // three stable random numbers per letter, for looks that give every letter its own character (Zine)
            const c = mk('span', 'c', ch), r = hash(ch + ci + w.w)
            c.style.cssText = `--j:${k};--k:${ci++};--r1:${(r % 97) / 96};--r2:${((r >> 7) % 97) / 96};--r3:${((r >> 14) % 97) / 96}`
            s.append(c); chars.push({ el: c, ch, settle: 140 + chars.length * 24 + (r % 9) * 22, shown: ch })
          })
          el.append(s)
          if (w.sp && j < L.words.length - 1) el.append(' ')
          words.push({ el: s, i: j, t: w.t, d: Math.max(140, w.d), sung: false, on: false, v: {}, y: 0, vy: 0, fell: false })
        })
        el.dataset.time = mmss(L.t); el.dataset.text = L.text
        el.classList.toggle('alt', i % 2 === 1)
        measure.textContent = L.text
      } else {
        el.classList.add('dots')
        for (let j = 0; j < 3; j++) { const d = mk('span', 'dot'); el.append(d); dots.push(d) }
        measure.textContent = 'oooo'
      }
      linesEl.append(el)
      builtAt = null
      setVar('--lw', Math.ceil(measure.offsetWidth) + 'px')
      const ahead = lines.slice(i + 1).filter(l => l.text).slice(0, 2)
      nextEl.replaceChildren(...ahead.map(l => mk('div', 'nl', l.text)))
      const back = []
      for (let j = (gap ? i : i - 1); j >= 0 && back.length < 5; j--) if (lines[j].text) back.unshift(Object.assign(mk('div', 'pl' + (j % 2 ? ' alt' : ''), lines[j].text)))
      prevEl.replaceChildren(...back)
      // the group re-centres around the new line: start the singer where it was and let it spring over
      if (S.style === 'sticker' && S.singer) {
        const d = W.offsetWidth - before, h = mg.classList.contains('h-center') ? 0.5 : mg.classList.contains('h-right') ? 1 : 0
        glide.x += d * h
      }
    }

    const put = (w, k, v) => { if (w.v[k] !== v) { w.v[k] = v; v === null ? w.el.style.removeProperty(k) : w.el.style.setProperty(k, v) } }

    function slotAt(p) {
      let i = -1
      while (i + 1 < lines.length && lines[i + 1].t - LEAD <= p) i++
      if (i < 0) return { i, gap: true }
      const L = lines[i], nextT = lines[i + 1]?.t ?? Infinity
      const end = L.t + Math.min(L.d || 5000, 9000) + 1200
      return { i, gap: !L.text || (p > end && nextT - p > 2500) }
    }

    // ---- the singer (Sticker look): springy blob with headphones ----
    const tilt = spring(0.12, 0.8), squash = spring(0.16, 0.78), look = spring(0.1, 0.75), mouth = spring(0.35, 0.6), glide = spring(0.09, 0.78)
    const svg = $('.singer')
    let side = 1, happy = false, blinkAt = 0, nextBlink = 2500, acc = 0, last = 0, ringAt = -1e9
    function singer(f, active) {
      const now = f.now
      acc += Math.min(now - (last || now), 100); last = now
      const singing = f.playing && active
      while (acc >= 16.67) {
        acc -= 16.67
        tilt.step(); squash.step(Math.sin(now / 700) * 0.012); glide.step()
        mouth.step(singing ? 2 + 10 * f.vocal : 2); look.step(active ? 4 : 0)
      }
      svg.style.translate = `${glide.x.toFixed(1)}px 0`
      sv.bod.setAttribute('transform', `translate(0 52) rotate(${tilt.x.toFixed(2)}) scale(${(1 + squash.x).toFixed(3)} ${(1 - squash.x).toFixed(3)}) translate(0 -52)`)
      if (now > nextBlink) { blinkAt = now; nextBlink = now + 2200 + Math.random() * 4200 }
      happy = f.playing && (happy ? f.energy > 0.66 : f.energy > 0.84)
      const sy = now - blinkAt < 130 ? 0.12 : f.paused ? 0.2 : 1
      sv.eyes.setAttribute('transform', `translate(${look.x.toFixed(2)} ${f.paused ? 4 : (-look.x / 3).toFixed(2)}) translate(0 -5) scale(1 ${sy}) translate(0 5)`)
      sv.pills.setAttribute('opacity', happy ? 0 : 1); sv.arcs.setAttribute('opacity', happy ? 1 : 0)
      sv.face.setAttribute('transform', `translate(${(look.x * 0.5).toFixed(2)} 0)`)
      sv.mouth.setAttribute('ry', Math.max(1.5, mouth.x).toFixed(2)); sv.mouth.setAttribute('rx', (6 + mouth.x * 0.25).toFixed(2))
      // one ring rides out from the singer after each beat (driven here, not by a CSS animation, to keep the frame cap)
      const r = Math.min(1, (now - ringAt) / 750), e = 1 - (1 - r) ** 3
      sv.ring.setAttribute('r', (42 + 52 * e).toFixed(1)); sv.ring.setAttribute('opacity', r < 1 ? (0.95 * (1 - r)).toFixed(2) : 0)
    }

    // Split-flap: every tile spins through random letters before it lands on its own, like a departures board
    function flap(f) {
      const age = f.now - builtAt
      if (age > 1400) return
      const tick = Math.floor(age / 55)
      for (const c of chars) {
        const want = age >= c.settle ? c.ch : /\s/.test(c.ch) ? c.ch : FLAPS[(tick * 7 + c.settle) % FLAPS.length]
        if (want !== c.shown) { c.shown = want; c.el.textContent = want; c.el.classList.add('flip') }
        else c.el.classList.remove('flip')
      }
    }

    // Gravity: a word drops in from above the moment it's sung, bounces to rest, and hops on every beat
    function gravity(f, beatNow) {
      physAcc += Math.min(f.now - (physAt || f.now), 100); physAt = f.now
      if (beatNow && f.playing) for (const w of words) if (w.sung && w.fell && Math.abs(w.y) < 2) w.vy = -(3 + 7 * f.energy) * (S.punch ?? 0.7) * (0.75 + ((w.i * 7) % 5) / 8)
      while (physAcc >= 16.67) {
        physAcc -= 16.67
        for (const w of words) {
          if (!w.sung) continue
          if (!w.fell) { w.fell = true; w.y = -260 - w.i * 6; w.vy = 0 }
          w.vy += 1.5; w.y += w.vy
          if (w.y > 0) { w.y = 0; w.vy = Math.abs(w.vy) < 2.5 ? 0 : -w.vy * 0.42 }
        }
      }
      for (const w of words) if (w.fell) {
        put(w, '--gy', `${w.y.toFixed(1)}px`)
        put(w, '--gr', `${Math.max(-14, Math.min(14, w.vy * 0.9)).toFixed(1)}deg`)
      }
    }

    // Sing-Along: follow the bouncing ball. One parabola per beat that touches down ON the beat; it squashes on impact,
    // stretches as it leaves (both from the beat phase), and glides sideways to whichever word is being sung
    function singalong(f) {
      const target = words.find(w => w.on)?.el || lastSung || words[0]?.el || dots.find(d => d.classList.contains('hop')) || dots[0]
      if (!target) return
      // words and dots sit in .lines (the nearest positioned box), which sits in .words, where the ball lives
      const tx = linesEl.offsetLeft + target.offsetLeft + target.offsetWidth / 2
      const ty = linesEl.offsetTop + target.offsetTop + (target.classList.contains('dot') ? 0 : target.offsetHeight * 0.16)
      const dt = Math.min(100, f.now - (ballAt || f.now)); ballAt = f.now
      ballX = ballX === null ? tx : ballX + (tx - ballX) * (1 - Math.exp(-dt / 90))
      const ph = f.playing ? f.phase : 1, punch = S.punch ?? 0.7
      const h = f.playing ? (16 + 30 * f.energy) * (0.45 + punch * 0.75) * 4 * ph * (1 - ph) : 0
      const land = f.playing ? Math.exp(-ph * 9) : 0, fly = Math.abs(1 - 2 * ph) * (1 - land)
      const st = ballEl.style
      st.setProperty('--bx', `${ballX.toFixed(1)}px`); st.setProperty('--gy', `${ty.toFixed(1)}px`); st.setProperty('--hy', `${h.toFixed(1)}px`)
      st.setProperty('--sx', (1 + 0.32 * land - 0.08 * fly).toFixed(3)); st.setProperty('--sy', (1 - 0.3 * land + 0.14 * fly).toFixed(3))
      st.setProperty('--sh', (1 - Math.min(0.6, h / 90)).toFixed(3))
    }

    // Sequencer: sixteen steps a bar. The playhead lights each step as the beat passes it, and lit pads fade out
    function sequencer(f) {
      const step = f.playing ? (((f.beat % 4) + 4) % 4) * 4 + Math.min(3, Math.floor(f.phase * 4)) : -1
      if (step >= 0) stepLit[step] = f.now
      steps.forEach((s, i) => {
        const l = Math.exp(-(f.now - stepLit[i]) / 260), v = l < 0.01 ? '0' : l.toFixed(2)
        if (s.dataset.l !== v) { s.dataset.l = v; s.style.setProperty('--l', v) }
      })
      mg.classList.toggle('nobpm', !f.bpm)
      setVar('--bpmi', String(Math.round(f.bpm || 0)))
    }

    function frame(f) {
      setVar('--kick', (f.kick * (S.punch ?? 0.7) > 0.001 ? f.kick : 0).toFixed(3))
      setVar('--phase', f.phase.toFixed(3)); setVar('--energy', f.energy.toFixed(2)); setVar('--vocal', f.vocal.toFixed(2))
      setVar('--bib', String(((f.beat % 4) + 4) % 4)) // which beat of the bar, 0..3
      mg.classList.toggle('playing', !!f.playing); mg.classList.toggle('paused', !!f.paused)
      if (lines) {
        const s = slotAt(f.p), k = `${s.i}${s.gap ? 'g' : ''}`
        if (k !== slot) { slot = k; build(s.i, s.gap) }
      }
      if (builtAt === null) builtAt = f.now
      let active = false
      for (const w of words) {
        const sung = f.p >= w.t, on = sung && f.p < w.t + w.d + 100
        if (sung !== w.sung) { w.sung = sung; w.el.classList.toggle('sung', sung) }
        if (on !== w.on) { w.on = on; w.el.classList.toggle('on', on); if (!on) w.el.style.removeProperty('--p') }
        if (on) { active = true; w.el.style.setProperty('--p', Math.min(1, (f.p - w.t) / w.d).toFixed(3)) }
        // motion per word comes from the frame loop (capped), never from CSS animations that run at full refresh:
        // --in entrance (staggered, springy), --hop the moment it's sung, --age 0..1 after it's sung, --flick neon catch
        const ti = (f.now - builtAt - 100 - w.i * 30) / 500, since = f.p - w.t
        put(w, '--in', ti >= 1 ? null : backOut(Math.max(0, ti)).toFixed(3))
        put(w, '--hop', since > 0 && since < 340 ? Math.sin(Math.PI * since / 340).toFixed(2) : null)
        put(w, '--age', since > 0 && since < 420 ? backOut(since / 420).toFixed(3) : null)
        put(w, '--flick', since > 0 && since < 540 ? FLICK[Math.floor(since / 90)] : null)
      }
      // the most recent word sung stays marked between words (one-word-at-a-time looks)
      const ls = words.filter(w => w.sung).at(-1)?.el || null
      if (ls !== lastSung) { lastSung?.classList.remove('last'); ls?.classList.add('last'); lastSung = ls }
      const beatNow = f.beat !== lastBeat
      if (S.style === 'flap') flap(f)
      if (S.style === 'gravity') gravity(f, beatNow)
      if (S.style === 'singalong') singalong(f)
      if (S.style === 'sequencer') sequencer(f)
      if (beatNow) {
        lastBeat = f.beat; hop = (hop + 1) % 3
        dots.forEach((d, j) => d.classList.toggle('hop', j === hop))
        if (S.style === 'sticker' && S.singer && f.playing) {
          ringAt = f.now; side = -side; tilt.v += side * (2 + 4 * f.energy) * S.punch; squash.v += (0.035 + 0.05 * f.energy) * S.punch
        }
      }
      if (S.style === 'island') setVar('--spin', f.playing ? ((f.now / 5000) % 1).toFixed(3) : vars['--spin'] || 0)
      if (f.spectrum && (S.style === 'wave' || S.style === 'island')) bars.forEach((b, j) => b.style.setProperty('--b', (f.spectrum[j] || 0).toFixed(2)))
      if (S.style === 'sticker' && S.singer) singer(f, active)
    }

    return {
      el: mg, set, message, frame,
      accent: c => setVar('--accent', c),
      art: url => { mg.classList.toggle('has-art', !!url); artEl.src = url || BLANK },
      track: d => { W.dataset.title = `~/now-playing $ ${d.title} — ${d.artist}`; if (S.tag !== false) message(`now singing · ${d.title} — ${d.artist}`) },
      lyrics: data => { lines = data?.lines || null; slot = ''; if (!lines) build(-1, true) },
    }
  }

  // the most vivid colour on an album cover, brightened enough to read against ink outlines
  Stage.vibrant = url => new Promise(done => {
    const img = new Image()
    img.onerror = () => done(null)
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 24
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, 24, 24)
      const px = g.getImageData(0, 0, 24, 24).data, bins = Array.from({ length: 12 }, () => ({ w: 0, h: 0, s: 0 }))
      for (let i = 0; i < px.length; i += 4) {
        const r = px[i] / 255, gg = px[i + 1] / 255, b = px[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b)
        const l = (mx + mn) / 2, d = mx - mn
        if (d < 0.08) continue
        const s = d / (1 - Math.abs(2 * l - 1))
        let h = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4
        h = (h * 60 + 360) % 360
        const w = s * s * (l > 0.2 && l < 0.85 ? 1 : 0.25), bin = bins[Math.floor(h / 30)]
        bin.w += w; bin.h += h * w; bin.s += s * w
      }
      const best = bins.reduce((a, b) => b.w > a.w ? b : a)
      if (best.w < 2) return done(null)
      done(`hsl(${Math.round(best.h / best.w)} ${Math.round(Math.max(0.7, best.s / best.w) * 100)}% 62%)`)
    }
    img.src = url
  })

  // four colours from a cover for full-screen backgrounds: its deepest shade, then its three strongest hues (0..1 rgb)
  Stage.palette = url => new Promise(done => {
    const img = new Image()
    img.onerror = () => done(null)
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 32
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, 32, 32)
      const px = g.getImageData(0, 0, 32, 32).data, bins = Array.from({ length: 12 }, () => ({ w: 0, r: 0, g: 0, b: 0 })), all = []
      for (let i = 0; i < px.length; i += 4) {
        const r = px[i] / 255, gg = px[i + 1] / 255, b = px[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, d = mx - mn
        all.push([r, gg, b, l])
        if (d < 0.1) continue
        const s = d / (1 - Math.abs(2 * l - 1))
        let h = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4
        h = (h * 60 + 360) % 360
        const w = s * (l > 0.15 && l < 0.88 ? 1 : 0.2), bin = bins[Math.floor(h / 30)]
        bin.w += w; bin.r += r * w; bin.g += gg * w; bin.b += b * w
      }
      const top = bins.filter(x => x.w > 1.5).sort((a, b) => b.w - a.w).slice(0, 3).map(x => [x.r / x.w, x.g / x.w, x.b / x.w])
      if (!top.length) return done(null)
      while (top.length < 3) top.push(top[top.length - 1].map((v, k) => Math.min(1, v * (k === top.length % 3 ? 1.4 : 0.8))))
      all.sort((a, b) => a[3] - b[3])
      const dark = [0, 1, 2].map(k => all.slice(0, all.length / 5).reduce((s, p) => s + p[k], 0) / (all.length / 5) * 0.7)
      done([dark, ...top])
    }
    img.src = url
  })

  // demo song for previews (original words), 112 BPM
  const BEAT = 60000 / 112
  const syl = w => Math.max(1, (w.toLowerCase().match(/[aeiouy]+/g) || []).length)
  const DEMO_TEXT = ['I used to hum the parts I never knew', 'now every word comes floating into view',
    'turn it up and let the chorus pull me through', 'singing out loud like every line was true']
  Stage.demo = {
    source: 'demo', kind: 'word', lines: DEMO_TEXT.map((text, i) => {
      const t0 = 700 + i * 7 * BEAT, ws = text.split(' '), n = ws.reduce((a, w) => a + syl(w), 0), span = 5.2 * BEAT
      let k = 0
      return { t: t0, d: 6.4 * BEAT, text, words: ws.map(w => { const o = { t: t0 + span * k / n, d: span * syl(w) / n, w, sp: true }; k += syl(w); return o }) }
    }),
  }
  const LOOP = 700 + 4 * 7 * BEAT + 600
  Stage.demoFrame = now => {
    const p = now % LOOP, since = p % BEAT
    return {
      now, p, playing: true, paused: false, kick: Math.exp(-since / 120), phase: since / BEAT, beat: Math.floor(p / BEAT),
      energy: 0.6 + 0.3 * Math.sin(p / 2300), vocal: 0.45 + 0.4 * Math.abs(Math.sin(p / 170)),
      spectrum: Array.from({ length: 24 }, (_, j) => Math.max(0.05, (0.75 - j * 0.02) * (0.55 + 0.45 * Math.sin(j * 0.9 + p / 210)) * (0.4 + 0.6 * Math.exp(-since / 240)))),
    }
  }
  window.Stage = Stage
})()
