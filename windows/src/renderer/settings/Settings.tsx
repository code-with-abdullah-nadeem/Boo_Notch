import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { AppState, ICSSlot, Preferences, UsageProviderID } from '../../shared/types';
import { SOUND_NAMES } from '../../shared/types';
import { act, useAppState } from '../api';
import { playSound } from '../sound';
import { CompanionFace } from '../components/Companion';
import { BuddyPass } from '../components/BuddyCard';
import * as I from '../components/Icons';
import { LOOKS, OUTFITS } from '../../core/companion';
import { PROVIDER_NAMES, resetLabel } from '../../core/usage';
import '../styles.css';

type Section = 'general' | 'focus' | 'tasks' | 'calendar' | 'companion' | 'buddyPass' | 'providers' | 'keepAwake' | 'privacy' | 'whatsNew' | 'about';

const SECTIONS: { id: Section; title: string; icon: React.ReactNode }[] = [
  { id: 'general', title: 'General', icon: <I.IconGear /> },
  { id: 'focus', title: 'Focus', icon: <I.IconTimer /> },
  { id: 'tasks', title: 'Tasks', icon: <I.IconList /> },
  { id: 'calendar', title: 'Calendar', icon: <I.IconCalendar /> },
  { id: 'companion', title: 'Companion', icon: <I.IconSmile /> },
  { id: 'buddyPass', title: 'Buddy Pass', icon: <I.IconCard /> },
  { id: 'providers', title: 'Provider Accounts', icon: <I.IconChart /> },
  { id: 'keepAwake', title: 'Keep Awake', icon: <I.IconCup /> },
  { id: 'privacy', title: 'Privacy', icon: <I.IconHand /> },
  { id: 'whatsNew', title: "What's New", icon: <I.IconSparkles /> },
  { id: 'about', title: 'Support / About', icon: <I.IconInfo /> },
];

function initialSection(): Section {
  const h = location.hash.replace('#', '') as Section;
  return SECTIONS.some((s) => s.id === h) ? h : 'general';
}

function App() {
  const state = useAppState();
  const [section, setSection] = useState<Section>(initialSection);
  useEffect(() => window.boo.onSettingsSection((s) => { if (SECTIONS.some((x) => x.id === s)) setSection(s as Section); }), []);
  if (!state) return null;
  const title = SECTIONS.find((s) => s.id === section)!.title;
  return (
    <div className="settings">
      <nav className="sidebar">
        <div className="sidebar-title">
          <CompanionFace lookID={state.companion.appearanceID} size={18} outfit={state.companion.outfit} blinks={false} />
          <b>BOO</b>
        </div>
        {SECTIONS.map((s) => (
          <button key={s.id} className={`side-item ${s.id === section ? 'on' : ''}`} onClick={() => setSection(s.id)}>
            {s.icon}<span>{s.title}</span>
          </button>
        ))}
      </nav>
      <main className="settings-body">
        <h1>{title}</h1>
        {section === 'general' && <General s={state} />}
        {section === 'focus' && <Focus s={state} />}
        {section === 'tasks' && <Tasks s={state} />}
        {section === 'calendar' && <Calendar s={state} />}
        {section === 'companion' && <Companion s={state} />}
        {section === 'buddyPass' && <BuddyPass state={state} width={460} />}
        {section === 'providers' && <Providers s={state} />}
        {section === 'keepAwake' && <KeepAwake s={state} />}
        {section === 'privacy' && <Privacy s={state} />}
        {section === 'whatsNew' && <WhatsNew />}
        {section === 'about' && <About s={state} />}
      </main>
    </div>
  );
}

// ---------- building blocks ----------

function Group({ title, children, footer }: { title?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <section className="group">
      {title && <h2>{title}</h2>}
      <div className="group-box">{children}</div>
      {footer && <p className="group-footer">{footer}</p>}
    </section>
  );
}

function Toggle<K extends keyof Preferences>({ s, k, label, help }: { s: AppState; k: K; label: string; help?: string }) {
  const v = s.preferences[k] as unknown as boolean;
  return (
    <label className="row">
      <span className="row-label">{label}{help && <small>{help}</small>}</span>
      <input type="checkbox" className="switch" checked={v} onChange={(e) => void act.setPreference(k, e.target.checked as Preferences[K])} />
    </label>
  );
}

