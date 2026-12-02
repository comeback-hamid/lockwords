// For people: writes every template as one readable page (all-templates.md), one page per template, and one CSV per template.
// A template that is written but not judged yet (a save point in templates/work/) is shown as a draft.
// Run from apps/server: npx tsx scripts/templates-review.ts ~/research/lockscreen-words/v2-templates
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Work } from '../src/templates/agent.js';
import { templateCsv } from '../src/templates/csv.js';
import { reviewPage, templateReview } from '../src/templates/review.js';
import { JOURNEYS, templateId, type Template } from '../src/templates/shape.js';

const outDir = process.argv[2];
if (!outDir) throw new Error('Give a folder');
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'templates');
mkdirSync(outDir, { recursive: true });
const done: Template[] = [];
const drafts: Template[] = [];
for (const j of JOURNEYS) {
  const id = templateId(j);
  const file = join(dir, `${id}.json`);
  const workFile = join(dir, 'work', `${id}.json`);
  if (existsSync(file)) done.push(JSON.parse(readFileSync(file, 'utf8')) as Template);
  else if (existsSync(workFile)) {
    const work = JSON.parse(readFileSync(workFile, 'utf8')) as Work | null;
    if (work?.decks.length) drafts.push({ id, learning: j.learning, from: j.from, to: j.to, focus: j.focus, decks: work.decks, judged: { by: [], score: 0, rounds: 1, passed: false, notes: '' } });
  }
}
for (const t of done) writeFileSync(join(outDir, `${t.id}.md`), templateReview(t));
for (const t of drafts) writeFileSync(join(outDir, `${t.id}.md`), templateReview(t, true));
for (const t of [...done, ...drafts]) writeFileSync(join(outDir, `${t.id}.csv`), templateCsv(t));
writeFileSync(join(outDir, 'all-templates.md'), reviewPage(done, drafts));
console.log(`${done.length} finished and ${drafts.length} draft templates → ${join(outDir, 'all-templates.md')}`);
