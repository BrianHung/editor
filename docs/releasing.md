# Releasing

How the 30 `@editor-components/*` packages get to npm, for the maintainer. Nothing here runs on its
own: the Release workflow is started by hand, and its publish job refuses to run until the
repository variable `RELEASE_ENABLED` is `true`. CONTRIBUTING.md has the version plan (alpha, beta,
1.0) and how changesets are written.

## Where things stand

- **On npm:** `1.0.0-alpha.0` of `core`, `extensions` and `react`, published by hand on 2026-12-05,
  maintainer `brianhung`. Their `latest` dist-tag points at it. The other 27 names have never been
  published.
- **Versioned, not published:** branch `v3-release` applies the changesets: every package is
  `1.0.0-alpha.1`, with a `CHANGELOG.md`, and the registry in `apps/demo/public/r` pins it. Every
  `@editor-components/*` peer range is `^1.0.0-alpha.1`, so the `1.0.0-alpha.0` on npm, whose API
  differs, can't satisfy one. It publishes under the `alpha` dist-tag.
- **The registry is ahead of npm.** `apps/demo/public/r` pins `1.0.0-alpha.1`, which npm doesn't
  have, so until it is published a deployed registry's `npx shadcn add` fails to install. **Publish
  `1.0.0-alpha.1` before the site deploys the registry.** `npm run deploy -w site` refuses until
  then: it runs `npm run check:release-ready`, which fails while npm lacks any version an item pins.
  CI runs it too, as its own "Release readiness" job, which stays red until the publish and gates
  nothing else.
- **GitHub:** the repository has no `npm` environment, no `NPM_TOKEN` and no `RELEASE_ENABLED`
  variable yet. Releases come from `v3` (`.changeset/config.json`'s `baseBranch`, and the workflow
  refuses any other branch); when v3 becomes `main`, change both.
- **Not yet decided:** who else owns the `@editor-components` scope, trusted publishing, and when
  the first release happens. The publish gate still applies: nothing is published until
  coauthor runs on the library.

## What a version promises

From 1.0, each package follows semver over its API snapshot (`test/__snapshots__/api.d.ts.snap`)
and over what the snapshot can't show:

- **Its own types and names.** Removing or renaming an export, narrowing what a function takes or
  widening what it returns is a major. Adding is a minor.