function Stepper<K extends keyof Preferences>({ s, k, label, min, max, unit }: { s: AppState; k: K; label: (v: number) => string; min: number; max: number; unit?: string }) {
  const v = s.preferences[k] as unknown as number;
  const set = (n: number) => void act.setPreference(k, Math.max(min, Math.min(max, n)) as Preferences[K]);
  return (
    <div className="row">
      <span className="row-label">{label(v)}</span>
      <div className="stepper">
        <button onClick={() => set(v - 1)} disabled={v <= min} aria-label="Decrease">−</button>
        <span className="mono">{v}{unit ? ` ${unit}` : ''}</span>
        <button onClick={() => set(v + 1)} disabled={v >= max} aria-label="Increase">+</button>
      </div>
    </div>
  );
}

// ---------- sections ----------

function General({ s }: { s: AppState }) {
  return (
    <>
      <Group title="Startup">
        <Toggle s={s} k="launchAtLogin" label="Open BOO when I sign in to Windows" />
        <Toggle s={s} k="showTrayIcon" label="Show BOO in the system tray" help="Click the tray icon to open the panel; right-click for quick actions." />
      </Group>
      <Group title="The pill">
        <Toggle s={s} k="openOnHover" label="Open on hover" />
        <div className="row">
          <span className="row-label">Hover delay</span>
          <div className="inline">
            <input type="range" min={0} max={800} step={50} value={s.preferences.hoverDelayMs} disabled={!s.preferences.openOnHover}
              onChange={(e) => void act.setPreference('hoverDelayMs', Number(e.target.value))} />
            <span className="mono">{s.preferences.hoverDelayMs} ms</span>
          </div>
        </div>
        <Toggle s={s} k="showCompanionCollapsed" label="Show the companion in the collapsed pill" />
        <HotkeyRow s={s} />
        <Toggle s={s} k="hideFromScreenCapture" label="Hide BOO from screenshots and screen sharing" help="Uses Windows display affinity (Windows 10 version 2004 or later)." />
        <Toggle s={s} k="reduceMotion" label="Reduce motion" />
      </Group>
      <Group title="Sounds">
        <Toggle s={s} k="soundEffects" label="Sound effects" />
        <SoundRow s={s} k="taskDoneSound" label="Task done" />
        <SoundRow s={s} k="timerDoneSound" label="Focus done" />
        <SoundRow s={s} k="breakDoneSound" label="Break done" />
      </Group>
    </>
  );
}

function SoundRow({ s, k, label }: { s: AppState; k: 'taskDoneSound' | 'timerDoneSound' | 'breakDoneSound'; label: string }) {
  return (
    <div className="row">
      <span className="row-label">{label}</span>
      <div className="inline">
        <select value={s.preferences[k]} disabled={!s.preferences.soundEffects}
          onChange={(e) => { void act.setPreference(k, e.target.value as Preferences[typeof k]); playSound(e.target.value as Preferences[typeof k]); }}>
          {SOUND_NAMES.map((n) => <option key={n}>{n}</option>)}
        </select>
        <button className="btn small" disabled={!s.preferences.soundEffects} onClick={() => playSound(s.preferences[k])}>Play</button>
      </div>
    </div>
  );
}

/** Records a shortcut as an Electron accelerator, e.g. Control+Alt+B. */
function HotkeyRow({ s }: { s: AppState }) {
  const [recording, setRecording] = useState(false);
  const pretty = s.preferences.hotkey ? s.preferences.hotkey.replace(/Control/g, 'Ctrl').replace(/\+/g, ' + ') : 'None';
  return (
    <div className="row">
      <span className="row-label">Open / close shortcut<small>Works from any app.</small></span>
      <div className="inline">
        <button className={`hotkey ${recording ? 'rec' : ''}`} onBlur={() => setRecording(false)} onClick={() => setRecording(true)}
          onKeyDown={(e) => {
            if (!recording) return;
            e.preventDefault();
            if (e.key === 'Escape') { setRecording(false); return; }
            if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
            const mods = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean) as string[];
            if (!mods.length) return; // a bare key would hijack typing everywhere
            const key = e.code.startsWith('Key') ? e.code.slice(3) : e.code.startsWith('Digit') ? e.code.slice(5) : /^F\d+$/.test(e.key) ? e.key : e.key === ' ' ? 'Space' : null;
            if (!key) return;
            void act.setPreference('hotkey', [...mods, key].join('+'));
            setRecording(false);
          }}>
          {recording ? 'Press keys…' : pretty}
        </button>
        <button className="btn small" onClick={() => void act.setPreference('hotkey', 'Control+Alt+B')}>Reset</button>
      </div>
    </div>
  );
}

