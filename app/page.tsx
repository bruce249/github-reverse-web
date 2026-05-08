'use client'

import { useState, useRef } from 'react'
import ReactMarkdown from 'react-markdown'

// ── types ──────────────────────────────────────────────────────────────────
type Action = 'reverse' | 'improvements'

interface RepoContext {
  owner: string
  repo: string
  description: string | null
  stars: number
  language: string | null
  topics: string[]
  fileTree: string
  truncated: boolean
  readmeSnippet?: string
}

interface AnalyzeResult {
  context: RepoContext
  summary: { text: string; provider: string; model: string }
}

type Phase =
  | { id: 'idle' }
  | { id: 'loading'; label: string }
  | { id: 'summary'; data: AnalyzeResult }
  | { id: 'loading-action'; data: AnalyzeResult; action: Action }
  | { id: 'result'; data: AnalyzeResult; action: Action; text: string; provider: string; model: string }
  | { id: 'error'; message: string }

// ── sub-components ─────────────────────────────────────────────────────────
function MdView({ text }: { text: string }) {
  return (
    <ReactMarkdown
      components={{
        h1: ({ children }) => <h1 className="text-2xl font-bold mt-6 mb-3 text-white">{children}</h1>,
        h2: ({ children }) => <h2 className="text-xl font-semibold mt-5 mb-2 text-white">{children}</h2>,
        h3: ({ children }) => <h3 className="text-lg font-medium mt-4 mb-2 text-gray-200">{children}</h3>,
        p: ({ children }) => <p className="mb-3 text-gray-300 leading-relaxed">{children}</p>,
        ul: ({ children }) => <ul className="mb-3 ml-5 list-disc space-y-1 text-gray-300">{children}</ul>,
        ol: ({ children }) => <ol className="mb-3 ml-5 list-decimal space-y-1 text-gray-300">{children}</ol>,
        li: ({ children }) => <li className="leading-relaxed">{children}</li>,
        code: ({ children, className }) =>
          className ? (
            <code className="block bg-gray-900 border border-gray-700 rounded p-3 text-sm text-green-300 font-mono overflow-x-auto mb-3">{children}</code>
          ) : (
            <code className="bg-gray-800 text-green-300 font-mono text-sm px-1.5 py-0.5 rounded">{children}</code>
          ),
        pre: ({ children }) => <pre className="mb-3">{children}</pre>,
        blockquote: ({ children }) => <blockquote className="border-l-4 border-gray-600 pl-4 italic text-gray-400 mb-3">{children}</blockquote>,
        strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
        a: ({ children, href }) => <a href={href} className="text-blue-400 hover:underline" target="_blank" rel="noopener noreferrer">{children}</a>,
      }}
    >
      {text}
    </ReactMarkdown>
  )
}

function RepoBadge({ ctx }: { ctx: RepoContext }) {
  return (
    <div className="flex items-center gap-3 flex-wrap">
      <span className="font-mono text-sm text-gray-300 bg-gray-800 px-3 py-1 rounded-full border border-gray-700">
        {ctx.owner}/{ctx.repo}
      </span>
      {ctx.language && (
        <span className="text-xs text-gray-400 bg-gray-800 px-2 py-1 rounded-full border border-gray-700">
          {ctx.language}
        </span>
      )}
      <span className="text-xs text-gray-400">
        ★ {ctx.stars.toLocaleString()}
      </span>
    </div>
  )
}

function ProviderBadge({ provider, model }: { provider: string; model: string }) {
  return (
    <span className="text-xs text-gray-500 bg-gray-800 px-2 py-0.5 rounded border border-gray-700 font-mono">
      {provider} / {model}
    </span>
  )
}

function ActionCard({
  title,
  description,
  icon,
  onClick,
  loading,
}: {
  title: string
  description: string
  icon: string
  onClick: () => void
  loading: boolean
}) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className="group flex flex-col gap-2 p-5 rounded-xl border border-gray-700 bg-gray-900 hover:border-blue-500 hover:bg-gray-800 transition-all text-left disabled:opacity-50 disabled:cursor-not-allowed"
    >
      <div className="text-2xl">{icon}</div>
      <div className="font-semibold text-white group-hover:text-blue-300 transition-colors">{title}</div>
      <div className="text-sm text-gray-400">{description}</div>
    </button>
  )
}

