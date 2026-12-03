import type { PlanTailor } from '../llm/tailor-plan.js';
import { applyTailoring, SkeletonAnswerSchema } from '../llm/tailor-plan.js';
import { checkSkeleton } from './check.js';
import { placed } from './order.js';
import { finishDeck, prepareWords, type PrepareDeps } from './prepare.js';
import { writeSentence, type PlanSentenceWriter } from './sentence.js';
import { fillTexts } from './texts.js';
import type { OwnPictureDeps } from './own-pictures.js';
import { journey, levelCode, templateIds, type SkeletonDeck, type TemplateReader } from './template.js';
import { logFailure } from '../log.js';

// Making a learner's plan (docs/product.md 7.1 step 8): pick the template, tailor it, check it, save it, prepare the
// first deck. Each step is reported as it is done (GET /v1/plan/status). The next two decks follow in the background.
// sentence: who writes the line on the plan band. None (older tests) = the built-in sentence.
// `onSkeleton`: called once the plan's decks are saved. The jobs start the decks' own pictures there (own-pictures.ts), so
// they are drawn while the first deck gets its words. It must not wait for anything: "Making your plan" never does.
export type MakeDeps = PrepareDeps & OwnPictureDeps & { tailor: PlanTailor; templates: TemplateReader; sentence?: PlanSentenceWriter; onSkeleton?: (userId: string) => void };

export async function makePlan(deps: MakeDeps, userId: string): Promise<boolean> {
  const { plan } = deps;
  try {
    const learner = await plan.learner(userId);
    if (!learner) throw new Error('no profile');
    // A try that failed after the skeleton was saved keeps it: only the first deck is still to do.
    let first = placed(await plan.decks(userId)).find((d) => d.kind === 'plan')?.id;
    if (first) {
      for (const step of ['pick', 'tailor', 'check'] as const) await plan.step(userId, step);
    } else {
      const { from, to } = journey(levelCode(learner));
      const template = deps.templates(templateIds(learner));
      await plan.step(userId, 'pick');
      // The sentence on the band is written apart from the tailoring, and at the same time: its writer never sees what
      // the learner wants to learn first (docs/v2/round-2.md part 8). It never throws.
      const written = writeSentence(deps.sentence, learner, from, to, userId);

      let decks: SkeletonDeck[] | null = null;
      if (template) {
        // One strong call, one more try. A wrong or failed answer never costs the learner their plan: the template is good as it is.
        for (let attempt = 0; attempt < 2 && !decks; attempt++) {
          try {
            const tailored = applyTailoring(template, await deps.tailor.tailor({ learner, from, to, template }));
            decks = checkSkeleton(tailored.decks, from, { strictFirst: tailored.personal });
          } catch (error) {
            logFailure('tailor-plan', userId, error); // the template is used as it is
            decks = null;
          }
        }
        await plan.step(userId, 'tailor');
        decks ??= checkSkeleton(template.decks, from);
      } else {
        // No template for this language: the model makes the skeleton.
        const run = async () => {
          const answer = SkeletonAnswerSchema.parse(await deps.tailor.skeleton({ learner, from, to }));
          return checkSkeleton(answer.decks, from);
        };
        decks = await run().catch(run);
        await plan.step(userId, 'tailor');
      }
      await plan.step(userId, 'check');
      [first] = await plan.saveSkeleton(userId, { templateId: template?.id ?? null, ...(await written), cefr: from.toUpperCase(), decks });
      deps.onSkeleton?.(userId);
    }

    if (!first) throw new Error('no first deck');
    // The sentence and the deck names in the learner's own language, while the first deck is prepared. The plan never
    // waits long for them and never fails for them: what is missing is made the next time the plan is read.
    const texts = fillTexts(deps, userId).catch(() => false);
    // The first deck is prepared here, not in its own job, so the steps can say how far it is. Nobody else prepares a
    // deck while the plan is being made, so a deck left "preparing" by a try that died is ours to finish.
    const state = (await plan.decks(userId)).find((d) => d.id === first)?.state;
    if (state !== 'ready') {
      await plan.claim(first, true);
      if (!(await prepareWords(deps, userId, first))) {
        await plan.release(first);
        throw new Error('first deck failed');
      }
      await plan.step(userId, 'first_deck');
      await finishDeck(deps, first);
    } else await plan.step(userId, 'first_deck');
    await plan.step(userId, 'pictures');
    await texts;
    await plan.end(userId, 'ready');
    return true;
  } catch (error) {
    logFailure('make-plan', userId, error);
    await plan.end(userId, 'failed').catch(() => {});
    return false;
  }
}
