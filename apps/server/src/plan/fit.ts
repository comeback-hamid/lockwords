import { z } from 'zod';

import { applyChange, type ChangeDeck, type ChangeResult } from '../llm/change-plan.js';
import { instructionOf, MAX_SEEN, readVerdicts, type DeckFitMaker, type FitInput, type FitSignal } from '../llm/deck-fit.js';
import type { Learner } from './learner.js';
import type { LevelCode } from './template.js';

// b20-level-fit, the deck-fit check (design.md D8). It runs as a plan change (src/kai/plan-change.ts, `source` =
// 'first_round' or 'notice'), so saving, the level check, `keepPrepared` and Kai's card work as for "Change my plan".
// The judge sees the next 6 decks that can change; the decks it says do not fit get new words; all others are kept.

const SignalSchema = z.object({ source: z.enum(['first_round', 'notice']), sign: z.enum(['easy', 'hard']), swipes: z.array(z.object({ word: z.string(), swipe: z.string(), band: z.string().optional() })) });
// The plan change row keeps the check's data in `request` (a chat change keeps Kai's words there).
export const fitRequest = (signal: FitSignal) => JSON.stringify({ fit: signal });
export function readFitRequest(request: string): FitSignal | null {
  try {
    const parsed = SignalSchema.safeParse((JSON.parse(request) as { fit?: unknown })?.fit);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export type FitChangeInput = { learner: Learner; from: LevelCode; to: LevelCode; signal: FitSignal; decks: ChangeDeck[]; fixed: string[]; taken: readonly string[]; english?: boolean };
const WriteSchema = z.object({ decks: z.array(z.object({ add: z.array(z.unknown()).nullish(), spares: z.array(z.unknown()).nullish() })) });

// The judge (one more try when it fails), then one writer call for the decks that change. A failure throws: the plan
// change fails and nothing changes. All decks fit: every deck is kept and the summary is empty (kept = decks seen).
export async function fitChange(maker: DeckFitMaker, o: FitChangeInput): Promise<ChangeResult> {
  const seen = o.decks.slice(0, MAX_SEEN);
  const input: FitInput = { learner: o.learner, from: o.from, to: o.to, signal: o.signal, decks: seen, fixed: o.fixed };
  let raw: unknown;
  for (let attempt = 0; ; attempt++) {
    try {
      raw = await maker.judge(input);
      break;
    } catch (error) {
      if (attempt >= 1) throw error;
    }
  }
  const verdicts = readVerdicts(raw, seen);
  const keepAll = (): ChangeResult => ({ decks: o.decks.map((d) => ({ kind: 'keep', id: d.id })), adds: [], summary: { added: [], harder: [], changed: [], removed: [], easier: [], kept: seen.length } });
  if (verdicts.length === 0) return keepAll();

  const group = verdicts.map((v) => ({ deck: seen[v.deck - 1]!, harder: v.verdict === 'harder', instruction: instructionOf(v) }));
  const request = o.signal.sign === 'easy' ? 'The first words felt easy. Change only the decks that do not fit.' : 'The first words felt hard. Change only the decks that do not fit.';
  const written = WriteSchema.parse(await maker.write({ learner: o.learner, from: o.from, to: o.to, request, decks: seen, fixed: o.fixed }, group));
  if (written.decks.length !== group.length) throw new Error('the writer answered for other decks');
  // Only the judge's words leave, and never more words come than left.
  const edit = verdicts.map((v, i) => ({ deck: v.deck, harder: v.verdict === 'harder', drop: v.out, add: (written.decks[i]!.add ?? []).slice(0, v.out.length), spares: written.decks[i]!.spares ?? [] }));
  let result: ChangeResult;
  try {
    result = applyChange({ decks: o.decks, from: o.from, taken: o.taken, english: o.english }, { edit });
  } catch (error) {
    if (error instanceof Error && error.message === 'nothing changed') return keepAll();
    throw error;
  }
  const edited = new Set(result.decks.filter((s) => s.kind === 'edit').map((s) => s.id));
  const easier = verdicts.filter((v) => v.verdict === 'easier' && edited.has(seen[v.deck - 1]!.id)).map((v) => result.decks.find((s) => s.id === seen[v.deck - 1]!.id)).flatMap((s) => (s?.kind === 'edit' ? [s.deck.title] : []));
  result.summary = { ...result.summary, easier, kept: seen.filter((d) => !edited.has(d.id)).length };
  return result;
}
