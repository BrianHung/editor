# @editor-components/comments

Comment anchors for `@editor-components/core`: ranges of text that follow every edit. Your app owns the threads and their storage.

## Installation

```bash
npm install @editor-components/comments
```

## Usage

```tsx
import { comments, commentsOf } from "@editor-components/comments";
import { basicSetup } from "@editor-components/basic";
import { Editor, rangeAnchor, useCommand, useEditorState, useEditorView } from "@editor-components/react";
import { Popover } from "@base-ui/react/popover";

const extension = [basicSetup(), comments({ onChange: (anchors) => save(anchors) })];

function ActiveThread() {
  const view = useEditorView();
  const run = useCommand();
  const { comments: list, active } = useEditorState(commentsOf);
  const comment = list.find((c) => c.id === active);
  return (
    <Popover.Root open={!!comment} onOpenChange={(open) => !open && run(comments.setActive(null))}>
      <Popover.Portal>
        <Popover.Positioner anchor={view && comment ? rangeAnchor(view, comment) : undefined} side="bottom" align="start" sideOffset={8}>
          <Popover.Popup initialFocus={false}>{comment && <Thread id={comment.id} />}</Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function CommentButton() {
  const run = useCommand();
  return <button onClick={() => run(comments.add(crypto.randomUUID()))}>Comment</button>;
}

export function Page() {
  return (
    <Editor.Root extensions={extension}>
      <CommentButton />
      <Editor.Content />
      <ActiveThread />
    </Editor.Root>
  );
}
```

Load your app's anchors with `comments.set(anchors)` when the editor is ready, and again when they change in storage.

## Anchors

An anchor is `{ id, from, to }`. It is mapped through every transaction, including other peers'. Text typed at either edge stays outside it.

When its text is deleted, the anchor collapses to where the text was and is reported with `orphaned: true`. Moving a block, or a table row or column (`table.moveLineAt`), orphans its anchors the same way. An orphaned anchor isn't removed, so your app decides what happens to the thread.

Undo restores an anchor exactly, for this peer's last 100 edits. Another peer's undo arrives as an ordinary edit, so the anchor here stays cut; the undoing peer reports it whole through `onChange`.

Adding, moving and removing anchors isn't part of the undo history.

| Command | Does |
|---|---|
| `comments.add(id, range?)` | Anchors a comment to `{ from, to }`, the selection by default. Fails on an empty range. An id already in use moves. |
| `comments.remove(id)` | Removes an anchor. |
| `comments.set(anchors)` | Replaces every anchor with your app's. Anchors equal to the ones held change nothing. |
| `comments.setActive(id \| null)` | Makes a comment active, or none. |
| `comments.openThread` | Alt-Enter in a comment's text: makes it active and sends `comments.threadOpened` with its id, for its thread to take focus. Rebind with `comments.openThread.keys([…])`. |

| Helper | Returns |
|---|---|
| `commentsOf(state)` | `{ comments, active }`: every comment as `{ id, from, to, orphaned }`, in the order added, and the active comment's id or null. A reader with its own equality. |
| `comments.at(state, pos)` | The comments whose text covers `pos`. |

## Storing comments

`onChange(comments)` reports only this peer's changes: its edits that move or orphan an anchor, `comments.add` and `comments.remove`. Other peers' edits and `comments.set` aren't reported. So each change is written once, by the peer that made it.

Store anchors to suit your storage:

- **Positions in a document you save whole**, such as JSON on a server with one writer at a time: store what `onChange` reports, and load it with `comments.set`.
- **A CRDT** (Yjs, Automerge, Loro): store each anchor as the CRDT's own cursors, such as a Yjs relative position, which follow concurrent edits. Create the cursors when someone comments. After each change to the document or the threads, resolve them to positions and call `comments.set`. Leave out `onChange`. This also suits a binding that replaces the whole document on a remote change.

Positions stored in a CRDT by several writers can't merge, so use cursors there.

## Styling

Commented text is wrapped in a decoration with `data-comment`, and its comments' ids in `data-comment-ids`. Overlapping comments split the text into pieces that list every id. The active comment's pieces have `data-active`. Clicking commented text, or moving the cursor into it by the keyboard, activates its shortest comment; clicking or moving elsewhere clears it.

```css
[data-comment] {
  background: color-mix(in oklab, #f5c400 25%, transparent);
}

[data-comment][data-active] {
  background: color-mix(in oklab, #f5c400 55%, transparent);
}
```

## React

`useEditorState(commentsOf)` re-renders only when an anchor moves or the active comment changes. `rangeAnchor(view, comment)` from `@editor-components/react` measures a comment's text on each read: pass it to a popover's `anchor`, or read its `getBoundingClientRect().top` to place a thread in a margin.

The keyboard reaches a thread without the margin, which a narrow screen hides: moving the cursor into a comment makes it active, so a thread drawn for the active comment shows under its text, and Alt-Enter sends `comments.threadOpened`, which the thread hears with `useEffectListener(comments.threadOpened, (id) => …)` to move focus into its reply box. Its Escape gives focus back with `view.focus()`.

## License

MIT.
