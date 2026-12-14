/* eslint-disable @typescript-eslint/no-explicit-any -- the eval reads loose JSON from the models */
// The daily note with real models (Kai chat step 1, part A; openspec/changes/kai-daily-note, design D9d, task 1.9).
//
//   npx tsx scripts/kai-eval/notes.ts notes [--per 1] [--native fa|es] [--level B1]   make notes, count tokens and seconds
//   npx tsx scripts/kai-eval/notes.ts traps                                            the checker on 20 wrong and 20 good notes
//   npx tsx scripts/kai-eval/notes.ts judge                                            a judge of another company reads out/notes.json
//
// Needs ANTHROPIC_API_KEY (and OPENAI_API_KEY for `judge`), from ~/.config/ai-keys/keys.env. It runs the server's own
// chain (src/kai/note-make.ts) with the server's own prompts, and saves nothing in a database.
// `notes` with --per 1 is about 30 notes and about $0.20. `traps` is 40 checker calls, about $0.20.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { makeNote, NOTE_JOB_MS, type MadeNote } from '../../src/kai/note-make.js';
import { BAND_KINDS, noteBand, type NoteKind, type NoteWord } from '../../src/kai/note.js';
import { CHECKER_MODEL, claudeNoteChecker, claudeNoteWriter, NoteCheckSchema, WRITER_MODEL, type NoteCheckInput } from '../../src/llm/kai-note.js';
import { TRAPS } from './note-traps.js';

const KEY = process.env.ANTHROPIC_API_KEY;
if (!KEY) throw new Error('ANTHROPIC_API_KEY is not set');
const OUT = process.env.OUT ?? new URL('./out', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const arg = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);

// List prices per million tokens (docs.anthropic.com, read 2026-12-14). Thinking tokens are billed as output.
export const PRICES: Record<string, { in: number; out: number }> = { [WRITER_MODEL]: { in: 0.1, out: 0.5 }, [CHECKER_MODEL]: { in: 2, out: 10 } } // list prices per million tokens, 2026-11;
type Call = { model: string; in: number; out: number; ms: number };
let calls: Call[] = [];
const countingFetch: typeof fetch = async (url, init) => {
  const started = Date.now();
  const res = await fetch(url, init);
  try {
    const body = JSON.parse(String(init?.body ?? '{}'));
    const j: any = await res.clone().json();
    calls.push({ model: body.model ?? '?', in: (j.usage?.input_tokens ?? 0) + (j.usage?.cache_read_input_tokens ?? 0) + (j.usage?.cache_creation_input_tokens ?? 0), out: j.usage?.output_tokens ?? 0, ms: Date.now() - started });
  } catch {
    // no usage in this answer
  }
  return res;
};
const cost = (c: Call) => ((PRICES[c.model]?.in ?? 0) * c.in + (PRICES[c.model]?.out ?? 0) * c.out) / 1_000_000;
const writer = claudeNoteWriter(KEY, countingFetch);
const checker = claudeNoteChecker(KEY, countingFetch);

