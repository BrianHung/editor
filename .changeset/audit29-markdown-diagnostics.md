---
"@editor-components/markdown": minor
"@editor-components/extensions": minor
"@editor-components/core": minor
---

Markdown reads back as it writes by construction: whitespace is moved out of exactly the marks whose delimiters would stand against it, to a fixed point, before writing and after reading (an emphasis ending inside a strike no longer drops the strike from the space after it). Emphasis, bold and strikethrough use a delimiter only where CommonMark reads it one way, and their HTML element otherwise (`delimiterFlanks`); `<s>`, `<del>` and `<strike>` read as strikethrough.

Breaking (API freeze, see `docs/api-freeze.md`): `DiagnosticCode` is `keyof DiagnosticCodes`, an interface of every code by the package that raises it, written by `check-diagnostics --write`; another package adds its own by declaration merging.
