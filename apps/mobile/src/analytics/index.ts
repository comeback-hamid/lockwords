import { clean, type Props } from './clean';
import type { EventName, Person, PropsOf } from './events';

// The one place the app sends analytics from (openspec b18-posthog; the list of events: docs/events.md).
// `track(event, props)`, `identify(userId)`, `setPerson(props)`, `reset()`. Nothing here waits and nothing here throws:
// a call hands the event to the client, which keeps a queue on the phone and sends in the background.
// With no client every call does nothing. That is Jest, a dev build, and a build that talks to a local server
// (`analyticsOn`). `startAnalytics()` (./start.ts) gives the real client; a test gives a fake one with `setClient`.
export type { EventName, Events, Person, Track } from './events';
export { clean, withoutIds } from './clean';

export type Client = {
  capture(event: string, props?: Props): void;
  identify(userId: string, props?: Props): void;
  reset(): void;
};

let client: Client | null = null;
let who: string | null = null; // the learner the client was told about
let person: Props = {}; // what is known about them so far

export function setClient(next: Client | null) {
  client = next;
  who = null;
  person = {};
}

const quiet = (work: () => void) => {
  try {
    work();
  } catch {
    // An event that could not be handed over is lost. The app goes on.
  }
};

export function track<E extends EventName>(event: E, ...props: PropsOf<E>): void {
  if (!client) return;
  quiet(() => client?.capture(event, clean(props[0] as Record<string, unknown> | undefined)));
}

// After sign-in: the Supabase user id (a guest). Sent once per learner, with what is known about them.
export function identify(userId: string): void {
  if (!client || who === userId) return;
  who = userId;
  quiet(() => client?.identify(userId, { ...person }));
}

// Person properties (learned language, level, app version…). Only what changed is sent.
export function setPerson(props: Person): void {
  if (!client) return;
  const fresh: Props = {};
  for (const [key, value] of Object.entries(clean(props))) if (person[key] !== value) fresh[key] = value;
  if (Object.keys(fresh).length === 0) return;
  person = { ...person, ...fresh };
  if (who) quiet(() => client?.capture('$set', { $set: fresh } as unknown as Props));
}

// What belongs to the phone and not to the learner. The next person on the same phone has it too: it is only set once
// per app start, so without this a person made by Delete account had no platform and no version (found in the real
// data, 2026-12-15).
const OF_THE_PHONE: (keyof Person)[] = ['platform', 'app_version', 'app_build', 'app_language', 'update_id', 'update_channel', 'update_embedded', '$internal_or_test_user'];

// Delete account: this phone has a new learner. The next `identify` starts a new person.
export function reset(): void {
  who = null;
  person = Object.fromEntries(Object.entries(person).filter(([key]) => (OF_THE_PHONE as string[]).includes(key)));
  quiet(() => client?.reset());
}

// On in a release build that talks to the cloud. Off in Jest, in a dev build and on a local server (Maestro, the
// browser tests), so tests never fill the numbers. EXPO_PUBLIC_ANALYTICS=on turns it on in a dev build, =off turns it off.
export function analyticsOn(env: { dev: boolean; jest: boolean; cloud: boolean; flag?: string }): boolean {
  if (env.jest || env.flag === 'off') return false;
  if (env.flag === 'on') return true;
  return !env.dev && env.cloud;
}
