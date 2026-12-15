---
"@editor-components/extensions": patch
"@editor-components/composer": patch
"@editor-components/code-highlights": patch
"@editor-components/link-popover": patch
"@editor-components/autocomplete": patch
"@editor-components/react": patch
---

Closer to Notion, Claude and ChatGPT. With `tabNests`, Tab on a list's first item moves it into the block above (a toggle, a quote, the last item of a list), joining a list of its kind there. A composer holding a block other than a paragraph (code, a quote) is multiline on one line, so code takes the box's own row. With `cssVariablesTheme`, each token's font style reads `--editor-code-<token>-font-style`, so a style can set italic comments. A link's preview card under the pointer waits while text over it is selected. `matchKeyword` is exported beside `matchLabel`. Cells in a cell selection get a tint (`--editor-table-selection`, defaulting to `--editor-block-selection`); the Notion style's dark code colors and the ChatGPT style's code colors are as measured, and the Claude and ChatGPT styles' composer caps scale with the window.
