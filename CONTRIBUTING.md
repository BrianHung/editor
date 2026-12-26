# Contributing

Thanks for helping. Bug reports, fixes, tests and docs are all welcome. For a new feature or an API
change, open an issue first, so the shape can be agreed before you write it.

By taking part you agree to the [code of conduct](CODE_OF_CONDUCT.md). Report security problems
privately, as [SECURITY.md](SECURITY.md) describes.

## Setup

You need Node.js 20 or later and npm. The docs site's chrome, `@brianhung/docs-ui`, is a private
GitHub package, so `npm install` needs a GitHub token with `read:packages` in your npm config
([apps/site/README.md](apps/site/README.md#install)).

```bash
npm install
npm run dev         # the demo app: the styles, the gallery and an example per component
```

## Checks

```bash
npm run check           # Biome and the repo's own checks
npm run typecheck       # TypeScript, every workspace alone
npm test                # unit tests (Vitest), workspace by workspace
npm run build           # every package's dist, then the demo
npm run test:e2e        # the landing journeys in Chromium (Playwright, tests tagged @landing)
npm run check:pack      # after a build: what each package's tarball holds, its size, and publint
npm run verify          # the landing gate, about five minutes
npm run verify:release  # everything: before a release, and nightly
```

`npm run verify` has to pass before a pull request is merged. It runs, two lanes at a time and
cheapest first: lint and the repo's checks, the types (incremental), the unit tests with each fuzz
property at 50 seeds, the package build, `check:exports`, `check:pack`, one quickstart app
installed with npm and type-checked, and the end-to-end journeys in Chromium. `npm run verify:release`
adds every workspace's types alone, the fuzz at 1000 seeds, every end-to-end test in Chromium,
WebKit and Firefox (the measured parity tests among them), the docs site's build and the whole
install matrix (npm, pnpm and Bun). Run it before a release (docs/releasing.md), and nightly
once a workflow does (none does yet). [docs/testing.md](docs/testing.md) says which test goes in which tier, and why.

Package caches go to `EDITOR_CACHE_DIR`, or a `caches` folder beside the checkout when there is
one, so a small system disk doesn't fill; Playwright's browsers go to `EDITOR_BROWSERS_DIR` when
it is set (`scripts/caches.mjs` says why that isn't the default).

`npm run check` also holds the packages to the API conventions
([docs/api-conventions.md](docs/api-conventions.md)):

- `scripts/check-commands.mjs`: a command with no arguments is a `Command` value, a creator's
  arguments are required, and `…At(pos)`, `…With` and `…To` name the targeted and configured forms.
- `scripts/check-data-attrs.mjs`: a bare `data-*` flag is a known state; an element is named by
  `data-node` or `data-slot`.
- `test/dry-runs.test.ts` (in `npm test`) asks every exported command, without `dispatch`, on many
  selections, and fails on one that throws, makes a state, or builds a transaction it doesn't need.

### Fuzzing

`test/fuzz` drives editors through seeded random actions and checks what must always hold.
`page.fuzz.test.ts` edits a Notion page (the demo's page editor with comments, suggestions and
modes): typing, keys at block edges, Turn into, folds, tables, paste of its own HTML and Markdown,
undo storms, compartment swaps. After each action the document and selection are valid, block ids
unique, a fold not aimed at keeps its body, and Markdown and HTML read back as written, but for
what [the Markdown README](packages/markdown/README.md#reading-and-writing) lists as lost; at the
end undoing everything gives the start and redoing it the end. `collab.fuzz.test.ts` joins two
and three editors through Yjs, Loro and Automerge, with edits, undo and redo, and messages held
back and delivered out of order; each undo takes back only its peer's text, and in the end every
editor shows what its replica holds, the same as the others.

`npm test` runs a few dozen fixed seeds of each, `npm run verify` 50 and `npm run verify:release` 1000. For a long run, and to replay a failure:

```bash
npm run fuzz                      # 2000 seeds of each property
FUZZ_RUNS=10000 FUZZ_FROM=2001 npm run fuzz
SEED=354 npm run fuzz             # one seed, from a failure
FUZZ_SURVEY=1 npm run fuzz        # every failing seed, not just the first
```

A failure prints its seed and the actions it shrank to, each as numbers in [0, 1) that pick a
position or option in the document as it stands, so any part of the list still runs.

The docs site's `npm test -w site` type-checks every code sample in its pages against the real
exports.

The end-to-end tests start the demo on port 5180. If that port is taken (another checkout's dev
server, say), pick another: `E2E_PORT=5190 npm run verify`. The first run needs Playwright's
browser: `npx playwright install chromium` in `apps/demo`.

## Layout

- `packages/core`: extensions, facets, `resolveExtension`, `createState`, commands and helpers. ProseMirror
  only, no React.
- `packages/extensions`: one extension per feature, each its own entry (`/bold`, `/list`).
- `packages/react`: `Editor.Root`, `Editor.Content`, the hooks, and the CSS tokens and content
  styles.
- `packages/<feature>`: a package per feature with its own dependencies or UI. Its root entry is
  plain TypeScript; a `/react` entry, where there is one, adds React views and hooks and imports the
  root entry by its package name, and a helper of the root entry that isn't API from `#internal`
  ([docs/api-conventions.md](docs/api-conventions.md#entries)).
- `packages/test-utils`: the shared test setup (not published).
- `apps/demo`: the demo app, the shadcn registry (`apps/demo/registry`), an example per component
  (`apps/demo/src/pages/examples/<id>/`), the gallery, and the end-to-end tests (`apps/demo/e2e`).
- `apps/site`: the docs site (Next.js and Fumadocs), with the pages' MDX and the API tables.

[DESIGN.md](DESIGN.md) explains the principles, and [docs/api-conventions.md](docs/api-conventions.md)
how the packages name and shape their API. New API follows the conventions.

## Docs

Each package's README documents its API; change it in the same pull request as the code.

The docs site, [editor-components.brianhung.me](https://editor-components.brianhung.me), is
`apps/site`: each page's MDX in `apps/site/content`, rendering `apps/demo`'s examples, gallery and
registry. A change to an example or a component shows on the site in the same commit. Its chrome
comes from a private package, `@brianhung/docs-ui`, so installing it needs a GitHub token
([apps/site/README.md](apps/site/README.md)).

## Versions

All `@editor-components/*` packages version together (changesets' `fixed` group): a release moves
every package to the same version, so any two packages of one version work together. The last
published version is `1.0.0-alpha.0`, of `core`, `extensions` and `react` only; the next release,
`1.0.0-alpha.1`, is the first of the other 27.

| Stage | Versions | What may change |
|---|---|---|
| Alpha | `1.0.0-alpha.N`, dist-tag `alpha` | Anything. The public surface is still being cut and the breaking design changes are landing. Each breaking change is called out in its changeset. |
| Beta | `1.0.0-beta.N`, dist-tag `beta` | The surface is frozen: additions and fixes only. A breaking change needs a design error found in use, and its changeset says why. Beta starts once the surface is cut and the breaking changes have landed. |
| 1.0 | `1.0.0`, then semver, dist-tag `latest` | After coauthor has run on a beta for a soak period. From here, anything in "What is API" below changes only in a major. |

The maintainer moves between stages with `npx changeset pre enter beta` (after `pre exit` from
alpha) and, for 1.0, `npx changeset pre exit`.

### What is API

From 1.0 a change to any of these is breaking (a major); during beta it needs the reason above.
Adding to any of them is a minor.

- **Exports.** An entry (`@editor-components/table/react`), an exported name, a function's
  parameters or return type, an option, a default that changes behaviour, a part's props.
- **The stored document.** Node and mark names, their attributes and attribute values, and the
  HTML and Markdown they read and write: documents outlive versions.
- **CSS tokens.** Removing or renaming a `--editor-*` token, changing what it applies to, or
  changing its fallback so that setting it no longer reaches where it did. Changing a token's
  default value is a visible change, not a breaking one: a minor, said in the changeset. A new token
  is a minor.
- **CSS entries and selectors.** The CSS files' export paths (`@editor-components/react/base.css`,
  `@editor-components/extensions/styles.css`), `.style-<name>` classes, any layer name
  (`editor-components.table`), and the layers' order. The layers are in `scripts/css.mjs`; a package
  that needs a rule to work adds its `src/styles.css` and its layer there (how it looks goes in the
  registry's `editor.css`), and
  `npm run build:css` writes `content.css` from the parts.
- **`data-*` attributes.** A part's `data-slot` value, a state attribute (`data-open`,
  `data-empty`), and the values a state attribute takes. Styles select on them, so renaming one or
  dropping a value is breaking; adding one is a minor.
- **Registry items.** An item is copied into the app, so changing it never breaks a copy already
  installed. Its name, the props of the component it adds and the package APIs it imports are still
  a contract: removing or renaming an item is breaking, and so is a change that only works with a
  newer package than its `dependencies` name. The registry has no version of its own; its changes
  are listed in `@editor-components/react`'s changelog.
- **Peers and engines.** Narrowing a peer range, adding a required peer, or dropping a Node.js
  version is breaking; widening a range is a patch.

Not API: anything not exported, the DOM a part renders beyond its `data-*` attributes and ARIA, and
the demo.

## Changesets

The packages are versioned with [changesets](https://github.com/changesets/changesets). A pull
request that changes what a published package does adds one:

```bash
npx changeset
```

- **One file per change**, naming each package whose behaviour changes. Every package moves to the
  new version anyway; naming them is what puts the entry in each one's changelog.
- **The kind.** Before 1.0: `patch` for a fix, `minor` for anything new or breaking, never
  `major`, and a breaking change starts with "Breaking:" and says what to do instead. From 1.0:
  semver's own.
- **The words.** One or two sentences in the words of someone using the package: what it does now,
  not how it was built. Name the API (`heading()`, `--editor-x`, `data-x`).
- **Describe where things end up.** If your change alters something an unreleased changeset
  describes, edit that changeset (or replace it) rather than adding one that undoes it: the
  changelog should read as what the release contains, not as its history. Before each release the
  maintainer reads `npx changeset status --verbose` and merges entries that overlap.
- Tests, the demo, docs outside a package and CI need no changeset. A registry item's change gets
  one on `@editor-components/react`.

## Releases

Releases are made by the maintainer from GitHub Actions, never from a machine. The workflow is
off until the npm side is set up; [docs/releasing.md](docs/releasing.md) has the steps for that,
the first publish, and a local rehearsal.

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
