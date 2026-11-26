// The settings window: live previews of every look, and every control applies to the real overlay at once.
const { ipcRenderer } = require('electron')
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)]
const set = patch => ipcRenderer.send('set', patch)
// name, what it does, and the kinds of people it's for (the vibe chips filter by these)
const LOOKS = {
  sticker: ['Sticker Singer', 'A headphone blob sings along; words pop and pump on the kick.', ['cute']],
  island: ['Island', 'A black notch that stretches to fit every line. Album art spins.', ['focus']],
  poster: ['Poster Slam', 'Kinetic type: each word slams in on its own sticker.', ['main', 'artsy']],
  wave: ['Wave Riders', 'Letters surf a wave that rolls once per beat, spectrum underneath.', ['main']],
  gravity: ['Gravity', 'Words drop from the sky as they’re sung, bounce, and hop on every beat.', ['main', 'cute']],
  zine: ['Zine', 'A ransom-note collage: every letter cut from a different magazine.', ['artsy', 'main']],
  flap: ['Split-Flap', 'A departures board. Every tile spins through letters, then lands.', ['retro']],
  thread: ['Text Thread', 'The song texts you, one bubble per line, typing dots between.', ['cute']],
  label: ['Label Maker', 'Each word punched onto its own strip of tape as it’s sung.', ['artsy', 'retro']],
  neon: ['Neon Sign', 'Dark glass tubes that flicker on the moment they’re sung.', ['retro', 'focus']],
  silk: ['Silk', 'A soft light sweeps through each word. Calm, for deep focus.', ['focus']],
  terminal: ['Terminal', 'Typed out at the singer’s pace, cursor blinking on the beat.', ['retro', 'focus']],
  velocity: ['Velocity', 'A velocity edit: each word slams in, splits RGB and shakes on the kick.', ['main']],
  editorial: ['Editorial', 'A magazine spread: bold caps meet serif italics, outlines fill as sung.', ['artsy', 'focus']],
  singalong: ['Sing-Along', 'Follow the bouncing ball: it lands on every beat, word to word.', ['cute', 'main']],
  sequencer: ['Sequencer', 'A drum machine: 16 steps a bar, sung words light up as pressed pads.', ['retro', 'focus']],
  sidechain: ['Sidechain', 'The mix pumps: every kick ducks the line, then it swells back.', ['main']],
}
const VIBES = { all: 'Everything', main: 'Main character', cute: 'Soft & cute', artsy: 'Artsy chaos', retro: 'Retro nerd', focus: 'Deep focus' }
const SWATCHES = ['#c6ff3d', '#ff5fae', '#6b93ff', '#ffd23f', '#3dffc0', '#ff8a3d', '#b892ff']
let S, displays = [], state = {}, accent = '#c6ff3d'

// ---- live previews: the real stage, fed a demo song ----
const previews = []
function preview(screen, style) {
  const fit = screen.querySelector('.fit') || screen.appendChild(Object.assign(document.createElement('div'), { className: 'fit' }))
  const st = Stage(fit)
  new ResizeObserver(() => { fit.style.transform = `scale(${screen.clientWidth / 1120})` }).observe(screen)
  st.lyrics(Stage.demo)
  const p = { st, style }
  previews.push(p)
  return p
}
const big = preview($('#big'), null)
for (const [v, label] of Object.entries(VIBES)) {
  const c = document.createElement('button'); c.className = 'key small' + (v === 'all' ? ' on' : ''); c.textContent = label
  c.onclick = () => { $$('#vibes .key').forEach(x => x.classList.toggle('on', x === c)); $$('.look').forEach(b => b.hidden = v !== 'all' && !LOOKS[b.dataset.look][2].includes(v)) }
  $('#vibes').append(c)
}
for (const [k, [name, about]] of Object.entries(LOOKS)) {
  const b = document.createElement('button')
  b.className = 'look'; b.dataset.look = k
  b.innerHTML = `<div class="screen dark"></div><div class="meta"><b></b><p></p></div>`
  b.querySelector('b').textContent = name; b.querySelector('p').textContent = about
  b.onclick = () => set({ style: k })
  $('#looks').append(b)
  const p = preview(b.querySelector('.screen'), k)
  b.onmouseenter = () => { p.live = true }
  b.onmouseleave = () => { p.live = false; still(p) }
}
big.live = true
// cards hold a still frame (mid-line, mid-beat) and only animate under the mouse: eight live stages cost too much
function still(p) { const f = Stage.demoFrame(5200); for (let k = 0; k < 50; k++) p.st.frame({ ...f, now: f.now + k * 60, beat: f.beat }) }
let lastFrame = 0
;(function tick(now) {
  requestAnimationFrame(tick)
  if (now - lastFrame < 32 || !document.hasFocus()) return
  lastFrame = now
  const f = Stage.demoFrame(now)
  for (const p of previews) if (p.live) p.st.frame(f)
})(0)
function paintPreviews() {
  for (const p of previews) {
    p.st.set({ ...S, style: p.style || S.style, tag: false, ...(p.style ? { x: 0.5, y: 0.5 } : {}) })
    p.st.accent(accent)
    if (!p.live) still(p)
  }
}

