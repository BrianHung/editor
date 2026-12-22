# @editor-components/review

Changes to review, with one model for both kinds: edits suggested as they are made (or proposed from code), and the changes between two documents, shown in place block by block. Accept, reject and step through either. For `@editor-components/core`.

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

`review.show(before)` compares the two documents' top-level blocks and shows each block that was inserted, deleted or changed, in document order.

- Blocks are aligned with Myers' diff, after skipping the blocks that are the same at the start and the end, so an edit in one block of a long document costs little.
- Blocks with an `id` attribute (from `@editor-components/block-ids`, say) are matched by id. Blocks without one are matched by content, and a removed and an added block in the same place count as one changed block when they are of one type and share a word, or one of them is empty.
- A block moved to another place is a deletion and an insertion.
- Each change has an `id` that names it among the others: a block's `id` attribute where it has one, otherwise its index, so accepting a change before it, or adding or removing a block before it, renames it. A changed textblock shows the text added and removed, from [prosemirror-changeset](https://github.com/ProseMirror/prosemirror-changeset)'s diff: a word partly replaced is shown replaced whole, while letters only added to or only removed from a word are shown alone.

## Changes

Changes come from two sources, and the package has one model for both:

- **Suggestions**, recorded as they are made: in the `"suggest"` mode, and from code with `suggestions.propose(command)`. `source: "suggestion"`.
- **A review**, the current document compared block by block with an earlier one (`review.show(before)`). `source: "diff"`.

```ts
import { heading } from "@editor-components/extensions/heading";
import { suggestions, review } from "@editor-components/review";

review.changesOf(state);           // [{ id, kind: "insert", from, to, source: "suggestion" }, …]
review.accept(id);
review.rejectAll;           // a command: review.rejectAll(state, dispatch)
review.goTo(1);              // the next change; -1 the previous
suggestions.propose(heading.set({ level: 2 })); // an agent's edit, as a suggestion, in any mode
```

| API | Does |
|---|---|
| `review.changesOf(state)` | Every change, `{ id, kind, from, to, source }`, in document order. `kind` is `"insert"`, `"delete"`, `"replace"` (text typed or pasted over, a reviewed block whose content changed) or `"format"` (a suggested mark, attribute or Turn into, which keeps the text). `from` and `to` are in the current document; a deleted block is a point where it was. |
| `review.currentChangeOf(state)` | The change last moved to, or the one the cursor is in. |
| `review.accept(id)`, `review.acceptAll` | A suggestion is made (its insertion stays, its deletion goes). A reviewed block's change is taken into the base, so it no longer shows; the document doesn't change. `review.undoAccept` takes it back, and so does ⌘Z (see below). |
| `review.reject(id)`, `review.rejectAll` | A suggestion is dropped (its insertion goes, its deletion stays, its format is undone). A reviewed block goes back to how it was in the base. One undoable step, in the `"edit"` mode only. |
| `review.select(id)` | Makes the change with that id current and moves to it, scrolled into view. A suggestion's content is selected; for a reviewed block, the cursor goes to its start. |
| `review.goTo(direction)` | Selects the next (`1`) or previous (`-1`) change from the current one or the cursor, wrapping around. |
| `suggestions.propose(command)` | Runs `command` with its edit recorded as a suggestion, in any mode, `"view"` too: a mode limits what the reader types, not what the app proposes, and a suggestion changes nothing until someone accepts it. For an agent's or an inline prompt's edit. Needs `suggestions`. |

Accepting and rejecting suggestions, and rejecting a reviewed block, are edits, so they work only in the `"edit"` mode; elsewhere they answer false. Accepting a reviewed block changes only the base, so it works in any mode.

Accepting a reviewed block moves the base, which is the review's own state, not the document: an accept is no step, marks nothing changed and sends nothing to other peers, and prosemirror-history doesn't see it. So accepts have a history of their own, as prosemirror-history's undo and redo:

| API | Does |
|---|---|
| `review.undoAccept` | Takes back the last accept of the review shown: its change shows again. |
| `review.redoAccept` | Accepts again what `review.undoAccept` took back. An edit ends it, as an edit ends the document's redo. |

