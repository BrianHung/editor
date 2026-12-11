import { type Attachment as AttachmentValue, attachmentsOf, removeAttachment, retryAttachment, uploadProgressOf } from "@editor-components/composer";
import { defineKeymap, Priority, withPriority } from "@editor-components/core";
import { formatFileSize } from "@editor-components/media";
import { useEditorState, useEditorView, useExtension } from "@editor-components/react";
import { type Command, Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import {
  type ComponentPropsWithoutRef,
  createContext,
  forwardRef,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { ComposerLabels } from "./labels";

const items = (tray: HTMLElement | null) => [...(tray?.querySelectorAll<HTMLElement>("[data-slot=composer-attachment]") ?? [])];

/** Back to the text, the caret at its start: where the arrows left it for the tray. */
function toText(view: EditorView) {
  view.dispatch(view.state.tr.setSelection(Selection.atStart(view.state.doc)));
  view.focus();
}

/** The caret at the very start of the text: an arrow back from there goes into the tray. */
const atStart = (state: EditorView["state"]) => state.selection.empty && state.selection.from === Selection.atStart(state.doc).from;

/** Props for `Composer.Attachments`. */
export interface AttachmentsProps extends Omit<ComponentPropsWithoutRef<"div">, "children"> {
  /** Each file's item; a `Composer.Attachment` with its preview, name, size, progress, error and remove by default. */
  children?: (attachment: AttachmentValue) => ReactNode;
}

/**
 * The tray: the files that go with the message, as a list, drawn only while there are any. From the
 * start of the text, ← or ↑ goes into it, to the last file; in it the arrows, Home and End move
 * between the files, Backspace or Delete removes one, and → past the last, or Escape, goes back to
 * the text. Each item is a `Composer.Attachment`.
 */
export const Attachments = forwardRef<HTMLDivElement, AttachmentsProps>(function Attachments({ children, onKeyDown, ...props }, ref) {
  const view = useEditorView();
  const labels = useContext(ComposerLabels);
  const attachments = useEditorState(attachmentsOf);
  // Read by the keys, which are made once.
  const tray = useRef<HTMLDivElement | null>(null);
  const trayRef = useCallback(
    (node: HTMLDivElement | null) => {
      tray.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );
  const [keys] = useState(() => {
    const intoTray: Command = (state, dispatch) => {
      const last = items(tray.current).at(-1);
      if (!last || !atStart(state)) return false;
      if (dispatch) last.focus();
      return true;
    };
    return withPriority(defineKeymap({ ArrowLeft: intoTray, ArrowUp: intoTray }), Priority.high);
  });
  useExtension(keys);

  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);
    const all = items(tray.current);
    const item = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>("[data-slot=composer-attachment]") : null;
    const at = item ? all.indexOf(item) : -1;
    // Keys on an item, not on its buttons.
    if (event.defaultPrevented || !view || at < 0 || event.target !== item) return;
    const go = (to: number) => (to >= all.length ? toText(view) : all[Math.max(0, to)]?.focus());
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowUp":
        go(at - 1);
        break;
      case "ArrowRight":
      case "ArrowDown":
        go(at + 1);
        break;
      case "Home":
        go(0);
        break;
      case "End":
        go(all.length - 1);
        break;
      case "Escape":
        toText(view);
        break;
      case "Backspace":
      case "Delete": {
        const id = item.dataset.id;
        if (!id) return;
        // The one before takes focus, else the one after, else the text.
        const next = all[at - 1] ?? all[at + 1];
        removeAttachment(id)(view.state, view.dispatch);
        if (next) next.focus();
        else toText(view);
        break;
      }
      default:
        return;
    }
    event.preventDefault();
  };

  if (!attachments.length) return null;
  return (
    <div role="list" aria-label={labels.attachments} data-slot="composer-attachments" {...props} ref={trayRef} onKeyDown={keyDown}>
      {attachments.map((attachment) =>
        children ? (
          <AttachmentContext.Provider key={attachment.id} value={attachment}>
            {children(attachment)}
          </AttachmentContext.Provider>
        ) : (
          <Attachment key={attachment.id} attachment={attachment} />
        ),
      )}
    </div>
  );
});

const AttachmentContext = createContext<AttachmentValue | null>(null);

/** What `useAttachment` returns. */
export interface UseAttachment {
  attachment: AttachmentValue;
  /** The file's name. */
  name: string;
  /** Its size as people read it: `24.5 KB`. */
  size: string;
  /** Take it out of the tray. */
  remove(): void;
  /** Upload it again, after a failed upload. */
  retry(): void;
}

/** The file of the `Composer.Attachment` it is in, and what can be done to it: for a part of your own. */
export function useAttachment(): UseAttachment {
  const attachment = useContext(AttachmentContext);
  if (!attachment) throw new Error("useAttachment: call it inside a Composer.Attachment.");
  const view = useEditorView();
  return useMemo(
    () => ({
      attachment,
      name: attachment.file.name,
      size: formatFileSize(attachment.file.size),
      remove: () => {
        if (!view) return;
        removeAttachment(attachment.id)(view.state, view.dispatch);
        view.focus();
      },
      retry: () => {
        if (view) retryAttachment(attachment.id)(view.state, view.dispatch);
      },
    }),
    [attachment, view],
  );
}

/** Props for `Composer.Attachment`. */
export interface AttachmentProps extends ComponentPropsWithoutRef<"div"> {
  /** Its file. Inside `Composer.Attachments`' children function, the file that call was given. */
  attachment?: AttachmentValue;
}

