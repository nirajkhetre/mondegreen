const { app, BrowserWindow, Tray, Menu, nativeImage, screen, session, desktopCapturer, ipcMain, globalShortcut } = require('electron')
const { spawn } = require('child_process')
const readline = require('readline')
const path = require('path')
const fs = require('fs')
const lyrics = require('./lyrics')

app.userAgentFallback = `mondegreen/${app.getVersion()} (desktop lyrics overlay)`
// PowerShell can't read inside the app archive, so the installed app ships its .ps1 readers unpacked next to it
const scripts = __dirname.replace(/app\.asar$/, 'app.asar.unpacked')
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
// we never play media, so stay out of Windows' media controls (and out of our own now-playing reader)
app.commandLine.appendSwitch('disable-features', 'HardwareMediaKeyHandling,MediaSessionService,SpareRendererForSitePerProcess')
if (!app.requestSingleInstanceLock()) process.exit(0)

const STYLES = ['sticker', 'island', 'poster', 'wave', 'gravity', 'zine', 'flap', 'thread', 'label', 'neon', 'silk', 'terminal', 'velocity', 'editorial', 'singalong', 'sequencer', 'sidechain']
const DEFAULTS = {
  style: 'sticker', size: 1, punch: 0.7, colors: 'art', accent: '#c6ff3d', display: 0, x: 0.5, y: 0.9,
  next: true, singer: true, tag: true, hideAfter: 15, delay: 0, offsets: {}, login: false, fps: 60, scene: 'aurora',
}
const SCENES = ['aurora', 'drive', 'rave', 'lounge', 'cosmos', 'mono', 'halo', 'rooftop', 'arena', 'texts']
const peek = process.argv.includes('--peek'), demo = process.argv.includes('--demo'), autostart = process.argv.includes('--autostart')
const file = path.join(app.getPath('userData'), 'settings.json')
const cache = path.join(app.getPath('userData'), 'lyrics')
let S = { ...DEFAULTS }
try { S = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(file, 'utf8')) } } catch {}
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

// ---- now playing: Windows' media session API via a small PowerShell reader that prints changes ----
// every window gets what's playing; the last of each is kept for windows that open later (settings, listen mode)
function onTrack(d) {
  lastNp = d; send('np', d)
  if (d.playing && d.title) ensureOverlay()
  const key = d.title ? `${d.artist}|${d.title}` : ''
  if (key === track) return
  track = key; lastFound = null
  if (key) lyrics.find(d, cache).then(r => { if (track !== key) return; lastFound = { key, lyrics: r.lyrics, art: r.art }; send('found', lastFound) })
}

// ---- listen mode: a full-screen window for when the music is the only thing on ----
function openListen() {
  if (listenWin && !listenWin.isDestroyed()) return listenWin.focus()
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  listenWin = new BrowserWindow({
    ...d.bounds, frame: false, fullscreen: true, backgroundColor: '#05040a', show: false, title: 'mondegreen · listen', icon: path.join(__dirname, 'icon.png'),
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
// play / pause / skip, for the controls in listen mode
function control(cmd) {
  spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(scripts, 'control.ps1'), '-Do', cmd], { windowsHide: true })
}
function watch() {
  // MG_FAKE="artist|title|durationMs|startMs" pretends that song is playing, for checking sync without music
  if (process.env.MG_FAKE) {
    const [artist, title, dur, start] = process.env.MG_FAKE.split('|')
    return setTimeout(() => onTrack({ app: 'Spotify.exe', artist, title, album: '', dur: +dur, pos: +start, at: Date.now(), playing: true }), 500)
  }
  ps = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(scripts, 'nowplaying.ps1'), '-Parent', process.pid],
    { windowsHide: true })
  readline.createInterface({ input: ps.stdout }).on('line', l => {
    let d
    try { d = JSON.parse(l) } catch { return }
    onTrack(d)
  })
  ps.on('exit', () => { if (!app.isQuitting) setTimeout(watch, 2000) })
}

