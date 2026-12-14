import { api } from '@/auth/boot';

// Kai's own lines in the Kai tab: the ones the app says itself, with no turn on the server (Kai's line when it is
// opened from a card and the three things it offers there, the question of "Add your own deck").
// They were app texts, so they showed in the app's language whatever the translation switch said (Hamid, 2026-12-14,
// TestFlight build 25: Persian options with the switch off). The server now gives them in the learned language, each
// with its line in the learner's own language (`GET /v1/kai/tab-script`), like every Kai line of this chat.
// Read once and kept in memory. Until it is here, or with an older server, the app's own text is used as before.
export type OwnLine = { text: string; translation: string | null };
export type OwnLineKey = 'tabAboutWord' | 'tabWordSentence' | 'tabWordExamples' | 'tabWordQuestion' | 'tabAskWord' | 'tabAskDeck';
type Lines = Record<string, { text: string; translation?: string }>;

let lines: Lines | null = null;
let reading: Promise<void> | null = null;

// Never throws. Safe to call often: one read at a time, and none once the lines are here.
export function loadKaiLines(): Promise<void> {
  if (lines) return Promise.resolve();
  reading ??= Promise.resolve()
    .then(() => api.fetchKaiTabScript())
    .then((got) => {
      lines = got.lines;
    })
    .catch(() => {})
    .finally(() => {
      reading = null;
    });
  return reading;
}

const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);

// The line for `key`. `fallback`: the app's own text (already filled), used when the server's line is not here.
export function kaiLine(key: OwnLineKey, fallback: string, values: Record<string, string> = {}): OwnLine {
  const line = lines?.[key];
  if (!line?.text) return { text: fallback, translation: null };
  return { text: fill(line.text, values), translation: line.translation ? fill(line.translation, values) : null };
}

// A new learner (Delete account, the end of onboarding) and tests.
export function forgetKaiLines() {
  lines = null;
  reading = null;
}
