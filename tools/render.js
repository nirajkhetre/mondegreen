// Makes every picture for the README, the docs site and the wiki, with Electron's own Chromium:
//   1. the logo (assets/logo*.svg) -> PNGs, build/icon.ico, the app's icon.png
//   2. fresh captures in shots/ (npm start -- --peek --demo, and --peek --demo --listen) -> docs/img/looks, docs/img/scenes
//   3. the composed cards in assets/ (banner, social preview, looks collage) -> docs/img
// Run: npm run art            (everything)
//      npm run art -- logo     (only jobs whose name contains "logo"; also: shots, banner, social, looks)
const { app, BrowserWindow, nativeImage } = require('electron')
const path = require('path')
const fs = require('fs')

app.commandLine.appendSwitch('force-device-scale-factor', '1')
const root = path.join(__dirname, '..'), at = (...p) => path.join(root, ...p), done = []
const dir = (...p) => { const d = at(...p); fs.mkdirSync(d, { recursive: true }); return d }

const LOOKS = ['sticker', 'island', 'poster', 'wave', 'gravity', 'zine', 'flap', 'thread', 'label', 'neon', 'silk', 'terminal', 'velocity', 'editorial', 'singalong', 'sequencer', 'sidechain']
const SCENES = ['aurora', 'drive', 'rave', 'lounge', 'cosmos', 'mono', 'halo', 'rooftop', 'arena', 'texts']

// pages to capture: an svg or html page, its size in CSS pixels, an optional query, where the PNG goes
const JOBS = [
  { name: 'logo', src: 'assets/logo.svg', w: 1024, h: 1024, out: 'docs/img/logo.png' },
  { name: 'logo-small', src: 'assets/logo-small.svg', w: 512, h: 512, out: 'docs/img/logo-small.png' },
  { name: 'banner', src: 'assets/card.html', w: 1280, h: 420, out: 'docs/img/banner.png' },
  { name: 'social', src: 'assets/card.html', query: { v: 'social' }, w: 1280, h: 640, out: 'docs/img/social.png' },
  { name: 'looks', src: 'assets/looks.html', w: 1280, h: 2780, out: 'docs/img/looks.png' },
]

async function render(job) {
  const src = at(job.src)
  if (!fs.existsSync(src)) return console.log(`skip ${job.name} (no ${job.src})`)
  const w = new BrowserWindow({ show: false, width: 800, height: 600, transparent: true, frame: false, webPreferences: { offscreen: true } })
  w.webContents.setFrameRate(10)
  // an svg with only a viewBox fills the page; a load right after another sometimes fails once, so retry
  for (let n = 0; ; n++) { try { await w.loadFile(src, { query: job.query || {} }); break } catch (e) { if (n > 2) throw e; await new Promise(r => setTimeout(r, 400)) } }
  // then the page is laid out at the job's size through DevTools, since a real window can't be taller than the screen
  // (attach only after the load: before it, the first command never answers)
  const dbg = w.webContents.debugger
  dbg.attach('1.3')
  await dbg.sendCommand('Emulation.setDeviceMetricsOverride', { width: job.w, height: job.h, deviceScaleFactor: 1, mobile: false })
  await dbg.sendCommand('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } })
  await w.webContents.executeJavaScript('document.fonts.ready.then(() => Promise.all([...document.images].map(i => i.decode().catch(() => {}))))').catch(() => {})
  await new Promise(r => setTimeout(r, 700))
  const { data } = await dbg.sendCommand('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: job.w, height: job.h, scale: 1 } })
  dir(path.dirname(job.out))
  fs.writeFileSync(at(job.out), Buffer.from(data, 'base64'))
  done.push(w) // destroying an offscreen window right before the next load stalls it; close them all at the end
  console.log(`wrote ${job.out}`)
}

// a .ico holding PNG frames (Windows Vista and later read these)
function ico(frames) {
  const head = Buffer.alloc(6 + 16 * frames.length)
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(frames.length, 4)
  let off = head.length
  frames.forEach(({ size, png }, i) => {
    const e = 6 + 16 * i
    head.writeUInt8(size >= 256 ? 0 : size, e); head.writeUInt8(size >= 256 ? 0 : size, e + 1)
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(png.length, e + 8); head.writeUInt32LE(off, e + 12)
    off += png.length
  })
  return Buffer.concat([head, ...frames.map(f => f.png)])
}

function icons() {
  const big = nativeImage.createFromPath(at('docs/img/logo.png')), small = nativeImage.createFromPath(at('docs/img/logo-small.png'))
  if (big.isEmpty() || small.isEmpty()) return
  const size = (img, s) => img.resize({ width: s, height: s, quality: 'best' }).toPNG()
  dir('build')
  // small sizes use the simpler mark (no ball trail), big ones the full one
  const frames = [16, 20, 24, 32, 40, 48, 64, 128, 256].map(s => ({ size: s, png: size(s <= 48 ? small : big, s) }))
  fs.writeFileSync(at('build/icon.ico'), ico(frames))
  fs.writeFileSync(at('build/icon.png'), size(big, 512))
  fs.writeFileSync(at('icon.png'), size(small, 64)) // the tray and window icon the app loads
  fs.writeFileSync(at('docs/favicon.png'), size(small, 64))
  fs.writeFileSync(at('docs/apple-touch-icon.png'), size(big, 180))
  console.log('wrote build/icon.ico, build/icon.png, icon.png, docs/favicon.png')
}

// the overlay captures are transparent and wide: trim each to what's drawn
function trim(img, pad = 22) {
  const { width: W, height: H } = img.getSize(), px = img.toBitmap()
  let x0 = W, y0 = H, x1 = -1, y1 = -1
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 14) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
  }
  if (x1 < 0) return img
  const x = Math.max(0, x0 - pad), y = Math.max(0, y0 - pad)
  return img.crop({ x, y, width: Math.min(W, x1 + pad + 1) - x, height: Math.min(H, y1 + pad + 1) - y })
}

function shots() {
  const from = f => { const p = at('shots', f); return fs.existsSync(p) ? nativeImage.createFromPath(p) : null }
  // each look is captured twice, a beat apart; keep the frame with more drawn (a capture between lines is nearly empty)
  const fuller = s => [`${s}-a.png`, `${s}-b.png`].filter(f => fs.existsSync(at('shots', f))).sort((a, b) => fs.statSync(at('shots', b)).size - fs.statSync(at('shots', a)).size)[0]
  for (const s of LOOKS) { const f = fuller(s); if (f) fs.writeFileSync(path.join(dir('docs/img/looks'), `${s}.png`), trim(from(f)).toPNG()) }
  for (const s of SCENES) {
    const i = from(`scene-${s}-b.png`) || from(`scene-${s}-a.png`)
    if (i) fs.writeFileSync(path.join(dir('docs/img/scenes'), `${s}.jpg`), i.resize({ width: 1600, quality: 'best' }).toJPEG(84))
  }
  const st = from('settings.png')
  if (st) fs.writeFileSync(at('docs/img/settings.jpg'), st.toJPEG(88))
  console.log('wrote docs/img/looks, docs/img/scenes, docs/img/settings.jpg')
}

app.whenReady().then(async () => {
  const only = process.argv.slice(2).find(a => !a.startsWith('-') && !a.endsWith('.js'))
  const want = name => !only || name.includes(only)
  for (const j of JOBS.filter(j => j.name.startsWith('logo'))) if (want(j.name)) await render(j)
  if (want('logo')) icons()
  if (want('shots')) shots()
  for (const j of JOBS.filter(j => !j.name.startsWith('logo'))) if (want(j.name)) await render(j)
  app.quit()
})
