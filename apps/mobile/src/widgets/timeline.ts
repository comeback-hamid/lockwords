import type { WidgetPlan } from '@/api/client';

// What one widget entry shows. The widget's own code can read nothing else (no network, no storage).
export type WidgetProps = {
  kind: 'word' | 'empty'; // a word · no word at all yet (no plan, or signed out)
  label?: string; // the small label over the word on the home screen: HARD WORD, REVIEW or NEW WORD
  word: string;
  meaning: string;
  look: number; // how many of the five squares are filled: 1 to 5 in a day slot, 0 to 5 at night (a night turn is not a look), 0 for the other kinds
  kai: string; // the file of Kai's pose for this look, in the folder shared with the widget; '' = no Kai (long text)
  url: string; // where a tap goes
  // The home screen widgets only (left out when there is none):
  example?: string; // the example sentence, the word marked `**like this**`
  picture?: string; // the file of the word's picture, in the shared folder
  kaiColor?: string; // the file of Kai's pose in color
  plant?: string; // V3: the file of the word's plant stage icon, drawn next to the word on every widget
  stage?: number; // V3: the word's plant stage, 0 (seed) to 5 (full bloom); the Android widget draws its own icon from it
};
export type KaiPose = 'greeting' | 'idle' | 'thinking' | 'speaking' | 'celebrate';
export type KaiFiles = Record<KaiPose, string>;
export type TimelineEntry = { date: Date; props: WidgetProps };

// Kai cannot move in a widget, so it gets a new still pose with every look: waves, rests, thinks, speaks, cheers.
const POSES: KaiPose[] = ['greeting', 'idle', 'thinking', 'speaking', 'celebrate'];
export const poseOf = (look: number): KaiPose => POSES[look - 1] ?? 'idle';

const REVIEW = 'lockwords://review';
// Why the word is on the widget (Hamid, 2026-12-23: always a word). An older server sends no kind: hard words only.
const LABELS = { hard: 'HARD WORD', review: 'REVIEW', new: 'NEW WORD' } as const;

// The lock screen widget is 160 points wide. Next to Kai, about 12 letters of the word and 14 of the meaning fit at
// full size. Longer text gets the whole width and Kai is left out (Hamid, 2026-11-25).
const WORD_FITS = 12;
const MEANING_FITS = 14;
export const roomForKai = (word: string, meaning: string) => [...word].length <= WORD_FITS && [...meaning].length <= MEANING_FITS;

// The example with the word marked for bold. Like the card in Review: the word without its article is looked for.
// Marks that are already in the sentence are taken out, so they cannot break the bold word.
export function markWord(example: string, word: string): string {
  const clean = example.replace(/[*_`~[\]\\]/g, '');
  const bare = word.replace(/^\S+\s+/, '');
  const at = bare ? clean.indexOf(bare) : -1;
  return at < 0 ? clean : `${clean.slice(0, at)}**${bare}**${clean.slice(at + bare.length)}`;
}

// What the home screen widgets need on top: Kai in color, and the saved picture of each card.
// `plants`: the file of each plant stage icon (0 = seed … 5 = full bloom), for every widget.
export type HomeExtras = { color?: KaiFiles; pictures?: Record<string, string>; plants?: Record<number, string> };

// The file of a stage's plant. Out of range counts as a seed or a full bloom, like the app (PlantStage).
const stageOf = (stage: number) => Math.min(5, Math.max(0, Math.round(stage)));
const plantOf = (plants: Record<number, string> | undefined, stage: number | undefined) =>
  stage === undefined ? {} : { stage: stageOf(stage), ...(plants?.[stageOf(stage)] ? { plant: plants[stageOf(stage)]! } : {}) };

const DAY_MS = 86_400_000;
export const DAYS_AHEAD = 7; // how far the timeline goes when the app is not opened

// The server's plan covers 48 hours. After its end the app repeats it: the same words in the same order, at the same
// times of day, until the timeline covers 7 days. So the words go on taking turns when the app is not opened
// (Hamid, 2026-12-03). The next sync replaces everything. Only whole days are repeated, so a night slot stays a
// night slot; a plan shorter than a day is not repeated. Answers when the timeline ends.
function repeatPlan(entries: TimelineEntry[], end: number): number {
  const first = entries[0]!.date.getTime();
  const period = Math.floor((end - first) / DAY_MS) * DAY_MS;
  if (period === 0) return end;
  const pattern = entries.filter((e) => e.date.getTime() >= end - period);
  const until = first + DAYS_AHEAD * DAY_MS;
  for (let k = 1; ; k++) {
    for (const e of pattern) {
      const at = e.date.getTime() + k * period;
      if (at >= until) return at;
      entries.push({ date: new Date(at), props: e.props });
    }
  }
}

// The server's plan as the widget's timeline. The server decided the words, the order and the looks.
export function toTimeline(plan: WidgetPlan, now: Date, kai: KaiFiles, home: HomeExtras = {}): TimelineEntry[] {
  const inColor = (pose: KaiPose) => (home.color?.[pose] ? { kaiColor: home.color[pose] } : {});
  if (plan.slots.length === 0 || !plan.endsAt) return [{ date: now, props: { kind: 'empty', word: 'No words yet', meaning: 'Open Lockwords', look: 0, kai: kai.idle, url: REVIEW, ...inColor('idle') } }];
  const entries: TimelineEntry[] = plan.slots.map((s) => ({
    date: new Date(s.at),
    props: { kind: 'word', label: LABELS[s.kind ?? 'hard'], word: s.word, meaning: s.translation, look: s.look, kai: roomForKai(s.word, s.translation) ? kai[poseOf(s.look)] : '', url: `${REVIEW}?first=${s.cardId}`,
      ...(s.example ? { example: markWord(s.example, s.word) } : {}),
      ...(home.pictures?.[s.cardId] ? { picture: home.pictures[s.cardId] } : {}),
      ...inColor(poseOf(s.look)),
      ...plantOf(home.plants, s.stage),
    },
  }));
  // A plan that starts later than now (an older server had no slots at night): the next word shows already, so the
  // widget is never blank.
  if (entries[0]!.date.getTime() > now.getTime()) entries.unshift({ date: now, props: entries[0]!.props });
  // The list ran out (7 days without the app): the widget keeps its last entry, so that one is a word too, never a
  // message (Hamid, 2026-12-23; before: "Open Lockwords · for your hard words").
  const end = repeatPlan(entries, new Date(plan.endsAt).getTime());
  const last = entries[entries.length - 1]!.props;
  entries.push({ date: new Date(end), props: (entries.find((e) => e.props.url !== last.url) ?? entries[0]!).props });
  return entries;
}
