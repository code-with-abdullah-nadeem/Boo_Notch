import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { AppState, CalendarEvent, TaskItem } from '../../shared/types';
import { act, useAppState, useNow } from '../api';
import { playSound } from '../sound';
import { CompanionFace } from '../components/Companion';
import { BuddyPass } from '../components/BuddyCard';
import * as I from '../components/Icons';
import { formatClock, timerIsVisible } from '../../core/focus';
import { buddyNumberLabel } from '../../core/companion';
import { domainLabel, isValidHTTPURL, listedTasks } from '../../core/tasks';
import { joinLabel, meetingCountdown } from '../../core/meeting';
import { dueLabel, dueTodayOrOverdue, parseReminder } from '../../core/reminders';
import { MugFigure } from '../components/Mug';
import { burst } from '../components/burst';
import { computeInsights, hourLabel } from '../../core/insights';
import { isSameDay, startOfDay } from '../../core/store';
import { PROVIDER_NAMES, resetLabel } from '../../core/usage';
import '../styles.css';

function App() {
  const state = useAppState();
  useEffect(() => window.boo.onSound(playSound), []);
  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', !!state?.preferences.reduceMotion);
  }, [state?.preferences.reduceMotion]);
  if (!state) return null;
  return state.expanded ? <Expanded state={state} /> : <Collapsed state={state} />;
}

// ---------------- collapsed pill ----------------

function Collapsed({ state }: { state: AppState }) {
  const ref = useRef<HTMLDivElement>(null);
  const now = useNow(10_000);
  const p = state.preferences;
  const showsTimer = timerIsVisible(state.timer);
  const m = state.collapsedMeeting;
  const firstOpen = listedTasks(state.tasks, false)[0];
  const timerColor = state.timer.state.kind === 'runningFocus' ? 'var(--success)' : state.timer.state.kind === 'idle' ? 'var(--accent)' : 'var(--warning)';

  // Report the pill's natural width so the window is never wider than what it shows.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // The pill's own max-content width, not the window's: the window follows the pill, never the reverse.
    const report = () => window.boo.reportCollapsedWidth(el.getBoundingClientRect().width);
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => ro.disconnect();
  });

  return (
    <div className="pill-host">
      <div className={`pill mood-${state.companion.mood}`} ref={ref} onClick={() => void act.expand()} title="Open BOO (or hover)">
        {showsTimer && !m && <i className="pill-progress" style={{ transform: `scaleX(${state.timer.elapsed / Math.max(1, state.timer.elapsed + state.timer.secondsRemaining)})` }} />}
        {(p.showCompanionCollapsed || !showsTimer) && (
          <CompanionFace lookID={state.companion.appearanceID} size={18} outfit={state.companion.outfit} mood={state.companion.mood} title={state.companion.mood.toUpperCase()} />
        )}
        {m ? (
          <>
            <span className="pill-label">{p.showEventTitles ? m.title : 'Meeting'}</span>
            <span className="pill-meeting">{state.meeting.kind === 'onCall' ? 'ON A CALL' : meetingCountdown(m, now)}</span>
          </>
        ) : showsTimer ? (
          <>
            <span className="pill-timer" style={{ color: timerColor }}>
              {state.timer.state.kind === 'pausedManual' ? 'PAUSE' : formatClock(state.timer.secondsRemaining)}
            </span>
            {firstOpen && <><span className="pill-dot">·</span><span className="pill-label dim">{firstOpen.title}</span></>}
          </>
        ) : null}
      </div>
    </div>
  );
}

// ---------------- expanded panel ----------------

type View = 'cards' | 'insights' | 'keepAwake';

