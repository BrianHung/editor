---
"@editor-components/extensions": minor
---

Breaking (rename pass, see `docs/api-freeze.md`): every feature is a bare noun (`heading()`, `bold()`, `list()`, `history()`, `notionPaste()`, …, for `defineHeading()` and the rest); the toggle blocks are `collapsibleHeading()` and `collapsibleList()`. `doc()` brings the `text` node (`defineText` is gone). Each feature brings its Markdown rules, also as a member (`heading.markdown`, `color.markdown({ highlight })`); the `/markdown` entry and `defineExtensionsMarkdown` are gone. `blockTypes` and `pasteLinkChoices` are `blockType` and `pasteLinkChoice`; `filePasteHandler.of(fn)` and `fileDropHandler.of(fn)` replace `defineFilePasteHandler(fn)` and `defineFileDropHandler(fn)`. Its extensions are typed `Extension`, with no node or mark names.
