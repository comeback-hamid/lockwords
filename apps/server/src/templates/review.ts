// Templates as one page for people to read: every deck with its line and its word list.
import type { Template } from './shape.js';

const LEVEL = (l: string) => l.toUpperCase();
const FOCUS = { general: 'everyday life', work: 'work', ielts: 'IELTS' } as const;

// `draft` = written but not judged yet (a save point of the make script).
export function templateReview(t: Template, draft = false): string {
  const items = t.decks.reduce((n, d) => n + d.items.length, 0);
  const lines = [
    `# ${t.learning}: ${LEVEL(t.from)} to ${LEVEL(t.to)}, ${FOCUS[t.focus]} (\`${t.id}\`)`,
    '',
    draft ? `${t.decks.length} decks, ${items} words. **Draft: written, not judged yet.** The two judges still have to check it, so some words will change.` : `${t.decks.length} decks, ${items} words. Judges' score: ${t.judged.score} of 100 after ${t.judged.rounds} round${t.judged.rounds === 1 ? '' : 's'} (${t.judged.passed ? 'passed' : 'not passed'}).`,
    '',
  ];
  t.decks.forEach((d, i) => {
    const band = (b: 'easy' | 'at_level' | 'stretch') => d.items.filter((it) => it.band === b).map((it) => it.text).join(' · ');
    lines.push(`## ${i + 1}. ${d.title}`, `*${d.situation}* (${d.items.length} words)`, '', `- **Easy:** ${band('easy')}`, `- **At level:** ${band('at_level')}`, `- **Stretch:** ${band('stretch')}`, `- **Spares (harder):** ${d.spares.map((s) => s.text).join(' · ')}`, '');
  });
  return lines.join('\n');
}

export const reviewPage = (templates: Template[], drafts: Template[] = []) =>
  ['# Lockwords V2 templates', '', 'Each template is a plan: decks in the order the learner gets them. Under each deck: its words, from easy to hard, and 5 harder spare words that replace a word the learner calls "too easy".', '', 'Templates in this file:', ...templates.map((t) => `- ${t.learning} ${LEVEL(t.from)} to ${LEVEL(t.to)}, ${FOCUS[t.focus]}: ${t.decks.length} decks`), ...drafts.map((t) => `- ${t.learning} ${LEVEL(t.from)} to ${LEVEL(t.to)}, ${FOCUS[t.focus]}: ${t.decks.length} decks (draft, not judged yet)`), '', '---', '', ...templates.map((t) => templateReview(t)), ...drafts.map((t) => templateReview(t, true))].join('\n');
