---
"@editor-components/core": minor
"@editor-components/react": minor
"@editor-components/autocomplete": minor
"@editor-components/code-block": minor
"@editor-components/collaboration": minor
"@editor-components/columns": minor
"@editor-components/embed": minor
"@editor-components/extensions": minor
"@editor-components/math": minor
"@editor-components/media": minor
"@editor-components/mentions": minor
"@editor-components/mermaid": minor
"@editor-components/table-of-contents": minor
"@editor-components/toolbar": minor
---

Breaking (see `docs/api-freeze.md`): the packages ship no CSS. `styles.css`, `base.css` and `content.css` are gone; the editor sets what editing needs on its elements, so it works with no stylesheet. Style the text with `nodeAttributes` and `markAttributes` from core (classes by node or mark name, the view's only), and the parts with `className` and `style`, as values or functions of their state, and `render`, through `usePart` and `PartProps`. `Editor.Content`'s `unstyled` is removed. A part's own handler is skipped with `event.preventEditorHandler()`.