// ---- reflect settings in every control ----
function render() {
  document.documentElement.style.setProperty('--accent', accent)
  $('#lookName').textContent = LOOKS[S.style][0]
  $$('.look').forEach(b => b.classList.toggle('on', b.dataset.look === S.style))
  for (const [id, v, txt] of [['size', S.size, `${Math.round(S.size * 100)}%`], ['punch', S.punch, S.punch < .25 ? 'barely' : S.punch < .6 ? 'groovy' : S.punch < 1 ? 'punchy' : 'unhinged'],
    ['delay', S.delay, `${S.delay} ms`]]) {
    const el = $('#' + id)
    if (document.activeElement !== el) el.value = v
    el.style.setProperty('--fill', `${(v - el.min) / (el.max - el.min) * 100}%`)
    $(`#${id}V`).textContent = txt
  }
  $('#colArt').classList.toggle('on', S.colors === 'art'); $('#colPick').classList.toggle('on', S.colors !== 'art')
  $('#swatches').innerHTML = ''
  for (const c of SWATCHES) {
    const b = document.createElement('button'); b.className = 'sw'; b.style.background = c
    b.classList.toggle('on', S.colors !== 'art' && S.accent === c)
    b.onclick = () => set({ colors: 'fixed', accent: c })
    $('#swatches').append(b)
  }
  const pick = document.createElement('label'); pick.className = 'sw pick'; pick.title = 'any colour'
  const inp = document.createElement('input'); inp.type = 'color'; inp.value = S.accent; inp.oninput = () => set({ colors: 'fixed', accent: inp.value })
  pick.append(inp); $('#swatches').append(pick)
  $$('[data-opt]').forEach(b => b.classList.toggle('on', !!S[b.dataset.opt]))
  $$('[data-hide]').forEach(b => b.classList.toggle('on', +b.dataset.hide === S.hideAfter))
  $$('[data-delay]').forEach(b => b.classList.toggle('on', +b.dataset.delay === S.delay))
  $('#login').classList.toggle('on', !!S.login)
  $$('[data-fps]').forEach(b => b.classList.toggle('on', +b.dataset.fps === (S.fps || 60)))
  $$('.scene').forEach(b => b.classList.toggle('on', b.dataset.scene === (S.scene || 'aurora')))
  $('#displays').innerHTML = ''
  if (displays.length > 1) displays.forEach(d => {
    const b = document.createElement('button'); b.className = 'key small'; b.textContent = `${d.primary ? 'main' : 'screen ' + (d.i + 1)} · ${d.w}×${d.h}`
    b.classList.toggle('on', S.display === d.i); b.onclick = () => set({ display: d.i }); $('#displays').append(b)
  })
  const d = displays[S.display] || displays[0] || { w: 1920, h: 1080 }
  Object.assign($('#bar').style, { left: `${S.x * 100}%`, top: `${S.y * 93}%`, width: `${Math.min(96, 1120 * S.size / d.w * 100)}%` })
  paintPreviews()
}
function renderState() {
  const s = state
  $('#npTitle').textContent = s.title || 'Nothing playing'
  $('#npArtist').textContent = s.title ? s.artist : 'play a song on Spotify (or YouTube) and it shows up here'
  if (s.art) $('#npArt').src = s.art; else $('#npArt').removeAttribute('src')
  const badge = $('#npBadge')
  badge.className = 'badge ' + (s.found === 'yes' ? (s.kind === 'word' ? 'word' : '') : s.found === 'no' ? 'no' : '')
  badge.textContent = !s.title ? 'waiting' : s.found === 'looking' ? 'finding lyrics…' : s.found === 'no' ? 'no synced lyrics'
    : `${s.kind === 'word' ? 'word-synced' : 'line-synced'} · ${s.source}`
  const o = s.offset || 0
  $('#off').textContent = `${o > 0 ? '+' : o < 0 ? '−' : '±'}${Math.abs(o / 1000).toFixed(2)}s`
  if (s.accent && s.accent !== accent) { accent = s.accent; render() }
}

