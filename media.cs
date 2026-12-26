// The one small helper mondegreen runs: what's playing, from Windows' media session API, and the player's buttons.
// It sleeps until Windows says something changed (no polling) and prints one JSON line per change:
//   {"np":{...}} what's playing; `at` is the player's own time stamp for `pos`, so position now = pos + (now - at)
//   {"art":"<base64>","key":"artist|title"} the cover the player itself shows
//   {"did":"next","ok":true} whether the player took a command
// Commands come in on stdin, one per line: play, pause, toggle, next, prev, seek <ms>, shuffle, repeat. It ends with its parent.
// Built by tools/media.js with the C# compiler that is part of Windows; no SDK needed.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Windows.Media;
using Windows.Media.Control;
using Windows.Foundation;
using Windows.Storage.Streams;
using Session = Windows.Media.Control.GlobalSystemMediaTransportControlsSession;
using Manager = Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager;
using Status = Windows.Media.Control.GlobalSystemMediaTransportControlsSessionPlaybackStatus;

static class Media {
  static Manager mgr;
  static Session now;                       // the session being followed
  static readonly List<Session> seen = new List<Session>();
  static readonly AutoResetEvent wake = new AutoResetEvent(false);
  static readonly object pen = new object();
  static string only = "", last = "", artKey = "", props = "", key = "";
  static volatile bool stale = true, artStale = true;

