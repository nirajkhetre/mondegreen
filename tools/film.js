// Films the looks and the full-screen scenes for the README, the website and the wiki, from the real code with a pretend song.
//   npm run film                      everything
//   npm run film -- looks scenes      only those kinds (looks, scenes, desk, window), or names: npm run film -- pen rain
// Needs ffmpeg. Every film is one round of a two-line song, blended at the seam, so it repeats without a jump.
const { app, BrowserWindow, ipcMain } = require('electron'), { spawn, execFileSync } = require('child_process'), path = require('path'), fs = require('fs'), os = require('os')
const { LOOKS, SCENES } = require('../looks'), root = path.join(__dirname, '..'), out = (...p) => path.join(root, 'docs', 'img', ...p)
const PERIOD = 7500, SEAM = 500, want = process.argv.slice(2).filter(a => !a.startsWith('-') && !a.endsWith('.js'))
app.setPath('userData', path.join(os.tmpdir(), `mondegreen-film-${process.pid}`)); app.commandLine.appendSwitch('force-device-scale-factor', '1')
const wait = ms => new Promise(r => setTimeout(r, ms)), ff = args => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args])

// what's behind each look, and the colour its song has
const ON = { bounce: ['wall', 'ff9d8a'], island: ['code', 'f2b45c'], liquid: ['wall', 'ff9d8a'], balloon: ['doc', 'ff9d8a'], pen: ['wall', '9fd07f'], ribbon: ['doc', 'ff9d8a'], poster: ['wall', 'ff9d8a'], wave: ['code', '7fcfc6'], thread: ['doc', '8fbcf5'], motion: ['code', 'f2b45c'], dust: ['wall', 'ff9d8a'], silk: ['code', 'bda9f2'] }
const jobs = [
  ...Object.keys(LOOKS).map((s, i) => ({ kind: 'looks', name: s, w: 880, h: 300, k: 1.5, query: { looks: s, desk: ON[s]?.[0] || 'wall', c: ON[s]?.[1] || 'ff9d8a', text: i % 2, next: 0, up: '10px' }, webp: 'scale=640:-1', q: 60 })),
  ...Object.keys(SCENES).map(s => ({ kind: 'scenes', name: s, w: 1600, h: 900, fps: 30, scene: s, scale: 'scale=1280:-2', still: true })),
  { kind: 'desk', name: 'desk', w: 1280, h: 720, k: 1.25, query: { screen: '', looks: 'bounce,liquid,ribbon,balloon', text: 1, size: 0.9, up: '62px', next: 0 }, rounds: 2, webp: 'scale=1120:-1', q: 60 },
]

/** Records `ms` of what the window paints, as an even stream: a late frame repeats the one before. */
function record(w, file, W, H, fps, ms) {
  const p = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', `${W}x${H}`, '-r', String(fps), '-i', '-', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '6', '-threads', '4', file], { stdio: ['pipe', 'inherit', 'inherit'] })
  const t0 = performance.now(), all = Math.round(ms / 1000 * fps); let n = 0, last = null, seen = 0
  return new Promise((done, fail) => {
    p.on('close', c => c ? fail(new Error('ffmpeg stopped; is there enough memory?')) : done(seen / all))
    const fill = to => { while (n < Math.min(to, all) && last) { p.stdin.write(last); n++ } }
    const paint = (_, __, img) => {
      fill(Math.floor((performance.now() - t0) / 1000 * fps)); last = img.toBitmap(); seen++
      if (n >= all) { w.webContents.off('paint', paint); p.stdin.end() }
    }
    w.webContents.on('paint', paint)
  })
}
async function film(j) {
  const k = j.k || 1, fps = j.fps || 60, len = PERIOD * (j.rounds || 1)
  const w = new BrowserWindow({ show: false, width: j.w, height: j.h, useContentSize: true, frame: false, webPreferences: { offscreen: { deviceScaleFactor: k }, nodeIntegration: !!j.scene, contextIsolation: !j.scene, backgroundThrottling: false } })
  w.webContents.setFrameRate(fps); w.webContents.on('console-message', e => e.level === 'error' && console.log(j.name, e.message))
  const js = s => w.webContents.executeJavaScript(s)
  if (j.scene) await scene(w, js, j.scene)
  else { await w.loadFile(path.join(__dirname, 'film.html'), { query: j.query }); for (let i = 0; i < 80 && !await js('ready()'); i++) await wait(100); await wait(900); await js('roll(1200)'); await wait(1200) }
  const size = await new Promise(r => { w.webContents.once('paint', (_, __, img) => r(img.getSize(1))); w.webContents.invalidate() }), raw = path.join(os.tmpdir(), `film-${process.pid}-${j.name}.mkv`)
  const even = await record(w, raw, size.width, size.height, fps, len + SEAM), base = j.kind === 'desk' ? out(j.name) : out(j.kind, j.name)
  if (j.still) fs.writeFileSync(`${base}.jpg`, (await w.webContents.capturePage()).toJPEG(86))
  w.destroy(); fs.mkdirSync(path.dirname(base), { recursive: true })
  const s = t => (t / 1000).toFixed(3), loop = `[0]split[a][b];[a]trim=${s(SEAM)},setpts=PTS-STARTPTS,fps=${fps}[a];[b]trim=0:${s(SEAM)},setpts=PTS-STARTPTS,fps=${fps}[b];[a][b]xfade=duration=${s(SEAM - 20)}:offset=${s(len - SEAM)}`
  ff(['-i', raw, '-filter_complex', `${loop}${j.scale ? `,${j.scale}:flags=lanczos` : ''},format=yuv420p`, '-c:v', 'libx264', '-threads', '4', '-preset', 'slow', '-crf', j.scene ? '25' : '23', '-an', '-movflags', '+faststart', `${base}.mp4`])
  if (j.webp) { ff(['-i', raw, '-filter_complex', `${loop},fps=20,${j.webp}:flags=lanczos`, '-c:v', 'libwebp_anim', '-loop', '0', '-q:v', String(j.q), '-compression_level', '5', '-an', `${base}.webp`]); ff(['-ss', '2.4', '-i', `${base}.mp4`, '-frames:v', '1', '-q:v', '3', `${base}.jpg`]) }
  fs.unlinkSync(raw); const mb = e => fs.existsSync(base + e) ? `${e} ${(fs.statSync(base + e).size / 1024).toFixed(0)} KB` : ''
  console.log(j.name, `${Math.round(even * 100)}% of frames drawn,`, mb('.mp4'), mb('.webp'), mb('.jpg'))
}

