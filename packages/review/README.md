# @editor-components/review

The changes between two documents, shown in place block by block, with accept and reject. For `@editor-components/core`.

## Installation

```bash
npm i @editor-components/review
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { Editor } from "@editor-components/react";
import { defineReview, showReview } from "@editor-components/review";
import { useReview } from "@editor-components/review/react";

const extension = union(defineBasicExtension(), defineReview());

// Compare the document with an earlier version: a node, its JSON, or HTML.
showReview(earlier)(view.state, view.dispatch);

function ReviewBar() {
  const { active, changes, current, next, previous, accept, reject, acceptAll, rejectAll } = useReview();
  if (!active) return null;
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
```

## Changes

`diffBlocks(before, after)` compares two documents' top-level blocks and returns a `ReviewChange` for each block that was `inserted`, `deleted` or `changed`, in document order. It runs anywhere, with no view.

- When every block has an `id` attribute (from `@editor-components/block-ids`, say), blocks are matched by id. Otherwise they are matched by content, and a removed and an added block in the same place count as one changed block when they are of one type and share a word, or one of them is empty.
- A block moved to another place is a deletion and an insertion.
- Each change has an `id` to key UI on, and its `before` and `after` ranges. A changed textblock also lists the words added and removed in `text`.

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
| `rejectChange(id)`, `rejectAll()` | Put the block back as it was in the base. One undoable step. |
| `acceptChange(id)`, `acceptAll()` | Take the change into the base. The document doesn't change. |
| `selectChange(id)` | Make it the current change and move the cursor to it. |

`reviewOf(state)` returns the base, the changes and the current change, or null.

## React

`useReview()` from `/react` returns the changes, the current one, `next` and `previous` (which wrap around), and the commands above bound to the view. Each change has an `anchor()` for a popover or a margin note. It ships no markup or styles.

## Planned

Suggested edits, where changes are recorded as they are typed rather than compared afterwards, on [prosemirror-suggest-changes](https://github.com/handlewithcarecollective/prosemirror-suggest-changes).

## License

MIT.
