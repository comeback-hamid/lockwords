import type { TeachState } from './teach.js';

// Build 12 (95): Kai's memory. Kai is one chat (onboarding, a card's Kai button, Kai's round message and the Kai tab
// are one thread), and every turn Kai is told what it remembers: the learner's answers from the first chat, what Kai
// asked before, how the learner behaves, and what was already taught. Kai's own notes stay where they were
// (`kai_notes`, "Your notes about them" in the prompt). The store reads it (`facts` in src/db/kai.ts); here it becomes
// the lines Kai reads. Nothing here is a second memory: it is read from what the app already keeps.
export type KaiMemory = {
  now: string; // the time of the turn (ISO)
  // The answers of the onboarding chat (the profile).
  onboarding: { job: string | null; goal: string | null; targetDate: string | null; targetNote: string | null; firstWords: string | null };
  // Kai's daily messages, newest first (Kai chat step 1: the last 10, mostly word notes). read: the learner opened
  // the Kai tab while it was there. note: the kind of a word note.
  asked: { day: string; kind: string; word: string | null; answered: boolean; read?: boolean; note?: string | null }[];
  // The lines of an older note about a word the learner names now, however old.
  notesAbout?: { day: string; word: string; lines: string[] }[];
  // How the learner behaves. activeDays: review days with a swipe in the last 7. swipes: the last 7 days.
  // openers: the last 14 days (tapped / typed = how they answered). wordsAdded, decksMade: ever, of their own.
  behaviour: { activeDays: number; swipes: { gotIt: number; hard: number; tooEasy: number }; openers: { shown: number; answered: number; tapped: number; typed: number }; wordsAdded: number; decksMade: number };
  teach: TeachState; // what was taught and what the learner did (src/kai/teach.ts)
};
export const MAX_ASKED = 10;
export const MAX_NOTES_ABOUT = 2;

const KIND_NAMES: Record<string, string> = { teach_word: 'you can add your own words', teach_deck: 'you can make a deck on any topic' };
const kindName = (kind: string) => KIND_NAMES[kind] ?? kind.replace('_', ' ');

// What Kai reads. Empty when there is nothing to say.
export function memoryLines(m: KaiMemory): string[] {
  const out: string[] = [];
  const o = m.onboarding;
  const first = [
    o.job ? `what they do: ${o.job}` : null,
    o.goal ? `what they want to reach in the next months: ${o.goal}` : null,
    o.targetDate ? `their date: ${o.targetDate}${o.targetNote ? ` (${o.targetNote})` : ''}` : o.targetNote ? `their plan: ${o.targetNote}` : null,
    o.firstWords ? `what they wanted to learn first: ${o.firstWords}` : null,
  ].filter((l): l is string => l !== null);
  if (first.length) out.push(`From your first chat with them (onboarding): ${first.join('; ')}.`);
  const seen = (a: KaiMemory['asked'][number]) => (a.answered ? 'answered' : a.read === undefined ? 'not answered' : a.read ? 'read, not answered' : 'not read');
  const what = (a: KaiMemory['asked'][number]) => (a.kind === 'note' ? `a note${a.note ? ` (${a.note.replace('_', ' ')})` : ''}` : kindName(a.kind));
  if (m.asked.length) out.push(`Your daily messages to them before (newest first): ${m.asked.map((a) => `${a.day} ${what(a)}${a.word ? ` about "${a.word}"` : ''} (${seen(a)})`).join('; ')}. Do not teach or ask the same thing again soon.`);
  for (const n of m.notesAbout ?? []) out.push(`On ${n.day} you gave them this note about "${n.word}": ${n.lines.map((l) => `"${l}"`).join(' ')} They may mean it now.`);
  const b = m.behaviour;
  const swipes = b.swipes.gotIt + b.swipes.hard + b.swipes.tooEasy;
  const how: string[] = [`they practiced on ${b.activeDays} of the last 7 days`];
  if (swipes) how.push(`of ${swipes} swipes this week ${b.swipes.gotIt} were Got it, ${b.swipes.hard} Hard and ${b.swipes.tooEasy} Too easy`);
  if (b.openers.shown) how.push(`they answered ${b.openers.answered} of your last ${b.openers.shown} openers${b.openers.answered ? ` (${b.openers.tapped} by tapping, ${b.openers.typed} by writing)` : ''}`);
  how.push(`they added ${b.wordsAdded} word${b.wordsAdded === 1 ? '' : 's'} of their own and made ${b.decksMade} deck${b.decksMade === 1 ? '' : 's'} of their own`);
  out.push(`How they behave: ${how.join('; ')}.`);
  // What follows from it, in one short line each.
  if (swipes >= 10 && b.swipes.hard / swipes >= 0.4) out.push(`Many words feel hard for them right now: be encouraging, and offer help with a hard word.`);
  if (swipes >= 10 && b.swipes.tooEasy / swipes >= 0.4) out.push(`Many words are too easy for them: you can challenge them a bit more.`);
  if (b.activeDays <= 1 && swipes > 0) out.push(`They practice on few days: be glad they are here, never blame them.`);
  if (b.openers.shown >= 3 && b.openers.answered === 0) out.push(`They rarely answer your openers: keep your lines short and light.`);
  else if (b.openers.typed > b.openers.tapped) out.push(`They like to write: open questions work well.`);
  else if (b.openers.tapped > b.openers.typed) out.push(`They mostly tap: give options to tap.`);
  return out.length ? [`What you remember about them (use it to talk better; never read it back as a list):`, ...out.map((l) => `- ${l}`)] : [];
}
