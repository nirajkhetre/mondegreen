// Builds media.exe from media.cs with the C# compiler and API files that come with Windows (.NET Framework 4.8).
const { execFileSync } = require('child_process'), path = require('path'), fs = require('fs')
const net = path.join(process.env.WINDIR, 'Microsoft.NET', 'Framework64', 'v4.0.30319'), meta = path.join(process.env.WINDIR, 'System32', 'WinMetadata'), root = path.join(__dirname, '..')
const exe = path.join(root, 'media.exe'), src = path.join(root, 'media.cs'), old = `${exe}.old`
if (process.argv.includes('--force') || !fs.existsSync(exe) || fs.statSync(exe).mtimeMs < fs.statSync(src).mtimeMs) {
  // a running app holds its media.exe, but Windows still lets it be renamed
  try { fs.rmSync(exe, { force: true }) } catch { fs.rmSync(old, { force: true }); fs.renameSync(exe, old) }
  execFileSync(path.join(net, 'csc.exe'), ['/nologo', '/optimize', '/target:exe', '/platform:x64', `/out:${exe}`,
    ...['Media', 'Foundation', 'Storage'].map(n => `/r:${path.join(meta, `Windows.${n}.winmd`)}`),
    ...['System.Runtime', 'System.Runtime.WindowsRuntime', 'System.Runtime.InteropServices.WindowsRuntime', 'System.Threading.Tasks', 'System.IO', 'System.Core'].map(n => `/r:${path.join(net, `${n}.dll`)}`), src], { stdio: 'inherit' })
  console.log(`media.exe, ${Math.round(fs.statSync(exe).size / 1024)} KB`)
}
