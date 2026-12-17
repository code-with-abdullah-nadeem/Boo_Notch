import { shell } from 'electron';
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Preferences, ProviderConnectState, UsageProviderID, UsageSnapshot } from '../shared/types';
import { claudeSnapshot, claudeTokenFromCredentials, codexSnapshotFromTail, cursorSnapshot, emptySnapshot } from '../core/usage';

/**
 * AI usage meters (port of UsageAggregator and its providers), adapted to where the CLIs keep data on Windows:
 *  - Claude Code keeps its OAuth sign-in in %USERPROFILE%\.claude\.credentials.json (the Mac build reads the Keychain).
 *  - Codex writes rate-limit snapshots to %USERPROFILE%\.codex\sessions\YYYY\MM\DD\rollout-*.jsonl.
 *  - Cursor does not share personal usage; the meter links to the dashboard.
 * BOO never refreshes or rewrites a provider's token and never logs it.
 */
export class UsageService {
  snapshots: Partial<Record<UsageProviderID, UsageSnapshot>> = {};
  states: Record<UsageProviderID, ProviderConnectState> = { claude: 'unknown', codex: 'unknown', cursor: 'unknown' };
  private timer: NodeJS.Timeout | null = null;

  constructor(private prefs: () => Preferences, private onChange: () => void) {}

  start() {
    this.timer = setInterval(() => void this.refreshAll(), 120_000);
    void this.refreshAll();
  }

  stop() { if (this.timer) clearInterval(this.timer); }

  isEnabled(id: UsageProviderID): boolean {
    const p = this.prefs();
    return id === 'claude' ? p.showClaudeMeter : id === 'codex' ? p.showCodexMeter : p.showCursorMeter;
  }

  visible(): UsageSnapshot[] {
    return (['claude', 'cursor', 'codex'] as UsageProviderID[]).filter((id) => this.isEnabled(id)).map((id) => this.snapshots[id]!).filter(Boolean);
  }

  async refreshAll() {
    for (const id of ['claude', 'codex', 'cursor'] as UsageProviderID[]) {
      this.states[id] = await this.detect(id);
      // A provider the user hasn't connected is never queried.
      if (!this.isEnabled(id)) { delete this.snapshots[id]; continue; }
      let snap: UsageSnapshot | null = null;
      try { snap = await this.read(id); } catch { snap = null; }
      if (!snap) continue; // offline: keep the last good reading
      const old = this.snapshots[id];
      // A transient miss must not blank a meter that was fine moments ago (30 minutes grace).
      if (!snap.windows.length && snap.freshness !== 'setupRequired' && old?.windows.length && Date.now() - old.refreshedAt < 1_800_000) continue;
      this.snapshots[id] = snap;
    }
    this.onChange();
  }

  private async detect(id: UsageProviderID): Promise<ProviderConnectState> {
    if (id === 'claude') {
      if (fs.existsSync(claudeCredentialsPath())) return 'connected';
      return (await which('claude')) ? 'signedOut' : 'notInstalled';
    }
    if (id === 'codex') {
      if (fs.existsSync(path.join(codexHome(), 'auth.json')) || fs.existsSync(path.join(codexHome(), 'sessions'))) return 'connected';
      return (await which('codex')) ? 'signedOut' : 'notInstalled';
    }
    return (await which('cursor-agent')) || (await which('cursor')) ? 'connected' : 'notInstalled';
  }

  private async read(id: UsageProviderID): Promise<UsageSnapshot | null> {
    const now = Date.now();
    if (id === 'cursor') return cursorSnapshot(now);
    if (id === 'codex') return readCodex(now);
    return readClaude(now);
  }

  /** Opens a terminal running the provider's own sign-in; BOO never sees a password. */
  signIn(id: UsageProviderID) {
    if (id === 'cursor') { void shell.openExternal('https://cursor.com/dashboard?tab=usage'); return; }
    const cmd = id === 'claude' ? 'claude auth login' : 'codex login';
    spawn('cmd.exe', ['/c', 'start', '"BOO sign-in"', 'cmd.exe', '/k', cmd], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref();
  }
}

export function claudeCredentialsPath(): string {
  const dir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  return path.join(dir, '.credentials.json');
}

function codexHome(): string {
  return process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
}

async function readClaude(now: number): Promise<UsageSnapshot | null> {
  let token: string | null = null;
  try { token = claudeTokenFromCredentials(fs.readFileSync(claudeCredentialsPath(), 'utf8'), now); } catch { token = null; }
  if (!token) return emptySnapshot('claude', 'setupRequired', 'Sign in to Claude Code (claude auth login), then use it once so it refreshes its sign-in.', now);
  let resp: Response;
  try {
    resp = await fetch('https://api.anthropic.com/api/oauth/usage', {
      headers: { Authorization: `Bearer ${token}`, 'anthropic-beta': 'oauth-2025-04-20' },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return null; // offline: keep the last good snapshot
  }
  if (resp.status === 401 || resp.status === 403) return emptySnapshot('claude', 'setupRequired', 'Claude Code’s sign-in has expired. Run Claude Code once to refresh it.', now);
  if (!resp.ok) return emptySnapshot('claude', 'unavailable', `Claude usage is unavailable right now (HTTP ${resp.status}).`, now);
  try {
    return claudeSnapshot(await resp.json(), now, now);
  } catch {
    return emptySnapshot('claude', 'unavailable', 'Claude returned an unexpected response.', now);
  }
}

function readCodex(now: number): UsageSnapshot {
  const dir = path.join(codexHome(), 'sessions');
  if (!fs.existsSync(dir)) return emptySnapshot('codex', 'unavailable', 'No Codex sessions yet. Use Codex once and the meter fills in.', now);
  for (const file of newestRollouts(dir, 8)) {
    try {
      const stat = fs.statSync(file);
      const snap = codexSnapshotFromTail(tail(file, 2_000_000), stat.mtimeMs, now);
      if (snap) return snap;
    } catch { /* unreadable file, try the next */ }
  }
  return emptySnapshot('codex', 'unavailable', 'No Codex limits reported yet.', now);
}

/** Date-ordered layout YYYY/MM/DD/rollout-*.jsonl, so name order is time order. */
function newestRollouts(root: string, limit: number): string[] {
  const kids = (d: string) => {
    try { return fs.readdirSync(d).sort().reverse().map((n) => path.join(d, n)); } catch { return []; }
  };
  const out: string[] = [];
  for (const y of kids(root)) for (const m of kids(y)) for (const d of kids(m)) {
    for (const f of kids(d)) {
      if (f.endsWith('.jsonl')) { out.push(f); if (out.length >= limit) return out; }
    }
  }
  return out;
}

function tail(file: string, bytes: number): string {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    const start = Math.max(0, size - bytes);
    const buf = Buffer.alloc(size - start);
    fs.readSync(fd, buf, 0, buf.length, start);
    return buf.toString('utf8');
  } finally {
    fs.closeSync(fd);
  }
}

function which(cmd: string): Promise<boolean> {
  return new Promise((resolve) => {
    execFile('where.exe', [cmd], { windowsHide: true, timeout: 5000 }, (err) => resolve(!err));
  });
}
