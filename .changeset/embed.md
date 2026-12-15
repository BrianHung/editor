---
"@editor-components/embed": minor
---

First release. An `embed` node that frames a page in a sandboxed iframe and a `bookmark` node that shows a link as a card. The app passes its providers; the docs registry has recipes for common sites.

Breaking (API freeze, see `docs/api-freeze.md`): `pasteAs` and `PasteAs`, `EmbedPaste`, `parseEmbedURL`, `resolveEmbed` and `ResolvedEmbed` are no longer exported: paste a link as an embed or a bookmark with `pasteLinkAs` from `@editor-components/extensions/link`, and resolve one through the providers given to `defineEmbed`.
