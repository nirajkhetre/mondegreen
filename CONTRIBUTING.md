# Contributing to mondegreen

Thanks for helping. The most fun way in is to **make your own look**. This guide walks through one that has been tested.

- **Found a bug or something feels off** (words early or late, the beat drifting, a stutter)? [Open an issue](https://github.com/nirajkhetre/mondegreen/issues) with your Windows version, the player, and the song.
- **Setup:** `npm install`, then `npm start`. See [Building from source](https://github.com/nirajkhetre/mondegreen/wiki/Building-from-Source).

## What a look is

A look decides three things: how a line **arrives**, how its words show that they're **sung**, and how the line **leaves**. The engine does the rest: it finds the line, breaks it to fit, gives every word its time and draws the frames.

Two rules make a look belong here:

1. **Nothing behind the words.** People work under them. Letters carry their own thin edge or shadow, so they read on a white page and on a dark game.
2. **The line itself moves.** Colouring words as they're sung isn't enough. Think about what the line *is* (ink, foil, a ribbon) and let it arrive and leave like that.

## Example: Hinge

Letters hang from a rail and swing down one after the other, then drop off.

**1. Name it** in `looks.js`, under `LOOKS`. The tray, the window and the shortcut read this list.

```js
    hinge: ['Hinge', 'Letters swing down from a rail, one after the other.'],
```

**2. Move it** in `engine.js`, under `MOVES`:

```js
    // letters hang from a rail: they swing down one by one, and drop off again
    hinge: { split: true, last: 800,
      in: (u, t, c) => { const k = spring(t - u.at * Math.min(320, c.room * 0.6), c.big ? 1.1 : 1.7, 0.5); return k <= 0 ? null : [`perspective(420px) rotateX(${(-90 * (1 - k)).toFixed(1)}deg)`, clamp(k * 3)] },
      out: (u, t) => { const k = clamp((t - u.at * 180) / 360); return k >= 1 ? null : [`translateY(${(90 * k * k).toFixed(1)}px) rotate(${(u.tilt * 9 * k).toFixed(1)}deg)`, 1 - k * k] } },
```

and give it the widest a line may be, in pixels, in `ROOM`:

```js
  const ROOM = { island: 460, poster: 760, hinge: 640 }
```

**3. Dress it** at the end of `styles.css`:

```css
.mg[data-style=hinge] .line { font-size: calc(42px * var(--fs)); font-weight: 780; line-height: 1.2; color: #a9acb2; text-shadow: 0 0 2px #15171a, 0 1px 2px #15171a, 0 2px 8px rgb(0 0 0 / .4) }
.mg[data-style=hinge] .c { transform-origin: 50% 0 }
.mg[data-style=hinge] .w { translate: 0 calc(-3px * var(--hop)) }
.mg[data-style=hinge] .w.sung { color: var(--sung) }
.mg[data-style=hinge] .w.on { color: var(--accent) }
```

**4. See it:** `npm start -- --peek --demo --look=hinge` plays a made-up song and saves a burst of frames to `shots/`. Quit your running copy first; only one runs at a time.

### What `in` and `out` get

`in(u, t, c, p)` and `out(u, t, c)` are called every frame for every piece. Return `[transform, opacity]`, or `null` for "not there".

| | |
|---|---|
| `u` | the piece: a letter with `split: true`, else a word. `u.at` is where it stands in the line (0 to 1), `u.i` its word, `u.t` when that word is sung, `u.tilt` a small steady tilt |
| `t` | milliseconds since the line arrived (`in`) or started to leave (`out`) |
| `p` | where the song is, in milliseconds |
| `c.room` | how much time there is before the next line. Use it: a fast verse needs quick moves |
| `c.big` | a new part of the song begins. Make this one special |
| `c.chorus`, `c.amp` | the chorus; how loud it is |

`spring(t, hz, damping)`, `out`, `soft`, `clamp` and `mix` are there for the motion.

### What CSS gets

| Variable | On | Meaning |
|---|---|---|
| `--kick`, `--phase` | `.mg` | jumps to 1 on every beat and fades; 0 to 1 through the beat |
| `--energy`, `--chorus` | `.mg` | how loud it is; 0 to 1 while the chorus plays |
| `--punch` | `.mg` | the user's *Beat* setting; multiply beat motion by it |
| `--accent`, `--deep` | `.mg` | the song's colour, light and strong |
| `--hop` | `.w` | 0 to 1 and back, right when the word is sung |
| `--ws` | `.w` | how wide the word should be (long held words are wider); use it as `font-stretch` |

A word has the class `sung` once it started, and `on` while it's being sung.

**Keep it cheap.** Move things with `transform` and `opacity`. Don't use CSS animations for anything that runs all the time: they run at the screen's full rate, and a transparent window costs a full copy per frame.

## Looks that need more than letters

Wave, Motion, Pen and Subtitle draw on a canvas in `flat.js`; Balloon, Ribbon and Dust are things in space in `solid.js`; Liquid, and the scenes Rain, Sunlight and Record, are light and matter in `matter.js`. Each has a table of kinds at the top and a comment on what it does. If you have an idea for one of those, or for a full-screen scene (`scenes.js`), open an issue first and we'll find the best place for it.

## Before you open a pull request

- `npm test` passes.
- Try your look on a wall, a white page and code (**Look → Try it on**), with a long line, and with a song in another script such as Hindi or Japanese.
- Film it: `npm run film -- hinge` (needs ffmpeg), and attach the `.webp`.
- One look per pull request.
