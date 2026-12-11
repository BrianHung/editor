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

headingsOf(state); // [{ id: "3f9a0c1e2b4d", level: 1, text: "Plan" }, …]
view.focus();
scrollToHeading("3f9a0c1e2b4d")(view.state, view.dispatch);
```

A heading holds no position, so typing above one changes nothing about it: `headingPos(state, heading)` is where it is now. The list is kept as the document changes, as prosemirror-search keeps its matches: each heading maps through an edit, and only the ranges the edit touched are read again, so typing in a long page costs the same as in a short one. An edit that adds, removes or changes no heading returns the same array, so a view that draws the list redraws only then.

A heading is `heading`, or any node with a `level` attribute in the `heading` group; one that holds blocks is listed by the words of its first block. Headings with no words are left out.

`scrollToHeading` takes one of `headingsOf(state)`, or a heading's id. It puts the cursor at the heading's start, and the view, through `handleScrollToSelection`, scrolls the box the heading is in until it sits its `scroll-margin-top` below the top. The page around that box stays where it is. The view scrolls only with the cursor in it, so focus it first, as the links do. Until the next edit or selection, the heading has `data-toc-target`. Pass `{ behavior: "smooth" }` to scroll rather than jump; it jumps when the reader prefers reduced motion.

## The block

`table_of_contents` is a block with no content of its own. It is drawn from the headings as they are, so it is always current. `insertTableOfContents` puts one in place of an empty line, and `setTableOfContentsColor("blue", pos?)` gives it, or the selected one, a text color: a palette's name or a CSS color, as `defineColor` resolves them. In HTML it is `<nav data-node="table_of_contents">`. Its spec, `tableOfContents`, is exported for a schema of your own.

`TableOfContentsView` draws a `<nav>` of links, one to each heading, each indented by `--editor-toc-depth`, its words in `[data-slot=toc-link-text]`. `defineTableOfContentsViews({ filter })` lists only the headings a filter keeps: `(heading) => heading.level > 1` leaves out a page's title. Build a view of your own with `useTableOfContents({ filter })`, and draw the block with it: `defineTableOfContentsViews({ component })`.

## Styles

`@editor-components/toc/styles.css` draws the block and the heading it scrolls to, so `TableOfContentsView` needs no CSS of yours. Import it with `@editor-components/react/tokens.css` and `base.css`, or take every package's styles at once with `content.css`:

```css
@import "@editor-components/react/tokens.css";
@import "@editor-components/react/base.css";
@import "@editor-components/toc/styles.css";
```

Each link is a line of its own, cut short with an ellipsis, shaded on hover; its words are underlined, and indented by its depth. Restyle it with the tokens:

| Token | Default | What |
|---|---|---|
| `--editor-toc-font-size` | `0.875em` | The links' size |
| `--editor-toc-foreground` | `--editor-muted` | Their color, unless the block has one (`setTableOfContentsColor`) |
| `--editor-toc-indent` | `1.5rem` | How far in each level of depth goes |
| `--editor-toc-underline` | a faint line | The line under each link's words |
| `--editor-toc-hover` | `--editor-menu-highlight` | A link's background under the pointer |
| `--editor-toc-target-background` | a faint blue | The selected block, and the heading a link scrolled to |
| `--editor-heading-scroll-margin` | `4rem` | How far below the top the heading gone to lands |

Every rule is in the `editor-components.toc` layer, so CSS of your own wins. The registry's `table-of-contents` is the same block as a component to copy in, styled with Tailwind classes over the same tokens.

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
