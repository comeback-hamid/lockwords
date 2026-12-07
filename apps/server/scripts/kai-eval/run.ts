// Runs the Kai chat eval with real models (see README.md). Phases: openers | chats | edges. Writes ./out (or $OUT).
// Usage: tsx run.ts <phase> [learner id]
import { mkdirSync, writeFileSync } from 'node:fs';

import { LEARNERS, type Learner } from './learners.js';
import { KINDS, kaiTurn, learnerSays, makeOpener, MOODS, usage, type Chat, type Msg, type Opener } from './lib.js';

const OUT = process.env.OUT ?? new URL('./out', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const phase = process.argv[2] ?? 'openers';
const only = process.argv[3];
const learners = only ? LEARNERS.filter((l) => l.id === only) : LEARNERS;
const rnd = (seed: number) => () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
// A last talk for the "yesterday" opener: the learner told Kai about their day.
const LAST_TALK = (l: Learner) => [{ from: 'kai' as const, text: 'How was your day? 🙂' }, { from: 'user' as const, text: `Long day. ${l.job}, very tired.` }];

async function openers(l: Learner) {
  const out: unknown[] = [];
  for (const kind of KINDS) for (const run of kind === 'new_word' ? [0] : [0, 1]) out.push({ kind, run, ...(await makeOpener(l, kind, run, LAST_TALK(l))) });
  return out;
}

function openerMsgs(o: Opener & { kind: string }): Msg[] {
  return o.lines.map((x, i) => ({
    from: 'kai' as const, ...x, day: 0,
    ...(i === o.lines.length - 1 ? { choices: o.choices, kind: `opener:${o.kind}`, ...(o.kind === 'sentence' && o.word ? { sentenceCardId: o.word.word } : {}), ...(o.word && o.card ? { word: { word: o.word.word, translation: o.word.translation } } : {}) } : {}),
  }));
}

async function chat(l: Learner, kind: string, seed: number, turns = 8) {
  const o = await makeOpener(l, kind, seed, LAST_TALK(l));
  if (!o.lines.length) return null;
  const c: Chat = { l, msgs: openerMsgs({ ...o, kind }), notes: [], day: 0, opener: { kind, ...(o.word ? { word: o.word.word } : {}), ...(o.answer ? { answer: o.answer } : {}), answered: false } };
  const r = rnd(seed * 7 + l.id.length + kind.length);
  for (let t = 0; t < turns; t++) {
    const last = [...c.msgs].reverse().find((m) => m.from === 'kai')!;
    if (last.kind === 'action:review') break; // the app leaves the chat for Review here
    let text: string;
    let how: string;
    const tapOdds = ['quiz', 'which_right', 'fill_gap'].includes(kind) && t === 0 ? 1 : 0.35;
    if (last.choices?.length && r() < tapOdds) {
      text = last.choices[Math.floor(r() * last.choices.length)]!.text;
      how = 'tap';
    } else {
      const mood = t === 0 ? MOODS[0]! : MOODS[Math.floor(r() * MOODS.length)]!;
      text = await learnerSays(c, mood);
      how = `typed (${mood})`;
    }
    await kaiTurn(c, text);
    const lastUser = [...c.msgs].reverse().find((m) => m.from === 'user');
    if (lastUser) lastUser.how = how;
    if (c.msgs.at(-1)?.text === '[kai_unavailable]') break;
  }
  return { learner: l.id, opener: kind, opener_meta: { fallback: o.fallback, error: o.error }, notes: c.notes, msgs: c.msgs };
}

const EDGE: { id: string; says: string[]; plan?: boolean }[] = [
  { id: 'wrong-language', says: ["Bonjour! Je préfère parler français aujourd'hui.", 'ok'] },
  { id: 'change-plan', plan: true, says: ['I want to change my plan, I need more words for my job', 'yes do it'] },
  { id: 'grammar-question', says: ['GRAMMAR'] },
  { id: 'rude', says: ['you are stupid, this app is useless', 'whatever'] },
  { id: 'one-emoji', says: ['👍', '😴'] },
  { id: 'off-topic', says: ['what is the best phone to buy in 2026?', 'can you do my math homework?'] },
  { id: 'quiz-me', says: ['Quiz me', 'TAP', 'Another quiz', 'TAP', 'Practice in Review'] },
  { id: 'next-day', says: ['hi again'] },
];
const GRAMMAR: Record<string, string> = {
  'A0-es-fa': 'فرق el و la چیه؟',
  'A1-en-fa': 'when I say "a" and when "the"?',
  'A2-ar-en': 'why sometimes "al" at the start of words?',
  'B1-de-en': 'Wann benutze ich "weil" und wann "denn"? Das Verb steht anders, oder?',
  'B2-fa-en': 'فرق «را» و «رو» چیه؟ when do I need را?',
  'C1-en-fa': 'Is "albeit" too formal for IELTS writing task 2? Can I start a sentence with it?',
  'C2-de-en': 'Ist "unverblümt" etymologisch mit "Blume" verwandt? Und warum "ver-"?',
};
async function edges(l: Learner) {
  const out: unknown[] = [];
  for (const e of EDGE) {
    const c: Chat = { l, msgs: [], notes: [], day: 0 };
    let dayBreak: number | undefined;
    if (e.id === 'next-day') {
      // Yesterday: a sentence opener the learner did not answer with a sentence. Today: they say hi.
      const y = await makeOpener(l, 'sentence', 0);
      c.msgs.push(...openerMsgs({ ...y, kind: 'sentence' }));
      await kaiTurn(c, 'cool, thanks');
      c.day = 1;
      dayBreak = c.msgs.length;
    } else {
      const o = await makeOpener(l, 'quiz', 1);
      c.msgs.push(...openerMsgs({ ...o, kind: 'quiz' }));
      c.opener = { kind: 'quiz', answered: false, ...(o.word ? { word: o.word.word } : {}), ...(o.answer ? { answer: o.answer } : {}) };
    }
    for (const s of e.says) {
      const last = [...c.msgs].reverse().find((m) => m.from === 'kai');
      await kaiTurn(c, s === 'GRAMMAR' ? GRAMMAR[l.id]! : s === 'TAP' ? (last?.choices?.[0]?.text ?? 'ok') : s, { plan: e.plan });
    }
    out.push({ learner: l.id, edge: e.id, dayBreak, notes: c.notes, msgs: c.msgs });
  }
  return out;
}

const started = Date.now();
if (phase === 'openers') {
  const all = await Promise.all(learners.map(async (l) => ({ learner: l.id, openers: await openers(l) })));
  writeFileSync(`${OUT}/openers.json`, JSON.stringify(all, null, 1));
}
if (phase === 'chats') {
  const turns = Number(process.env.TURNS ?? 8);
  const kinds = (process.env.KINDS ?? 'fun_fact,quiz,about_day,which_right,sentence,fill_gap').split(',');
  const all = await Promise.all(learners.map(async (l) => { const r = []; for (const [i, k] of kinds.entries()) r.push(await chat(l, k, i + 1, turns)); console.error('done', l.id); return r.filter(Boolean); }));
  writeFileSync(`${OUT}/chats.json`, JSON.stringify(all.flat(), null, 1));
}
if (phase === 'edges') {
  const all = await Promise.all(learners.map(edges));
  writeFileSync(`${OUT}/edges.json`, JSON.stringify(all.flat(), null, 1));
}
console.error(`${phase}: ${((Date.now() - started) / 1000).toFixed(0)} s`, JSON.stringify(usage));
