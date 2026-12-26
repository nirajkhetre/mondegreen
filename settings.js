// The window: one 3D page (bounce.js) behind five views. Now shows the song being sung; Look and Place travel to a
// display lying on the same page, where the real overlay plays live; Timing goes down next to the ball.
// Every control applies to the overlay on the desktop at once.
const { LOOKS, SCENES } = require('./looks')
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)]
const set = patch => ipcRenderer.send('set', patch)
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e }
const page = Bounce($('#page'))
const stage = Stage($('#fit>div'))
const SWATCHES = ['#f5f4f0', '#ff9d8a', '#f2b45c', '#9fd07f', '#7fcfc6', '#8fbcf5', '#bda9f2']
let S, displays = [], view = '', kind = 'desk', accent = Stage.HOME, placing = false

// ---- where the camera stands for each view ----
const CAMERA = {
  now: { x: 0, pitch: 47, dist: 20, turn: 0, aimZ: -1.5, zoom: 4.25, panX: 0, panY: -0.02, far: 5 },
  look: { x: 19, pitch: 90, dist: 24, turn: 0, aimZ: -1.2, zoom: 4, panX: 0, panY: 0.2 },
  place: { x: 19, pitch: 90, dist: 24, turn: 0, aimZ: -1.2, zoom: 4, panX: 0, panY: 0.2 },
  timing: { x: 0, pitch: 27, dist: 17, turn: -20, aimZ: -0.9, zoom: 4.0, panX: 0, panY: 0.02, far: 2.9 },
  options: { x: 0, pitch: 58, dist: 27, turn: 12, aimZ: -1, zoom: 4, panX: 0.62, panY: -0.42, far: 2.4 },
}
const VIEWS = Object.keys(CAMERA)
const flat = () => view === 'look' || view === 'place' // straight down on the display
function go(v, jump) {
  if (v === view) return
  view = v
  $$('section').forEach(s => s.classList.toggle('on', s.id === v))
  $$('nav button').forEach(b => { const on = b.dataset.view === v; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; if (on) Object.assign($('nav i').style, { width: `${b.offsetWidth - 32}px`, transform: `translateX(${b.offsetLeft + 16}px)` }) })
  document.body.classList.toggle('placing', v === 'place')
  if (page) page.hot = null
  document.body.style.cursor = ''
  if (flat()) page?.lean(0, 0)
  page?.look(CAMERA[v], jump); aim(); room(); thumbs()
}
// the display fills the room there is between the top bar and the controls
function aim() {
  if (!page) return
  if (!flat()) return page.look({ zoom: CAMERA[view].zoom * Math.min(1, (innerHeight - 280) / 480) }) // text keeps its size in a small window, so the words make room
  const W = innerWidth, H = innerHeight, d = display(), top = view === 'look' ? 122 : 92, bottom = 226, h = Math.min(H - top - bottom, (W - 128) * d.h / d.w)
  const k = Math.min(1, W / H / 1.45), one = 24 - 0.3 // distance from the lens to the glass
  page.look({ zoom: h / H * 2 * one / page.screen.h / k, panY: 1 - (top + h / 2) / H * 2, aimZ: page.screen.z })
  const w = h * d.w / d.h
  for (const [n, v] of [['--dl', (W - w) / 2], ['--dw', w], ['--db', top + h - 60 + 24]]) document.documentElement.style.setProperty(n, `${Math.round(v)}px`)
}

