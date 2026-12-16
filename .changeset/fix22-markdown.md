---
"@editor-components/markdown": patch
---

Inline code inside bold, italic, a link or strikethrough no longer drops that mark from the rest of the span: the parser puts back the marks a mark's `excludes` dropped when it closes (prosemirror-markdown's `openMark` doesn't).
