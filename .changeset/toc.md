---
"@editor-components/toc": minor
---

First release. The document's headings as a list (`headingsOf`, `useHeadings`), a block that shows them (`useTableOfContents`), `useActiveHeading`, and a command that scrolls to one. Markdown rules in `/markdown`.

Breaking: removed `listHeadings` (use `headingsOf(state)`) and `scrollParent`.

`defineTableOfContents()` adds the `"table-of-contents"` block type to core's `blockTypes`, for `/` menus.
