# @editor-components/composer

A message box for an `@editor-components/react` editor: the key that sends, a pending send, an edit mode, and headless parts to lay it out. It is a rich-text input, not a document: it empties after sending.

## Installation

```bash
npm install @editor-components/composer @editor-components/core @editor-components/extensions @editor-components/react
```

`@editor-components/react` is for the parts in `/react`; `@editor-components/media` is optional, for the `MediaUpload` type an `upload` has. Menus (`/`, `@`, `:`) come from `@editor-components/autocomplete` and the packages that add sources to it, when you want them.

## Usage

The composer is a behavior and parts, in any editor. `composer()` goes in the editor's extension, beside the text's nodes and marks: it brings the keys that send, a pending send, an edit mode, a placeholder and the tray. `Composer.Root` is a part inside an `Editor.Root`, or inside an `Editor.Provider` for a view you own: it gives the box what it calls (`onSend`, `upload`, …) and lays it out. `Composer.Content` is the editable text. Anything else, the app's own dropdowns, a model select, buttons, goes anywhere in the editor and reads and drives the box through `useComposer()`, or `useEditorState`, `useCommand` and `useEditorView` from `@editor-components/react`. There is no model picker part: a model control is the app's, placed where it likes.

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
import type { MediaUpload } from "@editor-components/media";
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
  const { isPending } = useComposer();
  return (
    <select aria-label="Model" disabled={isPending} value={value} onChange={(e) => onChange(e.target.value)}>
      <option>Fast</option>
      <option>Thorough</option>
    </select>
  );
}

export function Prompt({ send, upload }: { send: (message: SentMessage, model: string) => Promise<void>; upload: MediaUpload }) {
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

Every `Composer.Root` prop is live: a new `onSend`, `placeholder` or `editing` reaches the box without a new editor. What the editor holds is the editor's: its schema (`Editor.Root`'s `schema`, so a box can take a draft shared over a CRDT binding in the binding's own schema, as long as it has the message's nodes), what it starts with (`defaultContent`), and whether it can edit (`mode`: a box in `"view"` is disabled).

### A view you own

Under `Editor.Provider`, the box serves a view the app made and keeps, such as an issue's description that is also a page: put `composer()` in that view's state, and the parts and `useComposer()` work as under `Editor.Root`. The view's own editable is yours to mount, so leave out `Composer.Content`, and focus your view yourself.

```tsx fragment
<Editor.Provider view={view} state={state}>
  <Composer.Root placeholder="Add a description" onSend={save}>
    <div ref={mount} />
    <Composer.Send>Save</Composer.Send>
  </Composer.Root>
</Editor.Provider>
```

