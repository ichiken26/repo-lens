import { encodedRepo, safeSearchQuery, PER_PAGE, type ListKind, type ListSort } from './logic'

export interface Env { GITHUB_TOKEN?: string; DEFAULT_REPO?: string }
export interface GhItem {
  number: number
  title: string
  html_url: string
  body: string | null
  created_at: string
  updated_at: string
  comments: number
  labels: { name: string }[]
  user: { login: string } | null
  assignees: { login: string }[]
  draft?: boolean
  additions?: number
  deletions?: number
}
export interface SearchResults {
  total_count: number
  incomplete_results: boolean
  items: GhItem[]
}
export interface RateStatus { resources: Record<string, { limit: number; remaining: number; reset: number }> }

export class GithubError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

export async function github<T>(env: Env, path: string, cacheSeconds = 120): Promise<T> {
  const headers = new Headers({ Accept: 'application/vnd.github+json', 'User-Agent': 'repo-lens', 'X-GitHub-Api-Version': '2022-11-28' })
  if (env.GITHUB_TOKEN) headers.set('Authorization', `Bearer ${env.GITHUB_TOKEN}`)
  const response = await fetch(`https://api.github.com${path}`, {
    headers,
    // Never put authenticated responses into the shared edge cache.
    cf: { cacheTtl: env.GITHUB_TOKEN ? 0 : cacheSeconds, cacheEverything: !env.GITHUB_TOKEN && cacheSeconds > 0 },
  } as RequestInit)
  if (!response.ok) {
    let message = `GitHub request failed (${response.status})`
    try {
      const body = await response.json() as { message?: string }
      if (body.message) message = body.message
    } catch { /* ignore malformed upstream errors */ }
    throw new GithubError(response.status, message)
  }
  return response.json() as Promise<T>
}

export function searchItems(env: Env, repo: string, kind: ListKind, query: string, sort: ListSort, page: number): Promise<SearchResults> {
  const params = new URLSearchParams({ q: safeSearchQuery(repo, kind, query, sort), per_page: String(PER_PAGE), page: String(page) })
  return github<SearchResults>(env, `/search/issues?${params}`).then(result => ({
    ...result,
    items: result.items.filter(item => item.html_url.toLowerCase().startsWith(`https://github.com/${repo.toLowerCase()}/`)),
  }))
}

export async function countItems(env: Env, repo: string, extra: string): Promise<number> {
  const params = new URLSearchParams({ q: `repo:${repo} is:public ${extra}`, per_page: '1' })
  return (await github<SearchResults>(env, `/search/issues?${params}`)).total_count
}

export function getPr(env: Env, repo: string, number: number): Promise<GhItem> {
  return github<GhItem>(env, `/repos/${encodedRepo(repo)}/pulls/${number}`, 300)
}

export function getRates(env: Env): Promise<RateStatus> {
  // Never use cached rate status: we want actual limits at request time.
  return github<RateStatus>(env, '/rate_limit', 0)
}
