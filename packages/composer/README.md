# @editor-components/composer

A message box for an `@editor-components/react` editor: the key that sends, a pending send, an edit mode, and headless parts to lay it out. It is a rich-text input, not a document: it empties after sending.

## Installation

```bash
npm install @editor-components/composer @editor-components/core @editor-components/extensions @editor-components/react
```

`@editor-components/react` is for the parts in `/react`; `@editor-components/media` is optional, for the `MediaUpload` type an `upload` has. Menus (`/`, `@`, `:`) come from `@editor-components/autocomplete` and the packages that add sources to it, when you want them.

## Usage

The composer is a behavior and parts, in any editor. `defineComposer()` goes in the editor's extension, beside the text's nodes and marks: it brings the keys that send, a pending send, an edit mode, a placeholder and the tray. `Composer.Root` is a part inside an `Editor.Root`, or inside an `Editor.Provider` for a view you own: it gives the box what it calls (`onSend`, `upload`, …) and lays it out. `Composer.Content` is the editable text. Anything else, the app's own dropdowns, a model select, buttons, goes anywhere in the editor and reads and drives the box through `useComposer()`, or `useEditorState`, `useCommand` and `useEditorView` from `@editor-components/react`. There is no model picker part: a model control is the app's, placed where it likes.

```tsx
import { openCompletion } from "@editor-components/autocomplete";
import { defineComposer } from "@editor-components/composer";
import { Composer, useComposer } from "@editor-components/composer/react";
import { union } from "@editor-components/core";
import { Editor, useCommand } from "@editor-components/react";

/** The box's editor: the composer's behavior, with a tray, and the message's nodes and marks. */
const message = union(defineComposer({ attachments: true }), messageSchema);

/** The app's own button: opens the `/` menu, as typing `/` would. */
function SlashButton() {
  const run = useCommand();
  return <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => run(openCompletionWith("/"))}>/</button>;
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

Under `Editor.Provider`, the box serves a view the app made and keeps, such as an issue's description that is also a page: put `defineComposer()` in that view's state, and the parts and `useComposer()` work as under `Editor.Root`. The view's own editable is yours to mount, so leave out `Composer.Content`, and focus your view yourself.

```tsx
<Editor.Provider view={view} state={state}>
  <Composer.Root placeholder="Add a description" onSend={save}>
    <div ref={mount} />
    <Composer.Send>Save</Composer.Send>
  </Composer.Root>
