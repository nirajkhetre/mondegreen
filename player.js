// The player's side of things: what's playing (media.exe tells us) and its buttons. A press shows at once, before the
// player has answered; a late report from before the press can't undo it, and a press the player refuses is taken back.
const same = (a, b) => a.title === b.title && a.artist === b.artist
const at = (np, now) => Math.max(0, np.playing ? np.pos + (now - np.at) * (np.rate || 1) : np.pos || 0)

function Player({ send, show, skip = () => {}, now = Date.now }) {
  let real = {}, shown = {}, src = '', hope = null, timer = 0, blink = 0, turned = 0
  const put = np => show(shown = np)
  const settle = () => { clearTimeout(timer); hope = null }
  function wish(w, ms) { clearTimeout(timer); hope = { ...hope, ...w }; timer = setTimeout(() => { hope = null; put(real) }, ms); timer.unref?.() }

  return {
    get np() { return shown },
    /** A report from the player. Its clock and its play state arrive one after the other, so the clock is carried over here. */
    take(np) {
      const t = now()
      clearTimeout(blink)
      if (!np.title) { settle(); real = {}; src = ''; return put(real) }
      const stamp = `${np.pos}|${np.at}`, fresh = stamp !== src || !same(np, real)
      src = stamp
      if (np.at < 1e12) np.at = t // some players never stamp their reports
      if (!fresh) { np.pos = at(real, t); np.at = t } // only the state changed: go on from where the song was
      if (!same(np, real)) turned = t
      real = np
      if (hope && !same(np, shown)) settle()
      if (hope) {
        if ('playing' in hope) { if (np.playing !== hope.playing) return; delete hope.playing }
        if ('pos' in hope) { if (Math.abs(at(np, t) - at(shown, t)) > 1500) return; delete hope.pos }
        if (!Object.keys(hope).length) settle()
      }
      // between two songs players say "not playing" for a blink: believe it only when it lasts
      if (!np.playing && shown.playing && t - turned < 1500) { blink = setTimeout(() => put(real), 450); blink.unref?.(); if (!same(np, shown)) put({ ...np, playing: true, at: t }); return }
      put(np)
    },
    /** toggle, play, pause, next, prev, seek <ms>, shuffle, repeat */
    do(cmd) {
      const t = now(), [verb, n] = cmd.split(' ')
      if (!shown.title) return
      if (verb === 'toggle') cmd = shown.playing ? 'pause' : 'play'
      if (cmd === 'play' || cmd === 'pause') { const playing = cmd === 'play'; put({ ...shown, pos: at(shown, t), at: t, playing }); wish({ playing }, 2500) }
      else if (verb === 'seek') { put({ ...shown, pos: Math.max(0, Math.min(+n, shown.dur || +n)), at: t }); wish({ pos: +n }, 2000) }
      else if (verb === 'shuffle') put({ ...shown, shuffle: !shown.shuffle })
      else if (verb === 'repeat') put({ ...shown, repeat: { none: 'list', list: 'track' }[shown.repeat] || 'none' })
      else { turned = t; skip(verb) }
      send(cmd)
    },
    /** The player answered a command: when it said no, show what's really going on. */
    did(ok) { if (!ok && Object.keys(real).length) { settle(); put({ ...real, pos: at(real, now()), at: now() }) } },
  }
}
module.exports = { Player, at, COMMAND: /^(toggle|play|pause|next|prev|shuffle|repeat|seek \d{1,9})$/ }
