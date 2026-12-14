import type { PgBoss } from 'pg-boss';

// Kai chat step 1, part A (design D8): the day's message is made in a background job, at most one per learner and
// review day, so nobody waits for two model calls in a web request. `GET /v1/kai/dot` and `POST /v1/kai/opener` start
// it (src/kai/tab.ts). The job's body is `makeToday` there; a message that exists is never made again, so a job that
// runs twice saves nothing new.

export type NoteJob = { userId: string; day: string; zone?: string };
// done: only the inline runner gives it (the caller can wait for the job itself).
export type NoteJobs = { start(job: NoteJob, runInline: () => Promise<void>): Promise<{ done?: Promise<void> }> };

const keyOf = (job: NoteJob) => `${job.userId}:${job.day}`;

// Runs the job in this process: tests, and a server with no queue. One run per learner and day at a time.
export function inlineNoteJobs(onError: (job: NoteJob, error: unknown) => void = () => {}): NoteJobs & { idle(): Promise<void> } {
  const running = new Map<string, Promise<void>>();
  return {
    async start(job, runInline) {
      const key = keyOf(job);
      let done = running.get(key);
      if (!done) {
        done = runInline()
          .catch((error) => onError(job, error))
          .finally(() => running.delete(key));
        running.set(key, done);
      }
      return { done };
    },
    // Every job that was started has ended (tests).
    idle: async () => {
      while (running.size) await Promise.all([...running.values()]);
    },
  };
}

const QUEUE = 'kai-note';
export const NOTE_JOB_SECONDS = 60; // pg-boss gives the job up after this; the job itself stops at 40 s (NOTE_JOB_MS)

// The real queue (pg-boss, in our Postgres). `work` starts the worker, once the Kai tab service exists.
export async function createQueuedNoteJobs(boss: PgBoss): Promise<NoteJobs & { work(run: (job: NoteJob) => Promise<void>): Promise<void> }> {
  await boss.createQueue(QUEUE);
  return {
    async start(job) {
      // One job per learner and day: a second send in these seconds adds nothing (pg-boss `singletonKey`).
      await boss.send(QUEUE, job, { singletonKey: keyOf(job), singletonSeconds: NOTE_JOB_SECONDS, retryLimit: 0, expireInSeconds: NOTE_JOB_SECONDS });
      return {};
    },
    async work(run) {
      await boss.work<NoteJob>(QUEUE, { pollingIntervalSeconds: 0.5, batchSize: 1 }, async ([job]) => {
        if (job) await run(job.data);
      });
    },
  };
}
