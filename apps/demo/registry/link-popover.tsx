"use client";

import { Popover } from "@base-ui/react/popover";
import { LinkPopover as Parts, useLinkPopover } from "@editor-components/link-popover/react";
import { EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";

const button =
  "group inline-flex size-(--editor-toolbar-button-size) flex-none items-center justify-center rounded-editor-toolbar-button text-editor-menu-muted outline-none hover:bg-editor-toolbar-hover hover:text-editor-menu-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40";

/**
 * The link at the cursor, in a Base UI popover under it. With the cursor resting in a link it shows
 * where the link goes, with Copy, Edit and Remove; focus stays in the text, and Tab moves it in.
 * ⌘K, or Edit, shows a field for the href: Enter saves it, Escape goes back to the text. Styled by
 * the --editor-menu-* and --editor-toolbar-* tokens. Needs defineLink.
 */
export function LinkPopover({ className }: { className?: string }) {
  const link = useLinkPopover();
  return (
    <Parts.Provider value={link}>
      <Popover.Root
        open={link.open}
        onOpenChange={(next, { reason }) => {
          // Escape gives the text its focus back. A click elsewhere is left to the selection and
          // focus it moves, which close the popover when they leave the link.
          if (!next && reason === "escape-key") link.close();
        }}
      >
        <Popover.Portal>
          <Popover.Positioner
            anchor={link.anchor}
            side="bottom"
            align="start"
            sideOffset={6}
            collisionPadding={8}
            collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
            className="z-50"
          >
            <Popover.Popup
              {...link.popoverProps}
              aria-label={link.mode === "edit" ? "Edit link" : "Link"}
              initialFocus={false}
              finalFocus={false}
              className={cn(
                "flex w-[min(var(--available-width),22rem)] origin-(--transform-origin) items-center gap-1 outline-none",
                "rounded-editor-menu border border-editor-menu-border bg-editor-menu-background p-(--editor-toolbar-padding) text-editor-menu-foreground text-sm shadow-editor-menu",
                "transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0",
                className,
              )}
            >
              {link.mode === "edit" ? (
                <>
                  <Parts.Input className="h-7 min-w-0 flex-1 rounded-editor-toolbar-button bg-transparent px-1.5 text-base outline-none placeholder:text-editor-menu-muted data-invalid:text-destructive sm:text-sm" />
                  <EditorIcons.enter aria-hidden className="me-1.5 size-3.5 flex-none text-editor-menu-muted" />
                </>
              ) : (
                <>
                  <EditorIcons.open aria-hidden className="ms-1.5 size-3.5 flex-none text-editor-menu-muted" />
                  <Parts.Open className="min-w-0 flex-1 truncate rounded-editor-toolbar-button px-1 py-1 text-editor-link underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring" />
                  <Parts.Copy className={button}>
                    <EditorIcons.copy aria-hidden className="size-(--editor-toolbar-icon-size) group-data-copied:hidden" />
                    <EditorIcons.check aria-hidden className="hidden size-(--editor-toolbar-icon-size) group-data-copied:block" />
                  </Parts.Copy>
                  <Parts.Edit className={button}>
                    <EditorIcons.edit aria-hidden className="size-(--editor-toolbar-icon-size)" />
                  </Parts.Edit>
                  <Parts.Remove className={button}>
                    <EditorIcons.unlink aria-hidden className="size-(--editor-toolbar-icon-size)" />
                  </Parts.Remove>
                </>
              )}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </Parts.Provider>
  );
}
