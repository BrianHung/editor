# @editor-components/composer

A message box for an `@editor-components/react` editor, with a send key, a pending send, an edit mode and parts to lay it out. It is a rich-text input, not a document, so it empties after sending.

## Installation

```bash
npm install @editor-components/composer @editor-components/core @editor-components/extensions @editor-components/react
```

`/react` needs `@editor-components/react`. `@editor-components/media` is optional and provides the `MediaUploader` type of `upload`. Menus (`/`, `@`, `:`) come from `@editor-components/autocomplete` and the packages that add sources to it.

## Usage

The composer is an extension and a set of parts.

- `composer()` goes in the editor's extension, beside the text's nodes and marks. It adds the send keys, a pending send, an edit mode, a placeholder and the attachment tray.
- `Composer.Root` goes inside an `Editor.Root`, or inside your own `<ProseMirror>` whose state you keep. It passes the box its handlers (`onSend`, `upload`, …) and lays it out.
- `Composer.Content` is the editable text.

Your own controls, such as a model select, go anywhere in the editor. They use `useComposer()`, or `useEditorState`, `useCommand` and `useEditorView` from `@editor-components/react`. There is no model picker part.

```tsx
import { autocompletion } from "@editor-components/autocomplete";
import { composer, type SentMessage } from "@editor-components/composer";
import { Composer, useComposer } from "@editor-components/composer/react";
import { union } from "@editor-components/core";
import { bold } from "@editor-components/extensions/bold";
import { code } from "@editor-components/extensions/code";
import { doc } from "@editor-components/extensions/doc";
import { hardBreak } from "@editor-components/extensions/hard-break";
import { italic } from "@editor-components/extensions/italic";
import { link } from "@editor-components/extensions/link";
import { paragraph } from "@editor-components/extensions/paragraph";
import type { MediaUploader } from "@editor-components/media";
import { Editor, useCommand } from "@editor-components/react";
import { useState } from "react";

/**
 * The box's editor: the composer's behavior, with a tray, and the message's nodes and marks. A
 * message is any schema you like; this one is lines of text with inline formatting and links.
 */
const message = union(composer({ attachments: true }), doc(), paragraph(), hardBreak(), bold(), italic(), code(), link(), autocompletion());

/** The app's own button: opens the `/` menu, as typing `/` would. */
function SlashButton() {
  const run = useCommand();
  return <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => run(autocompletion.openWith("/"))}>/</button>;
}

/** The app's own model select, reading the box. */
function ModelSelect({ value, onChange }: { value: string; onChange: (model: string) => void }) {
  const { sending } = useComposer();
  return (
    <select aria-label="Model" disabled={sending} value={value} onChange={(e) => onChange(e.target.value)}>
      <option>Fast</option>
      <option>Thorough</option>
    </select>
  );
}

export function Prompt({ send, upload }: { send: (message: SentMessage, model: string) => Promise<void>; upload: MediaUploader }) {
  const [model, setModel] = useState("Fast");
  return (
    <Editor.Root extension={message}>
      <Composer.Root placeholder="Ask anything" upload={upload} onSend={(message) => send(message, model)}>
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
    </Editor.Root>
  );
}
```

Every `Composer.Root` prop can change without a new editor. The editor's props set the rest:

- `schema` on `Editor.Root`, such as a CRDT binding's, if it has the message's nodes.
- `defaultContent`, the starting text.
- `mode`. A box in `"view"` is disabled.

### A view you own

The box also works inside react-prosemirror's `<ProseMirror>` when your app keeps the state, as it keeps an issue's other fields. Put `composer()` and `ownedView()` in that state, give the view `viewComponentsOf(state)`, and dispatch with `useEditorDispatch(setState)`, all from `@editor-components/react`.

```tsx fragment
<ProseMirror state={state} dispatchTransaction={useEditorDispatch(setState)} {...viewComponentsOf(state)}>
  <Composer.Root placeholder="Add a description" onSend={({ doc }) => save(doc.toJSON())}>
    <Composer.Content />
    <Composer.Send>Save</Composer.Send>
  </Composer.Root>
</ProseMirror>
```

