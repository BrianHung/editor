"use client";

import { Composer as ComposerPrimitive, ComposerLabels, useComposer } from "@editor-components/composer/react";
import { keepFocus } from "@editor-components/react";
import { type ComponentProps, type ComponentRef, forwardRef, type ReactElement, type ReactNode, useContext, useRef } from "react";
import { EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";

export interface MessageComposerSendProps extends ComponentProps<typeof ComposerPrimitive.Send> {
  /** In send's place while there is nothing to send: a voice button. */
  idle?: ReactNode | undefined;
}

const SEND =
  "inline-flex h-(--editor-send-size) min-w-(--editor-send-size) flex-none items-center justify-center rounded-editor-send bg-editor-send-background text-editor-send-foreground transition-transform duration-100 ease-out active:scale-[0.97]";

/**
 * Send, by the --editor-send-* tokens: an arrow in a circle, off while there's nothing to send.
 * An icon of yours (an `svg` alone) keeps the circle; anything else (`<Send>Save</Send>`,
 * `<Send>{t("save")}</Send>`) makes it as wide as its content. While a reply streams, `Stop` in its
 * place, with its look.
 */
export const Send = forwardRef<ComponentRef<typeof ComposerPrimitive.Send>, MessageComposerSendProps>(function Send(
  { className, idle, children, ...props },
  ref,
) {
  const { isEmpty, isStreaming } = useComposer();
  if (isStreaming) return <Stop ref={ref} className={className} />;
  if (idle && isEmpty) return idle;
  return (
    <ComposerPrimitive.Send
      ref={ref}
      className={cn(
        SEND,
        "disabled:bg-editor-send-disabled-background disabled:text-editor-send-disabled-foreground disabled:[display:var(--editor-send-disabled-display)]",
        "px-3 font-medium text-[13px] has-[>svg:only-child]:w-[var(--editor-send-width,var(--editor-send-size))] has-[>svg:only-child]:px-0",
        className,
      )}
      {...props}
    >
      {children ?? <EditorIcons.send className="size-(--editor-send-icon-size)" />}
    </ComposerPrimitive.Send>
  );
});

/** Stop, while a reply streams (`MessageComposer`'s `streaming`): a square in Send's circle, calling `onStop`. */
export const Stop = forwardRef<ComponentRef<typeof ComposerPrimitive.Stop>, ComponentProps<typeof ComposerPrimitive.Stop>>(function Stop(
  { className, children, ...props },
  ref,
) {
  return (
    <ComposerPrimitive.Stop ref={ref} className={cn(SEND, "w-[var(--editor-send-width,var(--editor-send-size))]", className)} {...props}>
      {children ?? <span aria-hidden className="size-[calc(var(--editor-send-icon-size)*0.75)] rounded-[2px] bg-current" />}
    </ComposerPrimitive.Stop>
  );
});

/** Cancel, while editing: a quiet button with its words. */
export const Cancel = forwardRef<ComponentRef<typeof ComposerPrimitive.Cancel>, ComponentProps<typeof ComposerPrimitive.Cancel>>(function Cancel(
  { className, ...props },
  ref,
) {
  return (
    <ComposerPrimitive.Cancel
      ref={ref}
      className={cn(
        "inline-flex h-(--editor-send-size) items-center rounded-editor-send px-2.5 font-medium text-(--editor-muted) text-[13px] hover:bg-(--editor-toolbar-hover) hover:text-(--editor-foreground)",
        className,
      )}
      {...props}
    />
  );
});

/**
 * A hidden file input whose files go to the box's tray, and what opens it: for an attach button or
 * a menu item of yours. Render `input` anywhere inside the box; `open` shows the system's picker.
 */
export function useFilePicker(): [open: () => void, input: ReactElement] {
  const { addFiles } = useComposer();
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
        addFiles(e.target.files ?? []);
        e.target.value = "";
      }}
    />,
  ];
}

/**
 * Attach, beside the text: a plus that opens the system's file picker, whose files go to the tray
 * (`useFilePicker`), drawn by the --editor-attach-* tokens. Named by `ComposerLabels`' `attach`, "Attach files" in English. Not there in a box
 * that takes no files (`defineComposer` without `attachments`).
 */
export const Attach = forwardRef<HTMLButtonElement, ComponentProps<"button">>(function Attach({ className, children, onClick, onMouseDown, ...props }, ref) {
  const [pick, input] = useFilePicker();
  const label = useContext(ComposerLabels).attach ?? "Attach files";
  const { canAttach } = useComposer();
  if (!canAttach) return null;
  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-label={label}
        className={cn(
          "inline-flex size-(--editor-send-size) flex-none items-center justify-center rounded-[var(--editor-attach-radius,var(--editor-send-radius))] bg-(--editor-attach-background) text-(--editor-muted) hover:bg-[var(--editor-attach-hover,var(--editor-toolbar-hover))] hover:text-(--editor-foreground)",
          className,
        )}
        {...props}
        onMouseDown={keepFocus(onMouseDown)}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) pick();
        }}
      >
        {children ?? <EditorIcons.plus className="size-4" />}
      </button>
      {input}
    </>
  );
});
