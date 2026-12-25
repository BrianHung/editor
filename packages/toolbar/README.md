# @editor-components/toolbar

Toolbars for an `@editor-components/react` editor. The parts' buttons run commands and show what is active. A second toolbar appears over selected text.

## Installation

```bash
npm install @editor-components/toolbar @editor-components/react @editor-components/core
```

## Usage

```tsx
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";

const extension = basicSetup();

export function App() {
  return (
    <Editor.Root extensions={extension}>
      <Toolbar.Root aria-label="Formatting">
        <Toolbar.Mark mark="strong">Bold</Toolbar.Mark>
        <Toolbar.Block node="heading" attrs={{ level: 1 }}>
          Heading
        </Toolbar.Block>
      </Toolbar.Root>
      <Editor.Content aria-label="Text" />
    </Editor.Root>
  );
}
```

`Toolbar.Root`, `.Group`, `.Button`, `.Mark`, `.Block` and `.Separator` are drawn from the hooks below. Arrow keys move between buttons, Home and End go to the ends, and Tab leaves. Keys and focus from a popup a button opens in a portal stay with the popup. `orientation="vertical"` makes a column, for a popover of options; the root has `data-orientation`. `Toolbar.Button` takes any ProseMirror `command`. An active button has `aria-pressed` and `data-active`. A button whose command doesn't apply is `aria-disabled` but reachable. In `"comment"` and `"view"` modes every button is, unless it is `keepsDocument`, like Comment. The parts render no styles.

## Over the selection

Call `useBubbleMenu()`. It says whether to show a toolbar over the selected text, and returns an `anchor` for your popover and `endAnchor` for the selection's end. Under `Editor.Root` it adds `bubbleMenu()` to the editor itself, and is closed until the editor has it; in a `<ProseMirror>` whose state you keep, put `bubbleMenu()` in that state. Its `position` places the popover after, above or beside the selection (`placement`).

```tsx
import { Popover } from "@base-ui/react/popover"; // or any popover
import { Toolbar, useBubbleMenu } from "@editor-components/toolbar/react";

function Bubble() {
  const { open, anchor, popupProps } = useBubbleMenu();
  return (
    <Popover.Root open={open}>
      <Popover.Portal>
        <Popover.Positioner anchor={anchor} side="top">
          <Popover.Popup {...popupProps} initialFocus={false} finalFocus={false}>
            <Toolbar.Root aria-label="Formatting">
              <Toolbar.Mark mark="strong">Bold</Toolbar.Mark>
            </Toolbar.Root>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
```

The toolbar shows when text outside code is selected, the editor or toolbar has focus, and the pointer is up; `show(state)` overrides this. It shows in `"comment"` mode but never in `"view"`. Spread `popupProps` on the popover. Spread `partProps` on any popup the toolbar opens in its own portal, so moving focus there doesn't close the toolbar.

Alt+F10 in the text moves focus into the toolbar. Escape and Shift+Tab return it to the text, and Tab goes on to the page's next stop after the editor. A second Escape in the text puts the toolbar away (`bubbleMenu.closeOnEscape`). It is the named command `bubbleMenu.focus`. Rebind it with `bubbleMenu.focus.keys(["Mod-Shift-y"])`, or remove it with `bubbleMenu.focus.keys([])`. The command sends the event `bubbleMenu.focusRequested`, which `useBubbleMenu` handles. Your own toolbar listens with `useEffectListener(bubbleMenu.focusRequested, …)`. While text is selected, the editable's `aria-keyshortcuts` names the bound keys (`Command.keysOf(state, bubbleMenu.focus)`) for screen readers.

