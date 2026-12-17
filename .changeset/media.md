---
"@editor-components/media": minor
---

First release. Images, videos and files, and the layer every media block shares: selection, caption, width, alignment, a picker and uploads, with React parts in `/react` and Markdown rules in `/markdown`.

Breaking (API freeze, see `docs/api-freeze.md`): the block's parts (`Frame`, `Resize`, `Shield`, `Placeholder`, `Status`) take `render`; `Root` and `Caption` are the node view's own elements and don't.
