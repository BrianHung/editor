---
"@editor-components/embed": minor
---

First release. An `embed` node that frames a page in a sandboxed iframe, and a `bookmark` node that shows a link as a card. The package names no site: the app passes its providers (`defineEmbed({ providers })`, each an `EmbedProvider`), and with none a pasted link is offered as a bookmark or a link only. The registry's `embed-provider-*` items (YouTube, Vimeo, Loom, Figma, CodePen, Google Maps, Spotify, X) and `embed-providers` are recipes to copy in. Saved HTML frames what the editor's providers make of each link, never a stored address. A pasted link offers Bookmark and Embed through the extensions' paste menu (`pasteAs(kind, link)`). Its Markdown rules are in `/markdown`.

Breaking: removed `isSafeEmbedSrc`; a frame's address is checked by `parseEmbedURL` and the schema.

`defineEmbed()` adds the `"embed"` block type to the `blockTypes` facet (`@editor-components/extensions/block-types`), for `/` menus.

Breaking: `insertEmbed(url)` needs its link. An empty embed waiting for one, its picker open, is media's `insertMedia("embed")`, what the `/` menu's Embed runs.

Breaking: no providers kept against the schema. The schema's `toDOM` writes an embed's link and box with no frame, and `embedSerializer(base, providers)` extends a `DOMSerializer` to frame each link as the given providers make it, for saved HTML: `getHTML(doc, { serializer: embedSerializer(DOMSerializer.fromSchema(state.schema), facetValue(state, embedProviders)) })`. Two editors on one schema each frame with their own providers.

Breaking: `resolveIn`, `isBookmarkPending` and `embedFrameAttrs` are no longer exported; the views reach them as `#internal`. Pasting a link as an embed builds its transaction directly.

Embed Markdown reads a width, height or alignment the schema refuses as the default, with media's `parseWidth`, `parseSize` and `parseAlign`.

The Markdown rule says which nodes it writes as containers (`containers`), so a container around them takes the longer fence.

Breaking: `defaultEmbedLabels` is no longer exported. `EmbedLabels` takes any of its words and keeps English for the rest: `<EmbedLabels.Provider value={{ addEmbed: "…" }}>`, with no spread of the defaults.

Breaking: `convertBlock` is no longer exported; `convertEmbed(to, pos)` is the command.

Markdown reads an embed's width and height as its HTML does, with media's `parseWidth` and `parseSize`: a width that isn't a number or a percentage is left out.

`pasteAs(kind, link)` asked without `dispatch` only answers, building the block only when it runs.

A bookmark's lookup settles in every mode: the card's fill is the editor's own write (`allowDocChange`), so the suggest, comment and view modes no longer drop it and leave the card loading.

A bookmark whose icon and picture both fail to load drops each once; one's failure no longer draws the other again, which loaded them in turn forever.

A bookmark's HTML keeps its title: one without a title writes its link in a `bookmark-url` slot, not as the title, so a pasted card that was never looked up is looked up, and an empty title stays empty.

Markdown: a bookmark's `image` and `icon` are read only as safe links (`parseEmbedURL`), as its HTML and a looked-up card read them.

`parseEmbedURL` refuses a relative path (`/logo.png`, `./i.png`), which it read as a domain (`https://logo.png/`). In Markdown, a bookmark's `image` and `icon` at a path are resolved against the bookmark's link; a card's pictures are drawn only from `https:` addresses.
