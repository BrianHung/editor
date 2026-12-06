# @editor-components/link-popover

The link at the cursor, for an `@editor-components/react` editor: a hook that follows it and parts to open, copy, edit or remove it.

## Installation

```bash
npm i @editor-components/link-popover @editor-components/react @editor-components/core @editor-components/extensions
```

## Usage

```tsx
import { LinkPopover, useLinkPopover } from "@editor-components/link-popover/react";

function LinkMenu() {
  const link = useLinkPopover();
  return (
    <LinkPopover.Provider value={link}>
      {/* A popover of your own, open when link.open, anchored to link.anchor. */}
      <LinkPopover.Input aria-label="Link" />
      <LinkPopover.Open>Open</LinkPopover.Open>
      <LinkPopover.Copy>Copy</LinkPopover.Copy>
      <LinkPopover.Remove>Remove</LinkPopover.Remove>
    </LinkPopover.Provider>
  );
}
```

Render it inside `Editor.Root`.

`useLinkPopover()` returns `open`, `mode`, `href`, `link`, `invalid`, `editable`, `anchor`, `setHref`, `submit`, `remove`, `edit`, `close` and `popoverProps`. In `"view"` mode the cursor rests in a link and focus stays in the text; Tab or ⌘K moves it into the popover. In `"edit"` mode, opened by ⌘K or `edit()`, the field has focus: Enter submits and Escape returns focus to the text.

A submitted href is normalized (`example.com` becomes `https://example.com`), and one that isn't a link, such as `javascript:`, is refused; `.Open` renders nothing for one. The parts are built on React Aria's `useTextField`, `useLink` and `useButton`, and render no styles.

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/link-popover/react` | `LinkPopover.*`, `useLinkPopover` |

## License

MIT.
