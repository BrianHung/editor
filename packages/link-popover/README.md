# @editor-components/link-popover

Links' interface for an `@editor-components/react` editor: a popover to open, copy, edit or remove the link at the cursor, and a card that previews a link or mention.

## Installation

```bash
npm install @editor-components/link-popover @editor-components/react @editor-components/core @editor-components/extensions react-aria
```

`react-aria` is a peer, so an app that already uses React Aria keeps one copy.

## Usage

Add `defineLinkPopover()` beside `defineLink()`, then build the popover from the hook and parts. With `LinkPreview` beside it, `defineLinkPopover({ atCursor: false })` opens the popover only to edit, and the pointer's card shows a link, one card at a time. That is how Notion's page works, and the registry's page editor: a cursor resting in a link opens nothing, a pointer resting on it opens the card (its address, Copy and Edit), and from the keyboard ⌘K opens the link's field, filled with its address.

```tsx
import { Popover } from "@base-ui/react/popover";
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { defineLinkPopover } from "@editor-components/link-popover";
import { LinkPopover, useLinkPopover } from "@editor-components/link-popover/react";
import { Editor } from "@editor-components/react";

const extension = union(defineBasicExtension(), defineLinkPopover());

function LinkMenu() {
  const link = useLinkPopover();
  return (
    <LinkPopover.Root value={link}>
      <Popover.Root open={link.open} onOpenChange={(open, { reason }) => !open && reason === "escape-key" && link.close()}>
        <Popover.Portal>
          <Popover.Positioner anchor={link.anchor} side="bottom" align="start">
            <Popover.Popup {...link.popupProps} initialFocus={false} finalFocus={false}>
              {link.mode === "edit" ? (
                <LinkPopover.Input />
              ) : (
                <>
                  <LinkPopover.Open />
                  <LinkPopover.Copy />
                  <LinkPopover.Edit />
                  <LinkPopover.Remove />
                </>
              )}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </LinkPopover.Root>
  );
}

export function App() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Select text and press ⌘K.</p>">
      <Editor.Content aria-label="Text" />
      <LinkMenu />
    </Editor.Root>
  );
}
```

## The popover

The popover has two modes. In `"view"` mode the cursor rests in a link, focus stays in the text, and Tab moves it into the popover. In `"edit"` mode the field has focus: Enter submits, and Escape returns focus to the text. ⌘K opens edit mode for the link at the cursor or for the selected text (the named command `editLink`); move it with `editLink.keys(["Mod-Shift-k"])`, or take it off with `editLink.keys([])`.

`useLinkPopover()` returns `open`, `mode`, `href`, `link`, `invalid`, `editable`, `anchor`, `setHref`, `submit`, `remove`, `edit`, `close` and `popupProps`. A submitted href is normalized (`example.com` becomes `https://example.com`); one that isn't a link, such as `javascript:`, is refused and sets `invalid`. `LinkPopover.Open` renders nothing for such an href.

The parts are `LinkPopover.Root`, `.Input`, `.Open`, `.Copy`, `.Edit` and `.Remove`. They're built on React Aria's `useTextField`, `useLink` and `useButton`, and render no styles. Replace their words with `<LinkPopoverLabels.Provider value={{ edit: "Modifier" }}>`.

The editor's state is plain ProseMirror: `isLinkEditorOpen(state)`, `openLinkEditor`, `closeLinkEditor` and `closeLinkPopover`. The editor closes when the selection moves or the text is edited here; another peer's edit keeps it open, as does one kept out of the undo history (`addToHistory: false`, an upload or a looked-up card arriving). A closed popover stays closed until the cursor moves to another link.

One part edits a link at a time. A selection toolbar that turns into the link's field adds `linkEditorHost.of("toolbar")` while it is mounted; `linkEditorOf(state)` then says `"toolbar"` for selected text being linked, and the popover steps aside: `useLinkPopover().open` stays false. A link the cursor rests in is always the popover's.

## The preview card

`useLinkPreview({ delay, closeDelay })` says when to show a card for a link or a mention, and for which. You choose what the card holds.

```tsx
const { open, target, pending, anchor, popupProps, close } = useLinkPreview();
```

- `target` is `{ kind: "link", href, text, from, to }` or `{ kind: "mention", id, mentionKind, label, pos }`, read from the document.
- `pending` is the target before the card opens, so its content can load during the delay.
- The card opens after the pointer rests on a link or mention for `delay` (500 ms), or the selection does: a selected mention, or the cursor in a link when the editor has no link popover. It switches at once between targets, and closes `closeDelay` (150 ms) after the pointer leaves. Typing closes a card the pointer opened; a card the selection opened follows the selection. Escape or `close()` closes either.
- Spread `popupProps` on the card, so the pointer can move onto it.

`previewTargetAt(view, element)` reads the target an element draws, without React.

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/link-popover` | `defineLinkPopover`, `linkPopoverOf`, `isLinkEditorOpen`, `linkEditorHost`, `LinkEditorHost`, `linkEditorOf`, `openLinkEditor`, `closeLinkEditor`, `closeLinkPopover`, `editLink`, `previewTargetAt`, `LinkPopoverOptions`, `LinkPopoverState`, `LinkPreviewTarget` |
| `@editor-components/link-popover/react` | `LinkPopover.*`, `useLinkPopover`, `useLinkPreview`, `LinkPopoverLabels`, `UseLinkPopover`, `UseLinkPreview`, `UseLinkPreviewOptions` |

## License

MIT.