function Focus({ s }: { s: AppState }) {
  return (
    <>
      <Group title="Focus">
        <Stepper s={s} k="focusMinutes" min={1} max={180} label={(v) => `Focus ${v} min`} />
        <Stepper s={s} k="shortBreakMinutes" min={1} max={60} label={(v) => `Short break ${v} min`} />
        <Stepper s={s} k="longBreakMinutes" min={1} max={90} label={(v) => `Long break ${v} min`} />
        <Stepper s={s} k="longBreakAfter" min={1} max={12} label={(v) => `Long break after ${v} sessions`} />
        <Toggle s={s} k="autoStartBreak" label="Auto-start break" />
        <Toggle s={s} k="autoStartNextFocus" label="Auto-start next focus" />
        <Toggle s={s} k="pauseOnLockSleep" label="Pause on lock / sleep" help="Focus does not resume on its own after you unlock." />
      </Group>
      <Group title="Meetings">
        <Stepper s={s} k="meetingLeadMinutes" min={1} max={30} label={() => 'Show join reminder before a meeting'} unit="min" />
        <Toggle s={s} k="meetingNotifications" label="Windows notification before a meeting" />
      </Group>
    </>
  );
}

function Tasks({ s }: { s: AppState }) {
  const done = s.tasks.filter((t) => t.isCompleted).length;
  return (
    <Group title="Task list" footer="Tasks are stored on this PC only. Double-click a task to rename it, drag to reorder, and use ▶ to start a focus session on it.">
      <Toggle s={s} k="showCompletedTasks" label="Keep completed tasks in the list (struck through)" />
      <div className="row">
        <span className="row-label">{done} completed task{done === 1 ? '' : 's'}</span>
        <button className="btn" disabled={!done} onClick={() => void act.clearCompletedTasks()}>Clear completed</button>
      </div>
    </Group>
  );
}

const SLOT_INFO: Record<ICSSlot, { title: string; placeholder: string; steps: string; help?: string }> = {
  google: {
    title: 'Google Calendar', placeholder: 'https://calendar.google.com/calendar/ical/…/basic.ics',
    steps: 'Google Calendar → Settings → your calendar → Integrate calendar → copy “Secret address in iCal format”.',
    help: 'https://calendar.google.com/calendar/u/0/r/settings',
  },
  outlook: {
    title: 'Outlook Calendar', placeholder: 'https://outlook.office365.com/owa/calendar/…/calendar.ics',
    steps: 'Outlook on the web → Settings → Calendar → Shared calendars → Publish a calendar → copy the ICS link.',
    help: 'https://outlook.office.com/calendar/options/calendar/SharedCalendars',
  },
  apple: {
    title: 'Apple Calendar (iCloud)', placeholder: 'webcal://p01-caldav.icloud.com/published/2/…',
    steps: 'On icloud.com/calendar, share a calendar as Public Calendar and copy the link (webcal:// works).',
    help: 'https://www.icloud.com/calendar/',
  },
  other: { title: 'Other ICS feed', placeholder: 'https://…/calendar.ics', steps: 'Any https:// or webcal:// link that serves an .ics file.' },
};

function Calendar({ s }: { s: AppState }) {
  return (
    <>
      <p className="lead">BOO reads upcoming events (about two weeks) through iCal links. Events are read-only: BOO never creates or edits them. Links are encrypted with your Windows account.</p>
      {s.calendarFeeds.map((f) => <FeedRow key={f.slot} slot={f.slot} configured={f.configured} hint={f.hint} error={f.lastError} />)}
      <Group title="Display">
        <Toggle s={s} k="showEventTitles" label="Show event titles in the pill" help="Off shows “Meeting”, handy when sharing your screen." />
        <div className="row">
          <span className="row-label">{s.calendarSyncing ? 'Syncing…' : s.calendarLastSync ? `Last synced ${new Date(s.calendarLastSync).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · ${s.events.length} events` : 'Not synced yet'}</span>
          <button className="btn" onClick={() => void act.refreshCalendar()}>Sync now</button>
        </div>
      </Group>
    </>
  );
}

