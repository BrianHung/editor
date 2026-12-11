---
"@editor-components/math": minor
---

First release. Inline and block equations in TeX, rendered with KaTeX. An equation's source is its text, so typing, undo and concurrent edits merge by character. `defineMath({ edit })` edits it in a popover (the default) or in place; `$x^2$` and `$$x^2$$` make equations as Markdown reads them, and Backspace right after takes one back. ⌘⌥E is the named command `makeInlineMath`, rebound with `makeInlineMath.bind(keys)`. `./katex.css` is KaTeX's stylesheet; Markdown rules are in `/markdown`.

Breaking: removed `mathClipboardText`; copying an equation as plain text is built in.

`defineMath()` adds the `"math-block"` and `"math-inline"` block types to core's `blockTypes`, for `/` menus.

Breaking: commands that take no arguments are the command itself, as prosemirror-commands' are, not a function returning one: `insertMathBlock`, `insertMathInline` are now `Command` values, so write `insertMathBlock(state, dispatch)` and bind `insertMathBlock` in a keymap, not `insertMathBlock()`.
