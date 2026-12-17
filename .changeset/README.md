# Changesets

Each pull request that changes what a package does adds a changeset: a short Markdown file in this
folder that names the packages it touches, the kind of change, and one or two sentences for the
changelog. Run `npx changeset` to write one.

All `@editor-components/*` packages version together, so a changeset to one package moves every
package to the same new version. The packages are in prerelease (`alpha`), so a release gives
versions such as `1.0.0-alpha.1`.

If your change alters something an unreleased changeset here describes, edit that changeset rather
than adding one that undoes it. See [CONTRIBUTING.md](../CONTRIBUTING.md#changesets) for the kinds,
the wording, and what counts as breaking.
