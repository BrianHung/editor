# @editor-components/composer

A message box for an `@editor-components/react` editor: the key that sends, a pending send, an edit mode, and headless parts to lay it out. It is a rich-text input, not a document: it empties after sending.

## Installation

```bash
npm i @editor-components/composer @editor-components/react @editor-components/core
```

## Usage

`Composer.Root` is a provider, as react-prosemirror's `ProseMirror` is: it owns the editor, its state and the key that sends. `Composer.Content` is the editable text. Anything else, the app's own dropdowns, a model select, buttons, goes anywhere inside it and reads and drives the box through `useComposer()`, or `useEditorState`, `useCommand` and `useEditorView` from `@editor-components/react`. There is no model picker part: a model control is the app's, placed where it likes.

```tsx
import { openSlashMenu } from "@editor-components/composer";
import { Composer, useComposer } from "@editor-components/composer/react";
import { useCommand } from "@editor-components/react";

/** The app's own button: opens the `/` menu, as typing `/` would. */
function SlashButton() {
  const run = useCommand();
  return <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => run(openSlashMenu())}>/</button>;
}

/** The app's own model select, reading the box. */
function ModelSelect({ value, onChange }: { value: string; onChange: (model: string) => void }) {
  const { isPending } = useComposer();
  return (
    <select aria-label="Model" disabled={isPending} value={value} onChange={(e) => onChange(e.target.value)}>
      <option>Fast</option>
      <option>Thorough</option>
    </select>
  );
}

export function Prompt({ send, upload }: { send: (message: Message, model: string) => Promise<void>; upload: MediaUpload }) {
  const [model, setModel] = useState("Fast");
  return (
    <Composer.Root extension={messageSchema} placeholder="Ask anything" upload={upload} onSend={(message) => send(message, model)}>
      <Composer.Attachments />
      <Composer.Content />
      <Composer.Footer>
        <Composer.Start>
          <SlashButton />
        </Composer.Start>
        <Composer.End>
          <ModelSelect value={model} onChange={setModel} />
          <Composer.Send>Send</Composer.Send>
        </Composer.End>
      </Composer.Footer>
    </Composer.Root>
  );
}
```

| Part | Renders | Props and state |
|---|---|---|
| `Composer.Root` | `div` | `extension`, `onSend(message)` (a promise makes the send pending), `placeholder`, `defaultContent`, `editing` and `onCancel`, `onEditLast` (↑ in an empty box, with `editLastOnArrowUp()`), `attachments` and `upload` (the tray), `onFiles(files)` (files the app keeps itself), `menuAnchor`, `disabled`, `autoFocus`. Has `data-empty`, `data-multiline`, `data-focused`, `data-disabled`, `data-editing`, `data-pending`, `data-attachments` and `data-menu-anchor`, so a layout is CSS on its children. |
| `Composer.Content` | the editable | Named by the placeholder unless given `aria-label`. |
| `Composer.Header`, `.Footer`, `.Start`, `.End` | `div` | Boxes to lay out in; optional. |
| `Composer.Send` | `button` | Named Send, or Save while editing; disabled while empty, pending, uploading or disabled. Keeps focus in the text. |
| `Composer.Cancel` | `button` | Rendered only while editing; runs `onCancel`. |
| `Composer.Attachments` | `div role="list"` | The tray, drawn while it has files. Children: a function of each attachment; a `Composer.Attachment` by default. |
| `Composer.Attachment` | `div role="listitem"` | One file, named by it, with `data-status` (`uploading`, `failed`, `done`) and `data-image`. Inside: `AttachmentPreview`, `AttachmentName`, `AttachmentSize`, `AttachmentProgress` (a `<progress>`, from `useAttachmentProgress()`), `AttachmentError` (an alert), `AttachmentRetry` and `AttachmentRemove` (named "Remove" and the file). `useAttachment()` reads it. |

`useComposer()` gives `isEmpty`, `isMultiline`, `isPending`, `isEditing`, `isFocused`, `isDisabled`, `canSend`, `menuAnchor`, `attachments`, and `send()`, `cancel()`, `clear()`, `focus()`, `setContent(content)`, `addFiles(files)`, `removeAttachment(id)` and `retry(id)`. `ComposerLabels` names the buttons and the tray in another language.

### Keys

