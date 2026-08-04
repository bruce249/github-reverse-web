import { NextRequest, NextResponse } from 'next/server'
import { fetchRepoContext, parseRepoInput, toPublicRepoContext } from '@/lib/github'
import { buildSummaryPrompt } from '@/lib/prompts'
import { queryLLM } from '@/lib/llm'

export async function POST(req: NextRequest) {
  try {
    const { repo } = await req.json()
    if (!repo) return NextResponse.json({ error: 'Missing repo field' }, { status: 400 })

    const parsed = parseRepoInput(repo)
    if (!parsed) return NextResponse.json({ error: 'Invalid repo format. Use owner/repo or a GitHub URL.' }, { status: 400 })

    const analysisContext = await fetchRepoContext(parsed.owner, parsed.repo)
    const prompt = buildSummaryPrompt(analysisContext)
    const result = await queryLLM(prompt)
    const context = toPublicRepoContext(analysisContext)

    return NextResponse.json({ context, summary: result })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
