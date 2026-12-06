# @editor-components/toolbar

Toolbar parts for an `@editor-components/react` editor, and a hook for a toolbar over the selected text.

## Installation

```bash
npm i @editor-components/toolbar @editor-components/react @editor-components/core
```

## Usage

```tsx
import { Editor } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";

<Editor.Root extension={extension}>
  <Toolbar.Root aria-label="Formatting">
    <Toolbar.Mark mark="strong">Bold</Toolbar.Mark>
    <Toolbar.Block node="heading" attrs={{ level: 1 }}>Heading</Toolbar.Block>
  </Toolbar.Root>
  <Editor.Content />
</Editor.Root>;
```

`Toolbar.Root`, `.Group`, `.Button`, `.Mark`, `.Block` and `.Separator` are [React Aria](https://react-spectrum.adobe.com/react-aria/)'s toolbar: the arrows move between buttons and Tab leaves. A pressed button has `aria-pressed` and `data-active`. A button whose command doesn't apply, or whose editor has `editable={false}`, is `aria-disabled` but still reachable. The parts render no styles.

## Over the selection

`useBubbleMenu()` says whether a toolbar over the selected text should show, and returns its `anchor` (or `endAnchor`, where the selection ends) for a popover of your own: Base UI's `Popover` takes it as `anchor`, as does any Floating UI reference. Spread `popupProps` on the popover, so focus moving into it doesn't close it, and `partProps` on any popup the toolbar opens in a portal of its own. Alt+F10 (`focusKey`) in the text moves focus into the toolbar; Escape there returns it. By default it shows while text outside code is selected; `shouldShow(state)` decides otherwise.

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/toolbar/react` | `Toolbar.*`, `useBubbleMenu`, `UseBubbleMenuOptions`, `BUBBLE_MENU_PART` |

## License

MIT.
