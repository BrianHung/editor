"use client";

import { Field } from "@base-ui/react/field";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { defineFileViews, MediaBlock, type UseFileBlock, useFileBlock, useFilePicker } from "@editor-components/media/react";
import { type NodeViewComponentProps, usePortalContainer } from "@editor-components/react";
import { type FormEvent, type Ref, useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { EditorIcons } from "@/components/ui/editor-icons";
import { EditorMenu, EditorMenuContent, EditorMenuGroup, EditorMenuItem, EditorMenuSeparator, EditorMenuTrigger } from "@/components/ui/editor-menu";
import { MediaLinkForm, MediaPicker, MediaUploadButton, mediaButton, mediaField, mediaPrimary, mediaSurface } from "@/components/ui/media-controls";
import { Input } from "@/components/ui/input";
import { Popover } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** The file's name, in a field under its row: Enter saves, Escape leaves it as it was. */
function RenamePopover({
  file,
  open,
  onOpenChange,
  anchor,
}: {
  file: UseFileBlock;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchor: () => Element | null;
}) {
  const container = usePortalContainer();
  const [name, setName] = useState(file.name);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) file.rename(name.trim());
    onOpenChange(false);
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setName(file.name);
        onOpenChange(next);
      }}
    >
      <PopoverPrimitive.Portal container={container}>
        <PopoverPrimitive.Positioner anchor={anchor} side="bottom" align="start" sideOffset={4} collisionPadding={8} className="z-50">
          <PopoverPrimitive.Popup
            data-slot="file-rename"
            aria-label="Rename file"
            finalFocus={false}
            className={cn("w-72 p-2 font-editor text-sm", mediaSurface)}
          >
            <form className="flex items-center gap-2" onSubmit={submit}>
              <Field.Root className="flex-1">
                <Field.Label className="sr-only">Name</Field.Label>
                <Field.Control
                  render={<Input />}
                  ref={(input: HTMLInputElement | null) => {
                    input?.focus({ preventScroll: true });
                    input?.select();
                  }}
                  value={name}
                  onValueChange={setName}
                  className={mediaField}
                />
              </Field.Root>
              <Button type="submit" className={mediaPrimary}>
                Save
              </Button>
            </form>
          </PopoverPrimitive.Popup>
        </PopoverPrimitive.Positioner>
      </PopoverPrimitive.Portal>
    </Popover>
  );
}

/**
 * The ⋯ at the end of a file's row, shown while the pointer is on it: Download, View original,
 * Rename, Replace and Delete, in Editor Menu.
 */
function FileMenu({ anchor }: { anchor: () => Element | null }) {
  const file = useFileBlock();
  const [renaming, setRenaming] = useState(false);
  if (file.status !== "ready") return null;
  const external = !!file.href && /^https?:/i.test(file.href);
  return (
    <>
      <EditorMenu>
        <EditorMenuTrigger
          render={<Button variant="ghost" />}
          aria-label={`Actions for ${file.name}`}
          className={cn(
            mediaButton,
            "me-1 opacity-0 transition-opacity duration-100 focus-visible:opacity-100 data-popup-open:opacity-100 [[data-slot=media-frame]:hover_&]:opacity-100",
          )}
        >
          <EditorIcons.more className="size-3.5" />
        </EditorMenuTrigger>
        <EditorMenuContent align="end">
          <EditorMenuGroup>
            <EditorMenuItem icon={<EditorIcons.download className="size-4" />} onClick={file.download}>
              Download
            </EditorMenuItem>
            {external && (
              <EditorMenuItem icon={<EditorIcons.viewOriginal className="size-4" />} onClick={() => window.open(file.href, "_blank", "noopener,noreferrer")}>
                View original
              </EditorMenuItem>
            )}
            {file.editable && (
              <>
                <EditorMenuItem icon={<EditorIcons.edit className="size-4" />} onClick={() => setRenaming(true)}>
                  Rename
                </EditorMenuItem>
                <EditorMenuItem icon={<EditorIcons.replace className="size-4" />} onClick={file.replace}>
                  Replace
                </EditorMenuItem>
              </>
            )}
          </EditorMenuGroup>
          {file.editable && (
            <>
              <EditorMenuSeparator />
              <EditorMenuItem icon={<EditorIcons.trash className="size-4" />} onClick={file.remove}>
                Delete
              </EditorMenuItem>
            </>
          )}
        </EditorMenuContent>
      </EditorMenu>
      <RenamePopover file={file} open={renaming} onOpenChange={setRenaming} anchor={anchor} />
    </>
  );
}

/**
 * A file block: the file's icon, name and size in a row that downloads it (or opens it in a new tab),
 * with a ⋯ menu at its end; while it uploads, its progress; when that failed, Retry (Remove, for another peer's upload or one that didn't finish); with no file, a
 * button that opens its picker. On `@editor-components/media/react`'s hook and `MediaBlock`'s parts,
 * drawn by `@editor-components/media/styles.css` and the --editor-file-* tokens.
 */
export function FileBlock({ nodeProps: _, children: __, ref, ...props }: NodeViewComponentProps & { ref?: Ref<HTMLElement> | undefined }) {
  const frame = useRef<HTMLDivElement>(null);
  const anchor = useCallback(() => frame.current, []);
  return (
    <MediaBlock.Root {...props} ref={ref} fill>
      <MediaBlock.Frame ref={frame}>
        <MediaBlock.FileRow>
          <FileMenu anchor={anchor} />
        </MediaBlock.FileRow>
      </MediaBlock.Frame>
    </MediaBlock.Root>
  );
}

/** The picker of a file block waiting for a file (or one being replaced), flush under it: Upload, or a Link to the file. */
export function FilePicker({ className }: { className?: string | undefined }) {
  const picker = useFilePicker();
  return (
    <MediaPicker
      picker={picker}
      label={picker.replacing ? "Replace file" : "Add a file"}
      className={className}
      tabs={[
        { value: "upload", label: "Upload", content: <MediaUploadButton accept="" label="Choose a file" onFile={(file) => picker.upload(file)} /> },
        {
          value: "link",
          label: "Link",
          content: (
            <MediaLinkForm
              placeholder="Paste a file link…"
              submitLabel="Embed link"
              hint="Works with a link to any file."
              error="Paste a link that starts with https://."
              onSubmit={picker.submit}
            />
          ),
        },
      ]}
    />
  );
}

/** Draws the `file` block with `FileBlock`. Add with `defineFile()`, and put `<FilePicker />` in the editor. */
export function defineFileBlock() {
  return defineFileViews({ component: FileBlock });
}
