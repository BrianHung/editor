# @editor-components/composer

A message box for an `@editor-components/react` editor: the key that sends, a pending send, an edit mode, and headless parts to lay it out. It is a rich-text input, not a document: it empties after sending.

## Installation

```bash
npm i @editor-components/composer @editor-components/react @editor-components/core
```

## Usage

`Composer.Root` owns the editor and its send key. Everything else goes anywhere inside it and reaches the editor through hooks: `useComposer()`, or `useEditorState`, `useCommand` and `useEditorView` from `@editor-components/react`.

```tsx
import { openSlashMenu } from "@editor-components/composer";
import { Composer, useComposer } from "@editor-components/composer/react";
import { useCommand } from "@editor-components/react";

function SlashButton() {
  const run = useCommand();
  return <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => run(openSlashMenu())}>/</button>;
}

export function Reply({ onSend }: { onSend: (text: string) => Promise<void> }) {
  return (
    <Composer.Root extension={messageSchema} placeholder="Reply…" onSend={({ text }) => onSend(text)}>
      <Composer.Content />
      <Composer.Footer>
        <Composer.Start>
          <SlashButton />
        </Composer.Start>
        <Composer.End>
          <Composer.Send>Send</Composer.Send>
        </Composer.End>
      </Composer.Footer>
    </Composer.Root>
  );
}
```

| Part | Renders | Props and state |
|---|---|---|
| `Composer.Root` | `div` | `extension`, `onSend(message)` (a promise makes the send pending), `sendKey` (`"enter"`, the default, or `"mod-enter"`; the other key breaks the line), `placeholder`, `defaultContent`, `editing` and `onCancel`, `onFiles(files)`, `attachments`, `disabled`, `autoFocus`. Has `data-empty`, `data-multiline`, `data-focused`, `data-disabled`, `data-editing` and `data-pending`, so a layout is CSS on its children. |
| `Composer.Content` | the editable | Named by the placeholder unless given `aria-label`. |
| `Composer.Header`, `.Footer`, `.Start`, `.End` | `div` | Boxes to lay out in; optional. |
| `Composer.Send` | `button` | Named Send, or Save while editing; disabled while empty, pending or disabled. Keeps focus in the text. |
| `Composer.Cancel` | `button` | Rendered only while editing; runs `onCancel`. |

`useComposer()` gives `isEmpty`, `isMultiline`, `isPending`, `isEditing`, `isFocused`, `isDisabled`, `canSend`, and `send()`, `cancel()`, `clear()`, `focus()` and `setContent(content)`. `ComposerLabels` names the buttons in another language.

Menus that complete `@`, `/` and `:` bind Enter and Escape at a higher priority, so an open menu takes Enter before the composer sends. `openSlashMenu()`, `openMentionMenu()` and `openEmojiMenu()` type the trigger and open its menu, for a button.

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/composer` | `defineComposer`, `composerOf`, `isEmpty`, `isPending`, `send`, `cancel`, `setAttachments`, `openMenu`, `openSlashMenu`, `openMentionMenu`, `openEmojiMenu` |
| `@editor-components/composer/react` | `Composer.*`, `useComposer`, `ComposerLabels` |

## License

MIT.
