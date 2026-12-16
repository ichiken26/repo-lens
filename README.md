# repo-lens

An OSS contribution dashboard powered by **Hono**, **htmx**, and **native HTML** — with **zero custom CSS and zero handwritten browser JavaScript**.

## Features

- Analyze any public GitHub repository (defaults to `bigskysoftware/htmx`).
- Show open Issue / PR counts and the proportion of open issues with GitHub-recognized linked PRs.
- Search and paginate issues and PRs using htmx, rendered as HTML fragments by Hono.
- Show Issue inactivity since `updated_at` using native `<meter>`.
- Show PR change size (`additions + deletions`) using native `<meter>`.
- Show GitHub REST, Search and GraphQL rate limit remaining using native `<meter>`.
- Use native `<details>`, `<summary>`, `<dl>`, `<time>`, `<datalist>` and `<output>`.
- GitHub PAT stays **server side**; no database needed.

## Run

```bash
npm install
npm run build
npm test
npm run dev
```

Open the local Wrangler URL. To enable GitHub API requests, create `.dev.vars` (ignored by Git) containing `GITHUB_TOKEN=...`. To deploy, set the secret with `npx wrangler secret put GITHUB_TOKEN`, then run `npm run deploy`. The dashboard and data API return a clear error if the PAT is missing, invalid, or expired. Create or renew a [fine-grained PAT](https://github.com/settings/personal-access-tokens) with public-repository read access, then update the local or production secret.

## URL structure (single Worker)

The single Worker deployment uses Workers Static Assets to serve `public/index.html` at `/` without invoking Hono. The HTML contains all htmx request declarations for the overview, search and rate-limit controls. Hono handles only data requests and HTML fragments. No Pages project or extra API Worker is required.

| URL | Content |
| --- | --- |
| `/` | Static `public/index.html` (all sections) |
| `/issues`, `/pulls` | Redirect to the corresponding dashboard section |
| `/fragments/stats`, `/fragments/rate-limit` | HTML fragments for overview and rate limits |
| `/fragments/issues`, `/fragments/pulls` | HTML fragments for search and pagination |
| `/api/v1/health` | JSON health check |
| `/api/v1/stats` | JSON repository statistics |
| `/api/v1/issues` | JSON Issue search |
| `/api/v1/pulls` | JSON PR search with size metrics |
| `/api/v1/rate-limit` | JSON API rate limit status |

To serve your own domain, add a Workers Custom Domain in Cloudflare or add a `routes` entry in `wrangler.jsonc` (replacing the example hostname with a domain in your Cloudflare zone):

```json
"routes": [{ "pattern": "lens.example.com", "custom_domain": true }]
```

No domain is configured by default so this repository can be deployed without knowledge of your hostname.

## Architecture

- Static browser HTML in `public/index.html`; Hono JSX renders only dynamic fragments in `src/views.tsx`.
- htmx v2 is the only client-side library; browser-side application JS and CSS are not authored.
- GitHub REST search for issues/PRs and linked counts; PR details endpoint for addition/deletion metrics.
- GitHub requests require a PAT; authenticated responses are not shared-cached. Use a token with public-repository access only. Missing or rejected credentials return HTTP 503 with an actionable message; the health endpoint remains available.

## Caveats

- The static HTML defaults to `bigskysoftware/htmx`; the API default can be configured separately. Search/filter state is not persisted in the dashboard URL. htmx is required to load dynamic content.

- GitHub search only exposes the first 1,000 matches. This app caps pagination at 50 pages of 20 items.
- The `linked:pr` search detects GitHub-recognized PR links, not all textual issue references. A PR mentioning `#123` does not necessarily count.
- The GitHub `updated_at` timestamp is not the timestamp of the last maintainer response. Labels and other events may update it.
- PR change size is a **heuristic** for review burden, not a formal quality measure. The 100 / 400 line thresholds are illustrative.
- GitHub REST `GET /rate_limit` may not reflect every consumed secondary rate limit. Limits and resets are for the configured server credential.
- GitHub REST per-PR additions/deletions can be expensive for large result sets, and a failed metrics request is explicitly displayed as `unknown`.
- htmx is a third-party JS library, so this is *zero custom browser JS*, not zero JS loaded in the browser.
- The app currently depends on a CDN for htmx; for strict CSP or offline use, vendor a verified release under the Worker instead.

## Intentional design restriction

The project is a demonstration of the browser's built-in semantic UI capabilities: no CSS stylesheet, CSS framework, inline styles, or handwritten browser-side JavaScript. If a control needs substantial bespoke interactive behavior, prefer native HTML and server round-trips over adding a frontend framework.