  /// Wait for a Windows operation as a task.
  static Task<T> Go<T>(IAsyncOperation<T> op) {
    var t = new TaskCompletionSource<T>();
    op.Completed = (o, st) => { if (st == AsyncStatus.Completed) t.TrySetResult(o.GetResults()); else t.TrySetException(o.ErrorCode ?? new Exception(st.ToString())); };
    return t.Task;
  }
  static void Print(string s) { lock (pen) { Console.Out.Write(s + "\n"); Console.Out.Flush(); } }
  static string Q(string s) {
    var b = new StringBuilder("\"");
    foreach (var c in s ?? "") if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c < 32) b.Append("\\u").Append(((int)c).ToString("x4")); else b.Append(c);
    return b.Append('"').ToString();
  }
  static bool Playing(Session s) { try { return s.GetPlaybackInfo().PlaybackStatus == Status.Playing; } catch { return false; } }
  static bool Spotify(Session s) { return s.SourceAppUserModelId.IndexOf("spotify", StringComparison.OrdinalIgnoreCase) >= 0; }

  /// What to follow: whatever is playing (Spotify before the rest), else what was followed last, else what Windows shows.
  static Session Choose() {
    var all = mgr.GetSessions().Where(s => only == "" || s.SourceAppUserModelId.IndexOf(only, StringComparison.OrdinalIgnoreCase) >= 0).ToList();
    foreach (var s in all.Where(s => !seen.Any(x => ReferenceEquals(x, s)))) {
      seen.Add(s);
      s.PlaybackInfoChanged += (a, b) => wake.Set();
      s.TimelinePropertiesChanged += (a, b) => wake.Set();
      s.MediaPropertiesChanged += (a, b) => { stale = artStale = true; wake.Set(); };
    }
    seen.RemoveAll(x => !all.Any(s => ReferenceEquals(x, s)));
    var playing = all.Where(Playing).ToList();
    if (playing.Count > 0) return playing.FirstOrDefault(Spotify) ?? (now != null && playing.Any(s => s.SourceAppUserModelId == now.SourceAppUserModelId) ? playing.First(s => s.SourceAppUserModelId == now.SourceAppUserModelId) : playing[0]);
    return (now == null ? null : all.FirstOrDefault(s => s.SourceAppUserModelId == now.SourceAppUserModelId)) ?? all.FirstOrDefault(Spotify) ?? all.FirstOrDefault();
  }

  static async Task Read() {
    var s = Choose();
    if (s == null) { now = null; key = artKey = ""; if (last != "{}") Print("{\"np\":" + (last = "{}") + "}"); return; }
    if (now == null || !ReferenceEquals(now, s)) { now = s; stale = artStale = true; }
    if (stale) {
      stale = false;
      var m = await Go(s.TryGetMediaPropertiesAsync());
      key = m.Artist + "|" + m.Title;
      props = "\"app\":" + Q(s.SourceAppUserModelId) + ",\"title\":" + Q(m.Title) + ",\"artist\":" + Q(m.Artist) + ",\"album\":" + Q(m.AlbumTitle)
        + ",\"albumArtist\":" + Q(m.AlbumArtist) + ",\"subtitle\":" + Q(m.Subtitle) + ",\"track\":" + m.TrackNumber + ",\"tracks\":" + m.AlbumTrackCount
        + ",\"genres\":[" + string.Join(",", m.Genres.Select(Q)) + "]";
      if (artStale && m.Thumbnail != null) { artStale = false; var k = key; var t = m.Thumbnail; var _ = Art(t, k); }
    }
    var i = s.GetPlaybackInfo(); var tl = s.GetTimelineProperties(); var c = i.Controls;
    Func<bool, string> b = v => v ? "true" : "false";
    var line = "{" + props + ",\"pos\":" + (long)tl.Position.TotalMilliseconds + ",\"dur\":" + (long)tl.EndTime.TotalMilliseconds
      + ",\"at\":" + tl.LastUpdatedTime.ToUnixTimeMilliseconds() + ",\"playing\":" + b(i.PlaybackStatus == Status.Playing)
      + ",\"changing\":" + b(i.PlaybackStatus == Status.Changing) + ",\"rate\":" + (i.PlaybackRate ?? 1).ToString(System.Globalization.CultureInfo.InvariantCulture)
      + ",\"shuffle\":" + (i.IsShuffleActive == null ? "null" : b(i.IsShuffleActive.Value)) + ",\"repeat\":" + (i.AutoRepeatMode == null ? "null" : Q(i.AutoRepeatMode.Value.ToString().ToLowerInvariant()))
      + ",\"can\":{\"next\":" + b(c.IsNextEnabled) + ",\"prev\":" + b(c.IsPreviousEnabled) + ",\"seek\":" + b(c.IsPlaybackPositionEnabled) + ",\"play\":" + b(c.IsPlayEnabled || c.IsPauseEnabled || c.IsPlayPauseToggleEnabled) + "}}";
    if (line != last) Print("{\"np\":" + (last = line) + "}");
  }

  static async Task Art(IRandomAccessStreamReference r, string k) {
    try {
      using (var s = await Go(r.OpenReadAsync())) using (var d = new DataReader(s)) {
        var b = new byte[await Go(d.LoadAsync((uint)s.Size))];
        var hash = k + b.Length;
        if (b.Length == 0 || hash == artKey) return;
        d.ReadBytes(b); artKey = hash;
        Print("{\"art\":\"" + Convert.ToBase64String(b) + "\",\"key\":" + Q(k) + "}");
      }
    } catch { artStale = true; }
  }

  static async Task<bool> Do(string cmd) {
    var s = now; if (s == null) return false;
    var p = cmd.Split(' ');
    switch (p[0]) {
      case "play": return await Go(s.TryPlayAsync());
      case "pause": return await Go(s.TryPauseAsync());
      case "toggle": return await Go(s.TryTogglePlayPauseAsync());
      case "next": return await Go(s.TrySkipNextAsync());
      case "prev": return await Go(s.TrySkipPreviousAsync());
      case "seek": return await Go(s.TryChangePlaybackPositionAsync(long.Parse(p[1]) * 10000));
      case "shuffle": return await Go(s.TryChangeShuffleActiveAsync(!(s.GetPlaybackInfo().IsShuffleActive ?? false)));
      case "repeat": var r = s.GetPlaybackInfo().AutoRepeatMode ?? MediaPlaybackAutoRepeatMode.None;
        return await Go(s.TryChangeAutoRepeatModeAsync(r == MediaPlaybackAutoRepeatMode.None ? MediaPlaybackAutoRepeatMode.List : r == MediaPlaybackAutoRepeatMode.List ? MediaPlaybackAutoRepeatMode.Track : MediaPlaybackAutoRepeatMode.None));
    }
    return false;
  }

  static int Main(string[] a) {
    if (a.Length > 0) only = a[0];
    Console.SetOut(new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)));
    mgr = Go(Manager.RequestAsync()).Result;
    mgr.SessionsChanged += (x, y) => wake.Set();
    mgr.CurrentSessionChanged += (x, y) => wake.Set();
    new Thread(() => {
      string l; var In = new StreamReader(Console.OpenStandardInput());
      while ((l = In.ReadLine()) != null) {
        var ok = false; try { ok = Do(l.Trim()).Result; } catch { }
        Print("{\"did\":" + Q(l.Trim().Split(' ')[0]) + ",\"ok\":" + (ok ? "true" : "false") + "}"); wake.Set();
      }
      Environment.Exit(0); // the app is gone
    }) { IsBackground = true }.Start();
    while (true) {
      try { Read().Wait(); } catch { stale = true; Thread.Sleep(200); }
      wake.WaitOne(stale ? 300 : 5000); // Windows can drop an event: look again now and then
    }
  }
}