function Expanded({ state }: { state: AppState }) {
  const [view, setView] = useState<View>('cards');
  const gaze = useGaze(!state.preferences.reduceMotion);
  const [buddy, setBuddy] = useState(false);
  const c = state.companion;
  const toggle = (v: View) => setView((cur) => (cur === v ? 'cards' : v));

  // Typing in any field keeps the panel open when the pointer leaves.
  useEffect(() => {
    const onIn = (e: FocusEvent) => { if ((e.target as HTMLElement).matches('input, textarea')) void act.setPanelPinned(true); };
    const onOut = () => void act.setPanelPinned(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (buddy) setBuddy(false);
      else if ((document.activeElement as HTMLElement)?.matches('input, textarea')) (document.activeElement as HTMLElement).blur();
      else void act.collapse();
    };
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    window.addEventListener('blur', onOut);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('focusout', onOut);
      window.removeEventListener('blur', onOut);
      document.removeEventListener('keydown', onKey);
    };
  }, [buddy]);

  return (
    <div className="panel-host">
      <div className={`panel ${buddy ? 'dimmed' : ''}`}>
        <header className="panel-header">
          <span className={`header-face mood-${c.mood}`}><CompanionFace lookID={c.appearanceID} size={28} outfit={c.outfit} mood={c.mood} title={c.mood.toUpperCase()} gaze={gaze} /></span>
          <div className="panel-name">
            <b>{c.name}</b>
            <span className="mono dim">{buddyNumberLabel(c)}</span>
          </div>
          <span className="spacer" />
          <HeaderButton title="Insights" active={view === 'insights'} onClick={() => toggle('insights')}><I.IconChart /></HeaderButton>
          <HeaderButton title="Keep Awake" active={view === 'keepAwake' || state.keepAwake.isActive} onClick={() => toggle('keepAwake')}>
            <I.IconCup filled={state.keepAwake.isActive} />
          </HeaderButton>
          <HeaderButton title="Buddy Pass" accent onClick={() => setBuddy(true)}><I.IconCard /></HeaderButton>
          <HeaderButton title="Sound effects" onClick={() => void act.setPreference('soundEffects', !state.preferences.soundEffects)}>
            <I.IconSpeaker off={!state.preferences.soundEffects} />
          </HeaderButton>
          <HeaderButton title="Settings" onClick={() => void act.openSettings()}><I.IconGear /></HeaderButton>
          <HeaderButton title="Collapse (Esc)" onClick={() => void act.collapse()}><I.IconX /></HeaderButton>
        </header>
        <main className="panel-body">
          {view === 'insights' ? <Insights state={state} /> : view === 'keepAwake' ? <KeepAwakeCard state={state} /> : (
            <div className="grid">
              <TasksCard state={state} />
              <div className="stack">
                <FocusCard state={state} />
                <RemindersCard state={state} />
              </div>
              <NotepadCard state={state} />
              <CalendarCard state={state} />
            </div>
          )}
        </main>
        <UsageStrip state={state} />
      </div>
      {buddy && (
        <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) setBuddy(false); }}>
          <div className="overlay-card"><BuddyPass state={state} width={400} onClose={() => setBuddy(false)} /></div>
        </div>
      )}
    </div>
  );
}

function HeaderButton({ title, active, accent, onClick, children }: { title: string; active?: boolean; accent?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button className={`icon-btn ${active ? 'active' : ''} ${accent ? 'accent' : ''}`} title={title} aria-label={title} onClick={onClick}>
      {children}
    </button>
  );
}

/** Where the companion looks: toward the pointer, from the header's top-left corner, each axis in −1…1. */
function useGaze(on: boolean) {
  const [g, setG] = useState({ x: 0, y: 0 });
  useEffect(() => {
    if (!on) { setG({ x: 0, y: 0 }); return; }
    let raf = 0;
    const move = (e: MouseEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const dx = e.clientX - 30, dy = e.clientY - 22;
        const d = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, d / 220);
        setG({ x: (dx / d) * k, y: (dy / d) * k });
      });
    };
    const leave = () => setG({ x: 0, y: 0 });
    window.addEventListener('mousemove', move);
    document.addEventListener('mouseleave', leave);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('mousemove', move); document.removeEventListener('mouseleave', leave); };
  }, [on]);
  return g;
}

// ---------------- tasks ----------------

