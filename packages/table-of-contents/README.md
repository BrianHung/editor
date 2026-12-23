# @editor-components/table-of-contents

A table of contents for `@editor-components/core`. It lists the document's headings, adds a block that shows them, and scrolls to a heading.

## Installation

```bash
npm install @editor-components/table-of-contents @editor-components/block-ids
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { blockIds } from "@editor-components/block-ids";
import { tableOfContents } from "@editor-components/table-of-contents/react";

const extension = union(basicSetup(), blockIds(), tableOfContents());
```

`blockIds()` gives each heading a stable `id`. Without it, headings are listed with an `id` of `null`.

## Headings

```ts
import { tableOfContents } from "@editor-components/table-of-contents";

tableOfContents.headingsOf(state); // [{ id: "3f9a0c1e2b4d", level: 1, text: "Plan" }, …]
view.focus();
tableOfContents.scrollTo("3f9a0c1e2b4d")(view.state, view.dispatch);
```

A heading object holds no position, so typing above it doesn't change it. `tableOfContents.headingPosOf(state, heading)` returns its current position. The list updates incrementally: only ranges an edit touched are read again, so typing in a long page costs the same as in a short one. An edit that doesn't add, remove or change a heading returns the same array, so views redraw only when headings change.

A heading is a `heading` node, or any node in the `heading` group with a `level` attribute. A heading that holds blocks is listed by its first block's text. Empty headings are left out.

`tableOfContents.scrollTo` takes an entry from `tableOfContents.headingsOf(state)`, or a heading's id. It puts the cursor at the heading and scrolls its container until the heading is `scroll-margin-top` below the top. The view scrolls only when focused, so focus it first. The heading has `data-toc-target` until the next edit or selection. `{ behavior: "smooth" }` animates the scroll, unless reduced motion is preferred.

## The block

`table_of_contents` is a block with no content of its own. It is drawn from the current headings, so it is always up to date. `tableOfContents.insert` replaces an empty line with one. `tableOfContents.setColor("blue", pos?)` sets its text color, as a palette name or CSS color. In HTML it is `<nav data-node="table_of_contents">`. Its node spec, `tableOfContents.spec`, is exported for your own schema.

`TableOfContentsView` draws a `<nav>` with a link to each heading, indented by `--editor-toc-depth`, with its text in `[data-slot=toc-link-text]`. `tableOfContents({ filter })` from `/react`, or `tableOfContents.views({ filter })` with the root entry, lists only the headings the filter keeps. `(heading) => heading.level > 1` leaves out a page's title. For your own view, use `useTableOfContents({ filter })` and pass it as `tableOfContents({ component })` from `/react`.

## Styles

`@editor-components/table-of-contents/styles.css` styles the block and the heading it scrolls to. Import it with `@editor-components/react/tokens.css` and `base.css`, or import every package's styles with `content.css`:

```css
@import "@editor-components/react/tokens.css";
@import "@editor-components/react/base.css";
@import "@editor-components/table-of-contents/styles.css";
```

Each link is one line, truncated with an ellipsis. Links are `--muted-foreground` unless the block has a color, underlined in `--border`, and filled with `--accent` on hover. Each level indents 1.5rem. The target heading lands 4rem below the top. Restyle with rules on `[data-slot=toc-link]` and `[data-slot=toc-link-text]`.

Every rule is in the `editor-components.table-of-contents` layer, so your CSS wins. The registry's `table-of-contents` component is the same block, styled with Tailwind classes over the same tokens.

## The heading being read

```tsx
import { useActiveHeading, useHeadings } from "@editor-components/table-of-contents/react";

const list = useHeadings();
const active = useActiveHeading({ headings: list }); // the last heading above a line a third of the way down
```

`useActiveHeading` watches the headings with an IntersectionObserver, so scrolling costs nothing until a heading crosses the line.

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), `tableOfContents()` brings its Markdown rules (`tableOfContents.markdown`). A table of contents is an empty container, `:::toc` and `:::`, with its color.

## License

MIT
