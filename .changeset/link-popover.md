---
"@editor-components/link-popover": minor
---

First release. Links' UI: `defineLinkPopover` owns the link editor's state and ⌘K (`openLinkEditor`, `closeLinkEditor`, `isLinkEditorOpen`, `linkPopoverOf`), with `LinkPopover` parts in `/react` to open, copy, edit or remove the link at the cursor, and `useLinkPreview` for a card that previews a link or mention.
