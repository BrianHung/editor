---
"@editor-components/math": minor
---

First release. Inline and block equations in TeX, rendered with KaTeX, edited in a popover or in place; `$x^2$` and `$$x^2$$` input rules. Markdown rules in `/markdown`.

Breaking (API freeze, see `docs/api-freeze.md`): the named command `makeInlineMath` is `insertMathInline`, as the other insert commands are named; the editor's parts take `render`. `closeMath` and `closeMathTo(exit)` stay: a command with no arguments is a value.
