# @editor-components/math

Inline and block equations in TeX for `@editor-components/core`, rendered with [KaTeX](https://katex.org).

## Installation

```bash
npm install @editor-components/math
```

KaTeX is included. It loads in its own chunk when the first equation is drawn. Import its stylesheet and fonts once, from your CSS or your app's entry:

```css
@import "@editor-components/math/katex.css";
```

## Usage

```tsx
import { basicSetup } from "@editor-components/basic";
import { MathEditor, math } from "@editor-components/math/react";
import { Popover } from "@base-ui/react/popover";
import { Editor, usePopup } from "@editor-components/react";
import "@editor-components/math/katex.css";

const extension = [basicSetup(), math()];

function EquationPopover() {
  const { open, anchor, close } = usePopup(math.editor);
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
    <Editor.Root extensions={extension}>
      <Editor.Content />
      <EquationPopover />
    </Editor.Root>
  );
}
```

`math({ edit })` says where an equation's TeX is edited:

- `"popover"` (the default): in a field anchored to the equation, which previews as you type. Put the `MathEditor` parts from `/react` in your own popover, as above.
- `"in-place"`: in the line itself. While the cursor is in an equation, its source replaces it. A block equation previews under its source. No popover is needed.

`math({ inline: false })` has block equations only: no `math_inline` node, `$x^2$` rule, ⌘⌥E or "Inline equation" menu item. Use it when documents can't hold an inline node with its own text, such as a CRDT that stores a line as text with marks. Dollars in a line, pasted inline math and Markdown `$x^2$` all stay text.

```ts fragment
const extension = [basicSetup(), math({ inline: false })];
```

| Input | Result |
|---|---|
| `$x^2$` or `$$x^2$$`, closed in a line | Inline equation |
| `$$` and a space, or Enter, on an empty line | Block equation, open for editing |
| Backspace right after either | The text back, as typed |
| ⌘⌥E | The selected text as an inline equation, or a new empty one: the named command `math.insertInline`. `math.insertInline.keys(["Mod-Shift-m"])` moves it, `math.insertInline.keys([])` takes it off. |
| Click, Enter on a selected equation, or an arrow key onto an inline one | Opens it, the cursor at the end it came in from (all of it selected on a click, in a popover) |

A dollar sign is a delimiter only where Markdown math reads one, so prices stay text. The opening `$` has no backslash, letter or digit before it and no space after it. The closing `$` has no space or backslash before it. Neither is in code or after an open backtick. "It costs $5 and $10", `\$x$` and `` `$x$` `` stay text.

While an equation is open:

| Key | Inline | Block |
|---|---|---|
| Typing | Edits the source; the equation previews it | Same |
| Enter or Escape | Closes it, the cursor after | Closes it, the block selected |
| Shift-Enter | Closes it | A new line |
| ← at the start, → at the end | Leaves on that side | ↑ on the first line, ↓ on the last |
| ⌘Z, ⌘⇧Z | Undo and redo, in the editor's history | Same |
| Backspace in an empty source | Removes it | Turns it into an empty line |

Backspace right after an inline equation selects it, and a second Backspace deletes it. An inline equation closed empty is removed. TeX that doesn't parse marks the equation invalid instead of throwing: it gets `data-invalid`, and `MathEditor.ErrorMessage` shows KaTeX's message.

The nodes are `math_inline` and `math_block`. Their text is the TeX source, so two people editing one equation merge by character. In HTML they are `<span data-node="math-inline">` and `<div data-node="math-block">`. Pasted KaTeX, MathML and Wikipedia math arrive as TeX. Copied plain text wraps equations in dollar signs, as Markdown reads them. The node specs `mathInline` and `mathBlock` are exported for your own schema.

Commands: `math.insertInline`, `math.insertBlock`, `math.openAt(pos, { select })`, `math.close` (Escape), `math.closeTo(exit)` and `math.setLatex(latex)`. `select` (`OpenMathOptions`) is the whole source by default, or `"start"` or `"end"`. `math.editingOf(state)` returns the open equation's position, source and mode. `math.opened` is the event sent when an equation opens in a popover; listen with `effectListener` or `useEffectListener`.

`@editor-components/math` has no React. The open equation has a node decoration with `data-editing` set to its mode, so any node view can show it.

The `/react` entry has `math()` with the KaTeX views (`math.views` alone), the popover's parts (`MathEditor.Input`, `.ErrorMessage`, `.Done`), and `math.editor`, the open equation as a popup: `usePopup(math.editor)` returns `open`, the equation as `target` and an `anchor`. The registry's `math-editor` component is the example above, styled.

The views are `[data-node=math-inline]` and `[data-node=math-block]`, with `data-empty`, `data-editing`, `data-invalid`, and `data-loading` while KaTeX loads. Inside, `[data-slot=math-render]` is the equation, with MathML for screen readers, and `[data-slot=math-source]` is the source during in-place editing. An equation with nothing to render shows `[data-slot=math-placeholder]`. Its text is phrases, translated with core's `phrases` facet.

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), `math()` brings its Markdown rules (`math.markdown`). An equation is TeX between dollars: `$x^2$` in a line, `$$` above and below a block. A `$` in text is escaped.

## License

MIT.
