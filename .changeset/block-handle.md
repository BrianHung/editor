---
"@editor-components/block-handle": minor
---

First release. A handle beside the block under the pointer: drag it to move the block, or open the block's menu. `defineBlockHandle()` owns its state, and the named command `showBlockMenu` (⌘/, rebound with `showBlockMenu.bind(keys)`) opens the menu from the text; `blockHandleOf(state)` reads it, and `/react` gives the parts through `popupProps` and `partProps`. The handle follows its block through another peer's edit, and shows only on a device that can hover. Headless parts in `/react`: `BlockHandle.Root` (given `useBlockHandle()`), `BlockHandle.Add` (adds a block below, ⌥ above, with `insertText` typed into it) and `BlockHandle.Drag` (drags, and opens the menu on the click that ends a press), each with `render` for a button of your own, and their words in `BlockHandleLabels`.

Breaking: commands that take no arguments are the command itself, as prosemirror-commands' are, not a function returning one: `closeBlockMenu`, `hideBlockHandle` are now `Command` values, so write `closeBlockMenu(state, dispatch)` and bind `closeBlockMenu` in a keymap, not `closeBlockMenu()`.

Breaking: the block under the pointer is no longer editor state, so a pointer crossing blocks makes no transaction (no plugin's `apply`, no decorations, no `useEditorState` selector run). `blockHandleOf(state).hovered` is gone; `blockHoverOf(view)` is a store of it (`get`, `subscribe`), mapped through another peer's edit and cleared when you type. `hideBlockHandle` needs the view as its third argument. `useBlockHandle()` returns the same shape.

Breaking: `openBlockMenu` is a `Command` value, for the handle; from the keyboard it is the named command `showBlockMenu` (⌘/). `OpenBlockMenuOptions` is gone.

The handle's state reads every effect of a transaction in order, so a menu opened and closed in one `sequence` ends closed, and dragging and the menu change together. Opening the menu from the handle selects its blocks in the same transaction. The hovered block is found again when the document's size changes, not on every keystroke.

`blockHoverOf(view)` returns a read-only `BlockHover` (`get`, `subscribe`), which only the handle writes; `BlockHover` is an interface, no longer a class.

Breaking: `useBlockHandle()`'s `setMenuOpen(true)` selects the handle's blocks too, so call it alone, not after `select()`. `popupProps` and `partProps` are `data-block-handle-part` and `onPointerLeave` (no `onPointerEnter`): leaving the text, the handle or a popup for another of them keeps the handle, with no timer. `dragProps` has no `onMouseDown`: a button held down keeps the handle on its block by itself.

Breaking: `defaultBlockHandleLabels` is no longer exported. `BlockHandleLabels` takes any of its words and keeps English for the rest: `<BlockHandleLabels.Provider value={{ add: "…" }}>`, with no spread of the defaults.

Breaking: `hideBlockHandle(view)` hides the handle as a call on its plugin view, making no transaction; it is no longer a `Command`. `blockHoverOf(view)` is null in an editor without `defineBlockHandle`. `useBlockHandle()` renders again when the hovered block changes, no longer on every keystroke.
