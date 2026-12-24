---
"@editor-components/react": minor
"@editor-components/core": minor
"@editor-components/autocomplete": minor
"@editor-components/find": minor
"@editor-components/comments": minor
"@editor-components/code-block": minor
"@editor-components/block-handle": minor
"@editor-components/media": minor
"@editor-components/emoji": patch
"@editor-components/mentions": patch
"@editor-components/composer": patch
"@editor-components/link-popover": patch
"@editor-components/math": patch
"@editor-components/message": patch
"@editor-components/page": patch
"@editor-components/table": patch
---

The parts read react-prosemirror's state and view. `useEditorState(select, equal)` is its `useEditorStateSelector`, keeping an equal result so nothing renders again; `useEditorView`, `useCommandEffect`, `useFocusChange` and `useEffectListener` are its effects, callbacks and listeners. `EditorStore`, `createEditorStore`, `Editor.Provider` and `mergeRefs` are removed: the parts work in any `<ProseMirror>`, the app's own controlled one included, which adds `reactKeys()` and records and settles its transactions. `useEditorState` throws `react/outside-editor` outside one, where `useEditorView` is null; `useExtension` throws `react/extension-outside-root` without `Editor.Root`.

A change says why. Core has `ChangeDetails` (`reason`, `event`, `cancel()`), `reasonOf(tr)`, `sourceOf(tr)` and `markSource(tr, source)`; the keymaps mark their commands' transactions with the key. `Editor.Root`'s `onStateChange(state, details)` and `onDocChange(doc, details)` hear the reason and can cancel. Autocomplete (`onOpenChange`, `onQueryChange`, `onHighlightChange`), find (`onOpenChange`, `onQueryChange`) and comments (`onActiveChange`) tell listeners each change with its reason, and a listener's `cancel()` keeps the state as it was; their commands take a `source`. Code block's `onPick(language, details)` runs before the change and can refuse it. A completion list's preview waits for its plugin's `moved`.

`Autocomplete` and `Find` parts select their slice of the Root's value (`useValueStore`, `useStoreSlice` in `/utils`): typing redraws only the parts whose slice changed. Media's `Placeholder` and the emoji prop getters run the app's handler first. Packages that don't import Base UI no longer list it as a peer.
