# @editor-components/block-handle

A handle beside the block under the pointer, for an `@editor-components/react` editor: drag it to move the block, or open the block's menu.

## Installation

```bash
npm i -E @editor-components/block-handle@alpha @editor-components/react@alpha @editor-components/core@alpha @editor-components/extensions@alpha
```

## Usage

Add `defineBlockHandle()` beside `defineBlockActions()`, which `defineBasicExtension()` includes, then put the handle in a popover of your own.

```tsx
import { Popover } from "@base-ui/react/popover";
import { defineBlockHandle } from "@editor-components/block-handle";
import { useBlockHandle } from "@editor-components/block-handle/react";
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { Editor } from "@editor-components/react";

const extension = union(defineBasicExtension(), defineBlockHandle());

function Handle() {
  const handle = useBlockHandle();
  return (
    <Popover.Root open={handle.open}>
      <Popover.Portal>
        <Popover.Positioner anchor={handle.anchor} side="left">
          <Popover.Popup {...handle.popupProps} initialFocus={false} finalFocus={false}>
            <button type="button" aria-label="Drag to move" {...handle.dragProps}>
              ⋮⋮
            </button>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function App() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>One</p><p>Two</p>">
      <Editor.Content aria-label="Text" />
      <Handle />
    </Editor.Root>
  );
}
```

`useBlockHandle()` returns `open`, `block`, `anchor`, `menuOpen`, `setMenuOpen`, `openedFromKeyboard`, `select`, `dragging`, `popupProps`, `partProps` and `dragProps`.

- **Following the pointer.** The handle shows for the block under the pointer and stays while the pointer moves onto it or a popup it opens: spread `popupProps` on the handle and `partProps` on each popup. Typing hides it. Another peer's edit moves it with its block.
- **Dragging.** Spread `dragProps` on the button that drags. The block moves where it is dropped; `defineDropIndicator` from `@editor-components/extensions` (in `defineBasicExtension`) shows a line where. A drop just above, below or beside the text lands at the nearest end.
- **The menu.** `menuOpen` and `setMenuOpen` are Base UI's `open` and `onOpenChange`. The menu acts on the selection: call `select()` to select the handle's block before it opens. ⌘/ opens it from the text for the block with the cursor (the named command `showBlockMenu`); move it with `showBlockMenu.bind(["Mod-j"])`, or take it off with `showBlockMenu.bind([])`. `openedFromKeyboard` says to return focus to the text when it closes.

The state is plain ProseMirror: `blockHandleOf(state)`, `openBlockMenu()`, `closeBlockMenu()`, `hideBlockHandle()` and `dragBlock(view, dataTransfer, block)`.

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/block-handle` | `defineBlockHandle`, `blockHandleOf`, `openBlockMenu`, `closeBlockMenu`, `hideBlockHandle`, `dragBlock` |
| `@editor-components/block-handle/react` | `useBlockHandle` |

## License

MIT.