function FeedRow({ slot, configured, hint, error }: { slot: ICSSlot; configured: boolean; hint: string | null; error: string | null }) {
  const info = SLOT_INFO[slot];
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <Group title={info.title} footer={info.steps}>
      {configured ? (
        <div className="row">
          <span className="row-label"><span className="ok-dot" /> Connected <small>{hint}</small>{error && <small className="err">{error}</small>}</span>
          <button className="btn" onClick={() => void act.removeCalendarFeed(slot)}>Remove</button>
        </div>
      ) : (
        <div className="row">
          <input className="text grow" placeholder={info.placeholder} value={value} onChange={(e) => setValue(e.target.value)} spellCheck={false} />
          <button className="btn primary" disabled={!value.trim() || busy} onClick={async () => {
            setBusy(true); setMsg(null);
            const r = await act.setCalendarFeed(slot, value);
            setBusy(false);
            if (r.ok) setValue(''); else setMsg(r.error ?? 'Could not add the calendar.');
          }}>{busy ? 'Checking…' : 'Connect'}</button>
          {info.help && <button className="btn" onClick={() => void act.openURL(info.help!)}>Where is it?</button>}
        </div>
      )}
      {msg && <div className="row"><small className="err">{msg}</small></div>}
    </Group>
  );
}

function Companion({ s }: { s: AppState }) {
  const [name, setName] = useState(s.companion.name);
  return (
    <>
      <div className="companion-hero">
        <CompanionFace lookID={s.companion.appearanceID} size={72} outfit={s.companion.outfit} mood={s.companion.mood} />
        <div className="inline grow">
          <input className="text grow" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && act.setCompanionName(name)} />
          <button className="btn" disabled={!name.trim() || name === s.companion.name} onClick={() => void act.setCompanionName(name)}>Save name</button>
        </div>
      </div>
      <Group title="Choose a companion">
        <div className="tiles">
          {LOOKS.map((l) => (
            <button key={l.id} className={`tile ${s.companion.appearanceID === l.id ? 'on' : ''}`} onClick={() => void act.setCompanionLook(l.id)}>
              <CompanionFace lookID={l.id} size={40} blinks={false} />
              <span>{l.title}</span>
            </button>
          ))}
        </div>
      </Group>
      <Group title="Outfit">
        <div className="tiles">
          {OUTFITS.map((o) => (
            <button key={o.id} className={`tile tall ${s.companion.outfit === o.id ? 'on' : ''}`} onClick={() => void act.setOutfit(o.id)}>
              <CompanionFace lookID={s.companion.appearanceID} size={36} outfit={o.id} blinks={false} />
              <span>{o.title}</span>
            </button>
          ))}
        </div>
      </Group>
      <Group>
        <Toggle s={s} k="holidayOutfits" label="Dress up for holidays automatically" help="Halloween, winter, New Year and Eid, unless you picked an outfit." />
      </Group>
    </>
  );
}

const PROVIDER_HELP: Record<UsageProviderID, string> = {
  claude: 'Shows your 5-hour and weekly limits. Uses Claude Code’s own sign-in (claude auth login); requires a Claude Pro or Max plan. BOO never sees your password.',
  codex: 'Shows your limits from the session logs Codex already writes to %USERPROFILE%\\.codex\\sessions. No network, no keys.',
  cursor: 'Cursor does not share personal usage with other apps, so BOO links you to your Cursor dashboard instead of showing a number.',
};

function Providers({ s }: { s: AppState }) {
  return (
    <>
      <p className="lead">Meters are off by default. Only enabled meters appear in the panel. BOO never invents a percentage: if a provider does not report a value, the meter says so.</p>
      {(['claude', 'codex', 'cursor'] as UsageProviderID[]).map((id) => {
        const enabled = id === 'claude' ? s.preferences.showClaudeMeter : id === 'codex' ? s.preferences.showCodexMeter : s.preferences.showCursorMeter;
        const st = s.providerStates[id];
        const snap = s.usage.find((u) => u.provider === id);
        return (
          <Group key={id} title={PROVIDER_NAMES[id]} footer={PROVIDER_HELP[id]}>
            <div className="row">
              <span className="row-label">
                {st === 'connected' ? 'Found on this PC' : st === 'signedOut' ? 'Installed, not signed in' : st === 'notInstalled' ? 'Not installed' : 'Checking…'}
              </span>
              <div className="inline">
                {id !== 'cursor' && st !== 'connected' && st !== 'notInstalled' && <button className="btn" onClick={() => void act.signInProvider(id)}>Sign in…</button>}
                {id === 'cursor' && <button className="btn" onClick={() => void act.signInProvider(id)}>Open dashboard</button>}
                <button className={`btn ${enabled ? '' : 'primary'}`} onClick={() => void (enabled ? act.disconnectProvider(id) : act.connectProvider(id))}>
                  {enabled ? 'Turn off meter' : 'Turn on meter'}
                </button>
              </div>
            </div>
            {enabled && snap && (
              <div className="row column">
                {snap.windows.length ? snap.windows.map((w) => (
                  <div key={w.name} className="meter">
                    <span>{w.name}</span>
                    <span className="usage-bar wide"><i style={{ width: `${w.usedPercent ?? 0}%` }} /></span>
                    <span className="mono">{w.usedPercent == null ? 'unknown' : `${Math.round(w.usedPercent)}% used`}</span>
                    <small>{resetLabel(w, Date.now()) ?? ''}</small>
                  </div>
                )) : <small>{snap.statusMessage ?? 'No data yet.'}</small>}
              </div>
            )}
          </Group>
        );
      })}
      <button className="btn" onClick={() => void act.refreshUsage()}>Refresh now</button>
    </>
  );
}

