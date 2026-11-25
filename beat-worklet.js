// Beat tracker on the audio thread. Loopback audio is split into low / mid / high bands, turned into an onset
// envelope (~94 frames a second), and the tempo is found by autocorrelation. A beat grid is then locked to the
// onsets, so the page knows where the NEXT beat lands and can hit it on time instead of reacting late.
const HOP = 512

class BeatCore {
  constructor(rate) {
    this.fps = rate / HOP
    this.n = Math.round(8 * this.fps) // 8 s of onset history
    this.env = new Float32Array(this.n)
    this.i = 0; this.frames = 0
    this.prev = [0, 0, 0]; this.mean = 0; this.dev = 0.05; this.lastHit = -1
    this.period = 0; this.anchor = 0; this.conf = 0 // seconds, seconds, 0..1
    this.challenger = 0; this.streak = 0
  }

  ago(k) { return this.env[(this.i - 1 - k + 2 * this.n) % this.n] } // onset k frames ago

  // One frame of band powers and the frame's time in seconds. Returns true on a raw onset (kick or snare).
  push(low, mid, high, t) {
    const l = [Math.log1p(1e3 * low), Math.log1p(1e3 * mid), Math.log1p(1e3 * high)]
    const flux = 1.4 * Math.max(0, l[0] - this.prev[0]) + 0.8 * Math.max(0, l[1] - this.prev[1]) + 0.5 * Math.max(0, l[2] - this.prev[2])
    this.prev = l
    this.env[this.i] = flux; this.i = (this.i + 1) % this.n; this.frames++
    this.mean += (flux - this.mean) * 0.02; this.dev += (Math.abs(flux - this.mean) - this.dev) * 0.02
    let hit = false
    if (flux > this.mean + 2.4 * this.dev && t - this.lastHit > 0.2) { this.lastHit = t; hit = true }
    if (this.frames % 24 === 0 && this.frames > 3 * this.fps) this.lock(t)
    return hit
  }

