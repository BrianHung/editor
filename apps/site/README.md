# site

The docs site, [editor-components.brianhung.me](https://editor-components.brianhung.me): Next.js
(App Router, static export) and Fumadocs, with its chrome from `@brianhung/docs-ui`.

## Install

`@brianhung/docs-ui` is a private package on GitHub Packages. The repo's `.npmrc` maps the
`@brianhung` scope there; the token is yours, in your user config, never in the repo:

```bash
gh auth refresh -s read:packages
npm config set //npm.pkg.github.com/:_authToken "$(gh auth token)"
npm install
```

CI authenticates the same way: `actions/setup-node` with `registry-url: https://npm.pkg.github.com`
and `scope: "@brianhung"` writes a user config that reads `NODE_AUTH_TOKEN`, set to the workflow's
`GITHUB_TOKEN` (`packages: read`). That token reads the package once the package's settings on
GitHub (Manage Actions access) give this repository read access.

## Run it

```bash
npm run dev -w site         # http://localhost:5270
npm run typecheck -w site
npm run build -w site       # apps/site/out, a static site
npm run test:e2e -w site    # against out/, on port 5279 (SITE_E2E_PORT to change it)
npm run deploy -w site      # build, then wrangler deploy
```

The first e2e run needs Playwright's Chromium (`npx playwright install chromium`).

`build` writes `out/`: one HTML file per page (`/docs/<id>/index.html`), each page as Markdown
(`/docs/<id>.md`), `llms.txt`, `robots.txt`, `sitemap.xml`, the shadcn registry at `/r/*.json`, and
the JavaScript the pages hydrate with.

## What lives where

- **The pages** are `content/`: each page's MDX (`docs/<id>/index.mdx`) and the page tree,
  `content/meta.json`, which is the sidebar's groups and order. A new page is a folder there and a
  line in `meta.json`. The props tables are generated from the types (`scripts/props.ts`); the other API tables are
  `src/docs/api.ts`. `npm test -w site` type-checks every code sample (`scripts/check-samples.ts`).
- **The packages** are read from source, through the `@editor-components/source` export condition,
  so the site shows a change to a package without a build.
- **The demos are `apps/demo`'s**: the registry's components (`apps/demo/registry`, as
  `@/components/ui/<name>`), each component page's example (`apps/demo/src/pages/examples/<id>/`,
  as `@/pages/…`), the home page's looks (`home/hero.tsx`), the gallery (`gallery/gallery.tsx`) and
  its looks (`apps/demo/src/styles`). `next.config.ts` resolves `@/…` as the registry's install paths
  would; View Code shows each file's text (`?raw`).
- **`apps/demo/public`** (the registry's JSON at `/r/`, the favicon, the demos' images) is copied
  into `public/` before each dev and build run, with the pages as text (`scripts/assets.ts`).
- **A route per page:** `scripts/routes.ts` writes `src/app/(docs)/docs/<id>/page.tsx` before dev,
  build and typecheck, so each page bundles only its own demos.

The site's e2e (`e2e/`) checks that every page renders its heading and demos, has its Markdown and
is in `llms.txt`, that View Code shows the editor's file, and that the looks and the gallery come
up. How the components behave is `apps/demo`'s e2e.

## Deploy

Cloudflare Workers static assets (`wrangler.jsonc`: the worker `editor-components-next`, on the
custom domain editor-components.brianhung.me, `html_handling: auto-trailing-slash`). Merges don't
deploy; run `npm run deploy -w site`.
