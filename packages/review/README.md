# @editor-components/review

Review changes in `@editor-components/core`: suggested edits, and the differences between two documents shown block by block. Accept, reject and step through either.

## Installation

```bash
npm install @editor-components/review
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor, useCommand } from "@editor-components/react";
import { review } from "@editor-components/review";
import { useReview } from "@editor-components/review/react";

const extension = union(basicSetup(), review());

function ReviewBar({ earlier }: { earlier: string }) {
  const run = useCommand();
  const { active, changes, current, next, previous, accept, reject, acceptAll, rejectAll } = useReview();
  // Compare the document with an earlier version: a node, its JSON, or HTML.
  if (!active) return <button type="button" onClick={() => run(review.show(earlier))}>Review changes</button>;
  return (
    <div role="toolbar" aria-label="Review">
      <span>{changes.length} changes</span>
      <button type="button" onClick={previous}>Previous</button>
      <button type="button" onClick={next}>Next</button>
      <button type="button" disabled={!current} onClick={() => current && accept(current.id)}>Accept</button>
      <button type="button" disabled={!current} onClick={() => current && reject(current.id)}>Reject</button>
      <button type="button" onClick={acceptAll}>Accept all</button>
      <button type="button" onClick={rejectAll}>Reject all</button>
    </div>
  );
}

export function Page({ earlier }: { earlier: string }) {
  return (
    <Editor.Root extension={extension}>
      <ReviewBar earlier={earlier} />
      <Editor.Content />
    </Editor.Root>
  );
}
```

## Comparing two documents

`review.show(before)` compares the top-level blocks of two documents. It shows each inserted, deleted or changed block, in document order.

