# Changelog

All `@editor-components/*` packages share one version and are released together. From
`1.0.0-alpha.1` on, each package's changes are listed in its own `CHANGELOG.md`, written from the
changesets merged since the release before (see [CONTRIBUTING.md](CONTRIBUTING.md#changesets)).
This file lists each release and what it means for the project as a whole.

The packages follow [semantic versioning](https://semver.org) from `1.0.0`. Until then, a
prerelease (`1.0.0-alpha.N`, then `1.0.0-beta.N`) can change any API. The stored document format,
node and mark names and their attributes, counts as API: from `1.0.0`, changing it is a major
version.

## Unreleased: 1.0.0-alpha.1

- Every package is published, released together from CI with npm provenance. Until now only
  `core`, `extensions` and `react` were on npm.
- Prereleases are published under the `alpha` dist-tag: `npm install @editor-components/core@alpha`.

## 1.0.0-alpha.0 (2026-12-05)

The first prerelease of `@editor-components/core`, `@editor-components/extensions` and
`@editor-components/react`, published by hand.
