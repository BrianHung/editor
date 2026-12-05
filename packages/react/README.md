# @editor-components/react

Unstyled, composable rich-text editor for React, on ProseMirror.

Parts and hooks over ProseMirror's own state and view, built on [react-prosemirror](https://github.com/handlewithcarecollective/react-prosemirror).

## Installation

The packages are in prerelease (`1.0.0-alpha`); the API can change between alphas.

```bash
npm i @editor-components/react @editor-components/core @editor-components/extensions
```

`prosemirror-model`, `prosemirror-state`, `prosemirror-view` and `prosemirror-tables` are peer dependencies.

## Usage

```tsx
"use client";

import { defineBasicExtension } from "@editor-components/extensions";
import { BubbleMenu, Editor, Toolbar } from "@editor-components/react";

const extension = defineBasicExtension();

export default function Page() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Hello</p>">
      <Editor.Content />
      <BubbleMenu>
        <Toolbar.Root aria-label="Formatting">
          <Toolbar.Mark mark="strong">Bold</Toolbar.Mark>
          <Toolbar.Block node="heading" attrs={{ level: 1 }}>Heading</Toolbar.Block>
        </Toolbar.Root>
      </BubbleMenu>
    </Editor.Root>
  );
}
```

`extension` and `defaultContent` are read on mount. `useEditorState(select, equal?)` re-renders a component only when its selected value changes. `useCommand()` runs a ProseMirror command on the view and returns focus to the text. `useExtension(extension)` adds plugins and keys while a component is mounted.

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/react` | `Editor.Root`, `Editor.Content`, `Toolbar.*`, `SuggestionMenu.*`, `BubbleMenu`, `useEditorState`, `useEditorView`, `useCommand`, `useExtension`, `useSuggestionMenu`, `shallowEqual` |
| `/tokens.css` | Design tokens (`--editor-*`), light and dark |
| `/content.css` | Typography for the document, at zero specificity |
| `/theme.css` | Tailwind v4 utilities for the tokens |
| `/shadcn.css` | The tokens from a shadcn/ui theme |

Parts render no styles. State is exposed as ARIA and `data-*` attributes: `data-active` on a pressed toolbar button, `data-highlighted` on a suggestion item, `data-side` on a floating menu.

`Toolbar` follows the WAI-ARIA toolbar pattern. `SuggestionMenu` is a listbox opened by a trigger character; focus stays in the text, and the editor gets `aria-controls` and `aria-activedescendant`.

Styled components are in a shadcn registry: `npx shadcn@latest add https://cdn.jsdelivr.net/npm/@editor-components/react/r/page-editor.json`. The items are `page-editor`, `message-composer`, `slash-menu`, `mention-menu` and `formatting-toolbar`.

## License

MIT.
