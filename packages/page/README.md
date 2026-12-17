# @editor-components/page

A page: the editor laid out as a page, with room past its text column, the page's own settings kept on the `doc` node, a title as its first node, and a header for React with its cover and icon.

## Installation

```bash
npm install @editor-components/page
```

The `/react` entry also needs `@base-ui/react`, a peer, so an app that already uses Base UI keeps one copy.

## Usage

```ts
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { pageAttrs, pageAttrsOf, setPageAttrs } from "@editor-components/page";

const extension = union(basicSetup(), pageAttrs());

setPageAttrs({ fullWidth: true, font: "serif" })(view.state, view.dispatch);
pageAttrsOf(view.state).font; // "serif"
```

## Settings

`PageAttrs` are the `doc` node's attributes, so they are in the document's JSON (`{ "type": "doc", "attrs": { "fullWidth": true }, … }`) and change like any edit. `setPageAttrs` changes any of them in one undoable step, and fails when nothing would change. `pageAttrsOf(state)` reads them, with the defaults (not full width, no cover, the cover centered at 50, no icon, the default font, normal-size text) for any the document doesn't have.

| Setting         | Default     | What it does                                                         |
| --------------- | ----------- | -------------------------------------------------------------------- |
| `fullWidth`     | `false`     | The text column widens to the page, less its gutters.                |
| `cover`         | `null`      | An image's URL, drawn across the top of the page.                    |
| `coverPosition` | `50`        | Which part of a tall cover shows, from `0` (its top) to `100`.       |
| `icon`          | `null`      | An emoji, or an image's URL (`isImageIcon`, in `/react`).            |
| `font`          | `"default"` | The text's typeface: `"default"`, `"serif"` or `"mono"`.             |
| `smallText`     | `false`     | The text is set a size smaller.                                      |

Each setting is one attribute, so two people changing different settings at once keep both changes.

The editor's element gets `data-font` and `data-small-text`, which `@editor-components/page/styles.css` reads: the typefaces are `--editor-page-font-serif` and `--editor-page-font-mono`, and small text is `--editor-page-small-font-size`.

## Title

`pageTitle()` makes the `doc` hold `title block+`: a title as the first node, text without marks, written `<h1 data-node="title">`. An empty title shows its placeholder (default "Untitled") as `data-placeholder`. The title has no block handle, and blocks don't move above it. Backspace at the start of the block below, or Delete at the title's end, joins that block's text to the title, leaving an empty line when it was the page's only block; a line the title can't hold (a line break, a mention) isn't joined, and the cursor moves across instead. Give HTML its title as the first element; HTML without one puts its first line of text in the title. `pageTitleOf(state)` reads it as text, for a tab or a breadcrumb, or null without a title node.

```ts fragment
const extension = union(basicSetup(), pageAttrs(), pageTitle({ placeholder: "New page" }));
```

## Header

`@editor-components/page/react` has the parts a header above the title is made of. `usePageHeader()` holds its state, which `PageHeader.Root` takes as `value`. Put the Root inside `Editor.Root`, just before `Editor.Content`, so it is laid out on the page's grid.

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
| `PageHeaderLabels`   | The cover slider's name and value text, for another language: a context; the words it leaves out stay English.       |

Saving a new position is one undoable step, however long the drag. The parts are unstyled but for what they need to work: `styles.css` gives the cover (`[data-slot=page-cover]`) and an image icon `object-fit: cover`.

## Layout

The editor's element gets `data-page`, and `data-full-width` while `fullWidth` is on. `@editor-components/page/styles.css` lays a page out on a grid with named lines:

```
[full-start] gutter [wide-start] … [content-start] text [content-end] … [wide-end] gutter [full-end]
```

Every block sits in the text column (`content`). A block with `data-layout="wide"` or `data-layout="full"` spans to those lines: a code block, a row of columns, an image, a video or an embed given a width with `setBlockWidth` from `@editor-components/extensions/block-width`. A table's scroll area spans the lines its style gives it (`--editor-table-breakout-*`).

The tracks are tokens:

| Token                         | Default                          | What it is                                     |
| ----------------------------- | -------------------------------- | ---------------------------------------------- |
| `--editor-page-content-width` | `100%`                           | The text column's width, at most.              |
| `--editor-page-wide-width`    | the content width                | How wide a `wide` block is, at most.           |
| `--editor-page-gutter`        | `0px`                            | The room at each edge of the page.             |
| `--editor-page-inset`         | (read only)                      | The text column's distance from the page edge. |

A header uses the same lines: a child with `data-layout="full"` spans the page, as a cover does.

With the defaults the text column is the whole element, so a page looks as it did until a style sets them. Set them where the page is styled; for example a 708px column with 96px gutters:

```css
.my-page {
  --editor-page-content-width: 708px;
  --editor-page-wide-width: 960px;
  --editor-page-gutter: 96px;
}
```

Let the editor's element span the page (the scroller), not the text column, so the gutters are inside it.

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), `pageTitle()` and `pageAttrs()` bring their Markdown rules (`pageTitle.markdown`, `pageAttrs.markdown`): the title and each setting that isn't its default are front matter: `title`, `icon`, `cover`, `fullWidth`. Markdown read without a `title` takes a first `# heading` as the title.

## License

MIT.
