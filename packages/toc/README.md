# @editor-components/toc

A table of contents for `@editor-components/core`: the document's headings as a list, a block that shows them, and a command that scrolls to one.

## Installation

```bash
npm i -E @editor-components/toc@alpha @editor-components/block-ids@alpha
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { defineBlockIds } from "@editor-components/block-ids";
import { defineTableOfContents } from "@editor-components/toc";
import { defineTableOfContentsViews } from "@editor-components/toc/react";

const extension = union(defineBasicExtension(), defineBlockIds(), defineTableOfContents(), defineTableOfContentsViews());
```

`defineBlockIds()` gives each heading a stable `id`. Without it, headings are still listed, with an `id` of `null`.

## Headings

```ts
import { headingsOf, scrollToHeading } from "@editor-components/toc";

headingsOf(state); // [{ id: "3f9a0c1e2b4d", level: 1, text: "Plan", pos: 0 }, …]
scrollToHeading("3f9a0c1e2b4d")(view.state, view.dispatch, view);
```

`headingsOf(state)` is worked out once per document. An edit that changes no heading and moves none returns the same array, so a view that draws the list redraws only then.

A heading is `heading`, or any node with a `level` attribute in the `heading` group; one that holds blocks is listed by the words of its first block. Headings with no words are left out.

`scrollToHeading` takes an id or the position before a heading. It puts the cursor at the heading's start and scrolls the box the heading is in until the heading sits its `scroll-margin-top` below the top. The page around that box stays where it is. Until the next edit or selection, the heading has `data-toc-target`. Pass `{ behavior: "smooth" }` to scroll rather than jump; it jumps when the reader prefers reduced motion.

## The block

`table_of_contents` is a block with no content of its own. It is drawn from the headings as they are, so it is always current. `insertTableOfContents()` puts one in place of an empty line, and `setTableOfContentsColor("blue", pos?)` gives it, or the selected one, a text color: a palette's name or a CSS color, as `defineColor` resolves them. In HTML it is `<nav data-node="table_of_contents">`. Its spec, `tableOfContents`, is exported for a schema of your own.

`TableOfContentsView` draws a `<nav>` of links, one to each heading, each indented by `--editor-toc-depth`. Build a view of your own with `useTableOfContents`, and draw the block with it: `defineTableOfContentsViews({ component })`.

## The heading being read

```tsx
import { useActiveHeading, useHeadings } from "@editor-components/toc/react";

const list = useHeadings();
const active = useActiveHeading({ headings: list }); // the last heading above a line a third of the way down
```

`useActiveHeading` watches the headings with an IntersectionObserver, so scrolling does no work until a heading crosses the line.

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), add `defineTableOfContentsMarkdown()` from `@editor-components/toc/markdown`: a table of contents is an empty container, `:::toc` and `:::`, with its color.

## License

MIT