`useBubbleMenu({ placement, offset, dock })` places it too: its `position` is the positioner's props (`anchor`, `side`, `align`, `sideOffset`, `collisionBoundary`). `placement` is `"after"` the selection (the default), `"above"` it, or `"beside"` the text column. `"beside"` falls back to `"after"` when the scroll container is too narrow for the popup. Where the `dock` media query matches, `"(max-width: 639px)"` by default, the toolbar docks at the bottom of the visual viewport, above the keyboard. `position.hidesWithAnchor` says whether to hide it once the selection scrolls away. `popupProps.ref` measures the popup, so spread `popupProps` on it.

```tsx fragment
const menu = useBubbleMenu({ placement: "beside" });
const { hidesWithAnchor, ...position } = menu.position;
```

## Items

What a toolbar offers is data: a `MenuItem` from `@editor-components/core`, which follows prosemirror-menu's `MenuItemSpec`. `run` is a command. `select(state)` says whether it is offered, `enable(state)` whether it applies (by default, `run`'s dry run), and `active(state)` whether it is on. `label` and `title` are phrases, `icon` names one of your icons, and `keys` names its keys or the named command they run. Unlike prosemirror-menu, an item draws nothing.

`markItem`, `blockTypeItem`, `wrapItem` and `commandItem` make them, as prosemirror-menu's helpers do. Each mark extension has one (`bold.item`, `italic.item`), and `blockItemsOf(state)` gives the editor's block types as items. The `/` menu and "Turn into" read the same list. `menuItemState(state, item)` answers all three questions at once, with no framework.

## Build your own selection toolbar

`useCommandState(item)` from `@editor-components/react` gives one button its state and `buttonProps`: `aria-pressed`, `aria-disabled`, `aria-keyshortcuts`, `data-active` and `data-disabled`. A press keeps focus in the text. A button re-renders only when its own state flips. `useMenuItems(items)` does the same for a list. `useToolbar({ orientation })` gives the root its keys.

```tsx
import { bold } from "@editor-components/extensions/bold";
import { italic } from "@editor-components/extensions/italic";
import { type MenuItem } from "@editor-components/core";
import { useCommandState } from "@editor-components/react";
import { useBubbleMenu, useToolbar } from "@editor-components/toolbar/react";

const items = [bold.item, italic.item];

function ItemButton({ item }: { item: MenuItem }) {
  const { buttonProps } = useCommandState(item);
  return (
    <button {...buttonProps} aria-label={item.label}>
      {item.label}
    </button>
  );
}

export function SelectionToolbar() {
  const menu = useBubbleMenu();
  const { rootProps } = useToolbar();
  if (!menu.open) return null;
  return (
    <div {...menu.popupProps} style={{ position: "fixed", ...placeAbove(menu.anchor) }}>
      <div {...rootProps} role="toolbar" aria-label="Formatting">
        {items.map((item) => (
          <ItemButton key={item.name} item={item} />
        ))}
      </div>
    </div>
  );
}

function placeAbove(anchor: ReturnType<typeof useBubbleMenu>["anchor"]) {
  const box = anchor?.getBoundingClientRect();
  return box ? { left: box.left, top: box.top - 40 } : {};
}
```

The plugin keeps whether the toolbar shows and why it last changed (`bubbleMenuShows(state)`, `bubbleMenuOf(state).source`): the selection, focus, a pointer press, `bubbleMenu.close` and `bubbleMenu.open`. The hook keeps only whether focus is in the toolbar, which the editor can't see.

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/toolbar` | `bubbleMenu`, `bubbleMenuOf`, `bubbleMenuShows`, `textSelected`, `bubbleMenu.focus`, `bubbleMenu.focusRequested`, `bubbleMenu.close`, `bubbleMenu.open`, `BubbleMenuState`, `BubbleMenuShowsOptions` |
| `@editor-components/toolbar/react` | `Toolbar.*`, `useToolbar`, `ToolbarOrientation`, `UseToolbar`, `UseToolbarOptions`, `useBubbleMenu`, `UseBubbleMenu`, `UseBubbleMenuOptions`, `BubbleAnchors`, `BubblePlacement`, `BubblePosition`, `BubblePlacementOptions` |

## License

MIT.
