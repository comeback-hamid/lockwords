import { render, screen } from '@testing-library/react-native';

import { posthogOptions, recordsScreen, replayOptions } from '@/analytics/start';
import { ChatBubble } from '@/components/chat/chat-bubble';

// Screen recording (openspec b19-session-replay): on for the phone, never on the web. Nothing is hidden (Hamid, 2026-12-14).

test('the phone records the whole screen with nothing hidden; no logs and no network calls are recorded', () => {
  expect(replayOptions(false)).toEqual({
    enableSessionReplay: true,
    sessionReplayConfig: { maskAllTextInputs: false, maskAllImages: false, maskAllSandboxedViews: false, captureLog: false, captureNetworkTelemetry: false, throttleDelayMs: 500 },
  });
});

// Smoother videos (Hamid, 2026-12-17: "Yes, smoother"): up to 2 pictures a second, not PostHog's default of 1.
test('the recording takes up to 2 pictures a second', () => {
  expect(replayOptions(false)).toMatchObject({ sessionReplayConfig: { throttleDelayMs: 500 } });
});

test('the web app does not record', () => {
  expect(replayOptions(true)).toEqual({});
});

test.each(['kai', 'user'] as const)('a %s chat bubble is shown in the recording, and the screen reader still hears it', async (from) => {
  await render(<ChatBubble from={from} text="I want to pass **IELTS**" />);
  expect(screen.queryByTestId('replay-mask')).toBeNull();
  expect(screen.getByLabelText(/I want to pass IELTS/)).toBeTruthy();
});

// The store version does not record (Hamid, 2026-12-15). Only a build on the `preview` update channel (TestFlight) does.
test('only the preview channel records the screen; the store version and an unknown build do not', () => {
  expect(recordsScreen(false, 'preview')).toBe(true);
  expect(recordsScreen(false, 'production')).toBe(false);
  expect(recordsScreen(false, null)).toBe(false);
  expect(recordsScreen(false, undefined)).toBe(false);
  expect(recordsScreen(true, 'preview')).toBe(false);
});

test('PostHog starts without recording in the store version, and with recording on TestFlight', () => {
  expect(posthogOptions(false, 'production')).not.toHaveProperty('enableSessionReplay');
  expect(posthogOptions(false, null)).not.toHaveProperty('enableSessionReplay');
  expect(posthogOptions(false, 'preview')).toMatchObject({ enableSessionReplay: true });
});