  // Tempo by autocorrelation (with a soft preference for ~120 BPM against double/half errors), then phase.
  lock(t) {
    const n = Math.min(this.frames, this.n), fps = this.fps
    let mean = 0
    for (let k = 0; k < n; k++) mean += this.ago(k)
    mean /= n
    // a light blur, so a beat period that falls between two frames still makes one clear peak
    const x = new Float32Array(n)
    let r0 = 0
    for (let k = 0; k < n; k++) {
      x[k] = 0.5 * this.ago(k) + 0.25 * (this.ago(k + 1) + (k ? this.ago(k - 1) : this.ago(k))) - mean
      r0 += x[k] * x[k]
    }
    if (r0 < 1e-9) { this.conf *= 0.7; return }
    const lo = Math.floor(fps * 60 / 200), hi = Math.ceil(fps * 60 / 60)
    const r = new Float32Array(hi + 2)
    for (let L = lo - 1; L <= hi + 1; L++) {
      let s = 0
      for (let k = 0; k + L < n; k++) s += x[k] * x[k + L]
      r[L] = s / r0
    }
    let best = 0, lag = 0
    for (let L = lo; L <= hi; L++) {
      if (r[L] < r[L - 1] || r[L] < r[L + 1]) continue
      const bpm = 60 * fps / L, s = r[L] * Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.8) ** 2)
      if (s > best) { best = s; lag = L }
    }
    if (!lag) { this.conf *= 0.7; return }
    const a = r[lag - 1], b = r[lag], c = r[lag + 1], den = a - 2 * b + c
    const cand = (lag + (den ? 0.5 * (a - c) / den : 0)) / fps, candConf = Math.min(1, r[lag] * 2.5)
    // Hold the grid steady. Small wobbles blend in. Half/double (and 2:3) tempo is the same groove heard
    // differently, so it never resets the grid. A truly new tempo must win 4 checks in a row (~1 s) to take over.
    const ratio = this.period ? cand / this.period : 0
    if (!this.period) { if (candConf > 0.3) { this.period = cand; this.anchor = 0 } }
    else if (Math.abs(ratio - 1) < 0.05) { this.period += (cand - this.period) * 0.15; this.streak = 0 }
    else if (![0.5, 2 / 3, 1.5, 2].some(h => Math.abs(ratio / h - 1) < 0.045) && candConf > 0.35) {
      if (this.streak && Math.abs(cand / this.challenger - 1) < 0.04) this.streak++
      else { this.challenger = cand; this.streak = 1 }
      if (this.streak >= 4) { this.period = cand; this.anchor = 0; this.streak = 0 }
    }
    if (!this.period) { this.conf = candConf; return }
    // confidence in OUR grid: how strongly the onsets repeat at the current period
    const at = this.period * fps, L0 = Math.floor(at), f = at - L0
    this.conf = L0 + 1 <= hi + 1 ? Math.max(0, Math.min(1, ((1 - f) * r[L0] + f * r[L0 + 1]) * 2.5)) : candConf

    // phase: the offset into the period where the last ~4 s of onsets pile up
    const P = this.period * fps, beats = Math.max(2, Math.floor(Math.min(n, 4 * fps) / P))
    let top = -1, ph = 0
    for (let o = 0; o < P; o += 0.5) {
      let s = 0
      for (let j = 0; j < beats; j++) {
        const k = Math.round(o + j * P), w = 1 - j / (beats + 1)
        s += w * (this.ago(k) + 0.5 * (this.ago(k + 1) + (k ? this.ago(k - 1) : 0)))
      }
      if (s > top) { top = s; ph = o }
    }
    const beatAt = t - ph / fps
    if (!this.anchor) { this.anchor = beatAt; return }
    let d = ((beatAt - this.anchor) / this.period) % 1
    if (d > 0.5) d -= 1
    if (d < -0.5) d += 1
    this.anchor = beatAt - d * 0.5 * this.period // nudge the grid halfway toward what we heard
  }
}

if (typeof registerProcessor !== 'undefined') {
  registerProcessor('beat', class extends AudioWorkletProcessor {
    constructor() {
      super()
      this.core = new BeatCore(sampleRate)
      const k = fc => 1 - Math.exp(-2 * Math.PI * fc / sampleRate)
      this.kLow = k(150); this.kMid = k(3000)
      this.a = 0; this.b = 0; this.m = 0
      this.acc = [0, 0, 0, 0]; this.cnt = 0
    }
    process(inputs) {
      const ch = inputs[0]
      if (!ch || !ch.length) return true
      const L = ch[0], R = ch[1] || ch[0]
      for (let i = 0; i < L.length; i++) {
        const x = 0.5 * (L[i] + R[i])
        this.a += (x - this.a) * this.kLow; this.b += (this.a - this.b) * this.kLow // 2-pole lowpass ~150 Hz
        this.m += (x - this.m) * this.kMid // lowpass ~3 kHz
        const mid = this.m - this.b, high = x - this.m
        this.acc[0] += this.b * this.b; this.acc[1] += mid * mid; this.acc[2] += high * high; this.acc[3] += x * x
      }
      this.cnt += L.length
      if (this.cnt >= HOP) {
        const n = this.cnt, low = this.acc[0] / n, mid = this.acc[1] / n, high = this.acc[2] / n
        const hit = this.core.push(low, mid, high, currentTime)
        const c = this.core
        // every other frame is plenty for the page (~47 a second); onsets go out at once
        if (hit || (this.sent = !this.sent)) this.port.postMessage({ t: currentTime, low, mid, high, rms: Math.sqrt(this.acc[3] / n), hit, period: c.period, anchor: c.anchor, conf: c.conf })
        this.acc.fill(0); this.cnt = 0
      }
      return true
    }
  })
}

if (typeof module !== 'undefined') module.exports = { BeatCore }
