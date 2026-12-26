---
"@editor-components/extensions": minor
---

- Shift-Tab on a line in a toggle's body, or any list item's, takes the blocks after it out beside it when the line can't hold them, rather than under a new bullet.
- `defineBlockquote({ enter: "leave" })` leaves the quote on Enter; `"continue"`, the default, keeps the line in it until an empty line.
- New entry `markdown-marks`: `defineMarkdownMarks({ delimiters? })` keeps `**`, `*`, `` ` `` and `~~` in sight around marked text, as decorations; the document and its Markdown are unchanged.