function KeepAwake({ s }: { s: AppState }) {
  const k = s.keepAwake;
  return (
    <>
      <Group title="Keep Awake" footer="Closing a laptop lid still follows your Windows power plan. To keep working with the lid closed, set “When I close the lid” to “Do nothing” in Control Panel → Power Options.">
        <div className="row"><span className="row-label">{k.statusText}</span>
          <button className="btn primary" onClick={() => void (k.isActive ? act.stopKeepAwake() : act.startKeepAwake(k.selectedHours))}>{k.isActive ? 'Stop' : 'Start'}</button>
        </div>
        <div className="row">
          <span className="row-label">Duration</span>
          <div className="inline">
            <input type="range" min={0.25} max={12} step={0.25} value={k.selectedHours} onChange={(e) => void act.setKeepAwakeHours(Number(e.target.value))} />
            <span className="mono">{k.selectedHours} h</span>
          </div>
        </div>
        <Toggle s={s} k="keepScreenOn" label="Keep the screen on" help="Off lets the display turn off while the PC stays awake." />
        <Toggle s={s} k="keepAwakeDuringFocus" label="Keep awake only during focus sessions" />
      </Group>
    </>
  );
}

function Privacy({ s }: { s: AppState }) {
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <>
      <Group title="Your data" footer="Tasks, notes, focus history, Buddy Pass data and cached calendar details are stored on this PC in %APPDATA%\BOO. Calendar links are encrypted with Windows DPAPI. BOO does not send task titles, notes, URLs, meeting details or credentials anywhere.">
        <div className="row"><span className="row-label">Export your local data as JSON</span><button className="btn" onClick={async () => { const p = await act.exportData(); setMsg(p ? `Exported to ${p}` : null); }}>Export…</button></div>
        <div className="row"><span className="row-label">Delete all BOO data from this PC</span><button className="btn danger" onClick={async () => { if (await act.deleteAllData()) setMsg('All data deleted.'); }}>Delete…</button></div>
        {msg && <div className="row"><small>{msg}</small></div>}
      </Group>
      <Group title="Screen sharing">
        <Toggle s={s} k="hideFromScreenCapture" label="Hide BOO from screenshots and screen sharing" />
        <Toggle s={s} k="showEventTitles" label="Show event titles in the pill" />
      </Group>
    </>
  );
}

function WhatsNew() {
  return (
    <Group title="BOO for Windows 1.0">
      <ul className="bullets">
        <li>The BOO pill sits at the top centre of your screen. Hover, click, or press Ctrl + Alt + B.</li>
        <li>Focus timer with breaks, pause on lock and sleep, and focus straight from a task.</li>
        <li>Tasks, a daily notepad, and a Today card with your focus and finished tasks.</li>
        <li>Google, Outlook and iCloud calendars through iCal links, with one-click Join for Zoom, Meet, Teams and Webex.</li>
        <li>Claude Code and Codex usage meters, Keep Awake, Insights and the Buddy Pass.</li>
      </ul>
    </Group>
  );
}

function About({ s }: { s: AppState }) {
  return (
    <>
      <div className="companion-hero">
        <CompanionFace lookID={s.companion.appearanceID} size={64} outfit={s.companion.outfit} />
        <div><b className="big">BOO for Windows</b><div className="dim">Version {s.version} · open source</div></div>
      </div>
      <Group>
        <div className="row"><span className="row-label">Source code and issues</span><button className="btn" onClick={() => void act.openURL('https://github.com/connect-abdullah/Boo_Notch')}>Open GitHub</button></div>
        <div className="row"><span className="row-label">Quit BOO</span><button className="btn" onClick={() => void act.quit()}>Quit</button></div>
      </Group>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
