# What Spotify (or the current media app) is playing, from Windows' media session API. No login needed.
# Prints one JSON line whenever something changes. `at` is the player's own timestamp for `pos`, which is
# what makes sync exact: position now = pos + (now - at) while playing. Runs in Windows PowerShell 5.1.
param([int]$Parent = 0)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1
function Await($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }

$ns = 'Windows.Media.Control.GlobalSystemMediaTransportControlsSession'
$Mgr = [Type]"${ns}Manager, Windows.Media.Control, ContentType=WindowsRuntime"
$Props = [Type]"${ns}MediaProperties, Windows.Media.Control, ContentType=WindowsRuntime"
$mgr = Await ($Mgr::RequestAsync()) $Mgr
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$tick = 0; $meta = $null; $metaFor = ''; $end = -1; $last = ''; $quiet = 0
while ($true) {
  $tick++
  if ($Parent -and $tick % 25 -eq 0 -and -not (Get-Process -Id $Parent -ErrorAction SilentlyContinue)) { exit }
  try {
    $s = $mgr.GetSessions() | Where-Object { $_.SourceAppUserModelId -like '*spotify*' } | Select-Object -First 1
    if (-not $s) { $s = $mgr.GetCurrentSession() }
    if (-not $s) { $line = '{}' } else {
      $t = $s.GetTimelineProperties()
      # media info is the slow call: refresh it each second, or at once when the track's length or app changes
      if (-not $meta -or $tick % 5 -eq 0 -or $t.EndTime.Ticks -ne $end -or $s.SourceAppUserModelId -ne $metaFor) {
        $meta = Await ($s.TryGetMediaPropertiesAsync()) $Props; $metaFor = $s.SourceAppUserModelId; $end = $t.EndTime.Ticks
      }
      $o = [ordered]@{
        app = $s.SourceAppUserModelId; title = $meta.Title; artist = $meta.Artist; album = $meta.AlbumTitle
        pos = [int]$t.Position.TotalMilliseconds; dur = [int]$t.EndTime.TotalMilliseconds
        at = $t.LastUpdatedTime.ToUnixTimeMilliseconds(); playing = ($s.GetPlaybackInfo().PlaybackStatus.ToString() -eq 'Playing')
      }
      $line = $o | ConvertTo-Json -Compress
      if ($o.playing) { $quiet = 0 }
    }
  } catch { $line = '{}' }
  if ($line -ne $last) { $last = $line; $line }
  # after 10 s with nothing playing, check less often (a song that starts is still picked up within 0.6 s)
  $quiet++
  Start-Sleep -Milliseconds $(if ($quiet -gt 50) { 600 } else { 200 })
}
