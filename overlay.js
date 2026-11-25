// The overlay: the shared song clock and beat (live.js) drawn by the stage, placed and hidden as the settings say.
const body = document.body
const stage = Stage(body)
let moving = false, listening = false

const live = Live({
  settings: s => { stage.set(s); if (live.demo) stage.lyrics(Stage.demo); wake() }, // --demo: sing the demo song
  accent: c => { stage.accent(c); document.documentElement.style.setProperty('--accent', c) },
  track: d => { stage.lyrics(null); stage.art(null); if (d.title) stage.track(d) },
  lyrics: data => { stage.lyrics(data); if (!data) stage.message('no synced lyrics for this one, just vibing', 6500) },
  art: url => stage.art(url),
  message: (t, ms) => stage.message(t, ms),
  wake: () => wake(),
})

// ---- placing mode ----
ipcRenderer.on('moving', (_, on) => {
  moving = on; body.classList.toggle('moving', on)
  if (on && !live.data) stage.lyrics(Stage.demo)
  if (!on && !live.data) stage.lyrics(null)
  wake()
})
// full-screen listen mode draws its own lyrics; the overlay steps aside and stops listening
ipcRenderer.on('listening', (_, on) => { listening = on; wake() })
document.getElementById('done').onclick = () => ipcRenderer.send('move', false)
addEventListener('keydown', e => { if (moving && (e.key === 'Enter' || e.key === 'Escape')) ipcRenderer.send('move', false) })
addEventListener('wheel', e => { if (moving) ipcRenderer.send('set', { size: Math.round(Math.min(1.8, Math.max(0.6, live.S.size - Math.sign(e.deltaY) * 0.05)) * 100) / 100 }) })

// ---- the loop: capped while playing, 10 fps while paused, stopped while hidden ----
let raf = 0, timer = 0, drawn = 0
function wake() { if (!raf && !timer) raf = requestAnimationFrame(loop) }
function loop(now) {
  raf = timer = 0
  const S = live.S
  if (!S) return
  drawn = now
  const FRAME = 1000 / (S.fps || 60) - 1.5 // capped: a transparent window costs a full copy per frame
  let f = live.frame(now, { wantSpectrum: ['wave', 'island'].includes(S.style) })
  const gone = listening || (!moving && !live.demo && (!live.key || (S.hideAfter > 0 && f.paused && f.pausedFor > S.hideAfter * 1000)
    || (live.data === null && now - live.loadedAt > 7000)))
  body.classList.toggle('gone', gone)
  live.listen(!gone && !f.paused)
  if (gone) return
  if (moving && !live.data) f = Stage.demoFrame(now)
  stage.frame(f)
  // sleep until the next frame is due, then ask for a frame (asking every vsync would wake us 144 times a second)
  if (f.paused) timer = setTimeout(() => loop(performance.now()), 100)
  else timer = setTimeout(() => { timer = 0; raf = requestAnimationFrame(loop) }, Math.max(0, FRAME - (performance.now() - drawn) - 6))
}
