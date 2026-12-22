# @editor-components/mermaid

Draws Mermaid diagrams from code blocks in an [@editor-components](https://editor-components.brianhung.me) editor.

```sh
npm install @editor-components/mermaid mermaid
```

```tsx
import { union } from "@editor-components/core";
import { codeBlock } from "@editor-components/code-block/react";
import { basicSetup } from "@editor-components/basic";
import { mermaid } from "@editor-components/mermaid";
import { MermaidPreview } from "@editor-components/mermaid/react";

const extension = union(basicSetup(), codeBlock.views({ preview: MermaidPreview }), mermaid());
```

- A code block in the `mermaid` language draws its diagram under the code. Mermaid loads with the first diagram, and the diagram redraws when typing pauses. Code that can't be drawn shows Mermaid's error instead.
- `mermaid()` adds a `preview` attribute to each code block: `"split"` (code and diagram, the default), `"preview"` (diagram only) or `"code"`. It is `null` until set, which reads as `"split"`.
- `mermaid.setCodePreview(mode, pos?)` sets it for the block at `pos`, or the block with the cursor. It fails where the block already shows that mode, or without `mermaid()`. `mermaid.codePreviewOf(node)` reads it, and returns null for other languages.
- `renderMermaid(code, { load, theme })` draws a diagram to SVG without React. Mermaid runs at its `strict` security level.
- `mermaid.download(view, svg, { name, type, scale, background })` saves a diagram as an SVG, PNG or JPEG file. The file stays the editor's until its next download, or until the editor is destroyed.
- `mermaid.zoom(zoom, dir)` steps a zoom by halves, from `mermaid.diagramZoom.min` (50%) to `.max` (400%), for a viewer of the expanded diagram.
- `useMermaidDiagram()`, in a code block's header, says whether the block draws a diagram and returns it, for Expand and Download buttons.

The preview is unstyled: `[data-slot=mermaid]` holds `[data-slot=mermaid-diagram]` or `[data-slot=mermaid-error]`. `@editor-components/mermaid/styles.css` styles them. `MermaidPreview`'s `label` names the diagram for assistive technology (default "Diagram").
