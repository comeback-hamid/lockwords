/* eslint-disable @typescript-eslint/no-explicit-any -- the eval reads loose JSON from the models and from out/ */
// The talk after the note with the real chat model (Kai chat step 1, part B; openspec/changes/kai-note-talk, task 1.9).
//
//   npx tsx scripts/kai-eval/talk.ts [--notes <file>] [--max 10]
//
// It reads notes made by `notes.ts notes` (out/notes.json), and has one short talk after each: a typed reaction,
// a tap on Kai's first option, a typed question (the closing), then "Keep going". Kai is the server's own chat call
// with the server's own prompt (the new rules: `tab.talk`); the endings are the server's own rules
// (src/kai/options.ts, src/kai/stop.ts). Nothing is saved in a database. About 4 chat calls a note.
// Needs ANTHROPIC_API_KEY (~/.config/ai-keys/keys.env).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { toChoices } from '../../src/kai/abilities/plan.js';
import { NO_DECK_FACTS } from '../../src/kai/abilities/decks.js';
import { noteBand } from '../../src/kai/note.js';
import { endOptions, isDeadEnd } from '../../src/kai/options.js';
import { closeLines, closes, endsAsking } from '../../src/kai/stop.js';
import { claudeKaiChat } from '../../src/llm/claude.js';
import { KaiAnswerSchema } from '../../src/llm/kai-chat.js';

const KEY = process.env.ANTHROPIC_API_KEY;
if (!KEY) throw new Error('ANTHROPIC_API_KEY is not set');
const OUT = process.env.OUT ?? new URL('./out', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const arg = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);

const usage = { in: 0, out: 0, calls: 0, ms: 0, model: '' };
const countingFetch: typeof fetch = async (url, init) => {
  const started = Date.now();
  const res = await fetch(url, init);
  try {
    const j: any = await res.clone().json();
    usage.model = JSON.parse(String(init?.body ?? '{}')).model ?? usage.model;
    usage.in += (j.usage?.input_tokens ?? 0) + (j.usage?.cache_read_input_tokens ?? 0) + (j.usage?.cache_creation_input_tokens ?? 0);
    usage.out += j.usage?.output_tokens ?? 0;
    usage.calls++;
    usage.ms += Date.now() - started;
  } catch {
    // no usage in this answer
  }
  return res;
};
const kai = claudeKaiChat(KEY, countingFetch);

type Line = { text: string; translation: string };
type Note = { learner: string; cefr: string; native: string; kind: string; note: { word: { word: string; translation: string }; lines: Line[]; example: Line | null } };
const NATIVE: Record<string, string> = { fa: 'Persian', es: 'Spanish' };
// What the learner types: a reaction (turn 1) and an own question (turn 3), by level.
const TYPED: Record<string, [string, string]> = {
  low: ['ok good', 'what is other word like this?'],
  mid: ['Oh, I did not know that.', 'Can I use it when I talk to my boss?'],
  high: ['Interesting, I had only seen it in the first sense.', 'Is there a difference in tone between this and its closest synonym?'],
};

type Turn = { n: number; user: string; how: 'typed' | 'tapped'; told: 'talk' | 'close' | 'go_on'; lines: string[]; rawOptions: string[]; deadEnds: string[]; options: string[]; asks: boolean; fixedClose: boolean; sentence: string | null; quiz: boolean };

