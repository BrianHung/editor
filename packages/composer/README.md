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
| `Composer.Root` | `div` | `extension`, `onSend(message)` (a promise makes the send pending), `sendKey` (`"enter"`, the default, or `"mod-enter"`; the other key breaks the line), `placeholder`, `defaultContent`, `editing` and `onCancel`, `onEditLast` (↑ in an empty box, with Slack's preset), `attachments` and `upload` (the tray), `onFiles(files)` (files the app keeps itself), `menuAnchor`, `disabled`, `autoFocus`. Has `data-empty`, `data-multiline`, `data-focused`, `data-disabled`, `data-editing`, `data-pending`, `data-attachments` and `data-menu-anchor`, so a layout is CSS on its children. |
| `Composer.Content` | the editable | Named by the placeholder unless given `aria-label`. |
| `Composer.Header`, `.Footer`, `.Start`, `.End` | `div` | Boxes to lay out in; optional. |
| `Composer.Send` | `button` | Named Send, or Save while editing; disabled while empty, pending, uploading or disabled. Keeps focus in the text. |
| `Composer.Cancel` | `button` | Rendered only while editing; runs `onCancel`. |
| `Composer.Attachments` | `div role="list"` | The tray, drawn while it has files. Children: a function of each attachment; a `Composer.Attachment` by default. |
| `Composer.Attachment` | `div role="listitem"` | One file, named by it, with `data-status` (`uploading`, `failed`, `done`) and `data-image`. Inside: `AttachmentPreview`, `AttachmentName`, `AttachmentSize`, `AttachmentProgress` (a `<progress>`, from `useAttachmentProgress()`), `AttachmentError` (an alert), `AttachmentRetry` and `AttachmentRemove` (named "Remove" and the file). `useAttachment()` reads it. |

`useComposer()` gives `isEmpty`, `isMultiline`, `isPending`, `isEditing`, `isFocused`, `isDisabled`, `canSend`, `menuAnchor`, `attachments`, and `send()`, `cancel()`, `clear()`, `focus()`, `setContent(content)`, `addFiles(files)`, `removeAttachment(id)` and `retry(id)`. `ComposerLabels` names the buttons and the tray in another language.

### Keys and presets

The box's keys are named commands, bound at high priority: `sendMessage` (Enter and ⌘Enter; while an IME composes, Enter is the IME's), `newLine` (Shift+Enter, then the text's own Enter: the next list item, a line in code), `cancelEdit` (Escape, while editing) and `editLastMessage` (↑ in an empty box; bound only by a preset that adds `editLastMessage.keymap`). A preset is a plain array of extensions that binds them as a host does:

| Preset | Send | New line | In a list | ↑ in an empty box | Escape |
|---|---|---|---|---|---|
| `composerPresets.chat` (ChatGPT, Claude) | Enter, ⌘Enter | Shift+Enter | Shift+Enter adds an item | Caret | Closes a menu, else cancels an edit |
| `composerPresets.slack` | Enter, ⌘Enter | Shift+Enter | Enter or Shift+Enter adds an item; on an empty one leaves the list | Edits your last message | Closes a menu, else cancels an edit |
| `composerPresets.linearComment` | ⌘Enter | Enter, Shift+Enter | Enter adds an item | Caret | Closes a menu, else cancels an edit |
| `composerPresets.notionComment` | Enter, ⌘Enter | Shift+Enter | Shift+Enter adds an item | Caret | Closes a menu, else cancels an edit |

Tab indents a list item or a line of code and otherwise moves focus, in each. The registry's `messagePresets` adds the blocks each host takes (`defineMessage({ blocks })`): a block left out of the schema loses its Markdown shortcut and its `/` item with it.

```tsx
import { composerPresets, newLine, sendMessage } from "@editor-components/composer";
import { defineKeymap, Priority, union, withPriority } from "@editor-components/core";
import { useKeymap } from "@editor-components/react";

// Linear's keys, with Alt+Enter sending too: rebind the command above the preset.
union(...composerPresets.linearComment, withPriority(sendMessage.bind(["Mod-Enter", "Alt-Enter"]), Priority.high), defineMessage());
// Shift+Enter does nothing special: take the command off its keys.
union(...composerPresets.chat, withPriority(newLine.bind([]), Priority.high), defineMessage());
// Tab always moves focus: a null key reaches no keymap below it.
union(...composerPresets.chat, withPriority(defineKeymap({ Tab: null }), Priority.highest), defineMessage());

// An app's model picker on ⌘M, while it is mounted.
function ModelSelect() {
  const [open, setOpen] = useState(false);
  useKeymap({ "Mod-m": () => (setOpen(true), true) });
  // …
}
```

Who gets a key is priority: a menu's keys are `highest`, so an open `@` menu's Enter picks rather than sends; the box's commands are `high`; `useKeymap` is `default` unless given `{ priority }`, so give it `Priority.highest` to take Enter from the box.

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
| `@editor-components/composer` | `defineComposer`, `composerPresets`, `sendMessage`, `newLine`, `cancelEdit`, `editLastMessage`, `composerOf`, `isEmpty`, `isPending`, `attachmentsOf`, `uploadProgressOf`, `send`, `cancel`, `editLast`, `addAttachments`, `removeAttachment`, `retryAttachment`, `openMenu`, `openSlashMenu`, `openMentionMenu`, `openEmojiMenu` |
| `@editor-components/composer/react` | `Composer.*`, `useComposer`, `useAttachment`, `useAttachmentProgress`, `ComposerLabels` |

## License

MIT.