// ---- controls ----
$('#size').oninput = e => set({ size: +e.target.value })
$('#punch').oninput = e => set({ punch: +e.target.value })
$('#delay').oninput = e => set({ delay: +e.target.value })
$$('[data-delay]').forEach(b => b.onclick = () => set({ delay: +b.dataset.delay }))
$$('[data-hide]').forEach(b => b.onclick = () => set({ hideAfter: +b.dataset.hide }))
$$('[data-opt]').forEach(b => b.onclick = () => set({ [b.dataset.opt]: !S[b.dataset.opt] }))
$$('[data-nudge]').forEach(b => b.onclick = () => ipcRenderer.send('nudge', +b.dataset.nudge))
$('#reset').onclick = () => ipcRenderer.send('nudge', -(state.offset || 0))
$('#tap').onclick = e => { ipcRenderer.send('tap'); e.currentTarget.classList.remove('hit'); void e.currentTarget.offsetWidth; e.currentTarget.classList.add('hit') }
$('#colArt').onclick = () => set({ colors: 'art' })
$('#colPick').onclick = () => set({ colors: 'fixed' })
$('#login').onclick = () => set({ login: !S.login })
$$('[data-fps]').forEach(b => b.onclick = () => set({ fps: +b.dataset.fps }))
$('#place').onclick = () => ipcRenderer.send('move', true)
$('#go').onclick = () => ipcRenderer.send('listen', true)
// listen-mode scenes as little painted swatches of their worlds
const SCENE_CARDS = {
  aurora: ['Aurora', 'any mood', 'radial-gradient(circle at 30% 30%, #ff7ab8, transparent 55%), radial-gradient(circle at 75% 70%, #6b8cff, transparent 60%), #2a1846'],
  drive: ['Midnight Drive', 'retro', 'linear-gradient(transparent 52%, #ff3fa4 53%, transparent 54%), repeating-linear-gradient(90deg, transparent 0 14px, rgba(80,230,255,.7) 15px 16px) bottom / 100% 45% no-repeat, radial-gradient(circle at 50% 42%, #ffd65a 16%, transparent 17%), linear-gradient(#1b0b3a, #ff5fa8 50%, #12062a 51%)'],
  rave: ['Rave', 'party', 'repeating-conic-gradient(from 160deg at 50% 110%, transparent 0 7deg, rgba(120,255,200,.85) 7.5deg 8.5deg, transparent 9deg 18deg, rgba(255,80,200,.85) 18.5deg 19.5deg, transparent 20deg 26deg) , #07050d'],
  lounge: ['Vinyl Lounge', 'cozy', 'radial-gradient(circle at 34% 55%, #111 0 22%, #2b2b2e 23% 24%, #111 25% 34%, transparent 35%), radial-gradient(circle at 80% 20%, rgba(255,170,90,.7), transparent 50%), #2b170d'],
  cosmos: ['Cosmos', 'dreamy', 'radial-gradient(1px 1px at 20% 30%, #fff, transparent), radial-gradient(1.5px 1.5px at 70% 60%, #fff, transparent), radial-gradient(1px 1px at 45% 80%, #fff, transparent), radial-gradient(circle at 60% 40%, rgba(120,90,255,.6), transparent 55%), #05040d'],
  mono: ['Mono', 'minimal', 'radial-gradient(circle at 72% 50%, #ff5a3c 0 24%, transparent 25%), linear-gradient(#121016, #121016) 10% 30% / 40% 8% no-repeat, linear-gradient(#121016, #121016) 10% 55% / 30% 8% no-repeat, #f1ede4'],
  halo: ['Halo', 'minimal, dark', 'radial-gradient(circle, #000 0 28%, #b78cff 30%, rgba(255,120,200,.35) 40%, transparent 58%), #050409'],
  rooftop: ['Rooftop', 'night owl', 'linear-gradient(transparent 55%, #0b0a12 55%) 0 0 / 22% 100%, linear-gradient(transparent 40%, #0b0a12 40%) 30% 0 / 18% 100% no-repeat, linear-gradient(transparent 62%, #0b0a12 62%) 70% 0 / 24% 100% no-repeat, radial-gradient(circle at 78% 26%, #fff6de 0 6%, transparent 7%), linear-gradient(#0b0d22, #2a1838)'],
  arena: ['Arena', 'singalongs', 'radial-gradient(ellipse at 50% 100%, #050407 0 30%, transparent 31%), linear-gradient(#111 0 0) 50% 28% / 64% 44% no-repeat, conic-gradient(from 160deg at 20% 0, transparent 0 8deg, rgba(120,200,255,.5) 9deg 14deg, transparent 15deg), conic-gradient(from 170deg at 80% 0, transparent 0 8deg, rgba(255,100,200,.5) 9deg 14deg, transparent 15deg), #08060d'],
  texts: ['Late Night Texts', 'cozy, chatty', 'radial-gradient(circle at 18% 30%, #ffe7b0 0 2%, transparent 3%), radial-gradient(circle at 34% 26%, #ffe7b0 0 2%, transparent 3%), radial-gradient(circle at 50% 30%, #ffe7b0 0 2%, transparent 3%), linear-gradient(#0b0a10 0 0) 80% 50% / 20% 84% no-repeat, linear-gradient(transparent 62%, #3b3360 62% 78%, transparent 78%), linear-gradient(#262046, #161229)'],
}
for (const [k, [name, vibe, paint]] of Object.entries(SCENE_CARDS)) {
  const b = document.createElement('button'); b.className = 'scene'; b.dataset.scene = k
  const sw = document.createElement('i'); sw.style.background = paint
  const t = document.createElement('b'); t.textContent = name
  const v = document.createElement('span'); v.textContent = vibe
  b.append(sw, t, v); b.onclick = () => set({ scene: k })
  $('#sceneCards').append(b)
}
$('#close').onclick = () => ipcRenderer.send('close-prefs')
addEventListener('keydown', e => { if (e.key === 'Escape') ipcRenderer.send('close-prefs') })
$$('#bgs [data-bg]').forEach(b => b.onclick = () => {
  $$('#bgs [data-bg]').forEach(x => x.classList.toggle('on', x === b))
  $('#big').className = `screen ${b.dataset.bg}`
})
$('#bgs [data-bg=dark]').classList.add('on')

