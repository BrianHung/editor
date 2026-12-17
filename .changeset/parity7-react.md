---
"@editor-components/react": patch
---

Text the browser writes into the editor without a `beforeinput` (`document.execCommand`, autofill, some input methods) reaches the state, input rules included, and no longer breaks the next render.