| Part | Renders | Props and state |
|---|---|---|
| `Composer.Root` | `div` | Inside an editor with `composer()`. `onSend({ doc, attachments })`: the message's document, marks, mentions and code kept (show it with `Message.Root`'s `content`, store `doc.toJSON()`; `composer.messageText(doc)` is its text alone), and its files; a promise makes the send pending, `placeholder`, `editing` and `onCancel`, `onEditLast` (↑ in an empty box, with `composer.editLastOnArrowUp()`), `upload` (the tray's), `onFiles(files)` (files the app keeps itself), `onRefused(reason)` (a send one of the `composer.sendRule` held back), and `menuAnchor`; all live. Has `data-empty`, `data-multiline`, `data-focused`, `data-disabled` (the editor's mode can't edit), `data-editing`, `data-sending`, `data-refused` (one of the `composer.sendRule` holds the message back), `data-attachments` and `data-menu-anchor`, so a layout is CSS on its children. |
| `Composer.Content` | the editable | Named by the placeholder unless given `aria-label`. `Editor.Content`'s props, `unstyled` too, for text a style of yours draws whole, and `autoFocus`, as on an input: read once as the text mounts, `true` or `"end"` puts the caret after the text, as an edit goes on from what was sent, `"start"` before it; it tries again on each frame for half a second while the text can't take focus yet, as in a popover that is opening. It is the text's and not the box's because the text is what takes focus, and it may mount after the box (a reply field shown on demand) or inside a part of yours that wraps it. |
| `Composer.Header`, `.Footer`, `.Start`, `.End` | `div` | Boxes to lay out in; optional. |
| `Composer.Send` | `button` | Named Send, or Save while editing; disabled while empty, pending, uploading or disabled. Runs `composer.send`, as the send key does, so its handlers apply. Keeps focus in the text. |
| `Composer.Cancel` | `button` | Rendered only while editing; runs `onCancel`. |
| `Composer.Attachments` | `div role="list"` | The tray, drawn while it has files. Children: a function of each attachment; a `Composer.Attachment` by default. |
| `Composer.Attachment` | `div role="listitem"` | One file, named by it (pasted text by its first line), with `data-status` (`uploading`, `failed`, `done`), `data-image` and `data-pasted`. Inside: `AttachmentPreview`, `AttachmentName`, `AttachmentSize`, `AttachmentLines` (a text file's `400 lines`), `AttachmentProgress` (a `<progress>`), `AttachmentError` (an alert), `AttachmentRetry`, `AttachmentEdit` (pasted text back into the box) and `AttachmentRemove` (named "Remove" and the file). `useAttachment()` reads it. |

`useComposer()`, anywhere in the editor, returns:

- State: `empty`, `multiline`, `sending`, `editing`, `focused`, `disabled`, `sendable`, `refusal` (a `composer.sendRule` reason, or null), `menuAnchor`, `attachments` and `canAttach` (whether the box accepts files).
- Actions: `send()`, `cancel()`, `clear()`, `focus()`, `setContent(content)`, `addAttachments(files)`, `removeAttachment(id)` and `retryAttachment(id)`. `send()` runs `composer.send`, as the key and `Composer.Send` do, and returns whether the message was sent.

The buttons' and tray's names are phrases, translated with core's `phrases` facet.

### Keys

Each key runs a named command, bound at high precedence:

- `composer.send` sends. While an IME is composing, Enter belongs to the IME and never sends.
- `composer.newLine` does what Enter does in a page.
- `composer.cancelEdit` calls `onCancel` while editing.
- `composer.stopReply` calls `onStop` on Escape while a reply streams.
- `composer.editLast` calls `onEditLast` in an empty box.
- `composer.focusAttachments` moves into the tray on ↑, or the backward arrow (← or, in right-to-left text, →), at the start of the text. It sends the `composer.attachmentsFocusRequested` event; a tray of your own listens with `useEffectListener`.

By default, Enter and ⌘Enter send, Shift+Enter starts a line, and Escape cancels an edit or stops a reply.

The Send button also runs `composer.send`. Key-only behavior is a key handler (`composer.send.keyHandler`), which the button never runs.

A send rule decides whether a message may be sent. Add one with `composer.sendRule.of(rule)`; `rule(state)` returns a reason it can't, or null. `composer.isSendable` and the Send button ask rules often, so a rule must only answer, never act. Show the reason in `onRefused(reason)`, which runs once per refused send.

While a rule refuses, `composer.isSendable` is false, `useComposer().refusal` holds the reason, and `Composer.Root` and `Composer.Send` have `data-refused`. Send stays enabled, so pressing it shows why.

```tsx fragment
// Over 4,000 characters, nothing sends: say so when someone tries.
const extension = union(composer(), composer.sendRule.of((state) => (state.doc.textContent.length > 4000 ? "Too long" : null)), message());
<Composer.Root onSend={send} onRefused={(reason) => toast(reason)}>…</Composer.Root>;
```

A key behavior is an extension that binds one command to its keys. Add it beside `composer()`, one per command.

| Behavior | Keys |
|---|---|
| `composer.sendOnEnter()` | Enter sends, and ⌘Enter too. The default. |
| `composer.sendOnModEnter()` | ⌘Enter sends; Enter is the text's. |
| `composer.newLineOnShiftEnter()` | Shift+Enter starts a line. The default. |
| `composer.newLineOnEnter()` | Enter starts a line, and Shift+Enter too. |
| `composer.cancelOnEscape()` | Escape leaves an edit (`onCancel`). The default. |
| `composer.editLastOnArrowUp()` | ↑ in an empty box edits your last message (`onEditLast`); with text, it moves the caret. |
| `composer.recallOnArrows()` | ↑ in an empty box brings back the last message sent from it, and again the one before; ↓ goes forward, to an empty box. A message recalled and changed is a draft. |
| `composer.continueListOnSend()` | In a list, the send and new-line keys start the next item, and on an empty one leave the list. The Send button still sends: it is a key handler. |

Common message boxes use these keys:

| A box like | Its keys |
|---|---|
| Claude, a Notion comment | none: the defaults; Claude's swallows ⌘B and ⌘I, so neither a command nor the browser bolds: `Prec.high(keymap.of({ "Mod-b": () => true, "Mod-i": () => true }))` |
| ChatGPT | `composer.recallOnArrows()`, and ⌘E swallowed (`"Mod-e": () => true`) |
| Slack | `composer.continueListOnSend()`, `composer.editLastOnArrowUp()` |
| A Linear comment | `composer.sendOnModEnter()`, `composer.newLineOnEnter()` |

Tab indents a list item or a line of code, and otherwise moves focus. The schema, not the keys, sets which blocks a message accepts. The registry's `message({ blocks: ["list", "code"] })` leaves out quotes, and `"heading"` adds headings. A block left out loses its Markdown shortcut and `/` item.

```tsx
import { composer } from "@editor-components/composer";
import { keymap, Prec, union } from "@editor-components/core";
import { useKeymap } from "@editor-components/react";
import { useState } from "react";

// ⌘Enter sends, Enter starts a line.
union(composer(), composer.sendOnModEnter(), composer.newLineOnEnter(), message());
// Alt+Enter sends too: keys above the behavior's win.
union(composer(), composer.sendOnModEnter(), composer.newLineOnEnter(), Prec.high(composer.send.keys(["Mod-Enter", "Alt-Enter"])), message());
// Shift+Enter does nothing special: take the command off its keys.
union(composer(), Prec.high(composer.newLine.keys([])), message());
// Tab always moves focus: a null key reaches no keymap below it.
union(composer(), Prec.highest(keymap.of({ Tab: null })), message());

// An app's model picker on ⌘M, while it is mounted.
function ModelSelect() {
  const [open, setOpen] = useState(false);
  useKeymap({ "Mod-m": () => (setOpen(true), true) });
  // …
}
```

Precedence decides which keymap gets a key. A menu's keys are `Prec.highest`, so Enter in an open `@` menu picks rather than sends. The box's commands are `Prec.high`. `useKeymap` is `Prec.default`; pass `{ prec: Prec.highest }` to take Enter from the box. Each is a plain ProseMirror keymap.

### Menus

The box has no menus of its own. The editor's completion sources set which menus exist and their triggers (`/`, `@`, `:`, `#` or `+`), through `completionSource` or `autocompletion({ sources })` from `@editor-components/autocomplete`. A button opens a menu with `autocompletion.openWith("/")`.

`menuAnchor` sets what menus open against: `"caret"` (the default), `"box"` (the box's edge, so menus open above it), or your own element or virtual anchor. A menu of your own reads it from `useComposer()` and passes it to its positioner. Pass `anchor={menuAnchor ?? anchor}`, with `anchor` from `useAutocomplete()`. Or wrap the menu in `<MenuPlacement anchor={menuAnchor}>`, as `MessageComposer` does.

### Attachments

Attachments are the box's state, not its text. They never become nodes, and undo doesn't affect them.

With `composer({ attachments: true })`, pasted or dropped files go to the tray, ahead of a media block's file handlers. `addAttachments` adds files from a picker. Each file uploads when added, through a `MediaUploader` like `mediaUpload`'s: report `onProgress`, stop when `signal` aborts (the file was removed), and resolve with `{ src }`. Send waits for every upload. `onSend`'s message has `attachments`, and a failed send restores them with the text.

`composer.pasteAsAttachment({ minLength })` sends a paste of 5,000 characters or more to the tray as `Pasted text.txt`. `composer.convertAttachmentToText(id)` puts the text back in the box. You draw the chip with `data-pasted`, `AttachmentLines` and `AttachmentEdit`. A text file's content is its `AttachmentFile`'s `text`.

In the tray, the arrow keys, Home and End move between files, and Backspace or Delete removes one. → past the last file, or Escape, returns to the text.

The placeholder is the text's `aria-placeholder`. By default it is also `data-placeholder` on the empty block, which the registry's styles draw. `composer({ markEmptyBlock: false })` turns that off.

Without React, use `composer({ attachments: true })` and `composer.connect(view, { onSend, onRefused, upload })` for the handlers; `Composer.Root` calls it from its props. Then `composer.addAttachments(files)`, `composer.convertAttachmentToText(id)`, `composer.removeAttachment(id)`, `composer.retryAttachment(id)` and `composer.attachmentsOf(state)`. Upload progress is kept outside the editor's state, so it never redraws the editor. `composer.uploadProgressOf(view)` returns a store to subscribe to (`get(id)`, `subscribe(listener)`), or null without a composer.

The `composer.settings` facet holds how the box displays. `composer({ editing, placeholder, streaming })` sets the starting values. To change them while the editor runs, hold `composer.settings.of({ … })` in a compartment and reconfigure it: `view.dispatch(StateEffect.add(view.state.tr, settings.reconfigure(composer.settings.of({ streaming: true }))))`. `Composer.Root`'s `editing`, `placeholder` and `streaming` props override both, and work inside your own `<ProseMirror>` too. `composerOf(state)` reads the current values, every one filled in (`ResolvedComposerSettings`).

### On a phone

No part checks the viewport. Put controls in `Start` and `End`, and move them with CSS: the box's `data-*` state and a container query on its width. A control that moves into a menu on a phone renders in both places, each shown by a media query, because the menu is in a portal outside the box.

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/composer` | `composer`, `composer.pasteAsAttachment`, `composer.connect`, `composer.settings`, `composer.sendRule`, `composer.refusalOf`, `SendRule`, `composer.send`, `composer.newLine`, `composer.cancelEdit`, `composer.editLast`, `composer.focusAttachments`, `composer.attachmentsFocusRequested`, `composer.sendOnEnter`, `composer.sendOnModEnter`, `composer.newLineOnShiftEnter`, `composer.newLineOnEnter`, `composer.cancelOnEscape`, `composer.editLastOnArrowUp`, `composer.recallPrevious`, `composer.recallNext`, `composer.recallOnArrows`, `composer.continueListOnSend`, `composerOf`, `composer.isEmpty`, `composer.messageText`, `composer.isSending`, `composer.isSendable`, `composer.attachmentsOf`, `composer.attachmentFilesOf`, `composer.uploadProgressOf`, `composer.stopReply`, `composer.addAttachments`, `composer.convertAttachmentToText`, `composer.removeAttachment`, `composer.retryAttachment`, `SentMessage`, `SentAttachment`, `UploadProgress`, `PasteAsAttachmentOptions`, `Attachment`, `AttachmentFile`, `AttachmentFiles`, `ComposerSettings`, `ResolvedComposerSettings`, `ComposerHandlers`, `ComposerOptions`, `ComposerState` |
| `@editor-components/composer/react` | `Composer.*`, `useComposer`, `useAttachment`, `UseAttachment`, `UseComposer` |

## License

MIT.
