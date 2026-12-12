// The OpenAI credit check (b20-language-guess, Hamid 2026-12-12): before any model call of a reviewed run, one tiny call
// to the writer model. With no key, a bad key or no credit the run stops and writes nothing, and the agent tells Hamid.
// It never falls back to another model. The key is never printed. Plain types only: scripts/translate.mjs imports it.
export const WRITER = 'gpt-6.2-astra';

export async function creditCheck(key: string | undefined, fetchFn: typeof fetch = fetch): Promise<{ ok: boolean; message: string }> {
  const stop = (why: string) => ({ ok: false, message: `Stopped before any model call: ${why}. Nothing was written. Tell Hamid; do not use another model.` });
  if (!key) return stop('no OpenAI key (OPENAI_API_KEY, or ~/.config/ai-keys/keys.env, or ~/.config/lockwords/secrets.env)');
  let res: Response;
  try {
    res = await fetchFn('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: WRITER, input: 'Say OK', max_output_tokens: 16 }),
    });
  } catch (error) {
    return stop(`OpenAI could not be reached (${error instanceof Error ? error.message : 'network error'})`);
  }
  if (res.ok) return { ok: true, message: `The OpenAI key has credit (${WRITER} answered).` };
  const body = (await res.json().catch(() => ({}))) as { error?: { code?: string; type?: string } };
  const code = body.error?.code ?? body.error?.type ?? '';
  if (code === 'insufficient_quota' || res.status === 402) return stop(`the OpenAI key has no credit (${res.status} ${code})`);
  if (res.status === 401) return stop(`OpenAI refused the key (401 ${code})`);
  return stop(`OpenAI answered ${res.status} ${code}`.trim());
}
