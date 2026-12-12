---
"@editor-components/page": minor
---

First release. A page layout with room past the text column, the page's settings on the `doc` node (`pageAttrsOf`), a title as its first node (`pageTitleOf`), and for React a header with its cover and icon (`PageHeader`, `usePageHeader`). Markdown rules in `/markdown`.

Breaking: `DEFAULT_PAGE_ATTRS` and `PAGE_ATTR_NAMES` are no longer exported; `pageAttrsOf(state)` reads every setting, with its default where the document has none.

Reading Markdown front matter checks each setting on the smallest page that has it, not the whole document, so a long file's settings cost the same as a short one's.

Front matter a page's setting can't take is left at its default, checked by the same test as the schema's.

Breaking: `defaultPageHeaderLabels` is no longer exported. `PageHeaderLabels` takes any of its words and keeps English for the rest: `<PageHeaderLabels.Provider value={{ coverPosition: "…" }}>`, with no spread of the defaults.
