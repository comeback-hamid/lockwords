// free-limits (Hamid, 2026-12-14; docs/product.md 9, openspec/changes/free-limits): who is limited, and the day's
// practice sessions. Free = 4 practice minutes a day, counted by the sessions the learner starts (the day's first
// session plus each "Practice for N more minutes"), never by the clock (it runs on every screen). Trial and Pro get
// everything. The widget stays free for now (FREE_WIDGET_LIMIT, off). Pure: everything is passed in.

export type Plan = 'free' | 'trial' | 'pro';
export type TestPlan = 'free' | 'pro';
export type LimitsMode = 'off' | 'test' | 'on';
export type AccessSettings = { mode: LimitsMode; freeMinutes: number; platforms: string[]; widgetLimit: boolean };
// One learner's row. testPlan: set by a script for TestFlight. proUntil and trial: from RevenueCat (the paywall change).
export type AccessRow = { testPlan: TestPlan | null; proUntil: Date | null; trial: boolean; hadTrial: boolean; updatedAt?: Date };
export type Access = { plan: Plan; limited: boolean; limits: { practiceMinutesPerDay: number | null; widget: boolean }; trialAvailable: boolean };

export const FREE_MINUTES = 4;

// The server settings (env). Anything unknown means the safe default: nobody limited.
export function accessSettings(env: { FREE_LIMITS?: string; FREE_PRACTICE_MINUTES?: string; FREE_LIMITS_PLATFORMS?: string; FREE_WIDGET_LIMIT?: string }): AccessSettings {
  const mode = env.FREE_LIMITS?.trim().toLowerCase();
  const minutes = Number(env.FREE_PRACTICE_MINUTES);
  const platforms = (env.FREE_LIMITS_PLATFORMS ?? 'ios')
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  return {
    mode: mode === 'test' || mode === 'on' ? mode : 'off',
    freeMinutes: Number.isInteger(minutes) && minutes > 0 ? minutes : FREE_MINUTES,
    platforms,
    widgetLimit: env.FREE_WIDGET_LIMIT?.trim().toLowerCase() === 'on',
  };
}

// The test flag wins (so a tester can see either version), then the store's entitlement, else free.
export function planOf(row: AccessRow | null, now: Date): Plan {
  if (row?.testPlan) return row.testPlan;
  if (row?.proUntil && row.proUntil > now) return row.trial ? 'trial' : 'pro';
  return 'free';
}

// platform: what the app says it is (`ios`, `android`, `web`). Old apps say nothing and are never limited.
export function accessOf(p: { settings: AccessSettings; row: AccessRow | null; platform: string | undefined; now: Date }): Access {
  const plan = planOf(p.row, p.now);
  const onPlatform = !!p.platform && p.settings.platforms.includes(p.platform.toLowerCase());
  const switchedOn = p.settings.mode === 'on' || (p.settings.mode === 'test' && p.row?.testPlan === 'free');
  const limited = plan === 'free' && onPlatform && switchedOn;
  return {
    plan,
    limited,
    limits: { practiceMinutesPerDay: limited ? p.settings.freeMinutes : null, widget: !(limited && p.settings.widgetLimit) },
    trialAvailable: !(p.row?.hadTrial || p.row?.trial),
  };
}

// A session start. The day's first session is always allowed (it is the learner's daily minimum, 2 to 4 minutes).
// Another session of a limited learner only when it fits in the free minutes. A refused one adds nothing.
// left: free minutes left after this answer; null = no limit.
export function sessionCheck(p: { limited: boolean; freeMinutes: number; used: number; minutes: number; first: boolean }): { allowed: boolean; used: number; left: number | null } {
  const allowed = !p.limited || p.first || p.used + p.minutes <= p.freeMinutes;
  const used = allowed ? p.used + p.minutes : p.used;
  return { allowed, used, left: p.limited ? Math.max(0, p.freeMinutes - used) : null };
}