async function talk(n: Note): Promise<Turn[]> {
  const band = noteBand(n.cefr);
  const history: { from: 'kai' | 'user'; text: string }[] = n.note.lines.map((l) => ({ from: 'kai' as const, text: l.text }));
  const out: Turn[] = [];
  let options: string[] = ['Show me an example', `Make a sentence with “${n.note.word.word}”`];
  const turn = async (num: number, user: string, how: Turn['how'], told: Turn['told'], first: boolean) => {
    const ctx = {
      name: null, learningLanguage: 'English', nativeLanguage: NATIVE[n.native] ?? 'Persian', cefr: n.cefr, knownWords: null, goal: 'work', goalOther: null, interests: [], notes: [],
      history: [...history], words: { total: 40, reviewedLastDay: 8, dueNow: 3, sample: [{ word: n.note.word.word, translation: n.note.word.translation }] },
      opening: false, firstVisit: false, userText: user, decks: NO_DECK_FACTS, plan: null,
      tab: { ...(first ? { opener: { kind: 'note', tapped: how === 'tapped', note: n.kind, word: n.note.word.word } } : {}), talk: true, ...(told === 'close' ? { close: true } : {}), ...(told === 'go_on' ? { goOn: true } : {}) },
    };
    let answer: any = null;
    for (let i = 0; i < 2 && !answer; i++) {
      const p = KaiAnswerSchema.safeParse(await kai.answer(ctx as never).catch((e) => (console.error('kai call failed', (e as Error).message), null)));
      if (p.success) answer = p.data;
    }
    if (!answer) return null;
    const raw = toChoices(answer.options, answer.optionTranslations);
    const lines: Line[] = answer.lines;
    const closing = told === 'close';
    const shown = closing ? closeLines(lines, { text: 'Nice work today 🌱 See you tomorrow!', translation: '' }) : lines;
    const ended = closing ? ['Keep going'] : endOptions(raw, answer.sentence ? 'ask' : 'talk', band).map((o) => ('key' in o ? `[${o.kind}]` : o.text));
    const t: Turn = {
      n: num, user, how, told, lines: shown.map((l) => l.text), rawOptions: raw.map((r) => r.text), deadEnds: raw.map((r) => r.text).filter(isDeadEnd), options: ended,
      asks: endsAsking(lines.at(-1)!.text), fixedClose: closing && shown !== lines, sentence: answer.sentence ?? null, quiz: lines.some((l) => /\bquiz\b|tap (its|the) meaning/i.test(l.text)),
    };
    history.push({ from: 'user', text: user }, ...shown.map((l) => ({ from: 'kai' as const, text: l.text })));
    options = ended.filter((o) => !o.startsWith('['));
    out.push(t);
    return t;
  };
  const [react, question] = TYPED[band]!;
  if (!(await turn(1, react, 'typed', 'talk', true))) return out;
  if (!(await turn(2, options[0] ?? 'Tell me more', 'tapped', 'talk', false))) return out;
  if (!(await turn(3, question, 'typed', closes(3, 'talk') ? 'close' : 'talk', false))) return out;
  await turn(4, 'Keep going', 'tapped', 'go_on', false);
  return out;
}

const file = arg('--notes') ?? `${OUT}/notes.json`;
const max = Number(arg('--max') ?? 10);
const all = (JSON.parse(readFileSync(file, 'utf8')) as Note[]).filter((n) => n.kind !== 'safe');
// Two notes a level when there are that many.
const picked: Note[] = [];
for (const level of ['A1', 'A2', 'B1', 'B2', 'C1']) picked.push(...all.filter((n) => n.cefr === level).slice(0, 2));
const notes = picked.slice(0, max);
const talks: { note: Note; turns: Turn[] }[] = [];
for (let i = 0; i < notes.length; i += 3) talks.push(...(await Promise.all(notes.slice(i, i + 3).map(async (note) => ({ note, turns: await talk(note) })))));
writeFileSync(`${OUT}/talks.json`, JSON.stringify(talks, null, 1));

const turns = talks.flatMap((t) => t.turns);
const open = turns.filter((t) => t.told !== 'close');
const closing = turns.filter((t) => t.told === 'close');
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '-');
for (const t of talks) {
  console.log(`\n=== ${t.note.cefr} ${t.note.kind} · ${t.note.note.word.word}`);
  for (const l of t.note.note.lines) console.log(`  KAI  ${l.text}`);
  for (const x of t.turns) {
    console.log(`  ${x.n}. YOU (${x.how}${x.told === 'talk' ? '' : `, ${x.told}`})  ${x.user}`);
    for (const l of x.lines) console.log(`     KAI  ${l}`);
    console.log(`     options: ${x.options.join(' · ')}${x.deadEnds.length ? `   (dropped: ${x.deadEnds.join(', ')})` : ''}${x.fixedClose ? '   (the server put the closing line in)' : ''}`);
  }
}
console.log(`\n${talks.length} talks, ${turns.length} Kai answers (${usage.model}).`);
console.log(`Answers with fewer than 2 options after the server rules (not a closing): ${open.filter((t) => t.options.length < 2).length} of ${open.length}`);
console.log(`The model itself gave fewer than 2 options: ${open.filter((t) => t.rawOptions.length - t.deadEnds.length < 2).length} of ${open.length} (the server filled them)`);
console.log(`Thanks or OK options the model gave (dropped by the server): ${turns.reduce((n, t) => n + t.deadEnds.length, 0)}`);
console.log(`Answers that end with a question (not a closing): ${open.filter((t) => t.asks).length} of ${open.length} = ${pct(open.filter((t) => t.asks).length, open.length)} (bar: under 50%)`);
console.log(`Closings on turn 3: ${closing.length} of ${talks.length}. Kai's own last line still asked (the fixed line took its place): ${closing.filter((t) => t.fixedClose).length}. A sentence ask in a closing: ${closing.filter((t) => t.sentence).length}`);
console.log(`Answers where Kai started a quiz itself: ${turns.filter((t) => t.quiz).length}`);
console.log(`Tokens: ${usage.in} in, ${usage.out} out in ${usage.calls} calls; ${Math.round(usage.ms / Math.max(1, usage.calls) / 100) / 10} s a call.`);
