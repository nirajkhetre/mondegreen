const { app, BrowserWindow, Tray, Menu, nativeImage, screen, session, desktopCapturer, ipcMain, globalShortcut } = require('electron')
const { spawn } = require('child_process')
const readline = require('readline')
const path = require('path')
const fs = require('fs')
const lyrics = require('./lyrics')
const { LOOKS, SCENES, OLD } = require('./looks'), { Player, COMMAND } = require('./player')

app.userAgentFallback = `mondegreen/${app.getVersion()} (desktop lyrics overlay)`
// a program can't be started from inside the app archive, so the installed app ships it unpacked next to it
const scripts = __dirname.replace(/app\.asar$/, 'app.asar.unpacked')
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
// we never play media, so stay out of Windows' media controls (and out of our own now-playing reader)
app.commandLine.appendSwitch('disable-features', 'HardwareMediaKeyHandling,MediaSessionService,SpareRendererForSitePerProcess')
if (!app.requestSingleInstanceLock()) process.exit(0)

const STYLES = Object.keys(LOOKS), PLACES = Object.keys(SCENES)
const DEFAULTS = {
  style: 'bounce', size: 1, punch: 0.7, colors: 'art', accent: '#ff9d8a', display: 0, x: 0.5, y: 0.9,
  next: true, tag: true, dodge: true, hideAfter: 15, delay: 0, offsets: {}, login: false, fps: 60, scene: 'page',
}
const peek = process.argv.includes('--peek'), demo = process.argv.includes('--demo'), autostart = process.argv.includes('--autostart')
const file = path.join(app.getPath('userData'), 'settings.json')
const cache = path.join(app.getPath('userData'), 'lyrics')
let S = { ...DEFAULTS }
try { S = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(file, 'utf8')) } } catch {}
// a look or scene that no longer exists becomes the one nearest to it
if (!LOOKS[S.style]) S.style = OLD[S.style] || DEFAULTS.style
if (!SCENES[S.scene]) S.scene = OLD[S.scene] || DEFAULTS.scene
let saveT
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => fs.writeFile(file, JSON.stringify(S, null, 1), () => {}), 300) }

let overlay, prefs, listenWin, tray, ps, track = '', moving = false, hidden = false, state = {}, lastNp = null, lastFound = null
const wins = () => [overlay, prefs, listenWin].filter(w => w && !w.isDestroyed())
const send = (ch, d) => wins().forEach(w => w.webContents.send(ch, d))
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

// ---- where the overlay sits: an anchor (fraction of the work area) on a display, and a size ----
function display() { return screen.getAllDisplays()[S.display] || screen.getPrimaryDisplay() }
function box() {
  const wa = display().workArea
  const w = Math.round(Math.min(wa.width - 8, 1120 * S.size)), h = Math.round(Math.min(wa.height - 8, 330 * S.size))
  return {
    x: Math.round(clamp(wa.x + S.x * wa.width - w / 2, wa.x, wa.x + wa.width - w)),
    y: Math.round(clamp(wa.y + S.y * wa.height - h / 2, wa.y, wa.y + wa.height - h)), width: w, height: h,
  }
}
function place() {
  if (!overlay || overlay.isDestroyed()) return
  overlay.setBounds(box())
  overlay.webContents.setZoomFactor(S.size)
}

function apply(patch) {
  Object.assign(S, patch); save()
  if ('login' in patch) loginItem()
  if (['size', 'x', 'y', 'display'].some(k => k in patch)) place()
  send('settings', S); menu()
}

// start with Windows: the portable build runs from a temp copy, so point at the portable exe itself; --autostart lets
// a login launch wait a moment before it does anything, so it doesn't compete with the rest of Windows starting up
function loginItem() {
  const exe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath
  app.setLoginItemSettings({ openAtLogin: S.login, path: exe, args: [...(app.isPackaged ? [] : [app.getAppPath()]), '--autostart'] })
}

function move(on) {
  if (on) ensureOverlay(); else if (!overlay) return
  moving = on
  overlay.setIgnoreMouseEvents(!on); overlay.setFocusable(on)
  if (on) { hidden = false; overlay.showInactive(); overlay.focus() }
  send('moving', on)
}

