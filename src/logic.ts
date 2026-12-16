export const DEFAULT_REPO = 'bigskysoftware/htmx'
export const PER_PAGE = 20
export type ListKind = 'issue' | 'pr'
export type ListSort = 'updated' | 'created' | 'comments' | 'stale'

export function parseRepo(input: string | undefined): string {
  const value = (input || DEFAULT_REPO).trim()
  if (!/^[a-z\d](?:[a-z\d-]{0,38})\/[a-z\d_.-]{1,100}$/i.test(value) || value.includes('..')) {
    throw new Error('Repository must use owner/name format.')
  }
  return value
}
export function parsePage(value: string | undefined): number {
  const n = Number(value || 1)
  return Number.isSafeInteger(n) && n >= 1 && n <= 50 ? n : 1
}
export function parseSort(value: string | undefined): ListSort {
  return value === 'created' || value === 'comments' || value === 'stale' ? value : 'updated'
}
export function daysSince(date: string, now = Date.now()): number {
  const ms = Date.parse(date)
  return Number.isFinite(ms) ? Math.max(0, Math.floor((now - ms) / 86_400_000)) : 0
}
export function coveragePercent(linked: number, total: number): number {
  return total > 0 ? Math.min(100, linked / total * 100) : 0
}
export function ratePercent(remaining: number, limit: number): number {
  return limit > 0 ? Math.max(0, Math.min(100, remaining / limit * 100)) : 0
}
export function encodedRepo(repo: string): string {
  return repo.split('/').map(encodeURIComponent).join('/')
}
export function safeSearchQuery(repo: string, kind: ListKind, query: string, sort: ListSort): string {
  const base = `repo:${repo} is:${kind} is:open is:public`
  const search = query.trim().replace(/\s+/g, ' ').slice(0, 120)
  // Keep the search scoped to this public repository. Only allow useful filter qualifiers.
  if ((search.match(/"/g)?.length ?? 0) % 2 !== 0 || search.includes('\\') ||
      /(?:^|\s)(?:OR|NOT)(?:\s|$)/i.test(search) ||
      search.split(/\s+/).some(part => part.includes(':') && !/^-?(?:label|assignee|author|no|linked):[^:]+$/i.test(part))) {
    throw new Error('Search must use plain text or label, assignee, author, no, linked filters.')
  }
  const direction = sort === 'stale' ? 'asc' : 'desc'
  const key = sort === 'stale' ? 'updated' : sort
  return `${base} ${search} sort:${key}-${direction}`.trim()
}
