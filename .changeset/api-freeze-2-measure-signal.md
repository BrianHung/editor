---
"@editor-components/media": minor
"@editor-components/mermaid": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): a media block's `measure(src, document)` is `measure(src, { ownerDocument, signal })` (`MediaMeasureOptions`), and stops when its block or the editor goes. `renderMermaid(code, { signal })` cancels a render still waiting its turn; it rejects with `signal.reason`. `MermaidPreview` cancels the one it no longer needs.
