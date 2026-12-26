# Settings and timing

Click the tray icon or press `Ctrl` `Alt` `O`. The window has five views, and every change applies to the real lyrics at once. There's no Save button.

## Now

<img src="https://raw.githubusercontent.com/nirajkhetre/mondegreen/main/docs/img/window/now.jpg" width="100%" alt="The Now view">

The song being sung on a 3D page, with its cover, facts about it (album, year, tempo) and a player. **Full screen** opens the [scenes](Listen-Mode).

## Look

<img src="https://raw.githubusercontent.com/nirajkhetre/mondegreen/main/docs/img/window/look.jpg" width="100%" alt="The Look view">

- **On the desktop / Full screen:** choose a [look](Overlay-Looks) or a [scene](Listen-Mode).
- **Try it on:** a wall, a white document or code, so you see how it reads on your kind of work.
- **Colour:** from the album cover, or one of the dots.
- **Beat:** how strongly the words answer the beat.

## Place

<img src="https://raw.githubusercontent.com/nirajkhetre/mondegreen/main/docs/img/window/place.jpg" width="100%" alt="The Place view">

- **Drag the words** on the picture of your screen. With more than one display, pick which.
- **Size:** 60 to 180 %.
- **Place it on the real screen** (or `Ctrl` `Alt` `M`): drag the real lyrics anywhere, scroll to resize, then press `Enter` or `Esc`.

The position is kept relative to the screen, so it stays put when the resolution changes.

## Timing

<img src="https://raw.githubusercontent.com/nirajkhetre/mondegreen/main/docs/img/window/timing.jpg" width="100%" alt="The Timing view">

mondegreen follows the player's own clock, so it's usually right. When it isn't:

- **Tap:** press `Ctrl` `Alt` `T` (or **Tap**) the moment you hear a line start. It snaps to the nearest line and remembers it **for that song**.
- **Earlier / Later:** `Ctrl` `Alt` `[` and `]` move the words by 0.1 s, also remembered per song.
- **Wired / Bluetooth:** wireless headphones play a little late. **Bluetooth** holds the words and the beat back by 220 ms; the slider goes from 0 to 500 ms.

## Options

| Option | What it does |
|---|---|
| **Show the next line** | A small line under the current one |
| **Show the song's name when it starts** | A short label with title and artist |
| **Step aside when the mouse comes near** | The words fade so you can work underneath |
| **Hide when paused** | After 5 s, 15 s or 1 min, or never |
| **Smoothness** | 60 frames a second, or 30 to save battery |
| **Start with Windows** | Starts a few seconds after you sign in. Works for the portable app too |

## Where settings live

`%APPDATA%\mondegreen\settings.json`. To reset everything, quit mondegreen (tray → Quit) and delete that file.
