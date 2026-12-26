# Privacy

mondegreen has **no account, no analytics, no ads and no telemetry**.

## What leaves your PC

Only to find lyrics and facts for the song that's playing:

| Sent | To | Why |
|---|---|---|
| Artist, title, length | Kugou (`lyrics.kugou.com`) | Word-timed lyrics |
| Artist, title, length | LRCLIB (`lrclib.net`) | Line-timed lyrics |
| Artist, title | iTunes Search API (`itunes.apple.com`) | Album, year, genre and a sharper cover |

Nothing else: no account details, no listening history, no identifiers.

## What stays on your PC

- **The cover** you see first comes straight from the player, through Windows.
- **Audio.** The beat tracker analyses your system audio on your PC, in memory. It is never recorded, saved or sent.
- **Settings** in `%APPDATA%\mondegreen\settings.json`.
- **Lyrics cache** in `%APPDATA%\mondegreen\lyrics`, so each song is looked up once.

Delete that folder to remove everything mondegreen stored.
