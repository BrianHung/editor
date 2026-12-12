---
"@editor-components/toc": minor
---

First release. The document's headings as a list (`headingsOf`, `useHeadings`), a block that shows them (`useTableOfContents`), `useActiveHeading`, and a command that scrolls to one. Markdown rules in `/markdown`.

Breaking: removed `listHeadings` (use `headingsOf(state)`) and `scrollParent`.

`defineTableOfContents()` adds the `"table-of-contents"` block type to the `blockTypes` facet (`@editor-components/extensions/block-types`), for `/` menus.

`styles.css` draws the block as well as the heading it scrolls to: `TableOfContentsView`'s links, indented by depth, underlined and shaded on hover, from the `--editor-toc-*` tokens, so a host needs no CSS of its own. Each link's words are in `[data-slot=toc-link-text]`.

Breaking: `TableOfContentsView` puts each link's words in a `<span data-slot="toc-link-text">`, which a style that selected the link's text directly must now select.

Breaking: `insertTableOfContents` is a `Command` value; color one with `setTableOfContentsColor(color, pos?)`.

Breaking: a `Heading` has no `pos`. The list is kept as the document changes, each heading mapped through an edit and only the touched ranges read again, so typing above a heading keeps the same array and the same objects; `headingPos(state, heading)` is where one is now. Typing in a 4,000-block page went from a whole-document walk to under 0.1 ms a key.

Breaking: `scrollToHeading(heading | id)` takes one of `headingsOf(state)` or an id, not a position, and no longer measures the DOM: it sets the selection with `scrollIntoView()`, and the view scrolls the heading to the top of its box through `handleScrollToSelection`. Focus the view before running it.

`useTableOfContents({ filter })` and `defineTableOfContentsViews({ filter })` list only the headings a filter keeps; `TableOfContentsView` takes `options`.

Breaking: `--editor-heading-scroll-margin` applies only to the heading gone to (`[data-toc-target]`), not to every `h1`–`h6` in the editor.

The Markdown rule says which nodes it writes as containers (`containers`), so a container around them takes the longer fence.

Breaking: `defaultTableOfContentsLabels` is no longer exported. `TableOfContentsLabels` takes any of its words and keeps English for the rest: `<TableOfContentsLabels.Provider value={{ label: "…" }}>`, with no spread of the defaults.

Breaking: `tableOfContentsAttrsOf` is gone: read `node.attrs.color`.

Breaking: `setTableOfContentsColor` fails on the color the table of contents has.

`setTableOfContentsColor` fails at a position past the document's end, rather than throwing.
