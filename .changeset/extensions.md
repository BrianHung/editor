---
"@editor-components/extensions": minor
---

Breaking: one extension per feature, each its own entry, since `1.0.0-alpha.0`.

- No root entry: import each feature from its own (`@editor-components/extensions/bold`, `/list`, `/link`), never from `@editor-components/extensions`. Removed as internals: `ALIGNMENTS`, `isCSSColor`, `paletteResolver`, `clipboardText` and `normalizePastedHTML`.
- `./code-block`, `./table` and `./trigger` moved to their own packages: `@editor-components/code-block`, `@editor-components/table` and `@editor-components/autocomplete`.
- Breaking: `./basic` is gone. `defineBasicExtension` is in `@editor-components/basic`, which depends on this package and on `@editor-components/code-block`; this package no longer depends on `code-block`.
- New entries: `block-actions` (`addBlock`), `click-below`, `clipboard`, `color`, `drop-indicator`, `flat-list`, `focus-mode`, `gap-cursor`, `ime-span`, `inactive-selection`, `invisible-characters`, `subscript`, `superscript`, `text-align`, `toggle-heading`, `trailing-node`, `typography`, and `markdown` (each feature's rules for `@editor-components/markdown`).
- Copy and paste with other apps (`defineClipboard`, part of the basic extension): lists, to-dos, tables, code and Notion's own clipboard data come through from Word, Google Docs, Notion and web pages; pasted colors are dropped unless `defineColor({ paste: matchPalette(palette) })` maps them. ⌘⇧H is the named command `toggleHighlight`, rebound with `toggleHighlight.bind(keys)`, and gives `defineColor({ highlight })`.
- A web address pasted over no selection offers a choice of how to insert it (`pasteLinkChoices`, `pastedLinkOf`, `pasteLinkAs`).
- `defineTypography` does smart quotes, dashes, ellipses, arrows, fractions and symbols, each group switchable, plus opt-in guillemets, multiplication and superscripts; Backspace right after takes one back.
- Lists: `continueList` (was `splitListItem`); Enter and Backspace in a list item's body behave as in Notion.
- `@editor-components/link-popover` owns the link editor's state and ⌘K (`openLinkEditor` and the rest left this package).
- Markdown: a line break in the paragraph right after a block stays in that paragraph.
- Block types: `defineParagraph`, `defineHeading`, `defineList`, `defineFlatList`, `defineChecklist`, `defineToggleList`, `defineToggleHeading`, `defineBlockquote`, `defineCallout` and `defineHorizontalRule` each add their kinds of block to the `blockTypes` facet (`@editor-components/extensions/block-types`) (`"text"`, `"heading-1"`…, `"bulleted-list"`, `"to-do-list"`, `"quote"`, `"divider"`), with their commands made by `turnInto`, which is now in `@editor-components/core`. A heading is offered for each level `defineHeading({ levels })` offers.
- `definePlaceholder({ decoration: false })` keeps the placeholder as the editor's `aria-placeholder` only, for an app that draws its own. Every block type names its node and attributes: a heading's `{ level }`, a flat list's `{ kind }`.
- Copied plain text is the words, blocks a blank line apart, leaves (a mention, an equation) as their `leafText`; there is one Markdown writer, `@editor-components/markdown`'s, and `defineMarkdownCopy()` puts its Markdown on the clipboard. A flat list's Markdown is written without a list node made for each run.
- `defineSelectionSync` reads the DOM selection on `beforeinput` only, as Android types: prosemirror-view already flushes it on keydown. `colorSerializer` gives `DOMSerializer` its own functions rather than scoping a module-level resolver.

Breaking: commands that take no arguments are the command itself, as prosemirror-commands' are, not a function returning one: `deleteBlock`, `duplicateBlock`, `indentList`, `indentListItem`, `insertHardBreak`, `insertHorizontalRule`, `nestInBlockAbove`, `outdentList`, `outdentListItem`, `removeLink`, `setChecklist`, `setParagraph`, `toggleBlockquote`, `toggleBold`, `toggleBulletList`, `toggleChecked`, `toggleCode`, `toggleFocusMode`, `toggleInvisibleCharacters`, `toggleItalic`, `toggleOrderedList`, `toggleStrike`, `toggleSubscript`, `toggleSuperscript`, `toggleToggleList`, `toggleUnderline`, `unsetToggleHeading` are now `Command` values, so write `deleteBlock(state, dispatch)` and bind `deleteBlock` in a keymap, not `deleteBlock()`.

Breaking: a command creator always takes an argument. `continueList` is a `Command` value, and `continueOrLeaveList` takes an empty item out of every list (was `continueList({ leave: "list" })`; `ContinueListOptions` is gone). `toggleCallout` is a `Command` value. `setHeading`, `toggleHeading` and `setToggleHeading` need their `{ level }`, and `toggleBackground(color)` its color; ⌘⇧H's yellow is `toggleHighlight`.

Breaking: copied plain text no longer has list markers, quotes or tab-separated table rows of its own: add `defineMarkdownCopy()` from `@editor-components/markdown` for Markdown on the clipboard.

Asked without `dispatch`, leaving an empty list item (`continueOrLeaveList`) only answers, building no state; leaving is one `lift`. The drop indicator keeps its line and prosemirror-drop-indicator's plugin per editor, so a drop lands where its own editor shows it. Glyphs, toggle buttons and other DOM are made in the editor's own document.
- `/block-types` (`blockTypes`, `blockTypesOf`, `blockTypeOf`, `turnInto`), `/block-width` (`defineBlockWidth`, `setBlockWidth`, `blockWidthOf`), `/files` (`defineFilePasteHandler`, `defineFileDropHandler`, `formatFileSize`) and `/scroller` (`scrollerOf`) hold what several packages share; `/link` exports `isSafeURL`.
Breaking: `bullet_list` and `ordered_list` have a `tight` attribute, true by default, which Markdown reads and writes.
- Toggle folds in one transaction apply in order: two of one toggle leave it as it was.
- Dry runs build no transaction: `setBlockColor`, `setTextAlign` and `setToggleHeading` answer from the document, and the list's Enter on an empty item lifts with prosemirror-transform's `liftTarget`, a level at a time, rather than a copy of it. The flat list's `toggleList`, `indentList` and `outdentList` answer false in an editor without `defineFlatList`, where prosemirror-flat-list's throw.
- The color extension is split into modules of one concern each (commands, paste matching, palette CSS, the serializer); `@editor-components/extensions/color` exports the same names.
- Breaking: `undo` and `redo` from `@editor-components/extensions/history` are core's named commands, which `defineHistory` gives prosemirror-history's as handlers, rather than prosemirror-history's own functions; with no history in the editor they answer false.
Pasted HTML is read in the editor's own window.

`turnInto`, asked without dispatch, answers with the lift it would make, every pass of it, on a `Transform` of the document: blocks that can leave their wrappers can be turned, and a block in none is up to the command. Run, it is `sequence` of the leaving and the command, so the command is asked of the state the leaving makes there, in core, rather than in a state `turnInto` makes itself.

`toggleFold` and `unsetToggleHeading` build their transaction only to dispatch it. `toggleBulletList`, `toggleOrderedList` and `toggleToggleList` on a heading or a to-do answer a dry run with `findWrapping`, asked of the blocks with the first made a paragraph, rather than by making the change.

- `setColor` and `setBackground` answer false where the color mark can't go (code), as prosemirror-commands' `toggleMark` does with `markApplies`, rather than running and changing nothing.
- A pasted `<mark>` takes `defineColor`'s `highlight`, not always yellow; `defineColorMarkdown({ highlight })` reads a `<mark>` in Markdown the same way.

`turnInto`, asked without dispatch, answers from the document as `setBlockType` does: blocks that can leave their wrappers can be turned, and a block in none is up to the command. It builds no state.

The Markdown rule says which nodes it writes as containers (`containers`), so a container around them takes the longer fence.

Breaking: `defaultChecklistLabels`, `defaultToggleLabels`, `fileDropHandlers` and `filePasteHandlers` are no longer exported: the `labels` options already keep English for what they leave out, and `defineFileDropHandler` and `defineFilePasteHandler` add handlers. `indentListItem` and `outdentListItem` are the list's own commands, not aliases.

`colorSerializer` adds its attributes with core's `addAttrs`.

Pasted as plain text (⌘⇧V) is read from ProseMirror's own paste (`transformPasted`'s `plain`), no longer from a Shift key the plugin tracks itself.

