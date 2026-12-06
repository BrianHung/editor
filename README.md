<div align="center">
  <h1>Editor Components</h1>
  <p>Unstyled, composable rich-text editor for React, on ProseMirror.</p>
</div>

## Installation

The packages are in prerelease (`1.0.0-alpha`); the API can change between alphas.

```bash
npm i @editor-components/react @editor-components/core @editor-components/extensions @editor-components/code-block
```

## Usage

```tsx
"use client";

import { defineBasicExtension } from "@editor-components/extensions";
import { Editor } from "@editor-components/react";
import "@editor-components/react/tokens.css";
import "@editor-components/react/content.css";

const extension = defineBasicExtension();

export default function Page() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Hello</p>" onDocChange={(doc) => console.log(doc.toJSON())}>
      <Editor.Content />
    </Editor.Root>
  );
}
```

The state and view are ProseMirror's own, and commands are ProseMirror commands. For menus, toolbars and styling, see [`@editor-components/react`](packages/react/README.md).

## Packages

| Package | Description |
|---|---|
| [`@editor-components/react`](packages/react/README.md) | React parts and hooks, and the CSS |
| [`@editor-components/core`](packages/core/README.md) | Extensions, `union`, `resolve`, `createState`, and helpers over a state or view |
| [`@editor-components/extensions`](packages/extensions/README.md) | Nodes, marks, keys and input rules, one extension per feature |
| [`@editor-components/autocomplete`](packages/autocomplete/README.md) | Completions from sources that answer now or later, with a headless list |
| [`@editor-components/block-handle`](packages/block-handle/README.md) | A handle beside the block under the pointer: drag it, or open its menu |
| [`@editor-components/block-ids`](packages/block-ids/README.md) | Stable block ids, unique through split, paste and duplicate |
| [`@editor-components/block-selection`](packages/block-selection/README.md) | Blocks selected as blocks, to delete, move, copy or turn into something else |
| [`@editor-components/code-block`](packages/code-block/README.md) | Code blocks with a language, and a header with a language menu and Copy |
| [`@editor-components/code-highlights`](packages/code-highlights/README.md) | Syntax highlighting for code blocks, re-tokenizing only the lines an edit changes |
| [`@editor-components/character-count`](packages/character-count/README.md) | Characters and words in the document or the selection, and an optional limit |
| [`@editor-components/columns`](packages/columns/README.md) | Blocks side by side, with widths you drag |
| [`@editor-components/comments`](packages/comments/README.md) | Comment anchors that map through every change; storage is yours |
| [`@editor-components/embed`](packages/embed/README.md) | Videos, designs, maps and more in sandboxed frames, from a pasted link |
| [`@editor-components/emoji`](packages/emoji/README.md) | `:shortcode:` conversion, completions and a picker |
| [`@editor-components/file`](packages/file/README.md) | File attachments with their name and size, uploaded or linked, with progress and Retry |
| [`@editor-components/find`](packages/find/README.md) | Find and replace, with case, whole-word and regular-expression options |
| [`@editor-components/hover-preview`](packages/hover-preview/README.md) | Which link or mention the pointer rests on, and when to show its card |
| [`@editor-components/image`](packages/image/README.md) | Image blocks with captions, resizing and alignment, and images in a line |
| [`@editor-components/link-popover`](packages/link-popover/README.md) | The link at the cursor: open, copy, edit or remove it |
| [`@editor-components/math`](packages/math/README.md) | Inline and block equations, rendered with KaTeX |
| [`@editor-components/media`](packages/media/README.md) | The shared layer of image, video, file and embed blocks: selection, captions, pickers, uploads |
| [`@editor-components/mentions`](packages/mentions/README.md) | Inline mentions of people and pages |
| [`@editor-components/mermaid`](packages/mermaid/README.md) | Mermaid diagrams drawn from code blocks |
| [`@editor-components/page`](packages/page/README.md) | A page layout, title and header, with the page's settings on the `doc` node |
| [`@editor-components/review`](packages/review/README.md) | The changes between two documents, block by block, with accept and reject |
| [`@editor-components/table`](packages/table/README.md) | Tables, on prosemirror-tables |
| [`@editor-components/toc`](packages/toc/README.md) | The page's headings as a table of contents |
| [`@editor-components/toolbar`](packages/toolbar/README.md) | Headless toolbars, and a toolbar over the selected text |
| [`@editor-components/video`](packages/video/README.md) | Video files in a native player, with captions, resizing and alignment |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT.
