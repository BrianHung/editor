# @editor-components/react

Unstyled, composable rich-text editor for React, on ProseMirror.

Parts and hooks over ProseMirror's own state and view, built on [react-prosemirror](https://github.com/handlewithcarecollective/react-prosemirror).

## Installation

The packages are in prerelease (`1.0.0-alpha`); the API can change between alphas.

```bash
npm i @editor-components/react @editor-components/core @editor-components/extensions
```

`prosemirror-model`, `prosemirror-state` and `prosemirror-view` are peer dependencies.

## Usage

```tsx
"use client";

import { defineBasicExtension } from "@editor-components/extensions";
import { Editor, Toolbar } from "@editor-components/react";

const extension = defineBasicExtension();

export default function Page() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Hello</p>">
      <Toolbar.Root aria-label="Formatting">
        <Toolbar.Mark mark="strong">Bold</Toolbar.Mark>
        <Toolbar.Block node="heading" attrs={{ level: 1 }}>Heading</Toolbar.Block>
      </Toolbar.Root>
      <Editor.Content />
    </Editor.Root>
  );
}
```

`extension` and `defaultContent` are read on mount. `useEditorState(select, equal?)` re-renders a component only when its selected value changes. `useCommand()` runs a ProseMirror command on the view and returns focus to the text. `useExtension(extension)` adds plugins and keys while a component is mounted.

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/react` | `Editor.Root`, `Editor.Content`, `Toolbar.*`, `SuggestionMenu.*`, `LinkPopover.*`, `useBubbleMenu`, `useBlockHandle`, `useSuggestionMenu`, `useLinkPopover`, `useEditorState`, `useEditorView`, `useEditable`, `useCommand`, `useExtension`, `defineNodeComponent`, `defineMarkComponent`, `rangeAnchor`, `lineAnchor`, `rectOf`, `PortalContainer`, `usePortalContainer`, `shallowEqual` |
| `/tokens.css` | Design tokens (`--editor-*`), light and dark |
| `/content.css` | Typography for the document, at zero specificity |
| `/theme.css` | Tailwind v4 utilities for the tokens |
| `/shadcn.css` | The tokens from a shadcn/ui theme |
| `/tokens.stylex` | The tokens as StyleX variables |

Parts render no styles. State is exposed as ARIA and `data-*` attributes: `data-active` on a pressed toolbar button, `data-highlighted` on a suggestion item.

The accessibility is [React Aria](https://react-spectrum.adobe.com/react-aria/)'s. `Toolbar` is its toolbar: the arrows move between buttons, Tab leaves, and a button whose command doesn't apply, or whose editor has `editable={false}`, is `aria-disabled` but still reachable. `SuggestionMenu` is its listbox with virtual focus, opened by a trigger character: focus stays in the text, which gets `aria-expanded`, `aria-controls` and `aria-activedescendant`, and React Aria gives the options their ids, positions and scrolling. `Editor.Content` is a `role="textbox"` with `aria-multiline`.

`useLinkPopover()` follows the link at the cursor. It returns `open`, `mode`, `href`, `anchor`, `setHref`, `submit`, `remove`, `edit`, `close` and `popoverProps`. In `"view"` mode the cursor rests in a link and focus stays in the text; Tab or ⌘K moves it into the popover. In `"edit"` mode, opened by ⌘K or `edit()`, the field has focus: Enter submits and Escape returns focus to the text. A submitted href is normalized (`example.com` becomes `https://example.com`), and one that isn't a link, such as `javascript:`, is refused; `.Open` renders nothing for one. Pass the result to `LinkPopover.Provider`, and compose `LinkPopover.Input`, `.Open`, `.Edit`, `.Remove` and `.Copy`, built on React Aria's `useTextField`, `useLink` and `useButton`.

`useBlockHandle()` follows the block under the pointer, for a handle beside it. It returns `open`, `block`, `anchor`, `menuOpen`, `setMenuOpen`, `openedFromKeyboard`, `select`, `handleProps` and `dragProps`. Dragging moves the block where ProseMirror drops it; add `prosemirror-dropcursor` to show where. ⌘/ opens the block's menu from the text for the block with the cursor, so every action on the handle has a key; `openedFromKeyboard` says to return focus to the text when the menu closes. The handle hides while you type. It needs `defineBlockActions` from `@editor-components/extensions`.

Nothing here floats or positions itself. What floats (the toolbar over a selection, the `/` menu, the link at the cursor) comes as a hook with `open` and an `anchor`, the selection's or the trigger's box, for a popover of your own: Base UI's `Popover` takes it as `anchor`, and so does any Floating UI reference. `useBubbleMenu()` also returns `menuProps` to spread on the popover, so focus moving into it doesn't close it.

## Styling

Every part reads the tokens in `tokens.css`, CSS variables named `--editor-*`, with defaults for light and dark. Set a token on the editor or any ancestor to restyle what is inside it:

```css
.compact {
  --editor-font-size: 0.875rem;
  --editor-menu-radius: 4px;
  --editor-code-keyword: #7c3aed;
}
```

### Tailwind

Import `theme.css` after Tailwind and `tokens.css`. It adds a utility for each token:

```css
@import "tailwindcss";
@import "@editor-components/react/tokens.css";
@import "@editor-components/react/theme.css";
```

```tsx
<Toolbar.Root aria-label="Formatting" className="bg-editor-toolbar-background rounded-editor-toolbar shadow-editor-toolbar" />
```

### StyleX

`@editor-components/react/tokens.stylex` defines the same variables, with the same defaults, through `stylex.defineVars`. Read a token by its name:

```tsx
import * as stylex from "@stylexjs/stylex";
import { tokens } from "@editor-components/react/tokens.stylex";

const styles = stylex.create({
  toolbar: {
    backgroundColor: tokens["--editor-toolbar-background"],
    borderRadius: tokens["--editor-toolbar-radius"],
  },
});

<Toolbar.Root aria-label="Formatting" {...stylex.props(styles.toolbar)} />;
```

Override tokens with `stylex.createTheme(tokens, { ... })`. The file is generated from `tokens.css` and ships as TypeScript source for the StyleX compiler; `tokens.css` is not needed with it.

## Registry

Styled components are in a shadcn registry: `npx shadcn@latest add https://cdn.jsdelivr.net/npm/@editor-components/react/r/page-editor.json`. The items are `page-editor`, `message-composer`, `slash-menu`, `mention-menu`, `suggestion-popover`, `formatting-toolbar`, `link-popover`, `math-editor`, `code-language-menu` and `table-controls`; the floating ones are built on [Base UI](https://base-ui.com).

## License

MIT.
