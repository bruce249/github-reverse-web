import type { RepoContext } from './github'

export function buildSummaryPrompt(ctx: RepoContext) {
  return {
    system: `You are a senior software architect. Analyze GitHub repositories and produce concise, insightful summaries. Be specific about technologies, patterns, and architecture. Use markdown formatting.`,
    user: `Analyze this GitHub repository and provide a concise architectural summary.

**Repository:** ${ctx.owner}/${ctx.repo}
**Primary Language:** ${ctx.language ?? 'Unknown'}
**Description:** ${ctx.description ?? 'No description provided'}
**Topics:** ${ctx.topics.length > 0 ? ctx.topics.join(', ') : 'None'}

**File Structure:**
\`\`\`
${ctx.fileTree}
\`\`\`
${ctx.readmeSnippet ? `\n**README (excerpt):**\n${ctx.readmeSnippet}\n` : ''}
Please provide:
1. **Purpose** — What does this project do? (2-3 sentences)
2. **Tech Stack** — Languages, frameworks, and key libraries
3. **Architecture** — How is the code organized? What patterns are used?
4. **Key Components** — The most important files/modules and what they do

Keep it under 400 words. Be specific, not generic.`,
  }
}

export function buildReversePromptPrompt(ctx: RepoContext, summary: string) {
  return {
    system: `You are an expert prompt engineer and software architect. You produce a single, complete, self-contained prompt that someone can copy-paste directly into an AI assistant to rebuild a project from scratch. Output ONLY the prompt itself — no preamble, no "here is your prompt", no closing remarks.`,
    user: `Based on the following repository analysis, generate a single unified "rebuild from scratch" prompt.

**Repository:** ${ctx.owner}/${ctx.repo}
**Summary:**
${summary}

**File Structure:**
\`\`\`
${ctx.fileTree}
\`\`\`

Output ONLY the prompt itself. Start directly with the instruction. Cover: project setup, dependencies, directory structure, configuration files, all core modules in build order, data models, API/routing, business logic, styling/UI, and build/deployment. Be specific about package names and file paths. One continuous document.`,
  }
}

export function buildImprovementsPrompt(ctx: RepoContext, summary: string) {
  return {
    system: `You are a senior software consultant performing a technical review. Deliver all recommendations in one complete response.`,
    user: `Based on the following repository analysis, suggest meaningful improvements. Deliver ALL recommendations in a single complete response.

**Repository:** ${ctx.owner}/${ctx.repo}
**Summary:**
${summary}

**File Structure:**
\`\`\`
${ctx.fileTree}
\`\`\`

Cover: missing features, architecture improvements, performance optimizations, security enhancements, developer experience, scalability considerations. For each: what to change, why it matters, priority (High/Medium/Low). 6-10 recommendations. Markdown formatting.`,
  }
}
