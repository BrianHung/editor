# @editor-components/block-handle

A handle beside the block under the pointer. Drag it to move the block, or click it to open the block's menu.

## Installation

```bash
npm install @editor-components/block-handle @editor-components/react @editor-components/core @editor-components/extensions
```

## Usage

Add `blockHandle()` beside `blockActions()`, which `basicSetup()` includes. Then put the handle's parts in your own popover.

```tsx
import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import { blockHandle } from "@editor-components/block-handle";
import { BlockHandle, useBlockHandle } from "@editor-components/block-handle/react";
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";

const extension = union(basicSetup(), blockHandle());

function Handle() {
  const handle = useBlockHandle();
  return (
    <BlockHandle.Root value={handle}>
      <Popover.Root open={handle.open}>
        <Popover.Portal>
          <Popover.Positioner anchor={handle.anchor} side="left">
            <Popover.Popup {...handle.popupProps} initialFocus={false} finalFocus={false}>
              <BlockHandle.Add>+</BlockHandle.Add>
              {/* The press may start a drag: Drag opens the menu on the click that ends it. */}
              <Menu.Root open={handle.menuOpen} onOpenChange={(open, { event }) => !(open && event.type === "mousedown") && handle.setMenuOpen(open)}>
                <BlockHandle.Drag render={<Menu.Trigger />}>⋮⋮</BlockHandle.Drag>
                <Menu.Portal>
                  <Menu.Positioner side="left">
                    <Menu.Popup {...handle.partProps}>{/* your actions on handle.block */}</Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </BlockHandle.Root>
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

The parts render no classes and position nothing.

| Part | Renders | |
|---|---|---|
| `BlockHandle.Root` | nothing | Gives the parts the handle: `value` is `useBlockHandle()`. |
| `BlockHandle.Add` | `<button>`, `data-slot="block-handle-add"` | Adds an empty block below the handle's (⌥-click, above), another item beside a list item, and puts the cursor in it. `insertText` types text into it as a person would: `"/"` opens a slash menu. |
| `BlockHandle.Drag` | `<button>`, `data-slot="block-handle-drag"`, `data-dragging` | Drags the block. A click, not the press that may start a drag, selects the block and opens the menu. Give it `render={<Menu.Trigger />}` so the same button opens the menu. |

Both take `render`, as Base UI's parts do: an element to render in place of the `<button>`. Their labels, "Add a block below" and "Block options", are phrases. Translate them with `phrases.of({ "Add a block below": "Ajouter un bloc" })`.

`useBlockHandle()` returns `open`, `block`, `anchor`, `menuOpen`, `setMenuOpen`, `openedFromKeyboard`, `select`, `dragging`, `popupProps`, `partProps` and `dragProps`.

- **Following the pointer.** The handle stays while the pointer is on it or a popup it opened. Spread `popupProps` on the handle and `partProps` on each popup (`data-block-handle-part`). Moving elsewhere, or typing, hides it. It moves with its block on another peer's edit.
- **Dragging.** Use `BlockHandle.Drag`, or spread `dragProps` on your own button. `dropIndicator`, in `basicSetup`, shows a line where the block will land. A drop close above, below or beside the text lands at the nearest end.
- **The menu.** `menuOpen` and `setMenuOpen` are Base UI's `open` and `onOpenChange`. `setMenuOpen(true)` selects the handle's blocks and opens the menu, which acts on the selection; `select()` only selects them. ⌘/ opens the menu for the block with the cursor (the named command `blockHandle.openMenu`). Change the key with `blockHandle.openMenu.keys(["Mod-j"])`, or remove it with `blockHandle.openMenu.keys([])`. `openedFromKeyboard` tells you to return focus to the text when the menu closes.

Without React, use `blockHandleOf(state)` (the menu and dragging), `blockHandle.openMenuAtPointer`, `blockHandle.openMenu` (⌘/), `blockHandle.closeMenu`, `blockHandle.hide` and `blockHandle.drag(view, dataTransfer, block)`. The block under the pointer isn't in the editor's state. `blockHandle.hoverOf(view)` returns it as a `BlockHover`, with `get` and `subscribe` for `useSyncExternalStore`. It clears when you type or call `blockHandle.hide(view)`.

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/block-handle` | `blockHandle`, `blockHandleOf`, `blockHandle.hoverOf`, `BlockHover`, `BlockHandleState`, `blockHandle.openMenu`, `blockHandle.openMenuAtPointer`, `blockHandle.closeMenu`, `blockHandle.hide`, `blockHandle.drag` |
| `@editor-components/block-handle/react` | `useBlockHandle`, `BlockHandle` (`Root`, `Add`, `Drag`), `UseBlockHandle` |

## License

MIT.
