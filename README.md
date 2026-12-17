# Boo Notch

**A focus companion that lives in your Mac's notch, or at the top of your Windows screen.**

Boo Notch puts a small pixel companion in the notch at the top of your screen. From there you can run a focus timer, keep a task list and daily notepad, see your next meeting and join it in one click, and check your AI usage limits for Claude, Codex and Cursor.

https://github.com/user-attachments/assets/e820b209-2489-440a-98d2-564a35325eba

Boo Notch is open source.

> **Platform support**
> - **macOS:** Apple Silicon (M-series), macOS 14 (Sonoma) or later. Intel Macs are not supported by the packaged build.
> - **Windows:** Windows 10 (version 2004 or later) or Windows 11, 64-bit. See [windows/README.md](windows/README.md) for what differs from the Mac app.
> - There is no iPhone or iPad app.

---

## Features

### Notch companion
- Collapsed pill in the notch, expanded panel on click, hover, or **⌃⌥B**.
- Works on Macs without a notch too (a top-edge pill).
- Pixel companion that reacts to what you are doing: idle, focusing, resting, on a break, in a meeting, and more.
- Holiday outfits (Halloween, winter, New Year, Eid), with a manual override.
- **Buddy Pass**: a shareable card with your local stats. Copy or save it as an image.
- Full Settings window with sidebar sections.

### Focus timer
- Pomodoro-style focus sessions with timed breaks.
- Manual pause, and pause on lock or sleep. Focus does not resume on its own after wake.
- Start a focus session straight from a task.

### Tasks and notepad
- Local task list: add, edit in place, complete, reorder. Long lists page with `+MORE`.
- Optional link on each task, opened with one click.
- Apple Reminders: pick the lists to show and mark reminders complete from Boo Notch.
- A daily notepad card, one note per day.

### Calendar and meetings
- Reads upcoming events (about two weeks) from:
  - **Apple Calendar**, including Google and Outlook accounts added in macOS System Settings → Internet Accounts.
  - **Google Calendar, Outlook, and Apple iCloud** through their iCal links. Any other calendar that publishes an iCal link works too.
- Duplicate events across sources are merged.
- Meetings: set how many minutes before a meeting it appears, then **JOIN** or **OPEN CALENDAR**. While you are on a call, the panel shows **ON A CALL** until you end the meeting.
- Calendar events are **read-only**. Boo Notch does not create or edit them.
- **Sync with iPhone and Apple Watch:** Boo Notch has no iPhone or Watch app. Your calendars and Reminders stay in sync with those devices through iCloud, and Boo Notch shows what is in them on your Mac.

### AI usage meters
Meters are off by default. Turn on the providers you use under **Settings → Provider Accounts**. Only enabled meters appear in the notch.

- **Claude**: shows your 5-hour and weekly usage limits. Turning it on adds a small status-line script to `~/.claude/settings.json` (a backup is kept). Requires a Claude Pro or Max plan.
- **Codex**: shows your usage limits from the session logs Codex already writes to `~/.codex/sessions`.
- **Cursor**: connects through the Cursor CLI. Cursor does not share personal usage with other apps, so Boo Notch links you to your Cursor dashboard instead of showing a number.

Boo Notch never invents a percentage. If a provider does not report a value, the meter says so.

### Keep Awake
- Keep your Mac awake for a set time, from a duration slider.
- Option to keep it awake only during a focus session.
- **Limitation:** closing the lid still puts an Apple Silicon Mac to sleep unless it is in clamshell mode (power and usually an external display). Boo Notch cannot override that.

### Privacy
- Tasks, notes, focus history, Buddy Pass data and cached calendar details are stored on your Mac.
- Calendar links, OAuth tokens and API keys are stored in the macOS Keychain.
- Boo Notch does not send task titles, notes, URLs, meeting details or credentials anywhere.
- You can export your local data as JSON, or delete it.

---

## Download

Boo Notch is distributed as a disk image (DMG).

