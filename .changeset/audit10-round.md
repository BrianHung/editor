---
"@editor-components/core": minor
"@editor-components/react": minor
"@editor-components/autocomplete": minor
"@editor-components/find": minor
"@editor-components/comments": patch
"@editor-components/code-block": patch
"@editor-components/composer": minor
"@editor-components/toolbar": minor
"@editor-components/review": patch
---

Changes are decided before they apply. A feature declares its listeners with `changeListener(key, select, listener)`, and every dispatch asks them against the proposed state: `cancel()` refuses the transaction, or keeps its edit and leaves only that feature's change out (`isChangeCanceled`). Nothing dispatches to undo a canceled change. `autocompletion.listener` and `find.listener` are functions of the listeners; `tellChange` and `reasonOf` are removed (`sourceOf(tr, state).reason`).

The bindings tag every transaction made during a DOM event, so typing is `"input"`, and `"imperative"` means no event was in flight.

`applyDispatch(state, tr, { view, onChange })` in `/binding` is the one way to apply a dispatch: core's `dispatchTransaction`, `Editor.Root` and the new `useEditorDispatch(setState)` call it. A `<ProseMirror>` of the app's own adds `ownedView()` to its state and gives the view `viewComponentsOf(state)`.

`nodeAttributes` and `markAttributes` are drawn by the view, never the schema: a given or derived schema draws them, `htmlOf` and the clipboard leave them out, and a compartment swaps them while the editor runs. `nodeContext()` writes where each block sits as `data-*`. `readDOMSelection` and `readMutations` are internal.

`setBlockType` answers false for a node that isn't a textblock. `Find.Toggle` draws through `usePart`. The composer's `onSendError` hears a failed send. `useBubbleMenu` adds `bubbleMenu()` itself under `Editor.Root`. The cascade layers are `tokens`, `base`, `styles` and `state`.
