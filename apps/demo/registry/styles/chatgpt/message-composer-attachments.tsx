// chatgpt's copy of registry/message-composer-attachments.tsx, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
"use client";

import { Composer as ComposerPrimitive } from "@editor-components/composer/react";
import type { ComponentProps, ReactNode } from "react";
import { EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";

/**
 * The files going with the message, in a row that scrolls sideways: put it above the text. Drawn
 * only while there are any. From the start of the text, ← goes into it, and Backspace removes the
 * file there.
 */
export function Attachments({ className, children, ...props }: ComponentProps<typeof ComposerPrimitive.Attachments>) {
  return (
    <ComposerPrimitive.Attachments
      data-slot="message-composer-attachments"
      className={cn("-m-1 flex gap-2 overflow-x-auto p-1 [scrollbar-width:none]", className)}
      {...props}
    >
      {children ?? (() => <Attachment />)}
    </ComposerPrimitive.Attachments>
  );
}

interface AttachmentCardProps extends ComponentProps<typeof ComposerPrimitive.Attachment> {
  /** Before the name, for a file that isn't an image: a file's tile by default; null for none. */
  icon?: ReactNode | undefined;
  /** Under the name: its size, or what else says what it is. */
  meta: ReactNode;
  /** A button of its own, after the name. */
  action?: ReactNode | undefined;
}

const FILE_TILE = (
  <span aria-hidden className="flex size-9 flex-none items-center justify-center rounded-sm text-muted-foreground [&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:rounded-[calc(14px_-_4px)] cn-message-composer-attachments-file-tile">
    <EditorIcons.file className="size-4" />
  </span>
);

/** A file's card in the tray, for `Attachment` and `PastedAttachment`: its preview, name, `meta`, progress, retry and remove. */
function AttachmentCard({ className, icon = FILE_TILE, meta, action, ...props }: AttachmentCardProps) {
  return (
    <ComposerPrimitive.Attachment
      className={cn(
        "group/attachment relative flex h-14 flex-none items-center gap-2 rounded-lg border border-border bg-muted text-left outline-none focus-visible:editor-focus-ring [&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:h-15 [&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:rounded-[14px] [&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:bg-muted/47.5 [&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:data-image:w-15 cn-message-composer-attachments-attachment",
        "cn-message-composer-attachments-attachment-attachment-size max-w-60 pr-3 pl-2 data-image:w-14 data-image:max-w-none data-image:p-0",
        "cn-message-composer-attachments-attachment-error data-[status=failed]:border-destructive",
        className,
      )}
      {...props}
    >
      <ComposerPrimitive.AttachmentPreview className="size-full rounded-[inherit] object-cover group-data-[status=uploading]/attachment:opacity-60">
        {icon}
      </ComposerPrimitive.AttachmentPreview>
      <span className="flex min-w-0 flex-col group-data-image/attachment:sr-only">
        <ComposerPrimitive.AttachmentName className="truncate font-medium text-sm leading-4.5" />
        <span className="cn-message-composer-attachments-attachment-card flex gap-1.5 text-muted-foreground text-xs">{meta}</span>
      </span>
      {action}
      <ComposerPrimitive.AttachmentProgress className="absolute inset-x-2 bottom-1.5 h-1 appearance-none overflow-hidden rounded-full bg-foreground/10 [&::-moz-progress-bar]:bg-current [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-current" />
      <ComposerPrimitive.AttachmentRetry className="cn-message-composer-attachments-attachment-retry ml-1 font-medium text-destructive text-xs group-data-image/attachment:absolute group-data-image/attachment:inset-0 group-data-image/attachment:ml-0 group-data-image/attachment:rounded-[inherit] group-data-image/attachment:bg-background/60" />
      <ComposerPrimitive.AttachmentRemove className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-foreground opacity-0 outline-none focus-visible:opacity-100 focus-visible:editor-focus-ring group-hover/attachment:opacity-100 group-focus/attachment:opacity-100 [@media(hover:none)]:opacity-100 [&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:top-1.5 [&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:right-1.5 [&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:bg-foreground/68 [&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:text-popover dark:[&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:text-black cn-message-composer-attachments-attachment-remove">
        <EditorIcons.close className="size-3.5" />
      </ComposerPrimitive.AttachmentRemove>
    </ComposerPrimitive.Attachment>
  );
}

/**
 * One file in the tray: an image as its square thumbnail, any other file as a card with its name and
 * size. While it uploads, a bar along its bottom; failed, a red edge and Retry. Remove, its × at the
 * corner, shows on hover and focus, and always where there is no hover.
 */
export function Attachment({ className, ...props }: ComponentProps<typeof ComposerPrimitive.Attachment>) {
  return (
    <AttachmentCard
      className={className}
      meta={
        <>
          <ComposerPrimitive.AttachmentSize className="group-data-[status=failed]/attachment:hidden" />
          <ComposerPrimitive.AttachmentError className="cn-message-composer-attachments-attachment-error-error text-destructive" />
        </>
      }
      {...props}
    />
  );
}

export interface PastedAttachmentProps extends ComponentProps<typeof ComposerPrimitive.Attachment> {
  /** Before the name: a file's tile by default; null for none. */
  icon?: ReactNode | undefined;
  /** Under the name: "Pasted · N lines" by default. */
  meta?: ReactNode | undefined;
  /** After the name: Edit, which puts the text back, by default; a style's own (`ComposerPrimitive.AttachmentEdit`) in its place, or null for none. */
  action?: ReactNode | undefined;
}

/**
 * Text pasted into the tray (`pasteAsAttachment`): named by its first line, "Pasted · 400
 * lines" under it, and Edit, which puts it back as text, on hover and focus. A style passes its own
 * `icon`, `meta` and `action` for its app's chip. Its words ("Pasted") are the app's, as the rest of
 * this block's are. Put it in `Attachments`' children for a pasted file:
 * `{(a) => (a.pasted ? <PastedAttachment /> : <Attachment />)}`.
 */
export function PastedAttachment({ className, icon, meta, action, ...props }: PastedAttachmentProps) {
  return (
    <AttachmentCard
      className={className}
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
          <ComposerPrimitive.AttachmentEdit className="cn-message-composer-attachments-attachment-edit ml-1 rounded-sm font-medium text-muted-foreground text-xs opacity-0 outline-none hover:text-foreground focus-visible:opacity-100 group-hover/attachment:opacity-100 group-focus/attachment:opacity-100 [@media(hover:none)]:opacity-100" />
        )
      }
      {...props}
    />
  );
}
