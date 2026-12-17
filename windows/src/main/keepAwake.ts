import { powerSaveBlocker } from 'electron';
import type { KeepAwakeView, Preferences } from '../shared/types';

/**
 * Keep Awake (port of KeepAwakeManager). Uses Electron's powerSaveBlocker, which maps to
 * SetThreadExecutionState on Windows: "prevent-display-sleep" keeps the screen on,
 * "prevent-app-suspension" only keeps the PC from idling to sleep.
 * Closing the lid still follows the Windows power plan ("When I close the lid"); BOO does not change it.
 */
export class KeepAwake {
  isActive = false;
  endsAt: number | null = null;
  selectedHours = 4;
  statusText = 'Your PC sleeps as usual';
  private blockerID: number | null = null;
  private timer: NodeJS.Timeout | null = null;

  constructor(private prefs: () => Preferences, private onChange: () => void) {}

  start(hours = this.selectedHours) {
    this.release(false);
    const type = this.prefs().keepScreenOn ? 'prevent-display-sleep' : 'prevent-app-suspension';
    this.blockerID = powerSaveBlocker.start(type);
    this.isActive = powerSaveBlocker.isStarted(this.blockerID);
    this.endsAt = Date.now() + hours * 3600_000;
    const until = new Date(this.endsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    this.statusText = this.isActive ? `Keep Awake on until ${until}` : 'Windows did not accept the request';
    this.timer = setInterval(() => {
      if (this.endsAt && Date.now() >= this.endsAt) this.stop();
    }, 5000);
    this.onChange();
  }

  /** Re-applies the blocker type when "Keep the screen on" changes mid-session. */
  refresh() {
    if (!this.isActive || !this.endsAt) return;
    this.start(Math.max(0.01, (this.endsAt - Date.now()) / 3600_000));
  }

  stop() {
    this.release(true);
  }

  private release(notify: boolean) {
    if (this.blockerID !== null && powerSaveBlocker.isStarted(this.blockerID)) powerSaveBlocker.stop(this.blockerID);
    this.blockerID = null;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.isActive = false;
    this.endsAt = null;
    this.statusText = 'Your PC sleeps as usual';
    if (notify) this.onChange();
  }

  /** "Keep awake during focus": covers the session plus a few minutes. */
  handleFocusStarted() {
    const p = this.prefs();
    if (p.keepAwakeDuringFocus && !this.isActive) this.start(p.focusMinutes / 60 + 0.1);
  }

  view(): KeepAwakeView {
    return { isActive: this.isActive, endsAt: this.endsAt, selectedHours: this.selectedHours, statusText: this.statusText };
  }
}