Every key runs a named command, bound at high priority: `sendMessage` (`send()`; while an IME composes, Enter is the IME's and never sends), `newLine` (what Enter is in a page: the next list item, a line in code, a new paragraph), `cancelEdit` (`cancel()`, while editing) and `editLastMessage` (`editLast()`, in an empty box). With no options, Enter and ⌘Enter send, Shift+Enter starts a line, and Escape cancels an edit.

Which key runs which command is a key behaviour: a plain extension that binds one command, to `union` into the box's `extension`. Pick one per command.

| Behaviour | Keys |
|---|---|
| `sendOnEnter()` | Enter sends, and ⌘Enter too. The default. |
| `sendOnModEnter()` | ⌘Enter sends; Enter is the text's. |
| `newLineOnShiftEnter()` | Shift+Enter starts a line. The default. |
| `newLineOnEnter()` | Enter starts a line, and Shift+Enter too. |
| `cancelOnEscape()` | Escape leaves an edit (`onCancel`). The default. |
| `editLastOnArrowUp()` | ↑ in an empty box edits your last message (`onEditLast`); with text, it moves the caret. |
| `continueListOnSend()` | In a list, the send and new-line keys start the next item, and on an empty one leave the list. |

The familiar boxes, from these parts:

| A box like | Its keys |
|---|---|
| ChatGPT, Claude, a Notion comment | none: the defaults |
| Slack | `continueListOnSend()`, `editLastOnArrowUp()` |
| A Linear comment | `sendOnModEnter()`, `newLineOnEnter()` |

Tab indents a list item or a line of code and otherwise moves focus. Which blocks a message takes is its schema's, not its keys': the registry's `defineMessage({ blocks: ["list", "code"] })` leaves quotes out, and a block left out loses its Markdown shortcut and its `/` item with it.

```tsx
import { newLine, newLineOnEnter, sendMessage, sendOnModEnter } from "@editor-components/composer";
import { defineKeymap, Priority, union, withPriority } from "@editor-components/core";
import { useKeymap } from "@editor-components/react";

// ⌘Enter sends, Enter starts a line.
union(sendOnModEnter(), newLineOnEnter(), defineMessage());
// Alt+Enter sends too: a bind above the behaviour's wins.
union(sendOnModEnter(), newLineOnEnter(), withPriority(sendMessage.bind(["Mod-Enter", "Alt-Enter"]), Priority.high), defineMessage());
// Shift+Enter does nothing special: take the command off its keys.
union(withPriority(newLine.bind([]), Priority.high), defineMessage());
// Tab always moves focus: a null key reaches no keymap below it.
union(withPriority(defineKeymap({ Tab: null }), Priority.highest), defineMessage());

// An app's model picker on ⌘M, while it is mounted.
function ModelSelect() {
  const [open, setOpen] = useState(false);
  useKeymap({ "Mod-m": () => (setOpen(true), true) });
  // …
}
```

Who gets a key is priority: a menu's keys are `highest`, so an open `@` menu's Enter picks rather than sends; the box's commands are `high`; `useKeymap` is `default` unless given `{ priority }`, so give it `Priority.highest` to take Enter from the box. Underneath, each is a plain ProseMirror keymap.

### Menus

Menus that complete `@`, `/` and `:` bind Enter and Escape at a higher priority, so an open menu takes Enter before the composer sends. `openSlashMenu()`, `openMentionMenu()` and `openEmojiMenu()` type the trigger and open its menu, for a button.

`menuAnchor` says what they open against: `"caret"` (the default), `"box"` (the whole box, at its edge, as Slack's and Claude's open above it), or an element or virtual anchor of the app's. A menu reads it from `useComposer().menuAnchor` and hands it to Base UI's positioner: `anchor={menuAnchor ?? useAutocomplete().anchor}`.

### Attachments

Files are the box's state, not its text: they never become nodes, and undo doesn't touch them. With `upload` (or `attachments`), files pasted or dropped go to the tray, ahead of a media block's file handlers, and `addFiles` adds a picker's. Each uploads as it goes in, through the same `MediaUpload` an app gives `defineMediaUpload`: report `onProgress`, stop when `signal` aborts (the file was removed), resolve with `{ src }`. Send waits until every file is in; `onSend`'s message has `attachments`, and a send that fails brings them back with the text. ← or ↑ at the start of the text goes into the tray; there the arrows, Home and End move, Backspace or Delete removes a file, and → past the last, or Escape, goes back.

Without React: `defineComposer({ attachments: { upload } })`, `addAttachments(files)`, `removeAttachment(id)`, `retryAttachment(id)` and `attachmentsOf(state)`. How far each upload has got is not in the editor's state, so a tick never redraws the editor: `uploadProgressOf(state)` is a store to subscribe to (`get(id)`, `subscribe(listener)`).

### On a phone

No part checks the viewport. Put the controls in `Start` and `End`, and move them with CSS: the box's `data-*` state and a container query on its width. A control that moves into a menu on a phone (a model into `+`, as ChatGPT does) is drawn in both places, each shown by a media query, because the menu is in a portal outside the box.

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/composer` | `defineComposer`, `sendMessage`, `newLine`, `cancelEdit`, `editLastMessage`, `sendOnEnter`, `sendOnModEnter`, `newLineOnShiftEnter`, `newLineOnEnter`, `cancelOnEscape`, `editLastOnArrowUp`, `continueListOnSend`, `composerOf`, `isEmpty`, `isPending`, `attachmentsOf`, `uploadProgressOf`, `send`, `cancel`, `editLast`, `addAttachments`, `removeAttachment`, `retryAttachment`, `openMenu`, `openSlashMenu`, `openMentionMenu`, `openEmojiMenu` |
| `@editor-components/composer/react` | `Composer.*`, `useComposer`, `useAttachment`, `useAttachmentProgress`, `ComposerLabels` |

## License

MIT.
