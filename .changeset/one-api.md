---
"@editor-components/core": minor
"@editor-components/react": minor
"@editor-components/extensions": minor
"@editor-components/markdown": patch
"@editor-components/page": minor
"@editor-components/columns": minor
"@editor-components/table": minor
"@editor-components/comments": minor
"@editor-components/review": minor
"@editor-components/media": minor
"@editor-components/embed": minor
"@editor-components/toc": minor
"@editor-components/mentions": patch
"@editor-components/math": minor
"@editor-components/mermaid": patch
"@editor-components/code-block": minor
"@editor-components/code-highlights": patch
"@editor-components/autocomplete": minor
"@editor-components/find": minor
"@editor-components/link-popover": minor
"@editor-components/toolbar": minor
"@editor-components/emoji": minor
"@editor-components/block-handle": minor
"@editor-components/block-selection": minor
"@editor-components/block-ids": patch
"@editor-components/character-count": minor
"@editor-components/collaboration": minor
---

Breaking: one API convention across the packages (DESIGN.md, "API conventions"), and no casts.

- Definers take one object: `defineNodeViews({ name: view })`, `defineNodeComponents({ name: Component })`, `defineMarkComponents({ … })`, `defineCommand({ name, keys, fallback })`, `placeBeside({ from, to, target, side })`, `useActiveHeading({ headings, line })`, `useCompletionList({ id, ownKeys })`.
- A part inside a node view reads `useNodeProps()`; none takes `nodeProps` (`MediaBlock.Root`). `PageHeader.Root` takes `value={usePageHeader()}`.
- State readers are `xOf(state)`: `autocompleteOf`, `blockHandleOf`, `bubbleMenuOf`, `characterCountOf`, `selectionCountOf`, `collaboratorsOf`, `commentsOf`, `emojiStoreOf`, `findOf`, `headingsOf`, `linkPopoverOf`, `mathEditingOf`, `mathEditModeOf`, `mediaPickerOf`, `mediaSourceOf`, `selectedMediaOf`, `codeLanguageMenuOf`, `codeCaptionFocusOf`, `pastedLinkOf`, `pasteChoicesOf`, `pageAttrsOf`, `pageTitleOf`, `reviewOf`, `selectedBlocksOf`, `blockRangeOf`, `columnWidthsOf`, `tableResizePreviewOf`.
- ProseMirror's own commands are theirs: `undo` and `redo` are prosemirror-history's, `findNext` and `findPrev` prosemirror-search's, plain `Command`s. Ours with other signatures are renamed: `continueList` (was `splitListItem`), `replaceMatch` and `replaceAllMatches` (were `replaceCurrent` and `replaceAll`), `acceptAllChanges` and `rejectAllChanges` (were `acceptAll` and `rejectAll`), `actOnTableLine` (was `tableLineAction`).
- Hook types are `UseX` and `UseXOptions`: `UseActiveHeadingOptions`, `UseEmojiCompletionsOptions`, `UseCharacterCount`, `UseSelectedBlocks`, `UseTableOfContentsOptions`, `UseVideoToolbar`, `UseVideoPicker`, `UseFilePicker`.
