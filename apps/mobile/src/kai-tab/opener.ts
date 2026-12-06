import type { KaiChoice, KaiMessage, KaiOpener } from '@/api/client';

// Contract 13a: the day's opener joins the chat. Lines of an old opener that was never answered go (`removed`);
// lines already on screen are not shown twice. `choices`: the buttons on Kai's last line of the opener.
export function withOpener<L extends { id: string }>(lines: L[], answer: KaiOpener) {
  const gone = new Set(answer.removed);
  const kept = gone.size ? lines.filter((l) => !gone.has(l.id)) : lines;
  const have = new Set(kept.map((l) => l.id));
  const fresh = answer.messages.filter((m) => !have.has(m.id));
  const choices = (answer.messages.at(-1) as (KaiMessage & { choices?: KaiChoice[] }) | undefined)?.choices ?? [];
  return { lines: kept, fresh, choices };
}
