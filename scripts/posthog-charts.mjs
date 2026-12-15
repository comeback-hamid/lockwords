// The PostHog dashboards as code (docs/analytics.md). Only the list: scripts/posthog.mjs checks it and makes it.
// Every chart leaves out our own team, test phones and Apple's test phones (`filterTestAccounts`).
// A chart split by a person's answer starts at `onboarding_finished`, never at `app_opened`: PostHog keeps the person's
// answers as they were at the moment of the event, and at `app_opened` of a new install there are none yet.

const LAST_30 = { date_from: '-30d' };
const person = (property) => ({ breakdowns: [{ property, type: 'person' }], breakdown_limit: 25 });
const event = (name, props = {}, extra = {}) => ({
  kind: 'EventsNode', event: name, name, ...extra,
  ...(Object.keys(props).length ? { properties: Object.entries(props).map(([key, value]) => ({ key, value, operator: 'exact', type: 'event' })) } : {}),
});
const viz = (source) => ({ kind: 'InsightVizNode', source: { filterTestAccounts: true, ...source } });

const retention = (breakdown) => viz({
  kind: 'RetentionQuery', dateRange: LAST_30,
  retentionFilter: { period: 'Day', totalIntervals: 8, retentionType: 'retention_first_time', targetEntity: { id: 'onboarding_finished', name: 'onboarding_finished', type: 'events' }, returningEntity: { id: 'card_swiped', name: 'card_swiped', type: 'events' } },
  ...(breakdown ? { breakdownFilter: person(breakdown) } : {}),
});
const funnel = (series, { days = 3, breakdown } = {}) => viz({
  kind: 'FunnelsQuery', dateRange: LAST_30, series,
  funnelsFilter: { funnelVizType: 'steps', funnelOrderType: 'ordered', funnelWindowInterval: days, funnelWindowIntervalUnit: 'day' },
  ...(breakdown ? { breakdownFilter: person(breakdown) } : {}),
});
const trend = (series, { breakdown, display = 'ActionsLineGraph', formula } = {}) => viz({
  kind: 'TrendsQuery', dateRange: LAST_30, interval: 'day', series,
  trendsFilter: { display, ...(formula ? { formula, aggregationAxisFormat: 'percentage_scaled' } : {}) },
  ...(breakdown ? { breakdownFilter: { breakdowns: breakdown.map((property) => ({ property, type: 'event' })), breakdown_limit: 25 } } : {}),
});
const people = { math: 'dau' }; // unique people, not events
const sql = (query, chart) => ({
  kind: 'DataVisualizationNode', display: chart ? 'ActionsLineGraph' : 'ActionsTable',
  source: { kind: 'HogQLQuery', query, filters: { dateRange: LAST_30, filterTestAccounts: true } },
  ...(chart ? { chartSettings: { xAxis: { column: 'day' }, yAxis: chart.map((column) => ({ column })) } } : {}),
});
const step = (name) => event('onboarding_step_done', { step: name }, { custom_name: `answered: ${name}` });