function openPrefs() {
  if (prefs && !prefs.isDestroyed()) return prefs.show(), prefs.focus()
  prefs = new BrowserWindow({
    width: 1120, height: 760, minWidth: 960, minHeight: 640, frame: false, backgroundColor: '#f3eee4', show: false, title: 'mondegreen',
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
    { label: listenWin ? 'Leave listen mode' : 'Listen mode (full screen)', click: toggleListen },
    { label: 'Settings…', click: openPrefs },
    { label: 'Look', submenu: STYLES.map(s => ({ label: s[0].toUpperCase() + s.slice(1), type: 'radio', checked: S.style === s, click: () => apply({ style: s }) })) },
    { label: 'Place on screen…', click: () => move(true) },
    { label: hidden ? 'Show lyrics' : 'Hide lyrics', click: toggle },
    { type: 'separator' },
    { label: 'Quit mondegreen', click: () => app.quit() },
  ]))
}
function toggle() { hidden = !hidden; if (overlay && !overlay.isDestroyed()) hidden ? overlay.hide() : overlay.showInactive(); menu() }

ipcMain.handle('get', () => ({
  settings: S, styles: STYLES, scenes: SCENES, state, demo, peek, np: lastNp, found: lastFound,
  displays: screen.getAllDisplays().map((d, i) => ({ i, w: d.size.width, h: d.size.height, primary: d.id === screen.getPrimaryDisplay().id })),
}))
ipcMain.on('set', (_, patch) => apply(patch))
ipcMain.on('move', (_, on) => move(on))
ipcMain.on('tap', () => overlay?.webContents.send('tap'))
ipcMain.on('nudge', (_, ms) => overlay?.webContents.send('nudge', ms))
ipcMain.on('offset', (_, { key, ms }) => apply({ offsets: { ...S.offsets, [key]: ms } }))
ipcMain.on('state', (_, s) => { state = s; prefs?.webContents.send('state', s) })
ipcMain.on('close-prefs', () => prefs?.close())
ipcMain.on('listen', (_, on) => on ? openListen() : closeListen())
ipcMain.on('control', (_, cmd) => ['toggle', 'next', 'prev'].includes(cmd) && control(cmd))
ipcMain.on('log', (_, m) => peek && console.log(m))
// with --peek, page warnings and errors (a shader that won't compile, a script error) print here too
app.on('web-contents-created', (_, wc) => peek && wc.on('console-message', e => {
  if (e.level === 'warning' || e.level === 'error') console.log(`[page ${e.level}] ${e.message} ${(e.sourceId || '').split('/').pop()}:${e.lineNumber}`)
}))

app.whenReady().then(() => {
  // System audio (loopback) for the beat: the page asks for display media, we hand it the speakers' mix.
  session.defaultSession.setDisplayMediaRequestHandler((_req, cb) =>
    desktopCapturer.getSources({ types: ['screen'] }).then(s => cb({ video: s[0], audio: 'loopback' })))

  // what's playing is read from the start (PowerShell takes a second to warm up); after a login launch, a few seconds later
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
      await wait(3500); await shot(prefs, 'settings.png')
      // with --listen, open listen mode and grab every scene (twice, a moment apart), then the saved scene goes back
      if (process.argv.includes('--listen')) {
        openListen(); await wait(3000)
        // --scene=<name> grabs just that one, plus a burst of frames
        const keep = { scene: S.scene }, only = process.argv.find(a => a.startsWith('--scene='))?.slice(8)
        for (const s of only ? [only] : SCENES) {
          Object.assign(S, { scene: s }); send('settings', S); await wait(2800); await shot(listenWin, `scene-${s}-a.png`); await wait(1400); await shot(listenWin, `scene-${s}-b.png`)
          if (only) for (let n = 1; n <= 6; n++) { await wait(650); await shot(listenWin, `scene-${s}-${n}.png`) }
        }
        Object.assign(S, keep); send('settings', S)
        return
      }
      // with --demo, grab every look on the real overlay (twice, a beat apart), then put the saved look back
      // (--look=<name> grabs just that look, plus a fast burst of frames to judge its motion)
      if (demo) {
        const keep = S.style, only = process.argv.find(a => a.startsWith('--look='))?.slice(7)
        for (const s of only ? [only] : STYLES) {
          S.style = s; send('settings', S); await wait(2600); await shot(overlay, `${s}-a.png`); await wait(700); await shot(overlay, `${s}-b.png`)
          if (only) for (let n = 1; n <= 12; n++) { await wait(90); await shot(overlay, `${s}-${n}.png`) }
        }
        S.style = keep; send('settings', S)
      }
      else for (let n = 1; n <= 8; n++) { await wait(1500); await shot(overlay, `${n}.png`) }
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
