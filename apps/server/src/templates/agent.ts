// The template agent's loop: write → code checks + two judges → a chief judge decides → the writer fixes → again.
// The models come in from outside (models.ts for the real ones), so the tests run the loop with fakes.
import { checkTemplate, normalize, type Problem } from './checks.js';
import type { FixNote, Report } from './prompts.js';
import { templateId, type Deck, type Journey, type Template } from './shape.js';

export type Fix = FixNote;
export type Outline = { title: string; situation: string }[];
export type Writer = {
  outline(j: Journey): Promise<Outline>;
  // The decks at `indexes` of the outline. `used` = every item and spare written so far.
  decks(j: Journey, outline: Outline, indexes: number[], used: string[]): Promise<Deck[]>;
  // The decks named in `fixes`, written again in full.
  fix(j: Journey, template: Template, fixes: Fix[]): Promise<{ index: number; deck: Deck }[]>;
};
export type Judge = { name: string; judge(j: Journey, template: Template): Promise<Report> };
export type Chief = { decide(j: Journey, template: Template, problems: Problem[], reports: { name: string; report: Report }[]): Promise<{ fixes: Fix[]; notes: string }> };

export type Parts = { writer: Writer; judges: [Judge, Judge]; chief: Chief; work?: WorkStore; log?: (line: string) => void; rounds?: number; judgeOnly?: boolean }; // rounds: fewer than MAX_ROUNDS, for a cheaper second pass over a finished file. judgeOnly: one judging, nothing is changed
// `history`: every judging in full (both reports and the fix list), for the judging file next to the template.
export type Judging = { round: number; score: number; pass: boolean; problems: Problem[]; reports: { name: string; report: Report }[]; fixes: Fix[]; notes: string };
export type Result = { template: Template; problems: Problem[]; history: Judging[] };

export const MAX_ROUNDS = 3;
export const PASS_SCORE = 85;
const BATCH = 10; // decks per writer call
const REPAIR_TRIES = 3;
const short = (s: string, n = 500) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

// A code problem is always a "must" fix. A problem of the whole template goes to the first deck that can carry it.
const asFix = (p: Problem): Fix => ({ deck: p.deck ?? 0, severity: 'must', what: p.text });

// Save points: a run that stops (a provider is down, no credits, the Mac sleeps) goes on from here the next time.
export type Work = { outline: Outline; decks: Deck[] };
export type WorkStore = { load(): Work | null; save(work: Work): void };

// The outline and every deck, 10 decks per call. Goes on from the save point when there is one.
export async function writeDecks(j: Journey, { writer, work, log = () => {} }: Pick<Parts, 'writer' | 'work' | 'log'>): Promise<Work> {
  let w = work?.load() ?? null;
  if (!w) {
    w = { outline: await writer.outline(j), decks: [] };
    work?.save(w);
    log(`outline: ${w.outline.length} decks`);
  } else log(`from the save point: ${w.decks.length} of ${w.outline.length} decks are written`);
  const { outline, decks } = w;
  for (let start = decks.length; start < outline.length; start += BATCH) {
    const indexes = outline.slice(start, start + BATCH).map((_, i) => start + i);
    const used = decks.flatMap((d) => [...d.items, ...d.spares].map((x) => x.text));
    const written = await writer.decks(j, outline, indexes, used);
    if (written.length !== indexes.length) throw new Error(`the writer gave ${written.length} decks, asked for ${indexes.length}`);
    decks.push(...written);
    work?.save(w);
    log(`decks ${start + 1} to ${start + indexes.length} written`);
  }
  return w;
}

const afterNotes = (applied: number, repairs: number) => [
  ...(applied ? [`After the last judging its ${applied} "must" fix${applied === 1 ? ' was' : 'es were'} made; the result was not judged again.`] : []),
  ...(repairs ? [`${repairs} repair${repairs === 1 ? '' : 's'} of code-check problems after the last judging.`] : []),
];

// The last step for a template: make the given "must" fixes once, then the code checks must pass (a few tries on those alone).
// Puts the writer's fixed decks back. A deck nobody asked for stays. So does a deck handed back under the wrong number
// (the real en-a2-b1 run: five decks came back as copies of their neighbours): a fixed deck must still be that deck,
// by its title or by at least 30 % of its items.
function putBack(template: Template, fixes: Fix[], fixed: { index: number; deck: Deck }[], log: (line: string) => void) {
  const asked = new Set(fixes.map((f) => f.deck));
  for (const { index, deck } of fixed) {
    const now = template.decks[index];
    if (!now || !asked.has(index)) continue;
    const had = new Set(now.items.map((i) => normalize(i.text)));
    const kept = deck.items.filter((i) => had.has(normalize(i.text))).length;
    if (normalize(deck.title) !== normalize(now.title) && kept < now.items.length * 0.3) {
      log(`deck ${index + 1}: the fixed deck is another deck ("${deck.title}"), not used`);
      continue;
    }
    template.decks[index] = deck;
  }
}

