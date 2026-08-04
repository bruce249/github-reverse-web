import type { RepoAnalysisContext, RepoContext } from './github'

export function buildSummaryPrompt(ctx: RepoAnalysisContext) {
  const coverage = `${ctx.filesAnalyzed} relevant source/configuration files were read${ctx.sourceTruncated ? ' within the analysis budget; additional files exist but were not included' : ''}.`

  return {
    system: `You are a meticulous staff-level software architect performing a repository review. Your job is to explain what this specific project actually does from implementation evidence. Do not invent frameworks, flows, databases, APIs, or product behavior from folder names. A README can provide intent, but source code is the authority. Every material claim must cite one or more concrete file paths. End every paragraph and every architecture-map bullet with an evidence marker such as "(Evidence: api/analyze.py, frontend/app.js)". When evidence is incomplete, say exactly what is not evidenced instead of using vague words such as "likely", "appears", or "presumably". Return plain Markdown only: never wrap the response or any section in a Markdown code fence.`,
    user: `Create a useful, evidence-based technical brief for this GitHub repository.

Repository: ${ctx.owner}/${ctx.repo}
GitHub metadata: primary language = ${ctx.language ?? 'not reported'}, description = ${ctx.description ?? 'not provided'}, topics = ${ctx.topics.length ? ctx.topics.join(', ') : 'none'}.
Source coverage: ${coverage}

Return Markdown with these sections, in this exact order:

1. ## What this project is
   Explain the user-facing purpose and the actual outcome it produces in 2–4 precise sentences.
2. ## How it works end to end
   Describe the real execution/data flow from entry point through frontend, backend, integrations, storage, and output. If a layer does not exist, say so.
3. ## Architecture map
   Use 5–10 bullets. Each bullet must name a file or directory and explain its specific responsibility and relationship to the other pieces.
4. ## Stack and dependencies
   List only tools, frameworks, and services demonstrated in code or configuration. State where each is evidenced.
5. ## Important implementation details
   Call out domain logic, request/response behavior, algorithms, environment/configuration, and deployment details that a developer taking over the project must understand.
6. ## Gaps or unknowns
   Briefly list important things the inspected code does not establish. Do not turn this into generic improvement advice.

Quality bar:
- This must read like a developer who opened and followed the project, not a summary of names in a file tree.
- Prefer exact verbs: "POSTs", "parses", "stores", "renders", "calls", "returns".
- End every paragraph and every architecture-map bullet with an Evidence: path/to/file marker in parentheses. Do not create a separate citation list.
- Do not use triple-backtick code fences around the answer.
- Do not claim Flask, a database, Vercel deployment, MVC, or any other technology unless the source/configuration proves it.
- Aim for 700–1,100 words when evidence supports it. Be shorter only when the repository itself is genuinely small.

README (supporting context; do not treat it as proof of implementation):
---
${ctx.readmeSnippet ?? 'No README was found.'}
---

Repository file tree:
---
${ctx.fileTree}
---

Inspected source files:
${ctx.sourceCorpus || 'No readable source files were available. Clearly state that the analysis is based only on metadata and the README.'}`,
  }
}

export function buildReversePromptPrompt(ctx: RepoContext, summary: string) {
  return {
    system: `You are an expert prompt engineer and software architect. You produce one complete, self-contained prompt that someone can copy-paste into an AI assistant to rebuild a project from scratch. Output only the prompt itself. Do not add a preamble or closing remarks.`,
    user: `Create a single rebuild-from-scratch prompt from this evidence-based repository review.

Repository: ${ctx.owner}/${ctx.repo}
Review:
${summary}

File tree:
\`\`\`
${ctx.fileTree}
\`\`\`

The rebuild prompt must distinguish verified behavior from intentional implementation choices. Cover project setup, dependencies, directory layout, configuration, UI, API/routes, business logic, data models, error/loading states, tests, and deployment. Name concrete file paths and package names where the review proves them. Do not add features that are not supported by the review.`,
  }
}

export function buildImprovementsPrompt(ctx: RepoContext, summary: string) {
  return {
    system: `You are a pragmatic staff engineer performing a source-grounded technical review. Deliver all recommendations in one complete response. Do not present generic best practices as if they are repository-specific findings.`,
    user: `Suggest high-value improvements for this repository based on the evidence below.

Repository: ${ctx.owner}/${ctx.repo}
Source coverage: ${ctx.filesAnalyzed} files analyzed${ctx.sourceTruncated ? ' (coverage was bounded)' : ''}.
Review:
${summary}

File tree:
\`\`\`
${ctx.fileTree}
\`\`\`

Give 6–10 recommendations. For each, include:
- Priority: High, Medium, or Low
- The exact file(s) or subsystem it applies to
- What should change
- Why it matters for this particular project

Balance product, reliability, security, performance, architecture, and developer experience only when supported by the evidence. If the source review leaves an area unknown, label it as an open question rather than making a claim.`,
  }
}
