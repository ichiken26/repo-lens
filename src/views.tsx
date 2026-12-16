/** Native semantic HTML fragments. No CSS or browser-side application JS. */
import type { Child } from 'hono/jsx'
import { daysSince, coveragePercent, ratePercent, PER_PAGE, type ListKind, type ListSort } from './logic'
import type { GhItem, SearchResults, RateStatus } from './github'

export function Page(props: { children: Child; title?: string }) {
  return <html lang="ja"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>{props.title || 'repo-lens'}</title><script src="https://unpkg.com/htmx.org@2.0.8/dist/htmx.min.js" defer></script></head><body><header><h1>repo-lens</h1><p>GitHub OSS dashboard built with native HTML, Hono and htmx.</p><nav><a href="/">Overview</a> | <a href="/issues">Issues</a> | <a href="/pulls">Pull requests</a></nav></header><hr/>{props.children}<hr/><footer><small>No custom CSS or custom browser JavaScript. <a href="https://github.com/ichiken26/repo-lens">Source</a></small></footer></body></html>
}

export function RepoForm(props: { repo: string; path: string }) {
  return <form action={props.path} method="get"><label>Repository <input name="repo" value={props.repo} list="repo-suggestions" required pattern="[A-Za-z0-9-]+/[A-Za-z0-9_.-]+" size={30}/></label><datalist id="repo-suggestions"><option value="bigskysoftware/htmx"/><option value="nuxt/nuxt"/><option value="nitrojs/nitro-v2"/><option value="honojs/hono"/></datalist><button type="submit">Load</button></form>
}

function Meter(props: { value: number; max: number; low: number; high: number; optimum: number; title: string }) {
  return <><meter min="0" max={props.max} low={props.low} high={props.high} optimum={props.optimum} value={Math.max(0, Math.min(props.value, props.max))}>{props.value}</meter> <output>{props.title}</output></>
}

export function RateMeters(props: { status: RateStatus }) {
  const selected = ['core', 'search', 'graphql'].map(k => ({ key: k, data: props.status.resources[k] })).filter(v => v.data)
  return <section><h2>GitHub API Rate Limits</h2><dl>{selected.map(({ key, data }) => <><dt><abbr title={key === 'core' ? 'REST API' : key === 'graphql' ? 'GraphQL API' : 'Search API'}>{key}</abbr></dt><dd><Meter value={ratePercent(data.remaining, data.limit)} max={100} low={10} high={30} optimum={100} title={`${data.remaining} / ${data.limit} remaining`}/><p>Reset: <time datetime={new Date(data.reset * 1000).toISOString()}>{new Date(data.reset * 1000).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })} JST</time></p></dd></>)}</dl><small>Values reflect the API credential configured on the server. Search API limits may vary with request type.</small></section>
}

export function Summary(props: { repo: string; issues: number; prs: number; linked: number }) {
  const percentage = coveragePercent(props.linked, props.issues)
  return <section><h2>Repository Overview</h2><dl><dt>Open issues</dt><dd><output>{props.issues}</output></dd><dt>Open pull requests</dt><dd><output>{props.prs}</output></dd><dt>Issues with a GitHub-linked PR</dt><dd><output>{props.linked}</output> / {props.issues} (<output>{percentage.toFixed(1)}%</output>)</dd></dl><p><small>GitHub's linked:pr qualifier does not detect every textual reference.</small></p><p><a href={`/issues?repo=${encodeURIComponent(props.repo)}`}>Browse issues</a> | <a href={`/pulls?repo=${encodeURIComponent(props.repo)}`}>Browse PRs</a></p></section>
}

