// Kai chat step 1, part B (design D12): a good stop. The server counts the learner's turns after the day's note
// (`kai_openers.turns`); on the third turn Kai's answer is a closing: it answers, its last line is warm and asks
// nothing, and the one option is "Keep going". Pure rules.
import type { EndContext } from './options.js';

export const CLOSE_AT = 3; // the closing comes on this turn after the note
export const GO_ON_TURNS = -1; // the count after "Keep going": the next closing comes 4 turns later

// Is the answer to turn number `turns` a closing? `context` = how that answer ends: a sentence that still needs a
// fix gets one more turn; a line the learner has to answer (a quiz, a gap, a sentence ask) and a turn that leaves
// the chat are never a closing (the next turn is).
export function closes(turns: number, context: EndContext): boolean {
  if (context === 'ask' || context === 'moves') return false;
  return turns >= (context === 'fix' ? CLOSE_AT + 1 : CLOSE_AT);
}

// The count after this turn. goOn: the learner tapped "Keep going".
export const nextTurns = (turns: number, goOn: boolean): number => (goOn ? GO_ON_TURNS : turns + 1);

// Does a line end with a question? (Emoji, spaces and bold marks after the mark do not hide it.)
export const endsAsking = (line: string) => /[?？؟]$/.test(line.replace(/[\s*\p{Extended_Pictographic}\u{FE0F}\u{200D}]+$/u, ''));

// The lines of a closing answer: Kai's own lines when the last one asks nothing; else the fixed closing line takes
// the place of the asking line (a one-line answer keeps its line, the closing comes after it).
export function closeLines<T extends { text: string }>(lines: T[], closing: T): T[] {
  const last = lines.at(-1);
  if (!last || !endsAsking(last.text)) return lines;
  return lines.length > 1 ? [...lines.slice(0, -1), closing] : [...lines, closing];
}
