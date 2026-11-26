<div align="center">

<a href="https://nirajkhetre.github.io/mondegreen/"><img src="docs/img/banner.png" width="100%" alt="mondegreen: a synced lyrics overlay for Spotify and YouTube on Windows that lights up every word on the beat"></a>

# mondegreen: synced lyrics overlay for Spotify on Windows

**Word-by-word lyrics that sing along on top of your screen while you work, move with the beat of the song, and turn into a full-screen music visualizer when you just want to listen.**

[![Download for Windows](https://img.shields.io/badge/Download-Windows%2010%20%2F%2011-c6ff3d?style=for-the-badge&labelColor=15121c&logo=data:image/svg%2bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHBhdGggZmlsbD0iI2M2ZmYzZCIgZD0iTTMgNWw3LTF2N0gzem04LTFsMTAtMnY5SDExek0zIDEzaDd2N2wtNy0xem04IDBoMTB2OWwtMTAtMnoiLz48L3N2Zz4=)](https://github.com/nirajkhetre/mondegreen/releases/latest)
[![Version 0.5.0](https://img.shields.io/badge/version-0.5.0-15121c?style=for-the-badge&labelColor=f3eee4)](https://github.com/nirajkhetre/mondegreen/releases)
[![MIT licence](https://img.shields.io/badge/licence-MIT-15121c?style=for-the-badge&labelColor=ff5fae)](LICENSE)
[![Free, no account](https://img.shields.io/badge/free-no%20login%20%C2%B7%20no%20ads-15121c?style=for-the-badge&labelColor=ffd23f)](#privacy)

[**Website**](https://nirajkhetre.github.io/mondegreen/) · [**Wiki**](https://github.com/nirajkhetre/mondegreen/wiki) · [**Download**](https://github.com/nirajkhetre/mondegreen/releases/latest) · [**Report a bug**](https://github.com/nirajkhetre/mondegreen/issues)

</div>

---

> A **mondegreen** is a misheard lyric: *"'Scuse me while I kiss this guy."* This app is the fix. It shows you the real words, exactly when they're sung.

## Why mondegreen

- **Synced to the word, not just the line.** Every word lights up the moment it's sung, from word-timed karaoke lyrics, so you never lose your place.
- **It feels the beat.** A beat tracker listens to your speakers and locks onto the tempo, so the lyrics bounce, slam and glow *on* the beat instead of reacting late.
- **Out of your way.** Until something plays, it's just a tray icon. Then a click-through overlay floats above every window, hides a few seconds after the music pauses, and costs about half of one CPU core while animating.
- **No account, no setup.** It reads what's playing from Windows itself. There's no Spotify login, no API key and no Premium needed.
- **Seventeen overlay looks and ten full-screen scenes**, coloured from each song's album art.
- **Works with Spotify and YouTube** (in your browser), and any player that shows up in the Windows media controls.

## Download

| | File | For |
|---|---|---|
| **Installer** | [`mondegreen-setup-0.5.0.exe`](https://github.com/nirajkhetre/mondegreen/releases/latest) | Most people. Adds Start menu and desktop shortcuts; uninstall from Windows Settings. |
| **Portable** | [`mondegreen-portable-0.5.0.exe`](https://github.com/nirajkhetre/mondegreen/releases/latest) | No install. Run it from anywhere, even a USB stick. |

**Needs:** Windows 10 or 11 (64-bit). Nothing else: PowerShell 5.1 ships with Windows.

> [!NOTE]
> The app isn't code-signed yet, so Windows SmartScreen may say *"Windows protected your PC"* the first time. Click **More info → Run anyway**. The full source is right here if you'd rather build it yourself.

## Quick start

1. Run mondegreen. It sits in the tray (bottom-right, near the clock).
2. Play a song in Spotify, or a music video on YouTube.
3. The lyrics appear at the bottom of your screen. Press **`Ctrl` `Alt` `F`** to go full screen, and **`Ctrl` `Alt` `O`** to open settings.

Lyrics a little early or late? Press **`Ctrl` `Alt` `T`** right when you hear a line start. It snaps to that line and remembers it for the song.

## 17 looks for the overlay

<img src="docs/img/looks.png" width="100%" alt="The seventeen mondegreen overlay looks: Sticker Singer, Island, Poster Slam, Wave Riders, Gravity, Zine, Split-Flap, Text Thread, Label Maker, Neon Sign, Silk, Terminal, Velocity, Editorial, Sing-Along, Sequencer and Sidechain">

Pick one in settings, where every look plays as a live preview, or press `Ctrl` `Alt` `K` to flip through them. You can also filter them by vibe: *Main character*, *Soft & cute*, *Artsy chaos*, *Retro nerd*, *Deep focus*.

## Listen mode: full-screen lyrics visualizer

When the music is the only thing on, press **`Ctrl` `Alt` `F`**. Lyrics fill the screen inside a world built from the cover's colours. Every scene moves on the counted beats and bars of the song, never on random motion, and has real objects that react to the music.

<table>
<tr>
<td width="50%"><img src="docs/img/scenes/texts.jpg" alt="Late Night Texts: a sketchbook drawing of a guy at his PC in headphones, the lyrics arriving as a chat on his monitor"><br><b>Late Night Texts</b> · cozy, chatty<br>A sketchbook drawing. The song texts him; the lyrics arrive as a chat on his monitor while the room moves to the beat.</td>
<td width="50%"><img src="docs/img/scenes/aurora.jpg" alt="Aurora: liquid colours from the album cover flowing at the song's tempo, with a progress ring and live spectrum"><br><b>Aurora</b> · any mood<br>The cover's colours flow like liquid at the song's tempo, with a progress ring, BPM and a live spectrum.</td>
</tr>
<tr>
<td><img src="docs/img/scenes/drive.jpg" alt="Midnight Drive: a synthwave sunset, grid road, a cassette and a BPM speedometer"><br><b>Midnight Drive</b> · retro romantics<br>Synthwave. The sun's stripes step down each beat; a cassette winds and a speedometer reads the BPM.</td>
<td><img src="docs/img/scenes/rave.jpg" alt="Rave: lasers jumping on every beat, LED strips and a bouncing crowd, with one giant word at a time"><br><b>Rave</b> · party people<br>Lasers jump on every beat, LED strips chase it and the crowd throws hands up. One giant word at a time.</td>
</tr>
<tr>
<td><img src="docs/img/scenes/lounge.jpg" alt="Vinyl Lounge: a turntable spinning the album cover, a tonearm and VU meters in a warm room"><br><b>Vinyl Lounge</b> · cozy, lo-fi<br>A turntable spins your cover as the label; the lamp breathes on the beat; VU meters for bass and highs.</td>
<td><img src="docs/img/scenes/cosmos.jpg" alt="Cosmos: warp speed through a nebula with the album cover as a turning planet"><br><b>Cosmos</b> · dreamers<br>Warp speed through a nebula in the cover's colours; your cover turns as a ringed planet.</td>
</tr>
<tr>
<td><img src="docs/img/scenes/mono.jpg" alt="Mono: a minimal Swiss poster with bold black type and one circle moving every bar"><br><b>Mono</b> · minimal, daytime<br>A Swiss poster on warm paper. One bold circle moves every bar; big condensed type.</td>
<td><img src="docs/img/scenes/halo.jpg" alt="Halo: a minimal eclipse whose corona glows in the cover's colours"><br><b>Halo</b> · minimal, late night<br>An eclipse. A ring leaves the corona on every beat; thin lyrics sit inside the dark disc.</td>
</tr>
<tr>
<td><img src="docs/img/scenes/rooftop.jpg" alt="Rooftop: a rainy city skyline at night with windows blinking in time and a cat on the ledge"><br><b>Rooftop</b> · night owls, rainy days<br>A rainy skyline. Windows switch in time, beacons blink on the beat, and a cat's tail swishes.</td>
<td><img src="docs/img/scenes/arena.jpg" alt="Arena: a concert stage with an LED screen, swinging spotlights and a crowd with phone lights"><br><b>Arena</b> · big choruses<br>Spotlights swing every two beats; the giant word fills an LED screen; phone lights go up in loud parts.</td>
</tr>
</table>

In listen mode: `Space` play/pause · `←` `→` skip · `1`–`9`, `0` change scene · `L` lyrics as lines / one big word / off · `Esc` leave.

## Settings that aren't a config file

<img src="docs/img/settings.jpg" width="100%" alt="The mondegreen settings window with live previews of each look, a mini monitor for placement and tap-to-sync">

- **Looks with live previews,** filtered by vibe.
- **Placement:** drag the lyrics bar on a little picture of your monitor, or *place it by hand*. Drag the real lyrics anywhere, scroll to resize, then press `Enter`.
- **Size, beat punch** (from *chill* to *unhinged*) and **colour**, taken from each song's album art or set to a fixed colour.
- **Sync:** tap to sync (remembered per song), ±0.1 s nudges, and a **Bluetooth delay** that holds lyrics and beats back for wireless headphones.
- Next line, song tag and the Sticker blob on or off; hide 5 s, 15 s or 1 min after a pause; start with Windows; 60 or 30 fps.

## Keyboard shortcuts

| Keys | Action |
|---|---|
| `Ctrl` `Alt` `F` | Listen mode (full screen) |
| `Ctrl` `Alt` `L` | Hide or show the lyrics |
| `Ctrl` `Alt` `K` | Next look |
| `Ctrl` `Alt` `T` | Tap sync: press as a line starts |
| `Ctrl` `Alt` `[` / `]` | Lyrics 0.1 s earlier / later |
| `Ctrl` `Alt` `M` | Place the lyrics by hand |
| `Ctrl` `Alt` `O` | Settings |

## How it works

```mermaid
flowchart LR
  P["Spotify / YouTube<br/>any media player"] -->|Windows media session| N["nowplaying.ps1<br/>title, artist, exact position"]
  N --> M["mondegreen"]
  M -->|artist + title + length| L["Lyrics<br/>Kugou word-timed, LRCLIB fallback"]
  M -->|artist + title| A["Album art<br/>iTunes Search"]
  S["Your speakers<br/>(system audio)"] -->|loopback, stays on your PC| B["Beat tracker<br/>AudioWorklet"]
  L --> O["Overlay + listen mode"]
  A --> O
  B --> O
```

- **What's playing:** Windows' own media session API, read by a tiny PowerShell script. It uses the player's timestamp for every position report, so the song clock is exact between reports.
- **Lyrics:** word-timed Kugou KRC lyrics first, then LRCLIB line-synced lyrics with words spread by syllable. Both must match the track's length, so a live version never gets studio timing. YouTube titles like *Artist - Song (Official Video)* are cleaned up. Results are cached on disk.
- **Beat:** an AudioWorklet turns system audio into an onset envelope, finds the tempo by autocorrelation and phase-locks a beat grid to it. Animations land *on* the predicted beat. When there's no steady tempo (intros, ballads), it reacts to hits instead.
- **Drawing:** the overlay is one stage with seventeen looks, driven by a capped 60 or 30 fps loop through CSS variables. Listen mode runs one WebGL2 shader per scene. Everything stops when hidden.

Want the details? See [How it works](https://github.com/nirajkhetre/mondegreen/wiki/How-It-Works) in the wiki.

## FAQ

<details><summary><b>Do I need Spotify Premium or to log in?</b></summary>

No. mondegreen never talks to Spotify. It reads the song title, artist and position from the Windows media controls, the same ones your keyboard's media keys use. Free Spotify works.
</details>

<details><summary><b>Does it work with Apple Music, YouTube Music, Tidal or VLC?</b></summary>

If the player shows up in the Windows media flyout (the box that appears when you press a volume key), mondegreen can follow it. It's built and tested with the Spotify desktop app and YouTube in the browser.
</details>

<details><summary><b>Why are there no lyrics for a song?</b></summary>

Lyrics come from Kugou and LRCLIB and must match the song's length within a few seconds. Very new, rare or instrumental tracks may have none; the overlay says so and steps aside, and listen mode keeps playing.
</details>

<details><summary><b>The lyrics are a little early or late.</b></summary>

Press `Ctrl` `Alt` `T` the moment you hear a line start; it snaps to that line and remembers it for the song. With Bluetooth headphones, set the **Bluetooth delay** in settings once.
</details>

<details><summary><b>The visuals don't pulse.</b></summary>

The beat comes from system audio. If Windows blocks the loopback capture, lyrics still sync but the visuals won't pulse. Make sure the music plays through your default output device.
</details>

<details><summary><b>Does it slow down games or my work?</b></summary>

The overlay is capped at 60 fps (30 if you choose), costs roughly half of one core while animating and almost nothing when hidden. Press `Ctrl` `Alt` `L` to hide it.
</details>

More answers are in [FAQ and troubleshooting](https://github.com/nirajkhetre/mondegreen/wiki/FAQ-and-Troubleshooting).

## Privacy

mondegreen has no account, analytics or ads. It sends only the **artist, title and length** of the playing song to Kugou and LRCLIB (for lyrics) and to the iTunes Search API (for album art). The audio used for beat detection is analysed on your PC and never recorded or sent. Settings and the lyrics cache live in `%APPDATA%\mondegreen`.

## Build from source

```powershell
git clone https://github.com/nirajkhetre/mondegreen.git
cd mondegreen
npm install
npm start            # run it
npm test             # beat tracker and lyrics checks
npm run dist         # build the installer and portable exe into dist/
```

| Command | What it does |
|---|---|
| `npm start -- --peek` | Prints what it hears and a live sync report every 5 s, and saves frames to `shots/` |
| `npm start -- --peek --demo` | Plays a demo song and saves every look to `shots/` |
| `npm start -- --peek --demo --listen` | Opens listen mode and saves every scene to `shots/` |
| `npm run art` | Rebuilds the logo, icons and every README and website image from `assets/` and `shots/` |

Set `MG_FAKE="Artist|Title|lengthMs|startMs"` to pretend a song is playing (real lyrics, no music needed). More in [Building from source](https://github.com/nirajkhetre/mondegreen/wiki/Building-from-Source).

## Contributing

Make your own overlay look (mostly one CSS block) or full-screen scene (one shader). [CONTRIBUTING.md](CONTRIBUTING.md) walks through both with tested examples. Bug reports and ideas are welcome in [issues](https://github.com/nirajkhetre/mondegreen/issues).

## Credits

Lyrics from [Kugou](https://www.kugou.com) and [LRCLIB](https://lrclib.net), album art from the iTunes Search API. Fonts: [Anybody](https://github.com/Etcetera-Type-Co/Anybody), [Fraunces](https://github.com/undercasetype/Fraunces), [Geist Mono](https://github.com/vercel/geist-font) and [Shantell Sans](https://github.com/arrowtype/shantell-sans), all under the SIL Open Font License (in [`fonts/`](fonts)). Built with [Electron](https://www.electronjs.org).

## Licence

[MIT](LICENSE) © 2026 Niraj Khetre

<div align="center"><br><img src="docs/img/logo-small.png" width="56" alt="mondegreen logo: an m with a bouncing ball"><br><sub>Sing along. Get it right this time.</sub></div>