export function ItemList(props: { repo: string; kind: ListKind; result: SearchResults; page: number; query: string; sort: ListSort; prDetails?: Record<number, GhItem | null> }) {
  const { repo, kind, result, page, query, sort } = props
  const path = kind === 'issue' ? '/issues' : '/pulls'
  const fragment = kind === 'issue' ? '/fragments/issues' : '/fragments/pulls'
  const qs = (p: number) => new URLSearchParams({ repo, page: String(p), q: query, sort }).toString()
  return <section id="results"><h2>{kind === 'issue' ? 'Open Issues' : 'Open Pull Requests'} ({result.total_count})</h2>
    {result.incomplete_results && <p><strong>Warning:</strong> GitHub returned incomplete search results.</p>}
    {result.items.length === 0 && <p>No matching results.</p>}
    {result.items.map(item => <article><details name={kind}><summary><strong>#{item.number}</strong> {item.title}</summary>
      <dl><dt>Author</dt><dd>{item.user?.login || 'unknown'}</dd><dt>Created</dt><dd><time datetime={item.created_at}>{item.created_at.slice(0,10)}</time></dd><dt>Last updated</dt><dd><time datetime={item.updated_at}>{item.updated_at.slice(0,10)}</time></dd><dt>Comments</dt><dd>{item.comments}</dd><dt>Assignees</dt><dd>{item.assignees?.map(a => a.login).join(', ') || 'None'}</dd></dl>
      {kind === 'issue' ? <p>Days since last update: <Meter value={daysSince(item.updated_at)} max={90} low={14} high={30} optimum={0} title={`${daysSince(item.updated_at)} days`}/></p> : <p>Change size: {props.prDetails?.[item.number] ? <Meter value={(props.prDetails[item.number]?.additions || 0) + (props.prDetails[item.number]?.deletions || 0)} max={1000} low={100} high={400} optimum={0} title={`${(props.prDetails[item.number]?.additions || 0) + (props.prDetails[item.number]?.deletions || 0)} lines`}/> : <output>unknown (API unavailable)</output>}</p>}
      {item.labels?.length > 0 && <p>Labels: {item.labels.map(l => l.name).join(', ')}</p>}
      {item.body && <details><summary>Description (plain text)</summary><pre>{item.body.slice(0, 2500)}</pre></details>}
      <p><a href={item.html_url} target="_blank" rel="noopener noreferrer">Open on GitHub</a></p>
    </details><hr/></article>)}
    <nav aria-label="Pagination">{page > 1 && <a href={`${path}?${qs(page-1)}`} hx-get={`${fragment}?${qs(page-1)}`} hx-target="#results" hx-swap="outerHTML" hx-push-url={`${path}?${qs(page-1)}`}>Previous</a>} <span>Page {page} / {Math.max(1, Math.ceil(Math.min(1000, result.total_count) / PER_PAGE))}</span> {page * PER_PAGE < Math.min(1000,result.total_count) && <a href={`${path}?${qs(page+1)}`} hx-get={`${fragment}?${qs(page+1)}`} hx-target="#results" hx-swap="outerHTML" hx-push-url={`${path}?${qs(page+1)}`}>Next</a>}</nav>
    <p><small>Search results are limited to the first 1,000 matches by GitHub.</small></p>
  </section>
}

export function ListFilter(props: { repo: string; kind: ListKind; query: string; sort: ListSort }) {
  const path = props.kind === 'issue' ? '/issues' : '/pulls'
  const fragment = props.kind === 'issue' ? '/fragments/issues' : '/fragments/pulls'
  return <form action={path} method="get" hx-get={fragment} hx-target="#results" hx-swap="outerHTML" hx-push-url="true"><input type="hidden" name="repo" value={props.repo}/><label>Search <input name="q" type="search" value={props.query} placeholder="Filter GitHub results"/></label> <label>Sort <select name="sort"><option value="updated" selected={props.sort === 'updated'}>Recently updated</option><option value="stale" selected={props.sort === 'stale'}>Least recently updated</option><option value="created" selected={props.sort === 'created'}>Newest</option><option value="comments" selected={props.sort === 'comments'}>Most comments</option></select></label> <button>Search</button></form>
}
