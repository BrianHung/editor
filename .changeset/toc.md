---
"@editor-components/toc": minor
---

First release. The document's headings as a list (`headingsOf`, `useHeadings`), a block that shows them (`useTableOfContents`), `useActiveHeading`, and a command that scrolls to one. Markdown rules in `/markdown`.

Breaking: removed `listHeadings` (use `headingsOf(state)`) and `scrollParent`.

`defineTableOfContents()` adds the `"table-of-contents"` block type to core's `blockTypes`, for `/` menus.

`styles.css` draws the block as well as the heading it scrolls to: `TableOfContentsView`'s links, indented by depth, underlined and shaded on hover, from the `--editor-toc-*` tokens, so a host needs no CSS of its own. Each link's words are in `[data-slot=toc-link-text]`.

Breaking: `TableOfContentsView` puts each link's words in a `<span data-slot="toc-link-text">`, which a style that selected the link's text directly must now select.

Breaking: `insertTableOfContents` is a `Command` value; color one with `setTableOfContentsColor(color, pos?)`.