// ---- the display ----
const display = () => displays[S?.display] || displays[0] || { w: 1920, h: 1080 }
const desk = $('#desk')
/** Lay the desk exactly over the four corners of the 3D glass (a projective map from its own rectangle). */
function lay(q) {
  desk.style.visibility = q ? 'visible' : 'hidden'
  if (!q) return
  const W = innerWidth, H = innerHeight, w = desk.offsetWidth, h = desk.offsetHeight
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q.map(([x, y]) => [x * W, y * H])
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3, det = dx1 * dy2 - dx2 * dy1
  const g = (dx3 * dy2 - dx2 * dy3) / det, k = (dx1 * dy3 - dx3 * dy1) / det
  const m = [(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w, (x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1]
  const t = `matrix3d(${m.map(v => +v.toFixed(7)).join()})`
  if (lay.last === t) return
  lay.last = t; desk.style.transform = t
}
if (page) page.onscreen = lay
/** The overlay's box on the desk, worked out as the real one is (main.js), and the desk's zoom: close for Look, whole for Place. */
function room() {
  if (!S) return
  const d = display(), H = d.h - 48, w = Math.min(d.w - 8, 1120 * S.size), h = Math.min(H - 8, 330 * S.size), clamp = (v, a, b) => Math.max(a, Math.min(b, v))
  const x = clamp(S.x * d.w - w / 2, 0, d.w - w), y = clamp(S.y * H - h / 2, 0, H - h)
  Object.assign($('#fit').style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` })
  $('#fit>div').style.transform = `scale(${S.size})`; $('#fit>div').style.width = `${w / S.size}px`; $('#fit>div').style.height = `${h / S.size}px`
  Object.assign($('#guide').style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` })
  const k = view === 'look' ? Math.max(1, d.w * 0.86 / w) : 1, tx = clamp(d.w / 2 - (x + w / 2) * k, d.w - d.w * k, 0), ty = clamp(d.h / 2 - (y + h / 2) * k, d.h - d.h * k, 0)
  $('#room').style.transform = `translate(${tx}px,${ty}px) scale(${k})`
}
// what's behind the lyrics: a wallpaper in the cover's colours, a document, code
for (const [i, w] of [1, 92, 98, 71, 0, 95, 88, 97, 40, 0, 93, 96, 62].entries()) $('.sheet').append(el('i', { style: i ? `width:${w}%;${w ? '' : 'background:none'}` : '' }))
for (const [ind, ...ws] of [[0, 9, 15], [0, 7, 22, 8], [1, 12, 18, 6], [1, 8, 30], [2, 10, 14, 20], [2, 24], [1, 5], [0, 4], [0, 0], [0, 11, 19], [1, 16, 9, 12], [1, 7, 26], [2, 13, 21], [1, 5], [0, 4], [0, 8, 12, 17]])
  $('.back.code').append(el('div', { style: `display:flex;gap:12px;padding-left:${ind * 34}px` }, ...ws.map((w, j) => el('i', { style: `width:${w}%;opacity:${[.9, .55, .75][j % 3]}` }))))

// ---- pill choices: one white thumb that slides to the chosen one ----
function thumbs() {
  for (const g of $$('.seg')) {
    const on = g.querySelector('[aria-checked=true]'), t = g.querySelector('.thumb')
    if (!g.offsetWidth) continue
    Object.assign(t.style, on ? { width: `${on.offsetWidth}px`, transform: `translateX(${on.offsetLeft}px)`, opacity: 1 } : { opacity: 0 })
  }
}
const choose = (group, test) => $$(`${group}>button`).forEach(b => { const on = test(b); b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1 })
addEventListener('keydown', e => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], g = document.activeElement?.closest?.('.seg,nav')
  if (step && g) { const all = [...g.querySelectorAll('button')], b = all[(all.indexOf(document.activeElement) + step + all.length) % all.length]; b.focus(); b.click(); e.preventDefault() }
  if (e.key === 'Escape') ipcRenderer.send('close-prefs')
  if (view === 'now' && document.activeElement?.tagName !== 'BUTTON' && !document.activeElement?.closest?.('.scrub')) {
    if (e.key === ' ') { deck.press('toggle'); e.preventDefault() }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') deck.step(e.key === 'ArrowRight' ? 5 : -5)
  }
})

