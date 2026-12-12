// One line for a background job that failed (code review 2026-12-02, J3): what failed, the id it was for, and the
// error's message cut short. Never a prompt, a profile field, a token or an email: callers pass only an id.
// Tests are quiet unless LOG_JOB_FAILURES=1.
const MAX = 300;
// Set at start when error reporting is on (src/monitoring.ts). It gets what failed and the error, never the id.
let report: ((what: string, error: unknown) => void) | undefined;
export const reportJobFailures = (to: (what: string, error: unknown) => void) => void (report = to);
export function logFailure(what: string, id: string, error: unknown): void {
  report?.(what, error);
  if (process.env.NODE_ENV === 'test' && process.env.LOG_JOB_FAILURES !== '1') return;
  const message = error instanceof Error ? error.message : String(error);
  console.error(`job failed: ${what}`, id, message.slice(0, MAX));
}

// Build 12, item 92 (Hamid, 2026-12-09): an AI call that fails while a learner waits (the mic, Kai's answer, a
// sentence check) used to fall back with no trace. Each one is logged now: what failed, the learner's id (never text
// they wrote or said) and the error's message cut short. The same quiet rule in tests, the same report as a job.
export function logAiFailure(what: string, id: string, error: unknown): void {
  report?.(what, error);
  if (process.env.NODE_ENV === 'test' && process.env.LOG_JOB_FAILURES !== '1') return;
  const message = error instanceof Error ? error.message : String(error);
  console.error(`ai failed: ${what}`, id, message.slice(0, MAX));
}

// One line with how long the steps of a job took, in seconds (faster-plan, 2026-12-12). Ids, numbers and flags only
// (`draft`: the plan was made from the early draft, faster-plan part 2).
export function logTiming(what: string, id: string, seconds: Record<string, number | boolean>): void {
  if (process.env.NODE_ENV === 'test') return;
  console.log(`timing: ${what}`, id, JSON.stringify(seconds));
}
