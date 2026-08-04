'use client'

import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  BrainCircuit,
  Check,
  ChevronRight,
  CircleAlert,
  Code2,
  Copy,
  ExternalLink,
  FileCode2,
  GitBranch,
  GitFork,
  Lightbulb,
  Network,
  Rocket,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  WandSparkles,
  Zap,
} from 'lucide-react'

type Action = 'reverse' | 'improvements'
type HomeSection = 'how-it-works' | 'capabilities'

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
  filesAnalyzed: number
  sourceTruncated: boolean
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

const examples = ['vercel/next.js', 'facebook/react', 'microsoft/vscode']

const loadingSteps = [
  { title: 'Connect to GitHub', detail: 'Reading repository metadata', icon: GitFork },
  { title: 'Map the codebase', detail: 'Finding patterns and key files', icon: Network },
  { title: 'Build your brief', detail: 'Turning signals into insight', icon: BrainCircuit },
]

const generationSteps = [
  { title: 'Use the repository readout', detail: 'Loading the verified project context', icon: BookOpen },
  { title: 'Compose the blueprint', detail: 'Turning architecture into build instructions', icon: Network },
  { title: 'Format the deliverable', detail: 'Preparing a copy-ready prompt', icon: WandSparkles },
]

function formatStars(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`
  return value.toLocaleString()
}

function friendlyError(message: string) {
  if (message.includes('invalid_api_key') || message.includes('Incorrect API key')) {
    return 'Your AI provider rejected the configured API key. Update OPENAI_API_KEY in .env.local and restart the app.'
  }
  if (message.includes('rate limit')) return message
  return message.replace(/^Error:\s*/i, '')
}

function Spinner({ size = 18, className = '' }: { size?: number; className?: string }) {
  const spinnerRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    let frame = 0
    const startedAt = performance.now()
    const rotate = (now: number) => {
      if (spinnerRef.current) spinnerRef.current.style.transform = `rotate(${((now - startedAt) / 850) * 360}deg)`
      frame = window.requestAnimationFrame(rotate)
    }
    frame = window.requestAnimationFrame(rotate)
    return () => window.cancelAnimationFrame(frame)
  }, [])

  return <span ref={spinnerRef} className={`spinner-ring ${className}`} style={{ width: size, height: size }} aria-label="Loading" role="status" />
}

function MdView({ text }: { text: string }) {
  return (
    <ReactMarkdown
      components={{
        h1: ({ children }) => <h1 className="markdown-h1">{children}</h1>,
        h2: ({ children }) => <h2 className="markdown-h2">{children}</h2>,
        h3: ({ children }) => <h3 className="markdown-h3">{children}</h3>,
        p: ({ children }) => <p className="markdown-p">{children}</p>,
        ul: ({ children }) => <ul className="markdown-list">{children}</ul>,
        ol: ({ children }) => <ol className="markdown-list markdown-ordered">{children}</ol>,
        li: ({ children }) => <li>{children}</li>,
        code: ({ children, className }) =>
          className ? (
            <code className="markdown-code-block">{children}</code>
          ) : (
            <code className="markdown-code">{children}</code>
          ),
        pre: ({ children }) => <pre className="markdown-pre">{children}</pre>,
        blockquote: ({ children }) => <blockquote className="markdown-quote">{children}</blockquote>,
        strong: ({ children }) => <strong className="text-white">{children}</strong>,
        a: ({ children, href }) => (
          <a href={href} className="text-cyan-300 hover:text-cyan-200 underline underline-offset-4" target="_blank" rel="noopener noreferrer">
            {children}
          </a>
        ),
      }}
    >
      {text}
    </ReactMarkdown>
  )
}

function Brand({ onHome }: { onHome: () => void }) {
  return (
    <button type="button" onClick={onHome} className="flex items-center gap-3 text-left" aria-label="GitHub Reverse home">
      <span className="brand-mark"><GitBranch size={18} strokeWidth={2.5} /></span>
      <span className="text-[15px] font-semibold tracking-[-0.02em] text-white">GitHub Reverse</span>
      <span className="hidden rounded-full border border-cyan-400/20 bg-cyan-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-300 sm:inline-flex">
        AI
      </span>
    </button>
  )
}

function Header({ onNavigate }: { onNavigate: (section?: HomeSection) => void }) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#070b14]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between px-5 sm:px-8">
        <Brand onHome={() => onNavigate()} />
        <nav className="hidden items-center gap-7 text-sm text-slate-400 md:flex">
          <button type="button" className="transition-colors hover:text-white" onClick={() => onNavigate('how-it-works')}>How it works</button>
          <button type="button" className="transition-colors hover:text-white" onClick={() => onNavigate('capabilities')}>Capabilities</button>
          <a className="inline-flex items-center gap-1.5 transition-colors hover:text-white" href="https://github.com/bruce249/git_reverse" target="_blank" rel="noopener noreferrer">
            Open source <ArrowUpRight size={14} />
          </a>
        </nav>
        <div className="hidden items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-slate-400 sm:flex">
          <span className="status-dot" />
          Ready when you are
        </div>
        <a className="text-slate-400 transition-colors hover:text-white md:hidden" href="https://github.com/bruce249/git_reverse" target="_blank" rel="noopener noreferrer" aria-label="Open GitHub repository">
          <GitFork size={19} />
        </a>
      </div>
    </header>
  )
}

function RepositoryInput({
  input,
  setInput,
  isLoading,
  onAnalyze,
  onExample,
}: {
  input: string
  setInput: (value: string) => void
  isLoading: boolean
  onAnalyze: () => void
  onExample: (value: string) => void
}) {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="search-shell">
        <div className="mb-3 flex items-center justify-between px-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
          <span className="inline-flex items-center gap-2"><Search size={13} /> Repository URL</span>
          <span className="hidden text-slate-600 sm:inline">Public repositories only</span>
        </div>
        <div className="relative flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <GitBranch className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={19} />
            <input
              type="text"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && !isLoading && onAnalyze()}
              placeholder="owner/repo or github.com/owner/repo"
              className="h-14 w-full rounded-xl border border-white/[0.1] bg-[#0b1220] pl-12 pr-10 font-mono text-[13px] text-slate-100 outline-none transition-all placeholder:text-slate-600 focus:border-cyan-400/70 focus:bg-[#0d1727] focus:ring-4 focus:ring-cyan-400/10"
              autoFocus
              aria-label="GitHub repository URL"
            />
            {input && (
              <button className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 transition-colors hover:bg-white/10 hover:text-white" onClick={() => setInput('')} aria-label="Clear repository input">
                <span className="text-lg leading-none">×</span>
              </button>
            )}
          </div>
          <button
            onClick={onAnalyze}
            disabled={isLoading || !input.trim()}
            className="primary-button h-14 shrink-0 px-6 disabled:cursor-not-allowed disabled:opacity-45 sm:min-w-[142px]"
          >
            {isLoading ? <Spinner size={18} /> : <Sparkles size={18} />}
            {isLoading ? 'Analyzing' : 'Analyze repo'}
          </button>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 px-1">
          <span className="mr-1 text-xs text-slate-600">Try an example</span>
          {examples.map((example) => (
            <button key={example} onClick={() => onExample(example)} className="example-chip">
              {example}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function ErrorNotice({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mt-5 flex items-start gap-3 rounded-xl border border-rose-400/20 bg-rose-400/[0.07] p-4 text-left" role="alert">
      <CircleAlert className="mt-0.5 shrink-0 text-rose-300" size={18} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-rose-100">We couldn&apos;t complete that analysis</p>
        <p className="mt-1 text-sm leading-6 text-rose-200/70">{friendlyError(message)}</p>
        <button onClick={onRetry} className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-rose-200 transition-colors hover:text-white">
          Try again <ChevronRight size={13} />
        </button>
      </div>
    </div>
  )
}

function Hero({ input, setInput, isLoading, error, onAnalyze, onExample, onRetry }: {
  input: string
  setInput: (value: string) => void
  isLoading: boolean
  error?: string
  onAnalyze: () => void
  onExample: (value: string) => void
  onRetry: () => void
}) {
  return (
    <section className="relative overflow-hidden px-5 pb-20 pt-16 sm:px-8 sm:pt-24 lg:pb-28 lg:pt-28">
      <div className="hero-orb hero-orb-one" />
      <div className="hero-orb hero-orb-two" />
      <div className="relative mx-auto flex max-w-5xl flex-col items-center text-center">
        <div className="eyebrow"><span className="eyebrow-spark"><Sparkles size={12} /></span> Turn any codebase into clarity</div>
        <h1 className="mt-7 max-w-4xl text-[clamp(3rem,8vw,6.8rem)] font-semibold leading-[0.92] tracking-[-0.075em] text-white">
          See the thinking<br /><span className="headline-gradient">behind the code.</span>
        </h1>
        <p className="mt-7 max-w-2xl text-base leading-7 text-slate-400 sm:text-lg sm:leading-8">
          Drop in a GitHub repository and get an architectural readout, a rebuild-ready prompt, and the next moves that will make the project better.
        </p>
        <div className="mt-10 w-full sm:mt-12">
          <RepositoryInput input={input} setInput={setInput} isLoading={isLoading} onAnalyze={onAnalyze} onExample={onExample} />
          {error && <div className="mx-auto max-w-3xl"><ErrorNotice message={error} onRetry={onRetry} /></div>}
        </div>
        <div className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-3 text-xs text-slate-500">
          <span className="inline-flex items-center gap-2"><ShieldCheck size={14} className="text-emerald-400" /> No code stored</span>
          <span className="inline-flex items-center gap-2"><Zap size={14} className="text-amber-300" /> Results in seconds</span>
          <span className="inline-flex items-center gap-2"><Code2 size={14} className="text-cyan-300" /> Built for builders</span>
        </div>
      </div>
    </section>
  )
}

function CapabilityCards() {
  const cards = [
    { icon: BarChart3, number: '01', title: 'Architecture, decoded', text: 'Understand what the project does, how it is organized, and where the important decisions live.', color: 'text-cyan-300', bg: 'bg-cyan-400/[0.08]' },
    { icon: WandSparkles, number: '02', title: 'A prompt you can use', text: 'Turn the repository into a detailed, copy-ready brief for rebuilding or extending it with AI.', color: 'text-violet-300', bg: 'bg-violet-400/[0.08]' },
    { icon: Lightbulb, number: '03', title: 'Your next advantage', text: 'Get focused recommendations across product, performance, security, and developer experience.', color: 'text-amber-300', bg: 'bg-amber-400/[0.08]' },
  ]
  return (
    <section id="capabilities" className="mx-auto max-w-6xl px-5 pb-24 sm:px-8 lg:pb-32">
      <div className="section-rule mb-10" />
      <div className="grid gap-4 md:grid-cols-3">
        {cards.map(({ icon: Icon, number, title, text, color, bg }) => (
          <div key={title} className="feature-card group">
            <div className="flex items-start justify-between">
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${bg} ${color}`}><Icon size={19} /></span>
              <span className="font-mono text-xs text-slate-700">{number}</span>
            </div>
            <h3 className="mt-7 text-[17px] font-semibold tracking-[-0.02em] text-white">{title}</h3>
            <p className="mt-3 text-sm leading-6 text-slate-500">{text}</p>
            <div className="mt-6 flex items-center gap-1 text-xs font-semibold text-slate-600 transition-colors group-hover:text-slate-300">Explore signal <ArrowUpRight size={13} /></div>
          </div>
        ))}
      </div>
    </section>
  )
}

