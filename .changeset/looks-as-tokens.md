---
"@editor-components/react": minor
"@editor-components/autocomplete": patch
"@editor-components/code-block": patch
"@editor-components/embed": patch
"@editor-components/extensions": patch
"@editor-components/math": patch
"@editor-components/media": patch
"@editor-components/mentions": patch
"@editor-components/message": patch
"@editor-components/table-of-contents": patch
---

The parts and the base styles read tokens for what a look changes: the parts' surfaces (popups, the toolbar, tooltips, menus, quiet buttons, switches, the outline, the message box, media), the page's text (links, code, mentions, the `/` chip, dividers, headings), and list markers that repeat past the third level. Each token defaults to the shadcn/ui variable or the value it replaces, so an editor without a look draws as before. `TokenSpec` gains `reads`, what a part reads while a token is unset. See `docs/api-freeze.md`, "Looks as tokens".
