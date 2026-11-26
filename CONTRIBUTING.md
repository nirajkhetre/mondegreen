# Contributing to mondegreen

Thanks for helping. The most fun way in is to **make your own look** for the overlay, or your own **full-screen scene**. Both are small and self-contained, and this guide walks through each with an example that has been tested.

- **Found a bug or something feels off** (lyrics early or late, the beat drifting, high CPU)? [Open an issue](https://github.com/nirajkhetre/mondegreen/issues) with your Windows version, the player, and the song.
- **Setup:** `npm install`, then `npm start`. See [Building from source](https://github.com/nirajkhetre/mondegreen/wiki/Building-from-Source).

## Make your own look

A look is mostly **one CSS block**. The engine builds the same elements for every look and, each frame, sets a few CSS variables; your CSS turns them into motion. You never write a frame loop.

### What you style

```
.mg[data-style=<your-id>]          the stage (classes: h-left/center/right, v-top/mid/bottom, playing, paused, has-art)
  .words                           the box around everything
    .tag                           "now singing" label
    .prev .pl                      lines already sung (hidden unless you show them)
    .lines .line                   the current line (.alt on every other line, .out while leaving, .dots in a gap)
      .w                           one word  (.sung once started, .on while being sung, .last = latest sung)
        .c                         one letter (for per-letter looks)
    .next .nl                      the next line
    .dot                           the three dots shown during instrumental gaps
```

### The variables you get

| Variable | On | Meaning |
|---|---|---|
| `--kick` | `.mg` | 0..1, spikes on every beat |
| `--phase` | `.mg` | 0..1, how far through the current beat |
| `--bib` | `.mg` | which beat of the bar, 0..3 (step sequences, alternating moves) |
| `--energy`, `--vocal` | `.mg` | loudness and voice presence, 0..1 |
| `--punch` | `.mg` | the user's *beat punch* setting; multiply your beat motion by it |
| `--accent` | `.mg` | the colour from the album art |
| `--p` | `.w` | 0..1 through the word while it's sung (1 once sung) |
| `--in` | `.w` | 0..1 springy entrance when the line appears |
| `--hop` | `.w` | 0→1→0 in 340 ms right when the word is sung |
| `--age` | `.w` | 0..1 over 420 ms after the word is sung |
| `--i`, `--n`, `--rot` | `.w` | word index, letter count, a stable random tilt |
| `--r1`, `--r2`, `--r3` | `.c` | three stable random numbers per letter |

**Performance rule:** don't use CSS `animation` or `transition` for things that move every frame. Read the variables instead; they're updated by a capped 60 fps loop. CSS animations run at the screen's full refresh rate (144 Hz on many laptops) and cost a lot in a transparent window.

### Example: Highlighter

A marker sweeps behind each word as it's sung, on a paper card.

**1. Add the CSS** at the end of `styles.css`:

```css
/* ── Highlighter: a marker sweeps behind each word as it's sung, on a paper card ── */
.mg[data-style=highlighter] .words { padding: 14px 24px 16px; background: #fffdf5; border: 3px solid var(--ink); border-radius: 14px; box-shadow: 6px 6px 0 var(--ink); }
.mg[data-style=highlighter] .line { font-size: 44px; font-weight: 760; line-height: 1.2; }
.mg[data-style=highlighter] .w { color: #9a94a0; opacity: var(--in);
  background: linear-gradient(90deg, var(--accent) calc(var(--p) * 100%), transparent 0) 0 78% / 100% 42% no-repeat;
  translate: 0 calc((1 - var(--in)) * 10px - var(--hop) * 6px); }
.mg[data-style=highlighter] .w.sung { color: var(--ink); }
.mg[data-style=highlighter] .w.on { scale: calc(1 + .04 * var(--kick) * var(--punch)); }
.mg[data-style=highlighter] .next { font-size: 20px; font-weight: 500; color: #6d6676; margin-top: 4px; }
```

**2. Register it** in two lists:

- `main.js`: add `'highlighter'` to `STYLES`.
- `settings.js`: add a card to `LOOKS`:
  ```js
  highlighter: ['Highlighter', 'A marker sweeps behind each word as it’s sung.', ['focus']],
  ```
  The vibes are `main`, `cute`, `artsy`, `retro` and `focus`.

**3. See it:** `npm start -- --peek --demo` plays a demo song and saves every look to `shots/<look>-a.png`. Or run `npm start`, open settings with `Ctrl` `Alt` `O`, and pick your look.

## Make your own full-screen scene

A scene is a **fragment shader** for the background, plus optional HTML objects, plus CSS for how the lyrics sit.

### Shader inputs

Your shader gets these uniforms, and helpers `hash`, `noise`, `fbm`, `vivid(color)` and `finish(color, p, grain)`. Write the result to `o`.

| Uniform | Meaning |
|---|---|
| `uBT` | beats counted so far (2.5 = halfway through the third beat). **Animate on this, not on time.** |
| `uPhase`, `uBar` | position inside the beat (0..1), bars counted |
| `uKick`, `uEnergy`, `uLow`, `uHigh` | beat spike and loudness |
| `uProg` | 0..1 through the song |
| `uC0` … `uC3` | the cover's deepest shade, then its three strongest hues |
| `uRes`, `uTime` | resolution and seconds |

The objects' `update(c)` gets `c.bt`, `c.phase`, `c.bar`, `c.bpm`, `c.kick`, `c.energy`, `c.spectrum`, `c.prog`, `c.pos`, `c.dur`, `c.playing` and `c.dt`.

### Example: Pulse

One ring leaves the centre on every beat.

**1. In `scenes.js`**, just above the line `for (const [k, s] of Object.entries(SCENES)) s.frag = FRAG[k]`:

```js
// ---- Pulse: one ring leaves the centre on every beat ----
FRAG.pulse = `void main() {
  vec2 p = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
  float r = length(p), t = fract(uBT);            // t: how far we are through the current beat, 0..1
  float ring = smoothstep(.025, 0., abs(r - t * .9));
  vec3 col = mix(uC0, uC1, smoothstep(.95, 0., r)) * (.35 + .4 * uKick);
  col += vivid(uC2) * ring * (1. - t);
  o = vec4(finish(col, p, .03), 1.);
}`
SCENES.pulse = {
  name: 'Pulse', who: 'minimal, any tempo',
  mount(root) {
    const dots = beatDots(), foot = el('<div class="pulse-foot"></div>')
    foot.append(dots.e); root.append(foot)
    return { update: dots.update }
  },
}
```

`mount` can also return `title(d)` (new song) and `art(url)` (new cover). Add `word: true` to show one giant word at a time.

**2. In `listen.html`**, inside `<style>`, set how the lyrics sit (the stage's look id is `fs-<scene>`):

```css
.pulse-foot { position: absolute; left: 50%; bottom: 10vh; translate: -50% 0; }
.mg[data-style=fs-pulse] { align-items: center; justify-content: center; padding: 0 16vw; }
.mg[data-style=fs-pulse] .words { text-align: center; }
.mg[data-style=fs-pulse] .line { font-size: 3.4vw; font-weight: 800; line-height: 1.15; color: rgba(255, 255, 255, .3); }
.mg[data-style=fs-pulse] .w.sung { color: #fff; }
.mg[data-style=fs-pulse] .next { font-size: 1.3vw; color: rgba(255, 255, 255, .45); margin-top: 1.5vh; }
```

**3. Register it:** add `'pulse'` to `SCENES` in `main.js`, and a swatch to `SCENE_CARDS` in `settings.js`:

```js
pulse: ['Pulse', 'minimal', 'radial-gradient(circle, transparent 0 30%, #c6ff3d 31% 33%, transparent 34%), #120e1c'],
```

**4. See it:** `npm start -- --peek --demo --listen --scene=pulse` saves frames to `shots/scene-pulse-*.png` and prints any shader error. In the app, press `S` in listen mode to cycle scenes.

## Before you open a pull request

- `npm test` passes.
- Attach a screenshot (from `shots/`) of your look or scene.
- One look or scene per pull request, with its name and the vibe it's for.
