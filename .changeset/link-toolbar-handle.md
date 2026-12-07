---
"@editor-components/link-popover": minor
"@editor-components/toolbar": minor
"@editor-components/block-handle": minor
"@editor-components/extensions": minor
---

Links' UI is one package: `link-popover` owns the link editor's state and ⌘K (`defineLinkPopover`, `openLinkEditor`, `closeLinkEditor`, `isLinkEditorOpen`, which leave `extensions`), and `useLinkPreview` replaces `@editor-components/hover-preview`. The toolbar, the block handle and the link popover each have a root `define*` that owns their state and keys (`defineBubbleMenu({ focusKey })`, `defineBlockHandle({ menuKey })`); the block handle follows its block through another peer's edit; `LinkPopover.Provider` is `LinkPopover.Root`; and the `BUBBLE_MENU_PART` and `BLOCK_HANDLE_PART` attributes are gone, replaced by `popupProps` and `partProps`.
