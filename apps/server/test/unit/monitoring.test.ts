import { OpenAPIHono } from '@hono/zod-openapi';
import { HTTPException } from 'hono/http-exception';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { createMonitoring } from '../../src/monitoring.js';

const SECRET = 'my private sentence maya@example.com';

function setup(dsn?: string) {
  const lines: string[] = [];
  const sent: { message: string; tags: Record<string, string> }[] = [];
  const monitoring = createMonitoring({ dsn, log: (line) => lines.push(line), send: (message, tags) => sent.push({ message, tags }) });
  return { monitoring, lines, sent };
}

describe('AI failures', () => {
  it('writes one line with task, model, reason and time, and no learner text', async () => {
    const { monitoring, lines } = setup();
    const maker = monitoring.watch('make_deck', 'claude-sonnet-5-5', {
      cards: async (text: string) => {
        throw new DOMException(text, 'TimeoutError');
      },
    });
    await expect(maker.cards(SECRET)).rejects.toThrow();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('make_deck');
    expect(lines[0]).toContain('claude-sonnet-5-5');
    expect(lines[0]).toContain('timeout');
    expect(lines[0]).toMatch(/\d{4}-\d{2}-\d{2}T/);
    expect(lines[0]).not.toContain('private');
    expect(lines[0]).not.toContain('example.com');
  });

  it('names a model status and a wrong shape without the answer text', async () => {
    const { monitoring, lines } = setup();
    const t = monitoring.watch('use_it_feedback', 'm', {
      status: async () => {
        throw new Error('model answered 529');
      },
      shape: async () => z.object({ a: z.number() }).parse({ a: SECRET }),
      json: async () => JSON.parse(SECRET) as unknown,
    });
    await expect(t.status()).rejects.toThrow('529');
    await expect(t.shape()).rejects.toThrow();
    await expect(t.json()).rejects.toThrow();
    expect(lines.map((l) => l.split(' ').slice(-2).join(' '))).toEqual([expect.stringContaining('status 529'), expect.stringContaining('bad_shape'), expect.stringContaining('bad_shape')]);
    expect(lines.join('\n')).not.toContain('private');
  });

  it('counts a null answer only where null means failed', async () => {
    const { monitoring, lines } = setup();
    await monitoring.watch('word_pack', 'm', { make: async () => null }).make();
    expect(lines).toHaveLength(0);
    await monitoring.watch('kai_chat', 'm', { answer: async () => null }, { nullIsFailure: true }).answer();
    expect(lines).toHaveLength(1);
  });

  it('passes a good answer through and writes nothing', async () => {
    const { monitoring, lines } = setup();
    await expect(monitoring.watch('x', 'm', { f: async (n: number) => n + 1 }).f(1)).resolves.toBe(2);
    expect(lines).toHaveLength(0);
  });

  it('sends nothing to Sentry without a key, and the same fields with one', async () => {
    const fail = async () => {
      throw new Error(SECRET);
    };
    const off = setup();
    await expect(off.monitoring.watch('make_deck', 'm', { fail }).fail()).rejects.toThrow();
    expect(off.sent).toHaveLength(0);
    const on = setup('https://key@sentry.invalid/1');
    await expect(on.monitoring.watch('make_deck', 'm', { fail }).fail()).rejects.toThrow();
    expect(on.sent).toEqual([{ message: 'ai failure: make_deck Error', tags: { task: 'make_deck', model: 'm', reason: 'Error' } }]);
  });
});

describe('unhandled route errors', () => {
  const app = (dsn?: string) => {
    const s = setup(dsn);
    const hono = new OpenAPIHono();
    hono.post('/v1/cards/:id/ask', () => {
      throw new TypeError(SECRET);
    });
    hono.get('/teapot', () => {
      throw new HTTPException(418, { message: 'teapot' });
    });
    hono.onError(s.monitoring.onError);
    return { ...s, hono };
  };

  it('answers 500 and reports the route and status, not the body or the message', async () => {
    const { hono, lines, sent } = app('https://key@sentry.invalid/1');
    const res = await hono.request('/v1/cards/abc-123/ask', { method: 'POST', body: SECRET });
    expect(res.status).toBe(500);
    expect(sent).toEqual([{ message: 'server error: TypeError', tags: { route: '/v1/cards/:id/ask', status: '500' } }]);
    expect(lines.join('\n')).toContain('/v1/cards/:id/ask');
    expect(lines.join('\n')).not.toContain('private');
    expect(lines.join('\n')).not.toContain('abc-123');
  });

  it('leaves an error with its own answer alone', async () => {
    const { hono, sent } = app('https://key@sentry.invalid/1');
    expect((await hono.request('/teapot')).status).toBe(418);
    expect(sent).toHaveLength(0);
  });
});
