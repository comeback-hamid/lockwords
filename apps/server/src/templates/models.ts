// The real models behind the template agent, and what they cost. Used only by scripts/templates-make.ts.
// The strongest models, by Hamid's rule 5 (docs/product.md 4): Claude writes, a second Claude call and OpenAI judge.
// Model names were read from the providers' own lists on 2026-12-02 (GET /v1/models of both, and OpenAI's models page).
// Plain fetch with streaming, like src/llm/claude.ts: one call here can take many minutes, and a stream never times out waiting for headers.
import { z } from 'zod';

import type { Chief, Judge, Writer } from './agent.js';
import { CHIEF_SYSTEM, chiefPrompt, decksPrompt, fixPrompt, JUDGE_SYSTEM, judgePrompt, outlinePrompt, WRITER_SYSTEM, type Report } from './prompts.js';
import { BANDS, DeckSchema, KINDS } from './shape.js';

export const CLAUDE_MODEL = 'claude-fable-5-2';
export const OPENAI_MODEL = 'gpt-6.2-astra';
// US dollars per 1,000,000 tokens (input, output), from the providers' price pages on 2026-12-02.
const PRICE: Record<string, [number, number]> = { [CLAUDE_MODEL]: [8, 40], [OPENAI_MODEL]: [8, 40] };

// Counts tokens and dollars over a whole run.
export class Meter {
  private used = new Map<string, { calls: number; input: number; output: number }>();
  add(model: string, input: number, output: number) {
    const u = this.used.get(model) ?? { calls: 0, input: 0, output: 0 };
    this.used.set(model, { calls: u.calls + 1, input: u.input + input, output: u.output + output });
  }
  get dollars() {
    return [...this.used].reduce((sum, [model, u]) => sum + (u.input * (PRICE[model]?.[0] ?? 0) + u.output * (PRICE[model]?.[1] ?? 0)) / 1e6, 0);
  }
  get lines() {
    return [...this.used].map(([model, u]) => `${model}: ${u.calls} calls, ${u.input.toLocaleString('en-US')} tokens in, ${u.output.toLocaleString('en-US')} out`);
  }
}

type Ask = <T extends z.ZodType>(a: { system: string; prompt: string; schema: object; parse: T; effort: 'low' | 'medium' | 'high' }) => Promise<z.infer<T>>;
type Fetch = typeof fetch;
const CALL_TIMEOUT_MS = 30 * 60_000;
const TRIES = 4;

// Reads a server-sent event stream and hands each event's JSON to `on`.
async function readEvents(res: Response, on: (event: Record<string, unknown>) => void) {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split('\n');
    buffer = done ? '' : lines.pop()!;
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data && data !== '[DONE]') on(JSON.parse(data) as Record<string, unknown>);
    }
    if (done) return;
  }
}

// A call is tried again when the provider is busy, the line drops, or the answer does not parse. Never on a 4xx that is our fault.
async function withRetries<T>(what: string, run: () => Promise<T>): Promise<T> {
  let last: unknown;
  for (let n = 1; n <= TRIES; n++) {
    try {
      return await run();
    } catch (e) {
      last = e;
      if (e instanceof Error && /answered 4(0[0-7]|1\d|22)\b|insufficient_quota|credit balance/i.test(e.message)) throw e; // our fault, or no credits: trying again cannot help
      if (n < TRIES) await new Promise((r) => setTimeout(r, 15_000 * n));
    }
  }
  throw new Error(`${what} failed ${TRIES} times: ${last instanceof Error ? last.message : String(last)}`);
}

