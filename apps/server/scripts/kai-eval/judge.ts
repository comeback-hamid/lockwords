/* eslint-disable @typescript-eslint/no-explicit-any -- the eval reads loose JSON from the models and from out/ */
import { readFileSync, writeFileSync } from 'node:fs';
import { LEARNERS } from './learners.js';
import { openai, usage } from './lib.js';

const OUT = process.env.OUT ?? new URL('./out', import.meta.url).pathname;
const byId = Object.fromEntries(LEARNERS.map((l) => [l.id, l]));
const ARABIC = /[؀-ۿ]/;
const JUDGE = 'gpt-5';

// Checks a program can make on every Kai line.
function autoChecks(learnerId: string, msgs: any[]) {
  const l = byId[learnerId]!;
  const rtl = ['Persian', 'Arabic'].includes(l.learning);
  const out: string[] = [];
  const kai = msgs.filter((m) => m.from === 'kai' && m.text !== '[kai_unavailable]' && m.translation !== undefined);
  const seen = new Set<string>();
  for (const m of kai) {
    const t = m.text as string;
    const noBold = t.replace(/\*\*[^*]+\*\*/g, '');
    if (/حامد/.test(t + m.translation)) out.push(`wrong name حامد: ${t}`);
    const a0 = l.cefr === 'A0'; // A0 lines may be in the learner's own language (src/llm/kai-voice.ts)
    if (rtl && !ARABIC.test(t) && !a0) out.push(`line not in ${l.learning} script: ${t}`);
    if (!rtl && ARABIC.test(noBold) && !a0) out.push(`Persian/Arabic letters in a ${l.learning} line: ${t}`);
    if (t.length > 240) out.push(`long line (${t.length})`);
    if (m.translation && /\*\*/.test(m.translation)) out.push(`** in translation`);
    if (m.translation === t && l.learning !== l.native && !a0) out.push(`line not translated (or in native language): ${t}`);
    if (seen.has(t)) out.push(`repeated line: ${t}`);
    seen.add(t);
  }
  const last = msgs.filter((m) => m.from === 'kai').filter((m) => m.choices !== undefined);
  const filled = last.filter((m) => m.filled).length;
  const unavailable = msgs.filter((m) => m.text === '[kai_unavailable]').length;
  const words = kai.map((m) => m.text.replace(/\*\*/g, '').split(/\s+/).length);
  return { issues: out, filledEndings: filled, kaiTurns: last.length, unavailable, avgWordsPerLine: words.length ? +(words.reduce((a, b) => a + b, 0) / words.length).toFixed(1) : 0, linesPerTurn: last.length ? +(kai.length / last.length).toFixed(1) : 0 };
}

const show = (msgs: any[]) => msgs.map((m) => `${m.from === 'kai' ? 'KAI' : `LEARNER${m.how ? ` [${m.how.startsWith('tap') ? 'tapped a button' : 'typed'}]` : ''}`}: ${m.text}${m.from === 'kai' && m.translation && m.translation !== m.text ? `\n     (translation: ${m.translation})` : ''}${m.word ? `\n     [word card: ${m.word.word} = ${m.word.translation}]` : ''}${m.choices?.length ? `\n     [buttons: ${m.choices.map((c: any) => c.text).join(' | ')}]${m.filled ? ' (app added the default buttons)' : ''}` : ''}${m.judged ? `\n     [sentence judged: ${m.judged.good ? 'good' : 'not good'}]` : ''}`).join('\n');

const RUBRIC = `Score 1 to 5 (5 best), honestly and strictly, like a demanding language-teaching product lead:
- natural: does Kai sound like a real, warm human tutor/friend texting, not a bot or a template? (repeated phrases, forced enthusiasm, over-praise, formula = low)
- engaging: would this make the learner want to reply? Curiosity, personal touch, variety, playfulness.
- level_fit: are Kai's lines in the target language right for the learner's CEFR level (vocabulary, grammar, length)? Too hard or too babyish = low.
- teaches: does the learner learn or practice something real (a word, a correction, a usage point, culture)? Are corrections correct?
- follows_learner: does Kai answer what the learner actually said/asked (incl. native-language messages, "I don't know", off-topic, boredom) instead of pushing its own script?
- would_continue: how likely a real learner keeps chatting after this.
Also: "facts_ok" (false if Kai says anything wrong about the language: etymology, grammar, meaning), "issues": a list of short problem tags with a few words each (e.g. "too hard for A0: long Spanish sentence", "ignores learner's Persian question", "repeats 'Tell me more' loop", "cheesy over-praise", "wrong etymology", "button text unclear"), "best_line" and "worst_line" (quote Kai exactly), and "one_fix": the single change that would most improve this chat.
Answer JSON only: {"natural":n,"engaging":n,"level_fit":n,"teaches":n,"follows_learner":n,"would_continue":n,"facts_ok":bool,"issues":[string],"best_line":string,"worst_line":string,"one_fix":string}`;

