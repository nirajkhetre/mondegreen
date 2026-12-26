// Full screen, for when the music is the only thing on. Page and Night are the 3D page itself (bounce.js), Liquid, Rain,
// Sunlight and Record are drawn by matter.js, and the rest (scenes.js) are a room around the same lyric stage the overlay
// uses. The controls show when the mouse moves.
const { SCENES: NAMES } = require('./looks')
const $ = s => document.querySelector(s)
const body = document.body, root = document.documentElement
const stage = Stage($('#stage')), ORDER = Object.keys(NAMES)
let page = null, scene = '', cur = {}, words = true
let clock = null, tempo = 0 // clock: set while the screen shows something that isn't synced to a song

const live = Live({
  reports: false, // the overlay reports state and owns nudge/tap; this window only draws
  settings: s => { setScene(s.scene || 'page', false); if (live.demo) { stage.lyrics(Stage.demo); body.classList.remove('nolyrics') } },
  accent: c => { root.style.setProperty('--accent', c); root.style.setProperty('--glow', Stage.tones(c).glow); stage.accent(c); paint(c) },
  palette: p => stage.palette(p),
  track: d => { stage.palette(null); title(d); setArt(document, null); stage.art(null); print() },
  lyrics: () => { print(); stage.parts(live.parts, live.np.dur) },
  art: url => { setArt(document, url); stage.art(url); cur.art?.(url) },
  state: () => deck.state(),
  skip: () => { page?.sink(); stage.skip() },
  message: (t, ms) => toast(t, ms),
  wake: () => wake(),
})
const deck = Deck($('#deck'), live)

function paint(c) {
  const t = Stage.tones(c), glow = [1, 3, 5].map(i => parseInt(t.glow.slice(i, i + 2), 16) / 255)
  page?.paint(scene === 'night' ? { set: [0.085, 0.09, 0.102], plain: [0.6, 0.61, 0.64], lit: glow, ball: [0.5, 0.51, 0.53], warm: [0.6, 0.62, 0.7] }
    : { set: t.set, plain: [0.97, 0.97, 0.975], lit: t.lit, ball: [0.08, 0.09, 0.1], warm: [0.75, 0.78, 0.86] })
}
function title(d) {
  const t = d.title || (live.demo ? 'Demo song' : 'Nothing playing yet'), a = d.title ? d.artist : live.demo ? 'mondegreen' : 'Start a song on Spotify or YouTube'
  for (const [b, s] of [['#title b', '#title span'], ['#big b', '#big span']]) { $(b).textContent = t; $(s).textContent = a }
  cur.title?.({ title: t, artist: a })
}
/** What's on the screen: the lyrics, or the song's name over and over when there are none (or they're switched off). */
function print() {
  const d = live.demo ? Stage.demo : live.data, np = live.np, sing = d?.lines && words, s = SCENES[scene]
  body.classList.toggle('nolyrics', !sing)
  if (sing) clock = null
  else { clock = Stage.titles(np.title ? [np.title, np.artist] : live.demo ? ['Demo song'] : ['play a song', 'on Spotify', 'or YouTube']); clock.at = performance.now() }
  if (s?.bounce) page.lyrics(sing ? d.lines : clock.lines, { timed: sing && d.kind === 'word' })
  else stage.lyrics(sing ? d : s?.matter ? { kind: 'line', lines: clock.lines } : null)
}