</Editor.Provider>
```

| Part | Renders | Props and state |
|---|---|---|
| `Composer.Root` | `div` | Inside an editor with `defineComposer()`. `onSend(message)` (a promise makes the send pending), `placeholder`, `editing` and `onCancel`, `onEditLast` (↑ in an empty box, with `editLastOnArrowUp()`), `upload` (the tray's), `onFiles(files)` (files the app keeps itself), `onRefused(reason)` (a send one of the `sendRules` held back), and `menuAnchor`; all live. Has `data-empty`, `data-multiline`, `data-focused`, `data-disabled` (the editor's mode can't edit), `data-editing`, `data-pending`, `data-refused` (one of the `sendRules` holds the message back), `data-attachments` and `data-menu-anchor`, so a layout is CSS on its children. |
| `Composer.Content` | the editable | Named by the placeholder unless given `aria-label`. `Editor.Content`'s props, `unstyled` too, for text a style of yours draws whole, and `autoFocus`, as on an input: read once as the text mounts, `true` or `"end"` puts the caret after the text, as an edit goes on from what was sent, `"start"` before it; it tries again on each frame for half a second while the text can't take focus yet, as in a popover that is opening. It is the text's and not the box's because the text is what takes focus, and it may mount after the box (a reply field shown on demand) or inside a part of yours that wraps it. |
| `Composer.Header`, `.Footer`, `.Start`, `.End` | `div` | Boxes to lay out in; optional. |
| `Composer.Send` | `button` | Named Send, or Save while editing; disabled while empty, pending, uploading or disabled. Runs `sendMessage`, as the send key does, so its handlers apply. Keeps focus in the text. |
| `Composer.Cancel` | `button` | Rendered only while editing; runs `onCancel`. |
| `Composer.Attachments` | `div role="list"` | The tray, drawn while it has files. Children: a function of each attachment; a `Composer.Attachment` by default. |
| `Composer.Attachment` | `div role="listitem"` | One file, named by it (pasted text by its first line), with `data-status` (`uploading`, `failed`, `done`), `data-image` and `data-pasted`. Inside: `AttachmentPreview`, `AttachmentName`, `AttachmentSize`, `AttachmentLines` (a text file's `400 lines`), `AttachmentProgress` (a `<progress>`), `AttachmentError` (an alert), `AttachmentRetry`, `AttachmentEdit` (pasted text back into the box) and `AttachmentRemove` (named "Remove" and the file). `useAttachment()` reads it. |

`useComposer()`, anywhere in the editor, gives `isEmpty`, `isMultiline`, `isPending`, `isEditing`, `isFocused`, `isDisabled`, `canSend`, `refusal` (the reason one of the `sendRules` gives, or null), `menuAnchor`, `attachments`, `canAttach` (whether the box takes files), and `send()` (`sendMessage`, as the key and `Composer.Send` run it; it returns whether the message went), `cancel()`, `clear()`, `focus()`, `setContent(content)`, `addFiles(files)`, `removeAttachment(id)` and `retry(id)`. `ComposerLabels` names the buttons and the tray in another language.

### Keys

Every key runs a named command, bound at high priority: `sendMessage` (`send()`; while an IME composes, Enter is the IME's and never sends), `newLine` (what Enter is in a page: the next list item, a line in code, a new paragraph), `cancelEdit` (`onCancel`, while editing), `stopReply` (Escape, `onStop`, while a reply streams), `editLastMessage` (`onEditLast`, in an empty box) and `focusAttachments` (← or ↑ from the start of the text, into the tray, by the event `trayFocusRequested`, which `Composer.Attachments` hears; a tray of your own listens with `useEffectListener`). With no options, Enter and ⌘Enter send, Shift+Enter starts a line, and Escape cancels an edit or stops a reply.

The Send button runs `sendMessage` too, so every send goes through one command. What a key means besides sending is a key handler (`sendMessage.keyHandler`), which the button never runs.

A rule about whether a message may go is one of the `sendRules` facet's, added with `sendRules.of(rule)`: `rule(state)` gives the reason it can't, or null. A rule only answers. Anything that asks whether the box can send (`canSend`, the Send button drawing itself) asks it, many times and without sending, so it must not act; the box tells `onRefused(reason)` once, when a send (the key, the Send button, `useComposer().send()`) is refused. This is ProseMirror's rule for commands, that one called without `dispatch` only answers, made into the API: a handler on `sendMessage` is a command, and a toast in one would show whenever something asks. While a rule refuses, `canSend` is false, `useComposer().refusal` is its reason, and `Composer.Root` and `Composer.Send` have `data-refused`; Send stays enabled, so pressing it says why.

```tsx
// Over 4,000 characters, nothing sends: say so when someone tries.
const extension = union(defineComposer(), sendRules.of((state) => (state.doc.textContent.length > 4000 ? "Too long" : null)), defineMessage());
<Composer.Root onSend={send} onRefused={(reason) => toast(reason)}>…</Composer.Root>;
```

Which key runs which command is a key behavior: a plain extension that binds one command, to `union` into the editor's extension, beside `defineComposer()`. Pick one per command.

| Behavior | Keys |
|---|---|
| `sendOnEnter()` | Enter sends, and ⌘Enter too. The default. |
| `sendOnModEnter()` | ⌘Enter sends; Enter is the text's. |
| `newLineOnShiftEnter()` | Shift+Enter starts a line. The default. |
| `newLineOnEnter()` | Enter starts a line, and Shift+Enter too. |
| `cancelOnEscape()` | Escape leaves an edit (`onCancel`). The default. |
| `editLastOnArrowUp()` | ↑ in an empty box edits your last message (`onEditLast`); with text, it moves the caret. |
| `recallOnArrows()` | ↑ in an empty box brings back the last message sent from it, and again the one before; ↓ goes forward, to an empty box. A message recalled and changed is a draft. |
| `continueListOnSend()` | In a list, the send and new-line keys start the next item, and on an empty one leave the list. The Send button still sends: it is a key handler. |

The familiar boxes, from these parts:

| A box like | Its keys |
|---|---|
| Claude, a Notion comment | none: the defaults; Claude's swallows ⌘B and ⌘I, so neither a command nor the browser bolds: `withPriority(defineKeymap({ "Mod-b": () => true, "Mod-i": () => true }), Priority.high)` |
| ChatGPT | `recallOnArrows()`, and ⌘E swallowed (`"Mod-e": () => true`) |
| Slack | `continueListOnSend()`, `editLastOnArrowUp()` |
| A Linear comment | `sendOnModEnter()`, `newLineOnEnter()` |

Tab indents a list item or a line of code and otherwise moves focus. Which blocks a message takes is its schema's, not its keys': the registry's `defineMessage({ blocks: ["list", "code"] })` leaves quotes out, and `"heading"` adds headings, and a block left out loses its Markdown shortcut and its `/` item with it.

```tsx
import { defineComposer, newLine, newLineOnEnter, sendMessage, sendOnModEnter } from "@editor-components/composer";
import { defineKeymap, Priority, union, withPriority } from "@editor-components/core";
import { useKeymap } from "@editor-components/react";