function TasksCard({ state }: { state: AppState }) {
  const tasks = listedTasks(state.tasks, state.preferences.showCompletedTasks);
  const open = state.tasks.filter((t) => !t.isCompleted).length;
  const [draft, setDraft] = useState('');
  const [link, setLink] = useState('');
  const [showLink, setShowLink] = useState(false);
  const [dragID, setDragID] = useState<string | null>(null);
  const linkOK = !link.trim() || isValidHTTPURL(link.trim());

  function add() {
    if (!draft.trim() || !linkOK) return;
    void act.addTask(draft, link.trim() || null);
    setDraft('');
    setLink('');
    setShowLink(false);
  }

  return (
    <section className="card tasks">
      <div className="card-head">
        <b>Tasks</b>
        <span className="mono ink2">{open} open</span>
      </div>
      <ul className="task-list" onDragOver={(e) => e.preventDefault()}>
        {tasks.length === 0 && (
          <li className="empty">
            <CompanionFace lookID={state.companion.appearanceID} size={30} outfit={state.companion.outfit} mood="hungry" blinks={!state.preferences.reduceMotion} />
            <span>{state.companion.name} is hungry.<br />Feed it a task.</span>
          </li>
        )}
        {tasks.map((t, i) => (
          <TaskRow key={t.id} task={t} active={state.timer.activeTaskID === t.id && state.timer.state.kind !== 'idle'}
            dragging={dragID === t.id}
            onDragStart={() => setDragID(t.id)}
            onDragEnd={() => setDragID(null)}
            onDrop={() => { if (dragID && dragID !== t.id) void act.moveTask(dragID, i); setDragID(null); }} />
        ))}
      </ul>
      {showLink && (
        <input className={`task-input small ${linkOK ? '' : 'invalid'}`} placeholder="https://link (optional)" value={link}
          onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
      )}
      <div className="task-add">
        <input className="task-input" placeholder="Add another task…" value={draft} maxLength={200}
          onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className={`mini ${showLink ? 'on' : ''}`} title="Attach a link" onClick={() => setShowLink((v) => !v)}><I.IconLink size={12} /></button>
        <button className="round-add" title="Add task" onClick={add}><I.IconPlus size={12} /></button>
      </div>
    </section>
  );
}

function TaskRow({ task, active, dragging, onDragStart, onDragEnd, onDrop }: {
  task: TaskItem; active: boolean; dragging: boolean; onDragStart: () => void; onDragEnd: () => void; onDrop: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(task.title);
  const [over, setOver] = useState(false);
  const domain = domainLabel(task);
  useEffect(() => setText(task.title), [task.title]);

  function commit() {
    setEditing(false);
    if (text.trim() && text.trim() !== task.title) void act.updateTaskTitle(task.id, text);
    else setText(task.title);
  }

  return (
    <li className={`task ${task.isCompleted ? 'done' : ''} ${active ? 'active' : ''} ${dragging ? 'dragging' : ''} ${over ? 'over' : ''}`}
      draggable={!editing}
      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; onDragStart(); }}
      onDragEnd={onDragEnd}
      onDragEnter={() => setOver(true)}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); onDrop(); }}>
      <button className="check" aria-label={task.isCompleted ? 'Mark not done' : 'Complete task'}
        onClick={(e) => { if (!task.isCompleted) burst(e.currentTarget, '#171a1c'); void (task.isCompleted ? act.reopenTask(task.id) : act.completeTask(task.id)); }}>
        {task.isCompleted && <I.IconCheck size={10} />}
      </button>
      {editing ? (
        <input className="task-edit" autoFocus value={text} onChange={(e) => setText(e.target.value)} onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setText(task.title); setEditing(false); } }} />
      ) : (
        <span className="task-title" onDoubleClick={() => !task.isCompleted && setEditing(true)} title="Double-click to edit">
          {task.title}
          {domain && <button className="task-link" title={task.urlString ?? ''} onClick={() => void act.openTaskLink(task.id)}>{domain}</button>}
        </span>
      )}
      {!task.isCompleted && !editing && (
        <span className="task-tools">
          <button className="mini" title="Focus on this task" onClick={() => void act.startFocus(task.id)}><I.IconPlay size={10} /></button>
          <button className="mini" title="Delete task" onClick={() => void act.deleteTask(task.id)}><I.IconTrash size={11} /></button>
        </span>
      )}
      {task.isCompleted && <button className="mini task-tools" title="Delete task" onClick={() => void act.deleteTask(task.id)}><I.IconTrash size={11} /></button>}
    </li>
  );
}

// ---------------- focus ----------------

