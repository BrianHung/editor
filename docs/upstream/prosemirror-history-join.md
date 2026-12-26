# joinToEvent

**Option** · prosemirror-history (proposed, not filed)

Decides whether a change joins the undo event before it, given whether the history's own rule would join it.

## Declaration

```ts fragment
history({ joinToEvent?: (tr: Transaction, isAdjacent: boolean) => boolean })
```

## Parameters

**`tr`**: The change being recorded.

**`isAdjacent`**: Whether the change touches the range the last change touched and comes within `newGroupDelay` of it: what the history decides today.

## Return Value

True to add the change to the latest event, false to start a new one. The default returns `isAdjacent`, so the history behaves as it does now.

## Overview

The history groups changes by place and time. That suits typing in a page, but not every editor wants it, and today the only ways to change it are `closeHistory(tr)`, which splits, and the IME `composition` meta, which joins. Code that wants another rule borrows one of them for every transaction, or wraps the plugin's state field.

CodeMirror answers this with one option on its history, `joinToEvent(tr, isAdjacent)`, in `@codemirror/commands`. A predicate given the transaction and the default answer can keep the default, narrow it or widen it, and the history stays the one place that decides:

- **Split more.** A chat box that splits after a typed space, so undo takes back a word at a time: `joinToEvent: (tr, adjacent) => adjacent && !typesSpaceAfterWord(tr)`.
- **Join more.** A form field that undoes its whole edit at once: `joinToEvent: () => true`.
- **Join by kind.** An editor that keeps a mark change in the typing around it, wherever the mark is.

Editor Components needs the first today. Its `history({ split })` wraps prosemirror-history's state field and closes the event before a change `split` picks, which is `joinToEvent` with the answer inverted, kept outside the plugin because the plugin has no hook.

## Discussion

The predicate runs only where the history would otherwise decide by place and time. Everything that decides already keeps its meaning:

- **`closeHistory`, undo and redo.** These set `prevTime` to 0, and a change after them starts a new event whatever the predicate says. An explicit close wins.
- **Composition.** A change in the same IME composition as the last one joins it, as now, without asking.
- **Appended transactions.** A transaction appended by `appendTransaction` joins its base transaction's event, as now.
- **`addToHistory: false`.** A change kept out of the history is never asked.
- **Combining configurations.** As in CodeMirror, two predicates combine with `||`: either may join.

## Proposed Implementation

In `src/history.ts`, `HistoryOptions` gains `joinToEvent`, defaulting to `(_, isAdjacent) => isAdjacent`, and `applyTransaction` asks it in place of the time and distance check:

```ts fragment
let newGroup = history.prevTime == 0 ||
  (!appended && history.prevComposition != composition &&
   !options.joinToEvent(tr, history.prevTime >= (tr.time || 0) - options.newGroupDelay && isAdjacentTo(tr, history.prevRanges!)))
```

The README lists the option after `newGroupDelay`. Tests: the default groups as before; a predicate returning false splits adjacent typing; one returning true joins distant changes and changes past `newGroupDelay`; `closeHistory` still starts an event; a composition still joins.

## Topics

### Related Behaviour

- **`closeHistory(_:)`:** splits one event, from the change's side. `joinToEvent` decides for every change, from the history's.
- **CodeMirror's `joinToEvent`:** the same option, with the same signature, in `@codemirror/commands`' `history()`.

## See Also

- `history({ split })` in `@editor-components/extensions/history`, the wrapper this would replace.
