// Tells us when an AI call or a request fails, in one log line and in Sentry when `SENTRY_DSN` is set.
// Nothing a learner wrote may leave: an error's message can hold model or learner text (a JSON error quotes it),
// so only a short reason made here is ever written or sent.
import * as Sentry from '@sentry/node';
import type { ErrorHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';

type Tags = Record<string, string>;
type Send = (message: string, tags: Tags) => void;

export function reasonOf(error: unknown): string {
  if (!(error instanceof Error)) return 'unknown';
  if (error.name === 'TimeoutError' || error.name === 'AbortError') return 'timeout';
  if (error.name === 'ZodError' || error.name === 'SyntaxError') return 'bad_shape';
  // "… answered 429" or "… answered 429 too_many_concurrent_requests" (the provider's own code, never its text).
  const m = /answered (\d{3})(?: ([a-z_]{1,60})\b)?/.exec(error.message);
  return m ? `status ${m[1]}${m[2] ? ` ${m[2]}` : ''}` : error.name;
}

export function createMonitoring({ dsn, log = (line: string) => console.error(line), send }: { dsn?: string; log?: (line: string) => void; send?: Send }) {
  const out: Send | undefined = dsn ? (send ?? startSentry(dsn)) : undefined;

  function aiFailure(task: string, model: string, reason: string): void {
    log(`ai failure ${new Date().toISOString()} ${task} ${model} ${reason}`);
    out?.(`ai failure: ${task} ${reason}`, { task, model, reason });
  }

  // The same object, with every call reported when it throws (and when it answers null, where null means failed).
  function watch<T extends object>(task: string, model: string, ai: T, { nullIsFailure = false } = {}): T {
    const calls = Object.entries(ai).map(([name, call]) => {
      if (typeof call !== 'function') return [name, call];
      const watched = async (...args: unknown[]) => {
        try {
          const answer: unknown = await call.apply(ai, args);
          if (nullIsFailure && answer === null) aiFailure(task, model, 'bad_shape');
          return answer;
        } catch (error) {
          aiFailure(task, model, reasonOf(error));
          throw error;
        }
      };
      return [name, watched];
    });
    return Object.fromEntries(calls) as T;
  }

  // A background job that failed (src/log.ts already writes its line).
  const jobFailure = (what: string, error: unknown) => out?.(`job failed: ${what}`, { what, reason: reasonOf(error) });

  // A route threw and nobody caught it: the route pattern (no ids), never the body.
  const onError: ErrorHandler = (error, c) => {
    if (error instanceof HTTPException) return error.getResponse();
    const tags = { route: c.req.routePath, status: '500' };
    const frames = (error.stack ?? '').split('\n').filter((line) => line.startsWith('    at ')).slice(0, 8);
    log([`server error ${new Date().toISOString()} ${tags.route} ${error.name}`, ...frames].join('\n'));
    out?.(`server error: ${error.name}`, tags);
    return c.text('Internal Server Error', 500);
  };

  return { watch, aiFailure, jobFailure, onError };
}

export type Monitoring = ReturnType<typeof createMonitoring>;

// Only crashes and the messages above go to Sentry. No request data, no breadcrumbs, no console, no user.
function startSentry(dsn: string): Send {
  Sentry.init({
    dsn,
    // The SDK collects everything unless told not to.
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false, genAI: { inputs: false, outputs: false } },
    defaultIntegrations: false,
    integrations: [Sentry.onUncaughtExceptionIntegration(), Sentry.onUnhandledRejectionIntegration()],
    beforeSend: (event) => {
      delete event.request;
      delete event.user;
      delete event.breadcrumbs;
      delete event.extra;
      delete event.server_name;
      // Our messages are made here. The SDK adds a stack with no type to them, and Sentry would title it "<unknown>".
      if (event.message) delete event.exception;
      for (const exception of event.exception?.values ?? []) exception.value = exception.type; // the message may quote text
      return event;
    },
  });
  return (message, tags) => void Sentry.captureMessage(message, { level: 'error', tags });
}
