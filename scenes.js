// The full-screen scenes: what stands behind or around the lyrics in each one. Page and Night are drawn by bounce.js, and
// Liquid, Rain, Sunlight and Record by matter.js (the words themselves are the scene); Mono is only type. Those need
// nothing here but whether the room is light. Colours come from the album cover, and
// the cover is only ever a light in the room, never the colour of the words.
const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild }
const setText = (root, sel, t) => root.querySelectorAll(sel).forEach(n => { n.textContent = t })
const BLANK_IMG = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
const setArt = (root, url) => root.querySelectorAll('img.cover').forEach(i => { i.src = url || BLANK_IMG })

const SCENES = {
  page: { bounce: true, light: true },
  night: { bounce: true },
  liquid: { matter: true },
  rain: { matter: true },
  sun: { matter: true, get light() { const h = new Date().getHours(); return h >= 6 && h < 19 } },
  vinyl: { matter: true, light: true },

  // the cover hangs on a dark wall and lights it; the lyrics stand beside it
  aurora: {
    mount(root) {
      const e = el('<div class="room"><img class="cover light" alt=""><div class="sleeve"><img class="cover" alt=""><svg viewBox="0 0 512 512"><path d="M100 420V262A78 78 0 0 1 256 262V420M256 262A78 78 0 0 1 412 262V420"/><circle cx="330" cy="66" r="54" fill="#fff" stroke="none"/></svg></div><div class="plate"><b class="t"></b><span class="a"></span></div></div>')
      const light = e.querySelector('.light'); let on = 0
      root.append(e)
      return {
        title: d => { setText(e, '.t', d.title); setText(e, '.a', d.artist) },
        update: c => { on += (0.62 + 0.38 * c.energy - on) * Math.min(1, c.dt * 2); light.style.opacity = on.toFixed(3) }, // it breathes with the loudness, slowly
      }
    },
  },

  mono: { light: true },
}
