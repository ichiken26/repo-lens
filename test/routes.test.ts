import { afterEach, describe, expect, it, vi } from 'vitest'
import app from '../src/index'

const item = {
  number: 123, title: '<script>alert(1)</script>', html_url: 'https://github.com/bigskysoftware/htmx/issues/123',
  body: 'Text', created_at: '2025-01-01T00:00:00Z', updated_at: '2025-02-01T00:00:00Z',
  comments: 2, labels: [], assignees: [], user: { login: 'test' },
}
function mockGithub() {
  return vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input))
    if (url.pathname === '/rate_limit') return Response.json({ resources: { core: { limit: 60, remaining: 30, reset: 1800000000 } } })
    if (url.pathname.endsWith('/pulls/123')) return Response.json({ ...item, additions: 25, deletions: 5 })
    const pr = url.searchParams.get('q')?.includes('is:pr')
    return Response.json({ total_count: 40, incomplete_results: false, items: [{ ...item, html_url: pr ? item.html_url.replace('/issues/', '/pull/') : item.html_url }] })
  }))
}
afterEach(() => vi.unstubAllGlobals())

describe('fragment routes and JSON API', () => {
  it('returns only issue HTML, with meter and safe escaped text', async () => {
    mockGithub()
    const res = await app.request('/fragments/issues')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/html')
    const html = await res.text()
    expect(html).toContain('<meter')
    expect(html).toContain('hx-target="#issue-results"')
    expect(html).not.toContain('<html')
    expect(html).not.toContain('<script>alert(1)</script>')
  })
  it('returns PR size metrics and pagination as fragments', async () => {
    mockGithub()
    const res = await app.request('/fragments/pulls')
    const html = await res.text()
    expect(html).toContain('30 lines')
    expect(html).toContain('hx-target="#pr-results"')
  })
  it('returns overview and rate fragments', async () => {
    mockGithub()
    expect(await (await app.request('/fragments/stats')).text()).toContain('Open issues')
    expect(await (await app.request('/fragments/rate-limit')).text()).toContain('30 / 60 remaining')
  })
  it('keeps JSON routes separate', async () => {
    mockGithub()
    const res = await app.request('/api/v1/pulls')
    expect(res.headers.get('content-type')).toContain('application/json')
    expect((await res.json() as { items: { additions: number }[] }).items[0].additions).toBe(25)
    expect((await (await app.request('/api/v1/health')).json() as { status: string }).status).toBe('ok')
  })
  it('returns fragment errors and JSON API errors', async () => {
    const res = await app.request('/fragments/issues?repo=invalid')
    expect(res.status).toBe(400)
    expect(await res.text()).toContain('role="alert"')
    expect((await app.request('/api/v1/issues?q=repo%3Aother%2Frepo')).status).toBe(400)
  })
  it('leaves static root to the asset router', async () => {
    expect((await app.request('/')).status).toBe(404)
    expect((await app.request('/issues')).headers.get('location')).toBe('/#issues')
  })
})
