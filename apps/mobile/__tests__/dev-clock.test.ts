import { appNow, resetDevClock, syncDevClock } from '@/review/dev-clock';
import { readKept, resetKeeper, setShelf, startKeeping, type Shelf } from '@/review/round-keeper';
import { setOpenInTab, setRound } from '@/review/round-store';
import type { RoundItem } from '@/review/types';

// review-next-day.yaml moves the local server's review clock (POST /dev/clock). The open round is kept for the phone's
// review day, so a dev build on the local stack moves the phone's day by as many days (GET /dev/clock). Never in a
// release build or against the cloud.
const DAY_MS = 86_400_000;
const answer = (body: unknown, ok = true) => jest.fn(async () => ({ ok, json: async () => body }) as unknown as Response);

afterEach(() => resetDevClock());

test('the local server says the clock moved 3 days: the app’s now is 3 days later', async () => {
  const get = answer({ days: 3, now: 'x' });
  await syncDevClock({ on: true, apiUrl: 'http://localhost:8813', fetch: get });
  expect(get).toHaveBeenCalledWith('http://localhost:8813/dev/clock');
  expect(Math.round((appNow().getTime() - Date.now()) / DAY_MS)).toBe(3);
});

test('back to 0, a failed call or a wrong answer: the phone’s own time', async () => {
  await syncDevClock({ on: true, apiUrl: 'http://x', fetch: answer({ days: 2 }) });
  await syncDevClock({ on: true, apiUrl: 'http://x', fetch: answer({ days: 0 }) });
  expect(Math.abs(appNow().getTime() - Date.now())).toBeLessThan(1000);
  await syncDevClock({ on: true, apiUrl: 'http://x', fetch: answer({ days: 2 }) });
  await syncDevClock({ on: true, apiUrl: 'http://x', fetch: jest.fn(async () => Promise.reject(new Error('offline'))) });
  expect(Math.abs(appNow().getTime() - Date.now())).toBeLessThan(1000);
  await syncDevClock({ on: true, apiUrl: 'http://x', fetch: answer({ error: 'no' }, false) });
  expect(Math.abs(appNow().getTime() - Date.now())).toBeLessThan(1000);
});

test('a release build, the cloud or Jest never asks', async () => {
  const get = answer({ days: 5 });
  await syncDevClock({ on: false, apiUrl: 'http://x', fetch: get });
  await syncDevClock(); // Jest: off by default, also with a local stack in .env.local
  expect(get).not.toHaveBeenCalled();
  expect(Math.abs(appNow().getTime() - Date.now())).toBeLessThan(1000);
});

test('the kept round of the phone’s day is forgotten once the dev clock moved a day', async () => {
  const memory: Shelf = (() => {
    let text: string | null = null;
    return { read: async () => text, write: async (t) => void (text = t), remove: async () => void (text = null) };
  })();
  resetKeeper();
  setShelf(memory);
  startKeeping();
  const item = { kind: 'card', card: { id: 'c1', word: 'w', meaning: 'm', stage: 1 } } as unknown as RoundItem;
  setRound([item, { ...item, card: { ...(item as { card: object }).card, id: 'c2' } } as RoundItem]);
  setOpenInTab(true);
  expect(await readKept()).not.toBeNull();
  await syncDevClock({ on: true, apiUrl: 'http://x', fetch: answer({ days: 1 }) });
  expect(await readKept()).toBeNull();
  setOpenInTab(false);
});
