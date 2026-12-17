---
"@editor-components/mentions": minor
---

First release. Inline mentions of people, pages or kinds of your own (`defineMentions`), and date mentions in `/dates` with a date picker's state in `/react`.

Breaking (API freeze, see `docs/api-freeze.md`): `mentionLabel` and `mentionText` are no longer exported: the view and the Markdown rules read them through the package's own `#internal`.
