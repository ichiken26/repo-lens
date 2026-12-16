import { Hono, type Context } from 'hono'
import { DEFAULT_REPO, parseRepo, parsePage, parseSort, type ListKind } from './logic'
import { getPr, getRates, countItems, searchItems, GithubError, GithubTokenError, PAT_SETTINGS_URL, type Env, type GhItem } from './github'
import { RateMeters, Summary, ItemList } from './views'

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
      catch (err) {
        if (err instanceof GithubTokenError) throw err
        details[item.number] = null
      }
    }))
  }
  return { result, details }
}

app.onError((err, c) => {
  const status = err instanceof GithubTokenError ? 503 : err instanceof GithubError
    ? (err.status === 404 ? 404 : err.status === 403 || err.status === 429 ? 503 : 502)
    : (err.message.startsWith('Repository must') || err.message.startsWith('Search must')) ? 400 : 500
  const safeMessage = err instanceof GithubTokenError ? err.message : err instanceof GithubError
    ? (status === 404 ? 'Repository not found or not public.' : 'GitHub API unavailable or rate-limited. Try again later.')
    : status === 400 ? err.message : 'Unexpected server error.'
  const isApi = c.req.path.startsWith('/api/')
  if (isApi) return c.json({ error: safeMessage }, status)
  if (err instanceof GithubTokenError) {
    return c.html(<div role="alert">
      <p>PATトークンが無効です</p>
      <p><a href={PAT_SETTINGS_URL}>こちら</a>から発行してください</p>
    </div>, 503)
  }
  return c.html(<p role="alert">{safeMessage}</p>, status)
})

// Cloudflare serves public/index.html directly; Hono only handles dynamic routes.
app.get('/issues', c => c.redirect('/#issues'))
app.get('/pulls', c => c.redirect('/#pulls'))

app.get('/fragments/stats', async c => {
  const repo = parseRepo(c.req.query('repo') || c.env?.DEFAULT_REPO || DEFAULT_REPO)
  const env = c.env || {}
  const [issues, prs, linked] = await Promise.all([
    countItems(env, repo, 'is:issue is:open'),
    countItems(env, repo, 'is:pr is:open'),
    countItems(env, repo, 'is:issue is:open linked:pr'),
  ])
  return c.html(<Summary repo={repo} issues={issues} prs={prs} linked={linked}/>)
})

app.get('/fragments/rate-limit', async c => c.html(<RateMeters status={await getRates(c.env || {})}/>))

async function renderList(c: Context<{ Bindings: Env }>, kind: ListKind) {
  const { repo, page, q, sort } = params(c, c.env?.DEFAULT_REPO || DEFAULT_REPO)
  const { result, details } = await listData(c.env || {}, repo, kind, q, sort, page)
  return c.html(<ItemList repo={repo} kind={kind} page={page} query={q} sort={sort} result={result} prDetails={details}/>)
}

app.get('/fragments/issues', c => renderList(c, 'issue'))
app.get('/fragments/pulls', c => renderList(c, 'pr'))

const api = new Hono<{ Bindings: Env }>()
api.get('/health', (c) => c.json({ status: 'ok' }))
api.get('/stats', async (c) => {
  const repo = parseRepo(c.req.query('repo') || c.env?.DEFAULT_REPO || DEFAULT_REPO)
  const [issues, prs, linked] = await Promise.all([
    countItems(c.env || {}, repo, 'is:issue is:open'),
    countItems(c.env || {}, repo, 'is:pr is:open'),
    countItems(c.env || {}, repo, 'is:issue is:open linked:pr'),
  ])
  return c.json({ repository: repo, open_issues: issues, open_prs: prs, linked_open_issues: linked, linked_percent: issues ? linked / issues * 100 : 0 })
})
api.get('/rate-limit', async (c) => c.json(await getRates(c.env || {})))
api.get('/issues', async (c) => {
  const { repo, page, q, sort } = params(c, c.env?.DEFAULT_REPO || DEFAULT_REPO)
  return c.json(await searchItems(c.env || {}, repo, 'issue', q, sort, page))
})
api.get('/pulls', async (c) => {
  const { repo, page, q, sort } = params(c, c.env?.DEFAULT_REPO || DEFAULT_REPO)
  const { result, details } = await listData(c.env || {}, repo, 'pr', q, sort, page)
  return c.json({ ...result, items: result.items.map(item => ({ ...item, additions: details[item.number]?.additions ?? null, deletions: details[item.number]?.deletions ?? null })) })
})
app.route('/api/v1', api)

app.notFound(c => c.req.path.startsWith('/api/') ? c.json({ error: 'Not found' }, 404) : c.html(<p>Not found. <a href="/">Home</a></p>, 404))

export default app
