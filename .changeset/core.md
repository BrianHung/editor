---
"@editor-components/core": minor
---

Breaking: core is reshaped since `1.0.0-alpha.0` around facets, named commands and one API convention (see `docs/api-conventions.md`).

- Removed: `defineNodeView` (use `defineNodeViews({ name: view })`), `flatten`, `isMarkActive` and `isBlockActive` (use `isActive`), the `ExtensionTyping` and `TypingOf` types (an `Extension<Nodes, Marks>` carries its node and mark names), `canEditIn` (use `isEditable(state)`), and the `filePasteHandlers` and `fileDropHandlers` facets (use `defineFilePasteHandler` and `defineFileDropHandler`).
- Facets: `defineFacet` with `of` and `derive`, and the built-in `facets` (`nodeComponents`, `markComponents`, `dispatchFilters`, `blockMarks` and others). Compartments (`defineCompartment`) and typed effects (`defineEffect`, `addEffects`, `effectOf`) in place of `setMeta`.
- Events: `transactionListeners`, after CodeMirror's `updateListener`, tells each listener of every transaction a view applies, once each and in order, even when the view is shown several states at once; `onEffect(type, fn)` listens for one kind of effect, and `addTransactionListener(view, fn)` adds a listener to a running view. Every editor `resolve` makes has the `transactions` plugin that logs them.
- Named commands: `defineCommand({ name, keys, fallback, priority })`, rebound with `command.bind(keys)` (`bind([])` unbinds), the one way any package's shortcut is rebound, and `keysOf(state, command)` reads the keys one is bound to; a key bound to `null` in `defineKeymap` is taken from every keymap below it, and `defineKeymap` takes a function of the context. `deleteBackward`, `deleteForward`, `enter`, `indent`, `outdent`, `insertParagraph` and `clearFormatting` are named commands.
- Modes: `defineMode("edit" | "suggest" | "comment" | "view")`, `setMode`, `modeOf`, `isEditable`; one filter keeps the document unchanged in comment and view while other peers' edits still arrive. `allowDocChange` and `isAllowedDocChange(tr)` mark a write every mode lets through.
- Collaboration helpers: `isRemoteTransaction`, `remote`, `remoteTransactions`, `changedRanges`, and `changedMapping(tr)`, which narrows a step that replaces the whole document (as y-prosemirror makes) to where it differs.
- `createState(extension, { schema })` takes a schema you give, so a CRDT binding's document and node types are the editor's own.
- `defineInputRule` binds Backspace to undo the last input rule once, however many extensions add rules.
- `defineFilePasteHandler` and `defineFileDropHandler` give pasted and dropped files to handlers in priority order, and `formatFileSize(bytes)` gives a size as people read it (`24 KB`); `isSafeURL`; `defineBlockWidth`.
- Block types: the `blockTypes` facet, which each block extension adds its kinds of block to (`id`, `title`, `group`, `keywords`, `icon`, `markdown`, `keys`, `node`, `insert`, `turnInto`, `isActive`), so a `/` menu, "Turn into" and a toolbar's block menu offer what the editor has; `blockTypesOf(state)` reads them and `blockTypeOf(state, types?)` is the kind the selection is in.
- `turnInto(command, { into, children })`, which makes a block command work from any block, is here (it was `@editor-components/extensions/turn-into`).
- Needs prosemirror-view `^1.44.3` and prosemirror-model `^1.25.13`.
