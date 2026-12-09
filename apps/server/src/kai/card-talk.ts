import type { KaiStore } from './chat.js';
import type { ScriptReader } from './script.js';

// Build 12 (95), Kai is one chat: a talk with Kai about one card (Make a sentence, a question about the word) joins the
// Kai thread, so the Kai tab shows it in order and Kai remembers it. The learner's text and Kai's lines are saved as
// they were said, with Kai's ask ("Write one sentence with …") before them when the talk about this card starts.
// Nothing here throws: a failed save never costs the learner Kai's answer.
type Said = { user: string; lines: string[]; translations?: string[] };
type Languages = { learningLanguage: string; nativeLanguage: string; chat: 'target' | 'native' };

export function createCardTalk(deps: { kai?: Pick<KaiStore, 'addTalk'>; script: ScriptReader }) {
  return async (userId: string, card: { id: string; word: string }, said: Said, languages: Languages, now: Date): Promise<void> => {
    if (!deps.kai?.addTalk) return;
    try {
      const target = languages.chat === 'target';
      const [spoken, own] = await Promise.all([deps.script(target ? languages.learningLanguage : languages.nativeLanguage), target ? deps.script(languages.nativeLanguage) : null]);
      const ask = (lines: Record<string, string>) => (lines.useItWrite ?? '').replace('{word}', card.word);
      await deps.kai.addTalk(
        userId,
        {
          source: 'card',
          cardId: card.id,
          opens: { text: ask(spoken), translation: own ? ask(own).replaceAll('**', '') : null },
          lines: [{ from: 'user', text: said.user }, ...said.lines.map((text, i) => ({ from: 'kai' as const, text, translation: said.translations?.[i] ?? null }))],
        },
        now,
      );
    } catch {
      // the talk is not in the thread; the learner still has Kai's answer
    }
  };
}