export function claudeAsk(apiKey: string, meter: Meter, fetchFn: Fetch = fetch): Ask {
  return ({ system, prompt, schema, parse, effort }) =>
    withRetries('Claude', async () => {
      const res = await fetchFn('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        // Thinking is always on for this model; `effort` is its only dial. No sampling settings: the model rejects them.
        body: JSON.stringify({ model: CLAUDE_MODEL, max_tokens: 64_000, stream: true, system, messages: [{ role: 'user', content: prompt }], output_config: { effort, format: { type: 'json_schema', schema } } }),
        signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`Claude answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
      let text = '';
      let input = 0;
      let output = 0;
      let stop = '';
      await readEvents(res, (e) => {
        const usage = ((e.message as { usage?: Record<string, number> } | undefined)?.usage ?? e.usage) as Record<string, number> | undefined;
        if (e.type === 'message_start' && usage) input = (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0);
        if (e.type === 'message_delta' && usage) output = usage.output_tokens ?? output;
        const delta = e.delta as { type?: string; text?: string; stop_reason?: string } | undefined;
        if (e.type === 'content_block_delta' && delta?.type === 'text_delta') text += delta.text ?? '';
        if (e.type === 'message_delta' && delta?.stop_reason) stop = delta.stop_reason;
        if (e.type === 'error') throw new Error(`Claude stream error: ${JSON.stringify(e.error).slice(0, 300)}`);
      });
      meter.add(CLAUDE_MODEL, input, output);
      if (stop !== 'end_turn') throw new Error(`Claude stopped with "${stop}"`); // refusal or max_tokens: the answer is not whole
      return parse.parse(JSON.parse(text));
    });
}

export function openaiAsk(apiKey: string, meter: Meter, fetchFn: Fetch = fetch): Ask {
  return ({ system, prompt, schema, parse, effort }) =>
    withRetries('OpenAI', async () => {
      const res = await fetchFn('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model: OPENAI_MODEL, stream: true, store: false, instructions: system, input: prompt, reasoning: { effort }, text: { format: { type: 'json_schema', name: 'answer', strict: true, schema } } }),
        signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`OpenAI answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
      let text = '';
      let status = '';
      await readEvents(res, (e) => {
        if (e.type === 'response.output_text.delta') text += (e.delta as string) ?? '';
        const response = e.response as { status?: string; usage?: { input_tokens?: number; output_tokens?: number } } | undefined;
        if (e.type === 'response.completed' || e.type === 'response.incomplete' || e.type === 'response.failed') {
          status = response?.status ?? String(e.type);
          meter.add(OPENAI_MODEL, response?.usage?.input_tokens ?? 0, response?.usage?.output_tokens ?? 0);
        }
        if (e.type === 'error') throw new Error(`OpenAI stream error: ${JSON.stringify(e).slice(0, 300)}`);
      });
      if (status !== 'completed') throw new Error(`OpenAI ended with "${status}"`);
      return parse.parse(JSON.parse(text));
    });
}

// JSON schemas the models must answer in. Both providers want every field required and no extra fields.
const obj = (properties: Record<string, object>) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
const list = (items: object) => ({ type: 'array', items });
const str = { type: 'string' };
const int = { type: 'integer' };
const oneOf = (values: readonly string[]) => ({ type: 'string', enum: [...values] });

const deckProps = { title: str, situation: str, items: list(obj({ text: str, kind: oneOf(KINDS), band: oneOf(BANDS) })), spares: list(obj({ text: str, kind: oneOf(KINDS) })) };
const OUTLINE = obj({ decks: list(obj({ title: str, situation: str })) });
const DECKS = obj({ decks: list(obj(deckProps)) });
const FIXED = obj({ decks: list(obj({ deck: int, ...deckProps })) });
const severity = oneOf(['must', 'should']);
const REPORT = obj({
  decks: list(obj({ deck: int, level_fit: int, usefulness: int, correctness: int, note: str })),
  issues: list(obj({ deck: int, item: str, problem: str, severity, suggestion: str })),
  summary: str,
  score: int,
});
const DECISION = obj({ fixes: list(obj({ deck: int, severity, what: str })), notes: str });

const Outline = z.object({ decks: z.array(z.object({ title: z.string(), situation: z.string() })).min(1) });
const Decks = z.object({ decks: z.array(DeckSchema) });
const Fixed = z.object({ decks: z.array(DeckSchema.extend({ deck: z.number().int() })) });
const Severity = z.enum(['must', 'should']);
const ReportAnswer = z.object({
  decks: z.array(z.object({ deck: z.number(), level_fit: z.number(), usefulness: z.number(), correctness: z.number(), note: z.string() })),
  issues: z.array(z.object({ deck: z.number(), item: z.string(), problem: z.string(), severity: Severity, suggestion: z.string() })),
  summary: z.string(),
  score: z.number().min(0).max(100),
});
const Decision = z.object({ fixes: z.array(z.object({ deck: z.number().int(), severity: Severity, what: z.string() })), notes: z.string() });

// The writer: a wide outline first (effort "high": the plan's shape), then the decks in batches and the fixes (effort "medium":
// in the first two real runs "high" cost about twice as much for the decks, and the judges read every item anyway).
export function modelWriter(ask: Ask): Writer {
  return {
    outline: async (j) => (await ask({ system: WRITER_SYSTEM, prompt: outlinePrompt(j), schema: OUTLINE, parse: Outline, effort: 'high' })).decks,
    decks: async (j, outline, indexes, used) => {
      const { decks } = await ask({ system: WRITER_SYSTEM, prompt: decksPrompt(j, outline, indexes, used), schema: DECKS, parse: Decks, effort: 'medium' });
      if (decks.length !== indexes.length) throw new Error(`asked for ${indexes.length} decks, got ${decks.length}`);
      return decks.map((d, n) => ({ ...d, title: outline[indexes[n]!]!.title, situation: outline[indexes[n]!]!.situation })); // the outline's names are the names
    },
    fix: async (j, template, fixes) => {
      const { decks } = await ask({ system: WRITER_SYSTEM, prompt: fixPrompt(j, template, fixes), schema: FIXED, parse: Fixed, effort: 'medium' });
      return decks.map(({ deck, ...rest }) => ({ index: deck - 1, deck: rest })); // the prompts count decks from 1
    },
  };
}

export const modelJudge = (name: string, ask: Ask): Judge => ({
  name,
  judge: async (j, template): Promise<Report> => ask({ system: JUDGE_SYSTEM, prompt: judgePrompt(j, template), schema: REPORT, parse: ReportAnswer, effort: 'medium' }),
});

export const modelChief = (ask: Ask): Chief => ({
  decide: async (j, template, problems, reports) => {
    const d = await ask({ system: CHIEF_SYSTEM, prompt: chiefPrompt(j, template, problems, reports), schema: DECISION, parse: Decision, effort: 'medium' });
    return { fixes: d.fixes.map((f) => ({ ...f, deck: f.deck - 1 })), notes: d.notes };
  },
});
