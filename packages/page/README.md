# @editor-components/page

A page: the editor laid out as a page, with room past its text column, and the page's own settings kept on the `doc` node.

## Installation

```bash
npm i @editor-components/page
```

## Usage

```ts
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { definePageAttrs, pageAttrs, setPageAttrs } from "@editor-components/page";

const extension = union(defineBasicExtension(), definePageAttrs());

setPageAttrs({ fullWidth: true })(view.state, view.dispatch);
pageAttrs(view.state); // { fullWidth: true }
```

## Settings

`PageAttrs` are the `doc` node's attributes, so they are in the document's JSON (`{ "type": "doc", "attrs": { "fullWidth": true }, … }`) and change like any edit. `setPageAttrs` changes any of them in one undoable step, and fails when nothing would change. `pageAttrs(state)` reads them, with the defaults (`PAGE_ATTRS`) for an editor without `definePageAttrs()`.

| Setting     | Default | What it does                                              |
| ----------- | ------- | --------------------------------------------------------- |
| `fullWidth` | `false` | The text column widens to the page, less its gutters.     |

## Layout

The editor's element gets `data-page`, and `data-full-width` while `fullWidth` is on. `@editor-components/react/content.css` lays a page out on a grid with named lines:

```
[full-start] gutter [wide-start] … [content-start] text [content-end] … [wide-end] gutter [full-end]
```

Every block sits in the text column (`content`). A block with `data-layout="wide"` or `data-layout="full"` spans to those lines: a code block or a row of columns given a width with `setBlockWidth` from `@editor-components/core`, or an image, video or embed aligned `wide` or `page`. A table's scroll area spans the lines its style gives it (`--editor-table-breakout-*`).

The tracks are tokens:

| Token                         | Default                          | What it is                                     |
| ----------------------------- | -------------------------------- | ---------------------------------------------- |
| `--editor-page-content-width` | `100%`                           | The text column's width, at most.              |
| `--editor-page-wide-width`    | the content width                | How wide a `wide` block is, at most.           |
| `--editor-page-gutter`        | `0px`                            | The room at each edge of the page.             |
| `--editor-page-inset`         | (read only)                      | The text column's distance from the page edge. |

With the defaults the text column is the whole element, so a page looks as it did until a style sets them. Set them where the page is styled; for example a 708px column with 96px gutters:

```css
.my-page {
  --editor-page-content-width: 708px;
  --editor-page-wide-width: 960px;
  --editor-page-gutter: 96px;
}
```

Let the editor's element span the page (the scroller), not the text column, so the gutters are inside it.

## License

MIT.
