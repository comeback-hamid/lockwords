import { createMonitoring, monitoringOn, sentryOptions } from '@/monitoring';
import { scrubEvent } from '@/monitoring/scrub';

// Crash reports (openspec sentry-and-ai-error-logs, the iPhone part). Nothing is sent without a key, in a dev build, in
// Jest or on a local server; and a report never holds a learner's text, a word, an email or a token.

const fake = () => ({ init: jest.fn(), setTag: jest.fn() });

describe('when the app reports', () => {
  const release = { dev: false, jest: false, cloud: true, platform: 'ios', dsn: 'https://key@o1.ingest.sentry.io/2' };

  test('only a release iPhone build on the cloud server with a key reports', () => {
    expect(monitoringOn(release)).toBe(true);
    expect(monitoringOn({ ...release, dsn: '' })).toBe(false); // no key
    expect(monitoringOn({ ...release, dev: true })).toBe(false); // a dev build
    expect(monitoringOn({ ...release, jest: true })).toBe(false); // Jest
    expect(monitoringOn({ ...release, cloud: false })).toBe(false); // a local server
    expect(monitoringOn({ ...release, platform: 'android' })).toBe(false); // iPhone first
    expect(monitoringOn({ ...release, platform: 'web' })).toBe(false);
  });

  test('with no key the app does not call Sentry at all', () => {
    const sentry = fake();
    const monitoring = createMonitoring(sentry);
    monitoring.start('', 'preview');
    monitoring.setScreen('/deck/8f2c1b7e-0000-4000-8000-123456789abc');
    expect(sentry.init).not.toHaveBeenCalled();
    expect(sentry.setTag).not.toHaveBeenCalled();
  });

  test('with a key Sentry starts once, and a failed start never breaks the app', () => {
    const sentry = fake();
    const monitoring = createMonitoring(sentry);
    monitoring.start(release.dsn, 'preview');
    monitoring.start(release.dsn, 'preview');
    expect(sentry.init).toHaveBeenCalledTimes(1);
    const broken = createMonitoring({ init: () => { throw new Error('native module missing'); }, setTag: jest.fn() });
    expect(() => broken.start(release.dsn, 'preview')).not.toThrow();
  });

  test('the screen is a tag, without ids', () => {
    const sentry = fake();
    const monitoring = createMonitoring(sentry);
    monitoring.start(release.dsn, null);
    monitoring.setScreen('/deck/8f2c1b7e-0000-4000-8000-123456789abc');
    expect(sentry.setTag).toHaveBeenCalledWith('screen', '/deck/:id');
  });
});

describe('what Sentry is started with', () => {
  const options = sentryOptions('https://key@o1.ingest.sentry.io/2', 'preview');

  test('no personal data is collected by itself', () => {
    expect(options).toMatchObject({
      dsn: 'https://key@o1.ingest.sentry.io/2',
      environment: 'preview',
      sendDefaultPii: false,
      maxBreadcrumbs: 0,
      attachScreenshot: false,
      attachViewHierarchy: false,
      enableCaptureFailedRequests: false,
      tracesSampleRate: 0,
    });
    expect(options.beforeBreadcrumb?.({ message: 'tap on "ubiquitous"' } as never)).toBeNull();
  });

  test('a build with no update channel is the production environment', () => {
    expect(sentryOptions('https://key@o1.ingest.sentry.io/2', undefined).environment).toBe('production');
  });

  test('every report is cleaned before it leaves the phone', () => {
    expect(options.beforeSend).toBe(scrubEvent);
  });
});

describe('a report holds the error, the screen and the version, and nothing of the learner', () => {
  const crash = () =>
    ({
      event_id: 'abc',
      level: 'fatal',
      release: 'com.dailydoses.lockwords@1.0.0+31',
      dist: '31',
      environment: 'preview',
      platform: 'cocoa',
      server_name: 'Hamids-iPhone',
      user: { id: 'u1', email: 'hamid@example.com', ip_address: '1.2.3.4', username: 'hamid' },
      request: { url: 'https://api.example.com/v1/cards?word=ubiquitous', headers: { Authorization: 'Bearer abc' } },
      transaction: '/deck/8f2c1b7e-0000-4000-8000-123456789abc',
      message: 'The word "ubiquitous" could not be saved',
      extra: { word: 'ubiquitous', sentence: 'My sentence about my mother' },
      breadcrumbs: [{ category: 'ui.tap', message: 'ubiquitous' }],
      tags: { screen: '/deck/:id', word: 'ubiquitous', 'user.email': 'hamid@example.com' },
      contexts: { app: { app_version: '1.0.0', app_build: '31' }, os: { name: 'iOS', version: '26.1' }, device: { name: "Hamid's iPhone", model: 'iPhone17,1' }, culture: { locale: 'fa-IR', timezone: 'Asia/Tehran' } },
      exception: { values: [{ type: 'TypeError', value: 'undefined is not an object (evaluating card.word) for hamid@example.com', stacktrace: { frames: [{ function: 'Card', filename: 'app:///index.bundle', lineno: 10 }] } }] },
    }) as never;

  test('the error, the screen, the version and the phone system stay', () => {
    const out = scrubEvent(crash()) as Record<string, any>;
    expect(out.exception.values[0].type).toBe('TypeError');
    expect(out.exception.values[0].stacktrace.frames).toHaveLength(1);
    expect(out.tags).toEqual({ screen: '/deck/:id' });
    expect(out.release).toBe('com.dailydoses.lockwords@1.0.0+31');
    expect(out.contexts).toEqual({ app: { app_version: '1.0.0', app_build: '31' }, os: { name: 'iOS', version: '26.1' } });
    expect(out.level).toBe('fatal');
  });

  test('no person, no request, no path with an id, no words, no sentences, no phone name', () => {
    const text = JSON.stringify(scrubEvent(crash()));
    for (const leak of ['hamid', 'Hamid', '1.2.3.4', 'ubiquitous', 'mother', 'Bearer', 'api.example.com', '8f2c1b7e', 'Tehran', 'Hamids-iPhone']) expect(text).not.toContain(leak);
  });

  test('the error text is dropped: it can hold a learner\'s word, so only the type and the stack go out', () => {
    const out = scrubEvent(crash()) as Record<string, any>;
    expect(out.exception.values[0]).not.toHaveProperty('value');
    expect(out).not.toHaveProperty('message');
  });

  test('a report that is only a message keeps no text either', () => {
    const out = scrubEvent({ message: 'sent to hamid@example.com', level: 'error' } as never) as Record<string, any>;
    expect(out).toEqual({ level: 'error', tags: {}, contexts: {} });
  });
});
