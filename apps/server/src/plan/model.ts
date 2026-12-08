// One model call that must answer with JSON of a given schema. Used by the V2 plan tasks (tailor, card content, quick checks).
// shortcut: plain fetch like src/llm/claude.ts; both move to the shared llm client when it is built (src/llm/README.md).
export type Fetch = typeof fetch;
// Every piece of word content is made with the strongest models (Hamid, 2026-12-08): gpt-6.2-astra writes, Claude
// Fable is the backup. No Sonnet or Haiku for words, translations, examples, meanings, checks or plans.
export const STRONG_MODEL = 'claude-fable-5-2';
// The content recipe (Hamid, 2026-12-07; docs/content-recipe.md): gpt-6.2-astra writes all word content when the server
// has an OpenAI key. The Claude model a task names is the backup when OpenAI fails. Claude Fable checks the level:
// the checker is always from another company than the writer.
export const WRITER_MODEL = 'gpt-6.2-astra';
export const JUDGE_MODEL = 'claude-fable-5-2';

type Ask = { apiKey: string; fetchFn: Fetch; model: string; system: string; prompt: string; schema: object; maxTokens: number; timeoutMs: number; effort?: 'low' | 'medium' | 'high'; openaiKey?: string };

export async function askJson(o: Ask): Promise<unknown> {
  if (o.openaiKey) {
    try {
      return await askOpenAi({ ...o, openaiKey: o.openaiKey });
    } catch (e) {
      console.warn(`writer ${WRITER_MODEL} failed, the backup ${o.model} answers: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return askClaude(o);
}

// The Responses API with a JSON schema. The model thinks before it answers, and its thinking counts in the output
// limit, so the limit is raised: a cut answer is an error and goes to the backup.
async function askOpenAi(o: Ask & { openaiKey: string }): Promise<unknown> {
  const res = await o.fetchFn('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { authorization: `Bearer ${o.openaiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: WRITER_MODEL,
      instructions: o.system,
      input: o.prompt,
      max_output_tokens: Math.max(o.maxTokens * 2, 8000),
      reasoning: { effort: o.effort ?? 'low' },
      text: { format: { type: 'json_schema', name: 'answer', schema: o.schema, strict: false } },
    }),
    signal: AbortSignal.timeout(o.timeoutMs),
  });
  if (!res.ok) throw new Error(`model answered ${res.status}`);
  const body = (await res.json()) as { status?: string; output_text?: string; output?: { type: string; content?: { type: string; text?: string }[] }[] };
  if (body.status && body.status !== 'completed') throw new Error(`model answer was ${body.status}`);
  const text = body.output_text ?? (body.output ?? []).flatMap((o) => o.content ?? []).filter((c) => c.type === 'output_text').map((c) => c.text ?? '').join('');
  return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
}

async function askClaude(o: Ask): Promise<unknown> {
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
