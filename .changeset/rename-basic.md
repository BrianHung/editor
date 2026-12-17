---
"@editor-components/basic": minor
---

Breaking (rename pass, see `docs/api-freeze.md`): `basicSetup()` replaces `defineBasicExtension(options)` and takes no options, as CodeMirror's `basicSetup`; `BasicExtension` and `BasicExtensionOptions` are gone. To change a feature's options, use flat lists, or leave one out, copy its features into your own code.
