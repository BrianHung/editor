---
"@editor-components/extensions": minor
"@editor-components/code-block": minor
"@editor-components/math": minor
"@editor-components/mentions": minor
---

Notion's clipboard format moves to its own entry: `defineNotionPaste()` from `@editor-components/extensions/clipboard/notion`, beside `defineClipboard()`, reads Notion's blocks, with `NotionBlock` and `NotionBlockContext`.

Breaking: `defineClipboard` no longer reads Notion's JSON on its own, `/clipboard` no longer exports `NotionBlock` or `NotionBlockContext`, and `PasteSources` starts empty, each source's entry merging itself in. Code blocks, math and mentions no longer register Notion parsers: the Notion entry writes each kind as the HTML its node parses.