// ---- now playing ----
// every window gets what's playing; the last of each is kept for windows that open later (settings, listen mode)
function onTrack(d) {
  lastNp = d; send('np', d)
  if (d.playing && d.title) ensureOverlay()
  const key = d.title ? `${d.artist}|${d.title}` : ''
  if (key === track) return
  track = key; lastFound = null
  if (key) lyrics.find(d, cache).then(r => { if (track !== key) return; lastFound = { key, lyrics: r.lyrics, art: cover(key, r.art), info: r.info }; send('found', lastFound) })
}
// The cover the player shows is there at once and always the right one, but small. The larger one takes its place when it's the same picture.
let thumb = { key: '' }
const look = url => { const i = nativeImage.createFromDataURL(url); return i.isEmpty() ? null : { wide: i.getAspectRatio(), px: i.resize({ width: 12, height: 12, quality: 'best' }).toBitmap() } }
function cover(key, big) {
  if (thumb.key !== key) return big
  if (!big) return thumb.url
  const a = look(thumb.url), b = look(big)
  if (!a || a.wide > 1.2) return big // a video's still, or nothing we can read
  if (!b) return thumb.url
  let d = 0; for (let i = 0; i < a.px.length; i++) d += Math.abs(a.px[i] - b.px[i])
  return d / a.px.length < 22 ? big : thumb.url
}
function onArt({ key, art }) {
  thumb = { key, url: `data:image/${art.startsWith('/9j/') ? 'jpeg' : 'png'};base64,${art}` }
  if (key !== track) return
  if (lastFound) { const best = cover(key, lastFound.art); if (best === lastFound.art) return; lastFound.art = best }
  send('cover', { key, art: lastFound?.art || thumb.url })
}

// ---- listen mode: a full-screen window for when the music is the only thing on ----
function openListen() {
  if (listenWin && !listenWin.isDestroyed()) return listenWin.focus()
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  listenWin = new BrowserWindow({
    ...d.bounds, frame: false, fullscreen: true, backgroundColor: '#eceeef', show: false, title: 'mondegreen, full screen', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false, spellcheck: false },
  })
  listenWin.loadFile('listen.html')
  listenWin.once('ready-to-show', () => { listenWin.show(); listenWin.focus() })
  listenWin.on('closed', () => { listenWin = null; overlay?.webContents.send('listening', false); menu() })
  overlay?.webContents.send('listening', true)
  menu()
}
const closeListen = () => listenWin?.close()
const toggleListen = () => listenWin ? closeListen() : openListen()
// the player: media.exe says what's playing and passes our buttons on (player.js makes a press show at once)
const player = Player({ show: onTrack, skip: dir => send('skip', dir), send: cmd => ps?.stdin.writable && ps.stdin.write(cmd + '\n') })
function watch() {
  // MG_FAKE="artist|title|durationMs|startMs" pretends that song is playing, for checking sync without music
  if (process.env.MG_FAKE) {
    const [artist, title, dur, start] = process.env.MG_FAKE.split('|')
    return setTimeout(() => player.take({ app: 'Spotify.exe', artist, title, album: '', dur: +dur, pos: +start, at: Date.now(), playing: true }), 500)
  }
  ps = spawn(path.join(scripts, 'media.exe'), process.env.MG_ONLY ? [process.env.MG_ONLY] : [], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] })
  ps.on('error', e => console.error(`media.exe: ${e.message} (npm run helper builds it)`)); ps.stdin.on('error', () => {})
  readline.createInterface({ input: ps.stdout }).on('line', l => {
    let d
    try { d = JSON.parse(l) } catch { return }
    if (d.np) player.take(d.np); else if (d.art) onArt(d); else if (d.did) player.did(d.ok)
  })
  ps.on('exit', () => { if (!app.isQuitting) setTimeout(watch, 2000) })
}

function openPrefs() {
  if (prefs && !prefs.isDestroyed()) return prefs.show(), prefs.focus()
  prefs = new BrowserWindow({
    width: 1120, height: 760, minWidth: 960, minHeight: 640, frame: false, backgroundColor: '#eceeef', show: false, title: 'mondegreen',
    icon: path.join(__dirname, 'icon.png'), webPreferences: { nodeIntegration: true, contextIsolation: false, spellcheck: false },
  })
  prefs.loadFile('settings.html')
  prefs.once('ready-to-show', () => prefs.show())
  prefs.on('closed', () => { prefs = null; if (moving) move(false) })
}

