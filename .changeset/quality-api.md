---
"@editor-components/core": minor
"@editor-components/react": minor
"@editor-components/markdown": minor
"@editor-components/table": minor
"@editor-components/media": minor
"@editor-components/embed": patch
"@editor-components/toc": minor
"@editor-components/emoji": minor
"@editor-components/page": minor
"@editor-components/find": patch
"@editor-components/code-highlights": minor
"@editor-components/extensions": patch
"@editor-components/review": patch
"@editor-components/block-selection": patch
"@editor-components/autocomplete": patch
---

Breaking: `TableControls.Root` takes `value`. `useMediaBlock()` reads the block a part is in (`useMediaBlockContext` is gone, `MediaBlock.Caption` takes no `nodeProps`, `UseMediaBlockOptions` is `MediaBlockOptions`); `useTableOfContents(options?)` reads the block its view draws. `useMediaToolbar` and `useMediaPicker` take `{ types }`. `useEmojiMenu` returns `UseEmojiMenu`. `renderToString(state, node, write)` takes the node. Core's `defineComponent` and `facets.components` are `facets.nodeComponents` and `facets.markComponents`, typed by a framework's `ComponentTypes`; `toggleMark` takes prosemirror-commands' options. Code highlights' themes are theme objects, not names. Page exports `PAGE_ATTR_NAMES`.
