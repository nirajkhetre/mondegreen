# How it works

```mermaid
flowchart LR
  P["Spotify, YouTube<br/>or another player"] -->|Windows media session| N["media.exe"]
  N -->|title, artist, cover, position + time| M["main.js"]
  M -->|artist, title, length| L["lyrics.js<br/>Kugou and LRCLIB"]
  M -->|artist, title| A["iTunes Search<br/>album, year, sharper cover"]
  L --> G["song.js<br/>chorus, parts, pauses"]
  S["what your PC plays<br/>(loopback)"] --> B["beat-worklet.js"]
  M --> C["live.js<br/>the song clock"]
  G --> C
  A --> C
  B --> C
  C --> O["Desktop lyrics<br/>engine.js"]
  C --> F["Full screen<br/>listen.js, scenes.js"]
  C --> W["The window<br/>settings.js"]
```

## 1. What's playing

`media.exe` is a small helper (about 130 lines of C#, in `media.cs`). It reads Windows' **Global System Media Transport Controls**, the same data the media controls show, and gets told when something changes instead of asking again and again. It prints one line of JSON per change and passes play, pause, skip and seek back to the player.

The key detail is the **time stamp**. Each position report comes with the player's own time for that position, so between reports the song clock is exactly `position + (now − then)`.

`npm start` and `npm run dist` build the helper with the C# compiler that ships with Windows, so there's nothing extra to install.

## 2. Lyrics

`lyrics.js` asks two sources at the same time, by artist, title and length:

1. **Kugou KRC** times every **word**. It's preferred when it has the song.
2. **LRCLIB** times every **line**. Words inside a line are spread by syllables, so they still light up one by one.

Both must match the track's length within a few seconds, so a live or extended version never gets studio timing. YouTube titles like *Artist - Song (Official Video) [4K]* are cleaned up first. Lyrics are kept in `%APPDATA%\mondegreen\lyrics`, so a song you've played before shows them at once, even offline. A song without lyrics is tried again after 6 hours.

## 3. The shape of the song

`song.js` reads the finished lyrics and marks the **chorus** (the run of lines that repeats most), where a new **part** starts, long **breaks**, **backing vocals** in brackets, and the opening titles. With how loud the song is right now, that tells every line how to arrive: how fast, how far, and whether it gets the look's big move.

## 4. Cover and colour

The cover comes straight from the player through Windows, so it's there at once. A sharper one from iTunes replaces it when it's the same picture. The strongest colour on it becomes the accent.

## 5. The beat

`beat-worklet.js` runs on the audio thread, fed by what your PC plays:

- It builds an **onset envelope** from several frequency bands.
- It finds the **tempo** by autocorrelation, with a gentle preference around 120 BPM.
- It **locks a beat grid** to it with a comb filter, and keeps it locked.
- **Half or double tempo** never resets the grid: another tempo must win several checks in a row first.

Things land **on** the predicted beat instead of after it. With no steady tempo (intros, ballads), mondegreen answers hits instead.

## 6. Drawing

One stage (`engine.js`) shows a line in any look or scene; the looks draw in different ways:

| File | Draws |
|---|---|
| `engine.js` + `styles.css` | Island, Poster, Chat, Mono and Colour, as plain elements moved letter by letter |
| `bounce.js` | Bounce, Page, Night and the window's 3D page: letters ray-marched from distance fields (WebGL2) |
| `matter.js` | Liquid, Rain, Sunlight and Record: letters as light and matter (WebGL2) |
| `flat.js` | Wave, Motion, Pen and Subtitle (canvas) |
| `solid.js` | Balloon, Ribbon and Dust: things in space (WebGL2) |

Everything is a function of the song's position, so seeking, pausing and nudging can't knock it out of step. A transparent window costs a full copy per frame, so the desktop lyrics are capped at 60 frames a second (or 30) and spread evenly over your screen's refresh rate. Full screen runs at the screen's own rate. If frames come late, resolution goes down before smoothness does. While hidden, nothing is drawn at all.
