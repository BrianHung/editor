---
"@editor-components/core": minor
"@editor-components/react": minor
---

The default toolbar has what Notion's offers beside the marks: Equation (the selection as an inline equation, where the schema has equations), Clear formatting, and Comment.

- `clearFormatting()` in core takes the styles off the selection (bold, colors, code) and keeps what marks a range rather than a style, `inclusive: false` marks such as links and suggestions.
- `BubbleToolbar` takes `onComment(view)`, which shows Comment, in the comment mode too. `PageEditor` takes `onComment(view)` for the toolbar and for each block's menu, where the block's text is selected first; Copy link to block is there as before, from the page's block ids.
- `BlockMenuOptions.onComment` is also given the view: `(block, view)`.
- `ClearFormattingButton` and `EquationButton` are exported for toolbars of your own.