// ---- learners of English, A1 to C1, each with 6 of their words (2 hard) ----
type L = { id: string; cefr: string; name: string; goal: string; job: string; interests: string[]; words: [string, string, string, string, string][] }; // word, fa, es, example, example translation (fa)
const LEARNERS: L[] = [
  { id: 'A1', cefr: 'A1', name: 'Sara', goal: 'talk with family', job: 'student', interests: ['movies', 'cooking'], words: [['tired', 'خسته', 'cansado', 'I am **tired** today.', 'امروز خسته‌ام.'], ['cheap', 'ارزان', 'barato', 'This bag is **cheap**.', 'این کیف ارزان است.'], ['kitchen', 'آشپزخانه', 'cocina', 'Mom is in the **kitchen**.', 'مامان در آشپزخانه است.'], ['hungry', 'گرسنه', 'hambriento', 'I am very **hungry**.', 'خیلی گرسنه‌ام.'], ['weather', 'هوا', 'tiempo', 'The **weather** is cold.', 'هوا سرد است.'], ['borrow', 'قرض گرفتن', 'pedir prestado', 'Can I **borrow** your pen?', 'می‌توانم خودکارت را قرض بگیرم؟']] },
  { id: 'A2', cefr: 'A2', name: 'Reza', goal: 'travel', job: 'taxi driver', interests: ['football', 'cars'], words: [['trip', 'سفر', 'viaje', 'Our **trip** was short.', 'سفر ما کوتاه بود.'], ['ticket', 'بلیت', 'billete', 'I need a **ticket**.', 'یک بلیت لازم دارم.'], ['crowded', 'شلوغ', 'lleno de gente', 'The bus is **crowded**.', 'اتوبوس شلوغ است.'], ['arrive', 'رسیدن', 'llegar', 'We **arrive** at six.', 'ما ساعت شش می‌رسیم.'], ['luggage', 'چمدان و بار', 'equipaje', 'My **luggage** is heavy.', 'بار من سنگین است.'], ['delay', 'تأخیر', 'retraso', 'There is a **delay**.', 'تأخیر وجود دارد.']] },
  { id: 'B1', cefr: 'B1', name: 'Mina', goal: 'work', job: 'nurse', interests: ['hiking', 'health'], words: [['shift', 'شیفت کاری', 'turno', 'My **shift** starts at six.', 'شیفت من ساعت شش شروع می‌شود.'], ['appointment', 'قرار ملاقات', 'cita', 'I have an **appointment** at ten.', 'ساعت ده قرار دارم.'], ['complain', 'شکایت کردن', 'quejarse', 'He **complains** about the food.', 'او از غذا شکایت می‌کند.'], ['careful', 'مراقب', 'cuidadoso', 'Be **careful** with that.', 'مراقب آن باش.'], ['experience', 'تجربه', 'experiencia', 'She has a lot of **experience**.', 'او تجربه‌ی زیادی دارد.'], ['advice', 'توصیه', 'consejo', 'Can you give me some **advice**?', 'می‌توانی به من توصیه‌ای بکنی؟']] },
  { id: 'B2', cefr: 'B2', name: 'Omid', goal: 'work', job: 'product manager', interests: ['technology', 'music'], words: [['deadline', 'مهلت', 'fecha límite', 'We missed the **deadline**.', 'ما مهلت را از دست دادیم.'], ['feedback', 'بازخورد', 'comentarios', 'Thanks for the **feedback**.', 'ممنون بابت بازخورد.'], ['reluctant', 'بی‌میل', 'reacio', 'He was **reluctant** to agree.', 'او تمایلی به موافقت نداشت.'], ['postpone', 'به تعویق انداختن', 'aplazar', 'Let’s **postpone** the meeting.', 'بیایید جلسه را عقب بیندازیم.'], ['outcome', 'نتیجه', 'resultado', 'The **outcome** was good.', 'نتیجه خوب بود.'], ['overwhelmed', 'غرق در کار یا فشار', 'abrumado', 'I feel **overwhelmed** this week.', 'این هفته حس می‌کنم زیر فشارم.']] },
  { id: 'C1', cefr: 'C1', name: 'Hamid', goal: 'IELTS 7.5', job: 'software developer', interests: ['technology', 'history'], words: [['mitigate', 'کاهش دادن (اثر بد)', 'mitigar', 'We took steps to **mitigate** the risk.', 'برای کاهش خطر قدم‌هایی برداشتیم.'], ['ubiquitous', 'همه‌جا حاضر', 'omnipresente', 'Phones are **ubiquitous** now.', 'تلفن‌ها حالا همه‌جا هستند.'], ['nuance', 'ظرافت، تفاوت ظریف', 'matiz', 'He missed the **nuance** of her words.', 'او ظرافت حرف‌هایش را نفهمید.'], ['scrutinize', 'موشکافانه بررسی کردن', 'escudriñar', 'The data was **scrutinized**.', 'داده‌ها موشکافانه بررسی شد.'], ['plausible', 'باورپذیر', 'plausible', 'That is a **plausible** reason.', 'این دلیل باورپذیری است.'], ['leverage', 'بهره گرفتن از', 'aprovechar', 'We can **leverage** AI here.', 'اینجا می‌توانیم از هوش مصنوعی بهره بگیریم.']] },
];
const NATIVES: Record<string, { name: string; code: string }> = { fa: { name: 'Persian', code: 'fa' }, es: { name: 'Spanish', code: 'es' } };
const SAFE: Record<string, (w: string) => { text: string; translation: string }> = {
  fa: (w) => ({ text: `You know **${w}**. Here it is in a sentence:`, translation: `${w} را بلدی. این هم در یک جمله:` }),
  es: (w) => ({ text: `You know **${w}**. Here it is in a sentence:`, translation: `Ya conoces ${w}. Aquí está en una frase:` }),
};
const wordsOf = (l: L, native: string, from: number): NoteWord[] => {
  const all = l.words.map(([word, fa, es, example, exFa], i) => ({ cardId: `${l.id}-${i}`, word, translation: native === 'fa' ? fa : es, example, exampleTranslation: native === 'fa' ? exFa : example.replaceAll('**', ''), hard: i >= 4, due: i < 2, age: 5 }));
  return [...all.slice(from % all.length), ...all.slice(0, from % all.length)].slice(0, 5);
};

