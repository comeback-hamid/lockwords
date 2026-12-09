import { expect, test } from 'vitest';
import type { PgBoss } from 'pg-boss';

import { claudePlanTailor } from '../../src/llm/tailor-plan.js';
import { createQueuedPlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import type { Learner } from '../../src/plan/learner.js';

// The overnight check (2026-12-08): the 5th of 5 plans made at once waited 75 s in the queue before its first step
// (4 workers), and one failed word call made the whole skeleton start again (outline and 20 calls).
const learner: Learner = { learningLanguage: 'ar', nativeLanguage: 'fa', level: 'beginner', knownWords: 150, cefr: 'A1', goal: 'travel', goalOther: null, exam: null, wordsPerDay: 10, name: 'Ali', occupation: null, targetDate: null, targetNote: null, firstWords: 'greetings' };
const answer = (json: unknown) => new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(json) }], stop_reason: 'end_turn' }));
const words = (n: number) => ({ decks: Array.from({ length: n }, (_, d) => ({ items: [{ text: `w${d}`, kind: 'word', band: 'easy' }], spares: [] })) });

test('a word call that fails is tried again alone: the outline and the other calls are not made again', async () => {
  const asked: string[] = [];
  let failed = false;
  const fetchFn = (async (_url: string, init: RequestInit) => {
    const prompt = JSON.parse(String(init.body)).messages[0].content as string;
    if (!prompt.includes('Write the words')) {
      asked.push('outline');
      return answer({ decks: Array.from({ length: 6 }, (_, i) => ({ title: `Deck ${i + 1}`, situation: 's' })) });
    }
    asked.push('words');
    if (prompt.includes('- Deck 3') && !failed) {
      failed = true;
      return answer({ decks: [] }); // the wrong number of decks
    }
    return answer(words(2));
  }) as unknown as typeof fetch;
  const out = (await claudePlanTailor('k', fetchFn).skeleton({ learner, from: 'a1', to: 'a2' })) as { decks: unknown[] };
  expect(out.decks).toHaveLength(6);
  expect(asked.filter((a) => a === 'outline')).toHaveLength(1);
  expect(asked.filter((a) => a === 'words')).toHaveLength(4); // 3 groups of 2, one of them twice
});

test('plans are made by at least 10 workers at once, so a learner does not wait in the queue', async () => {
  const workers: Record<string, number> = {};
  const boss = {
    createQueue: async () => {},
    work: async (name: string) => void (workers[name] = (workers[name] ?? 0) + 1),
    send: async () => {},
  } as unknown as PgBoss;
  await createQueuedPlanJobs(boss, {} as PlanDeps);
  expect(workers['make-plan']).toBeGreaterThanOrEqual(10);
});
