# Play / pause / skip the player that nowplaying.ps1 follows (Spotify first, else the current media app).
param([ValidateSet('toggle', 'next', 'prev')][string]$Do = 'toggle')
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1
function Await($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
$Mgr = [Type]'Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime'
$mgr = Await ($Mgr::RequestAsync()) $Mgr
$s = $mgr.GetSessions() | Where-Object { $_.SourceAppUserModelId -like '*spotify*' } | Select-Object -First 1
if (-not $s) { $s = $mgr.GetCurrentSession() }
if (-not $s) { exit 1 }
switch ($Do) {
  'toggle' { Await ($s.TryTogglePlayPauseAsync()) ([bool]) | Out-Null }
  'next' { Await ($s.TrySkipNextAsync()) ([bool]) | Out-Null }
  'prev' { Await ($s.TrySkipPreviousAsync()) ([bool]) | Out-Null }
}
