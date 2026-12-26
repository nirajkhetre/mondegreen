// The hero is the app's own 3D lyric page (bounce.js, copied here by `npm run art`), singing a made-up song.
const calm = matchMedia('(prefers-reduced-motion: reduce)'), $ = s => document.querySelector(s)

function sing() {
  if (calm.matches) return // the still picture behind it is enough
  const canvas = $('#page'), hero = $('.hero'); let page
  const small = innerWidth < 700, max = small ? 6 : 9.6; try { page = Bounce(canvas, { max }) } catch {}
  if (!page) return // no WebGL2: the still picture stays
  const TEXT = ['I used to hum the parts I never knew', 'now every word comes floating into view', 'turn it up and let the chorus pull me through', 'singing out loud like every line was true']
  const BEAT = 60000 / 112, LINE = 7 * BEAT, syl = w => Math.max(1, (w.match(/[aeiouy]+/gi) || []).length)
  const lines = Array.from({ length: 240 }, (_, i) => {
    const text = TEXT[i % 4], ws = text.split(' '), n = ws.reduce((a, w) => a + syl(w), 0), t = 600 + i * LINE, span = 5 * BEAT; let k = 0
    return { t, d: span, text, words: ws.map(w => { const o = { t: t + span * k / n, d: span * syl(w) / n * 0.96, w, sp: true }; k += syl(w); return o }) }
  })
  page.lyrics(lines, { bpm: 112, timed: true })
  const frame = () => { // the words fill the room below the text, whatever the window's shape
    const W = canvas.clientWidth, H = canvas.clientHeight, a = W / H, top = ($('.lead').offsetHeight + 8) / H, room = 1 - top - 62 / H
    page.look({ x: 0, pitch: 50, dist: 20, turn: 0, aimZ: -0.55, zoom: Math.min((small ? 35 : 30.5) / max * Math.max(a, 1.45), room / 0.1 / Math.min(1, a / 1.45)), panX: 0, panY: 1 - 2 * (top + room * 0.52), far: small ? 3 : 2.7 }, true)
  }
  let from = 0, was = 0, seen = true, busy = 0, at = 0, heavy = 0
  page.scale = Math.min(1, 1.6 / devicePixelRatio); page.aa = 2 // both go down by themselves where it's too much
  const draw = now => {
    busy = 0
    if (!seen || document.hidden) return
    const ms = was ? now - was : 16, dt = Math.min(0.25, ms / 1000); page.fit(Math.min(199, ms)); was = now
    heavy = ms > 45 && ms < 400 ? heavy + 1 : Math.max(0, heavy - 1)
    if (heavy > 90) { canvas.remove(); $('#hint').hidden = true; return } // too much for this computer: the still picture takes over
    from ||= now; at = now - from
    if (at > 239 * LINE) from = now
    page.frame({ p: at, dt, playing: true })
    if (page.on && !canvas.classList.contains('on')) { canvas.classList.add('on'); $('#hint').hidden = false }
    go()
  }
  const go = () => { busy ||= requestAnimationFrame(draw) }
  frame(); addEventListener('resize', () => { frame(); go() }); document.addEventListener('visibilitychange', () => { was = performance.now(); go() })
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; was = performance.now(); go() }).observe(hero)
  const spot = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] }
  canvas.addEventListener('pointermove', e => { const [u, v] = spot(e); if (e.pointerType === 'mouse') page.lean(u * 2 - 1, v * 2 - 1); page.hot = page.at(u, v); canvas.style.cursor = page.hot ? 'pointer' : '' })
  canvas.addEventListener('pointerleave', () => { page.lean(0, 0); page.hot = null })
  canvas.addEventListener('click', e => { const w = page.at(...spot(e)); if (w) from = performance.now() - w.t + 60 })
}
document.fonts.load('800 80px Anybody').finally(sing)

// films play only while you can see them; with fewer animations asked for, they wait for a click
const near = new IntersectionObserver(es => es.forEach(({ target: v, isIntersecting }) => {
  if (!isIntersecting) return v.pause()
  if (calm.matches) { if (!v.src) { v.controls = true; v.preload = 'metadata'; v.src = v.dataset.src } return }
  if (!v.src) v.src = v.dataset.src
  v.play().catch(() => {})
}), { rootMargin: '120px' })
document.querySelectorAll('video').forEach(v => near.observe(v))

const tabs = $('#tabs'), thumb = tabs.querySelector('i'), all = [...tabs.querySelectorAll('button')]
const slide = b => { thumb.style.width = `${b.offsetWidth}px`; thumb.style.transform = `translateX(${b.offsetLeft}px)` }
function show(b) {
  all.forEach(x => { x.setAttribute('aria-selected', x === b); x.tabIndex = x === b ? 0 : -1 }); slide(b); $('#line').textContent = b.dataset.line
  tabs.scrollTo({ left: b.offsetLeft - tabs.clientWidth / 2 + b.offsetWidth / 2, behavior: calm.matches ? 'auto' : 'smooth' })
  const old = $('.screen video'), v = old.cloneNode(); near.unobserve(old); v.removeAttribute('src')
  v.poster = `img/scenes/${b.dataset.scene}.jpg`; v.dataset.src = `img/scenes/${b.dataset.scene}.mp4`; v.setAttribute('aria-label', `The ${b.textContent} scene`); v.style.opacity = 0
  $('.screen').querySelectorAll('video').forEach(x => x !== old && x.remove()); $('.screen').append(v); near.observe(v)
  requestAnimationFrame(() => requestAnimationFrame(() => { v.style.opacity = ''; setTimeout(() => { old.pause(); old.remove() }, 520) }))
}
all.forEach((b, i) => { b.tabIndex = i ? -1 : 0; b.onclick = () => show(b); b.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = all[(i + d + all.length) % all.length]; n.focus(); show(n) } } })
slide(all[0]); document.fonts.ready.then(() => slide(all.find(b => b.ariaSelected === 'true') || all[0])); addEventListener('resize', () => slide(all.find(b => b.ariaSelected === 'true')))
