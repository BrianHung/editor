# @editor-components/page

Lays the editor out as a page. It adds room past the text column, page settings on the `doc` node, a title as the first node, and a React header with a cover and icon.

## Installation

```bash
npm install @editor-components/page
```

The `/react` entry also needs `@base-ui/react`, as a peer dependency.

## Usage

```ts
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { pageAttrs, pageAttrsOf } from "@editor-components/page";

const extension = union(basicSetup(), pageAttrs());

pageAttrs.set({ fullWidth: true, font: "serif" })(view.state, view.dispatch);
pageAttrsOf(view.state).font; // "serif"
```

## Settings

`PageAttrs` are the `doc` node's attributes. They are part of the document's JSON (`{ "type": "doc", "attrs": { "fullWidth": true }, … }`) and change like any edit. `pageAttrs.set` changes any of them in one undo step, and fails when nothing would change. `pageAttrsOf(state)` reads them, filling in the defaults below for any the document lacks.

| Setting         | Default     | What it does                                                         |
| --------------- | ----------- | -------------------------------------------------------------------- |
| `fullWidth`     | `false`     | The text column widens to the page, less its gutters.                |
| `cover`         | `null`      | An image's URL, drawn across the top of the page.                    |
| `coverPosition` | `50`        | Which part of a tall cover shows, from `0` (its top) to `100`.       |
| `icon`          | `null`      | An emoji, or an image's URL (`isImageIcon`, in `/react`).            |
| `font`          | `"default"` | The text's typeface: `"default"`, `"serif"` or `"mono"`.             |
| `smallText`     | `false`     | The text is set a size smaller.                                      |

Each setting is its own attribute, so two people changing different settings at once keep both changes.

The editor's element gets `data-font` and `data-small-text`, which `@editor-components/page/styles.css` reads. A serif page sets `--editor-font` to `ui-serif`, and a mono page to `--editor-font-mono`. Small text sets `--editor-font-size` to `0.875rem`.

## Title

`pageTitle()` makes the `doc` content `title block+`. The title is the first node, holds text without marks, and is written `<h1 data-node="title">`. An empty title shows its placeholder (default "Untitled") as `data-placeholder`. The title has no block handle, and blocks can't move above it.

Backspace at the start of the next block, or Delete at the end of the title, joins that block's text to the title. Content the title can't hold, such as a mention, isn't joined; the cursor moves instead. HTML without a title element puts its first line of text in the title. `pageTitleOf(state)` returns the title as text, or null without a title node.

```ts fragment
const extension = union(basicSetup(), pageAttrs(), pageTitle({ placeholder: "New page" }));
```

## Header

`@editor-components/page/react` has the parts of a header above the title. `usePageHeader()` holds its state, which `PageHeader.Root` takes as `value`. Put the root inside `Editor.Root`, directly before `Editor.Content`, so it sits on the page's grid.

```tsx
import { Editor } from "@editor-components/react";
import { PageHeader, usePageHeader } from "@editor-components/page/react";

<Editor.Root extension={extension}>
  <Header />
  <Editor.Content />
</Editor.Root>;

function Header() {
  const page = usePageHeader();
  return (
    <PageHeader.Root value={page}>
      <div data-layout="full">
        <PageHeader.Cover />
      </div>
      <PageHeader.Icon />
      {!page.cover && <button onClick={() => page.set({ cover: "/covers/lake.jpg" })}>Add cover</button>}
    </PageHeader.Root>
  );
}
```

| Part                 | What it is                                                                                                            |
| -------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `PageHeader.Root`    | Takes `usePageHeader()` as `value`. `data-slot="page-header"`, with `data-cover`, `data-icon`, `data-full-width` and `data-repositioning` as they apply.          |
| `PageHeader.Cover`   | The cover image at `coverPosition`. While repositioning it is a vertical slider: drag, or ↑ and ↓, then Enter or Escape. |
| `PageHeader.Icon`    | The icon, an emoji or an image, hidden from assistive technology: put it in a button that says what it does.          |
| `usePageHeader()`    | The header's state: the settings, `set`, and `reposition`, `savePosition` and `cancelReposition` for the cover.        |
| `usePageAttrs()`     | The settings and `set`, anywhere in `Editor.Root`: for a settings menu.                                               |

Saving a new position is one undo step, however long the drag. The parts have only the styles they need to work: `styles.css` gives the cover (`[data-slot=page-cover]`) and an image icon `object-fit: cover`.

## Layout

The editor's element gets `data-page`, and `data-full-width` while `fullWidth` is on. `@editor-components/page/styles.css` lays a page out on a grid with named lines:

```
[full-start] gutter [wide-start] … [content-start] text [content-end] … [wide-end] gutter [full-end]
```

Every block sits in the text column (`content`). A block with `data-layout="wide"` or `data-layout="full"` spans to those lines. Code blocks, columns, images, videos and embeds get a width with `blockWidth.set` from `@editor-components/extensions/block-width`. A table's scroll area spans the text column, or the lines a style gives it.

The tracks are tokens:

| Token                         | Default                          | What it is                                     |
| ----------------------------- | -------------------------------- | ---------------------------------------------- |
| `--editor-page-content-width` | `100%`                           | The text column's width, at most.              |
| `--editor-page-wide-width`    | the content width                | How wide a `wide` block is, at most.           |
| `--editor-page-gutter`        | `0px`                            | The room at each edge of the page.             |
| `--editor-page-inset`         | (read only)                      | The text column's distance from the page edge. |

A header uses the same lines. A child with `data-layout="full"` spans the page, as a cover does.

By default the text column is the whole element, so nothing changes until a style sets the tokens. For example, a 708px column with 96px gutters:

```css
.my-page {
  --editor-page-content-width: 708px;
  --editor-page-wide-width: 960px;
  --editor-page-gutter: 96px;
}
```

Make the editor's element span the page (the scroller), not the text column, so the gutters are inside it.

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), `pageTitle()` and `pageAttrs()` bring their Markdown rules (`pageTitle.markdown`, `pageAttrs.markdown`). The title and each non-default setting are front matter: `title`, `icon`, `cover`, `fullWidth`. Markdown without a `title` uses its first `# heading` as the title.

## License

MIT.
