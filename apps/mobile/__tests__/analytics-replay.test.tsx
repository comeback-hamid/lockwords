import { render, screen } from '@testing-library/react-native';

import { replayOptions } from '@/analytics/start';
import { ChatBubble } from '@/components/chat/chat-bubble';

// Screen recording (openspec b19-session-replay): on for the phone, never on the web. Nothing is hidden (Hamid, 2026-12-14).

test('the phone records the whole screen with nothing hidden; no logs and no network calls are recorded', () => {
  expect(replayOptions(false)).toEqual({
    enableSessionReplay: true,
    sessionReplayConfig: { maskAllTextInputs: false, maskAllImages: false, maskAllSandboxedViews: false, captureLog: false, captureNetworkTelemetry: false },
  });
});

test('the web app does not record', () => {
  expect(replayOptions(true)).toEqual({});
});

test.each(['kai', 'user'] as const)('a %s chat bubble is shown in the recording, and the screen reader still hears it', async (from) => {
  await render(<ChatBubble from={from} text="I want to pass **IELTS**" />);
  expect(screen.queryByTestId('replay-mask')).toBeNull();
  expect(screen.getByLabelText(/I want to pass IELTS/)).toBeTruthy();
});