`turnInto` asked without `dispatch` answers from `liftTarget`, as `lift` does, building no transform, and lifts out of any depth of wrappers, not eight at most.

`toggleBulletList`, `toggleOrderedList` and typing a list marker keep the attributes both list types have (`tight`), as a heading made a toggle heading keeps its block id. `setColor`, `setBackground` and the other color commands fail in inline code, which excludes every other mark. Moving blocks keeps a selection of any kind through its own `map`. Moving a flat list item's blocks out of it checks that the item and its parent can hold the result. A file drop handler's `pos` is always the position under the pointer.

`turnInto` lifts each block with prosemirror-transform's `liftTarget` and `lift`, out of one wrapper and on out of the next: a block leaves a quote in a callout and comes out at the top. An item in a quote or callout now takes its children out with it, as an item in a list does.

`changedNodes(doc, ranges, test)` from `/changes`: the nodes a change reached (`changedRanges`), each once, for a plugin that looks only at those. Media and link mentions use it.

"Turn into" a list on a quote under a list item makes a list under the item and leaves the items around it as they were. `turnInto(command)` changes nothing when `command` fails once the block has left its wrappers, where it used to leave them anyway; Text and the headings take a block that already is their kind out of its quote. `toggleBulletList`, `toggleOrderedList` and `toggleToggleList` lift or convert only the list whose item the selection starts the line of, as their `isActive` says; on a block further down an item they wrap it in a list of its own, under the item, where they lifted the item before.
