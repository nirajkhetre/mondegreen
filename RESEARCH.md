# Research notes (Nov 25, 2026)

What I looked at to make sync tighter and the app lighter, and what was picked.

## What's playing

- **`@coooookies/windows-smtc-monitor`** is an MIT Rust addon with events. slowship cleared it. **Rejected after testing:** its `lastUpdatedTime` is the time *you asked*, not when the player last reported its position. Windows said Chrome's position was 42 s old, so extrapolating from it would drift by seconds. It also must run in a worker thread in Electron.
- **Kept:** Windows PowerShell reading `GlobalSystemMediaTransportControlsSession`. It is exact, because `LastUpdatedTime` is the player's own stamp. Now it reports changes only, at 5 Hz, and exits with the app.
- **Album art over SMTC** was blocked by PowerShell's WinRT stream bridging. iTunes Search is used instead.

## Lyrics with word timing

| Source | Timing | Notes |
|---|---|---|
| **Kugou KRC** | every word | Public search plus download; XOR plus zlib. Worked for 4 of 5 test songs. **Primary.** |
| **LRCLIB** | lines (sometimes words) | Free, no key, CORS open. **Fallback**, and it matched the live YouTube version Kugou didn't have. |
| NetEase YRC | every word | Timed out from this network. Some forks say it needs a login. Skipped. |
| Musixmatch richsync | every word | The desktop token came back blank (captcha-gated). Unofficial. Skipped. |
| Spotify / Apple Music | words or syllables | Need your account cookie or token. Skipped on purpose. |

Open-source apps doing the same job:

- **BetterLyrics** (WinUI3/Win2D, GPL-3.0): uses Lyricify-Lyrics-Helper for QQ, NetEase and Kugou, and DubyaDude's WindowsMediaController for SMTC.
- **Spicetify Lyrics Plus:** uses Musixmatch, NetEase and LRCLIB.
- **Beautiful Lyrics forks:** use Kugou and NetEase, matched by title, artist and length (the same rule used here).

## Beat

- **realtime-bpm-analyzer** (zero dependencies, AudioWorklet): tempo only, no beat phase, so it can't hit the beat on time.
- **essentia.js:** a heavy WASM build.
- **BTrack and aubio:** GPL.
- **Built instead** (`beat-worklet.js`, about 150 lines): band onset envelope, autocorrelation tempo with a soft 120 BPM prior, then a comb-filter phase lock. In `test/check.js` the predicted next beat lands within 7 ms.

## Live check on real Spotify (Nov 25, `npm start -- --peek`)

| Song | Lyrics | Beat |
|---|---|---|
| expectations | Kugou, word-timed | locked ~132 BPM; hits a median 31–56 ms from the grid, but the grid ran ~25 ms late |
| deja vu | Kugou, word-timed; vocals come in 20–200 ms of each line start (10 phrase starts) | the tempo jumped 84–183 BPM between half and double time, which led to the fix below |
| honeybee | Kugou, word-timed | soft drums, low confidence: falls back to reacting to hits |

Fix: half or double tempo no longer resets the grid, a new tempo must win 4 checks in a row, and the phase correction gain went from 35% to 50%. Afterwards the grid's average error was 0–9 ms on the punchy track, with a hit spread of about 33 ms. Both cases are now in `test/check.js`.

## Cost (Electron 45, 144 Hz laptop screen, demo song with constant beats)

| | Before | After |
|---|---|---|
| Visible and animating | 50–127% of one core | ~40–70% of one core, about 5% of total CPU |
| Hidden, or a song with no lyrics | ~50% | ~6% |
| Settings window open | — | was 275%, now ~85% |

The cost was CSS animations running at the screen's full 144 Hz, plus filters repainting each frame. A transparent window also costs a full copy every frame, so frames are capped and every motion comes from the capped loop.

Sources:
- https://github.com/jayfunc/BetterLyrics
- https://github.com/spicetify/cli/blob/main/CustomApps/lyrics-plus/README.md
- https://github.com/yeahnangua/beautiful-lyrics-reborn
- https://github.com/LeagueTavern/node-windows-smtc-monitor
- https://github.com/DubyaDude/WindowsMediaController
- https://github.com/dlepaux/realtime-bpm-analyzer
- https://essentia.upf.edu/index.html

## Since 0.6.0 (Dec 26)

- **Reading the player:** the two PowerShell scripts described above became one small program, `media.exe`, built from `media.cs` with the compiler that ships with Windows. It waits for Windows to say that something changed instead of asking over and over, and sends play, pause and skip itself. A button press reaches the player in 2 to 7 ms.
- **Looks and scenes:** the seventeen looks and ten scenes were replaced by twelve looks and eight scenes that differ in kind. How a line arrives and leaves is worked out from the song (`song.js`): a new part, the chorus, a pause, how fast the words come.
- **Frames, on the same 144 Hz laptop:** looks 71 to 72 a second (an even share of the screen's rate), full screen 142 to 143. The cost table above is from 0.4 and wasn't measured again.
