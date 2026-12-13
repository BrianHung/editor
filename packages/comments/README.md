# @editor-components/comments

Comment anchors for `@editor-components/core`: ranges of text that follow every edit. The threads, and where they're stored, belong to your app.

## Installation

```bash
npm i -E @editor-components/comments@alpha
```

## Usage

```tsx
import { addComment, defineComments, setComments } from "@editor-components/comments";
import { useComments } from "@editor-components/comments/react";
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { Editor, useCommand } from "@editor-components/react";
import { Popover } from "@base-ui/react/popover";

const extension = union(defineBasicExtension(), defineComments({ onChange: (anchors) => save(anchors) }));

function ActiveThread() {
  const { comments, active, setActive } = useComments();
  const comment = comments.find((c) => c.id === active);
  return (
    <Popover.Root open={!!comment} onOpenChange={(open) => !open && setActive(null)}>
      <Popover.Portal>
        <Popover.Positioner anchor={comment?.anchor} side="bottom" align="start" sideOffset={8}>
          <Popover.Popup initialFocus={false}>{comment && <Thread id={comment.id} />}</Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function CommentButton() {
  const run = useCommand();
  return <button onClick={() => run(addComment(crypto.randomUUID()))}>Comment</button>;
}

export function Page() {
  return (
    <Editor.Root extension={extension}>
      <CommentButton />
      <Editor.Content />
      <ActiveThread />
    </Editor.Root>
  );
}
```

Load the anchors your app has with `setComments(anchors)` once the editor is ready, and again whenever they change in storage.

## Anchors

An anchor is `{ id, from, to }`, held in plugin state and mapped through every transaction, including another peer's. Text typed at either edge stays outside it. When its text is deleted, the anchor collapses to where the text was and is reported with `orphaned: true`; so does one on a table row or column that is moved (`moveTableLine`), or a block moved, as each is deleted and inserted again. It isn't removed, so your app decides what happens to the thread. Undoing the deletion puts the anchor back on its text, and so does undoing one that cut only an end of it, such as a selection from inside the comment to past it, or backspacing from inside its end: each end keeps the content deleted from under it, and an undo or redo that puts the same content back at the same place, compared by position, puts the end back where it was in it. That holds for content across paragraphs, after Enter at the cut, and for an undo step that puts back several deletions with typing between them, as prosemirror-history merges them. A long run of edits undone together, with Enter and joins among them, can still leave an end where the content came back rather than where it was in it. Another peer's undo reaches this peer as an ordinary edit, so the anchor here stays cut; the undoing peer reports it whole (`onChange`), for your app to load.

Adding, moving and removing anchors isn't part of the undo history.

| Command | Does |
|---|---|
| `addComment(id, range?)` | Anchors a comment to `{ from, to }`, the selection by default. Fails on an empty range. An id already in use moves. |
| `removeComment(id)` | Removes an anchor. |
| `setComments(anchors)` | Replaces every anchor with your app's. Anchors equal to the ones held change nothing. |
| `setActiveComment(id \| null)` | Makes a comment active, or none. |

| Helper | Returns |
|---|---|
| `commentsOf(state)` | `{ comments, active }`: every comment as `{ id, from, to, orphaned }`, in the order added, and the active comment's id or null. |
| `commentsAt(state, pos)` | The comments whose text covers `pos`. |

## Storing comments

`onChange(comments)` reports only what this peer changed: its own edits that move or orphan an anchor, `addComment` and `removeComment`. Another peer's edit moves the anchors here too, but it isn't reported, and `setComments` never is. So, with several peers, each change is written once, by the peer that made it.

How to store anchors depends on your storage:

- **Positions in a document you save whole**, such as JSON on a server with one writer at a time: store what `onChange` reports, and load it with `setComments`.
- **A CRDT** (Yjs, Automerge, Loro): store each anchor as the CRDT's own cursors (a Yjs relative position, an Automerge cursor), which follow concurrent edits by themselves. Create the thread and its cursors when someone comments, then resolve the cursors to positions and call `setComments` after every change to the document or the threads. Leave `onChange` out: nothing needs writing back. This also suits a binding that replaces the whole document on a remote change, which no position can be mapped through.

Positions stored in a CRDT from several writers can't merge: two peers editing at once would each write their own. Use cursors there.

## Styling

Commented text is wrapped in an inline decoration with `data-comment`, and the ids of every comment on it in `data-comment-ids`. Where comments overlap, the text splits into pieces that each list all of theirs. The active comment's pieces have `data-active`. Clicking commented text makes its comment active (the shortest, where several cover it), and clicking other text clears it.

```css
[data-comment] {
  background: color-mix(in oklab, #f5c400 25%, transparent);
}

[data-comment][data-active] {
  background: color-mix(in oklab, #f5c400 55%, transparent);
}
```

## React

`useComments()` from `@editor-components/comments/react` returns:

- `comments`: each comment with `anchor`, a `VirtualAnchor` measured from its text each time it's asked. Pass it to a popover's `anchor`, or read `anchor?.getBoundingClientRect().top` to place a thread in a margin.
- `active`: the active comment's id, or null.
- `setActive(id | null)` and `remove(id)`.

It re-renders only when an anchor moves or the active comment changes.

## License

MIT.
