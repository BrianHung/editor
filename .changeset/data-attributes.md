---
"@editor-components/react": minor
"@editor-components/extensions": minor
---

Breaking: one `data-*` convention for styles (see `docs/api-conventions.md`). An element that draws a node has `data-node="<node name>"`, a part `data-slot="<feature>-<part>"`, and every other `data-*` is a state or a value. The bare flags are gone, in the HTML the nodes write and read, in node views and in `content.css` and the styles:

- Nodes: `[data-checklist]` is `[data-node="checklist_item"]`, and `data-toggle-list`, `data-toggle-heading`, `data-callout`, `data-page-title` (`title`), `data-image`, `data-image-inline`, `data-video`, `data-file`, `data-embed`, `data-bookmark`, `data-column-list`, `data-column`, `data-table`, `data-table-of-contents`, `data-math-inline`, `data-math-block` and `data-mention` are `data-node` with the node's name (`toggle_list`, `image_inline`, `math_block`, …).
- Parts: `data-checklist-box`, `data-checklist-text`, `data-toggle-button`, `data-toggle-placeholder`, `data-callout-icon`, `data-callout-body`, `data-page-header`, `data-page-cover`, `data-page-icon`, `data-mention-label`, `data-mention-icon`, `data-mention-prefix`, `data-mention-identifier`, `data-mermaid`, `data-mermaid-diagram`, `data-mermaid-error`, `data-collaborator-caret`, `data-collaborator-label` and `data-block-selection-band` are `data-slot` of the same name. The live regions `data-autocomplete-status` and `data-block-selection-status` are `data-slot="autocomplete-announcer"` and `data-slot="block-selection-announcer"`. `data-media` is `data-slot="media-block"`, and `MediaBlock.Root` no longer takes `kind` (it writes its node's `data-node`). The registry's page header names its own wrappers `page-header-cover` and `page-header-icon`.
- A mention in Markdown is `<span data-node="mention" …>`.
- `npm run check` lints for it.