function FocusCard({ state }: { state: AppState }) {
  const k = state.timer.state.kind;
  const status = k === 'runningFocus' ? 'Focus' : k === 'pausedManual' ? 'Paused' : k === 'timedBreak'
    ? (state.timer.state.kind === 'timedBreak' && state.timer.state.isLong ? 'Long break' : 'Short break') : k === 'completed' ? 'Session done' : 'Ready';
  const running = k === 'runningFocus' || k === 'timedBreak';
  const activeTask = state.tasks.find((t) => t.id === state.timer.activeTaskID);
  return (
    <section className="card focus">
      <div className="card-head">
        <b>Pomodoro</b>
        <span className="mono">{status}</span>
      </div>
      <FocusRing state={state} />
      {activeTask && k !== 'idle' && <div className="focus-task" title={activeTask.title}>{activeTask.title}</div>}
      <div className="focus-controls">
        <button className="pill-btn primary" onClick={() => void (running ? act.pauseFocus() : k === 'pausedManual' ? act.resumeFocus() : act.startFocus(null))}>
          {running ? <I.IconPause size={11} /> : <I.IconPlay size={11} />} {running ? 'Pause' : 'Start'}
        </button>
        <button className="round" title="Reset timer" disabled={k === 'idle'} onClick={() => void act.resetFocus()}><I.IconReset size={12} /></button>
        <button className="pill-btn ghost mono" title="Start a break" onClick={() => void act.startBreak(false)}>Break</button>
      </div>
    </section>
  );
}

/**
 * The Mac's Reminders card. On Windows it shows Microsoft To Do (the reminders app built into Windows) when an
 * account is connected, and BOO's own reminders otherwise. A time can be typed with the title: "in 20m", "at 5pm".
 */
function RemindersCard({ state }: { state: AppState }) {
  const now = useNow(30_000);
  const [draft, setDraft] = useState('');
  const [lingering, setLingering] = useState<Set<string>>(new Set());
  const ms = state.microsoft;
  const rows = (state.preferences.remindersTodayOnly ? state.reminders.filter((r) => dueTodayOrOverdue(r, now)) : state.reminders)
    .filter((r) => !r.isCompleted || lingering.has(r.id));
  const open = rows.filter((r) => !r.isCompleted).length;
  const hint = draft.trim() ? parseReminder(draft, now).dueAt : null;

  function toggle(id: string, done: boolean, e: React.MouseEvent) {
    if (done) {
      burst(e.currentTarget as HTMLElement, '#171a1c');
      // Just-checked reminders stay a moment, struck through, before they leave (as on the Mac).
      setLingering((l) => new Set(l).add(id));
      setTimeout(() => setLingering((l) => { const n = new Set(l); n.delete(id); return n; }), 3000);
    }
    void act.completeReminder(id, done);
  }
  function add() {
    if (!draft.trim()) return;
    void act.addReminder(draft);
    setDraft('');
  }

  return (
    <section className="card reminders">
      <div className="card-head">
        <b>Reminders</b>
        {ms.connected && <span className="src-tag" title={`Microsoft To Do · ${ms.account ?? ''}`}>To Do</span>}
        <span className="mono ink2">{open}</span>
      </div>
      <ul className="rem-list">
        {rows.length === 0 && <li className="empty small">All clear</li>}
        {rows.map((r) => (
          <li key={r.id} className={`rem ${r.isCompleted ? 'done' : ''} ${r.dueAt != null && r.dueAt < now && !r.isCompleted ? 'late' : ''}`}>
            <button className="check" aria-label={r.isCompleted ? 'Mark not done' : 'Complete reminder'} onClick={(e) => toggle(r.id, !r.isCompleted, e)}>
              {r.isCompleted && <I.IconCheck size={10} />}
            </button>
            <span className="rem-text">
              <span className="rem-title" title={r.title}>{r.title}</span>
              {r.dueAt != null && <span className="rem-due">{dueLabel(r.dueAt, now)}</span>}
            </span>
            {r.source === 'local' && <button className="mini rem-del" title="Delete reminder" onClick={() => void act.deleteReminder(r.id)}><I.IconTrash size={11} /></button>}
          </li>
        ))}
      </ul>
      <div className="rem-add">
        <input className="task-input small" placeholder="New Reminder" value={draft} maxLength={200}
          onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        {hint && <span className="rem-hint mono">{dueLabel(hint, now)}</span>}
      </div>
    </section>
  );
}

