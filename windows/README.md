# BOO for Windows

The Windows version of Boo Notch. Windows PCs have no notch, so BOO lives in a small pill at the top centre of the screen. Hover it, click it, or press **Ctrl + Alt + B** to open the panel.

It is a port of the macOS app in [`../BOO`](../BOO), built with Electron, TypeScript and React. The behaviour, data model and look follow the Swift code. Each port says which Swift file it comes from.

## Requirements

- Windows 10 (version 2004 or later) or Windows 11, 64-bit
- To build: Node.js 20 or later

## Features

| Feature | Windows build |
|---|---|
| Collapsed pill / expanded panel | Top-centre pill on the primary display. Opens on hover, click, the tray icon, or Ctrl + Alt + B (rebindable). Closes when the pointer leaves, on Esc, or on a click elsewhere. |
| Companion, moods, looks, outfits, holiday outfits | Same as Mac: 11 looks, 8 outfits, mood follows focus, meetings and feeding. |
| Focus timer | Pomodoro with short/long breaks, auto-start options, pause on lock or sleep, focus on a task. |
| Tasks | Add, edit (double-click), complete, delete, drag to reorder, optional link. |
| Notepad | One note per day, word count. |
| Calendar and meetings | iCal links for Google, Outlook, iCloud or any other feed. Join button for Zoom, Meet, Teams and Webex. Windows notification before a meeting. Outlook's Windows time-zone names are understood. |
| Insights | Last 7 days, streak, best hours. |
| Buddy Pass | Same card. Save as PNG or copy to the clipboard. |
| AI usage meters | **Claude Code** reads the sign-in Claude Code keeps in `%USERPROFILE%\.claude\.credentials.json`. **Codex** reads `%USERPROFILE%\.codex\sessions`. **Cursor** links to its dashboard. Meters are off by default. |
| Keep Awake | Prevents sleep for a set time, with the screen on or off. |
| Privacy | Local JSON in `%APPDATA%\BOO`. Calendar links encrypted with Windows DPAPI. Hidden from screen capture and sharing by default. Export or delete everything from Settings. |

### Differences from the Mac app

- **No Apple Reminders.** Reminders has no Windows API. Its slot in the panel shows a **Today** card instead: tasks done, time focused and sessions finished today.
- **No Apple Calendar (EventKit).** Use the iCal links instead. Outlook and Google calendars work the same way.
- **Lid close.** Keep Awake cannot override the lid. Closing the lid follows your Windows power plan (Control Panel → Power Options → "Choose what closing the lid does").
- **Sounds.** Windows has no "Pop" or "Glass" system sounds, so BOO synthesises similar ones.
- **Opaque panel.** Windows shows anything behind a translucent window too clearly, so the panel is solid.

## Develop

```powershell
cd windows
npm install
npm run dev        # build and run with DevTools allowed
npm test           # unit tests (core logic, ported from the Swift tests)
npm run typecheck
```

To keep your own data out of the way while developing, point BOO at a scratch profile. To try the calendar, give it a feed (both variables work only in unpackaged runs):

```powershell
$env:BOO_USER_DATA = "$env:TEMP\boo-dev"
$env:BOO_DEV_ICS = "https://example.com/calendar.ics"
npm run dev
```

### Layout

```
src/
  shared/types.ts      data model and the IPC action list
  core/                platform-free logic with unit tests (focus engine, tasks, iCal parser,
                       meetings, usage parsers, companion, insights)
  main/                Electron main process: windows, tray, hotkey, power events,
                       persistence, calendar sync, usage meters, Keep Awake
  renderer/            React UI: notch/ (pill and panel), settings/, components/
scripts/build.mjs      esbuild bundle into dist/
scripts/make-icons.mjs renders the companion into assets/ and build/icon.ico
test/                  vitest
```

The main process owns all state and sends one snapshot to both windows whenever it changes. The renderers are sandboxed and can only call the actions listed in `Actions` (`src/shared/types.ts`) through the preload bridge.

## Package

```powershell
npm run package
```

This writes two files to `release/`:

- `BOO-Setup-<version>.exe`: installer for the current user, no admin needed
- `BOO-Portable-<version>.exe`: runs without installing

The builds are not code-signed, so Windows SmartScreen may warn on first launch. Click **More info → Run anyway**.