// ---- the song on the page ----
const live = Live({
  reports: false, // the overlay owns reports, nudges and taps; this window only shows
  settings: s => { S = s; render() },
  accent: c => { accent = c; paint() },
  palette: () => paint(),
  track: () => { song(); info() },
  lyrics: () => { song(); info() },
  art: () => info(),
  state: () => deck.state(),
  skip: dir => { page?.sink(); leave(dir) },
  wake: () => wake(),
})
const deck = Deck($('#deck'), live)
let clock = null // set while the page shows something that isn't synced to a song: titles, or a hint
/** With lyrics, the page sings them. Without, it prints the title over and over, and the ball keeps time on it. */
function song() {
  const np = live.np
  const d = live.demo ? Stage.demo : live.data
  if (d?.lines) { clock = null; return page?.lyrics(d.lines, { timed: d.kind === 'word' }) }
  const text = !np.title ? ['play a song', 'on Spotify', 'or YouTube'] : live.data === undefined ? [np.title] : [np.title, np.artist].filter(Boolean)
  clock = { ...Stage.titles(text), at: performance.now() }
  page?.lyrics(clock.lines, { timed: false })
}
// the song's name and cover leave the way you skipped, and the next ones come in from the other side
const card = $('#song'); let named = null, going = 0
function leave(dir) {
  card.style.setProperty('--dir', dir === 'prev' ? -1 : 1); card.classList.add('out')
  clearTimeout(going); going = setTimeout(() => card.classList.remove('out'), 1500) // it was the same song again
}
function picture(url) {
  const [a, b] = $$('.pic img'), up = a.classList.contains('on') ? a : b, down = up === a ? b : a
  $('.pic').classList.toggle('none', !url)
  if (!url || up.src === url) return url || up.classList.remove('on')
  down.onload = () => { down.classList.add('on'); up.classList.remove('on') }
  down.src = url
}
function info() {
  const np = live.np, d = live.data, t = np.title || (live.demo ? 'Demo song' : ''), i = live.info || {}
  const write = () => {
    $('#npTitle').textContent = t || 'Nothing playing yet'
    $('#npArtist').textContent = !t ? 'Start a song and the words appear here.' : np.artist || ''
    $('#npFacts').textContent = !t ? '' : [np.album || i.album, i.year, d === undefined && !live.demo ? 'finding the lyrics' : i.instrumental ? 'instrumental' : d === null ? 'no synced lyrics' : d?.kind === 'line' ? 'timed by line' : ''].filter((x, j, all) => x && x !== t && all.indexOf(x) === j).join('  ·  ')
    card.title = [i.genre, i.track && i.tracks > 1 && `track ${i.track} of ${i.tracks}`, i.credits?.written && `written by ${i.credits.written.join(', ')}`, i.credits?.produced && `produced by ${i.credits.produced.join(', ')}`, d?.source && `lyrics from ${d.source}, timed by ${d.kind}`].filter(Boolean).join('\n')
  }
  const key = live.key || t
  if (named !== null && key !== named) { // the old name has left (or leaves now); then the new one arrives
    if (!card.classList.contains('out')) leave('next')
    clearTimeout(going)
    going = setTimeout(() => { info.last(); card.classList.add('in'); card.classList.remove('out'); void card.offsetWidth; card.classList.remove('in') }, 170)
  } else if (!card.classList.contains('out')) write()
  info.last = write; named = key
  picture(live.art); deck.state()
  $('#tapHelp').textContent = live.np.title && d?.lines ? 'Press Tap the moment you hear a line start. It’s remembered for this song.' : 'Play a song with lyrics, then press Tap the moment you hear a line start.'
  stage.art(live.art); dots()
}
function paint() {
  const t = Stage.tones(accent), p = live?.palette
  page?.paint({ lit: t.lit, set: t.set })
  document.documentElement.style.setProperty('--lit', `rgb(${t.lit.map(v => Math.round(v * 255))})`)
  const wall = (p ? p.slice(1) : [[0.36, 0.40, 0.47], [0.52, 0.47, 0.50], [0.27, 0.31, 0.37]]).map(c => `rgb(${c.map(v => Math.round(Math.min(1, v * 0.85 + 0.05) * 255))})`)
  wall.forEach((c, i) => $('.back.wall').style.setProperty(`--w${i + 1}`, c))
  stage.accent(accent)
}

// ---- every setting, shown ----
function render() {
  if (!S) return
  dress()
  choose('#looks', b => b.dataset.look === S.style); choose('#scenes', b => b.dataset.scene === S.scene)
  choose('#ears', b => +b.dataset.delay === S.delay); choose('#hides', b => +b.dataset.hide === S.hideAfter); choose('#rates', b => +b.dataset.fps === (S.fps || 60))
  for (const [id, v] of [['size', S.size], ['punch', S.punch], ['delay', S.delay]]) { const e = $('#' + id); if (document.activeElement !== e || !e.matches(':active')) e.value = v; e.style.setProperty('--p', `${(v - e.min) / (e.max - e.min) * 100}%`) }
  $('#sizeV').textContent = `${Math.round(S.size * 100)}%`; $('#delayV').textContent = `${S.delay} ms`
  $$('[data-opt]').forEach(b => b.checked = !!S[b.dataset.opt])
  const o = S.offsets?.[live?.key] || 0
  $('#off').textContent = o ? `${(Math.abs(o) / 1000).toFixed(1)} s ${o > 0 ? 'earlier' : 'later'}` : 'As timed'
  names(); dots(); room(); thumbs()
}
const dress = () => stage.set({ ...S, tag: false })
function names() {
  const [n, about] = kind === 'full' ? SCENES[S.scene] || SCENES.page : LOOKS[S.style] || LOOKS.bounce
  $('#lookName').textContent = n; $('#lookAbout').textContent = about
  $('#looks').hidden = kind === 'full'; $('#scenes').hidden = $('#go2').hidden = kind !== 'full'; $('#deskSide').hidden = kind === 'full'
  desk.classList.toggle('scenes', kind === 'full' && view === 'look')
  if (kind === 'full') $('#shot').src = `assets/scenes/${S.scene in SCENES ? S.scene : 'page'}.jpg`
  choose('#kind', b => b.dataset.kind === kind)
}
for (const [k, [n]] of Object.entries(LOOKS)) $('#looks').append(el('button', { textContent: n, role: 'radio', onclick: () => set({ style: k }) }))
Object.keys(LOOKS).forEach((k, i) => { $$('#looks>button')[i].dataset.look = k })
for (const [k, [n]] of Object.entries(SCENES)) { const b = el('button', { textContent: n, role: 'radio', onclick: () => set({ scene: k }) }); b.dataset.scene = k; $('#scenes').append(b) }

