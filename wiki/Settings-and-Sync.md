# Settings and sync

Open settings by clicking the tray icon or pressing `Ctrl` `Alt` `O`. Every change applies to the real overlay right away; there's no Save button.

<img src="https://raw.githubusercontent.com/nirajkhetre/mondegreen/main/docs/img/settings.jpg" width="100%" alt="The mondegreen settings window">

## Look

Pick any of the [17 looks](Overlay-Looks). Each card plays a live preview when you hover it. The vibe chips (*Main character*, *Soft & cute*, *Artsy chaos*, *Retro nerd*, *Deep focus*) filter the list.

## Placement

- **On the little monitor:** drag the lyrics bar where you want it. With more than one display, pick which one.
- **By hand:** click *Place it by hand* (or press `Ctrl` `Alt` `M`). The real lyrics become draggable: drag them anywhere, scroll to resize, then press `Enter` or `Esc`.

The position is saved relative to the screen, so it stays put when the resolution changes.

## Size, punch and colour

| Setting | What it does |
|---|---|
| **Size** | 60% to 180%. |
| **Beat punch** | How hard the lyrics react to the beat, from *chill* to *unhinged*. |
| **Colour** | *From the album art* picks the loudest colour on each cover. Or choose a fixed colour. |

## Sync

mondegreen follows the player's own clock, so it's usually right on. When it isn't:

- **Tap to sync:** press `Ctrl` `Alt` `T` (or *Tap* in settings) the moment you hear a line start. It snaps to the nearest line and remembers the offset **for that song**.
- **Nudge:** `Ctrl` `Alt` `[` and `]` move the lyrics 0.1 s earlier or later, also remembered per song.
- **Bluetooth delay:** wireless headphones play audio a little late. Choose *Bluetooth* (220 ms) or set your own delay from 0 to 500 ms. It holds both the lyrics and the beat back to match what you hear.

## Also

| Setting | What it does |
|---|---|
| **Next line** | Shows the upcoming line under the current one. |
| **Singer** | The headphone blob in the Sticker Singer look. |
| **Song tag** | The small label with what's playing. |
| **Hide after pause** | Hides the lyrics 5 s, 15 s or 1 min after the music pauses, or never. |
| **Start with Windows** | Starts mondegreen a few seconds after you sign in, so it stays out of the way while Windows starts up. Works for the portable exe too. |
| **60 or 30 fps** | *Silky 60* or *Battery 30*. The overlay never draws faster than this. |

## Where settings live

`%APPDATA%\mondegreen\settings.json`. To reset everything, quit mondegreen (tray → Quit) and delete that file.
