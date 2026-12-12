---
"@editor-components/mermaid": minor
---

First release. Mermaid diagrams drawn from code blocks whose language is `mermaid`; `mermaid` is a peer the app loads.

Breaking: removed `diagramImage`; save a diagram with `downloadDiagram(svg, { type, scale, background })`.

A diagram is saved through its own document (`svg.ownerDocument`), so one in an iframe saves too.

Breaking: `setCodePreview` finds the block as code-block's commands do (`targetCodeBlock`), so it works on a captioned diagram from its caption or its figure's position, and fails on the mode the diagram shows already.
