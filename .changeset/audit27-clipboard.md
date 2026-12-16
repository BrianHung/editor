---
"@editor-components/extensions": minor
---

`pasteSourceReaders`: a paste is read by the source whose clipboard type is on it, each a `PasteSourceReader { source, type, toHTML(data, doc, state) }`; Notion's block JSON is the first `defineClipboard` adds. `parsersOf(state, source)` gives a reader its source's parsers. A source merged into `PasteSources` now runs, not only type-checks.
