# FAQ and troubleshooting

## Questions

### Do I need Spotify Premium or a login?
No. mondegreen never talks to Spotify. It reads the title, artist and position from the Windows media controls, the same ones your keyboard's media keys use. Free Spotify works.

### Which players work?
Any player that shows up in the Windows media flyout (the box that appears when you press a volume key). It's built and tested with the **Spotify desktop app** and **YouTube in the browser**. Others that publish to the media controls usually work too.

### Is it free? Is it safe?
Free and open source under the MIT licence: no account, ads or analytics. See [Privacy](Privacy) for exactly what it sends.

### Does it slow my PC down?
Until music plays, mondegreen is only a tray icon and a small helper that waits for the player to say something. While a song plays it draws at 60 frames a second (30 if you choose, under **Options**), and it stops drawing completely while hidden. Full screen asks more of your graphics card; it lowers its own resolution if your PC can't keep up.

## Troubleshooting

### Nothing shows up
1. Is mondegreen running? Look for its icon in the tray (maybe under the `^` arrow).
2. Is music actually playing? Press a volume key: the player should appear in the Windows media flyout. If it doesn't, mondegreen can't see it either.
3. Did you hide it? Press `Ctrl` `Alt` `L`.
4. Is full screen open on another display? The desktop lyrics make way while it is.
5. The lyrics hide a few seconds after the music pauses. Press play.

### "No synced lyrics for this one"
Lyrics come from Kugou (word-timed) and LRCLIB (line-timed), and must match the song's length within a few seconds so a live version never gets studio timing. Very new, rare, regional or instrumental tracks may have none. The overlay says so and steps aside. mondegreen tries again after 6 hours.

### The words are in my way

They step aside when the mouse comes near (turn that on under **Options** if it's off). Or move them with `Ctrl` `Alt` `M`, or hide them with `Ctrl` `Alt` `L`.

### The lyrics are early or late
- Press `Ctrl` `Alt` `T` the moment you hear a line start; it's remembered for the song.
- Use `Ctrl` `Alt` `[` / `]` for 0.1 s nudges.
- With Bluetooth headphones, choose **Bluetooth** once under **Timing**.

### Nothing moves with the beat
The beat comes from your system audio. If Windows won't share it, the lyrics stay in time but don't answer the beat. Make sure the music plays through your **default output device**. If you switched devices and the beat stopped, restart mondegreen.

### The overlay doesn't show over my game
Overlays can't draw over games in *exclusive full-screen* mode. Switch the game to *borderless windowed*, and the overlay stays on top.

### "Windows protected your PC"
The exe isn't code-signed yet. Click **More info → Run anyway**. See [Installation](Installation).

### Nothing is detected on a work PC

mondegreen reads what's playing with a small helper program, `media.exe`, that ships inside it. Some managed PCs block programs that aren't signed; then it can't see what's playing.

### Reset everything
Quit mondegreen (tray → Quit), then delete `%APPDATA%\mondegreen\settings.json`. To clear the lyrics cache, delete `%APPDATA%\mondegreen\lyrics`.

### Still stuck?
[Open an issue](https://github.com/nirajkhetre/mondegreen/issues) with your Windows version, the player, and the song.