// ⌘Enter sends, Enter starts a line.
union(defineComposer(), sendOnModEnter(), newLineOnEnter(), defineMessage());
// Alt+Enter sends too: a bind above the behavior's wins.
union(defineComposer(), sendOnModEnter(), newLineOnEnter(), withPriority(sendMessage.bind(["Mod-Enter", "Alt-Enter"]), Priority.high), defineMessage());
// Shift+Enter does nothing special: take the command off its keys.
union(defineComposer(), withPriority(newLine.bind([]), Priority.high), defineMessage());
// Tab always moves focus: a null key reaches no keymap below it.
union(defineComposer(), withPriority(defineKeymap({ Tab: null }), Priority.highest), defineMessage());

// An app's model picker on ⌘M, while it is mounted.
function ModelSelect() {
  const [open, setOpen] = useState(false);
  useKeymap({ "Mod-m": () => (setOpen(true), true) });
  // …
}
```

Who gets a key is priority: a menu's keys are `highest`, so an open `@` menu's Enter picks rather than sends; the box's commands are `high`; `useKeymap` is `default` unless given `{ priority }`, so give it `Priority.highest` to take Enter from the box. Underneath, each is a plain ProseMirror keymap.

### Menus

The box knows no menu and no trigger: which menus there are, and what opens them (`/`, `@`, `:`, `#`, or `+`), are the editor's completion sources (`@editor-components/autocomplete`'s `completionSources`, or `defineAutocomplete({ sources })`). An open menu binds Enter and Escape at a higher priority, so it takes Enter before the composer sends. A button opens one as typing its trigger would, with `openCompletionWith("/")`.

`menuAnchor` says what they open against: `"caret"` (the default), `"box"` (the whole box, at its edge, as Slack's and Claude's open above it), or an element or virtual anchor of the app's. A menu of your own reads it from `useComposer()` and gives it to its positioner, calling both hooks every render: `const { menuAnchor } = useComposer(); const { anchor } = useAutocomplete();` … `anchor={menuAnchor ?? anchor}`. Or wrap the menu in `<MenuPlacement anchor={menuAnchor}>`, as `MessageComposer` does.

### Attachments

