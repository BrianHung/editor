# @editor-components/toolbar

Toolbars for an `@editor-components/react` editor. The parts' buttons run commands and show what is active. A second toolbar appears over selected text.

## Installation

```bash
npm install @editor-components/toolbar @editor-components/react @editor-components/core @base-ui/react
```

`@base-ui/react` is a peer dependency.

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

`Toolbar.Root`, `.Group`, `.Button`, `.Mark`, `.Block` and `.Separator` are Base UI `Toolbar` parts. Arrow keys move between buttons and Tab leaves. `Toolbar.Button` takes any ProseMirror `command`. An active button has `aria-pressed` and `data-active`. A button whose command doesn't apply is `aria-disabled` but reachable. In `"comment"` and `"view"` modes every button is, unless it is `keepsDocument`, like Comment. The parts render no styles.

## Over the selection

Add `bubbleMenu()` to the editor's extension, then call `useBubbleMenu()`. It says whether to show a toolbar over the selected text. It returns an `anchor` for your popover, and `endAnchor` for the selection's end.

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

The toolbar shows when text outside code is selected, the editor or toolbar has focus, and the pointer is up; `show(state)` overrides this. It shows in `"comment"` mode but never in `"view"`. Spread `popupProps` on the popover. Spread `partProps` on any popup the toolbar opens in its own portal, so moving focus there doesn't close the toolbar.

Alt+F10 in the text moves focus into the toolbar, and Escape returns it. It is the named command `bubbleMenu.focus`. Rebind it with `bubbleMenu.focus.keys(["Mod-Shift-y"])`, or remove it with `bubbleMenu.focus.keys([])`. The command sends the event `bubbleMenu.focusRequested`, which `useBubbleMenu` handles. Your own toolbar listens with `useEffectListener(bubbleMenu.focusRequested, …)`. While text is selected, the editable's `aria-keyshortcuts` names the bound keys (`Command.keysOf(state, bubbleMenu.focus)`) for screen readers.

`useBubblePlacement(menu, { placement, offset, dock })` returns positioner props (`anchor`, `side`, `align`, `sideOffset`, `collisionBoundary`). `placement` is `"after"` the selection (the default), `"above"` it, or `"beside"` the text column. `"beside"` falls back to `"after"` when the scroll container is too narrow for the popup. Where the `dock` media query matches, `"(max-width: 639px)"` by default, the toolbar docks at the bottom of the visual viewport, above the keyboard. `hidesWithAnchor` says whether to hide it once the selection scrolls away. Spread `ref` on the popup.

```tsx fragment
const menu = useBubbleMenu();
const { ref, hidesWithAnchor, ...position } = useBubblePlacement(menu, { placement: "beside" });
```

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/toolbar` | `bubbleMenu`, `bubbleMenuOf`, `bubbleMenu.focus`, `bubbleMenu.focusRequested`, `bubbleMenu.close`, `BubbleMenuState` |
| `@editor-components/toolbar/react` | `Toolbar.*`, `useBubbleMenu`, `UseBubbleMenu`, `UseBubbleMenuOptions`, `useBubblePlacement`, `BubbleAnchors`, `BubblePlacement`, `BubblePlacementResult`, `UseBubblePlacementOptions` |

## License

MIT.
