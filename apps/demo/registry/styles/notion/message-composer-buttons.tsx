// notion's copy of registry/message-composer-buttons.tsx, written by `npm run build:styles` from it and registry/styles/notion.ts: edit those.
"use client";

import { Composer as ComposerPrimitive, useComposer } from "@editor-components/composer/react";
import { keepFocus, usePhrase } from "@editor-components/react";
import { type ComponentProps, type ReactElement, type ReactNode, useRef } from "react";
import { Button } from "@/components/ui/button";
import { EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";

export interface MessageComposerSendProps extends ComponentProps<typeof ComposerPrimitive.Send> {
  /** In send's place while there is nothing to send: a voice button. */
  idle?: ReactNode | undefined;
}

/** An icon of yours keeps its own size inside `Button`, which otherwise makes an unsized one 16px. */
const OWN_ICON_SIZE = "[&_svg:not([class*='size-'])]:size-auto";

/** Send's look over your shadcn `Button`: a 2rem circle filled `--primary`. */
const SEND = `${OWN_ICON_SIZE} h-8 min-w-8 flex-none rounded-full border-0 bg-primary text-primary-foreground transition-transform duration-100 ease-out hover:bg-primary active:scale-[0.97] active:not-aria-[haspopup]:translate-y-0 [[data-slot=comment-popover]_&]:h-5 [[data-slot=comment-popover]_&]:min-w-5 cn-message-composer-buttons-send`;

/** A quiet button's hover over your ghost `Button`, in the toolbar's fill. */
const QUIET = "text-muted-foreground hover:text-foreground hover:bg-muted dark:hover:bg-muted cn-message-composer-buttons-quiet";

/**
 * Send: an arrow in a circle, off while there's nothing to send.
 * An icon of yours (an `svg` alone) keeps the circle; anything else (`<Send>Save</Send>`,
 * `<Send>{t("save")}</Send>`) makes it as wide as its content. While a reply streams, `Stop` in its
 * place, with its look.
 */
export function Send({ className, idle, children, ...props }: MessageComposerSendProps) {
  const { empty, streaming } = useComposer();
  if (streaming) return <Stop className={className} ref={props.ref} />;
  if (idle && empty) return idle;
  return (
    <ComposerPrimitive.Send
      data-slot="message-composer-send"
      render={<Button />}
      className={cn(
        SEND,
        "disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 disabled:[display:inline-flex] [[data-slot=comment-popover]_&]:has-[>svg:only-child]:w-5 [&:where(.style-notion_[data-slot=comment-popover],_.style-notion_[data-slot=comment-popover]_*)]:disabled:bg-muted-foreground/40 dark:[&:where(.style-notion_[data-slot=comment-popover],_.style-notion_[data-slot=comment-popover]_*)]:disabled:bg-primary-foreground/25 [&:where(.style-notion_[data-slot=comment-popover],_.style-notion_[data-slot=comment-popover]_*)]:disabled:text-popover",
        "px-3 font-medium text-sm has-[>svg:only-child]:w-8 has-[>svg:only-child]:px-0",
        className,
      )}
      {...props}
    >
      {children ?? <EditorIcons.send className="size-4 [&:where(.style-notion_[data-slot=comment-popover],_.style-notion_[data-slot=comment-popover]_*)]:w-3 [&:where(.style-notion_[data-slot=comment-popover],_.style-notion_[data-slot=comment-popover]_*)]:h-3 cn-message-composer-buttons-send-icon" />}
    </ComposerPrimitive.Send>
  );
}

/** Stop, while a reply streams (`MessageComposer`'s `streaming`): a square in Send's circle, calling `onStop`. */
export function Stop({ className, children, ...props }: ComponentProps<typeof ComposerPrimitive.Stop>) {
  return (
    <ComposerPrimitive.Stop data-slot="message-composer-stop" render={<Button />} className={cn(SEND, "w-8 px-0 [[data-slot=comment-popover]_&]:w-5", className)} {...props}>
      {children ?? <span aria-hidden className="size-[calc(--spacing(4)*0.75)] rounded-xs bg-current [&:where(.style-notion_[data-slot=comment-popover],_.style-notion_[data-slot=comment-popover]_*)]:w-[calc(12px_*_0.75)] [&:where(.style-notion_[data-slot=comment-popover],_.style-notion_[data-slot=comment-popover]_*)]:h-[calc(12px_*_0.75)] cn-message-composer-buttons-stop" />}
    </ComposerPrimitive.Stop>
  );
}

/** Cancel, while editing: your ghost `Button` with its words. */
export function Cancel({ className, ...props }: ComponentProps<typeof ComposerPrimitive.Cancel>) {
  return (
    <ComposerPrimitive.Cancel
      data-slot="message-composer-cancel"
      render={<Button variant="ghost" />}
      className={cn("h-8 rounded-full border-0 px-2.5 font-medium text-sm [[data-slot=comment-popover]_&]:h-5", QUIET, className)}
      {...props}
    />
  );
}

/**
 * A hidden file input whose files go to the box's tray, and what opens it: for an attach button or
 * a menu item of yours. Render `input` anywhere inside the box; `open` shows the system's picker.
 */
export function useFilePicker(): [open: () => void, input: ReactElement] {
  const { addAttachments } = useComposer();
  const input = useRef<HTMLInputElement>(null);
  return [
    () => input.current?.click(),
    <input
      key="file-picker"
      ref={input}
      type="file"
      multiple
      hidden
      onChange={(e) => {
        addAttachments(e.target.files ?? []);
        e.target.value = "";
      }}
    />,
  ];
}

/**
 * Attach, beside the text: a plus that opens the system's file picker, whose files go to the tray
 * (`useFilePicker`), over your ghost `Button`. Named "Attach files", a phrase. Not there in a box
 * that takes no files (`composer` without `attachments`).
 */
export function Attach({ className, children, onClick, onMouseDown, ...props }: ComponentProps<typeof Button>) {
  const [pick, input] = useFilePicker();
  const label = usePhrase()("Attach files");
  const { canAttach } = useComposer();
  if (!canAttach) return null;
  return (
    <>
      <Button
        data-slot="message-composer-attach"
        variant="ghost"
        size="icon"
        aria-label={label}
        className={cn(
          OWN_ICON_SIZE,
          "size-8 flex-none rounded-full border-0 bg-transparent hover:bg-muted dark:hover:bg-muted [[data-slot=comment-popover]_&]:size-5",
          "text-muted-foreground hover:text-foreground",
          className,
        )}
        {...props}
        onMouseDown={keepFocus(onMouseDown)}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) pick();
        }}
      >
        {children ?? <EditorIcons.plus className="size-5" />}
      </Button>
      {input}
    </>
  );
}
