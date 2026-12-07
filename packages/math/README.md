# @editor-components/math

Inline and block equations in TeX for `@editor-components/core`, rendered with [KaTeX](https://katex.org).

## Installation

```bash
npm i @editor-components/math
```

KaTeX comes with it, and is imported with the first equation drawn, in a chunk of its own. Import its stylesheet and fonts once, from your CSS or your app's entry:

```css
@import "@editor-components/math/katex.css";
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineMath } from "@editor-components/math";
import { defineMathViews, MathEditor, useMathEditor } from "@editor-components/math/react";
import { Popover } from "@base-ui/react/popover";
import { Editor } from "@editor-components/react";
import "@editor-components/math/katex.css";

const extension = union(defineBasicExtension(), defineMath(), defineMathViews());

function EquationPopover() {
  const { open, anchor, close } = useMathEditor();
  return (
    <Popover.Root open={open} onOpenChange={(next, { reason }) => !next && close(reason === "escape-key")}>
      <Popover.Portal>
        <Popover.Positioner anchor={anchor} side="bottom" align="start" sideOffset={8}>
          <Popover.Popup aria-label="Equation" initialFocus={false} finalFocus={false}>
            <MathEditor.Input />
            <MathEditor.Error />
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

| Input | Result |
|---|---|
| `$$x^2$$` | Inline equation |
| `$$` and a space on an empty line | Block equation, open for editing |
| ⌘⌥E | The selected text as an inline equation, or a new empty one. `defineMath({ shortcut })` binds another key, or none with `null`. |
| Click, Enter on a selected equation, or an arrow key onto an inline one | Opens it, with its TeX selected, in an editable editor |

While an equation is open:

| Key | Inline | Block |
|---|---|---|
| Typing | Previews in place | Previews in place |
| Enter | Commits, cursor after it | Commits, block selected |
| Shift-Enter | New line | New line |
| Escape, or clicking away | Back as it was | Keeps the edit |
| ← at the start, → at the end | Leaves on that side | |

TeX that doesn't parse can't be committed: `Done` is `aria-disabled` and `Error` shows KaTeX's message. An inline equation left empty is removed. Each edit is one undo step.

Commands: `insertMathInline()`, `insertMathBlock()`, `openMath(pos)`, `setMathDraft(draft)`, `commitMath(exit?)`, `cancelMath(exit?)`, `closeMath()`. The nodes are `math_inline` and `math_block`, with the source in `attrs.latex`; their specs, `mathInline` and `mathBlock`, are exported for a schema of your own.

`@editor-components/math` has no React. The open equation is a plugin state (`mathEditing`) and a node decoration with `data-editing` and the draft in `data-math-draft`, so any node view can preview it. An equation stays open only while it is the selected node.

The `/react` entry adds the KaTeX views, the editor's parts (`MathEditor.Input`, `.Error`, `.Done`) and `useMathEditor()`, with `open` and an `anchor` for the popover you put them in. Base UI's is above; the registry's `math-editor` is the same, styled. The views are `[data-math-inline]` and `[data-math-block]` with `data-empty`, `data-editing` and `data-invalid`, and `data-loading` while KaTeX loads, when they show their source; with nothing to render they hold a `[data-slot=math-placeholder]` ("New equation", "Add a TeX equation", "Invalid equation", or for a block KaTeX's message). For other words, wrap the editor in `<MathLabels.Provider value={…}>`.

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), add `defineMathMarkdown()` from `@editor-components/math/markdown`: equations are TeX between dollars, as GitHub writes them: `$x^2$` in a line, `$$` above and below a block. A `$` in text is escaped.

## License

MIT.
