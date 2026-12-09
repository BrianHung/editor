---
"@editor-components/extensions": minor
---

`defineTypography` does Tiptap's set: smart quotes and apostrophes (opening at the start of a block and after a space, bracket, quote, dash or line break), `...` …, `+/-` ±, `(c)` ©, `(r)` ®, `(tm)` ™ and `1/2` ½, `1/4` ¼, `3/4` ¾, beside the arrows, signs and `--` it had. Each group turns off with an option (`defineTypography({ quotes: false })`; `quotes`, `dashes`, `ellipsis`, `arrows`, `math`, `symbols`, `fractions`), and Backspace right after a replacement takes it back without `defineHistory` too. Never in code.
