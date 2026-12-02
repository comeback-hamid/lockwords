// Runs the code checks on the template files and prints their sizes and scores. No AI, no key.
// Run from apps/server: npx tsx scripts/templates-check.ts [id ...]
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { checkTemplate } from '../src/templates/checks.js';
import type { Template } from '../src/templates/shape.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'templates');
const asked = process.argv.slice(2);
const files = asked.length ? asked.map((id) => `${id}.json`) : readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
let bad = 0;
for (const f of files) {
  const t = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Template;
  const problems = checkTemplate(t);
  const items = (t.decks ?? []).reduce((n, d) => n + d.items.length, 0);
  console.log(`${problems.length ? '✗' : '✓'} ${f}: ${t.decks?.length} decks, ${items} items, score ${t.judged?.score}, ${t.judged?.rounds} rounds, ${t.judged?.passed ? 'passed' : 'not passed'}`);
  for (const p of problems) console.log(`    ${p.text}`);
  bad += problems.length;
}
if (bad) process.exitCode = 1;
