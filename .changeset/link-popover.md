---
"@editor-components/link-popover": minor
---

First release. Links' UI: `defineLinkPopover` owns the link editor's state and the named command `editLink` (⌘K, rebound with `editLink.bind(keys)`; `openLinkEditor`, `closeLinkEditor`, `isLinkEditorOpen`, `linkPopoverOf`), with `LinkPopover` parts in `/react` to open, copy, edit or remove the link at the cursor, and `useLinkPreview` for a card that previews a link or mention.

Breaking: commands that take no arguments are the command itself, as prosemirror-commands' are, not a function returning one: `closeLinkEditor`, `closeLinkPopover`, `openLinkEditor` are now `Command` values, so write `closeLinkEditor(state, dispatch)` and bind `closeLinkEditor` in a keymap, not `closeLinkEditor()`.

The popover's state reads every effect of a transaction in order, so opening and closing the editor in one `sequence` leaves it closed and the link no longer dismissed. A mention is found by the schema's `mention` type, and its element is matched to its node through the view rather than by moving a position. `useLinkPreview` is a reducer over what shows and what rests: the link or mention under the pointer is read from the document as the pointer arrives, and its delays are effects of that state. Focus leaving both the text and the link editor closes the editor as it leaves.

Breaking: `useLinkPreview().popupProps.onPointerLeave` takes the pointer event: leaving the card for the text is the editor's to judge, leaving for anywhere else closes it after `closeDelay`.

Breaking: `defaultLinkPopoverLabels` is no longer exported. `LinkPopoverLabels` takes any of its words and keeps English for the rest: `<LinkPopoverLabels.Provider value={{ edit: "…" }}>`, with no spread of the defaults.

Breaking: `previewTargetOf` is no longer exported; `useLinkPreview` reads it, and `previewTargetAt(view, element)` stays.

Breaking: `closeLinkPopover` fails when nothing is open (no editor open, and no link at the cursor or one already closed), as a command that changes nothing should.

An untitled link mention's preview is named by its address, as its chip is.
