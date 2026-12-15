// A wait that always ends (2026-12-15, a tester on weak 4G). On Android a call on a connection that died does not fail:
// React Native gives its network code no time limit, so the call hangs for minutes. Every wait the learner looks at
// goes through here: the work's answer, or an error after `ms`. An answer that comes later is dropped.
export function inTime<T>(work: () => T | Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('timeout')), ms)));
  return Promise.race([Promise.resolve().then(work), late]).finally(() => clearTimeout(timer));
}

// The cards themselves: there is nothing else to show, so weak 4G gets time.
export const CARDS_WAIT_MS = 15_000;
// The word tapped on the widget: after it, the usual start opens (the stack kept on the phone, when there is one).
export const TAPPED_WAIT_MS = 8_000;
// A question whose answer only adds something (Kai's message, the widget card, the last saves before the end cards).
export const EXTRA_WAIT_MS = 3_000;
// The whole wait on the waiting card past the last item.
export const ROUND_WAIT_MS = 20_000;
