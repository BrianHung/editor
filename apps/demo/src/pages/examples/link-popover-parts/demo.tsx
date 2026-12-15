import { Popover } from "@base-ui/react/popover";
import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { defineLinkPopover } from "@editor-components/link-popover";
import { LinkPopover, useLinkPopover } from "@editor-components/link-popover/react";
import { Editor, usePortalContainer } from "@editor-components/react";

const extension = union(defineBasicExtension(), defineLinkPopover());

const button = "rounded px-1.5 py-0.5 hover:bg-muted data-copied:text-green-600";

function LinkCard() {
  const link = useLinkPopover();
  const container = usePortalContainer();
  return (
    <LinkPopover.Root value={link}>
      <Popover.Root open={link.open} onOpenChange={(open, { reason }) => !open && reason === "escape-key" && link.close()}>
        <Popover.Portal container={container}>
          <Popover.Positioner anchor={link.anchor} side="bottom" align="start" sideOffset={6} className="z-50">
            <Popover.Popup
              {...link.popupProps}
              aria-label={link.mode === "edit" ? "Edit link" : "Link"}
              initialFocus={false}
              finalFocus={false}
              className="flex items-center gap-1 rounded-lg border bg-background p-1 text-sm shadow-md outline-none"
            >
              {link.mode === "edit" ? (
                <LinkPopover.Input
                  aria-label="Link"
                  placeholder="Paste a link"
                  className="w-56 rounded border px-2 py-0.5 outline-none data-invalid:border-red-500"
                />
              ) : (
                <>
                  <LinkPopover.Open className="max-w-48 truncate px-1 text-blue-600 underline">{link.href}</LinkPopover.Open>
                  <LinkPopover.Copy className={button}>Copy</LinkPopover.Copy>
                  <LinkPopover.Edit className={button}>Edit</LinkPopover.Edit>
                  <LinkPopover.Remove className={button}>Remove</LinkPopover.Remove>
                </>
              )}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </LinkPopover.Root>
  );
}

export function LinkPopoverPartsDemo() {
  return (
    <Editor.Root
      extension={extension}
      defaultContent='<p>Put the cursor in <a href="https://prosemirror.net">this link</a> for its actions, or select text and press ⌘K to add one.</p>'
    >
      <Editor.Content aria-label="Link popover parts demo" className="w-full max-w-xl rounded-lg border p-4 [&_a]:text-blue-600 [&_a]:underline" />
      <LinkCard />
    </Editor.Root>
  );
}
