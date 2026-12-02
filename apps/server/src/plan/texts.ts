import type { LearnerPlanStore } from '../db/plan.js';
import { languageName } from '../llm/make-deck.js';
import { checkTexts, type PlanTexts } from '../llm/plan-texts.js';

// The plan in the learner's own language (docs/product.md 7.6): the sentence on the band and the name of every deck.
// Looks at what is missing and makes it with one cheap call. Safe to call often: nothing missing = no call, and only
// one caller a minute gets to try (`claimTexts`). It runs when a plan is made, and again whenever the plan is looked
// at, so a plan made before this rule, a failed try and a deck Kai added later are all filled in by themselves.
export type TextsDeps = { plan: LearnerPlanStore; texts?: PlanTexts };

export async function fillTexts(deps: TextsDeps, userId: string): Promise<boolean> {
  const { plan, texts } = deps;
  if (!texts) return false;
  const [learner, status] = await Promise.all([plan.learner(userId), plan.status(userId)]);
  if (!learner || !status) return false;
  if (languageName(learner.learningLanguage) === languageName(learner.nativeLanguage)) return false; // nothing to translate
  // Single-word decks have a name the app makes ("Random words · December"), not one of ours.
  const nameless = (await plan.decks(userId)).filter((d) => d.kind !== 'random' && !d.titleTranslation?.trim() && d.title.trim());
  const sentence = !status.sentenceNative && status.sentence.trim() ? status.sentence : null;
  if (!nameless.length && !sentence) return false;
  if (!(await plan.claimTexts(userId))) return false;
  const input = { learningLanguage: learner.learningLanguage, nativeLanguage: learner.nativeLanguage, sentence, titles: nameless.map((d) => d.title) };
  const made = checkTexts(input, await texts.translate(input));
  await plan.saveTexts(userId, {
    sentenceNative: made.sentence,
    titles: nameless.flatMap((d, i) => (made.titles[i] ? [{ id: d.id, title: d.title, titleTranslation: made.titles[i]! }] : [])),
  });
  return true;
}