| Part | Renders | Props and state |
|---|---|---|
| `Composer.Root` | `div` | Inside an editor with `composer()`. `onSend(message)` (a promise makes the send pending), `placeholder`, `editing` and `onCancel`, `onEditLast` (↑ in an empty box, with `composer.editLastOnArrowUp()`), `upload` (the tray's), `onFiles(files)` (files the app keeps itself), `onRefused(reason)` (a send one of the `composer.sendRule` held back), and `menuAnchor`; all live. Has `data-empty`, `data-multiline`, `data-focused`, `data-disabled` (the editor's mode can't edit), `data-editing`, `data-pending`, `data-refused` (one of the `composer.sendRule` holds the message back), `data-attachments` and `data-menu-anchor`, so a layout is CSS on its children. |
| `Composer.Content` | the editable | Named by the placeholder unless given `aria-label`. `Editor.Content`'s props, `unstyled` too, for text a style of yours draws whole, and `autoFocus`, as on an input: read once as the text mounts, `true` or `"end"` puts the caret after the text, as an edit goes on from what was sent, `"start"` before it; it tries again on each frame for half a second while the text can't take focus yet, as in a popover that is opening. It is the text's and not the box's because the text is what takes focus, and it may mount after the box (a reply field shown on demand) or inside a part of yours that wraps it. |
| `Composer.Header`, `.Footer`, `.Start`, `.End` | `div` | Boxes to lay out in; optional. |
| `Composer.Send` | `button` | Named Send, or Save while editing; disabled while empty, pending, uploading or disabled. Runs `composer.send`, as the send key does, so its handlers apply. Keeps focus in the text. |
| `Composer.Cancel` | `button` | Rendered only while editing; runs `onCancel`. |
| `Composer.Attachments` | `div role="list"` | The tray, drawn while it has files. Children: a function of each attachment; a `Composer.Attachment` by default. |
| `Composer.Attachment` | `div role="listitem"` | One file, named by it (pasted text by its first line), with `data-status` (`uploading`, `failed`, `done`), `data-image` and `data-pasted`. Inside: `AttachmentPreview`, `AttachmentName`, `AttachmentSize`, `AttachmentLines` (a text file's `400 lines`), `AttachmentProgress` (a `<progress>`), `AttachmentError` (an alert), `AttachmentRetry`, `AttachmentEdit` (pasted text back into the box) and `AttachmentRemove` (named "Remove" and the file). `useAttachment()` reads it. |

`useComposer()`, anywhere in the editor, gives `isEmpty`, `isMultiline`, `isPending`, `isEditing`, `isFocused`, `isDisabled`, `composer.canSend`, `refusal` (the reason one of the `composer.sendRule` gives, or null), `menuAnchor`, `attachments`, `canAttach` (whether the box takes files), and `send()` (`composer.send`, as the key and `Composer.Send` run it; it returns whether the message went), `cancel()`, `clear()`, `focus()`, `setContent(content)`, `addFiles(files)`, `composer.removeAttachment(id)` and `retry(id)`. The buttons' and the tray's names are phrases, translated with core's `phrases` facet.

### Keys

Every key runs a named command, bound at high precedence: `composer.send` (`send()`; while an IME composes, Enter is the IME's and never sends), `composer.newLine` (what Enter is in a page: the next list item, a line in code, a new paragraph), `composer.cancelEdit` (`onCancel`, while editing), `composer.stopReply` (Escape, `onStop`, while a reply streams), `composer.editLast` (`onEditLast`, in an empty box) and `composer.focusAttachments` (↑, or the arrow pointing back, ← or in right-to-left text →, from the start of the text, into the tray, by the event `composer.trayFocusRequested`, which `Composer.Attachments` hears; a tray of your own listens with `useEffectListener`). With no options, Enter and ⌘Enter send, Shift+Enter starts a line, and Escape cancels an edit or stops a reply.

The Send button runs `composer.send` too, so every send goes through one command. What a key means besides sending is a key handler (`composer.send.keyHandlers`), which the button never runs.

A rule about whether a message may go is one of the `composer.sendRule` facet's, added with `composer.sendRule.of(rule)`: `rule(state)` gives the reason it can't, or null. A rule only answers. Anything that asks whether the box can send (`composer.canSend`, the Send button drawing itself) asks it, many times and without sending, so it must not act; the box tells `onRefused(reason)` once, when a send (the key, the Send button, `useComposer().send()`) is refused. This is ProseMirror's rule for commands, that one called without `dispatch` only answers, made into the API: a handler on `composer.send` is a command, and a toast in one would show whenever something asks. While a rule refuses, `composer.canSend` is false, `useComposer().refusal` is its reason, and `Composer.Root` and `Composer.Send` have `data-refused`; Send stays enabled, so pressing it says why.

```tsx fragment
// Over 4,000 characters, nothing sends: say so when someone tries.
const extension = union(composer(), composer.sendRule.of((state) => (state.doc.textContent.length > 4000 ? "Too long" : null)), message());
<Composer.Root onSend={send} onRefused={(reason) => toast(reason)}>…</Composer.Root>;
```

Which key runs which command is a key behavior: a plain extension that binds one command, to `union` into the editor's extension, beside `composer()`. Pick one per command.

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

The familiar boxes, from these parts:

| A box like | Its keys |
|---|---|
| Claude, a Notion comment | none: the defaults; Claude's swallows ⌘B and ⌘I, so neither a command nor the browser bolds: `Prec.high(keymap.of({ "Mod-b": () => true, "Mod-i": () => true }))` |
| ChatGPT | `composer.recallOnArrows()`, and ⌘E swallowed (`"Mod-e": () => true`) |
| Slack | `composer.continueListOnSend()`, `composer.editLastOnArrowUp()` |
| A Linear comment | `composer.sendOnModEnter()`, `composer.newLineOnEnter()` |

Tab indents a list item or a line of code and otherwise moves focus. Which blocks a message takes is its schema's, not its keys': the registry's `message({ blocks: ["list", "code"] })` leaves quotes out, and `"heading"` adds headings, and a block left out loses its Markdown shortcut and its `/` item with it.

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

Who gets a key is precedence: a menu's keys are `Prec.highest`, so an open `@` menu's Enter picks rather than sends; the box's commands are `Prec.high`; `useKeymap` is `Prec.default` unless given `{ prec }`, so give it `{ prec: Prec.highest }` to take Enter from the box. Underneath, each is a plain ProseMirror keymap.

### Menus

The box knows no menu and no trigger: which menus there are, and what opens them (`/`, `@`, `:`, `#`, or `+`), are the editor's completion sources (`@editor-components/autocomplete`'s `completionSource`, or `autocompletion({ sources })`). An open menu binds Enter and Escape at a higher precedence, so it takes Enter before the composer sends. A button opens one as typing its trigger would, with `autocompletion.openWith("/")`.

`menuAnchor` says what they open against: `"caret"` (the default), `"box"` (the whole box, at its edge, as Slack's and Claude's open above it), or an element or virtual anchor of the app's. A menu of your own reads it from `useComposer()` and gives it to its positioner, calling both hooks every render: `const { menuAnchor } = useComposer(); const { anchor } = useAutocomplete();` … `anchor={menuAnchor ?? anchor}`. Or wrap the menu in `<MenuPlacement anchor={menuAnchor}>`, as `MessageComposer` does.

### Attachments

Files are the box's state, not its text: they never become nodes, and undo doesn't touch them. With `composer({ attachments: true })`, files pasted or dropped go to the tray, ahead of a media block's file handlers, and `addFiles` adds a picker's. Each uploads as it goes in, through the same `MediaUpload` an app gives `mediaUpload`: report `onProgress`, stop when `signal` aborts (the file was removed), resolve with `{ src }`. Send waits until every file is in; `onSend`'s message has `attachments`, and a send that fails brings them back with the text. Add `composer.pasteAsAttachment({ minLength })` and text pasted at 5,000 characters or more goes to the tray as `Pasted text.txt`, as chat boxes take a long paste (a table pasted into a box without tables counts as the Markdown table it becomes); `composer.convertAttachmentToText(id)` puts it back, and the chip is yours to draw (`data-pasted`, `AttachmentLines`, `AttachmentEdit`). A text file's text is its `AttachmentFile`'s `text`: pasted text's at once, a `text/*` file's once read. ← or ↑ at the start of the text goes into the tray; there the arrows, Home and End move, Backspace or Delete removes a file, and → past the last, or Escape, goes back.

The placeholder is the text's `aria-placeholder` and, by default, `data-placeholder` on its empty block, which `base.css` draws. A box that draws its own (from `[data-slot=composer][data-empty]`, say) leaves the second out with `composer({ placeholderDecoration: false })`.

Without React: `composer({ attachments: true })`, `composer.connect(view, { onSend, onRefused, upload })` for what the box calls (`Composer.Root` does this from its props), `composer.addAttachments(files)`, `composer.convertAttachmentToText(id)`, `composer.removeAttachment(id)`, `composer.retryAttachment(id)` and `composer.attachmentsOf(state)`. How far each upload has got is not in the editor's state, so a tick never redraws the editor: `composer.uploadProgressOf(view)` is a store in the composer's plugin view to subscribe to (`get(id)`, `subscribe(listener)`), null in an editor without a composer.

How the box is shown is the `composerConfig` facet: `composer({ editing, placeholder, streaming })` sets where the box starts; to change them while it runs, hold `composerConfig.of({ … })` in a compartment of your own and reconfigure it (`view.dispatch(Effect.add(view.state.tr, settings.reconfigure(composerConfig.of({ streaming: true }))))`), which is not an edit. `Composer.Root`'s `editing`, `placeholder` and `streaming` props win over both, set in the same way, so they work under `Editor.Provider` too; `composerOf(state)` reads what the box is shown as.

### On a phone

No part checks the viewport. Put the controls in `Start` and `End`, and move them with CSS: the box's `data-*` state and a container query on its width. A control that moves into a menu on a phone (a model into `+`, as ChatGPT does) is drawn in both places, each shown by a media query, because the menu is in a portal outside the box.

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/composer` | `composer`, `composer.pasteAsAttachment`, `composer.connect`, `composerConfig`, `composer.sendRule`, `composer.refusalOf`, `SendRule`, `composer.send`, `composer.newLine`, `composer.cancelEdit`, `composer.editLast`, `composer.focusAttachments`, `composer.trayFocusRequested`, `composer.sendOnEnter`, `composer.sendOnModEnter`, `composer.newLineOnShiftEnter`, `composer.newLineOnEnter`, `composer.cancelOnEscape`, `composer.editLastOnArrowUp`, `composer.recallPrevious`, `composer.recallNext`, `composer.recallOnArrows`, `composer.continueListOnSend`, `composerOf`, `composer.isEmpty`, `composer.isSending`, `composer.canSend`, `composer.attachmentsOf`, `composer.attachmentFilesOf`, `composer.uploadProgressOf`, `composer.stopReply`, `composer.addAttachments`, `composer.convertAttachmentToText`, `composer.removeAttachment`, `composer.retryAttachment`, `SentMessage`, `SentAttachment`, `UploadProgress`, `PasteAsAttachmentOptions`, `Attachment`, `AttachmentFile`, `AttachmentFiles`, `ComposerConfig`, `ComposerHandlers`, `ComposerOptions`, `ComposerState` |
| `@editor-components/composer/react` | `Composer.*`, `useComposer`, `useAttachment`, `UseAttachment`, `UseComposer` |

## License

MIT.
