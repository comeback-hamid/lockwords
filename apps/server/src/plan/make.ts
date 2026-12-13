import type { PlanTailor } from '../llm/tailor-plan.js';
import { applyTailoring, SkeletonAnswerSchema } from '../llm/tailor-plan.js';
import { checkSkeleton } from './check.js';
import { placed } from './order.js';
import { finishDeck, prepareWords, type PrepareDeps } from './prepare.js';
import { drawItems } from '../decks/pictures.js';
import { writeSentence, type PlanSentenceWriter } from './sentence.js';
import { fillTexts } from './texts.js';
import type { OwnPictureDeps } from './own-pictures.js';
import { checkLevel, type LevelJudge } from './level.js';
import { journey, learnsEnglish, levelCode, templateIds, type SkeletonDeck, type Template, type TemplateReader } from './template.js';
import { draftKey, waitForDraft, type DraftWait } from './draft.js';
import { logFailure, logTiming } from '../log.js';

// Making a learner's plan (docs/product.md 7.1 step 8): make the skeleton (or pick a template and tailor it), check it,
// save it, prepare the first deck. Each step is reported as it is done (GET /v1/plan/status). The next two decks follow in the background.
// sentence: who writes the line on the plan band. None (older tests) = the built-in sentence.
// `onSkeleton`: called once the plan's decks are saved. The jobs start the decks' own pictures there (own-pictures.ts), so
// they are drawn while the first deck gets its words. It must not wait for anything: "Making your plan" never does.
// `level`: the judge of the level check (src/plan/level.ts). None (older tests) = the frequency step only.
// `draftWait`: how long a draft still being made is waited for (src/plan/draft.ts). None = about 90 s.
// `templates`: the ready plans of src/templates. None = every plan is made live by the model, English too (Hamid,
// 2026-12-08, after the blind test docs/v2/template-vs-live-2026-12-08.md). The real server passes none; the stand-in
// server (no AI key: local runs, Maestro) keeps them, because the stand-in model cannot write a real English plan.
export type MakeDeps = PrepareDeps & OwnPictureDeps & { tailor: PlanTailor; templates?: TemplateReader; sentence?: PlanSentenceWriter; onSkeleton?: (userId: string) => void; level?: LevelJudge; draftWait?: DraftWait };

export async function makePlan(deps: MakeDeps, userId: string): Promise<boolean> {
  const { plan } = deps;
  // How long each step took, in one log line at the end (faster-plan): ids and seconds only.
  const started = Date.now(), laps: Record<string, number> = {};
  let fromDraft = false; // faster-plan part 2: the skeleton was the draft made while the learner answered Kai
  let last = started;
  const lap = (name: string) => void ((laps[name] = Math.round((Date.now() - last) / 100) / 10), (last = Date.now()));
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

      // faster-plan part 2: with no template, the draft made from the profile alone (POST /v1/plan/draft) is the base,
      // and the tailoring below shapes deck 1 and the order with Kai's answers. A draft still being made is waited for;
      // a failed or stale one, or one that is not there in time, is not used: the model makes the skeleton as before.
      const draft = template ? null : await waitForDraft(plan, userId, draftKey(learner), deps.draftWait);
      fromDraft = !!draft;
      // A draft is not a template: it was never judged, and it keeps templateId null (prepare.ts judges its decks).
      const base: Template | null = template ?? (draft ? { id: 'draft', learning: learner.learningLanguage, from, to, decks: draft } : null);

      let decks: SkeletonDeck[] | null = null;
      let personalAt: number | null = null; // where the deck the model wrote for this learner is (A0–B1: a theme deck goes after the core block)
      if (base) {
        // One strong call, one more try. A wrong or failed answer never costs the learner their plan: the template (or draft) is good as it is.
        for (let attempt = 0; attempt < 2 && !decks; attempt++) {
          try {
            const tailored = applyTailoring(base, await deps.tailor.tailor({ learner, from, to, template: base }));
            decks = checkSkeleton(tailored.decks, from, { strictFirst: tailored.personal, english });
            const mine = tailored.personalAt != null ? tailored.decks[tailored.personalAt]!.title.trim() : null;
            const at = mine == null ? -1 : decks.findIndex((d) => d.title === mine);
            personalAt = at >= 0 ? at : null;
          } catch (error) {
            logFailure('tailor-plan', userId, error); // the template is used as it is
            decks = null;
            personalAt = null;
          }
        }
        lap('skeleton');
        await plan.step(userId, 'tailor');
        decks ??= checkSkeleton(base.decks, from, { english });
      } else {
        // No template for this language: the model makes the skeleton.
        const run = async () => {
          const answer = SkeletonAnswerSchema.parse(await deps.tailor.skeleton({ learner, from, to }));
          return checkSkeleton(answer.decks, from, { english });
        };
        decks = await run().catch(run);
        lap('skeleton');
        await plan.step(userId, 'tailor');
      }
      await plan.step(userId, 'check');
      // The level check (docs/v2/round-3.md part A). Template decks were judged when the template was made: here they
      // get the frequency step only (done in checkSkeleton). What a model wrote for this learner goes to the judge: the
      // tailored first deck, or every deck of a plan with no template. A slow or failed judge never stops the plan.
      // A plan with no template is judged on the decks that are made ready now (the first three): 40 calls would make
      // the learner wait too long. A plan made from a draft too: the draft was not judged, and its first three decks
      // include the tailored first deck.
      // The deck written for this learner is judged wherever it is (from A0 to B1 a theme deck sits after the core block).
      // From A2 to B1 the judge is also the teacher check (Hamid, 2026-12-13), in the same calls. At A0–A1 the plan
      // waits for no judge, as before (a Fable call would add about 5 to 12 s to "Making your plan"): deck 1 is a core
      // deck written without the theme; every later deck, the theme deck too, gets the teacher check when it is
      // prepared, in the background (prepare.ts).
      const judged = (_deck: SkeletonDeck, at: number) => (template ? at === personalAt : at < 3 || at === personalAt);
      if (deps.level && (!template || personalAt != null)) {
        const checked = await checkLevel(decks, { language: learner.learningLanguage, from, knownWords: learner.knownWords, judge: deps.level, judged });
        decks = checkSkeleton(checked.decks, from, { english });
      }
      lap('level');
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
      // faster-plan (2026-12-12): the pictures start as soon as the words have their content, while the cards are
      // checked and saved. finishDeck then draws only what is still missing, and the plan still waits for the pictures.
      let early: Promise<void> = Promise.resolve();
      const pictureDeps = deps.pictures && deps.sheetMaker ? { pictures: deps.pictures, sheetMaker: deps.sheetMaker, now: deps.now } : null;
      const onContent = pictureDeps ? (items: Parameters<typeof drawItems>[2]) => void (early = drawItems(pictureDeps, first!, items)) : undefined;
      if (!(await prepareWords(deps, userId, first, { levelDone: true, gapLater: true, onContent }))) {
        await early;
        await plan.release(first);
        throw new Error('first deck failed');
      }
      lap('first_deck_words');
      await plan.step(userId, 'first_deck');
      await early;
      await finishDeck(deps, first);
      lap('first_deck_pictures');
    } else await plan.step(userId, 'first_deck');
    await plan.step(userId, 'pictures');
    await texts;
    lap('texts');
    await plan.end(userId, 'ready');
    logTiming('make-plan', userId, { total: Math.round((Date.now() - started) / 100) / 10, ...laps, draft: fromDraft });
    return true;
  } catch (error) {
    logFailure('make-plan', userId, error);
    await plan.end(userId, 'failed').catch(() => {});
    return false;
  }
}
