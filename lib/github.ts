/**
 * Server-side GitHub repository reader.
 *
 * The analyzer needs implementation evidence, not just a README and file list.
 * We therefore read relevant text/source files within a deliberate request and
 * context budget, then keep the raw corpus on the server only.
 */

export interface RepoContext {
  owner: string
  repo: string
  description: string | null
  language: string | null
  stars: number
  topics: string[]
  fileTree: string
  truncated: boolean
  readmeSnippet?: string
  filesAnalyzed: number
  sourceTruncated: boolean
}

export interface RepoAnalysisContext extends RepoContext {
  sourceCorpus: string
}

interface TreeNode {
  path: string
  type: 'blob' | 'tree'
  sha: string
  size?: number
}

interface SourceFile {
  path: string
  content: string
}

const API_BASE = 'https://api.github.com'
const MAX_SOURCE_FILES = 48
const MAX_SOURCE_CHARS = 140_000
const MAX_FILE_CHARS = 24_000
const MAX_README_CHARS = 10_000
const FETCH_CONCURRENCY = 6

const IGNORED_DIRS = new Set([
  'node_modules', '.git', '.svn', 'dist', 'build', 'out', '.next', '.nuxt',
  '__pycache__', '.cache', '.parcel-cache', 'vendor', 'bower_components',
  '.gradle', '.idea', '.vscode', 'coverage', '.nyc_output', '.tox',
])

const IGNORED_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico', '.webp', '.bmp',
  '.mp4', '.mp3', '.wav', '.avi', '.mov', '.woff', '.woff2', '.ttf',
  '.eot', '.otf', '.zip', '.tar', '.gz', '.rar', '.exe', '.dll',
  '.so', '.dylib', '.bin', '.dat', '.pdf', '.pyc', '.pyo', '.class',
])

const IGNORED_FILES = new Set([
  'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'Cargo.lock',
  'Gemfile.lock', 'poetry.lock', 'composer.lock', '.DS_Store', 'Thumbs.db',
])

const TEXT_EXTENSIONS = new Set([
  '.py', '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.html', '.css', '.scss', '.sass',
  '.json', '.yaml', '.yml', '.toml', '.ini', '.cfg', '.md', '.mdx', '.txt', '.sh', '.ps1',
  '.sql', '.java', '.go', '.rs', '.php', '.rb', '.cs', '.c', '.h', '.cpp', '.hpp',
  '.vue', '.svelte', '.astro', '.xml', '.graphql', '.gql',
])

const IMPORTANT_FILENAMES = new Set([
  'Dockerfile', 'Makefile', 'Procfile', 'requirements.txt', 'package.json', 'pyproject.toml',
  'Pipfile', 'Pipfile.lock', 'manage.py', 'main.py', 'app.py', 'server.py', 'vercel.json',
  'docker-compose.yml', 'docker-compose.yaml', '.env.example', '.env.sample',
])

function getExtension(path: string) {
  const filename = path.split('/').pop() ?? ''
  const dot = filename.lastIndexOf('.')
  return dot >= 0 ? filename.slice(dot).toLowerCase() : ''
}

function getFilename(path: string) {
  return path.split('/').pop() ?? path
}

function filterTree(nodes: TreeNode[]) {
  return nodes.filter((node) => {
    const parts = node.path.split('/')
    const filename = parts[parts.length - 1]
    if (parts.some((part) => IGNORED_DIRS.has(part))) return false
    if (IGNORED_FILES.has(filename)) return false
    if (node.type === 'blob') {
      if (IGNORED_EXTENSIONS.has(getExtension(node.path))) return false
      if (node.size && node.size > 500_000) return false
    }
    return true
  })
}

function formatTree(nodes: TreeNode[]) {
  const sorted = [...nodes].sort((a, b) => {
    if (a.type !== b.type) return a.type === 'tree' ? -1 : 1
    return a.path.localeCompare(b.path)
  })
  const lines = sorted.map((node) => (node.type === 'tree' ? `[dir] ${node.path}` : `      ${node.path}`))
  if (lines.length > 250) return [...lines.slice(0, 250), `\n... and ${lines.length - 250} more files`].join('\n')
  return lines.join('\n')
}

function isTextSourceFile(node: TreeNode) {
  if (node.type !== 'blob' || !node.sha || !node.size || node.size > MAX_FILE_CHARS) return false
  const filename = getFilename(node.path)
  return TEXT_EXTENSIONS.has(getExtension(node.path)) || IMPORTANT_FILENAMES.has(filename)
}

function sourcePriority(node: TreeNode) {
  const path = node.path.toLowerCase()
  const filename = getFilename(node.path).toLowerCase()
  let score = 0

  if (!node.path.includes('/')) score += 110
  if (IMPORTANT_FILENAMES.has(getFilename(node.path))) score += 90
  if (/^(main|app|server|index|manage)\.(py|js|ts|tsx|jsx|java|go|rs|php|rb|cs)$/.test(filename)) score += 75
  if (/(^|\/)(api|routes?|controllers?|handlers?|services?|src|app|backend|frontend)(\/|$)/.test(path)) score += 45
  if (/(config|settings|schema|models?|database|db|requirements|package|docker|vercel)/.test(path)) score += 35
  if (/(test|spec|fixture|example)/.test(path)) score -= 25
  if (path.endsWith('.md')) score -= 15
  return score
}

