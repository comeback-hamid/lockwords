// One model call that must answer with JSON of a given schema. Used by the V2 plan tasks (tailor, card content, quick checks).
// shortcut: plain fetch like src/llm/claude.ts; both move to the shared llm client when it is built (src/llm/README.md).
export type Fetch = typeof fetch;
export const STRONG_MODEL = 'claude-fable-5-2'; // the plan itself: one call per learner (docs/v2/README.md, "Models")
export const FAST_MODEL = 'claude-sonnet-5-5'; // a deck's cards: the learner waits for the first deck, and V1 decks are made with it

export async function askJson(o: { apiKey: string; fetchFn: Fetch; model: string; system: string; prompt: string; schema: object; maxTokens: number; timeoutMs: number; effort?: 'low' | 'medium' | 'high' }): Promise<unknown> {
  const res = await o.fetchFn('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': o.apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: o.model,
      max_tokens: o.maxTokens,
      system: o.system,
      messages: [{ role: 'user', content: o.prompt }],
      output_config: { effort: o.effort ?? 'low', format: { type: 'json_schema', schema: o.schema } },
    }),
    signal: AbortSignal.timeout(o.timeoutMs),
  });
  if (!res.ok) throw new Error(`model answered ${res.status}`);
  const body = (await res.json()) as { stop_reason?: string; content?: { type: string; text?: string }[] };
  if (body.stop_reason === 'refusal') throw new Error('model refused');
  if (body.stop_reason === 'max_tokens') throw new Error('model answer was cut off');
  const text = body.content?.find((c) => c.type === 'text')?.text ?? '';
  return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
}

const str = { type: 'string' } as const;
export const obj = (properties: Record<string, object>, required = Object.keys(properties)) => ({ type: 'object', additionalProperties: false, required, properties });
export const list = (items: object) => ({ type: 'array', items });
export { str };
