# @editor-components/review

The changes between two documents, shown in place block by block, and edits suggested as they are made, with accept and reject. For `@editor-components/core`.

## Installation

```bash
npm i -E @editor-components/review@alpha
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { Editor, useCommand } from "@editor-components/react";
import { defineReview, showReview } from "@editor-components/review";
import { useReview } from "@editor-components/review/react";

const extension = union(defineBasicExtension(), defineReview());

function ReviewBar({ earlier }: { earlier: string }) {
  const run = useCommand();
  const { active, changes, current, next, previous, accept, reject, acceptAll, rejectAll } = useReview();
  // Compare the document with an earlier version: a node, its JSON, or HTML.
  if (!active) return <button type="button" onClick={() => run(showReview(earlier))}>Review changes</button>;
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

## Changes

`diffBlocks(before, after)` compares two documents' top-level blocks and returns a `ReviewChange` for each block that was `inserted`, `deleted` or `changed`, in document order. It runs anywhere, with no view.

- Blocks are aligned with Myers' diff, after skipping the blocks that are the same at the start and the end, so an edit in one block of a long document costs little.
- Blocks with an `id` attribute (from `@editor-components/block-ids`, say) are matched by id. Blocks without one are matched by content, and a removed and an added block in the same place count as one changed block when they are of one type and share a word, or one of them is empty.
- A block moved to another place is a deletion and an insertion.
- Each change has an `id` to key UI on, and its `before` and `after` ranges. A changed textblock also lists the text added and removed in `text`, from [prosemirror-changeset](https://github.com/ProseMirror/prosemirror-changeset)'s diff: a word partly replaced is shown replaced whole, while letters only added to or only removed from a word are shown alone.

## The review

`defineReview()` adds a plugin that keeps a base document and shows the current document against it, updating as you edit.

| Shown | As |
|---|---|
| Inserted or changed block | `data-review="inserted"` or `"changed"` on the block |
| Added words | `data-review-text="inserted"` |
| Deleted block | A widget, `data-review="deleted"`, drawn with the schema and not editable |
| Deleted words | A widget, `data-review-text="deleted"`, not editable |

Each block and deleted-block widget carries `data-review-id` with its change's id.

Commands:

| Command | Does |
|---|---|
| `showReview(before)`, `hideReview()` | Start and stop the review. |
| `rejectChange(id)`, `rejectAllChanges()` | Put the block back as it was in the base. One undoable step. |
| `acceptChange(id)`, `acceptAllChanges()` | Take the change into the base. The document doesn't change. |
| `selectChange(target)` | Makes a change current and moves the cursor to it: the change with that id, or the next (`1`) or previous (`-1`), wrapping around. |

`reviewOf(state)` returns the base, the changes and the current change, or null. Another peer's edit shows as a change against the base, and doesn't change which change is current.

## React

`useReview()` from `/react` returns the changes, the current one, and the commands above bound to the view: `next`, `previous`, `select`, `accept`, `reject`, `acceptAll` and `rejectAll`. Each change has an `anchor` for a popover or a margin note. It ships no markup or styles.

## Suggestions

Where a review compares two documents afterwards, suggestions are recorded as they are made. `defineSuggestions()` records them in the `"suggest"` mode (`defineMode`, or `Editor.Root`'s `mode`), on [prosemirror-suggest-changes](https://github.com/handlewithcarecollective/prosemirror-suggest-changes):

```tsx
import { union } from "@editor-components/core";
import { acceptSuggestion, defineSuggestions, rejectSuggestion, suggestionsOf } from "@editor-components/review";

const extension = union(defineBasicExtension(), defineSuggestions());

<Editor.Root extension={extension} mode="suggest">…</Editor.Root>
```

| Suggested | Stored as |
|---|---|
| Typed or pasted content | An `insertion` mark (`<ins data-id>`) |
| Deleted content | Kept, with a `deletion` mark (`<del data-id>`) |
| A changed mark or attribute (bold, a heading's level) | A `modification` mark |
| A whole block inserted or deleted (Enter, Backspace that joins) | The same marks on the block, which every node holding blocks allows (`facets.blockMarks`) |

The marks are in the document, so every peer sees the suggestions; typing next to your own suggestion extends it. Each change is rewritten in a dispatch filter (`facets.dispatchFilters`), which `Editor.Root` runs on every dispatch; a plain view calls `filterDispatch(state, tr)` in its `dispatchTransaction`. Another peer's edit, an undo and a redo are not rewritten.

| API | Does |
|---|---|
| `suggestionsOf(state)` | The suggestions, `{ id, kind, from, to }`, in document order. |
| `acceptSuggestion(id)`, `acceptAllSuggestions()` | Make it: an insertion stays, a deletion goes. |
| `rejectSuggestion(id)`, `rejectAllSuggestions()` | Drop it: an insertion goes, a deletion stays, a modification is undone. |
| `selectSuggestion(id)` | Select its content. |

Accepting and rejecting are edits, so they work in the `"edit"` mode, not in `"suggest"`. `defineSuggestions({ generateId })` sets how a new suggestion's id is made; by default it is random, so two people suggesting at once never share one. Style them with the `--editor-suggestion-*` tokens.

## License

MIT.