async function ghFetch<T>(path: string, token?: string): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/vnd.github.v3+json' }
  if (token) headers.Authorization = `Bearer ${token}`

  const res = await fetch(`${API_BASE}${path}`, { headers, next: { revalidate: 60 } })
  if (res.status === 403 && res.headers.get('X-RateLimit-Remaining') === '0') {
    const reset = res.headers.get('X-RateLimit-Reset')
    const resetTime = reset ? new Date(Number(reset) * 1000).toLocaleTimeString() : 'soon'
    throw new Error(`GitHub rate limit exceeded. Resets at ${resetTime}. Add GITHUB_TOKEN to increase the limit.`)
  }
  if (res.status === 404) throw new Error('Repository not found or is private.')
  if (!res.ok) throw new Error(`GitHub API error: ${res.status} ${res.statusText}`)
  return res.json()
}

async function readSourceFile(owner: string, repo: string, node: TreeNode, token?: string): Promise<SourceFile | null> {
  try {
    const blob = await ghFetch<{ content?: string; encoding?: string }>(`/repos/${owner}/${repo}/git/blobs/${node.sha}`, token)
    if (blob.encoding !== 'base64' || !blob.content) return null
    const content = Buffer.from(blob.content.replace(/\n/g, ''), 'base64').toString('utf-8')
    if (!content.trim() || content.includes('\u0000')) return null
    const bounded = content.length > MAX_FILE_CHARS ? `${content.slice(0, MAX_FILE_CHARS)}\n/* file excerpt truncated */` : content
    return { path: node.path, content: bounded }
  } catch {
    return null
  }
}

async function readSourceCorpus(nodes: TreeNode[], owner: string, repo: string, token?: string) {
  const candidates = nodes.filter(isTextSourceFile).sort((a, b) => sourcePriority(b) - sourcePriority(a))
  const selected = candidates.slice(0, MAX_SOURCE_FILES)
  const sourceFiles: SourceFile[] = []
  let consumedChars = 0

  for (let index = 0; index < selected.length; index += FETCH_CONCURRENCY) {
    const batch = await Promise.all(selected.slice(index, index + FETCH_CONCURRENCY).map((node) => readSourceFile(owner, repo, node, token)))
    for (const source of batch) {
      if (!source || consumedChars >= MAX_SOURCE_CHARS) continue
      const remaining = MAX_SOURCE_CHARS - consumedChars
      const content = source.content.length > remaining ? `${source.content.slice(0, remaining)}\n/* analysis budget reached */` : source.content
      sourceFiles.push({ ...source, content })
      consumedChars += content.length
    }
    if (consumedChars >= MAX_SOURCE_CHARS) break
  }

  const sourceCorpus = sourceFiles.map((file) => `\n\n===== ${file.path} =====\n${file.content}`).join('')
  return {
    sourceCorpus,
    filesAnalyzed: sourceFiles.length,
    sourceTruncated: candidates.length > selected.length || consumedChars >= MAX_SOURCE_CHARS,
  }
}

export async function fetchRepoContext(owner: string, repo: string): Promise<RepoAnalysisContext> {
  const token = process.env.GITHUB_TOKEN
  const repoData = await ghFetch<{
    description: string | null
    language: string | null
    stargazers_count: number
    topics?: string[]
    default_branch: string
  }>(`/repos/${owner}/${repo}`, token)

  let treeNodes: TreeNode[] = []
  let treeTruncated = false
  try {
    const tree = await ghFetch<{ tree: TreeNode[]; truncated: boolean }>(`/repos/${owner}/${repo}/git/trees/${repoData.default_branch}?recursive=1`, token)
    treeNodes = tree.tree
    treeTruncated = tree.truncated
  } catch {
    // A repository without a readable tree can still be summarized from its metadata and README.
  }

  const filtered = filterTree(treeNodes)
  let fileTree = formatTree(filtered)
  if (treeTruncated) fileTree += '\n\n[GitHub truncated this file tree because the repository is large.]'

  const readmePromise = ghFetch<{ content: string; encoding: string }>(`/repos/${owner}/${repo}/readme`, token)
    .then((readme) => readme.encoding === 'base64' && readme.content
      ? Buffer.from(readme.content.replace(/\n/g, ''), 'base64').toString('utf-8').slice(0, MAX_README_CHARS)
      : undefined)
    .catch(() => undefined)
  const sourcePromise = readSourceCorpus(filtered, owner, repo, token)
  const [readmeSnippet, source] = await Promise.all([readmePromise, sourcePromise])

  return {
    owner,
    repo,
    description: repoData.description,
    language: repoData.language,
    stars: repoData.stargazers_count,
    topics: repoData.topics ?? [],
    fileTree,
    truncated: treeTruncated,
    readmeSnippet,
    ...source,
  }
}

export function toPublicRepoContext(context: RepoAnalysisContext): RepoContext {
  return {
    owner: context.owner,
    repo: context.repo,
    description: context.description,
    language: context.language,
    stars: context.stars,
    topics: context.topics,
    fileTree: context.fileTree,
    truncated: context.truncated,
    readmeSnippet: context.readmeSnippet,
    filesAnalyzed: context.filesAnalyzed,
    sourceTruncated: context.sourceTruncated,
  }
}

export function parseRepoInput(input: string): { owner: string; repo: string } | null {
  const trimmed = input.trim()
  const shortMatch = trimmed.match(/^([^/\s]+)\/([^/\s]+)$/)
  if (shortMatch) return { owner: shortMatch[1], repo: shortMatch[2] }
  try {
    const url = new URL(trimmed)
    if (url.hostname === 'github.com') {
      const match = url.pathname.match(/^\/([^/]+)\/([^/]+?)(?:\/|$)/)
      if (match) return { owner: match[1], repo: match[2].replace(/\.git$/, '') }
    }
  } catch {
    // Not a URL; the short owner/repo form was already checked.
  }
  return null
}
