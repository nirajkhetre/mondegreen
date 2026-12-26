// What both windows share: the song clock locked to the player's own timestamps, the lyrics and album colours,
// the beat from system audio, and the sync fixes (nudge, tap). The overlay and the full-screen listen mode each
// create one with Live({...}) and get a ready-made frame of everything to draw from frame(now).
const { ipcRenderer } = require('electron')
const log = m => ipcRenderer.send('log', m)

/** Draws at an even share of the screen's own rate (every frame, every second one...), so motion never stutters. Short gaps are
 *  waited out frame by frame, because a timer is too coarse for them; long ones are slept through. draw(now, T, due) gets the
 *  screen's frame time and how long this frame was meant to take, and answers how many a second it wants next; 0 rests until the next wake.
 *  A computer that can't keep up with more than 60 gets 60: an even 60 looks better than a ragged 120. */
function Pace(draw) {
  let raf = 0, timer = 0, T = 0, last = 0, seen = [], soon = false, due = 0, prev = 0, late = 0, took = 0, meant = 0, count = 0
  const ask = () => { timer = 0; raf = requestAnimationFrame(tick) }
  function tick(now) {
    raf = 0
    if (!soon && now - prev < due - T / 2) return ask() // not yet
    soon = false
    if (T && due) { // is it still what was measured? A busy start can fool it, and the window may be on another screen by now
      took += now - prev; meant += due
      if (++count === 40) { if (Math.abs(took / meant - 1) > 0.2) T = due = 0; took = meant = count = 0 }
    }
    if (!T) { if (last) seen.push(now - last); last = now; if (seen.length === 9) { T = seen.sort((a, b) => a - b)[3]; seen = []; last = 0 } }
    if (due && late < 1) late = Math.min(1, Math.max(0, late + (now - prev > due * 1.6 ? 0.02 : -0.004)))
    prev = now
    let fps = draw(now, T, due); if (late >= 1 && fps > 60) fps = 60
    const n = T ? Math.max(1, Math.floor(1000 / T / fps + 0.2)) : 1
    due = fps ? n * T : 0
    if (!fps) last = 0
    else if (!raf && !timer) { if (n < 6) ask(); else timer = setTimeout(ask, Math.max(0, (n - 1.5) * T - (performance.now() - now))) }
  }
  return again => { soon = true; if (again) late = 0; if (raf) return; clearTimeout(timer); ask() }
}

