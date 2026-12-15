import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { DASHBOARDS, eventsOf, TEAM_COHORT } from './posthog-charts.mjs';

const charts = DASHBOARDS.flatMap((d) => d.charts);
const code = readFileSync(new URL('../apps/mobile/src/analytics/events.ts', import.meta.url), 'utf8');
const docs = readFileSync(new URL('../docs/events.md', import.meta.url), 'utf8');

test('every chart has its own name (apply finds a chart by it)', () => {
  assert.equal(new Set(charts.map((c) => c.name)).size, charts.length);
});

test('every chart leaves out our team and test phones', () => {
  for (const { name, query } of charts) {
    assert.ok(query.source.filterTestAccounts ?? query.source.filters?.filterTestAccounts, name);
    if (query.source.kind === 'HogQLQuery') assert.match(query.source.query, /\{filters\}/, name);
  }
});

test('every event of a chart is sent by the app, or is in the paywall list of docs/events.md', () => {
  for (const { name, query } of charts) {
    const events = eventsOf(query);
    assert.ok(events.length > 0, name);
    for (const event of events) assert.ok(new RegExp(`^  ${event}: `, 'm').test(code) || docs.includes(`| \`${event}\` |`), `${name}: ${event}`);
  }
});

test('retention is split by every group Hamid asked for, from the end of onboarding', () => {
  const split = charts.filter((c) => c.query.source.kind === 'RetentionQuery');
  assert.deepEqual(split.map((c) => c.query.source.breakdownFilter?.breakdowns[0].property), [undefined, 'level', 'learning_language', 'native_language', 'goal', 'platform', 'language_apps', 'would_pay']);
  for (const c of split) assert.equal(c.query.source.retentionFilter.targetEntity.id, 'onboarding_finished');
});

test('the team cohort reads what the app sets on a team phone', () => {
  assert.ok(JSON.stringify(TEAM_COHORT).includes('$internal_or_test_user'));
  assert.match(code, /\$internal_or_test_user/);
});
