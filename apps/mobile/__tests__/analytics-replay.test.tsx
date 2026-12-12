import { render, screen } from '@testing-library/react-native';

import { NO_CAPTURE } from '@/analytics/mask';
import { replayOptions } from '@/analytics/start';
import { ChatBubble } from '@/components/chat/chat-bubble';

// Screen recording (openspec b19-session-replay): on for the phone, never on the web, and private.

test('the phone records the screen; text boxes are hidden, no logs and no network calls are recorded', () => {
  expect(replayOptions(false)).toEqual({
    enableSessionReplay: true,
    sessionReplayConfig: { maskAllTextInputs: true, maskAllImages: false, maskAllSandboxedViews: true, captureLog: false, captureNetworkTelemetry: false },
  });
});

test('the web app does not record', () => {
  expect(replayOptions(true)).toEqual({});
});

test.each(['kai', 'user'] as const)('a %s chat bubble is hidden from the recording, and the screen reader still hears it', async (from) => {
  await render(<ChatBubble from={from} text="I want to pass **IELTS**" />);
  const mask = screen.getByTestId('replay-mask');
  expect(mask.props.accessibilityLabel).toBe(NO_CAPTURE);
  expect(mask.props.importantForAccessibility).toBe('no');
  expect(mask.props.collapsable).toBe(false);
  expect(screen.getByLabelText(/I want to pass IELTS/)).toBeTruthy();
});