- **Upstream types it exposes.** Where a package's API is another library's types, that library's
  majors are ours: a major of the upstream (a minor, while it is 0.x) that a package moves to is a
  major of the package. These are:
  - ProseMirror's (`prosemirror-model`, `-state`, `-view`, `-transform`) across every package;
  - `@handlewithcare/react-prosemirror` in `react` (`NodeViewComponentProps`,
    `MarkViewComponentProps`, `Editor.Content`'s props);
  - y-prosemirror in `collaboration` (`YjsSyncOptions`), and loro-prosemirror there too
    (`loroSync`'s `LoroSyncPluginProps`).

  `code-highlights` declares its own types for what it reads of `@pierre/highlights`
  (`CodeHighlighter`, `CodeLexer`, `CodeTheme`), so Pierre's releases change none of its API; it is
  the peer range that moves, and requiring a new minor of Pierre while it is 0.x is a major of
  `code-highlights` all the same, since apps must move with it. A peer range only widens within a
  major.
- **The styling surface.** Every `--editor-*` token in `@editor-components/react/tokens.css` (and
  `tokens.stylex`), every `data-slot` and every `data-*` state attribute a part or view sets
  (`scripts/check-data-attrs.mjs` lists the states), and each package's CSS layer name are API: removing
  or renaming one is a major; adding one is a minor. A token's default value, the look itself, can
  change in a minor, with a changeset that says so.
- **Behaviour the docs state**, such as which transactions are remote (`isRemoteTransaction`) or
  history (`isHistoryTransaction`): changing a documented contract is a major.

## Rehearse locally

This publishes nothing and changes nothing you commit. Work in a throwaway copy, because
`changeset version` and `release:prepare` rewrite the manifests:

```bash
cp -cR editor /tmp/editor-rehearsal     # macOS clone; node_modules comes along, its links stay inside
cd /tmp/editor-rehearsal
npm run verify:release                  # the full matrix: every browser, the long fuzz, the site, every install
npx changeset version                   # versions and changelogs, as the version pull request would
npm run build:packages
npm run check:exports
npm run check:pack                      # what each tarball holds, its size, and publint
npm run check:install                   # the docs' quickstarts and `shadcn init` apps (npm, pnpm, Bun), installed from a local registry of the tarballs, built
npm run release:prepare                 # exports resolve to dist, as published
npm run release:dry-run                 # npm publish --dry-run for each package, under the alpha tag
```

Every package should print `ready`. `check:pack` also runs in `npm run verify` and in CI, on the
unversioned packages. `npm run verify:release` is the release's gate: nothing is published from a
commit it hasn't passed on (docs/testing.md).

## Once: set up npm and GitHub

1. **The scope.** `core`, `extensions` and `react` were published under `@editor-components`, so the
   scope is already yours: most likely an npm organization named `editor-components`. (This
   machine's npm login could not list the organization's members, so check on npmjs.com.)
   Confirm who owns it, and add a second owner if anyone else should be able to publish.
2. **The `npm` environment.** In the repository's Settings → Environments, create `npm`. Add
   yourself as a required reviewer, and limit its deployment branches to `v3`. The publish job
   waits for your approval there.
3. **A token for the first publish.** Trusted publishing is set per package on npmjs.com, and a
   package has to exist before it can be set, so the 27 new packages are first published with a
   token. Create a granular access token on npmjs.com: read and write, only the `@editor-components`
   scope, expiring in a few days. Add it to the `npm` environment as the secret `NPM_TOKEN`. The
   workflow publishes with provenance either way.

## The first publish

1. Run **Actions → Release → Run workflow** on `v3`, with `publish` unticked. The `version-pr` job
   opens "Version packages"; the `dry-run` job applies the changesets in its own checkout, builds,
   runs `check:pack` and `npm publish --dry-run` for every package. Both must pass.
2. Read the version pull request's changelogs, then merge it into `v3`.
3. In Settings → Secrets and variables → Actions → Variables, set `RELEASE_ENABLED` to `true`.
4. Run **Release** on `v3` with `publish` ticked, and approve the `npm` environment when asked. It
   builds and checks the packages, publishes every version npm doesn't have under `alpha`, with
   provenance, and pushes a git tag per package (`@editor-components/core@1.0.0-alpha.1`).
5. Check it: `npm view @editor-components/<name>@alpha version` for each package, and the
   provenance badge on each package's npm page.
6. **Dist-tags.** npm gives a new package a `latest` tag on its first publish, whatever tag it was
   published under, so after this the 27 new
   packages' `latest` is `1.0.0-alpha.1`, while `core`, `extensions` and `react` still have
   `latest` on `1.0.0-alpha.0`. Move those three with
   `npm dist-tag add @editor-components/<name>@1.0.0-alpha.1 latest`, so a plain `npm i` doesn't
   mix `1.0.0-alpha.0` of `core`, `extensions` and `react` with `1.0.0-alpha.1` of the rest. The
   READMEs and the docs install with `-E <name>@alpha` either way.
7. **The registry.** The docs site (`apps/site`) serves `/r/*.json` from `apps/demo/public/r`, and
   each item pins the package versions in its `dependencies`. `npm run version-packages` rebuilds
   `apps/demo/public/r`, so the merged version pull request pins the new versions; deploy the site
   from that commit (`npm run deploy -w site`) only once the packages are on npm, so `npx shadcn add`
   installs versions that exist. The deploy script runs `scripts/check-registry-versions.mjs` first and stops while npm lacks a version the registry pins. The
   build takes every pin from `packages/*/package.json`, which a release gives one version, so
   there is nothing to edit by hand.

## Then: trusted publishing for every package

1. For each of the 30 packages, on npmjs.com → the package → Settings → Trusted publishing, add a
   GitHub Actions publisher: owner `BrianHung`, repository `editor`, workflow `release.yml`,
   environment `npm`.
2. In the same settings, set publishing access to require two-factor authentication and disallow
   tokens.
3. Delete the `NPM_TOKEN` secret and revoke the token on npmjs.com.

From then on, a release is the three steps in CONTRIBUTING.md's Releases: rehearse, merge the
version pull request, publish. Set `RELEASE_ENABLED` back to `false` between releases if you want
the publish job to stay switched off.

## Moving between stages

- **Beta:** `npx changeset pre exit`, then `npx changeset pre enter beta`, in a pull request of its
  own. The next release is `1.0.0-beta.0` under the `beta` tag.
- **1.0:** `npx changeset pre exit`. The next release is `1.0.0` under `latest`.

## Private builds

`npm run publish:github` publishes to GitHub Packages only, as `@brianhung/editor-components-<name>`;
see CONTRIBUTING.md. It never touches npmjs.org and needs none of the above.
