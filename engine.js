// The lyric stage: one set of elements and all the looks. The overlay drives it with the live song and beat; the window drives
// a copy of it on the 3D display, so the preview is the real thing.
// Every line comes and goes in its look's own way, and the song leads: how long a change may take is the time the singer leaves
// (plan), how strong it is comes from how loud the song is, and the first line of a new part gets the big version of it.
// Island, Poster and Chat are plain elements moved here (MOVES); Bounce is drawn by bounce.js, Liquid by matter.js, Wave,
// Motion, Pen and Subtitle by flat.js, Balloon, Ribbon and Dust by solid.js.
(() => {
  const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
  const LEAD = 320 // a line shows at least this many ms before it's sung, so your eyes are there first
  const ROOM = { island: 460, poster: 760 } // the widest a line may be, by look
  const FULL = { 'fs-aurora': [0.45, 3] } // full screen: the part of the screen's width, and how many rows
  const APART = /^[\p{sc=Latin}\p{sc=Cyrillic}\p{sc=Greek}\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}\p{N}\p{P}\p{S}]*$/u // letters that can stand on their own
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k
  const out = t => 1 - (1 - clamp(t)) ** 4, soft = t => (t = clamp(t)) * t * (3 - 2 * t)
  /** A spring let go at 0 that comes to rest at 1: `f` swings a second, and how fast they die down. A plain function of time, so nothing can drift. */
  const spring = (ms, f = 2.2, z = 0.5) => { if (ms <= 0) return 0; const w = 6.2832 * f, t = ms / 1000, d = w * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + z * w / d * Math.sin(d * t)) }
  const chance = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x) } // always the same for the same n
  /** When each line comes on, and how much time its change has before the voice is there. */
  function plan(lines) {
    let end = -1e9, on = -1e9
    for (const L of lines || []) {
      const w = L.words?.at(-1), room = L.text ? clamp(L.t - end - 40, LEAD, 900) : 0
      L.on = on = Math.max(on + 60, L.t - room); L.room = Math.max(160, L.t - on); if (w) end = w.t + w.d
    }
  }

  // ---- how the letters of a line come and go: a transform and how much of it is there, `t` ms after its line was called on (or off) ----
  const roll = a => Math.abs(a) > 89 ? null : [`perspective(260px) translateZ(-.62em) rotateX(${a.toFixed(1)}deg) translateZ(.62em)`, Math.cos(a / 57.3) ** 0.7]
  const MOVES = {
    // a drum of letters turns inside the pill; for a new part it goes round once more
    island: { split: true, last: 900,
      in: (u, t, c) => roll(-(c.big ? 250 : 92) * (1 - spring(t - (c.big ? 150 : 0) - u.at * Math.min(230, c.room * 0.5), 1.7, 0.68))),
      out: (u, t, c) => roll(110 * out((t - u.at * Math.min(160, c.room * 0.4)) / 460)) },
    // each word comes down as it's sung and lands on the beat of its first sound; the ones around it feel it. Then they peel off and fall
    poster: { last: 1500,
      in(u, t, c, p) {
        const k = clamp((p - u.t) / 150 + 1); if (k <= 0) return null
        const since = p - u.t, land = since > 0 ? Math.exp(-since / 90) * Math.sin(since / 26) : 0, from = c.big && u.i === 0 ? 2.6 : 1.75
        let shake = 0; for (const o of c.units) if (o.i > u.i) { const s = p - o.t; if (s > 0 && s < 420) shake += Math.exp(-s / 100) * Math.sin(s / 24 + u.i) / (o.i - u.i) }
        return [`translateY(${(-70 * (1 - k * k)).toFixed(1)}px) perspective(700px) rotateX(${(38 * (1 - k * k)).toFixed(1)}deg) rotate(${(u.tilt * (1 + 3 * (1 - k)) + shake * 2.6 * c.amp).toFixed(2)}deg) scale(${(mix(from, 1, k * k) + land * 0.05).toFixed(3)}, ${(mix(from, 1, k * k) - land * 0.1 + shake * 0.03).toFixed(3)})`, clamp(k * 3), k]
      },
      out(u, t, c) {
        const room = c.next?.room || 400, s = t - Math.max(0, room - 560) - (c.next?.big ? 40 * Math.abs(u.x) / 300 : u.at * Math.min(260, room * 0.5)); if (s <= 0) return [`rotate(${u.tilt.toFixed(2)}deg)`, 1, 1] // they stay until the next one is nearly there
        const k = clamp(s / 760), lift = out(s / 260), fall = Math.max(0, s - 110) / 1000, side = u.n % 2 ? 1 : -1
        return c.next?.big ? [`translate(${(u.x * 1.5 * out(k) + side * 40 * k).toFixed(1)}px, ${(-170 * out(k) * (0.5 + chance(u.n)) + 560 * k * k).toFixed(1)}px) perspective(700px) rotate3d(1, ${side * 0.6}, 0, ${(150 * k).toFixed(1)}deg) rotate(${(u.tilt + side * 90 * k).toFixed(1)}deg)`, 1 - k ** 3, 1 - k]
          : [`translate(${(side * 60 * k * k).toFixed(1)}px, ${(1500 * fall * fall).toFixed(1)}px) perspective(620px) rotate3d(1, ${-0.5 * side}, 0, ${(-62 * lift - 50 * k).toFixed(1)}deg) rotate(${(u.tilt + side * 34 * k * k).toFixed(1)}deg)`, 1 - clamp((s - 330) / 380) ** 2, 1 - lift]
      } },
    // Mono: every row stands behind its own edge; letters come up from under it, and leave over the top
    'fs-mono': { split: true, last: 900,
      in: (u, t, c) => { const k = out((t - 60 - u.at * Math.min(420, c.room * 0.8)) / 620); return k ? [`translateY(${(112 * (1 - k)).toFixed(1)}%) rotate(${((1 - k) * (c.big ? 24 : 7)).toFixed(1)}deg)`, 1] : null },
      out: (u, t, c) => { const k = clamp((t - u.at * Math.min(200, c.room * 0.35)) / 380); return k >= 1 ? null : [`translateY(${(-114 * k * k * k).toFixed(1)}%)`, 1] } },
    // Colour: the list moves up a place. The waiting line grows, from exactly where it waited, into the one that's sung; row by row
    'fs-aurora': { last: 760,
      in: (u, t, c) => { const k = spring(t - u.row * 55, c.big ? 1 : 1.25, c.big ? 0.7 : 0.82), [y, s] = c.from2 || [90, 0.5]; return [`translateY(${((1 - k) * y).toFixed(1)}px) scale(${mix(s, 1, k).toFixed(3)})`, clamp(0.55 + t / 300)] },
      out: (u, t, c) => { const k = soft((t - u.row * 12) / 520); return k >= 1 ? null : [`translateY(${(-(c.next?.from2?.[0] || 120) * 1.15 * k).toFixed(1)}px) scale(${(1 - 0.12 * k).toFixed(3)})`, (1 - k) ** 2.4] } },
  }
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e }

  /** How wide each word is printed, in percent: the longer it's held, the wider. Songs timed by line get even type. */
  function widths(words, timed) {
    if (!timed) return words.map(() => 100)
    const per = words.map(w => w.d / Math.max(1, [...w.w].length)), mid = [...per].sort((a, b) => a - b)[per.length >> 1] || 100
    return per.map(v => 10 * Math.round(10 * Math.min(1.45, Math.max(0.68, (v / mid) ** 0.55)))) // in steps: the browser builds a font for each width it meets
  }

  function Stage(root) {
    const mg = mk('div', 'mg empty')
    mg.innerHTML = `<div class="words"><img class="art" alt=""><div class="tag hide"></div><div class="prev"></div>
      <div class="lines"></div><div class="next"></div><div class="bars">${'<i></i>'.repeat(24)}</div></div>`
    root.append(mg)
    const $ = s => mg.querySelector(s)
    const W = $('.words'), linesEl = $('.lines'), nextEl = $('.next'), prevEl = $('.prev'), tagEl = $('.tag'), artEl = $('.art')
    const bars = [...mg.querySelectorAll('.bars i')]
    artEl.src = BLANK
    const vars = {}
    const setVar = (k, v) => { if (vars[k] !== v) { vars[k] = v; mg.style.setProperty(k, v) } }
    let S = { style: 'silk' }, lines = null, timed = false, slot = '', words = [], dots = [], lastBeat = 0, hop = 0, tagTimer
    let page = null, tempo = 0, tones = Stage.tones(Stage.HOME), colours = null, cover = null
    let cur = null, gone = [], loud = 0.6, pill = [0, 0, 0], slide = 0 // cur: the line that's on, piece by piece; gone: the ones still leaving
    let matter = null, frameAt = 0, time = Math.random() * 60, awake = 1, pause = null, wound = [], hold = 0, wasP = 0 // time: runs with the music, and comes to rest when it's paused

    /** Another look: it's built out of sight while the old one still shows; then the old one fades and the new one comes up. */
    let asked = null, next = null, off = null, phase = '', turn = 0, spare = null // phase: '' on, 'wait' being built, 'out' the old one leaving, 'in' the new one about to show
    function set(s) {
      const from = asked; asked = s.style
      if (s.style.startsWith('fs-') || (s.style === from && (!phase || phase === 'in'))) return wear(s)
      next = s
      if (phase === 'out' || s.style === from) return // the last one asked for is the one that comes
      const go = () => { phase = 'in'; wear(next) }
      if (!from || phase === 'in') { off ??= mg.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'forwards' }); return go() }
      phase = 'wait'; const mine = ++turn
      prepare(s.style).then(() => {
        if (mine !== turn) return
        phase = 'out'; off = mg.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: calm.matches ? 1 : 0.985 }], { duration: 130, easing: 'ease-in', fill: 'forwards' }); off.onfinish = go
      })
    }
    /** Who draws this look: the letters of matter.js, flat.js or solid.js, or nobody (then it's plain elements). */
    const makers = [typeof Matter === 'function' && Matter, typeof Flat === 'function' && Flat, typeof Solid === 'function' && Solid].filter(Boolean)
    const draws = style => makers.find(m => m.of(style))
    /** Builds a look (or scene) ahead; done once it could be shown. */
    function prepare(style) {
      const maker = draws(style), kind = maker?.of(style), full = style.startsWith('fs-'), t0 = performance.now()
      spare?.drop(); spare = kind ? maker(mk('canvas', 'stuff'), kind, full) : style === 'bounce' ? Bounce(mk('canvas', 'page'), { max: 10.2, bare: true }) : null
      if (kind && spare) dressUp(spare, full)
      return new Promise(done => { const look = () => !spare || spare.up || performance.now() - t0 > 3000 ? done() : setTimeout(look, 16); look() })
    }
    /** The one that was built ahead, if it's what's wanted now. */
    const ahead = (kind, full) => { const x = spare; spare = null; if (x && x.kind === kind && !!x.full === !!full) return x; x?.drop(); return null }
    const dressUp = (m, full) => { m.full = full; m.paint(tones, colours); m.art(cover); m.lyrics(lines, { timed }); m.wind(...wound) }
    const ready = () => !lines || (matter ? !!matter.shown && matter.up && !matter.canvas.style.visibility : page ? page.on : true)
    function enter() {
      phase = ''; mg.offsetWidth; W.style.transition = linesEl.style.transition = ''
      off.cancel(); off = null
      mg.animate([{ opacity: 0, translate: calm.matches ? '0 0' : '0 12px', scale: calm.matches ? 1 : 0.97 }, { opacity: 1, translate: '0 0', scale: 1 }], { duration: 460, easing: GO })
    }
    function wear(s) {
      S = { ...s }
      if (S.style === 'bounce' && !pageOn()) S.style = 'silk' // no WebGL here
      if (S.style !== 'bounce') pageOff()
      if (!matterOn()) S.style = S.style.startsWith('fs-') ? 'fs-mono' : 'silk'
      mg.dataset.style = S.style
      const h = s.x < 0.34 ? 'left' : s.x > 0.66 ? 'right' : 'center', v = s.y < 0.4 ? 'top' : s.y > 0.6 ? 'bottom' : 'mid'
      mg.className = `mg h-${h} v-${v}${matter ? ` matter${matter.paper ? ' paper' : ''}` : ''}`
      matter?.anchor(h === 'left' ? -1 : h === 'right' ? 1 : 0, v === 'top' ? 1 : v === 'bottom' ? -1 : 0, s.next ? 26 : 0)
      mg.classList.toggle('empty', !lines); mg.classList.toggle('no-next', !s.next); mg.classList.toggle('no-tag', !s.tag)
      setVar('--punch', s.punch)
      slot = ''; cur = null; gone = []; pill = [0, 0, 0]; W.v = W.m = null; W.style.width = ''; linesEl.replaceChildren()
    }

    // ---- the Bounce look: the 3D letters of the page, standing on your desktop ----
    const strip = () => ({ lit: tones.lit, set: tones.set.map(v => v * 0.9), plain: [0.90, 0.90, 0.91], ball: tones.lit.map(v => v * 0.85) })
    function pageOn() {
      if (page) return true
      page = ahead(undefined) || (typeof Bounce === 'function' ? Bounce(mk('canvas', 'page'), { max: 10.2, bare: true }) : null)
      if (!page) return false
      W.prepend(page.canvas)
      page.look({ pitch: 56, dist: 15, aimZ: -0.72, zoom: 8.9, panY: -0.18, far: 1.95, back: 0.72 }, true)
      page.paint(strip()); if (lines) page.lyrics(lines, { timed })
      page.settle()
      return true
    }
    function pageOff() {
      if (!page) return
      page.drop(); page = null
    }

    // ---- the looks made of a material (matter.js) ----
    function matterOn() {
      const maker = draws(S.style), kind = maker?.of(S.style), full = S.style.startsWith('fs-')
      if (matter && (matter.kind !== kind || matter.full !== full)) { matter.drop(); matter = null }
      if (!kind) return !!MOVES[S.style] || S.style === 'thread' || S.style === 'bounce' || /^fs-(page|night)$/.test(S.style)
      if (matter) return true
      matter = ahead(kind, full) || maker(mk('canvas', 'stuff'), kind, full)
      if (!matter) return false
      mg.prepend(matter.canvas); dressUp(matter, full)
      return true
    }
    /** What a change needs to know: is it the start of a new part, how long until the voice, how strong should it be. */
    const moment = (i, gap) => { const L = lines?.[i], n = lines?.slice(i + 1).find(l => l.text); return { i, gap, big: !gap && !!L?.fresh, part: (gap ? n : L)?.part || 0, chorus: !!L?.chorus, room: gap ? 700 : L?.room ?? 500, amp: calm.matches ? 0.25 : clamp(0.55 + 0.55 * loud, 0.5, 1.2) * mix(0.65, 1.15, S.punch ?? 0.7) } }
    function material(f, dt) {
      if (lines && !hold) {
        const s = slotAt(f.p), k = `${s.i}${s.gap ? 'g' : ''}`
        if (k !== slot || !matter.shown) {
          slot = k; const soon = lines.slice(s.i + 1).find(l => l.text); if (s.gap) pause = rest(s.i)
          matter.shown = matter.show(s.gap ? pause : lines[s.i], f.now, soon, moment(s.i, s.gap)); if (!matter.shown) slot = '' // it isn't up yet
          nextEl.replaceChildren(...(soon ? [mk('div', 'nl', soon.text)] : [])); nextEl.dir = 'auto'; follow()
        }
      }
      matter.fit(dt * 1000, f.due)
      const h = new Date(); if (matter.day === undefined || h - matter.dayAt > 6e4) { matter.dayAt = h; const t = h.getHours() + h.getMinutes() / 60; matter.day = t < 5.5 ? 3 : t < 12 ? clamp01((t - 5.5) / 4) : t < 16 ? 1 : t < 19 ? 1 + (t - 16) / 3 : 2 + clamp01((t - 19) / 1.5) }
      matter.frame({ ...f, dt, time: time % 3600, punch: calm.matches ? 0 : S.punch ?? 0.7, day: S.day ?? matter.day })
      if (phase === 'in') W.style.transition = 'none'
      setVar('--sw', `${Math.round(matter.wide)}px`); setVar('--sh', `${Math.round(matter.high)}px`)
      if (matter.at) { setVar('--cx', `${Math.round(matter.at[0])}px`); setVar('--cy', `${Math.round(-matter.at[1])}px`) }
    }
    const calm = matchMedia('(prefers-reduced-motion: reduce)'), GO = 'cubic-bezier(.2, .8, .2, 1)'
    /** The line after this one comes up quietly, a moment after the change. */
    const follow = () => { if (!calm.matches && nextEl.firstChild && nextEl.offsetWidth) nextEl.animate([{ opacity: 0, translate: '0 7px' }, { opacity: 1, translate: '0 0' }], { duration: 520, delay: 260, easing: GO, fill: 'backwards' }) }
    /** Chat: how a message arrives is how it's sung. With time to spare somebody types first; a quiet line slides in, a loud one pops, and the first of a chorus lands so hard that the others jump. */
    function stack(was, info) {
      const el = linesEl.lastChild, last = prevEl.lastChild; if (calm.matches || !el || phase === 'in') return
      const go = { duration: 560, easing: GO }, high = el.offsetHeight + 7, wide = el.offsetWidth, alt = el.classList.contains('alt'), talk = !el.classList.contains('dots'), slam = info.big && info.chorus, soft = info.amp < 0.78 && !info.big
      const type = talk && !slam && info.room > 560 && wide > 110 ? Math.min(420, info.room * 0.5) : 0, side = alt ? 1 : -1
      if (slam) {
        el.animate([{ scale: 1.5, translate: `${-side * 14}px 10px`, rotate: `${side * 4}deg`, opacity: 0 }, { opacity: 1, offset: 0.25 }, { scale: 0.95, rotate: `${-side * 1.2}deg`, translate: '0 0', offset: 0.46, easing: 'ease-out' }, { scale: 1.02, offset: 0.7 }, { scale: 1, rotate: '0deg', translate: '0 0' }], { duration: 520, easing: 'cubic-bezier(.5, 0, .9, .6)' })
        for (const [k, b] of [...prevEl.children].reverse().entries()) b.animate([{ translate: '0 0', rotate: '0deg' }, { translate: `0 ${-9 / (k + 1)}px`, rotate: `${(k % 2 ? 2.4 : -2.4) / (k + 1)}deg`, offset: 0.25 }, { translate: `0 ${3 / (k + 1)}px`, offset: 0.6 }, { translate: '0 0', rotate: '0deg' }], { duration: 380, delay: 215 + k * 34, easing: 'ease-out' })
      } else if (type) { // the bubble is a small one with three dots in it; then it opens and the words come one after the other
        const small = `inset(${Math.max(0, high - 7 - 44)}px ${alt ? 0 : wide - 74}px 0 ${alt ? wide - 74 : 0}px round 22px)`, dots = mk('span', 'typing'); for (let j = 0; j < 3; j++) dots.append(mk('i')); el.append(dots)
        el.animate([{ translate: `${side * 10}px 26px`, scale: 0.6, opacity: 0 }, { translate: '0 0', scale: 1, opacity: 1 }], { duration: 300, easing: GO })
        el.animate([{ clipPath: small }, { clipPath: small, offset: type / (type + 420), easing: 'cubic-bezier(.3, 1.35, .5, 1)' }, { clipPath: 'inset(-30px -30px -40px -30px round 22px)' }], { duration: type + 420 })
        dots.childNodes.forEach((d, j) => d.animate([{ translate: '0 0', opacity: 0.45 }, { translate: '0 -5px', opacity: 1, offset: 0.35 }, { translate: '0 0', opacity: 0.45 }], { duration: 420, delay: j * 110, easing: 'ease-in-out', iterations: 2 }))
        dots.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, delay: type, fill: 'forwards' }).onfinish = () => dots.remove()
        words.forEach((w, j) => w.el.animate([{ opacity: 0, translate: '0 9px' }, { opacity: 1, translate: '0 0' }], { duration: 300, delay: type + 40 + j * Math.min(45, 240 / words.length), easing: GO, fill: 'backwards' }))
      } else el.animate(soft ? [{ translate: `${side * 46}px 0`, opacity: 0 }, { translate: '0 0', opacity: 1 }] : [{ translate: `0 ${high}px`, scale: 0.55, opacity: 0 }, { opacity: 1, offset: 0.3 }, { scale: 1.035, translate: '0 -2px', offset: 0.62 }, { translate: '0 0', scale: 1 }], soft ? { duration: 720, easing: GO } : { duration: 480, easing: 'ease-out' })
      if (!last) return
      if (!slam) prevEl.animate([{ translate: `0 ${high + (was ? last.offsetHeight - was[1] : 0)}px` }, { translate: '0 0' }], go)
      if (was) { last.style.transformOrigin = last.classList.contains('alt') ? '100% 0' : '0 0'; last.animate([{ scale: Math.min(1.6, was[0] / last.offsetWidth) }, { scale: 1 }], { ...go, composite: 'add' }) }
    }
    /** The talk that's over: every bubble is flicked up and out, the newest last. */
    function farewell(now) {
      const base = mg.getBoundingClientRect(), k = base.width / mg.offsetWidth || 1
      for (const [j, b] of [...[...prevEl.children].slice(-2), now].entries()) {
        const r = b.getBoundingClientRect(), c = b.cloneNode(true), box = mk('div', 'bye'); if (!r.width) continue
        Object.assign(box.style, { left: `${(r.left - base.left) / k}px`, top: `${(r.top - base.top) / k}px`, width: `${r.width / k + 1}px` }); box.append(c); mg.append(box); const side = b.classList.contains('alt') ? 1 : -1
        box.animate([{ translate: '0 0', rotate: '0deg', opacity: 1 }, { translate: `${side * 6}px 8px`, opacity: 1, offset: 0.2, easing: 'cubic-bezier(.5, 0, .9, .5)' }, { translate: `${side * 90}px -150px`, rotate: `${side * 9}deg`, opacity: 0 }], { duration: 460, delay: j * 45, fill: 'both' }).onfinish = () => box.remove()
      }
    }
    const clamp01 = x => clamp(x)
    /** The stretch after line i where nobody sings, as a line of its own: three dots that fill until the voice is back. */
    function rest(i) { const L = lines[i], n = lines.slice(i + 1).find(l => l.text), t = L ? L.t + Math.min(L.d || 5000, 9000) : 0; return { dots: true, text: '', words: [], t, d: Math.max(800, (n?.t ?? t + 20000) - t - 400) } }

    function message(text, ms = 4500) {
      tagEl.textContent = text; tagEl.classList.remove('hide')
      clearTimeout(tagTimer); tagTimer = setTimeout(() => tagEl.classList.add('hide'), ms)
    }

    /** One line if it fits; else the most even break. */
    let lw = 0
    function size(w, h) { lw = w; setVar('--lw', `${w}px`); setVar('--lh', `${h}px`) }
    function fit(el) {
      const [part, many] = FULL[S.style] || [], room = part ? innerWidth * part : Math.min(ROOM[S.style] || 0, mg.clientWidth - 110)
      if (room <= 0) return
      const loose = (e, fs) => { e.style.cssText = `position:absolute;width:max-content;min-width:0;white-space:nowrap;--fs:${fs}`; return [Math.ceil(e.offsetWidth) + 1, e.offsetHeight] }
      let fs = 1, [w, h] = loose(el, 1)
      if (S.style === 'island') return el.classList.contains('dots') ? (el.style.cssText = '', size(w, h)) : size(w, h) // it never wraps: a long line glides along inside the pill
      const long = Math.max(0, ...words.map(x => x.el.offsetWidth)), most = many || 2
      if (w > room * most) fs = Math.max(0.6, room * most / w * 0.92)
      if (long * fs > room) fs = room / long * 0.98 // one word wider than the room
      if (fs < 1) [w, h] = loose(el, fs)
      const n = Math.ceil(w / room)
      let one = n > 1 ? Math.min(room, Math.max(Math.ceil(w / n * 1.03), Math.ceil(long * fs) + 2)) : w
      el.style.cssText = `--fs:${fs}`
      if (n > 1) for (el.style.width = `${one}px`; el.offsetHeight > h * n * 1.08 && one < room; el.style.width = `${one}px`) one = Math.min(room, one + 26)
      el.style.width = `${one}px`
      size(one, el.offsetHeight)
    }

    /** Mono: the line is broken into the rows that fill the page best, and every row is set to its full width. */
    function block(el) {
      const W = innerWidth * 0.88, H = innerHeight * 0.62
      el.style.cssText = 'position:absolute;width:max-content;font-size:100px'
      const wide = words.map(w => w.el.offsetWidth), gap = 26, all = wide.reduce((a, b) => a + b + gap, -gap)
      let best = null
      for (let n = 1; n <= Math.min(5, words.length); n++) {
        const rows = [[]]; let at = 0
        words.forEach((w, j) => { if (at + wide[j] / 2 > all / n * rows.length && rows.length < n && rows.at(-1).length) rows.push([]); rows.at(-1).push(j); at += wide[j] + gap })
        let size = rows.map(r => 100 * W / r.reduce((a, j) => a + wide[j] + gap, -gap)), high = size.reduce((a, b) => a + b, 0)
        const k = Math.min(1, H / high); size = size.map(v => v * k)
        const score = rows.reduce((a, r, i) => a + size[i] * size[i] * r.reduce((b, j) => b + wide[j], 0), 0) - (Math.max(...size) / Math.min(...size) > 2.6 ? 1e9 : 0) // the most ink, without one row dwarfing another
        if (!best || score > best.score) best = { rows, size, score, k }
      }
      el.style.cssText = ''
      el.replaceChildren(...best.rows.map((r, i) => { const d = mk('div', 'row'); d.style.fontSize = `${best.size[i].toFixed(1)}px`; r.forEach((j, k) => d.append(...(k ? [' ', words[j].el] : [words[j].el]))); return d }))
      const set = [...el.children]; set.forEach(d => { d.style.width = 'max-content' }) // now that it's set, make every row end at the same edge
      set.map(d => d.offsetWidth).forEach((w, i) => { set[i].style.fontSize = `${(best.size[i] * W * best.k / w).toFixed(1)}px` })
      size(el.offsetWidth, el.offsetHeight)
    }

    function build(i, gap) {
      const M = MOVES[S.style], old = cur, was0 = old?.el
      const at = was0 && [W.offsetLeft + linesEl.offsetLeft + was0.offsetLeft, W.offsetTop + linesEl.offsetTop + was0.offsetTop, was0.offsetWidth]
      const was = S.style === 'thread' && old && !was0.classList.contains('dots') ? [was0.offsetWidth, was0.offsetHeight] : null
      words = []; dots = []; cur = null
      const ahead = lines ? lines.slice(i + 1).filter(l => l.text).slice(0, 2) : [], list = S.style === 'fs-aurora', waited = list && [...nextEl.children].map(e => e.getBoundingClientRect())
      nextEl.replaceChildren(...ahead.map(l => mk('div', 'nl', l.text)))
      const back = []
      const chat = S.style === 'thread', part = lines?.[gap ? i : i - 1]?.part, bye = chat && old && lines?.[i]?.fresh && !gap // a new part of the song is a new talk: the old one is sent off
      if (bye && !calm.matches && phase !== 'in') farewell(was0)
      if (lines && !bye) for (let j = (gap ? i : i - 1); j >= 0 && back.length < 5; j--) if (lines[j].text && (!chat || lines[j].part === part)) back.unshift(mk('div', 'pl' + (j % 2 ? ' alt' : ''), lines[j].text))
      prevEl.replaceChildren(...back)
      if (!lines) { gone = []; return linesEl.replaceChildren() }
      const el = mk('div', 'line'), L = lines[i], units = [], info = moment(i, gap)
      const piece = (e, w) => units.push({ el: e, n: units.length, i: w.i, t: w.t, d: w.d, tilt: w.tilt })
      el.dir = nextEl.dir = 'auto' // Arabic, Hebrew and Urdu read from the right
      if (!gap && L?.text) {
        const ws = widths(L.words, timed)
        L.words.forEach((w, j) => {
          const s = mk('span', w.back ? 'w back' : 'w'), o = { el: s, i: j, t: w.t, d: Math.max(140, w.d), sung: false, on: false, v: {}, tilt: ((j * 7 + i * 3) % 5 - 2) * 0.9 }
          s.style.cssText = `--ws:${ws[j]}%`
          // scripts whose letters join (Hindi, Arabic, Thai...) stay whole words
          if (!M?.split) { s.textContent = w.w; if (M) piece(s, o) } else for (const x of APART.test(w.w) ? w.w.normalize('NFC') : [w.w]) { const c = mk('span', 'c', x); s.append(c); piece(c, o) }
          el.append(s)
          if (w.sp && j < L.words.length - 1) el.append(' ')
          words.push(o)
        })
        el.classList.toggle('alt', i % 2 === 1); el.classList.toggle('credit', !!L.credit); el.classList.toggle('tall', /[^\p{sc=Latin}\p{sc=Cyrillic}\p{sc=Greek}\p{sc=Zinh}\p{sc=Zyyy}]/u.test(L.text))
      } else {
        el.classList.add('dots'); pause = rest(i)
        for (let j = 0; j < 3; j++) { const d = mk('span', 'dot'); el.append(d); dots.push(d) }
        if (M) units.push({ el, n: 0, i: 0, t: 0, dot: true, tilt: 0 })
      }
      el.dataset.part = info.part % 3
      linesEl.append(el)
      if (S.style === 'fs-mono' && words.length) block(el); else fit(el)
      const n = Math.max(1, units.length - 1), back2 = getComputedStyle(el).direction === 'rtl'; units.forEach((u, j) => { u.at = back2 ? 1 - j / n : j / n; u.x = S.style === 'poster' && !u.dot ? u.el.offsetLeft - el.offsetLeft + u.el.offsetWidth / 2 - el.offsetWidth / 2 : 0 })
      cur = { ...info, el, units, words, at: null, wide: el.offsetWidth, slide: 0 }
      if (list) {
        const top = el.getBoundingClientRect(), kids = [...nextEl.children]; units.forEach(u => { u.row = u.dot ? 0 : Math.round((u.el.offsetTop - units[0].el.offsetTop) / Math.max(1, u.el.offsetHeight)); u.el.style.transformOrigin = `${el.offsetLeft - u.el.offsetLeft}px ${el.offsetTop - u.el.offsetTop}px` })
        if (waited[0] && !gap && words.length) cur.from2 = [waited[0].top - top.top, parseFloat(getComputedStyle(nextEl).fontSize) / parseFloat(getComputedStyle(el).fontSize)]
        const taller = !cur.from2 || top.height * cur.from2[1] > waited[0].height * 1.2 // it breaks into more rows when it's big: then the ones below wait until it has settled
        if (!calm.matches) kids.forEach((e, j) => { const y = (waited[j + (gap ? 0 : 1)]?.top ?? e.getBoundingClientRect().top + 60) - e.getBoundingClientRect().top; e.animate([{ translate: `0 ${taller && !gap ? 26 : y}px`, opacity: (j || taller) && !gap ? 0 : getComputedStyle(e).opacity }, { translate: '0 0' }], { duration: 760, delay: (taller && !gap ? 300 : 60) + j * 60, easing: GO, fill: 'backwards' }) })
      } else follow(); if (chat) stack(bye ? null : was, info)
      if (old) { // it leaves from exactly where it was, whatever the new line does to the layout
        was0.classList.add('out'); old.next = cur; old.at = null; gone.push(old); while (gone.length > 2) gone.shift().el.remove()
        Object.assign(was0.style, { left: `${at[0] - W.offsetLeft - linesEl.offsetLeft}px`, top: `${at[1] - W.offsetTop - linesEl.offsetTop}px`, width: `${at[2]}px` })
        if (!M) gone.pop().el.remove()
      }
    }
    /** Puts a letter (or word) where its look says: a transform, how much of it is there, and (stickers) how near the wall it is. */
    function lay(u, r) {
      const k = r ? `${r[0]}|${r[1]?.toFixed(2)}` : ''
      if (k === u.k) return
      const st = u.el.style; if (!r) { if (u.k !== '') st.visibility = 'hidden'; u.k = ''; return }
      if (!u.k) st.visibility = ''
      u.k = k; st.transform = r[0]; st.opacity = r[1] >= 0.995 || r[1] == null ? '' : r[1].toFixed(2); if (r[2] !== undefined) st.setProperty('--z', r[2].toFixed(2))
    }
    const plop = (t, back) => { const k = back ? 1 - out(t / 240) : spring(t - 120, 2.4, 0.5); return k <= 0.01 ? null : [`scale(${k.toFixed(3)})`, clamp(k * 2)] } // the three dots come and go like this everywhere
    function move(f) {
      const M = MOVES[S.style]; if (!M) return
      if (cur) { cur.at ??= f.now; const t = f.now - cur.at; for (const u of cur.units) lay(u, u.dot ? plop(t) : M.in(u, t, cur, f.p)) }
      gone = gone.filter(o => { o.at ??= f.now; const t = f.now - o.at; if (t > M.last) { o.el.remove(); return false } for (const u of o.units) lay(u, u.dot ? plop(t, true) : M.out(u, t, o)); return true })
    }
    /** Island: the pill stretches to the line like something elastic. For a new part of the song it snaps shut around the cover, which turns over, and opens again. */
    function capsule(f, dt) {
      if (!cur) return
      const t = f.now - cur.at, room = Math.min(ROOM.island, mg.clientWidth - 200), to = Math.min(room, cur.wide)
      cur.from ??= pill[0] || to
      const k = cur.big ? spring(t - 170, 1.7, 0.55) : spring(t, 1.8, 0.58), shut = cur.big ? mix(cur.from, -58, soft(t / 190)) : 0, w = cur.big ? (t < 170 ? shut : mix(-58, to, k)) : mix(cur.from, to, k)
      const v = (w - pill[0]) / Math.max(0.004, dt) / 5000; pill = [w, w, pill[2] + (v - pill[2]) * 0.4]
      const st = `${(w + 106).toFixed(1)}px`; if (W.v !== st) W.style.width = W.v = st
      setVar('--sq', (1 - clamp(Math.abs(pill[2]) * 0.5, 0, 0.13)).toFixed(3)); setVar('--flip', cur.big ? `${(180 * (soft((t - 60) / 420) + (cur.turned ??= pill.turns = (pill.turns || 0) + 1, 0))).toFixed(0)}deg` : '0deg')
      setVar('--spin', f.playing ? ((f.now / 9000) % 1).toFixed(3) : vars['--spin'] || 0)
      const over = cur.wide - to; if (over > 4) { // longer than the pill: the word being sung stays in view
        const now = cur.words.findLast(x => f.p >= x.t - 260) || cur.words[0], mid = now ? now.el.offsetLeft + now.el.offsetWidth * clamp((f.p - now.t) / now.d) : 0, want = clamp(mid - to * 0.42, 0, over)
        cur.slide += (want - cur.slide) * (1 - Math.exp(-dt * 5)); cur.el.style.translate = `${-cur.slide.toFixed(1)}px 0`; setVar('--ml', `${Math.min(18, cur.slide).toFixed(0)}px`); setVar('--mr', `${Math.min(22, over - cur.slide).toFixed(0)}px`)
      }
      const m = over > 4 ? 1 : 0; if (W.m !== m) { W.m = m; W.classList.toggle('long', !!m) }
    }

    // a line set before the fonts are in has the wrong width: load them all now, then set it again
    Promise.allSettled([...document.fonts].map(f => f.load())).then(() => { slot = ''; if (page && lines) { page.lyrics(lines, { timed }); page.settle() } })

    const put = (w, k, v) => { if (w.v[k] !== v) { w.v[k] = v; v === null ? w.el.style.removeProperty(k) : w.el.style.setProperty(k, v) } }

    function slotAt(p) {
      let i = -1
      while (i + 1 < lines.length && (lines[i + 1].on ?? lines[i + 1].t - LEAD) <= p) i++
      if (i < 0) return { i, gap: true }
      const L = lines[i], nextT = lines[i + 1]?.t ?? Infinity
      const end = L.t + Math.min(L.d || 5000, 9000) + 1200
      return { i, gap: !L.text || (p > end && (lines[i + 1]?.on ?? nextT) - p > 1900) }
    }

    function frame(f) { draw(f); if (phase === 'in' && ready()) enter() }
    function draw(f) {
      mg.classList.toggle('playing', !!f.playing); mg.classList.toggle('paused', !!f.paused)
      const dt = Math.min(0.1, (f.now - (frameAt || f.now)) / 1000); frameAt = f.now
      awake += ((f.playing ? 1 : 0) - awake) * (1 - Math.exp(-dt * 4)); time += dt * awake
      if (hold && (f.now > hold || Math.abs(f.p - wasP) > 900)) { hold = 0; slot = '' } // it was the same song again
      wasP = f.p
      if (matter) return lines ? material(f, dt) : undefined
      if (page) {
        if (!lines) return
        page.fit(dt * 1000, f.due)
        if (f.bpm && Math.abs(f.bpm - tempo) > 3) page.tempo(tempo = f.bpm)
        return page.frame({ p: f.p, dt, playing: f.playing })
      }
      if (pause) dots.forEach((d, j) => { const v = clamp01((f.p - pause.t) / pause.d * 3 - j).toFixed(2); if (d.f !== v) d.style.setProperty('--f', d.f = v) }) // they fill up until the voice is back
      setVar('--kick', (f.kick * (S.punch ?? 0.7) > 0.001 ? f.kick : 0).toFixed(3))
      setVar('--phase', f.phase.toFixed(3)); setVar('--energy', f.energy.toFixed(2)); setVar('--chorus', (f.chorus || 0).toFixed(2))
      if (lines && !hold) {
        const s = slotAt(f.p), k = `${s.i}${s.gap ? 'g' : ''}`
        if (k !== slot) { slot = k; build(s.i, s.gap) }
      }
      loud += (f.energy - loud) * (1 - Math.exp(-dt * 1.2))
      for (const w of words) {
        const sung = f.p >= w.t, on = sung && f.p < w.t + w.d + 100 && !(f.p >= words[w.i + 1]?.t)
        if (sung !== w.sung) { w.sung = sung; w.el.classList.toggle('sung', sung) }
        if (on !== w.on) { w.on = on; w.el.classList.toggle('on', on) }
        const since = f.p - w.t // --hop: the moment it's sung (a held word stays up as long as it's held)
        put(w, '--hop', since > 0 && since < w.d + 260 ? (since < w.d ? out(since / 130) * (1 - 0.35 * soft(since / 420)) : 0.65 * (1 - soft((since - w.d) / 260))).toFixed(2) : null)
      }
      move(f); if (S.style === 'island') capsule(f, dt)
      if (f.beat !== lastBeat) {
        lastBeat = f.beat; hop = (hop + 1) % 3
        dots.forEach((d, j) => { d.classList.toggle('hop', j === hop) })
      }
      if (f.spectrum && S.style === 'island') bars.forEach((b, j) => b.style.setProperty('--b', (f.spectrum[j] || 0).toFixed(2)))
    }

    return {
      el: mg, set, message, frame, prepare,
      accent: c => { tones = Stage.tones(c); matter?.paint(tones, colours); setVar('--accent', tones.glow); setVar('--deep', `rgb(${tones.lit.map(v => Math.round(v * 255))})`); page?.paint(strip()) },
      /** The cover's four colours (Stage.palette), or null. */
      palette: p => { colours = p; matter?.paint(tones, colours) },
      parts: (...a) => { wound = a; matter?.wind(...a) },
      /** Next or back was pressed: the words leave now, without waiting for the player to answer. */
      skip() {
        if (!lines || hold) return
        hold = performance.now() + 1500; page?.sink(); nextEl.replaceChildren()
        if (matter) return matter.show({ blank: true, words: [], t: 0, d: 1 }, performance.now())
        if (cur) { const at = [cur.el.offsetLeft, cur.el.offsetTop, cur.el.offsetWidth]; cur.el.classList.add('out'); Object.assign(cur.el.style, { left: `${at[0]}px`, top: `${at[1]}px`, width: `${at[2]}px` }); cur.at = null; cur.next = { big: true, room: 300 }; gone.push(cur); cur = null; words = []; dots = [] }
      },
      get material() { return matter }, get ready() { return ready() },
      art: url => { cover = url; matter?.art(url); mg.classList.toggle('has-art', !!url); artEl.src = url || BLANK },
      track: d => { if (S.tag !== false) message(`${d.title}  ·  ${d.artist}`) },
      lyrics: data => { lines = data?.lines || null; plan(lines); timed = data?.kind === 'word'; slot = ''; hold = 0; mg.classList.toggle('empty', !lines); if (!lines) build(-1, true); page?.lyrics(lines, { timed }); if (matter) { matter.shown = false; matter.lyrics(lines, { timed }) } },
    }
  }

  // ---- colour: a cover keeps its own colour. Hue as printed, strength capped, and a grey cover stays grey. (OKLCH, so
  // every hue ends up equally light and stays readable.)
  const lin = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, gam = v => v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055
  function toLch(rgb) {
    const [r, g, b] = rgb.map(lin), l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)]
  }
  function fromLch(L, C, h) { // the strongest version of the colour that a screen can show
    for (; ; C -= 0.004) {
      const A = C * Math.cos(h), B = C * Math.sin(h), l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
      const c = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
      if (C <= 0 || c.every(v => v > -0.0005 && v < 1.0005)) return c.map(v => gam(Math.min(1, Math.max(0, v))))
    }
  }
  const css = c => '#' + c.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('')
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  const HOME = 0.62 // the hue (radians) of songs without a cover: the app's own warm red
  Stage.HOME = css(fromLch(0.80, 0.13, HOME))
  /** One colour in three uses: `lit` for sung words on the light page, `set` to tint the page, `glow` for words on dark. */
  Stage.tones = hex => {
    const [, C, h] = toLch(rgb(/^#[0-9a-f]{6}$/i.test(hex) ? hex : Stage.HOME)), grey = C < 0.035
    return { lit: grey ? [0.17, 0.18, 0.2] : fromLch(0.58, Math.min(0.21, C * 1.5), h), set: grey ? [0.925, 0.93, 0.935] : fromLch(0.944, Math.min(0.006, C * 0.05), h), glow: css(grey ? [0.96, 0.955, 0.94] : fromLch(0.82, Math.min(0.15, C * 1.15), h)) }
  }

  // the main colour of an album cover, light enough to read on dark
  Stage.vibrant = url => new Promise(done => {
    const img = new Image()
    img.onerror = () => done(null)
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 32
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, 32, 32)
      const px = g.getImageData(0, 0, 32, 32).data, bins = Array.from({ length: 18 }, () => ({ w: 0, x: 0, y: 0, c: 0 }))
      for (let i = 0; i < px.length; i += 4) {
        const [L, C, h] = toLch([px[i] / 255, px[i + 1] / 255, px[i + 2] / 255]); if (C < 0.04 || L < 0.2 || L > 0.96) continue
        const bin = bins[Math.floor((h + Math.PI) / (2 * Math.PI) * 17.999)], w = C * C
        bin.w += w; bin.x += Math.cos(h) * w; bin.y += Math.sin(h) * w; bin.c += C * w
      }
      const best = bins.reduce((a, b) => b.w > a.w ? b : a)
      done(best.w < 0.12 ? '#f5f4f0' : css(fromLch(0.82, Math.min(0.15, best.c / best.w * 1.1), Math.atan2(best.y, best.x))))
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
      while (top.length < 3) top.push(top[top.length - 1].map(v => Math.min(1, v * (top.length === 1 ? 0.7 : 1.35)))) // lighter and darker, never a hue the cover doesn't have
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
      return { t: t0, d: 6.4 * BEAT, text, fresh: i % 2 === 0, part: i >> 1, chorus: i > 1, words: ws.map(w => { const o = { t: t0 + span * k / n, d: span * syl(w) / n, w, sp: true }; k += syl(w); return o }) }
    }),
  }
  /** Lines that print these texts over and over, one word per beat: what the page shows when there are no lyrics. */
  Stage.titles = texts => {
    const say = texts.filter(Boolean), lines = []; let t = 1200
    for (let i = 0; i < 120; i++) { const ws = say[i % say.length].split(/\s+/).filter(Boolean).slice(0, 10); lines.push({ t, text: ws.join(' '), words: ws.map((w, j) => ({ w, t: t + j * 540, d: 400, sp: true })) }); t += (ws.length + 3) * 540 }
    return { lines, end: t }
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
  Object.assign(Stage, { clamp, mix, out, soft, spring, chance, plan, APART })
  window.Stage = Stage
})()
