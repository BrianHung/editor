# @editor-components/mermaid

Mermaid diagrams drawn from code blocks in an [@editor-components](https://editor-components.brianhung.me) editor.

```sh
npm i -E @editor-components/mermaid@alpha mermaid
```

```tsx
import { union } from "@editor-components/core";
import { defineCodeBlockViews } from "@editor-components/code-block/react";
import { defineBasicExtension } from "@editor-components/basic";
import { defineMermaid } from "@editor-components/mermaid";
import { MermaidPreview } from "@editor-components/mermaid/react";

const extension = union(defineBasicExtension(), defineCodeBlockViews({ Preview: MermaidPreview }), defineMermaid());
```

- A code block whose language is `mermaid` draws its diagram under its code. Mermaid loads the first time a diagram draws, and the diagram redraws once typing pauses. While the code can't be drawn, Mermaid's error shows in its place.
- `defineMermaid()` gives each code block a `preview` attribute: `"split"` (the code and the diagram, the default), `"preview"` (only the diagram) or `"code"`; it is `null`, read as `"split"`, until set. `setCodePreview(mode, pos?)` sets it, for the block at `pos` or the one the cursor is in (failing where it shows that already, or without `defineMermaid`), and `codePreviewOf(node)` reads it, null for other languages.
- `renderMermaid(code, { load, theme })` draws a diagram to SVG without React. Mermaid runs at its `strict` security level.
- `downloadDiagram(svg, { name, type, scale, background })` saves a drawn diagram as an SVG, PNG or JPEG file. `zoomDiagram(zoom, dir)` steps a zoom by halves between `DIAGRAM_ZOOM.min` (50%) and `.max` (400%), for a viewer of the expanded diagram.
- `useMermaidDiagram()`, in a code block's header, says whether the block draws a diagram and gives the one drawn, for Expand and Download buttons.

The preview is unstyled: `[data-slot=mermaid]` holds `[data-slot=mermaid-diagram]` or `[data-slot=mermaid-error]`; `@editor-components/mermaid/styles.css` styles them. `MermaidPreview`'s `label` names the diagram for assistive technology (default "Diagram").
