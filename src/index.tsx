import { Hono } from 'hono'
import { DEFAULT_REPO, parseRepo, parsePage, parseSort, type ListKind } from './logic'
import { github, getPr, getRates, countItems, searchItems, GithubError, type Env, type GhItem } from './github'
import { Page, RepoForm, RateMeters, Summary, ItemList, ListFilter } from './views'

const app = new Hono<{ Bindings: Env }>()

function params(c: { req: { query: (key: string) => string | undefined } }, defaults: string) {
  return {
    repo: parseRepo(c.req.query('repo') || defaults),
    page: parsePage(c.req.query('page')),
    q: (c.req.query('q') || '').slice(0, 120),
    sort: parseSort(c.req.query('sort')),
  }
}

async function listData(env: Env, repo: string, kind: ListKind, q: string, sort: ReturnType<typeof parseSort>, page: number) {
  const result = await searchItems(env, repo, kind, q, sort, page)
  const details: Record<number, GhItem | null> = {}
  if (kind === 'pr') {
    await Promise.all(result.items.map(async (item) => {
      try { details[item.number] = await getPr(env, repo, item.number) }
      catch { details[item.number] = null }
    }))
  }
  return { result, details }
}

app.onError((err, c) => {
  const status = err instanceof GithubError
    ? (err.status === 404 ? 404 : err.status === 403 || err.status === 429 ? 503 : 502)
    : err.message.startsWith('Repository must') ? 400 : 500
  const safeMessage = err instanceof GithubError
    ? (status === 404 ? 'Repository not found or not public.' : 'GitHub API unavailable or rate-limited. Try again later.')
    : status === 400 ? err.message : 'Unexpected server error.'
  const isApi = c.req.path.startsWith('/api/')
  if (isApi) return c.json({ error: safeMessage }, status)
  return c.html(<Page title="Error"><h2>Request failed</h2><p>{safeMessage}</p><p><a href="/">Home</a></p></Page>, status)
})

app.get('/', async (c) => {
  const repo = parseRepo(c.req.query('repo') || c.env.DEFAULT_REPO || DEFAULT_REPO)
  const [issues, prs, linked, rates] = await Promise.all([
    countItems(c.env, repo, 'is:issue is:open'),
    countItems(c.env, repo, 'is:pr is:open'),
    countItems(c.env, repo, 'is:issue is:open linked:pr'),
    getRates(c.env),
  ])
  return c.html(<Page><RepoForm repo={repo} path="/"/><Summary repo={repo} issues={issues} prs={prs} linked={linked}/><RateMeters status={rates}/></Page>)
})

async function renderList(c: Parameters<Parameters<typeof app.get>[1]>[0], kind: ListKind, fragment: boolean) {
  const { repo, page, q, sort } = params(c, c.env.DEFAULT_REPO || DEFAULT_REPO)
  const { result, details } = await listData(c.env, repo, kind, q, sort, page)
  const listing = <ItemList repo={repo} kind={kind} page={page} query={q} sort={sort} result={result} prDetails={details}/>
  if (fragment) return c.html(listing)
  return c.html(<Page title={kind === 'issue' ? 'Issues · repo-lens' : 'Pull requests · repo-lens'}><RepoForm repo={repo} path={kind === 'issue' ? '/issues' : '/pulls'}/><ListFilter repo={repo} kind={kind} query={q} sort={sort}/>{listing}</Page>)
}

app.get('/issues', (c) => renderList(c, 'issue', false))
app.get('/pulls', (c) => renderList(c, 'pr', false))
app.get('/fragments/issues', (c) => renderList(c, 'issue', true))
app.get('/fragments/pulls', (c) => renderList(c, 'pr', true))

const api = new Hono<{ Bindings: Env }>()
api.get('/health', (c) => c.json({ status: 'ok' }))
api.get('/stats', async (c) => {
  const repo = parseRepo(c.req.query('repo') || c.env.DEFAULT_REPO || DEFAULT_REPO)
  const [issues, prs, linked] = await Promise.all([
    countItems(c.env, repo, 'is:issue is:open'),
    countItems(c.env, repo, 'is:pr is:open'),
    countItems(c.env, repo, 'is:issue is:open linked:pr'),
  ])
  return c.json({ repository: repo, open_issues: issues, open_prs: prs, linked_open_issues: linked, linked_percent: issues ? linked / issues * 100 : 0 })
})
api.get('/rate-limit', async (c) => c.json(await getRates(c.env)))
api.get('/issues', async (c) => {
  const { repo, page, q, sort } = params(c, c.env.DEFAULT_REPO || DEFAULT_REPO)
  return c.json(await searchItems(c.env, repo, 'issue', q, sort, page))
})
api.get('/pulls', async (c) => {
  const { repo, page, q, sort } = params(c, c.env.DEFAULT_REPO || DEFAULT_REPO)
  const { result, details } = await listData(c.env, repo, 'pr', q, sort, page)
  return c.json({ ...result, items: result.items.map(item => ({ ...item, additions: details[item.number]?.additions ?? null, deletions: details[item.number]?.deletions ?? null })) })
})
app.route('/api/v1', api)

app.notFound(c => c.req.path.startsWith('/api/') ? c.json({ error: 'Not found' }, 404) : c.html(<Page title="Not found"><h2>Not found</h2><p><a href="/">Home</a></p></Page>, 404))

export default app
