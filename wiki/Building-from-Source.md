# Building from source

You need **Node.js 20 or newer** and **Windows 10 or 11**.

```powershell
git clone https://github.com/nirajkhetre/mondegreen.git
cd mondegreen
npm install
npm start
```

## Scripts

| Command | What it does |
|---|---|
| `npm start` | Runs the app from source |
| `npm test` | Beat tracker checks (several tempos, half-time, a tempo change) and lyrics parsing and clean-up |
| `npm run dist` | Builds `dist/mondegreen-setup-<version>.exe` and `dist/mondegreen-portable-<version>.exe` |
| `npm run film` | Films every look, scene and view of the window into `docs/img/` (needs [ffmpeg](https://ffmpeg.org)) |
| `npm run art` | Makes the logo, the Windows icon, the banner and the collage |

## Debug flags

| Command | What it does |
|---|---|
| `npm start -- --peek` | Prints what it hears and a live sync report every 5 s, and saves frames to `shots/` |
| `npm start -- --peek --demo` | Plays a built-in demo song and saves every look to `shots/<look>-a.png` and `-b.png` |
| `npm start -- --peek --demo --listen` | Opens full screen and saves every scene to `shots/scene-<name>-a.png` and `-b.png` |
| `npm start -- --peek --demo --listen --scene=rain` | One scene, plus a burst of six frames |
| `npm start -- --peek --demo --look=liquid` | One look, plus a burst of twelve frames to judge its motion |
| `npm start -- --metrics` | Logs how long startup took, then every 10 s the memory and CPU of each of mondegreen's processes |

To pretend a song is playing without any music (real lyrics are fetched):

```powershell
$env:MG_FAKE = "Artist|Title|lengthMs|startMs"; npm start -- --peek
```

Only one copy of mondegreen runs at a time. Quit the tray app before starting another from source, or the new one exits right away.

## The pictures

`npm run film` plays a made-up song through the real looks and scenes and records each as a loop: `.webp` for the README and this wiki, `.mp4` for the website, `.jpg` as a still. Name what you want to film only that: `npm run film -- pen rain`. Then `npm run art` makes the banner, the social card and the collage from `assets/`.

The logo is `assets/logo.svg` (and `assets/logo-small.svg` for sizes up to 48 px). `npm run art -- logo` turns them into `build/icon.ico`, the app's `icon.png`, and the website's icons.

## Project layout

| Path | What it is |
|---|---|
| `main.js` | Windows, tray, shortcuts, settings |
| `media.cs`, `tools/media.js` | The helper that talks to the player, and how it's built |
| `lyrics.js`, `song.js` | Finding the lyrics; the chorus, parts and pauses in them |
| `beat-worklet.js` | The beat tracker |
| `live.js` | The song clock, lyrics, colours and beat, shared by every page |
| `looks.js` | The names of the looks and scenes |
| `engine.js`, `bounce.js`, `matter.js`, `flat.js`, `solid.js`, `styles.css` | The looks |
| `overlay.*` | The window over your desktop |
| `listen.*`, `scenes.js` | Full screen |
| `settings.*`, `deck.*` | The window, and the player in it |
| `test/check.js` | Tests |
| `assets/`, `tools/` | Logo and card sources, and the scripts that make the pictures |
| `docs/` | The website (GitHub Pages) and every picture |
| `wiki/` | These wiki pages |

## Publishing a release

1. Bump `version` in `package.json`.
2. `npm run dist`.
3. Create a GitHub release tagged `v<version>` and attach both exes from `dist/`.
