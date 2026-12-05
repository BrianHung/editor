<div align="center">
  <h1>Editor Components</h1>
  <p>Unstyled, composable rich-text editor for React, on ProseMirror.</p>
</div>

## Installation

The packages are in prerelease (`1.0.0-alpha`); the API can change between alphas.

```bash
npm i @editor-components/react @editor-components/core @editor-components/extensions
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
| [`@editor-components/code-block`](packages/code-block/README.md) | Code blocks with a language, and a header with a language menu and Copy |
| [`@editor-components/code-highlights`](packages/code-highlights/README.md) | Syntax highlighting for code blocks, re-tokenizing only the lines an edit changes |
| [`@editor-components/table`](packages/table/README.md) | Tables, on prosemirror-tables |
| [`@editor-components/math`](packages/math/README.md) | Inline and block equations, rendered with KaTeX |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT.
