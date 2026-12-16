# repo-lens

An OSS contribution dashboard powered by **Hono**, **htmx**, and **native HTML** — with **zero custom CSS and zero handwritten browser JavaScript**.

## Features

- Analyze any public GitHub repository (defaults to `bigskysoftware/htmx`).
- Show open Issue / PR counts and the proportion of open issues with GitHub-recognized linked PRs.
- Search and paginate issues and PRs using htmx, rendered as HTML by Hono.
- Show Issue inactivity since `updated_at` using native `<meter>`.
- Show PR change size (`additions + deletions`) using native `<meter>`.
- Show GitHub REST, Search and GraphQL rate limit remaining using native `<meter>`.
- Use native `<details>`, `<summary>`, `<dl>`, `<time>`, `<datalist>` and `<output>`.
- GitHub tokens (if provided) stay **server side**; no database needed.

## Run

```bash
npm install
npm run build
npm test
npm run dev
```

Open the local Wrangler URL. To increase GitHub API limits, create `.dev.vars` (ignored by Git) containing `GITHUB_TOKEN=...`. To deploy, set the secret with `npx wrangler secret put GITHUB_TOKEN`, then run `npm run deploy`. You can deploy without a token but will hit much lower limits.

## Architecture

- Cloudflare Workers + Hono JSX for server-side HTML rendering.
- htmx v2 is the only client-side library; browser-side application JS and CSS are not authored.
- GitHub REST search for issues/PRs and linked counts; PR details endpoint for addition/deletion metrics.
- Fetch cache (120 seconds default) to reduce GitHub calls; PR details cached for 300 seconds.

## Caveats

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
