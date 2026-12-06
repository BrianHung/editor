# @editor-components/comments

Comment anchors for `@editor-components/core`: ranges of text that follow every edit, with the threads and their storage left to your app.

## Installation

```bash
npm i @editor-components/comments
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { addComment, defineComments, setComments } from "@editor-components/comments";
import { useComments } from "@editor-components/comments/react";
import { Popover } from "@base-ui/react/popover";
import { Editor, useCommand } from "@editor-components/react";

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

Load the anchors you stored with `setComments(anchors)` once the editor is ready.

## Anchors

A comment's anchor is `{ id, from, to }`, held in plugin state and mapped through every transaction. Text typed at either edge stays outside it. When its text is deleted, the anchor collapses to where the text was and is reported with `orphaned: true`; it isn't removed, so the app decides what happens to the thread.

Adding, moving and removing anchors isn't part of the undo history. Undoing the deletion that orphaned an anchor puts it back on its text, and redoing it orphans it again.

| Command | Does |
|---|---|
| `addComment(id, from?, to?)` | Anchors a comment to a range, the selection by default. Fails on an empty range; an id already in use moves. |
| `removeComment(id)` | Removes an anchor. |
| `setComments(anchors)` | Replaces every anchor with the ones the app stored. |
| `setActiveComment(id \| null)` | Makes a comment active, or none. |

| Helper | Returns |
|---|---|
| `commentsOf(state)` | Every comment, as `{ id, from, to, orphaned }`, in the order they were added. |
| `commentsAt(state, pos)` | The comments whose text covers `pos`. |
| `activeComment(state)` | The active comment's id, or null. |

`onChange(comments)` is called after an edit, `addComment` or `removeComment` changes the anchors, so the app can store them. It isn't called for `setComments`.

## Styling

Commented text is wrapped in an inline decoration with `data-comment` and the ids of every comment on it in `data-comment-ids`; where comments overlap, the text splits into pieces that each list all of theirs. The active comment's pieces have `data-active`. Clicking commented text makes its comment active (the shortest, where several cover it), and clicking other text clears it.

```css
:root {
  --comment-highlight: color-mix(in oklab, #f5c400 25%, transparent);
  --comment-highlight-active: color-mix(in oklab, #f5c400 55%, transparent);
}

[data-comment] {
  background: var(--comment-highlight);
  border-bottom: 2px solid var(--comment-highlight-active);
}

[data-comment][data-active] {
  background: var(--comment-highlight-active);
}
```

## React

`useComments()` from `@editor-components/comments/react` returns:

- `comments`: each comment with `anchor`, a `VirtualAnchor` measured from its text each time it is asked. Pass it to a popover's `anchor`, or read `anchor?.getBoundingClientRect().top` to place a thread in a margin.
- `active`: the active comment's id, or null.
- `setActive(id | null)` and `remove(id)`.

It re-renders only when an anchor moves or the active comment changes. The threads, their messages and where they appear are the app's.

## License

MIT.