// colour: from the cover, or one of a few that sit well on anything, or any
const swatches = {}
{
  const add = (key, title, style, click) => { const b = el('button', { title, ariaLabel: title, onclick: click }); b.style.setProperty('--c', style); $('#colors').append(b); return swatches[key] = b }
  add('art', 'From the album cover', '#c9ced4', () => set({ colors: 'art' })).classList.add('art')
  for (const c of SWATCHES) add(c, 'Always this colour', c, () => set({ colors: 'fixed', accent: c }))
  const inp = el('input', { type: 'color', oninput: () => set({ colors: 'fixed', accent: inp.value }) }); swatches.any = el('label', { title: 'Any colour' }, inp); $('#colors').append(swatches.any)
  for (const [k, title, c] of [['wall', 'Wallpaper', 'linear-gradient(135deg,#7d8694,#b59f9a)'], ['doc', 'A document', '#fff'], ['code', 'Code', '#1b1e24']]) {
    const b = el('button', { title, ariaLabel: title, onclick: () => { $$('.back').forEach(x => x.classList.toggle('on', x.classList.contains(k))); $$('#backs button').forEach(x => x.classList.toggle('on', x === b)) } })
    b.style.background = c; b.classList.toggle('on', k === 'wall'); $('#backs').append(b)
  }
}
function dots() {
  if (!S) return
  const fixed = S.colors !== 'art', known = SWATCHES.includes(S.accent)
  for (const [k, b] of Object.entries(swatches)) b.classList.toggle('on', k === 'art' ? !fixed : fixed && (k === 'any' ? !known : S.accent === k))
  swatches.art.style.backgroundImage = live?.art ? `url("${live.art}")` : ''
}

