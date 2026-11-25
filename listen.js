// Listen mode: full screen, for when the music is the only thing on. A scene (scenes.js) paints a world from the
// album cover and moves it on the beat clock; its objects (cassette, crowd, planet...) react to the same clock;
// the shared stage sets the lyrics in that scene's type. The HUD shows on mouse move.
const $ = s => document.querySelector(s)
const body = document.body
const gl = Scenes($('#gl'))
const stage = Stage($('#stage'))
const ORDER = Object.keys(SCENES)
const MODES = ['lines', 'word', 'off']
const mmss = ms => `${Math.floor(Math.max(0, ms) / 60000)}:${String(Math.floor(Math.max(0, ms) / 1000) % 60).padStart(2, '0')}`
let scene = '', cur = {}, mode = null // null: each scene's own default (big word for Rave and Arena, lines elsewhere)
let target = [[0.06, 0.05, 0.12], [0.95, 0.4, 0.6], [0.4, 0.5, 1], [1, 0.8, 0.4]], colors = target.map(c => [...c])

const live = Live({
  reports: false, // the overlay reports state and owns nudge/tap; this window only draws
  settings: s => { setScene(s.scene || 'aurora', false); if (live.demo) { stage.lyrics(Stage.demo); body.classList.remove('nolyrics') } },
  accent: c => { document.documentElement.style.setProperty('--accent', c); stage.accent(c); if (!live?.palette) target = fromAccent(c) },
  track: d => { stage.lyrics(null); title(d); body.classList.add('nolyrics') },
  lyrics: data => { stage.lyrics(data); body.classList.toggle('nolyrics', !data) },
  art: url => { setArt(document, url); cur.art?.(url) },
  palette: p => { target = p },
  message: (t, ms) => toast(t, ms),
  wake: () => wake(),
})

// a palette from the accent alone, for covers without strong colours (or before the cover arrives)
function fromAccent(c) {
  const g = document.createElement('canvas').getContext('2d'); g.fillStyle = c
  const h = g.fillStyle, rgb = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
  return [rgb.map(v => v * 0.12), rgb, [rgb[2], rgb[0], rgb[1]], rgb.map(v => 0.55 + 0.45 * v)]
}

function title(d) {
  const t = d.title || 'Press play', a = d.title ? d.artist : 'mondegreen · listen mode'
  for (const [b, s] of [['#title b', '#title span'], ['#big b', '#big span'], ['#hT', '#hA']]) { $(b).textContent = t; $(s).textContent = a }
  cur.title?.(d.title ? d : { title: '', artist: '' })
}

// ---- scenes and lyric modes ----
function setScene(name, save = true) {
  if (!SCENES[name]) name = 'aurora'
  if (name !== scene) {
    scene = name; body.dataset.scene = name
    const root = $('#props'); root.replaceChildren()
    $('#stage').append(stage.el) // a scene may borrow the lyrics (Late Night Texts puts them in its phone); take them back first
    cur = SCENES[name].mount?.(root, { stage: stage.el }) || {}
    title(live.np || {}); setArt(document, live.art); cur.art?.(live.art)
    document.querySelectorAll('#scenes button').forEach(b => b.classList.toggle('on', b.dataset.scene === name))
    if (save) toast(`${SCENES[name].name} · ${SCENES[name].who}`)
  }
  stage.set({ ...live.S, style: `fs-${name}`, x: 0.5, y: 0.5, next: true, singer: false, tag: false })
  lyricMode()
  if (save) ipcRenderer.send('set', { scene: name })
  wake()
}
// the phone in Late Night Texts always shows chat bubbles, so big-word mode doesn't apply there
const effective = () => { const m = mode || (SCENES[scene]?.word ? 'word' : 'lines'); return scene === 'texts' && m === 'word' ? 'lines' : m }
function lyricMode() { const m = effective(); body.classList.toggle('wordmode', m === 'word'); body.classList.toggle('lyricsoff', m === 'off') }
ORDER.forEach((k, i) => {
  const b = document.createElement('button'); b.dataset.scene = k
  const n = document.createElement('kbd'); n.textContent = (i + 1) % 10
  b.append(n, SCENES[k].name); b.onclick = () => setScene(k); $('#scenes').append(b)
})

