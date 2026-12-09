import type { PlanTailor } from '../llm/tailor-plan.js';
import { applyTailoring, SkeletonAnswerSchema } from '../llm/tailor-plan.js';
import { checkSkeleton } from './check.js';
import { placed } from './order.js';
import { finishDeck, prepareWords, type PrepareDeps } from './prepare.js';
import { writeSentence, type PlanSentenceWriter } from './sentence.js';
import { fillTexts } from './texts.js';
import type { OwnPictureDeps } from './own-pictures.js';
import { checkLevel, type LevelJudge } from './level.js';
import { journey, learnsEnglish, levelCode, templateIds, type SkeletonDeck, type TemplateReader } from './template.js';
import { logFailure } from '../log.js';

// Making a learner's plan (docs/product.md 7.1 step 8): make the skeleton (or pick a template and tailor it), check it,
// save it, prepare the first deck. Each step is reported as it is done (GET /v1/plan/status). The next two decks follow in the background.
// sentence: who writes the line on the plan band. None (older tests) = the built-in sentence.
// `onSkeleton`: called once the plan's decks are saved. The jobs start the decks' own pictures there (own-pictures.ts), so
// they are drawn while the first deck gets its words. It must not wait for anything: "Making your plan" never does.
// `level`: the judge of the level check (src/plan/level.ts). None (older tests) = the frequency step only.
// `templates`: the ready plans of src/templates. None = every plan is made live by the model, English too (Hamid,
// 2026-12-08, after the blind test docs/v2/template-vs-live-2026-12-08.md). The real server passes none; the stand-in
// server (no AI key: local runs, Maestro) keeps them, because the stand-in model cannot write a real English plan.
export type MakeDeps = PrepareDeps & OwnPictureDeps & { tailor: PlanTailor; templates?: TemplateReader; sentence?: PlanSentenceWriter; onSkeleton?: (userId: string) => void; level?: LevelJudge };

export async function makePlan(deps: MakeDeps, userId: string): Promise<boolean> {
  const { plan } = deps;
  try {
    const learner = await plan.learner(userId);
    if (!learner) throw new Error('no profile');
    // A try that failed after the skeleton was saved keeps it: only the first deck is still to do.
    let first = placed(await plan.decks(userId)).find((d) => d.kind === 'plan')?.id;
    if (first) {
      for (const step of ['pick', 'tailor', 'check', 'level'] as const) await plan.step(userId, step);
    } else {
      const { from, to } = journey(levelCode(learner));
      const english = learnsEnglish(learner.learningLanguage);
      const template = deps.templates?.(templateIds(learner)) ?? null;
      await plan.step(userId, 'pick');
      // The sentence on the band is written apart from the tailoring, and at the same time: its writer never sees what
      // the learner wants to learn first (docs/v2/round-2.md part 8). It never throws.
      const written = writeSentence(deps.sentence, learner, from, to, userId);

      let decks: SkeletonDeck[] | null = null;
      let personal = false; // the first deck was written by the model for this learner
      if (template) {
        // One strong call, one more try. A wrong or failed answer never costs the learner their plan: the template is good as it is.
        for (let attempt = 0; attempt < 2 && !decks; attempt++) {
          try {
            const tailored = applyTailoring(template, await deps.tailor.tailor({ learner, from, to, template }));
            decks = checkSkeleton(tailored.decks, from, { strictFirst: tailored.personal, english });
            personal = tailored.personal;
          } catch (error) {
            logFailure('tailor-plan', userId, error); // the template is used as it is
            decks = null;
          }
        }
        await plan.step(userId, 'tailor');
        decks ??= checkSkeleton(template.decks, from, { english });
      } else {
        // No template for this language: the model makes the skeleton.
        const run = async () => {
          const answer = SkeletonAnswerSchema.parse(await deps.tailor.skeleton({ learner, from, to }));
          return checkSkeleton(answer.decks, from, { english });
        };
        decks = await run().catch(run);
        await plan.step(userId, 'tailor');
      }
      await plan.step(userId, 'check');
      // The level check (docs/v2/round-3.md part A). Template decks were judged when the template was made: here they
      // get the frequency step only (done in checkSkeleton). What a model wrote for this learner goes to the judge: the
      // tailored first deck, or every deck of a plan with no template. A slow or failed judge never stops the plan.
      // A plan with no template is judged on the decks that are made ready now (the first three): 40 calls would make
      // the learner wait too long.
      const judged = (_deck: SkeletonDeck, at: number) => (template ? personal && at === 0 : at < 3);
      if (deps.level && (!template || personal)) {
        const checked = await checkLevel(decks, { language: learner.learningLanguage, from, knownWords: learner.knownWords, judge: deps.level, judged });
        decks = checkSkeleton(checked.decks, from, { english });
      }
      await plan.step(userId, 'level');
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
      // The plan judged its first decks above: the first deck is not judged again (it would only make the learner wait).
      // Its gap sentences are checked after it is saved (gapLater): the learner waits on "Making your plan".
      if (!(await prepareWords(deps, userId, first, { levelDone: true, gapLater: true }))) {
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