// ---- controls ----
$$('nav button').forEach(b => b.onclick = () => go(b.dataset.view))
$$('#kind button').forEach(b => b.onclick = () => { kind = b.dataset.kind; names(); thumbs() })
for (const id of ['size', 'punch', 'delay']) $('#' + id).oninput = e => set({ [id]: +e.target.value })
$$('[data-delay]').forEach(b => b.onclick = () => set({ delay: +b.dataset.delay }))
$$('[data-hide]').forEach(b => b.onclick = () => set({ hideAfter: +b.dataset.hide }))
$$('[data-fps]').forEach(b => b.onclick = () => set({ fps: +b.dataset.fps }))
$$('[data-opt]').forEach(b => b.onchange = () => set({ [b.dataset.opt]: b.checked }))
$$('[data-nudge]').forEach(b => b.onclick = () => ipcRenderer.send('nudge', -b.dataset.nudge))
$('#off').onclick = () => { const o = S.offsets?.[live.key] || 0; if (o) ipcRenderer.send('nudge', -o) }
$('#tap').onclick = e => { ipcRenderer.send('tap'); const b = e.currentTarget; b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit') }
$('#go').onclick = $('#go2').onclick = () => ipcRenderer.send('listen', true)
$('#hand').onclick = () => ipcRenderer.send('move', !placing)
$('#close').onclick = () => ipcRenderer.send('close-prefs')
$('#min').onclick = () => ipcRenderer.send('min-prefs')
ipcRenderer.on('moving', (_, on) => { placing = on; $('#hand').textContent = on ? 'Done placing' : 'Place it on the real screen' })

// drag the lyrics around the display; they catch on the middle
const glass = $('#glass'); let grip = null
const at = e => { const d = display(); return [e.offsetX / d.w, e.offsetY / (d.h - 48)] }
glass.onpointerdown = e => { if (view !== 'place') return; const [x, y] = at(e), g = $('#guide'), inside = Math.abs(e.offsetX - g.offsetLeft - g.offsetWidth / 2) < g.offsetWidth / 2 && Math.abs(e.offsetY - g.offsetTop - g.offsetHeight / 2) < g.offsetHeight / 2; grip = inside ? [S.x - x, S.y - y] : [0, 0]; glass.setPointerCapture(e.pointerId); glass.classList.add('drag'); if (!inside) drag(e) }
glass.onpointermove = e => grip && drag(e)
glass.onpointerup = glass.onpointercancel = () => { grip = null; glass.classList.remove('drag'); $$('.snapline').forEach(l => l.classList.remove('on')) }
function drag(e) {
  const [x, y] = at(e), snap = v => Math.abs(v - 0.5) < 0.025 ? 0.5 : Math.round(Math.min(0.97, Math.max(0.03, v)) * 1000) / 1000, X = snap(x + grip[0]), Y = snap(y + grip[1])
  $('.snapline.v').classList.toggle('on', X === 0.5); $('.snapline.h').classList.toggle('on', Y === 0.5)
  Object.assign(S, { x: X, y: Y }); room(); set({ x: X, y: Y })
}

// ---- the loop: 60 a second in front, 30 behind another window, nothing when it can't be seen ----
let last = 0, tempo = 0
const wake = Pace(tick)
document.addEventListener('visibilitychange', () => { live.listen(!document.hidden); wake() })
function tick(now, T, due) {
  if (!S || document.hidden) return 0
  const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now
  const f = live.frame(now, { wantSpectrum: S.style === 'wave' || S.style === 'island' })
  if (page) {
    page.fit(dt * 1000, due)
    if (f.bpm && Math.abs(f.bpm - tempo) > 3) page.tempo(tempo = f.bpm)
    const held = clock ? null : deck.held // while the scrubber is dragged, the page goes along
    const p = clock ? (now - clock.at) % clock.end : held !== null ? held + f.p - live.pos : f.p, idle = clock && !live.np.title
    page.frame({ p, dt, playing: idle || f.playing })
  }
  if (flat()) {
    if (kind === 'desk' || view === 'place') stage.frame({ ...(live.data?.lines && f.playing ? f : Stage.demoFrame(now)), due })
  } else if (view === 'now') deck.frame()
  return !document.hasFocus() ? 30 : view === 'now' ? 120 : 60
}
// in the preview, the song itself when it's playing, else the demo song
let feeding = null
setInterval(() => { const want = live.data?.lines && live.np.playing ? live.data : Stage.demo; if (want !== feeding) { feeding = want; stage.lyrics(want) } }, 400)
// on the Now page the words themselves are buttons: click one and the song goes there
const word = e => view === 'now' && !clock && live.np.can?.seek !== false && live.np.dur && e.target === page?.canvas ? page.at(e.clientX / innerWidth, e.clientY / innerHeight) : null
addEventListener('pointermove', e => { if (page && view === 'now') { page.hot = word(e); document.body.style.cursor = page.hot ? 'pointer' : '' } })
addEventListener('pointerdown', e => { const w = e.button === 0 && word(e); if (w) ipcRenderer.send('control', `seek ${Math.max(0, Math.round(w.t - (S.offsets?.[live.key] || 0) - 60))}`) })
addEventListener('pointermove', e => flat() || page?.lean((e.clientX / innerWidth - 0.5) * -5, (e.clientY / innerHeight - 0.5) * 3)) // the page leans a little toward the mouse
addEventListener('resize', () => { aim(); room(); thumbs(); deck.resize() })

ipcRenderer.invoke('get').then(r => {
  displays = r.displays
  const d = display(); desk.style.width = `${d.w}px`; desk.style.height = `${d.h}px`
  if (page) Object.assign(page.screen, d.w / d.h > 12.8 / 7.2 ? { w: 12.8, h: 12.8 * d.h / d.w } : { w: 7.2 * d.w / d.h, h: 7.2 })
  displays.forEach(d => { const b = el('button', { textContent: d.primary ? 'Main screen' : `Screen ${d.i + 1}`, role: 'radio', onclick: () => set({ display: d.i }) }); b.dataset.i = d.i; $('#displays').append(b) })
  $('#displays').hidden = displays.length < 2; choose('#displays', b => +b.dataset.i === S?.display)
  go(process.argv.find(a => a.startsWith('--view='))?.slice(7) || 'now', true); song(); info(); paint(); page?.settle(); render(); wake()
  document.fonts.ready.then(() => { song(); page?.settle(); thumbs() })
})