// ---- the real full-screen page and the real window, with a pretend player behind them ----
const S = { style: 'bounce', accent: '#ff9d8a', colors: 'art', scene: 'page', x: 0.5, y: 0.9, size: 1, punch: 0.7, next: true, tag: true, dodge: true, hideAfter: 15, delay: 0, fps: 60, offsets: {}, display: 0, login: true }
let np = { title: 'Paper Lanterns', artist: 'The Demo Band', album: 'Night Swim', playing: true, pos: 0, dur: 214000, at: Date.now(), shuffle: false, repeat: 'none' }, found = null
ipcMain.handle('get', () => ({ settings: S, state: {}, demo: false, peek: false, np, found, displays: [{ i: 0, w: 1920, h: 1080, primary: true }] }))
for (const c of ['set', 'control', 'listen', 'log', 'offset', 'state', 'move', 'tap', 'nudge']) ipcMain.on(c, () => {})
async function song(w, js, pos) {
  if (!found) {
    const page = fs.readFileSync(path.join(__dirname, 'film-page.js'), 'utf8'), art = await js(`(() => { ${page.slice(page.indexOf('function cover()'))}; return cover() })()`)
    const TEXT = ['now every word comes floating into view', 'singing out loud like every line was true'], syl = t => Math.max(1, (t.toLowerCase().match(/[aeiouy]+/g) || []).length), BEAT = PERIOD / 14
    const lines = Array.from({ length: 48 }, (_, i) => { const ws = TEXT[i % 2].split(' '), n = ws.reduce((a, x) => a + syl(x), 0), t = 900 + i * PERIOD / 2, span = 5 * BEAT; let k = 0; return { t, d: 5.4 * BEAT, text: TEXT[i % 2], words: ws.map(x => { const o = { t: t + span * k / n, d: span * syl(x) / n * 0.96, w: x, sp: true }; k += syl(x); return o }) } })
    found = { key: `${np.artist}|${np.title}`, lyrics: { source: 'demo', kind: 'word', lines }, art, info: { album: 'Night Swim', year: 2026, genre: 'Indie Pop' } }
  }
  np = { ...np, pos, at: Date.now() }; w.webContents.send('np', np); w.webContents.send('found', found)
}
async function scene(w, js, name) {
  S.scene = name; await w.loadFile(path.join(root, 'listen.html')); await wait(400); await song(w, js, 900 + PERIOD * 1.4); await wait(3500)
  await js(`document.head.insertAdjacentHTML('beforeend', '<style>#hud, #toast { display: none }</style>'); 0`); await song(w, js, 900 + PERIOD * 3 - 1500); await wait(1500)
}
async function windows() {
  const w = new BrowserWindow({ show: false, width: 1120, height: 760, useContentSize: true, frame: false, webPreferences: { offscreen: { deviceScaleFactor: 1.5 }, nodeIntegration: true, contextIsolation: false, backgroundThrottling: false } }), js = s => w.webContents.executeJavaScript(s)
  await w.loadFile(path.join(root, 'settings.html')); await wait(500); await song(w, js, 61000); await wait(2600)
  for (const v of ['now', 'look', 'place', 'timing', 'options']) { await js(`go('${v}')`); await wait(2600); fs.mkdirSync(out('window'), { recursive: true }); fs.writeFileSync(out('window', `${v}.jpg`), (await w.webContents.capturePage()).toJPEG(88)) }
  w.destroy(); console.log('window: 5 views')
}

app.on('window-all-closed', () => {})
app.whenReady().then(async () => {
  for (const j of jobs) if (!want.length || want.includes(j.kind) || want.includes(j.name) || want.includes(`${j.kind}/${j.name}`)) await film(j)
  if (!want.length || want.includes('window')) await windows()
  app.exit()
}).catch(e => { console.log('FAILED', e); app.exit(1) })
