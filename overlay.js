// The overlay: the shared song clock and beat (live.js) drawn by the stage, placed and hidden as the settings say.
const body = document.body
const stage = Stage(body)
let moving = false, listening = false

const live = Live({
  settings: s => { stage.set(s); if (live.demo) stage.lyrics(Stage.demo); wake() }, // --demo: sing the demo song
  accent: c => { stage.accent(c); document.documentElement.style.setProperty('--accent', c) },
  track: d => { stage.lyrics(null); stage.art(null); stage.palette(null); if (d.title) stage.track(d) },
  lyrics: data => { stage.lyrics(data); if (!data) stage.message('No synced lyrics for this one', 6500) },
  art: url => stage.art(url),
  palette: p => stage.palette(p),
  message: (t, ms) => stage.message(t, ms),
  skip: () => stage.skip(),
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
// the mouse is where the words are: they fade back so you can see and click what's under them, and return when it has left
ipcRenderer.on('mouse', (_, at) => {
  const r = at && live.S?.dodge && stage.el.querySelector('.words').getBoundingClientRect(), k = 18
  body.classList.toggle('aside', !!r && at[0] > r.left - k && at[0] < r.right + k && at[1] > r.top - k && at[1] < r.bottom + k)
})
document.getElementById('done').onclick = () => ipcRenderer.send('move', false)
addEventListener('keydown', e => { if (moving && (e.key === 'Enter' || e.key === 'Escape')) ipcRenderer.send('move', false) })
addEventListener('wheel', e => { if (moving) ipcRenderer.send('set', { size: Math.round(Math.min(1.8, Math.max(0.6, live.S.size - Math.sign(e.deltaY) * 0.05)) * 100) / 100 }) })

// ---- the loop: about 60 a second while playing (a transparent window costs a full copy per frame), 10 while paused, none while hidden ----
const wake = Pace((now, T, due) => {
  const S = live.S
  if (!S) return 0
  let f = live.frame(now, { wantSpectrum: ['wave', 'island'].includes(S.style) })
  const gone = listening || (!moving && !live.demo && (!live.key || (S.hideAfter > 0 && f.paused && f.pausedFor > S.hideAfter * 1000)
    || (live.data === null && now - live.loadedAt > 7000)))
  body.classList.toggle('gone', gone)
  live.listen(!gone && !f.paused)
  if (gone) return 0
  if (moving && !live.data) f = Stage.demoFrame(now)
  stage.frame({ ...f, due })
  return f.paused && f.pausedFor > 2500 ? 10 : S.fps || 60 // a moment longer, so everything comes to rest smoothly
})
