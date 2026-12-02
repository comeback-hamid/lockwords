// One line for a background job that failed (code review 2026-12-02, J3): what failed, the id it was for, and the
// error's message cut short. Never a prompt, a profile field, a token or an email: callers pass only an id.
// Tests are quiet unless LOG_JOB_FAILURES=1.
const MAX = 300;
export function logFailure(what: string, id: string, error: unknown): void {
  if (process.env.NODE_ENV === 'test' && process.env.LOG_JOB_FAILURES !== '1') return;
  const message = error instanceof Error ? error.message : String(error);
  console.error(`job failed: ${what}`, id, message.slice(0, MAX));
}
