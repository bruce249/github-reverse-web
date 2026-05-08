/**
 * GitHub API service — runs server-side in Next.js API routes.
 * Fetches repo metadata, file tree, and README.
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
}

// ─── Filtering ───────────────────────────────────────────────────────────────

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

interface TreeNode { path: string; type: 'blob' | 'tree'; size?: number }

function filterTree(nodes: TreeNode[]): TreeNode[] {
  return nodes.filter((node) => {
    const parts = node.path.split('/')
    const filename = parts[parts.length - 1]
    if (parts.some((p) => IGNORED_DIRS.has(p))) return false
    if (IGNORED_FILES.has(filename)) return false
    if (node.type === 'blob') {
      const ext = filename.includes('.') ? '.' + filename.split('.').pop()!.toLowerCase() : ''
      if (IGNORED_EXTENSIONS.has(ext)) return false
      if (node.size && node.size > 500_000) return false
    }
    return true
  })
}

function formatTree(nodes: TreeNode[]): string {
  const sorted = [...nodes].sort((a, b) => {
    if (a.type !== b.type) return a.type === 'tree' ? -1 : 1
    return a.path.localeCompare(b.path)
  })
  const lines = sorted.map((n) => (n.type === 'tree' ? `📁 ${n.path}` : `   ${n.path}`))
  if (lines.length > 200) {
    return [...lines.slice(0, 200), `\n... and ${lines.length - 200} more files (truncated)`].join('\n')
  }
  return lines.join('\n')
}

// ─── API ─────────────────────────────────────────────────────────────────────

const API_BASE = 'https://api.github.com'

async function ghFetch<T>(path: string, token?: string): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/vnd.github.v3+json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${API_BASE}${path}`, { headers, next: { revalidate: 60 } })

  if (res.status === 403) {
    const remaining = res.headers.get('X-RateLimit-Remaining')
    if (remaining === '0') {
      const reset = res.headers.get('X-RateLimit-Reset')
      const resetTime = reset ? new Date(Number(reset) * 1000).toLocaleTimeString() : 'soon'
      throw new Error(`GitHub rate limit exceeded. Resets at ${resetTime}.`)
    }
  }
  if (res.status === 404) throw new Error('Repository not found or is private.')
  if (!res.ok) throw new Error(`GitHub API error: ${res.status} ${res.statusText}`)
  return res.json()
}

export async function fetchRepoContext(owner: string, repo: string): Promise<RepoContext> {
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
    const tree = await ghFetch<{ tree: TreeNode[]; truncated: boolean }>(
      `/repos/${owner}/${repo}/git/trees/${repoData.default_branch}?recursive=1`,
      token,
    )
    treeNodes = tree.tree
    treeTruncated = tree.truncated
  } catch { /* empty repo */ }

  const filtered = filterTree(treeNodes)
  let fileTree = formatTree(filtered)
  if (treeTruncated) fileTree += '\n\n⚠️ File tree truncated by GitHub (repo too large).'

  let readmeSnippet: string | undefined
  try {
    const readme = await ghFetch<{ content: string; encoding: string }>(
      `/repos/${owner}/${repo}/readme`,
      token,
    )
    if (readme.encoding === 'base64' && readme.content) {
      const decoded = Buffer.from(readme.content.replace(/\n/g, ''), 'base64').toString('utf-8')
      readmeSnippet = decoded.length > 2000 ? decoded.slice(0, 2000) + '\n...(truncated)' : decoded
    }
  } catch { /* no readme */ }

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
  }
}

export function parseRepoInput(input: string): { owner: string; repo: string } | null {
  const trimmed = input.trim()
  const shortMatch = trimmed.match(/^([^/\s]+)\/([^/\s]+)$/)
  if (shortMatch) return { owner: shortMatch[1], repo: shortMatch[2] }
  try {
    const u = new URL(trimmed)
    if (u.hostname === 'github.com') {
      const m = u.pathname.match(/^\/([^/]+)\/([^/]+?)(?:\/|$)/)
      if (m) return { owner: m[1], repo: m[2].replace(/\.git$/, '') }
    }
  } catch { /* not a URL */ }
  return null
}
