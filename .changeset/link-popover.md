---
"@editor-components/link-popover": minor
---

First release. Links' UI: `defineLinkPopover` owns the link editor's state and the named command `editLink` (⌘K, rebound with `editLink.bind(keys)`; `openLinkEditor`, `closeLinkEditor`, `isLinkEditorOpen`, `linkPopoverOf`), with `LinkPopover` parts in `/react` to open, copy, edit or remove the link at the cursor, and `useLinkPreview` for a card that previews a link or mention.

Breaking: commands that take no arguments are the command itself, as prosemirror-commands' are, not a function returning one: `closeLinkEditor`, `closeLinkPopover`, `openLinkEditor` are now `Command` values, so write `closeLinkEditor(state, dispatch)` and bind `closeLinkEditor` in a keymap, not `closeLinkEditor()`.