// The overlay window is made the first time music plays (or you place it by hand), not at launch: until then, and
// right after logging in, mondegreen is only the tray icon and the now-playing reader.
function ensureOverlay() {
  if (overlay && !overlay.isDestroyed()) return overlay
  overlay = new BrowserWindow({
    ...box(), transparent: true, frame: false, resizable: false, skipTaskbar: true, focusable: false, hasShadow: false,
    alwaysOnTop: true, show: false, webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false, spellcheck: false },
  })
  overlay.setAlwaysOnTop(true, 'screen-saver')
  overlay.setIgnoreMouseEvents(!moving)
  overlay.loadFile('overlay.html')
  // a page that loads late still learns what's going on: placing mode, listen mode
  overlay.webContents.once('did-finish-load', () => { if (moving) overlay.webContents.send('moving', true); if (listenWin) overlay.webContents.send('listening', true) })
  overlay.once('ready-to-show', () => { place(); if (!hidden) overlay.showInactive() })
  // when the mouse comes to where the words are, they step aside: tell the page where it is, while it's over the window
  let near = false; const mouse = setInterval(() => {
    if (!S.dodge || hidden || moving || listenWin || !lastNp?.playing && !near) return
    const p = screen.getCursorScreenPoint(), b = overlay.getBounds(), x = (p.x - b.x) / S.size, y = (p.y - b.y) / S.size, over = p.x > b.x && p.y > b.y && p.x < b.x + b.width && p.y < b.y + b.height
    if (over || near) overlay.webContents.send('mouse', over ? [x, y] : null); near = over
  }, 120)
  overlay.on('closed', () => clearInterval(mouse))
  overlay.on('moved', () => {
    if (!moving) return
    const b = overlay.getBounds(), d = screen.getDisplayMatching(b), wa = d.workArea
    Object.assign(S, {
      display: screen.getAllDisplays().findIndex(x => x.id === d.id),
      x: Math.round((b.x + b.width / 2 - wa.x) / wa.width * 1000) / 1000, y: Math.round((b.y + b.height / 2 - wa.y) / wa.height * 1000) / 1000,
    })
    save(); send('settings', S)
  })
  return overlay
}

function menu() {
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: listenWin ? 'Leave full screen' : 'Full screen', click: toggleListen },
    { label: 'Open mondegreen', click: openPrefs },
    { label: 'Look', submenu: STYLES.map(s => ({ label: LOOKS[s][0], type: 'radio', checked: S.style === s, click: () => apply({ style: s }) })) },
    { label: 'Place on screen…', click: () => move(true) },
    { label: hidden ? 'Show lyrics' : 'Hide lyrics', click: toggle },
    { type: 'separator' },
    { label: 'Quit mondegreen', click: () => app.quit() },
  ]))
}
function toggle() { hidden = !hidden; if (overlay && !overlay.isDestroyed()) hidden ? overlay.hide() : overlay.showInactive(); menu() }

ipcMain.handle('get', () => ({
  settings: S, state, demo, peek, np: lastNp, found: lastFound,
  displays: screen.getAllDisplays().map((d, i) => ({ i, w: d.size.width, h: d.size.height, primary: d.id === screen.getPrimaryDisplay().id })),
}))
ipcMain.on('set', (_, patch) => apply(patch))
ipcMain.on('move', (_, on) => move(on))
ipcMain.on('tap', () => overlay?.webContents.send('tap'))
ipcMain.on('nudge', (_, ms) => overlay?.webContents.send('nudge', ms))
ipcMain.on('offset', (_, { key, ms }) => apply({ offsets: { ...S.offsets, [key]: ms } }))
ipcMain.on('state', (_, s) => { state = s; prefs?.webContents.send('state', s) })
ipcMain.on('close-prefs', () => prefs?.close())
ipcMain.on('min-prefs', () => prefs?.minimize())
ipcMain.on('listen', (_, on) => on ? openListen() : closeListen())
ipcMain.on('control', (_, cmd) => COMMAND.test(cmd) && player.do(cmd))
ipcMain.on('log', (_, m) => peek && console.log(m))
// with --peek, page warnings and errors (a shader that won't compile, a script error) print here too
app.on('web-contents-created', (_, wc) => peek && wc.on('console-message', e => {
  if (e.level === 'warning' || e.level === 'error') console.log(`[page ${e.level}] ${e.message} ${(e.sourceId || '').split('/').pop()}:${e.lineNumber}`)
}))

