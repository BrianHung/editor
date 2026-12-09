# Contributing

Thanks for helping. Bug reports, fixes, tests and docs are all welcome. For a new feature or an API
change, open an issue first, so the shape can be agreed before you write it.

By taking part you agree to the [code of conduct](CODE_OF_CONDUCT.md). Report security problems
privately, as [SECURITY.md](SECURITY.md) describes.

## Setup

You need Node.js 20 or later and npm.

```bash
npm install
npm run dev         # the demo app: the styles, the gallery and an example per component
```

## Checks

```bash
npm run check       # Biome: lint and format
npm run typecheck   # TypeScript, every workspace
npm test            # unit tests (Vitest)
npm run build       # every package's dist, then the demo
npm run test:e2e    # end-to-end tests in Chromium (Playwright)
npm run verify      # all of the above, plus the registry check: what CI runs
```

`npm run verify` has to pass before a pull request is merged. CI runs the same steps on every pull
request.

The end-to-end tests start the demo on port 5180. If that port is taken (another checkout's dev
server, say), pick another: `E2E_PORT=5190 npm run verify`. The first run needs Playwright's
browser: `npx playwright install chromium` in `apps/demo`.

## Layout

- `packages/core`: extensions, facets, `resolve`, `createState`, commands and helpers. ProseMirror
  only, no React.
- `packages/extensions`: one extension per feature, each its own entry (`/bold`, `/list`).
- `packages/react`: `Editor.Root`, `Editor.Content`, the hooks, and the CSS tokens and content
  styles.
- `packages/<feature>`: a package per feature with its own dependencies or UI. Its root entry is
  plain TypeScript; a `/react` entry, where there is one, adds React views and hooks and imports the
  root entry by its package name.
- `packages/test-utils`: the shared test setup (not published).
- `apps/demo`: the demo app, the shadcn registry (`apps/demo/registry`), an example per component
  (`apps/demo/src/pages/examples/<id>/`), the gallery, and the end-to-end tests (`apps/demo/e2e`).

[DESIGN.md](DESIGN.md) explains the principles, and [docs/api-conventions.md](docs/api-conventions.md)
how the packages name and shape their API. New API follows the conventions.

## Docs

Each package's README documents its API; change it in the same pull request as the code.

The docs site, [editor-components.brianhung.me](https://editor-components.brianhung.me), is built
from a separate repository that renders this one's examples, gallery and registry. You don't need it
to contribute. A change to an example or a component here shows on the site once the site picks up
the new commit. To suggest a change to the site's own pages, open an issue here.

## Changesets

The packages are versioned with [changesets](https://github.com/changesets/changesets). A pull
request that changes what a published package does adds one:

```bash
npx changeset
```

Pick the packages you changed and the kind of change, and write one or two sentences for the
changelog, in the words of someone using the package. Tests, the demo, docs outside a package and
CI need no changeset.

All `@editor-components/*` packages version together: a release moves every package to the same
version. While the packages are in prerelease, every release is the next `1.0.0-alpha.N`.

## Releases

Releases are made by the maintainer from GitHub Actions, never from a machine:

1. Run the **Release** workflow without `publish`. It opens a "Version packages" pull request that
   applies the changesets, and packs every package as a rehearsal.
2. Merge that pull request.
3. Run **Release** again with `publish`. It builds every package and publishes the new versions
   with npm provenance.

### Private builds

An app that uses the editor before a release (coauthor) installs a private build from GitHub
Packages, never npm. `publish:github` publishes every package as `@brianhung/editor-components-<name>`
at `<version>-gh.N`, where N is the commit count on HEAD, with restricted access:

```bash
npm run build
NODE_AUTH_TOKEN=$(gh auth token) npm run publish:github -- --dry-run   # then without --dry-run
```

The registry is fixed to `npm.pkg.github.com`; the script has no way to publish to npmjs.org. The
app depends on each package by alias:
`"@editor-components/core": "npm:@brianhung/editor-components-core@1.0.0-gh.N"`.

## Pull requests

- Keep a pull request to one change, with tests that fail without it.
- Collaboration matters: a plugin that writes to the document must behave when the transaction is
  someone else's (see [docs/api-conventions.md](docs/api-conventions.md#remote-edits)).
- Check the demo for the components your change touches, in each style.
