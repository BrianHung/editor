# readDOMChange(_:)

**Instance Method** · `EditorView` · prosemirror-view (proposed)

Reads DOM mutations that the view's own observer didn't see as a change to the document.

## Declaration

```ts fragment
readDOMChange(mutations: readonly MutationRecord[]): void
```

## Parameters

**`mutations`**: Records of changes to the editor's DOM, taken by the caller's own `MutationObserver` on `view.dom`. Character-data records must carry `oldValue`: observe with `characterDataOldValue: true`.

## Overview

Some code draws part of an editor's DOM itself. A React binding such as `@handlewithcare/react-prosemirror` lets React render the document and takes each edit from `beforeinput`, so the view's `DOMObserver` doesn't read the DOM it draws.

Some edits arrive with no `beforeinput` to take them from. `document.execCommand`, browser autofill, some input methods and some extensions change the text directly. That code then needs to turn the mutations it recorded into the transaction ProseMirror would have made, with the same input handling: `handleTextInput`, input rules, and the browser quirks `readDOMChange` corrects for.

Today there is no public way to do that. The only route is the private observer:

```ts fragment
view.domObserver.queue.push(...mutations) // internal
view.domObserver.flush()                  // internal
```

The private route has two problems:

- **The internals can change.** `domObserver` and `domSel` are marked `@internal` and can change in any release.
- **Flushing redraws the DOM.** `flush()` ends by redrawing (`updateState`) and syncing the DOM selection (`domSel.sync()`). For a caller that must put back the DOM it drew before applying the change, that write happens too early: the offsets in the mutated DOM no longer match the state. Callers patch `domSel.sync` to a no-op around the flush, which reaches further into internals.

## Discussion

`readDOMChange(_:)` runs the same path as the observer's `flush()`:
- it registers each mutation against the view's descriptions;
- it computes the changed range;
- it applies the existing `<br>` and Safari composition fix-ups;
- it calls the internal `readDOMChange` function, so the change goes through `handleTextInput` and is dispatched through `view.dispatch`.

It differs from `flush()` in one way: when it returns, the view hasn't redrawn and hasn't touched the DOM selection. The caller drew that DOM, so the caller reconciles it.

A typical caller:

```ts fragment
const held: Transaction[] = []
const dispatch = view.dispatch
view.dispatch = tr => void held.push(tr)
try { view.readDOMChange(records) } finally { view.dispatch = dispatch }
revert(records)                 // put back the DOM the renderer drew
for (const tr of held) view.dispatch(tr)
```

Records the view's own observer also saw are read twice. Pass only mutations made while the observer was stopped, or in DOM it doesn't watch.

> **Note:** A view without a `docView` (one already destroyed) ignores the call.

## Proposed Implementation

The change adds 22 lines across two files, with no change to existing behaviour:

- **`domobserver.ts`:** the body of `flush()` after taking the pending records moves into `read(mutations, readSel, sync)`. `flush()` calls it with `sync = true`, so its behaviour is unchanged. With `sync = false`, `read` returns before `updateState`, `domSel.sync()` and `scrollToSelection()`.
- **`index.ts`:** `readDOMChange(mutations)` calls `this.domObserver.read(mutations, true, false)`.
- **`test/webtest-domchange.ts`:** three tests. Unobserved mutations are read; `handleTextInput` runs; the DOM is left alone when the dispatched change isn't applied.

The suite passes with the patch, except for one test that fails identically without it in headless Chrome: "assigns a proper affinity for coordinates at wrap points".

The patch is `prosemirror-view-read-dom-change.patch`, against `main` at 1.44.4 (`232f662`).

## Topics

### Related Behaviour

- **`EditorView.pasteHTML(_:)`, `pasteText(_:)`:** the same idea for clipboard input. Content that didn't come through the view's own event is run through its usual handling.

### Already Resolved

- **Click counting.** Editor Components reset `input.lastClick` so that a press the browser counts as a first click (`event.detail == 1`) wasn't treated as a double click. prosemirror-view 1.44.4 (`95a8118`, "Use Event.detail to determine triple/double clicks") makes this unnecessary. The workaround stays, doing nothing on 1.44.4, while `@handlewithcare/react-prosemirror` pins 1.44.3.

## See Also

- `@editor-components/core/binding`: `readMutations(view, mutations)`, which uses `readDOMChange` when present and the private observer otherwise.
- `@editor-components/react`: `untrackedInput()`, the binding that needs it.
