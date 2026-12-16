---
"@editor-components/extensions": minor
"@editor-components/code-block": patch
"@editor-components/math": patch
"@editor-components/mentions": patch
---

The clipboard's facets for blocks pasted from another editor are named for what they do: `pastedBlockParsers` and `pastedInlineParsers` (were `notionBlocks` and `notionInlines`), with `PastedBlockParser`, `PastedInlineParser`, `PastedBlockContext` and `PastedBlock`. Each parser names its `source`, `"notion"` so far.
