# @editor-components/mermaid

Mermaid diagrams drawn from code blocks in an [@editor-components](https://editor-components.brianhung.me) editor.

```sh
npm install @editor-components/mermaid mermaid
```

```tsx
import { defineCodeBlockView } from "@editor-components/code-block/react";
import { defineMermaid } from "@editor-components/mermaid";
import { MermaidPreview } from "@editor-components/mermaid/react";

const extension = union(defineBasicExtension(), defineCodeBlockView({ Preview: MermaidPreview }), defineMermaid());
```

- A code block whose language is `mermaid` draws its diagram under its code. Mermaid loads the first time a diagram draws, and the diagram redraws once typing pauses. While the code can't be drawn, Mermaid's error shows in its place.
- `defineMermaid()` gives each code block a `preview` attribute: `"split"` (the code and the diagram, the default), `"preview"` (only the diagram) or `"code"`. `setCodePreview(mode, pos)` sets it, and `codePreviewOf(node)` reads it, null for other languages.
- `renderMermaid(code, { load, theme })` draws a diagram to SVG without React. Mermaid runs at its `strict` security level.

The preview is unstyled: `[data-mermaid]` holds `[data-mermaid-diagram]` or `[data-mermaid-error]`; `content.css` styles them.
