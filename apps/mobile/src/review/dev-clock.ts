import { backend } from '@/config/backend';

// The review day on the phone, moved like the local server's (dev builds on the local stack only).
// review-next-day.yaml moves the local server's review clock forward (POST /dev/clock). The open round is kept for the
// phone's review day (round-keeper.ts), so without this the phone never sees the next day. A dev build that talks to
// the local stack asks the server how many days it moved (GET /dev/clock) and moves its own "now" as far. A release
// build, the cloud or Jest never asks: `appNow()` is then the phone's own time.
const DAY_MS = 86_400_000;
let days = 0;

export const appNow = () => new Date(Date.now() + days * DAY_MS);

type Options = { on?: boolean; apiUrl?: string; fetch?: (url: string) => Promise<Response> };
export async function syncDevClock({ on = __DEV__ && backend.name === 'custom' && process.env.NODE_ENV !== 'test', apiUrl = backend.apiUrl, fetch: get = (url) => fetch(url) }: Options = {}) {
  if (!on) return;
  try {
    const res = await get(`${apiUrl}/dev/clock`);
    const body: unknown = res.ok ? await res.json() : null;
    const moved = body && typeof body === 'object' ? (body as { days?: unknown }).days : undefined;
    days = typeof moved === 'number' && Number.isInteger(moved) && moved >= 0 ? moved : 0;
  } catch {
    days = 0;
  }
}

// Tests only.
export function resetDevClock() {
  days = 0;
}
