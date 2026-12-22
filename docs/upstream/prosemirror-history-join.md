# joinHistory(_:)

**Function** · prosemirror-history (proposed)

Marks a transaction so that its changes are undone together with the event before it, wherever they are in the document.

## Declaration

```ts fragment
function joinHistory(tr: Transaction): Transaction
```

## Parameters

**`tr`**: The transaction to mark. Its steps are added to the latest undo event instead of starting a new one.

## Return Value

The same transaction, so the call chains like `closeHistory(tr)`.

## Overview

The history groups changes by place and time. A change starts a new event unless it touches the range the last change touched and comes within `newGroupDelay` of it. That suits typing in a page, but not every editor wants it. A chat box undoes a message's last burst of editing: the word typed at the end, the bold applied to a word at the start, and the correction in the middle all go back with one undo. Those changes aren't adjacent, so the history splits them.

`closeHistory(tr)` lets code split an event where the history would have joined it. There is no public way to do the opposite. The only route is the IME `composition` meta, which the history reads to keep a composition in one event however far apart its changes are:

```ts fragment
tr.setMeta("composition", -2 - run) // borrowed from the view's IME handling
```

The borrowed route has three problems:

- **It overloads a meta with a different meaning.** `composition` says that a transaction comes from an input method, and other plugins read it that way. Setting it on a keystroke or a mark change claims an IME composition that never happened.
- **It collides with real composition numbers.** The view numbers compositions upward from 1. Callers pick negative numbers to stay clear of them, which relies on an implementation detail of prosemirror-view.
- **It interacts with the IME grouping.** The history remembers the last composition number it saw. A borrowed number replaces a real one, so a composition that follows a joined change, or a joined change during a composition, groups by whichever number came last rather than by the intent of either.

## Discussion

A transaction marked with `joinHistory(_:)` skips the history's adjacency and `newGroupDelay` checks: its steps go into the latest event. Everything else about grouping stays as it is.

- **No event to join.** When the history is empty, or the last thing it recorded was an undo or redo, the change starts a new event, as an unmarked one would. A joined change never reaches into the redo stack.
- **`closeHistory`.** An explicit close wins. A transaction that carries both starts a new event, and so does a joined transaction that follows an empty `closeHistory` transaction. `joinHistory` overrides only place and time, never a caller's request to split.
- **`newGroupDelay`.** The delay doesn't apply to a marked transaction. Its time still becomes the history's last time, so an unmarked change after it is measured from it.
- **Appended transactions.** A transaction appended by `appendTransaction` already joins its base transaction's event, so the mark changes nothing there.
- **`addToHistory: false`.** A transaction kept out of the history ignores the mark. Untracked changes between two tracked ones don't stop the second from joining the first; they are mapped through as usual.

## Proposed Implementation

The change adds 15 lines across two files, plus tests, with no change to existing behaviour:

- **`src/history.ts`:** `joinHistory(tr)` sets a `joinHistoryKey` meta, next to `closeHistory` and its `closeHistoryKey`. `applyTransaction` adds `!tr.getMeta(joinHistoryKey)` to the condition that starts a new event on time or distance. The `prevTime == 0` check that `closeHistory`, undo and redo rely on comes first, so it still wins.
- **`src/README.md`:** lists `@joinHistory` after `@closeHistory`.
- **`test/test-history.ts`:** five tests. Distant changes join into one event; changes join after `newGroupDelay` has passed; a joined event redoes as one; `closeHistory` still starts a new event, on the same transaction and before it; a joined change into an empty or just-undone history starts an event.

The suite passes with the patch: 35 tests, 0 failures. Without the change to `applyTransaction`, three of the five new tests fail; the `closeHistory` and empty-history tests pass either way, as they should.

The patch is `prosemirror-history-join.patch`, against `main` at 1.5.3 (`89ddb9d`).

## Topics

### Related Behaviour

- **`closeHistory(_:)`:** the opposite mark. It starts a new event where the history would have joined.
- **The `composition` meta:** the history's one existing way to join changes regardless of place, kept for input methods.

## See Also

- A burst grouping, which joins every change made in quick succession wherever it is. Until this lands, Editor Components groups the history's events into undo steps in a plugin of its own, and an undo takes back each event of a step in one transaction.
