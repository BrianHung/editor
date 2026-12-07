# Security policy

## Supported versions

The packages are in prerelease. Fixes land in the newest version of every `@editor-components/*`
package; earlier prereleases don't get them.

## Reporting a vulnerability

Please don't open a public issue. Report it privately through GitHub:
[Report a vulnerability](https://github.com/BrianHung/editor/security/advisories/new), on the
repository's Security tab.

Include what an attacker can do, the package and version, and the steps or a document that shows it.
You'll get an answer within a week. Once a fix is released, the advisory is published with credit to
you, unless you'd rather not be named.

## What's in scope

The packages run inside other people's apps, on content they may not control. These matter most:

- Script running from document content: a link's `href`, an image's or file's `src`, pasted HTML or
  Markdown.
- Embeds escaping their sandbox, or loading from a host the embed's provider doesn't allow.
- Diagrams and equations (Mermaid, KaTeX) running script or loading remote content.
- One collaborator's edit causing harm on another collaborator's machine.

The demo app and the docs site are examples, not hosted services; a problem in them is in scope only
if it is also in a package.
