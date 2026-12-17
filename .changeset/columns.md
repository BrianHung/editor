---
"@editor-components/columns": minor
---

First release. Blocks side by side: drop a block beside another to make a row, and drag the gap to set the widths. Markdown rules in `/markdown`.

Breaking (API freeze, see `docs/api-freeze.md`): `columnWidthsOf` and `MIN_COLUMN_WIDTH` are no longer exported: only the package's own resize hook reads them.