/**
 * One file in the tray: a list item the arrows focus, named by the file. `data-status` is
 * `uploading`, `failed` or `done`, and `data-image` is set when it has a preview. Without children,
 * its preview, name, size, progress, error, retry and remove.
 */
export const Attachment = forwardRef<HTMLDivElement, AttachmentProps>(function Attachment({ attachment: given, children, ...props }, ref) {
  const inherited = useContext(AttachmentContext);
  const attachment = given ?? inherited;
  if (!attachment) throw new Error("Composer.Attachment: give it an attachment, or put it inside Composer.Attachments.");
  return (
    <AttachmentContext.Provider value={attachment}>
      <div
        role="listitem"
        tabIndex={-1}
        aria-label={attachment.file.name}
        aria-busy={attachment.status === "uploading" || undefined}
        data-slot="composer-attachment"
        data-id={attachment.id}
        data-status={attachment.status}
        data-image={attachment.preview ? "" : undefined}
        {...props}
        ref={ref}
      >
        {children ?? (
          <>
            <AttachmentPreview />
            <AttachmentName />
            <AttachmentSize />
            <AttachmentProgress />
            <AttachmentError />
            <AttachmentRetry />
            <AttachmentRemove />
          </>
        )}
      </div>
    </AttachmentContext.Provider>
  );
});

/** An image's thumbnail, from its preview; nothing for other files, unless given children to show instead (an icon). */
export const AttachmentPreview = forwardRef<HTMLImageElement, ComponentPropsWithoutRef<"img"> & { children?: ReactNode }>(function AttachmentPreview(
  { children, ...props },
  ref,
) {
  const { attachment } = useAttachment();
  if (!attachment.preview) return children ?? null;
  return <img alt="" data-slot="composer-attachment-preview" src={attachment.preview} draggable={false} {...props} ref={ref} />;
});

/** The file's name. */
export const AttachmentName = forwardRef<HTMLSpanElement, ComponentPropsWithoutRef<"span">>(function AttachmentName(props, ref) {
  const { name } = useAttachment();
  return (
    <span data-slot="composer-attachment-name" {...props} ref={ref}>
      {name}
    </span>
  );
});

/** The file's size: `24.5 KB`. */
export const AttachmentSize = forwardRef<HTMLSpanElement, ComponentPropsWithoutRef<"span">>(function AttachmentSize(props, ref) {
  const { size } = useAttachment();
  return (
    <span data-slot="composer-attachment-size" {...props} ref={ref}>
      {size}
    </span>
  );
});

/**
 * How far this file's upload has got, 0 to 1, or null until it says. It reads the composer's
 * progress store (`uploadProgressOf`), not the editor's state: a tick redraws only what calls this.
 */
export function useAttachmentProgress(): number | null {
  const { attachment } = useAttachment();
  const store = useEditorState(uploadProgressOf);
  return useSyncExternalStore(
    store.subscribe,
    () => store.get(attachment.id),
    () => null,
  );
}

/** A `<progress>` while it uploads, indeterminate until the upload says how far it has got. */
export const AttachmentProgress = forwardRef<HTMLProgressElement, ComponentPropsWithoutRef<"progress">>(function AttachmentProgress(props, ref) {
  const { attachment, name } = useAttachment();
  const progress = useAttachmentProgress();
  const labels = useContext(ComposerLabels);
  if (attachment.status !== "uploading") return null;
  return (
    <progress data-slot="composer-attachment-progress" aria-label={`${labels.uploading} ${name}`} max={1} value={progress ?? undefined} {...props} ref={ref} />
  );
});

/** Says the upload failed, as an alert; drawn only then. */
export const AttachmentError = forwardRef<HTMLSpanElement, ComponentPropsWithoutRef<"span">>(function AttachmentError({ children, ...props }, ref) {
  const { attachment } = useAttachment();
  const labels = useContext(ComposerLabels);
  if (attachment.status !== "failed") return null;
  return (
    <span role="alert" data-slot="composer-attachment-error" {...props} ref={ref}>
      {children ?? labels.failed}
    </span>
  );
});

/** Uploads it again; drawn only once its upload failed. Named "Retry" and the file's name. */
export const AttachmentRetry = forwardRef<HTMLButtonElement, ComponentPropsWithoutRef<"button">>(function AttachmentRetry(
  { onClick, children, ...props },
  ref,
) {
  const { attachment, name, retry } = useAttachment();
  const labels = useContext(ComposerLabels);
  if (attachment.status !== "failed") return null;
  return (
    <button
      type="button"
      data-slot="composer-attachment-retry"
      aria-label={`${labels.retry} ${name}`}
      {...props}
      ref={ref}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) retry();
      }}
    >
      {children ?? labels.retry}
    </button>
  );
});

/** Takes it out of the tray, stopping its upload; focus goes back to the text. Named "Remove" and the file's name. */
export const AttachmentRemove = forwardRef<HTMLButtonElement, ComponentPropsWithoutRef<"button">>(function AttachmentRemove(
  { onClick, onMouseDown, children, ...props },
  ref,
) {
  const { name, remove } = useAttachment();
  const labels = useContext(ComposerLabels);
  return (
    <button
      type="button"
      data-slot="composer-attachment-remove"
      aria-label={`${labels.remove} ${name}`}
      {...props}
      ref={ref}
      onMouseDown={(e) => {
        // The text keeps focus, as the box's other buttons leave it.
        e.preventDefault();
        onMouseDown?.(e);
      }}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) remove();
      }}
    >
      {children ?? labels.remove}
    </button>
  );
});
