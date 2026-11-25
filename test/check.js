// node test/check.js : the beat tracker locks tempo and phase, and lyrics parse and clean up as expected.
const assert = require('assert')
const { BeatCore } = require('../beat-worklet')
const { clean, parseKrc, parseLrc } = require('../lyrics')

// synthetic music fed frame by frame: kick (low), snare (mid), hats (high) as decaying pulses, plus noise
const RATE = 48000, FPS = RATE / 512
let seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const pulse = (t, start, every, decay) => { const s = ((t - start) % every + every) % every; return s < 1 / FPS ? 1 : Math.exp(-s * decay) }
function play(core, from, seconds, { kick, snare = 0, hat = 0, start = 0.137 }) {
  let t = from
  for (let f = 0; f < seconds * FPS; f++) {
    t = from + f / FPS
    const k = kick ? pulse(t, start, kick, 25) : 0, s = snare ? pulse(t, start + snare / 2, snare, 30) : 0, h = hat ? pulse(t, start + hat / 2, hat, 60) : 0
    core.push(0.002 + 0.05 * k + 0.003 * rnd(), 0.004 + 0.02 * s + 0.004 * rnd(), 0.001 + 0.01 * h + 0.001 * rnd(), t)
  }
  return t
}
const nextErr = (core, t, start, beat) => {
  const next = core.anchor + Math.ceil((t - core.anchor) / core.period) * core.period, truth = start + Math.ceil((t - start) / beat) * beat
  return Math.abs(next - truth) * 1000
}

// steady songs: tempo found, and the predicted next beat lands on the real one
for (const bpm of [128, 92, 75, 150]) {
  const core = new BeatCore(RATE), beat = 60 / bpm, t = play(core, 0, 20, { kick: beat, hat: beat })
  const got = 60 / core.period, err = nextErr(core, t, 0.137, beat)
  assert(Math.abs(got - bpm) < 1.5, `tempo ${bpm}: got ${got.toFixed(1)}`)
  assert(err < 25, `phase ${bpm}: next beat off by ${err.toFixed(0)} ms`)
  console.log(`beat ok  ${bpm} BPM -> ${got.toFixed(1)}, next beat within ${err.toFixed(0)} ms, conf ${core.conf.toFixed(2)}`)
}

// half-time feel (kick every 2 beats at 180, snare between, hats on every beat): the grid must not flip-flop
{
  const core = new BeatCore(RATE), beat = 60 / 180
  let t = play(core, 0, 6, { kick: 2 * beat, snare: 2 * beat, hat: beat })
  const first = core.period, seen = new Set()
  for (let s = 0; s < 24; s++) { t = play(core, t + 1 / FPS, 1, { kick: 2 * beat, snare: 2 * beat, hat: beat }); seen.add(Math.round(60 / core.period)) }
  const ok = [...seen].every(b => [60 / first, 120 / first, 30 / first].some(h => Math.abs(b / h - 1) < 0.05))
  assert(ok && seen.size <= 2, `half-time grid wandered: ${[...seen].join(', ')} BPM`)
  console.log(`beat ok  half-time 90/180 stays on one grid (${[...seen].join(' / ')} BPM)`)
}

// the next song in a new tempo takes over within a few seconds
{
  const core = new BeatCore(RATE)
  let t = play(core, 0, 12, { kick: 60 / 128, hat: 60 / 128 })
  t = play(core, t + 1 / FPS, 12, { kick: 60 / 92, hat: 60 / 92, start: 12.4 })
  assert(Math.abs(60 / core.period - 92) < 1.5, `tempo change 128 -> 92: got ${(60 / core.period).toFixed(1)}`)
  console.log(`beat ok  tempo change 128 -> 92 picked up (${(60 / core.period).toFixed(1)} BPM)`)
}

const k = parseKrc('[id:1]\n[0,900]<0,400,0>Song <400,500,0>- Band\n[1000,1500]<0,300,0>hel<300,300,0>lo <600,500,0>world\n[3000,500]<0,500,0>作词：someone',
  { bare: 'Song', first: 'Band' })
assert.deepStrictEqual(k.map(l => l.text), ['hello world'], 'title card and credits dropped, syllables glued')
assert.deepStrictEqual(k[0].words.map(w => [w.t, w.d, w.w]), [[1000, 600, 'hello'], [1600, 500, 'world']])

const l = parseLrc('[00:01.00]one two three\n[00:04.50]\n[00:05.00]<00:05.00>tagged <00:05.40>words')
assert.strictEqual(l.length, 3)
assert(l[0].words[1].t > 1000 && l[0].words[2].t < 4500, 'estimated words stay inside their line')
assert.deepStrictEqual(l[2].words.map(w => [w.t, w.w]), [[5000, 'tagged'], [5400, 'words']])

assert.deepStrictEqual(clean({ app: 'Chrome', title: 'Olivia Rodrigo - drivers license (Official Video)', artist: 'OliviaRodrigoVEVO' }).bare, 'drivers license')
assert.deepStrictEqual(clean({ app: 'Chrome', title: 'Olivia Rodrigo - drivers license (Official Video)', artist: 'OliviaRodrigoVEVO' }).first, 'Olivia Rodrigo')
assert.deepStrictEqual(clean({ app: 'Spotify.exe', title: 'Here Comes The Sun - Remastered 2009', artist: 'The Beatles' }).bare, 'Here Comes The Sun')
assert.deepStrictEqual(clean({ app: 'Spotify.exe', title: 'Stay', artist: 'The Kid LAROI, Justin Bieber' }).first, 'The Kid LAROI')
console.log('lyrics ok')