function HowItWorks() {
  return (
    <section id="how-it-works" className="border-y border-white/[0.06] bg-white/[0.018] px-5 py-20 sm:px-8 lg:py-24">
      <div className="mx-auto max-w-6xl">
        <div className="mb-12 max-w-xl">
          <p className="eyebrow text-slate-500">From URL to aha moment</p>
          <h2 className="mt-4 text-3xl font-semibold tracking-[-0.05em] text-white sm:text-4xl">A sharper way to meet an unfamiliar codebase.</h2>
        </div>
        <div className="grid gap-8 md:grid-cols-3 md:gap-5">
          {[['01', 'Point it at a repo', 'Paste a public GitHub URL. We fetch its metadata, README, and a filtered view of the file tree.', GitFork], ['02', 'Let the signals connect', 'The analyzer combines structure and context to surface the patterns that matter—not just a file dump.', Network], ['03', 'Move with confidence', 'Use the brief to onboard faster, rebuild with precision, or decide what to improve next.', Rocket]].map(([number, title, text, Icon]) => {
            const StepIcon = Icon as typeof GitFork
            return (
              <div key={number as string} className="relative border-l border-white/[0.1] pl-5 md:border-l-0 md:pl-0 md:pr-8">
                <span className="font-mono text-xs text-cyan-300/80">{number as string}</span>
                <StepIcon className="absolute -left-[9px] top-0 bg-[#0d111b] text-slate-600 md:relative md:left-auto md:top-auto md:mt-6 md:block" size={17} />
                <h3 className="mt-5 text-base font-semibold text-white">{title as string}</h3>
                <p className="mt-3 text-sm leading-6 text-slate-500">{text as string}</p>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function LoadingView({ action }: { action?: Action }) {
  const [activeStep, setActiveStep] = useState(0)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const steps = action ? generationSteps : loadingSteps
  useEffect(() => {
    const timer = window.setInterval(() => setActiveStep((step) => Math.min(step + 1, 2)), 1500)
    const clock = window.setInterval(() => setElapsedSeconds((seconds) => seconds + 1), 1000)
    return () => {
      window.clearInterval(timer)
      window.clearInterval(clock)
    }
  }, [])
  const progress = activeStep === 0 ? 18 : activeStep === 1 ? 52 : 82
  const currentStatus = steps[activeStep]?.detail ?? 'Finishing the response'
  return (
    <main className="mx-auto flex min-h-[calc(100vh-68px)] w-full max-w-3xl flex-col items-center px-5 pb-24 pt-20 sm:px-8 sm:pt-28">
      <div className="loading-beacon"><BrainCircuit size={28} className="text-cyan-200" /></div>
      <p className="eyebrow mt-8">{action ? 'Generating your deliverable' : 'Reading the codebase'}</p>
      <h1 className="mt-4 text-center text-3xl font-semibold tracking-[-0.05em] text-white sm:text-4xl">Finding the signal in the noise.</h1>
      <p className="mt-4 text-center text-sm leading-6 text-slate-500">We&apos;re connecting the structure, stack, and story of the repository. Large codebases can take a little longer.</p>
      <div className="mt-9 w-full max-w-xl rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-4">
        <div className="flex items-center justify-between gap-4 text-xs">
          <span className="min-w-0 truncate font-medium text-slate-300">{currentStatus}</span>
          <span className="shrink-0 font-mono text-slate-500">Step {Math.min(activeStep + 1, 3)} of 3 · {elapsedSeconds}s</span>
        </div>
        <div className="progress-track mt-3" role="progressbar" aria-label="Analysis progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
          <div className="progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <p className="mt-2 text-[11px] text-slate-600">The final percentage completes when the server returns the AI response.</p>
      </div>
      <div className="mt-12 w-full max-w-xl space-y-3">
        {steps.map(({ title, detail, icon: Icon }, index) => {
          const complete = index < activeStep
          const active = index === activeStep
          return (
            <div key={title} className={`loading-step ${active ? 'loading-step-active' : ''}`}>
              <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${complete ? 'bg-emerald-400/10 text-emerald-300' : active ? 'bg-cyan-400/10 text-cyan-300' : 'bg-white/[0.04] text-slate-600'}`}>
                {complete ? <Check size={16} /> : active ? <Spinner size={18} /> : <Icon size={16} />}
              </span>
              <span className="flex-1"><span className={`block text-sm font-medium ${active || complete ? 'text-slate-200' : 'text-slate-600'}`}>{title}</span><span className="mt-1 block text-xs text-slate-600">{detail}</span></span>
              {complete && <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300/70">Done</span>}
            </div>
          )
        })}
      </div>
    </main>
  )
}

function RepoHeader({ ctx, provider, model }: { ctx: RepoContext; provider?: string; model?: string }) {
  return (
    <div className="flex flex-col gap-5 border-b border-white/[0.08] pb-7 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <div className="mb-3 flex items-center gap-2 text-xs text-slate-500"><span>Repository intelligence</span><ChevronRight size={12} /><span className="text-slate-400">Analysis complete</span></div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="break-all text-2xl font-semibold tracking-[-0.04em] text-white sm:text-3xl">{ctx.owner}<span className="text-slate-600">/</span>{ctx.repo}</h1>
          <a href={`https://github.com/${ctx.owner}/${ctx.repo}`} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-white/[0.1] p-2 text-slate-500 transition-colors hover:border-cyan-300/30 hover:text-cyan-300" aria-label="Open repository on GitHub"><ExternalLink size={15} /></a>
        </div>
        {ctx.description && <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-500">{ctx.description}</p>}
      </div>
      {provider && model && <span className="shrink-0 self-start rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 font-mono text-[10px] text-slate-500 sm:self-auto">{provider} / {model}</span>}
    </div>
  )
}

function RepoStats({ ctx }: { ctx: RepoContext }) {
  const stats = [
    { icon: Star, label: 'Stars', value: formatStars(ctx.stars), color: 'text-amber-300' },
    { icon: Code2, label: 'Primary language', value: ctx.language ?? 'Mixed', color: 'text-cyan-300' },
    { icon: FileCode2, label: 'Source files read', value: ctx.filesAnalyzed.toLocaleString(), color: 'text-violet-300' },
  ]
  return <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.08] sm:grid-cols-3">{stats.map(({ icon: Icon, label, value, color }) => <div key={label} className="bg-[#0d1421] px-5 py-4"><Icon className={color} size={16} /><p className="mt-3 text-[11px] uppercase tracking-[0.14em] text-slate-600">{label}</p><p className="mt-1 text-sm font-semibold text-slate-200">{value}</p></div>)}</div>
}

function ActionCard({ title, description, icon: Icon, tone, onClick, loading }: { title: string; description: string; icon: typeof WandSparkles; tone: 'violet' | 'amber'; onClick: () => void; loading: boolean }) {
  const isViolet = tone === 'violet'
  return (
    <button onClick={onClick} disabled={loading} className={`action-card group ${isViolet ? 'action-violet' : 'action-amber'}`}>
      <span className="flex items-center justify-between"><span className="action-icon"><Icon size={18} /></span><ArrowUpRight className="text-slate-600 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-slate-300" size={17} /></span>
      <span className="mt-6 block text-left text-base font-semibold text-white">{title}</span>
      <span className="mt-2 block text-left text-sm leading-6 text-slate-500">{description}</span>
      <span className="mt-5 flex items-center gap-2 text-xs font-semibold text-slate-400 transition-colors group-hover:text-white">{loading ? 'Working...' : 'Generate now'} <ChevronRight size={14} /></span>
    </button>
  )
}

function ResultsView({ data, onAction, onReset }: { data: AnalyzeResult; onAction: (action: Action) => void; onReset: () => void }) {
  const { context: ctx, summary } = data
  return (
    <main className="mx-auto w-full max-w-6xl px-5 pb-24 pt-12 sm:px-8 sm:pt-16">
      <RepoHeader ctx={ctx} provider={summary.provider} model={summary.model} />
      <div className="mt-7"><RepoStats ctx={ctx} /></div>
      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="min-w-0">
          <div className="mb-4 flex items-center justify-between"><div><p className="eyebrow text-slate-600">The readout</p><h2 className="mt-2 text-xl font-semibold tracking-[-0.03em] text-white">What this codebase is really doing</h2></div><BookOpen className="text-slate-600" size={20} /></div>
          <article className="document-card"><MdView text={summary.text} /></article>
          {(ctx.truncated || ctx.sourceTruncated) && <p className="mt-4 flex items-center gap-2 text-xs text-amber-300/80"><CircleAlert size={14} /> {ctx.truncated ? 'GitHub truncated the file tree.' : 'Source coverage reached the analysis budget.'} This readout may be incomplete.</p>}
        </section>
        <aside className="space-y-4">
          <div className="side-card"><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.15em] text-slate-500"><Sparkles size={14} className="text-cyan-300" /> Quick context</div><p className="mt-4 text-sm leading-6 text-slate-400">Use the analysis as your launchpad. Ask for a rebuild plan or identify the highest-leverage improvements.</p>{ctx.topics.length > 0 && <div className="mt-5 flex flex-wrap gap-2">{ctx.topics.slice(0, 8).map((topic) => <span key={topic} className="topic-chip">#{topic}</span>)}</div>}</div>
          <div className="side-card"><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.15em] text-slate-500"><Zap size={14} className="text-amber-300" /> Keep exploring</div><a href={`https://github.com/${ctx.owner}/${ctx.repo}`} target="_blank" rel="noopener noreferrer" className="mt-4 flex items-center justify-between rounded-lg border border-white/[0.08] bg-white/[0.025] px-3 py-3 text-sm text-slate-300 transition-colors hover:border-cyan-300/30 hover:text-white">View on GitHub <ExternalLink size={14} /></a></div>
        </aside>
      </div>
      <section className="mt-12"><div className="mb-4"><p className="eyebrow text-slate-600">Take the next step</p><h2 className="mt-2 text-xl font-semibold tracking-[-0.03em] text-white">Turn insight into momentum</h2></div><div className="grid gap-4 md:grid-cols-2"><ActionCard title="Generate a rebuild prompt" description="A complete, copy-ready brief covering setup, architecture, modules, UI, and deployment." icon={WandSparkles} tone="violet" onClick={() => onAction('reverse')} loading={false} /><ActionCard title="Find the best improvements" description="Concrete recommendations across product, performance, security, and developer experience." icon={Lightbulb} tone="amber" onClick={() => onAction('improvements')} loading={false} /></div></section>
      <button onClick={onReset} className="mt-8 inline-flex items-center gap-2 text-sm text-slate-500 transition-colors hover:text-white"><ArrowLeft size={15} /> Analyze another repository</button>
    </main>
  )
}

function GeneratedView({ data, action, text, provider, model, copied, onCopy, onBack, onReset }: { data: AnalyzeResult; action: Action; text: string; provider: string; model: string; copied: boolean; onCopy: (text: string) => void; onBack: () => void; onReset: () => void }) {
  return (
    <main className="mx-auto w-full max-w-4xl px-5 pb-24 pt-12 sm:px-8 sm:pt-16">
      <RepoHeader ctx={data.context} provider={provider} model={model} />
      <div className="mt-8 document-card">
        <div className="mb-8 flex flex-col gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-center sm:justify-between"><div><p className="eyebrow text-slate-600">Generated deliverable</p><h2 className="mt-2 text-xl font-semibold tracking-[-0.03em] text-white">{action === 'reverse' ? 'Rebuild prompt' : 'Improvement roadmap'}</h2></div><button onClick={() => onCopy(text)} className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-cyan-300/30 hover:text-white">{copied ? <Check size={14} className="text-emerald-300" /> : <Copy size={14} />}{copied ? 'Copied to clipboard' : 'Copy result'}</button></div>
        <MdView text={text} />
      </div>
      <div className="mt-7 flex flex-wrap items-center gap-5"><button onClick={onBack} className="inline-flex items-center gap-2 text-sm text-slate-500 transition-colors hover:text-white"><ArrowLeft size={15} /> Back to readout</button><button onClick={onReset} className="inline-flex items-center gap-2 text-sm text-slate-500 transition-colors hover:text-white">Analyze another repository <ChevronRight size={15} /></button></div>
    </main>
  )
}

export default function Home() {
  const [phase, setPhase] = useState<Phase>({ id: 'idle' })
  const [input, setInput] = useState('')
  const [copied, setCopied] = useState(false)
  const [pendingSection, setPendingSection] = useState<HomeSection | null>(null)
  const requestId = useRef(0)

  useEffect(() => {
    if (phase.id !== 'idle' || !pendingSection) return
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(pendingSection)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      window.history.replaceState(null, '', `#${pendingSection}`)
      setPendingSection(null)
    })
    return () => window.cancelAnimationFrame(frame)
  }, [pendingSection, phase.id])

  async function analyze() {
    const repo = input.trim()
    if (!repo) return
    const id = ++requestId.current
    setPhase({ id: 'loading', label: 'Fetching repository...' })
    try {
      const res = await fetch('/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ repo }) })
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
      const res = await fetch('/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, context: data.context, summary: data.summary.text }) })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error ?? 'Generation failed')
      if (requestId.current !== id) return
      setPhase({ id: 'result', data, action, text: result.text, provider: result.provider, model: result.model })
    } catch (err) {
      if (requestId.current !== id) return
      setPhase({ id: 'error', message: err instanceof Error ? err.message : 'Unknown error' })
    }
  }

  function reset() {
    requestId.current += 1
    setPhase({ id: 'idle' })
    setInput('')
    setCopied(false)
    setPendingSection(null)
    window.history.replaceState(null, '', window.location.pathname)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function navigateHome(section?: HomeSection) {
    requestId.current += 1
    setPhase({ id: 'idle' })
    setInput('')
    setCopied(false)
    if (section) {
      setPendingSection(section)
      return
    }
    setPendingSection(null)
    window.history.replaceState(null, '', window.location.pathname)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  function copyText(text: string) { navigator.clipboard.writeText(text).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2200) }) }

  const isLoading = phase.id === 'loading' || phase.id === 'loading-action'
  const error = phase.id === 'error' ? phase.message : undefined

  return (
    <div className="min-h-screen overflow-hidden bg-[#070b14] text-slate-100">
      <Header onNavigate={navigateHome} />
      {phase.id === 'idle' || phase.id === 'error' ? <><Hero input={input} setInput={setInput} isLoading={isLoading} error={error} onAnalyze={analyze} onExample={(value) => { setInput(value); setPhase({ id: 'idle' }) }} onRetry={analyze} /><CapabilityCards /><HowItWorks /></> : null}
      {phase.id === 'loading' && <LoadingView />}
      {phase.id === 'loading-action' && <LoadingView action={phase.action} />}
      {phase.id === 'summary' && <ResultsView data={phase.data} onAction={(action) => runAction(phase.data, action)} onReset={reset} />}
      {phase.id === 'result' && <GeneratedView data={phase.data} action={phase.action} text={phase.text} provider={phase.provider} model={phase.model} copied={copied} onCopy={copyText} onBack={() => setPhase({ id: 'summary', data: phase.data })} onReset={reset} />}
      <footer className="border-t border-white/[0.06] px-5 py-7 text-center text-xs text-slate-600"><span className="inline-flex items-center gap-2">Built for curious builders <span className="text-slate-700">·</span> <a className="transition-colors hover:text-slate-300" href="https://github.com/bruce249/git_reverse" target="_blank" rel="noopener noreferrer">View source</a></span></footer>
    </div>
  )
}
