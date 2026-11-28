// Optional LLM rewrite of the deterministic explanation. The model may only rephrase: any number it
// introduces that is not in the source text causes the template to be used instead.
export async function rewriteExplanation(template: string, cfg: { enabled?: boolean; model?: string }): Promise<{ text: string; source: 'llm' | 'template' }> {
  const key = Deno.env.get('GROQ_API_KEY');
  if (!cfg?.enabled || !key) return { text: template, source: 'template' };
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', signal: AbortSignal.timeout(15_000),
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: cfg.model ?? 'llama-3.3-70b-versatile', temperature: 0.2, max_tokens: 400,
        messages: [
          { role: 'system', content: 'Rewrite the sports analysis into clear, neutral prose for bettors. Use only facts and numbers given. Do not add facts, numbers, predictions, hype or guarantees. Keep the final sentence that predictions are not guarantees.' },
          { role: 'user', content: template },
        ],
      }),
    });
    if (!res.ok) return { text: template, source: 'template' };
    const text: string = (await res.json()).choices?.[0]?.message?.content?.trim() ?? '';
    const nums = (s: string) => new Set(s.match(/\d+(?:\.\d+)?/g) ?? []);
    const allowed = nums(template);
    if (!text || [...nums(text)].some((n) => !allowed.has(n))) return { text: template, source: 'template' };
    return { text, source: 'llm' };
  } catch {
    return { text: template, source: 'template' };
  }
}
