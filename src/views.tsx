/** Native semantic HTML fragments. No CSS or browser-side application JS. */
import { daysSince, coveragePercent, ratePercent, PER_PAGE, type ListKind, type ListSort } from './logic'
import type { GhItem, SearchResults, RateStatus } from './github'

function Meter(props: { value: number; max: number; low: number; high: number; optimum: number; title: string }) {
  return <><meter min="0" max={props.max} low={props.low} high={props.high} optimum={props.optimum} value={Math.max(0, Math.min(props.value, props.max))}>{props.value}</meter> <output>{props.title}</output></>
}

export function RateMeters(props: { status: RateStatus }) {
  const selected = ['core', 'search', 'graphql'].flatMap(key => { const data = props.status.resources[key]; return data ? [{ key, data }] : [] })
  return <div><dl>{selected.map(({ key, data }) => <><dt><abbr title={key === 'core' ? 'REST API' : key === 'graphql' ? 'GraphQL API' : 'Search API'}>{key}</abbr></dt><dd><Meter value={ratePercent(data.remaining, data.limit)} max={100} low={10} high={30} optimum={100} title={`${data.remaining} / ${data.limit} remaining`}/><p>Reset: <time datetime={new Date(data.reset * 1000).toISOString()}>{new Date(data.reset * 1000).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })} JST</time></p></dd></>)}</dl><small>Values reflect the API credential configured on the server. Search API limits may vary with request type.</small></div>
}

export function Summary(props: { repo: string; issues: number; prs: number; linked: number }) {
  const percentage = coveragePercent(props.linked, props.issues)
  return <div><p><a href={`https://github.com/${props.repo}`}>{props.repo}</a></p><p>
    <strong>Open issues</strong><br/><output>{props.issues}</output><br/>
    <strong>Open pull requests</strong><br/><output>{props.prs}</output><br/>
    <strong>Issues with a GitHub-linked PR</strong><br/>{props.issues > 0 && <><meter aria-label="Share of open issues with a GitHub-linked PR" min="0" max="100" value={percentage}>{percentage.toFixed(1)}%</meter>{' '}</>}<output>{props.linked}</output> / {props.issues} ({props.issues > 0 ? <output>{percentage.toFixed(1)}%</output> : 'N/A'})</p><p><small>GitHub's linked:pr qualifier does not detect every textual reference.</small></p></div>
}

export function ItemList(props: { repo: string; kind: ListKind; result: SearchResults; page: number; query: string; sort: ListSort; prDetails?: Record<number, GhItem | null> }) {
  const { repo, kind, result, page, query, sort } = props
  const target = kind === 'issue' ? '#issue-results' : '#pr-results'
  const fragment = kind === 'issue' ? '/fragments/issues' : '/fragments/pulls'
  const qs = (p: number) => new URLSearchParams({ repo, page: String(p), q: query, sort }).toString()
  return <div><h3>{kind === 'issue' ? 'Open Issues' : 'Open Pull Requests'} ({result.total_count}) — {repo}</h3>
    {result.incomplete_results && <p><strong>Warning:</strong> GitHub returned incomplete search results.</p>}
    {result.items.length === 0 && <p>No matching results.</p>}
    {result.items.map(item => <article><details name={kind}><summary><strong>#{item.number}</strong> {item.title}</summary>
      <p>
        <strong>Author</strong><br/>{item.user?.login || 'unknown'}<br/>
        <strong>Created</strong><br/><time datetime={item.created_at}>{item.created_at.slice(0,10)}</time><br/>
        <strong>Last updated</strong><br/><time datetime={item.updated_at}>{item.updated_at.slice(0,10)}</time><br/>
        <strong>Comments</strong><br/>{item.comments}<br/>
        <strong>Assignees</strong><br/>{item.assignees?.map(a => a.login).join(', ') || 'None'}
      </p>
      {kind === 'issue' ? <p><mark>Days since last update</mark>: <Meter value={daysSince(item.updated_at)} max={90} low={14} high={30} optimum={0} title={`${daysSince(item.updated_at)} days`}/></p> : <p>Change size: {props.prDetails?.[item.number] ? <Meter value={(props.prDetails[item.number]?.additions || 0) + (props.prDetails[item.number]?.deletions || 0)} max={1000} low={100} high={400} optimum={0} title={`${(props.prDetails[item.number]?.additions || 0) + (props.prDetails[item.number]?.deletions || 0)} lines`}/> : <output>unknown (API unavailable)</output>}</p>}
      {item.labels?.length > 0 && <p>Labels: {item.labels.map(l => l.name).join(', ')}</p>}
      {item.body && <details><summary><ins>Main Text of {kind === 'issue' ? 'Issue' : 'PR'} #{item.number}</ins></summary><pre><code>{item.body.slice(0, 2500)}</code></pre></details>}
      <p><a href={item.html_url} target="_blank" rel="noopener noreferrer">Open on GitHub</a></p>
    </details><hr/></article>)}
    <nav aria-label="Pagination">{page > 1 && <button type="button" hx-get={`${fragment}?${qs(page-1)}`} hx-target={target} hx-sync={`${target}:replace`}>Previous</button>} <span>Page {page} / {Math.max(1, Math.ceil(Math.min(1000, result.total_count) / PER_PAGE))}</span> {page * PER_PAGE < Math.min(1000,result.total_count) && <button type="button" hx-get={`${fragment}?${qs(page+1)}`} hx-target={target} hx-sync={`${target}:replace`}>Next</button>}</nav>
    <p><small>Search results are limited to the first 1,000 matches by GitHub.</small></p>
  </div>
}

