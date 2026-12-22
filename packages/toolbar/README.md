# @editor-components/toolbar

Toolbars for an `@editor-components/react` editor: headless parts whose buttons run commands and show what's on, and a toolbar over the selected text.

## Installation

```bash
npm install @editor-components/toolbar @editor-components/react @editor-components/core @base-ui/react
```

`@base-ui/react` is a peer, so an app that already uses Base UI keeps one copy.

## Usage

```tsx
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";

const extension = basicSetup();

export function App() {
  return (
    <Editor.Root extension={extension}>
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

`Toolbar.Root`, `.Group`, `.Button`, `.Mark`, `.Block` and `.Separator` are Base UI's `Toolbar` parts: the arrow keys move between buttons, and Tab leaves; keys typed in a field inside it stay with the field. `Toolbar.Button` takes any ProseMirror `command`. A pressed button has `aria-pressed` and `data-active`. A button is checked by asking its command without `dispatch`, as prosemirror-menu's `enable` does. One whose command doesn't apply, or any in a mode that can't edit (`"comment"`, `"view"`) unless it is `keepsDocument` (its command leaves the document alone: a Comment button), is `aria-disabled` and stays reachable. The parts render no styles.

## Over the selection

Add `bubbleMenu()` to the editor's extension, then call `useBubbleMenu()`. It says whether a toolbar over the selected text should show, and gives its `anchor`, or `endAnchor` for where the selection ends, for a popover of your own.

```tsx
import { Popover } from "@base-ui/react/popover";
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

The toolbar shows while text outside code is selected and the editor or the toolbar has focus, once the pointer is up; `shouldShow(state)` decides otherwise. It shows in the `"comment"` mode too, for a Comment button, and never in `"view"`. Spread `popupProps` on the popover, and `partProps` on any popup the toolbar opens in a portal of its own, so focus moving into it doesn't close the toolbar. Alt+F10 in the text moves focus into the toolbar (the named command `bubbleMenu.focus`), and Escape returns it. Move it with `bubbleMenu.focus.keys(["Mod-Shift-y"])` in the extension, or take it off with `bubbleMenu.focus.keys([])`. The command asks with an event, `bubbleMenu.focusRequested`, which `useBubbleMenu` hears; a toolbar of your own listens with `useEffectListener(bubbleMenu.focusRequested, …)`. While something is selected the editable's `aria-keyshortcuts` names the keys it is bound to (core's `Command.keysOf(state, bubbleMenu.focus)`), so a screen reader can tell of them.

`useBubblePlacement(menu, { placement, offset, dock })` says where it goes, as a positioner's props (`anchor`, `side`, `align`, `sideOffset`, `collisionBoundary`): `"after"` the selection (the default), `"above"` it, or `"beside"` the text column, level with the selection, while what the text scrolls in has room for the popup's width (measured again as it changes), and after the selection where it hasn't. Where `dock` matches (a phone, `"(max-width: 639px)"`, by default) it docks at the foot of the visual viewport, above the keyboard. `hidesWithAnchor` says whether to hide it once the selection scrolls away; spread `ref` on the popup.

```tsx fragment
const menu = useBubbleMenu();
const { ref, hidesWithAnchor, ...position } = useBubblePlacement(menu, { placement: "beside" });
```

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/toolbar` | `bubbleMenu`, `bubbleMenuOf`, `bubbleMenu.focus`, `bubbleMenu.focusRequested`, `bubbleMenu.close`, `BubbleMenuState` |
| `@editor-components/toolbar/react` | `Toolbar.*`, `useBubbleMenu`, `UseBubbleMenu`, `UseBubbleMenuOptions`, `useBubblePlacement`, `BubblePlacement`, `BubblePlacementResult`, `UseBubblePlacementOptions` |

## License

MIT.
