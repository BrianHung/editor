# @editor-components/link-popover

The link interface for an `@editor-components/react` editor. A popover opens, copies, edits or removes the link at the cursor. A card previews a link or mention.

## Installation

```bash
npm install @editor-components/link-popover @editor-components/react @editor-components/core @editor-components/extensions
```

The sample below puts the popover in Base UI's; any popover will do.

## Usage

Add `linkPopover()` beside `link()`, then build the popover from the hook and parts. With `LinkPreview` beside it, `linkPopover({ atCursor: false })` opens the popover only to edit, as in the registry's page editor. Hovering a link opens the card, with its address, Copy and Edit. ⌘K opens the link's field.

```tsx
import { Popover } from "@base-ui/react/popover";
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { linkPopover } from "@editor-components/link-popover";
import { LinkPopover, useLinkPopover } from "@editor-components/link-popover/react";
import { Editor } from "@editor-components/react";

const extension = union(basicSetup(), linkPopover());

function LinkMenu() {
  const link = useLinkPopover();
  return (
    <LinkPopover.Root value={link}>
      <Popover.Root open={link.open} onOpenChange={(open, { reason }) => !open && reason === "escape-key" && link.close()}>
        <Popover.Portal>
          <Popover.Positioner anchor={link.anchor} side="bottom" align="start">
            <Popover.Popup {...link.popupProps} initialFocus={false} finalFocus={false}>
              {link.editing ? (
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

The popover has two modes. In `"view"` mode the cursor is in a link and focus stays in the text; Tab moves focus into the popover. In `"edit"` mode the field has focus. Enter submits, and Escape returns focus to the text. ⌘K opens edit mode for the link at the cursor or the selected text. It is the named command `linkPopover.edit`. Rebind it with `linkPopover.edit.keys(["Mod-Shift-k"])`, or remove it with `linkPopover.edit.keys([])`.

`useLinkPopover()` returns `open`, `editing`, `href`, `link`, `invalid`, `editable`, `anchor`, `setHref`, `submit`, `remove`, `edit`, `close` and `popupProps`. A submitted href is normalized: `example.com` becomes `https://example.com`. An href that isn't a link, such as `javascript:`, is refused and sets `invalid`, and `LinkPopover.Open` renders nothing for it.

The parts are `LinkPopover.Root`, `.Input`, `.Open`, `.Copy`, `.Edit` and `.Remove`. They are built on Base UI's `useRender`, so each takes `render`. They render no styles. Their text is phrases, translated with core's `phrases` facet: `phrases.of({ "Edit link": "Modifier le lien" })`.

The link field's state is plain ProseMirror: `linkPopover.isEditorOpen(state)`, `linkPopover.openEditor`, `linkPopover.closeEditor` and `linkPopover.close`. The field closes when the selection moves or the text is edited locally, but not for another peer's edit or an `addToHistory: false` edit. A closed popover stays closed until the cursor moves to another link.

One part edits a link at a time. A selection toolbar that turns into the link's field adds `linkPopover.editorHost.of("toolbar")` while mounted. `linkPopover.editorOf(state)` then returns `"toolbar"` for selected text being linked, and `useLinkPopover().open` stays false. The popover always edits a link the cursor is in.

## The preview card

`useLinkPreview({ delay, closeDelay })` says when to show a card for a link or mention, and for which one. You choose what the card holds.

```tsx fragment
const { open, target, pending, anchor, popupProps, close } = useLinkPreview();
```

- `target` is `{ kind: "link", href, text, from, to }` or `{ kind: "mention", id, mentionKind, label, pos }`, read from the document.
- `pending` is the target before the card opens, so its content can load during the delay.
- The card opens after the pointer rests on a link or mention for `delay` (500 ms). A selected mention, or the cursor in a link when there is no link popover, also opens it. It closes `closeDelay` (150 ms) after the pointer leaves, or on typing. A card the selection opened follows the selection. Escape or `close()` closes either.
- Spread `popupProps` on the card, so the pointer can move onto it.

`linkPopover.previewTargetAt(view, element)` returns the target an element draws, without React.

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/link-popover` | `linkPopover`, `linkPopoverOf`, `linkPopover.isEditorOpen`, `linkPopover.editorHost`, `LinkEditorHost`, `linkPopover.editorOf`, `linkPopover.openEditor`, `linkPopover.closeEditor`, `linkPopover.close`, `linkPopover.edit`, `linkPopover.previewTargetAt`, `LinkPopoverOptions`, `LinkPopoverState`, `LinkPreviewTarget` |
| `@editor-components/link-popover/react` | `LinkPopover.*`, `useLinkPopover`, `useLinkPreview`, `UseLinkPopover`, `UseLinkPreview`, `UseLinkPreviewOptions` |

## License

MIT.