/** The clock inside a ring that drains as the session runs. */
function FocusRing({ state }: { state: AppState }) {
  const total = state.timer.secondsRemaining + state.timer.elapsed;
  const p = state.timer.state.kind === 'idle' || total === 0 ? 0 : state.timer.elapsed / total;
  const R = 42, C = 2 * Math.PI * R;
  return (
    <div className="focus-clock">
      <svg className="ring" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={R} className="ring-track" />
        <circle cx="50" cy="50" r={R} className="ring-fill" strokeDasharray={C} strokeDashoffset={C * p} />
      </svg>
      <span className="mono clock-digits">{formatClock(state.timer.secondsRemaining)}</span>
    </div>
  );
}

// ---------------- notepad ----------------

function NotepadCard({ state }: { state: AppState }) {
  const [text, setText] = useState(state.noteToday.content);
  const [dirty, setDirty] = useState(false);
  const timer = useRef<number | null>(null);
  // Adopt remote content (new day, other window) only while not typing.
  useEffect(() => { if (!dirty) setText(state.noteToday.content); }, [state.noteToday.content, state.noteToday.dayKey, dirty]);
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const date = new Date().toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });

  function change(v: string) {
    setText(v);
    setDirty(true);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { void act.setNote(v); setDirty(false); }, 400);
  }

  return (
    <section className="card notepad">
      <div className="card-head"><b>Notepad</b><span className="mono ink2">{date}</span></div>
      <textarea className="note" placeholder="Write a note…" value={text} spellCheck onChange={(e) => change(e.target.value)} />
      <div className="mono ink3 small">{words} word{words === 1 ? '' : 's'}</div>
    </section>
  );
}

// ---------------- calendar ----------------

function CalendarCard({ state }: { state: AppState }) {
  const now = useNow(30_000);
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); });
  const [selected, setSelected] = useState(() => startOfDay(Date.now()));
  const m = new Date(month);
  const first = new Date(m.getFullYear(), m.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7; // weeks start on Monday
  const daysIn = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => new Date(m.getFullYear(), m.getMonth(), i + 1).getTime())];
  const hasEvents = useMemo(() => new Set(state.events.map((e) => startOfDay(e.startAt))), [state.events]);
  const configured = state.calendarFeeds.some((f) => f.configured);

  const dayEvents = state.events.filter((e) => isSameDay(e.startAt, selected) || (e.isAllDay && e.startAt <= selected && e.endAt > selected));
  const upcoming = isSameDay(selected, now) ? dayEvents.filter((e) => e.endAt > now) : dayEvents;
  const agenda = upcoming.length ? upcoming : isSameDay(selected, now) ? state.events.filter((e) => e.startAt > now).slice(0, 1) : [];
  const agendaDay = agenda[0] && !isSameDay(agenda[0].startAt, selected) ? agenda[0].startAt : selected;

  const shift = (d: number) => setMonth(new Date(m.getFullYear(), m.getMonth() + d, 1).getTime());

  return (
    <section className="card calendar">
      <div className="card-head">
        <b>{m.toLocaleDateString([], { month: 'long', year: 'numeric' })}</b>
        <span className="spacer" />
        <button className="nav" aria-label="Previous month" onClick={() => shift(-1)}><I.IconChevronLeft size={11} /></button>
        <button className="today-btn" onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1).getTime()); setSelected(startOfDay(Date.now())); }}>Today</button>
        <button className="nav" aria-label="Next month" onClick={() => shift(1)}><I.IconChevronRight size={11} /></button>
      </div>
      <div className="cal-grid">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="cal-wd">{d}</span>)}
        {cells.map((d, i) => d === null ? <span key={i} /> : (
          <button key={i} className={`cal-day ${isSameDay(d, now) ? 'is-today' : ''} ${isSameDay(d, selected) ? 'is-selected' : ''}`} onClick={() => setSelected(d)}>
            {new Date(d).getDate()}
            {hasEvents.has(d) && <i className="cal-dot" />}
          </button>
        ))}
      </div>
      <div className="cal-divider" />
      <div className="agenda">
        <div className="agenda-day">{new Date(agendaDay).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })}</div>
        {!configured && <button className="link-btn" onClick={() => void act.openSettings('calendar')}>Connect a calendar</button>}
        {configured && agenda.length === 0 && <div className="ink2 small">No events</div>}
        {agenda.slice(0, 3).map((e) => <AgendaRow key={e.dedupeKey} e={e} state={state} now={now} />)}
      </div>
    </section>
  );
}

