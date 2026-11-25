# Installation

mondegreen runs on **Windows 10 and Windows 11 (64-bit)**. It needs nothing else: the PowerShell 5.1 it uses to read what's playing ships with Windows.

## Pick a download

Both files are on the [latest release](https://github.com/nirajkhetre/mondegreen/releases/latest).

| File | Choose it when |
|---|---|
| `mondegreen-setup-<version>.exe` | You want it installed like any app: Start menu and desktop shortcuts, and an uninstaller in Windows Settings. It installs for your user only and doesn't need admin rights. You can choose the folder. |
| `mondegreen-portable-<version>.exe` | You don't want to install anything. Run it from Downloads, a USB stick, anywhere. It unpacks itself to a temp folder each time it starts, so it opens a few seconds slower. |

## "Windows protected your PC"

The exe isn't code-signed yet, so Microsoft Defender SmartScreen warns about it the first time you run it.

1. Click **More info**.
2. Click **Run anyway**.

You only do this once per version. If you'd rather not, [build it yourself](Building-from-Source) from the source; it's the same app.

## After installing

mondegreen starts in the **system tray** (bottom-right, by the clock; it may be under the `^` arrow). It has no main window: the lyrics appear on their own when music plays. Click the tray icon for settings, or right-click it for the menu.

To have it start with Windows, turn on **Start with Windows** in settings.

## Updating

Download the newer installer and run it; it replaces the old version and keeps your settings. For the portable exe, replace the file.

## Uninstalling

- **Installed:** Windows Settings → Apps → Installed apps → mondegreen → Uninstall.
- **Portable:** delete the exe.

Your settings and lyrics cache stay in `%APPDATA%\mondegreen` either way, so a reinstall picks up where you left off. Delete that folder to remove them too.
