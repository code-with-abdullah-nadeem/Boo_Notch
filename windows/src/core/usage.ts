import type { UsageSnapshot, UsageWindow, UsageFreshness } from '../shared/types';

/** Ports of the pure parsers in ClaudeUsageProvider / CodexUsageProvider / UsageSnapshot. */

export function periodName(minutes: number | null | undefined): string {
  if (minutes == null) return 'Usage';
  if (minutes === 300) return '5-hour session';
  if (minutes === 10_080) return 'Weekly';
  if (minutes % 1440 === 0) return `${minutes / 1440}-day`;
  if (minutes % 60 === 0) return `${minutes / 60}-hour`;
  return `${minutes}-minute`;
}

/** "resets in 2h 14m" within a day, otherwise "resets Fri 14:00". Null when the provider gave no reset time. */
export function resetLabel(w: UsageWindow, now: number): string | null {
  if (w.resetsAt == null) return null;
  const s = (w.resetsAt - now) / 1000;
  if (s <= 0) return 'resets now';
  if (s < 86_400) {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return h > 0 ? `resets in ${h}h ${m}m` : `resets in ${m}m`;
  }
  const d = new Date(w.resetsAt);
  const day = d.toLocaleDateString('en-US', { weekday: 'short' });
  return `resets ${day} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function emptySnapshot(provider: UsageSnapshot['provider'], freshness: UsageFreshness, msg: string | null, now: number): UsageSnapshot {
  return { provider, planLabel: null, windows: [], refreshedAt: now, sourceKind: 'unavailable', freshness, statusMessage: msg };
}

/**
 * Claude: reshapes the usage endpoint's `{five_hour: {utilization, resets_at ISO}, seven_day: …}`.
 * A window whose reset time has passed is dropped, never shown as 0%.
 */
export function claudeSnapshot(obj: unknown, capturedAt: number, now: number): UsageSnapshot {
  const root = (obj && typeof obj === 'object' ? obj : {}) as Record<string, unknown>;
  // Accept both the raw endpoint shape and the older `rate_limits` status-line shape.
  const limits = (root['rate_limits'] && typeof root['rate_limits'] === 'object' ? root['rate_limits'] : root) as Record<string, unknown>;
  const windows: UsageWindow[] = [];
  for (const [key, name, minutes] of [['five_hour', '5-hour session', 300], ['seven_day', 'Weekly', 10_080]] as const) {
    const w = limits[key] as Record<string, unknown> | null | undefined;
    if (!w || typeof w !== 'object') continue;
    const used = typeof w['utilization'] === 'number' ? w['utilization'] : typeof w['used_percentage'] === 'number' ? w['used_percentage'] : null;
    if (used == null) continue;
    let reset: number | null = null;
    const r = w['resets_at'];
    if (typeof r === 'number') reset = r * 1000;
    else if (typeof r === 'string') { const t = Date.parse(r); if (!Number.isNaN(t)) reset = t; }
    if (reset != null && reset <= now) continue;
    windows.push({ name, usedPercent: used, remainingPercent: Math.max(0, 100 - used), resetsAt: reset, periodMinutes: minutes });
  }
  if (!windows.length) {
    return {
      provider: 'claude', planLabel: null, windows: [], refreshedAt: capturedAt, sourceKind: 'unavailable', freshness: 'unavailable',
      statusMessage: 'Claude reported no active subscription limits (API-key accounts have none; a window may have just reset).',
    };
  }
  const stale = now - capturedAt > 900_000;
  return {
    provider: 'claude', planLabel: 'Subscription', windows, refreshedAt: capturedAt, sourceKind: 'subscriptionQuota',
    freshness: stale ? 'stale' : 'fresh', statusMessage: stale ? 'Updates while Claude Code is in use.' : null,
  };
}

/** Reads the Claude Code OAuth token from `~/.claude/.credentials.json` contents. Null if missing or expired. */
export function claudeTokenFromCredentials(json: string, now: number): string | null {
  try {
    const oauth = (JSON.parse(json) as Record<string, any>)['claudeAiOauth'];
    const token = oauth?.accessToken;
    if (typeof token !== 'string' || !token) return null;
    const exp = typeof oauth.expiresAt === 'number' ? oauth.expiresAt : null;
    if (exp != null && exp <= now) return null;
    return token;
  } catch {
    return null;
  }
}

/** Codex: newest `token_count` event in a rollout log tail that carries rate limits. */
export function codexSnapshotFromTail(text: string, fileDate: number, now: number): UsageSnapshot | null {
  const lines = text.split('\n').reverse();
  for (const line of lines) {
    if (!line.includes('"rate_limits"') || !line.includes('token_count')) continue;
    let obj: any;
    try { obj = JSON.parse(line); } catch { continue; }
    const limits = obj?.payload?.rate_limits;
    if (!limits || typeof limits !== 'object') continue;
    const captured = typeof obj.timestamp === 'string' && !Number.isNaN(Date.parse(obj.timestamp)) ? Date.parse(obj.timestamp) : fileDate;
    const windows: UsageWindow[] = [];
    for (const key of ['primary', 'secondary']) {
      const w = limits[key];
      if (!w || typeof w.used_percent !== 'number') continue;
      const minutes = typeof w.window_minutes === 'number' ? w.window_minutes : null;
      const resetAt = typeof w.resets_at === 'number' ? w.resets_at * 1000 : null;
      const name = periodName(minutes);
      if (resetAt != null && resetAt <= now) {
        // The window rolled over after the last Codex reply: real usage is unknown, never assume 0%.
        windows.push({ name, usedPercent: null, remainingPercent: null, resetsAt: null, periodMinutes: minutes });
      } else {
        windows.push({ name, usedPercent: w.used_percent, remainingPercent: Math.max(0, 100 - w.used_percent), resetsAt: resetAt, periodMinutes: minutes });
      }
    }
    if (!windows.length) continue;
    const plan = typeof limits.plan_type === 'string' ? limits.plan_type.charAt(0).toUpperCase() + limits.plan_type.slice(1) : null;
    const stale = now - captured > 900_000;
    return { provider: 'codex', planLabel: plan, windows, refreshedAt: captured, sourceKind: 'subscriptionQuota', freshness: stale ? 'stale' : 'fresh', statusMessage: null };
  }
  return null;
}

/** Cursor does not share personal usage with other apps; the meter links to the dashboard instead. */
export function cursorSnapshot(now: number): UsageSnapshot {
  return emptySnapshot('cursor', 'unavailable', 'Cursor doesn’t share usage with other apps. Open your dashboard to see it.', now);
}

export const PROVIDER_NAMES = { codex: 'Codex', claude: 'Claude Code', cursor: 'Cursor' } as const;
