// The last guard before an event leaves the phone (docs/events.md, "Never sent").
// - A field whose name says it holds a learner's text, a name, a line of Kai, a word or a secret is dropped.
// - Only plain values go out: a number, true or false, null, or a text of at most 300 letters. Lists and objects are dropped.
const FORBIDDEN = new Set(['text', 'name', 'sentence', 'message', 'line', 'lines', 'word', 'words', 'topic', 'title', 'body', 'question', 'translation', 'example', 'prompt', 'goal_other', 'occupation', 'note']);
const SECRET = /token|email|password|secret|authorization/i;
const MAX_TEXT = 300;

export type Props = Record<string, string | number | boolean | null>;

export function clean(props: Record<string, unknown> | undefined): Props {
  const out: Props = {};
  for (const [key, value] of Object.entries(props ?? {})) {
    if (FORBIDDEN.has(key.toLowerCase()) || SECRET.test(key)) continue;
    if (value === null || typeof value === 'number' || typeof value === 'boolean') out[key] = value;
    else if (typeof value === 'string') out[key] = value.slice(0, MAX_TEXT);
  }
  return out;
}

// A route or a server path without its ids and its query: "/deck/8f2c…" → "/deck/:id".
// An id is a UUID, a number, a long code with a digit in it, or a `{name}` of the server's route list.
const ID = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d+|(?=[\w-]*\d)[\w-]{16,}|\{.+\})$/i;
export function withoutIds(path: string): string {
  const bare = path.split(/[?#]/)[0] ?? '';
  const parts = bare.split('/').map((part) => {
    let plain = part;
    try {
      plain = decodeURIComponent(part);
    } catch {
      // kept as it is
    }
    return ID.test(plain) ? ':id' : part;
  });
  return parts.join('/') || '/';
}