// ---- HUD, keys, toasts ----
let awakeT
addEventListener('mousemove', () => { body.classList.add('awake'); clearTimeout(awakeT); awakeT = setTimeout(() => body.classList.remove('awake'), 2600) })
awakeT = setTimeout(() => body.classList.remove('awake'), 3500)
document.querySelectorAll('[data-do]').forEach(b => b.onclick = () => ipcRenderer.send('control', b.dataset.do))
addEventListener('keydown', e => {
  const k = e.key.toLowerCase()
  if (e.key === 'Escape') ipcRenderer.send('listen', false)
  else if (e.key === ' ') ipcRenderer.send('control', 'toggle')
  else if (e.key === 'ArrowRight') ipcRenderer.send('control', 'next')
  else if (e.key === 'ArrowLeft') ipcRenderer.send('control', 'prev')
  else if (/^[0-9]$/.test(e.key) && ORDER[(+e.key + 9) % 10]) setScene(ORDER[(+e.key + 9) % 10])
  else if (k === 's') setScene(ORDER[(ORDER.indexOf(scene) + 1) % ORDER.length])
  else if (k === 'l') { mode = MODES[(MODES.indexOf(effective()) + 1) % MODES.length]; lyricMode(); toast({ lines: 'lyrics: lines', word: 'lyrics: one big word at a time', off: 'lyrics off' }[mode]) }
  else return
  e.preventDefault()
})
let toastT
function toast(t, ms = 2200) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), ms) }

// ---- the loop ----
// The beat clock (bt) only moves forward: it follows the tracker's beat phase when a tempo is locked, and ticks at an
// easy ~96 BPM when there isn't one, so scenes never jump when the tracker re-locks.
const RES = 0.6 // the scenes are soft light, so they're drawn at 60% resolution and scaled up
let raf = 0, timer = 0, last = 0, warp = 0, bt = 0, lastPh = 0
function wake() { if (!raf && !timer) raf = requestAnimationFrame(loop) }
function loop(now) {
  raf = timer = 0
  if (!live.S || !scene) return
  const dt = Math.min(100, now - (last || now)) / 1000
  last = now
  const f = live.frame(now, { wantSpectrum: scene === 'aurora' || scene === 'texts' })
  live.listen(!f.paused)
  if (f.bpm) { let d = f.phase - lastPh; if (d < -0.5) d += 1; if (d > 0 && d < 0.5) bt += d; lastPh = f.phase }
  else bt += dt * (f.playing ? 1.6 : 0.2)
  for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) colors[i][k] += (target[i][k] - colors[i][k]) * Math.min(1, dt * 1.5)
  warp += dt * (0.1 + 0.5 * f.energy + 2.2 * f.kick)
  const dur = live.np.dur || 0, prog = dur ? Math.min(1, Math.max(0, f.p / dur)) : 0, phase = bt % 1

  const c = $('#gl'), w = Math.round(innerWidth * devicePixelRatio * RES), h = Math.round(innerHeight * devicePixelRatio * RES)
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
  gl.draw(scene, { uTime: now / 1000, uBT: bt % 4096, uPhase: phase, uBar: Math.floor(bt / 4) % 1024, uKick: f.kick, uEnergy: f.energy, uLow: f.low,
    uHigh: f.high, uWarp: warp, uProg: prog, uTempo: f.bpm || 0, colors })
  stage.frame(f)
  cur.update?.({ dt, now, bt, phase, inBar: Math.floor(bt) % 4, bar: Math.floor(bt / 4), bpm: f.bpm, kick: f.kick, energy: f.energy, low: f.low, high: f.high,
    spectrum: f.spectrum, prog, pos: f.p, dur, playing: f.playing, vocal: f.vocal, lines: (live.demo ? Stage.demo : live.data)?.lines })

  if (body.classList.contains('awake')) {
    $('#hTime').textContent = `${mmss(f.p)} / ${mmss(dur)}`
    $('#hFill').style.width = `${(prog * 100).toFixed(2)}%`
    $('#pp').innerHTML = live.np.playing ? '<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>' : '<path d="M7 5l12 7-12 7z"/>'
  }
  const gap = f.paused ? 50 : 1000 / 60 - 1.5 // 60 fps while playing, 20 while paused (the world keeps drifting, cheaply)
  timer = setTimeout(() => { timer = 0; raf = requestAnimationFrame(loop) }, Math.max(0, gap - (performance.now() - now) - 4))
}
title({})
