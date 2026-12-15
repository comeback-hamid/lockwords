#!/usr/bin/env node
// The PostHog dashboards (list: scripts/posthog-charts.mjs; docs/analytics.md).
//   npm run posthog -- check            runs every chart's question and prints if it has data. Reads only.
//   npm run posthog -- apply            makes or updates the dashboards and the team cohort. Can run again: no doubles.
//   npm run posthog -- mark-team <id…>  marks people (PostHog person ids) as our team or test phones. Changes their person.
// Key: POSTHOG_PERSONAL_API_KEY in ~/.config/lockwords/secrets.env, never printed. `apply` needs the write permissions
// "Dashboard", "Insight" and "Cohort" on it.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { DASHBOARDS, TEAM_COHORT } from './posthog-charts.mjs';

const secrets = Object.fromEntries([...readFileSync(join(homedir(), '.config/lockwords/secrets.env'), 'utf8').matchAll(/^(?:export )?(\w+)="?([^"\n]*)"?/gm)].map((m) => [m[1], m[2]]));
const HOST = 'https://eu.posthog.com';
const PROJECT = `/api/projects/${secrets.POSTHOG_PROJECT_ID}`;
const key = secrets.POSTHOG_PERSONAL_API_KEY;

async function call(method, path, body) {
  const answer = await fetch(path.startsWith('http') ? path : HOST + path, { method, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const json = await answer.json().catch(() => ({}));
  if (!answer.ok) throw new Error(`${method} ${path.replace(HOST, '')}: ${answer.status} ${json.detail ?? ''}`);
  return json;
}
async function all(path) {
  const found = [];
  for (let next = path; next; ) {
    const page = await call('GET', next);
    found.push(...page.results);
    next = page.next;
  }
  return found;
}

async function check() {
  let bad = 0;
  for (const board of DASHBOARDS) {
    console.log(`\n${board.name}`);
    for (const chart of board.charts) {
      try {
        const { results } = await call('POST', `${PROJECT}/query/`, { query: chart.query.source });
        const text = JSON.stringify(results);
        const data = /"(count|aggregated_value)":\s*(0\.|[1-9])/.test(text) || (Array.isArray(results?.[0]) && results.some((row) => row.some((v) => typeof v === 'number' && v > 0)));
        console.log(`  ok   ${data ? 'has data' : 'empty   '}  ${chart.name}`);
        if (process.argv.includes('--show')) console.log(text.slice(0, 900));
      } catch (e) {
        bad += 1;
        console.log(`  BAD  ${chart.name}: ${e.message.slice(0, 400)}`);
      }
    }
  }
  if (bad) process.exitCode = 1;
}

async function apply() {
  const cohort = (await all(`${PROJECT}/cohorts/?limit=100`)).find((c) => c.name === 'Internal / Test users');
  if (!cohort) throw new Error('The cohort "Internal / Test users" is not in the project');
  await call('PATCH', `${PROJECT}/cohorts/${cohort.id}/`, { filters: TEAM_COHORT });
  console.log('cohort  Internal / Test users');
  const boards = await all(`${PROJECT}/dashboards/?limit=100`);
  const insights = (await all(`${PROJECT}/insights/?limit=200&basic=true`)).filter((i) => !i.deleted);
  for (const { name, description, charts } of DASHBOARDS) {
    const board = boards.find((b) => b.name === name && !b.deleted) ?? (await call('POST', `${PROJECT}/dashboards/`, { name, description, pinned: true }));
    for (const chart of charts) {
      const old = insights.find((i) => i.name === chart.name);
      if (old) await call('PATCH', `${PROJECT}/insights/${old.id}/`, { query: chart.query, dashboards: [...new Set([...(old.dashboards ?? []), board.id])] });
      else await call('POST', `${PROJECT}/insights/`, { name: chart.name, query: chart.query, dashboards: [board.id], saved: true });
      console.log(`  ${old ? 'updated' : 'made   '} ${chart.name}`);
    }
    console.log(`${HOST}/project/${secrets.POSTHOG_PROJECT_ID}/dashboard/${board.id}  ${name}`);
  }
}

// A person's property can only be set with an event, sent with the project's public key.
async function markTeam(ids) {
  if (!ids.length) throw new Error('Give the PostHog person ids');
  for (const id of ids) {
    const person = await call('GET', `${PROJECT}/persons/${id}/`);
    const answer = await fetch('https://eu.i.posthog.com/i/v0/e/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ api_key: secrets.POSTHOG_PROJECT_API_KEY, event: '$set', distinct_id: person.distinct_ids[0], properties: { $set: { $internal_or_test_user: true }, $geoip_disable: true } }) });
    if (!answer.ok) throw new Error(`${id}: ${answer.status}`);
    console.log(`marked  ${id}`);
  }
}

const [command, ...rest] = process.argv.slice(2);
const run = { check, apply, 'mark-team': () => markTeam(rest) }[command];
if (!run) {
  console.error('Use: npm run posthog -- check | apply | mark-team <person id…>');
  process.exitCode = 1;
} else await run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
