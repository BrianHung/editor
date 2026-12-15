# @editor-components/math

Inline and block equations in TeX for `@editor-components/core`, rendered with [KaTeX](https://katex.org).

## Installation

```bash
npm install @editor-components/math
```

KaTeX comes with it, and is imported with the first equation drawn, in a chunk of its own. Import its stylesheet and fonts once, from your CSS or your app's entry:

```css
@import "@editor-components/math/katex.css";
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { defineMath } from "@editor-components/math";
import { defineMathViews, MathEditor, useMathEditor } from "@editor-components/math/react";
import { Popover } from "@base-ui/react/popover";
import { Editor } from "@editor-components/react";
import "@editor-components/math/katex.css";

const extension = union(defineBasicExtension(), defineMath(), defineMathViews());

function EquationPopover() {
  const { open, anchor, close } = useMathEditor();
  return (
    <Popover.Root open={open} onOpenChange={(next, { reason }) => !next && close({ focus: reason === "escape-key" })}>
      <Popover.Portal>
        <Popover.Positioner anchor={anchor} side="bottom" align="start" sideOffset={8}>
          <Popover.Popup aria-label="Equation" initialFocus={false} finalFocus={false}>
            <MathEditor.Input />
            <MathEditor.ErrorMessage />
            <MathEditor.Done />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function Page() {
  return (
    <Editor.Root extension={extension}>
      <Editor.Content />
      <EquationPopover />
    </Editor.Root>
  );
}
```

`defineMath({ edit })` says where an equation's TeX is edited:

- `"popover"` (the default): in a field anchored to the equation, the equation previewing as you type. The `/react` entry's `MathEditor` parts go in a popover of your own, as above.
- `"in-place"`: in the line itself. The source stands where the equation was while the cursor is in it, and a block equation previews under its source. No popover is needed.

`defineMath({ inline: false })` has block equations only: no `math_inline` node, no `$x^2$` rules, no ⌘⌥E and no "Inline equation" in `/` menus. It is for a host whose documents can't hold an inline node with text of its own (a CRDT that stores a line as text with marks). Dollars in a line stay text, pasted inline math comes in as its TeX, and with the Markdown rules `$x^2$` reads back as that text, dollars and all. The equations are one feature with one editing state, so it is an option of `defineMath` rather than a second extension; `defineMathViews()` draws whichever nodes the schema has.

```ts
const extension = union(defineBasicExtension(), defineMath({ inline: false }), defineMathViews());
```

| Input | Result |
|---|---|
| `$x^2$` or `$$x^2$$`, closed in a line | Inline equation |
| `$$` and a space, or Enter, on an empty line | Block equation, open for editing |
| Backspace right after either | The text back, as typed |
| ⌘⌥E | The selected text as an inline equation, or a new empty one: the named command `insertMathInline`. `insertMathInline.bind(["Mod-Shift-m"])` moves it, `insertMathInline.bind([])` takes it off. |
| Click, Enter on a selected equation, or an arrow key onto an inline one | Opens it, the cursor at the end it came in from (all of it selected on a click, in a popover) |

A dollar sign is a delimiter only where Markdown math reads one, so prose with prices stays prose: the opening `$` has no backslash, letter or digit before it and no space after it, the closing one no space or backslash before it, and neither is in code or after an open backtick. "It costs $5 and $10", `\$x$` and `` `$x$` `` stay text.

While an equation is open:

| Key | Inline | Block |
|---|---|---|
| Typing | Edits the source; the equation previews it | Same |
| Enter or Escape | Closes it, the cursor after | Closes it, the block selected |
| Shift-Enter | Closes it | A new line |
| ← at the start, → at the end | Leaves on that side | ↑ on the first line, ↓ on the last |
| ⌘Z, ⌘⇧Z | Undo and redo, in the editor's history | Same |
| Backspace in an empty source | Removes it | Turns it into an empty line |

Backspace right after an inline equation selects it, and a second one deletes it. An inline equation closed empty is removed. TeX that doesn't parse leaves the equation marked invalid (`data-invalid`, and the popover's `MathEditor.ErrorMessage` shows KaTeX's message) rather than throwing.

The nodes are `math_inline` and `math_block`, and their text is the TeX source, so typing, undo and collaboration work on characters: two people editing one equation merge. In HTML they are `<span data-node="math_inline">` and `<div data-node="math_block">` holding the source; pasted KaTeX, MathML and Wikipedia math come in as their TeX. Plain text on the clipboard has each whole equation in dollar signs (`$x^2$`, and `$$` lines around a block), as Markdown reads it. The specs, `mathInline` and `mathBlock`, are exported for a schema of your own.

Commands: `insertMathInline`, `insertMathBlock`, `openMathAt(pos, { select })` (`OpenMathOptions`: what of its source the cursor lands on, all of it by default, or `"start"` or `"end"`), `closeMath` (Escape), `closeMathTo(exit)` and `setMathSource(latex)`, which changes only the characters that differ. `mathEditingOf(state)` is the open equation (its position, source and mode), and `mathOpened` is the event of one opening in a popover, heard with `onEffect` or `useEffectListener`.

`@editor-components/math` has no React. The open equation has a node decoration with `data-editing` set to its mode, so any node view can show it.

The `/react` entry adds the KaTeX views, the popover's parts (`MathEditor.Input`, `.ErrorMessage`, `.Done`) and `useMathEditor()`, with `open` and an `anchor` for the popover you put them in. Base UI's is above; the registry's `math-editor` is the same, styled. The views are `[data-node=math_inline]` and `[data-node=math_block]` with `data-empty`, `data-editing` and `data-invalid`, and `data-loading` while KaTeX loads, when they show their source. Inside, `[data-slot=math-render]` is the rendered equation, with KaTeX's MathML for screen readers, and `[data-slot=math-source]` the source, shown only while edited in place. With nothing to render an equation holds a `[data-slot=math-placeholder]` ("New equation", "Add a TeX equation", "Invalid equation", or for a block KaTeX's message). For other words, wrap the editor in `<MathLabels.Provider value={…}>`.

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), add `defineMathMarkdown()` from `@editor-components/math/markdown`: equations are TeX between dollars, as GitHub writes them: `$x^2$` in a line, `$$` above and below a block. A `$` in text is escaped.

## License

MIT.
