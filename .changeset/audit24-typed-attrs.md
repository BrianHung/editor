---
"@editor-components/core": minor
"@editor-components/media": minor
"@editor-components/embed": minor
"@editor-components/mentions": minor
"@editor-components/code-block": minor
"@editor-components/extensions": minor
"@editor-components/table-of-contents": minor
"@editor-components/block-ids": minor
"@editor-components/columns": patch
"@editor-components/table": patch
"@editor-components/review": patch
---

Node and mark attributes are typed: `attrsReader(specs)` in core reads a node's attributes with the types its specs' `validate` gives them, at no cost. Each package reads its nodes through one (`headingAttrsOf`, `codeBlockAttrsOf`, `linkAttrsOf`, `mentionAttrsOf` and the rest) in place of untyped `node.attrs.x` reads and per-attribute coercers. Flat lists no longer read or write `data-list-collapsed`.
