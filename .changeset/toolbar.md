---
"@editor-components/toolbar": minor
---

First release. Headless toolbars whose buttons run commands and show what's on, and a toolbar over the selected text (`defineBubbleMenu()`, the named command `focusToolbar`, Alt+F10).

Breaking (API freeze, see `docs/api-freeze.md`): `dismissBubbleMenu` is `closeBubbleMenu`, as menus close; the parts take `render`.