| File | What it is | Requirements | Download |
|---|---|---|---|
| **BOO.dmg** | Installer. Open it and drag **BOO** into **Applications**. | Apple Silicon Mac, macOS 14 or later | [Download BOO.dmg](https://github.com/connect-abdullah/Boo_Notch/raw/main/dist/BOO.dmg) |
| Source code | Build it yourself, see [Set up locally](#set-up-locally) | Xcode, Apple Silicon Mac | [View on GitHub](https://github.com/connect-abdullah/Boo_Notch) |

**First launch:** this build is ad-hoc signed and not yet notarized by Apple, so macOS may block it the first time.

1. Right-click **BOO** in Applications and choose **Open**, then confirm.
2. If that is not enough, go to **System Settings → Privacy & Security** and click **Open Anyway**.

---

## Set up locally

These steps build Boo Notch from source for development.

### Requirements
- An Apple Silicon Mac running macOS 14 or later
- Xcode 27 or later, with the command line tools installed
- Optional: [XcodeGen](https://github.com/yonaskolb/XcodeGen) if you change `project.yml`

### 1. Clone the repository

```bash
git clone https://github.com/connect-abdullah/Boo_Notch.git
cd Boo_Notch
```

### 2. (Optional) Regenerate the Xcode project

The Xcode project is generated from `project.yml`. Only run this if you changed `project.yml`.

```bash
xcodegen generate
```

### 3. Build and run

Open the project in Xcode and press **Run**:

```bash
open BOO.xcodeproj
```

Or build from the terminal:

```bash
xcodebuild -project BOO.xcodeproj -scheme BOO \
  -configuration Debug -destination 'platform=macOS,arch=arm64' \
  CODE_SIGN_IDENTITY="-" AD_HOC_CODE_SIGNING_ALLOWED=YES build
```

### 4. Run the tests

```bash
xcodebuild -project BOO.xcodeproj -scheme BOO \
  -destination 'platform=macOS,arch=arm64' \
  CODE_SIGN_IDENTITY="-" AD_HOC_CODE_SIGNING_ALLOWED=YES test
```

### 5. Package a DMG (optional)

```bash
./scripts/package_dmg.sh   # writes dist/BOO.dmg
```

---

## Permissions

Boo Notch asks for permission only when a feature needs it.

| Permission | Why it is needed |
|---|---|
| Calendar (Full Access) | Read upcoming meetings |
| Reminders (Full Access) | Show your lists and mark reminders complete |
| Notifications (optional) | Meeting and focus alerts |
| Accessibility (optional) | Global hotkey when Boo Notch is not focused |

If Reminders access gets stuck, open **Settings → Reminders** and use **Reset permission & ask again**. That clears only Boo Notch's own Reminders entry.

---

## Roadmap

These are planned, not yet built.

### Product
- Voice capture: type or say a new task
- Claude and Cursor MCP allow and deny controls in the notch
- A "Clips" suite for screenshots
- Localization into 25 languages
- Live Cursor and Codex quota APIs, once the providers officially support them

### Distribution
- Developer ID Application signing
- Apple notarization and stapling, so the DMG opens without warnings
- Universal binary (Apple Silicon and Intel)
- Mac App Store packaging, if requested

---

## Project layout

```text
BOO/
  App/           Bootstrap, dependency injection, preferences, theme
  Platform/      Notch window, Settings window, Keychain, hotkey, screen geometry
  Features/      Notch, Companion, Tasks, Focus, Calendar, Usage, Settings, Keep Awake, Notepad
  Persistence/   SwiftData models and export
  Resources/     Info.plist, entitlements, assets
  Tests/         Unit and integration tests
dist/            BOO.app and BOO.dmg
scripts/         Packaging and install scripts
windows/         The Windows app (Electron + TypeScript), see windows/README.md
```

---

## Windows

The Windows version lives in [`windows/`](windows/). It is an Electron + TypeScript port of the same features. Windows PCs have no notch, so BOO sits in a pill at the top centre of the screen. It opens on hover, on a click, or with **Ctrl + Alt + B**.

```powershell
cd windows
npm install
npm run dev       # run it
npm test          # unit tests
npm run package   # writes BOO-Setup-<version>.exe and BOO-Portable-<version>.exe to windows/release
```

Apple Reminders and Apple Calendar have no Windows API. On Windows, calendars connect through their iCal links (Google, Outlook, iCloud), and a **Today** card takes the Reminders slot. Details are in [windows/README.md](windows/README.md).

---

## Contributing

Issues and pull requests are welcome. For larger changes, open an issue first so we can talk about the approach.

## License

Boo Notch is released under the [MIT License](LICENSE). Copyright (c) 2026 M Abdullah.
