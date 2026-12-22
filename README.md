<div align="center">
  <h1>Editor Components</h1>
  <p>Unstyled, composable components for ProseMirror editors in React.</p>
  <p><a href="https://editor-components.brianhung.me">Documentation</a></p>
</div>

A rich-text editor for React, on ProseMirror, built from pieces you pick and style yourself. The defaults are neutral, in the shadcn spirit: copy a component in, change its tokens, and it looks like your app.

## What it is

- **Composable.** Each feature is its own extension: tables, mentions, comments, code blocks. Take the ones you need and leave the rest.
- **Restylable.** Parts are headless, and the look comes from CSS variables, so the editor can look like your app.
- **CRDT-ready.** Blocks keep stable ids, and comments and cursors stay in place as edits arrive from Yjs, Automerge or Loro.
- **One way to edit.** An agent changes a document with the same commands a person's keystrokes run, and `suggestions.propose` turns its edit into a suggestion someone can accept.

## Installation

```bash
npm install @editor-components/react @editor-components/core @editor-components/extensions @editor-components/code-block @editor-components/basic
```

The packages are ES modules only, for Node.js 20 or later and any bundler.

The styled components are a shadcn/ui registry. Name it in `components.json`, then add a component by name:

```json
{
  "registries": {
    "@editor": "https://editor-components.brianhung.me/r/{name}.json"
  }
}
```

```bash
npx shadcn@latest add @editor/page-editor
```

[Installation](https://editor-components.brianhung.me/docs/installation/) covers both paths.

## Usage

```tsx
"use client";

import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import "@editor-components/react/tokens.css";
import "@editor-components/react/base.css";
import "@editor-components/extensions/styles.css";
import "@editor-components/code-block/styles.css";

const extension = basicSetup();

export default function Page() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Hello</p>" onDocChange={(doc) => console.log(doc.toJSON())}>
      <Editor.Content aria-label="Page text" />
    </Editor.Root>
  );
}
```

Each package that draws something ships its own `styles.css`; import the ones you install, or `@editor-components/react/content.css` for every package's. The state and view are ProseMirror's own, and commands are ProseMirror commands. For menus, toolbars and styling, see [`@editor-components/react`](packages/react/README.md).

### Guides

To learn the API by building something familiar, follow a [guide](https://editor-components.brianhung.me/docs/guides/). Each one starts from an empty shadcn/ui app and rebuilds most of an app's editor in one to two hours, one interaction per step: a [Notion-style page](https://editor-components.brianhung.me/docs/build-a-notion-page/), a [Linear issue editor](https://editor-components.brianhung.me/docs/build-a-linear-issue-editor/), and [Slack](https://editor-components.brianhung.me/docs/build-a-slack-message-box/), [ChatGPT](https://editor-components.brianhung.me/docs/build-a-chatgpt-prompt-box/) and [Claude](https://editor-components.brianhung.me/docs/build-a-claude-prompt-box/) message boxes.

## Packages

Every package is documented at [editor-components.brianhung.me](https://editor-components.brianhung.me) and in its own README.

| Package | Description |
|---|---|
| [`@editor-components/react`](packages/react/README.md) | React parts and hooks, and the CSS |
| [`@editor-components/core`](packages/core/README.md) | Facets, `union`, `Prec`, compartments, `createState`, named commands, and helpers over a state or view; `/binding` for a view of your own |
| [`@editor-components/extensions`](packages/extensions/README.md) | Nodes, marks, keys and input rules, one extension per feature |
| [`@editor-components/basic`](packages/basic/README.md) | `basicSetup()`: the extensions with code blocks, in one |
| [`@editor-components/autocomplete`](packages/autocomplete/README.md) | Completions from sources that answer now or later, with a headless list |
| [`@editor-components/block-handle`](packages/block-handle/README.md) | A handle beside the block under the pointer: drag it, or open its menu |
| [`@editor-components/block-ids`](packages/block-ids/README.md) | Stable block ids, unique through split, paste and duplicate |
| [`@editor-components/block-selection`](packages/block-selection/README.md) | Blocks selected as blocks, to delete, move, copy or turn into something else |
| [`@editor-components/code-block`](packages/code-block/README.md) | Code blocks with a language, and a header with a language menu and Copy |
| [`@editor-components/code-highlights`](packages/code-highlights/README.md) | Syntax highlighting for code blocks, re-tokenizing only the lines an edit changes |
| [`@editor-components/character-count`](packages/character-count/README.md) | Characters and words in the document or the selection, and an optional limit |
| [`@editor-components/collaboration`](packages/collaboration/README.md) | Other people's cursors, selections and names, from Yjs, Automerge, Loro or positions of your own |
| [`@editor-components/columns`](packages/columns/README.md) | Blocks side by side, with widths you drag |
| [`@editor-components/comments`](packages/comments/README.md) | Comment anchors that map through every change; storage is yours |
| [`@editor-components/composer`](packages/composer/README.md) | A message box from headless parts: the key that sends, a pending send, an edit mode and an attachment tray |
| [`@editor-components/embed`](packages/embed/README.md) | Videos, designs, maps and more in sandboxed frames, from a pasted link |
| [`@editor-components/emoji`](packages/emoji/README.md) | `:shortcode:` conversion, completions and a picker |
| [`@editor-components/find`](packages/find/README.md) | Find and replace, with case, whole-word and regular-expression options |
| [`@editor-components/link-popover`](packages/link-popover/README.md) | The link at the cursor: open, copy, edit or remove it; and a card that previews a link or mention |
| [`@editor-components/markdown`](packages/markdown/README.md) | Markdown in and out, with each package's rules, and Markdown on the clipboard |
| [`@editor-components/math`](packages/math/README.md) | Inline and block equations, rendered with KaTeX |
| [`@editor-components/media`](packages/media/README.md) | Images, videos and files, with captions, resizing, uploads and a reserved box; the layer embeds share |
| [`@editor-components/mentions`](packages/mentions/README.md) | Inline mentions of people, pages and dates (`/dates`) |
| [`@editor-components/mermaid`](packages/mermaid/README.md) | Mermaid diagrams drawn from code blocks |
| [`@editor-components/message`](packages/message/README.md) | A message shown, finished or streaming Markdown, with the same schema and node views as the composer, and no editor view |
| [`@editor-components/page`](packages/page/README.md) | A page layout, title and header, with the page's settings on the `doc` node |
| [`@editor-components/review`](packages/review/README.md) | The changes between two documents, block by block, with accept and reject |
| [`@editor-components/table`](packages/table/README.md) | Tables, on prosemirror-tables |
| [`@editor-components/toc`](packages/toc/README.md) | The page's headings as a table of contents |
| [`@editor-components/toolbar`](packages/toolbar/README.md) | Headless toolbars, and a toolbar over the selected text |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md). Report security problems privately, as [SECURITY.md](SECURITY.md) describes. Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## License

MIT.
