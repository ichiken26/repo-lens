import { afterEach, describe, expect, it, vi } from 'vitest'
import app from '../src/index'

const env = { GITHUB_TOKEN: 'test-pat' }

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
    const res = await app.request('/fragments/issues', undefined, env)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/html')
    const html = await res.text()
    expect(html).toContain('<meter')
    expect(html).toContain('hx-target="#issue-results"')
    expect(html).not.toContain('<html')
    expect(html).not.toContain('<script>alert(1)</script>')
    expect(html).toContain('<strong>Author</strong><br/>test<br/>')
    expect(html).toContain('<strong>Created</strong><br/><time')
    expect(html).toContain('<strong>Last updated</strong><br/><time')
    expect(html).toContain('<strong>Comments</strong><br/>2<br/>')
    expect(html).toContain('<strong>Assignees</strong><br/>None')
    expect(html).not.toContain('<dd>')
    expect(html).toContain('<mark>Days since last update</mark>')
    expect(html).toContain('<summary><ins>Main Text of Issue #123</ins></summary>')
    expect(html).toContain('<pre><code>Text</code></pre>')
  })
  it('returns PR size metrics and pagination as fragments', async () => {
    mockGithub()
    const res = await app.request('/fragments/pulls', undefined, env)
    const html = await res.text()
    expect(html).toContain('30 lines')
    expect(html).toContain('<summary><ins>Main Text of PR #123</ins></summary>')
    expect(html).toContain('<pre><code>Text</code></pre>')
    expect(html).toContain('hx-target="#pr-results"')
  })
  it('shows the linked issue percentage as a native meter', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: string) => {
      const query = new URL(input).searchParams.get('q') || ''
      return Response.json({ total_count: query.includes('linked:pr') ? 5 : query.includes('is:pr') ? 74 : 282, items: [] })
    }))
    const res = await app.request('/fragments/stats', undefined, env)
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html).toContain('<meter aria-label="Share of open issues with a GitHub-linked PR" min="0" max="100" value="')
    expect(html).toContain('<strong>Open issues</strong><br/><output>282</output><br/>')
    expect(html).toContain('<strong>Open pull requests</strong><br/><output>74</output><br/>')
    expect(html).toContain('<strong>Issues with a GitHub-linked PR</strong><br/><meter')
    expect(html).toContain('<output>5</output> / 282 (<output>1.8%</output>)')
    expect(html).not.toContain('<dd>')
  })
  it('shows N/A instead of a misleading meter when no issues are open', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ total_count: 0, items: [] })))
    const html = await (await app.request('/fragments/stats', undefined, env)).text()
    expect(html).not.toContain('<meter')
    expect(html).toContain('<output>0</output> / 0 (N/A)')
  })
  it('returns overview and rate fragments', async () => {
    mockGithub()
    expect(await (await app.request('/fragments/stats', undefined, env)).text()).toContain('Open issues')
    expect(await (await app.request('/fragments/rate-limit', undefined, env)).text()).toContain('30 / 60 remaining')
  })
  it('keeps JSON routes separate', async () => {
    mockGithub()
    const res = await app.request('/api/v1/pulls', undefined, env)
    expect(res.headers.get('content-type')).toContain('application/json')
    expect((await res.json() as { items: { additions: number }[] }).items[0].additions).toBe(25)
    expect((await (await app.request('/api/v1/health', undefined, env)).json() as { status: string }).status).toBe('ok')
  })
  it('returns fragment errors and JSON API errors', async () => {
    const res = await app.request('/fragments/issues?repo=invalid', undefined, env)
    expect(res.status).toBe(400)
    expect(await res.text()).toContain('role="alert"')
    expect((await app.request('/api/v1/issues?q=repo%3Aother%2Frepo', undefined, env)).status).toBe(400)
  })
  it('shows an actionable error when PAT is missing without contacting GitHub', async () => {
    mockGithub()
    for (const path of ['/fragments/stats', '/fragments/issues', '/fragments/pulls', '/fragments/rate-limit']) {
      const res = await app.request(path)
      expect(res.status).toBe(503)
      const html = await res.text()
      expect(html).toContain('PATトークンが無効です')
      expect(html).toContain('<a href="https://github.com/settings/personal-access-tokens">こちら</a>から発行してください')
    }
    const res = await app.request('/api/v1/issues', undefined, { GITHUB_TOKEN: '  ' })
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: expect.stringContaining('PATトークンが無効です') })
    expect(fetch).not.toHaveBeenCalled()
    expect((await app.request('/api/v1/health')).status).toBe(200)
  })
  it('requests PAT renewal on GitHub 401 without exposing credentials or upstream text', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ message: 'upstream-secret' }, { status: 401 })))
    const res = await app.request('/fragments/issues', undefined, env)
    expect(res.status).toBe(503)
    const html = await res.text()
    expect(html).toContain('role="alert"')
    expect(html).toContain('PATトークンが無効です')
    expect(html).toContain('<a href="https://github.com/settings/personal-access-tokens">こちら</a>から発行してください')
    expect(html).not.toContain('upstream-secret')
    expect(html).not.toContain(env.GITHUB_TOKEN)
    const api = await app.request('/api/v1/rate-limit', undefined, env)
    expect(api.status).toBe(503)
    expect(await api.json()).toEqual({ error: expect.stringContaining('https://github.com/settings/personal-access-tokens') })
  })
  it('propagates rejected credentials during PR metrics requests', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: string) => {
      if (new URL(input).pathname.endsWith('/pulls/123')) return new Response(null, { status: 401 })
      return Response.json({ total_count: 1, incomplete_results: false, items: [{ ...item, html_url: item.html_url.replace('/issues/', '/pull/') }] })
    }))
    const res = await app.request('/fragments/pulls', undefined, env)
    expect(res.status).toBe(503)
    expect(await res.text()).toContain('PATトークンが無効です')
  })
  it('does not misreport a rate limit as an expired PAT', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 429 })))
    const res = await app.request('/api/v1/stats', undefined, env)
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: 'GitHub API unavailable or rate-limited. Try again later.' })
  })
  it('leaves static root to the asset router', async () => {
    expect((await app.request('/')).status).toBe(404)
    expect((await app.request('/issues')).headers.get('location')).toBe('/#issues')
  })
})
