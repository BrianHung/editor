# @editor-components/math

Inline and block equations in TeX for `@editor-components/core`, rendered with [KaTeX](https://katex.org).

## Installation

```bash
npm i @editor-components/math katex
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineMath } from "@editor-components/math";
import { defineMathViews, MathEditor } from "@editor-components/math/react";
import { Editor } from "@editor-components/react";
import "katex/dist/katex.min.css";

const extension = union(defineBasicExtension(), defineMath(), defineMathViews());

export function Page() {
  return (
    <Editor.Root extension={extension}>
      <Editor.Content />
      <MathEditor.Root>
        <MathEditor.Input />
        <MathEditor.Error />
        <MathEditor.Done />
      </MathEditor.Root>
    </Editor.Root>
  );
}
```

| Input | Result |
|---|---|
| `$$x^2$$` | Inline equation |
| `$$` and a space on an empty line | Block equation, open for editing |
| ⌘⇧E | The selected text as an inline equation |
| Click, or Enter on a selected equation | Opens it for editing |

While an equation is open, its draft previews in place; Enter commits (⌘Enter in a block), Escape cancels, and the edit is one undo step. Commands: `insertMathInline`, `insertMathBlock`, `openMath`, `setMathDraft`, `commitMath`, `cancelMath`. The nodes are `math_inline` and `math_block`, with the source in `attrs.latex`.

`@editor-components/math` has no React. The `/react` entry adds the KaTeX views (`data-math-inline`, `data-math-block`, with `data-empty`, `data-editing` and `data-invalid`) and the headless `MathEditor`, or `useMathEditor()` to build your own.

## License

MIT.
