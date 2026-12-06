# @editor-components/block-handle

A handle beside the block under the pointer, for an `@editor-components/react` editor: drag it to move the block, or open the block's menu.

## Installation

```bash
npm i @editor-components/block-handle @editor-components/react @editor-components/core @editor-components/extensions
```

## Usage

```tsx
import { defineBlockActions } from "@editor-components/extensions";
import { useBlockHandle } from "@editor-components/block-handle/react";

function Handle() {
  const handle = useBlockHandle();
  if (!handle.open) return null;
  // Position a button at handle.anchor, and spread handle.partProps and handle.dragProps on it.
}
```

The editor needs `defineBlockActions`. Render `Handle` inside `Editor.Root`.

`useBlockHandle()` returns `open`, `block`, `anchor`, `menuOpen`, `setMenuOpen`, `openedFromKeyboard`, `select`, `dragging`, `partProps` and `dragProps`. Dragging moves the block where ProseMirror drops it; add `prosemirror-dropcursor` to show where. ⌘/ opens the menu for the block with the cursor, so every action on the handle has a key; `openedFromKeyboard` says to return focus to the text when the menu closes. The handle hides while you type; another peer's edit (`isRemoteTransaction` in `@editor-components/core`) moves it with its block.

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/block-handle/react` | `useBlockHandle`, `BLOCK_HANDLE_PART` |

## License

MIT.
