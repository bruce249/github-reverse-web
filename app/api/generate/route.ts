import { NextRequest, NextResponse } from 'next/server'
import { buildReversePromptPrompt, buildImprovementsPrompt } from '@/lib/prompts'
import { queryLLM } from '@/lib/llm'
import type { RepoContext } from '@/lib/github'

export async function POST(req: NextRequest) {
  try {
    const { action, context, summary } = await req.json() as {
      action: 'reverse' | 'improvements'
      context: RepoContext
      summary: string
    }

    if (!action || !context || !summary)
      return NextResponse.json({ error: 'Missing action, context, or summary' }, { status: 400 })

    const prompt =
      action === 'reverse'
        ? buildReversePromptPrompt(context, summary)
        : buildImprovementsPrompt(context, summary)

    const result = await queryLLM(prompt)
    return NextResponse.json(result)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
