---
"@editor-components/autocomplete": minor
"@editor-components/block-handle": minor
"@editor-components/block-ids": minor
"@editor-components/code-block": minor
"@editor-components/code-highlights": minor
"@editor-components/collaboration": minor
"@editor-components/composer": minor
"@editor-components/core": minor
"@editor-components/embed": minor
"@editor-components/emoji": minor
"@editor-components/extensions": minor
"@editor-components/find": minor
"@editor-components/link-popover": minor
"@editor-components/markdown": minor
"@editor-components/media": minor
"@editor-components/mentions": minor
"@editor-components/message": minor
"@editor-components/react": minor
"@editor-components/review": minor
"@editor-components/table": minor
"@editor-components/table-of-contents": minor
"@editor-components/toolbar": minor
---

Breaking (API freeze, see `docs/api-freeze.md`, "Freeze round 3"; `scripts/rename/freeze.ts` makes the renames in your code).

- **History** is a thin wrapper of prosemirror-history: `history({ depth, newGroupDelay, split })`, with `history.split.typing` and `history.split.word`, `history.isolate`, `history.skip`, `history.undoDepth`, `history.redoDepth`. `history.join`, `history.ungrouped`, `history.grouping` and its `burst` are gone.
- **Core**: `Effect` is `StateEffect`. `facetValue(state, f)` is `f.get(state)`; `Dependency`, `ComputeContext`, `Filled` and `CombinedConfig` are in the `Facet` namespace. `setMode`, `directEdit`, `bookkeeping`, `allowDocChange` and `isEditable` are `mode.set`, `mode.markDirect`, `mode.markBookkeeping`, `mode.allowDocChange` and `mode.isEditable`. `Compartment.define` requires its name. `ViewPlugin.define(create, { name })` is an extension itself. `Command.Options` is `Command.Spec`, `Command.Named.keymap` is `.keyBinding`, `TransactionUpdate.gap` is `.untracked`. `changedNodes` is internal.
- **Behaviour**: transaction filters (the mode's guard, collaboration's history marking) run in `state.apply` as well as in a view's dispatch, so they hold without a view. A plugin that appends a document change to a transaction in a mode other than edit marks it `mode.allowDocChange`, or the guard refuses it; table repairs and block ids do. `copyMeta` carries ProseMirror's and the view's metas only, not a key of your own. The collaboration plugin no longer changes a transaction inside its own `apply`.
- **Collaboration**: `yjsCursors`, `yjsPositions`, `yjsUndo`, `loroCursors`, `automergeCursors`, `setCollaborators` and `collaboratorsOf` are `yjsSync.cursors`, `yjsSync.positions`, `yjsSync.undo`, `loroSync.cursors`, `automergeSync.cursors`, `collaborationCursors.set` and `collaborationCursors.collaboratorsOf`.
- **Markdown**: `markdown(options)` is `markdownCopy()` with `markdownPaste(options)`.
- **Packages and entries**: `@editor-components/toc` is `@editor-components/table-of-contents`, and its CSS layer `editor-components.table-of-contents`; its `Heading` type is `HeadingEntry`. `@editor-components/extensions/toggle-list` and `/toggle-heading` are `/collapsible-list` and `/collapsible-heading` (stored node names stay); `isFolded`, `toggleFold` and `toggleFoldAt` are `folding.isFolded`, `folding.toggle` and `folding.toggleAt` from `/folding`. React's generic helpers (`useLatest`, `useMergedRef`, `useIsomorphicLayoutEffect`, `shallowEqual`, `defaultAction`, `SetRef`) are in `@editor-components/react/utils`. The date helpers of `dateMentions` are in `@editor-components/mentions/dates/format`.
- **Commands**: `remove` and `exit` replace `delete` and `leave` (`codeBlock.remove`, `codeBlock.exit`, `blockquote.exit`, `list.continueOrExit`); creators with a required position put it first and end in `At` (`table.toggleHeaderAt`, `table.removeLineAt`, `blockActions.insertAt`); `find.prev` is `find.previous`; `review.goTo(±1)` is `review.next` and `review.previous`; `autocompletion.keys.*` are `autocompletion.open`, `.accept`, `.close`, `.next`, `.previous`, `.nextPage`, `.previousPage`, `.left`, `.right` and `.keepCaret`. Text alignment's and hard breaks' keys are named commands (`textAlign.set(align)`, `hardBreak.insert`).
- **Hooks and parts**: answers are bare adjectives: `UseComposer.empty`, `multiline`, `sending`, `editing`, `streaming`, `focused`, `disabled`, `sendable`, `addAttachments`; `composer.isSendable(state)`, `composer.settings`, `composer.attachmentsFocusRequested`; `data-sending` (was `data-pending`). `UseLinkPopover.editing` and `data-editing`. `UseMediaToolbar.blockWidth`, `setBlockWidth`, `captioned`. `UseEmbedToolbar.convertible`. `UseFind.replaceable`, `FindQuery.regexp`. Emoji's `EmojiMenuAnchor` is react's `VirtualAnchor`, whose `contextElement` is required, and `UseEmojiMenu` is `EmojiSuggestionsValue`. `Toolbar.Button` takes `disabled` (a boolean or a predicate) for `enabled`.
- **Options**: `clickBelow({ type })`, `color({ types })`, `blockquote({ enter: "exit" })`, `BlockType.shortcut`, `placeholder({ show, markEmptyBlock })`, `useBubbleMenu({ show })`, `codeHighlights({ highlighter })`, `Message.Root`'s `markdownSource`.