async function judgeChat(c: any, label: string) {
  const l = byId[c.learner]!;
  const sys = `You review chats from Lockwords, a flashcard app, where the tutor Kai chats with a learner in the Kai tab. Kai writes in the language being learned; a translation into the learner's own language is shown small under each line. The chat starts with Kai's daily opener.`;
  const user = `Learner: ${l.name}, CEFR ${l.cefr}, learning ${l.learning}, native ${l.native}, goal ${l.goal}${l.goalOther ? ` (${l.goalOther})` : ''}, job ${l.job}, interests ${l.interests.join(', ')}.\nChat (${label}):\n${show(c.msgs)}\n\n${RUBRIC}`;
  for (let i = 0; i < 2; i++) {
    try {
      return JSON.parse(await openai(JUDGE, sys, user, true));
    } catch {
      // a bad answer: try once more
    }
  }
  return null;
}

async function judgeOpeners(entry: any) {
  const l = byId[entry.learner]!;
  const list = entry.openers.map((o: any, i: number) => `#${i} kind=${o.kind}${o.error ? ` (${o.error})` : ''}${o.fallback ? ` (${o.fallback})` : ''}\n${o.lines.map((x: any) => `  ${x.text}\n    (translation: ${x.translation})`).join('\n')}\n  [buttons: ${o.choices.map((c: any) => c.text).join(' | ')}]`).join('\n');
  const sys = `You review the daily openers of Kai, the tutor in Lockwords, a flashcard app. Once a day Kai speaks first with one opener: a fun fact, a quiz (the app shows 3 meaning buttons), praise with real numbers, a question about their day, "which is right?" (2 sentence buttons), a culture point, a request to make a sentence, fill the gap (3 word buttons), picking up the last talk, a streak, or "did you hear a new word today?" (fixed lines). A0 learners get mostly their own language on purpose. Kai writes in the language being learned with a translation in the learner's language.`;
  const user = `Learner: ${l.name}, CEFR ${l.cefr}, learning ${l.learning}, native ${l.native}, goal ${l.goal}, job ${l.job}, interests ${l.interests.join(', ')}, streak ${l.streak} days.\nOpeners:\n${list}\n\nFor EACH opener give scores 1-5 (5 best, be strict): level_fit (right language, length and difficulty for this CEFR level), fun (would make them smile or curious), personal (uses what we know about them: name, goal, job, interests, streak — not just the name), clear (easy to know what to do next), plus facts_ok (false if any claim about the word is wrong or doubtful) and issues (short tags). Then "summary": 3 short lines about this learner's openers.\nAnswer JSON only: {"openers":[{"i":n,"level_fit":n,"fun":n,"personal":n,"clear":n,"facts_ok":bool,"issues":[string]}],"summary":[string]}`;
  for (let i = 0; i < 2; i++) {
    try {
      return JSON.parse(await openai(JUDGE, sys, user, true));
    } catch {
      // a bad answer: try once more
    }
  }
  return null;
}

const what = process.argv[2];
if (what === 'openers') {
  const data = JSON.parse(readFileSync(`${OUT}/openers.json`, 'utf8'));
  const res = await Promise.all(data.map(async (e: any) => ({ learner: e.learner, auto: e.openers.map((o: any) => autoChecks(e.learner, o.lines.map((x: any) => ({ from: 'kai', ...x }))).issues), judged: await judgeOpeners(e) })));
  writeFileSync(`${OUT}/openers-judged.json`, JSON.stringify(res, null, 1));
}
if (what === 'chats' || what === 'edges') {
  const data = JSON.parse(readFileSync(`${OUT}/${what}.json`, 'utf8'));
  const res: any[] = [];
  for (let i = 0; i < data.length; i += 8) {
    res.push(...(await Promise.all(data.slice(i, i + 8).map(async (c: any) => ({ learner: c.learner, opener: c.opener, edge: c.edge, auto: autoChecks(c.learner, c.msgs), judged: await judgeChat(c, c.edge ? `edge case: ${c.edge}${c.dayBreak ? `; messages after #${c.dayBreak} are the NEXT DAY` : ''}` : `opener kind: ${c.opener}`) })))));
  }
  writeFileSync(`${OUT}/${what}-judged.json`, JSON.stringify(res, null, 1));
}
console.error('judge', what, JSON.stringify(usage));
