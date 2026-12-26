// The page side of film.js: a desk, the real stage over it, and a two-line song that repeats without a seam.
const Q = new URLSearchParams(location.search), $ = s => document.querySelector(s), PERIOD = 7500, BEAT = PERIOD / 14
const TEXT = [['now every word comes floating into view', 'singing out loud like every line was true'], ['I used to hum the parts I never knew', 'turn it up and let the chorus pull me through']][+Q.get('text') || 0]
const syl = w => Math.max(1, (w.toLowerCase().match(/[aeiouy]+/g) || []).length)
const lines = Array.from({ length: 12 }, (_, i) => {
  const ws = TEXT[i % 2].split(' '), n = ws.reduce((a, w) => a + syl(w), 0), t = 900 + i * PERIOD / 2, span = 5 * BEAT; let k = 0
  return { t, d: 5.4 * BEAT, text: TEXT[i % 2], fresh: i % 2 === 1, chorus: i % 2 === 1, part: i % 2 + 1, words: ws.map(w => { const o = { t: t + span * k / n, d: span * syl(w) / n * 0.96, w, sp: true }; k += syl(w); return o }) }
})
// the editor shows this app's own code
const screenful = Q.has('screen'), esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
fetch('../live.js').then(r => r.text()).then(t => {
  const rows = screenful ? t.split('\n').filter(r => r.length > 1 && r.length < 66).slice(8, 21) : t.split('\n').slice(12, 16)
  $('.code').innerHTML = rows.map((r, i) => `<div n="${i + 13}">${esc(r.slice(0, 150)).replace(/(\/\/.*|\*\*? .*)$|('[^']*')|\b(const|let|if|else|return|function|for|new)\b/g, (m, a, b, c) => a ? `<i>${a}</i>` : b ? `<b>${b}</b>` : `<u>${c}</u>`) || ' '}</div>`).join('')
})
document.body.classList.toggle('screen', screenful)
for (const d of (screenful ? 'wall,doc,code' : Q.get('desk') || 'code').split(',')) $(`.${d}`).classList.add('on')
const box = $('#stage'), stage = Stage(box), size = +(Q.get('size') || 1), looks = (Q.get('looks') || 'bounce').split(',')
box.style.scale = size; box.style.bottom = Q.get('up') || '0px'
stage.accent(`#${Q.get('c') || Stage.HOME.slice(1)}`); stage.art(cover())
const wear = style => stage.set({ style, x: 0.5, y: 0.9, punch: 0.7, next: Q.get('next') !== '0', tag: false })
wear(looks[0]); stage.lyrics({ kind: 'word', lines })
let from = 0, was = 0
function go(now) { // now = the song's time; the film starts at PERIOD, so nothing on the picture is a beginning
  requestAnimationFrame(go)
  const p = from ? now - from : 900 + PERIOD * 0.4, since = (p - 900) % BEAT
  if (looks.length > 1) { const i = Math.max(0, Math.floor((p - 900 - PERIOD + 420) / (PERIOD / 2))) % looks.length; if (i !== was) wear(looks[was = i]) }
  stage.frame({ now, p, playing: true, paused: false, kick: Math.exp(-since / 120), phase: since / BEAT, beat: Math.floor(p / BEAT), bpm: 112, energy: 0.62 + 0.25 * Math.sin(p / PERIOD * 6.2832), chorus: 0, vocal: 0.6, due: 1000 / 60,
    spectrum: Array.from({ length: 24 }, (_, j) => Math.max(0.05, (0.75 - j * 0.02) * (0.55 + 0.45 * Math.sin(j * 0.9 + p / 210)) * (0.4 + 0.6 * Math.exp(-since / 240)))) })
}
requestAnimationFrame(go)
window.ready = () => stage.ready
window.roll = lead => { from = performance.now() - (900 + PERIOD - lead) } // `lead` ms from now the first line of the loop is sung
/** The cover of the pretend song. */
function cover() {
  const c = document.createElement('canvas'); c.width = c.height = 512
  const g = c.getContext('2d'), k = g.createLinearGradient(0, 0, 512, 512); k.addColorStop(0, '#142850'); k.addColorStop(0.5, '#c8463c'); k.addColorStop(1, '#f2b35c')
  g.fillStyle = k; g.fillRect(0, 0, 512, 512); g.fillStyle = '#f6e7cf'; g.beginPath(); g.arc(330, 190, 96, 0, 7); g.fill(); g.fillStyle = '#10192f'; g.fillRect(0, 372, 512, 140); g.fillStyle = '#e8705a'; g.fillRect(60, 400, 220, 14)
  return c.toDataURL()
}
