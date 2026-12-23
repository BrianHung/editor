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
const SEND = `${OWN_ICON_SIZE} h-(--editor-composer-button-size) min-w-(--editor-composer-button-size) flex-none rounded-[var(--editor-composer-send-radius,var(--editor-composer-button-radius,calc(infinity*1px)))] border-0 bg-editor-composer-send text-editor-composer-send-foreground transition-transform duration-100 ease-out hover:bg-editor-composer-send active:scale-[0.97] active:not-aria-[haspopup]:translate-y-0 cn-message-composer-buttons-send`;

/** A quiet button's hover over your ghost `Button`, in the toolbar's fill. */
const QUIET = "cn-message-composer-buttons-quiet text-muted-foreground hover:bg-editor-button-hover hover:text-foreground dark:hover:bg-editor-button-hover";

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
        "disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 disabled:[display:inline-flex]",
        "px-3 font-medium text-sm has-[>svg:only-child]:w-(--editor-composer-button-size) has-[>svg:only-child]:px-0",
        className,
      )}
      {...props}
    >
      {children ?? <EditorIcons.send className="cn-message-composer-buttons-send-icon size-(--editor-icon-size)" />}
    </ComposerPrimitive.Send>
  );
}

/** Stop, while a reply streams (`MessageComposer`'s `streaming`): a square in Send's circle, calling `onStop`. */
export function Stop({ className, children, ...props }: ComponentProps<typeof ComposerPrimitive.Stop>) {
  return (
    <ComposerPrimitive.Stop
      data-slot="message-composer-stop"
      render={<Button />}
      className={cn(SEND, "w-(--editor-composer-button-size) px-0", className)}
      {...props}
    >
      {children ?? <span aria-hidden className="cn-message-composer-buttons-stop size-[calc(var(--editor-icon-size)*0.75)] rounded-xs bg-current" />}
    </ComposerPrimitive.Stop>
  );
}

/** Cancel, while editing: your ghost `Button` with its words. */
export function Cancel({ className, ...props }: ComponentProps<typeof ComposerPrimitive.Cancel>) {
  return (
    <ComposerPrimitive.Cancel
      data-slot="message-composer-cancel"
      render={<Button variant="ghost" />}
      className={cn(
        "h-(--editor-composer-button-size) rounded-[var(--editor-composer-button-radius,calc(infinity*1px))] border-0 px-2.5 font-medium text-sm",
        QUIET,
        className,
      )}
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
          "size-(--editor-composer-button-size) flex-none rounded-[var(--editor-composer-button-radius,calc(infinity*1px))] border-0 bg-transparent hover:bg-editor-button-hover dark:hover:bg-editor-button-hover",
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
        {children ?? <EditorIcons.plus className="size-(--editor-icon-size-lg)" />}
      </Button>
      {input}
    </>
  );
}
