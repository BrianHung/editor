---
"@editor-components/table": minor
---

First release. Tables on prosemirror-tables, with React controls for row and column grips, line actions, dragging lines and adding rows and columns. Markdown rules in `/markdown`.

Breaking (API freeze, see `docs/api-freeze.md`): `tablePreviewWidget` and `TablePreviewWidget` are no longer exported; the controls take `render`.
