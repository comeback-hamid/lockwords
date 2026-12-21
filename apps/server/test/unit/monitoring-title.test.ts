// Sentry showed every server message as "<unknown>": the SDK adds an empty error block (a stack with no type) to a
// message, and Sentry takes the title from that block. So a message must go without it.
import { describe, expect, it, vi } from 'vitest';

type Event = { message?: string; exception?: { values: { type?: string; value?: string }[] } };
const init = vi.fn();

vi.mock('@sentry/node', () => ({
  init: (options: unknown) => init(options),
  captureMessage: vi.fn(),
  onUncaughtExceptionIntegration: () => ({}),
  onUnhandledRejectionIntegration: () => ({}),
}));

const { createMonitoring } = await import('../../src/monitoring.js');

function clean(event: Event): Event {
  createMonitoring({ dsn: 'https://key@example.com/1' });
  const { beforeSend } = init.mock.lastCall![0] as { beforeSend: (e: Event) => Event };
  return beforeSend(event);
}

describe('the title in Sentry', () => {
  it('sends a message without the empty error block, so the message is the title', () => {
    const event = clean({ message: 'ai failure: make_deck timeout', exception: { values: [{}] } });
    expect(event.exception).toBeUndefined();
    expect(event.message).toBe('ai failure: make_deck timeout');
  });

  it('still hides the words of a real crash', () => {
    const event = clean({ exception: { values: [{ type: 'TypeError', value: 'a learner sentence' }] } });
    expect(event.exception?.values).toEqual([{ type: 'TypeError', value: 'TypeError' }]);
  });
});
