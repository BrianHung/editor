---
"@editor-components/extensions": minor
"@editor-components/code-block": patch
"@editor-components/mentions": patch
---

Breaking (API freeze, see `docs/api-freeze.md`): pasted blocks are typed by their source. `PasteSources` maps each source to its block and context (`notion`: `NotionBlock`, `NotionBlockContext`); `PastedBlock` and `PastedBlockContext` keep only what every source has; `PastedBlockParser<"notion">` and `PastedInlineParser<"notion">` name their source.
