---
"@editor-components/composer": minor
"@editor-components/react": patch
---

`Composer.Root` takes `menuAnchor`: what the `/`, `@` and `:` menus open against, `"caret"` (the default), `"box"` (the whole box, at its edge, as Slack's and Claude's do) or an element or anchor of the app's. `useComposer().menuAnchor` gives it to a menu for Base UI's `anchor` (null for the caret), and the box has `data-menu-anchor`. The registry's `MessageComposer` passes it to every menu inside through `MenuAnchor`, which now takes a virtual anchor as well as an element.
