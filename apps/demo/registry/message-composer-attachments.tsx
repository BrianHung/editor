"use client";

import { Composer as ComposerPrimitive } from "@editor-components/composer/react";
import { type ComponentProps, type ComponentRef, forwardRef, type ReactNode } from "react";
import { EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";

/**
 * The files going with the message, in a row that scrolls sideways: put it above the text. Drawn
 * only while there are any. From the start of the text, ← goes into it, and Backspace removes the
 * file there.
 */
export const Attachments = forwardRef<ComponentRef<typeof ComposerPrimitive.Attachments>, ComponentProps<typeof ComposerPrimitive.Attachments>>(
  function Attachments({ className, children, ...props }, ref) {
    return (
      <ComposerPrimitive.Attachments ref={ref} className={cn("-m-1 flex gap-2 overflow-x-auto p-1 [scrollbar-width:none]", className)} {...props}>
        {children ?? (() => <Attachment />)}
      </ComposerPrimitive.Attachments>
    );
  },
);

interface AttachmentCardProps extends ComponentProps<typeof ComposerPrimitive.Attachment> {
  /** Before the name, for a file that isn't an image: a file's tile by default; null for none. */
  icon?: ReactNode | undefined;
  /** Under the name: its size, or what else says what it is. */
  meta: ReactNode;
  /** A button of its own, after the name. */
  action?: ReactNode | undefined;
}

const FILE_TILE = (
  <span
    aria-hidden
    className="flex size-9 flex-none items-center justify-center rounded-[calc(var(--editor-attachment-radius)-4px)] bg-(--editor-background) text-(--editor-muted)"
  >
    <EditorIcons.file className="size-4" />
  </span>
);

/** A file's card in the tray, for `Attachment` and `PastedAttachment`: its preview, name, `meta`, progress, retry and remove. */
const AttachmentCard = forwardRef<ComponentRef<typeof ComposerPrimitive.Attachment>, AttachmentCardProps>(function AttachmentCard(
  { className, icon = FILE_TILE, meta, action, ...props },
  ref,
) {
  return (
    <ComposerPrimitive.Attachment
      ref={ref}
      className={cn(
        "group/attachment relative flex h-(--editor-attachment-size) flex-none items-center gap-2 rounded-editor-attachment border border-editor-attachment-border bg-editor-attachment-background text-left outline-none focus-visible:editor-focus-ring",
        "max-w-60 pr-3 pl-2 data-image:w-(--editor-attachment-size) data-image:max-w-none data-image:p-0",
        "data-[status=failed]:border-(--editor-error)",
        className,
      )}
      {...props}
    >
      <ComposerPrimitive.AttachmentPreview className="size-full rounded-[inherit] object-cover group-data-[status=uploading]/attachment:opacity-60">
        {icon}
      </ComposerPrimitive.AttachmentPreview>
      <span className="flex min-w-0 flex-col group-data-image/attachment:sr-only">
        <ComposerPrimitive.AttachmentName className="truncate font-medium text-[13px] leading-[18px]" />
        <span className="flex gap-1.5 text-(--editor-muted) text-[12px] leading-4">{meta}</span>
      </span>
      {action}
      <ComposerPrimitive.AttachmentProgress className="absolute inset-x-2 bottom-1.5 h-1 appearance-none overflow-hidden rounded-full bg-[light-dark(rgb(0_0_0/0.1),rgb(255_255_255/0.15))] [&::-moz-progress-bar]:bg-current [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-current" />
      <ComposerPrimitive.AttachmentRetry className="ml-1 font-medium text-(--editor-error) text-[12px] group-data-image/attachment:absolute group-data-image/attachment:inset-0 group-data-image/attachment:ml-0 group-data-image/attachment:rounded-[inherit] group-data-image/attachment:bg-[light-dark(rgb(255_255_255/0.6),rgb(0_0_0/0.5))]" />
      <ComposerPrimitive.AttachmentRemove className="absolute top-(--editor-attachment-remove-inset,-0.375rem) right-(--editor-attachment-remove-inset,-0.375rem) flex size-5 items-center justify-center rounded-full bg-(--editor-attachment-remove-background,var(--editor-foreground)) text-(--editor-attachment-remove-foreground,var(--editor-background)) opacity-0 outline-none focus-visible:opacity-100 focus-visible:editor-focus-ring group-hover/attachment:opacity-100 group-focus/attachment:opacity-100 [@media(hover:none)]:opacity-100">
        <EditorIcons.close className="size-2.5" />
      </ComposerPrimitive.AttachmentRemove>
    </ComposerPrimitive.Attachment>
  );
});

/**
 * One file in the tray: an image as its square thumbnail, any other file as a card with its name and
 * size. While it uploads, a bar along its bottom; failed, a red edge and Retry. Remove, its × at the
 * corner, shows on hover and focus, and always where there is no hover.
 */
export const Attachment = forwardRef<ComponentRef<typeof ComposerPrimitive.Attachment>, ComponentProps<typeof ComposerPrimitive.Attachment>>(
  function Attachment(props, ref) {
    return (
      <AttachmentCard
        ref={ref}
        meta={
          <>
            <ComposerPrimitive.AttachmentSize className="group-data-[status=failed]/attachment:hidden" />
            <ComposerPrimitive.AttachmentError className="text-(--editor-error)" />
          </>
        }
        {...props}
      />
    );
  },
);

export interface PastedAttachmentProps extends ComponentProps<typeof ComposerPrimitive.Attachment> {
  /** Before the name: a file's tile by default; null for none. */
  icon?: ReactNode | undefined;
  /** Under the name: "Pasted · N lines" by default. */
  meta?: ReactNode | undefined;
  /** After the name: Edit, which puts the text back, by default; a style's own (`ComposerPrimitive.AttachmentEdit`) in its place, or null for none. */
  action?: ReactNode | undefined;
}

/**
 * Text pasted into the tray (`definePasteAsAttachment`): named by its first line, "Pasted · 400
 * lines" under it, and Edit, which puts it back as text, on hover and focus. A style passes its own
 * `icon`, `meta` and `action` for its app's chip. Its words ("Pasted") are the app's, as the rest of
 * this block's are. Put it in `Attachments`' children for a pasted file:
 * `{(a) => (a.pasted ? <PastedAttachment /> : <Attachment />)}`.
 */
export const PastedAttachment = forwardRef<ComponentRef<typeof ComposerPrimitive.Attachment>, PastedAttachmentProps>(function PastedAttachment(
  { icon, meta, action, ...props },
  ref,
) {
  return (
    <AttachmentCard
      ref={ref}
      icon={icon}
      meta={
        meta ?? (
          <>
            Pasted ·
            <ComposerPrimitive.AttachmentLines />
          </>
        )
      }
      action={
        action !== undefined ? (
          action
        ) : (
          <ComposerPrimitive.AttachmentEdit className="ml-1 rounded-sm font-medium text-(--editor-muted) text-[12px] opacity-0 outline-none hover:text-(--editor-foreground) focus-visible:opacity-100 group-hover/attachment:opacity-100 group-focus/attachment:opacity-100 [@media(hover:none)]:opacity-100" />
        )
      }
      {...props}
    />
  );
});
