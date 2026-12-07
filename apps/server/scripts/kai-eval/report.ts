/* eslint-disable @typescript-eslint/no-explicit-any -- the eval reads loose JSON from the models and from out/ */
// Prints the scores of a judged run (tsx report.ts) and writes the transcripts as markdown to ./out/transcripts.md.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const OUT = process.env.OUT ?? new URL('./out', import.meta.url).pathname;
const read = (f: string) => (existsSync(`${OUT}/${f}`) ? JSON.parse(readFileSync(`${OUT}/${f}`, 'utf8')) : null);
const K = ['natural', 'engaging', 'level_fit', 'teaches', 'follows_learner', 'would_continue'];
const avg = (xs: number[]) => (xs.length ? +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2) : NaN);
const level = (id: string) => id.split('-')[0]!;

const lines: string[] = ['# Kai chat eval', ''];
const oj = read('openers-judged.json');
if (oj) {
  const all = oj.flatMap((e: any) => (e.judged?.openers ?? []).map((o: any) => ({ ...o, learner: e.learner })));
  lines.push(`## Openers (${all.length})`, `level fit ${avg(all.map((o: any) => o.level_fit))} · fun ${avg(all.map((o: any) => o.fun))} · personal ${avg(all.map((o: any) => o.personal))} · clear ${avg(all.map((o: any) => o.clear))} · facts ok ${all.filter((o: any) => o.facts_ok).length}/${all.length}`, '');
}
const opened = read('openers.json');
if (opened) {
  const list = opened.flatMap((e: any) => e.openers.map((o: any) => ({ ...o, learner: e.learner })));
  const broken = list.filter((o: any) => o.error && !o.error.includes('skipped'));
  lines.push(`Opener fallbacks: ${broken.length}/${list.length}`, ...broken.map((o: any) => `- ${o.learner} ${o.kind}: ${o.error}`), '');
}
for (const what of ['chats', 'edges']) {
  const j = read(`${what}-judged.json`);
  if (!j) continue;
  const ok = j.filter((c: any) => c.judged);
  const score = (c: any) => avg(K.map((k) => c.judged[k]));
  lines.push(`## ${what} (${ok.length})`, `overall ${avg(ok.map(score))} · ${K.map((k) => `${k} ${avg(ok.map((c: any) => c.judged[k]))}`).join(' · ')}`);
  const levels = [...new Set(ok.map((c: any) => level(c.learner)))] as string[];
  lines.push(`by level: ${levels.map((lv) => `${lv} ${avg(ok.filter((c: any) => level(c.learner) === lv).map(score))}`).join(' · ')}`);
  const by = what === 'chats' ? 'opener' : 'edge';
  const groups = [...new Set(ok.map((c: any) => c[by]))] as string[];
  lines.push(`by ${by}: ${groups.map((g) => `${g} ${avg(ok.filter((c: any) => c[by] === g).map(score))}`).join(' · ')}`);
  lines.push(`kai_unavailable: ${j.reduce((n: number, c: any) => n + c.auto.unavailable, 0)} · auto issues: ${j.reduce((n: number, c: any) => n + c.auto.issues.length, 0)}`, '');
}
console.log(lines.join('\n'));

// Transcripts, for reading.
const show = (m: any) => (m.from === 'user' ? `- **Learner**${m.how ? (m.how.startsWith('tap') ? ' (tapped)' : ' (typed)') : ''}: ${m.text}` : `- **Kai**: ${m.text}${m.translation && m.translation !== m.text ? `  \n  _${m.translation}_` : ''}${m.word ? `  \n  🃏 ${m.word.word} = ${m.word.translation}` : ''}${m.choices?.length ? `  \n  🔘 ${m.choices.map((c: any) => c.text).join(' · ')}` : ''}${m.kind && !m.kind.startsWith('opener') ? `  \n  ⚙️ ${m.kind}` : ''}`);
const md = [...lines, ''];
for (const what of ['chats', 'edges']) for (const c of read(`${what}.json`) ?? []) md.push(`## ${c.learner} · ${c.opener ?? c.edge}`, '', ...c.msgs.map(show), '');
writeFileSync(`${OUT}/transcripts.md`, md.join('\n'));