// the little monitor: click or drag the bar; it snaps to the middle and the edges when close
const glass = $('#glass')
const snap = v => [0.08, 0.5, 0.92].find(s => Math.abs(v - s) < 0.05) ?? v
for (const x of [0.08, 0.5, 0.92]) for (const y of [0.08, 0.5, 0.92]) {
  const d = document.createElement('i'); d.className = 'snap'; d.style.left = `${x * 100}%`; d.style.top = `${y * 93}%`; glass.append(d)
}
function pointTo(e) {
  const r = glass.getBoundingClientRect()
  const x = Math.min(0.97, Math.max(0.03, (e.clientX - r.left) / r.width)), y = Math.min(0.97, Math.max(0.03, (e.clientY - r.top) / (r.height * 0.93)))
  set({ x: Math.round(snap(x) * 1000) / 1000, y: Math.round(snap(y) * 1000) / 1000 })
}
glass.onpointerdown = e => { glass.setPointerCapture(e.pointerId); glass.classList.add('dragging'); pointTo(e) }
glass.onpointermove = e => { if (glass.classList.contains('dragging')) pointTo(e) }
glass.onpointerup = () => glass.classList.remove('dragging')

ipcRenderer.on('settings', (_, s) => { S = s; render() })
ipcRenderer.on('state', (_, s) => { state = s; renderState() })
ipcRenderer.on('moving', (_, on) => { $('#place').textContent = on ? 'Placing… press Enter when done' : 'Place it by hand'; $('#place').classList.toggle('on', on) })
ipcRenderer.invoke('get').then(r => { S = r.settings; displays = r.displays; state = r.state || {}; accent = state.accent || accent; render(); renderState() })