⌘Z (core's `undo`) goes to `review.undoAccept` when an accept is next: right after accepting, after taking back an accept made right after the one before it, or once the document's own undo has brought it back to where it was when the accept was made (the same document, its history as deep). Otherwise it undoes the document's last edit, and goes on to the accepts once the document's history has nothing left. ⌘⇧Z goes to `review.redoAccept` the same way. So edit, accept, edit undoes as the second edit, the accept, then the first edit, and redoes in the order it was made; an accept is never taken back ahead of an edit made after it, nor made again ahead of an edit undone before it, and undoing everything gives back the base the review began with. What this doesn't cover:

- Showing a new review, or hiding it, starts the history of accepts again: what was accepted in an earlier review isn't undone.
- Taking an accept back (`review.undoAccept`), then accepting again, means the accept taken back can no longer be made again (`review.redoAccept`, ⌘⇧Z), as an edit ends the document's redo.
- The place an accept was made is the document and the history's depth. Past the history's limit (`history`'s `depth`, 200 events by default) the oldest events are dropped and the depth falls, so edits that come back to the same document at the same depth can, rarely, put ⌘Z on an accept ahead of them.
- An accept doesn't end the document's redo, as prosemirror-history has no way to: ⌘⇧Z after an accept can still redo an edit undone before it.
- The review reads the document's history only through `undoDepth` and `redoDepth`, in its commands, so the order of the plugins doesn't matter. Another peer's edit moves the document away from where an accept was made, so ⌘Z then reaches that accept only once the document's history is done. With another history (y-prosemirror's), which these read as empty, ⌘Z takes back accepts before edits.

`review.acceptAll` with both suggestions and reviewed blocks is one transaction: the suggestions' edit, and the blocks' accept on top of it. ⌘Z takes back the blocks first, then the suggestions.

Accepting a removed block that is the base's only block leaves the base an empty paragraph, as a document has at least one block; the new block then shows as changed from it.

## The review

`review()` adds a plugin that keeps a base document and shows the current document against it, updating as you edit. `review.show(before)` starts it, with the base as a node, its JSON or HTML; `review.hide` stops it.

| Shown | As |
|---|---|
| Inserted or changed block | `data-review="inserted"` or `"changed"` on the block |
| Added words | `data-review-text="inserted"` |
| Deleted block | A widget, `data-review="deleted"`, drawn with the schema and not editable |
| Deleted words | A widget, `data-review-text="deleted"`, not editable |

Each block and deleted-block widget carries `data-review-id` with its change's id. Another peer's edit shows as a change against the base, and doesn't change which change is current.

An edit diffs again only the top-level blocks it wrote (`changedRanges`), widened to the changes beside them; the changes before it stay as they are and those after it move. Typing in a reviewed document of 10,000 blocks costs a fraction of a millisecond a key, and a binding that replaces the whole document (y-prosemirror) is narrowed to what it changed, through `changedMapping`, rather than diffed whole. Suggestions are found the same way, and `review.changesOf` is worked out once per state however many hooks read it.

## React

`useReview()` from `/react` returns the changes from both sources, the current one, and the commands above bound to the view: `next`, `previous`, `select`, `accept`, `reject`, `acceptAll` and `rejectAll`. `active` says whether a review is shown. Each change has an `anchor` for a popover or a margin note. It ships no markup or styles.

## Suggestions

`suggestions()` records suggestions in the `"suggest"` mode (`mode`, or `Editor.Root`'s `mode`), and makes `suggestions.propose` work, on [prosemirror-suggest-changes](https://github.com/handlewithcarecollective/prosemirror-suggest-changes):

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

The marks are in the document, so every peer sees the suggestions (`yjsSync` and `loroSync` carry the marks on blocks as an attribute; under `automergeSync`, which keeps none, an edit recorded as one is refused, as the collaboration README says); typing next to your own suggestion extends it. Each change is rewritten in a dispatch filter (`dispatchFilter`), which `Editor.Root` runs on every dispatch; a plain view calls `filterDispatch(state, tr)` in its `dispatchTransaction`. Another peer's edit, an undo and a redo are not rewritten. `suggestions({ generateId })` sets how a new suggestion's id is made; by default it is random, so two people suggesting at once never share one. `@editor-components/review/styles.css` draws insertions green and underlined, deletions red and struck through; style them by `ins[data-id]` and `del[data-id]`.

Each edit is recorded first by prosemirror-suggest-changes, as fine-grained as it goes: typed and deleted text, an inserted break, a join, a changed type. Its record is kept when it settles exactly, checked over the blocks the edit touched: rejected, the document is as before; accepted, as the edit made it. What it can't record so (a code block's text, some edits across blocks) is recorded as the blocks it changed replaced: in the deepest node holding them all, the blocks as they were stay, marked deleted, followed by what the edit made of them, marked inserted. Blocks already suggested for insertion are replaced for real, so editing your own suggestion doesn't pile up copies. A block marked deleted is no longer the document's. An edit over all of one (a range deleted, typed or pasted over, Select All and Delete, a mark) leaves it as it is, still its own suggestion, and the rest of the edit is recorded. Any other edit that changes one can't be recorded, as there is nothing there to act on and accepting it would bring the struck text back: typing in it, a join into it (Backspace or Delete beside it), a range that starts or ends inside it, or a Turn into over it is refused, and the block selected to show why. A Turn into of a block after one, that its place couldn't hold once the struck block is settled (a list item's paragraph made a heading, where the item must start with a paragraph), is left out, as the edit mode leaves it out. Accepted, an edit beside a struck block gives the text the edit mode would, in the same order, with the same marks and in blocks of the same types, but they may be parted otherwise, as the struck block stays where it was, its own suggestion, until it is settled. A list keeps its struck items, so text the edit mode would have joined out of the list into the block after stays in the list as its paragraph; and a range across a struck block leaves the blocks on either side of it parted and nested as they were, where the edit mode joins them. A mark's edges may also differ by whitespace, as toggling one leaves the whitespace at a selection's ends unmarked and suggestions part the text there differently. Commands built with `sequence` (Turn into a list, a toggle, a quote) are recorded as their whole edit.

## License

MIT.
