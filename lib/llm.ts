/**
 * Server-side LLM router.
 * Reads provider from env vars — no client-side keys needed.
 * Priority: ANTHROPIC > OPENAI > GOOGLE > GROK > OPENROUTER
 */

export interface LLMRequest { system: string; user: string }
export interface LLMResponse { text: string; provider: string; model: string }

function pickProvider(): { provider: string; apiKey: string; model: string } | null {
  if (process.env.ANTHROPIC_API_KEY)
    return { provider: 'anthropic', apiKey: process.env.ANTHROPIC_API_KEY, model: process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-4-20250514' }
  if (process.env.OPENAI_API_KEY)
    return { provider: 'openai', apiKey: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL ?? 'gpt-4.1-nano' }
  if (process.env.GOOGLE_API_KEY)
    return { provider: 'google', apiKey: process.env.GOOGLE_API_KEY, model: process.env.GOOGLE_MODEL ?? 'gemini-2.0-flash' }
  if (process.env.GROK_API_KEY)
    return { provider: 'grok', apiKey: process.env.GROK_API_KEY, model: process.env.GROK_MODEL ?? 'grok-2-latest' }
  if (process.env.OPENROUTER_API_KEY)
    return { provider: 'openrouter', apiKey: process.env.OPENROUTER_API_KEY, model: process.env.OPENROUTER_MODEL ?? 'anthropic/claude-3.5-sonnet' }
  return null
}

export async function queryLLM(req: LLMRequest): Promise<LLMResponse> {
  const p = pickProvider()
  if (!p) throw new Error('No LLM provider configured. Add an API key to Vercel environment variables.')

  let text: string

  if (p.provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': p.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: p.model,
        max_tokens: 16384,
        system: req.system,
        messages: [{ role: 'user', content: req.user }],
      }),
    })
    if (!res.ok) throw new Error(`Anthropic error: ${await res.text()}`)
    const data = await res.json()
    text = (data.content as Array<{ type: string; text?: string }>)
      .filter((b) => b.type === 'text').map((b) => b.text).join('\n')

  } else if (p.provider === 'google') {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${p.model}:generateContent?key=${p.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: req.system }] },
          contents: [{ parts: [{ text: req.user }] }],
          generationConfig: { temperature: 0.7, maxOutputTokens: 16384 },
        }),
      },
    )
    if (!res.ok) throw new Error(`Google error: ${await res.text()}`)
    const data = await res.json()
    text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? ''

  } else {
    // OpenAI-compatible (openai, grok, openrouter)
    const urls: Record<string, string> = {
      openai: 'https://api.openai.com/v1/chat/completions',
      grok: 'https://api.x.ai/v1/chat/completions',
      openrouter: 'https://openrouter.ai/api/v1/chat/completions',
    }
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${p.apiKey}`,
    }
    if (p.provider === 'openrouter') {
      headers['HTTP-Referer'] = 'https://github-reverse.vercel.app'
      headers['X-Title'] = 'GitHub Reverse'
    }
    const requestBody: Record<string, unknown> = {
      model: p.model,
      messages: [
        { role: 'system', content: req.system },
        { role: 'user', content: req.user },
      ],
    }

    if (p.provider === 'openai' && (p.model.startsWith('gpt-5') || p.model.startsWith('gpt-4.1'))) {
      requestBody.max_completion_tokens = 16384
    } else {
      requestBody.max_tokens = 16384
      requestBody.temperature = 0.7
    }

    const res = await fetch(urls[p.provider], {
      method: 'POST',
      headers,
      body: JSON.stringify(requestBody),
    })
    if (!res.ok) throw new Error(`${p.provider} error: ${await res.text()}`)
    const data = await res.json()
    text = data.choices?.[0]?.message?.content ?? ''
  }

  return { text, provider: p.provider, model: p.model }
}