type Row = { learner: string; cefr: string; native: string; kind: NoteKind; asked: NoteKind; note: MadeNote; calls: Call[]; ms: number; cost: number };

async function runNotes() {
  const per = Number(arg('--per') ?? 1);
  const natives = arg('--native') ? [arg('--native')!] : ['fa', 'es'];
  const level = arg('--level');
  const rows: Row[] = [];
  const jobs: (() => Promise<void>)[] = [];
  for (const l of LEARNERS.filter((x) => !level || x.cefr === level)) {
    const kinds: NoteKind[] = [...BAND_KINDS[noteBand(l.cefr)], 'memory_trick'];
    for (const native of natives) {
      // Persian speakers get every kind; the second language gets the first two kinds of the band (a smaller sample).
      for (const [k, kind] of (native === natives[0] ? kinds : kinds.slice(0, 2)).entries()) {
        for (let n = 0; n < per; n++) {
          jobs.push(async () => {
            const candidates = wordsOf(l, native, k + n * 2).filter((w) => kind !== 'memory_trick' || w.hard);
            const mine: Call[] = [];
            const started = Date.now();
            // One job at a time reads `calls`, so each note knows its own calls.
            calls = mine;
            const note = await makeNote(
              { writer, checker, onFail: (what, e) => console.error(`  ${what} failed: ${e instanceof Error ? e.message : e}`) },
              { kind, next: kinds[(k + 1) % (kinds.length - 1)] ?? null, asks: noteBand(l.cefr) !== 'low' && k === 1, candidates, cefr: l.cefr, learningLanguage: 'English', nativeLanguage: NATIVES[native]!.name, languages: { learning: 'en', own: native }, name: l.name, about: { goal: l.goal, job: l.job, interests: l.interests }, given: [], safeLine: SAFE[native]!, deadline: Date.now() + NOTE_JOB_MS },
            );
            const row: Row = { learner: l.id, cefr: l.cefr, native, asked: kind, kind: note.kind, note, calls: mine, ms: Date.now() - started, cost: mine.reduce((s, c) => s + cost(c), 0) };
            rows.push(row);
            console.log(`${l.id} ${native} ${kind.padEnd(15)} → ${note.check.verdict.padEnd(9)} tries ${note.check.tries}  ${(row.ms / 1000).toFixed(1)} s  $${row.cost.toFixed(4)}  ${note.lines.map((x) => x.text).join(' / ')}`);
          });
        }
      }
    }
  }
  for (const job of jobs) await job(); // one after another: the seconds are real, and each note counts its own calls
  writeFileSync(`${OUT}/notes.json`, JSON.stringify(rows, null, 2));
  report(rows);
}

function report(rows: Row[]) {
  const all = rows.flatMap((r) => r.calls);
  const by = (model: string) => all.filter((c) => c.model === model);
  const avg = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
  const line = (model: string) => {
    const c = by(model);
    return `${model}: ${c.length} calls, ${avg(c.map((x) => x.in)).toFixed(0)} tokens in / ${avg(c.map((x) => x.out)).toFixed(0)} out a call, ${(avg(c.map((x) => x.ms)) / 1000).toFixed(1)} s a call (longest ${(Math.max(0, ...c.map((x) => x.ms)) / 1000).toFixed(1)} s), $${avg(c.map(cost)).toFixed(5)} a call`;
  };
  const verdicts = (v: string) => rows.filter((r) => r.note.check.verdict === v).length;
  console.log(`\n${rows.length} notes: ${verdicts('pass')} passed, ${verdicts('rewritten')} rewritten, ${verdicts('fallback')} safe notes.`);
  console.log(line(WRITER_MODEL));
  console.log(line(CHECKER_MODEL));
  console.log(`Per note (one learner, one active day): $${avg(rows.map((r) => r.cost)).toFixed(5)} on average, ${(avg(rows.map((r) => r.ms)) / 1000).toFixed(1)} s, longest ${(Math.max(...rows.map((r) => r.ms)) / 1000).toFixed(1)} s.`);
}

