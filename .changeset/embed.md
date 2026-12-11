---
"@editor-components/embed": minor
---

First release. An `embed` node that frames a page in a sandboxed iframe, and a `bookmark` node that shows a link as a card. The package names no site: the app passes its providers (`defineEmbed({ providers })`, each an `EmbedProvider`), and with none a pasted link is offered as a bookmark or a link only. The registry's `embed-provider-*` items (YouTube, Vimeo, Loom, Figma, CodePen, Google Maps, Spotify, X) and `embed-providers` are recipes to copy in. Saved HTML frames what the editor's providers make of each link, never a stored address. A pasted link offers Bookmark and Embed through the extensions' paste menu (`pasteAs(kind, link)`). Its Markdown rules are in `/markdown`.

Breaking: removed `isSafeEmbedSrc`; a frame's address is checked by `parseEmbedURL` and the schema.

`defineEmbed()` adds the `"embed"` block type to core's `blockTypes`, for `/` menus.

Breaking: `insertEmbed(url)` needs its link. An empty embed waiting for one, its picker open, is media's `insertMedia("embed")`, what the `/` menu's Embed runs.