function Live(on = {}) {
  const L = { S: null, np: {}, pos: 0, info: null, parts: null, key: '', data: undefined, art: null, accent: Stage.HOME, palette: null, loadedAt: 0, demo: false, peek: false, energy: 0, vocal: 0 }
  let artColor = null, shown = 0, shownAt = 0, lastP = 0

  // ---- settings and what's playing ----
  ipcRenderer.invoke('get').then(r => {
    L.demo = r.demo; L.peek = r.peek
    settings(r.settings)
    if (r.np) track(r.np)
    if (r.found) found(r.found)
  })
  ipcRenderer.on('settings', (_, s) => settings(s))
  ipcRenderer.on('np', (_, d) => track(d))
  ipcRenderer.on('found', (_, r) => found(r))
  ipcRenderer.on('cover', (_, r) => r.key === L.key && cover(r.art))
  ipcRenderer.on('skip', (_, dir) => { on.skip?.(dir); on.wake?.() }) // next or back was pressed; the player hasn't answered yet

  function settings(s) { L.S = s; paint(); on.settings?.(s) }
  function paint() {
    if (!L.S) return
    L.accent = L.S.colors === 'art' ? artColor || Stage.HOME : L.S.accent
    on.accent?.(L.accent)
    report()
  }
  const report = () => on.reports !== false && ipcRenderer.send('state', {
    key: L.key, title: L.np.title, artist: L.np.artist, playing: !!L.np.playing, source: L.data?.source || null, kind: L.data?.kind || null,
    found: L.data === undefined ? 'looking' : L.data ? 'yes' : 'no', offset: L.S?.offsets?.[L.key] || 0, art: L.art, accent: L.accent,
  })
  function track(d) {
    if (L.demo) return
    L.np = d
    const k = d.title ? `${d.artist}|${d.title}` : ''
    if (k !== L.key) {
      L.key = k; L.data = undefined; L.art = artColor = L.palette = L.info = L.parts = null; L.loadedAt = performance.now(); trace.length = 0
      on.track?.(d)
      paint()
    }
    on.state?.(d); on.wake?.()
  }
  function cover(url) {
    if (!url || url === L.art) return
    L.art = url; on.art?.(url)
    Stage.vibrant(url).then(c => { if (url === L.art && c) { artColor = c; paint() } })
    Stage.palette(url).then(p => { if (url === L.art && p) { L.palette = p; on.palette?.(p) } })
    report()
  }
  function found(r) {
    if (r.key !== L.key) return
    L.info = r.info || null; L.parts = Song.read(r.lyrics?.lines)
    L.data = r.lyrics ? { ...r.lyrics, lines: Song.open(r.lyrics.lines, { ...L.info, title: L.np.title, artist: L.np.artist, album: L.np.album || L.info?.album }) } : null; L.loadedAt = performance.now()
    on.lyrics?.(L.data)
    cover(r.art)
    report(); on.wake?.()
  }

  // Song position. The player stamps each position report with its own clock (np.at), so between reports we
  // extrapolate exactly; small disagreements glide in instead of jumping, seeks snap.
  function songPos(now) {
    const np = L.np, target = np.playing ? np.pos + (Date.now() - np.at) * (np.rate || 1) : np.pos || 0
    const est = shown + (np.playing ? (now - shownAt) * (np.rate || 1) : 0)
    shown = Math.abs(target - est) > 250 ? target : est + (target - est) * 0.06
    shownAt = now; L.pos = shown
    return shown - (L.S.delay || 0) + (L.S.offsets?.[L.key] || 0)
  }

  // ---- sync fixes: nudge, or tap when you hear a line start ----
  function setOffset(ms) {
    ipcRenderer.send('offset', { key: L.key, ms: Math.round(ms) })
    on.message?.(ms ? `Words ${Math.abs(ms / 1000).toFixed(1)} s ${ms > 0 ? 'earlier' : 'later'}, for this song` : 'Words as timed', 2200)
  }
  ipcRenderer.on('nudge', (_, ms) => on.reports !== false && L.key && setOffset((L.S.offsets[L.key] || 0) + ms))
  ipcRenderer.on('tap', () => {
    if (on.reports === false) return
    const lines = L.data?.lines?.filter(l => l.text && !l.title)
    if (!lines?.length) return
    const n = lines.reduce((a, l) => Math.abs(l.t - lastP) < Math.abs(a.t - lastP) ? l : a)
    if (Math.abs(n.t - lastP) < 4000) setOffset((L.S.offsets[L.key] || 0) + n.t - lastP)
  })

  // ---- ears: system audio -> beat tracker worklet (tempo + phase) and an analyser for spectrum looks ----
  let ctx, an, spec
  const beat = { period: 0, anchor: 0, conf: 0, hitT: -9, mid: 0, rms: 0, low: 0, high: 0 }
  let peak = 1e-4, vPeak = 1e-7, lPeak = 1e-7, hPeak = 1e-7
  const level = { low: 0, mid: 0, high: 0 }
  async function ears() {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ audio: true, video: true })
      stream.getVideoTracks().forEach(t => t.stop())
      ctx = new AudioContext({ latencyHint: 'interactive' })
      await ctx.audioWorklet.addModule('beat-worklet.js')
      const src = ctx.createMediaStreamSource(stream), node = new AudioWorkletNode(ctx, 'beat'), mute = ctx.createGain()
      mute.gain.value = 0
      src.connect(node).connect(mute).connect(ctx.destination) // keeps the worklet pulled; it outputs silence anyway
      an = ctx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = 0.55; spec = new Uint8Array(an.frequencyBinCount)
      src.connect(an)
      node.port.onmessage = ({ data: m }) => {
        Object.assign(beat, m)
        if (m.hit) beat.hitT = m.t
        peak = Math.max(m.rms, peak * 0.9995); L.energy += (m.rms / peak - L.energy) * 0.04
        vPeak = Math.max(m.mid, vPeak * 0.999); L.vocal += (Math.sqrt(m.mid / vPeak) - L.vocal) * 0.3
        lPeak = Math.max(m.low, lPeak * 0.999); hPeak = Math.max(m.high, hPeak * 0.999)
        level.low += (Math.sqrt(m.low / lPeak) - level.low) * 0.35; level.high += (Math.sqrt(m.high / hPeak) - level.high) * 0.35; level.mid = L.vocal
        if (L.peek) watchSync(m)
      }
      log(`audio: loopback ok, ${ctx.sampleRate} Hz`)
    } catch (e) { log(`audio: no loopback (${e.message}); lyrics still sync, visuals won't pulse`) }
  }
  ears()
  const listen = run => { if (ctx) { if (!run) ctx.state === 'running' && ctx.suspend(); else ctx.state === 'suspended' && ctx.resume() } }

  function beatNow() {
    if (!ctx) return { kick: 0, phase: 0, beat: 0, bpm: 0 }
    const t = ctx.currentTime - (L.S.delay || 0) / 1000
    if (beat.conf > 0.3 && beat.period > 0.25) {
      const x = (t - beat.anchor) / beat.period, n = Math.floor(x), ph = x - n
      return { kick: Math.exp(-ph * beat.period / 0.12), phase: ph, beat: n, bpm: 60 / beat.period }
    }
    const since = t - beat.hitT // no steady tempo (ballads, intros): react to hits instead
    return { kick: since >= 0 ? Math.exp(-since / 0.12) : 0, phase: Math.min(1, since / 0.5), beat: Math.round(beat.hitT * 100), bpm: 0 }
  }

  const BANDS = Array.from({ length: 25 }, (_, j) => Math.round(2 * Math.pow(170, j / 24))) // log-spaced bins, ~90 Hz to ~16 kHz
  function spectrum() {
    if (!an) return null
    an.getByteFrequencyData(spec)
    return BANDS.slice(0, 24).map((b, j) => {
      let m = 0
      for (let i = b; i <= Math.max(b, BANDS[j + 1] - 1); i++) m = Math.max(m, spec[i])
      return Math.max(0, (m - 90) / 150)
    })
  }

  // ---- one frame of everything: where the song is, the beat, and how loud each part is ----
  let pausedAt = 0, logAt = 0, swell = 0, then = 0
  const ease = (to, dt) => swell += (to - swell) * (1 - Math.exp(-dt * 3)) // the chorus comes up over a third of a second or so, never at once
  function frame(now, { wantSpectrum = false } = {}) {
    const dt = Math.min(0.1, (now - then) / 1000); then = now
    if (L.demo) { pausedAt = 0; const f = Stage.demoFrame(now); L.pos = f.p; return { ...f, low: 0.45 + 0.5 * f.kick, high: 0.5, bpm: 112, pausedFor: 0, chorus: ease(f.p > 8000 ? 1 : 0, dt), soon: 0, rest: null, prog: 0.36 } }
    if (L.np.playing) pausedAt = 0; else if (!pausedAt) pausedAt = now
    const pausedFor = pausedAt ? now - pausedAt : 0, paused = pausedFor > 1500 // players blip "not playing" for a moment
    const b = beatNow(), p = songPos(now)
    lastP = p
    if (L.peek && now - logAt > 5000) {
      logAt = now
      log(`t=${(p / 1000).toFixed(1)}s ${L.data ? `${L.data.source}/${L.data.kind}` : L.data === null ? 'no lyrics' : 'looking'} bpm=${b.bpm.toFixed(0)} conf=${beat.conf.toFixed(2)} energy=${L.energy.toFixed(2)}`)
      log(syncReport())
    }
    const quiet = paused ? 0 : 1, w = Song.where(L.parts || [], p)
    return {
      now, p, prog: L.np.dur ? Math.min(1, Math.max(0, L.pos / L.np.dur)) : 0, chorus: ease(quiet * w.chorus, dt), soon: quiet * w.soon, rest: paused ? null : w.rest, playing: !!L.np.playing && !paused, paused, pausedFor, kick: quiet * b.kick * Math.min(1, 0.35 + L.energy), phase: b.phase, beat: b.beat, bpm: b.bpm,
      energy: quiet * L.energy, vocal: quiet * L.vocal, low: quiet * level.low, high: quiet * level.high, spectrum: paused || !wantSpectrum ? null : spectrum(),
    }
  }

  // ---- --peek only: measure sync against the real audio instead of trusting it ----
  // lyrics: where vocals coming back after a pause sit against the line starts. beat: how far drum hits land from the grid.
  const trace = [], hitErr = []
  function watchSync(m) {
    if (L.np.playing && L.data?.lines) { trace.push([lastP, Math.log1p(1e4 * m.mid)]); if (trace.length > 2800) trace.shift() }
    if (m.hit && beat.conf > 0.3 && beat.period) {
      const x = (m.t - beat.anchor) / beat.period, e = (x - Math.round(x)) * beat.period * 1000
      if (Math.abs(e) < beat.period * 250) { hitErr.push(e); if (hitErr.length > 80) hitErr.shift() } // on-beat hits only
    }
  }
  function syncReport() {
    const med = a => [...a].sort((x, y) => x - y)[a.length >> 1]
    const beatTxt = hitErr.length > 8
      ? `beat: on-beat hits are ${med(hitErr.map(Math.abs)).toFixed(0)} ms from the grid (median), grid is ${Math.abs(med(hitErr)).toFixed(0)} ms ${med(hitErr) > 0 ? 'early' : 'late'} on average (${hitErr.length} hits)`
      : 'beat: not enough hits yet'
    if (trace.length < 500) return `${beatTxt}; lyrics: collecting`
    const at = t => { let lo = 0, hi = trace.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; trace[m][0] < t ? lo = m + 1 : hi = m } return trace[lo][1] }
    const mean = (a, b) => { let s = 0, n = 0; for (let t = a; t <= b; t += 25) { s += at(t); n++ } return s / n }
    const t0 = trace[0][0] + 2000, t1 = trace[trace.length - 1][0] - 2000
    const starts = L.data.lines.filter((l, i) => {
      const prev = L.data.lines[i - 1], prevEnd = prev ? prev.words.at(-1).t + prev.words.at(-1).d : -1e9
      return l.text && !l.title && l.t - prevEnd > 450 && l.t > t0 && l.t < t1
    }).map(l => l.t)
    if (starts.length < 4) return `${beatTxt}; lyrics: waiting for more phrase starts (${starts.length})`
    let best = -1e9, lag = 0
    for (let l = -1200; l <= 1200; l += 20) {
      let s = 0
      for (const t of starts) s += mean(t + l, t + l + 250) - mean(t + l - 300, t + l - 50)
      if (s > best) { best = s; lag = l }
    }
    return `${beatTxt}; lyrics: vocals come in ${lag >= 0 ? lag + ' ms after' : -lag + ' ms before'} the lyric line starts (${starts.length} phrase starts)`
  }

  return Object.assign(L, { frame, listen, log, wake: () => on.wake?.() })
}