export async function finishTemplate(j: Journey, template: Template, musts: Fix[], { writer, work, log = () => {} }: Pick<Parts, 'writer' | 'work' | 'log'>): Promise<{ problems: Problem[]; applied: number; repairs: number }> {
  const apply = async (fixes: Fix[]) => {
    putBack(template, fixes, await writer.fix(j, template, fixes), log);
    work?.save({ outline: template.decks.map((d) => ({ title: d.title, situation: d.situation })), decks: template.decks });
  };
  const inRange = musts.filter((f) => f.deck >= 0 && f.deck < template.decks.length);
  if (inRange.length) {
    await apply(inRange);
    log(`${inRange.length} "must" fixes of the last judging made`);
  }
  let problems = checkTemplate(template);
  let repairs = 0;
  while (problems.length > 0 && repairs < REPAIR_TRIES) {
    repairs++;
    await apply(problems.map(asFix));
    problems = checkTemplate(template);
    log(`repair ${repairs}: ${problems.length} code problems left`);
  }
  return { problems, applied: inRange.length, repairs };
}

// For a template file made before: makes the "must" fixes its last judging left, and says so in `judged.notes`.
export async function polishTemplate(j: Journey, template: Template, last: Judging, parts: Pick<Parts, 'writer' | 'work' | 'log'>): Promise<{ template: Template; problems: Problem[] }> {
  const copy = structuredClone(template);
  const { problems, applied, repairs } = await finishTemplate(j, copy, last.fixes.filter((f) => f.severity === 'must'), parts);
  copy.judged.notes = [copy.judged.notes, ...afterNotes(applied, repairs)].join(' | ');
  return { template: copy, problems };
}

export async function makeTemplate(j: Journey, { writer, judges, chief, work, log = () => {}, rounds: maxRounds = MAX_ROUNDS, judgeOnly = false }: Parts, start?: Template): Promise<Result> {
  // `start` = a template made before: its decks are judged and fixed again, nothing is written from zero.
  const { outline, decks } = start ? { outline: start.decks.map((d) => ({ title: d.title, situation: d.situation })), decks: structuredClone(start.decks) } : await writeDecks(j, { writer, work, log });

  const template: Template = { id: templateId(j), learning: j.learning, from: j.from, to: j.to, focus: j.focus, decks, judged: { by: judges.map((x) => x.name), score: 0, rounds: 1, passed: false, notes: '' } };
  const applyFixes = async (fixes: Fix[]) => {
    putBack(template, fixes, await writer.fix(j, template, fixes), log);
    work?.save({ outline, decks: template.decks });
  };

  type Verdict = { problems: Problem[]; reports: { name: string; report: Report }[]; fixes: Fix[]; score: number; judgesOk: boolean; pass: boolean; notes: string };
  const judgeOnce = async (): Promise<Verdict> => {
    const problems = checkTemplate(template);
    const reports = await Promise.all(judges.map(async (x) => ({ name: x.name, report: await x.judge(j, template) })));
    const decided = await chief.decide(j, template, problems, reports);
    const inRange = decided.fixes.filter((f) => f.deck >= 0 && f.deck < template.decks.length);
    const fixes = [...problems.map(asFix), ...inRange];
    const score = Math.round(reports.reduce((sum, r) => sum + r.report.score, 0) / reports.length);
    const judgesOk = !inRange.some((f) => f.severity === 'must') && score >= PASS_SCORE;
    return { problems, reports, fixes, score, judgesOk, pass: judgesOk && problems.length === 0, notes: decided.notes };
  };

  let verdict!: Verdict;
  const history: Judging[] = [];
  const keep = (round: number) => history.push({ round, score: verdict.score, pass: verdict.pass, problems: verdict.problems, reports: verdict.reports, fixes: verdict.fixes, notes: verdict.notes });
  let rounds = 0;
  let changedSince = false; // changed after the last judging
  while (rounds < Math.min(maxRounds, MAX_ROUNDS)) {
    rounds++;
    verdict = await judgeOnce();
    keep(rounds);
    changedSince = false;
    log(`round ${rounds}: scores ${verdict.reports.map((r) => r.report.score).join(' and ')}, ${verdict.problems.length} code problems, ${verdict.fixes.filter((f) => f.severity === 'must').length} must and ${verdict.fixes.filter((f) => f.severity === 'should').length} should fixes${verdict.pass ? ' → pass' : ''}`);
    if (verdict.pass || verdict.fixes.length === 0 || judgeOnly) break; // nothing to fix: judging again would change nothing
    await applyFixes(verdict.fixes);
    changedSince = true;
  }
  if (changedSince) {
    verdict = await judgeOnce();
    keep(rounds + 1); // the truth about the file we keep; no more fixes from the judges after this
    log(`after round ${rounds}: scores ${verdict.reports.map((r) => r.report.score).join(' and ')}${verdict.pass ? ' → pass' : ' → not passed'}`);
  }

  // "Must" fixes of the last judging are not left in the file. They are made once, with no new judging after them.
  const { problems, applied, repairs } = await finishTemplate(j, template, verdict.pass || judgeOnly ? [] : verdict.fixes.filter((f) => f.severity === 'must'), { writer, work, log });

  template.judged = {
    by: judges.map((x) => x.name),
    score: verdict.score,
    rounds,
    passed: verdict.judgesOk && problems.length === 0,
    notes: [short(verdict.notes), ...verdict.reports.map((r) => short(`${r.name} (${r.report.score}): ${r.report.summary}`)), ...afterNotes(applied, repairs)].filter(Boolean).join(' | '),
  };
  return { template, problems, history };
}
