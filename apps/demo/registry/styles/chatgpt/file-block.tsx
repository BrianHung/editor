// chatgpt's copy of registry/file-block.tsx, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
"use client";

import { Field } from "@base-ui/react/field";
import { type BlockFile, file, MediaBlock, useMediaBlock } from "@editor-components/media/react";
import { mediaBlock } from "@editor-components/media";
import { type NodeViewComponentProps, useEditorView, usePhrase, usePopup } from "@editor-components/react";
import { type ComponentProps, type FormEvent, type Ref, useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { EditorIcons } from "@/lib/editor-icons";
import { EditorMenu, EditorMenuContent, EditorMenuGroup, EditorMenuItem, EditorMenuSeparator, EditorMenuTrigger } from "@/registry/styles/chatgpt/editor-menu";
import {
  MediaLinkForm,
  MediaPicker,
  MediaUploadButton,
  mediaButton,
  mediaPickerActions,
  mediaField,
  mediaPrimary,
  mediaSurface,
} from "@/registry/styles/chatgpt/media-controls";
import { Input } from "@/components/ui/input";
import { EditorPopoverContent, useFinalFocus } from "@/components/ui/editor-popover";
import { Popover } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** The file's name, in a field under its row: Enter saves, Escape leaves it as it was. */
function RenamePopover({
  file,
  open,
  onOpenChange,
  anchor,
}: {
  file: BlockFile;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchor: () => Element | null;
}) {
  const finalFocus = useFinalFocus();
  const [name, setName] = useState(file.name);
  const say = usePhrase();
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
      <EditorPopoverContent
        anchor={anchor}
        side="bottom"
        align="start"
        sideOffset={4}
        collisionPadding={8}
        data-slot="file-block-rename"
        aria-label={say("Rename file")}
        finalFocus={finalFocus}
        className={cn("block w-72 gap-0 p-2 font-sans text-sm", mediaSurface)}
      >
        <form className="flex items-center gap-2" onSubmit={submit}>
          <Field.Root className="flex-1">
            <Field.Label className="sr-only">{say("Name")}</Field.Label>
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
            {say("Save")}
          </Button>
        </form>
      </EditorPopoverContent>
    </Popover>
  );
}

/**
 * The ⋯ at the end of a file's row, shown while the pointer is on it: Download, View original,
 * Rename, Replace and Delete, in Editor Menu.
 */
function FileMenu({ anchor }: { anchor: () => Element | null }) {
  const block = useMediaBlock();
  const { file } = block;
  const [renaming, setRenaming] = useState(false);
  const say = usePhrase();
  if (!file || block.status !== "ready") return null;
  const external = !!file.href && /^https?:/i.test(file.href);
  return (
    <>
      <EditorMenu>
        <EditorMenuTrigger
          render={<Button variant="ghost" />}
          aria-label={say("Actions for $1", file.name)}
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
              {say("Download")}
            </EditorMenuItem>
            {external && (
              <EditorMenuItem icon={<EditorIcons.viewOriginal className="size-4" />} onClick={() => window.open(file.href, "_blank", "noopener,noreferrer")}>
                {say("View original")}
              </EditorMenuItem>
            )}
            {block.editable && (
              <>
                <EditorMenuItem icon={<EditorIcons.edit className="size-4" />} onClick={() => setRenaming(true)}>
                  {say("Rename")}
                </EditorMenuItem>
                <EditorMenuItem icon={<EditorIcons.replace className="size-4" />} onClick={() => block.setPickerOpen(true)}>
                  {say("Replace")}
                </EditorMenuItem>
              </>
            )}
          </EditorMenuGroup>
          {block.editable && (
            <>
              <EditorMenuSeparator />
              <EditorMenuItem icon={<EditorIcons.trash className="size-4" />} onClick={block.remove}>
                {say("Delete")}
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
 * drawn by the text's classes (editor-text.ts) in shadcn's variables.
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
export function FilePicker({ className, ...props }: Omit<ComponentProps<typeof MediaPicker>, "picker" | "label" | "tabs" | "width">) {
  const picker = usePopup(mediaBlock.picker("file"));
  const { submit, upload } = mediaPickerActions(useEditorView(), picker);
  const say = usePhrase();
  return (
    <MediaPicker
      picker={picker}
      label={say(picker.target?.replacing ? "Replace file" : "Add a file")}
      data-slot="file-block-picker"
      className={className}
      {...props}
      tabs={[
        { value: "upload", label: say("Upload"), content: <MediaUploadButton accept="" label={say("Choose a file")} onFile={upload} /> },
        {
          value: "link",
          label: say("Link"),
          content: (
            <MediaLinkForm
              placeholder={say("Paste a file link…")}
              submitLabel={say("Embed link")}
              hint={say("Works with a link to any file.")}
              error={say("Paste a link that starts with https://.")}
              onSubmit={submit}
            />
          ),
        },
      ]}
    />
  );
}

/** Draws the `file` block with `FileBlock`. Add with `file()`, and put `<FilePicker />` in the editor. */
export function fileBlock() {
  return file.views({ component: FileBlock });
}
