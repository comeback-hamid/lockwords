import type { ErrorEvent } from '@sentry/react-native';

// The last guard before a crash report leaves the phone (openspec sentry-and-ai-error-logs: "No personal data in
// reports"). A report keeps: the error type and its stack, the screen, the app version and build, and the phone's
// system. It loses everything else: the person, the request, the breadcrumbs, anything extra, the phone's name, its
// language and time zone, the ids in a path, and the error's free text. An error text can hold a learner's word or
// sentence ("The word X could not be saved"), so, like the server, the report keeps only the error's type and stack.
type Loose = Record<string, unknown>;

export function scrubEvent<T extends ErrorEvent>(event: T): T {
  const e = event as unknown as Loose;
  const tags = (e.tags ?? {}) as Record<string, unknown>;
  const contexts = (e.contexts ?? {}) as Loose;
  const exception = e.exception as { values?: Loose[] } | undefined;
  const out: Loose = {
    ...e,
    tags: typeof tags.screen === 'string' ? { screen: tags.screen } : {},
    contexts: Object.fromEntries(['app', 'os'].filter((key) => key in contexts).map((key) => [key, contexts[key]])),
  };
  for (const key of ['user', 'request', 'breadcrumbs', 'extra', 'server_name', 'transaction', 'modules', 'message', 'logentry']) delete out[key];
  if (exception?.values) out.exception = { ...exception, values: exception.values.map(({ value: _text, ...rest }) => rest) };
  return out as unknown as T;
}