export const DASHBOARDS = [
  {
    name: 'Lockwords · Retention',
    description: 'Of the people who finished onboarding: who practiced again 1, 3 and 7 days later. Made by scripts/posthog.mjs.',
    charts: [
      { name: 'Retention · everyone', query: retention() },
      ...[['level', 'level'], ['learning_language', 'learned language'], ['native_language', 'own language'], ['goal', 'reason'], ['platform', 'iPhone, Android, web'], ['language_apps', 'how many language apps'], ['would_pay', 'would pay']]
        .map(([property, words]) => ({ name: `Retention · by ${words}`, query: retention(property) })),
    ],
  },
  {
    name: 'Lockwords · Onboarding',
    description: 'Where new people stop, from the first start to the end of the first round. Made by scripts/posthog.mjs.',
    charts: [
      {
        // From the welcome page, not `app_opened`: a person made by Delete account never had an `app_opened`.
        name: 'Onboarding · where people stop',
        query: funnel([event('onboarding_intro_card', { card: 0 }, { custom_name: 'welcome' }), step('learning'), step('speaks'), step('level'), step('goal'), event('promise_shown'), step('promise'), event('plan_made'), event('onboarding_finished'), event('first_round_started'), event('first_round_finished')]),
      },
      { name: 'Onboarding · the word test', query: funnel([step('level'), event('word_test_started'), event('word_test_finished'), step('goal')]) },
      { name: 'Onboarding · the first-round tutorial', query: funnel([1, 2, 3, 4, 5].map((n) => event('tutorial_step_done', { step: n }, { custom_name: `tutorial step ${n}` }))) },
      ...[['level', 'level'], ['goal', 'reason'], ['language_apps', 'language apps on the phone'], ['would_pay', 'would pay']].map(([name, words]) => ({ name: `Answers · ${words}`, query: viz({ kind: 'TrendsQuery', dateRange: LAST_30, series: [event('onboarding_step_done', { step: name }, people)], trendsFilter: { display: 'ActionsBarValue' }, breakdownFilter: { breakdowns: [{ property: 'value', type: 'event' }] } }) })),
    ],
  },
  {
    name: 'Lockwords · Kai chat',
    description: 'How much people talk with Kai, and how: voice, typing or a tap. Made by scripts/posthog.mjs.',
    charts: [
      {
        name: 'Kai · messages per person and day',
        query: sql("select day, round(avg(messages), 1) as average_messages, max(messages) as most_messages, count() as people\nfrom (select toDate(timestamp) as day, person_id, count() as messages from events where event = 'kai_message_sent' and {filters} group by day, person_id)\ngroup by day order by day", ['average_messages', 'people']),
      },
      {
        name: 'Kai · share of people who used voice, typed or tapped',
        query: sql("select count() as people_who_wrote, round(100 * countIf(voice) / count()) as used_voice_percent, round(100 * countIf(typed) / count()) as typed_percent, round(100 * countIf(tap) / count()) as tapped_percent\nfrom (select person_id, countIf(properties.how = 'voice') > 0 as voice, countIf(properties.how = 'typed') > 0 as typed, countIf(properties.how = 'tap') > 0 as tap from events where event = 'kai_message_sent' and properties.how is not null and {filters} group by person_id)"),
      },
      { name: 'Kai · messages by voice, typing, tap', query: trend([event('kai_message_sent')], { breakdown: ['how'], display: 'ActionsBar' }) },
      { name: 'Kai · share of active people who wrote to Kai', query: trend([event('kai_message_sent', {}, people), event('screen', {}, people)], { formula: 'A/B' }) },
      { name: 'Voice · started, written, failed, thrown away', query: trend(['voice_started', 'voice_written', 'voice_failed', 'voice_cancelled'].map((name) => event(name))) },
      { name: 'Voice · why it failed', query: trend([event('voice_failed')], { breakdown: ['reason', 'where'], display: 'ActionsTable' }) },
      { name: 'Onboarding chat · voice, typing, tap', query: trend([event('onboarding_kai_answered')], { breakdown: ['how'], display: 'ActionsBar' }) },
    ],
  },
  {
    name: 'Lockwords · Errors',
    description: 'What breaks, where, and for how many people. Made by scripts/posthog.mjs.',
    charts: [
      { name: 'Errors · server, by page of the server and status', query: trend([event('server_error')], { breakdown: ['route', 'status'], display: 'ActionsTable' }) },
      { name: 'Errors · people with a server error, by system', query: trend([event('server_error', {}, people)], { breakdown: ['$os_name'] }) },
      { name: 'Errors · no connection, people per day', query: trend([event('network_error', {}, people)]) },
      { name: 'Errors · the app itself', query: trend([event('app_error')], { breakdown: ['error_message'], display: 'ActionsTable' }) },
      { name: 'Errors · a plan or a deck was not made', query: trend([event('plan_failed'), event('deck_failed')]) },
    ],
  },
  {
    name: 'Lockwords · Paying',
    description: 'Empty until the paywall is in the app. Who pays, by what they said in onboarding. Made by scripts/posthog.mjs.',
    charts: [
      { name: 'Paying · by "would you pay?"', query: funnel([event('onboarding_finished'), event('paywall_shown'), event('trial_started'), event('rc_trial_converted_event', {}, { custom_name: 'paid after the trial' })], { days: 30, breakdown: 'would_pay' }) },
      { name: 'Paying · by number of language apps', query: funnel([event('onboarding_finished'), event('paywall_shown'), event('trial_started'), event('rc_trial_converted_event', {}, { custom_name: 'paid after the trial' })], { days: 30, breakdown: 'language_apps' }) },
      { name: 'Paying · the two paywall steps', query: funnel([event('paywall_step_shown', { step: 1 }, { custom_name: 'step 1' }), event('paywall_step_shown', { step: 2 }, { custom_name: 'step 2' }), event('paywall_trial_tapped'), event('trial_started')]) },
    ],
  },
];

// PostHog's own cohort "Internal / Test users": the project's switch "Filter out internal and test users" reads it.
// 1 and 2 were there (PostHog's default); 3 is Apple's test phones: they open every TestFlight build for about
// 4 minutes from Cupertino and never finish onboarding (14 of the first 42 people, 2026-12-15).
export const TEAM_COHORT = {
  properties: {
    type: 'OR',
    values: [
      { key: '$internal_or_test_user', type: 'person', value: [true], operator: 'exact' },
      { key: 'email', type: 'person', value: '@dailydoses.ai', operator: 'ends_with' },
      { key: '$initial_geoip_city_name', type: 'person', value: ['Cupertino'], operator: 'exact' },
    ].map((value) => ({ type: 'AND', values: [value] })),
  },
};

// Events of a chart (for the test that each one is a real event of the app).
export function eventsOf(query) {
  const source = query.source;
  const names = (source.series ?? []).map((s) => s.event);
  if (source.retentionFilter) names.push(source.retentionFilter.targetEntity.id, source.retentionFilter.returningEntity.id);
  for (const [, name] of (source.query ?? '').matchAll(/event = '(\w+)'/g)) names.push(name);
  return names;
}