// ---- scenes ----
/** One scene melts into the next. The old one stays until the new one can show its line. */
async function setScene(name, save = true) {
  if (!SCENES[name]) name = 'page'
  const mine = ++going, s = SCENES[name]
  if (!scene || name === scene || document.hidden || !document.startViewTransition || (s.bounce && SCENES[scene].bounce)) return change(name, save) // on the page itself, night simply falls
  thumb(name)
  if (s.bounce) { paper(); while (page && !page.up) await new Promise(r => setTimeout(r, 16)) } else await stage.prepare(`fs-${name}`)
  if (mine !== going) return // another one was picked meanwhile
  melting?.skipTransition()
  const t = melting = document.startViewTransition(() => { change(name, save); for (let i = 0; i < 9 && (i < 2 || !(SCENES[scene].bounce ? page.on : stage.ready)); i++) draw(performance.now()) })
  t.ready.catch(() => {}); t.finished.finally(() => { if (melting === t) melting = null })
}
let melting = null, going = 0
/** The 3D page, made when it's first needed. */
function paper() { if (!page && (page = Bounce($('#page'), { max: 12.2 }))) { paint(live.accent); page.look({ pitch: 46, dist: 20, aimZ: -1.45, zoom: 5.5, panY: -0.02, far: 4.2 }, true) } return page }
function change(name, save) {
  let s = SCENES[name]
  if (s.bounce && !paper()) s = SCENES[name = 'mono'] // no WebGL here
  if (name !== scene) {
    const from = SCENES[scene]; scene = name; body.dataset.scene = name
    body.classList.toggle('light', !!s.light); body.classList.toggle('bounce', !!s.bounce); body.classList.toggle('matter', !!s.matter)
    $('#page').classList.toggle('on', !!s.bounce)
    page?.night(name === 'night' ? 1 : 0, !from?.bounce); paint(live.accent)
    $('#props').replaceChildren(); cur = s.mount?.($('#props')) || {}
    show(); print(); stage.parts(live.parts, live.np.dur)
    title(live.np || {}); setArt(document, live.art); cur.art?.(live.art)
    if (s.bounce && !from?.bounce) page.settle()
    if (save) toast(NAMES[name][1])
  } else show()
  thumb()
  if (save) ipcRenderer.send('set', { scene: name })
  wake(true)
}
function show() {
  stage.set({ ...live.S, style: `fs-${scene}`, x: 0.5, y: 0.5, next: true, tag: false })
  $('#words button').textContent = words ? 'Hide lyrics' : 'Show lyrics'
}
function lyrics() { words = !words; show(); print(); thumb(); wake() }
for (const k of ORDER) { const b = document.createElement('button'); b.textContent = NAMES[k][0]; b.dataset.scene = k; b.setAttribute('role', 'radio'); b.title = NAMES[k][1]; b.onclick = () => setScene(k); $('#scenes').append(b) }
function thumb(picked = scene) {
  root.style.setProperty('--barw', `${$('.bar').offsetWidth}px`)
  for (const b of document.querySelectorAll('#scenes button')) {
    const on = b.dataset.scene === picked; b.classList.toggle('on', on); b.setAttribute('aria-checked', on)
    if (on) Object.assign($('#scenes .thumb').style, { width: `${b.offsetWidth}px`, translate: `${b.offsetLeft}px` })
  }
}
document.fonts.ready.then(() => { if (scene) { show(); print() } })
addEventListener('resize', () => { deck.resize(); if (scene) { show(); thumb() } })

// ---- controls, keys, short messages ----
let awakeT, toastT
function awake() { body.classList.add('awake'); clearTimeout(awakeT); awakeT = setTimeout(() => { if (deck.held === null) body.classList.remove('awake'); else awake() }, 2600) }
addEventListener('mousemove', awake); awake()
$('#words button').onclick = lyrics
$('#leave').onclick = () => ipcRenderer.send('listen', false)
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(), go = d => setScene(ORDER[(ORDER.indexOf(scene) + d + ORDER.length) % ORDER.length])
  if (k === 'escape') ipcRenderer.send('listen', false)
  else if (k === 'tab') return awake()
  else if (e.target.tagName === 'BUTTON' && (k === ' ' || k === 'enter')) return awake()
  else if (k === ' ') deck.press('toggle')
  else if (k === 'arrowright' || k === 'arrowleft') { const d = k === 'arrowright' ? 1 : -1; if (e.shiftKey) deck.press(d > 0 ? 'next' : 'prev'); else { deck.step(5 * d); awake() } }
  else if (ORDER[k - 1]) setScene(ORDER[k - 1])
  else if (k === 's') go(1)
  else if (k === 'l') lyrics()
  else return
  e.preventDefault()
})
function toast(t, ms = 2200) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), ms) }

// ---- the loop: as smooth as the screen can show, unless this computer can't keep up; 20 a second once it's paused ----
let last = 0
const wake = Pace(draw)
function draw(now, T, due) {
  if (!live.S || !scene) return 0
  const dt = Math.min(100, now - (last || now)) / 1000, s = SCENES[scene]; last = now
  let f = live.frame(now)
  live.listen(!f.paused)
  if (clock) f = { ...f, p: (now - clock.at) % clock.end, playing: f.playing || !live.np.title, paused: f.paused && !!live.np.title }
  else if (deck.held !== null) f.p += deck.held - live.pos // while the scrubber is dragged, the words go along
  if (s.bounce) {
    page.fit(dt * 1000, due)
    if (f.bpm && Math.abs(f.bpm - tempo) > 3) page.tempo(tempo = f.bpm)
    page.lean(2.5 * Math.sin(now / 9000), 1.5 * Math.sin(now / 13000)) // the camera is never quite still
    page.frame({ p: f.p, dt, playing: f.playing })
  } else { stage.frame({ ...f, due }); cur.update?.({ dt, energy: f.energy }) }
  if (body.classList.contains('awake')) deck.frame()
  return f.paused && f.pausedFor > 3500 && !body.classList.contains('awake') ? 20 : 120
}
title({}); deck.state()