app.whenReady().then(() => {
  // System audio (loopback) for the beat: the page asks for display media, we hand it the speakers' mix.
  session.defaultSession.setDisplayMediaRequestHandler((_req, cb) =>
    desktopCapturer.getSources({ types: ['screen'] }).then(s => cb({ video: s[0], audio: 'loopback' })))

  // what's playing is read from the start (it's there in a third of a second); after a login launch, a few seconds later
  setTimeout(watch, autostart ? 4000 : 0)
  if (S.login) loginItem() // keeps the login entry pointing at this copy, after an update or a move
  if (peek || demo) ensureOverlay() // (MG_FAKE goes through the normal path: the overlay appears when the song "plays")
  screen.on('display-metrics-changed', place)

  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')))
  tray.setToolTip('mondegreen')
  tray.on('click', openPrefs)
  menu()

  const keys = {
    'Control+Alt+L': toggle,
    'Control+Alt+K': () => apply({ style: STYLES[(STYLES.indexOf(S.style) + 1) % STYLES.length] }),
    'Control+Alt+T': () => overlay?.webContents.send('tap'),
    'Control+Alt+]': () => overlay?.webContents.send('nudge', 100),
    'Control+Alt+[': () => overlay?.webContents.send('nudge', -100),
    'Control+Alt+M': () => move(!moving),
    'Control+Alt+O': openPrefs,
    'Control+Alt+F': toggleListen,
  }
  for (const [k, f] of Object.entries(keys)) { try { globalShortcut.register(k, f) } catch {} }

  if (peek) {
    openPrefs()
    fs.mkdirSync(path.join(__dirname, 'shots'), { recursive: true })
    const shot = async (w, name) => { const i = await w.webContents.capturePage().catch(() => null); if (i) fs.writeFileSync(path.join(__dirname, 'shots', name), i.toPNG()) }
    const wait = ms => new Promise(r => setTimeout(r, ms))
    ;(async () => {
      await wait(3000)
      // every view of the window, one after the other (skipped when one look or scene is asked for)
      if (!process.argv.some(a => /^--(look|scene)=/.test(a))) for (const v of ['now', 'look', 'place', 'timing', 'options']) { await prefs.webContents.executeJavaScript(`go('${v}')`); await wait(1700); await shot(prefs, `window-${v}.png`) }
      // with --listen, open listen mode and grab every scene (twice, a moment apart), then the saved scene goes back
      if (process.argv.includes('--listen')) {
        openListen(); await wait(3000)
        // --scene=<name> grabs just that one, plus a burst of frames
        const keep = { scene: S.scene }, only = process.argv.find(a => a.startsWith('--scene='))?.slice(8)
        for (const s of only ? [only] : PLACES) {
          Object.assign(S, { scene: s }); send('settings', S); await wait(2800); await shot(listenWin, `scene-${s}-a.png`); await wait(1400); await shot(listenWin, `scene-${s}-b.png`)
          if (only) for (let n = 1; n <= 6; n++) { await wait(650); await shot(listenWin, `scene-${s}-${n}.png`) }
        }
        Object.assign(S, keep); send('settings', S)
      }
      // with --demo, grab every look on the real overlay (twice, a beat apart), then put the saved look back
      // (--look=<name> grabs just that look, plus a fast burst of frames to judge its motion)
      else if (demo) {
        const keep = S.style, only = process.argv.find(a => a.startsWith('--look='))?.slice(7)
        for (const s of only ? [only] : STYLES) {
          S.style = s; send('settings', S); await wait(2600); await shot(overlay, `${s}-a.png`); await wait(700); await shot(overlay, `${s}-b.png`)
          if (only) for (let n = 1; n <= 12; n++) { await wait(90); await shot(overlay, `${s}-${n}.png`) }
        }
        S.style = keep; send('settings', S)
      }
      else for (let n = 1; n <= 8; n++) { await wait(1500); await shot(overlay, `${n}.png`) }
      app.quit()
    })()
  }
})

// --metrics: how long startup took, then what the app costs while it sits there (all its processes, summed)
if (process.argv.includes('--metrics')) {
  const t0 = Date.now() - process.uptime() * 1000
  app.whenReady().then(() => console.log(`[metrics] app ready ${Date.now() - t0} ms after launch`))
  app.on('browser-window-created', (_, w) => w.once('ready-to-show', () => console.log(`[metrics] window "${w.getTitle() || 'overlay'}" ready ${Date.now() - t0} ms after launch`)))
  const report = () => {
    const m = app.getAppMetrics(), mb = m.reduce((a, p) => a + p.memory.workingSetSize, 0) / 1024
    const each = m.map(p => `${p.serviceName || p.name || p.type} ${Math.round(p.memory.workingSetSize / 1024)}`).join(', ')
    console.log(`[metrics] ${Math.round(process.uptime())} s: ${m.length} processes, ${mb.toFixed(0)} MB (${each}), CPU ${m.reduce((a, p) => a + p.cpu.percentCPUUsage, 0).toFixed(1)}%${state.title ? `; overlay: "${state.title}", lyrics ${state.found}` : ''}`)
  }
  setInterval(report, 10000)
}

app.on('second-instance', openPrefs)
app.on('window-all-closed', e => e.preventDefault())
app.on('will-quit', () => globalShortcut.unregisterAll())
app.on('before-quit', () => { app.isQuitting = true; ps?.kill() })