- Blocks with an `id` attribute, such as from `@editor-components/block-ids`, match by id; others match by content. A removed and an added block in the same place are one changed block when they share a type and a word, or one is empty.
- A moved block is a deletion and an insertion.
- A change's `id` is its block's `id` attribute, or else its index, which shifts when earlier blocks change.
- A changed textblock shows text added and removed, from [prosemirror-changeset](https://github.com/ProseMirror/prosemirror-changeset). A partly replaced word shows as replaced whole.

## Changes

A change's `source` is `"suggestion"` for edits recorded in `"suggest"` mode or by `suggestions.propose(command)`, and `"diff"` for a review shown with `review.show(before)`.

```ts
import { heading } from "@editor-components/extensions/heading";
import { suggestions, review } from "@editor-components/review";

review.changesOf(state);           // [{ id, kind: "insert", from, to, source: "suggestion" }, …]
review.accept(id);
review.rejectAll;           // a command: review.rejectAll(state, dispatch)
review.next;               // the next change; review.previous the one before
suggestions.propose(heading.set({ level: 2 })); // an agent's edit, as a suggestion, in any mode
```

| API | Does |
|---|---|
| `review.changesOf(state)` | Every change, `{ id, kind, from, to, source }`, in document order. `kind` is `"insert"`, `"delete"`, `"replace"` (text typed or pasted over, a reviewed block whose content changed) or `"format"` (a suggested mark, attribute or Turn into, which keeps the text). `from` and `to` are in the current document; a deleted block is a point where it was. |
| `review.currentChangeOf(state)` | The change last moved to, or the one the cursor is in. |
| `review.accept(id)`, `review.acceptAll` | A suggestion is made (its insertion stays, its deletion goes). A reviewed block's change is taken into the base, so it no longer shows; the document doesn't change. `review.undoAccept` takes it back, and so does ⌘Z (see below). |
| `review.reject(id)`, `review.rejectAll` | A suggestion is dropped (its insertion goes, its deletion stays, its format is undone). A reviewed block goes back to how it was in the base. One undoable step, in the `"edit"` mode only. |
| `review.select(id)` | Makes the change with that id current and moves to it, scrolled into view. A suggestion's content is selected; for a reviewed block, the cursor goes to its start. |
| `review.next`, `review.previous` | Select the next or previous change from the current one or the cursor, wrapping around. |
| `suggestions.propose(command)` | Runs `command` with its edit recorded as a suggestion, in any mode, `"view"` too: a mode limits what the reader types, not what the app proposes, and a suggestion changes nothing until someone accepts it. For an agent's or an inline prompt's edit. Needs `suggestions`. |

Accepting or rejecting a suggestion, and rejecting a reviewed block, are edits. They work only in `"edit"` mode and return false elsewhere. Accepting a reviewed block changes only the base, so it works in any mode.

Accepting a reviewed block moves the base, which is the review's own state, not the document. It sends nothing to peers and prosemirror-history doesn't see it, so accepts have their own undo and redo:

| API | Does |
|---|---|
| `review.undoAccept` | Takes back the last accept of the review shown: its change shows again. |
| `review.redoAccept` | Accepts again what `review.undoAccept` took back. An edit ends it, as an edit ends the document's redo. |

⌘Z (core's `undo`) and ⌘⇧Z interleave accepts with edits in the order they were made. Edit, accept, edit undoes as the second edit, the accept, then the first edit. Undoing everything restores the base the review began with. Limits:

- Showing or hiding a review clears the accept history.
- A new accept after `review.undoAccept` clears the accept redo.
- An accept is placed by the document and the history's depth. Past `history`'s `depth` limit (200 events by default), ⌘Z can rarely reach an accept before later edits.
- An accept doesn't clear the document's redo, so ⌘⇧Z after an accept can still redo an earlier undone edit.
- After another peer's edit, ⌘Z reaches an earlier accept only once the document's history is empty. With another history, such as y-prosemirror's, ⌘Z undoes accepts before edits.

With both suggestions and reviewed blocks, `review.acceptAll` is one transaction: the suggestions' edit, then the blocks' accept. ⌘Z undoes the blocks first, then the suggestions.

Accepting the removal of the base's only block leaves an empty paragraph in the base, since a document has at least one block. The new block then shows as changed from it.

## The review

`review()` adds a plugin that keeps a base document and shows the current document against it as you edit. `review.show(before)` starts it, with the base as a node, JSON or HTML. `review.hide` stops it.

| Shown | As |
|---|---|
| Inserted or changed block | `data-review="inserted"` or `"changed"` on the block |
| Added words | `data-review-text="inserted"` |
| Deleted block | A widget, `data-review="deleted"`, drawn with the schema and not editable |
| Deleted words | A widget, `data-review-text="deleted"`, not editable |

Each block and deleted-block widget has `data-review-id` with its change's id. Another peer's edit shows as a change against the base, and doesn't change the current change.

An edit re-diffs only the blocks it touched (`changedRanges`). Typing in a reviewed document of 10,000 blocks costs a fraction of a millisecond per key, including under bindings that replace the whole document, such as y-prosemirror.

## React

`useReview()` from `/react` returns the changes from both sources, the current change, and the commands above bound to the view: `next`, `previous`, `select`, `accept`, `reject`, `acceptAll` and `rejectAll`. `active` says whether a review is shown. Each change has an `anchor` for a popover or margin note. The hook renders no markup or styles.

## Suggestions

`suggestions()` records suggestions in `"suggest"` mode (`mode`, or `Editor.Root`'s `mode`) and enables `suggestions.propose`. It is built on [prosemirror-suggest-changes](https://github.com/handlewithcarecollective/prosemirror-suggest-changes):

```tsx
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { union } from "@editor-components/core";
import { suggestions } from "@editor-components/review";

const extension = union(basicSetup(), suggestions());

<Editor.Root extension={extension} mode="suggest">…</Editor.Root>
```

| Suggested | Stored as |
|---|---|
| Typed content | An `insertion` mark (`<ins data-id>`) |
| Content deleted within a block | Kept, with a `deletion` mark (`<del data-id>`) |
| Any other edit (a paste, Enter, a join, a list, a mark, a heading's level) | The blocks it changed, kept with a `deletion` mark, then the blocks it made, with an `insertion` mark: node marks, which every node holding blocks allows |

The marks are in the document, so every peer sees the suggestions. Under `automergeSync`, which can't store marks on blocks, an edit that needs them is refused; see the collaboration README. Typing next to your own suggestion extends it.

Each change is recorded before it applies, by `correctTransaction` (from `@editor-components/core/binding`), which a view's dispatch and `Editor.Root` run; a bare `EditorState` records it when given that, and refuses the edit as typed. Text an IME composes goes in as typed and is recorded when the composition ends. Another peer's edit, undo and redo are not rewritten. `suggestions({ generateId })` sets how ids are made; the default is random. `@editor-components/review/styles.css` draws insertions green and underlined, and deletions red and struck through. Style them by `ins[data-id]` and `del[data-id]`.

### How edits are recorded

Each edit is recorded as finely as possible: typed and deleted text, a break, a join, a changed type. Rejecting it restores the document; accepting it gives what the edit made. An edit that can't be recorded that way, such as in a code block, is recorded as its blocks replaced: the old blocks marked deleted, then the new ones marked inserted. Editing your own inserted suggestion changes it in place. Commands built with `sequence` are recorded as one edit.

A block marked deleted can't be edited. An edit covering all of it, such as Select All and Delete, leaves it as its own suggestion. Typing in it, joining into it, a range that starts or ends in it, and Turn into over it are refused, and the block is selected. Accepted edits beside a struck block give the same text and marks as edit mode, but blocks may be split or nested differently until the struck block is settled. A mark's edges may differ by whitespace.

## License

MIT.
