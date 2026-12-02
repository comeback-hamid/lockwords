// Makes plan templates with the real models: Claude writes, a second Claude call and OpenAI judge, up to 3 rounds.
// How it works and how to add a template: src/templates/README.md.
// A run that stops keeps its work in templates/work/<id>.json (not in git); the next run of the same id goes on from there.
//
// Run from apps/server, with the keys in the environment (never print them):
//   set -a; . ~/.config/lockwords/secrets.env; set +a
//   npx tsx scripts/templates-make.ts en-b1-b2-work          one of the nine
//   npx tsx scripts/templates-make.ts all                    every one that has no file yet
//   npx tsx scripts/templates-make.ts es-a1-a2 Spanish       a new journey: <code>-<from>-<to>[-work|-ielts] and the language's name
//   add --again to start from zero and write over a file that is already there
//   add --continue to judge and fix the file that is there again (nothing is written from zero; much cheaper)
//   add --rounds N (1 to 3) for fewer rounds than 3, for example with --continue
//   add --judge-only to judge the file that is there once and write the new score; no word is changed
//   add --polish to make the "must" fixes that the last judging of a finished file left (no new judging; only Claude is used)
//   add --write-only to write the decks and stop before the judges (only Claude is used; the next run goes on from there)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { makeTemplate, polishTemplate, writeDecks, type Judging, type Work, type WorkStore } from '../src/templates/agent.js';
import { CLAUDE_MODEL, claudeAsk, Meter, modelChief, modelJudge, modelWriter, OPENAI_MODEL, openaiAsk } from '../src/templates/models.js';
import { FOCUSES, JOURNEYS, LEVELS, TemplateSchema, templateId, type Focus, type Journey, type Level } from '../src/templates/shape.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'templates');
const roundsAt = process.argv.indexOf('--rounds');
const rounds = roundsAt > 0 ? Number(process.argv[roundsAt + 1]) : undefined;
const args = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--rounds');
const fresh = process.argv.includes('--again');
const more = process.argv.includes('--continue');
const writeOnly = process.argv.includes('--write-only');
const polish = process.argv.includes('--polish');
const judgeOnly = process.argv.includes('--judge-only');
const over = fresh || more || polish || judgeOnly; // may write over a file that is there

function journeyFor(id: string, learning?: string): Journey {
  const known = JOURNEYS.find((j) => templateId(j) === id);
  if (known) return known;
  const [code, from, to, focus = 'general'] = id.split('-');
  if (!learning || !code || !LEVELS.includes(from as Level) || !LEVELS.includes(to as Level) || !FOCUSES.includes(focus as Focus)) throw new Error(`"${id}" is not one of the nine. For a new journey give <code>-<from>-<to>[-work|-ielts] and the language's name.`);
  return { code, learning, from: from as Level, to: to as Level, focus: focus as Focus };
}

const journeys = args[0] === 'all' ? JOURNEYS.filter((j) => over || !existsSync(join(dir, `${templateId(j)}.json`))) : args[0] ? [journeyFor(args[0], args[1])] : [];
if (journeys.length === 0) throw new Error('Nothing to make. Give a template id or "all" (see the top of this file).');
const anthropic = process.env.ANTHROPIC_API_KEY;
const openai = process.env.OPENAI_API_KEY ?? '';
if (!anthropic || (!openai && !writeOnly && !polish)) throw new Error('ANTHROPIC_API_KEY and OPENAI_API_KEY must be set');

mkdirSync(join(dir, 'work'), { recursive: true });
mkdirSync(join(dir, 'judging'), { recursive: true });
writeFileSync(join(dir, 'work', '.gitignore'), '*\n');

// The save point of one template. An empty one (`null`) means: nothing is in progress.
function workStore(id: string): WorkStore & { clear(): void } {
  const file = join(dir, 'work', `${id}.json`);
  let ignore = fresh; // --again: do not read what an older run left
  return {
    load: () => (!ignore && existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Work | null) : null),
    save: (w) => ((ignore = false), writeFileSync(file, JSON.stringify(w))),
    clear: () => writeFileSync(file, 'null'),
  };
}

let failed = false;
for (const j of journeys) {
  const id = templateId(j);
  const file = join(dir, `${id}.json`);
  if (existsSync(file) && !over) {
    console.log(`${id}: the file is there already (use --again or --continue)`);
    continue;
  }
  const meter = new Meter();
  const claude = claudeAsk(anthropic, meter);
  const writer = modelWriter(claude);
  const work = workStore(id);
  const started = Date.now();
  const log = (line: string) => console.log(`${id} [${Math.round((Date.now() - started) / 60_000)} min, $${meter.dollars.toFixed(2)}] ${line}`);
  try {
    if (writeOnly) {
      const w = await writeDecks(j, { writer, work, log });
      log(`written, not judged yet: ${w.decks.length} decks, ${w.decks.reduce((n, d) => n + d.items.length, 0)} items`);
      continue;
    }
    if (polish) {
      const history = (JSON.parse(readFileSync(join(dir, 'judging', `${id}.json`), 'utf8')) as { history: Judging[] }).history;
      const { template, problems } = await polishTemplate(j, TemplateSchema.parse(JSON.parse(readFileSync(file, 'utf8'))), history.at(-1)!, { writer, log });
      for (const p of problems) console.log(`  code problem: ${p.text}`);
      if (problems.length) failed = true;
      else writeFileSync(file, JSON.stringify(template, null, 2) + '\n');
      log(problems.length ? 'NOT saved: code problems are left' : `saved ${file}`);
      continue;
    }
    const before = (more || judgeOnly) && existsSync(file) ? TemplateSchema.parse(JSON.parse(readFileSync(file, 'utf8'))) : undefined;
    const { template, problems, history } = await makeTemplate(j, { writer, judges: [modelJudge(CLAUDE_MODEL, claude), modelJudge(OPENAI_MODEL, openaiAsk(openai, meter))], chief: modelChief(claude), work, log, rounds, judgeOnly }, before);
    const items = template.decks.reduce((n, d) => n + d.items.length, 0);
    // A template that fails the code checks is kept as a draft, never under its real name.
    const out = problems.length ? join(dir, `${id}.draft.json`) : file;
    writeFileSync(out, JSON.stringify(template, null, 2) + '\n');
    // Every judging in full, to read why a template got its score. Not read by the server.
    writeFileSync(join(dir, 'judging', `${id}.json`), JSON.stringify({ id, history }, null, 2) + '\n');
    log(`saved ${out}: ${template.decks.length} decks, ${items} items, score ${template.judged.score}, ${template.judged.rounds} rounds, ${template.judged.passed ? 'passed' : 'NOT passed'}`);
    for (const p of problems) console.log(`  code problem: ${p.text}`);
    if (problems.length) failed = true;
    else work.clear();
  } catch (e) {
    failed = true;
    log(`FAILED: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    for (const line of meter.lines) console.log(`  ${line}`);
    console.log(`  ${id} cost of this run: $${meter.dollars.toFixed(2)}`);
  }
}
if (failed) process.exitCode = 1;