// ── main page ──────────────────────────────────────────────────────────────
export default function Home() {
  const [phase, setPhase] = useState<Phase>({ id: 'idle' })
  const [input, setInput] = useState('')
  const [copied, setCopied] = useState(false)
  const requestId = useRef(0)

  async function analyze() {
    const repo = input.trim()
    if (!repo) return
    const id = ++requestId.current
    setPhase({ id: 'loading', label: 'Fetching repository...' })

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repo }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Analysis failed')
      if (requestId.current !== id) return
      setPhase({ id: 'summary', data: data as AnalyzeResult })
    } catch (err) {
      if (requestId.current !== id) return
      setPhase({ id: 'error', message: err instanceof Error ? err.message : 'Unknown error' })
    }
  }

  async function runAction(data: AnalyzeResult, action: Action) {
    const id = ++requestId.current
    setPhase({ id: 'loading-action', data, action })

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, context: data.context, summary: data.summary.text }),
      })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error ?? 'Generation failed')
      if (requestId.current !== id) return
      setPhase({
        id: 'result',
        data,
        action,
        text: result.text,
        provider: result.provider,
        model: result.model,
      })
    } catch (err) {
      if (requestId.current !== id) return
      setPhase({ id: 'error', message: err instanceof Error ? err.message : 'Unknown error' })
    }
  }

  function copyText(text: string) {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  const isLoading = phase.id === 'loading' || phase.id === 'loading-action'

  return (
    <div className="min-h-screen flex flex-col bg-gray-950 text-gray-100">
      {/* header */}
      <header className="border-b border-gray-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-xl font-bold tracking-tight">GitHub Reverse</span>
          <span className="text-xs text-gray-500 bg-gray-800 px-2 py-0.5 rounded-full border border-gray-700">AI</span>
        </div>
        <a
          href="https://github.com/bruce249/Github_Reverse"
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm text-gray-400 hover:text-white transition-colors"
        >
          GitHub
        </a>
      </header>

      <main className="flex-1 flex flex-col items-center px-4 py-16">
        {/* hero — shown on idle/error */}
        {(phase.id === 'idle' || phase.id === 'error') && (
          <div className="w-full max-w-2xl flex flex-col items-center gap-8">
            <div className="text-center flex flex-col gap-3">
              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight bg-gradient-to-br from-white to-gray-400 bg-clip-text text-transparent">
                Reverse any GitHub repo
              </h1>
              <p className="text-gray-400 text-lg max-w-lg mx-auto">
                Paste a repository and get an AI-generated summary, rebuild prompt, or improvement suggestions.
              </p>
            </div>

            <div className="w-full flex flex-col gap-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && !isLoading && analyze()}
                  placeholder="owner/repo or https://github.com/owner/repo"
                  className="flex-1 bg-gray-900 border border-gray-700 rounded-lg px-4 py-3 text-sm font-mono placeholder-gray-600 focus:outline-none focus:border-blue-500 transition-colors"
                  autoFocus
                  suppressHydrationWarning
                />
                <button
                  onClick={analyze}
                  disabled={isLoading || !input.trim()}
                  className="px-5 py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors text-sm"
                >
                  Analyze
                </button>
              </div>
              {phase.id === 'error' && (
                <p className="text-red-400 text-sm bg-red-900/20 border border-red-800 rounded-lg px-4 py-3">
                  {phase.message}
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2 justify-center">
              {['vercel/next.js', 'facebook/react', 'microsoft/vscode'].map((ex) => (
                <button
                  key={ex}
                  onClick={() => { setInput(ex); }}
                  className="text-xs text-gray-500 hover:text-gray-300 bg-gray-800 hover:bg-gray-700 border border-gray-700 px-3 py-1.5 rounded-full transition-colors font-mono"
                  suppressHydrationWarning
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* loading */}
        {isLoading && (
          <div className="flex flex-col items-center gap-4 mt-16">
            <div className="w-10 h-10 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-gray-400 text-sm">
              {'label' in phase ? phase.label : phase.id === 'loading-action' ? (phase.action === 'reverse' ? 'Generating rebuild prompt...' : 'Generating improvements...') : ''}
            </p>
          </div>
        )}

        {/* summary view */}
        {phase.id === 'summary' && (
          <div className="w-full max-w-3xl flex flex-col gap-6">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <RepoBadge ctx={phase.data.context} />
              <ProviderBadge provider={phase.data.summary.provider} model={phase.data.summary.model} />
            </div>

            {phase.data.context.truncated && (
              <p className="text-xs text-yellow-500 bg-yellow-900/20 border border-yellow-800 rounded px-3 py-2">
                File tree was truncated by GitHub. Summary may be incomplete.
              </p>
            )}

            <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
              <MdView text={phase.data.summary.text} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <ActionCard
                icon="🔁"
                title="Rebuild Prompt"
                description="Generate a complete AI prompt to recreate this project from scratch."
                onClick={() => runAction(phase.data, 'reverse')}
                loading={false}
              />
              <ActionCard
                icon="✨"
                title="Improvement Ideas"
                description="Get concrete suggestions to improve architecture, DX, and features."
                onClick={() => runAction(phase.data, 'improvements')}
                loading={false}
              />
            </div>

            <button
              onClick={() => { setPhase({ id: 'idle' }); setInput(''); }}
              className="self-start text-sm text-gray-500 hover:text-gray-300 transition-colors"
            >
              ← Analyze another repo
            </button>
          </div>
        )}

        {/* result view */}
        {phase.id === 'result' && (
          <div className="w-full max-w-3xl flex flex-col gap-6">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <RepoBadge ctx={phase.data.context} />
                <span className="text-xs text-gray-500">
                  {phase.action === 'reverse' ? 'Rebuild Prompt' : 'Improvements'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <ProviderBadge provider={phase.provider} model={phase.model} />
                <button
                  onClick={() => copyText(phase.text)}
                  className="text-xs bg-gray-800 hover:bg-gray-700 border border-gray-700 px-3 py-1.5 rounded-lg transition-colors"
                >
                  {copied ? 'Copied!' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
              <MdView text={phase.text} />
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setPhase({ id: 'summary', data: phase.data })}
                className="text-sm text-gray-500 hover:text-gray-300 transition-colors"
              >
                ← Back to summary
              </button>
              <button
                onClick={() => { setPhase({ id: 'idle' }); setInput(''); }}
                className="text-sm text-gray-500 hover:text-gray-300 transition-colors"
              >
                Analyze another repo
              </button>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-gray-800 px-6 py-4 text-center text-xs text-gray-600">
        GitHub Reverse — powered by AI. No keys needed.
      </footer>
    </div>
  )
}
