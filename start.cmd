@echo off
cd /d "%~dp0"
if not exist node_modules call npm install --no-audit --no-fund
node tools\media.js
start "" "node_modules\electron\dist\electron.exe" .
