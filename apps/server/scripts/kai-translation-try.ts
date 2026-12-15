// Real AI check for the Kai chat with the translation switch on (2026-12-15, Hamid's screenshot: a Persian learner who
// added "a bug" and asked for an example). A whole turn runs (`kaiTurn`: the model, then the checks in code), so the
// output is what the learner reads: each bubble and each tap option with the switch on.
// Run from apps/server: ANTHROPIC_API_KEY=... npx tsx scripts/kai-translation-try.ts [languages, default fa,es,ar] [runs, default 3] [--raw]
import { kaiTurn, type KaiMessage, type KaiStore, type KaiTurnToSave, type TabTurn } from '../src/kai/chat.js';
import { endOptions } from '../src/kai/options.js';
import { ENGLISH_SCRIPT, scriptReader } from '../src/kai/script.js';
import { claudeKaiChat } from '../src/llm/claude.js';

const key = process.env.ANTHROPIC_API_KEY;
if (!key) throw new Error('ANTHROPIC_API_KEY is not set');
const [codes = 'fa,es,ar', times = '3'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const raw = process.argv.includes('--raw');
const real = claudeKaiChat(key);

const MEANING: Record<string, { bug: string; ask: string; asks: string[] }> = {
  fa: { bug: 'باگ، خطا در برنامه', ask: 'می‌خوای a bug رو به کلمه‌هات اضافه کنم؟', asks: ['یک مثال نشانم بده', 'یک مثال دیگر'] },
  es: { bug: 'un error en un programa', ask: '¿Quieres añadir a bug a tus palabras?', asks: ['Muéstrame un ejemplo', 'Otro ejemplo'] },
  ar: { bug: 'خطأ في برنامج', ask: 'هل تريد إضافة a bug إلى كلماتك؟', asks: ['أعطني مثالاً', 'مثال آخر'] },
};
const at = new Date();
const line = (from: 'kai' | 'user', text: string, over: Partial<KaiMessage> = {}): KaiMessage => ({ id: crypto.randomUUID(), from, text, translation: null, options: [], opening: false, createdAt: at, ...over });

for (const code of codes.split(',')) {
  const m = MEANING[code]!;
  // The learner wants to write a sentence: every option that helps them write stays in the learned language.
  const WRITE = ['Use it in a sentence', 'Help me start the sentence', 'Give me a few ways to start'];
  const script = await scriptReader({})(code);
  for (const added of [true, false]) {
    for (const ask of [...m.asks, ...(added ? WRITE : [])]) {
      for (let run = 1; run <= Number(times); run++) {
        const card = { word: 'a bug', translation: m.bug, example: 'There is **a bug** in the app.', exampleTranslation: m.bug, addTo: 'Random Words 1', added, already: false };
        const history = [line('user', 'How do I say a fault in a program?'), line('kai', 'In coding we say **a bug** 💻'), line('kai', 'Want to add **a bug** to your words?', { translation: m.ask, word: card })];
        let saved: KaiTurnToSave | null = null;
        const kai = {
          messages: async () => history, lastOpeningAt: async () => null, userTurnsSince: async () => 0, notes: async () => [], setTranslation: async () => true,
          facts: async () => ({ name: 'Hamid', translationOn: true, words: { total: 12, reviewedLastDay: 6, dueNow: 2, sample: [] } }),
          addTurn: async (_u: string, turn: KaiTurnToSave) => ((saved = turn), { userMessage: null, messages: [] }),
        } as unknown as KaiStore;
        const profiles = { get: async () => ({ learningLanguage: 'en', nativeLanguage: code, level: 'some_basics', knownWords: 900, cefr: 'A2', goal: 'work', goalOther: null, interests: ['software'], appLanguage: 'native' }) } as never;
        const tab: TabTurn = {
          context: { manyWords: true, talk: true, ...(WRITE.includes(ask) ? { sentenceAsk: { word: 'a bug' } } : {}) },
          ending: (choices, _last, mode = 'talk') => endOptions(choices, mode === 'sentence' ? 'ask' : mode, 'mid').map((o) => ('key' in o ? { text: o.key, translation: script[o.key]!, action: null } : { text: o.text, translation: o.translation, action: null })),
          owned: async () => null, cardOf: async (word) => (added ? { cardId: 'c1', word } : null), knownOption: (text) => script[Object.keys(ENGLISH_SCRIPT).find((k) => ENGLISH_SCRIPT[k]!.toLowerCase() === text.toLowerCase()) ?? ''] ?? null,
          addLine: (w) => ({ text: `Want to add **${w}** to your words?`, translation: m.ask }),
        };
        const kaiChat = { answer: async (...a: Parameters<typeof real.answer>) => { const got = await real.answer(...a); if (raw) console.log('RAW', JSON.stringify(got)); return got; } };
        const result = await kaiTurn({ kai, profiles, kaiChat }, 'u1', ask, at, { tab });
        console.log(`\n${code} · ${added ? 'added' : 'not added'} · ${ask} (${run})${result.ok ? '' : ` FAILED ${result.error}`}`);
        const turn = saved as KaiTurnToSave | null;
        for (const l of turn?.kai ?? []) console.log(`   ${l.translation || l.text}      ⟵ ${l.text}`);
        for (const c of turn?.choices ?? []) console.log(`   [${c.translation ?? `${c.text}  (no translation)`}]      ⟵ ${c.text}`);
      }
    }
  }
}