Files are the box's state, not its text: they never become nodes, and undo doesn't touch them. With `defineComposer({ attachments: true })`, files pasted or dropped go to the tray, ahead of a media block's file handlers, and `addFiles` adds a picker's. Each uploads as it goes in, through the same `MediaUpload` an app gives `defineMediaUpload`: report `onProgress`, stop when `signal` aborts (the file was removed), resolve with `{ src }`. Send waits until every file is in; `onSend`'s message has `attachments`, and a send that fails brings them back with the text. Add `definePasteAsAttachment({ minLength })` and text pasted at 5,000 characters or more goes to the tray as `Pasted text.txt`, as chat boxes take a long paste (a table pasted into a box without tables counts as the Markdown table it becomes); `convertAttachmentToText(id)` puts it back, and the chip is yours to draw (`data-pasted`, `AttachmentLines`, `AttachmentEdit`). A text file's text is its `AttachmentFile`'s `text`: pasted text's at once, a `text/*` file's once read. ← or ↑ at the start of the text goes into the tray; there the arrows, Home and End move, Backspace or Delete removes a file, and → past the last, or Escape, goes back.

The placeholder is the text's `aria-placeholder` and, by default, `data-placeholder` on its empty block, which `base.css` draws. A box that draws its own (from `[data-slot=composer][data-empty]`, say) leaves the second out with `defineComposer({ placeholderDecoration: false })`.

Without React: `defineComposer({ attachments: true })`, `connectComposer(view, { onSend, onRefused, upload })` for what the box calls (`Composer.Root` does this from its props), `addAttachments(files)`, `convertAttachmentToText(id)`, `removeAttachment(id)`, `retryAttachment(id)` and `attachmentsOf(state)`. How far each upload has got is not in the editor's state, so a tick never redraws the editor: `uploadProgressOf(view)` is a store in the composer's plugin view to subscribe to (`get(id)`, `subscribe(listener)`), null in an editor without a composer.

How the box is shown is the `composerConfig` facet: `defineComposer({ editing, placeholder, streaming })` sets where the box starts; to change them while it runs, hold `composerConfig.of({ … })` in a compartment of your own and swap it (`settings.swap(composerConfig.of({ streaming: true }))(view.state, view.dispatch)`), which is not an edit. `Composer.Root`'s `editing`, `placeholder` and `streaming` props win over both, swapped in the same way, so they work under `Editor.Provider` too; `composerOf(state)` reads what the box is shown as.

### On a phone

No part checks the viewport. Put the controls in `Start` and `End`, and move them with CSS: the box's `data-*` state and a container query on its width. A control that moves into a menu on a phone (a model into `+`, as ChatGPT does) is drawn in both places, each shown by a media query, because the menu is in a portal outside the box.

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/composer` | `defineComposer`, `definePasteAsAttachment`, `connectComposer`, `composerConfig`, `sendRules`, `sendRefusalOf`, `SendRule`, `sendMessage`, `newLine`, `cancelEdit`, `editLastMessage`, `focusAttachments`, `trayFocusRequested`, `sendOnEnter`, `sendOnModEnter`, `newLineOnShiftEnter`, `newLineOnEnter`, `cancelOnEscape`, `editLastOnArrowUp`, `recallPreviousMessage`, `recallNextMessage`, `recallOnArrows`, `continueListOnSend`, `composerOf`, `isComposerEmpty`, `isSending`, `canSend`, `attachmentsOf`, `attachmentFilesOf`, `uploadProgressOf`, `stopReply`, `addAttachments`, `convertAttachmentToText`, `removeAttachment`, `retryAttachment`, `SentMessage`, `SentAttachment`, `UploadProgress`, `PasteAsAttachmentOptions`, `Attachment`, `AttachmentFile`, `AttachmentFiles`, `ComposerConfig`, `ComposerHandlers`, `ComposerOptions`, `ComposerState` |
| `@editor-components/composer/react` | `Composer.*`, `useComposer`, `useAttachment`, `ComposerLabels`, `UseAttachment`, `UseComposer` |

## License

MIT.