// ---- the trap set: does the checker catch a wrong fact, and pass a good note? ----
async function runTraps() {
  const results: { id: string; wrong: boolean; ok: boolean; sure: boolean; levelOk: boolean; problem: string | null; passed: boolean }[] = [];
  for (const t of TRAPS) {
    const input: NoteCheckInput = { kind: t.kind, learningLanguage: 'English', nativeLanguage: 'Spanish', cefr: t.cefr, word: t.word, translation: t.translation, lines: t.lines, example: t.example, second: t.second ?? null };
    let v;
    try {
      v = NoteCheckSchema.parse(await checker.check(input));
    } catch (e) {
      console.error(`  ${t.id}: the checker failed (${e instanceof Error ? e.message : e}): counted as not passed`);
      v = { ok: false, sure: false, levelOk: true, problem: 'checker failed' };
    }
    const passed = v.ok && v.levelOk && (t.kind !== 'origin' || v.sure); // the rule of src/kai/note-make.ts
    results.push({ id: t.id, wrong: t.wrong, ...v, passed });
    console.log(`${t.wrong ? 'WRONG' : 'good '} ${t.id.padEnd(28)} → ${passed ? 'shown' : 'stopped'}${v.problem ? `  (${v.problem})` : ''}`);
  }
  writeFileSync(`${OUT}/note-traps.json`, JSON.stringify(results, null, 2));
  const wrong = results.filter((r) => r.wrong);
  const good = results.filter((r) => !r.wrong);
  console.log(`\nWrong notes stopped: ${wrong.filter((r) => !r.passed).length} of ${wrong.length} (bar: 16 of 20). Good notes shown: ${good.filter((r) => r.passed).length} of ${good.length} (bar: 17 of 20).`);
  const let_through = wrong.filter((r) => r.passed).map((r) => r.id);
  if (let_through.length) console.log(`Wrong facts the check let through: ${let_through.join(', ')}`);
  const c = calls;
  console.log(`${c.length} checker calls, ${(c.reduce((s, x) => s + x.in, 0) / c.length).toFixed(0)} tokens in / ${(c.reduce((s, x) => s + x.out, 0) / c.length).toFixed(0)} out a call, $${c.reduce((s, x) => s + cost(x), 0).toFixed(3)} in all.`);
}

// ---- a judge of another company reads the notes that were shown ----
async function runJudge() {
  const OPENAI = process.env.OPENAI_API_KEY;
  if (!OPENAI) throw new Error('OPENAI_API_KEY is not set');
  const rows: Row[] = JSON.parse(readFileSync(`${OUT}/notes.json`, 'utf8'));
  const scores: any[] = [];
  for (const r of rows.filter((x) => x.note.check.verdict !== 'fallback')) {
    const system = `You are a strict, expert teacher of English as a foreign language. You judge one short note a tutor app shows a learner about a word they learned. Answer with JSON only: {"true": boolean, "wrongFact": string | null, "short": 1-5, "levelFit": 1-5, "useful": 1-5}. "true": every claim about English in the note and its example sentence is correct (a small simplification is fine; a false or misleading claim is not). "wrongFact": the false claim, or null. "short": 5 = very brief. "levelFit": 5 = a learner at this CEFR level reads it easily. "useful": 5 = a learner really gains something new.`;
    const user = `Learner: CEFR ${r.cefr}, speaks ${NATIVES[r.native]!.name}. Their word: "${r.note.word.word}" (${r.note.word.translation}). Kind of note: ${r.kind}.\nThe note:\n${r.note.lines.map((l) => `- ${l.text}`).join('\n')}\nExample: ${r.note.example?.text ?? ''}${r.note.second ? `\nThe other word it teaches: ${r.note.second.word} (${r.note.second.translation}), example: ${r.note.second.example}` : ''}`;
    const res = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { authorization: `Bearer ${OPENAI}`, 'content-type': 'application/json' }, body: JSON.stringify({ model: 'gpt-6.2-astra', messages: [{ role: 'system', content: system }, { role: 'user', content: user }], response_format: { type: 'json_object' }, reasoning_effort: 'low' }) });
    if (!res.ok) throw new Error(`the judge answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const j: any = await res.json();
    const s = JSON.parse(j.choices[0].message.content);
    scores.push({ learner: r.learner, native: r.native, kind: r.kind, word: r.note.word.word, ...s });
    console.log(`${r.learner} ${r.native} ${r.kind.padEnd(15)} true ${String(s.true).padEnd(5)} short ${s.short} level ${s.levelFit} useful ${s.useful}${s.wrongFact ? `  WRONG: ${s.wrongFact}` : ''}`);
  }
  writeFileSync(`${OUT}/notes-judged.json`, JSON.stringify(scores, null, 2));
  const avg = (k: string) => (scores.reduce((a, s) => a + Number(s[k] ?? 0), 0) / scores.length).toFixed(2);
  console.log(`\n${scores.length} notes judged by gpt-6.2-astra: ${scores.filter((s) => s.true === false).length} with a wrong fact (bar: at most 2 of 80), short ${avg('short')}, level-fit ${avg('levelFit')} (bar: 4.0), useful ${avg('useful')}.`);
}

const mode = process.argv[2];
if (mode === 'notes') await runNotes();
else if (mode === 'traps') await runTraps();
else if (mode === 'judge') await runJudge();
else throw new Error('say notes, traps or judge');
