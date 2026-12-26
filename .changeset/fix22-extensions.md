---
"@editor-components/extensions": patch
---

A copy that starts with a flat list's item keeps its copied-from marker, so it pastes back as it was. Copied as lines, to-dos write `- [x] ` and `- [ ] ` in both list models. Backspace at the start of a to-do or heading in a quote or callout makes it text first. Deleting the blocks a column holds takes the column (new `deletionRange` in `/block-actions`). Text pasted from Word, Excel or Numbers on macOS, with a picture of it beside, pastes as text. In Markdown, a list item that opens with a quote or heading stays in its list, and bold or italic that opens again right after the other closes inside it is written with underscores, so it reads back. `defineHistory` registers prosemirror-history with core's `historyTransactions`.