function AgendaRow({ e, state, now }: { e: CalendarEvent; state: AppState; now: number }) {
  const time = e.isAllDay ? 'All day' : new Date(e.startAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const onCall = state.meeting.kind === 'onCall' && state.meeting.event.dedupeKey === e.dedupeKey;
  const live = !e.isAllDay && e.startAt <= now + state.preferences.meetingLeadMinutes * 60_000 && e.endAt > now;
  const title = state.preferences.showEventTitles ? e.title : 'Busy';
  return (
    <div className={`agenda-row ${live ? 'live' : ''}`}>
      <span className="mono small">{time}</span>
      <span className="agenda-title" title={title}>{title}</span>
      {onCall ? (
        <button className="join end" onClick={() => void act.endMeeting()}>End</button>
      ) : e.meetingURL ? (
        <button className="join" title={joinLabel(e.meetingURL)} onClick={() => void act.joinMeeting(e.dedupeKey)}>Join</button>
      ) : live ? (
        <button className="join ghost" onClick={() => void act.markInMeeting(e.dedupeKey)}>In it</button>
      ) : null}
    </div>
  );
}

// ---------------- usage ----------------

function UsageStrip({ state }: { state: AppState }) {
  const now = useNow(30_000);
  if (!state.usage.length) return null;
  return (
    <footer className="usage-strip">
      {state.usage.map((s) => (
        <div key={s.provider} className="usage-item" title={s.statusMessage ?? ''}>
          <span className="usage-name">{PROVIDER_NAMES[s.provider]}</span>
          {s.windows.length ? s.windows.map((w) => (
            <span key={w.name} className="usage-win" title={`${w.name}${resetLabel(w, now) ? ' · ' + resetLabel(w, now) : ''}`}>
              <span className="usage-bar"><i style={{ width: `${Math.min(100, w.usedPercent ?? 0)}%`, background: barColor(w.usedPercent) }} /></span>
              <span className="mono small">{w.usedPercent == null ? '–' : `${Math.round(w.usedPercent)}%`}</span>
            </span>
          )) : s.provider === 'cursor' ? (
            <button className="link-btn small" onClick={() => void act.openURL('https://cursor.com/dashboard?tab=usage')}>Open dashboard</button>
          ) : (
            <span className="dim small">{s.freshness === 'setupRequired' ? 'Sign in' : 'No data yet'}</span>
          )}
        </div>
      ))}
    </footer>
  );
}

function barColor(p: number | null): string {
  if (p == null) return 'var(--secondary)';
  return p >= 90 ? '#e0605a' : p >= 70 ? 'var(--warning)' : 'var(--success)';
}

// ---------------- insights ----------------

function Insights({ state }: { state: AppState }) {
  const [mode, setMode] = useState<'tasks' | 'focus'>('tasks');
  const i = computeInsights(state.tasks, state.sessions, Date.now());
  const values = mode === 'tasks' ? i.completed : i.focusMinutes;
  const planned = mode === 'tasks' ? i.planned.map((p, k) => Math.max(p, i.completed[k])) : i.focusMinutes;
  const top = Math.max(1, ...planned);
  const dur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);
  const fmt = (d: number) => new Date(d).toLocaleDateString([], { day: 'numeric', month: 'short' });
  return (
    <div className="insights">
      <div className="card ins-summary">
        <b className="ins-head">{i.headline}</b>
        <span className="small strong">Last 7 days</span>
        <span className="ins-big">{i.completedWeek}</span>
        <span className="small strong">Tasks completed</span>
        <progress value={i.completedWeek} max={Math.max(i.plannedWeek, 1)} />
        <span className="ink2 tiny">of {i.plannedWeek} planned</span>
        <hr />
        <Stat icon={<I.IconClock size={11} />} label="Focus time" value={dur(i.focusWeekMinutes)} />
        <Stat icon={<I.IconCalendar size={11} />} label="Active days" value={`${i.activeDays} of 7`} />
        <Stat icon={<I.IconFlame size={11} />} label="Streak" value={i.streak === 1 ? '1 day' : `${i.streak} days`} />
        <Stat icon={<I.IconSun size={11} />} label="Best hours" value={i.bestHour == null ? '–' : `${hourLabel(i.bestHour)} – ${hourLabel((i.bestHour + 1) % 24)}`} />
      </div>
      <div className="card ins-chart">
        <div className="card-head">
          <div className="segmented">
            <button className={mode === 'tasks' ? 'on' : ''} onClick={() => setMode('tasks')}>Tasks</button>
            <button className={mode === 'focus' ? 'on' : ''} onClick={() => setMode('focus')}>Focus</button>
          </div>
          <span className="spacer" />
          <span className="small strong">{fmt(i.days[0])} – {fmt(i.days[6])}</span>
        </div>
        <div className="bars">
          {i.days.map((d, k) => (
            <div key={d} className="bar-col">
              <div className="bar-track">
                <i className="bar-planned" style={{ height: `${(planned[k] / top) * 100}%` }} />
                <i className="bar-done" style={{ height: `${(values[k] / top) * 100}%` }} />
              </div>
              <b className="tiny">{mode === 'tasks' ? values[k] : dur(values[k])}</b>
              <span className="small">{new Date(d).toLocaleDateString([], { weekday: 'short' })}</span>
              <span className="tiny ink3">{new Date(d).getDate()}</span>
            </div>
          ))}
        </div>
        <div className="legend">
          <span><i style={{ background: 'var(--ink)' }} />Completed</span>
          {mode === 'tasks' && <span><i style={{ background: 'rgba(23,26,28,0.22)' }} />Planned</span>}
        </div>
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return <div className="stat">{icon}<span>{label}</span><span className="spacer" /><b>{value}</b></div>;
}

// ---------------- keep awake ----------------

function KeepAwakeCard({ state }: { state: AppState }) {
  const k = state.keepAwake;
  const now = useNow(5_000);
  const left = k.endsAt ? Math.max(0, k.endsAt - now) : 0;
  const leftLabel = `${Math.floor(left / 3600_000)}h ${Math.floor((left % 3600_000) / 60_000)}m left`;
  return (
    <div className="card keep-awake">
      <div className="card-head"><b>Keep Awake</b><span className="mono">{k.isActive ? 'ON' : 'OFF'}</span></div>
      <div className="ka-body">
        <MugFigure hours={k.selectedHours} onPick={(h) => void act.setKeepAwakeHours(h)} />
        <div className="ka-main">
          <div className="ka-status">{k.statusText}{k.isActive ? ` · ${leftLabel}` : ''}</div>
          <label className="ka-slider">
            <span>Duration</span>
            <input type="range" min={0.25} max={12} step={0.25} value={k.selectedHours} disabled={k.isActive}
              onChange={(e) => void act.setKeepAwakeHours(Number(e.target.value))} />
            <span className="mono">{k.selectedHours < 1 ? `${Math.round(k.selectedHours * 60)} min` : `${k.selectedHours} h`}</span>
          </label>
          <div className="ka-row">
            <button className="pill-btn primary dark" onClick={() => void (k.isActive ? act.stopKeepAwake() : act.startKeepAwake(k.selectedHours))}>
              {k.isActive ? 'Stop' : 'Start'}
            </button>
            <label className="check-label">
              <input type="checkbox" checked={state.preferences.keepScreenOn} onChange={(e) => void act.setPreference('keepScreenOn', e.target.checked)} />
              Keep the screen on
            </label>
            <label className="check-label">
              <input type="checkbox" checked={state.preferences.keepAwakeDuringFocus} onChange={(e) => void act.setPreference('keepAwakeDuringFocus', e.target.checked)} />
              Only during focus sessions
            </label>
          </div>
          {k.hasLid ? (
            <label className="check-label">
              <input type="checkbox" checked={state.preferences.attemptLidClosedAwake} onChange={(e) => void act.setPreference('attemptLidClosedAwake', e.target.checked)} />
              Stay awake with the lid closed {k.lidHeld && <b className="tiny">· holding</b>}
            </label>
          ) : null}
          <div className="tiny ink2">Point at the mug to fill it, click to set the time.</div>
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
