---
"@editor-components/math": minor
---

First release. Inline and block equations in TeX, rendered with KaTeX. An equation's source is its text, so typing, undo and concurrent edits merge by character. `defineMath({ edit })` edits it in a popover (the default) or in place; `$x^2$` and `$$x^2$$` make equations as Markdown reads them, and Backspace right after takes one back. ⌘⌥E is the named command `makeInlineMath`, rebound with `makeInlineMath.bind(keys)`. `./katex.css` is KaTeX's stylesheet; Markdown rules are in `/markdown`.

Breaking: removed `mathClipboardText`; copying an equation as plain text is built in.

`defineMath()` adds the `"math-block"` and `"math-inline"` block types to the `blockTypes` facet (`@editor-components/extensions/block-types`), for `/` menus.

`defineMath({ inline: false })` has block equations only: no `math_inline` node, `$x^2$` rules, ⌘⌥E or "Inline equation" block type, for a host that can't store an inline node with text (a CRDT that keeps a line as marked text).

Breaking: commands that take no arguments are the command itself, as prosemirror-commands' are, not a function returning one: `insertMathBlock`, `insertMathInline` are now `Command` values, so write `insertMathBlock(state, dispatch)` and bind `insertMathBlock` in a keymap, not `insertMathBlock()`.

Breaking: `closeMath` is a `Command` value (Escape), and `closeMathTo(exit)` closes with the cursor `"before"`, `"after"` or `"select"` (was `closeMath(exit?)`). `mathEscape`, which was the same command, is no longer exported.

Breaking: `MathEditor.Error` is `MathEditor.ErrorMessage`, so the module no longer shadows `Error`.

`setMathSource` asked without `dispatch` builds no transaction.

The equation field runs the editor's `undo`, `redo` and `deleteBackward` commands for ⌘Z, ⌘⇧Z, ⌘Y and Backspace in an empty field, rather than replaying the key event into the editor's key handlers.

KaTeX starts loading in an effect, not while a view renders, and its faces load in each document an equation is drawn in (an iframe's too), not only the first.

Breaking: `defaultMathLabels` is no longer exported. `MathLabels` takes any of its words and keeps English for the rest: `<MathLabels.Provider value={{ emptyBlock: "…" }}>`, with no spread of the defaults.

Breaking: `mathEditModeOf` is no longer exported.

Enter on a `$$` line, asked without `dispatch`, only answers: it builds the equation only when it runs.

Breaking: `setMathSource` fails on the source the equation has, rather than answering true with nothing to do.

Markdown: a displayed equation in a quote or list writes each line of its source with the quote's `> ` or the item's indent, so it reads back as the equation. An empty equation in a line writes nothing.
