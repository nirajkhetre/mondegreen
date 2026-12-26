// The player's buttons and its scrubber, one set for the window and for full screen. Buttons act the moment they're
// pressed, not when they're let go. While you drag, the words on screen follow your hand; the player moves when you let go.
function Deck(box, live) {
  const ico = (d, cls = '') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true"><path d="${d}"/></svg>`
  const LOOP = 'M7 7h9.5a3 3 0 0 1 3 3v1M17 17H7.5a3 3 0 0 1-3-3v-1M14 4.4 16.9 7 14 9.6M10 14.4 7.1 17l2.9 2.6'
  box.classList.add('deck')
  box.innerHTML = `<div class="btns">
      <button data-do="shuffle" class="side" aria-label="Shuffle">${ico('M4 7h2.6c1.3 0 2.4.6 3.2 1.7l4.4 6.6c.8 1.1 1.9 1.7 3.2 1.7H20M4 17h2.6c1.3 0 2.4-.6 3.2-1.7M14.2 8.7C15 7.6 16.1 7 17.4 7H20M17.6 4.4 20.2 7l-2.6 2.6M17.6 14.4l2.6 2.6-2.6 2.6', 'line')}</button>
      <button data-do="prev" aria-label="Previous song">${ico('M18.4 6.2 9.8 12l8.6 5.8zM6 6v12')}</button>
      <button data-do="toggle" class="play" aria-label="Play"><svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg></button>
      <button data-do="next" aria-label="Next song">${ico('M5.6 6.2 14.2 12l-8.6 5.8zM18 6v12')}</button>
      <button data-do="repeat" class="side" aria-label="Repeat">${ico(LOOP, 'line')}<i>1</i></button></div>
    <div class="ride"><time></time><div class="scrub" role="slider" tabindex="0" aria-label="Where you are in the song" aria-valuemin="0"><div class="rail"><div class="parts"></div><div class="fill"></div></div><div class="knob"></div><div class="tip"><b></b><span></span></div></div><time></time></div>`
  const $ = s => box.querySelector(s), [t0, t1] = box.querySelectorAll('time'), scrub = $('.scrub'), fill = $('.fill'), knob = $('.knob'), tip = $('.tip')
  const mmss = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}` : Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
  const send = cmd => ipcRenderer.send('control', cmd), dur = () => live.np.dur || 0
  let hold = null, wide = 0, was = {}, parts = null // hold: where the hand is, while it drags

  const press = b => { const cmd = b.dataset.do; b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); send(cmd) }
  box.querySelectorAll('[data-do]').forEach(b => {
    b.onpointerdown = e => { if (e.button === 0 && !b.disabled) press(b) }
    b.onclick = e => { if (e.detail === 0) press(b) } // from the keyboard
  })

  const at = e => { const r = scrub.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) }
  const locked = () => !dur() || live.np.can?.seek === false
  function point(k) {
    const ms = k * dur(), line = live.data?.lines?.filter(l => l.text && l.t <= ms + 200).at(-1)
    tip.children[0].textContent = mmss(ms); tip.children[1].textContent = line && ms - line.t < 12000 ? line.text : ''
    tip.style.transform = `translateX(${Math.round(Math.min(wide - tip.offsetWidth / 2 + 24, Math.max(tip.offsetWidth / 2 - 24, k * wide)))}px) translateX(-50%)`
  }
  scrub.onpointerenter = () => { wide = scrub.offsetWidth }
  scrub.onpointerdown = e => { if (locked() || e.button) return; wide = scrub.offsetWidth; hold = at(e); scrub.setPointerCapture(e.pointerId); scrub.classList.add('held'); point(hold); live.wake() }
  scrub.onpointermove = e => { if (locked()) return; const k = at(e); if (hold !== null) hold = k; point(k) }
  scrub.onpointerup = () => { if (hold === null) return; send(`seek ${Math.round(hold * dur())}`); hold = null; scrub.classList.remove('held') }
  scrub.onpointercancel = () => { hold = null; scrub.classList.remove('held') }
  const step = s => locked() || send(`seek ${Math.round(Math.min(dur() - 500, Math.max(0, live.pos + s * 1000)))}`)
  scrub.onkeydown = e => { const s = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 30, PageDown: -30 }[e.key]; if (s) { step(s); e.preventDefault(); e.stopPropagation() } }

  return {
    press: cmd => press(box.querySelector(`[data-do=${cmd}]`)), step,
    /** Where the words should be while the hand drags (the page follows), or null. */
    get held() { return hold === null ? null : hold * dur() },
    /** The buttons show what the player is doing now. */
    state() {
      const np = live.np, can = np.can || {}, on = !!np.title
      box.classList.toggle('off', !on); box.classList.toggle('playing', !!np.playing); scrub.classList.toggle('locked', locked())
      $('.play').setAttribute('aria-label', np.playing ? 'Pause' : 'Play')
      const [sh, pr, , nx, re] = box.querySelectorAll('[data-do]')
      pr.disabled = can.prev === false; nx.disabled = can.next === false
      sh.hidden = np.shuffle == null; re.hidden = np.repeat == null
      sh.setAttribute('aria-pressed', !!np.shuffle); re.setAttribute('aria-pressed', !!np.repeat && np.repeat !== 'none'); re.classList.toggle('one', np.repeat === 'track')
      scrub.setAttribute('aria-valuemax', Math.round(dur() / 1000))
    },
    frame() {
      const D = dur(), ms = hold === null ? live.pos : hold * D, k = D ? Math.min(1, Math.max(0, ms / D)) : 0
      if (!wide) wide = scrub.offsetWidth
      const a = k.toFixed(4), s = mmss(ms), e = D ? mmss(D) : ''
      if (a !== was.a) { was.a = a; fill.style.transform = `scaleX(${a})`; knob.style.transform = `translateX(${(k * wide).toFixed(1)}px)` }
      if (s !== was.s) { was.s = s; t0.textContent = D ? s : ''; scrub.setAttribute('aria-valuenow', Math.round(ms / 1000)); scrub.setAttribute('aria-valuetext', `${s} of ${e}`) }
      if (e !== was.e) { was.e = e; t1.textContent = e }
      if (parts !== live.parts || D !== was.D) { // the choruses, marked on the rail
        parts = live.parts; was.D = D
        $('.parts').replaceChildren(...(D ? parts || [] : []).filter(x => x.kind === 'chorus' && x.end - x.t > 3000).map(x => { const i = document.createElement('i'); i.style.cssText = `left:${x.t / D * 100}%;width:${(Math.min(D, x.end) - x.t) / D * 100}%`; return i }))
      }
    },
    resize() { wide = scrub.offsetWidth; was.a = '' },
  }
}
