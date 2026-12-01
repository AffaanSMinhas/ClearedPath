type LLMOpts = { maxTokens?: number; temperature?: number; label?: string }
const PROVIDER   = (Deno.env.get('LLM_PROVIDER') ?? 'groq').toLowerCase()
const MODEL      = Deno.env.get('LLM_MODEL') ?? Deno.env.get('GROQ_MODEL') ?? 'openai/gpt-oss-120b'
const TIMEOUT_MS = 90_000
export function llmInfo(): { provider: string; model: string } { return { provider: PROVIDER, model: MODEL } }
function requireKey(name: string): string { const v = Deno.env.get(name); if (!v) throw new Error(`${name} is not set`); return v }
function errMessage(err: unknown): string { return err instanceof Error ? err.message : String(err) }
export async function callLLM(system: string, user: string, opts: LLMOpts = {}): Promise<string> {
  const { maxTokens = 1000, temperature = 0.35, label = 'llm' } = opts
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    let text: string | undefined
    if (PROVIDER === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': requireKey('ANTHROPIC_API_KEY'), 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, temperature, system, messages: [{ role: 'user', content: user }] }),
        signal: controller.signal,
      })
      const data = await res.json().catch(() => ({})) as Record<string, any>
      if (!res.ok) throw new Error(`anthropic ${res.status}: ${data?.error?.message ?? 'unknown error'}`)
      text = data?.content?.[0]?.text?.trim()
    } else {
      const url = PROVIDER === 'openai' ? 'https://api.openai.com/v1/chat/completions' : 'https://api.groq.com/openai/v1/chat/completions'
      const apiKey = PROVIDER === 'openai' ? requireKey('OPENAI_API_KEY') : requireKey('GROQ_API_KEY')
      const body: Record<string, unknown> = { model: MODEL, max_tokens: maxTokens, temperature,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }
      if (PROVIDER === 'groq' && MODEL.startsWith('openai/gpt-oss')) { body.reasoning_effort = 'low'; body.include_reasoning = false }
      const res = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal })
      const data = await res.json().catch(() => ({})) as Record<string, any>
      if (!res.ok) throw new Error(`${PROVIDER} ${res.status}: ${data?.error?.message ?? 'unknown error'}`)
      const msg = data?.choices?.[0]?.message
      text = (msg?.content?.trim()) || (msg?.reasoning_content?.trim()) || (data?.choices?.[0]?.text?.trim()) || ''
    }
    if (!text) throw new Error('Empty LLM response')
    return text
  } catch (err) { console.error(`[${label}]`, errMessage(err)); throw err }
  finally { clearTimeout(timer) }
}
